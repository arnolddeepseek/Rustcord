import { Plus, Settings, Terminal } from "lucide-react";
import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import { useI18n } from "../lib/i18n";
import { initialsOf } from "../lib/format";
import { hasPermission } from "../lib/permissions";
import type { Server, Workspace } from "../types";
import { useContextMenu, type ContextMenuItem } from "./ContextMenu";
import { LogoMark } from "./Logo";

interface ServerRailProps {
  workspace: Workspace;
  activeServerId: string | null;
  onHome: () => void;
  onSelectServer: (serverId: string) => void;
  onAddServer: () => void;
  onOpenDev: () => void;
  onOpenSettings: () => void;
  onOpenServerSettings: (serverId: string, tab?: "overview" | "roles" | "invites") => void;
  onAddChannel: (serverId: string) => void;
  onCopyInvite: (server: Server) => void;
  onRequestDeleteServer: (server: Server) => void;
  devOpen: boolean;
  settingsOpen: boolean;
}

export function ServerRail({
  workspace,
  activeServerId,
  onHome,
  onSelectServer,
  onAddServer,
  onOpenDev,
  onOpenSettings,
  onOpenServerSettings,
  onAddChannel,
  onCopyInvite,
  onRequestDeleteServer,
  devOpen,
  settingsOpen,
}: ServerRailProps) {
  const { t } = useI18n();
  const { openMenu } = useContextMenu();
  const profileId = workspace.profile.id;

  const openServerMenu = (server: Server, event: ReactMouseEvent) => {
    const canManageChannels = hasPermission(server, profileId, "manage_channels");
    const canManageInvites = hasPermission(server, profileId, "manage_invites");
    const isOwner = server.ownerId === profileId;
    const items: ContextMenuItem[] = [
      {
        id: "settings",
        label: t("sidebar.ctxServerSettings"),
        onSelect: () => onOpenServerSettings(server.id),
      },
      ...(canManageChannels
        ? [
            {
              id: "create-channel",
              label: t("sidebar.ctxCreateChannel"),
              onSelect: () => onAddChannel(server.id),
            },
          ]
        : []),
      {
        id: "invite",
        label: canManageInvites
          ? t("sidebar.ctxCreateInvite")
          : t("sidebar.ctxCopyInvite"),
        onSelect: () =>
          canManageInvites
            ? onOpenServerSettings(server.id, "invites")
            : onCopyInvite(server),
      },
      ...(canManageInvites
        ? [
            {
              id: "copy-invite",
              label: t("sidebar.ctxCopyInvite"),
              onSelect: () => onCopyInvite(server),
            },
          ]
        : []),
      ...(isOwner
        ? [
            { type: "separator" as const },
            {
              id: "delete-server",
              label: t("sidebar.ctxDeleteServer"),
              danger: true,
              onSelect: () => onRequestDeleteServer(server),
            },
          ]
        : []),
    ];
    openMenu(event, items);
  };

  return (
    <nav className="server-rail" aria-label={t("sidebar.railAria")}>
      <div className="rail-scroll">
        <button
          type="button"
          className={`rail-item rail-home ${activeServerId === null ? "is-active" : ""}`}
          onClick={onHome}
          data-tip={t("sidebar.dm")}
          aria-label={t("sidebar.dm")}
          aria-current={activeServerId === null ? "page" : undefined}
        >
          <LogoMark size={32} />
        </button>
        <div className="rail-divider" />
        {workspace.servers.map((server) => {
          const unread = server.channels.reduce((sum, channel) => sum + channel.unread, 0);
          const active = activeServerId === server.id;
          return (
            <button
              key={server.id}
              type="button"
              className={`rail-item rail-server ${active ? "is-active" : ""} ${unread > 0 ? "has-unread" : ""} ${server.muted ? "is-muted" : ""}`}
              style={{ "--server-color": server.color } as CSSProperties}
              onClick={() => onSelectServer(server.id)}
              onContextMenu={(event) => openServerMenu(server, event)}
              data-tip={server.name}
              aria-label={server.name}
              aria-current={active ? "page" : undefined}
            >
              <span className="rail-server-glyph">
                {server.iconEmoji || initialsOf(server.name)}
              </span>
              {unread > 0 && (
                <span
                  className="rail-badge"
                  aria-label={t("sidebar.unreadAria", { count: unread })}
                >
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
          data-tip={t("sidebar.newServer")}
          aria-label={t("sidebar.newServer")}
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
          data-tip={t("sidebar.devPanelTip")}
          aria-label={t("sidebar.devPanel")}
        >
          <Terminal size={20} />
          <span className="rail-tool-dot" />
        </button>
        <button
          type="button"
          className={`rail-item rail-tool ${settingsOpen ? "is-active" : ""}`}
          onClick={onOpenSettings}
          data-tip={t("sidebar.settingsTip")}
          aria-label={t("sidebar.settings")}
        >
          <Settings size={20} />
        </button>
      </div>
    </nav>
  );
}
