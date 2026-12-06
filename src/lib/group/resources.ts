import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { parseFeed, visibleAudiences } from "@/lib/group/access";
import { optionalAuth } from "@/lib/group/session";
import type { PublicResource, ResourceAudience, ResourceDetail, ResourceItem } from "@/lib/group/types";
import { asRec, num, optFile, optStr, optUrl, parseId, reqStr, stamp } from "@/lib/group/validation";

export const listResources = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "resources");
    const db = await getSql();
    const rows = await db<{
      id: unknown;
      title: string;
      description: string;
      link: string | null;
      note: string;
      file_name: string | null;
      updated_at: unknown;
      audience: string;
    }>`
      select id, title, description, link, note, file_name, updated_at, audience
      from resources
      order by sort_order, id
    `;
    return rows.map(
      (row): ResourceItem => ({
        id: num(row.id),
        title: row.title,
        description: row.description,
        hasLink: Boolean(row.link),
        hasNote: Boolean(row.note),
        hasFile: Boolean(row.file_name),
        fileName: row.file_name,
        updatedAt: stamp(row.updated_at),
        audience: parseFeed(row.audience),
      }),
    );
  });

export const listHomeResources = createServerFn({ method: "GET" })
  .middleware([optionalAuth])
  .handler(async ({ context }) => {
    const { viewerRole } = await import("@/lib/group/session.server");
    const audiences = visibleAudiences(await viewerRole(context));
    const db = await getSql();
    const rows = await db<{
      id: unknown;
      title: string;
      description: string;
      link: string | null;
      note: string;
      audience: string;
      file_url: string | null;
    }>`
      select id, title, description, link, note, audience,
             case when file_name is null then null else '/media/resource/' || id::text end as file_url
      from resources
      where audience = any(${audiences})
      order by sort_order, id
    `;
    return rows.map(
      (row): PublicResource => ({
        id: num(row.id),
        title: row.title,
        description: row.description,
        link: row.link,
        note: row.note,
        audience: parseFeed(row.audience),
        fileUrl: row.file_url,
      }),
    );
  });

export const getResource = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((id: unknown) => parseId(id))
  .handler(async ({ context, data: id }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "resources");
    const db = await getSql();
    const rows = await db<{
      id: unknown;
      title: string;
      description: string;
      link: string | null;
      note: string;
      file_name: string | null;
      file_mime: string | null;
      updated_at: unknown;
      audience: string;
    }>`
      select id, title, description, link, note, file_name, file_mime, updated_at, audience
      from resources where id = ${id}
    `;
    const row = rows[0];
    if (!row) return null;
    const detail: ResourceDetail = {
      id: num(row.id),
      title: row.title,
      description: row.description,
      hasLink: Boolean(row.link),
      hasNote: Boolean(row.note),
      hasFile: Boolean(row.file_name),
      fileName: row.file_name,
      updatedAt: stamp(row.updated_at),
      audience: parseFeed(row.audience),
      link: row.link,
      note: row.note,
      fileMime: row.file_mime,
      fileData: null,
      fileUrl: row.file_name ? `/media/resource/${num(row.id)}` : null,
    };
    return detail;
  });

export const saveResource = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const o = asRec(input);
    const link = optUrl(o.link);
    const note = optStr(o.note, 8000);
    const file = optFile(o.file);
    const hasFile = file && file !== "keep";
    const audience: ResourceAudience = parseFeed(o.audience);
    if (!link && !note && !hasFile && file !== "keep") {
      throw new Error("Legg til en lenke, et notat eller en fil.");
    }
    return {
      id: o.id == null || o.id === "" ? null : parseId(o.id),
      title: reqStr(o.title, 1, 140, "Tittel"),
      description: optStr(o.description, 500),
      link,
      note,
      file,
      audience,
    };
  })
  .handler(async ({ context, data }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "resources");
    const db = await getSql();
    if (!data.id && data.file === "keep") {
      throw new Error("Legg til en lenke, et notat eller en fil.");
    }
    if (!data.id && !data.link && !data.note && !data.file) {
      throw new Error("Legg til en lenke, et notat eller en fil.");
    }
    if (data.id) {
      const existing = await db<{ id: unknown }>`select id from resources where id = ${data.id}`;
      if (!existing[0]) throw new Error("Fant ikke ressursen");
      if (data.file === "keep") {
        await db`
          update resources
          set title = ${data.title}, description = ${data.description}, link = ${data.link},
              note = ${data.note}, audience = ${data.audience}, updated_at = now()
          where id = ${data.id}
        `;
      } else if (data.file) {
        await db`
          update resources
          set title = ${data.title}, description = ${data.description}, link = ${data.link},
              note = ${data.note}, file_name = ${data.file.name}, file_mime = ${data.file.mime},
              file_data = ${data.file.data}, audience = ${data.audience}, updated_at = now()
          where id = ${data.id}
        `;
      } else {
        await db`
          update resources
          set title = ${data.title}, description = ${data.description}, link = ${data.link},
              note = ${data.note}, file_name = null, file_mime = null, file_data = null,
              audience = ${data.audience}, updated_at = now()
          where id = ${data.id}
        `;
      }
      return { id: data.id };
    }
    const file = data.file && data.file !== "keep" ? data.file : null;
    const rows = await db<{ id: unknown }>`
      insert into resources (title, description, link, note, file_name, file_mime, file_data, created_by, audience, sort_order)
      values (
        ${data.title}, ${data.description}, ${data.link}, ${data.note},
        ${file?.name ?? null}, ${file?.mime ?? null}, ${file?.data ?? null}, ${context.userId},
        ${data.audience},
        (select coalesce(max(sort_order), 0) + 1 from resources)
      )
      returning id
    `;
    return { id: num(rows[0].id) };
  });

export const reorderResources = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    if (!Array.isArray(input) || input.length < 1 || input.length > 200) throw new Error("Ugyldig rekkefølge");
    return input.map((id) => parseId(id));
  })
  .handler(async ({ context, data }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "resources");
    const db = await getSql();
    for (let index = 0; index < data.length; index += 1) {
      await db`update resources set sort_order = ${index + 1} where id = ${data[index]}`;
    }
    return { ok: true };
  });

export const setResourceAudience = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const o = asRec(input);
    const audience: ResourceAudience = parseFeed(o.audience);
    return { id: parseId(o.id), audience };
  })
  .handler(async ({ context, data }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "resources");
    const db = await getSql();
    const rows = await db<{ id: unknown }>`
      update resources set audience = ${data.audience}, updated_at = now()
      where id = ${data.id}
      returning id
    `;
    if (!rows[0]) throw new Error("Fant ikke ressursen");
    return { ok: true };
  });

export const deleteResource = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: unknown) => parseId(id))
  .handler(async ({ context, data: id }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "resources");
    const db = await getSql();
    await db`delete from resources where id = ${id}`;
    return { ok: true };
  });
