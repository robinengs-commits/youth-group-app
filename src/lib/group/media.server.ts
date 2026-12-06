import { getSql } from "@/lib/db";
import { canSee, parseFeed, visibleAudiences, type Perm } from "@/lib/group/access";
import { isNewsExpired, normalizePostedOn, osloTodayISO } from "@/lib/group/news-status";
import { parseId } from "@/lib/group/validation";

const KINDS = ["news", "event", "photo", "resource"] as const;
type Kind = (typeof KINDS)[number];

function isKind(value: string): value is Kind {
  return (KINDS as readonly string[]).includes(value);
}

function bytesFromDataUrl(value: string) {
  const match = /^data:([^;,]+);base64,([a-z0-9+/=\s]+)$/i.exec(value);
  if (!match) return null;
  const body = Buffer.from(match[2].replace(/\s/g, ""), "base64");
  if (body.length === 0) return null;
  return { mime: match[1].toLowerCase(), body };
}

function fileResponse(mime: string, body: Buffer, cache: string, filename?: string | null) {
  const headers = new Headers({
    "content-type": mime,
    "content-length": String(body.length),
    "cache-control": cache,
    "x-content-type-options": "nosniff",
  });
  if (filename) {
    const safe = filename.replace(/[\r\n"]/g, "").slice(0, 180);
    if (safe) headers.set("content-disposition", `inline; filename="${safe}"`);
  }
  return new Response(new Uint8Array(body), { status: 200, headers });
}

function staticRedirect(path: string) {
  return new Response(null, {
    status: 302,
    headers: { location: path, "cache-control": "public, max-age=86400" },
  });
}

async function viewer() {
  const { getSessionUser } = await import("@/lib/auth/verify.server");
  const { getRequest } = await import("@tanstack/react-start/server");
  const request = getRequest();
  const header = request?.headers.get("authorization") ?? "";
  const bearer = /^bearer\s+\S+/i.test(header) ? header.replace(/^bearer\s+/i, "").trim() : undefined;
  const user = await getSessionUser(bearer);
  if (!user) return null;
  try {
    const { actor } = await import("@/lib/group/session.server");
    return await actor(user.id);
  } catch {
    return null;
  }
}

function allowed(role: string | undefined, access: Parameters<typeof canSee>[1], perm: Perm, audience: string) {
  if (canSee(role, access, perm)) return true;
  return visibleAudiences(role).includes(parseFeed(audience));
}

export async function serveMedia(kindRaw: string, idRaw: string): Promise<Response> {
  if (!isKind(kindRaw)) return new Response(null, { status: 404 });
  let id: number;
  try {
    id = parseId(idRaw);
  } catch {
    return new Response(null, { status: 404 });
  }
  const db = await getSql();
  const me = await viewer();

  if (kindRaw === "photo") {
    const rows = await db<{ src: string }>`select src from photos where id = ${id}`;
    const src = rows[0]?.src ?? "";
    if (!src) return new Response(null, { status: 404 });
    if (src.startsWith("/photos/")) return staticRedirect(src);
    const file = bytesFromDataUrl(src);
    if (!file) return new Response(null, { status: 404 });
    return fileResponse(file.mime, file.body, "public, max-age=86400");
  }

  if (kindRaw === "news") {
    const rows = await db<{ image: string | null; audience: string; posted_on: unknown }>`
      select image, audience, posted_on from announcements where id = ${id}
    `;
    const row = rows[0];
    if (!row?.image) return new Response(null, { status: 404 });
    const expired = isNewsExpired(normalizePostedOn(row.posted_on), osloTodayISO());
    const editor = canSee(me?.role, me?.access, "news");
    const visible = !expired && visibleAudiences(me?.role).includes(parseFeed(row.audience));
    if (!editor && !visible) return new Response(null, { status: 404 });
    if (row.image.startsWith("/photos/")) return staticRedirect(row.image);
    const file = bytesFromDataUrl(row.image);
    if (!file) return new Response(null, { status: 404 });
    const cache = editor && !visible ? "private, max-age=300" : "public, max-age=86400";
    return fileResponse(file.mime, file.body, cache);
  }

  if (kindRaw === "event") {
    const rows = await db<{ image: string | null; audience: string }>`
      select image, audience from events where id = ${id}
    `;
    const row = rows[0];
    if (!row?.image) return new Response(null, { status: 404 });
    if (!allowed(me?.role, me?.access, "events", row.audience)) return new Response(null, { status: 404 });
    if (row.image.startsWith("/photos/")) return staticRedirect(row.image);
    const file = bytesFromDataUrl(row.image);
    if (!file) return new Response(null, { status: 404 });
    const cache = row.audience === "alle" ? "public, max-age=86400" : "private, max-age=300";
    return fileResponse(file.mime, file.body, cache);
  }

  const rows = await db<{ file_data: string | null; file_mime: string | null; file_name: string | null; audience: string }>`
    select file_data, file_mime, file_name, audience from resources where id = ${id}
  `;
  const row = rows[0];
  if (!row?.file_data) return new Response(null, { status: 404 });
  if (!allowed(me?.role, me?.access, "resources", row.audience)) return new Response(null, { status: 404 });
  const file = bytesFromDataUrl(row.file_data);
  if (!file) return new Response(null, { status: 404 });
  const cache = row.audience === "alle" ? "public, max-age=86400" : "private, max-age=300";
  return fileResponse(row.file_mime || file.mime, file.body, cache, row.file_name);
}
