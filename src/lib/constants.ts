import type { UserSettings, UserStatus } from "../types";

export const DEFAULT_SETTINGS: UserSettings = {
  themeAccent: "rust",
  density: "cozy",
  fontScale: "md",
  reduceMotion: false,
  showMemberList: true,
  messageSounds: true,
  desktopNotifications: true,
  mentionOnly: false,
};

export interface AccentTheme {
  id: string;
  label: string;
  hint: string;
  color: string;
  rgb: string;
}

export const ACCENTS: AccentTheme[] = [
  { id: "rust", label: "Rust", hint: "Терракотовый", color: "#ff7a45", rgb: "255, 122, 69" },
  { id: "emerald", label: "Изумруд", hint: "Спокойный зелёный", color: "#34d399", rgb: "52, 211, 153" },
  { id: "violet", label: "Аметист", hint: "Мягкий фиолетовый", color: "#a78bfa", rgb: "167, 139, 250" },
  { id: "ocean", label: "Океан", hint: "Холодный голубой", color: "#38bdf8", rgb: "56, 189, 248" },
];

export const AVATAR_COLORS = [
  "#f97316",
  "#ec4899",
  "#8b5cf6",
  "#3b82f6",
  "#10b981",
  "#14b8a6",
  "#f43f5e",
  "#f59e0b",
  "#6366f1",
  "#84cc16",
];

export const SERVER_COLORS = [
  "#f97316",
  "#ec4899",
  "#8b5cf6",
  "#3b82f6",
  "#10b981",
  "#14b8a6",
  "#f43f5e",
  "#f59e0b",
];

export const AVATAR_EMOJIS = [
  "🦀",
  "⚡",
  "🌸",
  "🎨",
  "🎧",
  "🌙",
  "🔥",
  "🌊",
  "🪐",
  "🍀",
  "✨",
  "🧩",
  "🛰️",
  "🍊",
  "🧠",
  "🐙",
  "🦊",
  "🐳",
  "🚀",
  "💎",
  "🎮",
  "☕",
  "🌿",
  "🪄",
];

export const SERVER_EMOJIS = [
  "💬",
  "🦀",
  "⚙️",
  "🎨",
  "🚀",
  "🎮",
  "🎵",
  "📚",
  "🧪",
  "🌍",
  "🔥",
  "💎",
  "🛠️",
  "🌙",
  "🪐",
  "🍀",
  "🎬",
  "🏗️",
  "🧠",
  "☕",
];

export interface StatusMeta {
  id: UserStatus;
  label: string;
  color: string;
  description: string;
}

export const PROFILE_STATUSES: StatusMeta[] = [
  { id: "online", label: "В сети", color: "#23a55a", description: "Доступен для сообщений" },
  { id: "idle", label: "Неактивен", color: "#f0b232", description: "Отошёл от экрана" },
  { id: "dnd", label: "Не беспокоить", color: "#f23f43", description: "Не показывать уведомления" },
  { id: "invisible", label: "Невидимка", color: "#80848e", description: "Скрыт для остальных" },
];

export const CONTACT_STATUSES: StatusMeta[] = [
  { id: "online", label: "В сети", color: "#23a55a", description: "Доступен для сообщений" },
  { id: "idle", label: "Неактивен", color: "#f0b232", description: "Отошёл от экрана" },
  { id: "dnd", label: "Не беспокоить", color: "#f23f43", description: "Не показывать уведомления" },
  { id: "offline", label: "Не в сети", color: "#80848e", description: "Появится позже" },
];

export const STATUS_META: Record<string, StatusMeta> = {
  online: PROFILE_STATUSES[0],
  idle: PROFILE_STATUSES[1],
  dnd: PROFILE_STATUSES[2],
  invisible: PROFILE_STATUSES[3],
  offline: CONTACT_STATUSES[3],
};

export const ROLE_META: Record<string, { label: string; tone: "owner" | "admin" | "member" | "bot" }> = {
  owner: { label: "Основатель", tone: "owner" },
  admin: { label: "Администратор", tone: "admin" },
  member: { label: "Участник", tone: "member" },
  bot: { label: "Бот", tone: "bot" },
};

export function roleTone(label: string | null | undefined): "owner" | "admin" | "member" | "bot" | "custom" {
  if (!label) return "custom";
  const normalized = label.toLowerCase();
  if (normalized === "основатель") return "owner";
  if (normalized === "администратор") return "admin";
  if (normalized === "бот") return "bot";
  if (normalized === "участник") return "member";
  return "custom";
}

export const QUICK_REACTIONS = ["👍", "❤️", "🔥", "😂", "🎉", "🦀"];

export const EMOJI_PICKER = [
  "😀", "😄", "😁", "😂", "🥹", "😊", "😍", "😎",
  "🤔", "🙃", "😴", "🤯", "🥳", "😭", "😅", "🙌",
  "👍", "👏", "🤝", "💪", "🙏", "👀", "💡", "✅",
  "❤️", "🧡", "💜", "💙", "💚", "🔥", "✨", "⚡",
  "🎉", "🚀", "🦀", "🎨", "☕", "🌙", "🍀", "💎",
];

export const DENSITY_OPTIONS = [
  { id: "cozy", label: "Уютная", hint: "Больше воздуха между сообщениями" },
  { id: "compact", label: "Компактная", hint: "Плотнее и больше сообщений на экране" },
] as const;

export const FONT_OPTIONS = [
  { id: "sm", label: "Меньше", hint: "13 px" },
  { id: "md", label: "Стандарт", hint: "14.5 px" },
  { id: "lg", label: "Крупнее", hint: "16 px" },
] as const;
