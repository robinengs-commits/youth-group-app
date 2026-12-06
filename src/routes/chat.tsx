import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LeaderGate } from "@/components/leader";
import { useMe } from "@/components/me";
import { Alert, Button } from "@/components/ui";
import { formatStamp, messageOf } from "@/lib/format";
import { listMessages, sendMessage } from "@/lib/group/chat";
import type { ChatMessage } from "@/lib/group/types";

export const Route = createFileRoute("/chat")({
  head: () => ({ meta: [{ title: "Chat · Your Group" }] }),
  component: () => (
    <LeaderGate perm="chat">
      <ChatPage />
    </LeaderGate>
  ),
});

function ChatPage() {
  const { me } = useMe();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancel = false;
    const tick = () => {
      if (document.hidden) return;
      listMessages()
        .then((next) => {
          if (!cancel) setMessages(next);
        })
        .catch((err: unknown) => {
          if (!cancel) setError(messageOf(err));
        });
    };
    tick();
    const id = window.setInterval(tick, 4000);
    return () => {
      cancel = true;
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text) return;
    setBusy(true);
    setError(null);
    try {
      await sendMessage({ data: text });
      setBody("");
      setMessages(await listMessages());
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col px-4 py-4">
      <header className="pb-3">
        <h1 className="text-2xl font-extrabold">Lederchat</h1>
        <p className="text-sm text-muted">Bare godkjente ledere ser meldingene.</p>
      </header>
      <div ref={scroller} className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <p className="rounded-3xl bg-card px-4 py-6 text-sm text-muted">
            Ingen meldinger ennå. Skriv den første — for eksempel hvem som tar med noe til neste samling.
          </p>
        ) : null}
        {messages.map((message) => {
          const mine = message.userId === me?.userId;
          return (
            <article key={message.id} className={`flex max-w-[85%] flex-col ${mine ? "ml-auto items-end" : "items-start"}`}>
              <p className="px-1 text-xs font-bold text-muted">
                {mine ? "Deg" : message.author} · <span className="tabular-nums">{formatStamp(message.createdAt)}</span>
              </p>
              <p
                className={`mt-1 whitespace-pre-wrap rounded-3xl px-4 py-3 text-sm ${mine ? "bg-primary text-on-primary" : "border border-ink/10 bg-card text-ink"}`}
              >
                {message.body}
              </p>
            </article>
          );
        })}
      </div>
      <form onSubmit={onSubmit} className="mt-3 flex items-end gap-2 border-t border-ink/10 pt-3">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Melding</span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            maxLength={2000}
            placeholder="Skriv til lederne"
            className="w-full resize-none rounded-2xl border border-ink/15 bg-card px-3 py-3 text-base outline-none"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
        </label>
        <Button type="submit" disabled={busy || !body.trim()}>
          Send
        </Button>
      </form>
      {error ? (
        <div className="mt-2">
          <Alert>{error}</Alert>
        </div>
      ) : null}
    </div>
  );
}
