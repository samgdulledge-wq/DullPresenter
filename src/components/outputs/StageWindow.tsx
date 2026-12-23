import { AlertTriangle, Clock, Film, Maximize2, Minimize2, Timer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveStore } from '../../store/useLiveStore';
import { syncBus } from '../../sync/broadcastSync';
import type {
  LiveOutputState,
  StageLayoutMode,
  StageTimerState,
  VideoTelemetry,
} from '../../types/models';
import { isDesktopApp } from '../../utils/displayManager';
import { formatDuration } from '../../utils/hash';
import { StageRenderer } from '../stage/StageRenderer';

export const STAGE_LAYOUT_OPTIONS: {
  id: StageLayoutMode;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'classic',
    label: 'Classic Text + Next',
    shortLabel: 'Classic Text',
    description: 'High-contrast large lyrics/notes for Current & Next slide',
  },
  {
    id: 'mirror-both',
    label: 'Main Screen + Next Visual',
    shortLabel: 'Mirror + Next',
    description: 'Exact image of what is on the main screen alongside the exact next slide',
  },
  {
    id: 'mirror-current',
    label: 'Full Main Screen Mirror',
    shortLabel: 'Full Mirror',
    description: 'Full-frame exact image of the main audience screen with top clock & timer HUD',
  },
  {
    id: 'speaker-notes',
    label: 'Speaker Notes + Visuals',
    shortLabel: 'Speaker Notes',
    description: 'Visual current & next thumbnails at top with extra-large speaker notes below',
  },
];

export function computeTimerDisplay(timer: StageTimerState, nowMs: number): {
  formatted: string;
  isWarning: boolean;
  isOvertime: boolean;
} {
  const runningDelta = timer.running && timer.startedAtMs ? (nowMs - timer.startedAtMs) / 1000 : 0;
  const elapsed = Math.max(0, timer.accumulatedSeconds + runningDelta);

  if (timer.mode === 'elapsed') {
    const mins = Math.floor(elapsed / 60);
    const secs = Math.floor(elapsed % 60);
    return {
      formatted: `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`,
      isWarning: false,
      isOvertime: false,
    };
  }

  const remaining = timer.durationSeconds - elapsed;
  const isOvertime = remaining < 0;
  const absSecs = Math.abs(Math.ceil(remaining));
  const mins = Math.floor(absSecs / 60);
  const secs = absSecs % 60;
  return {
    formatted: `${isOvertime ? '-' : ''}${mins.toString().padStart(2, '0')}:${secs
      .toString()
      .padStart(2, '0')}`,
    isWarning: !isOvertime && remaining <= 60 && (timer.running || elapsed > 0),
    isOvertime,
  };
}

interface StageDisplayViewProps {
  live: LiveOutputState;
  videoTelemetry: VideoTelemetry;
  compact?: boolean;
}

export function StageDisplayView({ live, videoTelemetry, compact = false }: StageDisplayViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const layout: StageLayoutMode = live.stageLayout ?? 'classic';

  const clockStr = new Date(nowMs).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: compact ? undefined : '2-digit',
    hour12: !live.clock24h,
  });

  const timerInfo = computeTimerDisplay(live.stageTimer, nowMs);
  const showTimer =
    live.stageTimer.running ||
    live.stageTimer.accumulatedSeconds > 0 ||
    live.stageTimer.mode === 'countdown';

  const currentHeading = live.foregroundVideo
    ? `VIDEO • ${live.foregroundVideo.title}`
    : live.slide?.kind === 'lyric'
      ? `${live.slide.songTitle} — ${live.slide.sectionLabel} (${live.slide.slideIndex + 1}/${live.slide.totalSlides})`
      : live.slide?.kind === 'notice'
        ? `${live.slide.deckTitle} — ${live.slide.slide.name} (${live.slide.slideIndex + 1}/${live.slide.totalSlides})`
        : live.slide?.kind === 'presentation'
          ? `${live.slide.deckTitle} — Slide ${live.slide.slideIndex + 1}/${live.slide.totalSlides}${
              live.slide.maxBuildStep > 0
                ? ` • Step ${live.slide.buildStep}/${live.slide.maxBuildStep}`
                : ''
            }`
          : 'STANDBY (SCREEN BLANK)';

  const remainingVideo =
    live.foregroundVideo && videoTelemetry.duration > 0
      ? Math.max(0, videoTelemetry.duration - videoTelemetry.currentTime)
      : null;

  // Build synthetic LiveOutputState representing the exact visual appearance of the NEXT slide
  const nextVisualState = useMemo<LiveOutputState | null>(() => {
    const previewSlide = live.nextSlide?.previewSlide;
    if (!previewSlide) return null;
    return {
      ...live,
      transitionMs: 0,
      background:
        live.nextSlide?.previewBackground !== undefined
          ? live.nextSlide.previewBackground
          : previewSlide.kind === 'lyric'
            ? live.background
            : null,
      slide: previewSlide,
      foregroundVideo: null,
    };
  }, [live]);

  const speakerNotesText =
    live.slide?.kind === 'lyric'
      ? live.slide.notes || live.slide.text
      : live.slide?.kind === 'notice' || live.slide?.kind === 'presentation'
        ? live.slide.slide.notes ||
          live.slide.slide.elements
            .filter((e) => e.type === 'text')
            .map((e) => (e.type === 'text' ? e.text : ''))
            .join('\n') ||
          live.slide.slide.name
        : '';

  const renderTopBar = () => (
    <div
      className={`flex shrink-0 items-center justify-between border-b border-zinc-800 ${
        compact ? 'mb-1.5 pb-1' : 'mb-4 pb-3'
      }`}
    >
      <div className="min-w-0 flex-1 pr-2">
        <div
          className={`truncate font-semibold uppercase tracking-wider text-zinc-400 ${
            compact ? 'text-[9px]' : 'text-lg'
          }`}
        >
          {currentHeading}
        </div>
      </div>

      <div className={`flex shrink-0 items-center ${compact ? 'gap-2' : 'gap-6'}`}>
        {showTimer && (
          <div
            className={`flex items-center gap-1 font-mono font-bold tabular-nums ${
              timerInfo.isOvertime
                ? 'text-rose-400'
                : timerInfo.isWarning
                  ? 'text-amber-400'
                  : 'text-emerald-400'
            } ${compact ? 'text-[10px]' : 'text-3xl sm:text-4xl'}`}
          >
            <Timer className={compact ? 'h-2.5 w-2.5' : 'h-7 w-7'} />
            {timerInfo.formatted}
          </div>
        )}
        <div
          className={`flex items-center gap-1 font-mono font-semibold text-zinc-200 tabular-nums ${
            compact ? 'text-[10px]' : 'text-3xl sm:text-4xl'
          }`}
        >
          <Clock className={compact ? 'h-2.5 w-2.5 text-zinc-500' : 'h-7 w-7 text-zinc-500'} />
          {clockStr}
        </div>
      </div>
    </div>
  );

  const renderAlertBanner = () =>
    live.stageAlert ? (
      <div
        className={`flex shrink-0 items-center justify-center gap-2 rounded-lg border border-rose-500/70 bg-rose-600/25 font-bold text-rose-100 ${
          compact ? 'mb-1.5 px-2 py-0.5 text-[10px]' : 'mb-4 px-5 py-3 text-2xl sm:text-3xl'
        }`}
      >
        <AlertTriangle
          className={
            compact ? 'h-3 w-3 shrink-0 text-rose-400' : 'h-7 w-7 shrink-0 text-rose-400'
          }
        />
        <span className="truncate">{live.stageAlert}</span>
      </div>
    ) : null;

  const renderVisualFrame = (
    state: LiveOutputState | null,
    fallbackText: string,
    staticPreview: boolean,
  ) => {
    const hasContent =
      state && (state.slide || state.background || state.foregroundVideo);
    return (
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg bg-black">
        {hasContent && state ? (
          <div className="aspect-video max-h-full w-full overflow-hidden rounded-md border border-zinc-800/80 bg-black shadow-inner">
            <StageRenderer
              live={state}
              role="preview"
              authoritativeVideo={false}
              muteVideo
              staticPreview={staticPreview}
            />
          </div>
        ) : (
          <div
            className={`px-3 text-center text-zinc-600 italic ${
              compact ? 'text-[9px]' : 'text-xl'
            }`}
          >
            {fallbackText}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`flex h-full w-full flex-col bg-black text-white select-none ${
        compact ? 'p-2 text-[10px]' : 'p-5 sm:p-7'
      }`}
    >
      {renderTopBar()}
      {renderAlertBanner()}

      {/* LAYOUT 1: MAIN SCREEN + NEXT VISUAL MIRROR */}
      {layout === 'mirror-both' && (
        <div className={`grid min-h-0 flex-1 grid-cols-12 ${compact ? 'gap-1.5' : 'gap-5'}`}>
          <div
            className={`col-span-7 flex min-h-0 flex-col rounded-xl border border-emerald-500/35 bg-zinc-950/90 ${
              compact ? 'p-1.5' : 'rounded-2xl p-4'
            }`}
          >
            <div
              className={`flex shrink-0 items-center justify-between font-semibold uppercase tracking-widest text-emerald-400 ${
                compact ? 'mb-1 text-[7px]' : 'mb-2.5 text-sm'
              }`}
            >
              <span>Live Main Screen</span>
              {remainingVideo !== null && (
                <span className="font-mono text-amber-300">
                  -{formatDuration(remainingVideo)}
                </span>
              )}
            </div>
            {renderVisualFrame(live, 'Main screen is blank', false)}
          </div>

          <div
            className={`col-span-5 flex min-h-0 flex-col rounded-xl border border-amber-500/30 bg-zinc-950/70 ${
              compact ? 'p-1.5' : 'rounded-2xl p-4'
            }`}
          >
            <div
              className={`shrink-0 truncate font-semibold uppercase tracking-widest text-amber-400/90 ${
                compact ? 'mb-1 text-[7px]' : 'mb-2.5 text-sm'
              }`}
            >
              Next: {live.nextSlide?.label ?? '—'}
            </div>
            {renderVisualFrame(
              nextVisualState,
              live.nextSlide?.text ?? 'No upcoming slide',
              true,
            )}
          </div>
        </div>
      )}

      {/* LAYOUT 2: FULL MAIN SCREEN MIRROR */}
      {layout === 'mirror-current' && (
        <div
          className={`flex min-h-0 flex-1 flex-col rounded-xl border border-emerald-500/30 bg-zinc-950/80 ${
            compact ? 'p-1' : 'rounded-2xl p-3'
          }`}
        >
          {renderVisualFrame(live, 'Main screen is currently blank', false)}
        </div>
      )}

      {/* LAYOUT 3: SPEAKER NOTES + VISUAL CURRENT/NEXT THUMBNAILS */}
      {layout === 'speaker-notes' && (
        <div className={`flex min-h-0 flex-1 flex-col ${compact ? 'gap-1.5' : 'gap-4'}`}>
          <div
            className={`grid min-h-0 flex-[44] grid-cols-2 ${compact ? 'gap-1.5' : 'gap-4'}`}
          >
            <div
              className={`flex min-h-0 flex-col rounded-xl border border-emerald-500/35 bg-zinc-950/90 ${
                compact ? 'p-1' : 'p-3'
              }`}
            >
              <div
                className={`shrink-0 font-semibold uppercase tracking-widest text-emerald-400 ${
                  compact ? 'mb-0.5 text-[7px]' : 'mb-1.5 text-xs'
                }`}
              >
                On Screen Now
              </div>
              {renderVisualFrame(live, 'Blank', false)}
            </div>

            <div
              className={`flex min-h-0 flex-col rounded-xl border border-amber-500/30 bg-zinc-950/70 ${
                compact ? 'p-1' : 'p-3'
              }`}
            >
              <div
                className={`shrink-0 truncate font-semibold uppercase tracking-widest text-amber-400/90 ${
                  compact ? 'mb-0.5 text-[7px]' : 'mb-1.5 text-xs'
                }`}
              >
                Next: {live.nextSlide?.label ?? '—'}
              </div>
              {renderVisualFrame(nextVisualState, live.nextSlide?.text ?? '—', true)}
            </div>
          </div>

          <div
            className={`flex min-h-0 flex-[56] flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/95 ${
              compact ? 'px-2 py-1' : 'rounded-2xl p-6'
            }`}
          >
            <div
              className={`shrink-0 font-semibold uppercase tracking-widest text-sky-400 ${
                compact ? 'mb-0.5 text-[7px]' : 'mb-2 text-sm'
              }`}
            >
              Speaker Notes / Cue Text
            </div>
            <div
              className={`min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap font-medium text-zinc-100 ${
                compact
                  ? 'line-clamp-3 text-[9px] leading-tight'
                  : 'text-2xl leading-relaxed sm:text-3xl lg:text-4xl'
              }`}
            >
              {speakerNotesText || (
                <span className="text-zinc-600 italic">No speaker notes on current slide</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* LAYOUT 4 (DEFAULT): CLASSIC HIGH-CONTRAST TEXT + NEXT */}
      {layout === 'classic' && (
        <>
          <div
            className={`flex min-h-0 flex-[60] flex-col justify-center overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-950/90 ${
              compact ? 'px-2 py-1.5' : 'rounded-2xl p-8'
            }`}
          >
            <div
              className={`shrink-0 font-semibold uppercase tracking-widest text-emerald-400 ${
                compact ? 'mb-0.5 text-[8px]' : 'mb-3 text-sm'
              }`}
            >
              Current Slide
            </div>

            {live.foregroundVideo ? (
              <div className="flex flex-col items-center justify-center gap-1 text-center">
                <Film className={compact ? 'h-4 w-4 text-amber-400' : 'h-14 w-14 text-amber-400'} />
                <div
                  className={`truncate font-bold text-white ${compact ? 'text-[11px]' : 'text-4xl'}`}
                >
                  {live.foregroundVideo.title}
                </div>
                {remainingVideo !== null && (
                  <div
                    className={`font-mono text-amber-300 ${compact ? 'text-[10px]' : 'text-3xl'}`}
                  >
                    Remaining: {formatDuration(remainingVideo)}
                  </div>
                )}
              </div>
            ) : live.slide?.kind === 'lyric' ? (
              <div
                className={`whitespace-pre-wrap text-center font-bold text-white ${
                  compact
                    ? 'line-clamp-3 text-[11px] leading-tight'
                    : 'text-4xl leading-snug sm:text-5xl lg:text-6xl'
                }`}
              >
                {live.slide.text}
              </div>
            ) : live.slide?.kind === 'notice' || live.slide?.kind === 'presentation' ? (
              <div className="overflow-hidden text-center">
                <div
                  className={`truncate font-bold ${
                    live.slide.kind === 'presentation' ? 'text-violet-300' : 'text-sky-300'
                  } ${compact ? 'text-[11px] leading-tight' : 'text-4xl'}`}
                >
                  {live.slide.kind === 'presentation'
                    ? live.slide.slide.name
                    : `Notice: ${live.slide.slide.name}`}
                </div>
                <div
                  className={`whitespace-pre-wrap text-zinc-300 ${
                    compact
                      ? 'mt-0.5 line-clamp-2 text-[9px] leading-tight'
                      : 'mt-3 line-clamp-5 text-2xl'
                  }`}
                >
                  {live.slide.slide.notes
                    ? `Notes: ${live.slide.slide.notes}`
                    : live.slide.slide.elements
                        .filter((e) => e.type === 'text')
                        .map((e) => (e.type === 'text' ? e.text : ''))
                        .join(' • ')
                        .slice(0, 220) || 'Graphic / Image Slide'}
                </div>
              </div>
            ) : (
              <div
                className={`text-center text-zinc-600 italic ${compact ? 'text-[10px]' : 'text-3xl'}`}
              >
                No active slide on screen
              </div>
            )}
          </div>

          <div
            className={`flex min-h-0 flex-[40] flex-col justify-center overflow-hidden rounded-xl border border-zinc-800/70 bg-zinc-950/50 ${
              compact ? 'mt-1.5 px-2 py-1' : 'mt-5 rounded-2xl p-6'
            }`}
          >
            <div
              className={`shrink-0 truncate font-semibold uppercase tracking-widest text-amber-400/90 ${
                compact ? 'mb-0.5 text-[8px]' : 'mb-2 text-sm'
              }`}
            >
              Next: {live.nextSlide?.label ?? '—'}
            </div>
            <div
              className={`whitespace-pre-wrap text-center font-semibold text-amber-200/90 ${
                compact
                  ? 'line-clamp-2 text-[10px] leading-tight'
                  : 'text-2xl leading-snug sm:text-3xl lg:text-4xl'
              }`}
            >
              {live.nextSlide?.text ?? '—'}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function StageWindow() {
  const live = useLiveStore((s) => s.live);
  const videoTelemetry = useLiveStore((s) => s.videoTelemetry);
  const applyExternalSnapshot = useLiveStore((s) => s.applyExternalSnapshot);
  const handleVideoTelemetry = useLiveStore((s) => s.handleVideoTelemetry);

  const isNdiMode = new URLSearchParams(window.location.search).get('ndi') === '1';

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mouseActive, setMouseActive] = useState(false);

  useEffect(() => {
    document.title = isNdiMode ? 'DullPresenter — NDI Stage' : 'DullPresenter — Stage Display';
  }, [isNdiMode]);

  useEffect(() => {
    const unsub = syncBus.subscribe((msg) => {
      if (msg.type === 'LIVE_STATE_SNAPSHOT') {
        applyExternalSnapshot(msg.state);
      } else if (msg.type === 'VIDEO_TELEMETRY') {
        handleVideoTelemetry(msg.telemetry);
      } else if (!isNdiMode && msg.type === 'HEARTBEAT_PING') {
        syncBus.post({ type: 'HEARTBEAT_PONG', from: 'stage' });
      }
    });

    if (!isNdiMode) {
      syncBus.post({ type: 'HEARTBEAT_PONG', from: 'stage' });
    }
    syncBus.post({ type: 'REQUEST_STATE_SYNC', sender: 'stage' });

    const interval = !isNdiMode
      ? window.setInterval(() => {
          syncBus.post({ type: 'HEARTBEAT_PONG', from: 'stage' });
        }, 1500)
      : null;

    return () => {
      unsub();
      if (interval !== null) window.clearInterval(interval);
    };
  }, [applyExternalSnapshot, handleVideoTelemetry, isNdiMode]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    let tid: number | undefined;
    const onMove = () => {
      setMouseActive(true);
      if (tid) window.clearTimeout(tid);
      tid = window.setTimeout(() => setMouseActive(false), 2200);
    };
    window.addEventListener('mousemove', onMove);
    return () => {
      window.removeEventListener('mousemove', onMove);
      if (tid) window.clearTimeout(tid);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (isDesktopApp() && window.electronAPI) {
        const next = await window.electronAPI.toggleFullscreen();
        setIsFullscreen(next);
        return;
      }
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // Ignore
    }
  }, []);

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden bg-black ${
        isFullscreen && !mouseActive ? 'cursor-none' : ''
      }`}
    >
      <StageDisplayView live={live} videoTelemetry={videoTelemetry} />
      {!isNdiMode && mouseActive && (
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          className="absolute right-4 bottom-4 z-50 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-zinc-200 shadow-lg hover:bg-zinc-800"
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Stage'}
        </button>
      )}
    </div>
  );
}
