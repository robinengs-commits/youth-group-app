import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { mapEvent } from "@/lib/group/events";
import type { LeaderEvent, Rsvp, RsvpStatus } from "@/lib/group/types";
import { asRec, isStatus, num, optStr, parseId, reqStr, stamp } from "@/lib/group/validation";

export const getEventManage = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((id: unknown) => parseId(id))
  .handler(async ({ context, data: id }) => {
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
    }>`
      select id, title, starts_on, starts_at, ends_at, location, summary, details,
             case
               when image is null or image = '' then null
               when left(image, 8) = '/photos/' then left(image, 240)
               else '/media/event/' || id::text
             end as image,
             audience
      from events where id = ${id}
    `;
    if (!rows[0]) return null;
    const rsvpRows = await db<{
      id: unknown;
      name: string;
      status: string;
      note: string;
      created_at: unknown;
    }>`
      select id, name, status, note, created_at from rsvps
      where event_id = ${id}
      order by id
    `;
    const rsvps: Rsvp[] = rsvpRows
      .filter((row) => isStatus(row.status))
      .map((row) => ({
        id: num(row.id),
        name: row.name,
        status: row.status as RsvpStatus,
        note: row.note,
        createdAt: stamp(row.created_at),
      }));
    const event: LeaderEvent = {
      ...mapEvent(rows[0]),
      details: rows[0].details,
      rsvpCount: rsvps.length,
    };
    return { event, rsvps };
  });

export const addRsvp = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const o = asRec(input);
    const status = reqStr(o.status, 1, 20, "Status");
    if (!isStatus(status)) throw new Error("Ugyldig status");
    return {
      eventId: parseId(o.eventId),
      name: reqStr(o.name, 1, 80, "Navn"),
      status,
      note: optStr(o.note, 300),
    };
  })
  .handler(async ({ context, data }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "events");
    const db = await getSql();
    const found = await db<{ id: unknown }>`select id from events where id = ${data.eventId}`;
    if (!found[0]) throw new Error("Fant ikke arrangementet");
    const rows = await db<{ id: unknown }>`
      insert into rsvps (event_id, name, status, note, created_by)
      values (${data.eventId}, ${data.name}, ${data.status}, ${data.note}, ${context.userId})
      returning id
    `;
    return { id: num(rows[0].id) };
  });

export const deleteRsvp = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: unknown) => parseId(id))
  .handler(async ({ context, data: id }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "events");
    const db = await getSql();
    await db`delete from rsvps where id = ${id}`;
    return { ok: true };
  });
