import type { Contact, Message } from "../types";

const timeFormatter = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
});

const dayMonthFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
});

const fullDateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function formatTime(ts: number): string {
  return timeFormatter.format(new Date(ts));
}

export function formatDayLabel(ts: number, now = Date.now()): string {
  const date = new Date(ts);
  const today = startOfDay(new Date(now));
  const target = startOfDay(date);
  const diffDays = Math.round((today - target) / 86_400_000);
  if (diffDays === 0) return "Сегодня";
  if (diffDays === 1) return "Вчера";
  if (date.getFullYear() === new Date(now).getFullYear()) {
    return dayMonthFormatter.format(date);
  }
  return fullDateFormatter.format(date);
}

export function formatDateSeparator(ts: number): string {
  const date = new Date(ts);
  const label = formatDayLabel(ts);
  if (label === "Сегодня" || label === "Вчера") return label;
  if (date.getFullYear() === new Date().getFullYear()) {
    return dayMonthFormatter.format(date);
  }
  return fullDateFormatter.format(date);
}

export function formatSidebarTime(ts: number): string {
  const now = Date.now();
  const date = new Date(ts);
  const diffDays = Math.round((startOfDay(new Date(now)) - startOfDay(date)) / 86_400_000);
  if (diffDays === 0) return timeFormatter.format(date);
  if (diffDays === 1) return "вчера";
  if (diffDays < 7) {
    return new Intl.DateTimeFormat("ru-RU", { weekday: "short" }).format(date);
  }
  return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit" }).format(date);
}

export function formatMemberSince(ts: number): string {
  return dayMonthFormatter.format(new Date(ts)) + " " + new Date(ts).getFullYear();
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(".", ",")} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(2).replace(".", ",")} МБ`;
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

export function previewText(content: string): string {
  const flat = content.replace(/\s+/g, " ").trim();
  return flat.length > 64 ? `${flat.slice(0, 64).trimEnd()}…` : flat;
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
