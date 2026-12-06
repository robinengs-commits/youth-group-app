import { Link } from "@tanstack/react-router";
import { MediaImage } from "@/components/media-image";
import { formatDay, formatTimeRange } from "@/lib/format";
import type { Announcement, PublicEvent } from "@/lib/group/types";

export function EventCard({ event }: { event: PublicEvent }) {
  const date = formatDay(event.startsOn);
  return (
    <Link
      to="/kalender/$id"
      params={{ id: String(event.id) }}
      className="flex gap-4 rounded-3xl border border-ink/10 bg-card p-4 shadow-card transition hover:-translate-y-0.5"
    >
      <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
        <span className="text-center leading-none">
          <span className="block text-xs font-bold uppercase">{date.month}</span>
          <span className="block text-2xl font-extrabold tabular-nums">{date.day}</span>
        </span>
      </div>
      <span className="min-w-0">
        <span className="block font-extrabold text-ink">{event.title}</span>
        <span className="mt-0.5 block text-sm text-muted">
          {date.weekday} · {formatTimeRange(event.startsAt, event.endsAt)}
        </span>
        <span className="block truncate text-sm text-muted">{event.location}</span>
      </span>
    </Link>
  );
}

export function NewsCard({ item }: { item: Announcement }) {
  const date = formatDay(item.postedOn);
  return (
    <Link
      to="/nyheter"
      hash={`kunngjoring-${item.id}`}
      className="overflow-hidden rounded-3xl border border-ink/10 bg-card shadow-card"
    >
      {item.image ? <MediaImage src={item.image} alt="" className="h-40 w-full object-cover" /> : null}
      <span className="block p-4">
        <span className="text-xs font-bold uppercase tracking-wide text-primary">{date.long}</span>
        <span className="mt-1 block text-lg font-extrabold text-ink">{item.title}</span>
        <span className="mt-1 line-clamp-3 block text-sm text-muted">{item.body}</span>
      </span>
    </Link>
  );
}
