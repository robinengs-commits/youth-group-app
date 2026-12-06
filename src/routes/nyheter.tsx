import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MediaImage } from "@/components/media-image";
import { PageIntro } from "@/components/ui";
import { SiteFooter } from "@/components/layout";
import { useMe } from "@/components/me";
import { formatDay } from "@/lib/format";
import { listAnnouncements } from "@/lib/group/news";
import { canSee, roleRank } from "@/lib/group/access";

export const Route = createFileRoute("/nyheter")({
  head: () => ({ meta: [{ title: "Nyheter · Your Group" }] }),
  loader: () => listAnnouncements(),
  component: NewsPage,
});

function NewsPage() {
  const loaded = Route.useLoaderData();
  const { me, ready } = useMe();
  const [items, setItems] = useState(loaded);
  const canEdit = canSee(me?.role, me?.access, "news");

  useEffect(() => {
    if (!ready || roleRank(me?.role) < 1) {
      setItems(loaded);
      return;
    }
    listAnnouncements().then(setItems).catch(() => setItems(loaded));
  }, [ready, me?.role, loaded]);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:py-8">
      <PageIntro eyebrow="Your Group" title="Nyheter" />
      {canEdit ? (
        <Link
          to="/ledelse/nyheter"
          className="mb-6 inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-bold text-on-primary"
        >
          Skriv kunngjøring
        </Link>
      ) : null}
      <div className="space-y-6">
        {items.map((item) => {
          const date = formatDay(item.postedOn);
          return (
            <article
              id={`kunngjoring-${item.id}`}
              key={item.id}
              className="scroll-mt-6 overflow-hidden rounded-3xl border border-ink/10 bg-card shadow-card"
            >
              {item.image ? <MediaImage src={item.image} alt="" className="max-h-80 w-full object-cover" /> : null}
              <div className="p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-primary">{date.long}</p>
                <h2 className="mt-1 text-2xl font-extrabold">{item.title}</h2>
                <p className="mt-3 whitespace-pre-wrap text-base text-ink">{item.body}</p>
              </div>
            </article>
          );
        })}
        {items.length === 0 ? <p className="text-muted">Ingen kunngjøringer ennå.</p> : null}
      </div>
      <SiteFooter />
    </div>
  );
}
