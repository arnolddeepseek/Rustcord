import type { Member, Server } from "../types";
import type { TFunction } from "./i18n";
import { ROLE_META, roleTone } from "./constants";

/** Проверяет право участника в сообществе (повторяет правила бэкенда). */
export function hasPermission(server: Server, userId: string, permission: string): boolean {
  if (server.ownerId === userId) return true;
  const member = server.members.find((item) => item.id === userId);
  if (!member) return false;
  if (member.role === "owner" || member.role === "admin") return true;
  if (member.customRoleId) {
    const role = server.roles.find((item) => item.id === member.customRoleId);
    if (role) return role.permissions.includes(permission);
  }
  return permission === "send_messages" || permission === "pin_messages";
}

export function isServerOwner(server: Server, userId: string): boolean {
  return server.ownerId === userId;
}

export function memberCustomRole(server: Server, member: Member) {
  if (!member.customRoleId) return null;
  return server.roles.find((role) => role.id === member.customRoleId) ?? null;
}

/** Бейдж роли участника: имя пользовательской роли или ключ встроенной. */
export function memberRoleLabel(server: Server, member: Member, t: TFunction): string {
  const custom = memberCustomRole(server, member);
  if (custom) return custom.name;
  const meta = ROLE_META[member.role];
  return meta ? t(meta.labelKey) : member.role;
}

export function memberRoleColor(server: Server, member: Member): string | null {
  return memberCustomRole(server, member)?.color ?? null;
}

/** Переводит ключ встроенной роли сообщения, если это ключ, иначе возвращает как есть. */
export function translateRoleLabel(role: string, t: TFunction): string {
  const meta = ROLE_META[role];
  return meta ? t(meta.labelKey) : role;
}

export function builtinRoleLabel(role: string, t: TFunction): string {
  const meta = ROLE_META[role];
  return meta ? t(meta.labelKey) : role;
}

export function roleBadgeTone(role: string): string {
  return roleTone(role);
}
