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
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api, getErrorMessage } from "../lib/api";
import { copyToClipboard } from "../lib/clipboard";
import { AVATAR_COLORS, CONTACT_STATUSES, SERVER_COLORS } from "../lib/constants";
import { formatBytes, formatDateSeparator, formatTime, pluralize, previewText } from "../lib/format";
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

const DEV_TABS: { id: DevTab; label: string; icon: React.ReactNode }[] = [
  { id: "overview", label: "Обзор", icon: <LayoutDashboard size={15} /> },
  { id: "contacts", label: "Контакты", icon: <Users size={15} /> },
  { id: "servers", label: "Сообщества", icon: <ServerIcon size={15} /> },
  { id: "messages", label: "Сообщения", icon: <MessageSquare size={15} /> },
  { id: "data", label: "Данные", icon: <Database size={15} /> },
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
  group: string;
  chatId: string;
}

export function DevPanel({
  workspace,
  onClose,
  onWorkspaceChange,
  onNavigate,
  notify,
}: DevPanelProps) {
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
        group: "Личные сообщения",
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
          group: "Каналы сообществ",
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
    if (selectedChat.type === "dm") {
      const contact = workspace.contacts.find((item) => item.id === selectedChat.chatId);
      const list = [
        { id: workspace.profile.id, name: `${workspace.profile.displayName} (вы)` },
      ];
      if (contact) list.push({ id: contact.id, name: contact.displayName });
      return list;
    }
    const server = workspace.servers.find((s) =>
      s.channels.some((channel) => channel.id === selectedChat.chatId),
    );
    if (!server) return [];
    return server.members.map((member) => ({
      id: member.id,
      name: `${member.displayName}${member.id === workspace.profile.id ? " (вы)" : ""}`,
    }));
  }, [selectedChat, workspace.contacts, workspace.profile, workspace.servers]);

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
      const list = groups.get(chat.group) ?? [];
      list.push(chat);
      groups.set(chat.group, list);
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
      setContactError("Имя должно содержать минимум 2 символа");
      return;
    }
    setContactBusy(true);
    try {
      const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const ws = await api.createContact({
        displayName: name,
        username: newContactUsername.trim().replace(/^@/, "") || name.toLowerCase().replace(/\s+/g, "_"),
        status: newContactStatus,
        customStatus: "",
        avatarColor: color,
        avatarEmoji: "",
        bio: "",
      });
      onWorkspaceChange(ws);
      setNewContactName("");
      setNewContactUsername("");
      notify(`Контакт «${name}» создан`, "success");
      void refreshInfo();
    } catch (err) {
      setContactError(getErrorMessage(err));
    } finally {
      setContactBusy(false);
    }
  };

  const deleteContact = (id: string, name: string) => {
    setConfirm({
      title: "Удалить контакт?",
      message: `Контакт «${name}» и вся переписка с ним будут удалены из рабочего пространства.`,
      confirmLabel: "Удалить",
      action: async () => {
        const ws = await api.deleteContact(id);
        onWorkspaceChange(ws);
        notify(`Контакт «${name}» удалён`, "success");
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
      setServerError("Название должно содержать минимум 2 символа");
      return;
    }
    setServerBusy(true);
    try {
      const ws = await api.createServer({
        name,
        iconEmoji: "💬",
        color: SERVER_COLORS[Math.floor(Math.random() * SERVER_COLORS.length)],
        description: "Сообщество, созданное из панели разработчика.",
      });
      onWorkspaceChange(ws);
      setNewServerName("");
      notify(`Сообщество «${name}» создано`, "success");
      void refreshInfo();
    } catch (err) {
      setServerError(getErrorMessage(err));
    } finally {
      setServerBusy(false);
    }
  };

  const deleteServer = (id: string, name: string) => {
    setConfirm({
      title: "Удалить сообщество?",
      message: `Сообщество «${name}» со всеми каналами и сообщениями будет удалено без возможности восстановления.`,
      confirmLabel: "Удалить сообщество",
      action: async () => {
        const ws = await api.deleteServer(id);
        onWorkspaceChange(ws);
        notify(`Сообщество «${name}» удалено`, "success");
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
      notify(`Канал #${draft.toLowerCase().replace(/\s+/g, "-")} создан в «${serverName}»`, "success");
      void refreshInfo();
    } catch (err) {
      notify(getErrorMessage(err), "error");
    } finally {
      setChannelBusy(null);
    }
  };

  const deleteChannel = (serverId: string, channelId: string, channelName: string) => {
    setConfirm({
      title: "Удалить канал?",
      message: `Канал #${channelName} и все его сообщения будут удалены.`,
      confirmLabel: "Удалить канал",
      action: async () => {
        const ws = await api.deleteChannel(serverId, channelId);
        onWorkspaceChange(ws);
        notify(`Канал #${channelName} удалён`, "success");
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
      const author = participants.find((p) => p.id === authorId)?.name ?? "участника";
      notify(`Сообщение отправлено от имени: ${author}`, "success");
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
      title: "Очистить переписку?",
      message: `Все сообщения в «${selectedChat.label}» будут удалены. Сам контакт или канал останется.`,
      confirmLabel: "Очистить",
      action: async () => {
        setClearBusy(true);
        try {
          const ws = await api.devClearChat(selectedChat.type, selectedChat.chatId);
          onWorkspaceChange(ws);
          notify("Переписка очищена", "success");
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
      notify("Сообщение удалено", "success");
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
      notify("JSON рабочего пространства сформирован", "success");
    } catch (err) {
      notify(getErrorMessage(err), "error");
    } finally {
      setExportBusy(false);
    }
  };

  const copyExport = async () => {
    if (!exported) return;
    const ok = await copyToClipboard(exported);
    notify(ok ? "JSON скопирован в буфер обмена" : "Не удалось скопировать JSON", ok ? "success" : "error");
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
      notify("Файл экспорта сохранён", "success");
    } catch {
      notify("Не удалось сохранить файл — скопируйте JSON вручную", "error");
    }
  };

  const pickImportFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImportText(String(reader.result ?? ""));
      setImportError(null);
      notify(`Файл «${file.name}» загружен в поле импорта`, "info");
    };
    reader.onerror = () => setImportError("Не удалось прочитать файл");
    reader.readAsText(file);
  };

  const runImport = () => {
    if (importBusy) return;
    setImportError(null);
    const json = importText.trim();
    if (!json) {
      setImportError("Вставьте JSON или выберите файл экспорта");
      return;
    }
    setConfirm({
      title: "Импортировать данные?",
      message:
        "Текущее рабочее пространство (контакты, сообщества, сообщения и настройки) будет заменено содержимым JSON. Профиль и пароль останутся прежними.",
      confirmLabel: "Импортировать",
      action: async () => {
        setImportBusy(true);
        try {
          const ws = await api.devImportJson(json);
          onWorkspaceChange(ws);
          setImportText("");
          setExported("");
          notify("Рабочее пространство импортировано", "success");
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
      title: "Сбросить рабочее пространство?",
      message:
        "Все контакты, сообщества, каналы и сообщения будут заменены стартовым демо-набором. Профиль и настройки сохранятся.",
      confirmLabel: "Сбросить",
      action: async () => {
        setResetBusy(true);
        try {
          const ws = await api.devResetWorkspace();
          onWorkspaceChange(ws);
          setExported("");
          notify("Рабочее пространство сброшено к стартовому набору", "success");
          void refreshInfo();
        } finally {
          setResetBusy(false);
        }
      },
    });
  };

  const deleteAccount = (id: string, name: string) => {
    setConfirm({
      title: "Удалить аккаунт?",
      message: `Аккаунт «${name}» и всё его рабочее пространство будут удалены с устройства.`,
      confirmLabel: "Удалить аккаунт",
      action: async () => {
        await api.devDeleteAccount(id);
        notify(`Аккаунт «${name}» удалён`, "success");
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
          <span className="dev-stat-label">Контакты</span>
          <b>{statContacts}</b>
        </div>
        <div className="dev-stat">
          <span className="dev-stat-icon dev-stat-blue">
            <ServerIcon size={18} />
          </span>
          <span className="dev-stat-label">Сообщества</span>
          <b>{statServers}</b>
        </div>
        <div className="dev-stat">
          <span className="dev-stat-icon dev-stat-violet">
            <Hash size={18} />
          </span>
          <span className="dev-stat-label">Каналы</span>
          <b>{statChannels}</b>
        </div>
        <div className="dev-stat">
          <span className="dev-stat-icon dev-stat-green">
            <MessageSquare size={18} />
          </span>
          <span className="dev-stat-label">Сообщения</span>
          <b>{statMessages}</b>
        </div>
      </div>

      <section className="dev-section">
        <div className="dev-section-head">
          <h4>Среда выполнения</h4>
          <button
            type="button"
            className="dev-icon-btn"
            onClick={() => void refreshInfo()}
            disabled={infoBusy}
            title="Обновить данные"
            aria-label="Обновить данные"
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
            <span>Версия приложения</span>
            <b>{info ? `v${info.appVersion}` : "—"}</b>
          </div>
          <div className="dev-kv">
            <span>Бэкенд</span>
            <b>{info?.backend ?? "—"}</b>
          </div>
          <div className="dev-kv">
            <span>Платформа</span>
            <b>{info ? `${info.platform} · ${info.arch}` : "—"}</b>
          </div>
          <div className="dev-kv">
            <span>Размер хранилища</span>
            <b>{info ? formatBytes(info.storageBytes) : "—"}</b>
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
                notify(ok ? "Путь к данным скопирован" : "Не удалось скопировать путь", ok ? "success" : "error");
              }}
              title="Скопировать путь"
              aria-label="Скопировать путь к данным"
            >
              <Copy size={14} />
            </button>
          </div>
        )}
      </section>

      <section className="dev-section">
        <div className="dev-section-head">
          <h4>Аккаунты на устройстве</h4>
          <span className="dev-count-badge">{info?.accounts.length ?? 1}</span>
        </div>
        <div className="dev-account-list">
          {(info?.accounts ?? []).map((account) => (
            <div className={`dev-account ${account.isCurrent ? "is-current" : ""}`} key={account.id}>
              <span className="dev-account-avatar">{account.displayName.slice(0, 1).toUpperCase()}</span>
              <div className="dev-account-info">
                <div className="dev-account-name">
                  <b>{account.displayName}</b>
                  {account.isCurrent && <span className="chip-accent">Текущий</span>}
                </div>
                <span className="dev-account-meta">
                  @{account.username} · {account.contactsCount}{" "}
                  {pluralize(account.contactsCount, "контакт", "контакта", "контактов")} ·{" "}
                  {account.serversCount} {pluralize(account.serversCount, "сообщество", "сообщества", "сообществ")} ·{" "}
                  {account.messagesCount} {pluralize(account.messagesCount, "сообщение", "сообщения", "сообщений")}
                </span>
              </div>
              {!account.isCurrent && (
                <button
                  type="button"
                  className="dev-icon-btn dev-icon-btn-danger"
                  onClick={() => deleteAccount(account.id, account.displayName)}
                  title="Удалить аккаунт"
                  aria-label={`Удалить аккаунт ${account.displayName}`}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
          {info && info.accounts.length === 0 && (
            <div className="dev-empty">Нет данных об аккаунтах</div>
          )}
        </div>
        <p className="dev-hint">
          Текущий аккаунт удалить нельзя. Переключение между аккаунтами — через выход и вход.
        </p>
      </section>
    </div>
  );

  const renderContacts = () => (
    <div className="dev-pane">
      <section className="dev-section">
        <div className="dev-section-head">
          <h4>Быстрое создание контакта</h4>
        </div>
        <form className="dev-inline-form" onSubmit={createContact} noValidate>
          <div className="dev-inline-row">
            <input
              className="text-input"
              type="text"
              value={newContactName}
              onChange={(event) => setNewContactName(event.target.value)}
              placeholder="Отображаемое имя"
              aria-label="Отображаемое имя нового контакта"
              maxLength={32}
            />
            <input
              className="text-input"
              type="text"
              value={newContactUsername}
              onChange={(event) => setNewContactUsername(event.target.value.replace(/\s+/g, "").replace(/^@/, ""))}
              placeholder="username (необязательно)"
              aria-label="Имя пользователя нового контакта"
              maxLength={20}
              spellCheck={false}
            />
          </div>
          <div className="dev-inline-row">
            <select
              className="select-input"
              value={newContactStatus}
              onChange={(event) => setNewContactStatus(event.target.value as UserStatus)}
              aria-label="Статус нового контакта"
            >
              {CONTACT_STATUSES.map((meta) => (
                <option key={meta.id} value={meta.id}>
                  {meta.label}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-primary btn-sm" disabled={contactBusy}>
              {contactBusy ? <Loader2 size={15} className="spin" /> : <UserPlus size={15} />}
              Создать контакт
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
          <h4>Контакты</h4>
          <span className="dev-count-badge">{workspace.contacts.length}</span>
        </div>
        {workspace.contacts.length === 0 ? (
          <div className="dev-empty">Контактов пока нет — создайте первый выше.</div>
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
                    {pluralize(contact.messages.length, "сообщение", "сообщения", "сообщений")}
                  </span>
                </div>
                <div className="dev-row-actions">
                  <button
                    type="button"
                    className="dev-icon-btn"
                    onClick={() => navigateTo({ type: "dm", id: contact.id })}
                    title="Открыть диалог"
                    aria-label={`Открыть диалог: ${contact.displayName}`}
                  >
                    <MessageSquare size={15} />
                  </button>
                  <button
                    type="button"
                    className="dev-icon-btn dev-icon-btn-danger"
                    onClick={() => deleteContact(contact.id, contact.displayName)}
                    title="Удалить контакт"
                    aria-label={`Удалить контакт: ${contact.displayName}`}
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
          <h4>Создать сообщество</h4>
        </div>
        <form className="dev-inline-form" onSubmit={createServer} noValidate>
          <div className="dev-inline-row">
            <input
              className="text-input"
              type="text"
              value={newServerName}
              onChange={(event) => setNewServerName(event.target.value)}
              placeholder="Название сообщества"
              aria-label="Название нового сообщества"
              maxLength={36}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={serverBusy}>
              {serverBusy ? <Loader2 size={15} className="spin" /> : <Plus size={15} />}
              Создать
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
          <h4>Сообщества и каналы</h4>
          <span className="dev-count-badge">{workspace.servers.length}</span>
        </div>
        {workspace.servers.length === 0 ? (
          <div className="dev-empty">Сообществ пока нет.</div>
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
                          {pluralize(server.channels.length, "канал", "канала", "каналов")} ·{" "}
                          {server.members.length}{" "}
                          {pluralize(server.members.length, "участник", "участника", "участников")} · код:{" "}
                          {server.inviteCode}
                        </span>
                      </span>
                      {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </button>
                    <button
                      type="button"
                      className="dev-icon-btn dev-icon-btn-danger"
                      onClick={() => deleteServer(server.id, server.name)}
                      title="Удалить сообщество"
                      aria-label={`Удалить сообщество ${server.name}`}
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
                            {pluralize(channel.messages.length, "сообщение", "сообщения", "сообщений")}
                          </span>
                          <button
                            type="button"
                            className="dev-icon-btn dev-icon-btn-sm"
                            onClick={() =>
                              navigateTo({ type: "channel", serverId: server.id, channelId: channel.id })
                            }
                            title="Открыть канал"
                            aria-label={`Открыть канал ${channel.name}`}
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
                                ? "Нельзя удалить единственный канал"
                                : "Удалить канал"
                            }
                            aria-label={`Удалить канал ${channel.name}`}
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
                          placeholder="название-нового-канала"
                          aria-label={`Название нового канала в ${server.name}`}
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
                          Канал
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
    const authorName = participants.find((p) => p.id === authorId)?.name ?? "участника";
    return (
      <div className="dev-pane">
        <section className="dev-section">
          <div className="dev-section-head">
            <h4>Симулятор переписки</h4>
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="dev-chat-select">
              Чат
            </label>
            <select
              id="dev-chat-select"
              className="select-input"
              value={selectedChat?.key ?? ""}
              onChange={(event) => setChatKey(event.target.value)}
            >
              {chats.length === 0 && <option value="">Нет доступных чатов</option>}
              {groupedChats.map(([group, items]) => (
                <optgroup key={group} label={group}>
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
                Автор сообщения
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
                Текст сообщения
              </label>
              <textarea
                id="dev-message-text"
                className="text-area"
                value={devContent}
                onChange={(event) => setDevContent(event.target.value)}
                placeholder={`Напишите от имени: ${authorName}`}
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
                Отправить от имени автора
              </button>
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                onClick={clearChat}
                disabled={!selectedChat || clearBusy || selectedMessages.length === 0}
              >
                <Eraser size={15} />
                Очистить чат
              </button>
            </div>
            <p className="dev-hint">
              Сообщение от другого участника появится как входящее и увеличит счётчик непрочитанных.
            </p>
          </form>
        </section>

        <section className="dev-section">
          <div className="dev-section-head">
            <h4>Последние сообщения</h4>
            <span className="dev-count-badge">{selectedMessages.length}</span>
          </div>
          {selectedMessages.length === 0 ? (
            <div className="dev-empty">В этом чате пока нет сообщений.</div>
          ) : (
            <div className="dev-message-list">
              {selectedMessages
                .slice(-24)
                .reverse()
                .map((message) => (
                  <div className="dev-message" key={message.id}>
                    <div className="dev-message-head">
                      <b style={{ color: message.authorColor }}>{message.authorName}</b>
                      <span title={new Date(message.createdAt).toLocaleString("ru-RU")}>
                        {formatDateSeparator(message.createdAt)}, {formatTime(message.createdAt)}
                      </span>
                      {message.editedAt && <em>изменено</em>}
                      <button
                        type="button"
                        className="dev-icon-btn dev-icon-btn-sm dev-icon-btn-danger"
                        onClick={() => deleteDevMessage(message.id)}
                        title="Удалить сообщение"
                        aria-label="Удалить сообщение"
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
          <h4>Экспорт рабочего пространства</h4>
        </div>
        <p className="dev-text">
          Сохраните контакты, сообщества, сообщения и настройки в JSON. Файл можно перенести на другое
          устройство и импортировать обратно.
        </p>
        <div className="dev-send-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void doExport()} disabled={exportBusy}>
            {exportBusy ? <Loader2 size={15} className="spin" /> : <FileJson size={15} />}
            Сформировать JSON
          </button>
          {exported && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyExport()}>
                <Copy size={15} />
                Копировать
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={downloadExport}>
                <Download size={15} />
                Скачать файл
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
            aria-label="Экспортированный JSON"
            spellCheck={false}
          />
        )}
      </section>

      <section className="dev-section">
        <div className="dev-section-head">
          <h4>Импорт рабочего пространства</h4>
        </div>
        <p className="dev-text">
          Вставьте JSON экспорта или выберите файл. Импорт заменит текущие контакты, сообщества и
          сообщения.
        </p>
        <textarea
          className="dev-json-area"
          value={importText}
          onChange={(event) => {
            setImportText(event.target.value);
            setImportError(null);
          }}
          placeholder='{ "profile": { ... }, "contacts": [ ... ], "servers": [ ... ] }'
          rows={6}
          aria-label="JSON для импорта"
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
            Выбрать файл
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={runImport}
            disabled={importBusy || !importText.trim()}
          >
            {importBusy ? <Loader2 size={15} className="spin" /> : <Upload size={15} />}
            Импортировать
          </button>
        </div>
      </section>

      <section className="dev-section dev-section-danger">
        <div className="dev-section-head">
          <h4>Опасная зона</h4>
        </div>
        <p className="dev-text">
          Сброс вернёт стартовый демо-набор данных: 5 контактов и 3 сообщества. Ваш профиль, пароль и
          настройки внешнего вида останутся без изменений.
        </p>
        <button type="button" className="btn btn-danger btn-sm" onClick={resetWorkspace} disabled={resetBusy}>
          {resetBusy ? <Loader2 size={15} className="spin" /> : <RotateCcw size={15} />}
          Сбросить рабочее пространство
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
        <aside className="dev-panel" role="dialog" aria-modal="true" aria-label="Панель разработчика">
          <header className="dev-head">
            <div className="dev-head-main">
              <span className="dev-head-icon">
                <Terminal size={18} />
              </span>
              <div>
                <h3>
                  Панель разработчика <span className="chip-dev">DEV</span>
                </h3>
                <p>Управление локальными данными и симуляция активности</p>
              </div>
            </div>
            <button
              type="button"
              className="modal-close"
              onClick={onClose}
              aria-label="Закрыть панель разработчика"
              title="Закрыть (Esc)"
            >
              <X size={19} />
            </button>
          </header>

          <nav className="dev-tabs" role="tablist" aria-label="Разделы панели разработчика">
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
                {item.label}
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
              <Activity size={13} /> Rust {info?.appVersion ?? "0.1.0"} · Tauri 2 · локальное хранилище
            </span>
            <span className="dev-foot-spacer" />
            <span>
              <Save size={13} /> Все изменения сохраняются автоматически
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
