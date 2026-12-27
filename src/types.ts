export type UserStatus = "online" | "idle" | "dnd" | "invisible" | "offline";
export type LanguagePreference = "system" | "ru" | "en";
export type AppLanguage = "ru" | "en";

export interface UserSettings {
  themeAccent: string;
  density: "cozy" | "compact";
  fontScale: "sm" | "md" | "lg";
  reduceMotion: boolean;
  showMemberList: boolean;
  messageSounds: boolean;
  desktopNotifications: boolean;
  mentionOnly: boolean;
  language: LanguagePreference;
  autoCheckUpdates: boolean;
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

export interface ReplyInfo {
  messageId: string;
  authorId: string;
  authorName: string;
  content: string;
}

export interface ForwardInfo {
  authorName: string;
  sourceLabel: string;
  createdAt: number;
}

export interface Attachment {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: "image" | "file" | string;
}

export interface Message {
  id: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  authorEmoji: string;
  authorRole: string | null;
  authorRoleColor: string | null;
  content: string;
  createdAt: number;
  editedAt: number | null;
  reactions: Reaction[];
  replyTo: ReplyInfo | null;
  forwardedFrom: ForwardInfo | null;
  attachments: Attachment[];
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
  pinned: boolean;
  muted: boolean;
  pinnedMessageIds: string[];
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
  customRoleId: string | null;
}

export interface Channel {
  id: string;
  name: string;
  topic: string;
  kind: "text";
  createdAt: number;
  messages: Message[];
  unread: number;
  pinned: boolean;
  muted: boolean;
  pinnedMessageIds: string[];
}

export interface ServerRole {
  id: string;
  name: string;
  color: string;
  permissions: string[];
  createdAt: number;
}

export interface Invite {
  code: string;
  createdAt: number;
  expiresAt: number | null;
  maxUses: number;
  uses: number;
  revoked: boolean;
  createdBy: string;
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
  pinned: boolean;
  muted: boolean;
  roles: ServerRole[];
  invites: Invite[];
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
  language?: string;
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

export interface UpdateServerInput {
  serverId: string;
  name: string;
  iconEmoji: string;
  color: string;
  description: string;
}

export interface UpdateChannelInput {
  serverId: string;
  channelId: string;
  name: string;
  topic: string;
}

export interface CreateInviteInput {
  serverId: string;
  maxUses: number;
  expiresInDays: number;
}

export interface RoleInput {
  serverId: string;
  roleId?: string | null;
  name: string;
  color: string;
  permissions: string[];
}

export interface AttachmentInput {
  name: string;
  mime: string;
  dataBase64: string;
}

export interface SendMessageOptions {
  replyToId?: string | null;
  attachments?: AttachmentInput[];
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
  storeVersion: number;
  mediaCount: number;
  backupsCount: number;
}

export interface BackupInfo {
  filename: string;
  createdAt: number;
  sizeBytes: number;
  storeVersion: number;
  accountsCount: number;
}

export type ToastKind = "success" | "error" | "info";
export type Notify = (message: string, kind?: ToastKind) => void;

export type SettingsTab =
  | "account"
  | "profile"
  | "appearance"
  | "notifications"
  | "data"
  | "about";
