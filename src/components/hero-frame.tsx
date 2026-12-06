import { useRef } from "react";
import { MediaImage } from "@/components/media-image";
import type { HeroText } from "@/lib/group/types";

const LOOK: Record<HeroText["style"], string> = {
  script: "font-script text-4xl leading-none md:text-5xl",
  title: "text-4xl font-extrabold leading-none tracking-tight md:text-6xl",
  text: "max-w-xs text-sm font-semibold leading-snug sm:max-w-md sm:text-base md:text-lg",
  chip: "rounded-full bg-ink/35 px-3 py-1.5 text-xs font-bold sm:text-sm",
};

function clamp(n: number) {
  return Math.min(92, Math.max(0, Math.round(n * 10) / 10));
}

export function HeroTexts({ texts }: { texts: HeroText[] }) {
  return (
    <>
      {texts.map((item) => {
        const Tag = item.style === "title" ? "h1" : "p";
        return (
          <Tag
            key={item.id}
            className={`absolute max-w-[70%] text-left ${LOOK[item.style]}`}
            style={{ left: `${item.x}%`, top: `${item.y}%`, color: item.color }}
          >
            {item.text}
          </Tag>
        );
      })}
    </>
  );
}

export function HeroFrame({
  src,
  alt,
  texts,
  editable = false,
  fill = false,
  selectedId,
  onSelect,
  onMove,
}: {
  src: string | null;
  alt: string;
  texts: HeroText[];
  editable?: boolean;
  fill?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onMove?: (id: string, x: number, y: number) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; ox: number; oy: number } | null>(null);

  function place(id: string, clientX: number, clientY: number) {
    const box = frame.current?.getBoundingClientRect();
    const current = drag.current;
    if (!box || !current || current.id !== id || !onMove) return;
    const x = ((clientX - current.ox - box.left) / box.width) * 100;
    const y = ((clientY - current.oy - box.top) / box.height) * 100;
    onMove(id, clamp(x), clamp(y));
  }

  return (
    <div
      ref={frame}
      className={`relative overflow-hidden bg-ink text-on-ink ${fill ? "h-full min-h-full" : "min-h-72 sm:min-h-96 md:min-h-hero"}`}
    >
      {src ? <MediaImage src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" /> : null}
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/55 to-ink/10" />
      {editable ? (
        texts.map((item) => {
          const selected = item.id === selectedId;
          return (
            <button
              key={item.id}
              type="button"
              className={`absolute max-w-[70%] cursor-grab touch-none select-none text-left active:cursor-grabbing ${LOOK[item.style]} ${selected ? "rounded-xl ring-2 ring-primary ring-offset-2 ring-offset-transparent" : ""}`}
              style={{ left: `${item.x}%`, top: `${item.y}%`, color: item.color }}
              aria-label={`Flytt ${item.text}`}
              onPointerDown={(e) => {
                const box = frame.current?.getBoundingClientRect();
                if (!box) return;
                onSelect?.(item.id);
                drag.current = {
                  id: item.id,
                  ox: e.clientX - (box.left + (item.x / 100) * box.width),
                  oy: e.clientY - (box.top + (item.y / 100) * box.height),
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!drag.current || drag.current.id !== item.id) return;
                place(item.id, e.clientX, e.clientY);
              }}
              onPointerUp={() => {
                drag.current = null;
              }}
            >
              {item.text}
            </button>
          );
        })
      ) : (
        <HeroTexts texts={texts} />
      )}
    </div>
  );
}
