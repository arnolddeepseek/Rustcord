import { Plus, Settings, Terminal } from "lucide-react";
import type { CSSProperties } from "react";
import type { Server } from "../types";
import { initialsOf } from "../lib/format";
import { LogoMark } from "./Logo";

interface ServerRailProps {
  servers: Server[];
  activeServerId: string | null;
  onHome: () => void;
  onSelectServer: (serverId: string) => void;
  onAddServer: () => void;
  onOpenDev: () => void;
  onOpenSettings: () => void;
  devOpen: boolean;
  settingsOpen: boolean;
}

export function ServerRail({
  servers,
  activeServerId,
  onHome,
  onSelectServer,
  onAddServer,
  onOpenDev,
  onOpenSettings,
  devOpen,
  settingsOpen,
}: ServerRailProps) {
  return (
    <nav className="server-rail" aria-label="Сообщества и навигация">
      <div className="rail-scroll">
        <button
          type="button"
          className={`rail-item rail-home ${activeServerId === null ? "is-active" : ""}`}
          onClick={onHome}
          data-tip="Личные сообщения"
          aria-label="Личные сообщения"
          aria-current={activeServerId === null ? "page" : undefined}
        >
          <LogoMark size={32} />
        </button>
        <div className="rail-divider" />
        {servers.map((server) => {
          const unread = server.channels.reduce((sum, channel) => sum + channel.unread, 0);
          const active = activeServerId === server.id;
          return (
            <button
              key={server.id}
              type="button"
              className={`rail-item rail-server ${active ? "is-active" : ""} ${unread > 0 ? "has-unread" : ""}`}
              style={{ "--server-color": server.color } as CSSProperties}
              onClick={() => onSelectServer(server.id)}
              data-tip={server.name}
              aria-label={server.name}
              aria-current={active ? "page" : undefined}
            >
              <span className="rail-server-glyph">
                {server.iconEmoji || initialsOf(server.name)}
              </span>
              {unread > 0 && (
                <span className="rail-badge" aria-label={`${unread} непрочитанных`}>
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          className="rail-item rail-add"
          onClick={onAddServer}
          data-tip="Создать сообщество"
          aria-label="Создать сообщество"
        >
          <Plus size={21} />
        </button>
      </div>

      <div className="rail-bottom">
        <div className="rail-divider" />
        <button
          type="button"
          className={`rail-item rail-tool ${devOpen ? "is-active" : ""}`}
          onClick={onOpenDev}
          data-tip="Панель разработчика · Ctrl+Shift+D"
          aria-label="Панель разработчика"
        >
          <Terminal size={20} />
          <span className="rail-tool-dot" />
        </button>
        <button
          type="button"
          className={`rail-item rail-tool ${settingsOpen ? "is-active" : ""}`}
          onClick={onOpenSettings}
          data-tip="Настройки · Ctrl+,"
          aria-label="Настройки"
        >
          <Settings size={20} />
        </button>
      </div>
    </nav>
  );
}
