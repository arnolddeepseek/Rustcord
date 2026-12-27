import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowRight,
  AtSign,
  Check,
  Eye,
  EyeOff,
  HardDrive,
  Hash,
  Loader2,
  Lock,
  ShieldCheck,
  UserRound,
  WifiOff,
  Zap,
} from "lucide-react";
import { api, getErrorMessage } from "../lib/api";
import { APP_VERSION } from "../lib/constants";
import { useI18n } from "../lib/i18n";
import type { AppLanguage, Workspace } from "../types";
import { LogoMark } from "./Logo";

interface AuthScreenProps {
  onAuthenticated: (workspace: Workspace) => void;
  bootError?: string | null;
  language: AppLanguage;
  onLanguageChange: (language: AppLanguage) => void;
}

type Mode = "login" | "register";

function Field({
  id,
  label,
  icon,
  children,
  hint,
}: {
  id: string;
  label: string;
  icon: ReactNode;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="field-group">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="field-control">
        <span className="field-icon">{icon}</span>
        {children}
      </div>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

export function AuthScreen({
  onAuthenticated,
  bootError,
  language,
  onLanguageChange,
}: AuthScreenProps) {
  const { t, lang } = useI18n();
  const [mode, setMode] = useState<Mode>("login");
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [regName, setRegName] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"form" | "demo" | null>(null);

  useEffect(() => {
    setError(null);
  }, [mode, language]);

  const switchMode = (next: Mode) => {
    if (busy) return;
    setMode(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);

    if (mode === "login") {
      if (!loginIdentifier.trim()) {
        setError(t("auth.errIdentifier"));
        return;
      }
      if (!loginPassword) {
        setError(t("auth.errPasswordRequired"));
        return;
      }
    } else {
      if (regName.trim().length < 2) {
        setError(t("auth.errName"));
        return;
      }
      const username = regUsername.trim().replace(/^@/, "").toLowerCase();
      if (username.length < 3) {
        setError(t("auth.errUsername"));
        return;
      }
      if (regPassword.length < 6) {
        setError(t("auth.errPassword"));
        return;
      }
      if (regPassword !== regConfirm) {
        setError(t("auth.errPasswordMatch"));
        return;
      }
    }

    setBusy("form");
    try {
      const workspace =
        mode === "login"
          ? await api.login({ identifier: loginIdentifier.trim(), password: loginPassword })
          : await api.register({
              username: regUsername.trim().replace(/^@/, ""),
              displayName: regName.trim(),
              password: regPassword,
              language: lang,
            });
      onAuthenticated(workspace);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const enterDemo = async () => {
    if (busy) return;
    setError(null);
    setBusy("demo");
    try {
      const workspace = await api.demoLogin();
      onAuthenticated(workspace);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="auth">
      <section className="auth-showcase" aria-label={t("auth.showcaseAria")}>
        <div className="auth-orb auth-orb-one" />
        <div className="auth-orb auth-orb-two" />
        <div className="auth-grid" />

        <div className="auth-brand">
          <LogoMark size={42} />
          <div>
            <div className="auth-brand-line">
              <span className="auth-brand-name">Rustcord</span>
              <span className="chip-beta">Beta</span>
            </div>
            <span className="auth-brand-tag">{t("auth.tagline")}</span>
          </div>
        </div>

        <div className="auth-hero">
          <div className="auth-eyebrow">
            <span className="eyebrow-pulse" />
            {t("auth.eyebrow")}
          </div>
          <h1 className="auth-title">
            {t("auth.titleA")}
            <br />
            <span className="auth-title-accent">{t("auth.titleB")}</span>
          </h1>
          <p className="auth-lead">{t("auth.lead")}</p>
        </div>

        <div className="auth-preview" aria-hidden="true">
          <div className="preview-window">
            <div className="preview-topbar">
              <div className="preview-dots">
                <span />
                <span />
                <span />
              </div>
              <div className="preview-title">Rustcord HQ</div>
              <div className="preview-live">
                <span />
                {t("auth.previewLocal")}
              </div>
            </div>
            <div className="preview-body">
              <div className="preview-rail">
                <span className="preview-rail-item preview-rail-home">
                  <LogoMark size={26} />
                </span>
                <span className="preview-rail-item preview-rail-orange">🦀</span>
                <span className="preview-rail-item preview-rail-blue">⚙️</span>
                <span className="preview-rail-item preview-rail-violet">🎨</span>
              </div>
              <div className="preview-chat">
                <div className="preview-chat-head">
                  <Hash size={13} />
                  <span>{t("auth.previewChannel")}</span>
                  <em>{t("auth.previewMembers")}</em>
                </div>
                <div className="preview-msg">
                  <span className="preview-avatar preview-avatar-pink">🌸</span>
                  <div>
                    <div className="preview-msg-meta">
                      <b>Марина</b>
                      <span>10:14</span>
                    </div>
                    <p>{t("auth.previewMsg1")}</p>
                  </div>
                </div>
                <div className="preview-msg">
                  <span className="preview-avatar preview-avatar-orange">🦀</span>
                  <div>
                    <div className="preview-msg-meta">
                      <b>{t("common.you")}</b>
                      <span className="preview-role">{t("role.owner")}</span>
                      <span>10:16</span>
                    </div>
                    <p>{t("auth.previewMsg2")}</p>
                  </div>
                </div>
                <div className="preview-msg">
                  <span className="preview-avatar preview-avatar-amber">🤖</span>
                  <div>
                    <div className="preview-msg-meta">
                      <b>Rustcord</b>
                      <span className="preview-role">{t("role.bot")}</span>
                      <span>10:17</span>
                    </div>
                    <p>
                      {t("auth.previewMsg3")} <code>Ctrl + Shift + D</code>
                    </p>
                  </div>
                </div>
                <div className="preview-composer">
                  <span>{t("auth.previewComposer")}</span>
                  <i>
                    <ArrowRight size={12} />
                  </i>
                </div>
              </div>
            </div>
          </div>
          <div className="preview-float preview-float-speed">
            <span className="preview-float-icon">
              <Zap size={15} />
            </span>
            <div>
              <b>{t("auth.previewSpeed")}</b>
              <span>{t("auth.previewSpeedHint")}</span>
            </div>
          </div>
          <div className="preview-float preview-float-local">
            <span className="preview-float-icon preview-float-icon-green">
              <ShieldCheck size={15} />
            </span>
            <div>
              <b>{t("auth.previewPrivate")}</b>
              <span>{t("auth.previewPrivateHint")}</span>
            </div>
          </div>
        </div>

        <div className="auth-features">
          <div className="auth-feature">
            <span className="auth-feature-icon">
              <Zap size={17} />
            </span>
            <div>
              <b>{t("auth.featureFast")}</b>
              <span>{t("auth.featureFastHint")}</span>
            </div>
          </div>
          <div className="auth-feature">
            <span className="auth-feature-icon">
              <HardDrive size={17} />
            </span>
            <div>
              <b>{t("auth.featureOffline")}</b>
              <span>{t("auth.featureOfflineHint")}</span>
            </div>
          </div>
          <div className="auth-feature">
            <span className="auth-feature-icon">
              <WifiOff size={17} />
            </span>
            <div>
              <b>{t("auth.featureNoNet")}</b>
              <span>{t("auth.featureNoNetHint")}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-panel-top">
            <span className="auth-kicker">
              <span className="auth-kicker-dot" />
              {t("auth.localAccount")}
            </span>
            <div className="auth-top-actions">
              <div
                className="auth-lang-switch"
                role="group"
                aria-label={t("auth.language")}
              >
                <button
                  type="button"
                  className={`auth-lang-btn ${language === "ru" ? "is-active" : ""}`}
                  onClick={() => onLanguageChange("ru")}
                  aria-pressed={language === "ru"}
                  title={t("auth.langRu")}
                >
                  RU
                </button>
                <button
                  type="button"
                  className={`auth-lang-btn ${language === "en" ? "is-active" : ""}`}
                  onClick={() => onLanguageChange("en")}
                  aria-pressed={language === "en"}
                  title={t("auth.langEn")}
                >
                  EN
                </button>
              </div>
              <span className="auth-version">v{APP_VERSION} · Beta</span>
            </div>
          </div>

          <h2 className="auth-heading">
            {mode === "login" ? t("auth.welcomeBack") : t("auth.createTitle")}
          </h2>
          <p className="auth-subheading">
            {mode === "login" ? t("auth.subLogin") : t("auth.subRegister")}
          </p>

          <div
            className="auth-tabs"
            role="tablist"
            aria-label={t("auth.tabsAria")}
            data-mode={mode}
          >
            <span className="auth-tabs-thumb" aria-hidden="true" />
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-tab ${mode === "login" ? "is-active" : ""}`}
              onClick={() => switchMode("login")}
            >
              {t("auth.login")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-tab ${mode === "register" ? "is-active" : ""}`}
              onClick={() => switchMode("register")}
            >
              {t("auth.register")}
            </button>
          </div>

          {bootError && (
            <div className="auth-banner auth-banner-warn" role="alert">
              <AlertCircle size={17} />
              <span>{bootError}</span>
            </div>
          )}

          <form className="auth-form" onSubmit={submit} noValidate>
            {mode === "login" ? (
              <>
                <Field
                  id="login-identifier"
                  label={t("auth.identifier")}
                  icon={<AtSign size={17} />}
                >
                  <input
                    id="login-identifier"
                    className="text-input"
                    type="text"
                    value={loginIdentifier}
                    onChange={(event) => setLoginIdentifier(event.target.value)}
                    placeholder={t("auth.identifierPlaceholder")}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    autoFocus
                  />
                </Field>
                <Field id="login-password" label={t("auth.password")} icon={<Lock size={17} />}>
                  <input
                    id="login-password"
                    className="text-input"
                    type={showLoginPassword ? "text" : "password"}
                    value={loginPassword}
                    onChange={(event) => setLoginPassword(event.target.value)}
                    placeholder={t("auth.passwordPlaceholder")}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="field-action"
                    onClick={() => setShowLoginPassword((value) => !value)}
                    aria-label={
                      showLoginPassword ? t("auth.hidePassword") : t("auth.showPassword")
                    }
                    tabIndex={-1}
                  >
                    {showLoginPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </Field>
              </>
            ) : (
              <>
                <div className="auth-field-row">
                  <Field
                    id="reg-name"
                    label={t("auth.displayName")}
                    icon={<UserRound size={17} />}
                  >
                    <input
                      id="reg-name"
                      className="text-input"
                      type="text"
                      value={regName}
                      onChange={(event) => setRegName(event.target.value)}
                      placeholder={t("auth.namePlaceholder")}
                      autoComplete="name"
                      maxLength={32}
                      autoFocus
                    />
                  </Field>
                  <Field
                    id="reg-username"
                    label={t("auth.username")}
                    icon={<AtSign size={17} />}
                  >
                    <input
                      id="reg-username"
                      className="text-input"
                      type="text"
                      value={regUsername}
                      onChange={(event) =>
                        setRegUsername(event.target.value.replace(/\s+/g, ""))
                      }
                      placeholder={t("auth.usernamePlaceholder")}
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      maxLength={20}
                    />
                  </Field>
                </div>
                <Field
                  id="reg-password"
                  label={t("auth.password")}
                  icon={<Lock size={17} />}
                  hint={t("auth.passwordHint")}
                >
                  <input
                    id="reg-password"
                    className="text-input"
                    type={showRegPassword ? "text" : "password"}
                    value={regPassword}
                    onChange={(event) => setRegPassword(event.target.value)}
                    placeholder={t("auth.createPassword")}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="field-action"
                    onClick={() => setShowRegPassword((value) => !value)}
                    aria-label={
                      showRegPassword ? t("auth.hidePassword") : t("auth.showPassword")
                    }
                    tabIndex={-1}
                  >
                    {showRegPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </Field>
                <Field
                  id="reg-confirm"
                  label={t("auth.confirmPassword")}
                  icon={<Lock size={17} />}
                >
                  <input
                    id="reg-confirm"
                    className="text-input"
                    type={showRegPassword ? "text" : "password"}
                    value={regConfirm}
                    onChange={(event) => setRegConfirm(event.target.value)}
                    placeholder={t("auth.repeatPlaceholder")}
                    autoComplete="new-password"
                  />
                  {regConfirm.length > 0 && regConfirm === regPassword && (
                    <span className="field-ok" aria-label={t("auth.passwordsMatch")}>
                      <Check size={16} />
                    </span>
                  )}
                </Field>
              </>
            )}

            {error && (
              <div className="auth-banner auth-banner-error" role="alert">
                <AlertCircle size={17} />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-auth" disabled={busy !== null}>
              {busy === "form" ? (
                <Loader2 size={18} className="spin" />
              ) : (
                <>
                  <span>
                    {mode === "login" ? t("auth.loginButton") : t("auth.registerButton")}
                  </span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="auth-divider">
            <span>{t("auth.or")}</span>
          </div>

          <button
            type="button"
            className="btn btn-demo"
            onClick={() => void enterDemo()}
            disabled={busy !== null}
          >
            {busy === "demo" ? (
              <Loader2 size={18} className="spin" />
            ) : (
              <>
                <LogoMark size={22} />
                <span>{t("auth.demoButton")}</span>
                <ArrowRight size={16} className="btn-demo-arrow" />
              </>
            )}
          </button>
          <div className="auth-demo-hint">
            {t("auth.demoHint")} <code>demo</code> / <code>rustcord</code>
          </div>

          <div className="auth-legal">
            <ShieldCheck size={15} />
            <span>{t("auth.legal")}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
