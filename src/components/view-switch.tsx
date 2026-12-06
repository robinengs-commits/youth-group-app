import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useMe, PREVIEW_LEVELS, type PreviewLevel } from "@/components/me";
import { roleName } from "@/lib/group/access";

const LEVELS: { id: PreviewLevel; hint: string; dot: string }[] = [
  { id: "guest", hint: "Offentlig side", dot: "bg-muted" },
  { id: "pending", hint: "Innlogget, uten tilgang", dot: "bg-warm" },
  { id: "leader", hint: "Første lederrolle", dot: "bg-primary" },
  { id: "guide", hint: "Andre lederrolle", dot: "bg-[#c47b4a]" },
  { id: "helper", hint: "Tredje lederrolle", dot: "bg-[#6b5b95]" },
  { id: "admin", hint: "Ser alt", dot: "bg-ink" },
];

export function ViewSwitch() {
  const { account, preview, setPreview } = useMe();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = PREVIEW_LEVELS.includes(preview as PreviewLevel) ? (preview as PreviewLevel) : "admin";
  const active = LEVELS.find((level) => level.id === current) ?? LEVELS[5];
  const labelFor = (id: PreviewLevel) => (id === "guest" ? "Besøkende" : roleName(id, account?.access));

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!account || account.role !== "admin") return null;

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Visning: ${labelFor(active.id)}. Bytt tilgangsnivå`}
        onClick={() => setOpen((value) => !value)}
        className={`size-11 rounded-full ring-offset-2 ring-offset-card ${active.dot} ${open ? "ring-2 ring-primary" : ""}`}
      />
      {open ? (
        <div
          role="menu"
          aria-label="Forhåndsvis tilgangsnivå"
          className="absolute right-0 z-30 mt-2 w-64 rounded-3xl border border-ink/10 bg-card p-2 shadow-card"
        >
          <p className="px-3 py-2 text-xs font-bold tracking-wide text-muted">Se siden som</p>
          {LEVELS.map((level) => {
            const selected = level.id === current;
            return (
              <button
                key={level.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => {
                  setPreview(level.id);
                  setOpen(false);
                }}
                className={`flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left ${selected ? "bg-paper" : "hover:bg-paper"}`}
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-full text-on-ink ${level.dot}`}>
                  {selected ? <Check className="size-4" aria-hidden="true" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">{labelFor(level.id)}</span>
                  <span className="block text-xs text-muted">{level.hint}</span>
                </span>
              </button>
            );
          })}
          <p className="px-3 py-2 text-xs text-muted">Bare en forhåndsvisning. Den ekte rollen din endres ikke.</p>
        </div>
      ) : null}
    </div>
  );
}
