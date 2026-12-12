import { Maximize2, Minimize2, Volume2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useLiveStore } from '../../store/useLiveStore';
import { syncBus } from '../../sync/broadcastSync';
import type { VideoEndAction, VideoTelemetry } from '../../types/models';
import { isDesktopApp } from '../../utils/displayManager';
import { StageRenderer } from '../stage/StageRenderer';

export function AudienceWindow() {
  const live = useLiveStore((s) => s.live);
  const applyExternalSnapshot = useLiveStore((s) => s.applyExternalSnapshot);

  const params = new URLSearchParams(window.location.search);
  const isNdiMode = params.get('ndi') === '1';
  const isAlphaMode = isNdiMode && params.get('alpha') === '1';

  const desktopMode = isDesktopApp();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(desktopMode || isNdiMode);
  const [showOverlayHint, setShowOverlayHint] = useState(!desktopMode && !isNdiMode);
  const [mouseActive, setMouseActive] = useState(false);

  useEffect(() => {
    document.title = isNdiMode ? 'DullPresenter — NDI Audience' : 'DullPresenter — Audience Output';
    if (isAlphaMode) {
      document.documentElement.style.background = 'transparent';
      document.body.style.background = 'transparent';
    }
    if (desktopMode && !isNdiMode && window.electronAPI) {
      void window.electronAPI.isFullscreen().then((fs) => {
        setIsFullscreen(fs);
        if (fs) setShowOverlayHint(false);
      });
    }
  }, [desktopMode, isNdiMode, isAlphaMode]);

  // Subscribe to Operator live state & heartbeats
  useEffect(() => {
    const unsub = syncBus.subscribe((msg) => {
      if (msg.type === 'LIVE_STATE_SNAPSHOT') {
        applyExternalSnapshot(msg.state);
      } else if (!isNdiMode && msg.type === 'HEARTBEAT_PING') {
        syncBus.post({ type: 'HEARTBEAT_PONG', from: 'audience', audioUnlocked });
      }
    });

    if (!isNdiMode) {
      syncBus.post({ type: 'HEARTBEAT_PONG', from: 'audience', audioUnlocked });
    }
    syncBus.post({ type: 'REQUEST_STATE_SYNC', sender: 'audience' });

    const interval = !isNdiMode
      ? window.setInterval(() => {
          syncBus.post({ type: 'HEARTBEAT_PONG', from: 'audience', audioUnlocked });
        }, 1500)
      : null;

    return () => {
      unsub();
      if (interval !== null) window.clearInterval(interval);
    };
  }, [applyExternalSnapshot, audioUnlocked, isNdiMode]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      if (document.fullscreenElement) {
        setShowOverlayHint(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Auto-hide cursor & controls during live projection
  useEffect(() => {
    let timeoutId: number | undefined;
    const onMove = () => {
      setMouseActive(true);
      if (timeoutId) window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => setMouseActive(false), 2200);
    };
    window.addEventListener('mousemove', onMove);
    return () => {
      window.removeEventListener('mousemove', onMove);
      if (timeoutId) window.clearTimeout(timeoutId);
    };
  }, []);

  const unlockAudioAndFullscreen = useCallback(async () => {
    try {
      // Unlock Web Audio context so unmuted foreground videos play cleanly without browser blocks
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        await ctx.resume();
        void ctx.close();
      }
    } catch {
      // Ignore
    }
    setAudioUnlocked(true);
    setShowOverlayHint(false);
    syncBus.post({ type: 'HEARTBEAT_PONG', from: 'audience', audioUnlocked: true });

    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // User can press F11 / Fullscreen manually if blocked
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    setAudioUnlocked(true);
    setShowOverlayHint(false);
    try {
      if (isDesktopApp() && window.electronAPI) {
        const next = await window.electronAPI.toggleFullscreen();
        setIsFullscreen(next);
        return;
      }
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleFullscreen]);

  const handleVideoTelemetry = useCallback((telemetry: VideoTelemetry) => {
    syncBus.post({ type: 'VIDEO_TELEMETRY', telemetry });
  }, []);

  const handleVideoEnded = useCallback((mediaId: string, endAction: VideoEndAction) => {
    syncBus.post({ type: 'VIDEO_ENDED', mediaId, endAction });
  }, []);

  const isBlank = !live.background && !live.slide && !live.foregroundVideo;

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden ${
        isAlphaMode ? 'bg-transparent' : 'bg-black'
      } ${(isFullscreen && !mouseActive) || isNdiMode ? 'cursor-none' : ''}`}
    >
      <StageRenderer
        live={live}
        role="audience"
        authoritativeVideo={!isNdiMode}
        muteVideo={isNdiMode}
        transparentBase={isAlphaMode}
        onAudioUnlockChange={setAudioUnlocked}
        onVideoTelemetry={handleVideoTelemetry}
        onVideoEnded={handleVideoEnded}
      />

      {/* First-launch guidance banner (disappears once clicked or when a cue goes live in fullscreen) */}
      {!isNdiMode && showOverlayHint && !isFullscreen && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
          <div className="mx-4 max-w-md rounded-2xl border border-zinc-700/80 bg-zinc-900/95 p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Maximize2 className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-semibold text-zinc-100">Audience Projector Output</h1>
            <p className="mt-2 text-sm text-zinc-400">
              Drag this window onto your projector display, then click below to go fullscreen and
              enable video audio.
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => void unlockAudioAndFullscreen()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
              >
                <Volume2 className="h-4 w-4" />
                Enter Fullscreen &amp; Enable Audio
              </button>
              <button
                type="button"
                onClick={() => {
                  setAudioUnlocked(true);
                  setShowOverlayHint(false);
                }}
                className="rounded-lg border border-zinc-700 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800"
              >
                Keep Windowed (Dismiss)
              </button>
            </div>
            {isBlank && (
              <p className="mt-4 text-xs text-zinc-500">
                Waiting for cues from Operator Console...
              </p>
            )}
          </div>
        </div>
      )}

      {/* Subtle hover controls */}
      {!isNdiMode && !showOverlayHint && mouseActive && (
        <div className="absolute top-3 right-3 z-50 flex items-center gap-2 rounded-lg border border-zinc-800/90 bg-zinc-950/85 px-2.5 py-1.5 shadow-lg backdrop-blur">
          {!audioUnlocked && (
            <button
              type="button"
              onClick={() => setAudioUnlocked(true)}
              className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/30"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Enable Audio
            </button>
          )}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
            title="Toggle Fullscreen (F)"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" /> Exit
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" /> Fullscreen
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => window.close()}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            title="Close Audience Window"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
