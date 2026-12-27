import {
  AlertCircle,
  ArrowUpCircle,
  Bell,
  Check,
  ChevronRight,
  CircleUserRound,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  Info,
  Languages,
  Loader2,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  Volume2,
  WifiOff,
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
import { createPortal } from "react-dom";
import { api, getErrorMessage } from "../lib/api";
import { playChime } from "../lib/sound";
import {
  ACCENTS,
  APP_VERSION,
  AVATAR_COLORS,
  AVATAR_EMOJIS,
  DENSITY_OPTIONS,
  FONT_OPTIONS,
  PROFILE_STATUSES,
  RELEASES_URL,
} from "../lib/constants";
import { formatBytes, formatDateTime, formatMemberSince } from "../lib/format";
import { useI18n, type TFunction } from "../lib/i18n";
import { fetchLatestRelease, isNewerVersion, type ReleaseInfo } from "../lib/updates";
import type {
  BackupInfo,
  DevInfo,
  Notify,
  SettingsTab,
  UpdateProfileInput,
  UserSettings,
  UserStatus,
  Workspace,
} from "../types";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./Modals";

interface SettingsModalProps {
  workspace: Workspace;
  initialTab: SettingsTab;
  onClose: () => void;
  onWorkspaceChange: (workspace: Workspace) => void;
  onSettingsChange: (patch: Partial<UserSettings>) => void;
  onLogout: () => void;
  notify: Notify;
}

const TAB_DEFS: { id: SettingsTab; labelKey: string; hintKey: string; icon: ReactNode }[] = [
  { id: "account", labelKey: "settings.tab.account", hintKey: "settings.tab.accountHint", icon: <CircleUserRound size={17} /> },
  { id: "profile", labelKey: "settings.tab.profile", hintKey: "settings.tab.profileHint", icon: <UserRound size={17} /> },
  { id: "appearance", labelKey: "settings.tab.appearance", hintKey: "settings.tab.appearanceHint", icon: <Palette size={17} /> },
  { id: "notifications", labelKey: "settings.tab.notifications", hintKey: "settings.tab.notificationsHint", icon: <Bell size={17} /> },
  { id: "data", labelKey: "settings.tab.data", hintKey: "settings.tab.dataHint", icon: <Database size={17} /> },
  { id: "about", labelKey: "settings.tab.about", hintKey: "settings.tab.aboutHint", icon: <Info size={17} /> },
];

function Toggle({
  checked,
  onChange,
  label,
  description,
  icon,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description: string;
  icon?: ReactNode;
}) {
  return (
    <label className="toggle-row">
      {icon && <span className="toggle-row-icon">{icon}</span>}
      <span className="toggle-row-text">
        <b>{label}</b>
        <span>{description}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`switch ${checked ? "is-on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" />
      </button>
    </label>
  );
}

// ---------------------------------------------------------------------------
// Мой аккаунт
// ---------------------------------------------------------------------------

function AccountTab({
  workspace,
  onLogout,
}: {
  workspace: Workspace;
  onLogout: () => void;
}) {
  const { t } = useI18n();
  const { profile } = workspace;
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setDone(false);
    if (!current) {
      setError(t("settings.passwordCurrentRequired"));
      return;
    }
    if (next.length < 6) {
      setError(t("settings.passwordShort"));
      return;
    }
    if (next !== confirm) {
      setError(t("settings.passwordMismatch"));
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      setDone(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-pane">
      <div className="settings-account-card">
        <Avatar
          name={profile.displayName}
          color={profile.avatarColor}
          emoji={profile.avatarEmoji}
          size={68}
          status={profile.status}
          showStatus
          ring="#191922"
        />
        <div className="settings-account-info">
          <div className="settings-account-name-row">
            <h3>{profile.displayName}</h3>
            <span className="chip-soft">{t("settings.localAccount")}</span>
          </div>
          <span className="settings-account-handle">@{profile.username}</span>
          <div className="settings-account-meta">
            <span>
              <ShieldCheck size={14} /> {t("settings.hashNote")}
            </span>
            <span>
              <Database size={14} />{" "}
              {t("settings.since", { date: formatMemberSince(profile.createdAt) })}
            </span>
          </div>
        </div>
      </div>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.passwordChange")}</h4>
          <p>{t("settings.passwordChangeHint")}</p>
        </div>
        <form className="settings-form" onSubmit={submit} noValidate>
          <div className="field-group">
            <label className="field-label" htmlFor="pw-current">
              {t("settings.currentPassword")}
            </label>
            <div className="field-control">
              <input
                id="pw-current"
                className="text-input"
                type={show ? "text" : "password"}
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
                placeholder={t("settings.currentPassword")}
                autoComplete="current-password"
              />
              <button
                type="button"
                className="field-action"
                onClick={() => setShow((value) => !value)}
                aria-label={
                  show ? t("settings.hidePasswords") : t("settings.showPasswords")
                }
                tabIndex={-1}
              >
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          <div className="form-row">
            <div className="field-group">
              <label className="field-label" htmlFor="pw-next">
                {t("settings.newPassword")}
              </label>
              <div className="field-control">
                <input
                  id="pw-next"
                  className="text-input"
                  type={show ? "text" : "password"}
                  value={next}
                  onChange={(event) => setNext(event.target.value)}
                  placeholder={t("settings.newPasswordPlaceholder")}
                  autoComplete="new-password"
                />
              </div>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="pw-confirm">
                {t("settings.repeatPassword")}
              </label>
              <div className="field-control">
                <input
                  id="pw-confirm"
                  className="text-input"
                  type={show ? "text" : "password"}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  placeholder={t("settings.repeatPlaceholder")}
                  autoComplete="new-password"
                />
                {confirm.length > 0 && confirm === next && (
                  <span className="field-ok" aria-label={t("auth.passwordsMatch")}>
                    <Check size={15} />
                  </span>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="form-banner form-banner-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}
          {done && (
            <div className="form-banner form-banner-success" role="status">
              <Check size={16} />
              <span>{t("settings.passwordUpdated")}</span>
            </div>
          )}

          <div className="settings-form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
              {t("settings.updatePassword")}
            </button>
          </div>
        </form>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.session")}</h4>
          <p>{t("settings.sessionHint")}</p>
        </div>
        <button type="button" className="btn btn-danger-ghost" onClick={onLogout}>
          <LogOut size={16} />
          {t("settings.logout")}
        </button>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Профиль
// ---------------------------------------------------------------------------

function ProfileTab({
  workspace,
  onWorkspaceChange,
  notify,
}: {
  workspace: Workspace;
  onWorkspaceChange: (workspace: Workspace) => void;
  notify: Notify;
}) {
  const { t } = useI18n();
  const { profile } = workspace;
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [email, setEmail] = useState(profile.email);
  const [customStatus, setCustomStatus] = useState(profile.customStatus);
  const [bio, setBio] = useState(profile.bio);
  const [status, setStatus] = useState<UserStatus>(profile.status);
  const [emoji, setEmoji] = useState(profile.avatarEmoji);
  const [color, setColor] = useState(profile.avatarColor);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setEmail(profile.email);
    setCustomStatus(profile.customStatus);
    setBio(profile.bio);
    setStatus(profile.status);
    setEmoji(profile.avatarEmoji);
    setColor(profile.avatarColor);
  }, [profile]);

  const dirty = useMemo(() => {
    const input: UpdateProfileInput = {
      displayName: displayName.trim(),
      username: username.trim().replace(/^@/, "").toLowerCase(),
      email: email.trim(),
      bio: bio.trim(),
      customStatus: customStatus.trim(),
      status,
      avatarColor: color,
      avatarEmoji: emoji,
    };
    return (
      input.displayName !== profile.displayName ||
      input.username !== profile.username ||
      input.email !== profile.email ||
      input.bio !== profile.bio ||
      input.customStatus !== profile.customStatus ||
      input.status !== profile.status ||
      input.avatarColor !== profile.avatarColor ||
      input.avatarEmoji !== profile.avatarEmoji
    );
  }, [bio, color, customStatus, displayName, email, emoji, profile, status, username]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    const name = displayName.trim();
    const uname = username.trim().replace(/^@/, "").toLowerCase();
    if (name.length < 2) {
      setError(t("settings.nameMin"));
      return;
    }
    if (uname.length < 3) {
      setError(t("settings.usernameMin"));
      return;
    }
    setBusy(true);
    try {
      const updated = await api.updateProfile({
        displayName: name,
        username: uname,
        email: email.trim(),
        bio: bio.trim(),
        customStatus: customStatus.trim(),
        status,
        avatarColor: color,
        avatarEmoji: emoji,
      });
      onWorkspaceChange(updated);
      notify(t("settings.profileUpdated"), "success");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const previewName = displayName.trim() || profile.displayName;
  const previewUsername = username.trim().replace(/^@/, "") || profile.username;

  return (
    <div className="settings-pane">
      <div className="profile-preview-card">
        <div
          className="profile-preview-banner"
          style={{ "--banner-color": color } as CSSProperties}
        />
        <div className="profile-preview-body">
          <Avatar
            name={previewName}
            color={color}
            emoji={emoji}
            size={76}
            status={status}
            showStatus
            ring="#1b1b25"
          />
          <div className="profile-preview-text">
            <h3>{previewName}</h3>
            <span>@{previewUsername}</span>
            <p>{customStatus.trim() || t("settings.profilePreviewName")}</p>
          </div>
          <span className="contact-preview-tag">{t("settings.profileSeen")}</span>
        </div>
      </div>

      <form className="settings-form" onSubmit={submit} noValidate>
        <div className="form-row">
          <div className="field-group">
            <label className="field-label" htmlFor="profile-name">
              {t("settings.displayName")}
            </label>
            <div className="field-control">
              <input
                id="profile-name"
                className="text-input"
                type="text"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={32}
                autoComplete="off"
              />
            </div>
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="profile-username">
              {t("settings.username")}
            </label>
            <div className="field-control">
              <span className="field-icon">@</span>
              <input
                id="profile-username"
                className="text-input"
                type="text"
                value={username}
                onChange={(event) =>
                  setUsername(event.target.value.replace(/\s+/g, "").replace(/^@/, ""))
                }
                maxLength={20}
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
              />
            </div>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="profile-email">
            {t("settings.email")}{" "}
            <span className="field-optional">{t("common.optional")}</span>
          </label>
          <div className="field-control">
            <input
              id="profile-email"
              className="text-input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              autoComplete="off"
            />
          </div>
          <span className="field-hint">{t("settings.emailHint")}</span>
        </div>

        <div className="form-row">
          <div className="field-group">
            <label className="field-label" htmlFor="profile-status-text">
              {t("settings.customStatus")}
            </label>
            <div className="field-control">
              <input
                id="profile-status-text"
                className="text-input"
                type="text"
                value={customStatus}
                onChange={(event) => setCustomStatus(event.target.value)}
                placeholder={t("settings.customStatusPlaceholder")}
                maxLength={80}
                autoComplete="off"
              />
            </div>
          </div>
          <div className="field-group">
            <span className="field-label">{t("settings.presence")}</span>
            <div className="status-pick-row">
              {PROFILE_STATUSES.map((meta) => (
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
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="profile-bio">
            {t("settings.bio")}{" "}
            <span className="field-optional">{t("settings.bioLimit")}</span>
          </label>
          <textarea
            id="profile-bio"
            className="text-area"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder={t("settings.bioPlaceholder")}
            rows={3}
            maxLength={190}
          />
        </div>

        <div className="field-group">
          <span className="field-label">{t("settings.avatar")}</span>
          <div className="avatar-picker-row">
            <div className="emoji-grid">
              <button
                type="button"
                className={`emoji-tile emoji-tile-none ${emoji === "" ? "is-active" : ""}`}
                onClick={() => setEmoji("")}
                title={t("settings.noEmoji")}
              >
                Ab
              </button>
              {AVATAR_EMOJIS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`emoji-tile ${emoji === item ? "is-active" : ""}`}
                  onClick={() => setEmoji(item)}
                  aria-label={t("chat.emojiInsert", { emoji: item })}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="color-swatches color-swatches-wide">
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

        {error && (
          <div className="form-banner form-banner-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <div className="settings-form-actions">
          <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>
            {busy ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
            {t("common.saveChanges")}
          </button>
          {dirty && !busy && (
            <span className="settings-dirty-hint">{t("settings.profileDirty")}</span>
          )}
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Внешний вид
// ---------------------------------------------------------------------------

const LANGUAGE_OPTIONS: { id: UserSettings["language"]; labelKey: string; hintKey: string }[] = [
  { id: "system", labelKey: "settings.langSystem", hintKey: "settings.langSystemHint" },
  { id: "ru", labelKey: "settings.langRu", hintKey: "settings.langRuHint" },
  { id: "en", labelKey: "settings.langEn", hintKey: "settings.langEnHint" },
];

function AppearanceTab({
  settings,
  onChange,
}: {
  settings: UserSettings;
  onChange: (patch: Partial<UserSettings>) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="settings-pane">
      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.accent")}</h4>
          <p>{t("settings.accentHint")}</p>
        </div>
        <div className="accent-grid">
          {ACCENTS.map((accent) => {
            const active = settings.themeAccent === accent.id;
            return (
              <button
                key={accent.id}
                type="button"
                className={`accent-card ${active ? "is-active" : ""}`}
                onClick={() => onChange({ themeAccent: accent.id })}
                aria-pressed={active}
                style={
                  {
                    "--accent-preview": accent.color,
                    "--accent-preview-rgb": accent.rgb,
                  } as CSSProperties
                }
              >
                <span className="accent-preview">
                  <span className="accent-preview-bar" />
                  <span className="accent-preview-bubble accent-preview-bubble-one" />
                  <span className="accent-preview-bubble accent-preview-bubble-two" />
                </span>
                <span className="accent-card-text">
                  <b>{t(accent.labelKey)}</b>
                  <span>{t(accent.hintKey)}</span>
                </span>
                {active && (
                  <span className="accent-check">
                    <Check size={13} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.language")}</h4>
          <p>{t("settings.languageHint")}</p>
        </div>
        <div className="option-grid option-grid-3">
          {LANGUAGE_OPTIONS.map((option) => {
            const active = settings.language === option.id;
            return (
              <button
                key={option.id}
                type="button"
                className={`option-card ${active ? "is-active" : ""}`}
                onClick={() => onChange({ language: option.id })}
                aria-pressed={active}
              >
                <span className="option-card-icon">
                  <Languages size={18} />
                </span>
                <span className="option-card-text">
                  <b>{t(option.labelKey)}</b>
                  <span>{t(option.hintKey)}</span>
                </span>
                {active && <Check size={16} />}
              </button>
            );
          })}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.density")}</h4>
          <p>{t("settings.densityHint")}</p>
        </div>
        <div className="option-grid">
          {DENSITY_OPTIONS.map((option) => {
            const active = settings.density === option.id;
            return (
              <button
                key={option.id}
                type="button"
                className={`option-card ${active ? "is-active" : ""}`}
                onClick={() => onChange({ density: option.id })}
                aria-pressed={active}
              >
                <span className={`density-demo density-demo-${option.id}`}>
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                <span className="option-card-text">
                  <b>{t(option.labelKey)}</b>
                  <span>{t(option.hintKey)}</span>
                </span>
                {active && <Check size={16} />}
              </button>
            );
          })}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.fontSize")}</h4>
          <p>{t("settings.fontSizeHint")}</p>
        </div>
        <div className="segmented">
          {FONT_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`segmented-item ${settings.fontScale === option.id ? "is-active" : ""}`}
              onClick={() => onChange({ fontScale: option.id })}
            >
              <b>{t(option.labelKey)}</b>
              <span>{t(option.hintKey)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.interface")}</h4>
        </div>
        <div className="toggle-list">
          <Toggle
            checked={settings.showMemberList}
            onChange={(value) => onChange({ showMemberList: value })}
            label={t("settings.memberList")}
            description={t("settings.memberListHint")}
          />
          <Toggle
            checked={settings.reduceMotion}
            onChange={(value) => onChange({ reduceMotion: value })}
            label={t("settings.reduceMotion")}
            description={t("settings.reduceMotionHint")}
          />
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Уведомления
// ---------------------------------------------------------------------------

function NotificationsTab({
  settings,
  onChange,
  notify,
}: {
  settings: UserSettings;
  onChange: (patch: Partial<UserSettings>) => void;
  notify: Notify;
}) {
  const { t } = useI18n();
  return (
    <div className="settings-pane">
      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.soundsTitle")}</h4>
          <p>{t("settings.soundsHint")}</p>
        </div>
        <div className="toggle-list">
          <Toggle
            icon={<Volume2 size={17} />}
            checked={settings.messageSounds}
            onChange={(value) => onChange({ messageSounds: value })}
            label={t("settings.messageSounds")}
            description={t("settings.messageSoundsHint")}
          />
          <Toggle
            icon={<Bell size={17} />}
            checked={settings.desktopNotifications}
            onChange={(value) => onChange({ desktopNotifications: value })}
            label={t("settings.desktopNotifications")}
            description={t("settings.desktopNotificationsHint")}
          />
          <Toggle
            icon={<Sparkles size={17} />}
            checked={settings.mentionOnly}
            onChange={(value) => onChange({ mentionOnly: value })}
            label={t("settings.mentionOnly")}
            description={t("settings.mentionOnlyHint")}
          />
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.trayTitle")}</h4>
          <p>{t("settings.trayHint")}</p>
        </div>
        <div className="form-note">
          <Bell size={15} />
          <span>{t("settings.notificationsDesktop")}</span>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.testSound")}</h4>
          <p>{t("settings.testSoundHint")}</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            if (!settings.messageSounds) {
              notify(t("settings.enableSoundFirst"), "info");
              return;
            }
            playChime();
            notify(t("settings.soundPlayed"), "success");
          }}
        >
          <Volume2 size={16} />
          {t("settings.playSound")}
        </button>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Данные и резервные копии
// ---------------------------------------------------------------------------

type BackupConfirm =
  | { kind: "restore"; backup: BackupInfo }
  | { kind: "delete"; backup: BackupInfo };

function DataTab({
  onWorkspaceChange,
  notify,
}: {
  onWorkspaceChange: (workspace: Workspace) => void;
  notify: Notify;
}) {
  const { t, plural } = useI18n();
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [info, setInfo] = useState<DevInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<BackupConfirm | null>(null);

  const load = async () => {
    setLoadError(null);
    try {
      const [list, details] = await Promise.all([api.listBackups(), api.devInfo()]);
      setBackups(list);
      setInfo(details);
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createBackup = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const created = await api.createBackup();
      notify(t("settings.backupCreated", { name: created.filename }), "success");
      await load();
    } catch (error) {
      notify(getErrorMessage(error), "error");
    } finally {
      setCreating(false);
    }
  };

  const restoreBackup = async (backup: BackupInfo) => {
    if (busyFile) return;
    setBusyFile(backup.filename);
    try {
      const updated = await api.restoreBackup(backup.filename);
      onWorkspaceChange(updated);
      notify(t("settings.backupRestored"), "success");
      await load();
    } catch (error) {
      notify(getErrorMessage(error), "error");
    } finally {
      setBusyFile(null);
    }
  };

  const deleteBackup = async (backup: BackupInfo) => {
    if (busyFile) return;
    setBusyFile(backup.filename);
    try {
      await api.deleteBackup(backup.filename);
      notify(t("settings.backupDeleted"), "success");
      await load();
    } catch (error) {
      notify(getErrorMessage(error), "error");
    } finally {
      setBusyFile(null);
    }
  };

  return (
    <div className="settings-pane">
      {loadError && (
        <div className="form-banner form-banner-error" role="alert">
          <AlertCircle size={16} />
          <span>{loadError}</span>
        </div>
      )}

      <section className="settings-section">
        <div className="settings-section-head settings-section-head-row">
          <div>
            <h4>{t("settings.backups")}</h4>
            <p>{t("settings.backupsHint")}</p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void createBackup()}
            disabled={creating}
          >
            {creating ? (
              <Loader2 size={16} className="spin" />
            ) : (
              <Plus size={16} />
            )}
            {creating ? t("settings.creatingBackup") : t("settings.createBackup")}
          </button>
        </div>

        {loading ? (
          <div className="backup-empty">
            <Loader2 size={18} className="spin" />
            <span>{t("common.loading")}</span>
          </div>
        ) : backups.length === 0 ? (
          <div className="backup-empty">
            <Database size={22} />
            <b>{t("settings.noBackups")}</b>
            <span>{t("settings.noBackupsHint")}</span>
          </div>
        ) : (
          <div className="backup-list">
            {backups.map((backup) => {
              const busy = busyFile === backup.filename;
              return (
                <div className="backup-row" key={backup.filename}>
                  <span className="backup-icon">
                    <Database size={17} />
                  </span>
                  <div className="backup-info">
                    <b>{formatDateTime(backup.createdAt)}</b>
                    <span>
                      {t("settings.backupMeta", {
                        size: formatBytes(backup.sizeBytes),
                        version: backup.storeVersion,
                        accounts: plural("settings.backupAccounts", backup.accountsCount),
                      })}
                    </span>
                    <code>{backup.filename}</code>
                  </div>
                  <div className="backup-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => setConfirm({ kind: "restore", backup })}
                      disabled={busy}
                      title={t("settings.backupRestore")}
                    >
                      {busy ? (
                        <Loader2 size={13} className="spin" />
                      ) : (
                        <RotateCcw size={13} />
                      )}
                      {busy ? t("settings.backupRestoring") : t("settings.backupRestore")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-xs"
                      onClick={() => setConfirm({ kind: "delete", backup })}
                      disabled={busy}
                      title={t("settings.backupDelete")}
                      aria-label={t("settings.backupDelete")}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {info && (
        <section className="settings-section">
          <div className="settings-section-head">
            <h4>{t("settings.storage")}</h4>
            <p>{t("settings.storageHint")}</p>
          </div>
          <div className="path-box">
            <Database size={15} />
            <code>{info.dataPath}</code>
          </div>
          <div className="settings-stat-grid">
            <div className="settings-stat">
              <span>{t("settings.storageSize")}</span>
              <b>{formatBytes(info.storageBytes)}</b>
            </div>
            <div className="settings-stat">
              <span>{t("settings.storeVersion")}</span>
              <b>v{info.storeVersion}</b>
            </div>
            <div className="settings-stat">
              <span>{t("settings.mediaCount")}</span>
              <b>{info.mediaCount}</b>
            </div>
            <div className="settings-stat">
              <span>{t("settings.backupsCount")}</span>
              <b>{info.backupsCount}</b>
            </div>
          </div>
        </section>
      )}

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.exportImport")}</h4>
          <p>{t("settings.exportImportHint")}</p>
        </div>
      </section>

      {confirm &&
        createPortal(
          <ConfirmDialog
            title={
              confirm.kind === "restore"
                ? t("settings.backupRestoreTitle")
                : t("settings.backupDeleteTitle")
            }
            message={
              confirm.kind === "restore"
                ? t("settings.backupRestoreText", {
                    date: formatDateTime(confirm.backup.createdAt),
                  })
                : t("settings.backupDeleteText", { name: confirm.backup.filename })
            }
            confirmLabel={
              confirm.kind === "restore"
                ? t("settings.backupRestoreLabel")
                : t("common.delete")
            }
            danger={confirm.kind === "delete"}
            onClose={() => setConfirm(null)}
            onConfirm={async () => {
              if (confirm.kind === "restore") await restoreBackup(confirm.backup);
              else await deleteBackup(confirm.backup);
            }}
          />,
          document.body,
        )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// О приложении
// ---------------------------------------------------------------------------

function AboutTab({
  settings,
  onChange,
  notify,
}: {
  settings: UserSettings;
  onChange: (patch: Partial<UserSettings>) => void;
  notify: Notify;
}) {
  const { t } = useI18n();
  const [info, setInfo] = useState<DevInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [upToDate, setUpToDate] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [release, setRelease] = useState<ReleaseInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .devInfo()
      .then((value) => {
        if (!cancelled) setInfo(value);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const checkUpdates = async () => {
    if (checking) return;
    setChecking(true);
    setCheckError(null);
    setUpToDate(false);
    setRelease(null);
    try {
      const latest = await fetchLatestRelease();
      if (isNewerVersion(latest.version, APP_VERSION)) {
        setRelease(latest);
      } else {
        setUpToDate(true);
      }
    } catch {
      setCheckError(t("settings.checkFailed"));
    } finally {
      setChecking(false);
    }
  };

  const openRelease = async (url: string) => {
    try {
      await api.openUrl(url || RELEASES_URL);
    } catch (err) {
      notify(getErrorMessage(err), "error");
    }
  };

  const shortcuts: { labelKey: string; keys: string[] }[] = [
    { labelKey: "settings.shortcutSearch", keys: ["Ctrl", "K"] },
    { labelKey: "settings.shortcutDev", keys: ["Ctrl", "Shift", "D"] },
    { labelKey: "settings.shortcutSettings", keys: ["Ctrl", ","] },
    { labelKey: "settings.shortcutSend", keys: ["Enter"] },
    { labelKey: "settings.shortcutNewline", keys: ["Shift", "Enter"] },
    { labelKey: "settings.shortcutClose", keys: ["Esc"] },
  ];

  return (
    <div className="settings-pane">
      <div className="about-hero">
        <div className="about-hero-glow" />
        <img
          src="/rustcord-logo.svg"
          alt=""
          className="about-hero-logo"
          width={64}
          height={64}
        />
        <div className="about-hero-text">
          <h3>
            Rustcord <span className="chip-beta">Beta</span>
          </h3>
          <p>{t("settings.aboutTagline")}</p>
        </div>
      </div>

      {error && (
        <div className="form-banner form-banner-error" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className="about-stats">
        <div className="about-stat">
          <span className="about-stat-icon">
            <Info size={17} />
          </span>
          <span className="about-stat-label">{t("settings.version")}</span>
          <b>v{info?.appVersion ?? APP_VERSION}</b>
        </div>
        <div className="about-stat">
          <span className="about-stat-icon">
            <HardDrive size={17} />
          </span>
          <span className="about-stat-label">{t("settings.platform")}</span>
          <b>{info ? `${info.platform} · ${info.arch}` : "—"}</b>
        </div>
        <div className="about-stat">
          <span className="about-stat-icon">
            <Database size={17} />
          </span>
          <span className="about-stat-label">{t("settings.storageLabel")}</span>
          <b>{info ? formatBytes(info.storageBytes) : "—"}</b>
        </div>
        <div className="about-stat">
          <span className="about-stat-icon">
            <WifiOff size={17} />
          </span>
          <span className="about-stat-label">{t("settings.network")}</span>
          <b>{t("settings.networkNotRequired")}</b>
        </div>
      </div>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.updates")}</h4>
          <p>{t("settings.updatesHint")}</p>
        </div>
        <div className="toggle-list">
          <Toggle
            icon={<ArrowUpCircle size={17} />}
            checked={settings.autoCheckUpdates}
            onChange={(value) => onChange({ autoCheckUpdates: value })}
            label={t("settings.autoCheckUpdates")}
            description={t("settings.autoCheckUpdatesHint")}
          />
        </div>
        <div className="updates-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void checkUpdates()}
            disabled={checking}
          >
            {checking ? (
              <Loader2 size={16} className="spin" />
            ) : (
              <RefreshCw size={16} />
            )}
            {checking ? t("settings.checkingUpdates") : t("settings.checkUpdates")}
          </button>
          {release && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void openRelease(release.url)}
            >
              <ArrowUpCircle size={16} />
              {t("settings.openRelease")}
            </button>
          )}
        </div>
        {release && (
          <div className="form-banner form-banner-success update-banner" role="status">
            <Sparkles size={16} />
            <div>
              <b>{t("settings.updateAvailable", { version: release.version })}</b>
              <span>{t("settings.updateAvailableHint")}</span>
            </div>
          </div>
        )}
        {upToDate && (
          <div className="form-banner form-banner-success" role="status">
            <Check size={16} />
            <span>{t("settings.upToDate")}</span>
          </div>
        )}
        {checkError && (
          <div className="form-banner form-banner-error" role="alert">
            <AlertCircle size={16} />
            <span>{checkError}</span>
          </div>
        )}
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.shortcuts")}</h4>
        </div>
        <div className="shortcut-list">
          {shortcuts.map((item) => (
            <div className="shortcut-row" key={item.labelKey}>
              <span>{t(item.labelKey)}</span>
              <span className="shortcut-keys">
                {item.keys.map((key) => (
                  <kbd key={key}>{key}</kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>{t("settings.tech")}</h4>
        </div>
        <div className="tech-chips">
          {["Rust", "Tauri 2", "React 19", "TypeScript", "Vite", "SHA-256", "JSON v2"].map(
            (tech) => (
              <span className="tech-chip" key={tech}>
                {tech}
              </span>
            ),
          )}
        </div>
        <p className="about-legal">{t("settings.legal")}</p>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Оболочка настроек
// ---------------------------------------------------------------------------

export function SettingsModal({
  workspace,
  initialTab,
  onClose,
  onWorkspaceChange,
  onSettingsChange,
  onLogout,
  notify,
}: SettingsModalProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<SettingsTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    // Фаза всплытия: вложенный ConfirmDialog (capture + stopPropagation)
    // закрывается первым и не даёт закрыть настройки.
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const activeMeta = TAB_DEFS.find((item) => item.id === tab);

  return (
    <div
      className="modal-backdrop settings-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t("settings.aria")}
      >
        <aside className="settings-nav">
          <div className="settings-nav-brand">
            <img src="/rustcord-logo.svg" alt="" width={30} height={30} />
            <div>
              <b>{t("settings.title")}</b>
              <span>Rustcord Beta</span>
            </div>
          </div>
          <nav className="settings-nav-list" aria-label={t("settings.navAria")}>
            {TAB_DEFS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`settings-nav-item ${tab === item.id ? "is-active" : ""}`}
                onClick={() => setTab(item.id)}
                aria-current={tab === item.id ? "page" : undefined}
              >
                <span className="settings-nav-icon">{item.icon}</span>
                <span className="settings-nav-text">
                  <b>{t(item.labelKey)}</b>
                  <span>{t(item.hintKey)}</span>
                </span>
                <ChevronRight size={15} className="settings-nav-arrow" />
              </button>
            ))}
          </nav>
          <div className="settings-nav-footer">
            <div className="settings-nav-user">
              <Avatar
                name={workspace.profile.displayName}
                color={workspace.profile.avatarColor}
                emoji={workspace.profile.avatarEmoji}
                size={32}
                status={workspace.profile.status}
                showStatus
                ring="#14141c"
              />
              <div>
                <b>{workspace.profile.displayName}</b>
                <span>@{workspace.profile.username}</span>
              </div>
            </div>
            <span className="settings-nav-version">
              v{APP_VERSION} · {t("settings.localMode")}
            </span>
          </div>
        </aside>

        <section className="settings-content">
          <header className="settings-head">
            <div>
              <h2>{activeMeta ? t(activeMeta.labelKey) : ""}</h2>
              <p>{activeMeta ? t(activeMeta.hintKey) : ""}</p>
            </div>
            <button
              type="button"
              className="modal-close"
              onClick={onClose}
              aria-label={t("settings.close")}
              title={t("settings.closeTitle")}
            >
              <X size={19} />
            </button>
          </header>
          <div className="settings-scroll">
            {tab === "account" && <AccountTab workspace={workspace} onLogout={onLogout} />}
            {tab === "profile" && (
              <ProfileTab
                workspace={workspace}
                onWorkspaceChange={onWorkspaceChange}
                notify={notify}
              />
            )}
            {tab === "appearance" && (
              <AppearanceTab settings={workspace.settings} onChange={onSettingsChange} />
            )}
            {tab === "notifications" && (
              <NotificationsTab
                settings={workspace.settings}
                onChange={onSettingsChange}
                notify={notify}
              />
            )}
            {tab === "data" && (
              <DataTab onWorkspaceChange={onWorkspaceChange} notify={notify} />
            )}
            {tab === "about" && (
              <AboutTab
                settings={workspace.settings}
                onChange={onSettingsChange}
                notify={notify}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
