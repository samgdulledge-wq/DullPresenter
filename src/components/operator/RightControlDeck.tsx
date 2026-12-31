import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Film,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Send,
  Timer,
  Type,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useLiveStore } from '../../store/useLiveStore';
import type { PanelSide, StageLayoutMode, VideoEndAction } from '../../types/models';
import { formatDuration } from '../../utils/hash';
import { getActiveUserProfile } from '../../utils/userProfiles';
import { STAGE_LAYOUT_OPTIONS, StageDisplayView } from '../outputs/StageWindow';
import { StageRenderer } from '../stage/StageRenderer';

interface RightControlDeckProps {
  width?: number;
  side?: PanelSide;
}

export function RightControlDeck({ width, side = 'right' }: RightControlDeckProps) {
  const live = useLiveStore((s) => s.live);
  const audienceConnected = useLiveStore((s) => s.audienceConnected);
  const audienceAudioUnlocked = useLiveStore((s) => s.audienceAudioUnlocked);
  const videoTelemetry = useLiveStore((s) => s.videoTelemetry);

  const settings = useLibraryStore((s) => s.settings);
  const updateSettings = useLibraryStore((s) => s.updateSettings);
  const updateActiveProfileLayout = useLibraryStore((s) => s.updateActiveProfileLayout);

  const activeProfile = getActiveUserProfile(settings);
  const layout = activeProfile.layout;

  const clearAll = useLiveStore((s) => s.clearAll);
  const clearSlide = useLiveStore((s) => s.clearSlide);
  const clearBackground = useLiveStore((s) => s.clearBackground);
  const clearVideo = useLiveStore((s) => s.clearVideo);

  const sendVideoCommand = useLiveStore((s) => s.sendVideoCommand);
  const setForegroundVideoEndAction = useLiveStore((s) => s.setForegroundVideoEndAction);
  const handleVideoTelemetry = useLiveStore((s) => s.handleVideoTelemetry);
  const handleVideoEnded = useLiveStore((s) => s.handleVideoEnded);

  const setStageAlert = useLiveStore((s) => s.setStageAlert);
  const setStageLayout = useLiveStore((s) => s.setStageLayout);
  const configureStageTimer = useLiveStore((s) => s.configureStageTimer);
  const startStageTimer = useLiveStore((s) => s.startStageTimer);
  const pauseStageTimer = useLiveStore((s) => s.pauseStageTimer);
  const resetStageTimer = useLiveStore((s) => s.resetStageTimer);

  const [alertInput, setAlertInput] = useState('');
  // Default local video audio ON when Audience window is closed (e.g., single-screen rehearsal or NDI-only mode)
  const [previewAudioOn, setPreviewAudioOn] = useState(true);

  const fg = live.foregroundVideo;
  const duration = videoTelemetry.duration || 0;
  const currentTime = Math.min(duration || videoTelemetry.currentTime, videoTelemetry.currentTime);
  const remaining = duration > 0 ? Math.max(0, duration - currentTime) : 0;

  const currentStageLayoutOpt =
    STAGE_LAYOUT_OPTIONS.find((opt) => opt.id === (live.stageLayout ?? 'classic')) ??
    STAGE_LAYOUT_OPTIONS[0];

  return (
    <aside
      style={width ? { width } : undefined}
      className={`flex h-full shrink-0 flex-col overflow-y-auto bg-zinc-950 p-3 select-none ${
        side === 'left' ? 'border-r border-zinc-800' : 'border-l border-zinc-800'
      } ${width ? '' : 'w-76 xl:w-84'}`}
    >
      {/* Live Audience Preview Monitor + Clear Layer Bar */}
      <div data-tour="audience-deck">
        <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Audience Output
        </span>
        <div className="flex items-center gap-2">
          {!audienceConnected && fg && (
            <button
              type="button"
              onClick={() => setPreviewAudioOn((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                previewAudioOn
                  ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
              }`}
              title="Toggle local video sound while Audience window is closed"
            >
              {previewAudioOn ? (
                <Volume2 className="h-3 w-3 text-emerald-400" />
              ) : (
                <VolumeX className="h-3 w-3" />
              )}
              {previewAudioOn ? 'Sound ON' : 'Muted'}
            </button>
          )}
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              audienceConnected
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-zinc-800 text-zinc-500'
            }`}
          >
            {audienceConnected ? 'LIVE' : 'PREVIEW'}
          </span>
        </div>
      </div>

      <div className="aspect-video w-full overflow-hidden rounded-xl border border-zinc-800 bg-black shadow-inner">
        <StageRenderer
          live={live}
          role="preview"
          authoritativeVideo={!audienceConnected}
          muteVideo={audienceConnected ? true : !previewAudioOn}
          onVideoTelemetry={handleVideoTelemetry}
          onVideoEnded={handleVideoEnded}
        />
      </div>

      {/* Independent Clear Layer Bar */}
      <div className="mt-2.5 grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={clearAll}
          className="flex flex-col items-center justify-center gap-0.5 rounded-lg border border-rose-500/40 bg-rose-500/15 py-1.5 text-[10px] font-bold text-rose-200 transition hover:bg-rose-500 hover:text-white"
          title="Clear All Layers to Black (F1 / Esc)"
        >
          <XCircle className="h-3.5 w-3.5" />
          <span>Clear All</span>
        </button>
        <button
          type="button"
          onClick={clearSlide}
          disabled={!live.slide}
          className="flex flex-col items-center justify-center gap-0.5 rounded-lg border border-zinc-800 bg-zinc-900 py-1.5 text-[10px] font-semibold text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 disabled:opacity-35"
          title="Clear Slide/Lyrics Only (F2)"
        >
          <Type className="h-3.5 w-3.5 text-sky-400" />
          <span>Slide</span>
        </button>
        <button
          type="button"
          onClick={clearBackground}
          disabled={!live.background}
          className="flex flex-col items-center justify-center gap-0.5 rounded-lg border border-zinc-800 bg-zinc-900 py-1.5 text-[10px] font-semibold text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 disabled:opacity-35"
          title="Clear Background Only (F3)"
        >
          <Layers className="h-3.5 w-3.5 text-violet-400" />
          <span>BG</span>
        </button>
        <button
          type="button"
          onClick={clearVideo}
          disabled={!live.foregroundVideo}
          className="flex flex-col items-center justify-center gap-0.5 rounded-lg border border-zinc-800 bg-zinc-900 py-1.5 text-[10px] font-semibold text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 disabled:opacity-35"
          title="Clear Foreground Video (F4)"
        >
          <Film className="h-3.5 w-3.5 text-amber-400" />
          <span>Video</span>
        </button>
      </div>
      </div>

      {/* Foreground Video Transport Deck */}
      {fg && (
        <div className="mt-3 rounded-xl border border-amber-500/35 bg-zinc-900/90 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Film className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span className="truncate text-xs font-semibold text-zinc-100">{fg.title}</span>
            </div>
            {audienceConnected && !audienceAudioUnlocked ? (
              <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300">
                Click Audience for sound
              </span>
            ) : (
              <span
                className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] font-medium text-zinc-400"
                title="Change audio output device in Settings (gear icon)"
              >
                {audienceConnected ? 'Audio → Audience' : previewAudioOn ? 'Audio → Local' : 'Audio Muted'}
              </span>
            )}
          </div>

          {/* Scrub Bar */}
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onChange={(e) => sendVideoCommand('seek', Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer accent-amber-400"
          />
          <div className="mt-1 flex justify-between font-mono text-[10px] text-zinc-400">
            <span>{formatDuration(currentTime)}</span>
            <span>-{formatDuration(remaining)}</span>
          </div>

          {/* Transport Controls */}
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => sendVideoCommand(fg.playing ? 'pause' : 'play')}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-bold text-zinc-950 hover:bg-amber-400"
              >
                {fg.playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                {fg.playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={() => sendVideoCommand('restart')}
                className="rounded-lg border border-zinc-700 bg-zinc-800 p-1.5 text-zinc-300 hover:text-white"
                title="Restart video"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => sendVideoCommand('volume', fg.volume > 0 ? 0 : 1)}
                className="text-zinc-400 hover:text-zinc-200"
              >
                {fg.volume === 0 ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={fg.volume}
                onChange={(e) => sendVideoCommand('volume', Number(e.target.value))}
                className="w-16 cursor-pointer accent-amber-400"
              />
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-zinc-800 pt-2 text-[10px]">
            <span className="text-zinc-500">On End:</span>
            <select
              value={fg.endAction}
              onChange={(e) => setForegroundVideoEndAction(e.target.value as VideoEndAction)}
              className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 text-[10px] text-zinc-200 outline-none"
            >
              <option value="clear-to-black">Clear to Black</option>
              <option value="clear-to-background">Clear to BG</option>
              <option value="hold-last-frame">Hold Frame</option>
              <option value="loop">Loop</option>
            </select>
          </div>
        </div>
      )}

      {/* Stage Display Information Section (Full / Minimised / Removed per User Profile) */}
      <div data-tour="stage-deck" className="mt-4">
        {layout.stagePanelMode === 'hidden' ? (
          <div className="flex items-center justify-between rounded-lg border border-dashed border-zinc-800/90 bg-zinc-900/35 px-2.5 py-1.5 text-[10px] text-zinc-500">
            <span>Stage Display info hidden</span>
            <button
              type="button"
              onClick={() => void updateActiveProfileLayout({ stagePanelMode: 'full' })}
              className="inline-flex items-center gap-1 font-semibold text-sky-400 hover:text-sky-300"
              title="Restore Stage Display preview, timer, and alert controls"
            >
              <Eye className="h-3 w-3" />
              Show
            </button>
          </div>
        ) : layout.stagePanelMode === 'minimised' ? (
          <div className="flex items-center justify-between gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 px-2.5 py-2">
            <button
              type="button"
              onClick={() => void updateActiveProfileLayout({ stagePanelMode: 'full' })}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-300 hover:text-zinc-100"
              title="Expand Stage Display information"
            >
              <ChevronUp className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span className="truncate">Stage</span>
              <span className="truncate rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] font-medium normal-case tracking-normal text-sky-300">
                {currentStageLayoutOpt.shortLabel}
              </span>
              {live.stageTimer.running && (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" title="Stage Timer running" />
              )}
              {live.stageAlert && (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" title="Stage Alert active" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void updateActiveProfileLayout({ stagePanelMode: 'full' })}
              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              title="Expand Stage Display info"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void updateActiveProfileLayout({ stagePanelMode: 'hidden' })}
              className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-300"
              title="Remove Stage Display info from Presenter View"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <>
            {/* Stage Display Preview + Live Layout Switcher + Minimise / Remove Buttons */}
            <div className="mb-1.5 flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Stage Display
              </span>
              <div className="flex items-center gap-1">
                <select
                  aria-label="Stage Display Layout"
                  value={live.stageLayout ?? 'classic'}
                  onChange={(e) => {
                    const mode = e.target.value as StageLayoutMode;
                    setStageLayout(mode);
                    void updateSettings({ stageLayout: mode });
                  }}
                  className="rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 outline-none focus:border-sky-500/60"
                  title="Switch Stage Display layout live"
                >
                  {STAGE_LAYOUT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.shortLabel}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void updateActiveProfileLayout({ stagePanelMode: 'minimised' })}
                  className="rounded border border-zinc-800 bg-zinc-900 p-0.5 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
                  title="Minimise Stage Display information"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void updateActiveProfileLayout({ stagePanelMode: 'hidden' })}
                  className="rounded border border-zinc-800 bg-zinc-900 p-0.5 text-zinc-500 hover:border-rose-500/40 hover:text-rose-300"
                  title="Remove Stage Display information from Presenter View"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="aspect-video w-full overflow-hidden rounded-xl border border-zinc-800 bg-black">
              <StageDisplayView live={live} videoTelemetry={videoTelemetry} compact />
            </div>

            {/* Stage Countdown / Elapsed Timer Controls */}
            {layout.showStageTimer && (
              <div className="mt-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
                    <Timer className="h-3.5 w-3.5 text-emerald-400" />
                    Stage Timer
                  </span>
                  <select
                    aria-label="Stage Timer Mode"
                    value={live.stageTimer.mode}
                    onChange={(e) =>
                      configureStageTimer({
                        mode: e.target.value as 'countdown' | 'elapsed',
                        running: false,
                        startedAtMs: null,
                        accumulatedSeconds: 0,
                      })
                    }
                    className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[10px] text-zinc-300 outline-none"
                  >
                    <option value="countdown">Countdown</option>
                    <option value="elapsed">Elapsed</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  {live.stageTimer.mode === 'countdown' && (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={Math.round(live.stageTimer.durationSeconds / 60)}
                        onChange={(e) =>
                          configureStageTimer({
                            durationSeconds: Math.max(1, Number(e.target.value) || 5) * 60,
                            accumulatedSeconds: 0,
                            running: false,
                            startedAtMs: null,
                          })
                        }
                        className="w-12 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-center font-mono text-xs text-zinc-100 outline-none"
                      />
                      <span className="text-[10px] text-zinc-500">min</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => (live.stageTimer.running ? pauseStageTimer() : startStageTimer())}
                    className={`ml-auto inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      live.stageTimer.running
                        ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                        : 'bg-emerald-600 text-white hover:bg-emerald-500'
                    }`}
                  >
                    {live.stageTimer.running ? (
                      <>
                        <Pause className="h-3 w-3" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3 fill-current" /> Start
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={resetStageTimer}
                    className="rounded-md border border-zinc-800 bg-zinc-950 p-1 text-zinc-400 hover:text-zinc-100"
                    title="Reset Timer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Stage-Only Alert Message */}
            {layout.showStageAlert && (
              <div className="mt-2.5 rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                    Stage-Only Alert
                  </span>
                  {live.stageAlert && (
                    <button
                      type="button"
                      onClick={() => {
                        setStageAlert(null);
                        setAlertInput('');
                      }}
                      className="inline-flex items-center gap-0.5 text-[10px] text-rose-400 hover:text-rose-300"
                    >
                      <X className="h-3 w-3" /> Clear
                    </button>
                  )}
                </div>
                <form
                  className="flex gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setStageAlert(alertInput);
                  }}
                >
                  <input
                    value={alertInput}
                    onChange={(e) => setAlertInput(e.target.value)}
                    placeholder="e.g. Wrap up in 2 mins..."
                    className="min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 placeholder-zinc-600 outline-none focus:border-rose-500/60"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-rose-600 px-2 py-1 text-white hover:bg-rose-500"
                    title="Send message to Stage Display only"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
