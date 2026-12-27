import type { UserSettings, UserStatus } from "../types";

export const APP_VERSION = "0.2.0";
export const REPO_URL = "https://github.com/arnolddeepseek/Rustcord";
export const RELEASES_URL = `${REPO_URL}/releases`;
export const LATEST_RELEASE_API = "https://api.github.com/repos/arnolddeepseek/Rustcord/releases/latest";

export const DEFAULT_SETTINGS: UserSettings = {
  themeAccent: "rust",
  density: "cozy",
  fontScale: "md",
  reduceMotion: false,
  showMemberList: true,
  messageSounds: true,
  desktopNotifications: true,
  mentionOnly: false,
  language: "system",
  autoCheckUpdates: true,
};

export interface AccentTheme {
  id: string;
  labelKey: string;
  hintKey: string;
  color: string;
  rgb: string;
}

export const ACCENTS: AccentTheme[] = [
  { id: "rust", labelKey: "accent.rust", hintKey: "accent.rustHint", color: "#ff7a45", rgb: "255, 122, 69" },
  { id: "emerald", labelKey: "accent.emerald", hintKey: "accent.emeraldHint", color: "#34d399", rgb: "52, 211, 153" },
  { id: "violet", labelKey: "accent.violet", hintKey: "accent.violetHint", color: "#a78bfa", rgb: "167, 139, 250" },
  { id: "ocean", labelKey: "accent.ocean", hintKey: "accent.oceanHint", color: "#38bdf8", rgb: "56, 189, 248" },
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
  labelKey: string;
  color: string;
  descriptionKey: string;
}

export const PROFILE_STATUSES: StatusMeta[] = [
  { id: "online", labelKey: "status.online", color: "#23a55a", descriptionKey: "statusDesc.online" },
  { id: "idle", labelKey: "status.idle", color: "#f0b232", descriptionKey: "statusDesc.idle" },
  { id: "dnd", labelKey: "status.dnd", color: "#f23f43", descriptionKey: "statusDesc.dnd" },
  { id: "invisible", labelKey: "status.invisible", color: "#80848e", descriptionKey: "statusDesc.invisible" },
];

export const CONTACT_STATUSES: StatusMeta[] = [
  { id: "online", labelKey: "status.online", color: "#23a55a", descriptionKey: "statusDesc.online" },
  { id: "idle", labelKey: "status.idle", color: "#f0b232", descriptionKey: "statusDesc.idle" },
  { id: "dnd", labelKey: "status.dnd", color: "#f23f43", descriptionKey: "statusDesc.dnd" },
  { id: "offline", labelKey: "status.offline", color: "#80848e", descriptionKey: "statusDesc.offline" },
];

export const STATUS_META: Record<string, StatusMeta> = {
  online: PROFILE_STATUSES[0],
  idle: PROFILE_STATUSES[1],
  dnd: PROFILE_STATUSES[2],
  invisible: PROFILE_STATUSES[3],
  offline: CONTACT_STATUSES[3],
};

export const ROLE_ORDER = ["owner", "admin", "member", "bot"] as const;
export type BuiltinRole = (typeof ROLE_ORDER)[number];

export const ROLE_META: Record<string, { labelKey: string; tone: BuiltinRole }> = {
  owner: { labelKey: "role.owner", tone: "owner" },
  admin: { labelKey: "role.admin", tone: "admin" },
  member: { labelKey: "role.member", tone: "member" },
  bot: { labelKey: "role.bot", tone: "bot" },
};

export function roleTone(label: string | null | undefined): "owner" | "admin" | "member" | "bot" | "custom" {
  if (!label) return "custom";
  const normalized = label.toLowerCase();
  if (normalized === "owner" || normalized === "основатель") return "owner";
  if (normalized === "admin" || normalized === "администратор") return "admin";
  if (normalized === "bot" || normalized === "бот") return "bot";
  if (normalized === "member" || normalized === "участник") return "member";
  return "custom";
}

export const PERMISSIONS = [
  { id: "manage_server", labelKey: "permission.manage_server", hintKey: "permission.manage_server.hint" },
  { id: "manage_channels", labelKey: "permission.manage_channels", hintKey: "permission.manage_channels.hint" },
  { id: "manage_roles", labelKey: "permission.manage_roles", hintKey: "permission.manage_roles.hint" },
  { id: "manage_invites", labelKey: "permission.manage_invites", hintKey: "permission.manage_invites.hint" },
  { id: "manage_messages", labelKey: "permission.manage_messages", hintKey: "permission.manage_messages.hint" },
  { id: "send_messages", labelKey: "permission.send_messages", hintKey: "permission.send_messages.hint" },
  { id: "pin_messages", labelKey: "permission.pin_messages", hintKey: "permission.pin_messages.hint" },
] as const;

export const QUICK_REACTIONS = ["👍", "❤️", "🔥", "😂", "🎉", "🦀"];

export const EMOJI_PICKER = [
  "😀", "😄", "😁", "😂", "🥹", "😊", "😍", "😎",
  "🤔", "🙃", "😴", "🤯", "🥳", "😭", "😅", "🙌",
  "👍", "👏", "🤝", "💪", "🙏", "👀", "💡", "✅",
  "❤️", "🧡", "💜", "💙", "💚", "🔥", "✨", "⚡",
  "🎉", "🚀", "🦀", "🎨", "☕", "🌙", "🍀", "💎",
];

export const DENSITY_OPTIONS = [
  { id: "cozy", labelKey: "density.cozy", hintKey: "density.cozyHint" },
  { id: "compact", labelKey: "density.compact", hintKey: "density.compactHint" },
] as const;

export const FONT_OPTIONS = [
  { id: "sm", labelKey: "font.sm", hintKey: "font.smHint" },
  { id: "md", labelKey: "font.md", hintKey: "font.mdHint" },
  { id: "lg", labelKey: "font.lg", hintKey: "font.lgHint" },
] as const;

export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 12 * 1024 * 1024;
export const MAX_TOTAL_ATTACHMENT_BYTES = 24 * 1024 * 1024;
export const PIN_LIMIT = 50;
