import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { bootstrapOwners } from "../../../scripts/bootstrap-owner.mjs";
import { SETUP_GLOBAL_MAX_FAILURES, SETUP_LOCK_MS, SETUP_MAX_FAILURES, claimSetup, isSetupClaimed, isSetupOpen, type SetupDb } from "./setup.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const CODE = "test-setup-code";
const ENV = { SETUP_CODE: CODE };

async function migrate(pg: PGlite, skipSetup = false) {
  const names = (await readdir(`${root}/migrations`)).filter((name) => name.endsWith(".sql")).sort();
  for (const name of names) {
    if (skipSetup && (name.startsWith("0012_") || name.startsWith("0013_"))) continue;
    await pg.exec(await readFile(`${root}/migrations/${name}`, "utf8"));
  }
}

function asDb(pg: PGlite): SetupDb {
  return {
    async query<T>(text: string, params?: unknown[]) {
      const result = await pg.query<T>(text, params);
      return result.rows;
    },
  };
}

function asClient(pg: PGlite) {
  return {
    async query(text: string, params?: unknown[]) {
      const result = await pg.query(text, params);
      return { rows: result.rows, rowCount: result.rowCount ?? result.rows.length };
    },
  };
}

async function fresh() {
  const pg = new PGlite();
  await pg.waitReady;
  await migrate(pg);
  return { pg, db: asDb(pg) };
}

async function addUser(db: SetupDb, id: string, role = "pending") {
  const email = `${id}@example.com`;
  await db.query(
    `insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
     values ($1, $2, $3, true, now(), now())`,
    [id, id, email],
  );
  await db.query(
    `insert into profiles (user_id, display_name, email, role) values ($1, $2, $3, $4)`,
    [id, id, email, role],
  );
}

async function roleOf(db: SetupDb, id: string) {
  const rows = await db.query<{ role: string }>(`select role from profiles where user_id = $1`, [id]);
  return rows[0]?.role;
}

async function adminCount(db: SetupDb) {
  const rows = await db.query<{ n: number }>(`select count(*)::int as n from profiles where role = 'admin'`);
  return Number(rows[0]?.n ?? 0);
}

describe("first-admin setup", { concurrency: 1 }, () => {
  it("promotes the caller and claims the flag when the code matches", async () => {
    const { db } = await fresh();
    await addUser(db, "u1");
    const result = await claimSetup(db, "u1", CODE, ENV);
    assert.deepEqual(result, { ok: true });
    assert.equal(await roleOf(db, "u1"), "admin");
    assert.equal(await isSetupClaimed(db), true);
    assert.equal(await adminCount(db), 1);
  });

  it("keeps the profile pending and the flag unclaimed when the code is wrong", async () => {
    const { db } = await fresh();
    await addUser(db, "u1");
    const result = await claimSetup(db, "u1", "nope", ENV);
    assert.deepEqual(result, { ok: false, reason: "wrong" });
    assert.equal(await roleOf(db, "u1"), "pending");
    assert.equal(await isSetupClaimed(db), false);
  });

  it("refuses a second claim after the flag is claimed", async () => {
    const { db } = await fresh();
    await addUser(db, "u1");
    await addUser(db, "u2");
    assert.deepEqual(await claimSetup(db, "u1", CODE, ENV), { ok: true });
    const again = await claimSetup(db, "u2", CODE, ENV);
    assert.equal(again.ok, false);
    assert.equal(await roleOf(db, "u2"), "pending");
    assert.equal(await adminCount(db), 1);
    assert.equal(await isSetupClaimed(db), true);
  });

  it("does not promote when SETUP_CODE is unset or empty", async () => {
    const { db } = await fresh();
    await addUser(db, "u1");
    const unset = await claimSetup(db, "u1", CODE, {});
    const empty = await claimSetup(db, "u1", CODE, { SETUP_CODE: "   " });
    assert.deepEqual(unset, { ok: false, reason: "disabled" });
    assert.deepEqual(empty, { ok: false, reason: "disabled" });
    assert.equal(await roleOf(db, "u1"), "pending");
    assert.equal(await isSetupClaimed(db), false);
  });

  it("stays closed after every admin role is removed", async () => {
    const { db } = await fresh();
    await addUser(db, "u1");
    await addUser(db, "u2");
    assert.deepEqual(await claimSetup(db, "u1", CODE, ENV), { ok: true });
    await db.query(`update profiles set role = 'pending'`);
    assert.equal(await adminCount(db), 0);
    const again = await claimSetup(db, "u2", CODE, ENV);
    assert.equal(again.ok, false);
    assert.equal(await roleOf(db, "u2"), "pending");
    assert.equal(await isSetupClaimed(db), true);
  });

  it("locks the user after repeated wrong codes", async () => {
    const { db } = await fresh();
    await addUser(db, "u1");
    for (let i = 0; i < SETUP_MAX_FAILURES - 1; i += 1) {
      const wrong = await claimSetup(db, "u1", "nope", ENV);
      assert.equal(wrong.ok, false);
      if (!wrong.ok) assert.equal(wrong.reason, "wrong");
    }
    const locked = await claimSetup(db, "u1", "nope", ENV);
    assert.equal(locked.ok, false);
    if (!locked.ok) assert.equal(locked.reason, "locked");
    const duringLock = await claimSetup(db, "u1", CODE, ENV);
    assert.equal(duringLock.ok, false);
    if (!duringLock.ok) assert.equal(duringLock.reason, "locked");
    assert.equal(await roleOf(db, "u1"), "pending");
    assert.equal(await isSetupClaimed(db), false);
  });

  it("lets only one of two overlapping claims become admin", async () => {
    const { db } = await fresh();
    await addUser(db, "u1");
    await addUser(db, "u2");
    const [a, b] = await Promise.all([claimSetup(db, "u1", CODE, ENV), claimSetup(db, "u2", CODE, ENV)]);
    const winners = [a, b].filter((result) => result.ok);
    assert.equal(winners.length, 1);
    assert.equal(await adminCount(db), 1);
    assert.equal(await isSetupClaimed(db), true);
  });

  it("seeds claimed only when an admin profile already exists", async () => {
    const withAdmin = new PGlite();
    await withAdmin.waitReady;
    await migrate(withAdmin, true);
    const adminDb = asDb(withAdmin);
    await addUser(adminDb, "u1", "admin");
    await withAdmin.exec(await readFile(`${root}/migrations/0012_setup_state.sql`, "utf8"));
    assert.equal(await isSetupClaimed(adminDb), true);

    const pendingOnly = new PGlite();
    await pendingOnly.waitReady;
    await migrate(pendingOnly, true);
    const pendingDb = asDb(pendingOnly);
    await addUser(pendingDb, "u2", "pending");
    await addUser(pendingDb, "u3", "leader");
    await pendingOnly.exec(await readFile(`${root}/migrations/0012_setup_state.sql`, "utf8"));
    assert.equal(await isSetupClaimed(pendingDb), false);
  });

  it("marks the flag claimed when bootstrap promotes someone, and leaves it when nobody matches", async () => {
    const { pg, db } = await fresh();
    await addUser(db, "u1");
    await db.query(
      `insert into "account" (id, "accountId", "providerId", "userId", "createdAt", "updatedAt")
       values ('a1', 'acct-1', 'credential', 'u1', now(), now())`,
    );
    const client = asClient(pg);
    const previous = process.env.GROUP_OWNER_IDS;
    try {
      process.env.GROUP_OWNER_IDS = "credential:missing";
      assert.equal(await bootstrapOwners(client), 0);
      assert.equal(await roleOf(db, "u1"), "pending");
      assert.equal(await isSetupClaimed(db), false);

      process.env.GROUP_OWNER_IDS = "credential:acct-1";
      assert.equal(await bootstrapOwners(client), 1);
      assert.equal(await roleOf(db, "u1"), "admin");
      assert.equal(await isSetupClaimed(db), true);

      await db.query(`update profiles set role = 'pending' where user_id = 'u1'`);
      assert.equal(await bootstrapOwners(client), 1);
      assert.equal(await isSetupClaimed(db), true);
    } finally {
      if (previous === undefined) delete process.env.GROUP_OWNER_IDS;
      else process.env.GROUP_OWNER_IDS = previous;
    }
  });

  it("keeps every parallel wrong guess and then locks the user", async () => {
    const { db } = await fresh();
    await addUser(db, "u1");
    const burst = 30;
    const results = await Promise.all(
      Array.from({ length: burst }, () => claimSetup(db, "u1", "nope", ENV)),
    );
    assert.equal(results.some((result) => result.ok), false);
    const attempts = await db.query<{ failures: number; locked_until: string | Date | null }>(
      `select failures, locked_until from setup_attempts where user_id = 'u1'`,
    );
    const logged = await db.query<{ n: number }>(`select count(*)::int as n from setup_failures`);
    const failures = Number(attempts[0]?.failures);
    assert.equal(failures, burst);
    assert.equal(failures, Number(logged[0]?.n));
    assert.ok(attempts[0]?.locked_until);
    const duringLock = await claimSetup(db, "u1", CODE, ENV);
    assert.equal(duringLock.ok, false);
    if (!duringLock.ok) assert.equal(duringLock.reason, "locked");
    assert.equal(await roleOf(db, "u1"), "pending");
    assert.equal(await isSetupClaimed(db), false);
  });

  it("starts the per-user count again after the lock expires", async () => {
    const { db } = await fresh();
    await addUser(db, "u1");
    const start = new Date("2026-06-01T00:00:00.000Z");
    for (let i = 0; i < SETUP_MAX_FAILURES; i += 1) {
      await claimSetup(db, "u1", "nope", ENV, start);
    }
    const later = new Date(start.getTime() + SETUP_LOCK_MS + 1000);
    const again = await claimSetup(db, "u1", "nope", ENV, later);
    assert.equal(again.ok, false);
    if (!again.ok) assert.equal(again.reason, "wrong");
    const rows = await db.query<{ failures: number }>(
      `select failures from setup_attempts where user_id = 'u1'`,
    );
    assert.equal(Number(rows[0]?.failures), 1);
  });

  it("treats a short SETUP_CODE as disabled", async () => {
    const { db } = await fresh();
    await addUser(db, "u1");
    const one = await claimSetup(db, "u1", "1", { SETUP_CODE: "1" });
    const short = await claimSetup(db, "u1", "short", { SETUP_CODE: "  short  " });
    assert.deepEqual(one, { ok: false, reason: "disabled" });
    assert.deepEqual(short, { ok: false, reason: "disabled" });
    assert.equal(await roleOf(db, "u1"), "pending");
    assert.equal(await isSetupClaimed(db), false);
    assert.equal(await isSetupOpen(db, { SETUP_CODE: "1" }), false);
    assert.equal(await isSetupOpen(db, { SETUP_CODE: "  short  " }), false);
    assert.equal(await isSetupOpen(db, { SETUP_CODE: "12345678901" }), false);
    assert.equal(await isSetupOpen(db, { SETUP_CODE: "123456789012" }), true);
    const logged = await db.query<{ n: number }>(`select count(*)::int as n from setup_failures`);
    assert.equal(Number(logged[0]?.n), 0);
  });

  it("pauses setup for the global cap and opens again after the hour", async () => {
    const { db } = await fresh();
    const start = new Date("2026-01-01T00:00:00.000Z");
    const users = SETUP_GLOBAL_MAX_FAILURES / SETUP_MAX_FAILURES;
    for (let u = 0; u < users; u += 1) {
      const id = `g${u}`;
      await addUser(db, id);
      for (let n = 0; n < SETUP_MAX_FAILURES; n += 1) {
        await claimSetup(db, id, "nope", ENV, start);
      }
    }
    assert.equal(await isSetupOpen(db, ENV, start), false);
    await addUser(db, "late");
    const refused = await claimSetup(db, "late", CODE, ENV, start);
    assert.equal(refused.ok, false);
    if (!refused.ok) assert.equal(refused.reason, "limited");
    assert.equal(await roleOf(db, "late"), "pending");
    assert.equal(await isSetupClaimed(db), false);

    const later = new Date(start.getTime() + 60 * 60 * 1000 + 1000);
    assert.equal(await isSetupOpen(db, ENV, later), true);
    const claimed = await claimSetup(db, "late", CODE, ENV, later);
    assert.deepEqual(claimed, { ok: true });
    assert.equal(await roleOf(db, "late"), "admin");
    assert.equal(await isSetupClaimed(db), true);
  });

  it("refuses a claim when an admin already exists and the flag is still unclaimed", async () => {
    const { db } = await fresh();
    await addUser(db, "boss", "admin");
    await db.query(`update setup_state set claimed = false, claimed_at = null where id = true`);
    await addUser(db, "u2");
    const result = await claimSetup(db, "u2", CODE, ENV);
    assert.equal(result.ok, false);
    assert.equal(await roleOf(db, "u2"), "pending");
    assert.equal(await roleOf(db, "boss"), "admin");
    assert.equal(await adminCount(db), 1);
    assert.equal(await isSetupClaimed(db), false);
  });
});
