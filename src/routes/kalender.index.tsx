import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { EventCard } from "@/components/cards";
import { SiteFooter } from "@/components/layout";
import { useMe } from "@/components/me";
import { PageIntro } from "@/components/ui";
import { listEvents } from "@/lib/group/events";
import { canSee, roleRank } from "@/lib/group/access";

export const Route = createFileRoute("/kalender/")({
  head: () => ({ meta: [{ title: "Kalender · Your Group" }] }),
  loader: () => listEvents(),
  component: CalendarPage,
});

function CalendarPage() {
  const loaded = Route.useLoaderData();
  const { me, ready } = useMe();
  const [events, setEvents] = useState(loaded);
  const canEdit = canSee(me?.role, me?.access, "events");

  useEffect(() => {
    if (!ready || roleRank(me?.role) < 1) {
      setEvents(loaded);
      return;
    }
    listEvents().then(setEvents).catch(() => setEvents(loaded));
  }, [ready, me?.role, loaded]);
  const upcoming = events.filter((event) => !event.past);
  const past = events.filter((event) => event.past).reverse();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:py-8">
      <PageIntro eyebrow="Your Group" title="Kalender" />
      {canEdit ? (
        <Link
          to="/ledelse/arrangementer"
          className="mb-6 inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-bold text-on-primary"
        >
          Nytt arrangement
        </Link>
      ) : null}
      <div className="space-y-3">
        {upcoming.map((event) => (
          <EventCard key={event.id} event={event} />
        ))}
        {upcoming.length === 0 ? <p className="text-muted">Ingen kommende arrangementer.</p> : null}
      </div>
      {past.length > 0 ? (
        <section className="mt-10">
          <h2 className="mb-3 text-xl font-extrabold">Tidligere</h2>
          <div className="space-y-3 opacity-80">
            {past.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      ) : null}
      <SiteFooter />
    </div>
  );
}
