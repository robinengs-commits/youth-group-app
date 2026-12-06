import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { HeroFrame } from "@/components/hero-frame";
import { MediaImage } from "@/components/media-image";
import { LeaderGate, LeaderLayout } from "@/components/leader";
import { Alert, Button, Field, fieldClass, LoadingBlock, PageIntro } from "@/components/ui";
import { messageOf } from "@/lib/format";
import { compressImage } from "@/lib/images";
import { deletePhoto, getHome, savePhoto, setHero, updateWelcome } from "@/lib/group/front";
import type { HeroStyle, HeroText, Photo, Welcome } from "@/lib/group/types";

export const Route = createFileRoute("/ledelse/forside")({
  head: () => ({ meta: [{ title: "Forside · Your Group" }] }),
  component: () => (
    <LeaderGate perm="front">
      <FrontPage />
    </LeaderGate>
  ),
});

const COLORS = ["#f7fbff", "#1f78e8", "#142033", "#9a4d12", "#f4f7fb"];
const STYLES: { id: HeroStyle; label: string }[] = [
  { id: "script", label: "Håndskrift" },
  { id: "title", label: "Tittel" },
  { id: "text", label: "Brødtekst" },
  { id: "chip", label: "Merke" },
];

function FrontPage() {
  const [welcome, setWelcome] = useState<Welcome | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [textOpen, setTextOpen] = useState(false);
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  async function reload() {
    const home = await getHome();
    setWelcome(home.welcome);
    setPhotos(home.photos);
    setSelected((current) => current ?? home.welcome.hero[0]?.id ?? null);
  }

  useEffect(() => {
    reload().catch((err: unknown) => setError(messageOf(err)));
  }, []);

  function patchText(id: string, patch: Partial<HeroText>) {
    setWelcome((current) =>
      current
        ? { ...current, hero: current.hero.map((item) => (item.id === id ? { ...item, ...patch } : item)) }
        : current,
    );
  }

  async function onWelcome(e: FormEvent) {
    e.preventDefault();
    if (!welcome) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      await updateWelcome({ data: welcome });
      setStatus("Forsiden er oppdatert");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const hero = photos.find((photo) => photo.placement === "hero") ?? photos[0] ?? null;
  const active = welcome?.hero.find((item) => item.id === selected) ?? null;

  return (
    <LeaderLayout>
      <PageIntro title="Forside">
        Forhåndsvisningen øverst er forsiden. Dra teksten på bildet, bytt farge, og skriv ny tekst. Husk å lagre.
      </PageIntro>
      {!welcome ? <LoadingBlock /> : null}
      {welcome ? (
        <form onSubmit={onWelcome} className="space-y-4">
          <div className="overflow-hidden rounded-3xl border border-ink/10 shadow-card">
            <HeroFrame
              src={hero?.src ?? null}
              alt={hero?.caption ?? ""}
              texts={welcome.hero}
              editable
              selectedId={selected}
              onSelect={(id) => {
                setSelected(id);
                setTextOpen(true);
              }}
              onMove={(id, x, y) => patchText(id, { x, y })}
            />
          </div>

          <div className="space-y-3 rounded-3xl border border-ink/10 bg-card p-4 shadow-card md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-2 text-lg font-extrabold"
                aria-expanded={textOpen}
                onClick={() => setTextOpen((open) => !open)}
              >
                <span className={`inline-block transition ${textOpen ? "rotate-90" : ""}`} aria-hidden="true">
                  ›
                </span>
                Tekst på bildet
              </button>
              <Button
                type="button"
                variant="quiet"
                onClick={() => {
                  if (welcome.hero.length >= 16) return;
                  const id = `tekst-${Date.now()}`;
                  const next: HeroText = {
                    id,
                    text: "Ny tekst",
                    x: 20,
                    y: 40,
                    color: "#f7fbff",
                    style: "text",
                  };
                  setWelcome({ ...welcome, hero: [...welcome.hero, next] });
                  setSelected(id);
                  setTextOpen(true);
                }}
              >
                Ny tekst
              </Button>
            </div>
            {textOpen && active ? (
              <>
                <Field label="Tekst">
                  <textarea
                    className={fieldClass}
                    rows={3}
                    value={active.text}
                    onChange={(e) => patchText(active.id, { text: e.target.value })}
                    required
                  />
                </Field>
                <div>
                  <p className="text-sm font-bold">Farge</p>
                  <span className="mt-1.5 flex flex-wrap items-center gap-2">
                    <input
                      type="color"
                      className="h-11 w-14 cursor-pointer rounded-xl border border-ink/10 bg-card"
                      value={active.color}
                      onChange={(e) => patchText(active.id, { color: e.target.value })}
                      aria-label="Velg farge"
                    />
                    {COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={color}
                        className={`size-8 rounded-full border border-ink/15 ${active.color === color ? "ring-2 ring-primary ring-offset-2" : ""}`}
                        style={{ background: color }}
                        onClick={() => patchText(active.id, { color })}
                      />
                    ))}
                  </span>
                </div>
                <Field label="Utseende">
                  <select
                    className={fieldClass}
                    value={active.style}
                    onChange={(e) => patchText(active.id, { style: e.target.value as HeroStyle })}
                  >
                    {STYLES.map((style) => (
                      <option key={style.id} value={style.id}>
                        {style.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Button
                  type="button"
                  variant="quiet"
                  disabled={welcome.hero.length < 2}
                  onClick={() => {
                    const heroTexts = welcome.hero.filter((item) => item.id !== active.id);
                    setWelcome({ ...welcome, hero: heroTexts });
                    setSelected(heroTexts[0]?.id ?? null);
                  }}
                >
                  Fjern denne teksten
                </Button>
              </>
            ) : textOpen ? (
              <p className="text-sm text-muted">Trykk på en tekst i bildet for å endre den.</p>
            ) : null}
          </div>

          <div className="space-y-3 rounded-3xl border border-ink/10 bg-card p-4 shadow-card md:p-5">
            <h2 className="text-lg font-extrabold">Tekst under bildet</h2>
            <Field label="Linje over overskriften">
              <input
                className={fieldClass}
                value={welcome.kicker}
                onChange={(e) => setWelcome({ ...welcome, kicker: e.target.value })}
                required
              />
            </Field>
            <Field label="Overskrift">
              <input
                className={fieldClass}
                value={welcome.title}
                onChange={(e) => setWelcome({ ...welcome, title: e.target.value })}
                required
              />
            </Field>
            <Field label="Tekst">
              <textarea
                className={fieldClass}
                rows={5}
                value={welcome.body}
                onChange={(e) => setWelcome({ ...welcome, body: e.target.value })}
                required
              />
            </Field>
          </div>
          {error ? <Alert>{error}</Alert> : null}
          {status ? <p className="text-sm font-bold text-primary">{status}</p> : null}
          <Button type="submit" disabled={busy}>
            {busy ? "Lagrer…" : "Lagre forside"}
          </Button>
        </form>
      ) : null}
      <form
        className="mt-6 space-y-3 rounded-3xl border border-ink/10 bg-card p-4 md:p-5"
        onSubmit={(e) => e.preventDefault()}
      >
        <h2 className="text-lg font-extrabold">Last opp bilde</h2>
        <Field label="Bildetekst">
          <input className={fieldClass} value={caption} onChange={(e) => setCaption(e.target.value)} />
        </Field>
        <input
          className="block w-full text-sm"
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setError(null);
            try {
              const image = await compressImage(file);
              await savePhoto({ data: { caption, image } });
              setCaption("");
              await reload();
            } catch (err) {
              setError(messageOf(err));
            }
          }}
        />
      </form>
      <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
        {photos.map((photo) => (
          <li key={photo.id} className="overflow-hidden rounded-3xl border border-ink/10 bg-card">
            <MediaImage src={photo.src} alt={photo.caption} className="aspect-square w-full object-cover" />
            <div className="space-y-2 p-3">
              <p className="text-sm font-bold">{photo.placement === "hero" ? "Forsidebilde" : photo.caption || "Uten tekst"}</p>
              {photo.placement !== "hero" ? (
                <Button
                  type="button"
                  variant="quiet"
                  className="w-full"
                  onClick={async () => {
                    await setHero({ data: photo.id });
                    await reload();
                  }}
                >
                  Bruk som forside
                </Button>
              ) : null}
              {confirmId === photo.id ? (
                <Button
                  type="button"
                  variant="ink"
                  className="w-full"
                  onClick={async () => {
                    await deletePhoto({ data: photo.id });
                    setConfirmId(null);
                    await reload();
                  }}
                >
                  Bekreft sletting
                </Button>
              ) : (
                <Button type="button" variant="quiet" className="w-full" onClick={() => setConfirmId(photo.id)}>
                  Slett
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </LeaderLayout>
  );
}
