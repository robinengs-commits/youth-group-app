import { createHash, timingSafeEqual } from "node:crypto";

/** Failed claims before a cooldown. Keyed per user in `setup_attempts`. */
export const SETUP_MAX_FAILURES = 5;
/** How long a locked user must wait before another try. */
export const SETUP_LOCK_MS = 15 * 60 * 1000;

export type SetupDb = {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
};

export type ClaimReason = "disabled" | "closed" | "wrong" | "locked" | "lost";
export type ClaimResult = { ok: true } | { ok: false; reason: ClaimReason };

type Env = Record<string, string | undefined>;

/** Server-only. Empty or whitespace means setup is off. Never log the value. */
export function readSetupCode(env: Env = process.env): string | undefined {
  const value = env.SETUP_CODE?.trim();
  return value ? value : undefined;
}

/** SHA-256 both sides, then compare the equal-length digests. */
export function codesMatch(submitted: string, expected: string): boolean {
  const left = createHash("sha256").update(submitted, "utf8").digest();
  const right = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(left, right);
}

function claimedValue(value: unknown): boolean {
  return value === true || value === "t" || value === "true";
}

export async function isSetupClaimed(db: SetupDb): Promise<boolean> {
  const rows = await db.query<{ claimed: boolean }>(`select claimed from setup_state where id = true`);
  return rows[0] != null && claimedValue(rows[0].claimed);
}

/** Open only when a code is configured and nobody has ever claimed admin. */
export async function isSetupOpen(db: SetupDb, env: Env = process.env): Promise<boolean> {
  if (!readSetupCode(env)) return false;
  const rows = await db.query<{ claimed: boolean }>(`select claimed from setup_state where id = true`);
  return rows[0] != null && !claimedValue(rows[0].claimed);
}

/** Mark setup claimed. Does nothing if it is already claimed. */
export async function markSetupClaimed(db: SetupDb): Promise<void> {
  await db.query(
    `update setup_state
     set claimed = true, claimed_at = coalesce(claimed_at, now())
     where id = true and claimed = false`,
  );
}

/**
 * Promote `userId` to admin and close setup in one statement.
 * A second caller updates zero rows because `claimed = false` no longer matches.
 */
async function claimAtomically(db: SetupDb, userId: string): Promise<boolean> {
  const rows = await db.query<{ user_id: string }>(
    `with claim as (
       update setup_state
       set claimed = true, claimed_at = coalesce(claimed_at, now())
       where id = true
         and claimed = false
         and exists (select 1 from profiles where user_id = $1)
       returning id
     )
     update profiles
     set role = 'admin'
     where user_id = $1
       and exists (select 1 from claim)
     returning user_id`,
    [userId],
  );
  return Boolean(rows[0]);
}

async function lockState(db: SetupDb, userId: string, now: Date): Promise<"ok" | "locked"> {
  const rows = await db.query<{ failures: number; locked_until: string | Date | null }>(
    `select failures, locked_until from setup_attempts where user_id = $1`,
    [userId],
  );
  const row = rows[0];
  if (!row?.locked_until) return "ok";
  const until = new Date(row.locked_until).getTime();
  if (Number.isNaN(until) || until <= now.getTime()) return "ok";
  return "locked";
}

async function recordFailure(db: SetupDb, userId: string, now: Date): Promise<"wrong" | "locked"> {
  const rows = await db.query<{ failures: number; locked_until: string | Date | null }>(
    `select failures, locked_until from setup_attempts where user_id = $1`,
    [userId],
  );
  const row = rows[0];
  let failures = Number(row?.failures ?? 0);
  if (row?.locked_until) {
    const until = new Date(row.locked_until).getTime();
    if (!Number.isNaN(until) && until <= now.getTime()) failures = 0;
  }
  failures += 1;
  const locked = failures >= SETUP_MAX_FAILURES;
  const lockedUntil = locked ? new Date(now.getTime() + SETUP_LOCK_MS).toISOString() : null;
  await db.query(
    `insert into setup_attempts (user_id, failures, locked_until)
     values ($1, $2, $3::timestamptz)
     on conflict (user_id) do update
       set failures = excluded.failures,
           locked_until = excluded.locked_until`,
    [userId, failures, lockedUntil],
  );
  return locked ? "locked" : "wrong";
}

/**
 * Claim the first admin role. Safe to call twice: the flag update and the
 * role change are one SQL statement, so only one concurrent caller wins.
 */
export async function claimSetup(
  db: SetupDb,
  userId: string,
  submitted: string,
  env: Env = process.env,
  now: Date = new Date(),
): Promise<ClaimResult> {
  const expected = readSetupCode(env);
  if (!expected) return { ok: false, reason: "disabled" };
  if (await isSetupClaimed(db)) return { ok: false, reason: "closed" };
  if ((await lockState(db, userId, now)) === "locked") return { ok: false, reason: "locked" };
  if (!codesMatch(submitted, expected)) {
    return { ok: false, reason: await recordFailure(db, userId, now) };
  }
  const won = await claimAtomically(db, userId);
  if (won) return { ok: true };
  return { ok: false, reason: (await isSetupClaimed(db)) ? "closed" : "lost" };
}
