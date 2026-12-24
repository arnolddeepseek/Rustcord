import {
  AlertCircle,
  Bell,
  Check,
  ChevronRight,
  CircleUserRound,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  Info,
  Keyboard,
  Loader2,
  LogOut,
  Palette,
  Save,
  ShieldCheck,
  Sparkles,
  UserRound,
  Volume2,
  WifiOff,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { api, getErrorMessage } from "../lib/api";
import { playChime } from "../lib/sound";
import {
  ACCENTS,
  AVATAR_COLORS,
  AVATAR_EMOJIS,
  DENSITY_OPTIONS,
  FONT_OPTIONS,
  PROFILE_STATUSES,
} from "../lib/constants";
import { formatBytes, formatMemberSince } from "../lib/format";
import type {
  DevInfo,
  Notify,
  SettingsTab,
  UpdateProfileInput,
  UserSettings,
  UserStatus,
  Workspace,
} from "../types";
import { Avatar } from "./Avatar";

interface SettingsModalProps {
  workspace: Workspace;
  initialTab: SettingsTab;
  onClose: () => void;
  onWorkspaceChange: (workspace: Workspace) => void;
  onSettingsChange: (patch: Partial<UserSettings>) => void;
  onLogout: () => void;
  notify: Notify;
}

const TABS: { id: SettingsTab; label: string; icon: ReactNode; hint: string }[] = [
  { id: "account", label: "Мой аккаунт", icon: <CircleUserRound size={17} />, hint: "Безопасность и сессия" },
  { id: "profile", label: "Профиль", icon: <UserRound size={17} />, hint: "Имя, аватар, статус" },
  { id: "appearance", label: "Внешний вид", icon: <Palette size={17} />, hint: "Тема, плотность, шрифт" },
  { id: "notifications", label: "Уведомления", icon: <Bell size={17} />, hint: "Звуки и оповещения" },
  { id: "about", label: "О приложении", icon: <Info size={17} />, hint: "Версия и хранилище" },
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
      setError("Введите текущий пароль");
      return;
    }
    if (next.length < 6) {
      setError("Новый пароль должен содержать минимум 6 символов");
      return;
    }
    if (next !== confirm) {
      setError("Новые пароли не совпадают");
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
            <span className="chip-soft">Локальный аккаунт</span>
          </div>
          <span className="settings-account-handle">@{profile.username}</span>
          <div className="settings-account-meta">
            <span>
              <ShieldCheck size={14} /> Пароль хранится только в виде SHA-256 хеша
            </span>
            <span>
              <Database size={14} /> В Rustcord с {formatMemberSince(profile.createdAt)}
            </span>
          </div>
        </div>
      </div>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>Смена пароля</h4>
          <p>После смены пароля остальные данные и переписки останутся на месте.</p>
        </div>
        <form className="settings-form" onSubmit={submit} noValidate>
          <div className="field-group">
            <label className="field-label" htmlFor="pw-current">
              Текущий пароль
            </label>
            <div className="field-control">
              <input
                id="pw-current"
                className="text-input"
                type={show ? "text" : "password"}
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
                placeholder="Текущий пароль"
                autoComplete="current-password"
              />
              <button
                type="button"
                className="field-action"
                onClick={() => setShow((value) => !value)}
                aria-label={show ? "Скрыть пароли" : "Показать пароли"}
                tabIndex={-1}
              >
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          <div className="form-row">
            <div className="field-group">
              <label className="field-label" htmlFor="pw-next">
                Новый пароль
              </label>
              <div className="field-control">
                <input
                  id="pw-next"
                  className="text-input"
                  type={show ? "text" : "password"}
                  value={next}
                  onChange={(event) => setNext(event.target.value)}
                  placeholder="Минимум 6 символов"
                  autoComplete="new-password"
                />
              </div>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="pw-confirm">
                Повтори новый пароль
              </label>
              <div className="field-control">
                <input
                  id="pw-confirm"
                  className="text-input"
                  type={show ? "text" : "password"}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  placeholder="Ещё раз"
                  autoComplete="new-password"
                />
                {confirm.length > 0 && confirm === next && (
                  <span className="field-ok" aria-label="Пароли совпадают">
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
              <span>Пароль успешно изменён. Используйте его при следующем входе.</span>
            </div>
          )}

          <div className="settings-form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
              Обновить пароль
            </button>
          </div>
        </form>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>Сессия</h4>
          <p>
            Выйти из аккаунта на этом устройстве. Все контакты, сообщества и сообщения сохранятся —
            вы сможете вернуться, введя пароль.
          </p>
        </div>
        <button type="button" className="btn btn-danger-ghost" onClick={onLogout}>
          <LogOut size={16} />
          Выйти из аккаунта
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
      setError("Отображаемое имя должно содержать минимум 2 символа");
      return;
    }
    if (uname.length < 3) {
      setError("Имя пользователя должно содержать минимум 3 символа");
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
      notify("Профиль обновлён", "success");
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
        <div className="profile-preview-banner" style={{ "--banner-color": color } as CSSProperties} />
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
            <p>{customStatus.trim() || "Без личного статуса"}</p>
          </div>
          <span className="contact-preview-tag">Так видят другие</span>
        </div>
      </div>

      <form className="settings-form" onSubmit={submit} noValidate>
        <div className="form-row">
          <div className="field-group">
            <label className="field-label" htmlFor="profile-name">
              Отображаемое имя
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
              Имя пользователя
            </label>
            <div className="field-control">
              <span className="field-icon">@</span>
              <input
                id="profile-username"
                className="text-input"
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value.replace(/\s+/g, "").replace(/^@/, ""))}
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
            E-mail <span className="field-optional">необязательно</span>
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
          <span className="field-hint">Используется для входа в аккаунт вместо имени пользователя.</span>
        </div>

        <div className="form-row">
          <div className="field-group">
            <label className="field-label" htmlFor="profile-status-text">
              Личный статус
            </label>
            <div className="field-control">
              <input
                id="profile-status-text"
                className="text-input"
                type="text"
                value={customStatus}
                onChange={(event) => setCustomStatus(event.target.value)}
                placeholder="Например, «Пишу код на Rust»"
                maxLength={80}
                autoComplete="off"
              />
            </div>
          </div>
          <div className="field-group">
            <span className="field-label">Статус присутствия</span>
            <div className="status-pick-row">
              {PROFILE_STATUSES.map((meta) => (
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
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="profile-bio">
            О себе <span className="field-optional">до 190 символов</span>
          </label>
          <textarea
            id="profile-bio"
            className="text-area"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="Расскажи о себе — это увидят участники сообществ и контакты."
            rows={3}
            maxLength={190}
          />
        </div>

        <div className="field-group">
          <span className="field-label">Аватар</span>
          <div className="avatar-picker-row">
            <div className="emoji-grid">
              <button
                type="button"
                className={`emoji-tile emoji-tile-none ${emoji === "" ? "is-active" : ""}`}
                onClick={() => setEmoji("")}
                title="Без эмодзи — инициалы"
              >
                Аб
              </button>
              {AVATAR_EMOJIS.map((item) => (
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
          </div>
          <div className="color-swatches color-swatches-wide">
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

        {error && (
          <div className="form-banner form-banner-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <div className="settings-form-actions">
          <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>
            {busy ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
            Сохранить изменения
          </button>
          {dirty && !busy && <span className="settings-dirty-hint">Есть несохранённые изменения</span>}
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Внешний вид
// ---------------------------------------------------------------------------

function AppearanceTab({
  settings,
  onChange,
}: {
  settings: UserSettings;
  onChange: (patch: Partial<UserSettings>) => void;
}) {
  return (
    <div className="settings-pane">
      <section className="settings-section">
        <div className="settings-section-head">
          <h4>Акцентная тема</h4>
          <p>Цвет кнопок, активных элементов и выделений. Применяется сразу.</p>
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
                style={{ "--accent-preview": accent.color, "--accent-preview-rgb": accent.rgb } as CSSProperties}
              >
                <span className="accent-preview">
                  <span className="accent-preview-bar" />
                  <span className="accent-preview-bubble accent-preview-bubble-one" />
                  <span className="accent-preview-bubble accent-preview-bubble-two" />
                </span>
                <span className="accent-card-text">
                  <b>{accent.label}</b>
                  <span>{accent.hint}</span>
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
          <h4>Плотность интерфейса</h4>
          <p>Сколько сообщений помещается на экране и насколько просторным ощущается чат.</p>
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
                  <b>{option.label}</b>
                  <span>{option.hint}</span>
                </span>
                {active && <Check size={16} />}
              </button>
            );
          })}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>Размер текста</h4>
          <p>Масштаб основного текста переписок и подписей.</p>
        </div>
        <div className="segmented">
          {FONT_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`segmented-item ${settings.fontScale === option.id ? "is-active" : ""}`}
              onClick={() => onChange({ fontScale: option.id })}
            >
              <b>{option.label}</b>
              <span>{option.hint}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>Интерфейс</h4>
        </div>
        <div className="toggle-list">
          <Toggle
            checked={settings.showMemberList}
            onChange={(value) => onChange({ showMemberList: value })}
            label="Список участников в сообществах"
            description="Показывать правую панель с участниками и их ролями в каналах."
          />
          <Toggle
            checked={settings.reduceMotion}
            onChange={(value) => onChange({ reduceMotion: value })}
            label="Меньше анимаций"
            description="Отключает плавные переходы и эффекты — интерфейс реагирует мгновенно."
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
  return (
    <div className="settings-pane">
      <section className="settings-section">
        <div className="settings-section-head">
          <h4>Звуки и оповещения</h4>
          <p>Rustcord работает офлайн, поэтому уведомления формируются локально на этом устройстве.</p>
        </div>
        <div className="toggle-list">
          <Toggle
            icon={<Volume2 size={17} />}
            checked={settings.messageSounds}
            onChange={(value) => onChange({ messageSounds: value })}
            label="Звук новых сообщений"
            description="Короткий мягкий сигнал при входящем сообщении в открытом чате."
          />
          <Toggle
            icon={<Bell size={17} />}
            checked={settings.desktopNotifications}
            onChange={(value) => onChange({ desktopNotifications: value })}
            label="Системные уведомления"
            description="Показывать уведомление, когда приходит сообщение в неактивный чат."
          />
          <Toggle
            icon={<Sparkles size={17} />}
            checked={settings.mentionOnly}
            onChange={(value) => onChange({ mentionOnly: value })}
            label="Только упоминания"
            description="Оповещать лишь тогда, когда сообщение содержит @упоминание или ответ."
          />
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>Проверка звука</h4>
          <p>Убедитесь, что звук воспроизводится на этом устройстве.</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            if (!settings.messageSounds) {
              notify("Сначала включите звук новых сообщений", "info");
              return;
            }
            playChime();
            notify("Проигран тестовый сигнал", "success");
          }}
        >
          <Volume2 size={16} />
          Воспроизвести сигнал
        </button>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// О приложении
// ---------------------------------------------------------------------------

function AboutTab() {
  const [info, setInfo] = useState<DevInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="settings-pane">
      <div className="about-hero">
        <div className="about-hero-glow" />
        <img src="/rustcord-logo.svg" alt="" className="about-hero-logo" width={64} height={64} />
        <div className="about-hero-text">
          <h3>
            Rustcord <span className="chip-beta">Beta</span>
          </h3>
          <p>
            Быстрый офлайн-мессенджер и пространство для сообществ. Ядро написано на Rust,
            интерфейс — на React и TypeScript, окно — на Tauri 2.
          </p>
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
          <span className="about-stat-label">Версия</span>
          <b>{info ? `v${info.appVersion}` : "v0.1.0"}</b>
        </div>
        <div className="about-stat">
          <span className="about-stat-icon">
            <HardDrive size={17} />
          </span>
          <span className="about-stat-label">Платформа</span>
          <b>{info ? `${info.platform} · ${info.arch}` : "—"}</b>
        </div>
        <div className="about-stat">
          <span className="about-stat-icon">
            <Database size={17} />
          </span>
          <span className="about-stat-label">Хранилище</span>
          <b>{info ? formatBytes(info.storageBytes) : "—"}</b>
        </div>
        <div className="about-stat">
          <span className="about-stat-icon">
            <WifiOff size={17} />
          </span>
          <span className="about-stat-label">Сеть</span>
          <b>Не требуется</b>
        </div>
      </div>

      {info && (
        <section className="settings-section">
          <div className="settings-section-head">
            <h4>Расположение данных</h4>
            <p>Все аккаунты, переписки и настройки хранятся в одном локальном файле.</p>
          </div>
          <div className="path-box">
            <Database size={15} />
            <code>{info.dataPath}</code>
          </div>
        </section>
      )}

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>Горячие клавиши</h4>
        </div>
        <div className="shortcut-list">
          <div className="shortcut-row">
            <span>Открыть панель разработчика</span>
            <span className="shortcut-keys">
              <kbd>Ctrl</kbd>
              <kbd>Shift</kbd>
              <kbd>D</kbd>
            </span>
          </div>
          <div className="shortcut-row">
            <span>Открыть настройки</span>
            <span className="shortcut-keys">
              <kbd>Ctrl</kbd>
              <kbd>,</kbd>
            </span>
          </div>
          <div className="shortcut-row">
            <span>Отправить сообщение</span>
            <span className="shortcut-keys">
              <kbd>Enter</kbd>
            </span>
          </div>
          <div className="shortcut-row">
            <span>Перенос строки в сообщении</span>
            <span className="shortcut-keys">
              <kbd>Shift</kbd>
              <kbd>Enter</kbd>
            </span>
          </div>
          <div className="shortcut-row">
            <span>Закрыть окно или диалог</span>
            <span className="shortcut-keys">
              <kbd>Esc</kbd>
            </span>
          </div>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <h4>Технологии</h4>
        </div>
        <div className="tech-chips">
          {["Rust", "Tauri 2", "React 19", "TypeScript", "Vite", "SHA-256", "JSON-хранилище"].map((tech) => (
            <span className="tech-chip" key={tech}>
              {tech}
            </span>
          ))}
        </div>
        <p className="about-legal">
          Rustcord Beta · Локальный режим · Данные не отправляются в сеть и не покидают устройство.
        </p>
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
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [onClose]);

  const activeMeta = TABS.find((item) => item.id === tab);

  return (
    <div
      className="modal-backdrop settings-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="settings-modal" role="dialog" aria-modal="true" aria-label="Настройки Rustcord">
        <aside className="settings-nav">
          <div className="settings-nav-brand">
            <img src="/rustcord-logo.svg" alt="" width={30} height={30} />
            <div>
              <b>Настройки</b>
              <span>Rustcord Beta</span>
            </div>
          </div>
          <nav className="settings-nav-list" aria-label="Разделы настроек">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`settings-nav-item ${tab === item.id ? "is-active" : ""}`}
                onClick={() => setTab(item.id)}
                aria-current={tab === item.id ? "page" : undefined}
              >
                <span className="settings-nav-icon">{item.icon}</span>
                <span className="settings-nav-text">
                  <b>{item.label}</b>
                  <span>{item.hint}</span>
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
            <span className="settings-nav-version">v0.1.0 · локальный режим</span>
          </div>
        </aside>

        <section className="settings-content">
          <header className="settings-head">
            <div>
              <h2>{activeMeta?.label}</h2>
              <p>{activeMeta?.hint}</p>
            </div>
            <button type="button" className="modal-close" onClick={onClose} aria-label="Закрыть настройки" title="Закрыть (Esc)">
              <X size={19} />
            </button>
          </header>
          <div className="settings-scroll">
            {tab === "account" && <AccountTab workspace={workspace} onLogout={onLogout} />}
            {tab === "profile" && (
              <ProfileTab workspace={workspace} onWorkspaceChange={onWorkspaceChange} notify={notify} />
            )}
            {tab === "appearance" && (
              <AppearanceTab settings={workspace.settings} onChange={onSettingsChange} />
            )}
            {tab === "notifications" && (
              <NotificationsTab settings={workspace.settings} onChange={onSettingsChange} notify={notify} />
            )}
            {tab === "about" && <AboutTab />}
          </div>
        </section>
      </div>
    </div>
  );
}
