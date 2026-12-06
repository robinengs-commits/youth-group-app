import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { parseFeed, visibleAudiences } from "@/lib/group/access";
import { optionalAuth } from "@/lib/group/session";
import type { Audience, LeaderEvent, PublicEvent } from "@/lib/group/types";
import { asRec, day, imageField, isPast, num, optStr, optTime, parseId, reqDate, reqStr, reqTime } from "@/lib/group/validation";

export function mapEvent(row: {
  id: unknown;
  title: string;
  starts_on: unknown;
  starts_at: string;
  ends_at: string;
  location: string;
  summary: string;
  image: string | null;
  audience?: string;
}): PublicEvent {
  const startsOn = day(row.starts_on);
  return {
    id: num(row.id),
    title: row.title,
    startsOn,
    startsAt: row.starts_at,
    endsAt: row.ends_at ?? "",
    location: row.location,
    summary: row.summary,
    image: row.image,
    past: isPast(startsOn),
    audience: parseFeed(row.audience),
  };
}

async function notifyEvent(audience: "alle" | "helper" | "guide" | "leader", title: string, id: number) {
  try {
    const { deliverPush } = await import("@/lib/group/push.server");
    const db = await getSql();
    await deliverPush(db, audience, {
      title: audience === "alle" ? "Nytt arrangement" : "Arrangement for ledere",
      body: title,
      url: `/kalender/${id}`,
    });
  } catch (err) {
    console.error("push", err);
  }
}

export const listEvents = createServerFn({ method: "GET" })
  .middleware([optionalAuth])
  .handler(async ({ context }) => {
    const db = await getSql();
    const { viewerRole } = await import("@/lib/group/session.server");
    const audiences = visibleAudiences(await viewerRole(context));
    const rows = await db<{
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
      where audience = any(${audiences})
      order by starts_on, starts_at
    `;
    return rows.map(mapEvent);
  });

export const getEvent = createServerFn({ method: "GET" })
  .validator((id: unknown) => parseId(id))
  .handler(async ({ data: id }) => {
    const db = await getSql();
    const rows = await db<{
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
      from events where id = ${id}
    `;
    return rows[0] ? mapEvent(rows[0]) : null;
  });

export const listLeaderEvents = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "events");
    const db = await getSql();
    const rows = await db<{
      id: unknown;
      title: string;
      starts_on: unknown;
      starts_at: string;
      ends_at: string;
      location: string;
      summary: string;
      details: string;
      image: string | null;
      audience: string;
      rsvp_count: unknown;
    }>`
      select e.id, e.title, e.starts_on, e.starts_at, e.ends_at, e.location, e.summary, e.details,
             case
               when e.image is null or e.image = '' then null
               when left(e.image, 8) = '/photos/' then left(e.image, 240)
               else '/media/event/' || e.id::text
             end as image,
             e.audience,
             (select count(*)::int from rsvps r where r.event_id = e.id) as rsvp_count
      from events e
      order by (e.starts_on < current_date), e.starts_on, e.starts_at
    `;
    return rows.map((row) => {
      const event = mapEvent(row);
      const leader: LeaderEvent = { ...event, details: row.details, rsvpCount: num(row.rsvp_count) };
      return leader;
    });
  });

export const saveEvent = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const o = asRec(input);
    const audience: Audience = parseFeed(o.audience);
    return {
      id: o.id == null || o.id === "" ? null : parseId(o.id),
      title: reqStr(o.title, 1, 140, "Tittel"),
      startsOn: reqDate(o.startsOn),
      startsAt: reqTime(o.startsAt, "starttid"),
      endsAt: optTime(o.endsAt),
      location: reqStr(o.location, 1, 200, "Sted"),
      summary: reqStr(o.summary, 1, 500, "Kort tekst"),
      details: optStr(o.details, 5000),
      image: imageField(o.image),
      audience,
    };
  })
  .handler(async ({ context, data }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "events");
    const db = await getSql();
    if (data.id) {
      const previous = await db<{ audience: string }>`select audience from events where id = ${data.id}`;
      const rows = await db<{ id: unknown }>`
        update events
        set title = ${data.title}, starts_on = ${data.startsOn}, starts_at = ${data.startsAt},
            ends_at = ${data.endsAt}, location = ${data.location}, summary = ${data.summary},
            details = ${data.details},
            image = case when ${data.image === "keep"} then image else ${data.image === "keep" ? null : data.image} end,
            audience = ${data.audience},
            updated_at = now()
        where id = ${data.id}
        returning id
      `;
      if (!rows[0]) throw new Error("Fant ikke arrangementet");
      const before = parseFeed(previous[0]?.audience);
      if (before !== data.audience && data.audience !== "skjult") await notifyEvent(data.audience, data.title, num(rows[0].id));
      return { id: num(rows[0].id) };
    }
    const rows = await db<{ id: unknown }>`
      insert into events (title, starts_on, starts_at, ends_at, location, summary, details, image, created_by, audience)
      values (
        ${data.title}, ${data.startsOn}, ${data.startsAt}, ${data.endsAt}, ${data.location},
        ${data.summary}, ${data.details}, ${data.image === "keep" ? null : data.image}, ${context.userId}, ${data.audience}
      )
      returning id
    `;
    const id = num(rows[0].id);
    if (data.audience !== "skjult") await notifyEvent(data.audience, data.title, id);
    return { id };
  });

export const setEventAudience = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const o = asRec(input);
    const audience: Audience = parseFeed(o.audience);
    return { id: parseId(o.id), audience };
  })
  .handler(async ({ context, data }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "events");
    const db = await getSql();
    const previous = await db<{ audience: string; title: string }>`
      select audience, title from events where id = ${data.id}
    `;
    if (!previous[0]) throw new Error("Fant ikke arrangementet");
    await db`update events set audience = ${data.audience}, updated_at = now() where id = ${data.id}`;
    const before = parseFeed(previous[0].audience);
    if (before !== data.audience && data.audience !== "skjult") {
      await notifyEvent(data.audience, previous[0].title, data.id);
    }
    return { audience: data.audience };
  });

export const deleteEvent = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: unknown) => parseId(id))
  .handler(async ({ context, data: id }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "events");
    const db = await getSql();
    await db`delete from events where id = ${id}`;
    return { ok: true };
  });
