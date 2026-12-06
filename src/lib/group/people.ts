import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { normalizeAccess } from "@/lib/group/access";
import type { Person, Role } from "@/lib/group/types";
import { asRec, isRole, num, reqStr, stamp } from "@/lib/group/validation";

export const leaderOverview = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    const me = await requireLeader(context.userId);
    const db = await getSql();
    const events = await db<{ n: unknown }>`select count(*)::int as n from events where starts_on >= current_date`;
    const news = await db<{ n: unknown }>`select count(*)::int as n from announcements where published = true and posted_on >= current_date`;
    const resources = await db<{ n: unknown }>`select count(*)::int as n from resources`;
    const messages = await db<{ n: unknown }>`select count(*)::int as n from messages`;
    let pending = 0;
    if (me.role === "admin") {
      const rows = await db<{ n: unknown }>`select count(*)::int as n from profiles where role = 'pending'`;
      pending = num(rows[0]?.n);
    }
    return {
      upcoming: num(events[0]?.n),
      announcements: num(news[0]?.n),
      resources: num(resources[0]?.n),
      messages: num(messages[0]?.n),
      pending,
    };
  });

export const listPeople = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { requireAdmin } = await import("@/lib/group/session.server");
    await requireAdmin(context.userId);
    const db = await getSql();
    const rows = await db<{
      user_id: string;
      display_name: string;
      email: string;
      role: string;
      created_at: unknown;
    }>`
      select user_id, display_name, email, role, created_at
      from profiles
      order by case role when 'pending' then 0 when 'leader' then 1 else 2 end, display_name
    `;
    return rows
      .filter((row) => isRole(row.role))
      .map(
        (row): Person => ({
          userId: row.user_id,
          name: row.display_name,
          email: row.email,
          role: row.role as Role,
          createdAt: stamp(row.created_at),
        }),
      );
  });

export const setRole = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const o = asRec(input);
    const role = reqStr(o.role, 1, 20, "Rolle");
    if (!isRole(role)) throw new Error("Ugyldig rolle");
    return { userId: reqStr(o.userId, 1, 200, "Bruker"), role };
  })
  .handler(async ({ context, data }) => {
    const { requireAdmin } = await import("@/lib/group/session.server");
    const me = await requireAdmin(context.userId);
    const db = await getSql();
    if (data.userId === me.userId && data.role !== "admin") {
      const rows = await db<{ n: unknown }>`select count(*)::int as n from profiles where role = 'admin'`;
      if (num(rows[0]?.n) <= 1) throw new Error("Det må finnes minst én administrator.");
    }
    const updated = await db<{ user_id: string }>`
      update profiles set role = ${data.role} where user_id = ${data.userId} returning user_id
    `;
    if (!updated[0]) throw new Error("Fant ikke personen");
    return { ok: true };
  });

export const saveRoleSetup = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => normalizeAccess(input))
  .handler(async ({ context, data }) => {
    const { requireAdmin } = await import("@/lib/group/session.server");
    await requireAdmin(context.userId);
    const db = await getSql();
    const value = JSON.stringify(data);
    await db`
      insert into settings (key, value) values ('roles', ${value})
      on conflict (key) do update set value = excluded.value
    `;
    return data;
  });
