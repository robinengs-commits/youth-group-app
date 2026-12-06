import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { GripVertical } from "lucide-react";
import { FeedSelect } from "@/components/feed-select";
import { LeaderGate, LeaderLayout } from "@/components/leader";
import { useMe } from "@/components/me";
import { Alert, Button, Empty, Field, fieldClass, PageIntro } from "@/components/ui";
import { messageOf } from "@/lib/format";
import { readResourceFile } from "@/lib/images";
import {
  deleteResource,
  getResource,
  listResources,
  reorderResources,
  saveResource,
  setResourceAudience,
} from "@/lib/group/resources";
import type { ResourceAudience, ResourceItem } from "@/lib/group/types";

export const Route = createFileRoute("/ledelse/ressurser")({
  head: () => ({ meta: [{ title: "Ressurser · Your Group" }] }),
  component: () => (
    <LeaderGate perm="resources">
      <ResourcesPage />
    </LeaderGate>
  ),
});

type DraftFile = { name: string; mime: string; data: string } | "keep" | null;

type FormState = {
  id: number | null;
  title: string;
  description: string;
  link: string;
  note: string;
  file: DraftFile;
  fileLabel: string;
  audience: ResourceAudience;
};

function blank(): FormState {
  return { id: null, title: "", description: "", link: "", note: "", file: null, fileLabel: "", audience: "skjult" };
}

function asAudience(value: string): ResourceAudience {
  return value === "helper" || value === "guide" || value === "leader" || value === "skjult" ? value : "alle";
}

function ResourcesPage() {
  const { me } = useMe();
  const [items, setItems] = useState<ResourceItem[]>([]);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [form, setForm] = useState<FormState>(blank);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const itemsRef = useRef(items);
  const dragging = useRef<number | null>(null);
  itemsRef.current = items;

  async function reload() {
    setItems(await listResources());
  }

  useEffect(() => {
    reload().catch((err: unknown) => setError(messageOf(err)));
  }, []);

  function shift(fromId: number, toId: number) {
    setItems((list) => {
      const from = list.findIndex((item) => item.id === fromId);
      const to = list.findIndex((item) => item.id === toId);
      if (from < 0 || to < 0 || from === to) return list;
      const next = list.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      itemsRef.current = next;
      return next;
    });
  }

  function holdToDrag(event: ReactPointerEvent<HTMLButtonElement>, id: number) {
    event.preventDefault();
    const pointerId = event.pointerId;
    const startY = event.clientY;
    let armed = false;
    const timer = window.setTimeout(() => {
      armed = true;
      dragging.current = id;
      setDragId(id);
    }, 350);

    const end = () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (!armed) return;
      dragging.current = null;
      setDragId(null);
      void reorderResources({ data: itemsRef.current.map((item) => item.id) }).catch(async (err: unknown) => {
        setError(messageOf(err));
        await reload();
      });
    };

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!armed) {
        if (Math.abs(ev.clientY - startY) > 14) {
          window.clearTimeout(timer);
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", end);
          window.removeEventListener("pointercancel", end);
        }
        return;
      }
      ev.preventDefault();
      const cards = document.querySelectorAll<HTMLElement>("[data-resource]");
      for (const card of cards) {
        const box = card.getBoundingClientRect();
        if (ev.clientY < box.top || ev.clientY > box.bottom) continue;
        const over = Number(card.dataset.resource);
        if (over && over !== id) shift(id, over);
        break;
      }
    };

    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  async function openCard(id: number) {
    if (editing === id) {
      setEditing(null);
      setConfirmId(null);
      return;
    }
    setError(null);
    const full = await getResource({ data: id });
    if (!full) return;
    setForm({
      id: full.id,
      title: full.title,
      description: full.description,
      link: full.link ?? "",
      note: full.note,
      file: "keep",
      fileLabel: full.fileName ?? "",
      audience: full.audience,
    });
    setEditing(id);
    setConfirmId(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await saveResource({
        data: {
          id: form.id,
          title: form.title,
          description: form.description,
          link: form.link,
          note: form.note,
          file: form.file ?? (form.id ? "keep" : null),
          audience: form.audience,
        },
      });
      setEditing(null);
      setForm(blank());
      await reload();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function changeAudience(id: number, audience: ResourceAudience) {
    const previous = items;
    setItems((list) => list.map((item) => (item.id === id ? { ...item, audience } : item)));
    if (form.id === id) setForm({ ...form, audience });
    try {
      await setResourceAudience({ data: { id, audience } });
    } catch (err) {
      setItems(previous);
      setError(messageOf(err));
    }
  }

  const editor = (
    <form onSubmit={onSubmit} className="mt-3 space-y-3 border-t border-ink/10 pt-3">
      <Field label="Tittel">
        <input className={fieldClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
      </Field>
      <Field label="Kort beskrivelse">
        <input className={fieldClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </Field>
      <Field label="Lenke">
        <input className={fieldClass} type="url" placeholder="https://" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} />
      </Field>
      <Field label="Notat">
        <textarea className={fieldClass} rows={4} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
      </Field>
      <Field label="Fil (PDF, bilde eller tekst, maks 700 kB)">
        <input
          className="block w-full text-sm"
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp,text/plain"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              const packed = await readResourceFile(file);
              setForm({ ...form, file: packed, fileLabel: packed.name });
            } catch (err) {
              setError(messageOf(err));
            }
          }}
        />
        {form.fileLabel ? <p className="text-sm text-muted">Valgt: {form.fileLabel}</p> : null}
        {form.file ? (
          <button type="button" className="min-h-11 text-sm font-bold text-muted" onClick={() => setForm({ ...form, file: null, fileLabel: "" })}>
            Fjern fil
          </button>
        ) : null}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Lagrer…" : "Lagre"}
        </Button>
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
              await deleteResource({ data: form.id });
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
      <PageIntro title="Ressurser og notater" />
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
        Ny ressurs
      </Button>
      <ul className="space-y-3">
        {editing === "new" ? (
          <li className="rounded-3xl border border-ink/10 bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold">Ny ressurs</h2>
              <FeedSelect access={me?.access} value={form.audience} onChange={(audience) => setForm({ ...form, audience })} />
            </div>
            {editor}
          </li>
        ) : null}
        {items.map((item) => (
          <li
            key={item.id}
            data-resource={item.id}
            className={`rounded-3xl border border-ink/10 bg-card p-4 ${dragId === item.id ? "ring-2 ring-primary" : ""}`}
          >
            <div className="flex items-start gap-2">
              <button
                type="button"
                aria-label="Hold inne for å flytte"
                className="grid h-11 w-11 shrink-0 touch-none place-items-center rounded-2xl text-muted"
                onPointerDown={(e) => holdToDrag(e, item.id)}
                onContextMenu={(e) => e.preventDefault()}
              >
                <GripVertical className="size-5" aria-hidden="true" />
              </button>
              <button type="button" className="min-w-0 flex-1 py-2 text-left" onClick={() => void openCard(item.id).catch((err: unknown) => setError(messageOf(err)))}>
                <h3 className="font-extrabold">{item.title}</h3>
                {item.description ? <p className="text-sm text-muted">{item.description}</p> : null}
              </button>
              <FeedSelect access={me?.access} value={item.audience} onChange={(audience) => void changeAudience(item.id, audience)} />
            </div>
            {editing === item.id ? editor : null}
          </li>
        ))}
      </ul>
      {items.length === 0 && editing !== "new" ? (
        <div className="mt-6">
          <Empty title="Ingen ressurser ennå" />
        </div>
      ) : null}
    </LeaderLayout>
  );
}
