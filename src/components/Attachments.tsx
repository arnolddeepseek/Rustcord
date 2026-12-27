import { Download, FileText, ImageOff, Loader2, Paperclip, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api, getErrorMessage } from "../lib/api";
import { formatBytes } from "../lib/format";
import { useI18n } from "../lib/i18n";
import type { Attachment, Notify } from "../types";

const urlCache = new Map<string, string>();
const pendingCache = new Map<string, Promise<string>>();

export function clearAttachmentCache(): void {
  urlCache.clear();
  pendingCache.clear();
}

function loadAttachmentUrl(attachmentId: string): Promise<string> {
  const cached = urlCache.get(attachmentId);
  if (cached) return Promise.resolve(cached);
  const pending = pendingCache.get(attachmentId);
  if (pending) return pending;
  const request = api
    .attachmentDataUrl(attachmentId)
    .then((url) => {
      urlCache.set(attachmentId, url);
      pendingCache.delete(attachmentId);
      return url;
    })
    .catch((error) => {
      pendingCache.delete(attachmentId);
      throw error;
    });
  pendingCache.set(attachmentId, request);
  return request;
}

export function useAttachmentUrl(attachmentId: string): {
  url: string | null;
  loading: boolean;
  error: boolean;
} {
  const [state, setState] = useState<{ url: string | null; loading: boolean; error: boolean }>(
    () => {
      const cached = urlCache.get(attachmentId);
      return cached
        ? { url: cached, loading: false, error: false }
        : { url: null, loading: true, error: false };
    },
  );

  useEffect(() => {
    let cancelled = false;
    const cached = urlCache.get(attachmentId);
    if (cached) {
      setState({ url: cached, loading: false, error: false });
      return;
    }
    setState({ url: null, loading: true, error: false });
    loadAttachmentUrl(attachmentId)
      .then((url) => {
        if (!cancelled) setState({ url, loading: false, error: false });
      })
      .catch(() => {
        if (!cancelled) setState({ url: null, loading: false, error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [attachmentId]);

  return state;
}

/** Кнопка скачивания вложения (сохраняет файл через бэкенд). */
export function AttachmentDownloadButton({
  attachment,
  notify,
  className = "",
  showLabel = false,
}: {
  attachment: Attachment;
  notify: Notify;
  className?: string;
  showLabel?: boolean;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const handleDownload = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const path = await api.saveAttachment(attachment.id);
      notify(t("chat.attachmentSaved", { path }), "success");
    } catch (error) {
      const message = getErrorMessage(error);
      notify(message || t("chat.attachmentSaveError"), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={`attachment-download ${className}`}
      onClick={(event) => {
        event.stopPropagation();
        void handleDownload();
      }}
      disabled={busy}
      title={busy ? t("chat.attachmentDownloading") : t("chat.attachmentDownload")}
      aria-label={busy ? t("chat.attachmentDownloading") : t("chat.attachmentDownload")}
    >
      {busy ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
      {showLabel && (
        <span>
          {busy ? t("chat.attachmentDownloading") : t("chat.attachmentDownload")}
        </span>
      )}
    </button>
  );
}

function ImageAttachmentTile({
  attachment,
  onOpen,
}: {
  attachment: Attachment;
  onOpen: (attachment: Attachment) => void;
}) {
  const { t } = useI18n();
  const { url, loading, error } = useAttachmentUrl(attachment.id);

  if (loading) {
    return (
      <div className="attachment-image attachment-image-placeholder" aria-label={t("chat.attachmentLoading")}>
        <Loader2 size={20} className="spin" />
      </div>
    );
  }
  if (error || !url) {
    return (
      <div className="attachment-image attachment-image-placeholder" title={t("chat.attachmentUnavailable")}>
        <ImageOff size={20} />
      </div>
    );
  }
  return (
    <button
      type="button"
      className="attachment-image"
      onClick={() => onOpen(attachment)}
      title={attachment.name}
      aria-label={`${t("chat.attachmentPreview")}: ${attachment.name}`}
    >
      <img src={url} alt={attachment.name} loading="lazy" draggable={false} />
      <span className="attachment-image-overlay">
        <span className="attachment-image-name">{attachment.name}</span>
        <span className="attachment-image-size">{formatBytes(attachment.size)}</span>
      </span>
    </button>
  );
}

export function MessageAttachments({
  attachments,
  onOpenImage,
  notify,
}: {
  attachments: Attachment[];
  onOpenImage: (attachment: Attachment) => void;
  notify: Notify;
}) {
  const { t } = useI18n();
  if (!attachments || attachments.length === 0) return null;
  const images = attachments.filter((item) => item.kind === "image");
  const files = attachments.filter((item) => item.kind !== "image");

  return (
    <div className="msg-attachments">
      {images.length > 0 && (
        <div className={`attachments-images attachments-images-${Math.min(images.length, 4)}`}>
          {images.map((attachment) => (
            <ImageAttachmentTile
              key={attachment.id}
              attachment={attachment}
              onOpen={onOpenImage}
            />
          ))}
        </div>
      )}
      {files.length > 0 && (
        <div className="attachments-files">
          {files.map((attachment) => (
            <div className="attachment-file" key={attachment.id}>
              <span className="attachment-file-icon">
                <FileText size={20} />
              </span>
              <span className="attachment-file-info">
                <span className="attachment-file-name" title={attachment.name}>
                  {attachment.name}
                </span>
                <span className="attachment-file-meta">
                  <Paperclip size={11} />
                  {t("chat.attachmentFile")} · {formatBytes(attachment.size)}
                </span>
              </span>
              <AttachmentDownloadButton attachment={attachment} notify={notify} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AttachmentLightbox({
  attachment,
  onClose,
  notify,
}: {
  attachment: Attachment;
  onClose: () => void;
  notify: Notify;
}) {
  const { t } = useI18n();
  const { url, loading, error } = useAttachmentUrl(attachment.id);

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

  return createPortal(
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={attachment.name}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="lightbox-card">
        <div className="lightbox-head">
          <div className="lightbox-title">
            <ImageOff size={16} />
            <span title={attachment.name}>{attachment.name}</span>
            <span className="lightbox-size">{formatBytes(attachment.size)}</span>
          </div>
          <div className="lightbox-actions">
            <AttachmentDownloadButton attachment={attachment} notify={notify} showLabel />
            <button
              type="button"
              className="lightbox-close"
              onClick={onClose}
              aria-label={t("common.close")}
              title={t("common.close")}
            >
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="lightbox-body">
          {loading ? (
            <div className="lightbox-state">
              <Loader2 size={26} className="spin" />
              <span>{t("chat.attachmentLoading")}</span>
            </div>
          ) : error || !url ? (
            <div className="lightbox-state">
              <ImageOff size={26} />
              <span>{t("chat.attachmentUnavailable")}</span>
            </div>
          ) : (
            <img src={url} alt={attachment.name} draggable={false} />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
