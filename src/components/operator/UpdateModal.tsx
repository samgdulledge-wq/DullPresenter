import {
  AlertCircle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  HardDriveDownload,
  RefreshCw,
  RotateCw,
  Settings2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useToastStore } from '../../store/useToastStore';
import { isDesktopApp } from '../../utils/displayManager';
import { formatBytes } from '../../utils/hash';
import {
  APP_VERSION,
  checkForAppUpdates,
  DEFAULT_UPDATE_FEED_URL,
  GITHUB_REPO_URL,
  type DesktopPlatformInfo,
  type UpdateCheckResult,
  type UpdateDownloadProgress,
} from '../../utils/updateChecker';

interface UpdateModalProps {
  open: boolean;
  onClose: () => void;
  result: UpdateCheckResult | null;
  checking: boolean;
  onResultChange: (res: UpdateCheckResult) => void;
  onCheckingChange: (checking: boolean) => void;
}

function formatPlatformBadge(info: DesktopPlatformInfo | null): string {
  if (!info) {
    return isDesktopApp() ? 'Desktop App' : 'Web / Offline PWA';
  }
  const osLabel =
    info.platform === 'darwin'
      ? info.arch === 'arm64'
        ? 'macOS (Apple Silicon)'
        : 'macOS (Intel)'
      : info.platform === 'win32'
        ? `Windows (${info.arch}${info.isPortable ? ' Portable' : ''})`
        : `${info.platform} (${info.arch})`;
  return osLabel;
}

export function UpdateModal({
  open,
  onClose,
  result,
  checking,
  onResultChange,
  onCheckingChange,
}: UpdateModalProps) {
  const settings = useLibraryStore((s) => s.settings);
  const updateSettings = useLibraryStore((s) => s.updateSettings);
  const pushToast = useToastStore((s) => s.push);

  const [feedUrl, setFeedUrl] = useState(settings.updateFeedUrl ?? DEFAULT_UPDATE_FEED_URL);
  const [showFeedConfig, setShowFeedConfig] = useState(false);
  const [appVersion, setAppVersion] = useState(APP_VERSION);
  const [platformInfo, setPlatformInfo] = useState<DesktopPlatformInfo | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<UpdateDownloadProgress | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadedPath, setDownloadedPath] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);

  const desktop = isDesktopApp();

  useEffect(() => {
    setFeedUrl(settings.updateFeedUrl ?? DEFAULT_UPDATE_FEED_URL);
  }, [settings.updateFeedUrl]);

  useEffect(() => {
    if (!desktop || !window.electronAPI) return;
    if (window.electronAPI.getAppVersion) {
      void window.electronAPI.getAppVersion().then(setAppVersion);
    }
    if (window.electronAPI.getPlatformInfo) {
      void window.electronAPI.getPlatformInfo().then(setPlatformInfo);
    }
    if (window.electronAPI.onUpdateProgress) {
      return window.electronAPI.onUpdateProgress((p) => {
        setDownloadProgress(p);
        if (p.phase === 'ready' && p.filePath) {
          setDownloadedPath(p.filePath);
          setDownloading(false);
        } else if (p.phase === 'cancelled' || p.phase === 'error') {
          setDownloading(false);
        }
      });
    }
  }, [desktop]);

  if (!open) return null;

  const runCheck = async (customUrl?: string) => {
    const targetUrl = (customUrl ?? feedUrl).trim() || DEFAULT_UPDATE_FEED_URL;
    setDownloadedPath(null);
    setDownloadProgress(null);
    onCheckingChange(true);
    try {
      if (targetUrl !== (settings.updateFeedUrl ?? '')) {
        await updateSettings({ updateFeedUrl: targetUrl });
      }
      const res = await checkForAppUpdates(targetUrl);
      onResultChange(res);
    } finally {
      onCheckingChange(false);
    }
  };

  const handleOpenExternal = async (url: string) => {
    if (desktop && window.electronAPI?.openExternalUrl) {
      await window.electronAPI.openExternalUrl(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleDownloadAndInstall = async (autoInstallAfter: boolean) => {
    if (!result?.downloadUrl) return;
    if (!desktop || !window.electronAPI?.downloadUpdate) {
      await handleOpenExternal(result.downloadUrl);
      return;
    }

    setDownloading(true);
    setDownloadedPath(null);
    setDownloadProgress({
      phase: 'downloading',
      downloadedBytes: 0,
      totalBytes: result.assetSize ?? 0,
      percent: 0,
      fileName: result.assetName ?? undefined,
    });

    try {
      const res = await window.electronAPI.downloadUpdate(result.downloadUrl, result.assetName);
      if (!res.ok || !res.filePath) {
        if (!res.cancelled) {
          pushToast(`Update download failed: ${res.error ?? 'Unknown error'}`, 'error', 5000);
        }
        return;
      }

      setDownloadedPath(res.filePath);
      if (autoInstallAfter) {
        await triggerInstall(res.filePath);
      } else {
        pushToast(`Downloaded ${res.fileName ?? 'update'} — ready to install!`, 'success');
      }
    } finally {
      setDownloading(false);
    }
  };

  const triggerInstall = async (filePath: string) => {
    if (!window.electronAPI?.installUpdate) return;
    setInstalling(true);
    try {
      const res = await window.electronAPI.installUpdate(filePath);
      if (res.ok) {
        pushToast(res.message ?? 'Launching installer...', 'success', 5000);
      } else {
        pushToast(`Install failed: ${res.error ?? 'Unknown error'}`, 'error', 5000);
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleCancelDownload = async () => {
    await window.electronAPI?.cancelUpdateDownload?.();
    setDownloading(false);
  };

  const canInAppDownload =
    desktop &&
    Boolean(window.electronAPI?.downloadUpdate) &&
    Boolean(result?.downloadUrl) &&
    Boolean(result?.assetName);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ArrowUpCircle className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold text-zinc-100">Software Updates (GitHub)</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {/* Current Version Header */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3.5 py-2.5">
            <div>
              <div className="font-bold text-zinc-100">DullPresenter v{appVersion}</div>
              <div className="text-[11px] text-zinc-400">{formatPlatformBadge(platformInfo)}</div>
            </div>
            <button
              type="button"
              disabled={checking || downloading || installing}
              onClick={() => void runCheck()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'Checking...' : 'Check Now'}
            </button>
          </div>

          {/* Result Card */}
          {checking ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 text-zinc-300">
              <RefreshCw className="h-4 w-4 animate-spin text-amber-400" />
              <span>Checking GitHub Releases for the latest version...</span>
            </div>
          ) : result ? (
            <div
              className={`rounded-xl border p-4 ${
                result.status === 'update-available' || result.status === 'pwa-update-ready'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                  : result.status === 'up-to-date'
                    ? 'border-sky-500/35 bg-sky-500/10 text-sky-100'
                    : result.status === 'error'
                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-100'
                      : 'border-zinc-700 bg-zinc-900/70 text-zinc-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {result.status === 'update-available' || result.status === 'pwa-update-ready' ? (
                  <ArrowUpCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : result.status === 'up-to-date' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-semibold leading-snug">{result.message}</div>

                  {result.assetName && result.status === 'update-available' && (
                    <div className="mt-1 font-mono text-[10px] text-emerald-300/85">
                      Package: {result.assetName}
                      {result.assetSize ? ` (${formatBytes(result.assetSize)})` : ''}
                    </div>
                  )}

                  {result.releaseNotes && (
                    <div className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/35 p-2.5 text-[11px] leading-relaxed text-zinc-300">
                      {result.releaseNotes}
                    </div>
                  )}

                  {/* In-app Download Progress Bar */}
                  {downloading && downloadProgress && (
                    <div className="mt-3 space-y-1.5 rounded-lg border border-emerald-500/30 bg-black/40 p-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-emerald-200">
                          Downloading {downloadProgress.fileName ?? 'installer'}...
                        </span>
                        <span className="font-mono text-emerald-300">
                          {downloadProgress.percent}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-150"
                          style={{ width: `${Math.max(3, downloadProgress.percent)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-zinc-400">
                        <span>
                          {formatBytes(downloadProgress.downloadedBytes)}
                          {downloadProgress.totalBytes > 0
                            ? ` / ${formatBytes(downloadProgress.totalBytes)}`
                            : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCancelDownload()}
                          className="text-rose-300 hover:text-rose-200"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {result.status === 'update-available' && downloadedPath && (
                      <button
                        type="button"
                        disabled={installing}
                        onClick={() => void triggerInstall(downloadedPath)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <RotateCw className={`h-3.5 w-3.5 ${installing ? 'animate-spin' : ''}`} />
                        {installing ? 'Installing...' : 'Install & Restart Now'}
                      </button>
                    )}

                    {result.status === 'update-available' &&
                      !downloadedPath &&
                      !downloading &&
                      canInAppDownload && (
                        <button
                          type="button"
                          onClick={() => void handleDownloadAndInstall(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                        >
                          <HardDriveDownload className="h-3.5 w-3.5" />
                          Download &amp; Install v{result.latestVersion}
                        </button>
                      )}

                    {result.status === 'update-available' &&
                      !downloading &&
                      result.downloadUrl &&
                      !canInAppDownload && (
                        <button
                          type="button"
                          onClick={() => void handleOpenExternal(result.downloadUrl!)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download v{result.latestVersion}
                        </button>
                      )}

                    {result.status === 'pwa-update-ready' && (
                      <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        Reload to Update
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        void handleOpenExternal(result.releasePageUrl || `${GITHUB_REPO_URL}/releases`)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900/80 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                      <ExternalLink className="h-3 w-3" />
                      View GitHub Releases
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Configurable Remote Update Feed URL */}
          <div className="border-t border-zinc-800 pt-3">
            <button
              type="button"
              onClick={() => setShowFeedConfig((v) => !v)}
              className="flex w-full items-center justify-between text-[11px] font-medium text-zinc-400 hover:text-zinc-200"
            >
              <span className="inline-flex items-center gap-1.5">
                <Settings2 className="h-3.5 w-3.5" />
                GitHub Releases Feed URL
              </span>
              <span>{showFeedConfig ? 'Hide' : 'Edit'}</span>
            </button>

            {showFeedConfig && (
              <div className="mt-2.5 space-y-2">
                <input
                  value={feedUrl}
                  onChange={(e) => setFeedUrl(e.target.value)}
                  placeholder={DEFAULT_UPDATE_FEED_URL}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 placeholder-zinc-600 outline-none focus:border-amber-500/60"
                />
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setFeedUrl(DEFAULT_UPDATE_FEED_URL)}
                    className="text-[10px] text-zinc-500 hover:text-zinc-300"
                  >
                    Reset to default GitHub repo
                  </button>
                  <button
                    type="button"
                    onClick={() => void runCheck(feedUrl)}
                    className="rounded-lg bg-zinc-800 px-3 py-1 text-[11px] font-semibold text-zinc-100 hover:bg-amber-500 hover:text-zinc-950"
                  >
                    Save &amp; Check
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
