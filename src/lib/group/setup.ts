import { createHash, timingSafeEqual } from "node:crypto";

/** Failed claims before a cooldown. Keyed per user in `setup_attempts`. */
export const SETUP_MAX_FAILURES = 5;
/** How long a locked user must wait before another try. */
export const SETUP_LOCK_MS = 15 * 60 * 1000;
/** Wrong codes across every account before setup pauses. */
export const SETUP_GLOBAL_MAX_FAILURES = 50;
/** Rolling window for the global failure cap. */
export const SETUP_GLOBAL_WINDOW_MS = 60 * 60 * 1000;
/** Trimmed SETUP_CODE shorter than this is treated as unset. */
export const SETUP_CODE_MIN_LENGTH = 12;

export type SetupDb = {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
};

export type ClaimReason = "disabled" | "closed" | "wrong" | "locked" | "limited" | "lost";
export type ClaimResult = { ok: true } | { ok: false; reason: ClaimReason };

type Env = Record<string, string | undefined>;

/** Server-only. Empty, whitespace, or shorter than 12 characters means setup is off. Never log the value. */
export function readSetupCode(env: Env = process.env): string | undefined {
  const value = env.SETUP_CODE?.trim();
  if (!value || value.length < SETUP_CODE_MIN_LENGTH) return undefined;
  return value;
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

async function recentFailures(db: SetupDb, now: Date): Promise<number> {
  const rows = await db.query<{ n: number }>(
    `select count(*)::int as n
     from setup_failures
     where failed_at > $1::timestamptz - ($2::int * interval '1 millisecond')`,
    [now.toISOString(), SETUP_GLOBAL_WINDOW_MS],
  );
  return Number(rows[0]?.n ?? 0);
}

/** Open only when a long-enough code is configured, nobody has claimed, and the hourly cap is not hit. */
export async function isSetupOpen(db: SetupDb, env: Env = process.env, now: Date = new Date()): Promise<boolean> {
  if (!readSetupCode(env)) return false;
  const rows = await db.query<{ claimed: boolean }>(`select claimed from setup_state where id = true`);
  if (rows[0] == null || claimedValue(rows[0].claimed)) return false;
  return (await recentFailures(db, now)) < SETUP_GLOBAL_MAX_FAILURES;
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
 * Refuses when an admin row already exists, or when `claimed` is already true.
 */
async function claimAtomically(db: SetupDb, userId: string): Promise<boolean> {
  const rows = await db.query<{ user_id: string }>(
    `with claim as (
       update setup_state
       set claimed = true, claimed_at = coalesce(claimed_at, now())
       where id = true
         and claimed = false
         and exists (select 1 from profiles where user_id = $1)
         and not exists (select 1 from profiles where role = 'admin')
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

/**
 * Record one wrong code for this user and for the global cap, in one statement.
 * The per-user count is `failures + 1` in SQL so overlapping calls cannot collapse it.
 */
async function recordFailure(db: SetupDb, userId: string, now: Date): Promise<"wrong" | "locked" | "limited"> {
  const rows = await db.query<{ failures: number; locked_until: string | Date | null; recent: number }>(
    `with prior as (
       select count(*)::int as n
       from setup_failures
       where failed_at > $2::timestamptz - ($5::int * interval '1 millisecond')
     ),
     logged as (
       insert into setup_failures (failed_at) values ($2::timestamptz)
       returning 1
     ),
     bump as (
       insert into setup_attempts (user_id, failures, locked_until)
       values (
         $1,
         1,
         case when 1 >= $3::int
           then $2::timestamptz + ($4::int * interval '1 millisecond')
           else null
         end
       )
       on conflict (user_id) do update
       set failures = case
             when setup_attempts.locked_until is not null
              and setup_attempts.locked_until <= $2::timestamptz
             then 1
             else setup_attempts.failures + 1
           end,
           locked_until = case
             when (
               case
                 when setup_attempts.locked_until is not null
                  and setup_attempts.locked_until <= $2::timestamptz
                 then 1
                 else setup_attempts.failures + 1
               end
             ) >= $3::int
             then $2::timestamptz + ($4::int * interval '1 millisecond')
             else null
           end
       returning failures, locked_until
     )
     select bump.failures, bump.locked_until, prior.n + (select count(*)::int from logged) as recent
     from bump, prior`,
    [userId, now.toISOString(), SETUP_MAX_FAILURES, SETUP_LOCK_MS, SETUP_GLOBAL_WINDOW_MS],
  );
  const row = rows[0];
  if (!row) return "wrong";
  if (Number(row.recent) >= SETUP_GLOBAL_MAX_FAILURES) return "limited";
  const until = row.locked_until ? new Date(row.locked_until).getTime() : Number.NaN;
  if (!Number.isNaN(until) && until > now.getTime()) return "locked";
  return "wrong";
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
  if ((await recentFailures(db, now)) >= SETUP_GLOBAL_MAX_FAILURES) return { ok: false, reason: "limited" };
  if ((await lockState(db, userId, now)) === "locked") return { ok: false, reason: "locked" };
  if (!codesMatch(submitted, expected)) {
    return { ok: false, reason: await recordFailure(db, userId, now) };
  }
  const won = await claimAtomically(db, userId);
  if (won) return { ok: true };
  return { ok: false, reason: (await isSetupClaimed(db)) ? "closed" : "lost" };
}
