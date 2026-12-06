import webpush from "web-push";
import { getSql } from "@/lib/db";
import { visibleAudiences } from "@/lib/group/access";

type Db = Awaited<ReturnType<typeof getSql>>;

export type PushNote = { title: string; body: string; url: string };

type Keys = { publicKey: string; privateKey: string };

function keysFromEnv(): Keys | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  if (publicKey && privateKey) return { publicKey, privateKey };
  if (publicKey || privateKey) throw new Error("Både VAPID_PUBLIC_KEY og VAPID_PRIVATE_KEY må være satt");
  return null;
}

function parseStored(value: string): Keys | null {
  try {
    const parsed = JSON.parse(value) as { publicKey?: unknown; privateKey?: unknown };
    if (typeof parsed.publicKey === "string" && typeof parsed.privateKey === "string" && parsed.publicKey && parsed.privateKey) {
      return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
    }
  } catch {
    return null;
  }
  return null;
}

async function readKeys(db: Db): Promise<Keys | null> {
  const fromEnv = keysFromEnv();
  if (fromEnv) return fromEnv;
  const rows = await db<{ key: string; value: string }>`
    select key, value from settings where key in ('vapid', 'vapid_public', 'vapid_private')
  `;
  const bag = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  if (bag.vapid) {
    const stored = parseStored(bag.vapid);
    if (stored) return stored;
  }
  if (bag.vapid_public && bag.vapid_private) return { publicKey: bag.vapid_public, privateKey: bag.vapid_private };
  return null;
}

/** Create the key pair once, at startup or deploy. Reads never insert. */
export async function ensureVapidKeys() {
  if (keysFromEnv()) return;
  const db = await getSql();
  if (await readKeys(db)) return;
  const keys = webpush.generateVAPIDKeys();
  await db`
    insert into settings (key, value) values ('vapid', ${JSON.stringify(keys)})
    on conflict (key) do nothing
  `;
}

export async function pushPublicKey() {
  const db = await getSql();
  const keys = await readKeys(db);
  if (!keys) throw new Error("Push er ikke satt opp");
  return keys.publicKey;
}

export async function deliverPush(db: Db, audience: "alle" | "helper" | "guide" | "leader", note: PushNote) {
  const keys = await readKeys(db);
  if (!keys) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || "mailto:admin@example.com", keys.publicKey, keys.privateKey);
  const rows = await db<{
    id: unknown;
    endpoint: string;
    p256dh: string;
    auth: string;
    user_id: string | null;
    role: string | null;
  }>`
    select s.id, s.endpoint, s.p256dh, s.auth, s.user_id, p.role
    from push_subscriptions s
    left join profiles p on p.user_id = s.user_id
  `;
  const allowed = rows.filter((row) => {
    if (row.user_id && (!row.role || row.role === "pending")) return false;
    return visibleAudiences(row.user_id ? row.role ?? undefined : undefined).includes(audience);
  });
  await Promise.all(
    allowed.map(async (row) => {
      try {
        await webpush.sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          JSON.stringify(note),
          { TTL: 60 * 60 * 12 },
        );
      } catch (err) {
        const status = typeof err === "object" && err && "statusCode" in err ? Number(err.statusCode) : 0;
        if (status === 404 || status === 410) {
          await db`delete from push_subscriptions where id = ${row.id}`;
        }
      }
    }),
  );
}
