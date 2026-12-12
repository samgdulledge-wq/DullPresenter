import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Monitor,
  Power,
  Radio,
  RefreshCw,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useLiveStore } from '../../store/useLiveStore';
import { useToastStore } from '../../store/useToastStore';
import type { NdiChannelConfig, NdiStatusSnapshot } from '../../types/models';
import { isDesktopApp } from '../../utils/displayManager';

interface NdiPanelModalProps {
  open: boolean;
  onClose: () => void;
  ndiStatus: NdiStatusSnapshot | null;
  onStatusChange: (status: NdiStatusSnapshot | null) => void;
}

const DEFAULT_AUDIENCE_NDI: NdiChannelConfig = {
  target: 'audience',
  sourceName: 'DullPresenter - Audience',
  width: 1920,
  height: 1080,
  fps: 30,
  alpha: false,
};

const DEFAULT_STAGE_NDI: NdiChannelConfig = {
  target: 'stage',
  sourceName: 'DullPresenter - Stage',
  width: 1280,
  height: 720,
  fps: 30,
  alpha: false,
};

export function NdiPanelModal({
  open,
  onClose,
  ndiStatus,
  onStatusChange,
}: NdiPanelModalProps) {
  const settings = useLibraryStore((s) => s.settings);
  const updateSettings = useLibraryStore((s) => s.updateSettings);
  const broadcastSnapshot = useLiveStore((s) => s.broadcastSnapshot);
  const pushToast = useToastStore((s) => s.push);

  const [audCfg, setAudCfg] = useState<NdiChannelConfig>(
    settings.ndiAudienceConfig ?? DEFAULT_AUDIENCE_NDI,
  );
  const [stgCfg, setStgCfg] = useState<NdiChannelConfig>(
    settings.ndiStageConfig ?? DEFAULT_STAGE_NDI,
  );
  const [busyTarget, setBusyTarget] = useState<'audience' | 'stage' | null>(null);

  const desktop = isDesktopApp();

  const refreshStatus = useCallback(async () => {
    if (!desktop || !window.electronAPI) return;
    const snap = await window.electronAPI.getNdiStatus();
    onStatusChange(snap);
  }, [desktop, onStatusChange]);

  useEffect(() => {
    if (!open) return;
    if (settings.ndiAudienceConfig) setAudCfg(settings.ndiAudienceConfig);
    if (settings.ndiStageConfig) setStgCfg(settings.ndiStageConfig);
    void refreshStatus();
    if (!desktop) return;
    const id = window.setInterval(() => void refreshStatus(), 1500);
    return () => window.clearInterval(id);
  }, [open, desktop, refreshStatus, settings.ndiAudienceConfig, settings.ndiStageConfig]);

  if (!open) return null;

  const handleToggle = async (target: 'audience' | 'stage') => {
    if (!desktop || !window.electronAPI) return;
    const isActive = ndiStatus?.channels[target]?.active;
    const cfg = target === 'audience' ? audCfg : stgCfg;

    setBusyTarget(target);
    try {
      if (isActive) {
        const res = await window.electronAPI.stopNdiOutput(target);
        onStatusChange(res.status);
        pushToast(`Stopped NDI ${target} screen`, 'info', 2200);
      } else {
        await updateSettings(
          target === 'audience' ? { ndiAudienceConfig: cfg } : { ndiStageConfig: cfg },
        );
        const res = await window.electronAPI.startNdiOutput(cfg);
        onStatusChange(res.status);
        if (res.ok) {
          pushToast(`NDI "${cfg.sourceName}" is live on your network!`, 'success', 3500);
          setTimeout(() => broadcastSnapshot(), 400);
        } else {
          pushToast(`Could not start NDI: ${res.error ?? 'Unknown error'}`, 'error', 5000);
        }
      }
    } catch (err) {
      pushToast(`NDI error: ${(err as Error).message}`, 'error');
    } finally {
      setBusyTarget(null);
    }
  };

  const renderChannelCard = (
    target: 'audience' | 'stage',
    cfg: NdiChannelConfig,
    setCfg: React.Dispatch<React.SetStateAction<NdiChannelConfig>>,
  ) => {
    const chStatus = ndiStatus?.channels[target];
    const active = Boolean(chStatus?.active);
    const busy = busyTarget === target;
    const Icon = target === 'audience' ? Monitor : Tv;

    return (
      <div
        className={`rounded-xl border p-4 transition ${
          active
            ? 'border-cyan-500/50 bg-cyan-950/20'
            : 'border-zinc-800 bg-zinc-900/60'
        }`}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon className={`h-4 w-4 ${active ? 'text-cyan-400' : 'text-zinc-400'}`} />
            <div>
              <div className="text-xs font-bold text-zinc-100">
                {target === 'audience' ? 'Audience NDI Screen' : 'Stage Display NDI Screen'}
              </div>
              <div className="text-[10px] text-zinc-500">
                {active
                  ? `Broadcasting ${chStatus?.width}×${chStatus?.height} @ ${chStatus?.fps}fps${
                      chStatus?.alpha ? ' (BGRA Alpha)' : ''
                    }`
                  : 'Off — click Start to broadcast over LAN'}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!desktop || !ndiStatus?.runtimeAvailable || busy}
            onClick={() => void handleToggle(target)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-40 ${
              active
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : 'bg-cyan-500 text-zinc-950 hover:bg-cyan-400'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {busy ? 'Working...' : active ? 'Stop NDI' : 'Start NDI'}
          </button>
        </div>

        {/* Live Viewer Telemetry */}
        {active && chStatus && (
          <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-cyan-500/30 bg-zinc-950/70 px-3 py-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-cyan-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
              LIVE
            </span>
            <span className="inline-flex items-center gap-1 text-zinc-300">
              <Users className="h-3.5 w-3.5 text-zinc-400" />
              {chStatus.connections} receiver{chStatus.connections === 1 ? '' : 's'} connected
            </span>
            <span className="ml-auto font-mono text-[10px] text-zinc-500">
              {chStatus.framesSent} frames sent
            </span>
          </div>
        )}

        {/* Channel Configuration */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <label className="mb-1 block text-[11px] text-zinc-400">NDI Source Name</label>
            <input
              disabled={active}
              value={cfg.sourceName}
              onChange={(e) => setCfg((prev) => ({ ...prev, sourceName: e.target.value }))}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-cyan-500/60 disabled:opacity-55"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-zinc-400">Resolution</label>
            <select
              disabled={active}
              value={`${cfg.width}x${cfg.height}`}
              onChange={(e) => {
                const [w, h] = e.target.value.split('x').map(Number);
                setCfg((prev) => ({ ...prev, width: w, height: h }));
              }}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200 outline-none disabled:opacity-55"
            >
              <option value="1920x1080">1920×1080 (1080p)</option>
              <option value="1280x720">1280×720 (720p)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-zinc-400">Frame Rate</label>
            <select
              disabled={active}
              value={cfg.fps}
              onChange={(e) => setCfg((prev) => ({ ...prev, fps: Number(e.target.value) }))}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200 outline-none disabled:opacity-55"
            >
              <option value={30}>30 fps (Smooth)</option>
              <option value={60}>60 fps (High Motion)</option>
            </select>
          </div>

          {target === 'audience' && (
            <div className="flex items-end">
              <label
                className={`flex w-full cursor-pointer items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px] ${
                  active ? 'opacity-55' : ''
                }`}
                title="Output transparent BGRA alpha channel when background is cleared (F3) — great for lower-thirds in OBS/vMix"
              >
                <span className="text-zinc-300">Alpha Key/Fill</span>
                <input
                  type="checkbox"
                  disabled={active}
                  checked={cfg.alpha}
                  onChange={(e) => setCfg((prev) => ({ ...prev, alpha: e.target.checked }))}
                  className="accent-cyan-400"
                />
              </label>
            </div>
          )}
        </div>

        {chStatus?.error && (
          <p className="mt-2 text-[11px] text-rose-400">Error: {chStatus.error}</p>
        )}
      </div>
    );
  };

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
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-zinc-100">NDI Network Screens</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {desktop && (
              <button
                type="button"
                onClick={() => void refreshStatus()}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                title="Refresh NDI status"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="max-h-[78vh] space-y-4 overflow-y-auto p-5 text-xs">
          {/* Runtime Status Banner */}
          {!desktop ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <div className="font-semibold">Desktop App Required for NDI Output</div>
                <p className="mt-1 text-[11px] text-amber-200/80">
                  Browser security sandboxes don&apos;t allow raw NDI UDP/TCP network video
                  broadcasting. Launch the Windows desktop app (<code>DullPresenter.exe</code>) to
                  broadcast NDI screens over your network.
                </p>
              </div>
            </div>
          ) : ndiStatus?.runtimeAvailable ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-emerald-200">NDI Runtime Detected &amp; Ready</div>
                <div className="mt-0.5 truncate font-mono text-[10px] text-emerald-300/80">
                  {ndiStatus.runtimeVersion}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <div className="flex-1">
                <div className="font-semibold">NDI Runtime Not Found</div>
                <p className="mt-1 text-[11px] text-rose-200/80">
                  {ndiStatus?.runtimeError ||
                    'Install the free NDI Tools (includes NDI Runtime & Studio Monitor) from ndi.video, then click Refresh.'}
                </p>
                <button
                  type="button"
                  onClick={() => void window.electronAPI?.openExternalUrl('https://ndi.video/tools/')}
                  className="mt-2 inline-flex items-center gap-1 rounded-md bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30"
                >
                  <ExternalLink className="h-3 w-3" /> Get Free NDI Tools
                </button>
              </div>
            </div>
          )}

          {/* Audience & Stage NDI Channels */}
          {renderChannelCard('audience', audCfg, setAudCfg)}
          {renderChannelCard('stage', stgCfg, setStgCfg)}

          <p className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 text-[11px] text-zinc-400">
            <strong className="text-zinc-200">Easy Testing Tip:</strong> Start an NDI screen above,
            then open <strong>NDI Studio Monitor</strong> (or OBS with DistroAV/NDI) on this PC or
            another device on your LAN and choose{' '}
            <code className="text-cyan-300">{audCfg.sourceName}</code>. With{' '}
            <em>Alpha Key/Fill</em> enabled, press <kbd className="rounded bg-zinc-800 px-1">F3</kbd>{' '}
            (Clear BG) to key transparent lower-third lyrics over live cameras.
          </p>
        </div>
      </div>
    </div>
  );
}
