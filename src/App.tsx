import { Loader2 } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AuthScreen } from "./components/AuthScreen";
import { ChatView } from "./components/ChatView";
import { DevPanel } from "./components/DevPanel";
import { LogoMark } from "./components/Logo";
import {
  ConfirmDialog,
  CreateChannelModal,
  CreateContactModal,
  CreateServerModal,
} from "./components/Modals";
import { ServerRail } from "./components/ServerRail";
import { SettingsModal } from "./components/SettingsModal";
import { Sidebar } from "./components/Sidebar";
import { TitleBar } from "./components/TitleBar";
import { Toasts, type ToastItem } from "./components/Toasts";
import { api, getErrorMessage } from "./lib/api";
import { DEFAULT_SETTINGS, PROFILE_STATUSES } from "./lib/constants";
import { uid } from "./lib/format";
import { playChime } from "./lib/sound";
import type {
  Channel,
  ChatType,
  Contact,
  CreateContactInput,
  CreateServerInput,
  Message,
  Notify,
  Selection,
  SettingsTab,
  ToastKind,
  UserSettings,
  UserStatus,
  Workspace,
} from "./types";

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

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("account");
  const [devOpen, setDevOpen] = useState(false);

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

  const notify = useCallback<Notify>(
    (message, kind: ToastKind = "info") => {
      const id = uid("toast");
      setToasts((prev) => [...prev.slice(-3), { id, message, kind }]);
      const timer = window.setTimeout(() => dismissToast(id), kind === "error" ? 5600 : 4200);
      toastTimers.current.set(id, timer);
    },
    [dismissToast],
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
    const alerts: { key: string; title: string; message: Message }[] = [];
    const previous = chatCountsRef.current;
    const profileId = workspace.profile.id;

    for (const contact of workspace.contacts) {
      const key = `dm:${contact.id}`;
      counts.set(key, contact.messages.length);
      const before = previous?.get(key);
      if (previous && before !== undefined && contact.messages.length > before) {
        const last = contact.messages[contact.messages.length - 1];
        if (last && last.authorId !== profileId) {
          alerts.push({ key, title: contact.displayName, message: last });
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
            alerts.push({ key, title: `${server.name} · #${channel.name}`, message: last });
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

    for (const alert of alerts) {
      if (alert.key === activeKey) continue;
      if (settings.mentionOnly) {
        const text = alert.message.content.toLowerCase();
        const handle = `@${workspace.profile.username.toLowerCase()}`;
        const name = `@${workspace.profile.displayName.toLowerCase()}`;
        if (!text.includes(handle) && !text.includes(name)) continue;
      }
      if (settings.messageSounds) playChime();
      if (settings.desktopNotifications && typeof Notification !== "undefined" && document.hidden) {
        try {
          if (Notification.permission === "granted") {
            new Notification(alert.title, { body: alert.message.content.slice(0, 140) });
          } else if (Notification.permission === "default") {
            void Notification.requestPermission();
          }
        } catch {
          // Системные уведомления недоступны в этой среде — не мешаем работе.
        }
      }
    }
  }, [workspace, selection]);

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
      if (event.ctrlKey && event.shiftKey && (event.code === "KeyD" || event.key.toLowerCase() === "d")) {
        event.preventDefault();
        setSettingsOpen(false);
        setDevOpen((value) => !value);
      } else if (event.ctrlKey && !event.shiftKey && !event.altKey && (event.key === "," || event.code === "Comma")) {
        event.preventDefault();
        setSettingsTab("account");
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
    setSettingsOpen(true);
    setDevOpen(false);
  };

  const openDev = () => {
    setSettingsOpen(false);
    setDevOpen(true);
  };

  const resetOverlays = () => {
    setSettingsOpen(false);
    setDevOpen(false);
    setCreateContactOpen(false);
    setCreateServerOpen(false);
    setCreateChannelServerId(null);
    setConfirm(null);
    channelMemory.current = {};
  };

  const handleAuthenticated = (authenticated: Workspace) => {
    setBootError(null);
    setWorkspace(authenticated);
    setSelection(initialSelection(authenticated));
    setMembersVisible(authenticated.settings.showMemberList);
    chatCountsRef.current = null;
    resetOverlays();
    notify(`Добро пожаловать, ${authenticated.profile.displayName}!`, "success");
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch (error) {
      notify(getErrorMessage(error), "error");
      return;
    }
    resetOverlays();
    setWorkspace(null);
    setSelection(null);
    chatCountsRef.current = null;
    notify("Вы вышли из аккаунта", "info");
  };

  const handleSettingsChange = (patch: Partial<UserSettings>) => {
    if (!workspace) return;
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
    setSelection({ type: "dm", id });
  };

  const selectChannel = (serverId: string, channelId: string) => {
    channelMemory.current[serverId] = channelId;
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

  const handleNavigate = (target: Selection) => {
    if (target.type === "dm") {
      selectContact(target.id);
    } else {
      selectChannel(target.serverId, target.channelId);
    }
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
      const label = PROFILE_STATUSES.find((item) => item.id === status)?.label ?? status;
      notify(`Статус изменён: ${label}`, "success");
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
      setSelection({ type: "dm", id: created.id });
      notify(`Контакт «${created.displayName}» создан`, "success");
    }
  };

  const requestDeleteContact = (contact: Contact) => {
    setConfirm({
      title: "Удалить контакт?",
      message: `Контакт «${contact.displayName}» и вся переписка с ним будут удалены. Это действие нельзя отменить.`,
      confirmLabel: "Удалить контакт",
      danger: true,
      action: async () => {
        const updated = await api.deleteContact(contact.id);
        setWorkspace(updated);
        notify(`Контакт «${contact.displayName}» удалён`, "success");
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
    notify(`Сообщество «${created?.name ?? input.name}» создано`, "success");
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
    notify(`Вы присоединились к «${joined?.name ?? invite}»`, "success");
  };

  const handleCreateChannel = async (name: string, topic: string) => {
    if (!workspace || !createChannelServerId) return;
    const serverId = createChannelServerId;
    const oldIds = new Set(
      workspace.servers.find((server) => server.id === serverId)?.channels.map((channel) => channel.id) ??
        [],
    );
    const updated = await api.createChannel(serverId, name, topic);
    setWorkspace(updated);
    const server = updated.servers.find((item) => item.id === serverId);
    const created = server?.channels.find((channel) => !oldIds.has(channel.id));
    if (server && created) {
      selectChannel(server.id, created.id);
      notify(`Канал #${created.name} создан`, "success");
    }
  };

  const requestDeleteChannel = (serverId: string, channel: Channel) => {
    setConfirm({
      title: "Удалить канал?",
      message: `Канал #${channel.name} и все его сообщения будут удалены. Это действие нельзя отменить.`,
      confirmLabel: "Удалить канал",
      danger: true,
      action: async () => {
        const updated = await api.deleteChannel(serverId, channel.id);
        setWorkspace(updated);
        notify(`Канал #${channel.name} удалён`, "success");
      },
    });
  };

  // --- Сообщения -----------------------------------------------------------

  const handleSendMessage = async (content: string) => {
    if (!activeChatRef) return;
    const updated = await api.sendMessage(activeChatRef.chatType, activeChatRef.chatId, content);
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
    notify("Сообщение изменено", "success");
  };

  const handleDeleteMessage = (messageId: string) => {
    if (!activeChatRef) return;
    const { chatType, chatId } = activeChatRef;
    api
      .deleteMessage(chatType, chatId, messageId)
      .then((updated) => setWorkspace(updated))
      .catch((error) => notify(getErrorMessage(error), "error"));
  };

  const handleToggleReaction = (messageId: string, emoji: string) => {
    if (!activeChatRef) return;
    const { chatType, chatId } = activeChatRef;
    api
      .toggleReaction(chatType, chatId, messageId, emoji)
      .then((updated) => setWorkspace(updated))
      .catch((error) => notify(getErrorMessage(error), "error"));
  };

  // -------------------------------------------------------------------------
  // Разметка
  // -------------------------------------------------------------------------

  const settings = workspace?.settings ?? DEFAULT_SETTINGS;

  const titleContext = useMemo(() => {
    if (booting) return "Загрузка…";
    if (!workspace) return "Локальный вход";
    if (devOpen) return "Панель разработчика";
    if (settingsOpen) return "Настройки";
    if (activeServer && activeChannel) return `${activeServer.name} / #${activeChannel.name}`;
    if (activeContact) return `Личные сообщения / ${activeContact.displayName}`;
    return "Личные сообщения";
  }, [booting, workspace, devOpen, settingsOpen, activeServer, activeChannel, activeContact]);

  const channelTargetServer =
    workspace && createChannelServerId
      ? workspace.servers.find((server) => server.id === createChannelServerId) ?? null
      : null;

  return (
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
            Загружаем локальные данные…
          </div>
        </div>
      ) : !workspace ? (
        <AuthScreen onAuthenticated={handleAuthenticated} bootError={bootError} />
      ) : (
        <div className="app-shell">
          <ServerRail
            servers={workspace.servers}
            activeServerId={selection?.type === "channel" ? selection.serverId : null}
            onHome={() => setSelection(null)}
            onSelectServer={selectServer}
            onAddServer={() => setCreateServerOpen(true)}
            onOpenDev={() => {
              if (devOpen) setDevOpen(false);
              else openDev();
            }}
            onOpenSettings={() => openSettings("account")}
            devOpen={devOpen}
            settingsOpen={settingsOpen}
          />
          <Sidebar
            workspace={workspace}
            selection={selection}
            onSelectContact={selectContact}
            onSelectChannel={selectChannel}
            onAddContact={() => setCreateContactOpen(true)}
            onAddChannel={(serverId) => setCreateChannelServerId(serverId)}
            onDeleteChannel={requestDeleteChannel}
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
            onRequestDeleteContact={requestDeleteContact}
            onAddContact={() => setCreateContactOpen(true)}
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

      {devOpen && workspace && (
        <DevPanel
          workspace={workspace}
          onClose={() => setDevOpen(false)}
          onWorkspaceChange={(updated) => setWorkspace(updated)}
          onNavigate={handleNavigate}
          notify={notify}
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
  );
}
