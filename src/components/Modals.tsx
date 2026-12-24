import {
  AlertCircle,
  AlertTriangle,
  AtSign,
  Hash,
  Link2,
  Loader2,
  Plus,
  Server as ServerIcon,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { getErrorMessage } from "../lib/api";
import {
  AVATAR_COLORS,
  AVATAR_EMOJIS,
  CONTACT_STATUSES,
  SERVER_COLORS,
  SERVER_EMOJIS,
} from "../lib/constants";
import type { CreateContactInput, CreateServerInput, UserStatus } from "../types";
import { Avatar } from "./Avatar";

// ---------------------------------------------------------------------------
// Общая оболочка модального окна
// ---------------------------------------------------------------------------

interface ModalShellProps {
  title: string;
  subtitle?: string;
  icon: ReactNode;
  onClose: () => void;
  children: ReactNode;
  width?: number;
  size?: "md" | "sm";
}

export function ModalShell({ title, subtitle, icon, onClose, children, width, size = "md" }: ModalShellProps) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`modal-card modal-${size}`}
        style={width ? { width } : undefined}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-head">
          <span className="modal-head-icon">{icon}</span>
          <div className="modal-head-text">
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Закрыть окно" title="Закрыть">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Создание контакта
// ---------------------------------------------------------------------------

const TRANSLIT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i",
  й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t",
  у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "",
  э: "e", ю: "yu", я: "ya",
};

function suggestUsername(displayName: string): string {
  let out = "";
  for (const char of displayName.toLowerCase()) {
    if (TRANSLIT[char] !== undefined) out += TRANSLIT[char];
    else if (/[a-z0-9_.]/.test(char)) out += char;
    else if (char === " " || char === "-") out += "_";
  }
  return out.replace(/_+/g, "_").replace(/^_+|_+$/g, "").slice(0, 20);
}

interface CreateContactModalProps {
  onClose: () => void;
  onCreate: (input: CreateContactInput) => Promise<void>;
}

export function CreateContactModal({ onClose, onCreate }: CreateContactModalProps) {
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [status, setStatus] = useState<UserStatus>("online");
  const [emoji, setEmoji] = useState("✨");
  const [color, setColor] = useState("#8b5cf6");
  const [customStatus, setCustomStatus] = useState("");
  const [bio, setBio] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const previewName = displayName.trim() || "Новый контакт";
  const previewUsername = username.trim() || "username";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (displayName.trim().length < 2) {
      setError("Отображаемое имя должно содержать минимум 2 символа");
      return;
    }
    if (username.trim() && username.trim().replace(/^@/, "").length < 3) {
      setError("Имя пользователя должно содержать минимум 3 символа");
      return;
    }
    setBusy(true);
    try {
      await onCreate({
        displayName: displayName.trim(),
        username: username.trim() || suggestUsername(displayName),
        status,
        customStatus: customStatus.trim(),
        avatarColor: color,
        avatarEmoji: emoji,
        bio: bio.trim(),
      });
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title="Новый контакт"
      subtitle="Локальный контакт для личных сообщений — работает без интернета."
      icon={<UserPlus size={20} />}
      onClose={onClose}
      width={540}
    >
      <form className="modal-form" onSubmit={submit} noValidate>
        <div className="contact-preview">
          <Avatar
            name={previewName}
            color={color}
            emoji={emoji}
            size={48}
            status={status}
            showStatus
            ring="#191922"
          />
          <div className="contact-preview-text">
            <strong>{previewName}</strong>
            <span>@{previewUsername.replace(/^@/, "")}</span>
            <em>{customStatus.trim() || "Без статуса"}</em>
          </div>
          <span className="contact-preview-tag">Предпросмотр</span>
        </div>

        <div className="form-row">
          <div className="field-group">
            <label className="field-label" htmlFor="contact-name">
              Отображаемое имя
            </label>
            <div className="field-control">
              <input
                id="contact-name"
                className="text-input"
                type="text"
                value={displayName}
                onChange={(event) => {
                  const value = event.target.value;
                  setDisplayName(value);
                  if (!usernameTouched) setUsername(suggestUsername(value));
                }}
                placeholder="Например, Анна Петрова"
                maxLength={32}
                autoFocus
                autoComplete="off"
              />
            </div>
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="contact-username">
              Имя пользователя
            </label>
            <div className="field-control">
              <span className="field-icon">
                <AtSign size={16} />
              </span>
              <input
                id="contact-username"
                className="text-input"
                type="text"
                value={username}
                onChange={(event) => {
                  setUsernameTouched(true);
                  setUsername(event.target.value.replace(/\s+/g, "").replace(/^@/, ""));
                }}
                placeholder="anna"
                maxLength={20}
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
              />
            </div>
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">Статус</span>
          <div className="status-pick-row">
            {CONTACT_STATUSES.map((meta) => (
              <button
                key={meta.id}
                type="button"
                className={`status-chip ${status === meta.id ? "is-active" : ""}`}
                onClick={() => setStatus(meta.id)}
                title={meta.description}
              >
                <i style={{ background: meta.color }} />
                {meta.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">Аватар</span>
          <div className="avatar-picker-row">
            <div className="emoji-grid emoji-grid-compact">
              <button
                type="button"
                className={`emoji-tile emoji-tile-none ${emoji === "" ? "is-active" : ""}`}
                onClick={() => setEmoji("")}
                title="Без эмодзи — инициалы"
              >
                Аб
              </button>
              {AVATAR_EMOJIS.slice(0, 12).map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`emoji-tile ${emoji === item ? "is-active" : ""}`}
                  onClick={() => setEmoji(item)}
                  aria-label={`Эмодзи ${item}`}
                >
                  {item}
                </button>
              ))}
            </div>
            <div className="color-swatches">
              {AVATAR_COLORS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`color-swatch ${color === item ? "is-active" : ""}`}
                  style={{ "--swatch": item } as CSSProperties}
                  onClick={() => setColor(item)}
                  aria-label={`Цвет ${item}`}
                  title={item}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="contact-status-text">
            Личный статус <span className="field-optional">необязательно</span>
          </label>
          <div className="field-control">
            <input
              id="contact-status-text"
              className="text-input"
              type="text"
              value={customStatus}
              onChange={(event) => setCustomStatus(event.target.value)}
              placeholder="Например, «Люблю Rust и кофе»"
              maxLength={80}
              autoComplete="off"
            />
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="contact-bio">
            О себе <span className="field-optional">необязательно</span>
          </label>
          <textarea
            id="contact-bio"
            className="text-area"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="Пара слов о контакте — они появятся в карточке профиля."
            rows={2}
            maxLength={190}
          />
        </div>

        {error && (
          <div className="form-banner form-banner-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Loader2 size={16} className="spin" /> : <UserPlus size={16} />}
            Создать контакт
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Создание сообщества / присоединение по приглашению
// ---------------------------------------------------------------------------

interface CreateServerModalProps {
  onClose: () => void;
  onCreate: (input: CreateServerInput) => Promise<void>;
  onJoin: (invite: string) => Promise<void>;
}

export function CreateServerModal({ onClose, onCreate, onJoin }: CreateServerModalProps) {
  const [tab, setTab] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("💬");
  const [color, setColor] = useState("#f97316");
  const [description, setDescription] = useState("");
  const [invite, setInvite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchTab = (next: "create" | "join") => {
    if (busy) return;
    setTab(next);
    setError(null);
  };

  const submitCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (name.trim().length < 2) {
      setError("Название сообщества должно содержать минимум 2 символа");
      return;
    }
    setBusy(true);
    try {
      await onCreate({ name: name.trim(), iconEmoji: emoji, color, description: description.trim() });
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submitJoin = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!invite.trim()) {
      setError("Введите код или ссылку-приглашение");
      return;
    }
    setBusy(true);
    try {
      await onJoin(invite.trim());
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const previewName = name.trim() || "Новое сообщество";

  return (
    <ModalShell
      title="Сообщество"
      subtitle="Создай своё пространство или присоединись по приглашению."
      icon={<ServerIcon size={20} />}
      onClose={onClose}
      width={560}
    >
      <div className="modal-tabs" role="tablist" aria-label="Создать или присоединиться">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "create"}
          className={`modal-tab ${tab === "create" ? "is-active" : ""}`}
          onClick={() => switchTab("create")}
        >
          <Plus size={15} />
          Создать сообщество
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "join"}
          className={`modal-tab ${tab === "join" ? "is-active" : ""}`}
          onClick={() => switchTab("join")}
        >
          <Link2 size={15} />
          По приглашению
        </button>
      </div>

      {tab === "create" ? (
        <form className="modal-form" onSubmit={submitCreate} noValidate>
          <div className="server-preview">
            <span
              className="server-preview-tile"
              style={{ "--server-color": color } as CSSProperties}
            >
              {emoji || previewName.slice(0, 1).toUpperCase()}
            </span>
            <div className="server-preview-text">
              <strong>{previewName}</strong>
              <span>{description.trim() || "Новое сообщество в Rustcord."}</span>
            </div>
            <span className="contact-preview-tag">Предпросмотр</span>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="server-name">
              Название сообщества
            </label>
            <div className="field-control">
              <input
                id="server-name"
                className="text-input"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Например, Rust & Coffee"
                maxLength={36}
                autoFocus
                autoComplete="off"
              />
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">Иконка</span>
            <div className="emoji-grid">
              <button
                type="button"
                className={`emoji-tile emoji-tile-none ${emoji === "" ? "is-active" : ""}`}
                onClick={() => setEmoji("")}
                title="Без эмодзи — первая буква названия"
              >
                Аб
              </button>
              {SERVER_EMOJIS.slice(0, 15).map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`emoji-tile ${emoji === item ? "is-active" : ""}`}
                  onClick={() => setEmoji(item)}
                  aria-label={`Иконка ${item}`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">Цвет сообщества</span>
            <div className="color-swatches">
              {SERVER_COLORS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`color-swatch ${color === item ? "is-active" : ""}`}
                  style={{ "--swatch": item } as CSSProperties}
                  onClick={() => setColor(item)}
                  aria-label={`Цвет ${item}`}
                  title={item}
                />
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="server-description">
              Описание <span className="field-optional">необязательно</span>
            </label>
            <textarea
              id="server-description"
              className="text-area"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="О чём это сообщество?"
              rows={2}
              maxLength={160}
            />
          </div>

          <div className="form-note">
            <Hash size={15} />
            <span>
              Будут созданы каналы <code>#общий</code>, <code>#идеи</code> и <code>#флудилка</code>.
            </span>
          </div>

          {error && (
            <div className="form-banner form-banner-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Отмена
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}
              Создать сообщество
            </button>
          </div>
        </form>
      ) : (
        <form className="modal-form" onSubmit={submitJoin} noValidate>
          <div className="join-hero">
            <span className="join-hero-icon">
              <Users size={24} />
            </span>
            <div>
              <strong>Присоединиться к сообществу</strong>
              <p>Введи код приглашения или полную ссылку вида rustcord.gg/rust.</p>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="server-invite">
              Код или ссылка-приглашение
            </label>
            <div className="field-control">
              <span className="field-icon">
                <Link2 size={16} />
              </span>
              <input
                id="server-invite"
                className="text-input"
                type="text"
                value={invite}
                onChange={(event) => setInvite(event.target.value)}
                placeholder="rustcord.gg/rust"
                autoFocus
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
              />
            </div>
          </div>

          <div className="invite-samples">
            <span>Доступные в Beta:</span>
            {[
              { code: "rust", label: "Rust • Сообщество" },
              { code: "design", label: "Design Club" },
              { code: "rustcord", label: "Rustcord HQ" },
            ].map((sample) => (
              <button
                key={sample.code}
                type="button"
                className="invite-sample"
                onClick={() => setInvite(sample.code)}
                title={sample.label}
              >
                {sample.code}
              </button>
            ))}
          </div>

          {error && (
            <div className="form-banner form-banner-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Отмена
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" /> : <Link2 size={16} />}
              Присоединиться
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Создание канала
// ---------------------------------------------------------------------------

interface CreateChannelModalProps {
  serverName: string;
  existingChannels: string[];
  onClose: () => void;
  onCreate: (name: string, topic: string) => Promise<void>;
}

function previewChannelName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-zа-яё0-9-]/gi, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

export function CreateChannelModal({ serverName, existingChannels, onClose, onCreate }: CreateChannelModalProps) {
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const preview = useMemo(() => previewChannelName(name), [name]);
  const duplicate = preview.length > 0 && existingChannels.some((item) => item.toLowerCase() === preview);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!preview) {
      setError("Введите название канала");
      return;
    }
    if (duplicate) {
      setError("Канал с таким названием уже существует");
      return;
    }
    setBusy(true);
    try {
      await onCreate(name.trim(), topic.trim());
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title="Новый канал"
      subtitle={`Текстовый канал в сообществе «${serverName}».`}
      icon={<Hash size={20} />}
      onClose={onClose}
      width={500}
    >
      <form className="modal-form" onSubmit={submit} noValidate>
        <div className="field-group">
          <label className="field-label" htmlFor="channel-name">
            Название канала
          </label>
          <div className="field-control">
            <span className="field-icon">
              <Hash size={16} />
            </span>
            <input
              id="channel-name"
              className="text-input text-input-mono"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="например, новости"
              maxLength={40}
              autoFocus
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          <span className="field-hint">
            Пробелы заменятся на дефисы. Канал будет называться{" "}
            <code>#{preview || "название-канала"}</code>
            {duplicate && <b className="field-warn"> — такой канал уже есть</b>}
          </span>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="channel-topic">
            Тема канала <span className="field-optional">необязательно</span>
          </label>
          <div className="field-control">
            <input
              id="channel-topic"
              className="text-input"
              type="text"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              placeholder="О чём будем говорить в этом канале?"
              maxLength={160}
              autoComplete="off"
            />
          </div>
          <span className="field-hint">Тема отображается в шапке канала и помогает участникам.</span>
        </div>

        {error && (
          <div className="form-banner form-banner-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || duplicate}>
            {busy ? <Loader2 size={16} className="spin" /> : <Hash size={16} />}
            Создать канал
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Диалог подтверждения
// ---------------------------------------------------------------------------

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  danger = true,
  onClose,
  onConfirm,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title={title}
      icon={danger ? <AlertTriangle size={20} /> : <AlertCircle size={20} />}
      onClose={onClose}
      width={440}
      size="sm"
    >
      <div className="confirm-body">
        <p>{message}</p>
        {error && (
          <div className="form-banner form-banner-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Отмена
          </button>
          <button
            type="button"
            className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
            onClick={() => void confirm()}
            disabled={busy}
          >
            {busy && <Loader2 size={16} className="spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
