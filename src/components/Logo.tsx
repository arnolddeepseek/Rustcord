import { useId } from "react";

interface LogoMarkProps {
  size?: number;
  className?: string;
}

/** Фирменный знак Rustcord: облачко чата с молнией внутри тёплого терракотового квадрата. */
export function LogoMark({ size = 40, className }: LogoMarkProps) {
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const bgId = `rc-bg-${rawId}`;
  const glowId = `rc-glow-${rawId}`;
  const boltId = `rc-bolt-${rawId}`;
  const bubbleId = `rc-bubble-${rawId}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={bgId} x1="128" y1="96" x2="896" y2="944" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFA366" />
          <stop offset="0.48" stopColor="#FA6E32" />
          <stop offset="1" stopColor="#D94A12" />
        </linearGradient>
        <radialGradient
          id={glowId}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(290 200) rotate(48) scale(640)"
        >
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.38" />
          <stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={bubbleId} x1="300" y1="240" x2="710" y2="800" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FFF1E8" />
        </linearGradient>
        <linearGradient id={boltId} x1="480" y1="330" x2="560" y2="700" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#F86A2B" />
          <stop offset="1" stopColor="#D94A12" />
        </linearGradient>
      </defs>
      <rect x="44" y="44" width="936" height="936" rx="252" fill={`url(#${bgId})`} />
      <rect x="44" y="44" width="936" height="936" rx="252" fill={`url(#${glowId})`} />
      <path
        d="M512 240C330 240 206 356 206 512C206 610 258 692 340 736L292 848C286 862 300 874 314 866L446 778C468 782 490 784 512 784C694 784 818 668 818 512C818 356 694 240 512 240Z"
        fill={`url(#${bubbleId})`}
      />
      <path d="M552 318L388 556H498L466 706L640 466H524L552 318Z" fill={`url(#${boltId})`} />
    </svg>
  );
}

interface LogoWordmarkProps {
  size?: number;
  beta?: boolean;
  subtitle?: string;
}

export function LogoWordmark({ size = 34, beta = true, subtitle }: LogoWordmarkProps) {
  return (
    <div className="logo-wordmark">
      <LogoMark size={size} />
      <div className="logo-wordmark-text">
        <div className="logo-wordmark-line">
          <span className="logo-wordmark-name">Rustcord</span>
          {beta && <span className="chip-beta">Beta</span>}
        </div>
        {subtitle && <span className="logo-wordmark-sub">{subtitle}</span>}
      </div>
    </div>
  );
}
