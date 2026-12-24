import {
  Clock,
  Download,
  HardDrive,
  Layout,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getStorageQuota } from '../../db/mediaStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useLiveStore } from '../../store/useLiveStore';
import { useToastStore } from '../../store/useToastStore';
import type { OutputWindowMode, StageLayoutMode } from '../../types/models';
import {
  listAudioOutputDevices,
  playAudioRoutingTestChime,
  type AudioOutputDeviceInfo,
} from '../../utils/audioRouting';
import {
  exportFullLibraryBackup,
  importServiceBundle,
  triggerBlobDownload,
} from '../../utils/bundle';
import {
  closeOutputWindow,
  detectConnectedScreens,
  launchOutputWindow,
  type DetectedScreen,
} from '../../utils/displayManager';
import { formatBytes } from '../../utils/hash';
import { STAGE_LAYOUT_OPTIONS } from '../outputs/StageWindow';

interface DisplaySettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function DisplaySettingsModal({ open, onClose }: DisplaySettingsModalProps) {
  const settings = useLibraryStore((s) => s.settings);
  const updateSettings = useLibraryStore((s) => s.updateSettings);
  const reloadAll = useLibraryStore((s) => s.reloadAll);
  const setClock24h = useLiveStore((s) => s.setClock24h);
  const setStageLayout = useLiveStore((s) => s.setStageLayout);
  const setAudioOutputDeviceId = useLiveStore((s) => s.setAudioOutputDeviceId);
  const pushToast = useToastStore((s) => s.push);

  const [screens, setScreens] = useState<DetectedScreen[]>([]);
  const [wmSupported, setWmSupported] = useState(true);
  const [wmDenied, setWmDenied] = useState(false);

  const [audioDevices, setAudioDevices] = useState<AudioOutputDeviceInfo[]>([]);
  const [audioSinkSupported, setAudioSinkSupported] = useState(true);
  const [testingAudio, setTestingAudio] = useState(false);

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

  const scanAudioDevices = async (requestLabels = false) => {
    const res = await listAudioOutputDevices(requestLabels);
    setAudioDevices(res.devices);
    setAudioSinkSupported(res.supported);
  };

  useEffect(() => {
    if (!open) return;
    void getStorageQuota().then(setQuota);
    void scanScreens();
    void scanAudioDevices(false);
  }, [open]);

  if (!open) return null;

  const handleTestAudio = async () => {
    setTestingAudio(true);
    try {
      await playAudioRoutingTestChime(settings.audioOutputDeviceId);
      pushToast('Played test chime to selected audio output', 'info', 2500);
    } catch (err) {
      pushToast(`Audio test failed: ${(err as Error).message}`, 'error');
    } finally {
      setTestingAudio(false);
    }
  };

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
      const presPart =
        summary.presentationsImported > 0
          ? `, ${summary.presentationsImported} presentation(s)`
          : '';
      pushToast(
        `Restored ${summary.playlistsImported} service(s), ${summary.songsImported} song(s), ${summary.noticeDecksImported} notice deck(s)${presPart}, ${summary.mediaImported} new media.`,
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
            Displays, Audio Routing, Stage &amp; Backup
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[78vh] space-y-4 overflow-y-auto p-5 text-xs">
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
                external display, and click Fullscreen.
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <label className="mb-1 block font-medium text-zinc-300">
                  Audience Projector Screen
                </label>
                <select
                  value={settings.audienceScreenLabel ?? ''}
                  onChange={(e) => {
                    const nextLabel = e.target.value || undefined;
                    void updateSettings({ audienceScreenLabel: nextLabel });
                    if (useLiveStore.getState().audienceConnected) {
                      void launchOutputWindow(
                        'audience',
                        nextLabel,
                        settings.audienceOutputMode ?? 'cover-display',
                      );
                    }
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-zinc-200 outline-none"
                >
                  <option value="">Auto External / Manual</option>
                  {screens.map((s) => (
                    <option key={s.id} value={s.label}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <div className="mt-2 grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'cover-display', label: 'Cover Display' },
                      { id: 'windowed', label: 'Windowed' },
                    ] as { id: OutputWindowMode; label: string }[]
                  ).map((opt) => {
                    const active = (settings.audienceOutputMode ?? 'cover-display') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          void updateSettings({ audienceOutputMode: opt.id });
                          if (useLiveStore.getState().audienceConnected) {
                            void launchOutputWindow(
                              'audience',
                              settings.audienceScreenLabel,
                              opt.id,
                            );
                          }
                        }}
                        className={`rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                          active
                            ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/50'
                            : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void launchOutputWindow(
                        'audience',
                        settings.audienceScreenLabel,
                        settings.audienceOutputMode ?? 'cover-display',
                      )
                    }
                    className="flex-1 rounded-md bg-emerald-600/80 py-1 text-[10px] font-semibold text-white hover:bg-emerald-500"
                  >
                    Enable / Focus
                  </button>
                  <button
                    type="button"
                    onClick={() => void closeOutputWindow('audience')}
                    className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] text-zinc-400 hover:border-rose-500/40 hover:text-rose-300"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <label className="mb-1 block font-medium text-zinc-300">
                  Stage Confidence Monitor
                </label>
                <select
                  value={settings.stageScreenLabel ?? ''}
                  onChange={(e) => {
                    const nextLabel = e.target.value || undefined;
                    void updateSettings({ stageScreenLabel: nextLabel });
                    if (useLiveStore.getState().stageConnected) {
                      void launchOutputWindow(
                        'stage',
                        nextLabel,
                        settings.stageOutputMode ?? 'cover-display',
                      );
                    }
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-zinc-200 outline-none"
                >
                  <option value="">Auto External / Manual</option>
                  {screens.map((s) => (
                    <option key={s.id} value={s.label}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <div className="mt-2 grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'cover-display', label: 'Cover Display' },
                      { id: 'windowed', label: 'Windowed' },
                    ] as { id: OutputWindowMode; label: string }[]
                  ).map((opt) => {
                    const active = (settings.stageOutputMode ?? 'cover-display') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          void updateSettings({ stageOutputMode: opt.id });
                          if (useLiveStore.getState().stageConnected) {
                            void launchOutputWindow('stage', settings.stageScreenLabel, opt.id);
                          }
                        }}
                        className={`rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                          active
                            ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/50'
                            : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void launchOutputWindow(
                        'stage',
                        settings.stageScreenLabel,
                        settings.stageOutputMode ?? 'cover-display',
                      )
                    }
                    className="flex-1 rounded-md bg-emerald-600/80 py-1 text-[10px] font-semibold text-white hover:bg-emerald-500"
                  >
                    Enable / Focus
                  </button>
                  <button
                    type="button"
                    onClick={() => void closeOutputWindow('stage')}
                    className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] text-zinc-400 hover:border-rose-500/40 hover:text-rose-300"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] text-zinc-400">
              In <strong>Cover Display</strong> mode, enabling Audience or Stage covers the assigned
              target display borderlessly with zero windowed flash. Switch to{' '}
              <strong>Windowed</strong> anytime for single-screen testing or manual resizing.
            </p>
          </section>

          {/* Video Audio Output Routing */}
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-zinc-200">
                <Volume2 className="h-4 w-4 text-emerald-400" />
                <span>Video Audio Output Routing</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void scanAudioDevices(true)}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
                >
                  <RefreshCw className="h-3 w-3" /> Refresh
                </button>
                <button
                  type="button"
                  disabled={testingAudio}
                  onClick={() => void handleTestAudio()}
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <Volume2 className="h-3 w-3" />
                  {testingAudio ? 'Playing...' : 'Test Sound'}
                </button>
              </div>
            </div>

            <div className="mb-2">
              <label className="mb-1 block text-zinc-400">
                Audio Output Device (Sound Desk / Speakers / HDMI)
              </label>
              <select
                value={settings.audioOutputDeviceId ?? ''}
                disabled={!audioSinkSupported}
                onChange={(e) => {
                  const id = e.target.value;
                  setAudioOutputDeviceId(id);
                  void updateSettings({ audioOutputDeviceId: id || undefined });
                }}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-zinc-200 outline-none disabled:opacity-50"
              >
                <option value="">System Default Audio Output</option>
                {audioDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-zinc-400">
              {audioSinkSupported
                ? 'Routes foreground video audio live to your chosen sound desk, headphone jack, or HDMI output without echoing between Operator and Audience windows.'
                : 'Audio device selection requires Chrome, Edge, or the DullPresenter Desktop App; currently using your OS default audio output.'}
            </p>
          </section>

          {/* Stage Display Layout & Clock */}
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <div className="mb-3 flex items-center gap-2 font-semibold text-zinc-200">
              <Layout className="h-4 w-4 text-sky-400" />
              <span>Stage Display Layout &amp; Clock</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {STAGE_LAYOUT_OPTIONS.map((opt) => {
                const active = (settings.stageLayout ?? 'classic') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setStageLayout(opt.id as StageLayoutMode);
                      void updateSettings({ stageLayout: opt.id });
                    }}
                    className={`rounded-lg border p-2.5 text-left transition ${
                      active
                        ? 'border-sky-400/70 bg-sky-500/15 text-sky-100'
                        : 'border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="font-semibold">{opt.label}</div>
                    <div className="mt-0.5 text-[10px] text-zinc-400">{opt.description}</div>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-zinc-800 pt-3">
              <div className="flex items-center gap-2 font-medium text-zinc-300">
                <Clock className="h-3.5 w-3.5 text-sky-400" />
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
            </div>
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
              Export all songs, notices, presentations, themes, media folders, playlists, and media
              into one <code className="text-zinc-300">.dullpresenter.zip</code> archive.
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
