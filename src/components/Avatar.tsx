import type { CSSProperties } from "react";
import { STATUS_META } from "../lib/constants";
import { initialsOf, mixHex } from "../lib/format";
import { useI18n } from "../lib/i18n";

interface AvatarProps {
  name: string;
  color: string;
  emoji?: string;
  size?: number;
  status?: string | null;
  showStatus?: boolean;
  square?: boolean;
  className?: string;
  ring?: string;
}

export function Avatar({
  name,
  color,
  emoji,
  size = 40,
  status,
  showStatus = false,
  square = false,
  className = "",
  ring,
}: AvatarProps) {
  const { t } = useI18n();
  const light = mixHex(color, [255, 255, 255], 0.18);
  const dark = mixHex(color, [12, 12, 20], 0.38);
  const dotSize = Math.max(10, Math.round(size * 0.3));
  const meta = status ? STATUS_META[status] ?? STATUS_META.offline : null;
  const style: CSSProperties = {
    width: size,
    height: size,
    background: `linear-gradient(145deg, ${light} 0%, ${color} 48%, ${dark} 100%)`,
    borderRadius: square ? Math.round(size * 0.28) : "50%",
    fontSize: Math.round(size * (emoji ? 0.5 : 0.37)),
    ...(ring ? ({ "--avatar-ring": ring } as CSSProperties) : {}),
  };
  return (
    <span
      className={`avatar ${square ? "avatar-square" : ""} ${showStatus ? "avatar-with-status" : ""} ${className}`}
      style={style}
      title={name}
    >
      <span className="avatar-glyph">{emoji ? emoji : initialsOf(name)}</span>
      {showStatus && meta && (
        <span
          className="avatar-status"
          style={{
            width: dotSize,
            height: dotSize,
            background: meta.color,
            boxShadow: `0 0 0 2.5px var(--avatar-ring, #111117)`,
          }}
          title={t(meta.labelKey)}
        />
      )}
    </span>
  );
}
