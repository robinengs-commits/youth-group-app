import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { mapEvent } from "@/lib/group/events";
import { mapAnnouncement } from "@/lib/group/news";
import { osloTodayISO } from "@/lib/group/news-status";
import type { Photo, PublicResource, Welcome } from "@/lib/group/types";
import { asRec, num, optImage, optStr, parseId, readHero, reqColor, reqPct, reqStr, reqStyle } from "@/lib/group/validation";

function mapPhoto(row: {
  id: unknown;
  src: string;
  caption: string;
  placement: string;
  sort_order: unknown;
}): Photo {
  return {
    id: num(row.id),
    src: row.src,
    caption: row.caption,
    placement: row.placement === "hero" ? "hero" : "gallery",
    sortOrder: num(row.sort_order),
  };
}

export const getHome = createServerFn({ method: "GET" }).handler(async () => {
  const db = await getSql();
  const settings = await db<{ key: string; value: string }>`select key, value from settings`;
  const bag = Object.fromEntries(settings.map((row) => [row.key, row.value]));
  const photos = (
    await db<{ id: unknown; src: string; caption: string; placement: string; sort_order: unknown }>`
      select id,
             case
               when src is null or src = '' then ''
               when left(src, 8) = '/photos/' then left(src, 240)
               else '/media/photo/' || id::text
             end as src,
             caption, placement, sort_order
      from photos order by sort_order, id
    `
  ).map(mapPhoto);
  const events = (
    await db<{
      id: unknown;
      title: string;
      starts_on: unknown;
      starts_at: string;
      ends_at: string;
      location: string;
      summary: string;
      image: string | null;
    }>`
      select id, title, starts_on, starts_at, ends_at, location, summary,
             case
               when image is null or image = '' then null
               when left(image, 8) = '/photos/' then left(image, 240)
               else '/media/event/' || id::text
             end as image,
             audience
      from events
      where starts_on >= current_date and audience = 'alle'
      order by starts_on, starts_at
      limit 3
    `
  ).map(mapEvent);
  const today = osloTodayISO();
  const announcements = (
    await db<{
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
      where audience = 'alle' and posted_on >= ${today}::date
      order by posted_on desc, id desc
      limit 3
    `
  ).map((row) => mapAnnouncement(row, today));
  const resources = (
    await db<{
      id: unknown;
      title: string;
      description: string;
      link: string | null;
      note: string;
      file_url: string | null;
    }>`
      select id, title, description, link, note,
             case when file_name is null then null else '/media/resource/' || id::text end as file_url
      from resources
      where audience = 'alle'
      order by sort_order, id
    `
  ).map(
    (row): PublicResource => ({
      id: num(row.id),
      title: row.title,
      description: row.description,
      link: row.link,
      note: row.note,
      audience: "alle",
      fileUrl: row.file_url,
    }),
  );
  const welcome: Welcome = {
    kicker: bag.kicker ?? "",
    title: bag.title ?? "Velkommen",
    body: bag.body ?? "",
    hero: readHero(bag.hero),
  };
  return { welcome, photos, events, announcements, resources };
});

export const updateWelcome = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const o = asRec(input);
    const heroRaw = o.hero;
    if (!Array.isArray(heroRaw) || heroRaw.length === 0 || heroRaw.length > 16) {
      throw new Error("Legg inn minst én tekst på bildet");
    }
    return {
      kicker: reqStr(o.kicker, 1, 80, "Linje"),
      title: reqStr(o.title, 1, 80, "Overskrift"),
      body: reqStr(o.body, 1, 1200, "Velkomsttekst"),
      hero: heroRaw.map((item) => {
        const row = asRec(item);
        return {
          id: reqStr(row.id, 1, 40, "Tekst"),
          text: reqStr(row.text, 1, 180, "Tekst"),
          x: reqPct(row.x),
          y: reqPct(row.y),
          color: reqColor(row.color),
          style: reqStyle(row.style),
        };
      }),
    };
  })
  .handler(async ({ context, data }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "front");
    const db = await getSql();
    const entries: [string, string][] = [
      ["kicker", data.kicker],
      ["title", data.title],
      ["body", data.body],
      ["hero", JSON.stringify(data.hero)],
    ];
    for (const [key, value] of entries) {
      await db`
        insert into settings (key, value) values (${key}, ${value})
        on conflict (key) do update set value = excluded.value
      `;
    }
    return { ok: true };
  });

export const savePhoto = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const o = asRec(input);
    return {
      caption: optStr(o.caption, 140),
      image: optImage(o.image),
    };
  })
  .handler(async ({ context, data }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "front");
    if (!data.image?.startsWith("data:image/")) throw new Error("Last opp et nytt bilde");
    const db = await getSql();
    const order = await db<{ n: unknown }>`select coalesce(max(sort_order), 0)::int as n from photos`;
    const rows = await db<{ id: unknown }>`
      insert into photos (src, caption, placement, sort_order, created_by)
      values (${data.image}, ${data.caption}, 'gallery', ${num(order[0]?.n) + 1}, ${context.userId})
      returning id
    `;
    return { id: num(rows[0].id) };
  });

export const deletePhoto = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: unknown) => parseId(id))
  .handler(async ({ context, data: id }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "front");
    const db = await getSql();
    await db`delete from photos where id = ${id}`;
    return { ok: true };
  });

export const setHero = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: unknown) => parseId(id))
  .handler(async ({ context, data: id }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "front");
    const db = await getSql();
    const found = await db<{ id: unknown }>`select id from photos where id = ${id}`;
    if (!found[0]) throw new Error("Fant ikke bildet");
    await db`update photos set placement = 'gallery' where placement = 'hero'`;
    await db`update photos set placement = 'hero' where id = ${id}`;
    return { ok: true };
  });
