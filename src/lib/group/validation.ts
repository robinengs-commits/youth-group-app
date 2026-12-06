import { z } from "zod";
import { DEFAULT_HERO, type HeroStyle, type HeroText, type Role, type RsvpStatus } from "@/lib/group/types";

export function asRec(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Ugyldig skjema");
  const parsed = z.record(z.string(), z.unknown()).safeParse(input);
  if (!parsed.success) throw new Error("Ugyldig skjema");
  return parsed.data;
}

export function reqStr(v: unknown, min: number, max: number, label: string) {
  const parsed = z.string().safeParse(v);
  if (!parsed.success) throw new Error(`${label} mangler`);
  const s = parsed.data.trim();
  if (s.length < min || s.length > max) throw new Error(`${label} har ugyldig lengde`);
  return s;
}

export function optStr(v: unknown, max: number) {
  if (v == null) return "";
  const parsed = z.string().safeParse(v);
  if (!parsed.success) throw new Error("Ugyldig tekst");
  const s = parsed.data.trim();
  if (s.length > max) throw new Error("Teksten er for lang");
  return s;
}

export function parseId(v: unknown) {
  const parsed = z.union([z.number(), z.string()]).safeParse(v);
  const n = parsed.success ? Number(parsed.data) : Number.NaN;
  if (!Number.isInteger(n) || n <= 0) throw new Error("Ugyldig id");
  return n;
}

export function reqDate(v: unknown) {
  const parsed = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(v);
  if (!parsed.success) throw new Error("Ugyldig dato");
  return parsed.data;
}

export function flag(v: unknown) {
  return v === true || v === "t" || v === "true" || v === 1;
}

export function reqPct(v: unknown) {
  const parsed = z.union([z.number(), z.string()]).safeParse(v);
  const n = parsed.success ? Number(parsed.data) : Number.NaN;
  if (!Number.isFinite(n)) throw new Error("Ugyldig plassering");
  return Math.min(92, Math.max(0, Math.round(n * 10) / 10));
}

export function reqColor(v: unknown) {
  const parsed = z.string().safeParse(v);
  if (!parsed.success || !/^#[0-9a-fA-F]{6}$/.test(parsed.data.trim())) throw new Error("Ugyldig farge");
  return parsed.data.trim().toLowerCase();
}

export function reqStyle(v: unknown): HeroStyle {
  const parsed = z.enum(["script", "title", "text", "chip"]).safeParse(v);
  if (!parsed.success) throw new Error("Ugyldig tekststil");
  return parsed.data;
}

export function readHero(raw: string | undefined): HeroText[] {
  if (!raw) return DEFAULT_HERO;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_HERO;
    return parsed.slice(0, 16).map((item) => {
      const row = asRec(item);
      return {
        id: reqStr(row.id, 1, 40, "Tekst"),
        text: reqStr(row.text, 1, 180, "Tekst"),
        x: reqPct(row.x),
        y: reqPct(row.y),
        color: reqColor(row.color),
        style: reqStyle(row.style),
      };
    });
  } catch {
    return DEFAULT_HERO;
  }
}

export function reqTime(v: unknown, label: string) {
  const parsed = z.string().regex(/^\d{2}:\d{2}$/).safeParse(v);
  if (!parsed.success) throw new Error(`Ugyldig ${label}`);
  const [h, m] = parsed.data.split(":").map(Number);
  if (h > 23 || m > 59) throw new Error(`Ugyldig ${label}`);
  return parsed.data;
}

export function optTime(v: unknown) {
  const s = optStr(v, 5);
  if (!s) return "";
  return reqTime(s, "sluttid");
}

export function optImage(v: unknown) {
  if (v == null || v === "") return null;
  const parsed = z.string().safeParse(v);
  if (!parsed.success) throw new Error("Ugyldig bilde");
  if (parsed.data.startsWith("/photos/")) {
    if (!/^\/photos\/[a-z0-9._-]+$/i.test(parsed.data)) throw new Error("Ugyldig bilde");
    return parsed.data;
  }
  if (!/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=\s]+$/i.test(parsed.data)) {
    throw new Error("Bildet må være JPG, PNG eller WebP");
  }
  if (parsed.data.length > 950_000) throw new Error("Bildet er for stort");
  return parsed.data;
}

const MEDIA_REF = /^\/media\/(news|event|photo)\/\d+$/;

/** A list row hands back a media URL. Saving that URL means keep the stored file. */
export function imageField(v: unknown): string | null | "keep" {
  if (typeof v === "string" && MEDIA_REF.test(v)) return "keep";
  return optImage(v);
}

export function optUrl(v: unknown) {
  const s = optStr(v, 500);
  if (!s) return null;
  const parsed = z.string().safeParse(s);
  if (!parsed.success) throw new Error("Lenken må være en gyldig http- eller https-adresse");
  let url: URL;
  try {
    url = new URL(parsed.data);
  } catch {
    throw new Error("Lenken må være en gyldig http- eller https-adresse");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Lenken må starte med https://");
  }
  return url.toString();
}

const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain"];

export type FilePayload = { name: string; mime: string; data: string };

export function optFile(v: unknown): FilePayload | null | "keep" {
  if (v == null || v === "") return null;
  if (v === "keep") return "keep";
  const o = asRec(v);
  const name = reqStr(o.name, 1, 180, "Filnavn");
  const mime = reqStr(o.mime, 1, 120, "Filtype");
  const data = reqStr(o.data, 20, 1_200_000, "Fil");
  if (!FILE_TYPES.includes(mime) || !data.startsWith(`data:${mime};base64,`)) {
    throw new Error("Filtypen støttes ikke. Bruk PDF, bilde eller tekst.");
  }
  return { name, mime, data };
}

export function num(v: unknown) {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function stamp(v: unknown) {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string" && v) {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return "";
}

export function day(v: unknown) {
  if (typeof v === "string") return v.slice(0, 10);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return "";
}

export function isPast(startsOn: string) {
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return startsOn < iso;
}

export function isRole(v: string): v is Role {
  return v === "pending" || v === "leader" || v === "guide" || v === "helper" || v === "admin";
}

export function isStatus(v: string): v is RsvpStatus {
  return v === "kommer" || v === "kanskje" || v === "kan-ikke";
}
