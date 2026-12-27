import { LATEST_RELEASE_API, RELEASES_URL } from "./constants";

export interface ReleaseInfo {
  version: string;
  url: string;
  name: string;
  publishedAt: string | null;
}

function parseVersion(version: string): number[] {
  return version
    .replace(/^v/i, "")
    .split(/[.+-]/)
    .map((part) => Number.parseInt(part, 10) || 0);
}

export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a);
  const right = parseVersion(b);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function isNewerVersion(latest: string, current: string): boolean {
  return compareVersions(latest, current) > 0;
}

export async function fetchLatestRelease(): Promise<ReleaseInfo> {
  const response = await fetch(LATEST_RELEASE_API, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`release-check-failed:${response.status}`);
  }
  const data = (await response.json()) as {
    tag_name?: string;
    html_url?: string;
    name?: string;
    published_at?: string;
  };
  const version = (data.tag_name || data.name || "").replace(/^v/i, "");
  if (!version) throw new Error("release-check-failed:empty");
  return {
    version,
    url: data.html_url || RELEASES_URL,
    name: data.name || `Rustcord ${version}`,
    publishedAt: data.published_at ?? null,
  };
}
