export const APP_VERSION = '1.1.2';
export const GITHUB_REPO_SLUG = 'samgdulledge-wq/DullPresenter';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_SLUG}`;
export const DEFAULT_UPDATE_FEED_URL = `https://api.github.com/repos/${GITHUB_REPO_SLUG}/releases/latest`;

export type UpdateCheckStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'update-available'
  | 'pwa-update-ready'
  | 'not-configured'
  | 'error';

export interface UpdateCheckResult {
  status: UpdateCheckStatus;
  currentVersion: string;
  latestVersion: string | null;
  releaseNotes: string;
  downloadUrl: string | null;
  assetName?: string | null;
  assetSize?: number | null;
  releasePageUrl?: string | null;
  platform?: string;
  arch?: string;
  message: string;
  checkedAt: number;
}

export interface UpdateDownloadProgress {
  phase: 'downloading' | 'ready' | 'cancelled' | 'error';
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  fileName?: string;
  filePath?: string;
  error?: string;
}

export interface DesktopPlatformInfo {
  platform: string;
  arch: string;
  version: string;
  isPortable: boolean;
  electronVersion: string;
  nodeVersion: string;
}

export function parseSemver(raw: string | null | undefined): {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
} | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
  };
}

export function compareSemver(aRaw: string, bRaw: string): number {
  const a = parseSemver(aRaw);
  const b = parseSemver(bRaw);
  if (!a || !b) return 0;
  if (a.major !== b.major) return a.major > b.major ? 1 : -1;
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;
  if (a.prerelease && !b.prerelease) return -1;
  if (!a.prerelease && b.prerelease) return 1;
  if (a.prerelease && b.prerelease) {
    return a.prerelease.localeCompare(b.prerelease);
  }
  return 0;
}

function detectClientPlatform(): 'darwin' | 'win32' {
  if (typeof navigator !== 'undefined') {
    const ua = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`.toLowerCase();
    if (ua.includes('mac')) return 'darwin';
  }
  return 'win32';
}

export function parseReleaseManifest(
  data: Record<string, unknown>,
  platform: 'darwin' | 'win32' = detectClientPlatform(),
): {
  latestVersion: string | null;
  releaseNotes: string;
  downloadUrl: string | null;
  assetName: string | null;
  assetSize: number | null;
  releasePageUrl: string | null;
} {
  const rawVer = (data.version ?? data.tag_name ?? data.name) as string | undefined;
  const releaseNotes = String(data.notes ?? data.body ?? '');
  const releasePageUrl = (data.html_url ?? null) as string | null;

  let downloadUrl = (data.downloadUrl ?? null) as string | null;
  let assetName = (data.assetName ?? null) as string | null;
  let assetSize = typeof data.assetSize === 'number' ? data.assetSize : null;

  if (!downloadUrl && Array.isArray(data.assets)) {
    const namedAssets = data.assets.filter(
      (a: unknown): a is { name: string; browser_download_url?: string; size?: number } =>
        typeof a === 'object' &&
        a !== null &&
        typeof (a as { name?: unknown }).name === 'string',
    );
    const matchedAsset =
      platform === 'darwin'
        ? namedAssets.find((a) => /\.dmg$/i.test(a.name)) ??
          namedAssets.find((a) => /mac.*\.zip$/i.test(a.name))
        : namedAssets.find((a) => /setup.*\.exe$/i.test(a.name)) ??
          namedAssets.find((a) => /\.(exe|msi)$/i.test(a.name));
    if (matchedAsset?.browser_download_url) {
      downloadUrl = matchedAsset.browser_download_url;
      assetName = matchedAsset.name;
      assetSize = typeof matchedAsset.size === 'number' ? matchedAsset.size : null;
    }
  }

  if (!downloadUrl) {
    downloadUrl = releasePageUrl;
  }

  return {
    latestVersion: rawVer ? rawVer.trim().replace(/^v/i, '') : null,
    releaseNotes,
    downloadUrl,
    assetName,
    assetSize,
    releasePageUrl,
  };
}

export async function checkForAppUpdates(feedUrl?: string): Promise<UpdateCheckResult> {
  const checkedAt = Date.now();
  const effectiveFeedUrl = (feedUrl ?? DEFAULT_UPDATE_FEED_URL).trim();

  // Desktop (Electron) uses main-process fetch with zero CORS restrictions
  if (typeof window !== 'undefined' && window.electronAPI?.checkForUpdates) {
    return window.electronAPI.checkForUpdates(effectiveFeedUrl);
  }

  // Web / PWA: check Service Worker registration first
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting || reg.installing) {
          return {
            status: 'pwa-update-ready',
            currentVersion: APP_VERSION,
            latestVersion: null,
            releaseNotes: 'A new offline web build of DullPresenter has been downloaded.',
            downloadUrl: null,
            message: 'A new PWA version is ready — reload to apply the update.',
            checkedAt,
          };
        }
      }
    } catch {
      // Ignore SW check error in dev/offline
    }
  }

  const trimmed = effectiveFeedUrl;
  if (!trimmed) {
    return {
      status: 'not-configured',
      currentVersion: APP_VERSION,
      latestVersion: null,
      releaseNotes: '',
      downloadUrl: null,
      message: `Running DullPresenter v${APP_VERSION}. Configure a GitHub Releases API or JSON manifest URL to check for remote updates.`,
      checkedAt,
    };
  }

  try {
    const res = await fetch(trimmed, {
      headers: { Accept: 'application/vnd.github+json, application/json' },
    });
    if (!res.ok) {
      if (res.status === 404 && trimmed.includes('api.github.com')) {
        throw new Error(
          'HTTP 404 — no public GitHub Release found yet (check repository visibility & published releases).',
        );
      }
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as Record<string, unknown>;
    const parsed = parseReleaseManifest(data);
    if (!parsed.latestVersion) {
      throw new Error('Update JSON missing "version" or "tag_name".');
    }
    if (compareSemver(parsed.latestVersion, APP_VERSION) > 0) {
      return {
        status: 'update-available',
        currentVersion: APP_VERSION,
        latestVersion: parsed.latestVersion,
        releaseNotes: parsed.releaseNotes,
        downloadUrl: parsed.downloadUrl,
        assetName: parsed.assetName,
        assetSize: parsed.assetSize,
        releasePageUrl: parsed.releasePageUrl,
        message: `DullPresenter v${parsed.latestVersion} is available (current: v${APP_VERSION}).`,
        checkedAt,
      };
    }
    return {
      status: 'up-to-date',
      currentVersion: APP_VERSION,
      latestVersion: parsed.latestVersion,
      releaseNotes: parsed.releaseNotes,
      downloadUrl: parsed.downloadUrl,
      assetName: parsed.assetName,
      assetSize: parsed.assetSize,
      releasePageUrl: parsed.releasePageUrl,
      message: `You're up to date on DullPresenter v${APP_VERSION}.`,
      checkedAt,
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion: APP_VERSION,
      latestVersion: null,
      releaseNotes: '',
      downloadUrl: null,
      message: `Could not reach update server (${(err as Error).message}). Running locally on v${APP_VERSION}.`,
      checkedAt,
    };
  }
}
