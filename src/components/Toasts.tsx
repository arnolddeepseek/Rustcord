import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import type { ToastKind } from "../types";

export interface ToastItem {
  id: string;
  message: string;
  kind: ToastKind;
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
  if (toasts.length === 0) return null;
  return (
    <div className="toast-viewport" role="region" aria-live="polite" aria-label="Уведомления">
      {toasts.map((toast) => {
        const Icon = ICONS[toast.kind];
        return (
          <div className={`toast toast-${toast.kind}`} key={toast.id} role="status">
            <span className="toast-icon">
              <Icon size={18} strokeWidth={2.2} />
            </span>
            <span className="toast-message">{toast.message}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => onDismiss(toast.id)}
              aria-label="Закрыть уведомление"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
