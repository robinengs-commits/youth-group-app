import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { optionalAuth } from "@/lib/group/session";
import { asRec, reqStr } from "@/lib/group/validation";

export const getPushPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  const { pushPublicKey } = await import("@/lib/group/push.server");
  return pushPublicKey();
});

export const savePushSubscription = createServerFn({ method: "POST" })
  .middleware([optionalAuth])
  .validator((input: unknown) => {
    const o = asRec(input);
    const endpoint = reqStr(o.endpoint, 10, 2000, "Abonnement");
    if (!endpoint.startsWith("https://")) throw new Error("Ugyldig abonnement");
    return {
      endpoint,
      p256dh: reqStr(o.p256dh, 10, 200, "Nøkkel"),
      auth: reqStr(o.auth, 4, 200, "Nøkkel"),
    };
  })
  .handler(async ({ data, context }) => {
    const { getSessionUser } = await import("@/lib/auth/verify.server");
    const token = (context as { bearerToken?: string }).bearerToken;
    const user = await getSessionUser(token);
    const db = await getSql();
    await db`
      insert into push_subscriptions (endpoint, p256dh, auth, user_id)
      values (${data.endpoint}, ${data.p256dh}, ${data.auth}, ${user?.id ?? null})
      on conflict (endpoint) do update
        set p256dh = excluded.p256dh, auth = excluded.auth, user_id = excluded.user_id
    `;
    return { ok: true };
  });

export const deletePushSubscription = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((endpoint: unknown) => reqStr(endpoint, 10, 2000, "Abonnement"))
  .handler(async ({ data, context }) => {
    const { actor } = await import("@/lib/group/session.server");
    let admin = false;
    try {
      admin = (await actor(context.userId)).role === "admin";
    } catch {
      admin = false;
    }
    const db = await getSql();
    if (admin) {
      await db`delete from push_subscriptions where endpoint = ${data}`;
    } else {
      await db`delete from push_subscriptions where endpoint = ${data} and user_id = ${context.userId}`;
    }
    return { ok: true };
  });
