import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clearAttachmentCache } from "./components/Attachments";
import { AuthScreen } from "./components/AuthScreen";
import { ChatView } from "./components/ChatView";
import { ContextMenuProvider } from "./components/ContextMenu";
import { DevPanel } from "./components/DevPanel";
import { GlobalSearch } from "./components/GlobalSearch";
import { LogoMark } from "./components/Logo";
import {
  ChannelSettingsModal,
  ConfirmDialog,
  CreateChannelModal,
  CreateContactModal,
  CreateServerModal,
} from "./components/Modals";
import { ServerRail } from "./components/ServerRail";
import { ServerSettingsModal } from "./components/ServerSettingsModal";
import { SettingsModal } from "./components/SettingsModal";
import { Sidebar, type ServerSettingsTab } from "./components/Sidebar";
import { TitleBar } from "./components/TitleBar";
import { Toasts, type ToastItem } from "./components/Toasts";
import { api, getErrorMessage, isTauri } from "./lib/api";
import { copyToClipboard } from "./lib/clipboard";
import { APP_VERSION, DEFAULT_SETTINGS, PROFILE_STATUSES } from "./lib/constants";
import { uid } from "./lib/format";
import {
  I18nProvider,
  getActiveLanguage,
  resolveLanguage,
  translate,
  type TFunction,
} from "./lib/i18n";
import { playChime } from "./lib/sound";
import { fetchLatestRelease, isNewerVersion } from "./lib/updates";
import type {
  AppLanguage,
  Channel,
  ChatType,
  Contact,
  CreateContactInput,
  CreateServerInput,
  LanguagePreference,
  Message,
  Notify,
  Selection,
  SendMessageOptions,
  Server,
  SettingsTab,
  ToastKind,
  UserSettings,
  UserStatus,
  Workspace,
} from "./types";

const LANGUAGE_STORAGE_KEY = "rustcord.language";

function readStoredLanguage(): LanguagePreference {
  try {
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (raw === "ru" || raw === "en" || raw === "system") return raw;
  } catch {
    // localStorage может быть недоступен — используем язык системы.
  }
  return "system";
}

function storeLanguage(preference: LanguagePreference): void {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, preference);
  } catch {
    // Игнорируем: выбор языка всё равно применится до перезапуска.
  }
}

function inviteCodeFor(server: Server): string {
  const now = Date.now();
  const active = server.invites
    .filter(
      (invite) =>
        !invite.revoked &&
        (invite.expiresAt === null || invite.expiresAt > now) &&
        (invite.maxUses === 0 || invite.uses < invite.maxUses),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  return active[0]?.code ?? server.inviteCode;
}

async function deliverSystemNotification(title: string, body: string): Promise<void> {
  const safeTitle = title.slice(0, 120);
  const safeBody = (body || "…").slice(0, 300);
  if (isTauri()) {
    try {
      await api.sendNotification(safeTitle, safeBody);
      return;
    } catch {
      // Если нативное уведомление не сработало — пробуем браузерный fallback.
    }
  }
  if (typeof Notification === "undefined") return;
  try {
    if (Notification.permission === "granted") {
      new Notification(safeTitle, { body: safeBody });
    } else if (Notification.permission === "default") {
      void Notification.requestPermission();
    }
  } catch {
    // Системные уведомления недоступны в этой среде — не мешаем работе.
  }
}

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  action: () => Promise<void> | void;
}

function initialSelection(workspace: Workspace): Selection | null {
  if (workspace.contacts.length > 0) {
    return { type: "dm", id: workspace.contacts[0].id };
  }
  const server = workspace.servers.find((item) => item.channels.length > 0);
  if (server) {
    return { type: "channel", serverId: server.id, channelId: server.channels[0].id };
  }
  return null;
}

function fallbackSelection(workspace: Workspace): Selection | null {
  return initialSelection(workspace);
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [membersVisible, setMembersVisible] = useState(true);
  const [authLanguage, setAuthLanguage] = useState<LanguagePreference>(() => readStoredLanguage());

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("account");
  const [devOpen, setDevOpen] = useState(false);
  const [serverSettings, setServerSettings] = useState<{
    serverId: string;
    tab: ServerSettingsTab;
  } | null>(null);
  const [editChannel, setEditChannel] = useState<{ serverId: string; channel: Channel } | null>(
    null,
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [focusMessageId, setFocusMessageId] = useState<string | null>(null);

  const [createContactOpen, setCreateContactOpen] = useState(false);
  const [createServerOpen, setCreateServerOpen] = useState(false);
  const [createChannelServerId, setCreateChannelServerId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastTimers = useRef<Map<string, number>>(new Map());
  const channelMemory = useRef<Record<string, string>>({});
  const settingsRef = useRef<UserSettings>(DEFAULT_SETTINGS);
  const settingsSaveChain = useRef<Promise<void>>(Promise.resolve());
  const chatCountsRef = useRef<Map<string, number> | null>(null);
  const autoUpdateCheckedRef = useRef<string | null>(null);

  const language: AppLanguage = resolveLanguage(
    workspace ? workspace.settings.language : authLanguage,
  );
  const tFunctional = useMemo<TFunction>(
    () => (key, params) => translate(language, key, params),
    [language],
  );

  // -------------------------------------------------------------------------
  // Уведомления (тосты)
  // -------------------------------------------------------------------------

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimers.current.delete(id);
    }
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback(
    (
      message: string,
      kind: ToastKind = "info",
      action?: { label: string; onAction: () => void },
    ) => {
      const id = uid("toast");
      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          message,
          kind,
          actionLabel: action?.label,
          onAction: action?.onAction,
        },
      ]);
      const ttl = kind === "error" ? 5600 : action ? 7000 : 4200;
      const timer = window.setTimeout(() => dismissToast(id), ttl);
      toastTimers.current.set(id, timer);
    },
    [dismissToast],
  );

  const notify = useCallback<Notify>(
    (message, kind = "info") => pushToast(message, kind),
    [pushToast],
  );

  useEffect(() => {
    const timers = toastTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  // -------------------------------------------------------------------------
  // Восстановление сессии
  // -------------------------------------------------------------------------

  useEffect(() => {
    let cancelled = false;
    api
      .restoreSession()
      .then((restored) => {
        if (cancelled) return;
        if (restored) {
          setWorkspace(restored);
          setAuthLanguage(restored.settings.language);
          storeLanguage(restored.settings.language);
          setSelection(initialSelection(restored));
          setMembersVisible(restored.settings.showMemberList);
        }
      })
      .catch((error) => {
        if (!cancelled) setBootError(getErrorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // -------------------------------------------------------------------------
  // Активный чат
  // -------------------------------------------------------------------------

  const activeContact: Contact | null = useMemo(() => {
    if (!workspace || selection?.type !== "dm") return null;
    return workspace.contacts.find((contact) => contact.id === selection.id) ?? null;
  }, [workspace, selection]);

  const activeServer = useMemo(() => {
    if (!workspace || selection?.type !== "channel") return null;
    return workspace.servers.find((server) => server.id === selection.serverId) ?? null;
  }, [workspace, selection]);

  const activeChannel: Channel | null = useMemo(() => {
    if (!activeServer || selection?.type !== "channel") return null;
    return activeServer.channels.find((channel) => channel.id === selection.channelId) ?? null;
  }, [activeServer, selection]);

  const activeChatRef = useMemo<{ chatType: ChatType; chatId: string } | null>(() => {
    if (activeContact) return { chatType: "dm", chatId: activeContact.id };
    if (activeChannel) return { chatType: "channel", chatId: activeChannel.id };
    return null;
  }, [activeContact, activeChannel]);

  // Синхронизация настроек с локальным состоянием.
  useEffect(() => {
    if (!workspace) {
      settingsRef.current = DEFAULT_SETTINGS;
      return;
    }
    settingsRef.current = workspace.settings;
  }, [workspace]);

  useEffect(() => {
    if (workspace) setMembersVisible(workspace.settings.showMemberList);
  }, [workspace?.settings.showMemberList]); // eslint-disable-line react-hooks/exhaustive-deps

  // Если выбранный чат исчез (удалён, импорт, сброс) — выбираем корректный.
  useEffect(() => {
    if (!workspace || !selection) return;
    if (selection.type === "dm") {
      if (workspace.contacts.some((contact) => contact.id === selection.id)) return;
      setSelection(fallbackSelection(workspace));
      return;
    }
    const server = workspace.servers.find((item) => item.id === selection.serverId);
    if (server && server.channels.some((channel) => channel.id === selection.channelId)) {
      return;
    }
    const owner = workspace.servers.find((item) =>
      item.channels.some((channel) => channel.id === selection.channelId),
    );
    if (owner) {
      setSelection({ type: "channel", serverId: owner.id, channelId: selection.channelId });
      return;
    }
    if (server && server.channels.length > 0) {
      setSelection({ type: "channel", serverId: server.id, channelId: server.channels[0].id });
      return;
    }
    setSelection(fallbackSelection(workspace));
  }, [workspace, selection]);

  // Закрываем редактор канала, если канал или сообщество исчезли.
  useEffect(() => {
    if (!editChannel || !workspace) return;
    const server = workspace.servers.find((item) => item.id === editChannel.serverId);
    if (!server || !server.channels.some((channel) => channel.id === editChannel.channel.id)) {
      setEditChannel(null);
    }
  }, [workspace, editChannel]);

  // Автоматически отмечаем активный чат прочитанным.
  useEffect(() => {
    if (!workspace || !selection) return;
    let chatType: ChatType | null = null;
    let chatId: string | null = null;
    let unread = 0;
    if (selection.type === "dm") {
      const contact = workspace.contacts.find((item) => item.id === selection.id);
      if (contact) {
        chatType = "dm";
        chatId = contact.id;
        unread = contact.unread;
      }
    } else {
      const channel = workspace.servers
        .find((item) => item.id === selection.serverId)
        ?.channels.find((item) => item.id === selection.channelId);
      if (channel) {
        chatType = "channel";
        chatId = channel.id;
        unread = channel.unread;
      }
    }
    if (!chatType || !chatId || unread <= 0) return;
    let cancelled = false;
    api
      .markRead(chatType, chatId)
      .then((updated) => {
        if (!cancelled) setWorkspace(updated);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [workspace, selection]);

  // Звук и системные уведомления для входящих сообщений в неактивных чатах.
  useEffect(() => {
    if (!workspace) {
      chatCountsRef.current = null;
      return;
    }
    const counts = new Map<string, number>();
    const alerts: { key: string; title: string; message: Message; muted: boolean }[] = [];
    const previous = chatCountsRef.current;
    const profileId = workspace.profile.id;

    for (const contact of workspace.contacts) {
      const key = `dm:${contact.id}`;
      counts.set(key, contact.messages.length);
      const before = previous?.get(key);
      if (previous && before !== undefined && contact.messages.length > before) {
        const last = contact.messages[contact.messages.length - 1];
        if (last && last.authorId !== profileId) {
          alerts.push({
            key,
            title: contact.displayName,
            message: last,
            muted: contact.muted,
          });
        }
      }
    }
    for (const server of workspace.servers) {
      for (const channel of server.channels) {
        const key = `channel:${channel.id}`;
        counts.set(key, channel.messages.length);
        const before = previous?.get(key);
        if (previous && before !== undefined && channel.messages.length > before) {
          const last = channel.messages[channel.messages.length - 1];
          if (last && last.authorId !== profileId) {
            alerts.push({
              key,
              title: `${server.name} · #${channel.name}`,
              message: last,
              muted: channel.muted,
            });
          }
        }
      }
    }
    chatCountsRef.current = counts;
    if (!previous || alerts.length === 0) return;

    const activeKey = selection
      ? selection.type === "dm"
        ? `dm:${selection.id}`
        : `channel:${selection.channelId}`
      : null;
    const { settings } = workspace;
    const profile = workspace.profile;
    const username = `@${profile.username.toLowerCase()}`;
    const displayName = `@${profile.displayName.toLowerCase()}`;

    for (const alert of alerts) {
      if (alert.key === activeKey || alert.muted) continue;
      const text = alert.message.content.toLowerCase();
      const mentioned =
        text.includes(username) ||
        text.includes(displayName) ||
        alert.message.replyTo?.authorId === profileId;
      if (settings.mentionOnly && !mentioned) continue;
      if (settings.messageSounds) playChime();
      if (
        settings.desktopNotifications &&
        (document.hidden || !document.hasFocus())
      ) {
        const body = alert.message.content || tFunctional("chat.attachmentOnly");
        void deliverSystemNotification(alert.title, body);
      }
    }
  }, [workspace, selection, tFunctional]);

  // Счётчик непрочитанных для трея (без учёта чатов без звука).
  const unreadTotal = useMemo(() => {
    if (!workspace) return 0;
    let total = 0;
    for (const contact of workspace.contacts) {
      if (!contact.muted) total += contact.unread;
    }
    for (const server of workspace.servers) {
      for (const channel of server.channels) {
        if (!channel.muted) total += channel.unread;
      }
    }
    return total;
  }, [workspace]);

  useEffect(() => {
    if (!isTauri()) return;
    void api.updateTray(unreadTotal, language).catch(() => undefined);
  }, [unreadTotal, language]);

  // Автоматическая проверка обновлений (один раз на профиль за запуск).
  useEffect(() => {
    if (!workspace || !workspace.settings.autoCheckUpdates) return;
    const profileId = workspace.profile.id;
    if (autoUpdateCheckedRef.current === profileId) return;
    autoUpdateCheckedRef.current = profileId;
    let cancelled = false;
    void (async () => {
      try {
        const latest = await fetchLatestRelease();
        if (cancelled) return;
        if (isNewerVersion(latest.version, APP_VERSION)) {
          const lang = getActiveLanguage();
          pushToast(
            translate(lang, "settings.updateAutoFound", { version: latest.version }),
            "info",
            {
              label: translate(lang, "settings.openRelease"),
              onAction: () => {
                void api.openUrl(latest.url).catch(() => undefined);
              },
            },
          );
        }
      } catch {
        // Офлайн или GitHub недоступен — тихо пропускаем.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspace?.profile.id, workspace?.settings.autoCheckUpdates, pushToast]); // eslint-disable-line react-hooks/exhaustive-deps

  // -------------------------------------------------------------------------
  // Горячие клавиши
  // -------------------------------------------------------------------------

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && confirm) {
        event.preventDefault();
        setConfirm(null);
        return;
      }
      if (!workspace) return;
      const mod = event.ctrlKey || event.metaKey;
      if (mod && !event.altKey && (event.key.toLowerCase() === "k" || event.code === "KeyK")) {
        event.preventDefault();
        setSearchOpen((value) => !value);
      } else if (
        mod &&
        event.shiftKey &&
        (event.code === "KeyD" || event.key.toLowerCase() === "d")
      ) {
        event.preventDefault();
        setSettingsOpen(false);
        setServerSettings(null);
        setDevOpen((value) => !value);
      } else if (
        mod &&
        !event.shiftKey &&
        !event.altKey &&
        (event.key === "," || event.code === "Comma")
      ) {
        event.preventDefault();
        setSettingsTab("account");
        setServerSettings(null);
        setSettingsOpen((value) => !value);
        setDevOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [workspace, confirm]);

  // -------------------------------------------------------------------------
  // Обработчики
  // -------------------------------------------------------------------------

  const openSettings = (tab: SettingsTab = "account") => {
    setSettingsTab(tab);
    setServerSettings(null);
    setSettingsOpen(true);
    setDevOpen(false);
  };

  const openDev = () => {
    setSettingsOpen(false);
    setServerSettings(null);
    setDevOpen(true);
  };

  const openServerSettings = (serverId: string, tab: ServerSettingsTab = "overview") => {
    setSettingsOpen(false);
    setDevOpen(false);
    setServerSettings({ serverId, tab });
  };

  const resetOverlays = () => {
    setSettingsOpen(false);
    setDevOpen(false);
    setServerSettings(null);
    setEditChannel(null);
    setSearchOpen(false);
    setFocusMessageId(null);
    setCreateContactOpen(false);
    setCreateServerOpen(false);
    setCreateChannelServerId(null);
    setConfirm(null);
    channelMemory.current = {};
  };

  const handleAuthLanguageChange = (next: AppLanguage) => {
    setAuthLanguage(next);
    storeLanguage(next);
  };

  const handleAuthenticated = (authenticated: Workspace) => {
    setBootError(null);
    setWorkspace(authenticated);
    setAuthLanguage(authenticated.settings.language);
    storeLanguage(authenticated.settings.language);
    setSelection(initialSelection(authenticated));
    setMembersVisible(authenticated.settings.showMemberList);
    chatCountsRef.current = null;
    autoUpdateCheckedRef.current = null;
    resetOverlays();
    clearAttachmentCache();
    notify(
      translate(resolveLanguage(authenticated.settings.language), "auth.welcomeToast", {
        name: authenticated.profile.displayName,
      }),
      "success",
    );
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch (error) {
      notify(getErrorMessage(error), "error");
      return;
    }
    const message = translate(language, "auth.loggedOut");
    resetOverlays();
    setWorkspace(null);
    setSelection(null);
    setMembersVisible(true);
    chatCountsRef.current = null;
    autoUpdateCheckedRef.current = null;
    clearAttachmentCache();
    notify(message, "info");
  };

  const handleSettingsChange = (patch: Partial<UserSettings>) => {
    if (!workspace) return;
    if (patch.language !== undefined) {
      setAuthLanguage(patch.language);
      storeLanguage(patch.language);
    }
    const next: UserSettings = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setWorkspace((prev) => (prev ? { ...prev, settings: { ...prev.settings, ...patch } } : prev));
    settingsSaveChain.current = settingsSaveChain.current
      .catch(() => undefined)
      .then(async () => {
        try {
          await api.updateSettings(settingsRef.current);
        } catch (error) {
          notify(getErrorMessage(error), "error");
        }
      });
  };

  const selectContact = (id: string) => {
    setFocusMessageId(null);
    setSelection({ type: "dm", id });
  };

  const selectChannel = (serverId: string, channelId: string) => {
    channelMemory.current[serverId] = channelId;
    setFocusMessageId(null);
    setSelection({ type: "channel", serverId, channelId });
  };

  const selectServer = (serverId: string) => {
    if (!workspace) return;
    const server = workspace.servers.find((item) => item.id === serverId);
    if (!server || server.channels.length === 0) return;
    if (selection?.type === "channel" && selection.serverId === serverId) return;
    const remembered = channelMemory.current[serverId];
    const target =
      server.channels.find((channel) => channel.id === remembered) ?? server.channels[0];
    selectChannel(serverId, target.id);
  };

  const handleNavigate = (target: Selection, messageId?: string) => {
    if (target.type === "dm") {
      setSelection({ type: "dm", id: target.id });
    } else {
      channelMemory.current[target.serverId] = target.channelId;
      setSelection({ type: "channel", serverId: target.serverId, channelId: target.channelId });
    }
    setFocusMessageId(messageId ?? null);
  };

  const handleUpdateStatus = async (status: UserStatus) => {
    if (!workspace) return;
    const profile = workspace.profile;
    try {
      const updated = await api.updateProfile({
        displayName: profile.displayName,
        username: profile.username,
        email: profile.email,
        bio: profile.bio,
        customStatus: profile.customStatus,
        status,
        avatarColor: profile.avatarColor,
        avatarEmoji: profile.avatarEmoji,
      });
      setWorkspace(updated);
      const meta = PROFILE_STATUSES.find((item) => item.id === status);
      const label = meta ? tFunctional(meta.labelKey) : status;
      notify(tFunctional("status.changed", { label }), "success");
    } catch (error) {
      notify(getErrorMessage(error), "error");
    }
  };

  // --- Контакты ------------------------------------------------------------

  const handleCreateContact = async (input: CreateContactInput) => {
    if (!workspace) return;
    const existing = new Set(workspace.contacts.map((contact) => contact.id));
    const updated = await api.createContact(input);
    setWorkspace(updated);
    const created = updated.contacts.find((contact) => !existing.has(contact.id));
    if (created) {
      setFocusMessageId(null);
      setSelection({ type: "dm", id: created.id });
      notify(tFunctional("modal.contactCreated", { name: created.displayName }), "success");
    }
  };

  const requestDeleteContact = (contact: Contact) => {
    setConfirm({
      title: tFunctional("modal.contactDeleteTitle"),
      message: tFunctional("modal.contactDeleteText", { name: contact.displayName }),
      confirmLabel: tFunctional("modal.contactDeleteLabel"),
      danger: true,
      action: async () => {
        const updated = await api.deleteContact(contact.id);
        setWorkspace(updated);
        notify(tFunctional("modal.contactDeleted", { name: contact.displayName }), "success");
      },
    });
  };

  // --- Сообщества ----------------------------------------------------------

  const handleCreateServer = async (input: CreateServerInput) => {
    if (!workspace) return;
    const existing = new Set(workspace.servers.map((server) => server.id));
    const updated = await api.createServer(input);
    setWorkspace(updated);
    const created = updated.servers.find((server) => !existing.has(server.id));
    if (created && created.channels.length > 0) {
      selectChannel(created.id, created.channels[0].id);
    }
    notify(
      tFunctional("modal.createServer.created", { name: created?.name ?? input.name }),
      "success",
    );
  };

  const handleJoinServer = async (invite: string) => {
    if (!workspace) return;
    const existing = new Set(workspace.servers.map((server) => server.id));
    const updated = await api.joinServer(invite);
    setWorkspace(updated);
    const joined = updated.servers.find((server) => !existing.has(server.id));
    if (joined && joined.channels.length > 0) {
      selectChannel(joined.id, joined.channels[0].id);
    }
    notify(
      tFunctional("modal.createServer.join", { name: joined?.name ?? invite }),
      "success",
    );
  };

  const handleCreateChannel = async (name: string, topic: string) => {
    if (!workspace || !createChannelServerId) return;
    const serverId = createChannelServerId;
    const oldIds = new Set(
      workspace.servers
        .find((server) => server.id === serverId)
        ?.channels.map((channel) => channel.id) ?? [],
    );
    const updated = await api.createChannel(serverId, name, topic);
    setWorkspace(updated);
    const server = updated.servers.find((item) => item.id === serverId);
    const created = server?.channels.find((channel) => !oldIds.has(channel.id));
    if (server && created) {
      selectChannel(server.id, created.id);
      notify(tFunctional("modal.channel.created", { name: created.name }), "success");
    }
  };

  const handleUpdateChannel = async (
    serverId: string,
    channelId: string,
    name: string,
    topic: string,
  ) => {
    const updated = await api.updateChannel(serverId, channelId, name, topic);
    setWorkspace(updated);
    notify(tFunctional("modal.channelUpdated"), "success");
  };

  const requestDeleteChannel = (serverId: string, channel: Channel) => {
    setConfirm({
      title: tFunctional("modal.channelDeleteTitle"),
      message: tFunctional("modal.channelDeleteText", { name: channel.name }),
      confirmLabel: tFunctional("modal.channelDeleteLabel"),
      danger: true,
      action: async () => {
        const updated = await api.deleteChannel(serverId, channel.id);
        setWorkspace(updated);
        notify(tFunctional("modal.channelDeleted", { name: channel.name }), "success");
      },
    });
  };

  const requestDeleteServer = (server: Server) => {
    setServerSettings(null);
    setConfirm({
      title: tFunctional("serverSettings.deleteTitle"),
      message: tFunctional("serverSettings.deleteText", { name: server.name }),
      confirmLabel: tFunctional("serverSettings.deleteLabel"),
      danger: true,
      action: async () => {
        const updated = await api.deleteServer(server.id);
        setWorkspace(updated);
        notify(tFunctional("serverSettings.deleted", { name: server.name }), "success");
      },
    });
  };

  const copyInvite = async (server: Server) => {
    const code = inviteCodeFor(server);
    const ok = await copyToClipboard(`https://rustcord.gg/${code}`);
    if (ok) {
      notify(tFunctional("sidebar.inviteCopied", { code }), "success");
    } else {
      notify(tFunctional("sidebar.inviteCode", { code }), "info");
    }
  };

  // --- Закрепление и уведомления чатов -------------------------------------

  const findChatMeta = (chatType: ChatType, chatId: string): { name: string; pinned: boolean; muted: boolean } | null => {
    if (!workspace) return null;
    if (chatType === "dm") {
      const contact = workspace.contacts.find((item) => item.id === chatId);
      if (!contact) return null;
      return { name: contact.displayName, pinned: contact.pinned, muted: contact.muted };
    }
    for (const server of workspace.servers) {
      const channel = server.channels.find((item) => item.id === chatId);
      if (channel) {
        return { name: `#${channel.name}`, pinned: channel.pinned, muted: channel.muted };
      }
    }
    return null;
  };

  const handleToggleChatPin = (chatType: ChatType, chatId: string) => {
    const meta = findChatMeta(chatType, chatId);
    if (!meta) return;
    api
      .toggleChatPin(chatType, chatId)
      .then((updated) => {
        setWorkspace(updated);
        notify(
          tFunctional(meta.pinned ? "sidebar.chatUnpinnedToast" : "sidebar.chatPinnedToast", {
            name: meta.name,
          }),
          "success",
        );
      })
      .catch((error) => notify(getErrorMessage(error), "error"));
  };

  const handleToggleChatMute = (chatType: ChatType, chatId: string) => {
    const meta = findChatMeta(chatType, chatId);
    if (!meta) return;
    api
      .toggleChatMute(chatType, chatId)
      .then((updated) => {
        setWorkspace(updated);
        notify(
          tFunctional(meta.muted ? "sidebar.chatUnmutedToast" : "sidebar.chatMutedToast", {
            name: meta.name,
          }),
          "success",
        );
      })
      .catch((error) => notify(getErrorMessage(error), "error"));
  };

  const handleMarkRead = (chatType: ChatType, chatId: string) => {
    api
      .markRead(chatType, chatId)
      .then((updated) => setWorkspace(updated))
      .catch((error) => notify(getErrorMessage(error), "error"));
  };

  // --- Сообщения -----------------------------------------------------------

  const handleSendMessage = async (content: string, options?: SendMessageOptions) => {
    if (!activeChatRef) return;
    const updated = await api.sendMessage(
      activeChatRef.chatType,
      activeChatRef.chatId,
      content,
      options,
    );
    setWorkspace(updated);
  };

  const handleEditMessage = async (messageId: string, content: string) => {
    if (!activeChatRef) return;
    const updated = await api.editMessage(
      activeChatRef.chatType,
      activeChatRef.chatId,
      messageId,
      content,
    );
    setWorkspace(updated);
    notify(tFunctional("chat.msgEdited"), "success");
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!activeChatRef) return;
    const updated = await api.deleteMessage(
      activeChatRef.chatType,
      activeChatRef.chatId,
      messageId,
    );
    setWorkspace(updated);
  };

  const handleToggleReaction = (messageId: string, emoji: string) => {
    if (!activeChatRef) return;
    const { chatType, chatId } = activeChatRef;
    api
      .toggleReaction(chatType, chatId, messageId, emoji)
      .then((updated) => setWorkspace(updated))
      .catch((error) => notify(getErrorMessage(error), "error"));
  };

  const handleTogglePinMessage = async (messageId: string) => {
    if (!activeChatRef) return;
    const updated = await api.togglePinMessage(
      activeChatRef.chatType,
      activeChatRef.chatId,
      messageId,
    );
    setWorkspace(updated);
  };

  const handleForwardMessage = async (
    message: Message,
    target: { chatType: ChatType; chatId: string; label: string },
  ) => {
    if (!activeChatRef) return;
    const updated = await api.forwardMessage({
      sourceChatType: activeChatRef.chatType,
      sourceChatId: activeChatRef.chatId,
      messageId: message.id,
      targetChatType: target.chatType,
      targetChatId: target.chatId,
    });
    setWorkspace(updated);
    notify(tFunctional("forward.success", { name: target.label }), "success");
  };

  // -------------------------------------------------------------------------
  // Разметка
  // -------------------------------------------------------------------------

  const settings = workspace?.settings ?? DEFAULT_SETTINGS;

  const titleContext = useMemo(() => {
    if (booting) return tFunctional("title.loading");
    if (!workspace) return tFunctional("title.auth");
    if (devOpen) return tFunctional("title.dev");
    if (settingsOpen || serverSettings) return tFunctional("title.settings");
    if (activeServer && activeChannel) return `${activeServer.name} / #${activeChannel.name}`;
    if (activeContact) {
      return tFunctional("title.dmWith", { name: activeContact.displayName });
    }
    return tFunctional("title.dm");
  }, [
    booting,
    workspace,
    devOpen,
    settingsOpen,
    serverSettings,
    activeServer,
    activeChannel,
    activeContact,
    tFunctional,
  ]);

  const channelTargetServer =
    workspace && createChannelServerId
      ? workspace.servers.find((server) => server.id === createChannelServerId) ?? null
      : null;

  const serverSettingsTarget =
    workspace && serverSettings
      ? workspace.servers.find((server) => server.id === serverSettings.serverId) ?? null
      : null;

  const editChannelServer =
    workspace && editChannel
      ? workspace.servers.find((server) => server.id === editChannel.serverId) ?? null
      : null;
  const editChannelLive =
    editChannelServer && editChannel
      ? editChannelServer.channels.find((channel) => channel.id === editChannel.channel.id) ?? null
      : null;

  return (
    <I18nProvider language={language}>
      <ContextMenuProvider notify={notify}>
        <div
          className={`app-root ${settings.reduceMotion ? "reduce-motion" : ""}`}
          data-accent={settings.themeAccent}
          data-density={settings.density}
          data-font={settings.fontScale}
        >
          <TitleBar context={titleContext} />

          {booting ? (
            <div className="boot-screen">
              <div className="boot-glow" />
              <LogoMark size={72} />
              <div className="boot-name">Rustcord</div>
              <div className="boot-sub">
                <Loader2 size={15} className="spin" />
                {tFunctional("app.loadingData")}
              </div>
            </div>
          ) : !workspace ? (
            <AuthScreen
              onAuthenticated={handleAuthenticated}
              bootError={bootError}
              language={language}
              onLanguageChange={handleAuthLanguageChange}
            />
          ) : (
            <div className="app-shell">
              <ServerRail
                workspace={workspace}
                activeServerId={selection?.type === "channel" ? selection.serverId : null}
                onHome={() => {
                  setFocusMessageId(null);
                  setSelection(null);
                }}
                onSelectServer={selectServer}
                onAddServer={() => setCreateServerOpen(true)}
                onOpenDev={() => {
                  if (devOpen) setDevOpen(false);
                  else openDev();
                }}
                onOpenSettings={() => openSettings("account")}
                onOpenServerSettings={openServerSettings}
                onAddChannel={(serverId) => setCreateChannelServerId(serverId)}
                onCopyInvite={(server) => void copyInvite(server)}
                onRequestDeleteServer={requestDeleteServer}
                devOpen={devOpen}
                settingsOpen={settingsOpen || Boolean(serverSettings)}
              />
              <Sidebar
                workspace={workspace}
                selection={selection}
                onSelectContact={selectContact}
                onSelectChannel={selectChannel}
                onAddContact={() => setCreateContactOpen(true)}
                onAddChannel={(serverId) => setCreateChannelServerId(serverId)}
                onOpenServerSettings={openServerSettings}
                onEditChannel={(serverId, channel) => setEditChannel({ serverId, channel })}
                onDeleteChannel={requestDeleteChannel}
                onRequestDeleteContact={requestDeleteContact}
                onToggleChatPin={handleToggleChatPin}
                onToggleChatMute={handleToggleChatMute}
                onMarkRead={handleMarkRead}
                onRequestDeleteServer={requestDeleteServer}
                onOpenSettings={openSettings}
                onOpenDev={openDev}
                onLogout={() => void handleLogout()}
                onUpdateStatus={(status) => void handleUpdateStatus(status)}
                notify={notify}
              />
              <ChatView
                workspace={workspace}
                contact={activeContact}
                server={activeChannel ? activeServer : null}
                channel={activeChannel}
                membersVisible={membersVisible}
                onToggleMembers={() => setMembersVisible((value) => !value)}
                onSendMessage={handleSendMessage}
                onEditMessage={handleEditMessage}
                onDeleteMessage={handleDeleteMessage}
                onToggleReaction={handleToggleReaction}
                onTogglePinMessage={handleTogglePinMessage}
                onForwardMessage={handleForwardMessage}
                onRequestDeleteContact={requestDeleteContact}
                onAddContact={() => setCreateContactOpen(true)}
                focusMessageId={focusMessageId}
                onFocusHandled={() => setFocusMessageId(null)}
                notify={notify}
              />
            </div>
          )}

          {settingsOpen && workspace && (
            <SettingsModal
              workspace={workspace}
              initialTab={settingsTab}
              onClose={() => setSettingsOpen(false)}
              onWorkspaceChange={(updated) => setWorkspace(updated)}
              onSettingsChange={handleSettingsChange}
              onLogout={() => void handleLogout()}
              notify={notify}
            />
          )}

          {serverSettingsTarget && workspace && (
            <ServerSettingsModal
              workspace={workspace}
              serverId={serverSettingsTarget.id}
              initialTab={serverSettings?.tab}
              onClose={() => setServerSettings(null)}
              onWorkspaceChange={(updated) => setWorkspace(updated)}
              onRequestDelete={requestDeleteServer}
              notify={notify}
            />
          )}

          {editChannelServer && editChannelLive && (
            <ChannelSettingsModal
              serverId={editChannelServer.id}
              serverName={editChannelServer.name}
              channel={editChannelLive}
              existingChannels={editChannelServer.channels.map((channel) => channel.name)}
              onClose={() => setEditChannel(null)}
              onUpdate={handleUpdateChannel}
            />
          )}

          {devOpen && workspace && (
            <DevPanel
              workspace={workspace}
              onClose={() => setDevOpen(false)}
              onWorkspaceChange={(updated) => setWorkspace(updated)}
              onNavigate={handleNavigate}
              notify={notify}
            />
          )}

          {searchOpen && workspace && (
            <GlobalSearch
              workspace={workspace}
              onClose={() => setSearchOpen(false)}
              onJump={handleNavigate}
            />
          )}

          {createContactOpen && workspace && (
            <CreateContactModal
              onClose={() => setCreateContactOpen(false)}
              onCreate={handleCreateContact}
            />
          )}

          {createServerOpen && workspace && (
            <CreateServerModal
              onClose={() => setCreateServerOpen(false)}
              onCreate={handleCreateServer}
              onJoin={handleJoinServer}
            />
          )}

          {channelTargetServer && (
            <CreateChannelModal
              serverName={channelTargetServer.name}
              existingChannels={channelTargetServer.channels.map((channel) => channel.name)}
              onClose={() => setCreateChannelServerId(null)}
              onCreate={handleCreateChannel}
            />
          )}

          {confirm && (
            <ConfirmDialog
              title={confirm.title}
              message={confirm.message}
              confirmLabel={confirm.confirmLabel}
              danger={confirm.danger}
              onClose={() => setConfirm(null)}
              onConfirm={confirm.action}
            />
          )}

          <Toasts toasts={toasts} onDismiss={dismissToast} />
        </div>
      </ContextMenuProvider>
    </I18nProvider>
  );
}
