import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  FileUp,
  Film,
  GripVertical,
  ImagePlus,
  Layers,
  LayoutGrid,
  ListVideo,
  Music,
  Pause,
  PenSquare,
  Play,
  Plus,
  Presentation,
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
import type {
  NoticeDeck,
  NoticeSlide,
  PlaylistItem,
  PresentationDeck,
  SlideTransitionType,
  Song,
  VideoEndAction,
} from '../../types/models';
import { flattenSongSlides } from '../../utils/arrangement';
import {
  DND_MIME,
  getDragJson,
  hasDragType,
  isInternalAppDrag,
  setDragJson,
  type DragBackgroundPayload,
  type DragLibraryItemPayload,
  type DragPlaylistIndexPayload,
  type DragSlideReorderPayload,
} from '../../utils/dnd';
import { formatDuration } from '../../utils/hash';
import { getSlideMaxBuildStep } from '../../utils/pptxImporter';
import { SECTION_COLORS } from '../../utils/reflowParser';
import { PRESET_BACKGROUNDS } from '../../utils/seedData';
import { getActiveUserProfile } from '../../utils/userProfiles';
import { NoticeSlideView } from '../stage/SlideContent';
import { VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from '../stage/StageRenderer';

type SlideZoomLevel = 'sm' | 'md' | 'lg';

const SONG_GRID_CLASSES: Record<SlideZoomLevel, string> = {
  sm: 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6',
  md: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5',
  lg: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
};

const MEDIA_GRID_CLASSES: Record<SlideZoomLevel, string> = {
  sm: 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-5',
  md: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
  lg: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
};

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
    <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-xs">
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
        className="w-10 rounded bg-zinc-950 px-1 py-0.5 text-center font-mono text-[11px] text-zinc-100 outline-none focus:ring-1 focus:ring-amber-500"
      />
      <span className="text-[10px] text-zinc-400">s</span>

      {!isActive ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onStart}
          className="ml-0.5 inline-flex items-center gap-1 rounded bg-emerald-500 px-2 py-0.5 text-[10px] font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-40"
          title="Start auto-looping slides in this item"
        >
          <Play className="h-2.5 w-2.5 fill-current" />
          Loop
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={onPauseToggle}
            className="ml-0.5 inline-flex items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-950 hover:bg-amber-400"
          >
            {slideLoop.paused ? <Play className="h-2.5 w-2.5 fill-current" /> : <Pause className="h-2.5 w-2.5" />}
          </button>
          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center gap-1 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300 hover:bg-rose-600 hover:text-white"
            title="Stop loop"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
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
  const [draft, setDraft] = useState(String(durationOverrideSeconds ?? defaultIntervalSeconds));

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
  const eventViewMode = useLibraryStore((s) => s.eventViewMode);
  const scrollRequestNonce = useLibraryStore((s) => s.scrollRequestNonce);

  const setEventViewMode = useLibraryStore((s) => s.setEventViewMode);
  const setSelectedItem = useLibraryStore((s) => s.setSelectedItem);
  const saveSong = useLibraryStore((s) => s.saveSong);
  const saveNoticeDeck = useLibraryStore((s) => s.saveNoticeDeck);
  const savePresentation = useLibraryStore((s) => s.savePresentation);
  const reorderNoticeSlides = useLibraryStore((s) => s.reorderNoticeSlides);
  const reorderPresentationSlides = useLibraryStore((s) => s.reorderPresentationSlides);
  const importPowerPointFiles = useLibraryStore((s) => s.importPowerPointFiles);
  const addItemToPlaylist = useLibraryStore((s) => s.addItemToPlaylist);
  const insertItemIntoPlaylist = useLibraryStore((s) => s.insertItemIntoPlaylist);
  const reorderPlaylistItems = useLibraryStore((s) => s.reorderPlaylistItems);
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
  const noticeImgTargetDeckRef = useRef<string | null>(null);
  const pptxInputRef = useRef<HTMLInputElement | null>(null);
  const sectionRefs = useRef<Map<string, HTMLElement>>(new Map());

  const settings = useLibraryStore((s) => s.settings);
  const updateActiveProfileLayout = useLibraryStore((s) => s.updateActiveProfileLayout);
  const activeProfile = getActiveUserProfile(settings);
  const zoom = activeProfile.layout.slideZoom;
  const setZoom = (lvl: SlideZoomLevel) => {
    void updateActiveProfileLayout({ slideZoom: lvl });
  };
  const [loopProgress, setLoopProgress] = useState(0);
  const [editingTimerSlideKey, setEditingTimerSlideKey] = useState<string | null>(null);
  const [collapsedCues, setCollapsedCues] = useState<Record<string, boolean>>({});
  const [bgDropTargetId, setBgDropTargetId] = useState<string | null>(null);
  const [slideDropKey, setSlideDropKey] = useState<string | null>(null);
  const [sectionDropIdx, setSectionDropIdx] = useState<number | null>(null);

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

  // Scroll smoothly to clicked Service Order cue inside Continuous Event View
  useEffect(() => {
    if (!selectedItem?.playlistItemId || eventViewMode !== 'continuous') return;
    const node = sectionRefs.current.get(selectedItem.playlistItemId);
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [selectedItem?.playlistItemId, scrollRequestNonce, eventViewMode]);

  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) ?? null;

  // Determine whether to show the Continuous ProPresenter-style Event View or Focused Item view
  const isStandaloneLibrarySelection = Boolean(selectedItem && !selectedItem.playlistItemId);
  const showContinuousEvent =
    eventViewMode === 'continuous' &&
    Boolean(activePlaylist && activePlaylist.items.length > 0) &&
    !isStandaloneLibrarySelection;

  const backgroundOptions = [
    ...PRESET_BACKGROUNDS.map((p) => ({ id: p.id, label: `Preset: ${p.name}` })),
    ...mediaAssets
      .filter((m) => m.category !== 'foreground-video' && m.category !== 'presentation-asset')
      .map((m) => ({
        id: m.id,
        label: `${m.category === 'background-video' ? 'Video' : 'Image'}: ${m.name}`,
      })),
  ];

  const toggleCueCollapsed = (key: string) => {
    setCollapsedCues((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleDropOnEventSection = async (e: React.DragEvent, insertAtIndex: number) => {
    e.preventDefault();
    setSectionDropIdx(null);
    if (!activePlaylist) return;

    const libPayload = getDragJson<DragLibraryItemPayload>(e.dataTransfer, DND_MIME.LIBRARY_ITEM);
    if (libPayload) {
      const inserted = await insertItemIntoPlaylist(
        activePlaylist.id,
        libPayload.type,
        libPayload.refId,
        insertAtIndex,
      );
      if (inserted) {
        setSelectedItem({ kind: inserted.type, id: inserted.refId, playlistItemId: inserted.id });
      }
      pushToast(`Inserted "${libPayload.label}" into service`, 'success', 2200);
      return;
    }

    const plPayload = getDragJson<DragPlaylistIndexPayload>(e.dataTransfer, DND_MIME.PLAYLIST_INDEX);
    if (plPayload && plPayload.playlistId === activePlaylist.id && plPayload.fromIndex !== insertAtIndex) {
      const bounded = Math.min(activePlaylist.items.length - 1, Math.max(0, insertAtIndex));
      await reorderPlaylistItems(activePlaylist.id, plPayload.fromIndex, bounded);
      return;
    }

    if (!isInternalAppDrag(e.dataTransfer) && e.dataTransfer.files.length > 0) {
      const pptxFiles = Array.from(e.dataTransfer.files).filter((f) => /\.pptx$/i.test(f.name));
      if (pptxFiles.length > 0) {
        try {
          const imported = await importPowerPointFiles(pptxFiles);
          let idx = insertAtIndex;
          for (const r of imported) {
            await insertItemIntoPlaylist(activePlaylist.id, 'presentation', r.deck.id, idx++);
          }
          setEventViewMode('continuous');
          pushToast(`Imported & added ${imported.length} PowerPoint deck(s) to service`, 'success');
        } catch (err) {
          pushToast(`PowerPoint import failed: ${(err as Error).message}`, 'error');
        }
      }
    }
  };

  // --- SECTION RENDERERS (Shared cleanly by Continuous Event View & Focused Single View) ---

  const renderSongSection = (
    song: Song,
    playlistItem?: PlaylistItem,
    cueIndex?: number,
  ) => {
    const sectionKey = playlistItem?.id ?? `lib-song-${song.id}`;
    const flattened = flattenSongSlides(song);
    const activeTheme = themes.find((t) => t.id === song.defaultThemeId) ?? themes[0];
    const effectiveBgId = playlistItem?.backgroundOverrideId ?? song.defaultBackgroundId ?? '';
    const resolvedPreviewBg = resolveBackgroundSpec(effectiveBgId, mediaAssets);
    const isThisSongLooping =
      slideLoop.active && slideLoop.kind === 'song' && slideLoop.itemId === song.id;
    const isSectionLive = live.slide?.kind === 'lyric' && live.slide.songId === song.id;
    const isCollapsed = Boolean(collapsedCues[sectionKey]);
    const songDefaultSecs = song.loopIntervalSeconds ?? 8;
    const songWrapEnabled = song.loopEnabled ?? true;
    const isBgDrop = bgDropTargetId === sectionKey;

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

    const assignBg = (bgId: string | undefined, label?: string) => {
      if (activePlaylist && playlistItem) {
        void updatePlaylistItem(activePlaylist.id, playlistItem.id, {
          backgroundOverrideId: bgId,
        });
      } else {
        void saveSong({ ...song, defaultBackgroundId: bgId });
      }
      if (label) {
        pushToast(`Applied "${label}" to "${song.title}"`, 'success', 2200);
      }
    };

    return (
      <section
        key={sectionKey}
        ref={(el) => {
          if (playlistItem?.id) {
            if (el) sectionRefs.current.set(playlistItem.id, el);
            else sectionRefs.current.delete(playlistItem.id);
          }
        }}
        onDragOver={(e) => {
          if (hasDragType(e.dataTransfer, DND_MIME.BACKGROUND)) {
            e.preventDefault();
            e.stopPropagation();
            setBgDropTargetId(sectionKey);
          } else if (
            playlistItem &&
            cueIndex !== undefined &&
            (hasDragType(e.dataTransfer, DND_MIME.LIBRARY_ITEM) ||
              hasDragType(e.dataTransfer, DND_MIME.PLAYLIST_INDEX))
          ) {
            e.preventDefault();
            setSectionDropIdx(cueIndex);
          }
        }}
        onDragLeave={() => {
          if (bgDropTargetId === sectionKey) setBgDropTargetId(null);
        }}
        onDrop={(e) => {
          const bg = getDragJson<DragBackgroundPayload>(e.dataTransfer, DND_MIME.BACKGROUND);
          if (bg) {
            e.preventDefault();
            e.stopPropagation();
            setBgDropTargetId(null);
            assignBg(bg.backgroundId, bg.label);
            return;
          }
          if (playlistItem && cueIndex !== undefined) {
            void handleDropOnEventSection(e, cueIndex);
          }
        }}
        className={`rounded-xl border transition ${
          isBgDrop
            ? 'border-violet-400 bg-violet-500/10 ring-2 ring-violet-400/60'
            : sectionDropIdx === cueIndex && cueIndex !== undefined
              ? 'border-t-2 border-amber-400 border-x-zinc-800 border-b-zinc-800 bg-zinc-950/60'
              : isSectionLive
                ? 'border-amber-500/45 bg-zinc-950/75 shadow-[0_0_24px_rgba(251,191,36,0.08)]'
                : 'border-zinc-800/80 bg-zinc-950/55'
        }`}
      >
        {/* Section Header Strip */}
        <div
          draggable={Boolean(playlistItem && activePlaylist && cueIndex !== undefined)}
          onDragStart={(e) => {
            if (playlistItem && activePlaylist && cueIndex !== undefined) {
              setDragJson<DragPlaylistIndexPayload>(e.dataTransfer, DND_MIME.PLAYLIST_INDEX, {
                playlistId: activePlaylist.id,
                fromIndex: cueIndex,
              });
              e.dataTransfer.effectAllowed = 'move';
            }
          }}
          className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-950/85 px-3 py-2 rounded-t-xl"
        >
          <div className="flex min-w-0 items-center gap-2">
            {playlistItem && (
              <span title="Drag section header to reorder cue in Service Order">
                <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-zinc-600 hover:text-zinc-300" />
              </span>
            )}
            <button
              type="button"
              onClick={() => toggleCueCollapsed(sectionKey)}
              className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              title={isCollapsed ? 'Expand cue slides' : 'Collapse cue slides'}
            >
              {isCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            <span className="h-4 w-1 rounded-full bg-sky-400" />
            {cueIndex !== undefined && (
              <span className="font-mono text-[11px] font-bold text-zinc-500">
                {String(cueIndex + 1).padStart(2, '0')}
              </span>
            )}
            <Music className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="truncate text-sm font-bold text-zinc-100">{song.title}</h3>
                {isSectionLive && (
                  <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/40">
                    Live
                  </span>
                )}
              </div>
              <p className="text-[10px] text-zinc-500">
                {song.artist ? `${song.artist} • ` : ''}
                {flattened.length} slides
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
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

            <select
              aria-label="Song Arrangement"
              value={song.activeArrangementId}
              onChange={(e) => void saveSong({ ...song, activeArrangementId: e.target.value })}
              className="rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-1 text-[11px] text-zinc-200 outline-none focus:border-amber-500/60"
            >
              {song.arrangements.map((arr) => (
                <option key={arr.id} value={arr.id}>
                  Arr: {arr.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Song Theme"
              value={song.defaultThemeId}
              onChange={(e) => void saveSong({ ...song, defaultThemeId: e.target.value })}
              className="rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-1 text-[11px] text-zinc-200 outline-none focus:border-amber-500/60"
            >
              {themes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-1">
              <Layers className="h-3 w-3 text-zinc-500" />
              <select
                aria-label="Song Background"
                value={effectiveBgId}
                onChange={(e) => assignBg(e.target.value || undefined)}
                className="max-w-32 bg-transparent text-[11px] text-zinc-200 outline-none"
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
              onClick={() => {
                setSelectedItem({ kind: 'song', id: song.id, playlistItemId: playlistItem?.id });
                setActiveMode('reflow');
              }}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
            >
              <FileText className="h-3 w-3 text-sky-400" />
              Reflow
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
        {!isCollapsed && (
          <div className="p-3">
            <div className={`grid gap-2.5 ${SONG_GRID_CLASSES[zoom]}`}>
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
                const timerKey = `song:${sectionKey}:${item.sectionIndex}:${item.slide.id}`;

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
                        ? 'border-amber-400 ring-2 ring-amber-400 shadow-[0_0_22px_rgba(251,191,36,0.22)]'
                        : isNext
                          ? 'border-cyan-400/70 ring-1 ring-cyan-400/60'
                          : 'border-zinc-800 hover:border-zinc-600'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between rounded-t-[11px] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white ${colors.headerBg}`}
                    >
                      <span className="truncate">{item.sectionLabel}</span>
                      <span className="font-mono opacity-85">{item.flatIndex + 1}</span>
                    </div>

                    <div
                      className="relative flex aspect-video w-full items-center justify-center rounded-b-[11px] p-2.5 text-center"
                      style={{
                        background:
                          resolvedPreviewBg?.type === 'preset'
                            ? resolvedPreviewBg.cssGradient
                            : '#111113',
                      }}
                    >
                      <div className="pointer-events-none absolute inset-0 rounded-b-[11px] bg-black/35" />
                      <p className="relative z-10 line-clamp-4 whitespace-pre-wrap text-[11px] font-semibold leading-snug text-white drop-shadow">
                        {item.slide.text || '(Blank Slide)'}
                      </p>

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
        )}
      </section>
    );
  };

  const renderNoticeDeckSection = (
    deck: NoticeDeck,
    playlistItem?: PlaylistItem,
    cueIndex?: number,
  ) => {
    const sectionKey = playlistItem?.id ?? `lib-notice-${deck.id}`;
    const isThisDeckLooping =
      slideLoop.active && slideLoop.kind === 'notice' && slideLoop.itemId === deck.id;
    const isSectionLive = live.slide?.kind === 'notice' && live.slide.deckId === deck.id;
    const isCollapsed = Boolean(collapsedCues[sectionKey]);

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

    const applyBgToNoticeSlide = (slideId: string, bg: DragBackgroundPayload) => {
      const preset = PRESET_BACKGROUNDS.find((p) => p.id === bg.backgroundId);
      const asset = mediaAssets.find((m) => m.id === bg.backgroundId);
      let nextBg: NoticeSlide['background'] | null = null;
      if (preset) {
        nextBg = { type: 'gradient', value: preset.cssGradient, animated: preset.animated };
      } else if (asset) {
        nextBg = {
          type: asset.mimeType.startsWith('video/') ? 'video' : 'image',
          value: asset.id,
          mediaId: asset.id,
        };
      }
      if (!nextBg) return;
      void saveNoticeDeck({
        ...deck,
        slides: deck.slides.map((s) => (s.id === slideId ? { ...s, background: nextBg! } : s)),
      });
      pushToast(`Applied "${bg.label}" to notice slide`, 'success', 2000);
    };

    return (
      <section
        key={sectionKey}
        ref={(el) => {
          if (playlistItem?.id) {
            if (el) sectionRefs.current.set(playlistItem.id, el);
            else sectionRefs.current.delete(playlistItem.id);
          }
        }}
        onDragOver={(e) => {
          if (
            e.dataTransfer.types.includes('Files') ||
            (playlistItem &&
              cueIndex !== undefined &&
              (hasDragType(e.dataTransfer, DND_MIME.LIBRARY_ITEM) ||
                hasDragType(e.dataTransfer, DND_MIME.PLAYLIST_INDEX)))
          ) {
            e.preventDefault();
            if (cueIndex !== undefined) setSectionDropIdx(cueIndex);
          }
        }}
        onDrop={(e) => {
          if (!isInternalAppDrag(e.dataTransfer) && e.dataTransfer.files.length > 0) {
            const imgs = Array.from(e.dataTransfer.files).filter((f) =>
              f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(f.name),
            );
            if (imgs.length > 0) {
              e.preventDefault();
              e.stopPropagation();
              setSectionDropIdx(null);
              void importImagesIntoNoticeDeck(deck.id, imgs).then((added) =>
                pushToast(`Added ${added.length} image slide(s) to "${deck.title}"`, 'success'),
              );
              return;
            }
          }
          if (playlistItem && cueIndex !== undefined) {
            void handleDropOnEventSection(e, cueIndex);
          }
        }}
        className={`rounded-xl border transition ${
          sectionDropIdx === cueIndex && cueIndex !== undefined
            ? 'border-t-2 border-amber-400 border-x-zinc-800 border-b-zinc-800 bg-zinc-950/60'
            : isSectionLive
              ? 'border-emerald-500/45 bg-zinc-950/75 shadow-[0_0_24px_rgba(16,185,129,0.08)]'
              : 'border-zinc-800/80 bg-zinc-950/55'
        }`}
      >
        <div
          draggable={Boolean(playlistItem && activePlaylist && cueIndex !== undefined)}
          onDragStart={(e) => {
            if (playlistItem && activePlaylist && cueIndex !== undefined) {
              setDragJson<DragPlaylistIndexPayload>(e.dataTransfer, DND_MIME.PLAYLIST_INDEX, {
                playlistId: activePlaylist.id,
                fromIndex: cueIndex,
              });
              e.dataTransfer.effectAllowed = 'move';
            }
          }}
          className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-zinc-800/80 bg-zinc-950/85 px-3 py-2"
        >
          <div className="flex min-w-0 items-center gap-2">
            {playlistItem && (
              <span title="Drag section header to reorder cue in Service Order">
                <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-zinc-600 hover:text-zinc-300" />
              </span>
            )}
            <button
              type="button"
              onClick={() => toggleCueCollapsed(sectionKey)}
              className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            >
              {isCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            <span className="h-4 w-1 rounded-full bg-emerald-400" />
            {cueIndex !== undefined && (
              <span className="font-mono text-[11px] font-bold text-zinc-500">
                {String(cueIndex + 1).padStart(2, '0')}
              </span>
            )}
            <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="truncate text-sm font-bold text-zinc-100">{deck.title}</h3>
                {isSectionLive && (
                  <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/40">
                    Live
                  </span>
                )}
              </div>
              <p className="text-[10px] text-zinc-500">
                {deck.slides.length} notice slide{deck.slides.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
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

            <button
              type="button"
              onClick={() => {
                noticeImgTargetDeckRef.current = deck.id;
                noticeImgInputRef.current?.click();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <ImagePlus className="h-3 w-3 text-emerald-400" />
              Import Slides
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedItem({
                  kind: 'notice-deck',
                  id: deck.id,
                  playlistItemId: playlistItem?.id,
                });
                if (deck.slides[0]) setEditingNoticeSlideId(deck.slides[0].id);
                setActiveMode('notice-edit');
              }}
              className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400"
            >
              <PenSquare className="h-3 w-3" />
              Visual Editor
            </button>
          </div>
        </div>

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

        {!isCollapsed && (
          <div className="p-3">
            <div className={`grid gap-2.5 ${MEDIA_GRID_CLASSES[zoom]}`}>
              {deck.slides.map((slide, idx) => {
                const isLive =
                  live.slide?.kind === 'notice' &&
                  live.slide.deckId === deck.id &&
                  live.slide.slideId === slide.id;
                const timerKey = `notice:${sectionKey}:${slide.id}`;
                const cardKey = `notice-card:${deck.id}:${slide.id}`;

                return (
                  <div
                    key={slide.id}
                    draggable
                    onDragStart={(e) => {
                      setDragJson<DragSlideReorderPayload>(e.dataTransfer, DND_MIME.NOTICE_SLIDE, {
                        deckId: deck.id,
                        fromIndex: idx,
                      });
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (
                        hasDragType(e.dataTransfer, DND_MIME.NOTICE_SLIDE) ||
                        hasDragType(e.dataTransfer, DND_MIME.BACKGROUND)
                      ) {
                        e.preventDefault();
                        e.stopPropagation();
                        setSlideDropKey(cardKey);
                      }
                    }}
                    onDragLeave={() => {
                      if (slideDropKey === cardKey) setSlideDropKey(null);
                    }}
                    onDrop={(e) => {
                      setSlideDropKey(null);
                      const bg = getDragJson<DragBackgroundPayload>(
                        e.dataTransfer,
                        DND_MIME.BACKGROUND,
                      );
                      if (bg) {
                        e.preventDefault();
                        e.stopPropagation();
                        applyBgToNoticeSlide(slide.id, bg);
                        return;
                      }
                      const reorder = getDragJson<DragSlideReorderPayload>(
                        e.dataTransfer,
                        DND_MIME.NOTICE_SLIDE,
                      );
                      if (reorder && reorder.deckId === deck.id && reorder.fromIndex !== idx) {
                        e.preventDefault();
                        e.stopPropagation();
                        void reorderNoticeSlides(deck.id, reorder.fromIndex, idx);
                      }
                    }}
                    onClick={() => triggerNoticeSlide(deck, idx, { keepLoop: isThisDeckLooping })}
                    onDoubleClick={() => {
                      setSelectedItem({
                        kind: 'notice-deck',
                        id: deck.id,
                        playlistItemId: playlistItem?.id,
                      });
                      setEditingNoticeSlideId(slide.id);
                      setActiveMode('notice-edit');
                    }}
                    className={`group relative cursor-pointer rounded-xl border transition ${
                      slideDropKey === cardKey
                        ? 'border-cyan-400 ring-2 ring-cyan-400'
                        : isLive
                          ? 'border-amber-400 ring-2 ring-amber-400 shadow-[0_0_22px_rgba(251,191,36,0.22)]'
                          : 'border-zinc-800 hover:border-zinc-600'
                    }`}
                    title="Click to project • Double-click to edit • Drag to reorder or drop a background"
                  >
                    <div className="flex items-center justify-between rounded-t-[11px] bg-emerald-700/85 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      <span className="truncate">{slide.name}</span>
                      <span className="font-mono">{idx + 1}</span>
                    </div>
                    <div className="relative">
                      <div className="overflow-hidden rounded-b-[11px]">
                        <NoticeThumbnail slide={slide} />
                      </div>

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
        )}
      </section>
    );
  };

  const renderPresentationSection = (
    pres: PresentationDeck,
    playlistItem?: PlaylistItem,
    cueIndex?: number,
  ) => {
    const sectionKey = playlistItem?.id ?? `lib-pres-${pres.id}`;
    const activePresLive =
      live.slide?.kind === 'presentation' && live.slide.deckId === pres.id ? live.slide : null;
    const totalAnimations = pres.slides.reduce((acc, s) => acc + (s.animations?.length ?? 0), 0);
    const totalTransitions = pres.slides.filter((s) => Boolean(s.transition)).length;
    const isThisPresLooping =
      slideLoop.active && slideLoop.kind === 'presentation' && slideLoop.itemId === pres.id;
    const isCollapsed = Boolean(collapsedCues[sectionKey]);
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
      <section
        key={sectionKey}
        ref={(el) => {
          if (playlistItem?.id) {
            if (el) sectionRefs.current.set(playlistItem.id, el);
            else sectionRefs.current.delete(playlistItem.id);
          }
        }}
        onDragOver={(e) => {
          if (
            playlistItem &&
            cueIndex !== undefined &&
            (hasDragType(e.dataTransfer, DND_MIME.LIBRARY_ITEM) ||
              hasDragType(e.dataTransfer, DND_MIME.PLAYLIST_INDEX))
          ) {
            e.preventDefault();
            setSectionDropIdx(cueIndex);
          }
        }}
        onDrop={(e) => {
          if (playlistItem && cueIndex !== undefined) {
            void handleDropOnEventSection(e, cueIndex);
          }
        }}
        className={`rounded-xl border transition ${
          sectionDropIdx === cueIndex && cueIndex !== undefined
            ? 'border-t-2 border-amber-400 border-x-zinc-800 border-b-zinc-800 bg-zinc-950/60'
            : activePresLive
              ? 'border-violet-500/50 bg-zinc-950/75 shadow-[0_0_24px_rgba(139,92,246,0.12)]'
              : 'border-zinc-800/80 bg-zinc-950/55'
        }`}
      >
        <div
          draggable={Boolean(playlistItem && activePlaylist && cueIndex !== undefined)}
          onDragStart={(e) => {
            if (playlistItem && activePlaylist && cueIndex !== undefined) {
              setDragJson<DragPlaylistIndexPayload>(e.dataTransfer, DND_MIME.PLAYLIST_INDEX, {
                playlistId: activePlaylist.id,
                fromIndex: cueIndex,
              });
              e.dataTransfer.effectAllowed = 'move';
            }
          }}
          className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-zinc-800/80 bg-zinc-950/85 px-3 py-2"
        >
          <div className="flex min-w-0 items-center gap-2">
            {playlistItem && (
              <span title="Drag section header to reorder cue in Service Order">
                <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-zinc-600 hover:text-zinc-300" />
              </span>
            )}
            <button
              type="button"
              onClick={() => toggleCueCollapsed(sectionKey)}
              className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            >
              {isCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            <span className="h-4 w-1 rounded-full bg-violet-400" />
            {cueIndex !== undefined && (
              <span className="font-mono text-[11px] font-bold text-zinc-500">
                {String(cueIndex + 1).padStart(2, '0')}
              </span>
            )}
            <Presentation className="h-3.5 w-3.5 shrink-0 text-violet-400" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="truncate text-sm font-bold text-zinc-100">{pres.title}</h3>
                {activePresLive && (
                  <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/40">
                    Live
                  </span>
                )}
              </div>
              <p className="text-[10px] text-zinc-500">
                PowerPoint • {pres.slides.length} slides • {totalTransitions} transitions •{' '}
                {totalAnimations} builds
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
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

            {activePresLive && activePresLive.maxBuildStep > 0 && (
              <div className="flex items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/15 px-2 py-0.5 text-xs">
                <Sparkles className="h-3 w-3 text-violet-300" />
                <button
                  type="button"
                  disabled={activePresLive.buildStep <= 0}
                  onClick={() => setPresentationBuildStep(pres, activePresLive.buildStep - 1)}
                  className="rounded p-0.5 text-violet-200 hover:bg-violet-500/30 disabled:opacity-30"
                  title="Previous build animation (ArrowLeft)"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-0.5 font-mono text-[10px] font-bold text-violet-100">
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
                  className="ml-0.5 rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-violet-500"
                >
                  Reveal All
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => pptxInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-600/20 px-2 py-1 text-[11px] font-medium text-violet-200 hover:bg-violet-600/35"
            >
              <FileUp className="h-3 w-3" />
              Import .pptx
            </button>
          </div>
        </div>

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

        {!isCollapsed && (
          <div className="p-3">
            <div className={`grid gap-2.5 ${MEDIA_GRID_CLASSES[zoom]}`}>
              {pres.slides.map((slide, idx) => {
                const isLive = activePresLive?.slideId === slide.id;
                const isNext = activePresLive !== null && activePresLive.slideIndex + 1 === idx;
                const maxStep = getSlideMaxBuildStep(slide);
                const timerKey = `pres:${sectionKey}:${slide.id}`;
                const cardKey = `pres-card:${pres.id}:${slide.id}`;

                return (
                  <div
                    key={slide.id}
                    draggable
                    onDragStart={(e) => {
                      setDragJson<DragSlideReorderPayload>(e.dataTransfer, DND_MIME.PRES_SLIDE, {
                        deckId: pres.id,
                        fromIndex: idx,
                      });
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (hasDragType(e.dataTransfer, DND_MIME.PRES_SLIDE)) {
                        e.preventDefault();
                        e.stopPropagation();
                        setSlideDropKey(cardKey);
                      }
                    }}
                    onDragLeave={() => {
                      if (slideDropKey === cardKey) setSlideDropKey(null);
                    }}
                    onDrop={(e) => {
                      setSlideDropKey(null);
                      const reorder = getDragJson<DragSlideReorderPayload>(
                        e.dataTransfer,
                        DND_MIME.PRES_SLIDE,
                      );
                      if (reorder && reorder.deckId === pres.id && reorder.fromIndex !== idx) {
                        e.preventDefault();
                        e.stopPropagation();
                        void reorderPresentationSlides(pres.id, reorder.fromIndex, idx);
                      }
                    }}
                    onClick={() => {
                      if (isLive && activePresLive && activePresLive.buildStep < maxStep) {
                        setPresentationBuildStep(pres, activePresLive.buildStep + 1);
                      } else {
                        triggerPresentationSlide(pres, idx, 0, { keepLoop: isThisPresLooping });
                      }
                    }}
                    className={`group relative cursor-pointer rounded-xl border transition ${
                      slideDropKey === cardKey
                        ? 'border-cyan-400 ring-2 ring-cyan-400'
                        : isLive
                          ? 'border-amber-400 ring-2 ring-amber-400 shadow-[0_0_22px_rgba(251,191,36,0.22)]'
                          : isNext
                            ? 'border-cyan-400/70 ring-1 ring-cyan-400/60'
                            : 'border-zinc-800 hover:border-zinc-600'
                    }`}
                    title="Click to project / advance animation build • Drag to reorder slides"
                  >
                    <div className="flex items-center justify-between gap-1 rounded-t-[11px] bg-violet-700/85 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      <span className="truncate">{slide.name}</span>
                      <span className="shrink-0 font-mono">{idx + 1}</span>
                    </div>
                    <div className="relative">
                      <div className="overflow-hidden rounded-b-[11px]">
                        <NoticeThumbnail slide={slide} />
                      </div>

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
        )}
      </section>
    );
  };

  const renderVideoSection = (
    videoId: string,
    playlistItem?: PlaylistItem,
    cueIndex?: number,
  ) => {
    const sectionKey = playlistItem?.id ?? `lib-video-${videoId}`;
    const videoAsset = mediaAssets.find((m) => m.id === videoId);
    if (!videoAsset) {
      return (
        <section
          key={sectionKey}
          className="rounded-xl border border-zinc-800/80 bg-zinc-950/50 p-3 text-xs text-zinc-500"
        >
          Missing video asset in local media library.
        </section>
      );
    }

    const endAction: VideoEndAction = playlistItem?.videoEndAction ?? 'clear-to-black';
    const isPlayingLive = live.foregroundVideo?.mediaId === videoAsset.id;
    const isCollapsed = Boolean(collapsedCues[sectionKey]);

    return (
      <section
        key={sectionKey}
        ref={(el) => {
          if (playlistItem?.id) {
            if (el) sectionRefs.current.set(playlistItem.id, el);
            else sectionRefs.current.delete(playlistItem.id);
          }
        }}
        onDragOver={(e) => {
          if (
            playlistItem &&
            cueIndex !== undefined &&
            (hasDragType(e.dataTransfer, DND_MIME.LIBRARY_ITEM) ||
              hasDragType(e.dataTransfer, DND_MIME.PLAYLIST_INDEX))
          ) {
            e.preventDefault();
            setSectionDropIdx(cueIndex);
          }
        }}
        onDrop={(e) => {
          if (playlistItem && cueIndex !== undefined) {
            void handleDropOnEventSection(e, cueIndex);
          }
        }}
        className={`rounded-xl border transition ${
          sectionDropIdx === cueIndex && cueIndex !== undefined
            ? 'border-t-2 border-amber-400 border-x-zinc-800 border-b-zinc-800 bg-zinc-950/60'
            : isPlayingLive
              ? 'border-amber-400/60 bg-zinc-950/80 shadow-[0_0_24px_rgba(251,191,36,0.12)]'
              : 'border-zinc-800/80 bg-zinc-950/55'
        }`}
      >
        <div
          draggable={Boolean(playlistItem && activePlaylist && cueIndex !== undefined)}
          onDragStart={(e) => {
            if (playlistItem && activePlaylist && cueIndex !== undefined) {
              setDragJson<DragPlaylistIndexPayload>(e.dataTransfer, DND_MIME.PLAYLIST_INDEX, {
                playlistId: activePlaylist.id,
                fromIndex: cueIndex,
              });
              e.dataTransfer.effectAllowed = 'move';
            }
          }}
          className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-zinc-800/80 bg-zinc-950/85 px-3 py-2"
        >
          <div className="flex min-w-0 items-center gap-2">
            {playlistItem && (
              <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-zinc-600 hover:text-zinc-300" />
            )}
            <button
              type="button"
              onClick={() => toggleCueCollapsed(sectionKey)}
              className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            >
              {isCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            <span className="h-4 w-1 rounded-full bg-amber-400" />
            {cueIndex !== undefined && (
              <span className="font-mono text-[11px] font-bold text-zinc-500">
                {String(cueIndex + 1).padStart(2, '0')}
              </span>
            )}
            <Film className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="truncate text-sm font-bold text-zinc-100">{videoAsset.name}</h3>
                {isPlayingLive && (
                  <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/40">
                    Playing Live
                  </span>
                )}
              </div>
              <p className="text-[10px] text-zinc-500">
                Foreground Video • {formatDuration(videoAsset.durationSeconds)}
                {videoAsset.width && videoAsset.height
                  ? ` • ${videoAsset.width}×${videoAsset.height}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Video End Action"
              value={endAction}
              onChange={(e) => {
                const next = e.target.value as VideoEndAction;
                if (activePlaylist && playlistItem) {
                  void updatePlaylistItem(activePlaylist.id, playlistItem.id, {
                    videoEndAction: next,
                  });
                }
              }}
              className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 outline-none"
            >
              <option value="clear-to-black">On End: Clear Black</option>
              <option value="clear-to-background">On End: Clear to BG</option>
              <option value="hold-last-frame">On End: Hold Frame</option>
              <option value="loop">On End: Loop</option>
            </select>
            <button
              type="button"
              onClick={() => triggerForegroundVideo(videoAsset, endAction)}
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-zinc-950 hover:bg-amber-400"
            >
              <Play className="h-3 w-3 fill-current" />
              {isPlayingLive ? 'Restart' : 'Play Video'}
            </button>
          </div>
        </div>

        {!isCollapsed && (
          <div className="p-3">
            <div
              onClick={() => triggerForegroundVideo(videoAsset, endAction)}
              className={`group relative flex aspect-video w-64 cursor-pointer flex-col justify-end overflow-hidden rounded-xl border bg-black transition ${
                isPlayingLive
                  ? 'border-amber-400 ring-2 ring-amber-400'
                  : 'border-zinc-800 hover:border-amber-500/60'
              }`}
            >
              {videoAsset.thumbnailDataUrl ? (
                <img
                  src={videoAsset.thumbnailDataUrl}
                  alt={videoAsset.name}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-zinc-700">
                  <Film className="h-10 w-10" />
                </div>
              )}
              <div className="relative z-10 flex items-center justify-between bg-gradient-to-t from-black/95 via-black/55 to-transparent px-2.5 py-2">
                <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-white">
                  <Play className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />
                  <span className="truncate">{videoAsset.name}</span>
                </div>
                <span className="shrink-0 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                  {formatDuration(videoAsset.durationSeconds)}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  };

  // Hidden shared file inputs for Notice slide images & PowerPoint imports
  const sharedInputs = (
    <>
      <input
        ref={noticeImgInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const targetId = noticeImgTargetDeckRef.current;
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (targetId && files.length > 0) {
            void importImagesIntoNoticeDeck(targetId, files).then((added) => {
              pushToast(`Added ${added.length} image slide(s)`, 'success');
            });
          }
          e.target.value = '';
        }}
      />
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
                  pushToast(`Imported "${res[0].deck.title}" (${res[0].slideCount} slides)`, 'success');
                }
              })
              .catch((err: Error) => pushToast(`Import failed: ${err.message}`, 'error'));
          }
          e.target.value = '';
        }}
      />
    </>
  );

  // --- RENDER MAIN CONTINUOUS EVENT VIEW OR FOCUSED SINGLE ITEM VIEW ---
  const renderFocusedItem = () => {
    if (!selectedItem) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-zinc-500">
          <p className="text-sm font-medium text-zinc-300">No item selected</p>
          <p className="mt-1 text-xs">
            Pick or drag a song, notice deck, presentation, or video from the left sidebar.
          </p>
        </div>
      );
    }

    const activePlItem = selectedItem.playlistItemId
      ? activePlaylist?.items.find((i) => i.id === selectedItem.playlistItemId)
      : undefined;

    if (selectedItem.kind === 'song') {
      const song = songs.find((s) => s.id === selectedItem.id);
      return song ? renderSongSection(song, activePlItem) : null;
    }
    if (selectedItem.kind === 'notice-deck') {
      const deck = noticeDecks.find((d) => d.id === selectedItem.id);
      return deck ? renderNoticeDeckSection(deck, activePlItem) : null;
    }
    if (selectedItem.kind === 'presentation') {
      const pres = presentations.find((p) => p.id === selectedItem.id);
      return pres ? renderPresentationSection(pres, activePlItem) : null;
    }
    return renderVideoSection(selectedItem.id, activePlItem);
  };

  return (
    <div data-tour="event-view" className="flex min-h-0 flex-1 flex-col overflow-hidden bg-zinc-900/40">
      {sharedInputs}

      {/* Top Event Toolbar (ProPresenter-inspired continuous event bar in DullPresenter style) */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/90 px-3.5 py-2 select-none">
        <div className="flex min-w-0 items-center gap-2">
          {isStandaloneLibrarySelection && activePlaylist ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const first = activePlaylist.items[0];
                  setEventViewMode('continuous');
                  setSelectedItem(
                    first
                      ? { kind: first.type, id: first.refId, playlistItemId: first.id }
                      : null,
                  );
                }}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-zinc-800"
              >
                <ArrowLeft className="h-3 w-3" />
                Back to Event: {activePlaylist.title}
              </button>
              {selectedItem && (
                <button
                  type="button"
                  onClick={() => {
                    void addItemToPlaylist(activePlaylist.id, selectedItem.kind, selectedItem.id);
                    pushToast(`Added to "${activePlaylist.title}"`, 'success', 2200);
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2 py-1 text-[11px] font-bold text-zinc-950 hover:bg-amber-400"
                >
                  <Plus className="h-3 w-3" />
                  Add to Service
                </button>
              )}
            </>
          ) : activePlaylist ? (
            <>
              <ListVideo className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="truncate text-xs font-bold text-zinc-100">
                {activePlaylist.title}
              </span>
              <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-400">
                {activePlaylist.items.length} cue{activePlaylist.items.length === 1 ? '' : 's'}
              </span>
            </>
          ) : (
            <span className="text-xs font-semibold text-zinc-400">Library Preview</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Continuous Event vs Focused Cue Switcher */}
          {activePlaylist && !isStandaloneLibrarySelection && (
            <div className="flex items-center rounded-md border border-zinc-800 bg-zinc-900 p-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => {
                  setEventViewMode('continuous');
                  void updateActiveProfileLayout({ eventViewMode: 'continuous' });
                }}
                className={`rounded px-2 py-0.5 font-semibold transition ${
                  eventViewMode === 'continuous'
                    ? 'bg-zinc-800 text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                title="Show the entire event continuously top-to-bottom"
              >
                Full Event
              </button>
              <button
                type="button"
                onClick={() => {
                  setEventViewMode('focused');
                  void updateActiveProfileLayout({ eventViewMode: 'focused' });
                }}
                className={`rounded px-2 py-0.5 font-semibold transition ${
                  eventViewMode === 'focused'
                    ? 'bg-zinc-800 text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                title="Show only the currently selected service cue"
              >
                Focused Cue
              </button>
            </div>
          )}

          {/* Slide Thumbnail Size Zoom (S / M / L) */}
          <div className="flex items-center rounded-md border border-zinc-800 bg-zinc-900 p-0.5 text-[10px]">
            {(['sm', 'md', 'lg'] as SlideZoomLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setZoom(lvl)}
                className={`rounded px-1.5 py-0.5 font-bold uppercase transition ${
                  zoom === lvl ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'
                }`}
                title={`Slide grid size: ${lvl.toUpperCase()}`}
              >
                {lvl === 'sm' ? 'S' : lvl === 'md' ? 'M' : 'L'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scrollable Workspace Body */}
      <div
        className="flex-1 space-y-3.5 overflow-y-auto p-3.5"
        onDragOver={(e) => {
          if (
            hasDragType(e.dataTransfer, DND_MIME.LIBRARY_ITEM) ||
            e.dataTransfer.types.includes('Files')
          ) {
            e.preventDefault();
          }
        }}
        onDragLeave={() => setSectionDropIdx(null)}
        onDrop={(e) => {
          if (activePlaylist && showContinuousEvent) {
            void handleDropOnEventSection(e, activePlaylist.items.length);
          }
        }}
      >
        {showContinuousEvent && activePlaylist ? (
          <>
            {activePlaylist.items.map((plItem, idx) => {
              if (plItem.type === 'song') {
                const song = songs.find((s) => s.id === plItem.refId);
                return song ? renderSongSection(song, plItem, idx) : null;
              }
              if (plItem.type === 'notice-deck') {
                const deck = noticeDecks.find((d) => d.id === plItem.refId);
                return deck ? renderNoticeDeckSection(deck, plItem, idx) : null;
              }
              if (plItem.type === 'presentation') {
                const pres = presentations.find((p) => p.id === plItem.refId);
                return pres ? renderPresentationSection(pres, plItem, idx) : null;
              }
              return renderVideoSection(plItem.refId, plItem, idx);
            })}

            {/* Bottom Drop Strip for adding items to end of Event */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setSectionDropIdx(activePlaylist.items.length);
              }}
              onDrop={(e) => {
                e.stopPropagation();
                void handleDropOnEventSection(e, activePlaylist.items.length);
              }}
              className={`rounded-xl border border-dashed py-3 text-center text-[11px] transition ${
                sectionDropIdx === activePlaylist.items.length
                  ? 'border-amber-400 bg-amber-500/10 text-amber-200'
                  : 'border-zinc-800/80 text-zinc-600'
              }`}
            >
              Drag any song, notice deck, PowerPoint (.pptx), or video here to append to{' '}
              <span className="text-zinc-400">{activePlaylist.title}</span>
            </div>
          </>
        ) : (
          renderFocusedItem()
        )}
      </div>
    </div>
  );
}
