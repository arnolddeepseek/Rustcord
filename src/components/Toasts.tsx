import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useI18n } from "../lib/i18n";
import type { ToastKind } from "../types";

export interface ToastItem {
  id: string;
  message: string;
  kind: ToastKind;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastsProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

export function Toasts({ toasts, onDismiss }: ToastsProps) {
  const { t } = useI18n();
  if (toasts.length === 0) return null;
  return (
    <div className="toast-viewport" role="region" aria-live="polite" aria-label={t("toasts.aria")}>
      {toasts.map((toast) => {
        const Icon = ICONS[toast.kind];
        return (
          <div className={`toast toast-${toast.kind}`} key={toast.id} role="status">
            <span className="toast-icon">
              <Icon size={18} strokeWidth={2.2} />
            </span>
            <span className="toast-message">{toast.message}</span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  try {
                    toast.onAction?.();
                  } finally {
                    onDismiss(toast.id);
                  }
                }}
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              className="toast-close"
              onClick={() => onDismiss(toast.id)}
              aria-label={t("toasts.close")}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
