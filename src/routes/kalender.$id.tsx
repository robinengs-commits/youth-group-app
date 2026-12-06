import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MediaImage } from "@/components/media-image";
import { Alert, Button, Field, fieldClass, PageIntro } from "@/components/ui";
import { useMe } from "@/components/me";
import { canSee, seesFeed } from "@/lib/group/access";
import { formatDay, formatTimeRange, messageOf } from "@/lib/format";
import { getEvent } from "@/lib/group/events";
import { addRsvp, deleteRsvp, getEventManage } from "@/lib/group/rsvp";
import type { Rsvp, RsvpStatus } from "@/lib/group/types";

export const Route = createFileRoute("/kalender/$id")({
  loader: ({ params }) => getEvent({ data: params.id }),
  component: EventPage,
});

const STATUS: { id: RsvpStatus; label: string }[] = [
  { id: "kommer", label: "Kommer" },
  { id: "kanskje", label: "Kanskje" },
  { id: "kan-ikke", label: "Kan ikke" },
];

function EventPage() {
  const event = Route.useLoaderData();
  const { me, ready } = useMe();
  const canEdit = ready && canSee(me?.role, me?.access, "events");
  const visible = event ? event.audience === "alle" || seesFeed(me?.role, event.audience) || (event.audience === "skjult" && canEdit) : false;
  const [details, setDetails] = useState("");
  const [rsvps, setRsvps] = useState<Rsvp[]>([]);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<RsvpStatus>("kommer");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canEdit || !event) return;
    let cancel = false;
    getEventManage({ data: event.id })
      .then((data) => {
        if (cancel || !data) return;
        setDetails(data.event.details);
        setRsvps(data.rsvps);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(messageOf(err));
      });
    return () => {
      cancel = true;
    };
  }, [canEdit, event]);

  if (!event) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <h1 className="text-2xl font-extrabold">Fant ikke arrangementet</h1>
        <Link to="/kalender" className="mt-4 inline-flex min-h-11 items-center font-bold text-primary">
          Tilbake til kalenderen
        </Link>
      </div>
    );
  }

  if (event.audience !== "alle" && !ready) {
    return <div className="mx-auto max-w-xl px-4 py-10 text-muted">Laster…</div>;
  }

  if (!visible) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <h1 className="text-2xl font-extrabold">Fant ikke arrangementet</h1>
        <Link to="/kalender" className="mt-4 inline-flex min-h-11 items-center font-bold text-primary">
          Tilbake til kalenderen
        </Link>
      </div>
    );
  }

  const date = formatDay(event.startsOn);

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    if (!event) return;
    setBusy(true);
    setError(null);
    try {
      await addRsvp({ data: { eventId: event.id, name, status, note } });
      const data = await getEventManage({ data: event.id });
      if (data) setRsvps(data.rsvps);
      setName("");
      setNote("");
      setStatus("kommer");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(id: number) {
    if (!event) return;
    setError(null);
    try {
      await deleteRsvp({ data: id });
      setRsvps((list) => list.filter((row) => row.id !== id));
    } catch (err) {
      setError(messageOf(err));
    }
  }

  const counts = {
    kommer: rsvps.filter((row) => row.status === "kommer").length,
    kanskje: rsvps.filter((row) => row.status === "kanskje").length,
    "kan-ikke": rsvps.filter((row) => row.status === "kan-ikke").length,
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:py-8">
      <Link to="/kalender" className="text-sm font-bold text-primary">
        Kalender
      </Link>
      <article className="mt-3 overflow-hidden rounded-3xl border border-ink/10 bg-card shadow-card">
        {event.image ? <MediaImage src={event.image} alt="" className="max-h-96 w-full object-cover" /> : null}
        <div className="p-5 md:p-7">
          <p className="font-script text-3xl text-primary">{date.long}</p>
          <h1 className="text-3xl font-extrabold md:text-4xl">{event.title}</h1>
          <p className="mt-2 font-bold tabular-nums text-ink">
            {formatTimeRange(event.startsAt, event.endsAt)}
          </p>
          <p className="text-muted">{event.location}</p>
          <p className="mt-4 whitespace-pre-wrap text-base">{event.summary}</p>
        </div>
      </article>

      {canEdit ? (
        <section className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div className="rounded-3xl border border-ink/10 bg-card p-5">
            <h2 className="text-lg font-extrabold">For ledere</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{details || "Ingen interne notater."}</p>
            <Link to="/ledelse/arrangementer" className="mt-4 inline-flex min-h-11 items-center text-sm font-bold text-primary">
              Rediger arrangementet
            </Link>
          </div>
          <div className="rounded-3xl border border-ink/10 bg-card p-5">
            <h2 className="text-lg font-extrabold">Påmelding</h2>
            <p className="mt-1 text-sm text-muted">
              {counts.kommer} kommer · {counts.kanskje} kanskje · {counts["kan-ikke"]} kan ikke
            </p>
            <form onSubmit={onAdd} className="mt-4 space-y-3">
              <Field label="Navn">
                <input className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
              <Field label="Status">
                <select className={fieldClass} value={status} onChange={(e) => setStatus(e.target.value as RsvpStatus)}>
                  {STATUS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Notat (valgfritt)">
                <input className={fieldClass} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              {error ? <Alert>{error}</Alert> : null}
              <Button type="submit" disabled={busy}>
                {busy ? "Lagrer…" : "Legg til"}
              </Button>
            </form>
            <ul className="mt-4 space-y-2">
              {rsvps.map((row) => (
                <li key={row.id} className="flex items-start justify-between gap-3 rounded-2xl bg-paper px-3 py-3">
                  <span>
                    <span className="block font-bold">{row.name}</span>
                    <span className="text-sm text-muted">
                      {STATUS.find((item) => item.id === row.status)?.label}
                      {row.note ? ` · ${row.note}` : ""}
                    </span>
                  </span>
                  <button type="button" className="min-h-11 text-sm font-bold text-muted" onClick={() => onDelete(row.id)}>
                    Fjern
                  </button>
                </li>
              ))}
              {rsvps.length === 0 ? <li className="text-sm text-muted">Ingen er ført opp ennå.</li> : null}
            </ul>
          </div>
        </section>
      ) : null}
    </div>
  );
}
