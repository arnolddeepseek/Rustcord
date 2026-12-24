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
import type { Workspace } from "../types";
import { LogoMark } from "./Logo";

interface AuthScreenProps {
  onAuthenticated: (workspace: Workspace) => void;
  bootError?: string | null;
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

export function AuthScreen({ onAuthenticated, bootError }: AuthScreenProps) {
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
  }, [mode]);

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
        setError("Введите имя пользователя или e-mail");
        return;
      }
      if (!loginPassword) {
        setError("Введите пароль");
        return;
      }
    } else {
      if (regName.trim().length < 2) {
        setError("Отображаемое имя должно содержать минимум 2 символа");
        return;
      }
      const username = regUsername.trim().replace(/^@/, "").toLowerCase();
      if (username.length < 3) {
        setError("Имя пользователя должно содержать минимум 3 символа");
        return;
      }
      if (regPassword.length < 6) {
        setError("Пароль должен содержать минимум 6 символов");
        return;
      }
      if (regPassword !== regConfirm) {
        setError("Пароли не совпадают");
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
      <section className="auth-showcase" aria-label="О Rustcord">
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
            <span className="auth-brand-tag">Быстрый. Локальный. На Rust.</span>
          </div>
        </div>

        <div className="auth-hero">
          <div className="auth-eyebrow">
            <span className="eyebrow-pulse" />
            Beta 0.1.0 уже доступна
          </div>
          <h1 className="auth-title">
            Твоё сообщество.
            <br />
            <span className="auth-title-accent">Без лишнего шума.</span>
          </h1>
          <p className="auth-lead">
            Мессенджер и пространство для сообществ, которые открываются мгновенно и работают
            офлайн. Ядро — на Rust, данные — только у тебя.
          </p>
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
                локально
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
                  <span>общий</span>
                  <em>6 участников</em>
                </div>
                <div className="preview-msg">
                  <span className="preview-avatar preview-avatar-pink">🌸</span>
                  <div>
                    <div className="preview-msg-meta">
                      <b>Марина</b>
                      <span>10:14</span>
                    </div>
                    <p>Бету уже можно тестировать? 🔥</p>
                  </div>
                </div>
                <div className="preview-msg">
                  <span className="preview-avatar preview-avatar-orange">🦀</span>
                  <div>
                    <div className="preview-msg-meta">
                      <b>Ты</b>
                      <span className="preview-role">Основатель</span>
                      <span>10:16</span>
                    </div>
                    <p>Да! Ядро на Rust — интерфейс просто летает ⚡</p>
                  </div>
                </div>
                <div className="preview-msg">
                  <span className="preview-avatar preview-avatar-amber">🤖</span>
                  <div>
                    <div className="preview-msg-meta">
                      <b>Rustcord</b>
                      <span className="preview-role">Бот</span>
                      <span>10:17</span>
                    </div>
                    <p>
                      DevTools открывается по <code>Ctrl + Shift + D</code>
                    </p>
                  </div>
                </div>
                <div className="preview-composer">
                  <span>Написать в #общий…</span>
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
              <b>0.4 с</b>
              <span>холодный старт</span>
            </div>
          </div>
          <div className="preview-float preview-float-local">
            <span className="preview-float-icon preview-float-icon-green">
              <ShieldCheck size={15} />
            </span>
            <div>
              <b>Приватно</b>
              <span>данные не покидают устройство</span>
            </div>
          </div>
        </div>

        <div className="auth-features">
          <div className="auth-feature">
            <span className="auth-feature-icon">
              <Zap size={17} />
            </span>
            <div>
              <b>Мгновенный старт</b>
              <span>Ядро на Rust и Tauri 2</span>
            </div>
          </div>
          <div className="auth-feature">
            <span className="auth-feature-icon">
              <HardDrive size={17} />
            </span>
            <div>
              <b>Полностью офлайн</b>
              <span>Аккаунт и история — на устройстве</span>
            </div>
          </div>
          <div className="auth-feature">
            <span className="auth-feature-icon">
              <WifiOff size={17} />
            </span>
            <div>
              <b>Ноль сети</b>
              <span>Никаких внешних запросов</span>
            </div>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-panel-top">
            <span className="auth-kicker">
              <span className="auth-kicker-dot" />
              Локальный аккаунт
            </span>
            <span className="auth-version">v0.1.0 · Beta</span>
          </div>

          <h2 className="auth-heading">
            {mode === "login" ? "С возвращением" : "Создай свой Rustcord"}
          </h2>
          <p className="auth-subheading">
            {mode === "login"
              ? "Войди, чтобы продолжить общение с командой и сообществами."
              : "Аккаунт создаётся за пару секунд и сразу получает готовое пространство."}
          </p>

          <div className="auth-tabs" role="tablist" aria-label="Вход или регистрация" data-mode={mode}>
            <span className="auth-tabs-thumb" aria-hidden="true" />
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-tab ${mode === "login" ? "is-active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Вход
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-tab ${mode === "register" ? "is-active" : ""}`}
              onClick={() => switchMode("register")}
            >
              Регистрация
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
                <Field id="login-identifier" label="Имя пользователя или e-mail" icon={<AtSign size={17} />}>
                  <input
                    id="login-identifier"
                    className="text-input"
                    type="text"
                    value={loginIdentifier}
                    onChange={(event) => setLoginIdentifier(event.target.value)}
                    placeholder="demo или demo@rustcord.local"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    autoFocus
                  />
                </Field>
                <Field id="login-password" label="Пароль" icon={<Lock size={17} />}>
                  <input
                    id="login-password"
                    className="text-input"
                    type={showLoginPassword ? "text" : "password"}
                    value={loginPassword}
                    onChange={(event) => setLoginPassword(event.target.value)}
                    placeholder="Введи пароль"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="field-action"
                    onClick={() => setShowLoginPassword((value) => !value)}
                    aria-label={showLoginPassword ? "Скрыть пароль" : "Показать пароль"}
                    tabIndex={-1}
                  >
                    {showLoginPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </Field>
              </>
            ) : (
              <>
                <div className="auth-field-row">
                  <Field id="reg-name" label="Отображаемое имя" icon={<UserRound size={17} />}>
                    <input
                      id="reg-name"
                      className="text-input"
                      type="text"
                      value={regName}
                      onChange={(event) => setRegName(event.target.value)}
                      placeholder="Например, Алекс"
                      autoComplete="name"
                      maxLength={32}
                      autoFocus
                    />
                  </Field>
                  <Field id="reg-username" label="Имя пользователя" icon={<AtSign size={17} />}>
                    <input
                      id="reg-username"
                      className="text-input"
                      type="text"
                      value={regUsername}
                      onChange={(event) => setRegUsername(event.target.value.replace(/\s+/g, ""))}
                      placeholder="alex"
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      maxLength={20}
                    />
                  </Field>
                </div>
                <Field
                  id="reg-password"
                  label="Пароль"
                  icon={<Lock size={17} />}
                  hint="Минимум 6 символов. Пароль хранится в виде хеша только на этом устройстве."
                >
                  <input
                    id="reg-password"
                    className="text-input"
                    type={showRegPassword ? "text" : "password"}
                    value={regPassword}
                    onChange={(event) => setRegPassword(event.target.value)}
                    placeholder="Придумай пароль"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="field-action"
                    onClick={() => setShowRegPassword((value) => !value)}
                    aria-label={showRegPassword ? "Скрыть пароль" : "Показать пароль"}
                    tabIndex={-1}
                  >
                    {showRegPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </Field>
                <Field id="reg-confirm" label="Повтори пароль" icon={<Lock size={17} />}>
                  <input
                    id="reg-confirm"
                    className="text-input"
                    type={showRegPassword ? "text" : "password"}
                    value={regConfirm}
                    onChange={(event) => setRegConfirm(event.target.value)}
                    placeholder="Ещё раз"
                    autoComplete="new-password"
                  />
                  {regConfirm.length > 0 && regConfirm === regPassword && (
                    <span className="field-ok" aria-label="Пароли совпадают">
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
                  <span>{mode === "login" ? "Войти в аккаунт" : "Создать аккаунт"}</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="auth-divider">
            <span>или</span>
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
                <span>Войти в демо-режим</span>
                <ArrowRight size={16} className="btn-demo-arrow" />
              </>
            )}
          </button>
          <div className="auth-demo-hint">
            Готовый аккаунт для быстрого старта: <code>demo</code> / <code>rustcord</code>
          </div>

          <div className="auth-legal">
            <ShieldCheck size={15} />
            <span>Rustcord Beta · Данные хранятся только на этом устройстве</span>
          </div>
        </div>
      </section>
    </div>
  );
}
