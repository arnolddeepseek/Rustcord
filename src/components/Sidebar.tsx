import {
  Check,
  ChevronDown,
  Copy,
  Hash,
  HeadphoneOff,
  Headphones,
  Link2,
  LogOut,
  Mic,
  MicOff,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Settings,
  Terminal,
  Trash2,
  UserPlus,
  UserRound,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { copyToClipboard } from "../lib/clipboard";
import { PROFILE_STATUSES } from "../lib/constants";
import {
  formatSidebarTime,
  lastMessageOf,
  previewText,
} from "../lib/format";
import { useI18n } from "../lib/i18n";
import { hasPermission } from "../lib/permissions";
import type {
  Channel,
  ChatType,
  Contact,
  Notify,
  Selection,
  Server,
  SettingsTab,
  UserStatus,
  Workspace,
} from "../types";
import { Avatar } from "./Avatar";
import { useContextMenu, type ContextMenuItem } from "./ContextMenu";

export type ServerSettingsTab = "overview" | "roles" | "invites";

interface SidebarProps {
  workspace: Workspace;
  selection: Selection | null;
  onSelectContact: (id: string) => void;
  onSelectChannel: (serverId: string, channelId: string) => void;
  onAddContact: () => void;
  onAddChannel: (serverId: string) => void;
  onOpenServerSettings: (serverId: string, tab?: ServerSettingsTab) => void;
  onEditChannel: (serverId: string, channel: Channel) => void;
  onDeleteChannel: (serverId: string, channel: Channel) => void;
  onRequestDeleteContact: (contact: Contact) => void;
  onToggleChatPin: (chatType: ChatType, chatId: string) => void;
  onToggleChatMute: (chatType: ChatType, chatId: string) => void;
  onMarkRead: (chatType: ChatType, chatId: string) => void;
  onRequestDeleteServer: (server: Server) => void;
  onOpenSettings: (tab?: SettingsTab) => void;
  onOpenDev: () => void;
  onLogout: () => void;
  onUpdateStatus: (status: UserStatus) => void;
  notify: Notify;
}

interface UserPopoverProps {
  workspace: Workspace;
  onOpenSettings: (tab?: SettingsTab) => void;
  onOpenDev: () => void;
  onLogout: () => void;
  onUpdateStatus: (status: UserStatus) => void;
  onClose: () => void;
}

function UserPopover({
  workspace,
  onOpenSettings,
  onOpenDev,
  onLogout,
  onUpdateStatus,
  onClose,
}: UserPopoverProps) {
  const { t } = useI18n();
  const { profile } = workspace;
  return (
    <div className="user-popover" role="dialog" aria-label={t("sidebar.userMenuAria")}>
      <div
        className="user-popover-banner"
        style={{ "--banner-color": profile.avatarColor } as CSSProperties}
      />
      <div className="user-popover-head">
        <Avatar
          name={profile.displayName}
          color={profile.avatarColor}
          emoji={profile.avatarEmoji}
          size={58}
          status={profile.status}
          showStatus
          ring="#17171f"
        />
        <div className="user-popover-identity">
          <strong>{profile.displayName}</strong>
          <span>@{profile.username}</span>
        </div>
      </div>
      <div className="user-popover-body">
        {profile.customStatus && <p className="user-popover-status">«{profile.customStatus}»</p>}
        {profile.bio && <p className="user-popover-bio">{profile.bio}</p>}
        <div className="user-popover-divider" />
        <div className="user-popover-label">{t("sidebar.status")}</div>
        <div className="user-popover-statuses">
          {PROFILE_STATUSES.map((meta) => {
            const active = profile.status === meta.id;
            return (
              <button
                key={meta.id}
                type="button"
                className={`status-option ${active ? "is-active" : ""}`}
                onClick={() => onUpdateStatus(meta.id)}
                title={t(meta.descriptionKey)}
              >
                <span className="status-dot" style={{ background: meta.color }} />
                <span className="status-option-label">{t(meta.labelKey)}</span>
                {active && <Check size={15} />}
              </button>
            );
          })}
        </div>
        <div className="user-popover-divider" />
        <div className="user-popover-actions">
          <button
            type="button"
            className="popover-action"
            onClick={() => {
              onClose();
              onOpenSettings("profile");
            }}
          >
            <UserRound size={16} />
            <span>{t("sidebar.editProfile")}</span>
          </button>
          <button
            type="button"
            className="popover-action"
            onClick={() => {
              onClose();
              onOpenDev();
            }}
          >
            <Terminal size={16} />
            <span>{t("sidebar.devPanel")}</span>
            <kbd>Ctrl ⇧ D</kbd>
          </button>
          <button
            type="button"
            className="popover-action popover-action-danger"
            onClick={() => {
              onClose();
              onLogout();
            }}
          >
            <LogOut size={16} />
            <span>{t("sidebar.logout")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function Sidebar({
  workspace,
  selection,
  onSelectContact,
  onSelectChannel,
  onAddContact,
  onAddChannel,
  onOpenServerSettings,
  onEditChannel,
  onDeleteChannel,
  onRequestDeleteContact,
  onToggleChatPin,
  onToggleChatMute,
  onMarkRead,
  onRequestDeleteServer,
  onOpenSettings,
  onOpenDev,
  onLogout,
  onUpdateStatus,
  notify,
}: SidebarProps) {
  const { t, plural } = useI18n();
  const { openMenu } = useContextMenu();
  const [filter, setFilter] = useState("");
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const userPanelRef = useRef<HTMLDivElement>(null);
  const profileId = workspace.profile.id;

  const activeServer: Server | null =
    selection?.type === "channel"
      ? workspace.servers.find((server) => server.id === selection.serverId) ?? null
      : null;

  useEffect(() => {
    setFilter("");
  }, [activeServer?.id]);

  useEffect(() => {
    if (!popoverOpen) return;
    const handlePointer = (event: MouseEvent) => {
      if (userPanelRef.current && !userPanelRef.current.contains(event.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointer);
    window.addEventListener("keydown", handleKey, true);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      window.removeEventListener("keydown", handleKey, true);
    };
  }, [popoverOpen]);

  const query = filter.trim().toLowerCase();

  const contacts = useMemo(() => {
    if (!query) return workspace.contacts;
    return workspace.contacts.filter(
      (contact) =>
        contact.displayName.toLowerCase().includes(query) ||
        contact.username.toLowerCase().includes(query) ||
        contact.customStatus.toLowerCase().includes(query),
    );
  }, [workspace.contacts, query]);

  const pinnedContacts = contacts.filter((contact) => contact.pinned);
  const unpinnedContacts = contacts.filter((contact) => !contact.pinned);
  const onlineContacts = unpinnedContacts.filter((contact) => contact.status !== "offline");
  const offlineContacts = unpinnedContacts.filter((contact) => contact.status === "offline");

  const channels = useMemo(() => {
    if (!activeServer) return [];
    if (!query) return activeServer.channels;
    return activeServer.channels.filter(
      (channel) =>
        channel.name.toLowerCase().includes(query) ||
        channel.topic.toLowerCase().includes(query),
    );
  }, [activeServer, query]);

  const pinnedChannels = channels.filter((channel) => channel.pinned);
  const regularChannels = channels.filter((channel) => !channel.pinned);

  const activeInviteCode = useMemo(() => {
    if (!activeServer) return "";
    const now = Date.now();
    const active = activeServer.invites
      .filter(
        (invite) =>
          !invite.revoked &&
          (invite.expiresAt === null || invite.expiresAt > now) &&
          (invite.maxUses === 0 || invite.uses < invite.maxUses),
      )
      .sort((a, b) => b.createdAt - a.createdAt);
    return active[0]?.code ?? activeServer.inviteCode;
  }, [activeServer]);

  const canManageChannels = activeServer
    ? hasPermission(activeServer, profileId, "manage_channels")
    : false;

  const copyInvite = async (server: Server, code?: string) => {
    const inviteCode = code ?? activeInviteCode ?? server.inviteCode;
    const link = `https://rustcord.gg/${inviteCode}`;
    const ok = await copyToClipboard(link);
    if (ok) {
      notify(t("sidebar.inviteCopied", { code: inviteCode }), "success");
    } else {
      notify(t("sidebar.inviteCode", { code: inviteCode }), "info");
    }
  };

  const contactMenuItems = (contact: Contact): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [];
    if (contact.unread > 0) {
      items.push({
        id: "mark-read",
        label: t("sidebar.ctxMarkRead"),
        icon: <Check size={15} />,
        onSelect: () => onMarkRead("dm", contact.id),
      });
      items.push({ type: "separator" });
    }
    items.push({
      id: "pin",
      label: t(contact.pinned ? "sidebar.ctxUnpin" : "sidebar.ctxPin"),
      icon: <Pin size={15} />,
      onSelect: () => onToggleChatPin("dm", contact.id),
    });
    items.push({
      id: "mute",
      label: t(contact.muted ? "sidebar.ctxUnmute" : "sidebar.ctxMute"),
      icon: <VolumeX size={15} />,
      onSelect: () => onToggleChatMute("dm", contact.id),
    });
    items.push({ type: "separator" });
    items.push({
      id: "delete",
      label: t("sidebar.ctxDeleteContact"),
      icon: <Trash2 size={15} />,
      danger: true,
      onSelect: () => onRequestDeleteContact(contact),
    });
    return items;
  };

  const channelMenuItems = (server: Server, channel: Channel): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [
      {
        id: "pin",
        label: t(channel.pinned ? "sidebar.ctxUnpin" : "sidebar.ctxPin"),
        icon: <Pin size={15} />,
        onSelect: () => onToggleChatPin("channel", channel.id),
      },
      {
        id: "mute",
        label: t(channel.muted ? "sidebar.ctxUnmute" : "sidebar.ctxMute"),
        icon: <VolumeX size={15} />,
        onSelect: () => onToggleChatMute("channel", channel.id),
      },
    ];
    if (canManageChannels) {
      items.push({ type: "separator" });
      items.push({
        id: "edit",
        label: t("sidebar.ctxEditChannel"),
        icon: <Settings size={15} />,
        onSelect: () => onEditChannel(server.id, channel),
      });
      if (server.channels.length > 1) {
        items.push({
          id: "delete",
          label: t("sidebar.ctxDeleteChannel"),
          icon: <Trash2 size={15} />,
          danger: true,
          onSelect: () => onDeleteChannel(server.id, channel),
        });
      }
    }
    return items;
  };

  const serverMenuItems = (server: Server): ContextMenuItem[] => {
    const canInvites = hasPermission(server, profileId, "manage_invites");
    const isOwner = server.ownerId === profileId;
    const canChannels = hasPermission(server, profileId, "manage_channels");
    const items: ContextMenuItem[] = [
      {
        id: "settings",
        label: t("sidebar.ctxServerSettings"),
        icon: <Settings size={15} />,
        onSelect: () => onOpenServerSettings(server.id, "overview"),
      },
    ];
    if (canChannels) {
      items.push({
        id: "create-channel",
        label: t("sidebar.ctxCreateChannel"),
        icon: <Plus size={15} />,
        onSelect: () => onAddChannel(server.id),
      });
    }
    if (canInvites) {
      items.push({
        id: "create-invite",
        label: t("sidebar.ctxCreateInvite"),
        icon: <Link2 size={15} />,
        onSelect: () => onOpenServerSettings(server.id, "invites"),
      });
    }
    items.push({
      id: "copy-invite",
      label: t("sidebar.ctxCopyInvite"),
      icon: <Copy size={15} />,
      onSelect: () => void copyInvite(server, activeInviteCode || server.inviteCode),
    });
    if (isOwner) {
      items.push({ type: "separator" });
      items.push({
        id: "delete-server",
        label: t("sidebar.ctxDeleteServer"),
        icon: <Trash2 size={15} />,
        danger: true,
        onSelect: () => onRequestDeleteServer(server),
      });
    }
    return items;
  };

  const openChannelMenuFromButton = (
    event: ReactMouseEvent<HTMLButtonElement>,
    server: Server,
    channel: Channel,
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    openMenu({ clientX: rect.right, clientY: rect.bottom }, channelMenuItems(server, channel));
  };

  const renderContact = (contact: Contact) => {
    const active = selection?.type === "dm" && selection.id === contact.id;
    const last = lastMessageOf(contact);
    const mine = last?.authorId === profileId;
    const preview = last
      ? `${mine ? t("sidebar.youPrefix") : ""}${previewText(
          last.content || (last.attachments.length > 0 ? t("chat.attachmentOnly") : ""),
        )}`
      : contact.customStatus || t("sidebar.startDialog");
    return (
      <button
        key={contact.id}
        type="button"
        className={`dm-row ${active ? "is-active" : ""} ${contact.unread > 0 ? "has-unread" : ""} ${contact.muted ? "is-muted" : ""}`}
        onClick={() => onSelectContact(contact.id)}
        onContextMenu={(event) => openMenu(event, contactMenuItems(contact))}
        title={contact.customStatus || `@${contact.username}`}
        aria-current={active ? "page" : undefined}
      >
        <Avatar
          name={contact.displayName}
          color={contact.avatarColor}
          emoji={contact.avatarEmoji}
          size={40}
          status={contact.status}
          showStatus
        />
        <span className="dm-row-body">
          <span className="dm-row-top">
            <span className="dm-row-name">{contact.displayName}</span>
            {contact.roleLabel && <span className="mini-badge mini-badge-bot">{contact.roleLabel}</span>}
            {contact.pinned && (
              <span className="row-flag" title={t("sidebar.ctxPin")} aria-label={t("sidebar.ctxPin")}>
                <Pin size={11} />
              </span>
            )}
            {contact.muted && (
              <span className="row-flag" title={t("sidebar.channelMuted")} aria-label={t("sidebar.channelMuted")}>
                <VolumeX size={11} />
              </span>
            )}
            <span className="dm-row-time">
              {last ? formatSidebarTime(last.createdAt) : ""}
            </span>
          </span>
          <span className="dm-row-bottom">
            <span className="dm-row-preview">{preview}</span>
            {contact.unread > 0 && (
              <span
                className="unread-pill"
                aria-label={t("sidebar.unreadAria", { count: contact.unread })}
              >
                {contact.unread > 99 ? "99+" : contact.unread}
              </span>
            )}
          </span>
        </span>
      </button>
    );
  };

  const renderChannel = (server: Server, channel: Channel) => {
    const active =
      selection?.type === "channel" &&
      selection.serverId === server.id &&
      selection.channelId === channel.id;
    return (
      <div
        key={channel.id}
        className={`channel-row ${active ? "is-active" : ""} ${channel.unread > 0 ? "has-unread" : ""} ${channel.muted ? "is-muted" : ""}`}
        onContextMenu={(event) => openMenu(event, channelMenuItems(server, channel))}
      >
        <button
          type="button"
          className="channel-main"
          onClick={() => onSelectChannel(server.id, channel.id)}
          aria-current={active ? "page" : undefined}
          title={channel.topic || `#${channel.name}`}
        >
          <Hash size={17} className="channel-hash" />
          <span className="channel-name">{channel.name}</span>
          {channel.pinned && (
            <span className="row-flag" title={t("sidebar.ctxPin")} aria-label={t("sidebar.ctxPin")}>
              <Pin size={11} />
            </span>
          )}
          {channel.muted && (
            <span
              className="row-flag"
              title={t("sidebar.channelMuted")}
              aria-label={t("sidebar.channelMuted")}
            >
              <VolumeX size={12} />
            </span>
          )}
          {channel.unread > 0 && (
            <span
              className="channel-unread"
              aria-label={t("sidebar.unreadAria", { count: channel.unread })}
            >
              {channel.unread > 99 ? "99+" : channel.unread}
            </span>
          )}
        </button>
        <button
          type="button"
          className="channel-delete channel-more"
          onClick={(event) => openChannelMenuFromButton(event, server, channel)}
          title={t("chat.toolbarAria")}
          aria-label={`${t("chat.toolbarAria")}: #${channel.name}`}
          aria-haspopup="menu"
        >
          <MoreHorizontal size={15} />
        </button>
      </div>
    );
  };

  const { profile } = workspace;
  const onlineWord = plural("sidebar.contact", onlineContacts.length);
  const onlineMembers = activeServer
    ? activeServer.members.filter((member) => member.status !== "offline").length
    : 0;

  return (
    <aside
      className="sidebar"
      aria-label={
        activeServer
          ? t("sidebar.serverAria", { name: activeServer.name })
          : t("sidebar.dm")
      }
    >
      <div
        className="sidebar-header"
        onContextMenu={
          activeServer
            ? (event) => openMenu(event, serverMenuItems(activeServer))
            : undefined
        }
      >
        <div className="sidebar-title-wrap">
          <h2 className="sidebar-title">
            {activeServer ? activeServer.name : t("sidebar.dmTitle")}
          </h2>
          {activeServer ? (
            <span className="sidebar-subtitle">
              <span className="sidebar-online-dot" />
              {t("sidebar.onlineMembers", { count: onlineMembers })}
            </span>
          ) : (
            <span className="sidebar-subtitle">
              <span className="sidebar-online-dot" />
              {t("sidebar.contactsOnline", { count: onlineContacts.length, word: onlineWord })}
            </span>
          )}
        </div>
        <div className="sidebar-head-actions">
          {activeServer ? (
            <>
              <button
                type="button"
                className="sidebar-head-btn"
                onClick={() => onOpenServerSettings(activeServer.id, "overview")}
                title={t("sidebar.ctxServerSettings")}
                aria-label={t("sidebar.ctxServerSettings")}
              >
                <Settings size={17} />
              </button>
              {canManageChannels && (
                <button
                  type="button"
                  className="sidebar-head-btn"
                  onClick={() => onAddChannel(activeServer.id)}
                  title={t("sidebar.createChannel")}
                  aria-label={t("sidebar.createChannel")}
                >
                  <Plus size={18} />
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              className="sidebar-head-btn"
              onClick={onAddContact}
              title={t("sidebar.newContact")}
              aria-label={t("sidebar.newContact")}
            >
              <UserPlus size={17} />
            </button>
          )}
        </div>
      </div>

      <div className="sidebar-search">
        <Search size={15} className="sidebar-search-icon" />
        <input
          type="text"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={
            activeServer ? t("sidebar.searchChannels") : t("sidebar.searchContacts")
          }
          aria-label={
            activeServer ? t("sidebar.searchChannels") : t("sidebar.searchContacts")
          }
          spellCheck={false}
        />
        {filter && (
          <button
            type="button"
            className="sidebar-search-clear"
            onClick={() => setFilter("")}
            aria-label={t("sidebar.clearSearch")}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {activeServer ? (
        <div className="sidebar-scroll">
          <div className="channel-section">
            <div className="channel-section-title">
              <span>{t("sidebar.textChannels")}</span>
              <span className="channel-section-count">{activeServer.channels.length}</span>
            </div>
          </div>

          <div className="channel-list">
            {pinnedChannels.length > 0 && (
              <div className="sidebar-group-label">
                <Pin size={11} />
                {t("sidebar.pinned")}
              </div>
            )}
            {pinnedChannels.map((channel) => renderChannel(activeServer, channel))}
            {pinnedChannels.length > 0 && regularChannels.length > 0 && (
              <div className="sidebar-group-sep" />
            )}
            {regularChannels.map((channel) => renderChannel(activeServer, channel))}
            {channels.length === 0 && (
              <div className="sidebar-empty sidebar-empty-small">
                <span>{t("sidebar.channelsNotFound")}</span>
              </div>
            )}
          </div>

          {!query && (
            <button
              type="button"
              className="sidebar-invite"
              onClick={() => void copyInvite(activeServer)}
              title={t("sidebar.copyInviteTitle")}
            >
              <span className="sidebar-invite-icon">
                <Link2 size={16} />
              </span>
              <span className="sidebar-invite-text">
                <b>{t("sidebar.inviteFriends")}</b>
                <span>rustcord.gg/{activeInviteCode}</span>
              </span>
              <Copy size={14} className="sidebar-invite-copy" />
            </button>
          )}
        </div>
      ) : (
        <div className="sidebar-scroll">
          {workspace.contacts.length === 0 ? (
            <div className="sidebar-empty">
              <span className="sidebar-empty-icon">
                <UserPlus size={22} />
              </span>
              <b>{t("sidebar.noContacts")}</b>
              <span>{t("sidebar.noContactsHint")}</span>
              <button type="button" className="btn btn-primary btn-sm" onClick={onAddContact}>
                <Plus size={15} />
                {t("sidebar.newContact")}
              </button>
            </div>
          ) : contacts.length === 0 ? (
            <div className="sidebar-empty">
              <span className="sidebar-empty-icon">
                <Search size={20} />
              </span>
              <b>{t("sidebar.noResults")}</b>
              <span>{t("sidebar.noResultsHint")}</span>
            </div>
          ) : (
            <>
              {pinnedContacts.length > 0 && (
                <div className="dm-group">
                  <div className="dm-group-title">
                    <span>{t("sidebar.pinned")}</span>
                    <span className="dm-group-count">{pinnedContacts.length}</span>
                  </div>
                  {pinnedContacts.map(renderContact)}
                </div>
              )}
              {onlineContacts.length > 0 && (
                <div className="dm-group">
                  <div className="dm-group-title">
                    <span>{t("sidebar.online")}</span>
                    <span className="dm-group-count">{onlineContacts.length}</span>
                  </div>
                  {onlineContacts.map(renderContact)}
                </div>
              )}
              {offlineContacts.length > 0 && (
                <div className="dm-group">
                  <div className="dm-group-title">
                    <span>{t("sidebar.offline")}</span>
                    <span className="dm-group-count">{offlineContacts.length}</span>
                  </div>
                  {offlineContacts.map(renderContact)}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="user-panel" ref={userPanelRef}>
        {popoverOpen && (
          <UserPopover
            workspace={workspace}
            onOpenSettings={(tab) => onOpenSettings(tab)}
            onOpenDev={onOpenDev}
            onLogout={onLogout}
            onUpdateStatus={onUpdateStatus}
            onClose={() => setPopoverOpen(false)}
          />
        )}
        <button
          type="button"
          className={`user-panel-main ${popoverOpen ? "is-open" : ""}`}
          onClick={() => setPopoverOpen((value) => !value)}
          aria-expanded={popoverOpen}
          aria-haspopup="dialog"
          title={t("sidebar.openProfile")}
        >
          <Avatar
            name={profile.displayName}
            color={profile.avatarColor}
            emoji={profile.avatarEmoji}
            size={36}
            status={profile.status}
            showStatus
          />
          <span className="user-panel-info">
            <span className="user-panel-name">{profile.displayName}</span>
            <span className="user-panel-status">
              {profile.customStatus || `@${profile.username}`}
            </span>
          </span>
          <ChevronDown size={15} className={`user-panel-chevron ${popoverOpen ? "is-open" : ""}`} />
        </button>
        <div className="user-panel-actions">
          <button
            type="button"
            className={`panel-icon-btn ${muted ? "is-off" : ""}`}
            data-tip={muted ? t("sidebar.micOn") : t("sidebar.micOff")}
            aria-label={muted ? t("sidebar.micOn") : t("sidebar.micOff")}
            aria-pressed={muted}
            onClick={() => {
              const next = !muted;
              setMuted(next);
              notify(next ? t("sidebar.micOffToast") : t("sidebar.micOnToast"), "info");
            }}
          >
            {muted ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
          <button
            type="button"
            className={`panel-icon-btn ${deafened ? "is-off" : ""}`}
            data-tip={deafened ? t("sidebar.soundOn") : t("sidebar.soundOff")}
            aria-label={deafened ? t("sidebar.soundOn") : t("sidebar.soundOff")}
            aria-pressed={deafened}
            onClick={() => {
              const next = !deafened;
              setDeafened(next);
              if (next) setMuted(true);
              notify(next ? t("sidebar.soundOffToast") : t("sidebar.soundOnToast"), "info");
            }}
          >
            {deafened ? <HeadphoneOff size={17} /> : <Headphones size={17} />}
          </button>
          <button
            type="button"
            className="panel-icon-btn"
            data-tip={t("sidebar.settings")}
            aria-label={t("sidebar.settings")}
            onClick={() => {
              setPopoverOpen(false);
              onOpenSettings("account");
            }}
          >
            <Settings size={17} />
          </button>
        </div>
      </div>
    </aside>
  );
}
