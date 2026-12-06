import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { EventCard, NewsCard } from "@/components/cards";
import { MediaImage } from "@/components/media-image";
import { HeroTexts } from "@/components/hero-frame";
import { useMe } from "@/components/me";
import { SiteFooter } from "@/components/layout";
import { getHome } from "@/lib/group/front";
import { listAnnouncements } from "@/lib/group/news";
import { listEvents } from "@/lib/group/events";
import { listHomeResources } from "@/lib/group/resources";
import type { PublicResource } from "@/lib/group/types";
import { roleRank, seesFeed } from "@/lib/group/access";

export const Route = createFileRoute("/")({
  loader: () => getHome(),
  component: Home,
});

function HomeResources({ initial }: { initial: PublicResource[] }) {
  const { me, ready } = useMe();
  const [items, setItems] = useState(initial);

  useEffect(() => {
    if (!ready) return;
    if (roleRank(me?.role) < 1) {
      setItems(initial);
      return;
    }
    listHomeResources()
      .then(setItems)
      .catch(() => setItems(initial));
  }, [ready, me?.role, initial]);

  const visible = items.filter((item) => seesFeed(me?.role, item.audience));
  if (visible.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="mb-4 text-2xl font-extrabold">Ressurser</h2>
      <ul className="grid gap-3">
        {visible.map((item) => (
          <li key={item.id} className="rounded-3xl border border-ink/10 bg-card p-5">
            <h3 className="text-lg font-extrabold">{item.title}</h3>
            {item.description ? <p className="mt-1 text-sm text-muted">{item.description}</p> : null}
            {item.note ? <p className="mt-3 whitespace-pre-wrap text-base">{item.note}</p> : null}
            {item.link ? (
              <a className="mt-3 inline-flex min-h-11 items-center font-bold text-primary" href={item.link} target="_blank" rel="noreferrer">
                Åpne lenke
              </a>
            ) : null}
            {item.fileUrl ? (
              <a className="mt-3 inline-flex min-h-11 items-center font-bold text-primary" href={item.fileUrl}>
                Last ned fil
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Home() {
  const data = Route.useLoaderData();
  const { me, ready } = useMe();
  const [events, setEvents] = useState(data.events);
  const [news, setNews] = useState(data.announcements);
  const hero = data.photos.find((photo) => photo.placement === "hero") ?? data.photos[0] ?? null;
  const gallery = data.photos.filter((photo) => photo !== hero);

  useEffect(() => {
    if (!ready || roleRank(me?.role) < 1) {
      setEvents(data.events);
      setNews(data.announcements);
      return;
    }
    listEvents()
      .then((rows) => setEvents(rows.filter((event) => !event.past).slice(0, 3)))
      .catch(() => setEvents(data.events));
    listAnnouncements()
      .then((rows) => setNews(rows.slice(0, 3)))
      .catch(() => setNews(data.announcements));
  }, [ready, me?.role, data.events, data.announcements]);

  return (
    <div>
      <section className="relative">
        <div className="sticky top-0 z-0 h-[100cqh] overflow-hidden bg-ink">
          {hero ? <MediaImage src={hero.src} alt={hero.caption} className="absolute inset-0 h-full w-full object-cover" /> : null}
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/55 to-ink/10" />
        </div>
        <div className="relative z-10 -mt-[100cqh]">
          <div className="relative h-[100cqh]">
            <HeroTexts texts={data.welcome.hero} />
          </div>
          <div className="flex h-[100cqh] items-center px-4">
            <div className="mx-auto w-full max-w-2xl rounded-3xl border border-ink/10 bg-card p-5 shadow-card md:p-8">
              <p className="font-script text-3xl text-primary">{data.welcome.kicker}</p>
              <h2 className="mt-1 text-3xl font-extrabold tracking-tight">{data.welcome.title}</h2>
              <p className="mt-3 whitespace-pre-wrap text-base text-muted">{data.welcome.body}</p>
            </div>
          </div>
        </div>
      </section>
      <div className="mx-auto w-full max-w-6xl px-4 pb-8">
      <section>
        <div className="rounded-3xl border border-ink/10 bg-card p-5 shadow-card md:max-w-sm">
          <h2 className="text-sm font-bold uppercase tracking-wide text-primary">Neste samling</h2>
          <div className="mt-3">
            {events[0] ? (
              <EventCard event={events[0]} />
            ) : (
              <p className="text-muted">Ingen kommende samlinger er lagt inn ennå.</p>
            )}
          </div>
          <Link to="/kalender" className="mt-4 inline-flex min-h-11 items-center text-sm font-bold text-primary">
            Se kalenderen
          </Link>
        </div>
      </section>

      <section className="mt-10">
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="text-2xl font-extrabold">Kommende</h2>
          <Link to="/kalender" className="text-sm font-bold text-primary">
            Alle
          </Link>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      </section>

      <section className="mt-10">
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="text-2xl font-extrabold">Siste nytt</h2>
          <Link to="/nyheter" className="text-sm font-bold text-primary">
            Nyhetsstrøm
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {news.map((item) => (
            <NewsCard key={item.id} item={item} />
          ))}
        </div>
      </section>

      {gallery.length > 0 ? (
        <section className="mt-10">
          <h2 className="mb-4 text-2xl font-extrabold">Fra samlingene</h2>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {gallery.map((photo) => (
              <li key={photo.id} className="overflow-hidden rounded-3xl bg-card">
                <MediaImage src={photo.src} alt={photo.caption} className="aspect-square w-full object-cover" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <HomeResources initial={data.resources} />
      <SiteFooter />
      </div>
    </div>
  );
}
