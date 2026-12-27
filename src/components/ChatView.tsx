import {
  ArrowDown,
  ArrowRight,
  Check,
  Copy,
  CornerUpLeft,
  FileText,
  Forward,
  Hash,
  Loader2,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Phone,
  Pin,
  PinOff,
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
import { copyToClipboard } from "../lib/clipboard";
import {
  EMOJI_PICKER,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  MAX_TOTAL_ATTACHMENT_BYTES,
  PIN_LIMIT,
  QUICK_REACTIONS,
  STATUS_META,
  roleTone,
} from "../lib/constants";
import { fileToAttachmentInput } from "../lib/files";
import {
  formatBytes,
  formatDateSeparator,
  formatDateTime,
  formatDayLabel,
  formatMemberSince,
  formatTime,
  hexToRgb,
  previewText,
  uid,
} from "../lib/format";
import { useI18n } from "../lib/i18n";
import { RichText } from "../lib/markdown";
import { hasPermission, memberCustomRole, translateRoleLabel } from "../lib/permissions";
import type {
  Attachment,
  AttachmentInput,
  Channel,
  ChatType,
  Contact,
  Member,
  Message,
  Notify,
  SendMessageOptions,
  Server,
  Workspace,
} from "../types";
import { AttachmentLightbox, MessageAttachments } from "./Attachments";
import { Avatar } from "./Avatar";
import { useContextMenu, type ContextMenuItem } from "./ContextMenu";
import { ForwardModal } from "./ForwardModal";
import { LogoMark } from "./Logo";
import { ConfirmDialog } from "./Modals";

// ---------------------------------------------------------------------------
// Вспомогательные элементы
// ---------------------------------------------------------------------------

function roleBadgeStyle(color: string): CSSProperties {
  const [r, g, b] = hexToRgb(color);
  return {
    color,
    borderColor: `rgba(${r}, ${g}, ${b}, 0.45)`,
    backgroundColor: `rgba(${r}, ${g}, ${b}, 0.16)`,
  };
}

function hasFilePayload(dataTransfer: DataTransfer | null): boolean {
  if (!dataTransfer) return false;
  return Array.from(dataTransfer.types ?? []).includes("Files");
}

function focusComposerInput(): void {
  requestAnimationFrame(() => {
    const input = document.querySelector<HTMLTextAreaElement>(".composer-input");
    input?.focus();
  });
}

// ---------------------------------------------------------------------------
// Сообщение
// ---------------------------------------------------------------------------

interface MessageItemProps {
  message: Message;
  grouped: boolean;
  isOwn: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canPin: boolean;
  isPinned: boolean;
  highlighted: boolean;
  showDate: boolean;
  onEdit: (messageId: string, content: string) => Promise<void>;
  onDelete: (message: Message) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onReply: (message: Message) => void;
  onForward: (message: Message) => void;
  onTogglePin: (messageId: string) => void;
  onJumpToMessage: (messageId: string) => void;
  onOpenImage: (attachment: Attachment) => void;
  notify: Notify;
}

function MessageItem({
  message,
  grouped,
  isOwn,
  canEdit,
  canDelete,
  canPin,
  isPinned,
  highlighted,
  showDate,
  onEdit,
  onDelete,
  onToggleReaction,
  onReply,
  onForward,
  onTogglePin,
  onJumpToMessage,
  onOpenImage,
  notify,
}: MessageItemProps) {
  const { t } = useI18n();
  const { openMenu } = useContextMenu();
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
      notify(t("chat.messageEmpty"), "error");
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

  const copyText = async () => {
    if (!message.content) return;
    const ok = await copyToClipboard(message.content);
    notify(ok ? t("chat.textCopied") : t("chat.copyFailed"), ok ? "success" : "error");
  };

  const buildMenu = (): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [
      {
        id: "reply",
        label: t("chat.ctxReply"),
        icon: <CornerUpLeft size={15} />,
        onSelect: () => onReply(message),
      },
      {
        id: "forward",
        label: t("chat.ctxForward"),
        icon: <Forward size={15} />,
        onSelect: () => onForward(message),
      },
      {
        id: "pin",
        label: t(isPinned ? "chat.ctxUnpin" : "chat.ctxPin"),
        icon: isPinned ? <PinOff size={15} /> : <Pin size={15} />,
        onSelect: () => onTogglePin(message.id),
      },
      { type: "separator" },
      {
        id: "copy",
        label: t("chat.ctxCopy"),
        icon: <Copy size={15} />,
        disabled: !message.content,
        onSelect: () => void copyText(),
      },
    ];
    if (canEdit && !editing) {
      items.push({
        id: "edit",
        label: t("chat.ctxEdit"),
        icon: <Pencil size={15} />,
        onSelect: startEditing,
      });
    }
    if (canDelete) {
      items.push({
        id: "delete",
        label: t("chat.ctxDelete"),
        icon: <Trash2 size={15} />,
        danger: true,
        onSelect: () => onDelete(message),
      });
    }
    return items;
  };

  const handleContextMenu = (event: React.MouseEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && target.closest("input, textarea, select")) return;
    openMenu(event, buildMenu());
  };

  const openMoreMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    openMenu({ clientX: rect.right, clientY: rect.bottom }, buildMenu());
  };

  const tone = roleTone(message.authorRole);
  const authorRoleLabel = message.authorRole
    ? translateRoleLabel(message.authorRole, t)
    : null;
  const timeLabel = showDate
    ? `${formatDayLabel(message.createdAt)}, ${formatTime(message.createdAt)}`
    : formatTime(message.createdAt);

  return (
    <div
      ref={itemRef}
      className={`message ${grouped ? "is-grouped" : "is-first"} ${
        highlighted ? "is-highlighted" : ""
      }`}
      data-message-id={message.id}
      onContextMenu={handleContextMenu}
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
            {authorRoleLabel && (
              <span
                className={`role-badge role-badge-${tone}`}
                style={
                  message.authorRoleColor
                    ? roleBadgeStyle(message.authorRoleColor)
                    : undefined
                }
              >
                {authorRoleLabel}
              </span>
            )}
            <time
              className="msg-time"
              dateTime={new Date(message.createdAt).toISOString()}
              title={formatDateTime(message.createdAt)}
            >
              {timeLabel}
            </time>
            {message.editedAt && (
              <span
                className="msg-edited"
                title={t("chat.editedTitle", { time: formatTime(message.editedAt) })}
              >
                {t("chat.edited")}
              </span>
            )}
          </div>
        )}

        {message.replyTo && (
          <button
            type="button"
            className="msg-reply"
            onClick={() => onJumpToMessage(message.replyTo!.messageId)}
            title={t("chat.pinnedJump")}
          >
            <span className="msg-reply-line" />
            <CornerUpLeft size={13} className="msg-reply-icon" />
            <b>{message.replyTo.authorName}</b>
            <span className="msg-reply-text">
              {previewText(
                message.replyTo.content || t("chat.replySnippetEmpty"),
                110,
              )}
            </span>
          </button>
        )}

        {message.forwardedFrom && (
          <div className="msg-forwarded">
            <Forward size={13} />
            <span>
              {message.forwardedFrom.authorName
                ? t("chat.forwarded", { name: message.forwardedFrom.authorName })
                : t("chat.forwardedNoSource")}
            </span>
            {message.forwardedFrom.sourceLabel && (
              <span className="msg-forwarded-source">
                {t("chat.forwardedSource", {
                  source: message.forwardedFrom.sourceLabel,
                })}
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
              aria-label={t("chat.editAria")}
            />
            <div className="msg-edit-actions">
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={cancelEditing}
                disabled={saving}
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-xs"
                onClick={() => void saveEditing()}
                disabled={saving}
              >
                {saving ? <Loader2 size={13} className="spin" /> : <Check size={13} />}
                {t("common.save")}
              </button>
            </div>
            <span className="msg-edit-hint">{t("chat.editHint")}</span>
          </div>
        ) : (
          message.content.length > 0 && (
            <div className="message-text">
              <RichText content={message.content} />
              {grouped && message.editedAt && (
                <span
                  className="msg-edited msg-edited-inline"
                  title={t("chat.editedTitle", { time: formatTime(message.editedAt) })}
                >
                  {t("chat.edited")}
                </span>
              )}
            </div>
          )
        )}

        {message.attachments.length > 0 && (
          <MessageAttachments
            attachments={message.attachments}
            onOpenImage={onOpenImage}
            notify={notify}
          />
        )}

        {message.reactions.length > 0 && (
          <div className="reactions-row">
            {message.reactions.map((reaction) => (
              <button
                key={reaction.emoji}
                type="button"
                className={`reaction-pill ${reaction.reactedByMe ? "is-active" : ""}`}
                onClick={() => onToggleReaction(message.id, reaction.emoji)}
                title={
                  reaction.reactedByMe
                    ? t("chat.reactionRemove")
                    : t("chat.reactionAdd")
                }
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
              title={t("chat.reactionAdd")}
              aria-label={t("chat.reactionAdd")}
            >
              <SmilePlus size={15} />
            </button>
          </div>
        )}
      </div>

      <div
        className="msg-toolbar"
        role="toolbar"
        aria-label={t("chat.toolbarAria")}
      >
        <button
          type="button"
          className="msg-tool-btn"
          onClick={() => setPickerOpen((value) => !value)}
          title={t("chat.reactionAdd")}
          aria-label={t("chat.reactionAdd")}
          aria-expanded={pickerOpen}
        >
          <SmilePlus size={16} />
        </button>
        <button
          type="button"
          className="msg-tool-btn"
          onClick={() => {
            setPickerOpen(false);
            onReply(message);
          }}
          title={t("chat.reply")}
          aria-label={t("chat.reply")}
        >
          <CornerUpLeft size={15} />
        </button>
        <button
          type="button"
          className="msg-tool-btn"
          onClick={() => {
            setPickerOpen(false);
            onForward(message);
          }}
          title={t("chat.forward")}
          aria-label={t("chat.forward")}
        >
          <Forward size={15} />
        </button>
        <button
          type="button"
          className={`msg-tool-btn ${isPinned ? "is-active" : ""}`}
          onClick={() => {
            setPickerOpen(false);
            onTogglePin(message.id);
          }}
          title={canPin ? t(isPinned ? "chat.unpin" : "chat.pin") : t("chat.pinRequired")}
          aria-label={t(isPinned ? "chat.unpin" : "chat.pin")}
          aria-pressed={isPinned}
        >
          {isPinned ? <PinOff size={15} /> : <Pin size={15} />}
        </button>
        {isOwn && !editing && (
          <button
            type="button"
            className="msg-tool-btn"
            onClick={startEditing}
            title={t("common.edit")}
            aria-label={t("chat.editAria")}
          >
            <Pencil size={15} />
          </button>
        )}
        {canDelete && (
          <button
            type="button"
            className="msg-tool-btn msg-tool-danger"
            onClick={() => onDelete(message)}
            title={t("common.delete")}
            aria-label={t("chat.deleteLabel")}
          >
            <Trash2 size={15} />
          </button>
        )}
        <button
          type="button"
          className="msg-tool-btn"
          onClick={openMoreMenu}
          title={t("chat.toolbarAria")}
          aria-label={t("chat.toolbarAria")}
          aria-haspopup="menu"
        >
          <MoreHorizontal size={16} />
        </button>
      </div>

      {pickerOpen && (
        <div
          className="reaction-picker"
          role="menu"
          aria-label={t("chat.reactionQuick")}
        >
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="reaction-picker-item"
              onClick={() => {
                onToggleReaction(message.id, emoji);
                setPickerOpen(false);
              }}
              title={t("chat.reactionSet", { emoji })}
              aria-label={t("chat.reactionSet", { emoji })}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Поле ввода
// ---------------------------------------------------------------------------

interface PendingAttachment {
  id: string;
  input: AttachmentInput;
  size: number;
  kind: "image" | "file";
  preview: string | null;
}

interface ComposerProps {
  placeholder: string;
  replyTo: Message | null;
  onCancelReply: () => void;
  onReplyJump: (messageId: string) => void;
  attachments: PendingAttachment[];
  onAddFiles: (files: File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onSend: (content: string, attachments: AttachmentInput[]) => Promise<void>;
  notify: Notify;
}

function Composer({
  placeholder,
  replyTo,
  onCancelReply,
  onReplyJump,
  attachments,
  onAddFiles,
  onRemoveAttachment,
  onSend,
  notify,
}: ComposerProps) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    if ((!content && attachments.length === 0) || sending) return;
    setSending(true);
    try {
      await onSend(
        content,
        attachments.map((item) => item.input),
      );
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

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleFilesPicked = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onAddFiles(Array.from(files));
  };

  const canSend = (text.trim().length > 0 || attachments.length > 0) && !sending;

  return (
    <div className="composer-wrap">
      {replyTo && (
        <div className="composer-reply">
          <button
            type="button"
            className="composer-reply-main"
            onClick={() => onReplyJump(replyTo.id)}
            title={t("chat.pinnedJump")}
          >
            <CornerUpLeft size={14} />
            <span className="composer-reply-text">
              <b>{t("chat.replyBanner", { name: replyTo.authorName })}</b>
              <em>
                {previewText(
                  replyTo.content || t("chat.replySnippetEmpty"),
                  90,
                )}
              </em>
            </span>
          </button>
          <button
            type="button"
            className="composer-reply-cancel"
            onClick={onCancelReply}
            aria-label={t("chat.cancelReply")}
            title={t("chat.cancelReply")}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {attachments.length > 0 && (
        <div className="composer-attachments">
          {attachments.map((att) => (
            <div
              className={`composer-attachment ${att.kind === "image" ? "is-image" : ""}`}
              key={att.id}
            >
              {att.preview ? (
                <img src={att.preview} alt={att.input.name} />
              ) : (
                <span className="composer-attachment-icon">
                  <FileText size={18} />
                </span>
              )}
              <span className="composer-attachment-meta">
                <b title={att.input.name}>{att.input.name}</b>
                <span>{formatBytes(att.size)}</span>
              </span>
              <button
                type="button"
                className="composer-attachment-remove"
                onClick={() => onRemoveAttachment(att.id)}
                aria-label={`${t("chat.removeAttachment")}: ${att.input.name}`}
                title={t("chat.removeAttachment")}
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="composer">
        <div className="composer-emoji-wrap" ref={pickerRef}>
          <button
            type="button"
            className={`composer-icon-btn ${pickerOpen ? "is-active" : ""}`}
            onClick={() => setPickerOpen((value) => !value)}
            title={t("chat.emoji")}
            aria-label={t("chat.emojiPick")}
            aria-expanded={pickerOpen}
          >
            <SmilePlus size={19} />
          </button>
          {pickerOpen && (
            <div
              className="emoji-picker"
              role="dialog"
              aria-label={t("chat.emojiPickerAria")}
            >
              <div className="emoji-picker-head">{t("chat.emojiHead")}</div>
              <div className="emoji-picker-grid">
                {EMOJI_PICKER.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="emoji-picker-item"
                    onClick={() => insertEmoji(emoji)}
                    aria-label={t("chat.emojiInsert", { emoji })}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          className="composer-icon-btn composer-attach-btn"
          onClick={openFilePicker}
          title={`${t("chat.attach")} · ${t("chat.dropHint")}`}
          aria-label={t("chat.attach")}
        >
          <Paperclip size={18} />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="composer-file-input"
          onChange={(event) => {
            handleFilesPicked(event.target.files);
            event.target.value = "";
          }}
        />
        <textarea
          ref={textareaRef}
          className="composer-input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={(event) => {
            const files = Array.from(event.clipboardData?.files ?? []);
            if (files.length > 0) {
              event.preventDefault();
              onAddFiles(files);
            }
          }}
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
          title={sending ? t("chat.sending") : t("chat.send")}
          aria-label={sending ? t("chat.sending") : t("chat.send")}
        >
          {sending ? <Loader2 size={17} className="spin" /> : <Send size={17} />}
        </button>
      </div>
      <div className="composer-hint">
        <span>
          <kbd>Enter</kbd> — {t("chat.hintEnter")}
        </span>
        <span>
          <kbd>Shift</kbd> + <kbd>Enter</kbd> — {t("chat.hintShiftEnter")}
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Участники и профиль контакта
// ---------------------------------------------------------------------------

function MemberList({ server, workspace }: { server: Server; workspace: Workspace }) {
  const { t } = useI18n();
  const order: Member["role"][] = ["owner", "admin", "member", "bot"];
  const groups = order
    .map((role) => ({
      role,
      label: translateRoleLabel(role, t),
      members: server.members.filter((member) => member.role === role),
    }))
    .filter((group) => group.members.length > 0);
  const onlineCount = server.members.filter(
    (member) => member.status !== "offline" && member.status !== "invisible",
  ).length;

  return (
    <aside className="members-panel" aria-label={t("chat.membersAria")}>
      <div className="members-panel-head">
        <Users size={15} />
        <span>{t("chat.members")}</span>
        <span className="members-panel-count">{server.members.length}</span>
        <span className="members-panel-online" title={t("chat.memberOnline")}>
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
              const displayStatus =
                member.status === "invisible" ? "offline" : member.status;
              const custom = memberCustomRole(server, member);
              const statusMeta = STATUS_META[displayStatus] ?? STATUS_META.offline;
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
                      <span
                        className={`member-name member-name-${member.role}`}
                        style={custom ? { color: custom.color } : undefined}
                      >
                        {member.displayName}
                      </span>
                      {custom && (
                        <span
                          className="role-badge role-badge-custom"
                          style={roleBadgeStyle(custom.color)}
                        >
                          {custom.name}
                        </span>
                      )}
                      {isMe && <span className="member-you">{t("chat.you")}</span>}
                    </div>
                    <span className="member-status">
                      {member.customStatus ||
                        `@${member.username}` ||
                        t(statusMeta.labelKey)}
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
  const { t } = useI18n();
  const statusMeta = STATUS_META[contact.status] ?? STATUS_META.offline;
  const mutualServers = workspace.servers.filter((server) =>
    server.members.some(
      (member) =>
        member.id === contact.id ||
        member.username.toLowerCase() === contact.username.toLowerCase(),
    ),
  );

  return (
    <aside className="profile-panel" aria-label={t("chat.profileAria")}>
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
            {contact.roleLabel && (
              <span className="role-badge role-badge-bot">{contact.roleLabel}</span>
            )}
          </div>
          <span className="profile-panel-username">@{contact.username}</span>
          <span className="profile-panel-presence">
            <i style={{ background: statusMeta.color }} />
            {contact.customStatus || t(statusMeta.labelKey)}
          </span>
        </div>

        <div className="profile-panel-section">
          <h4>{t("chat.about")}</h4>
          <p>{contact.bio || t("chat.aboutEmpty")}</p>
        </div>

        <div className="profile-panel-meta">
          <span>{t("chat.memberSince")}</span>
          <b>{formatMemberSince(contact.createdAt)}</b>
        </div>

        <div className="profile-panel-section">
          <h4>{t("chat.mutualServers")}</h4>
          {mutualServers.length === 0 ? (
            <p className="profile-panel-muted">{t("chat.noMutual")}</p>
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
            {t("chat.deleteContact")}
          </button>
        </div>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Чат
// ---------------------------------------------------------------------------

export interface ChatViewProps {
  workspace: Workspace;
  contact: Contact | null;
  server: Server | null;
  channel: Channel | null;
  membersVisible: boolean;
  onToggleMembers: () => void;
  onSendMessage: (content: string, options?: SendMessageOptions) => Promise<void>;
  onEditMessage: (messageId: string, content: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onTogglePinMessage: (messageId: string) => Promise<void>;
  onForwardMessage: (
    message: Message,
    target: { chatType: ChatType; chatId: string; label: string },
  ) => Promise<void>;
  onRequestDeleteContact: (contact: Contact) => void;
  onAddContact: () => void;
  focusMessageId?: string | null;
  onFocusHandled?: () => void;
  notify: Notify;
}

export function ChatView(props: ChatViewProps) {
  const { t } = useI18n();
  const { contact, server, channel, onAddContact } = props;

  if (!contact && (!server || !channel)) {
    return (
      <main className="chat chat-blank">
        <div className="chat-blank-card">
          <LogoMark size={64} />
          <h2>{t("chat.blankTitle")}</h2>
          <p>{t("chat.blankText")}</p>
          <button type="button" className="btn btn-primary" onClick={onAddContact}>
            <UserPlus size={16} />
            {t("chat.newContact")}
          </button>
        </div>
      </main>
    );
  }

  const conversationKey = contact
    ? `dm:${contact.id}`
    : `channel:${channel?.id ?? "none"}`;
  return <ChatConversation key={conversationKey} {...props} />;
}

function ChatConversation({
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
  onTogglePinMessage,
  onForwardMessage,
  onRequestDeleteContact,
  focusMessageId,
  onFocusHandled,
  notify,
}: ChatViewProps) {
  const { t, lang } = useI18n();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [draftAttachments, setDraftAttachments] = useState<PendingAttachment[]>([]);
  const [lightbox, setLightbox] = useState<Attachment | null>(null);
  const [forwarding, setForwarding] = useState<Message | null>(null);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Message | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const prevCountRef = useRef(0);
  const dragCounterRef = useRef(0);
  const highlightTimerRef = useRef<number | null>(null);
  const reduceMotion = workspace.settings.reduceMotion;

  const isDm = Boolean(contact);
  const messages: Message[] = contact
    ? contact.messages
    : channel
      ? channel.messages
      : [];
  const chatTitle = contact
    ? contact.displayName
    : channel
      ? `#${channel.name}`
      : "Rustcord";
  const profileId = workspace.profile.id;

  const pinnedIds = contact
    ? contact.pinnedMessageIds
    : channel
      ? channel.pinnedMessageIds
      : [];
  const pinnedMessages = useMemo(
    () =>
      pinnedIds
        .map((id) => messages.find((message) => message.id === id))
        .filter((message): message is Message => Boolean(message)),
    [pinnedIds, messages],
  );

  const canPin = contact
    ? true
    : server
      ? hasPermission(server, profileId, "pin_messages")
      : false;
  const canSend = contact
    ? true
    : server
      ? hasPermission(server, profileId, "send_messages")
      : false;
  const canManageMessages = server
    ? hasPermission(server, profileId, "manage_messages")
    : false;

  const query = searchQuery.trim().toLowerCase();
  const searching = searchOpen && query.length > 0;

  const visibleMessages = useMemo(() => {
    if (!searching) return messages;
    return messages.filter(
      (message) =>
        message.content.toLowerCase().includes(query) ||
        message.authorName.toLowerCase().includes(query) ||
        message.attachments.some((attachment) =>
          attachment.name.toLowerCase().includes(query),
        ),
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
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Автопрокрутка при новых сообщениях, если пользователь внизу или пишет сам.
  useEffect(() => {
    const previous = prevCountRef.current;
    prevCountRef.current = messages.length;
    if (messages.length <= previous) return;
    const lastMessage = messages[messages.length - 1];
    const lastIsOwn = lastMessage?.authorId === profileId;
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

  useEffect(() => {
    if (!pinnedOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setPinnedOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [pinnedOpen]);

  const highlightMessage = (messageId: string): boolean => {
    const container = scrollRef.current;
    if (!container) return false;
    const escaped =
      typeof CSS !== "undefined" && CSS.escape ? CSS.escape(messageId) : messageId;
    const element = container.querySelector<HTMLElement>(
      `[data-message-id="${escaped}"]`,
    );
    if (!element) return false;
    element.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "center",
    });
    setHighlightId(messageId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightId((current) => (current === messageId ? null : current));
      highlightTimerRef.current = null;
    }, 2400);
    atBottomRef.current = false;
    setAtBottom(false);
    return true;
  };

  const requestJump = (messageId: string): void => {
    if (searchOpen) {
      setSearchOpen(false);
      setSearchQuery("");
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!highlightMessage(messageId)) {
          notify(t("chat.replyMissing"), "info");
        }
      });
    });
  };

  // Переход к сообщению из глобального поиска или панели разработчика.
  useEffect(() => {
    if (!focusMessageId) return;
    const timer = window.setTimeout(() => {
      if (!highlightMessage(focusMessageId)) {
        notify(t("chat.replyUnavailable"), "info");
      }
      onFocusHandled?.();
    }, 80);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusMessageId]);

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

  const searchCountLabel = (count: number): string => {
    if (count === 1) return t("chat.searchCountOne", { count });
    if (lang === "ru") {
      const mod10 = count % 10;
      const mod100 = count % 100;
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
        return t("chat.searchCountFew", { count });
      }
      return t("chat.searchCountMany", { count });
    }
    return t("chat.searchCountFew", { count });
  };

  const startReply = (message: Message) => {
    setReplyTo(message);
    setSearchOpen(false);
    focusComposerInput();
  };

  const handleTogglePin = async (messageId: string) => {
    const pinned = pinnedIds.includes(messageId);
    if (!pinned && pinnedIds.length >= PIN_LIMIT) {
      notify(t("err.pin.limit"), "error");
      return;
    }
    if (!canPin) {
      notify(t("chat.pinRequired"), "error");
      return;
    }
    try {
      await onTogglePinMessage(messageId);
      notify(
        t(pinned ? "chat.unpinnedToast" : "chat.pinnedToast"),
        "success",
      );
    } catch (error) {
      notify(getErrorMessage(error), "error");
    }
  };

  const addFiles = async (files: File[]) => {
    if (!canSend || files.length === 0) return;
    let count = draftAttachments.length;
    let total = draftAttachments.reduce((sum, item) => sum + item.size, 0);
    const accepted: PendingAttachment[] = [];
    for (const file of files) {
      if (count >= MAX_ATTACHMENTS) {
        notify(t("chat.attachmentsLimit"), "error");
        break;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        notify(t("chat.attachmentTooLarge", { name: file.name }), "error");
        continue;
      }
      if (total + file.size > MAX_TOTAL_ATTACHMENT_BYTES) {
        notify(t("chat.attachmentsTotal"), "error");
        break;
      }
      try {
        const input = await fileToAttachmentInput(file);
        const kind: "image" | "file" = (file.type || "").startsWith("image/")
          ? "image"
          : "file";
        accepted.push({
          id: uid("draft"),
          input,
          size: file.size,
          kind,
          preview: kind === "image" ? input.dataBase64 : null,
        });
        count += 1;
        total += file.size;
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message.startsWith("too-large:")) {
          notify(t("chat.attachmentTooLarge", { name: file.name }), "error");
        } else {
          notify(t("chat.attachmentReadError", { name: file.name }), "error");
        }
      }
    }
    if (accepted.length > 0) {
      setDraftAttachments((prev) =>
        [...prev, ...accepted].slice(0, MAX_ATTACHMENTS),
      );
    }
  };

  const removeDraftAttachment = (id: string) => {
    setDraftAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleComposerSend = async (content: string, attachments: AttachmentInput[]) => {
    await onSendMessage(content, {
      replyToId: replyTo?.id ?? null,
      attachments,
    });
    setReplyTo(null);
    setDraftAttachments([]);
    atBottomRef.current = true;
    requestAnimationFrame(() => scrollToBottom(true));
  };

  const handleDragEnter = (event: React.DragEvent<HTMLElement>) => {
    if (!canSend || !hasFilePayload(event.dataTransfer)) return;
    event.preventDefault();
    dragCounterRef.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (event: React.DragEvent<HTMLElement>) => {
    if (!canSend || !hasFilePayload(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (event: React.DragEvent<HTMLElement>) => {
    if (!canSend || !hasFilePayload(event.dataTransfer)) return;
    event.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setDragActive(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLElement>) => {
    if (!hasFilePayload(event.dataTransfer)) return;
    event.preventDefault();
    dragCounterRef.current = 0;
    setDragActive(false);
    if (!canSend) return;
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length > 0) void addFiles(files);
  };

  const dmStatusMeta = contact
    ? STATUS_META[contact.status] ?? STATUS_META.offline
    : null;
  const showMembersAside = Boolean(server && channel && membersVisible);
  const showProfileAside = Boolean(contact && profileOpen);
  const placeholder = contact
    ? t("chat.placeholderDm")
    : t("chat.placeholderChannel", { name: channel?.name ?? "" });
  const latestPinned =
    pinnedMessages.length > 0 ? pinnedMessages[pinnedMessages.length - 1] : null;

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
      const isOwn = message.authorId === profileId;
      items.push(
        <MessageItem
          key={message.id}
          message={message}
          grouped={grouped}
          isOwn={isOwn}
          canEdit={isOwn}
          canDelete={isOwn || (Boolean(server) && canManageMessages)}
          canPin={canPin}
          isPinned={pinnedIds.includes(message.id)}
          highlighted={highlightId === message.id}
          showDate={searching}
          onEdit={onEditMessage}
          onDelete={setDeleteTarget}
          onToggleReaction={onToggleReaction}
          onReply={startReply}
          onForward={(target) => setForwarding(target)}
          onTogglePin={(messageId) => void handleTogglePin(messageId)}
          onJumpToMessage={requestJump}
          onOpenImage={setLightbox}
          notify={notify}
        />,
      );
      previousMessage = message;
      previousDay = dayKey;
    }
    return items;
  };

  return (
    <main
      className="chat"
      aria-label={chatTitle}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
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
              placeholder={
                contact
                  ? t("chat.searchInDm", { name: contact.displayName })
                  : t("chat.searchInChannel", { name: channel?.name ?? "" })
              }
              aria-label={t("chat.searchMessagesAria")}
              autoFocus
              spellCheck={false}
            />
            {searching && (
              <span className="chat-search-count">
                {visibleMessages.length > 0
                  ? searchCountLabel(visibleMessages.length)
                  : t("chat.searchNothing")}
              </span>
            )}
            <button
              type="button"
              className="chat-search-close"
              onClick={closeSearch}
              aria-label={t("chat.searchClose")}
              title={t("chat.searchClose")}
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
            {contact.roleLabel && (
              <span className="role-badge role-badge-bot">{contact.roleLabel}</span>
            )}
            <span className="chat-head-sep" />
            <span className="chat-head-status">
              <i style={{ background: dmStatusMeta?.color }} />
              {contact.customStatus ||
                (dmStatusMeta ? t(dmStatusMeta.labelKey) : "")}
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
                title={t("chat.voice")}
                aria-label={t("chat.voice")}
                onClick={() => notify(t("chat.callSoon"), "info")}
              >
                <Phone size={18} />
              </button>
              <button
                type="button"
                className="chat-action"
                title={t("chat.video")}
                aria-label={t("chat.video")}
                onClick={() => notify(t("chat.callSoon"), "info")}
              >
                <Video size={19} />
              </button>
            </>
          )}
          <button
            type="button"
            className={`chat-action chat-action-pin ${pinnedOpen ? "is-active" : ""}`}
            title={t("chat.pinnedMessages")}
            aria-label={t("chat.pinnedMessages")}
            aria-pressed={pinnedOpen}
            onClick={() => setPinnedOpen((value) => !value)}
          >
            <Pin size={18} />
            {pinnedMessages.length > 0 && (
              <span className="chat-action-badge">
                {pinnedMessages.length > 99 ? "99+" : pinnedMessages.length}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`chat-action ${searchOpen ? "is-active" : ""}`}
            title={t("chat.searchMessagesAria")}
            aria-label={t("chat.searchMessagesAria")}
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
              title={t("chat.contactProfile")}
              aria-label={t("chat.contactProfile")}
              aria-pressed={profileOpen}
              onClick={() => setProfileOpen((value) => !value)}
            >
              <UserRound size={19} />
            </button>
          ) : (
            <button
              type="button"
              className={`chat-action ${membersVisible ? "is-active" : ""}`}
              title={membersVisible ? t("chat.membersHide") : t("chat.membersShow")}
              aria-label={t("chat.membersAriaBtn")}
              aria-pressed={membersVisible}
              onClick={onToggleMembers}
            >
              <Users size={19} />
            </button>
          )}
        </div>
      </header>

      {latestPinned && (
        <div className="pinned-bar">
          <button
            type="button"
            className="pinned-bar-main"
            onClick={() => setPinnedOpen(true)}
            title={t("chat.pinnedMessages")}
          >
            <Pin size={14} />
            <span className="pinned-bar-label">
              {t("chat.pinnedBar")} · {pinnedMessages.length}
            </span>
            <span className="pinned-bar-preview">
              <b>{latestPinned.authorName}:</b>{" "}
              {previewText(
                latestPinned.content || t("chat.replySnippetEmpty"),
                90,
              )}
            </span>
          </button>
          <button
            type="button"
            className="pinned-bar-jump"
            onClick={() => requestJump(latestPinned.id)}
            title={t("chat.pinnedJump")}
            aria-label={t("chat.pinnedJump")}
          >
            <ArrowRight size={16} />
          </button>
        </div>
      )}

      <div className="chat-body">
        <div className="chat-main">
          {pinnedOpen && (
            <div className="pinned-panel" role="dialog" aria-label={t("pins.title")}>
              <div className="pinned-panel-head">
                <span>
                  <Pin size={14} />
                  {t("pins.title")}
                  <small>{t("pins.count", { count: pinnedMessages.length })}</small>
                </span>
                <button
                  type="button"
                  className="pinned-panel-close"
                  onClick={() => setPinnedOpen(false)}
                  aria-label={t("pins.close")}
                  title={t("pins.close")}
                >
                  <X size={15} />
                </button>
              </div>
              <div className="pinned-panel-list">
                {pinnedMessages.length === 0 ? (
                  <div className="pinned-empty">{t("pins.empty")}</div>
                ) : (
                  pinnedMessages.map((pinnedMessage) => (
                    <div className="pinned-item" key={pinnedMessage.id}>
                      <button
                        type="button"
                        className="pinned-item-main"
                        onClick={() => {
                          setPinnedOpen(false);
                          requestJump(pinnedMessage.id);
                        }}
                        title={t("pins.jump")}
                      >
                        <span className="pinned-item-top">
                          <b>{pinnedMessage.authorName}</b>
                          <time>{formatTime(pinnedMessage.createdAt)}</time>
                        </span>
                        <span className="pinned-item-text">
                          {previewText(
                            pinnedMessage.content || t("chat.replySnippetEmpty"),
                            120,
                          )}
                        </span>
                      </button>
                      {canPin && (
                        <button
                          type="button"
                          className="pinned-item-unpin"
                          onClick={() => void handleTogglePin(pinnedMessage.id)}
                          title={t("pins.unpin")}
                          aria-label={t("pins.unpin")}
                        >
                          <PinOff size={14} />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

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
                      <>{t("chat.welcomeChannel", { name: channel?.name ?? "" })}</>
                    )}
                  </h2>
                  <p>
                    {contact
                      ? t("chat.introDm")
                      : channel?.topic ||
                        t("chat.introChannelFallback", { name: channel?.name ?? "" })}
                  </p>
                </div>
              </div>
            )}

            {searching && visibleMessages.length > 0 && (
              <div className="search-summary">
                <Search size={14} />
                {t("chat.searchResultsFor", { query: searchQuery.trim() })}
              </div>
            )}

            {!searching && messages.length === 0 && (
              <div className="chat-empty-hint">
                <span className="chat-empty-line" />
                <span>
                  {contact ? t("chat.emptyHintDm") : t("chat.emptyHintChannel")}
                </span>
                <span className="chat-empty-line" />
              </div>
            )}

            {searching && visibleMessages.length === 0 ? (
              <div className="search-empty">
                <span className="search-empty-icon">
                  <Search size={22} />
                </span>
                <b>{t("chat.searchEmptyTitle")}</b>
                <span>{t("chat.searchEmptyText")}</span>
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
              title={t("chat.jumpBottom")}
              aria-label={t("chat.jumpBottom")}
            >
              <ArrowDown size={18} />
            </button>
          )}

          {canSend ? (
            <Composer
              placeholder={placeholder}
              replyTo={replyTo}
              onCancelReply={() => setReplyTo(null)}
              onReplyJump={requestJump}
              attachments={draftAttachments}
              onAddFiles={(files) => void addFiles(files)}
              onRemoveAttachment={removeDraftAttachment}
              onSend={handleComposerSend}
              notify={notify}
            />
          ) : (
            <div className="composer-wrap">
              <div className="composer-blocked">
                <Hash size={16} />
                <span>{t("err.permission")}</span>
                <small>{t("permission.send_messages.hint")}</small>
              </div>
            </div>
          )}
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

      {dragActive && canSend && (
        <div className="chat-drop-overlay">
          <Paperclip size={34} />
          <b>{t("chat.dropFiles")}</b>
          <span>{t("chat.dropHint")}</span>
        </div>
      )}

      {lightbox && (
        <AttachmentLightbox
          attachment={lightbox}
          onClose={() => setLightbox(null)}
          notify={notify}
        />
      )}

      {forwarding && (
        <ForwardModal
          workspace={workspace}
          source={{
            chatType: contact ? "dm" : "channel",
            chatId: contact ? contact.id : channel?.id ?? "",
          }}
          preview={previewText(
            forwarding.content || t("chat.attachmentOnly"),
            140,
          )}
          onClose={() => setForwarding(null)}
          onForward={(target) =>
            onForwardMessage(forwarding, {
              chatType: target.chatType,
              chatId: target.chatId,
              label: target.label,
            })
          }
          notify={notify}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={
            deleteTarget.authorId === profileId
              ? t("chat.deleteTitleOwn")
              : t("chat.deleteTitleOther")
          }
          message={t("chat.deleteText")}
          confirmLabel={t("chat.deleteLabel")}
          onClose={() => setDeleteTarget(null)}
          onConfirm={async () => {
            await onDeleteMessage(deleteTarget.id);
          }}
        />
      )}
    </main>
  );
}
