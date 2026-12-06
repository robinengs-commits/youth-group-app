/* eslint-disable react-refresh/only-export-components */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { NewsBoard } from "@/components/news-board";
import { PAST_UNPUBLISHED, withOsloExpiry } from "@/lib/group/news-status";
import type { Announcement } from "@/lib/group/types";

const today = "2026-11-21";

function post(id: number, title: string, postedOn: string, audience: Announcement["audience"] = "alle"): Announcement {
  return {
    id,
    title,
    body: "Tekst",
    postedOn,
    image: null,
    createdAt: "2026-11-01T00:00:00.000Z",
    published: audience !== "skjult",
    audience,
    expired: false,
  };
}

function Board({
  initial,
  startToday = today,
  publish,
}: {
  initial: Announcement[];
  startToday?: string;
  publish?: (id: number, audience: Announcement["audience"]) => Promise<{ audience: Announcement["audience"]; published: boolean; reason: string | null; expired: boolean }>;
}) {
  const [items, setItems] = useState(initial);
  const [day, setDay] = useState(startToday);
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          const next = "2026-11-22";
          setDay(next);
          setItems((list) => withOsloExpiry(list, next));
        }}
      >
        Neste dag
      </button>
      <NewsBoard
        items={items}
        today={day}
        onPublish={async (id, audience) => {
          const result = publish
            ? await publish(id, audience)
            : { audience, published: audience !== "skjult", reason: null, expired: false };
          setItems((list) =>
            list.map((item) =>
              item.id === id ? { ...item, audience: result.audience, published: result.published, expired: result.expired } : item,
            ),
          );
          return result;
        }}
        onSave={async (form) => {
          const win = window as unknown as { __newsSaves?: unknown[] };
          win.__newsSaves = win.__newsSaves ?? [];
          win.__newsSaves.push(form);
          if (form.postedOn < today) return { reason: PAST_UNPUBLISHED };
          return { reason: null };
        }}
        onDelete={async () => undefined}
      />
    </div>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("missing root");
createRoot(root).render(
  <main>
    <section id="past">
      <Board initial={[post(1, "Vi sees neste uke", "2026-11-20", "alle")]} />
    </section>
    <section id="edit">
      <Board initial={[post(2, "Sommerfesten", "2026-12-18")]} />
    </section>
    <section id="force">
      <Board
        initial={[post(3, "I dag", "2026-11-21", "skjult")]}
        publish={async () => ({ audience: "skjult", published: false, reason: PAST_UNPUBLISHED, expired: true })}
      />
    </section>
    <section id="midnight">
      <Board initial={[post(4, "I kveld", "2026-11-21", "alle")]} />
    </section>
    <section id="dirty">
      <Board initial={[post(5, "Utkast", "2026-12-01", "skjult")]} />
    </section>
    <section id="clear">
      <Board initial={[post(7, "Tøm dato", "2026-12-01", "helper")]} />
    </section>
    <section id="keep">
      <Board initial={[post(6, "Behold synlighet", "2026-11-20", "alle")]} />
    </section>
    <section id="hint">
      <Board initial={[post(8, "Stille utkast", "2026-11-21", "skjult")]} />
    </section>
    <section id="restore">
      <Board initial={[post(9, "Glemt synlighet", "2026-11-20", "skjult")]} />
    </section>
    <section id="type">
      <Board initial={[post(10, "Skjult utkast", "2026-12-01", "skjult")]} />
    </section>
  </main>,
);
