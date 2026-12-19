import {
  AlertCircle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCw,
  Settings2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { isDesktopApp } from '../../utils/displayManager';
import {
  APP_VERSION,
  checkForAppUpdates,
  DEFAULT_UPDATE_FEED_URL,
  type UpdateCheckResult,
} from '../../utils/updateChecker';

interface UpdateModalProps {
  open: boolean;
  onClose: () => void;
  result: UpdateCheckResult | null;
  checking: boolean;
  onResultChange: (res: UpdateCheckResult) => void;
  onCheckingChange: (checking: boolean) => void;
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

  const [feedUrl, setFeedUrl] = useState(settings.updateFeedUrl ?? DEFAULT_UPDATE_FEED_URL);
  const [showFeedConfig, setShowFeedConfig] = useState(false);
  const [appVersion, setAppVersion] = useState(APP_VERSION);

  useEffect(() => {
    setFeedUrl(settings.updateFeedUrl ?? DEFAULT_UPDATE_FEED_URL);
  }, [settings.updateFeedUrl]);

  useEffect(() => {
    if (isDesktopApp() && window.electronAPI?.getAppVersion) {
      void window.electronAPI.getAppVersion().then(setAppVersion);
    }
  }, []);

  if (!open) return null;

  const runCheck = async (customUrl?: string) => {
    const targetUrl = customUrl ?? feedUrl;
    onCheckingChange(true);
    try {
      if (targetUrl !== (settings.updateFeedUrl ?? '')) {
        await updateSettings({ updateFeedUrl: targetUrl.trim() || undefined });
      }
      const res = await checkForAppUpdates(targetUrl);
      onResultChange(res);
    } finally {
      onCheckingChange(false);
    }
  };

  const handleDownload = async () => {
    if (!result?.downloadUrl) return;
    if (isDesktopApp() && window.electronAPI?.openExternalUrl) {
      await window.electronAPI.openExternalUrl(result.downloadUrl);
    } else {
      window.open(result.downloadUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ArrowUpCircle className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold text-zinc-100">Software Updates</h2>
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
          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-3.5 py-2.5">
            <div>
              <div className="font-bold text-zinc-100">DullPresenter v{appVersion}</div>
              <div className="text-[11px] text-zinc-500">
                {isDesktopApp() ? 'Windows Desktop App (Electron)' : 'Web / Offline PWA'}
              </div>
            </div>
            <button
              type="button"
              disabled={checking}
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
              <span>Checking for a newer version of DullPresenter...</span>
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
                  {result.releaseNotes && (
                    <div className="mt-2 max-h-28 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/30 p-2 text-[11px] text-zinc-300">
                      {result.releaseNotes}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {result.status === 'update-available' && result.downloadUrl && (
                      <button
                        type="button"
                        onClick={() => void handleDownload()}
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
                    {result.status === 'not-configured' && !showFeedConfig && (
                      <button
                        type="button"
                        onClick={() => setShowFeedConfig(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                      >
                        <Settings2 className="h-3 w-3" /> Configure Update Source URL
                      </button>
                    )}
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
                Update Source URL (GitHub Releases or JSON Manifest)
              </span>
              <span>{showFeedConfig ? 'Hide' : 'Edit'}</span>
            </button>

            {showFeedConfig && (
              <div className="mt-2.5 space-y-2">
                <input
                  value={feedUrl}
                  onChange={(e) => setFeedUrl(e.target.value)}
                  placeholder="https://api.github.com/repos/you/dullpresenter/releases/latest"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 placeholder-zinc-600 outline-none focus:border-amber-500/60"
                />
                <p className="text-[10px] leading-relaxed text-zinc-500">
                  Supports any GitHub Releases <code>/releases/latest</code> endpoint or a hosted
                  JSON file with <code>{`{ "version": "1.1.0", "downloadUrl": "..." }`}</code>.
                </p>
                <div className="flex justify-end gap-2">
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
