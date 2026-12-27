import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Download,
  Eraser,
  FileJson,
  Hash,
  HardDrive,
  LayoutDashboard,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Server as ServerIcon,
  Terminal,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, getErrorMessage } from "../lib/api";
import { copyToClipboard } from "../lib/clipboard";
import {
  APP_VERSION,
  AVATAR_COLORS,
  CONTACT_STATUSES,
  SERVER_COLORS,
} from "../lib/constants";
import {
  formatBytes,
  formatDateSeparator,
  formatTime,
  previewText,
} from "../lib/format";
import { useI18n } from "../lib/i18n";
import type {
  ChatType,
  DevInfo,
  Notify,
  Selection,
  UserStatus,
  Workspace,
} from "../types";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./Modals";

interface DevPanelProps {
  workspace: Workspace;
  onClose: () => void;
  onWorkspaceChange: (workspace: Workspace) => void;
  onNavigate: (selection: Selection) => void;
  notify: Notify;
}

type DevTab = "overview" | "contacts" | "servers" | "messages" | "data";

const DEV_TABS: { id: DevTab; labelKey: string; icon: ReactNode }[] = [
  { id: "overview", labelKey: "dev.tab.overview", icon: <LayoutDashboard size={15} /> },
  { id: "contacts", labelKey: "dev.tab.contacts", icon: <Users size={15} /> },
  { id: "servers", labelKey: "dev.tab.servers", icon: <ServerIcon size={15} /> },
  { id: "messages", labelKey: "dev.tab.messages", icon: <MessageSquare size={15} /> },
  { id: "data", labelKey: "dev.tab.data", icon: <Database size={15} /> },
];

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  action: () => Promise<void> | void;
}

interface DevChat {
  key: string;
  type: ChatType;
  id: string;
  label: string;
  groupKey: "dev.dmGroup" | "dev.channelGroup";
  chatId: string;
}

export function DevPanel({
  workspace,
  onClose,
  onWorkspaceChange,
  onNavigate,
  notify,
}: DevPanelProps) {
  const { t, plural, locale } = useI18n();
  const [tab, setTab] = useState<DevTab>("overview");
  const [info, setInfo] = useState<DevInfo | null>(null);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [infoBusy, setInfoBusy] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

  // --- Контакты: быстрые формы -------------------------------------------
  const [newContactName, setNewContactName] = useState("");
  const [newContactUsername, setNewContactUsername] = useState("");
  const [newContactStatus, setNewContactStatus] = useState<UserStatus>("online");
  const [contactBusy, setContactBusy] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  // --- Сообщества: формы --------------------------------------------------
  const [newServerName, setNewServerName] = useState("");
  const [serverBusy, setServerBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [expandedServer, setExpandedServer] = useState<string | null>(null);
  const [channelDrafts, setChannelDrafts] = useState<Record<string, string>>({});
  const [channelBusy, setChannelBusy] = useState<string | null>(null);

  // --- Сообщения: симулятор ----------------------------------------------
  const [chatKey, setChatKey] = useState<string>("");
  const [authorId, setAuthorId] = useState<string>("");
  const [devContent, setDevContent] = useState("");
  const [sendBusy, setSendBusy] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);

  // --- Данные: экспорт / импорт ------------------------------------------
  const [exported, setExported] = useState("");
  const [exportBusy, setExportBusy] = useState(false);
  const [importText, setImportText] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const refreshInfo = async () => {
    setInfoBusy(true);
    try {
      const value = await api.devInfo();
      setInfo(value);
      setInfoError(null);
    } catch (err) {
      setInfoError(getErrorMessage(err));
    } finally {
      setInfoBusy(false);
    }
  };

  useEffect(() => {
    void refreshInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !confirm) {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [onClose, confirm]);

  // -------------------------------------------------------------------------
  // Навигация по чатам и участникам
  // -------------------------------------------------------------------------

  const chats: DevChat[] = useMemo(() => {
    const list: DevChat[] = [];
    for (const contact of workspace.contacts) {
      list.push({
        key: `dm:${contact.id}`,
        type: "dm",
        id: contact.id,
        chatId: contact.id,
        label: contact.displayName,
        groupKey: "dev.dmGroup",
      });
    }
    for (const server of workspace.servers) {
      for (const channel of server.channels) {
        list.push({
          key: `channel:${channel.id}`,
          type: "channel",
          id: channel.id,
          chatId: channel.id,
          label: `${server.name} / #${channel.name}`,
          groupKey: "dev.channelGroup",
        });
      }
    }
    return list;
  }, [workspace.contacts, workspace.servers]);

  const selectedChat = chats.find((chat) => chat.key === chatKey) ?? chats[0] ?? null;

  useEffect(() => {
    if (chats.length === 0) {
      if (chatKey !== "") setChatKey("");
      return;
    }
    if (!chats.some((chat) => chat.key === chatKey)) {
      const firstContact = chats.find((chat) => chat.type === "dm");
      setChatKey((firstContact ?? chats[0]).key);
    }
  }, [chats, chatKey]);

  const participants: { id: string; name: string }[] = useMemo(() => {
    if (!selectedChat) return [];
    const you = ` (${t("dev.you")})`;
    if (selectedChat.type === "dm") {
      const contact = workspace.contacts.find((item) => item.id === selectedChat.chatId);
      const list = [{ id: workspace.profile.id, name: `${workspace.profile.displayName}${you}` }];
      if (contact) list.push({ id: contact.id, name: contact.displayName });
      return list;
    }
    const server = workspace.servers.find((s) =>
      s.channels.some((channel) => channel.id === selectedChat.chatId),
    );
    if (!server) return [];
    return server.members.map((member) => ({
      id: member.id,
      name: `${member.displayName}${member.id === workspace.profile.id ? you : ""}`,
    }));
  }, [selectedChat, workspace.contacts, workspace.profile, workspace.servers, t]);

  useEffect(() => {
    if (participants.length === 0) {
      setAuthorId("");
      return;
    }
    if (!participants.some((p) => p.id === authorId)) {
      const incoming = participants.find((p) => p.id !== workspace.profile.id);
      setAuthorId((incoming ?? participants[0]).id);
    }
  }, [participants, authorId, workspace.profile.id]);

  const selectedMessages = useMemo(() => {
    if (!selectedChat) return [];
    if (selectedChat.type === "dm") {
      return workspace.contacts.find((c) => c.id === selectedChat.chatId)?.messages ?? [];
    }
    for (const server of workspace.servers) {
      const channel = server.channels.find((c) => c.id === selectedChat.chatId);
      if (channel) return channel.messages;
    }
    return [];
  }, [selectedChat, workspace.contacts, workspace.servers]);

  const groupedChats = useMemo(() => {
    const groups = new Map<string, DevChat[]>();
    for (const chat of chats) {
      const list = groups.get(chat.groupKey) ?? [];
      list.push(chat);
      groups.set(chat.groupKey, list);
    }
    return [...groups.entries()];
  }, [chats]);

  // -------------------------------------------------------------------------
  // Действия
  // -------------------------------------------------------------------------

  const statContacts = info?.contactsCount ?? workspace.contacts.length;
  const statServers = info?.serversCount ?? workspace.servers.length;
  const statChannels =
    info?.channelsCount ?? workspace.servers.reduce((sum, s) => sum + s.channels.length, 0);
  const statMessages =
    info?.messagesCount ??
    workspace.contacts.reduce((sum, c) => sum + c.messages.length, 0) +
      workspace.servers.reduce(
        (sum, s) => sum + s.channels.reduce((acc, c) => acc + c.messages.length, 0),
        0,
      );

  const createContact = async (event: FormEvent) => {
    event.preventDefault();
    if (contactBusy) return;
    setContactError(null);
    const name = newContactName.trim();
    if (name.length < 2) {
      setContactError(t("dev.nameMin"));
      return;
    }
    setContactBusy(true);
    try {
      const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const ws = await api.createContact({
        displayName: name,
        username:
          newContactUsername.trim().replace(/^@/, "") ||
          name.toLowerCase().replace(/\s+/g, "_"),
        status: newContactStatus,
        customStatus: "",
        avatarColor: color,
        avatarEmoji: "",
        bio: "",
      });
      onWorkspaceChange(ws);
      setNewContactName("");
      setNewContactUsername("");
      notify(t("dev.contactCreated", { name }), "success");
      void refreshInfo();
    } catch (err) {
      setContactError(getErrorMessage(err));
    } finally {
      setContactBusy(false);
    }
  };

  const deleteContact = (id: string, name: string) => {
    setConfirm({
      title: t("dev.contactDeleteTitle"),
      message: t("dev.contactDeleteText", { name }),
      confirmLabel: t("dev.contactDeleteLabel"),
      action: async () => {
        const ws = await api.deleteContact(id);
        onWorkspaceChange(ws);
        notify(t("dev.contactDeleted", { name }), "success");
        void refreshInfo();
      },
    });
  };

  const createServer = async (event: FormEvent) => {
    event.preventDefault();
    if (serverBusy) return;
    setServerError(null);
    const name = newServerName.trim();
    if (name.length < 2) {
      setServerError(t("dev.serverNameMin"));
      return;
    }
    setServerBusy(true);
    try {
      const ws = await api.createServer({
        name,
        iconEmoji: "💬",
        color: SERVER_COLORS[Math.floor(Math.random() * SERVER_COLORS.length)],
        description: t("dev.serverDescription"),
      });
      onWorkspaceChange(ws);
      setNewServerName("");
      notify(t("dev.serverCreated", { name }), "success");
      void refreshInfo();
    } catch (err) {
      setServerError(getErrorMessage(err));
    } finally {
      setServerBusy(false);
    }
  };

  const deleteServer = (id: string, name: string) => {
    setConfirm({
      title: t("dev.serverDeleteTitle"),
      message: t("dev.serverDeleteText", { name }),
      confirmLabel: t("dev.serverDeleteLabel"),
      action: async () => {
        const ws = await api.deleteServer(id);
        onWorkspaceChange(ws);
        notify(t("dev.serverDeleted", { name }), "success");
        void refreshInfo();
      },
    });
  };

  const addChannel = async (serverId: string, serverName: string) => {
    const draft = (channelDrafts[serverId] ?? "").trim();
    if (!draft || channelBusy) return;
    setChannelBusy(serverId);
    try {
      const ws = await api.createChannel(serverId, draft, "");
      onWorkspaceChange(ws);
      setChannelDrafts((prev) => ({ ...prev, [serverId]: "" }));
      notify(
        t("dev.channelCreatedToast", {
          name: draft.toLowerCase().replace(/\s+/g, "-"),
          server: serverName,
        }),
        "success",
      );
      void refreshInfo();
    } catch (err) {
      notify(getErrorMessage(err), "error");
    } finally {
      setChannelBusy(null);
    }
  };

  const deleteChannel = (serverId: string, channelId: string, channelName: string) => {
    setConfirm({
      title: t("dev.deleteChannelTitle"),
      message: t("dev.deleteChannelText", { name: channelName }),
      confirmLabel: t("dev.deleteChannelLabel"),
      action: async () => {
        const ws = await api.deleteChannel(serverId, channelId);
        onWorkspaceChange(ws);
        notify(t("dev.channelDeleted", { name: channelName }), "success");
        void refreshInfo();
      },
    });
  };

  const sendAs = async (event: FormEvent) => {
    event.preventDefault();
    if (sendBusy || !selectedChat || !authorId) return;
    const content = devContent.trim();
    if (!content) return;
    setSendBusy(true);
    try {
      const ws = await api.devSendAs(selectedChat.type, selectedChat.chatId, authorId, content);
      onWorkspaceChange(ws);
      setDevContent("");
      const author = participants.find((p) => p.id === authorId)?.name ?? t("dev.unknownParticipant");
      notify(t("dev.messageSentAs", { name: author }), "success");
      void refreshInfo();
    } catch (err) {
      notify(getErrorMessage(err), "error");
    } finally {
      setSendBusy(false);
    }
  };

  const clearChat = () => {
    if (!selectedChat) return;
    setConfirm({
      title: t("dev.clearChatTitle"),
      message: t("dev.clearChatText", { name: selectedChat.label }),
      confirmLabel: t("dev.clearChatLabel"),
      action: async () => {
        setClearBusy(true);
        try {
          const ws = await api.devClearChat(selectedChat.type, selectedChat.chatId);
          onWorkspaceChange(ws);
          notify(t("dev.chatCleared"), "success");
          void refreshInfo();
        } finally {
          setClearBusy(false);
        }
      },
    });
  };

  const deleteDevMessage = (messageId: string) => {
    if (!selectedChat) return;
    const run = async () => {
      const ws = await api.deleteMessage(selectedChat.type, selectedChat.chatId, messageId);
      onWorkspaceChange(ws);
      notify(t("dev.messageDeleted"), "success");
      void refreshInfo();
    };
    run().catch((err) => notify(getErrorMessage(err), "error"));
  };

  const doExport = async () => {
    if (exportBusy) return;
    setExportBusy(true);
    try {
      const json = await api.devExportJson();
      setExported(json);
      notify(t("dev.exportReady"), "success");
    } catch (err) {
      notify(getErrorMessage(err), "error");
    } finally {
      setExportBusy(false);
    }
  };

  const copyExport = async () => {
    if (!exported) return;
    const ok = await copyToClipboard(exported);
    notify(ok ? t("dev.copied") : t("dev.copyFailed"), ok ? "success" : "error");
  };

  const downloadExport = () => {
    if (!exported) return;
    try {
      const blob = new Blob([exported], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `rustcord-${workspace.profile.username}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      notify(t("dev.exportSaved"), "success");
    } catch {
      notify(t("dev.exportSaveFailed"), "error");
    }
  };

  const pickImportFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImportText(String(reader.result ?? ""));
      setImportError(null);
      notify(t("dev.fileLoaded", { name: file.name }), "info");
    };
    reader.onerror = () => setImportError(t("dev.fileReadFailed"));
    reader.readAsText(file);
  };

  const runImport = () => {
    if (importBusy) return;
    setImportError(null);
    const json = importText.trim();
    if (!json) {
      setImportError(t("dev.importEmpty"));
      return;
    }
    setConfirm({
      title: t("dev.importTitle"),
      message: t("dev.importText"),
      confirmLabel: t("dev.importLabel"),
      action: async () => {
        setImportBusy(true);
        try {
          const ws = await api.devImportJson(json);
          onWorkspaceChange(ws);
          setImportText("");
          setExported("");
          notify(t("dev.imported"), "success");
          void refreshInfo();
        } catch (err) {
          setImportError(getErrorMessage(err));
          throw err;
        } finally {
          setImportBusy(false);
        }
      },
    });
  };

  const resetWorkspace = () => {
    setConfirm({
      title: t("dev.resetTitle"),
      message: t("dev.resetText"),
      confirmLabel: t("dev.resetLabel"),
      action: async () => {
        setResetBusy(true);
        try {
          const ws = await api.devResetWorkspace();
          onWorkspaceChange(ws);
          setExported("");
          notify(t("dev.resetDone"), "success");
          void refreshInfo();
        } finally {
          setResetBusy(false);
        }
      },
    });
  };

  const deleteAccount = (id: string, name: string) => {
    setConfirm({
      title: t("dev.deleteAccountTitle"),
      message: t("dev.deleteAccountText", { name }),
      confirmLabel: t("dev.deleteAccount"),
      action: async () => {
        await api.devDeleteAccount(id);
        notify(t("dev.accountDeleted"), "success");
        void refreshInfo();
      },
    });
  };

  const navigateTo = (selection: Selection) => {
    onNavigate(selection);
    onClose();
  };

  // -------------------------------------------------------------------------
  // Рендер вкладок
  // -------------------------------------------------------------------------

  const renderOverview = () => (
    <div className="dev-pane">
      <div className="dev-stats">
        <div className="dev-stat">
          <span className="dev-stat-icon dev-stat-orange">
            <Users size={18} />
          </span>
          <span className="dev-stat-label">{t("dev.contactsCount")}</span>
          <b>{statContacts}</b>
        </div>
        <div className="dev-stat">
          <span className="dev-stat-icon dev-stat-blue">
            <ServerIcon size={18} />
          </span>
          <span className="dev-stat-label">{t("dev.serversCount")}</span>
          <b>{statServers}</b>
        </div>
        <div className="dev-stat">
          <span className="dev-stat-icon dev-stat-violet">
            <Hash size={18} />
          </span>
          <span className="dev-stat-label">{t("dev.channelsCount")}</span>
          <b>{statChannels}</b>
        </div>
        <div className="dev-stat">
          <span className="dev-stat-icon dev-stat-green">
            <MessageSquare size={18} />
          </span>
          <span className="dev-stat-label">{t("dev.messagesCount")}</span>
          <b>{statMessages}</b>
        </div>
      </div>

      <section className="dev-section">
        <div className="dev-section-head">
          <h4>{t("dev.runtime")}</h4>
          <button
            type="button"
            className="dev-icon-btn"
            onClick={() => void refreshInfo()}
            disabled={infoBusy}
            title={t("dev.refresh")}
            aria-label={t("dev.refresh")}
          >
            <RefreshCw size={15} className={infoBusy ? "spin" : ""} />
          </button>
        </div>
        {infoError && (
          <div className="form-banner form-banner-error" role="alert">
            <AlertTriangle size={15} />
            <span>{infoError}</span>
          </div>
        )}
        <div className="dev-kv-grid">
          <div className="dev-kv">
            <span>{t("dev.appVersion")}</span>
            <b>{info ? `v${info.appVersion}` : "—"}</b>
          </div>
          <div className="dev-kv">
            <span>{t("dev.backend")}</span>
            <b>{info?.backend ?? "—"}</b>
          </div>
          <div className="dev-kv">
            <span>{t("dev.platform")}</span>
            <b>{info ? `${info.platform} · ${info.arch}` : "—"}</b>
          </div>
          <div className="dev-kv">
            <span>{t("dev.storage")}</span>
            <b>{info ? formatBytes(info.storageBytes) : "—"}</b>
          </div>
          <div className="dev-kv">
            <span>{t("dev.storeVersion")}</span>
            <b>{info ? `v${info.storeVersion}` : "—"}</b>
          </div>
          <div className="dev-kv">
            <span>{t("dev.mediaCount")}</span>
            <b>{info ? info.mediaCount : "—"}</b>
          </div>
          <div className="dev-kv">
            <span>{t("dev.backupsCount")}</span>
            <b>{info ? info.backupsCount : "—"}</b>
          </div>
        </div>
        {info && (
          <div className="dev-path-row">
            <HardDrive size={15} />
            <code>{info.dataPath}</code>
            <button
              type="button"
              className="dev-icon-btn"
              onClick={async () => {
                const ok = await copyToClipboard(info.dataPath);
                notify(
                  ok ? t("dev.pathCopied") : t("dev.pathCopyFailed"),
                  ok ? "success" : "error",
                );
              }}
              title={t("dev.copyPath")}
              aria-label={t("dev.copyPath")}
            >
              <Copy size={14} />
            </button>
          </div>
        )}
      </section>

      <section className="dev-section">
        <div className="dev-section-head">
          <h4>{t("dev.accountsOnDevice")}</h4>
          <span className="dev-count-badge">{info?.accounts.length ?? 1}</span>
        </div>
        <div className="dev-account-list">
          {(info?.accounts ?? []).map((account) => (
            <div className={`dev-account ${account.isCurrent ? "is-current" : ""}`} key={account.id}>
              <span className="dev-account-avatar">{account.displayName.slice(0, 1).toUpperCase()}</span>
              <div className="dev-account-info">
                <div className="dev-account-name">
                  <b>{account.displayName}</b>
                  {account.isCurrent && <span className="chip-accent">{t("dev.current")}</span>}
                </div>
                <span className="dev-account-meta">
                  @{account.username} · {account.contactsCount}{" "}
                  {plural("dev.unit.contact", account.contactsCount)} · {account.serversCount}{" "}
                  {plural("dev.unit.community", account.serversCount)} · {account.messagesCount}{" "}
                  {plural("dev.unit.message", account.messagesCount)}
                </span>
              </div>
              {!account.isCurrent && (
                <button
                  type="button"
                  className="dev-icon-btn dev-icon-btn-danger"
                  onClick={() => deleteAccount(account.id, account.displayName)}
                  title={t("dev.deleteAccount")}
                  aria-label={t("dev.deleteAccountAria", { name: account.displayName })}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
          {info && info.accounts.length === 0 && (
            <div className="dev-empty">{t("dev.accountsEmpty")}</div>
          )}
        </div>
        <p className="dev-hint">{t("dev.accountsNote")}</p>
      </section>
    </div>
  );

  const renderContacts = () => (
    <div className="dev-pane">
      <section className="dev-section">
        <div className="dev-section-head">
          <h4>{t("dev.contacts")}</h4>
        </div>
        <form className="dev-inline-form" onSubmit={createContact} noValidate>
          <div className="dev-inline-row">
            <input
              className="text-input"
              type="text"
              value={newContactName}
              onChange={(event) => setNewContactName(event.target.value)}
              placeholder={t("dev.contactNamePlaceholder")}
              aria-label={t("dev.contactNameAria")}
              maxLength={32}
            />
            <input
              className="text-input"
              type="text"
              value={newContactUsername}
              onChange={(event) =>
                setNewContactUsername(event.target.value.replace(/\s+/g, "").replace(/^@/, ""))
              }
              placeholder={t("dev.contactUsernamePlaceholder")}
              aria-label={t("dev.contactUsernameAria")}
              maxLength={20}
              spellCheck={false}
            />
          </div>
          <div className="dev-inline-row">
            <select
              className="select-input"
              value={newContactStatus}
              onChange={(event) => setNewContactStatus(event.target.value as UserStatus)}
              aria-label={t("dev.contactStatusAria")}
            >
              {CONTACT_STATUSES.map((meta) => (
                <option key={meta.id} value={meta.id}>
                  {t(meta.labelKey)}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-primary btn-sm" disabled={contactBusy}>
              {contactBusy ? <Loader2 size={15} className="spin" /> : <UserPlus size={15} />}
              {t("dev.createContact")}
            </button>
          </div>
          {contactError && (
            <div className="form-banner form-banner-error" role="alert">
              <AlertTriangle size={15} />
              <span>{contactError}</span>
            </div>
          )}
        </form>
      </section>

      <section className="dev-section">
        <div className="dev-section-head">
          <h4>{t("dev.contactsCount")}</h4>
          <span className="dev-count-badge">{workspace.contacts.length}</span>
        </div>
        {workspace.contacts.length === 0 ? (
          <div className="dev-empty">{t("dev.contactsEmpty")}</div>
        ) : (
          <div className="dev-list">
            {workspace.contacts.map((contact) => (
              <div className="dev-row" key={contact.id}>
                <Avatar
                  name={contact.displayName}
                  color={contact.avatarColor}
                  emoji={contact.avatarEmoji}
                  size={34}
                  status={contact.status}
                  showStatus
                  ring="#16161f"
                />
                <div className="dev-row-info">
                  <b>{contact.displayName}</b>
                  <span>
                    @{contact.username} · {contact.messages.length}{" "}
                    {plural("dev.unit.message", contact.messages.length)}
                  </span>
                </div>
                <div className="dev-row-actions">
                  <button
                    type="button"
                    className="dev-icon-btn"
                    onClick={() => navigateTo({ type: "dm", id: contact.id })}
                    title={t("dev.openDialog")}
                    aria-label={t("dev.openDialogAria", { name: contact.displayName })}
                  >
                    <MessageSquare size={15} />
                  </button>
                  <button
                    type="button"
                    className="dev-icon-btn dev-icon-btn-danger"
                    onClick={() => deleteContact(contact.id, contact.displayName)}
                    title={t("dev.contactDeleteLabel")}
                    aria-label={t("dev.deleteContactAria", { name: contact.displayName })}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );

  const renderServers = () => (
    <div className="dev-pane">
      <section className="dev-section">
        <div className="dev-section-head">
          <h4>{t("dev.createServer")}</h4>
        </div>
        <form className="dev-inline-form" onSubmit={createServer} noValidate>
          <div className="dev-inline-row">
            <input
              className="text-input"
              type="text"
              value={newServerName}
              onChange={(event) => setNewServerName(event.target.value)}
              placeholder={t("dev.newServerPlaceholder")}
              aria-label={t("dev.newServerPlaceholder")}
              maxLength={36}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={serverBusy}>
              {serverBusy ? <Loader2 size={15} className="spin" /> : <Plus size={15} />}
              {t("dev.create")}
            </button>
          </div>
          {serverError && (
            <div className="form-banner form-banner-error" role="alert">
              <AlertTriangle size={15} />
              <span>{serverError}</span>
            </div>
          )}
        </form>
      </section>

      <section className="dev-section">
        <div className="dev-section-head">
          <h4>{t("dev.servers")}</h4>
          <span className="dev-count-badge">{workspace.servers.length}</span>
        </div>
        {workspace.servers.length === 0 ? (
          <div className="dev-empty">{t("dev.serversEmpty")}</div>
        ) : (
          <div className="dev-server-list">
            {workspace.servers.map((server) => {
              const open = expandedServer === server.id;
              return (
                <div className={`dev-server ${open ? "is-open" : ""}`} key={server.id}>
                  <div className="dev-server-head">
                    <button
                      type="button"
                      className="dev-server-toggle"
                      onClick={() => setExpandedServer(open ? null : server.id)}
                      aria-expanded={open}
                    >
                      <span className="dev-server-icon" style={{ background: server.color }}>
                        {server.iconEmoji || server.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="dev-server-info">
                        <b>{server.name}</b>
                        <span>
                          {server.channels.length}{" "}
                          {plural("dev.unit.channel", server.channels.length)} ·{" "}
                          {server.members.length}{" "}
                          {plural("dev.unit.member", server.members.length)} ·{" "}
                          {t("dev.inviteCodeLabel", { code: server.inviteCode })}
                        </span>
                      </span>
                      {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </button>
                    <button
                      type="button"
                      className="dev-icon-btn dev-icon-btn-danger"
                      onClick={() => deleteServer(server.id, server.name)}
                      title={t("dev.serverDeleteLabel")}
                      aria-label={t("dev.deleteServerAria", { name: server.name })}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  {open && (
                    <div className="dev-server-body">
                      {server.channels.map((channel) => (
                        <div className="dev-channel-row" key={channel.id}>
                          <Hash size={15} className="dev-channel-hash" />
                          <span className="dev-channel-name">{channel.name}</span>
                          <span className="dev-channel-count">
                            {channel.messages.length}{" "}
                            {plural("dev.unit.message", channel.messages.length)}
                          </span>
                          <button
                            type="button"
                            className="dev-icon-btn dev-icon-btn-sm"
                            onClick={() =>
                              navigateTo({ type: "channel", serverId: server.id, channelId: channel.id })
                            }
                            title={t("dev.openChannel")}
                            aria-label={t("dev.openChannelAria", { name: channel.name })}
                          >
                            <MessageSquare size={14} />
                          </button>
                          <button
                            type="button"
                            className="dev-icon-btn dev-icon-btn-sm dev-icon-btn-danger"
                            onClick={() => deleteChannel(server.id, channel.id, channel.name)}
                            disabled={server.channels.length <= 1}
                            title={
                              server.channels.length <= 1
                                ? t("dev.channelLast")
                                : t("dev.deleteChannel")
                            }
                            aria-label={`${t("dev.deleteChannel")} ${channel.name}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                      <div className="dev-channel-add">
                        <input
                          className="text-input text-input-sm"
                          type="text"
                          value={channelDrafts[server.id] ?? ""}
                          onChange={(event) =>
                            setChannelDrafts((prev) => ({ ...prev, [server.id]: event.target.value }))
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              void addChannel(server.id, server.name);
                            }
                          }}
                          placeholder={t("dev.newChannelPlaceholder")}
                          aria-label={t("dev.newChannelAria", { name: server.name })}
                          maxLength={32}
                          spellCheck={false}
                        />
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void addChannel(server.id, server.name)}
                          disabled={channelBusy === server.id || !(channelDrafts[server.id] ?? "").trim()}
                        >
                          {channelBusy === server.id ? (
                            <Loader2 size={14} className="spin" />
                          ) : (
                            <Plus size={14} />
                          )}
                          {t("dev.channelButton")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );

  const renderMessages = () => {
    const authorName =
      participants.find((p) => p.id === authorId)?.name ?? t("dev.unknownParticipant");
    return (
      <div className="dev-pane">
        <section className="dev-section">
          <div className="dev-section-head">
            <h4>{t("dev.messages")}</h4>
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="dev-chat-select">
              {t("dev.chat")}
            </label>
            <select
              id="dev-chat-select"
              className="select-input"
              value={selectedChat?.key ?? ""}
              onChange={(event) => setChatKey(event.target.value)}
            >
              {chats.length === 0 && <option value="">{t("dev.noChats")}</option>}
              {groupedChats.map(([groupKey, items]) => (
                <optgroup key={groupKey} label={t(groupKey)}>
                  {items.map((chat) => (
                    <option key={chat.key} value={chat.key}>
                      {chat.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <form className="dev-send-form" onSubmit={sendAs} noValidate>
            <div className="field-group">
              <label className="field-label" htmlFor="dev-author-select">
                {t("dev.authorLabel")}
              </label>
              <select
                id="dev-author-select"
                className="select-input"
                value={authorId}
                onChange={(event) => setAuthorId(event.target.value)}
                disabled={participants.length === 0}
              >
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="dev-message-text">
                {t("dev.messageText")}
              </label>
              <textarea
                id="dev-message-text"
                className="text-area"
                value={devContent}
                onChange={(event) => setDevContent(event.target.value)}
                placeholder={t("dev.writeAs", { name: authorName })}
                rows={3}
                maxLength={4000}
                disabled={!selectedChat}
              />
            </div>
            <div className="dev-send-actions">
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={sendBusy || !selectedChat || !devContent.trim() || !authorId}
              >
                {sendBusy ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
                {t("dev.sendAs")}
              </button>
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                onClick={clearChat}
                disabled={!selectedChat || clearBusy || selectedMessages.length === 0}
              >
                <Eraser size={15} />
                {t("dev.clearChat")}
              </button>
            </div>
            <p className="dev-hint">{t("dev.sendHint")}</p>
          </form>
        </section>

        <section className="dev-section">
          <div className="dev-section-head">
            <h4>{t("dev.recentMessages")}</h4>
            <span className="dev-count-badge">{selectedMessages.length}</span>
          </div>
          {selectedMessages.length === 0 ? (
            <div className="dev-empty">{t("dev.noMessages")}</div>
          ) : (
            <div className="dev-message-list">
              {selectedMessages
                .slice(-24)
                .reverse()
                .map((message) => (
                  <div className="dev-message" key={message.id}>
                    <div className="dev-message-head">
                      <b style={{ color: message.authorColor }}>{message.authorName}</b>
                      <span title={new Date(message.createdAt).toLocaleString(locale)}>
                        {formatDateSeparator(message.createdAt)}, {formatTime(message.createdAt)}
                      </span>
                      {message.editedAt && <em>{t("dev.edited")}</em>}
                      <button
                        type="button"
                        className="dev-icon-btn dev-icon-btn-sm dev-icon-btn-danger"
                        onClick={() => deleteDevMessage(message.id)}
                        title={t("dev.deleteMessage")}
                        aria-label={t("dev.deleteMessage")}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <p>{previewText(message.content)}</p>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>
    );
  };

  const renderData = () => (
    <div className="dev-pane">
      <section className="dev-section">
        <div className="dev-section-head">
          <h4>{t("dev.exportSection")}</h4>
        </div>
        <p className="dev-text">{t("dev.exportSectionHint")}</p>
        <div className="dev-send-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void doExport()}
            disabled={exportBusy}
          >
            {exportBusy ? <Loader2 size={15} className="spin" /> : <FileJson size={15} />}
            {exportBusy ? t("dev.exporting") : t("dev.exportBuild")}
          </button>
          {exported && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyExport()}>
                <Copy size={15} />
                {t("dev.copyJson")}
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={downloadExport}>
                <Download size={15} />
                {t("dev.downloadFile")}
              </button>
            </>
          )}
        </div>
        {exported && (
          <textarea
            className="dev-json-area"
            value={exported}
            readOnly
            rows={8}
            aria-label={t("dev.exportAria")}
            spellCheck={false}
          />
        )}
      </section>

      <section className="dev-section">
        <div className="dev-section-head">
          <h4>{t("dev.importSection")}</h4>
        </div>
        <p className="dev-text">{t("dev.importSectionHint")}</p>
        <textarea
          className="dev-json-area"
          value={importText}
          onChange={(event) => {
            setImportText(event.target.value);
            setImportError(null);
          }}
          placeholder='{ "profile": { ... }, "contacts": [ ... ], "servers": [ ... ] }'
          rows={6}
          aria-label={t("dev.importAria")}
          spellCheck={false}
        />
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="dev-file-input"
          onChange={(event) => {
            pickImportFile(event.target.files?.[0] ?? null);
            event.target.value = "";
          }}
        />
        {importError && (
          <div className="form-banner form-banner-error" role="alert">
            <AlertTriangle size={15} />
            <span>{importError}</span>
          </div>
        )}
        <div className="dev-send-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileRef.current?.click()}
            disabled={importBusy}
          >
            <Upload size={15} />
            {t("dev.chooseFile")}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={runImport}
            disabled={importBusy || !importText.trim()}
          >
            {importBusy ? <Loader2 size={15} className="spin" /> : <Upload size={15} />}
            {importBusy ? t("dev.importing") : t("dev.importLabel")}
          </button>
        </div>
      </section>

      <section className="dev-section dev-section-danger">
        <div className="dev-section-head">
          <h4>{t("dev.dangerZone")}</h4>
        </div>
        <p className="dev-text">{t("dev.dangerText")}</p>
        <button type="button" className="btn btn-danger btn-sm" onClick={resetWorkspace} disabled={resetBusy}>
          {resetBusy ? <Loader2 size={15} className="spin" /> : <RotateCcw size={15} />}
          {t("dev.reset")}
        </button>
      </section>
    </div>
  );

  return (
    <>
      <div
        className="dev-backdrop"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <aside className="dev-panel" role="dialog" aria-modal="true" aria-label={t("dev.title")}>
          <header className="dev-head">
            <div className="dev-head-main">
              <span className="dev-head-icon">
                <Terminal size={18} />
              </span>
              <div>
                <h3>
                  {t("dev.title")} <span className="chip-dev">DEV</span>
                </h3>
                <p>{t("dev.subtitle")}</p>
              </div>
            </div>
            <button
              type="button"
              className="modal-close"
              onClick={onClose}
              aria-label={t("dev.close")}
              title={`${t("common.close")} (Esc)`}
            >
              <X size={19} />
            </button>
          </header>

          <nav className="dev-tabs" role="tablist" aria-label={t("dev.tabsAria")}>
            {DEV_TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`dev-tab ${tab === item.id ? "is-active" : ""}`}
                onClick={() => setTab(item.id)}
              >
                {item.icon}
                {t(item.labelKey)}
              </button>
            ))}
          </nav>

          <div className="dev-scroll">
            {tab === "overview" && renderOverview()}
            {tab === "contacts" && renderContacts()}
            {tab === "servers" && renderServers()}
            {tab === "messages" && renderMessages()}
            {tab === "data" && renderData()}
          </div>

          <footer className="dev-foot">
            <span className="dev-foot-dot" />
            <span>
              <Activity size={13} />{" "}
              {t("dev.footerStack", { version: info?.appVersion ?? APP_VERSION })}
            </span>
            <span className="dev-foot-spacer" />
            <span>
              <Save size={13} /> {t("dev.footerSaved")}
            </span>
          </footer>
        </aside>
      </div>

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.confirmLabel}
          onClose={() => setConfirm(null)}
          onConfirm={confirm.action}
        />
      )}
    </>
  );
}
