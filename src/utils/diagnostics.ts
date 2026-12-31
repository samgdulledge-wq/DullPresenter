import { strToU8, zipSync, type Zippable } from 'fflate';
import { db } from '../db/database';
import { extensionFromMime, getStorageQuota, readMediaBinary } from '../db/mediaStore';
import { isDesktopApp } from './displayManager';
import { blobToArrayBuffer, formatBytes } from './hash';
import { APP_VERSION, GITHUB_REPO_URL } from './updateChecker';

export interface DiagnosticLogEntry {
  timestamp: string;
  level: 'error' | 'warn' | 'info';
  message: string;
  stack?: string;
}

const MAX_LOG_ENTRIES = 120;
const logBuffer: DiagnosticLogEntry[] = [];
let globalCaptureInstalled = false;

export function recordDiagnosticEvent(
  level: DiagnosticLogEntry['level'],
  message: string,
  stack?: string,
): void {
  logBuffer.push({
    timestamp: new Date().toISOString(),
    level,
    message: message.slice(0, 1000),
    stack: stack ? stack.slice(0, 2000) : undefined,
  });
  if (logBuffer.length > MAX_LOG_ENTRIES) {
    logBuffer.splice(0, logBuffer.length - MAX_LOG_ENTRIES);
  }
}

export function getDiagnosticLogs(): DiagnosticLogEntry[] {
  return [...logBuffer];
}

export function clearDiagnosticLogs(): void {
  logBuffer.length = 0;
}

export function installGlobalErrorCapture(): void {
  if (globalCaptureInstalled || typeof window === 'undefined') return;
  globalCaptureInstalled = true;

  window.addEventListener('error', (event) => {
    recordDiagnosticEvent(
      'error',
      event.message || 'Uncaught window error',
      event.error?.stack || `${event.filename}:${event.lineno}:${event.colno}`,
    );
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
    recordDiagnosticEvent('error', msg, reason instanceof Error ? reason.stack : undefined);
  });

  const origError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    try {
      const text = args
        .map((a) => (a instanceof Error ? `${a.message}\n${a.stack ?? ''}` : String(a)))
        .join(' ');
      recordDiagnosticEvent('error', text);
    } catch {
      // Ignore formatting errors
    }
    origError(...args);
  };

  const origWarn = console.warn.bind(console);
  console.warn = (...args: unknown[]) => {
    try {
      const text = args.map((a) => String(a)).join(' ');
      recordDiagnosticEvent('warn', text);
    } catch {
      // Ignore
    }
    origWarn(...args);
  };
}

export interface SystemDiagnosticsSummary {
  capturedAt: string;
  appVersion: string;
  runtime: 'Electron Desktop' | 'Web Browser';
  platform: string;
  arch: string;
  electronVersion?: string;
  userAgent: string;
  viewport: string;
  screen: string;
  storageBackend: string;
  storageUsageBytes: number;
  storageQuotaBytes: number;
  ndiRuntimeAvailable: boolean | null;
  ndiRuntimeVersion: string | null;
  libraryCounts: {
    songs: number;
    noticeDecks: number;
    presentations: number;
    playlists: number;
    themes: number;
    mediaAssets: number;
    totalMediaBytes: number;
  };
  recentErrorCount: number;
}

export async function collectSystemDiagnostics(): Promise<SystemDiagnosticsSummary> {
  const desktop = isDesktopApp();
  let platform = typeof navigator !== 'undefined' ? navigator.platform || 'unknown' : 'unknown';
  let arch = 'unknown';
  let appVersion = APP_VERSION;
  let electronVersion: string | undefined;
  let ndiRuntimeAvailable: boolean | null = null;
  let ndiRuntimeVersion: string | null = null;

  if (desktop && window.electronAPI) {
    try {
      if (window.electronAPI.getPlatformInfo) {
        const pInfo = await window.electronAPI.getPlatformInfo();
        platform = pInfo.platform;
        arch = pInfo.arch;
        appVersion = pInfo.version;
        electronVersion = pInfo.electronVersion;
      } else if (window.electronAPI.getAppVersion) {
        appVersion = await window.electronAPI.getAppVersion();
      }
      if (window.electronAPI.getNdiStatus) {
        const ndi = await window.electronAPI.getNdiStatus();
        ndiRuntimeAvailable = ndi.runtimeAvailable;
        ndiRuntimeVersion = ndi.runtimeVersion;
      }
    } catch {
      // Ignore IPC read failures
    }
  }

  const quota = await getStorageQuota();
  const [songsCount, noticeCount, presCount, playlistCount, themeCount, mediaAssets] =
    await Promise.all([
      db.songs.count(),
      db.noticeDecks.count(),
      db.tables.some((t) => t.name === 'presentations') ? db.table('presentations').count() : 0,
      db.playlists.count(),
      db.themes.count(),
      db.mediaAssets.toArray(),
    ]);

  const totalMediaBytes = mediaAssets.reduce((sum, m) => sum + (m.fileSize || 0), 0);

  return {
    capturedAt: new Date().toISOString(),
    appVersion,
    runtime: desktop ? 'Electron Desktop' : 'Web Browser',
    platform,
    arch,
    electronVersion,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
    viewport:
      typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
    screen:
      typeof window !== 'undefined' && window.screen
        ? `${window.screen.width}x${window.screen.height}`
        : 'unknown',
    storageBackend: quota.backend,
    storageUsageBytes: quota.usage,
    storageQuotaBytes: quota.quota,
    ndiRuntimeAvailable,
    ndiRuntimeVersion,
    libraryCounts: {
      songs: songsCount,
      noticeDecks: noticeCount,
      presentations: presCount,
      playlists: playlistCount,
      themes: themeCount,
      mediaAssets: mediaAssets.length,
      totalMediaBytes,
    },
    recentErrorCount: logBuffer.filter((l) => l.level === 'error').length,
  };
}

export interface FeedbackSubmissionInput {
  kind: 'bug' | 'feature';
  title: string;
  description: string;
  stepsToReproduce?: string;
  expectedBehavior?: string;
  category?: string;
  includeSystemInfo: boolean;
  attachedBundleFilename?: string | null;
  diagnostics?: SystemDiagnosticsSummary | null;
}

export function buildFeedbackMarkdown(input: FeedbackSubmissionInput): string {
  const lines: string[] = [];

  if (input.kind === 'bug') {
    lines.push('## Bug Description');
    lines.push(input.description.trim() || '_No description provided._');
    if (input.stepsToReproduce?.trim()) {
      lines.push('', '## Steps to Reproduce', input.stepsToReproduce.trim());
    }
    if (input.expectedBehavior?.trim()) {
      lines.push('', '## Expected Behavior', input.expectedBehavior.trim());
    }
  } else {
    lines.push('## Feature Request');
    lines.push(input.description.trim() || '_No description provided._');
    if (input.expectedBehavior?.trim()) {
      lines.push('', '## How This Helps Our Church / Workflow', input.expectedBehavior.trim());
    }
  }

  if (input.category) {
    lines.push('', `**Area:** ${input.category}`);
  }

  if (input.attachedBundleFilename) {
    lines.push(
      '',
      `> **Diagnostic Bundle Exported:** \`${input.attachedBundleFilename}\` — drag and drop this ZIP file into this GitHub Issue box to attach logs & app data.`,
    );
  }

  if (input.includeSystemInfo && input.diagnostics) {
    const d = input.diagnostics;
    lines.push(
      '',
      '## Environment & Diagnostics',
      `- **App Version:** v${d.appVersion} (${d.runtime})`,
      `- **OS / Arch:** ${d.platform} / ${d.arch}${d.electronVersion ? ` (Electron ${d.electronVersion})` : ''}`,
      `- **Viewport / Screen:** ${d.viewport} (Screen ${d.screen})`,
      `- **Storage:** ${d.storageBackend} (${formatBytes(d.storageUsageBytes)} used)`,
      `- **Library:** ${d.libraryCounts.songs} songs, ${d.libraryCounts.noticeDecks} notice decks, ${d.libraryCounts.presentations} presentations, ${d.libraryCounts.playlists} services, ${d.libraryCounts.mediaAssets} media (${formatBytes(d.libraryCounts.totalMediaBytes)})`,
    );
    if (d.ndiRuntimeAvailable !== null) {
      lines.push(
        `- **NDI Runtime:** ${d.ndiRuntimeAvailable ? d.ndiRuntimeVersion || 'Available' : 'Not installed'}`,
      );
    }

    const recentErrors = logBuffer.filter((l) => l.level === 'error').slice(-8);
    if (recentErrors.length > 0) {
      lines.push('', '<details><summary>Recent Error Logs</summary>', '', '```');
      for (const entry of recentErrors) {
        lines.push(`[${entry.timestamp}] ${entry.message}`);
        if (entry.stack) {
          lines.push(entry.stack.split('\n').slice(0, 4).join('\n'));
        }
      }
      lines.push('```', '</details>');
    }
  }

  return lines.join('\n');
}

export function buildGitHubIssueUrl(input: FeedbackSubmissionInput): string {
  const prefix = input.kind === 'bug' ? '[Bug] ' : '[Feature] ';
  const cleanTitle = input.title.trim()
    ? input.title.trim().startsWith('[')
      ? input.title.trim()
      : `${prefix}${input.title.trim()}`
    : `${prefix}Feedback from DullPresenter`;

  let body = buildFeedbackMarkdown(input);
  // Keep URL safely within browser/GitHub query-string limits
  if (body.length > 5200) {
    body = `${body.slice(0, 5100)}\n\n_(Truncated — full logs & app data are included in the attached diagnostic ZIP)_`;
  }

  const params = new URLSearchParams({
    title: cleanTitle,
    body,
    labels: input.kind === 'bug' ? 'bug' : 'enhancement',
  });

  return `${GITHUB_REPO_URL}/issues/new?${params.toString()}`;
}

export async function exportDiagnosticBundle(options: {
  kind: 'bug' | 'feature';
  title: string;
  description: string;
  stepsToReproduce?: string;
  expectedBehavior?: string;
  category?: string;
  includeAppData: boolean;
  includeMediaFiles: boolean;
}): Promise<{ blob: Blob; filename: string; mediaCount: number }> {
  const diagnostics = await collectSystemDiagnostics();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `DullPresenter_Diagnostics_${stamp}.zip`;

  const files: Zippable = {};
  const reportMd = buildFeedbackMarkdown({
    ...options,
    includeSystemInfo: true,
    attachedBundleFilename: null,
    diagnostics,
  });

  files['report.md'] = [strToU8(reportMd), { level: 6 }];
  files['diagnostics.json'] = [strToU8(JSON.stringify(diagnostics, null, 2)), { level: 6 }];

  const logLines =
    logBuffer.length > 0
      ? logBuffer
          .map(
            (e) =>
              `[${e.timestamp}] [${e.level.toUpperCase()}] ${e.message}${e.stack ? `\n${e.stack}` : ''}`,
          )
          .join('\n\n')
      : 'No console errors or warnings recorded during this session.';
  files['error-log.txt'] = [strToU8(logLines), { level: 6 }];

  let mediaCount = 0;

  if (options.includeAppData) {
    const hasPresentations = db.tables.some((t) => t.name === 'presentations');
    const hasMediaFolders = db.tables.some((t) => t.name === 'mediaFolders');
    const [songs, noticeDecks, presentations, playlists, themes, mediaAssets, mediaFolders, settings] =
      await Promise.all([
        db.songs.toArray(),
        db.noticeDecks.toArray(),
        hasPresentations ? db.table('presentations').toArray() : [],
        db.playlists.toArray(),
        db.themes.toArray(),
        db.mediaAssets.toArray(),
        hasMediaFolders ? db.table('mediaFolders').toArray() : [],
        db.settings.get('app-settings'),
      ]);

    const appDataSnapshot = {
      exportedAt: new Date().toISOString(),
      appVersion: diagnostics.appVersion,
      songs,
      noticeDecks,
      presentations,
      playlists,
      themes,
      mediaAssets,
      mediaFolders,
      settings,
    };

    files['app-data.json'] = [strToU8(JSON.stringify(appDataSnapshot, null, 2)), { level: 6 }];

    if (options.includeMediaFiles) {
      for (const asset of mediaAssets) {
        const bin = await readMediaBinary(asset.id);
        if (!bin) continue;
        const ext = extensionFromMime(asset.mimeType);
        const buf = new Uint8Array(await blobToArrayBuffer(bin));
        files[`media/${asset.id}.${ext}`] = [buf, { level: 0 }];
        mediaCount++;
      }
    }
  }

  const zipped = zipSync(files);
  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);

  return {
    blob: new Blob([copy], { type: 'application/zip' }),
    filename,
    mediaCount,
  };
}
