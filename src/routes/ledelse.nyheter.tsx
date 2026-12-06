import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LeaderGate, LeaderLayout } from "@/components/leader";
import { NewsBoard } from "@/components/news-board";
import { PageIntro } from "@/components/ui";
import { messageOf } from "@/lib/format";
import type { FeedLevel } from "@/lib/group/access";
import { deleteAnnouncement, listLeaderAnnouncements, saveAnnouncement, setAnnouncementPublished } from "@/lib/group/news";
import { osloTodayISO, withOsloExpiry } from "@/lib/group/news-status";
import type { Announcement } from "@/lib/group/types";

export const Route = createFileRoute("/ledelse/nyheter")({
  head: () => ({ meta: [{ title: "Kunngjøringer · Your Group" }] }),
  component: () => (
    <LeaderGate perm="news">
      <NewsAdmin />
    </LeaderGate>
  ),
});

function NewsAdmin() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [today, setToday] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);

  async function reload() {
    const data = await listLeaderAnnouncements();
    setItems(data.items);
    setToday(data.today);
  }

  useEffect(() => {
    reload().catch((err: unknown) => setLoadError(messageOf(err)));
  }, []);

  useEffect(() => {
    if (!today) return;
    function roll() {
      const next = osloTodayISO();
      if (next === today) return;
      setToday(next);
      setItems((list) => withOsloExpiry(list, next));
    }
    const timer = window.setInterval(roll, 30_000);
    document.addEventListener("visibilitychange", roll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", roll);
    };
  }, [today]);

  async function onPublish(id: number, audience: FeedLevel) {
    const result = await setAnnouncementPublished({ data: { id, audience } });
    setItems((list) =>
      list.map((item) =>
        item.id === id ? { ...item, audience: result.audience, published: result.published, expired: result.expired } : item,
      ),
    );
    return result;
  }

  return (
    <LeaderLayout>
      <PageIntro title="Kunngjøringer" />
      <NewsBoard
        items={items}
        today={today}
        loadError={loadError}
        onPublish={onPublish}
        onSave={async (form) => {
          const saved = await saveAnnouncement({ data: form });
          await reload();
          return saved;
        }}
        onDelete={async (id) => {
          await deleteAnnouncement({ data: id });
          await reload();
        }}
      />
    </LeaderLayout>
  );
}
