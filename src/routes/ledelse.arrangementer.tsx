import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LeaderGate, LeaderLayout } from "@/components/leader";
import { FeedSelect } from "@/components/feed-select";
import { MediaImage } from "@/components/media-image";
import { useMe } from "@/components/me";
import { Alert, Button, Field, fieldClass, PageIntro } from "@/components/ui";
import { formatDay, messageOf } from "@/lib/format";
import { compressImage } from "@/lib/images";
import { deleteEvent, listLeaderEvents, saveEvent, setEventAudience } from "@/lib/group/events";
import type { Audience, LeaderEvent } from "@/lib/group/types";

export const Route = createFileRoute("/ledelse/arrangementer")({
  head: () => ({ meta: [{ title: "Arrangementer · Åkerblink" }] }),
  component: () => (
    <LeaderGate perm="events">
      <EventsAdmin />
    </LeaderGate>
  ),
});

type FormState = {
  id: number | null;
  title: string;
  startsOn: string;
  startsAt: string;
  endsAt: string;
  location: string;
  summary: string;
  details: string;
  image: string | null;
  audience: Audience;
};

const selectClass = "h-11 max-w-36 shrink-0 rounded-2xl border border-ink/15 bg-card px-2 text-sm font-bold";

function blank(): FormState {
  return {
    id: null,
    title: "",
    startsOn: "",
    startsAt: "18:00",
    endsAt: "21:00",
    location: "Åkerblink-huset, Tunveien 8, Nygrend",
    summary: "",
    details: "",
    image: null,
    audience: "skjult",
  };
}

function asAudience(value: string): Audience {
  return value === "helper" || value === "guide" || value === "leader" || value === "skjult" ? value : "alle";
}

function EventsAdmin() {
  const { me } = useMe();
  const [events, setEvents] = useState<LeaderEvent[]>([]);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [form, setForm] = useState<FormState>(blank);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  async function reload() {
    setEvents(await listLeaderEvents());
  }

  useEffect(() => {
    reload().catch((err: unknown) => setError(messageOf(err)));
  }, []);

  function openCard(event: LeaderEvent) {
    if (editing === event.id) {
      setEditing(null);
      setConfirmId(null);
      return;
    }
    setForm({
      id: event.id,
      title: event.title,
      startsOn: event.startsOn,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      location: event.location,
      summary: event.summary,
      details: event.details,
      image: event.image,
      audience: event.audience,
    });
    setEditing(event.id);
    setConfirmId(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await saveEvent({ data: form });
      setEditing(null);
      setForm(blank());
      await reload();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function changeAudience(id: number, audience: Audience) {
    const previous = events;
    setEvents((list) => list.map((event) => (event.id === id ? { ...event, audience } : event)));
    if (form.id === id) setForm({ ...form, audience });
    try {
      await setEventAudience({ data: { id, audience } });
    } catch (err) {
      setEvents(previous);
      setError(messageOf(err));
    }
  }

  const editor = (
    <form onSubmit={onSubmit} className="mt-3 space-y-3 border-t border-ink/10 pt-3">
      <Field label="Tittel">
        <input className={fieldClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Dato">
          <input className={fieldClass} type="date" value={form.startsOn} onChange={(e) => setForm({ ...form, startsOn: e.target.value })} required />
        </Field>
        <Field label="Start">
          <input className={fieldClass} type="time" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} required />
        </Field>
        <Field label="Slutt">
          <input className={fieldClass} type="time" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
        </Field>
      </div>
      <Field label="Sted">
        <input className={fieldClass} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} required />
      </Field>
      <Field label="Kort tekst">
        <textarea className={fieldClass} rows={3} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} required />
      </Field>
      <Field label="Interne detaljer">
        <textarea className={fieldClass} rows={4} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} />
      </Field>
      <Field label="Bilde (valgfritt)">
        {form.image ? <MediaImage src={form.image} alt="" className="mb-2 h-36 w-full rounded-2xl object-cover" /> : null}
        <input
          className="block w-full text-sm"
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              setForm({ ...form, image: await compressImage(file) });
            } catch (err) {
              setError(messageOf(err));
            }
          }}
        />
        {form.image ? (
          <button type="button" className="mt-2 min-h-11 text-sm font-bold text-muted" onClick={() => setForm({ ...form, image: null })}>
            Fjern bilde
          </button>
        ) : null}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Lagrer…" : "Lagre"}
        </Button>
        {form.id ? (
          <Link
            to="/kalender/$id"
            params={{ id: String(form.id) }}
            className="inline-flex min-h-11 items-center rounded-full border border-ink/15 px-4 text-sm font-bold"
          >
            Påmelding
          </Link>
        ) : null}
        <Button
          type="button"
          variant="quiet"
          onClick={() => {
            setEditing(null);
            setForm(blank());
            setConfirmId(null);
          }}
        >
          Lukk
        </Button>
        {form.id && confirmId === form.id ? (
          <Button
            type="button"
            variant="ink"
            onClick={async () => {
              await deleteEvent({ data: form.id });
              setConfirmId(null);
              setEditing(null);
              setForm(blank());
              await reload();
            }}
          >
            Bekreft sletting
          </Button>
        ) : form.id ? (
          <Button type="button" variant="quiet" onClick={() => setConfirmId(form.id)}>
            Slett
          </Button>
        ) : null}
      </div>
    </form>
  );

  return (
    <LeaderLayout>
      <PageIntro title="Arrangementer" />
      {error ? <Alert>{error}</Alert> : null}
      <Button
        type="button"
        className="mb-4"
        onClick={() => {
          setForm(blank());
          setEditing("new");
          setConfirmId(null);
        }}
      >
        Nytt arrangement
      </Button>
      <ul className="space-y-3">
        {editing === "new" ? (
          <li className="rounded-3xl border border-ink/10 bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold">Nytt arrangement</h2>
              <FeedSelect access={me?.access} value={form.audience} onChange={(audience) => setForm({ ...form, audience })} />
            </div>
            {editor}
          </li>
        ) : null}
        {events.map((event) => {
          const date = formatDay(event.startsOn);
          return (
            <li key={event.id} className="rounded-3xl border border-ink/10 bg-card p-4">
              <div className="flex items-start gap-3">
                <button type="button" className="min-w-0 flex-1 py-2 text-left" onClick={() => openCard(event)}>
                  <p className="text-sm font-bold text-primary">
                    {date.long}
                    {event.past ? " · tidligere" : ""}
                  </p>
                  <h3 className="font-extrabold">{event.title}</h3>
                  <p className="text-sm text-muted">
                    {event.rsvpCount} påmeldt · {event.location}
                  </p>
                </button>
                <FeedSelect access={me?.access} value={event.audience} onChange={(audience) => void changeAudience(event.id, audience)} />
              </div>
              {editing === event.id ? editor : null}
            </li>
          );
        })}
      </ul>
    </LeaderLayout>
  );
}
