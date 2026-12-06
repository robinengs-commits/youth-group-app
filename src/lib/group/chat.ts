import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import type { ChatMessage } from "@/lib/group/types";
import { num, reqStr, stamp } from "@/lib/group/validation";

export const listMessages = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    await requireLeader(context.userId, "chat");
    const db = await getSql();
    const rows = await db<{
      id: unknown;
      user_id: string;
      author: string;
      body: string;
      created_at: unknown;
    }>`
      select id, user_id, author, body, created_at from (
        select id, user_id, author, body, created_at
        from messages
        order by id desc
        limit 300
      ) recent
      order by id asc
    `;
    return rows.map(
      (row): ChatMessage => ({
        id: num(row.id),
        userId: row.user_id,
        author: row.author,
        body: row.body,
        createdAt: stamp(row.created_at),
      }),
    );
  });

export const sendMessage = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((body: unknown) => reqStr(body, 1, 2000, "Melding"))
  .handler(async ({ context, data: body }) => {
    const { requireLeader } = await import("@/lib/group/session.server");
    const me = await requireLeader(context.userId, "chat");
    const db = await getSql();
    const rows = await db<{ id: unknown }>`
      insert into messages (user_id, author, body) values (${me.userId}, ${me.name}, ${body})
      returning id
    `;
    return { id: num(rows[0].id) };
  });
