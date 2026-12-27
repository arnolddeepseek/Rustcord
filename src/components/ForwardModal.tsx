import { Hash, Lock, Search, Send, VolumeX } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getErrorMessage } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { hasPermission } from "../lib/permissions";
import type { ChatType, Notify, Workspace } from "../types";
import { Avatar } from "./Avatar";
import { ModalShell } from "./Modals";

export interface ForwardTarget {
  chatType: ChatType;
  chatId: string;
  label: string;
}

interface ForwardModalProps {
  workspace: Workspace;
  source: { chatType: ChatType; chatId: string };
  preview?: string;
  onClose: () => void;
  onForward: (target: ForwardTarget) => Promise<void>;
  notify: Notify;
}

interface TargetRow {
  key: string;
  chatType: ChatType;
  chatId: string;
  label: string;
  group: "dm" | "channel";
  sub: string;
  disabled: boolean;
  muted: boolean;
  contactId?: string;
  serverId?: string;
  color?: string;
  emoji?: string;
  glyph?: string;
}

export function ForwardModal({
  workspace,
  source,
  preview,
  onClose,
  onForward,
  notify,
}: ForwardModalProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const profileId = workspace.profile.id;

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, []);

  const rows = useMemo<TargetRow[]>(() => {
    const result: TargetRow[] = [];
    for (const contact of workspace.contacts) {
      if (source.chatType === "dm" && source.chatId === contact.id) continue;
      result.push({
        key: `dm:${contact.id}`,
        chatType: "dm",
        chatId: contact.id,
        label: contact.displayName,
        group: "dm",
        sub: `@${contact.username}`,
        disabled: false,
        muted: contact.muted,
        contactId: contact.id,
        color: contact.avatarColor,
        emoji: contact.avatarEmoji,
      });
    }
    for (const server of workspace.servers) {
      const allowed = hasPermission(server, profileId, "send_messages");
      for (const channel of server.channels) {
        if (source.chatType === "channel" && source.chatId === channel.id) continue;
        result.push({
          key: `channel:${channel.id}`,
          chatType: "channel",
          chatId: channel.id,
          label: channel.name,
          group: "channel",
          sub: server.name,
          disabled: !allowed,
          muted: channel.muted,
          serverId: server.id,
          color: server.color,
          emoji: server.iconEmoji,
          glyph: "#",
        });
      }
    }
    return result;
  }, [workspace.contacts, workspace.servers, source.chatType, source.chatId, profileId]);

  const normalized = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!normalized) return rows;
    return rows.filter(
      (row) =>
        row.label.toLowerCase().includes(normalized) ||
        row.sub.toLowerCase().includes(normalized),
    );
  }, [rows, normalized]);

  const dmRows = filtered.filter((row) => row.group === "dm");
  const channelRows = filtered.filter((row) => row.group === "channel");
  const selected = filtered.find((row) => row.key === selectedKey) ?? null;

  const submit = async () => {
    if (busy) return;
    if (!selected || selected.disabled) {
      notify(t("forward.noTarget"), "info");
      return;
    }
    setBusy(true);
    try {
      await onForward({
        chatType: selected.chatType,
        chatId: selected.chatId,
        label:
          selected.chatType === "channel"
            ? `#${selected.label}`
            : selected.label,
      });
      onClose();
    } catch (error) {
      notify(getErrorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const renderRow = (row: TargetRow) => {
    const active = row.key === selectedKey;
    return (
      <button
        key={row.key}
        type="button"
        className={`forward-row ${active ? "is-selected" : ""}`}
        onClick={() => !row.disabled && setSelectedKey(row.key)}
        disabled={row.disabled}
        title={row.disabled ? t("err.permission") : row.label}
      >
        {row.group === "dm" ? (
          <Avatar
            name={row.label}
            color={row.color ?? "#8b5cf6"}
            emoji={row.emoji}
            size={32}
          />
        ) : (
          <span
            className="forward-glyph"
            style={{ background: row.color ?? "#f97316" }}
          >
            {row.emoji || <Hash size={15} />}
          </span>
        )}
        <span className="forward-row-info">
          <span className="forward-row-name">
            {row.group === "channel" ? `#${row.label}` : row.label}
          </span>
          <span className="forward-row-sub">{row.sub}</span>
        </span>
        {row.disabled && <Lock size={14} className="forward-row-lock" />}
        {row.muted && !row.disabled && (
          <span className="forward-row-muted" title={t("forward.muted")}>
            <VolumeX size={14} />
          </span>
        )}
      </button>
    );
  };

  return (
    <ModalShell
      title={t("forward.title")}
      subtitle={t("forward.subtitle")}
      icon={<Send size={20} />}
      onClose={onClose}
      width={520}
    >
      <div className="forward-body">
        {preview && (
          <div className="forward-preview">
            <span className="forward-preview-text">{preview}</span>
          </div>
        )}
        <div className="forward-search">
          <Search size={16} className="forward-search-icon" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void submit();
              }
            }}
            placeholder={t("forward.search")}
            aria-label={t("forward.search")}
            spellCheck={false}
          />
        </div>
        <div className="forward-list">
          {filtered.length === 0 ? (
            <div className="forward-empty">{t("forward.empty")}</div>
          ) : (
            <>
              {dmRows.length > 0 && (
                <div className="forward-group">
                  <div className="forward-group-title">{t("forward.dmGroup")}</div>
                  {dmRows.map(renderRow)}
                </div>
              )}
              {channelRows.length > 0 && (
                <div className="forward-group">
                  <div className="forward-group-title">{t("forward.channelGroup")}</div>
                  {channelRows.map(renderRow)}
                </div>
              )}
            </>
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void submit()}
            disabled={busy || !selected || selected.disabled}
          >
            <Send size={15} />
            {busy ? t("forward.sending") : t("forward.send")}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
