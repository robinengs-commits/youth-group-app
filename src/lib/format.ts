import { format, parseISO } from "date-fns";
import { nb } from "date-fns/locale";

export function validISODate(value: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = parseISO(value);
  return !Number.isNaN(d.getTime()) && format(d, "yyyy-MM-dd") === value;
}

export function formatDay(isoDate: string) {
  const raw = typeof isoDate === "string" && isoDate.length > 10 ? isoDate.slice(0, 10) : isoDate;
  if (!validISODate(raw)) return { day: "", month: "", weekday: "", long: "" };
  const d = parseISO(raw);
  return {
    day: format(d, "d"),
    month: format(d, "MMM", { locale: nb }).replace(".", ""),
    weekday: format(d, "EEEE", { locale: nb }),
    long: format(d, "EEEE d. MMMM", { locale: nb }),
  };
}

export function formatStamp(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return format(d, "d. MMM HH:mm", { locale: nb }).replace(".", "");
}

export function formatTimeRange(start: string, end: string) {
  return end ? `${start}–${end}` : start;
}

export function todayISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function messageOf(err: unknown) {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "object" && err && "message" in err && typeof err.message === "string"
        ? err.message
        : "";
  if (!raw) return "Noe gikk galt. Prøv igjen.";
  if (raw === "Unauthorized") return "Du må logge inn på nytt.";
  return raw;
}
