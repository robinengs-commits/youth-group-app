#!/usr/bin/env node
/**
 * One-time owner bootstrap. Promotes accounts listed in `GROUP_OWNER_IDS`
 * (`provider:accountId`, comma-separated, exact match) to admin.
 * Safe to re-run. Does nothing when the env var is unset or nobody matches yet.
 */
import pg from "pg";
import { parseOwnerIds } from "./owner-ids.mjs";

/**
 * @param {any} client
 */
export async function bootstrapOwners(client) {
  const owners = parseOwnerIds(process.env.GROUP_OWNER_IDS);
  if (owners.length === 0) {
    console.log("[bootstrap] GROUP_OWNER_IDS not set — skipping.");
    return 0;
  }
  let promoted = 0;
  for (const owner of owners) {
    const accounts = await client.query(
      `select "userId" from "account" where lower("providerId") = $1 and "accountId" = $2`,
      [owner.provider, owner.accountId],
    );
    for (const row of accounts.rows) {
      const updated = await client.query(
        `insert into profiles (user_id, display_name, email, role)
         select id, name, email, 'admin' from "user" where id = $1
         on conflict (user_id) do update set role = 'admin'
         returning user_id`,
        [row.userId],
      );
      if (updated.rowCount) {
        promoted += 1;
        console.log(`[bootstrap] promoted ${owner.provider}:${owner.accountId}`);
      }
    }
  }
  if (promoted > 0) {
    await client.query(
      `update setup_state
       set claimed = true, claimed_at = coalesce(claimed_at, now())
       where id = true and claimed = false`,
    );
  }
  if (!promoted) console.log("[bootstrap] no matching accounts yet.");
  return promoted;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.log("[bootstrap] DATABASE_URL not set — skipping.");
    return;
  }
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  const client = await pool.connect();
  try {
    await bootstrapOwners(client);
  } finally {
    client.release();
    await pool.end();
  }
}

const entry = process.argv[1] ?? "";
if (entry.endsWith("bootstrap-owner.mjs")) {
  main().catch((err) => {
    console.error("[bootstrap] failed:", err?.message || err);
    process.exit(1);
  });
}
