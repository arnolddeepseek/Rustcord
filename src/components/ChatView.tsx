import {
  ArrowDown,
  Check,
  Hash,
  Loader2,
  Pencil,
  Phone,
  Plus,
  Search,
  Send,
  SmilePlus,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { getErrorMessage } from "../lib/api";
import {
  EMOJI_PICKER,
  QUICK_REACTIONS,
  ROLE_META,
  STATUS_META,
  roleTone,
} from "../lib/constants";
import { formatDateSeparator, formatMemberSince, formatTime } from "../lib/format";
import { RichText } from "../lib/markdown";
import type {
  Channel,
  Contact,
  Member,
  Message,
  Notify,
  Server,
  UserSettings,
  Workspace,
} from "../types";
import { Avatar } from "./Avatar";
import { LogoMark } from "./Logo";

interface ChatViewProps {
  workspace: Workspace;
  contact: Contact | null;
  server: Server | null;
  channel: Channel | null;
  membersVisible: boolean;
  onToggleMembers: () => void;
  onSendMessage: (content: string) => Promise<void>;
  onEditMessage: (messageId: string, content: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onRequestDeleteContact: (contact: Contact) => void;
  onAddContact: () => void;
  notify: Notify;
}

interface MessageItemProps {
  message: Message;
  grouped: boolean;
  isOwn: boolean;
  onEdit: (messageId: string, content: string) => Promise<void>;
  onDelete: (messageId: string) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  notify: Notify;
}

function MessageItem({
  message,
  grouped,
  isOwn,
  onEdit,
  onDelete,
  onToggleReaction,
  notify,
}: MessageItemProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [saving, setSaving] = useState(false);
  const itemRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const handlePointer = (event: MouseEvent) => {
      if (itemRef.current && !itemRef.current.contains(event.target as Node)) {
        setPickerOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointer);
    window.addEventListener("keydown", handleKey, true);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      window.removeEventListener("keydown", handleKey, true);
    };
  }, [pickerOpen]);

  useEffect(() => {
    if (!editing || !editRef.current) return;
    const el = editRef.current;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [draft, editing]);

  const startEditing = () => {
    setPickerOpen(false);
    setDraft(message.content);
    setEditing(true);
    requestAnimationFrame(() => {
      const el = editRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  };

  const cancelEditing = () => {
    setEditing(false);
    setDraft(message.content);
  };

  const saveEditing = async () => {
    if (saving) return;
    const trimmed = draft.trim();
    if (!trimmed) {
      notify("Сообщение не может быть пустым", "error");
      return;
    }
    if (trimmed === message.content.trim()) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onEdit(message.id, trimmed);
      setEditing(false);
    } catch (error) {
      notify(getErrorMessage(error), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleEditKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancelEditing();
    } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void saveEditing();
    }
  };

  const tone = roleTone(message.authorRole);

  return (
    <div
      ref={itemRef}
      className={`message ${grouped ? "is-grouped" : "is-first"}`}
      data-message-id={message.id}
    >
      <div className="msg-gutter">
        {grouped ? (
          <span className="msg-gutter-time">{formatTime(message.createdAt)}</span>
        ) : (
          <Avatar
            name={message.authorName}
            color={message.authorColor}
            emoji={message.authorEmoji}
            size={38}
          />
        )}
      </div>
      <div className="msg-body">
        {!grouped && (
          <div className="msg-head">
            <span className="msg-author">{message.authorName}</span>
            {message.authorRole && (
              <span className={`role-badge role-badge-${tone}`}>{message.authorRole}</span>
            )}
            <time
              className="msg-time"
              dateTime={new Date(message.createdAt).toISOString()}
              title={new Date(message.createdAt).toLocaleString("ru-RU")}
            >
              {formatDateSeparator(message.createdAt) === "Сегодня" ||
              formatDateSeparator(message.createdAt) === "Вчера"
                ? formatTime(message.createdAt)
                : `${formatDateSeparator(message.createdAt)}, ${formatTime(message.createdAt)}`}
            </time>
            {message.editedAt && (
              <span className="msg-edited" title={`Изменено ${formatTime(message.editedAt)}`}>
                изменено
              </span>
            )}
          </div>
        )}
        {editing ? (
          <div className="msg-edit">
            <textarea
              ref={editRef}
              className="msg-edit-input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleEditKeyDown}
              rows={1}
              maxLength={4000}
              aria-label="Редактировать сообщение"
            />
            <div className="msg-edit-actions">
              <button type="button" className="btn btn-ghost btn-xs" onClick={cancelEditing} disabled={saving}>
                Отмена
              </button>
              <button type="button" className="btn btn-primary btn-xs" onClick={() => void saveEditing()} disabled={saving}>
                {saving ? <Loader2 size={13} className="spin" /> : <Check size={13} />}
                Сохранить
              </button>
            </div>
            <span className="msg-edit-hint">
              <kbd>Enter</kbd> — сохранить · <kbd>Esc</kbd> — отмена
            </span>
          </div>
        ) : (
          <div className="message-text">
            <RichText content={message.content} />
            {grouped && message.editedAt && <span className="msg-edited msg-edited-inline">изменено</span>}
          </div>
        )}

        {message.reactions.length > 0 && (
          <div className="reactions-row">
            {message.reactions.map((reaction) => (
              <button
                key={reaction.emoji}
                type="button"
                className={`reaction-pill ${reaction.reactedByMe ? "is-active" : ""}`}
                onClick={() => onToggleReaction(message.id, reaction.emoji)}
                title={reaction.reactedByMe ? "Убрать реакцию" : "Поставить реакцию"}
                aria-pressed={reaction.reactedByMe}
              >
                <span className="reaction-emoji">{reaction.emoji}</span>
                <span className="reaction-count">{reaction.count}</span>
              </button>
            ))}
            <button
              type="button"
              className="reaction-add"
              onClick={() => setPickerOpen((value) => !value)}
              title="Добавить реакцию"
              aria-label="Добавить реакцию"
            >
              <SmilePlus size={15} />
            </button>
          </div>
        )}
      </div>

      <div className="msg-toolbar" role="toolbar" aria-label="Действия с сообщением">
        <button
          type="button"
          className="msg-tool-btn"
          onClick={() => setPickerOpen((value) => !value)}
          title="Реакция"
          aria-label="Добавить реакцию"
          aria-expanded={pickerOpen}
        >
          <SmilePlus size={16} />
        </button>
        {isOwn && !editing && (
          <>
            <button
              type="button"
              className="msg-tool-btn"
              onClick={startEditing}
              title="Редактировать"
              aria-label="Редактировать сообщение"
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="msg-tool-btn msg-tool-danger"
              onClick={() => onDelete(message.id)}
              title="Удалить"
              aria-label="Удалить сообщение"
            >
              <Trash2 size={15} />
            </button>
          </>
        )}
      </div>

      {pickerOpen && (
        <div className="reaction-picker" role="menu" aria-label="Быстрые реакции">
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="reaction-picker-item"
              onClick={() => {
                onToggleReaction(message.id, emoji);
                setPickerOpen(false);
              }}
              title={`Реакция ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface ComposerProps {
  placeholder: string;
  onSend: (content: string) => Promise<void>;
  notify: Notify;
}

function Composer({ placeholder, onSend, notify }: ComposerProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [text]);

  useEffect(() => {
    if (!pickerOpen) return;
    const handlePointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (pickerRef.current && !pickerRef.current.contains(target)) {
        setPickerOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointer);
    window.addEventListener("keydown", handleKey, true);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      window.removeEventListener("keydown", handleKey, true);
    };
  }, [pickerOpen]);

  const submit = async () => {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      await onSend(content);
      setText("");
      setPickerOpen(false);
    } catch (error) {
      notify(getErrorMessage(error), "error");
    } finally {
      setSending(false);
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  };

  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const next = `${text.slice(0, start)}${emoji}${text.slice(end)}`.slice(0, 4000);
    setText(next);
    setPickerOpen(false);
    requestAnimationFrame(() => {
      const input = textareaRef.current;
      if (!input) return;
      input.focus();
      const position = start + emoji.length;
      input.setSelectionRange(position, position);
    });
  };

  const canSend = text.trim().length > 0 && !sending;

  return (
    <div className="composer-wrap">
      <div className="composer">
        <div className="composer-emoji-wrap" ref={pickerRef}>
          <button
            type="button"
            className={`composer-icon-btn ${pickerOpen ? "is-active" : ""}`}
            onClick={() => setPickerOpen((value) => !value)}
            title="Эмодзи"
            aria-label="Выбрать эмодзи"
            aria-expanded={pickerOpen}
          >
            <SmilePlus size={19} />
          </button>
          {pickerOpen && (
            <div className="emoji-picker" role="dialog" aria-label="Выбор эмодзи">
              <div className="emoji-picker-head">Эмодзи</div>
              <div className="emoji-picker-grid">
                {EMOJI_PICKER.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="emoji-picker-item"
                    onClick={() => insertEmoji(emoji)}
                    aria-label={`Вставить ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <textarea
          ref={textareaRef}
          className="composer-input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
          maxLength={4000}
          aria-label={placeholder}
        />
        <button
          type="button"
          className="composer-send"
          onClick={() => void submit()}
          disabled={!canSend}
          title="Отправить сообщение"
          aria-label="Отправить сообщение"
        >
          {sending ? <Loader2 size={17} className="spin" /> : <Send size={17} />}
        </button>
      </div>
      <div className="composer-hint">
        <span>
          <kbd>Enter</kbd> — отправить
        </span>
        <span>
          <kbd>Shift</kbd> + <kbd>Enter</kbd> — новая строка
        </span>
      </div>
    </div>
  );
}

function MemberList({ server, workspace }: { server: Server; workspace: Workspace }) {
  const order: Member["role"][] = ["owner", "admin", "member", "bot"];
  const groups = order
    .map((role) => ({
      role,
      label: ROLE_META[role].label,
      members: server.members.filter((member) => member.role === role),
    }))
    .filter((group) => group.members.length > 0);
  const onlineCount = server.members.filter((m) => m.status !== "offline" && m.status !== "invisible").length;

  return (
    <aside className="members-panel" aria-label="Участники сообщества">
      <div className="members-panel-head">
        <Users size={15} />
        <span>Участники</span>
        <span className="members-panel-count">{server.members.length}</span>
        <span className="members-panel-online" title="В сети">
          <i />
          {onlineCount}
        </span>
      </div>
      <div className="members-scroll">
        {groups.map((group) => (
          <div className="member-group" key={group.role}>
            <div className="member-group-title">
              {group.label} — {group.members.length}
            </div>
            {group.members.map((member) => {
              const isMe = member.id === workspace.profile.id;
              const displayStatus = member.status === "invisible" ? "offline" : member.status;
              return (
                <div
                  className={`member-row ${displayStatus === "offline" ? "is-offline" : ""}`}
                  key={member.id}
                  title={member.customStatus || `@${member.username}`}
                >
                  <Avatar
                    name={member.displayName}
                    color={member.avatarColor}
                    emoji={member.avatarEmoji}
                    size={32}
                    status={displayStatus}
                    showStatus
                  />
                  <div className="member-info">
                    <div className="member-name-line">
                      <span className={`member-name member-name-${member.role}`}>
                        {member.displayName}
                      </span>
                      {isMe && <span className="member-you">вы</span>}
                    </div>
                    <span className="member-status">
                      {member.customStatus || `@${member.username}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </aside>
  );
}

function ContactProfilePanel({
  contact,
  workspace,
  onRequestDelete,
}: {
  contact: Contact;
  workspace: Workspace;
  onRequestDelete: (contact: Contact) => void;
}) {
  const statusMeta = STATUS_META[contact.status] ?? STATUS_META.offline;
  const mutualServers = workspace.servers.filter((server) =>
    server.members.some(
      (member) =>
        member.id === contact.id || member.username.toLowerCase() === contact.username.toLowerCase(),
    ),
  );

  return (
    <aside className="profile-panel" aria-label="Профиль контакта">
      <div
        className="profile-panel-banner"
        style={{ "--banner-color": contact.avatarColor } as CSSProperties}
      />
      <div className="profile-panel-scroll">
        <div className="profile-panel-head">
          <Avatar
            name={contact.displayName}
            color={contact.avatarColor}
            emoji={contact.avatarEmoji}
            size={72}
            status={contact.status}
            showStatus
            ring="#17171f"
          />
          <div className="profile-panel-name-row">
            <h3>{contact.displayName}</h3>
            {contact.roleLabel && <span className="role-badge role-badge-bot">{contact.roleLabel}</span>}
          </div>
          <span className="profile-panel-username">@{contact.username}</span>
          <span className="profile-panel-presence">
            <i style={{ background: statusMeta.color }} />
            {contact.customStatus || statusMeta.label}
          </span>
        </div>

        <div className="profile-panel-section">
          <h4>О себе</h4>
          <p>{contact.bio || "Пользователь пока ничего не рассказал о себе."}</p>
        </div>

        <div className="profile-panel-meta">
          <span>В Rustcord с</span>
          <b>{formatMemberSince(contact.createdAt)}</b>
        </div>

        <div className="profile-panel-section">
          <h4>Общие сообщества</h4>
          {mutualServers.length === 0 ? (
            <p className="profile-panel-muted">Пока нет общих сообществ.</p>
          ) : (
            <div className="mutual-list">
              {mutualServers.map((server) => (
                <div className="mutual-row" key={server.id}>
                  <span
                    className="mutual-icon"
                    style={{ "--server-color": server.color } as CSSProperties}
                  >
                    {server.iconEmoji}
                  </span>
                  <span className="mutual-name">{server.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="profile-panel-footer">
          <button
            type="button"
            className="btn btn-danger-ghost btn-block"
            onClick={() => onRequestDelete(contact)}
          >
            <Trash2 size={15} />
            Удалить контакт
          </button>
        </div>
      </div>
    </aside>
  );
}

export function ChatView({
  workspace,
  contact,
  server,
  channel,
  membersVisible,
  onToggleMembers,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onToggleReaction,
  onRequestDeleteContact,
  onAddContact,
  notify,
}: ChatViewProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const prevCountRef = useRef(0);
  const reduceMotion = workspace.settings.reduceMotion;

  const isDm = Boolean(contact);
  const messages: Message[] = contact ? contact.messages : channel ? channel.messages : [];
  const chatTitle = contact ? contact.displayName : channel ? `#${channel.name}` : "Rustcord";

  const query = searchQuery.trim().toLowerCase();
  const searching = searchOpen && query.length > 0;

  const visibleMessages = useMemo(() => {
    if (!searching) return messages;
    return messages.filter(
      (message) =>
        message.content.toLowerCase().includes(query) ||
        message.authorName.toLowerCase().includes(query),
    );
  }, [messages, query, searching]);

  const scrollToBottom = (smooth: boolean) => {
    const el = scrollRef.current;
    atBottomRef.current = true;
    setAtBottom(true);
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth && !reduceMotion ? "smooth" : "auto",
    });
  };

  // При открытии чата всегда оказываемся внизу переписки.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    atBottomRef.current = true;
    prevCountRef.current = messages.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Автопрокрутка при новых сообщениях, если пользователь внизу или пишет сам.
  useEffect(() => {
    const previous = prevCountRef.current;
    prevCountRef.current = messages.length;
    if (messages.length <= previous) return;
    const lastMessage = messages[messages.length - 1];
    const lastIsOwn = lastMessage?.authorId === workspace.profile.id;
    if (atBottomRef.current || lastIsOwn) {
      requestAnimationFrame(() => scrollToBottom(true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  useEffect(() => {
    if (searching) {
      const el = scrollRef.current;
      if (el) el.scrollTop = 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searching, query]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    atBottomRef.current = near;
    setAtBottom(near);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery("");
    requestAnimationFrame(() => scrollToBottom(false));
  };

  if (!contact && (!server || !channel)) {
    return (
      <main className="chat chat-blank">
        <div className="chat-blank-card">
          <LogoMark size={64} />
          <h2>Добро пожаловать в Rustcord</h2>
          <p>
            Выбери диалог слева или создай новый контакт, чтобы начать общение. Данные
            хранятся локально и работают без интернета.
          </p>
          <button type="button" className="btn btn-primary" onClick={onAddContact}>
            <UserPlus size={16} />
            Новый контакт
          </button>
        </div>
      </main>
    );
  }

  const dmStatusMeta = contact ? STATUS_META[contact.status] ?? STATUS_META.offline : null;
  const showMembersAside = Boolean(server && channel && membersVisible);
  const showProfileAside = Boolean(contact && profileOpen);
  const placeholder = contact
    ? "Написать сообщение…"
    : `Написать в #${channel?.name ?? "канал"}…`;

  const renderMessages = () => {
    const items: ReactNode[] = [];
    let previousMessage: Message | null = null;
    let previousDay = "";
    for (const message of visibleMessages) {
      const dayKey = new Date(message.createdAt).toDateString();
      const newDay = dayKey !== previousDay;
      if (newDay && !searching) {
        items.push(
          <div className="date-divider" key={`day-${dayKey}`}>
            <span>{formatDateSeparator(message.createdAt)}</span>
          </div>,
        );
      }
      const grouped =
        !searching &&
        !newDay &&
        previousMessage !== null &&
        previousMessage.authorId === message.authorId &&
        message.createdAt - previousMessage.createdAt < 5 * 60 * 1000;
      items.push(
        <MessageItem
          key={message.id}
          message={message}
          grouped={grouped}
          isOwn={message.authorId === workspace.profile.id}
          onEdit={onEditMessage}
          onDelete={onDeleteMessage}
          onToggleReaction={onToggleReaction}
          notify={notify}
        />,
      );
      previousMessage = message;
      previousDay = dayKey;
    }
    return items;
  };

  return (
    <main className="chat" aria-label={chatTitle}>
      <header className="chat-head">
        {searchOpen ? (
          <div className="chat-search-box">
            <Search size={17} className="chat-search-icon" />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  closeSearch();
                }
              }}
              placeholder={contact ? `Поиск в переписке: ${contact.displayName}` : `Поиск в #${channel?.name}`}
              aria-label="Поиск по сообщениям"
              autoFocus
              spellCheck={false}
            />
            {searching && (
              <span className="chat-search-count">
                {visibleMessages.length > 0
                  ? `${visibleMessages.length} ${visibleMessages.length === 1 ? "совпадение" : visibleMessages.length < 5 ? "совпадения" : "совпадений"}`
                  : "ничего не найдено"}
              </span>
            )}
            <button
              type="button"
              className="chat-search-close"
              onClick={closeSearch}
              aria-label="Закрыть поиск"
              title="Закрыть поиск"
            >
              <X size={17} />
            </button>
          </div>
        ) : contact ? (
          <div className="chat-head-main">
            <Avatar
              name={contact.displayName}
              color={contact.avatarColor}
              emoji={contact.avatarEmoji}
              size={28}
              status={contact.status}
              showStatus
              ring="#15151c"
            />
            <span className="chat-head-title">{contact.displayName}</span>
            {contact.roleLabel && <span className="role-badge role-badge-bot">{contact.roleLabel}</span>}
            <span className="chat-head-sep" />
            <span className="chat-head-status">
              <i style={{ background: dmStatusMeta?.color }} />
              {contact.customStatus || dmStatusMeta?.label}
            </span>
          </div>
        ) : (
          <div className="chat-head-main">
            <Hash size={22} className="chat-head-hash" />
            <span className="chat-head-title">{channel?.name}</span>
            {channel?.topic && (
              <>
                <span className="chat-head-sep" />
                <span className="chat-head-topic" title={channel.topic}>
                  {channel.topic}
                </span>
              </>
            )}
          </div>
        )}

        <div className="chat-head-actions">
          {contact && (
            <>
              <button
                type="button"
                className="chat-action"
                title="Голосовой звонок — скоро в Beta"
                aria-label="Голосовой звонок (скоро)"
                onClick={() =>
                  notify("Голосовые и видеозвонки появятся в следующем обновлении Beta", "info")
                }
              >
                <Phone size={18} />
              </button>
              <button
                type="button"
                className="chat-action"
                title="Видеозвонок — скоро в Beta"
                aria-label="Видеозвонок (скоро)"
                onClick={() =>
                  notify("Голосовые и видеозвонки появятся в следующем обновлении Beta", "info")
                }
              >
                <Video size={19} />
              </button>
            </>
          )}
          <button
            type="button"
            className={`chat-action ${searchOpen ? "is-active" : ""}`}
            title="Поиск по сообщениям"
            aria-label="Поиск по сообщениям"
            aria-pressed={searchOpen}
            onClick={() => {
              if (searchOpen) closeSearch();
              else setSearchOpen(true);
            }}
          >
            <Search size={18} />
          </button>
          {contact ? (
            <button
              type="button"
              className={`chat-action ${profileOpen ? "is-active" : ""}`}
              title="Профиль контакта"
              aria-label="Профиль контакта"
              aria-pressed={profileOpen}
              onClick={() => setProfileOpen((value) => !value)}
            >
              <UserRound size={19} />
            </button>
          ) : (
            <button
              type="button"
              className={`chat-action ${membersVisible ? "is-active" : ""}`}
              title={membersVisible ? "Скрыть список участников" : "Показать список участников"}
              aria-label="Список участников"
              aria-pressed={membersVisible}
              onClick={onToggleMembers}
            >
              <Users size={19} />
            </button>
          )}
        </div>
      </header>

      <div className="chat-body">
        <div className="chat-main">
          <div className="messages-scroll" ref={scrollRef} onScroll={handleScroll}>
            {!searching && (
              <div className="chat-intro">
                {contact ? (
                  <Avatar
                    name={contact.displayName}
                    color={contact.avatarColor}
                    emoji={contact.avatarEmoji}
                    size={64}
                  />
                ) : (
                  <span className="chat-intro-icon">
                    <Hash size={32} />
                  </span>
                )}
                <div className="chat-intro-text">
                  <h2>
                    {contact ? (
                      <>
                        {contact.displayName}
                        <span className="chat-intro-handle">@{contact.username}</span>
                      </>
                    ) : (
                      <>Добро пожаловать в #{channel?.name}</>
                    )}
                  </h2>
                  <p>
                    {contact
                      ? "Это начало вашей переписки. Все сообщения хранятся только на этом устройстве."
                      : channel?.topic || `Это начало канала #${channel?.name}.`}
                  </p>
                </div>
              </div>
            )}

            {searching && visibleMessages.length > 0 && (
              <div className="search-summary">
                <Search size={14} />
                Результаты поиска по запросу «{searchQuery.trim()}»
              </div>
            )}

            {!searching && messages.length === 0 && (
              <div className="chat-empty-hint">
                <span className="chat-empty-line" />
                <span>
                  {contact
                    ? "Сообщений пока нет — напишите первое сообщение."
                    : "В канале пока тихо. Начните разговор первым."}
                </span>
                <span className="chat-empty-line" />
              </div>
            )}

            {searching && visibleMessages.length === 0 ? (
              <div className="search-empty">
                <span className="search-empty-icon">
                  <Search size={22} />
                </span>
                <b>Ничего не найдено</b>
                <span>Попробуйте изменить запрос или закрыть поиск.</span>
              </div>
            ) : (
              <div className="messages-list">{renderMessages()}</div>
            )}
          </div>

          {!atBottom && !searching && (
            <button
              type="button"
              className="jump-bottom"
              onClick={() => scrollToBottom(true)}
              title="К последним сообщениям"
              aria-label="К последним сообщениям"
            >
              <ArrowDown size={18} />
            </button>
          )}

          <Composer
            key={contact ? contact.id : channel?.id}
            placeholder={placeholder}
            onSend={async (content) => {
              await onSendMessage(content);
              atBottomRef.current = true;
              requestAnimationFrame(() => scrollToBottom(true));
            }}
            notify={notify}
          />
        </div>

        {showMembersAside && server && (
          <MemberList server={server} workspace={workspace} />
        )}
        {showProfileAside && contact && (
          <ContactProfilePanel
            contact={contact}
            workspace={workspace}
            onRequestDelete={onRequestDeleteContact}
          />
        )}
      </div>
    </main>
  );
}
