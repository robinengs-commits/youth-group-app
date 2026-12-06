import type { FeedLevel } from "./access.ts";

export const PAST_UNPUBLISHED =
  "Datoen har passert, så innlegget forblir upublisert. Endre datoen til i dag eller senere for å publisere det.";

/** Calendar date in Europe/Oslo (CET/CEST). `now` is injectable for tests. */
export function osloTodayISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Oslo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) throw new Error("Fant ikke datoen");
  return `${year}-${month}-${day}`;
}

function calendarDay(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (month < 1 || month > 12 || day < 1) return "";
  const utc = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC maps years 0–99 onto 1900–1999.
  const fullYear = year < 100 ? utc.getUTCFullYear() - 1900 : utc.getUTCFullYear();
  if (fullYear !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) return "";
  return value;
}

/** Date-column values may be `YYYY-MM-DD` or a timestamp. Never use a UTC slice. */
export function normalizePostedOn(value: unknown): string {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : osloTodayISO(value);
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return calendarDay(trimmed);
  const iso = trimmed
    .replace(" ", "T")
    .replace(/([+-]\d{2})$/, "$1:00")
    .replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  const parsed = new Date(iso);
  if (!Number.isNaN(parsed.getTime())) return osloTodayISO(parsed);
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? calendarDay(match[1]) : "";
}

export function isNewsExpired(postedOn: string, today: string) {
  const posted = normalizePostedOn(postedOn);
  const day = normalizePostedOn(today);
  return Boolean(posted) && Boolean(day) && posted < day;
}

export function resolveNewsAudience(postedOn: string, requested: FeedLevel, today: string) {
  if (!isNewsExpired(postedOn, today)) {
    return { audience: requested, published: requested !== "skjult", reason: null as string | null };
  }
  return {
    audience: "skjult" as FeedLevel,
    published: false,
    reason: requested === "skjult" ? null : PAST_UNPUBLISHED,
  };
}

export function withOsloExpiry<T extends { postedOn: string; audience: FeedLevel; published: boolean; expired: boolean }>(
  items: T[],
  today: string,
): T[] {
  return items.map((item) => {
    if (!isNewsExpired(item.postedOn, today)) return { ...item, expired: false };
    return { ...item, expired: true, published: false };
  });
}
