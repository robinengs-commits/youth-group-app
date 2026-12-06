import { useEffect, useState, type FormEvent } from "react";
import { FeedSelect } from "@/components/feed-select";
import { MediaImage } from "@/components/media-image";
import { Alert, Button, Field, fieldClass } from "@/components/ui";
import { formatDay, messageOf, validISODate } from "@/lib/format";
import { compressImage } from "@/lib/images";
import type { FeedLevel } from "@/lib/group/access";
import { PAST_UNPUBLISHED, isNewsExpired } from "@/lib/group/news-status";
import type { Announcement } from "@/lib/group/types";

export const DISCARD_CHANGES = "Du har ulagrede endringer. Vil du lukke uten å lagre?";
export const DATE_REQUIRED = "Skriv inn en dato.";
export const STAYS_UNPUBLISHED = "Innlegget forblir upublisert til du velger synlighet.";

type FormState = {
  id: number | null;
  title: string;
  body: string;
  postedOn: string;
  image: string | null;
  audience: FeedLevel;
};

export type NewsPublishResult = {
  audience: FeedLevel;
  published: boolean;
  reason: string | null;
  expired: boolean;
};

function blank(today: string): FormState {
  return { id: null, title: "", body: "", postedOn: today, image: null, audience: "skjult" };
}

function sameForm(a: FormState, b: FormState) {
  return a.title === b.title && a.body === b.body && a.postedOn === b.postedOn && a.image === b.image && a.audience === b.audience;
}

function fromItem(item: Announcement): FormState {
  return {
    id: item.id,
    title: item.title,
    body: item.body,
    postedOn: item.postedOn,
    image: item.image,
    audience: item.audience,
  };
}

export function NewsBoard({
  items,
  today,
  loadError,
  onPublish,
  onSave,
  onDelete,
}: {
  items: Announcement[];
  today: string;
  loadError?: string | null;
  onPublish: (id: number, audience: FeedLevel) => Promise<NewsPublishResult>;
  onSave: (form: FormState) => Promise<{ reason: string | null }>;
  onDelete: (id: number) => Promise<void>;
}) {
  const [rows, setRows] = useState(items);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [form, setForm] = useState<FormState>(() => blank(today));
  const [baseline, setBaseline] = useState<FormState>(() => blank(today));
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  useEffect(() => {
    setRows(items);
  }, [items]);

  function dirty() {
    return !sameForm(form, baseline);
  }

  function discard() {
    setEditing(null);
    setConfirmId(null);
    const next = blank(today);
    setForm(next);
    setBaseline(next);
  }

  function askDiscard() {
    if (!dirty()) {
      discard();
      return true;
    }
    if (!window.confirm(DISCARD_CHANGES)) return false;
    discard();
    return true;
  }

  function openCard(item: Announcement) {
    if (editing === item.id) {
      askDiscard();
      return;
    }
    if (editing !== null && !askDiscard()) return;
    const next = fromItem(item);
    setForm(next);
    setBaseline(next);
    setEditing(item.id);
    setConfirmId(null);
  }

  function openNew() {
    if (editing !== null && !askDiscard()) return;
    const next = blank(today);
    setForm(next);
    setBaseline(next);
    setEditing("new");
    setConfirmId(null);
  }

  function setPostedOn(postedOn: string) {
    setForm((current) => ({ ...current, postedOn }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validISODate(form.postedOn)) return;
    setBusy(true);
    setNotice(null);
    try {
      const saved = await onSave(form);
      if (saved.reason) setNotice(saved.reason);
      discard();
    } catch (err) {
      setNotice(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function changeAudience(id: number, audience: FeedLevel) {
    const current = rows.find((item) => item.id === id);
    if (!current || isNewsExpired(current.postedOn, today) || current.expired) return;
    setNotice(null);
    try {
      const result = await onPublish(id, audience);
      setRows((list) =>
        list.map((item) =>
          item.id === id
            ? { ...item, audience: result.audience, published: result.published, expired: result.expired }
            : item,
        ),
      );
      if (result.reason) setNotice(result.reason);
    } catch (err) {
      setNotice(messageOf(err));
    }
  }

  function pickAudience(item: Announcement, audience: FeedLevel) {
    if (editing === item.id) {
      setForm((current) => ({ ...current, audience }));
      return;
    }
    void changeAudience(item.id, audience);
  }

  const editor = (pastDate: boolean) => {
    const dateOk = validISODate(form.postedOn);
    return (
    <form onSubmit={onSubmit} className="mt-3 space-y-3 border-t border-ink/10 pt-3">
      <Field label="Tittel">
        <input className={fieldClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
      </Field>
      <Field label="Tekst">
        <textarea className={fieldClass} rows={5} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required />
      </Field>
      <Field label="Dato">
        <input className={fieldClass} type="date" value={form.postedOn} onChange={(e) => setPostedOn(e.target.value)} required />
        {!dateOk ? <p className="mt-2 text-sm text-muted">{DATE_REQUIRED}</p> : null}
        {dateOk && pastDate ? <p className="mt-2 text-sm text-muted">{PAST_UNPUBLISHED}</p> : null}
        {dateOk && !pastDate && form.audience === "skjult" ? <p className="mt-2 text-sm text-muted">{STAYS_UNPUBLISHED}</p> : null}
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
              setNotice(messageOf(err));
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
        <Button type="button" variant="quiet" onClick={() => askDiscard()}>
          Lukk
        </Button>
        {form.id && confirmId === form.id ? (
          <Button
            type="button"
            variant="ink"
            onClick={async () => {
              await onDelete(form.id!);
              setConfirmId(null);
              discard();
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
  };

  const banner = notice || loadError;

  return (
    <div>
      {banner ? <Alert>{banner}</Alert> : null}
      <Button type="button" className="mb-4" onClick={openNew} disabled={!today}>
        Ny kunngjøring
      </Button>
      <ul className="space-y-3">
        {editing === "new" ? (
          <li className="rounded-3xl border border-ink/10 bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold">Ny kunngjøring</h2>
              <FeedSelect
                value={isNewsExpired(form.postedOn, today) ? "skjult" : form.audience}
                disabled={isNewsExpired(form.postedOn, today)}
                onChange={(audience) => setForm({ ...form, audience })}
              />
            </div>
            {editor(isNewsExpired(form.postedOn, today))}
          </li>
        ) : null}
        {rows.map((item) => {
          const open = editing === item.id;
          const rawDate = open ? form.postedOn : item.postedOn;
          const dateOk = validISODate(rawDate);
          const past = open ? dateOk && isNewsExpired(form.postedOn, today) : isNewsExpired(item.postedOn, today) || item.expired;
          const shown = past ? "skjult" : open ? form.audience : item.audience;
          return (
            <li key={item.id} className="rounded-3xl border border-ink/10 bg-card p-4">
              <div className="flex items-start gap-3">
                <button type="button" className="min-w-0 flex-1 py-2 text-left" onClick={() => openCard(item)}>
                  <h3 className="font-extrabold">{item.title}</h3>
                  {past && dateOk ? (
                    <p className="mt-1 text-xs font-bold uppercase tracking-wide text-primary">Utløpt · {formatDay(rawDate).long}</p>
                  ) : null}
                  <p className="line-clamp-2 text-sm text-muted">{item.body}</p>
                </button>
                <FeedSelect value={shown} disabled={past} onChange={(audience) => pickAudience(item, audience)} />
              </div>
              {past && !open ? <p className="mt-2 text-sm text-muted">{PAST_UNPUBLISHED}</p> : null}
              {open ? editor(past) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
