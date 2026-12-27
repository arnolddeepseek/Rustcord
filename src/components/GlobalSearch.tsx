import { Hash, MessageSquare, Search, UserRound, X } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { formatSidebarTime, previewText } from "../lib/format";
import { useI18n } from "../lib/i18n";
import type { Selection, Workspace } from "../types";
import { Avatar } from "./Avatar";

interface GlobalSearchProps {
  workspace: Workspace;
  initialQuery?: string;
  onClose: () => void;
  onJump: (selection: Selection, messageId?: string) => void;
}

type ResultItem =
  | {
      key: string;
      kind: "chat";
      selection: Selection;
      title: string;
      subtitle: string;
      contactId?: string;
      contactColor?: string;
      contactEmoji?: string;
      isChannel: boolean;
    }
  | {
      key: string;
      kind: "message";
      selection: Selection;
      messageId: string;
      title: string;
      subtitle: string;
      snippet: string;
      author: string;
      createdAt: number;
      isChannel: boolean;
      contactColor?: string;
      contactEmoji?: string;
    };

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function matches(text: string, query: string): boolean {
  return text.toLowerCase().includes(query);
}

function highlight(text: string, query: string): ReactNode {
  const q = query.trim();
  if (!q) return text;
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const parts: ReactNode[] = [];
  let index = 0;
  let key = 0;
  while (index < text.length) {
    const found = lower.indexOf(needle, index);
    if (found < 0) {
      parts.push(text.slice(index));
      break;
    }
    if (found > index) parts.push(text.slice(index, found));
    parts.push(
      <mark key={`mark-${key++}`} className="search-highlight">
        {text.slice(found, found + needle.length)}
      </mark>,
    );
    index = found + needle.length;
  }
  return parts;
}

export function GlobalSearch({
  workspace,
  initialQuery = "",
  onClose,
  onJump,
}: GlobalSearchProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 20);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [onClose]);

  const q = normalize(query);

  const results = useMemo<ResultItem[]>(() => {
    if (!q) return [];
    const chatItems: ResultItem[] = [];
    const messageItems: ResultItem[] = [];

    for (const contact of workspace.contacts) {
      const chatMatches =
        matches(contact.displayName, q) ||
        matches(contact.username, q) ||
        matches(contact.customStatus, q);
      if (chatMatches) {
        chatItems.push({
          key: `chat-dm-${contact.id}`,
          kind: "chat",
          selection: { type: "dm", id: contact.id },
          title: contact.displayName,
          subtitle: `@${contact.username}`,
          contactId: contact.id,
          contactColor: contact.avatarColor,
          contactEmoji: contact.avatarEmoji,
          isChannel: false,
        });
      }
      for (const message of contact.messages) {
        if (
          matches(message.content, q) ||
          matches(message.authorName, q)
        ) {
          messageItems.push({
            key: `msg-dm-${contact.id}-${message.id}`,
            kind: "message",
            selection: { type: "dm", id: contact.id },
            messageId: message.id,
            title: contact.displayName,
            subtitle: t("search.inDm"),
            snippet: previewText(message.content || t("chat.attachmentOnly"), 120),
            author: message.authorName,
            createdAt: message.createdAt,
            isChannel: false,
            contactColor: contact.avatarColor,
            contactEmoji: contact.avatarEmoji,
          });
        }
      }
    }

    for (const server of workspace.servers) {
      for (const channel of server.channels) {
        if (matches(channel.name, q) || matches(channel.topic, q) || matches(server.name, q)) {
          chatItems.push({
            key: `chat-channel-${channel.id}`,
            kind: "chat",
            selection: { type: "channel", serverId: server.id, channelId: channel.id },
            title: `#${channel.name}`,
            subtitle: channel.topic || server.name,
            isChannel: true,
          });
        }
        for (const message of channel.messages) {
          if (
            matches(message.content, q) ||
            matches(message.authorName, q) ||
            matches(channel.name, q)
          ) {
            messageItems.push({
              key: `msg-channel-${channel.id}-${message.id}`,
              kind: "message",
              selection: { type: "channel", serverId: server.id, channelId: channel.id },
              messageId: message.id,
              title: `#${channel.name}`,
              subtitle: t("search.inChannel", { server: server.name, channel: channel.name }),
              snippet: previewText(message.content || t("chat.attachmentOnly"), 120),
              author: message.authorName,
              createdAt: message.createdAt,
              isChannel: true,
            });
          }
        }
      }
    }

    chatItems.sort((a, b) => a.title.localeCompare(b.title));
    messageItems.sort((a, b) => {
      const aTime = a.kind === "message" ? a.createdAt : 0;
      const bTime = b.kind === "message" ? b.createdAt : 0;
      return bTime - aTime;
    });
    return [...chatItems.slice(0, 12), ...messageItems.slice(0, 24)];
  }, [q, workspace, t]);

  const chatResults = results.filter((item) => item.kind === "chat");
  const messageResults = results.filter((item) => item.kind === "message");

  useEffect(() => {
    setActiveIndex(0);
  }, [q]);

  // Прокрутка к активному результату.
  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLElement>(".gs-result.is-active");
    active?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const openResult = (item: ResultItem | undefined) => {
    if (!item) return;
    onJump(item.selection, item.kind === "message" ? item.messageId : undefined);
    onClose();
  };

  // Плоский список для клавиатурной навигации (в том же порядке, что и рендер).
  const flatResults = [...chatResults, ...messageResults];

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (flatResults.length > 0) {
        setActiveIndex((index) => (index + 1) % flatResults.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (flatResults.length > 0) {
        setActiveIndex((index) => (index - 1 + flatResults.length) % flatResults.length);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      openResult(flatResults[activeIndex]);
    }
  };

  let runningIndex = -1;
  const renderResult = (item: ResultItem) => {
    runningIndex += 1;
    const index = runningIndex;
    const active = index === activeIndex;
    return (
      <button
        key={item.key}
        type="button"
        className={`gs-result ${active ? "is-active" : ""}`}
        onMouseEnter={() => setActiveIndex(index)}
        onClick={() => openResult(item)}
      >
        {item.kind === "chat" ? (
          item.isChannel ? (
            <span className="gs-icon gs-icon-channel">
              <Hash size={18} />
            </span>
          ) : (
            <Avatar
              name={item.title}
              color={item.contactColor ?? "#8b5cf6"}
              emoji={item.contactEmoji}
              size={34}
            />
          )
        ) : item.isChannel ? (
          <span className="gs-icon gs-icon-channel">
            <MessageSquare size={17} />
          </span>
        ) : (
          <Avatar
            name={item.title}
            color={item.contactColor ?? "#8b5cf6"}
            emoji={item.contactEmoji}
            size={34}
          />
        )}
        <span className="gs-result-body">
          <span className="gs-result-top">
            <span className="gs-result-title">
              {item.kind === "chat"
                ? highlight(item.title, query)
                : highlight(item.title, query)}
            </span>
            <span className="gs-result-sub">{item.subtitle}</span>
            {item.kind === "message" && (
              <span className="gs-result-time">{formatSidebarTime(item.createdAt)}</span>
            )}
          </span>
          {item.kind === "message" && (
            <span className="gs-result-snippet">
              <b>{item.author}:</b> {highlight(item.snippet, query)}
            </span>
          )}
          {item.kind === "chat" && !item.isChannel && (
            <span className="gs-result-tag">
              <UserRound size={12} />
              {t("common.open")}
            </span>
          )}
        </span>
      </button>
    );
  };

  return createPortal(
    <div
      className="gs-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="gs-panel"
        role="dialog"
        aria-modal="true"
        aria-label={t("search.title")}
      >
        <div className="gs-head">
          <Search size={19} className="gs-search-icon" />
          <input
            ref={inputRef}
            className="gs-input"
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("search.placeholder")}
            aria-label={t("search.title")}
            spellCheck={false}
            autoComplete="off"
          />
          <button
            type="button"
            className="gs-close"
            onClick={onClose}
            aria-label={t("common.close")}
            title={t("common.close")}
          >
            <X size={18} />
          </button>
        </div>

        <div className="gs-list" ref={listRef}>
          {!q ? (
            <div className="gs-empty">
              <span className="gs-empty-icon">
                <Search size={24} />
              </span>
              <b>{t("search.empty")}</b>
              <span>{t("search.emptyHint")}</span>
              <div className="gs-empty-hint">
                <kbd>Ctrl</kbd>+<kbd>K</kbd> · <kbd>Esc</kbd>
              </div>
            </div>
          ) : results.length === 0 ? (
            <div className="gs-empty">
              <span className="gs-empty-icon">
                <Search size={24} />
              </span>
              <b>{t("search.noResults")}</b>
              <span>{t("search.noResultsHint")}</span>
            </div>
          ) : (
            <>
              {chatResults.length > 0 && (
                <div className="gs-group">
                  <div className="gs-group-title">{t("search.chats")}</div>
                  {chatResults.map(renderResult)}
                </div>
              )}
              {messageResults.length > 0 && (
                <div className="gs-group">
                  <div className="gs-group-title">{t("search.messages")}</div>
                  {messageResults.map(renderResult)}
                </div>
              )}
            </>
          )}
        </div>

        <div className="gs-foot">
          <span>{t("search.enterHint")}</span>
          <span>{t("search.hint")}</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
