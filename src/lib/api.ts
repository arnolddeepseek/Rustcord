import { invoke } from "@tauri-apps/api/core";
import type {
  ChatType,
  CreateContactInput,
  CreateServerInput,
  DevInfo,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
  UserSettings,
  Workspace,
} from "../types";

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function getErrorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "Неизвестная ошибка";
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

  sendMessage: (chatType: ChatType, chatId: string, content: string) =>
    invoke<Workspace>("send_message", { input: { chatType, chatId, content } }),
  editMessage: (chatType: ChatType, chatId: string, messageId: string, content: string) =>
    invoke<Workspace>("edit_message", { input: { chatType, chatId, messageId, content } }),
  deleteMessage: (chatType: ChatType, chatId: string, messageId: string) =>
    invoke<Workspace>("delete_message", { input: { chatType, chatId, messageId } }),
  toggleReaction: (chatType: ChatType, chatId: string, messageId: string, emoji: string) =>
    invoke<Workspace>("toggle_reaction", { input: { chatType, chatId, messageId, emoji } }),
  markRead: (chatType: ChatType, chatId: string) =>
    invoke<Workspace>("mark_read", { input: { chatType, chatId } }),

  createServer: (input: CreateServerInput) => invoke<Workspace>("create_server", { input }),
  joinServer: (invite: string) => invoke<Workspace>("join_server", { input: { invite } }),
  deleteServer: (id: string) => invoke<Workspace>("delete_server", { input: { id } }),
  createChannel: (serverId: string, name: string, topic: string) =>
    invoke<Workspace>("create_channel", { input: { serverId, name, topic } }),
  deleteChannel: (serverId: string, channelId: string) =>
    invoke<Workspace>("delete_channel", { input: { serverId, channelId } }),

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
