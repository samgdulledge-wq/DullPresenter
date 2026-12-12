import {
  Clock,
  Download,
  HardDrive,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getStorageQuota } from '../../db/mediaStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useLiveStore } from '../../store/useLiveStore';
import { useToastStore } from '../../store/useToastStore';
import {
  exportFullLibraryBackup,
  importServiceBundle,
  triggerBlobDownload,
} from '../../utils/bundle';
import { detectConnectedScreens, type DetectedScreen } from '../../utils/displayManager';
import { formatBytes } from '../../utils/hash';

interface DisplaySettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function DisplaySettingsModal({ open, onClose }: DisplaySettingsModalProps) {
  const settings = useLibraryStore((s) => s.settings);
  const updateSettings = useLibraryStore((s) => s.updateSettings);
  const reloadAll = useLibraryStore((s) => s.reloadAll);
  const setClock24h = useLiveStore((s) => s.setClock24h);
  const pushToast = useToastStore((s) => s.push);

  const [screens, setScreens] = useState<DetectedScreen[]>([]);
  const [wmSupported, setWmSupported] = useState(true);
  const [wmDenied, setWmDenied] = useState(false);
  const [quota, setQuota] = useState<{
    usage: number;
    quota: number;
    persisted: boolean;
    backend: 'OPFS' | 'IndexedDB';
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const scanScreens = async () => {
    const res = await detectConnectedScreens();
    setScreens(res.screens);
    setWmSupported(res.supported);
    setWmDenied(res.permissionDenied);
  };

  useEffect(() => {
    if (!open) return;
    void getStorageQuota().then(setQuota);
    void scanScreens();
  }, [open]);

  if (!open) return null;

  const handleBackup = async () => {
    setBusy(true);
    try {
      const { blob, filename, mediaCount } = await exportFullLibraryBackup();
      triggerBlobDownload(blob, filename);
      pushToast(`Full backup saved (${mediaCount} media files)`, 'success');
    } catch (err) {
      pushToast(`Backup failed: ${(err as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (file: File) => {
    setBusy(true);
    try {
      const summary = await importServiceBundle(file);
      await reloadAll();
      void getStorageQuota().then(setQuota);
      pushToast(
        `Restored ${summary.playlistsImported} service(s), ${summary.songsImported} song(s), ${summary.noticeDecksImported} notice deck(s), ${summary.mediaImported} new media.`,
        'success',
        5500,
      );
    } catch (err) {
      pushToast(`Restore failed: ${(err as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const usedPct =
    quota && quota.quota > 0 ? Math.min(100, (quota.usage / quota.quota) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <h2 className="text-sm font-bold text-zinc-100">
            Displays, Storage &amp; Offline Backup
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-5 overflow-y-auto p-5 text-xs">
          {/* Multi-Display Output Assignment */}
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-zinc-200">
                <Monitor className="h-4 w-4 text-amber-400" />
                <span>Multi-Screen Placement (Windows / macOS / Googlebook OS)</span>
              </div>
              <button
                type="button"
                onClick={() => void scanScreens()}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
              >
                <RefreshCw className="h-3 w-3" /> Detect Displays
              </button>
            </div>

            {wmDenied && (
              <p className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                Window Management permission wasn&apos;t granted. You can still launch Audience and
                Stage windows, drag them to your external projector/monitor, and click Fullscreen.
              </p>
            )}
            {!wmSupported && (
              <p className="mb-3 text-[11px] text-zinc-400">
                This browser uses manual window placement: launch Audience/Stage, drag onto your
                external display, and click Fullscreen. (Chrome/Edge on Windows, macOS &amp;
                Googlebook OS support automatic multi-display targeting.)
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-zinc-400">Audience Projector Screen</label>
                <select
                  value={settings.audienceScreenLabel ?? ''}
                  onChange={(e) =>
                    void updateSettings({ audienceScreenLabel: e.target.value || undefined })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-zinc-200 outline-none"
                >
                  <option value="">Manual Placement (Default)</option>
                  {screens.map((s) => (
                    <option key={s.id} value={s.label}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-zinc-400">Stage Confidence Monitor</label>
                <select
                  value={settings.stageScreenLabel ?? ''}
                  onChange={(e) =>
                    void updateSettings({ stageScreenLabel: e.target.value || undefined })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-zinc-200 outline-none"
                >
                  <option value="">Manual Placement (Default)</option>
                  {screens.map((s) => (
                    <option key={s.id} value={s.label}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Stage Clock Format */}
          <section className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <div className="flex items-center gap-2 font-semibold text-zinc-200">
              <Clock className="h-4 w-4 text-sky-400" />
              <span>Stage Display 24-Hour Clock</span>
            </div>
            <input
              type="checkbox"
              checked={settings.clock24h}
              onChange={(e) => {
                setClock24h(e.target.checked);
                void updateSettings({ clock24h: e.target.checked });
              }}
              className="h-4 w-4 accent-amber-400"
            />
          </section>

          {/* Offline Local Storage Quota */}
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-zinc-200">
                <HardDrive className="h-4 w-4 text-emerald-400" />
                <span>Offline Local Media Storage</span>
              </div>
              {quota && (
                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                  <ShieldCheck className="h-3 w-3 text-emerald-400" />
                  {quota.backend} {quota.persisted ? '• Persistent' : ''}
                </span>
              )}
            </div>

            {quota ? (
              <>
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-emerald-400 transition-all"
                    style={{ width: `${Math.max(1, usedPct)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-[11px] text-zinc-400">
                  <span>Used: {formatBytes(quota.usage)}</span>
                  <span>Available Quota: {formatBytes(quota.quota)}</span>
                </div>
              </>
            ) : (
              <p className="text-zinc-500">Checking local storage quota...</p>
            )}
          </section>

          {/* Full Library Backup & Restore */}
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <div className="mb-1.5 font-semibold text-zinc-200">
              Full Library Backup &amp; Transfer
            </div>
            <p className="mb-3 text-[11px] text-zinc-400">
              Export your entire songs, notices, themes, playlists, and media into one{' '}
              <code className="text-zinc-300">.dullpresenter.zip</code> archive—ideal for moving
              between your Googlebook, Mac, and church booth PC.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleBackup()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Export Full Backup
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700 disabled:opacity-40"
              >
                <Upload className="h-3.5 w-3.5" />
                Import Backup / Service Bundle
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".zip,.dullpresenter"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleRestore(f);
                  e.target.value = '';
                }}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
