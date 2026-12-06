import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { parseFeed, visibleAudiences } from "@/lib/group/access";
import { optionalAuth } from "@/lib/group/session";
import { isNewsExpired, normalizePostedOn, osloTodayISO } from "@/lib/group/news-status";
import { publishNewsRow, saveNewsRow } from "@/lib/group/news-write";
import type { Announcement } from "@/lib/group/types";
import { asRec, imageField, num, parseId, reqDate, reqStr, stamp } from "@/lib/group/validation";

export function mapAnnouncement(
  row: {
    id: unknown;
    title: string;
    body: string;
    posted_on: unknown;
    image: string | null;
    created_at: unknown;
    published: unknown;
    audience?: string;
  },
  today: string,
): Announcement {
  const stored = parseFeed(row.audience);
  const postedOn = normalizePostedOn(row.posted_on);
  const expired = isNewsExpired(postedOn, today);
  return {
    id: num(row.id),
    title: row.title,
    body: row.body,
    postedOn,
    image: row.image,
    createdAt: stamp(row.created_at),
    published: !expired && stored !== "skjult",
    audience: stored,
    expired,
  };
}

async function notifyNews(title: string, audience: "alle" | "helper" | "guide" | "leader") {
  try {
    const { deliverPush } = await import("@/lib/group/push.server");
    const db = await getSql();
    await deliverPush(db, audience, { title: "Nyhet", body: title, url: "/nyheter" });
  } catch (err) {
    console.error("push", err);
  }
}

export const listAnnouncements = createServerFn({ method: "GET" })
  .middleware([optionalAuth])
  .handler(async ({ context }) => {
    const db = await getSql();
    const { viewerRole } = await import("@/lib/group/session.server");
    const audiences = visibleAudiences(await viewerRole(context));
    const today = osloTodayISO();
    const rows = await db<{
      id: unknown;
      title: string;
      body: string;
      posted_on: unknown;
      image: string | null;
      created_at: unknown;
      published: unknown;
      audience: string;
    }>`
      select id, title, body, posted_on,
             case
               when image is null or image = '' then null
               when left(image, 8) = '/photos/' then left(image, 240)
               else '/media/news/' || id::text
             end as image,
             created_at, published, audience
      from announcements
      where audience = any(${audiences}) and posted_on >= ${today}::date
      order by posted_on desc, id desc
    `;
    return rows.map((row) => mapAnnouncement(row, today));
  });

export const listLeaderAnnouncements = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "news");
    const db = await getSql();
    const today = osloTodayISO();
    const rows = await db<{
      id: unknown;
      title: string;
      body: string;
      posted_on: unknown;
      image: string | null;
      created_at: unknown;
      published: unknown;
    }>`
      select id, title, body, posted_on,
             case
               when image is null or image = '' then null
               when left(image, 8) = '/photos/' then left(image, 240)
               else '/media/news/' || id::text
             end as image,
             created_at, published, audience
      from announcements
      order by posted_on desc, id desc
    `;
    return { items: rows.map((row) => mapAnnouncement(row, today)), today };
  });

export const saveAnnouncement = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const o = asRec(input);
    return {
      id: o.id == null || o.id === "" ? null : parseId(o.id),
      title: reqStr(o.title, 1, 140, "Tittel"),
      body: reqStr(o.body, 1, 5000, "Tekst"),
      postedOn: reqDate(o.postedOn),
      image: imageField(o.image),
      audience: parseFeed(o.audience ?? (o.published === false ? "skjult" : "alle")),
    };
  })
  .handler(async ({ context, data }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "news");
    const db = await getSql();
    const saved = await saveNewsRow(db, { ...data, today: osloTodayISO(), userId: context.userId });
    if (saved.notify && saved.audience !== "skjult") await notifyNews(saved.title, saved.audience);
    return {
      id: saved.id,
      published: saved.published,
      audience: saved.audience,
      reason: saved.reason,
      expired: saved.expired,
    };
  });

export const setAnnouncementPublished = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const o = asRec(input);
    return { id: parseId(o.id), audience: parseFeed(o.audience ?? (o.published === true ? "alle" : "skjult")) };
  })
  .handler(async ({ context, data }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "news");
    const db = await getSql();
    const saved = await publishNewsRow(db, { id: data.id, audience: data.audience, today: osloTodayISO() });
    if (saved.notify && saved.audience !== "skjult") await notifyNews(saved.title, saved.audience);
    return { published: saved.published, audience: saved.audience, reason: saved.reason, expired: saved.expired };
  });

export const deleteAnnouncement = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: unknown) => parseId(id))
  .handler(async ({ context, data: id }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "news");
    const db = await getSql();
    await db`delete from announcements where id = ${id}`;
    return { ok: true };
  });
