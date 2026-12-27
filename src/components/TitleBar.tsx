import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, WifiOff, X } from "lucide-react";
import { isTauri } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { LogoMark } from "./Logo";

interface TitleBarProps {
  context?: string;
}

async function withWindow(action: (win: ReturnType<typeof getCurrentWindow>) => Promise<void>) {
  if (!isTauri()) return;
  try {
    await action(getCurrentWindow());
  } catch {
    // Управление окном недоступно вне Tauri — молча игнорируем.
  }
}

export function TitleBar({ context }: TitleBarProps) {
  const { t } = useI18n();
  const handleDoubleClick = () => {
    void withWindow((win) => win.toggleMaximize());
  };

  return (
    <header className="titlebar" data-tauri-drag-region onDoubleClick={handleDoubleClick}>
      <div className="titlebar-brand" data-tauri-drag-region>
        <LogoMark size={19} />
        <span className="titlebar-name" data-tauri-drag-region>
          Rustcord
        </span>
        <span className="titlebar-beta" data-tauri-drag-region>
          beta
        </span>
      </div>
      {context && (
        <div className="titlebar-context" data-tauri-drag-region>
          <span className="titlebar-context-sep">/</span>
          <span data-tauri-drag-region>{context}</span>
        </div>
      )}
      <div className="titlebar-spacer" data-tauri-drag-region />
      <div
        className="titlebar-mode"
        data-tauri-drag-region
        title={t("title.offlineHint")}
      >
        <span className="titlebar-mode-dot" />
        <WifiOff size={12} />
        <span data-tauri-drag-region>{t("title.localMode")}</span>
      </div>
      <div className="window-controls">
        <button
          type="button"
          className="window-btn"
          aria-label={t("title.minimize")}
          title={t("title.minimize")}
          onClick={() => void withWindow((win) => win.minimize())}
        >
          <Minus size={15} />
        </button>
        <button
          type="button"
          className="window-btn"
          aria-label={t("title.maximize")}
          title={t("title.maximize")}
          onClick={() => void withWindow((win) => win.toggleMaximize())}
        >
          <Square size={11.5} />
        </button>
        <button
          type="button"
          className="window-btn window-btn-close"
          aria-label={t("title.close")}
          title={t("title.closeToTray")}
          onClick={() => void withWindow((win) => win.close())}
        >
          <X size={16} />
        </button>
      </div>
    </header>
  );
}
