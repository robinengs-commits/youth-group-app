import { createRequire } from "node:module";

const webpush = createRequire(import.meta.url)("web-push");

/** Store one VAPID pair if none exists. Env keys win and are never written. */
export async function ensureVapidKeys(client) {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  if (publicKey && privateKey) return;
  if (publicKey || privateKey) {
    console.error("[vapid] set both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY");
    return;
  }
  const found = await client.query(
    "select key, value from settings where key in ('vapid', 'vapid_public', 'vapid_private')",
  );
  const bag = Object.fromEntries(found.rows.map((row) => [row.key, row.value]));
  if (bag.vapid || (bag.vapid_public && bag.vapid_private)) return;
  const keys = webpush.generateVAPIDKeys();
  await client.query("insert into settings (key, value) values ('vapid', $1) on conflict (key) do nothing", [
    JSON.stringify({ publicKey: keys.publicKey, privateKey: keys.privateKey }),
  ]);
  console.log("[vapid] stored keys");
}
