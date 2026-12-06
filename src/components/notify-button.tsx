import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { useMe } from "@/components/me";
import { deletePushSubscription, getPushPublicKey, savePushSubscription } from "@/lib/group/push";

function keyBytes(value: string) {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

async function currentSubscription() {
  if (!("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

export function NotifyButton() {
  const { me, ready } = useMe();
  const [on, setOn] = useState(false);
  const supported = typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;

  useEffect(() => {
    if (!supported) return;
    currentSubscription()
      .then((sub) => setOn(Boolean(sub)))
      .catch(() => setOn(false));
  }, [supported]);

  useEffect(() => {
    if (!supported || !ready || !me) return;
    function onMessage(event: MessageEvent) {
      const payload = event.data as { type?: string; endpoint?: string } | null;
      if (!payload || payload.type !== "push-expired" || typeof payload.endpoint !== "string") return;
      void deletePushSubscription({ data: payload.endpoint }).catch(() => undefined);
    }
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [supported, ready, me]);

  useEffect(() => {
    if (!supported || !ready || !on) return;
    currentSubscription()
      .then(async (sub) => {
        const json = sub?.toJSON();
        if (!sub || !json?.keys?.p256dh || !json.keys.auth) return;
        await savePushSubscription({
          data: { endpoint: sub.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth },
        });
      })
      .catch(() => undefined);
  }, [supported, ready, on, me?.role]);

  async function enable() {
    if (!supported) return;
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return;
    const reg = await navigator.serviceWorker.register("/sw.js");
    const key = await getPushPublicKey();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    const json = sub.toJSON();
    if (!json.keys?.p256dh || !json.keys.auth) throw new Error("Mangler nøkkel");
    await savePushSubscription({
      data: { endpoint: sub.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth },
    });
    setOn(true);
  }

  async function disable() {
    const sub = await currentSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      try {
        await deletePushSubscription({ data: endpoint });
      } catch {
        /* signed out, or the row belongs to someone else */
      }
    }
    setOn(false);
  }

  return (
    <div className="relative">
      <button
        type="button"
        className="grid h-11 w-11 place-items-center rounded-full border border-ink/15 bg-card text-ink"
        aria-pressed={on}
        aria-label={on ? "Slå av varsler" : "Slå på varsler"}
        onClick={() => {
          if (on) void disable().catch(() => undefined);
          else void enable().catch(() => undefined);
        }}
      >
        {on ? <Bell className="size-5 text-primary" aria-hidden="true" /> : <BellOff className="size-5" aria-hidden="true" />}
      </button>
    </div>
  );
}
