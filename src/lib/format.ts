import type { Contact, Message } from "../types";
import { getActiveLanguage, getActiveLocale, translate } from "./i18n";

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}:${JSON.stringify(options)}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    formatterCache.set(key, formatter);
  }
  return formatter;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function formatTime(ts: number): string {
  return getFormatter(getActiveLocale(), { hour: "2-digit", minute: "2-digit" }).format(new Date(ts));
}

export function formatDayLabel(ts: number, now = Date.now()): string {
  const date = new Date(ts);
  const today = startOfDay(new Date(now));
  const target = startOfDay(date);
  const diffDays = Math.round((today - target) / 86_400_000);
  const lang = getActiveLanguage();
  if (diffDays === 0) return translate(lang, "common.today");
  if (diffDays === 1) return translate(lang, "common.yesterday");
  if (date.getFullYear() === new Date(now).getFullYear()) {
    return getFormatter(getActiveLocale(), { day: "numeric", month: "long" }).format(date);
  }
  return getFormatter(getActiveLocale(), { day: "numeric", month: "long", year: "numeric" }).format(date);
}

export function formatShortDay(ts: number): string {
  return formatDayLabel(ts);
}

export function formatDateSeparator(ts: number): string {
  return formatDayLabel(ts);
}

export function formatSidebarTime(ts: number): string {
  const now = Date.now();
  const date = new Date(ts);
  const diffDays = Math.round((startOfDay(new Date(now)) - startOfDay(date)) / 86_400_000);
  const lang = getActiveLanguage();
  const locale = getActiveLocale();
  if (diffDays === 0) return formatTime(ts);
  if (diffDays === 1) return translate(lang, "common.yesterday").toLowerCase();
  if (diffDays < 7) {
    return getFormatter(locale, { weekday: "short" }).format(date);
  }
  return getFormatter(locale, { day: "2-digit", month: "2-digit" }).format(date);
}

export function formatDateTime(ts: number): string {
  return getFormatter(getActiveLocale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
}

export function formatFullDate(ts: number): string {
  return getFormatter(getActiveLocale(), {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(ts));
}

export function formatMemberSince(ts: number): string {
  return getFormatter(getActiveLocale(), { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(ts),
  );
}

export function formatBytes(bytes: number): string {
  const lang = getActiveLanguage();
  const decimal = lang === "ru" ? "," : ".";
  if (bytes < 1024) return `${bytes} ${translate(lang, "common.bytes")}`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1).replace(".", decimal)} ${translate(lang, "common.kb")}`;
  }
  return `${(bytes / 1024 / 1024).toFixed(2).replace(".", decimal)} ${translate(lang, "common.mb")}`;
}

export function initialsOf(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function pluralize(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

export function lastMessageOf(contact: Contact): Message | null {
  return contact.messages.length > 0 ? contact.messages[contact.messages.length - 1] : null;
}

export function previewText(content: string, limit = 64): string {
  const flat = content.replace(/\s+/g, " ").trim();
  return flat.length > limit ? `${flat.slice(0, limit).trimEnd()}…` : flat;
}

export function hexToRgb(hex: string): [number, number, number] {
  const normalized = hex.replace("#", "");
  const full = normalized.length === 3 ? normalized.split("").map((c) => c + c).join("") : normalized;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num) || full.length !== 6) return [249, 115, 22];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function mixHex(hex: string, target: [number, number, number], amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const mix = (a: number, b2: number) => Math.round(a + (b2 - a) * amount);
  return `rgb(${mix(r, target[0])}, ${mix(g, target[1])}, ${mix(b, target[2])})`;
}

export function uid(prefix = "id"): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function formatFileSize(bytes: number): string {
  return formatBytes(bytes);
}
