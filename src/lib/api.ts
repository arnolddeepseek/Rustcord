import { invoke } from "@tauri-apps/api/core";
import { localizeError } from "./i18n";
import type {
  BackupInfo,
  ChatType,
  CreateContactInput,
  CreateServerInput,
  DevInfo,
  LoginInput,
  RegisterInput,
  RoleInput,
  SendMessageOptions,
  UpdateProfileInput,
  UpdateServerInput,
  UserSettings,
  Workspace,
} from "../types";

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function isTauriRuntime(): boolean {
  return isTauri();
}

export function getErrorMessage(error: unknown): string {
  if (typeof error === "string") return localizeError(error);
  if (error instanceof Error) return localizeError(error.message);
  if (error && typeof error === "object" && "message" in error) {
    return localizeError(String((error as { message: unknown }).message));
  }
  return localizeError("");
}

export interface ForwardPayload {
  sourceChatType: ChatType;
  sourceChatId: string;
  messageId: string;
  targetChatType: ChatType;
  targetChatId: string;
}

export const api = {
  restoreSession: () => invoke<Workspace | null>("restore_session"),
  register: (input: RegisterInput) => invoke<Workspace>("register", { input }),
  login: (input: LoginInput) => invoke<Workspace>("login", { input }),
  demoLogin: () => invoke<Workspace>("demo_login"),
  logout: () => invoke<void>("logout"),

  updateProfile: (input: UpdateProfileInput) => invoke<Workspace>("update_profile", { input }),
  changePassword: (currentPassword: string, newPassword: string) =>
    invoke<void>("change_password", { input: { currentPassword, newPassword } }),
  updateSettings: (input: UserSettings) => invoke<Workspace>("update_settings", { input }),

  createContact: (input: CreateContactInput) => invoke<Workspace>("create_contact", { input }),
  deleteContact: (id: string) => invoke<Workspace>("delete_contact", { input: { id } }),

  sendMessage: (
    chatType: ChatType,
    chatId: string,
    content: string,
    options?: SendMessageOptions,
  ) =>
    invoke<Workspace>("send_message", {
      input: {
        chatType,
        chatId,
        content,
        replyToId: options?.replyToId ?? null,
        attachments: options?.attachments ?? [],
      },
    }),
  editMessage: (chatType: ChatType, chatId: string, messageId: string, content: string) =>
    invoke<Workspace>("edit_message", { input: { chatType, chatId, messageId, content } }),
  deleteMessage: (chatType: ChatType, chatId: string, messageId: string) =>
    invoke<Workspace>("delete_message", { input: { chatType, chatId, messageId } }),
  toggleReaction: (chatType: ChatType, chatId: string, messageId: string, emoji: string) =>
    invoke<Workspace>("toggle_reaction", { input: { chatType, chatId, messageId, emoji } }),
  markRead: (chatType: ChatType, chatId: string) =>
    invoke<Workspace>("mark_read", { input: { chatType, chatId } }),
  togglePinMessage: (chatType: ChatType, chatId: string, messageId: string) =>
    invoke<Workspace>("toggle_pin_message", { input: { chatType, chatId, messageId } }),
  forwardMessage: (payload: ForwardPayload) =>
    invoke<Workspace>("forward_message", { input: payload }),
  toggleChatPin: (chatType: ChatType, chatId: string) =>
    invoke<Workspace>("toggle_chat_pin", { input: { chatType, chatId } }),
  toggleChatMute: (chatType: ChatType, chatId: string) =>
    invoke<Workspace>("toggle_chat_mute", { input: { chatType, chatId } }),

  attachmentDataUrl: (attachmentId: string) =>
    invoke<string>("attachment_data_url", { input: { attachmentId } }),
  saveAttachment: (attachmentId: string) =>
    invoke<string>("save_attachment", { input: { attachmentId } }),

  createServer: (input: CreateServerInput) => invoke<Workspace>("create_server", { input }),
  joinServer: (invite: string) => invoke<Workspace>("join_server", { input: { invite } }),
  deleteServer: (id: string) => invoke<Workspace>("delete_server", { input: { id } }),
  updateServer: (input: UpdateServerInput) => invoke<Workspace>("update_server", { input }),
  createChannel: (serverId: string, name: string, topic: string) =>
    invoke<Workspace>("create_channel", { input: { serverId, name, topic } }),
  updateChannel: (serverId: string, channelId: string, name: string, topic: string) =>
    invoke<Workspace>("update_channel", { input: { serverId, channelId, name, topic } }),
  deleteChannel: (serverId: string, channelId: string) =>
    invoke<Workspace>("delete_channel", { input: { serverId, channelId } }),

  createInvite: (serverId: string, maxUses: number, expiresInDays: number) =>
    invoke<Workspace>("create_invite", { input: { serverId, maxUses, expiresInDays } }),
  revokeInvite: (serverId: string, code: string) =>
    invoke<Workspace>("revoke_invite", { input: { serverId, code } }),
  saveRole: (input: RoleInput) => invoke<Workspace>("save_role", { input }),
  deleteRole: (serverId: string, roleId: string) =>
    invoke<Workspace>("delete_role", { input: { serverId, roleId } }),
  setMemberRole: (serverId: string, memberId: string, roleId: string | null) =>
    invoke<Workspace>("set_member_role", { input: { serverId, memberId, roleId } }),

  listBackups: () => invoke<BackupInfo[]>("list_backups"),
  createBackup: () => invoke<BackupInfo>("create_backup"),
  restoreBackup: (filename: string) =>
    invoke<Workspace>("restore_backup", { input: { filename } }),
  deleteBackup: (filename: string) => invoke<void>("delete_backup", { filename }),

  sendNotification: (title: string, body: string) =>
    invoke<boolean>("send_notification", { title, body }),
  updateTray: (unread: number, language: string) =>
    invoke<void>("update_tray", { input: { unread, language } }),
  openUrl: (url: string) => invoke<void>("open_url", { url }),

  devInfo: () => invoke<DevInfo>("dev_info"),
  devSendAs: (chatType: ChatType, chatId: string, authorId: string, content: string) =>
    invoke<Workspace>("dev_send_as", { input: { chatType, chatId, authorId, content } }),
  devClearChat: (chatType: ChatType, chatId: string) =>
    invoke<Workspace>("dev_clear_chat", { input: { chatType, chatId } }),
  devResetWorkspace: () => invoke<Workspace>("dev_reset_workspace"),
  devExportJson: () => invoke<string>("dev_export_json"),
  devImportJson: (json: string) => invoke<Workspace>("dev_import_json", { input: { json } }),
  devDeleteAccount: (id: string) => invoke<void>("dev_delete_account", { input: { id } }),
};
