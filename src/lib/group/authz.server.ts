import { getSql, type Sql } from "@/lib/db";
import { parseOwnerIds } from "../../../scripts/owner-ids.mjs";

function env(key: string): string | undefined {
  const value = process.env[key]?.trim();
  return value || undefined;
}

/**
 * True only when this process is clearly the sandbox or local dev server.
 * Any deployed marker (database, Vercel, project id, production mode) refuses.
 * A missing project id by itself is not enough.
 */
export function isConfirmedPreview(): boolean {
  if (env("DATABASE_URL")) return false;
  if (env("VERCEL") || env("VERCEL_ENV")) return false;
  if (env("GROK_PROJECT_ID")) return false;
  if (env("NODE_ENV") === "production") return false;
  return true;
}

export function isOwnerAccount(providerId: string, accountId: string): boolean {
  const provider = providerId.trim().toLowerCase();
  const id = accountId.trim();
  return parseOwnerIds(env("GROUP_OWNER_IDS")).some(
    (owner) => owner.provider === provider && owner.accountId === id,
  );
}

/** Insert a profile if this user does not have one. Never downgrades a role. */
export async function ensureProfile(user: { id: string; name: string; email: string }, sql?: Sql): Promise<void> {
  const db = sql ?? (await getSql());
  await db`
    insert into profiles (user_id, display_name, email, role)
    values (${user.id}, ${user.name}, ${user.email}, ${"pending"})
    on conflict (user_id) do nothing
  `;
  await promoteFirstAccount(db);
}

/** The earliest account becomes admin when the group has none yet. */
export async function promoteFirstAccount(sql?: Sql): Promise<void> {
  const db = sql ?? (await getSql());
  await db`
    update profiles
    set role = 'admin'
    where user_id = (
      select user_id from profiles
      order by created_at asc, user_id asc
      limit 1
    )
    and not exists (select 1 from profiles where role = 'admin')
  `;
}

export async function ensureProfileForUserId(userId: string): Promise<void> {
  const db = await getSql();
  const existing = await db<{ user_id: string }>`select user_id from profiles where user_id = ${userId}`;
  if (existing[0]) return;
  const users = await db<{ id: string; name: string; email: string }>`
    select id, name, email from "user" where id = ${userId}
  `;
  const user = users[0];
  if (!user) return;
  await ensureProfile(user, db);
}

/**
 * Preview-only cleanup. No-ops unless `isConfirmedPreview()` is true, so a
 * production process with a missing project id does nothing.
 */
export async function setupPreviewAuth(): Promise<void> {
  if (!isConfirmedPreview()) return;
  const db = await getSql();
  await db`
    update profiles set role = 'admin'
    where user_id in (
      select "userId" from "account" where "providerId" = ${"grok-gate"}
    )
  `;
}
