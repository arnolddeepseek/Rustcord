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
import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { getErrorMessage } from "../lib/api";
import {
  AVATAR_COLORS,
  AVATAR_EMOJIS,
  CONTACT_STATUSES,
  SERVER_COLORS,
  SERVER_EMOJIS,
} from "../lib/constants";
import { useI18n } from "../lib/i18n";
import type { Channel, CreateContactInput, CreateServerInput, UserStatus } from "../types";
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

export function ModalShell({
  title,
  subtitle,
  icon,
  onClose,
  children,
  width,
  size = "md",
}: ModalShellProps) {
  const { t } = useI18n();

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
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label={t("modal.close")}
            title={t("common.close")}
          >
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
  const { t } = useI18n();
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

  const previewName = displayName.trim() || t("modal.newContact.title");
  const previewUsername = username.trim() || "username";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (displayName.trim().length < 2) {
      setError(t("modal.nameMin"));
      return;
    }
    if (username.trim() && username.trim().replace(/^@/, "").length < 3) {
      setError(t("modal.usernameMin"));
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
      title={t("modal.newContact.title")}
      subtitle={t("modal.newContact.subtitle")}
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
            <em>{customStatus.trim() || t("modal.noStatus")}</em>
          </div>
          <span className="contact-preview-tag">{t("modal.preview")}</span>
        </div>

        <div className="form-row">
          <div className="field-group">
            <label className="field-label" htmlFor="contact-name">
              {t("modal.displayName")}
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
                placeholder={t("modal.namePlaceholder")}
                maxLength={32}
                autoFocus
                autoComplete="off"
              />
            </div>
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="contact-username">
              {t("modal.username")}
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
                placeholder={t("modal.usernamePlaceholder")}
                maxLength={20}
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
              />
            </div>
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">{t("modal.status")}</span>
          <div className="status-pick-row">
            {CONTACT_STATUSES.map((meta) => (
              <button
                key={meta.id}
                type="button"
                className={`status-chip ${status === meta.id ? "is-active" : ""}`}
                onClick={() => setStatus(meta.id)}
                title={t(meta.descriptionKey)}
              >
                <i style={{ background: meta.color }} />
                {t(meta.labelKey)}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">{t("modal.avatar")}</span>
          <div className="avatar-picker-row">
            <div className="emoji-grid emoji-grid-compact">
              <button
                type="button"
                className={`emoji-tile emoji-tile-none ${emoji === "" ? "is-active" : ""}`}
                onClick={() => setEmoji("")}
                title={t("modal.noEmoji")}
              >
                Ab
              </button>
              {AVATAR_EMOJIS.slice(0, 12).map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`emoji-tile ${emoji === item ? "is-active" : ""}`}
                  onClick={() => setEmoji(item)}
                  aria-label={item}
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
                  aria-label={item}
                  title={item}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="contact-status-text">
            {t("modal.customStatus")}{" "}
            <span className="field-optional">{t("common.optional")}</span>
          </label>
          <div className="field-control">
            <input
              id="contact-status-text"
              className="text-input"
              type="text"
              value={customStatus}
              onChange={(event) => setCustomStatus(event.target.value)}
              placeholder={t("modal.contactStatusPlaceholder")}
              maxLength={80}
              autoComplete="off"
            />
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="contact-bio">
            {t("modal.about")}{" "}
            <span className="field-optional">{t("common.optional")}</span>
          </label>
          <textarea
            id="contact-bio"
            className="text-area"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder={t("modal.contactBioPlaceholder")}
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
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Loader2 size={16} className="spin" /> : <UserPlus size={16} />}
            {t("modal.createContact")}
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
  const { t } = useI18n();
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
      setError(t("modal.createServer.nameMin"));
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
      setError(t("modal.createServer.inviteRequired"));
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

  const previewName = name.trim() || t("modal.createServer.previewName");

  return (
    <ModalShell
      title={t("modal.createServer.title")}
      subtitle={t("modal.createServer.subtitle")}
      icon={<ServerIcon size={20} />}
      onClose={onClose}
      width={560}
    >
      <div className="modal-tabs" role="tablist" aria-label={t("modal.createServer.tabsAria")}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "create"}
          className={`modal-tab ${tab === "create" ? "is-active" : ""}`}
          onClick={() => switchTab("create")}
        >
          <Plus size={15} />
          {t("modal.createServer.createTab")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "join"}
          className={`modal-tab ${tab === "join" ? "is-active" : ""}`}
          onClick={() => switchTab("join")}
        >
          <Link2 size={15} />
          {t("modal.createServer.joinTab")}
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
              <span>{description.trim() || t("modal.createServer.previewDesc")}</span>
            </div>
            <span className="contact-preview-tag">{t("modal.preview")}</span>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="server-name">
              {t("modal.createServer.name")}
            </label>
            <div className="field-control">
              <input
                id="server-name"
                className="text-input"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t("modal.createServer.namePlaceholder")}
                maxLength={36}
                autoFocus
                autoComplete="off"
              />
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">{t("modal.createServer.icon")}</span>
            <div className="emoji-grid">
              <button
                type="button"
                className={`emoji-tile emoji-tile-none ${emoji === "" ? "is-active" : ""}`}
                onClick={() => setEmoji("")}
                title={t("modal.createServer.iconHint")}
              >
                Ab
              </button>
              {SERVER_EMOJIS.slice(0, 15).map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`emoji-tile ${emoji === item ? "is-active" : ""}`}
                  onClick={() => setEmoji(item)}
                  aria-label={item}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">{t("modal.createServer.color")}</span>
            <div className="color-swatches">
              {SERVER_COLORS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`color-swatch ${color === item ? "is-active" : ""}`}
                  style={{ "--swatch": item } as CSSProperties}
                  onClick={() => setColor(item)}
                  aria-label={item}
                  title={item}
                />
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="server-description">
              {t("modal.createServer.description")}{" "}
              <span className="field-optional">{t("common.optional")}</span>
            </label>
            <textarea
              id="server-description"
              className="text-area"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t("modal.createServer.descriptionPlaceholder")}
              rows={2}
              maxLength={160}
            />
          </div>

          <div className="form-note">
            <Hash size={15} />
            <span>{t("modal.createServer.channelsNote")}</span>
          </div>

          {error && (
            <div className="form-banner form-banner-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              {t("common.cancel")}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}
              {t("modal.createServer.createButton")}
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
              <strong>{t("modal.createServer.joinTitle")}</strong>
              <p>{t("modal.createServer.joinText")}</p>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="server-invite">
              {t("modal.createServer.inviteLabel")}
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
                placeholder={t("modal.createServer.invitePlaceholder")}
                autoFocus
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
              />
            </div>
          </div>

          <div className="invite-samples">
            <span>{t("modal.createServer.available")}</span>
            {[
              { code: "rust", label: "Rust • Community" },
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
              {t("common.cancel")}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" /> : <Link2 size={16} />}
              {t("modal.createServer.joinButton")}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Создание и редактирование канала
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

export function CreateChannelModal({
  serverName,
  existingChannels,
  onClose,
  onCreate,
}: CreateChannelModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const preview = useMemo(() => previewChannelName(name), [name]);
  const duplicate =
    preview.length > 0 && existingChannels.some((item) => item.toLowerCase() === preview);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!preview) {
      setError(t("modal.channel.nameRequired"));
      return;
    }
    if (duplicate) {
      setError(t("modal.channel.duplicate"));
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
      title={t("modal.channel.title")}
      subtitle={t("modal.channel.subtitle", { server: serverName })}
      icon={<Hash size={20} />}
      onClose={onClose}
      width={500}
    >
      <form className="modal-form" onSubmit={submit} noValidate>
        <div className="field-group">
          <label className="field-label" htmlFor="channel-name">
            {t("modal.channel.name")}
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
              placeholder={t("modal.channel.namePlaceholder")}
              maxLength={40}
              autoFocus
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          <span className="field-hint">
            {t("modal.channel.nameHint")}{" "}
            <code>#{preview || t("modal.channel.nameFallback")}</code>
            {duplicate && <b className="field-warn"> — {t("modal.channel.duplicate")}</b>}
          </span>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="channel-topic">
            {t("modal.channel.topic")}{" "}
            <span className="field-optional">{t("common.optional")}</span>
          </label>
          <div className="field-control">
            <input
              id="channel-topic"
              className="text-input"
              type="text"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              placeholder={t("modal.channel.topicPlaceholder")}
              maxLength={160}
              autoComplete="off"
            />
          </div>
          <span className="field-hint">{t("modal.channel.topicHint")}</span>
        </div>

        {error && (
          <div className="form-banner form-banner-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || duplicate}>
            {busy ? <Loader2 size={16} className="spin" /> : <Hash size={16} />}
            {t("modal.channel.create")}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface ChannelSettingsModalProps {
  serverId: string;
  serverName: string;
  channel: Channel;
  existingChannels: string[];
  onClose: () => void;
  onUpdate: (serverId: string, channelId: string, name: string, topic: string) => Promise<void>;
}

export function ChannelSettingsModal({
  serverId,
  serverName,
  channel,
  existingChannels,
  onClose,
  onUpdate,
}: ChannelSettingsModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState(channel.name);
  const [topic, setTopic] = useState(channel.topic);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const preview = useMemo(() => previewChannelName(name), [name]);
  const duplicate =
    preview.length > 0 &&
    preview !== channel.name.toLowerCase() &&
    existingChannels.some((item) => item.toLowerCase() === preview);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!preview) {
      setError(t("modal.channel.nameRequired"));
      return;
    }
    if (duplicate) {
      setError(t("modal.channel.duplicate"));
      return;
    }
    setBusy(true);
    try {
      await onUpdate(serverId, channel.id, name.trim(), topic.trim());
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title={t("modal.channelUpdateTitle")}
      subtitle={t("modal.channelUpdateSubtitle", { server: serverName })}
      icon={<Hash size={20} />}
      onClose={onClose}
      width={500}
    >
      <form className="modal-form" onSubmit={submit} noValidate>
        <div className="field-group">
          <label className="field-label" htmlFor="channel-edit-name">
            {t("modal.channel.name")}
          </label>
          <div className="field-control">
            <span className="field-icon">
              <Hash size={16} />
            </span>
            <input
              id="channel-edit-name"
              className="text-input text-input-mono"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("modal.channel.namePlaceholder")}
              maxLength={40}
              autoFocus
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          <span className="field-hint">
            {t("modal.channel.nameHint")}{" "}
            <code>#{preview || t("modal.channel.nameFallback")}</code>
            {duplicate && <b className="field-warn"> — {t("modal.channel.duplicate")}</b>}
          </span>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="channel-edit-topic">
            {t("modal.channel.topic")}{" "}
            <span className="field-optional">{t("common.optional")}</span>
          </label>
          <div className="field-control">
            <input
              id="channel-edit-topic"
              className="text-input"
              type="text"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              placeholder={t("modal.channel.topicPlaceholder")}
              maxLength={160}
              autoComplete="off"
            />
          </div>
          <span className="field-hint">{t("modal.channel.topicHint")}</span>
        </div>

        {error && (
          <div className="form-banner form-banner-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || duplicate}>
            {busy ? <Loader2 size={16} className="spin" /> : <Hash size={16} />}
            {t("common.saveChanges")}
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
  const { t } = useI18n();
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
            {t("common.cancel")}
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
