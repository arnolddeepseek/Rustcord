import {
  AlertTriangle,
  AtSign,
  Check,
  Clock,
  Copy,
  Link2,
  Loader2,
  Plus,
  Settings as SettingsIcon,
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { api, getErrorMessage } from "../lib/api";
import { copyToClipboard } from "../lib/clipboard";
import {
  AVATAR_COLORS,
  PERMISSIONS,
  SERVER_COLORS,
  SERVER_EMOJIS,
  roleTone,
} from "../lib/constants";
import { formatDateTime } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { hasPermission, memberCustomRole } from "../lib/permissions";
import type { Notify, Server, ServerRole, Workspace } from "../types";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./Modals";

type ServerSettingsTab = "overview" | "roles" | "invites";

interface ServerSettingsModalProps {
  workspace: Workspace;
  serverId: string;
  initialTab?: ServerSettingsTab;
  onClose: () => void;
  onWorkspaceChange: (workspace: Workspace) => void;
  onRequestDelete: (server: Server) => void;
  notify: Notify;
}

interface RoleEditorState {
  roleId: string | null;
  name: string;
  color: string;
  permissions: string[];
}

const EMPTY_EDITOR: RoleEditorState = {
  roleId: null,
  name: "",
  color: "#f97316",
  permissions: [],
};

export function ServerSettingsModal({
  workspace,
  serverId,
  initialTab = "overview",
  onClose,
  onWorkspaceChange,
  onRequestDelete,
  notify,
}: ServerSettingsModalProps) {
  const { t } = useI18n();
  const server = workspace.servers.find((item) => item.id === serverId) ?? null;
  const profileId = workspace.profile.id;

  const [tab, setTab] = useState<ServerSettingsTab>(initialTab);
  const [name, setName] = useState(server?.name ?? "");
  const [description, setDescription] = useState(server?.description ?? "");
  const [emoji, setEmoji] = useState(server?.iconEmoji ?? "");
  const [color, setColor] = useState(server?.color ?? "#f97316");
  const [savingOverview, setSavingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [editor, setEditor] = useState<RoleEditorState>(EMPTY_EDITOR);
  const [savingRole, setSavingRole] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [roleBusy, setRoleBusy] = useState(false);
  const [memberBusy, setMemberBusy] = useState<string | null>(null);

  const [inviteMaxUses, setInviteMaxUses] = useState("0");
  const [inviteExpires, setInviteExpires] = useState("0");
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState<string | null>(null);
  const [roleToDelete, setRoleToDelete] = useState<ServerRole | null>(null);

  const canManageServer = server ? hasPermission(server, profileId, "manage_server") : false;
  const canManageRoles = server ? hasPermission(server, profileId, "manage_roles") : false;
  const canManageInvites = server ? hasPermission(server, profileId, "manage_invites") : false;
  const isOwner = server ? server.ownerId === profileId : false;

  const sortedMembers = useMemo(() => {
    if (!server) return [];
    const order: Record<string, number> = { owner: 0, admin: 1, member: 2, bot: 3 };
    return [...server.members].sort((a, b) => {
      const diff = (order[a.role] ?? 9) - (order[b.role] ?? 9);
      if (diff !== 0) return diff;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [server]);

  const sortedInvites = useMemo(() => {
    if (!server) return [];
    return [...server.invites].sort((a, b) => b.createdAt - a.createdAt);
  }, [server]);

  // Escape: вложенный ConfirmDialog закрывается первым (capture + stopPropagation).
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !roleToDelete) {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, roleToDelete]);

  if (!server) return null;

  const replaceServer = (updatedWorkspace: Workspace): Server | null =>
    updatedWorkspace.servers.find((item) => item.id === serverId) ?? null;

  const saveOverview = async (event: FormEvent) => {
    event.preventDefault();
    if (savingOverview || !canManageServer) return;
    setOverviewError(null);
    if (name.trim().length < 2) {
      setOverviewError(t("err.server.name"));
      return;
    }
    setSavingOverview(true);
    try {
      const updated = await api.updateServer({
        serverId,
        name: name.trim(),
        iconEmoji: emoji,
        color,
        description: description.trim(),
      });
      onWorkspaceChange(updated);
      notify(t("serverSettings.saved"), "success");
    } catch (error) {
      setOverviewError(getErrorMessage(error));
    } finally {
      setSavingOverview(false);
    }
  };

  const selectRoleForEdit = (role: ServerRole) => {
    setRoleError(null);
    setEditor({
      roleId: role.id,
      name: role.name,
      color: role.color,
      permissions: [...role.permissions],
    });
  };

  const startNewRole = () => {
    setRoleError(null);
    setEditor({ ...EMPTY_EDITOR, color: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)] });
  };

  const togglePermission = (permissionId: string) => {
    setEditor((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(permissionId)
        ? prev.permissions.filter((item) => item !== permissionId)
        : [...prev.permissions, permissionId],
    }));
  };

  const saveRole = async (event: FormEvent) => {
    event.preventDefault();
    if (savingRole || !canManageRoles) return;
    setRoleError(null);
    if (editor.name.trim().length < 1) {
      setRoleError(t("err.role.name"));
      return;
    }
    setSavingRole(true);
    try {
      const oldIds = new Set(server.roles.map((role) => role.id));
      const updated = await api.saveRole({
        serverId,
        roleId: editor.roleId,
        name: editor.name.trim(),
        color: editor.color,
        permissions: editor.permissions,
      });
      onWorkspaceChange(updated);
      const updatedServer = replaceServer(updated);
      let savedRole: ServerRole | undefined;
      if (editor.roleId) {
        savedRole = updatedServer?.roles.find((role) => role.id === editor.roleId);
      } else {
        savedRole = updatedServer?.roles.find((role) => !oldIds.has(role.id));
      }
      if (savedRole) {
        setEditor({
          roleId: savedRole.id,
          name: savedRole.name,
          color: savedRole.color,
          permissions: [...savedRole.permissions],
        });
      }
      notify(t("serverSettings.roleSaved"), "success");
    } catch (error) {
      setRoleError(getErrorMessage(error));
    } finally {
      setSavingRole(false);
    }
  };

  const deleteRole = async (role: ServerRole) => {
    if (roleBusy) return;
    setRoleBusy(true);
    setRoleError(null);
    try {
      const updated = await api.deleteRole(serverId, role.id);
      onWorkspaceChange(updated);
      if (editor.roleId === role.id) setEditor(EMPTY_EDITOR);
      setRoleToDelete(null);
      notify(t("serverSettings.roleDeleted"), "success");
    } catch (error) {
      setRoleToDelete(null);
      setRoleError(getErrorMessage(error));
    } finally {
      setRoleBusy(false);
    }
  };

  const changeMemberRole = async (memberId: string, roleId: string) => {
    if (!canManageRoles || memberBusy) return;
    setRoleError(null);
    setMemberBusy(memberId);
    try {
      const updated = await api.setMemberRole(serverId, memberId, roleId || null);
      onWorkspaceChange(updated);
      notify(t("serverSettings.memberRoleSaved"), "success");
    } catch (error) {
      notify(getErrorMessage(error), "error");
    } finally {
      setMemberBusy(null);
    }
  };

  const createInvite = async (event: FormEvent) => {
    event.preventDefault();
    if (creatingInvite || !canManageInvites) return;
    setInviteError(null);
    const maxUses = Math.max(0, Math.min(100, Number.parseInt(inviteMaxUses, 10) || 0));
    const expiresInDays = Math.max(0, Math.min(365, Number.parseInt(inviteExpires, 10) || 0));
    setCreatingInvite(true);
    try {
      const oldCodes = new Set(server.invites.map((invite) => invite.code));
      const updated = await api.createInvite(serverId, maxUses, expiresInDays);
      onWorkspaceChange(updated);
      const updatedServer = replaceServer(updated);
      const created = updatedServer?.invites.find((invite) => !oldCodes.has(invite.code));
      notify(
        t("serverSettings.inviteCreated", { code: created?.code ?? "" }),
        "success",
      );
    } catch (error) {
      setInviteError(getErrorMessage(error));
    } finally {
      setCreatingInvite(false);
    }
  };

  const revokeInvite = async (code: string) => {
    if (inviteBusy || !canManageInvites) return;
    setInviteError(null);
    setInviteBusy(code);
    try {
      const updated = await api.revokeInvite(serverId, code);
      onWorkspaceChange(updated);
      notify(t("serverSettings.inviteRevokedToast"), "success");
    } catch (error) {
      notify(getErrorMessage(error), "error");
    } finally {
      setInviteBusy(null);
    }
  };

  const copyInviteLink = async (code: string) => {
    const ok = await copyToClipboard(`https://rustcord.gg/${code}`);
    if (ok) notify(t("serverSettings.inviteCopied"), "success");
    else notify(`rustcord.gg/${code}`, "info");
  };

  const memberName = (id: string): string => {
    if (server.members.some((member) => member.id === id)) {
      return server.members.find((member) => member.id === id)?.displayName ?? id;
    }
    if (workspace.profile.id === id) return workspace.profile.displayName;
    return id;
  };

  const isInviteActive = (invite: Server["invites"][number]): boolean => {
    if (invite.revoked) return false;
    if (invite.expiresAt !== null && invite.expiresAt <= Date.now()) return false;
    if (invite.maxUses > 0 && invite.uses >= invite.maxUses) return false;
    return true;
  };

  const canCreateRole = canManageRoles && server.roles.length < 20;

  return (
    <>
      <div
        className="modal-backdrop"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div
          className="modal-card ss-card"
          role="dialog"
          aria-modal="true"
          aria-label={t("serverSettings.title")}
        >
          <div className="modal-head">
            <span
              className="modal-head-icon ss-head-icon"
              style={{ background: server.color }}
            >
              {server.iconEmoji || server.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="modal-head-text">
              <h3>{t("serverSettings.title")}</h3>
              <p>{t("serverSettings.subtitle", { name: server.name })}</p>
            </div>
            <button
              type="button"
              className="modal-close"
              onClick={onClose}
              aria-label={t("common.close")}
              title={t("common.close")}
            >
              <X size={18} />
            </button>
          </div>

          <div className="ss-tabs" role="tablist" aria-label={t("serverSettings.tabsAria")}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "overview"}
              className={`ss-tab ${tab === "overview" ? "is-active" : ""}`}
              onClick={() => setTab("overview")}
            >
              <SettingsIcon size={15} />
              {t("serverSettings.tab.overview")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "roles"}
              className={`ss-tab ${tab === "roles" ? "is-active" : ""}`}
              onClick={() => setTab("roles")}
            >
              <Shield size={15} />
              {t("serverSettings.tab.roles")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "invites"}
              className={`ss-tab ${tab === "invites" ? "is-active" : ""}`}
              onClick={() => setTab("invites")}
            >
              <Link2 size={15} />
              {t("serverSettings.tab.invites")}
            </button>
          </div>

          <div className="ss-body">
            {tab === "overview" && (
              <form className="ss-pane" onSubmit={saveOverview} noValidate>
                {!canManageServer && (
                  <div className="form-banner form-banner-info">
                    <Shield size={15} />
                    <span>{t("serverSettings.viewOnly")}</span>
                  </div>
                )}
                <div className="ss-overview-preview">
                  <span
                    className="server-preview-tile"
                    style={{ "--server-color": color } as CSSProperties}
                  >
                    {emoji || (name.trim() || "R").slice(0, 1).toUpperCase()}
                  </span>
                  <div>
                    <strong>{name.trim() || t("modal.createServer.previewName")}</strong>
                    <p>{description.trim() || t("modal.createServer.previewDesc")}</p>
                  </div>
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="ss-name">
                    {t("serverSettings.name")}
                  </label>
                  <div className="field-control">
                    <input
                      id="ss-name"
                      className="text-input"
                      type="text"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      maxLength={36}
                      disabled={!canManageServer}
                      autoComplete="off"
                    />
                  </div>
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="ss-description">
                    {t("serverSettings.description")}
                  </label>
                  <textarea
                    id="ss-description"
                    className="text-area"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder={t("serverSettings.descriptionPlaceholder")}
                    rows={2}
                    maxLength={160}
                    disabled={!canManageServer}
                  />
                </div>

                <div className="field-group">
                  <span className="field-label">{t("serverSettings.icon")}</span>
                  <div className="emoji-grid">
                    <button
                      type="button"
                      className={`emoji-tile emoji-tile-none ${emoji === "" ? "is-active" : ""}`}
                      onClick={() => canManageServer && setEmoji("")}
                      disabled={!canManageServer}
                      title={t("modal.createServer.iconHint")}
                    >
                      Ab
                    </button>
                    {SERVER_EMOJIS.slice(0, 15).map((item) => (
                      <button
                        key={item}
                        type="button"
                        className={`emoji-tile ${emoji === item ? "is-active" : ""}`}
                        onClick={() => canManageServer && setEmoji(item)}
                        disabled={!canManageServer}
                        aria-label={item}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field-group">
                  <span className="field-label">{t("serverSettings.color")}</span>
                  <div className="color-swatches">
                    {SERVER_COLORS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        className={`color-swatch ${color === item ? "is-active" : ""}`}
                        style={{ "--swatch": item } as CSSProperties}
                        onClick={() => canManageServer && setColor(item)}
                        disabled={!canManageServer}
                        aria-label={item}
                        title={item}
                      />
                    ))}
                  </div>
                </div>

                {overviewError && (
                  <div className="form-banner form-banner-error" role="alert">
                    <AlertTriangle size={15} />
                    <span>{overviewError}</span>
                  </div>
                )}

                {canManageServer && (
                  <div className="ss-save-row">
                    <button type="submit" className="btn btn-primary" disabled={savingOverview}>
                      {savingOverview ? (
                        <Loader2 size={15} className="spin" />
                      ) : (
                        <Check size={15} />
                      )}
                      {t("serverSettings.save")}
                    </button>
                  </div>
                )}

                {isOwner && (
                  <div className="ss-danger">
                    <div className="ss-danger-head">
                      <AlertTriangle size={16} />
                      <div>
                        <strong>{t("serverSettings.dangerTitle")}</strong>
                        <p>{t("serverSettings.dangerHint")}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger-ghost"
                      onClick={() => onRequestDelete(server)}
                    >
                      <Trash2 size={15} />
                      {t("serverSettings.deleteServer")}
                    </button>
                  </div>
                )}
              </form>
            )}

            {tab === "roles" && (
              <div className="ss-pane">
                <div className="ss-section-head">
                  <div>
                    <h4>{t("serverSettings.rolesTitle")}</h4>
                    <p>{t("serverSettings.rolesHint")}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={startNewRole}
                    disabled={!canCreateRole}
                    title={canCreateRole ? t("serverSettings.newRole") : t("serverSettings.roleLimit")}
                  >
                    <Plus size={15} />
                    {t("serverSettings.newRole")}
                  </button>
                </div>

                {server.roles.length >= 20 && (
                  <div className="form-banner form-banner-info">
                    <Shield size={15} />
                    <span>{t("serverSettings.roleLimit")}</span>
                  </div>
                )}
                {!canManageRoles && (
                  <div className="form-banner form-banner-info">
                    <Shield size={15} />
                    <span>{t("serverSettings.viewOnly")}</span>
                  </div>
                )}

                {server.roles.length === 0 ? (
                  <div className="ss-empty">
                    <Shield size={22} />
                    <b>{t("serverSettings.noRoles")}</b>
                    <span>{t("serverSettings.noRolesHint")}</span>
                  </div>
                ) : (
                  <div className="ss-role-list">
                    {server.roles.map((role) => {
                      const active = editor.roleId === role.id;
                      return (
                        <button
                          key={role.id}
                          type="button"
                          className={`ss-role-chip ${active ? "is-active" : ""}`}
                          onClick={() => selectRoleForEdit(role)}
                        >
                          <i style={{ background: role.color }} />
                          <span>{role.name}</span>
                          <small>
                            {role.permissions.length > 0
                              ? role.permissions.length
                              : t("serverSettings.roleNoPermissions")}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                )}

                <form className="ss-role-editor" onSubmit={saveRole} noValidate>
                  <div className="ss-role-editor-head">
                    <h5>
                      {editor.roleId
                        ? t("serverSettings.roleName")
                        : t("serverSettings.newRole")}
                    </h5>
                    <span>{t("serverSettings.roleEditorHint")}</span>
                  </div>
                  <div className="ss-role-editor-row">
                    <div className="field-group">
                      <label className="field-label" htmlFor="ss-role-name">
                        {t("serverSettings.roleName")}
                      </label>
                      <div className="field-control">
                        <input
                          id="ss-role-name"
                          className="text-input"
                          type="text"
                          value={editor.name}
                          onChange={(event) =>
                            setEditor((prev) => ({ ...prev, name: event.target.value }))
                          }
                          placeholder={t("serverSettings.roleNamePlaceholder")}
                          maxLength={32}
                          disabled={!canManageRoles}
                          autoComplete="off"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="field-group">
                    <span className="field-label">{t("serverSettings.roleColor")}</span>
                    <div className="color-swatches">
                      {AVATAR_COLORS.map((item) => (
                        <button
                          key={item}
                          type="button"
                          className={`color-swatch ${editor.color === item ? "is-active" : ""}`}
                          style={{ "--swatch": item } as CSSProperties}
                          onClick={() =>
                            canManageRoles && setEditor((prev) => ({ ...prev, color: item }))
                          }
                          disabled={!canManageRoles}
                          aria-label={item}
                          title={item}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="field-group">
                    <span className="field-label">{t("serverSettings.rolePermissions")}</span>
                    <div className="ss-permissions">
                      {PERMISSIONS.map((permission) => {
                        const checked = editor.permissions.includes(permission.id);
                        return (
                          <label
                            key={permission.id}
                            className={`ss-permission ${checked ? "is-checked" : ""}`}
                            title={t(permission.hintKey)}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePermission(permission.id)}
                              disabled={!canManageRoles}
                            />
                            <span className="ss-permission-box">
                              {checked && <Check size={12} />}
                            </span>
                            <span className="ss-permission-text">
                              <b>{t(permission.labelKey)}</b>
                              <small>{t(permission.hintKey)}</small>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {roleError && (
                    <div className="form-banner form-banner-error" role="alert">
                      <AlertTriangle size={15} />
                      <span>{roleError}</span>
                    </div>
                  )}

                  <div className="ss-save-row">
                    {editor.roleId && (
                      <button
                        type="button"
                        className="btn btn-danger-ghost"
                        onClick={() => {
                          const role = server.roles.find((item) => item.id === editor.roleId);
                          if (role) setRoleToDelete(role);
                        }}
                        disabled={!canManageRoles || roleBusy}
                      >
                        <Trash2 size={15} />
                        {t("serverSettings.roleDelete")}
                      </button>
                    )}
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={!canManageRoles || savingRole}
                    >
                      {savingRole ? (
                        <Loader2 size={15} className="spin" />
                      ) : editor.roleId ? (
                        <Check size={15} />
                      ) : (
                        <Plus size={15} />
                      )}
                      {editor.roleId
                        ? t("serverSettings.roleSave")
                        : t("serverSettings.roleCreate")}
                    </button>
                  </div>
                </form>

                <div className="ss-divider" />

                <div className="ss-section-head">
                  <div>
                    <h4>{t("serverSettings.membersTitle")}</h4>
                    <p>{t("serverSettings.membersHint")}</p>
                  </div>
                </div>

                <div className="ss-members">
                  {sortedMembers.map((member) => {
                    const custom = memberCustomRole(server, member);
                    const locked = member.role === "owner" || !canManageRoles;
                    const tone = roleTone(custom ? "custom" : member.role);
                    return (
                      <div className="ss-member-row" key={member.id}>
                        <Avatar
                          name={member.displayName}
                          color={member.avatarColor}
                          emoji={member.avatarEmoji}
                          size={32}
                          status={member.status === "invisible" ? "offline" : member.status}
                          showStatus
                        />
                        <div className="ss-member-info">
                          <span className="ss-member-name">
                            {member.displayName}
                            {member.id === profileId && (
                              <em className="member-you">{t("chat.you")}</em>
                            )}
                          </span>
                          <span className="ss-member-username">
                            <AtSign size={11} />
                            {member.username}
                          </span>
                        </div>
                        <span
                          className={`role-badge role-badge-${tone}`}
                          style={
                            custom ? { color: custom.color, borderColor: custom.color } : undefined
                          }
                        >
                          {custom
                            ? custom.name
                            : member.role === "owner"
                              ? t("serverSettings.builtinOwner")
                              : member.role === "admin"
                                ? t("serverSettings.builtinAdmin")
                                : member.role === "bot"
                                  ? t("serverSettings.builtinBot")
                                  : t("serverSettings.builtinMember")}
                        </span>
                        <select
                          className="select-input ss-member-select"
                          value={member.customRoleId ?? ""}
                          onChange={(event) =>
                            void changeMemberRole(member.id, event.target.value)
                          }
                          disabled={locked || memberBusy === member.id}
                          title={
                            member.role === "owner"
                              ? t("serverSettings.ownerLocked")
                              : t("serverSettings.noRole")
                          }
                          aria-label={`${member.displayName}: ${t("serverSettings.membersTitle")}`}
                        >
                          <option value="">{t("serverSettings.noRole")}</option>
                          {server.roles.map((role) => (
                            <option key={role.id} value={role.id}>
                              {role.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === "invites" && (
              <div className="ss-pane">
                <div className="ss-section-head">
                  <div>
                    <h4>{t("serverSettings.invitesTitle")}</h4>
                    <p>{t("serverSettings.invitesHint")}</p>
                  </div>
                </div>

                {!canManageInvites && (
                  <div className="form-banner form-banner-info">
                    <Shield size={15} />
                    <span>{t("serverSettings.viewOnly")}</span>
                  </div>
                )}

                <form className="ss-invite-form" onSubmit={createInvite} noValidate>
                  <div className="field-group">
                    <label className="field-label" htmlFor="ss-invite-uses">
                      {t("serverSettings.inviteMaxUses")}
                    </label>
                    <div className="field-control">
                      <input
                        id="ss-invite-uses"
                        className="text-input"
                        type="number"
                        min={0}
                        max={100}
                        value={inviteMaxUses}
                        onChange={(event) => setInviteMaxUses(event.target.value)}
                        disabled={!canManageInvites}
                      />
                    </div>
                  </div>
                  <div className="field-group">
                    <label className="field-label" htmlFor="ss-invite-expires">
                      {t("serverSettings.inviteExpires")}
                    </label>
                    <div className="field-control">
                      <input
                        id="ss-invite-expires"
                        className="text-input"
                        type="number"
                        min={0}
                        max={365}
                        value={inviteExpires}
                        onChange={(event) => setInviteExpires(event.target.value)}
                        disabled={!canManageInvites}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={!canManageInvites || creatingInvite}
                  >
                    {creatingInvite ? (
                      <Loader2 size={15} className="spin" />
                    ) : (
                      <Plus size={15} />
                    )}
                    {t("serverSettings.inviteCreate")}
                  </button>
                </form>

                {inviteError && (
                  <div className="form-banner form-banner-error" role="alert">
                    <AlertTriangle size={15} />
                    <span>{inviteError}</span>
                  </div>
                )}

                {sortedInvites.length === 0 ? (
                  <div className="ss-empty">
                    <Link2 size={22} />
                    <b>{t("serverSettings.inviteNone")}</b>
                    <span>{t("serverSettings.inviteNoneHint")}</span>
                  </div>
                ) : (
                  <div className="ss-invites">
                    {sortedInvites.map((invite) => {
                      const active = isInviteActive(invite);
                      const expired =
                        !invite.revoked &&
                        ((invite.expiresAt !== null && invite.expiresAt <= Date.now()) ||
                          (invite.maxUses > 0 && invite.uses >= invite.maxUses));
                      return (
                        <div
                          className={`ss-invite-row ${active ? "" : "is-inactive"}`}
                          key={invite.code}
                        >
                          <div className="ss-invite-code-wrap">
                            <code className="ss-invite-code">rustcord.gg/{invite.code}</code>
                            <span
                              className={`ss-invite-status ${
                                invite.revoked
                                  ? "is-revoked"
                                  : expired
                                    ? "is-expired"
                                    : "is-active"
                              }`}
                            >
                              {invite.revoked
                                ? t("serverSettings.inviteRevoked")
                                : expired
                                  ? t("serverSettings.inviteExpired")
                                  : t("serverSettings.inviteActive")}
                            </span>
                          </div>
                          <div className="ss-invite-meta">
                            <span>
                              <Users size={12} />
                              {t("serverSettings.inviteUses")}: {invite.uses} /{" "}
                              {invite.maxUses > 0
                                ? invite.maxUses
                                : t("serverSettings.inviteUnlimited")}
                            </span>
                            <span>
                              <Clock size={12} />
                              {t("serverSettings.inviteExpiresAt")}:{" "}
                              {invite.expiresAt
                                ? formatDateTime(invite.expiresAt)
                                : t("serverSettings.inviteNoExpiry")}
                            </span>
                            <span>
                              <AtSign size={12} />
                              {t("serverSettings.inviteCreatedBy", {
                                name: memberName(invite.createdBy),
                              })}
                            </span>
                          </div>
                          <div className="ss-invite-actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => void copyInviteLink(invite.code)}
                              title={t("serverSettings.inviteCopy")}
                            >
                              <Copy size={13} />
                              {t("serverSettings.inviteCopy")}
                            </button>
                            {active && canManageInvites && (
                              <button
                                type="button"
                                className="btn btn-danger-ghost btn-xs"
                                onClick={() => void revokeInvite(invite.code)}
                                disabled={inviteBusy === invite.code}
                              >
                                {inviteBusy === invite.code ? (
                                  <Loader2 size={13} className="spin" />
                                ) : (
                                  <Trash2 size={13} />
                                )}
                                {t("serverSettings.inviteRevoke")}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {roleToDelete && (
        <ConfirmDialog
          title={t("serverSettings.roleDeleteTitle")}
          message={t("serverSettings.roleDeleteText", { name: roleToDelete.name })}
          confirmLabel={t("serverSettings.roleDeleteLabel")}
          onClose={() => setRoleToDelete(null)}
          onConfirm={() => deleteRole(roleToDelete)}
        />
      )}
    </>
  );
}
