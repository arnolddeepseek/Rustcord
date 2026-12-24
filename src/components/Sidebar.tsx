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
  Plus,
  Search,
  Settings,
  Terminal,
  Trash2,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { copyToClipboard } from "../lib/clipboard";
import { PROFILE_STATUSES } from "../lib/constants";
import {
  formatSidebarTime,
  lastMessageOf,
  pluralize,
  previewText,
} from "../lib/format";
import type {
  Channel,
  Notify,
  Selection,
  Server,
  SettingsTab,
  UserStatus,
  Workspace,
} from "../types";
import { Avatar } from "./Avatar";

interface SidebarProps {
  workspace: Workspace;
  selection: Selection | null;
  onSelectContact: (id: string) => void;
  onSelectChannel: (serverId: string, channelId: string) => void;
  onAddContact: () => void;
  onAddChannel: (serverId: string) => void;
  onDeleteChannel: (serverId: string, channel: Channel) => void;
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
  const { profile } = workspace;
  return (
    <div className="user-popover" role="dialog" aria-label="Профиль пользователя">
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
        <div className="user-popover-label">Статус</div>
        <div className="user-popover-statuses">
          {PROFILE_STATUSES.map((meta) => {
            const active = profile.status === meta.id;
            return (
              <button
                key={meta.id}
                type="button"
                className={`status-option ${active ? "is-active" : ""}`}
                onClick={() => onUpdateStatus(meta.id)}
                title={meta.description}
              >
                <span className="status-dot" style={{ background: meta.color }} />
                <span className="status-option-label">{meta.label}</span>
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
            <span>Настроить профиль</span>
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
            <span>Панель разработчика</span>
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
            <span>Выйти из аккаунта</span>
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
  onDeleteChannel,
  onOpenSettings,
  onOpenDev,
  onLogout,
  onUpdateStatus,
  notify,
}: SidebarProps) {
  const [filter, setFilter] = useState("");
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const userPanelRef = useRef<HTMLDivElement>(null);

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

  const onlineContacts = contacts.filter((contact) => contact.status !== "offline");
  const offlineContacts = contacts.filter((contact) => contact.status === "offline");

  const channels = useMemo(() => {
    if (!activeServer) return [];
    if (!query) return activeServer.channels;
    return activeServer.channels.filter(
      (channel) =>
        channel.name.toLowerCase().includes(query) ||
        channel.topic.toLowerCase().includes(query),
    );
  }, [activeServer, query]);

  const copyInvite = async (server: Server) => {
    const link = `https://rustcord.gg/${server.inviteCode}`;
    const ok = await copyToClipboard(link);
    if (ok) {
      notify(`Приглашение скопировано: rustcord.gg/${server.inviteCode}`, "success");
    } else {
      notify(`Код приглашения: ${server.inviteCode}`, "info");
    }
  };

  const renderContact = (contact: (typeof workspace.contacts)[number]) => {
    const active = selection?.type === "dm" && selection.id === contact.id;
    const last = lastMessageOf(contact);
    const mine = last?.authorId === workspace.profile.id;
    const preview = last
      ? `${mine ? "Вы: " : ""}${previewText(last.content)}`
      : contact.customStatus || "Начните диалог";
    return (
      <button
        key={contact.id}
        type="button"
        className={`dm-row ${active ? "is-active" : ""} ${contact.unread > 0 ? "has-unread" : ""}`}
        onClick={() => onSelectContact(contact.id)}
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
            <span className="dm-row-time">
              {last ? formatSidebarTime(last.createdAt) : ""}
            </span>
          </span>
          <span className="dm-row-bottom">
            <span className="dm-row-preview">{preview}</span>
            {contact.unread > 0 && (
              <span className="unread-pill">{contact.unread > 99 ? "99+" : contact.unread}</span>
            )}
          </span>
        </span>
      </button>
    );
  };

  const { profile } = workspace;

  return (
    <aside className="sidebar" aria-label={activeServer ? `Сообщество ${activeServer.name}` : "Личные сообщения"}>
      <div className="sidebar-header">
        <div className="sidebar-title-wrap">
          <h2 className="sidebar-title">
            {activeServer ? activeServer.name : "Личные сообщения"}
          </h2>
          {activeServer ? (
            <span className="sidebar-subtitle">
              <span className="sidebar-online-dot" />
              {activeServer.members.filter((m) => m.status !== "offline").length} в сети
            </span>
          ) : (
            <span className="sidebar-subtitle">
              <span className="sidebar-online-dot" />
              {onlineContacts.length} {pluralize(onlineContacts.length, "контакт", "контакта", "контактов")} в сети
            </span>
          )}
        </div>
        {activeServer ? (
          <button
            type="button"
            className="sidebar-head-btn"
            onClick={() => onAddChannel(activeServer.id)}
            title="Создать канал"
            aria-label="Создать канал"
          >
            <Plus size={18} />
          </button>
        ) : (
          <button
            type="button"
            className="sidebar-head-btn"
            onClick={onAddContact}
            title="Новый контакт"
            aria-label="Новый контакт"
          >
            <UserPlus size={17} />
          </button>
        )}
      </div>

      <div className="sidebar-search">
        <Search size={15} className="sidebar-search-icon" />
        <input
          type="text"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={activeServer ? "Поиск по каналам" : "Поиск по контактам"}
          aria-label={activeServer ? "Поиск по каналам" : "Поиск по контактам"}
          spellCheck={false}
        />
        {filter && (
          <button
            type="button"
            className="sidebar-search-clear"
            onClick={() => setFilter("")}
            aria-label="Очистить поиск"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {activeServer ? (
        <div className="sidebar-scroll">
          <div className="channel-section">
            <div className="channel-section-title">
              <span>Текстовые каналы</span>
              <span className="channel-section-count">{activeServer.channels.length}</span>
            </div>
          </div>

          <div className="channel-list">
            {channels.map((channel) => {
              const active =
                selection?.type === "channel" &&
                selection.serverId === activeServer.id &&
                selection.channelId === channel.id;
              return (
                <div
                  key={channel.id}
                  className={`channel-row ${active ? "is-active" : ""} ${channel.unread > 0 ? "has-unread" : ""}`}
                >
                  <button
                    type="button"
                    className="channel-main"
                    onClick={() => onSelectChannel(activeServer.id, channel.id)}
                    aria-current={active ? "page" : undefined}
                    title={channel.topic || `#${channel.name}`}
                  >
                    <Hash size={17} className="channel-hash" />
                    <span className="channel-name">{channel.name}</span>
                    {channel.unread > 0 && (
                      <span className="channel-unread">
                        {channel.unread > 99 ? "99+" : channel.unread}
                      </span>
                    )}
                  </button>
                  {activeServer.channels.length > 1 && (
                    <button
                      type="button"
                      className="channel-delete"
                      onClick={() => onDeleteChannel(activeServer.id, channel)}
                      title="Удалить канал"
                      aria-label={`Удалить канал ${channel.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              );
            })}
            {channels.length === 0 && (
              <div className="sidebar-empty sidebar-empty-small">
                <span>Каналы не найдены</span>
              </div>
            )}
          </div>

          {!query && (
            <button
              type="button"
              className="sidebar-invite"
              onClick={() => void copyInvite(activeServer)}
              title="Скопировать ссылку-приглашение"
            >
              <span className="sidebar-invite-icon">
                <Link2 size={16} />
              </span>
              <span className="sidebar-invite-text">
                <b>Пригласить друзей</b>
                <span>rustcord.gg/{activeServer.inviteCode}</span>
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
              <b>Пока нет контактов</b>
              <span>Добавь первый локальный контакт и начни переписку.</span>
              <button type="button" className="btn btn-primary btn-sm" onClick={onAddContact}>
                <Plus size={15} />
                Новый контакт
              </button>
            </div>
          ) : contacts.length === 0 ? (
            <div className="sidebar-empty">
              <span className="sidebar-empty-icon">
                <Search size={20} />
              </span>
              <b>Ничего не найдено</b>
              <span>Попробуй изменить запрос.</span>
            </div>
          ) : (
            <>
              {onlineContacts.length > 0 && (
                <div className="dm-group">
                  <div className="dm-group-title">
                    <span>В сети</span>
                    <span className="dm-group-count">{onlineContacts.length}</span>
                  </div>
                  {onlineContacts.map(renderContact)}
                </div>
              )}
              {offlineContacts.length > 0 && (
                <div className="dm-group">
                  <div className="dm-group-title">
                    <span>Не в сети</span>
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
          title="Открыть профиль"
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
            data-tip={muted ? "Включить микрофон" : "Выключить микрофон"}
            aria-label={muted ? "Включить микрофон" : "Выключить микрофон"}
            aria-pressed={muted}
            onClick={() => {
              const next = !muted;
              setMuted(next);
              notify(next ? "Микрофон выключен" : "Микрофон включён", "info");
            }}
          >
            {muted ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
          <button
            type="button"
            className={`panel-icon-btn ${deafened ? "is-off" : ""}`}
            data-tip={deafened ? "Включить звук" : "Выключить звук"}
            aria-label={deafened ? "Включить звук" : "Выключить звук"}
            aria-pressed={deafened}
            onClick={() => {
              const next = !deafened;
              setDeafened(next);
              if (next) setMuted(true);
              notify(next ? "Звук выключен" : "Звук включён", "info");
            }}
          >
            {deafened ? <HeadphoneOff size={17} /> : <Headphones size={17} />}
          </button>
          <button
            type="button"
            className="panel-icon-btn"
            data-tip="Настройки"
            aria-label="Настройки"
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
