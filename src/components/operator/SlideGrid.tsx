import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  FileUp,
  Film,
  ImagePlus,
  Layers,
  Pause,
  PenSquare,
  Play,
  Repeat,
  Sparkles,
  Square,
  StickyNote,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { resolveBackgroundSpec, useLiveStore, type SlideLoopStatus } from '../../store/useLiveStore';
import { useToastStore } from '../../store/useToastStore';
import type { NoticeSlide, SlideTransitionType, VideoEndAction } from '../../types/models';
import { flattenSongSlides } from '../../utils/arrangement';
import { formatDuration } from '../../utils/hash';
import { getSlideMaxBuildStep } from '../../utils/pptxImporter';
import { SECTION_COLORS } from '../../utils/reflowParser';
import { PRESET_BACKGROUNDS } from '../../utils/seedData';
import { NoticeSlideView } from '../stage/SlideContent';
import { VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from '../stage/StageRenderer';

function formatTransitionBadge(type: SlideTransitionType): string {
  switch (type) {
    case 'push-left':
      return 'Push ←';
    case 'push-right':
      return 'Push →';
    case 'push-up':
      return 'Push ↑';
    case 'push-down':
      return 'Push ↓';
    case 'wipe-left':
      return 'Wipe ←';
    case 'wipe-right':
      return 'Wipe →';
    case 'wipe-up':
      return 'Wipe ↑';
    case 'wipe-down':
      return 'Wipe ↓';
    case 'cover-left':
      return 'Cover ←';
    case 'cover-right':
      return 'Cover →';
    case 'cover-up':
      return 'Cover ↑';
    case 'cover-down':
      return 'Cover ↓';
    case 'zoom':
      return 'Zoom';
    case 'split':
      return 'Split';
    case 'cut':
      return 'Cut';
    default:
      return 'Fade';
  }
}

function NoticeThumbnail({ slide }: { slide: NoticeSlide }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.14);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setScale(rect.width / VIRTUAL_WIDTH);
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div ref={wrapRef} className="relative aspect-video w-full overflow-hidden bg-black">
      <div
        className="pointer-events-none absolute top-0 left-0 origin-top-left"
        style={{
          width: `${VIRTUAL_WIDTH}px`,
          height: `${VIRTUAL_HEIGHT}px`,
          transform: `scale(${scale})`,
        }}
      >
        <NoticeSlideView slide={slide} />
      </div>
    </div>
  );
}

/**
 * Reusable element-wide auto-advance & looping timer bar for Songs, Notices, and Presentations.
 */
function ElementLoopBar({
  intervalSeconds,
  wrapEnabled,
  isActive,
  slideLoop,
  disabled,
  onIntervalChange,
  onWrapToggle,
  onStart,
  onPauseToggle,
  onStop,
}: {
  intervalSeconds: number;
  wrapEnabled: boolean;
  isActive: boolean;
  slideLoop: SlideLoopStatus;
  disabled: boolean;
  onIntervalChange: (seconds: number) => void;
  onWrapToggle: () => void;
  onStart: () => void;
  onPauseToggle: () => void;
  onStop: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs">
      <button
        type="button"
        onClick={onWrapToggle}
        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
          wrapEnabled
            ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
            : 'bg-zinc-950 text-zinc-500 hover:text-zinc-300'
        }`}
        title={
          wrapEnabled
            ? 'Loop Wrap ON — returns to Slide 1 after the final slide'
            : 'Loop Wrap OFF — stops automatically after the final slide'
        }
      >
        <Repeat className="h-3 w-3" />
        <span>{wrapEnabled ? 'Loop' : 'Once'}</span>
      </button>

      <span className="text-[11px] text-zinc-400">Every</span>
      <input
        type="number"
        aria-label="Default slide loop interval in seconds"
        min={1}
        max={600}
        value={intervalSeconds}
        onChange={(e) => {
          const val = Math.max(1, Math.min(600, Number(e.target.value) || 8));
          onIntervalChange(val);
        }}
        className="w-11 rounded bg-zinc-950 px-1.5 py-0.5 text-center font-mono text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-amber-500"
      />
      <span className="text-[11px] text-zinc-400">s</span>

      {!isActive ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onStart}
          className="ml-0.5 inline-flex items-center gap-1 rounded bg-emerald-500 px-2 py-0.5 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-40"
          title="Automatically advance all slides in this item using the timer (honors any per-slide overrides)"
        >
          <Play className="h-3 w-3 fill-current" />
          Start Loop
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={onPauseToggle}
            className="ml-0.5 inline-flex items-center gap-1 rounded bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400"
          >
            {slideLoop.paused ? (
              <>
                <Play className="h-3 w-3 fill-current" /> Resume
              </>
            ) : (
              <>
                <Pause className="h-3 w-3" /> Pause
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-300 hover:bg-rose-600 hover:text-white"
          >
            <Square className="h-2.5 w-2.5 fill-current" /> Stop
          </button>
        </>
      )}
    </div>
  );
}

/**
 * Per-slide custom duration editor trigger + inline popover on any Song, Notice, or Presentation slide card.
 */
function SlideTimerControl({
  durationOverrideSeconds,
  defaultIntervalSeconds,
  isOpen,
  onToggleOpen,
  onSave,
}: {
  durationOverrideSeconds?: number;
  defaultIntervalSeconds: number;
  isOpen: boolean;
  onToggleOpen: () => void;
  onSave: (seconds: number | undefined) => void;
}) {
  const [draft, setDraft] = useState(
    String(durationOverrideSeconds ?? defaultIntervalSeconds),
  );

  useEffect(() => {
    if (isOpen) {
      setDraft(String(durationOverrideSeconds ?? defaultIntervalSeconds));
    }
  }, [isOpen, durationOverrideSeconds, defaultIntervalSeconds]);

  const hasCustom = typeof durationOverrideSeconds === 'number' && durationOverrideSeconds > 0;

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleOpen();
        }}
        className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
          hasCustom
            ? 'bg-amber-500/90 text-zinc-950 shadow-xs'
            : 'bg-black/65 text-zinc-300 opacity-0 backdrop-blur-xs hover:bg-zinc-800 hover:text-amber-300 group-hover:opacity-100'
        }`}
        title={
          hasCustom
            ? `Custom slide timer: ${durationOverrideSeconds}s (click to edit or reset)`
            : `Set custom auto-advance timer for this slide (default: ${defaultIntervalSeconds}s)`
        }
      >
        <Clock className="h-2.5 w-2.5" />
        {hasCustom ? <span>{durationOverrideSeconds}s</span> : null}
      </button>

      {isOpen && (
        <div
          className="absolute bottom-6 left-0 z-40 w-44 rounded-lg border border-zinc-700 bg-zinc-950/95 p-2 text-left shadow-2xl backdrop-blur"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold text-zinc-200">
            <span>Slide Timer (sec)</span>
            <button
              type="button"
              onClick={onToggleOpen}
              className="rounded p-0.5 text-zinc-400 hover:text-zinc-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={600}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const num = Math.max(1, Math.min(600, Number(draft) || defaultIntervalSeconds));
                  onSave(num);
                  onToggleOpen();
                } else if (e.key === 'Escape') {
                  onToggleOpen();
                }
              }}
              className="w-16 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1 text-center font-mono text-xs text-zinc-100 outline-none focus:border-amber-400"
              autoFocus
            />
            <button
              type="button"
              onClick={() => {
                const num = Math.max(1, Math.min(600, Number(draft) || defaultIntervalSeconds));
                onSave(num);
                onToggleOpen();
              }}
              className="inline-flex items-center gap-0.5 rounded bg-amber-500 px-2 py-1 text-[10px] font-bold text-zinc-950 hover:bg-amber-400"
            >
              <Check className="h-3 w-3" /> Set
            </button>
          </div>
          {hasCustom && (
            <button
              type="button"
              onClick={() => {
                onSave(undefined);
                onToggleOpen();
              }}
              className="mt-1.5 w-full rounded border border-zinc-800 bg-zinc-900 py-0.5 text-[10px] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
            >
              Use element default ({defaultIntervalSeconds}s)
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function SlideGrid() {
  const songs = useLibraryStore((s) => s.songs);
  const noticeDecks = useLibraryStore((s) => s.noticeDecks);
  const presentations = useLibraryStore((s) => s.presentations);
  const playlists = useLibraryStore((s) => s.playlists);
  const themes = useLibraryStore((s) => s.themes);
  const mediaAssets = useLibraryStore((s) => s.mediaAssets);
  const selectedItem = useLibraryStore((s) => s.selectedItem);
  const activePlaylistId = useLibraryStore((s) => s.activePlaylistId);

  const saveSong = useLibraryStore((s) => s.saveSong);
  const saveNoticeDeck = useLibraryStore((s) => s.saveNoticeDeck);
  const savePresentation = useLibraryStore((s) => s.savePresentation);
  const importPowerPointFiles = useLibraryStore((s) => s.importPowerPointFiles);
  const updatePlaylistItem = useLibraryStore((s) => s.updatePlaylistItem);
  const importImagesIntoNoticeDeck = useLibraryStore((s) => s.importImagesIntoNoticeDeck);
  const setActiveMode = useLibraryStore((s) => s.setActiveMode);
  const setEditingNoticeSlideId = useLibraryStore((s) => s.setEditingNoticeSlideId);

  const live = useLiveStore((s) => s.live);
  const slideLoop = useLiveStore((s) => s.slideLoop);
  const triggerSongSlide = useLiveStore((s) => s.triggerSongSlide);
  const triggerNoticeSlide = useLiveStore((s) => s.triggerNoticeSlide);
  const triggerPresentationSlide = useLiveStore((s) => s.triggerPresentationSlide);
  const setPresentationBuildStep = useLiveStore((s) => s.setPresentationBuildStep);
  const triggerForegroundVideo = useLiveStore((s) => s.triggerForegroundVideo);
  const startSongLoop = useLiveStore((s) => s.startSongLoop);
  const startNoticeLoop = useLiveStore((s) => s.startNoticeLoop);
  const startPresentationLoop = useLiveStore((s) => s.startPresentationLoop);
  const toggleSlideLoopPause = useLiveStore((s) => s.toggleSlideLoopPause);
  const stopSlideLoop = useLiveStore((s) => s.stopSlideLoop);

  const pushToast = useToastStore((s) => s.push);
  const noticeImgInputRef = useRef<HTMLInputElement | null>(null);
  const pptxInputRef = useRef<HTMLInputElement | null>(null);
  const [loopProgress, setLoopProgress] = useState(0);
  const [editingTimerSlideKey, setEditingTimerSlideKey] = useState<string | null>(null);

  // Smooth progress bar for any active slide loop or per-slide auto-advance timer
  useEffect(() => {
    if (!slideLoop.active || slideLoop.paused || !slideLoop.nextAdvanceAtMs) {
      setLoopProgress(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, (slideLoop.nextAdvanceAtMs ?? 0) - Date.now());
      const total = Math.max(1000, slideLoop.intervalSeconds * 1000);
      setLoopProgress(Math.min(100, ((total - remaining) / total) * 100));
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [slideLoop]);

  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) ?? null;
  const activePlaylistItem = selectedItem?.playlistItemId
    ? activePlaylist?.items.find((i) => i.id === selectedItem.playlistItemId) ?? null
    : null;

  const backgroundOptions = [
    ...PRESET_BACKGROUNDS.map((p) => ({ id: p.id, label: `Preset: ${p.name}` })),
    ...mediaAssets
      .filter((m) => m.category !== 'foreground-video')
      .map((m) => ({
        id: m.id,
        label: `${m.category === 'background-video' ? 'Video' : 'Image'}: ${m.name}`,
      })),
  ];

  if (!selectedItem) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-zinc-500">
        <p className="text-sm font-medium text-zinc-300">No item selected</p>
        <p className="mt-1 text-xs">
          Pick a song, notice deck, presentation, or video from the left Library or Service Order.
        </p>
      </div>
    );
  }

  // --- SONG VIEW ---
  if (selectedItem.kind === 'song') {
    const song = songs.find((s) => s.id === selectedItem.id);
    if (!song) {
      return (
        <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
          Song not found in library.
        </div>
      );
    }

    const flattened = flattenSongSlides(song);
    const activeTheme = themes.find((t) => t.id === song.defaultThemeId) ?? themes[0];
    const effectiveBgId = activePlaylistItem?.backgroundOverrideId ?? song.defaultBackgroundId ?? '';
    const resolvedPreviewBg = resolveBackgroundSpec(effectiveBgId, mediaAssets);
    const isThisSongLooping =
      slideLoop.active && slideLoop.kind === 'song' && slideLoop.itemId === song.id;
    const songDefaultSecs = song.loopIntervalSeconds ?? 8;
    const songWrapEnabled = song.loopEnabled ?? true;

    const updateSongSlideTimer = (sectionId: string, slideId: string, secs: number | undefined) => {
      void saveSong({
        ...song,
        sections: song.sections.map((sec) =>
          sec.id === sectionId
            ? {
                ...sec,
                slides: sec.slides.map((sl) =>
                  sl.id === slideId ? { ...sl, durationOverrideSeconds: secs } : sl,
                ),
              }
            : sec,
        ),
      });
      pushToast(
        secs ? `Set slide timer to ${secs}s` : `Reset slide timer to song default (${songDefaultSecs}s)`,
        'info',
        2000,
      );
    };

    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-zinc-900/40">
        {/* Song Header Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-zinc-100">{song.title}</h2>
            <p className="text-[11px] text-zinc-500">
              {song.artist ? `${song.artist} • ` : ''}
              {flattened.length} slides in arrangement
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Element Auto-Loop Controls */}
            <ElementLoopBar
              intervalSeconds={songDefaultSecs}
              wrapEnabled={songWrapEnabled}
              isActive={isThisSongLooping}
              slideLoop={slideLoop}
              disabled={flattened.length === 0}
              onIntervalChange={(val) => void saveSong({ ...song, loopIntervalSeconds: val })}
              onWrapToggle={() => void saveSong({ ...song, loopEnabled: !songWrapEnabled })}
              onStart={() => {
                const startIdx =
                  live.slide?.kind === 'lyric' && live.slide.songId === song.id
                    ? live.slide.slideIndex
                    : 0;
                startSongLoop(song, startIdx, activeTheme, {
                  backgroundId: effectiveBgId || undefined,
                  mediaAssets,
                });
              }}
              onPauseToggle={toggleSlideLoopPause}
              onStop={stopSlideLoop}
            />

            {/* Arrangement Picker */}
            <select
              aria-label="Song Arrangement"
              value={song.activeArrangementId}
              onChange={(e) => void saveSong({ ...song, activeArrangementId: e.target.value })}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 outline-none focus:border-amber-500/60"
            >
              {song.arrangements.map((arr) => (
                <option key={arr.id} value={arr.id}>
                  Arr: {arr.name}
                </option>
              ))}
            </select>

            {/* Theme Picker */}
            <select
              aria-label="Song Theme"
              value={song.defaultThemeId}
              onChange={(e) => void saveSong({ ...song, defaultThemeId: e.target.value })}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 outline-none focus:border-amber-500/60"
            >
              {themes.map((t) => (
                <option key={t.id} value={t.id}>
                  Theme: {t.name}
                </option>
              ))}
            </select>

            {/* Default / Service Background Picker */}
            <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1">
              <Layers className="h-3.5 w-3.5 text-zinc-500" />
              <select
                aria-label="Song Background"
                value={effectiveBgId}
                onChange={(e) => {
                  const val = e.target.value || undefined;
                  if (activePlaylist && activePlaylistItem) {
                    void updatePlaylistItem(activePlaylist.id, activePlaylistItem.id, {
                      backgroundOverrideId: val,
                    });
                  } else {
                    void saveSong({ ...song, defaultBackgroundId: val });
                  }
                }}
                className="max-w-36 bg-transparent text-xs text-zinc-200 outline-none"
              >
                <option value="">Keep Current BG</option>
                {backgroundOptions.map((bg) => (
                  <option key={bg.id} value={bg.id}>
                    {bg.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setActiveMode('reflow')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
            >
              <FileText className="h-3.5 w-3.5 text-sky-400" />
              Edit Lyrics
            </button>
          </div>
        </div>

        {/* Auto-Loop Progress Indicator */}
        {isThisSongLooping && (
          <div className="h-1 w-full bg-zinc-900">
            <div
              className={`h-full transition-all duration-100 ${
                slideLoop.paused ? 'bg-amber-500' : 'bg-emerald-400'
              }`}
              style={{ width: `${loopProgress}%` }}
            />
          </div>
        )}

        {/* Slide Cards Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {flattened.map((item) => {
              const colors = SECTION_COLORS[item.sectionGroup] ?? SECTION_COLORS.other;
              const isLive =
                live.slide?.kind === 'lyric' &&
                live.slide.songId === song.id &&
                live.slide.slideIndex === item.flatIndex;
              const isNext =
                live.slide?.kind === 'lyric' &&
                live.slide.songId === song.id &&
                live.slide.slideIndex + 1 === item.flatIndex;
              const timerKey = `song:${song.id}:${item.sectionIndex}:${item.slide.id}`;

              return (
                <div
                  key={`${item.sectionIndex}-${item.slide.id}-${item.flatIndex}`}
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    triggerSongSlide(song, item.flatIndex, activeTheme, {
                      backgroundId: effectiveBgId || undefined,
                      mediaAssets,
                      forceBackground: false,
                      keepLoop: isThisSongLooping,
                    })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      triggerSongSlide(song, item.flatIndex, activeTheme, {
                        backgroundId: effectiveBgId || undefined,
                        mediaAssets,
                        forceBackground: false,
                        keepLoop: isThisSongLooping,
                      });
                    }
                  }}
                  className={`group relative flex cursor-pointer flex-col rounded-xl border text-left transition ${
                    isLive
                      ? 'border-amber-400 ring-2 ring-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.22)]'
                      : isNext
                        ? 'border-cyan-400/70 ring-1 ring-cyan-400/60'
                        : 'border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  {/* Color-coded Section Header */}
                  <div
                    className={`flex items-center justify-between rounded-t-[11px] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white ${colors.headerBg}`}
                  >
                    <span className="truncate">{item.sectionLabel}</span>
                    <span className="font-mono opacity-85">{item.flatIndex + 1}</span>
                  </div>

                  {/* 16:9 Slide Body */}
                  <div
                    className="relative flex aspect-video w-full items-center justify-center rounded-b-[11px] p-3 text-center"
                    style={{
                      background:
                        resolvedPreviewBg?.type === 'preset'
                          ? resolvedPreviewBg.cssGradient
                          : '#111113',
                    }}
                  >
                    <div className="pointer-events-none absolute inset-0 rounded-b-[11px] bg-black/35" />
                    <p className="relative z-10 line-clamp-4 whitespace-pre-wrap text-xs font-semibold leading-snug text-white drop-shadow">
                      {item.slide.text || '(Blank Slide)'}
                    </p>

                    {/* Per-Slide Timer Override Control */}
                    <div className="absolute bottom-1.5 left-1.5 z-30">
                      <SlideTimerControl
                        durationOverrideSeconds={item.slide.durationOverrideSeconds}
                        defaultIntervalSeconds={songDefaultSecs}
                        isOpen={editingTimerSlideKey === timerKey}
                        onToggleOpen={() =>
                          setEditingTimerSlideKey((cur) => (cur === timerKey ? null : timerKey))
                        }
                        onSave={(secs) => updateSongSlideTimer(item.sectionId, item.slide.id, secs)}
                      />
                    </div>

                    {isLive && (
                      <span className="absolute right-1.5 bottom-1.5 z-20 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-zinc-950">
                        Live
                      </span>
                    )}
                    {isNext && !isLive && (
                      <span className="absolute right-1.5 bottom-1.5 z-20 rounded bg-cyan-400/90 px-1.5 py-0.5 text-[9px] font-bold uppercase text-zinc-950">
                        Next
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // --- NOTICE DECK VIEW ---
  if (selectedItem.kind === 'notice-deck') {
    const deck = noticeDecks.find((d) => d.id === selectedItem.id);
    if (!deck) {
      return (
        <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
          Notice deck not found.
        </div>
      );
    }

    const isThisDeckLooping =
      slideLoop.active && slideLoop.kind === 'notice' && slideLoop.itemId === deck.id;

    const updateNoticeSlideTimer = (slideId: string, secs: number | undefined) => {
      void saveNoticeDeck({
        ...deck,
        slides: deck.slides.map((s) =>
          s.id === slideId ? { ...s, durationOverrideSeconds: secs } : s,
        ),
      });
      pushToast(
        secs
          ? `Set notice slide timer to ${secs}s`
          : `Reset slide timer to deck default (${deck.loopIntervalSeconds}s)`,
        'info',
        2000,
      );
    };

    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-zinc-900/40">
        {/* Notice Deck Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
          <div>
            <h2 className="text-base font-bold text-zinc-100">{deck.title}</h2>
            <p className="text-[11px] text-zinc-500">
              {deck.slides.length} notice slide{deck.slides.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Element Auto-Loop Controls */}
            <ElementLoopBar
              intervalSeconds={deck.loopIntervalSeconds}
              wrapEnabled={deck.loopEnabled}
              isActive={isThisDeckLooping}
              slideLoop={slideLoop}
              disabled={deck.slides.length === 0}
              onIntervalChange={(val) => void saveNoticeDeck({ ...deck, loopIntervalSeconds: val })}
              onWrapToggle={() => void saveNoticeDeck({ ...deck, loopEnabled: !deck.loopEnabled })}
              onStart={() => {
                const startIdx =
                  live.slide?.kind === 'notice' && live.slide.deckId === deck.id
                    ? live.slide.slideIndex
                    : 0;
                startNoticeLoop(deck, startIdx);
              }}
              onPauseToggle={toggleSlideLoopPause}
              onStop={stopSlideLoop}
            />

            {/* Bulk Import Canva/PowerPoint Images */}
            <button
              type="button"
              onClick={() => noticeImgInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <ImagePlus className="h-3.5 w-3.5 text-emerald-400" />
              Import Slides (PNG/JPG)
            </button>
            <input
              ref={noticeImgInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                if (files.length > 0) {
                  void importImagesIntoNoticeDeck(deck.id, files).then((added) => {
                    pushToast(
                      `Added ${added.length} image slide${added.length === 1 ? '' : 's'} to "${deck.title}"`,
                      'success',
                    );
                  });
                }
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => {
                if (deck.slides[0]) setEditingNoticeSlideId(deck.slides[0].id);
                setActiveMode('notice-edit');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
            >
              <PenSquare className="h-3.5 w-3.5" />
              Visual Editor
            </button>
          </div>
        </div>

        {/* Auto-Loop Progress Indicator */}
        {isThisDeckLooping && (
          <div className="h-1 w-full bg-zinc-900">
            <div
              className={`h-full transition-all duration-100 ${
                slideLoop.paused ? 'bg-amber-500' : 'bg-emerald-400'
              }`}
              style={{ width: `${loopProgress}%` }}
            />
          </div>
        )}

        {/* Notice Slides Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {deck.slides.map((slide, idx) => {
              const isLive =
                live.slide?.kind === 'notice' &&
                live.slide.deckId === deck.id &&
                live.slide.slideId === slide.id;
              const timerKey = `notice:${deck.id}:${slide.id}`;

              return (
                <div
                  key={slide.id}
                  onClick={() => triggerNoticeSlide(deck, idx, { keepLoop: isThisDeckLooping })}
                  onDoubleClick={() => {
                    setEditingNoticeSlideId(slide.id);
                    setActiveMode('notice-edit');
                  }}
                  className={`group relative cursor-pointer rounded-xl border transition ${
                    isLive
                      ? 'border-amber-400 ring-2 ring-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.22)]'
                      : 'border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between rounded-t-[11px] bg-emerald-700/85 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                    <span className="truncate">{slide.name}</span>
                    <span className="font-mono">{idx + 1}</span>
                  </div>
                  <div className="relative">
                    <div className="overflow-hidden rounded-b-[11px]">
                      <NoticeThumbnail slide={slide} />
                    </div>

                    {/* Per-Slide Timer Override Control */}
                    <div className="absolute bottom-1.5 left-1.5 z-30">
                      <SlideTimerControl
                        durationOverrideSeconds={slide.durationOverrideSeconds}
                        defaultIntervalSeconds={deck.loopIntervalSeconds}
                        isOpen={editingTimerSlideKey === timerKey}
                        onToggleOpen={() =>
                          setEditingTimerSlideKey((cur) => (cur === timerKey ? null : timerKey))
                        }
                        onSave={(secs) => updateNoticeSlideTimer(slide.id, secs)}
                      />
                    </div>

                    {isLive && (
                      <span className="absolute right-1.5 bottom-1.5 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-zinc-950">
                        Live
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // --- POWERPOINT PRESENTATION VIEW ---
  if (selectedItem.kind === 'presentation') {
    const pres = presentations.find((p) => p.id === selectedItem.id);
    if (!pres) {
      return (
        <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
          Presentation not found in library.
        </div>
      );
    }

    const activePresLive =
      live.slide?.kind === 'presentation' && live.slide.deckId === pres.id ? live.slide : null;
    const totalAnimations = pres.slides.reduce((acc, s) => acc + (s.animations?.length ?? 0), 0);
    const totalTransitions = pres.slides.filter((s) => Boolean(s.transition)).length;
    const isThisPresLooping =
      slideLoop.active && slideLoop.kind === 'presentation' && slideLoop.itemId === pres.id;
    const presDefaultSecs = pres.loopIntervalSeconds ?? 8;
    const presWrapEnabled = pres.loopEnabled ?? true;

    const updatePresSlideTimer = (slideId: string, secs: number | undefined) => {
      void savePresentation({
        ...pres,
        slides: pres.slides.map((s) =>
          s.id === slideId ? { ...s, durationOverrideSeconds: secs } : s,
        ),
      });
      pushToast(
        secs
          ? `Set presentation slide timer to ${secs}s`
          : `Reset slide timer to deck default (${presDefaultSecs}s)`,
        'info',
        2000,
      );
    };

    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-zinc-900/40">
        {/* Presentation Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-zinc-100">{pres.title}</h2>
            <p className="text-[11px] text-zinc-500">
              PowerPoint • {pres.slides.length} slides • {totalTransitions} transitions •{' '}
              {totalAnimations} animation builds
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Element Auto-Loop Controls */}
            <ElementLoopBar
              intervalSeconds={presDefaultSecs}
              wrapEnabled={presWrapEnabled}
              isActive={isThisPresLooping}
              slideLoop={slideLoop}
              disabled={pres.slides.length === 0}
              onIntervalChange={(val) => void savePresentation({ ...pres, loopIntervalSeconds: val })}
              onWrapToggle={() => void savePresentation({ ...pres, loopEnabled: !presWrapEnabled })}
              onStart={() => {
                const startIdx = activePresLive ? activePresLive.slideIndex : 0;
                startPresentationLoop(pres, startIdx);
              }}
              onPauseToggle={toggleSlideLoopPause}
              onStop={stopSlideLoop}
            />

            {/* Live Build Step Transport when active slide has animations */}
            {activePresLive && activePresLive.maxBuildStep > 0 && (
              <div className="flex items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/15 px-2 py-1 text-xs">
                <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                <button
                  type="button"
                  disabled={activePresLive.buildStep <= 0}
                  onClick={() => setPresentationBuildStep(pres, activePresLive.buildStep - 1)}
                  className="rounded p-0.5 text-violet-200 hover:bg-violet-500/30 disabled:opacity-30"
                  title="Previous build animation (ArrowLeft)"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1 font-mono text-[11px] font-bold text-violet-100">
                  Build {activePresLive.buildStep}/{activePresLive.maxBuildStep}
                </span>
                <button
                  type="button"
                  disabled={activePresLive.buildStep >= activePresLive.maxBuildStep}
                  onClick={() => setPresentationBuildStep(pres, activePresLive.buildStep + 1)}
                  className="rounded p-0.5 text-violet-200 hover:bg-violet-500/30 disabled:opacity-30"
                  title="Next build animation (Space / ArrowRight)"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPresentationBuildStep(pres, activePresLive.maxBuildStep)}
                  className="ml-1 rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-violet-500"
                >
                  Reveal All
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => pptxInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-600/20 px-2.5 py-1 text-xs font-medium text-violet-200 hover:bg-violet-600/35"
            >
              <FileUp className="h-3.5 w-3.5" />
              Import .pptx
            </button>
            <input
              ref={pptxInputRef}
              type="file"
              multiple
              accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              className="hidden"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                if (files.length > 0) {
                  void importPowerPointFiles(files)
                    .then((res) => {
                      if (res.length > 0) {
                        pushToast(
                          `Imported "${res[0].deck.title}" (${res[0].slideCount} slides)`,
                          'success',
                        );
                      }
                    })
                    .catch((err: Error) => pushToast(`Import failed: ${err.message}`, 'error'));
                }
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Auto-Loop Progress Indicator */}
        {isThisPresLooping && (
          <div className="h-1 w-full bg-zinc-900">
            <div
              className={`h-full transition-all duration-100 ${
                slideLoop.paused ? 'bg-amber-500' : 'bg-violet-400'
              }`}
              style={{ width: `${loopProgress}%` }}
            />
          </div>
        )}

        {/* Presentation Slides Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {pres.slides.map((slide, idx) => {
              const isLive = activePresLive?.slideId === slide.id;
              const isNext =
                activePresLive !== null && activePresLive.slideIndex + 1 === idx;
              const maxStep = getSlideMaxBuildStep(slide);
              const timerKey = `pres:${pres.id}:${slide.id}`;

              return (
                <div
                  key={slide.id}
                  onClick={() => {
                    // Clicking an already-live slide steps its build animation forward, just like PowerPoint!
                    if (isLive && activePresLive && activePresLive.buildStep < maxStep) {
                      setPresentationBuildStep(pres, activePresLive.buildStep + 1);
                    } else {
                      triggerPresentationSlide(pres, idx, 0, { keepLoop: isThisPresLooping });
                    }
                  }}
                  className={`group relative cursor-pointer rounded-xl border transition ${
                    isLive
                      ? 'border-amber-400 ring-2 ring-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.22)]'
                      : isNext
                        ? 'border-cyan-400/70 ring-1 ring-cyan-400/60'
                        : 'border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 rounded-t-[11px] bg-violet-700/85 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                    <span className="truncate">{slide.name}</span>
                    <span className="shrink-0 font-mono">{idx + 1}</span>
                  </div>
                  <div className="relative">
                    <div className="overflow-hidden rounded-b-[11px]">
                      <NoticeThumbnail slide={slide} />
                    </div>

                    {/* PowerPoint Transition / Build Badges */}
                    <div className="pointer-events-none absolute top-1.5 left-1.5 flex flex-wrap gap-1">
                      {slide.transition && (
                        <span className="rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-violet-200 backdrop-blur-xs">
                          {formatTransitionBadge(slide.transition.type)}
                        </span>
                      )}
                      {maxStep > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300 backdrop-blur-xs">
                          <Sparkles className="h-2.5 w-2.5" />
                          {maxStep}
                        </span>
                      )}
                      {slide.notes && (
                        <span
                          className="inline-flex items-center rounded bg-black/75 px-1 py-0.5 text-sky-300 backdrop-blur-xs"
                          title={slide.notes}
                        >
                          <StickyNote className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>

                    {/* Per-Slide Timer Override Control */}
                    <div className="absolute bottom-1.5 left-1.5 z-30">
                      <SlideTimerControl
                        durationOverrideSeconds={slide.durationOverrideSeconds}
                        defaultIntervalSeconds={presDefaultSecs}
                        isOpen={editingTimerSlideKey === timerKey}
                        onToggleOpen={() =>
                          setEditingTimerSlideKey((cur) => (cur === timerKey ? null : timerKey))
                        }
                        onSave={(secs) => updatePresSlideTimer(slide.id, secs)}
                      />
                    </div>

                    {isLive && (
                      <span className="absolute right-1.5 bottom-1.5 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-zinc-950">
                        {maxStep > 0 && activePresLive
                          ? `Live • ${activePresLive.buildStep}/${maxStep}`
                          : 'Live'}
                      </span>
                    )}
                    {isNext && !isLive && (
                      <span className="absolute right-1.5 bottom-1.5 rounded bg-cyan-400/90 px-1.5 py-0.5 text-[9px] font-bold uppercase text-zinc-950">
                        Next
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // --- FOREGROUND VIDEO CUE VIEW ---
  const videoAsset = mediaAssets.find((m) => m.id === selectedItem.id);
  if (!videoAsset) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
        Video asset not found in local media library.
      </div>
    );
  }

  const endAction: VideoEndAction = activePlaylistItem?.videoEndAction ?? 'clear-to-black';
  const isPlayingLive = live.foregroundVideo?.mediaId === videoAsset.id;

  return (
    <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto bg-zinc-900/40 p-6">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="relative aspect-video w-full bg-black">
          {videoAsset.thumbnailDataUrl ? (
            <img
              src={videoAsset.thumbnailDataUrl}
              alt={videoAsset.name}
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-zinc-700">
              <Film className="h-16 w-16" />
            </div>
          )}
          {isPlayingLive && (
            <div className="absolute top-3 left-3 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold uppercase text-zinc-950">
              Live on Audience
            </div>
          )}
        </div>

        <div className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-zinc-100">{videoAsset.name}</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Foreground Video • Duration {formatDuration(videoAsset.durationSeconds)}
                {videoAsset.width && videoAsset.height
                  ? ` • ${videoAsset.width}×${videoAsset.height}`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => triggerForegroundVideo(videoAsset, endAction)}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-amber-400"
            >
              <Play className="h-4 w-4 fill-current" />
              {isPlayingLive ? 'Restart Video' : 'Play Fullscreen'}
            </button>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-zinc-800 pt-4 text-xs">
            <span className="text-zinc-400">When video ends:</span>
            <select
              aria-label="Video End Action"
              value={endAction}
              onChange={(e) => {
                const next = e.target.value as VideoEndAction;
                if (activePlaylist && activePlaylistItem) {
                  void updatePlaylistItem(activePlaylist.id, activePlaylistItem.id, {
                    videoEndAction: next,
                  });
                }
              }}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:border-amber-500/60"
            >
              <option value="clear-to-black">Clear All to Black</option>
              <option value="clear-to-background">Clear Video (Keep Background)</option>
              <option value="hold-last-frame">Hold Last Frame</option>
              <option value="loop">Loop Video</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
