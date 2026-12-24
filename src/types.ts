export type UserStatus = "online" | "idle" | "dnd" | "invisible" | "offline";

export interface UserSettings {
  themeAccent: string;
  density: "cozy" | "compact";
  fontScale: "sm" | "md" | "lg";
  reduceMotion: boolean;
  showMemberList: boolean;
  messageSounds: boolean;
  desktopNotifications: boolean;
  mentionOnly: boolean;
}

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  email: string;
  bio: string;
  customStatus: string;
  status: UserStatus;
  avatarColor: string;
  avatarEmoji: string;
  createdAt: number;
}

export interface Reaction {
  emoji: string;
  count: number;
  reactedByMe: boolean;
}

export interface Message {
  id: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  authorEmoji: string;
  authorRole: string | null;
  content: string;
  createdAt: number;
  editedAt: number | null;
  reactions: Reaction[];
}

export interface Contact {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  avatarEmoji: string;
  status: UserStatus;
  customStatus: string;
  bio: string;
  roleLabel: string | null;
  createdAt: number;
  messages: Message[];
  unread: number;
}

export interface Member {
  id: string;
  displayName: string;
  username: string;
  avatarColor: string;
  avatarEmoji: string;
  role: "owner" | "admin" | "member" | "bot";
  status: UserStatus;
  customStatus: string;
}

export interface Channel {
  id: string;
  name: string;
  topic: string;
  kind: "text";
  createdAt: number;
  messages: Message[];
  unread: number;
}

export interface Server {
  id: string;
  name: string;
  iconEmoji: string;
  color: string;
  description: string;
  ownerId: string;
  inviteCode: string;
  createdAt: number;
  channels: Channel[];
  members: Member[];
}

export interface Workspace {
  profile: Profile;
  settings: UserSettings;
  contacts: Contact[];
  servers: Server[];
}

export type ChatType = "dm" | "channel";

export interface ChatRef {
  chatType: ChatType;
  chatId: string;
}

export type Selection =
  | { type: "dm"; id: string }
  | { type: "channel"; serverId: string; channelId: string };

export interface RegisterInput {
  username: string;
  displayName: string;
  password: string;
  email?: string;
}

export interface LoginInput {
  identifier: string;
  password: string;
}

export interface UpdateProfileInput {
  displayName: string;
  username: string;
  email: string;
  bio: string;
  customStatus: string;
  status: UserStatus;
  avatarColor: string;
  avatarEmoji: string;
}

export interface CreateContactInput {
  displayName: string;
  username: string;
  status: UserStatus;
  customStatus: string;
  avatarColor: string;
  avatarEmoji: string;
  bio: string;
}

export interface CreateServerInput {
  name: string;
  iconEmoji: string;
  color: string;
  description: string;
}

export interface DevAccount {
  id: string;
  username: string;
  displayName: string;
  createdAt: number;
  isCurrent: boolean;
  contactsCount: number;
  serversCount: number;
  messagesCount: number;
}

export interface DevInfo {
  appVersion: string;
  backend: string;
  platform: string;
  arch: string;
  dataPath: string;
  storageBytes: number;
  accounts: DevAccount[];
  contactsCount: number;
  serversCount: number;
  channelsCount: number;
  messagesCount: number;
}

export type ToastKind = "success" | "error" | "info";
export type Notify = (message: string, kind?: ToastKind) => void;

export type SettingsTab = "account" | "profile" | "appearance" | "notifications" | "about";
