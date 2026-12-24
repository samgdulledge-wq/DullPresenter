import { create } from 'zustand';
import { syncBus } from '../sync/broadcastSync';
import type {
  ActiveBackgroundState,
  ActiveForegroundVideoState,
  ActiveSlideState,
  LiveOutputState,
  LyricTheme,
  MediaAsset,
  NextSlidePreview,
  NoticeDeck,
  PresentationDeck,
  ServicePlaylist,
  Song,
  StageLayoutMode,
  StageTimerState,
  VideoEndAction,
  VideoTelemetry,
} from '../types/models';
import { flattenSongSlides } from '../utils/arrangement';
import { getSlideMaxBuildStep } from '../utils/pptxImporter';
import { DEFAULT_THEMES, PRESET_BACKGROUNDS } from '../utils/seedData';

export interface NoticeLoopStatus {
  active: boolean;
  paused: boolean;
  deckId: string | null;
  intervalSeconds: number;
  nextAdvanceAtMs: number | null;
}

export type SlideLoopKind = 'song' | 'notice' | 'presentation';

export interface SlideLoopStatus {
  active: boolean;
  paused: boolean;
  kind: SlideLoopKind | null;
  itemId: string | null;
  /** 'element' loops across all slides; 'single-slide' auto-advances only slides with individual timers */
  mode: 'element' | 'single-slide';
  wrap: boolean;
  intervalSeconds: number;
  nextAdvanceAtMs: number | null;
}

export interface LiveStepContext {
  songs: Song[];
  noticeDecks: NoticeDeck[];
  presentations?: PresentationDeck[];
  themes: LyricTheme[];
  mediaAssets: MediaAsset[];
  activePlaylist?: ServicePlaylist | null;
}

interface LiveStore {
  live: LiveOutputState;
  noticeLoop: NoticeLoopStatus;
  slideLoop: SlideLoopStatus;
  audienceConnected: boolean;
  audienceAudioUnlocked: boolean;
  stageConnected: boolean;
  videoTelemetry: VideoTelemetry;

  // Internal tracking for heartbeat timestamps
  lastAudiencePongMs: number;
  lastStagePongMs: number;

  // Trigger cues
  triggerSongSlide: (
    song: Song,
    flatIndex: number,
    theme: LyricTheme | undefined,
    options?: {
      backgroundId?: string;
      mediaAssets?: MediaAsset[];
      forceBackground?: boolean;
      keepLoop?: boolean;
    },
  ) => void;
  triggerNoticeSlide: (deck: NoticeDeck, slideIndex: number, options?: { keepLoop?: boolean }) => void;
  triggerPresentationSlide: (
    deck: PresentationDeck,
    slideIndex: number,
    buildStep?: number,
    options?: { keepLoop?: boolean },
  ) => void;
  setPresentationBuildStep: (deck: PresentationDeck, buildStep: number) => void;
  triggerBackground: (backgroundId: string, mediaAssets: MediaAsset[]) => void;
  triggerForegroundVideo: (asset: MediaAsset, endAction?: VideoEndAction) => void;

  // Step forward/backward in currently live song, notice deck, or presentation (including build steps)
  stepLiveSlide: (delta: 1 | -1, context: LiveStepContext) => boolean;

  // Universal auto-loop / slide-advance timers (Song, Notice, Presentation)
  startSongLoop: (
    song: Song,
    startIndex: number,
    theme: LyricTheme | undefined,
    options?: { backgroundId?: string; mediaAssets?: MediaAsset[] },
  ) => void;
  startNoticeLoop: (deck: NoticeDeck, startIndex?: number) => void;
  startPresentationLoop: (deck: PresentationDeck, startIndex?: number) => void;
  toggleSlideLoopPause: () => void;
  stopSlideLoop: () => void;
  advanceSlideLoopTick: (context: LiveStepContext) => void;

  // Backwards-compatible aliases for notice loop callers
  toggleNoticeLoopPause: () => void;
  stopNoticeLoop: () => void;
  advanceNoticeLoopTick: (noticeDecks: NoticeDeck[]) => void;

  // Foreground video transport
  sendVideoCommand: (command: 'play' | 'pause' | 'seek' | 'restart' | 'volume', value?: number) => void;
  setForegroundVideoEndAction: (endAction: VideoEndAction) => void;
  handleVideoTelemetry: (telemetry: VideoTelemetry) => void;
  handleVideoEnded: (mediaId: string, endAction: VideoEndAction) => void;

  // Independent Clear Controls
  clearAll: () => void;
  clearSlide: () => void;
  clearBackground: () => void;
  clearVideo: () => void;

  // Stage Controls
  setStageAlert: (message: string | null) => void;
  setStageLayout: (layout: StageLayoutMode) => void;
  configureStageTimer: (patch: Partial<StageTimerState>) => void;
  startStageTimer: () => void;
  pauseStageTimer: () => void;
  resetStageTimer: () => void;

  // Global output preferences
  setTransitionMs: (ms: number) => void;
  setClock24h: (clock24h: boolean) => void;
  setAudioOutputDeviceId: (deviceId: string | undefined) => void;

  // Multi-window sync helpers
  broadcastSnapshot: () => void;
  applyExternalSnapshot: (snapshot: LiveOutputState) => void;
  markPong: (from: 'audience' | 'stage', audioUnlocked?: boolean) => void;
  refreshConnectionLiveness: () => void;
}

const INITIAL_TIMER: StageTimerState = {
  mode: 'countdown',
  durationSeconds: 5 * 60,
  running: false,
  startedAtMs: null,
  accumulatedSeconds: 0,
};

const INITIAL_LIVE_STATE: LiveOutputState = {
  transitionMs: 450,
  background: null,
  slide: null,
  foregroundVideo: null,
  nextSlide: null,
  currentItemTitle: '',
  stageAlert: null,
  stageTimer: INITIAL_TIMER,
  stageLayout: 'classic',
  audioOutputDeviceId: '',
  clock24h: false,
  updatedAt: Date.now(),
};

const INITIAL_TELEMETRY: VideoTelemetry = {
  mediaId: null,
  currentTime: 0,
  duration: 0,
  paused: true,
  ended: false,
  audioUnlocked: false,
  updatedAt: 0,
};

const INACTIVE_SLIDE_LOOP: SlideLoopStatus = {
  active: false,
  paused: false,
  kind: null,
  itemId: null,
  mode: 'element',
  wrap: true,
  intervalSeconds: 8,
  nextAdvanceAtMs: null,
};

const INACTIVE_NOTICE_LOOP: NoticeLoopStatus = {
  active: false,
  paused: false,
  deckId: null,
  intervalSeconds: 8,
  nextAdvanceAtMs: null,
};

function toNoticeLoopStatus(sl: SlideLoopStatus): NoticeLoopStatus {
  if (sl.active && sl.kind === 'notice') {
    return {
      active: true,
      paused: sl.paused,
      deckId: sl.itemId,
      intervalSeconds: sl.intervalSeconds,
      nextAdvanceAtMs: sl.nextAdvanceAtMs,
    };
  }
  return INACTIVE_NOTICE_LOOP;
}

export function resolveBackgroundSpec(
  backgroundId: string,
  mediaAssets: MediaAsset[],
): ActiveBackgroundState | null {
  if (!backgroundId) return null;

  if (backgroundId.startsWith('preset:')) {
    const preset = PRESET_BACKGROUNDS.find((p) => p.id === backgroundId);
    if (!preset) return null;
    return {
      key: `preset:${preset.id}`,
      type: 'preset',
      presetId: preset.id,
      cssGradient: preset.cssGradient,
      animated: preset.animated,
      label: preset.name,
    };
  }

  const asset = mediaAssets.find((m) => m.id === backgroundId);
  if (!asset) return null;

  const isVideo = asset.mimeType.startsWith('video/') || asset.category === 'background-video';
  return {
    key: `media:${asset.id}`,
    type: isVideo ? 'video' : 'image',
    mediaId: asset.id,
    label: asset.name,
  };
}

export const useLiveStore = create<LiveStore>((set, get) => {
  const commitLive = (updater: (prev: LiveOutputState) => LiveOutputState) => {
    const next = { ...updater(get().live), updatedAt: Date.now() };
    set({ live: next });
    syncBus.post({ type: 'LIVE_STATE_SNAPSHOT', state: next });
  };

  const setSlideLoop = (nextLoop: SlideLoopStatus) => {
    set({
      slideLoop: nextLoop,
      noticeLoop: toNoticeLoopStatus(nextLoop),
    });
  };

  const syncSlideTimerAfterTrigger = (
    kind: SlideLoopKind,
    itemId: string,
    defaultIntervalSeconds: number,
    wrap: boolean,
    slideOverrideSeconds: number | undefined,
    keepLoop: boolean,
  ) => {
    const currentLoop = get().slideLoop;
    const isSameElementLoop =
      keepLoop &&
      currentLoop.active &&
      currentLoop.kind === kind &&
      currentLoop.itemId === itemId &&
      currentLoop.mode === 'element';

    if (isSameElementLoop) {
      if (!currentLoop.paused) {
        const secs = Math.max(1, slideOverrideSeconds ?? defaultIntervalSeconds);
        setSlideLoop({
          ...currentLoop,
          wrap,
          intervalSeconds: secs,
          nextAdvanceAtMs: Date.now() + secs * 1000,
        });
      }
      return;
    }

    // If an individual slide has an explicit timer override, automatically count down & advance that slide
    if (typeof slideOverrideSeconds === 'number' && slideOverrideSeconds > 0) {
      const secs = Math.max(1, slideOverrideSeconds);
      setSlideLoop({
        active: true,
        paused: false,
        kind,
        itemId,
        mode: 'single-slide',
        wrap,
        intervalSeconds: secs,
        nextAdvanceAtMs: Date.now() + secs * 1000,
      });
      return;
    }

    // Otherwise stop any unrelated or expired single-slide timer
    if (currentLoop.active) {
      setSlideLoop(INACTIVE_SLIDE_LOOP);
    }
  };

  return {
    live: INITIAL_LIVE_STATE,
    noticeLoop: INACTIVE_NOTICE_LOOP,
    slideLoop: INACTIVE_SLIDE_LOOP,
    audienceConnected: false,
    audienceAudioUnlocked: false,
    stageConnected: false,
    videoTelemetry: INITIAL_TELEMETRY,
    lastAudiencePongMs: 0,
    lastStagePongMs: 0,

    triggerSongSlide: (song, flatIndex, theme, options) => {
      const flattened = flattenSongSlides(song);
      const entry = flattened[flatIndex];
      if (!entry) return;

      const resolvedTheme = theme ?? DEFAULT_THEMES[0];
      const wrap = song.loopEnabled ?? false;

      let resolvedBackground: ActiveBackgroundState | null = get().live.background;
      const candidateBgId = options?.backgroundId ?? song.defaultBackgroundId;
      const prevSlide = get().live.slide;
      const shouldAttachBg =
        Boolean(candidateBgId) &&
        (options?.forceBackground ||
          !resolvedBackground ||
          (prevSlide?.kind === 'lyric' && prevSlide.songId !== song.id) ||
          prevSlide?.kind === 'notice' ||
          prevSlide?.kind === 'presentation');

      if (shouldAttachBg && candidateBgId) {
        const resolvedBg = resolveBackgroundSpec(candidateBgId, options?.mediaAssets ?? []);
        if (resolvedBg) {
          resolvedBackground = resolvedBg;
        }
      }

      const nextIdx =
        flatIndex + 1 < flattened.length
          ? flatIndex + 1
          : wrap && flattened.length > 1
            ? 0
            : -1;
      const nextEntry = nextIdx >= 0 ? flattened[nextIdx] : null;
      const nextPreviewSlide: ActiveSlideState | null = nextEntry
        ? {
            kind: 'lyric',
            key: `preview:lyric:${song.id}:${nextIdx}:${nextEntry.slide.id}:${resolvedTheme.updatedAt}`,
            songId: song.id,
            songTitle: song.title,
            sectionLabel: nextEntry.sectionLabel,
            sectionGroup: nextEntry.sectionGroup,
            slideId: nextEntry.slide.id,
            slideIndex: nextIdx,
            totalSlides: flattened.length,
            text: nextEntry.slide.text,
            notes: nextEntry.slide.notes,
            theme: resolvedTheme,
          }
        : null;

      const nextPreview: NextSlidePreview = nextEntry
        ? {
            label: nextEntry.sectionLabel,
            text: nextEntry.slide.text,
            kind: 'lyric',
            previewSlide: nextPreviewSlide,
            previewBackground: resolvedBackground,
          }
        : {
            label: 'End of Song',
            text: '— End of song —',
            kind: 'end',
            previewSlide: null,
            previewBackground: null,
          };

      commitLive((prev) => ({
        ...prev,
        background: resolvedBackground,
        foregroundVideo: null,
        currentItemTitle: song.title,
        nextSlide: nextPreview,
        slide: {
          kind: 'lyric',
          key: `lyric:${song.id}:${flatIndex}:${entry.slide.id}:${resolvedTheme.updatedAt}`,
          songId: song.id,
          songTitle: song.title,
          sectionLabel: entry.sectionLabel,
          sectionGroup: entry.sectionGroup,
          slideId: entry.slide.id,
          slideIndex: flatIndex,
          totalSlides: flattened.length,
          text: entry.slide.text,
          notes: entry.slide.notes,
          theme: resolvedTheme,
        },
      }));

      syncSlideTimerAfterTrigger(
        'song',
        song.id,
        Math.max(1, song.loopIntervalSeconds ?? 8),
        song.loopEnabled ?? true,
        entry.slide.durationOverrideSeconds,
        Boolean(options?.keepLoop),
      );
    },

    triggerNoticeSlide: (deck, slideIndex, options) => {
      const slide = deck.slides[slideIndex];
      if (!slide) return;

      const nextIdx =
        slideIndex + 1 < deck.slides.length
          ? slideIndex + 1
          : deck.loopEnabled && deck.slides.length > 1
            ? 0
            : -1;
      const nextNotice = nextIdx >= 0 ? deck.slides[nextIdx] : null;
      const nextPreviewSlide: ActiveSlideState | null = nextNotice
        ? {
            kind: 'notice',
            key: `preview:notice:${deck.id}:${nextNotice.id}:${deck.updatedAt}`,
            deckId: deck.id,
            deckTitle: deck.title,
            slideId: nextNotice.id,
            slideIndex: nextIdx,
            totalSlides: deck.slides.length,
            slide: nextNotice,
          }
        : null;

      const nextPreview: NextSlidePreview = nextNotice
        ? {
            label: `Notice ${nextIdx + 1}/${deck.slides.length}`,
            text: nextNotice.name,
            kind: 'notice',
            previewSlide: nextPreviewSlide,
            previewBackground: null,
          }
        : {
            label: 'End of Notices',
            text: '— End of notice deck —',
            kind: 'end',
            previewSlide: null,
            previewBackground: null,
          };

      commitLive((prev) => ({
        ...prev,
        foregroundVideo: null,
        currentItemTitle: deck.title,
        nextSlide: nextPreview,
        slide: {
          kind: 'notice',
          key: `notice:${deck.id}:${slide.id}:${deck.updatedAt}`,
          deckId: deck.id,
          deckTitle: deck.title,
          slideId: slide.id,
          slideIndex,
          totalSlides: deck.slides.length,
          slide,
        },
      }));

      syncSlideTimerAfterTrigger(
        'notice',
        deck.id,
        Math.max(1, deck.loopIntervalSeconds || 8),
        deck.loopEnabled,
        slide.durationOverrideSeconds,
        Boolean(options?.keepLoop),
      );
    },

    triggerPresentationSlide: (deck, slideIndex, buildStep = 0, options) => {
      const slide = deck.slides[slideIndex];
      if (!slide) return;

      const maxBuildStep = getSlideMaxBuildStep(slide);
      const clampedStep = Math.max(0, Math.min(maxBuildStep, buildStep));
      const wrap = deck.loopEnabled ?? false;

      const nextSlideIdx =
        slideIndex + 1 < deck.slides.length
          ? slideIndex + 1
          : wrap && deck.slides.length > 1
            ? 0
            : -1;
      const nextSlideObj = nextSlideIdx >= 0 ? deck.slides[nextSlideIdx] : null;

      let nextPreview: NextSlidePreview;
      if (clampedStep < maxBuildStep) {
        nextPreview = {
          label: `Build Step ${clampedStep + 1}/${maxBuildStep}`,
          text: `Next animation on "${slide.name}"`,
          kind: 'presentation',
          previewSlide: {
            kind: 'presentation',
            key: `preview:pres:${deck.id}:${slide.id}:step:${clampedStep + 1}`,
            deckId: deck.id,
            deckTitle: deck.title,
            slideId: slide.id,
            slideIndex,
            totalSlides: deck.slides.length,
            buildStep: clampedStep + 1,
            maxBuildStep,
            slide,
          },
          previewBackground: null,
        };
      } else if (nextSlideObj) {
        nextPreview = {
          label: `Slide ${nextSlideIdx + 1}/${deck.slides.length}`,
          text: nextSlideObj.name,
          kind: 'presentation',
          previewSlide: {
            kind: 'presentation',
            key: `preview:pres:${deck.id}:${nextSlideObj.id}:${deck.updatedAt}`,
            deckId: deck.id,
            deckTitle: deck.title,
            slideId: nextSlideObj.id,
            slideIndex: nextSlideIdx,
            totalSlides: deck.slides.length,
            buildStep: 0,
            maxBuildStep: getSlideMaxBuildStep(nextSlideObj),
            slide: nextSlideObj,
          },
          previewBackground: null,
        };
      } else {
        nextPreview = {
          label: 'End of Presentation',
          text: '— End of presentation —',
          kind: 'end',
          previewSlide: null,
          previewBackground: null,
        };
      }

      commitLive((prev) => ({
        ...prev,
        foregroundVideo: null,
        currentItemTitle: deck.title,
        nextSlide: nextPreview,
        slide: {
          kind: 'presentation',
          // Keep key stable across buildStep changes so slide transition does NOT re-trigger
          key: `pres:${deck.id}:${slide.id}:${deck.updatedAt}`,
          deckId: deck.id,
          deckTitle: deck.title,
          slideId: slide.id,
          slideIndex,
          totalSlides: deck.slides.length,
          buildStep: clampedStep,
          maxBuildStep,
          slide,
        },
      }));

      syncSlideTimerAfterTrigger(
        'presentation',
        deck.id,
        Math.max(1, deck.loopIntervalSeconds ?? 8),
        deck.loopEnabled ?? true,
        slide.durationOverrideSeconds,
        Boolean(options?.keepLoop),
      );
    },

    setPresentationBuildStep: (deck, buildStep) => {
      const current = get().live.slide;
      if (!current || current.kind !== 'presentation' || current.deckId !== deck.id) return;
      get().triggerPresentationSlide(deck, current.slideIndex, buildStep, {
        keepLoop: get().slideLoop.active && get().slideLoop.itemId === deck.id,
      });
    },

    triggerBackground: (backgroundId, mediaAssets) => {
      const bg = resolveBackgroundSpec(backgroundId, mediaAssets);
      if (!bg) return;
      commitLive((prev) => ({
        ...prev,
        background: bg,
        nextSlide:
          prev.nextSlide && prev.nextSlide.kind === 'lyric'
            ? { ...prev.nextSlide, previewBackground: bg }
            : prev.nextSlide,
      }));
    },

    triggerForegroundVideo: (asset, endAction = 'clear-to-black') => {
      if (get().slideLoop.active) {
        get().stopSlideLoop();
      }
      const prevRevision = get().live.foregroundVideo?.revision ?? 0;
      const fg: ActiveForegroundVideoState = {
        key: `fg:${asset.id}:${prevRevision + 1}`,
        mediaId: asset.id,
        title: asset.name,
        endAction,
        playing: true,
        volume: get().live.foregroundVideo?.volume ?? 1,
        muted: false,
        revision: prevRevision + 1,
      };
      set({
        videoTelemetry: {
          mediaId: asset.id,
          currentTime: 0,
          duration: asset.durationSeconds ?? 0,
          paused: false,
          ended: false,
          audioUnlocked: get().audienceAudioUnlocked,
          updatedAt: Date.now(),
        },
      });
      commitLive((prev) => ({
        ...prev,
        currentItemTitle: asset.name,
        foregroundVideo: fg,
        nextSlide: {
          label: 'Video Playing',
          text: `${asset.name} (${endAction.replace(/-/g, ' ')})`,
          kind: 'video',
          previewSlide: null,
          previewBackground: null,
        },
      }));
    },

    stepLiveSlide: (
      delta,
      { songs, noticeDecks, presentations = [], themes, mediaAssets, activePlaylist },
    ) => {
      const current = get().live.slide;
      if (!current) return false;

      // Helper to seamlessly jump to the next/previous item in the continuous Service Event
      const stepAcrossPlaylist = (
        curType: 'song' | 'notice-deck' | 'presentation',
        curRefId: string,
      ): boolean => {
        if (!activePlaylist || activePlaylist.items.length < 2) return false;
        const curPlIdx = activePlaylist.items.findIndex(
          (it) => it.type === curType && it.refId === curRefId,
        );
        if (curPlIdx === -1) return false;
        const nextPlItem = activePlaylist.items[curPlIdx + delta];
        if (!nextPlItem) return false;

        if (nextPlItem.type === 'song') {
          const nextSong = songs.find((s) => s.id === nextPlItem.refId);
          if (!nextSong) return false;
          const flat = flattenSongSlides(nextSong);
          if (flat.length === 0) return false;
          const nextTheme = themes.find((t) => t.id === nextSong.defaultThemeId) ?? themes[0];
          const targetIdx = delta > 0 ? 0 : flat.length - 1;
          get().triggerSongSlide(nextSong, targetIdx, nextTheme, {
            backgroundId: nextPlItem.backgroundOverrideId ?? nextSong.defaultBackgroundId,
            mediaAssets,
          });
          return true;
        }
        if (nextPlItem.type === 'notice-deck') {
          const nextDeck = noticeDecks.find((d) => d.id === nextPlItem.refId);
          if (!nextDeck || nextDeck.slides.length === 0) return false;
          const targetIdx = delta > 0 ? 0 : nextDeck.slides.length - 1;
          get().triggerNoticeSlide(nextDeck, targetIdx);
          return true;
        }
        if (nextPlItem.type === 'presentation') {
          const nextPres = presentations.find((p) => p.id === nextPlItem.refId);
          if (!nextPres || nextPres.slides.length === 0) return false;
          const targetIdx = delta > 0 ? 0 : nextPres.slides.length - 1;
          const step = delta > 0 ? 0 : getSlideMaxBuildStep(nextPres.slides[targetIdx]);
          get().triggerPresentationSlide(nextPres, targetIdx, step);
          return true;
        }
        if (nextPlItem.type === 'video') {
          const nextVid = mediaAssets.find((m) => m.id === nextPlItem.refId);
          if (!nextVid) return false;
          get().triggerForegroundVideo(nextVid, nextPlItem.videoEndAction ?? 'clear-to-black');
          return true;
        }
        return false;
      };

      if (current.kind === 'lyric') {
        const song = songs.find((s) => s.id === current.songId);
        if (!song) return false;
        const flattened = flattenSongSlides(song);
        if (flattened.length === 0) return false;
        let target = current.slideIndex + delta;
        if (target < 0) {
          if (song.loopEnabled) target = flattened.length - 1;
          else return stepAcrossPlaylist('song', song.id);
        }
        if (target >= flattened.length) {
          if (song.loopEnabled) target = 0;
          else return stepAcrossPlaylist('song', song.id);
        }
        const theme = themes.find((t) => t.id === song.defaultThemeId) ?? themes[0];
        get().triggerSongSlide(song, target, theme, {
          mediaAssets,
          keepLoop: get().slideLoop.active && get().slideLoop.itemId === song.id,
        });
        return true;
      }

      if (current.kind === 'notice') {
        const deck = noticeDecks.find((d) => d.id === current.deckId);
        if (!deck || deck.slides.length === 0) return false;
        let target = current.slideIndex + delta;
        if (target < 0) {
          if (deck.loopEnabled) target = deck.slides.length - 1;
          else return stepAcrossPlaylist('notice-deck', deck.id);
        }
        if (target >= deck.slides.length) {
          if (deck.loopEnabled) target = 0;
          else return stepAcrossPlaylist('notice-deck', deck.id);
        }
        get().triggerNoticeSlide(deck, target, {
          keepLoop: get().slideLoop.active && get().slideLoop.itemId === deck.id,
        });
        return true;
      }

      if (current.kind === 'presentation') {
        const deck = presentations.find((p) => p.id === current.deckId);
        if (!deck || deck.slides.length === 0) return false;
        const keepLoop = get().slideLoop.active && get().slideLoop.itemId === deck.id;

        if (delta > 0) {
          if (current.buildStep < current.maxBuildStep) {
            get().triggerPresentationSlide(deck, current.slideIndex, current.buildStep + 1, {
              keepLoop,
            });
            return true;
          }
          let nextIdx = current.slideIndex + 1;
          if (nextIdx >= deck.slides.length) {
            if (deck.loopEnabled) nextIdx = 0;
            else return stepAcrossPlaylist('presentation', deck.id);
          }
          get().triggerPresentationSlide(deck, nextIdx, 0, { keepLoop });
          return true;
        }

        if (current.buildStep > 0) {
          get().triggerPresentationSlide(deck, current.slideIndex, current.buildStep - 1, {
            keepLoop,
          });
          return true;
        }
        let prevIdx = current.slideIndex - 1;
        if (prevIdx < 0) {
          if (deck.loopEnabled) prevIdx = deck.slides.length - 1;
          else return stepAcrossPlaylist('presentation', deck.id);
        }
        const prevMax = getSlideMaxBuildStep(deck.slides[prevIdx]);
        get().triggerPresentationSlide(deck, prevIdx, prevMax, { keepLoop });
        return true;
      }

      return false;
    },

    startSongLoop: (song, startIndex = 0, theme, options) => {
      const flattened = flattenSongSlides(song);
      if (flattened.length === 0) return;
      const safeIndex = Math.min(Math.max(0, startIndex), flattened.length - 1);
      const slide = flattened[safeIndex].slide;
      const secs = Math.max(1, slide.durationOverrideSeconds ?? song.loopIntervalSeconds ?? 8);
      setSlideLoop({
        active: true,
        paused: false,
        kind: 'song',
        itemId: song.id,
        mode: 'element',
        wrap: song.loopEnabled ?? true,
        intervalSeconds: secs,
        nextAdvanceAtMs: Date.now() + secs * 1000,
      });
      get().triggerSongSlide(song, safeIndex, theme, {
        ...options,
        keepLoop: true,
      });
    },

    startNoticeLoop: (deck, startIndex = 0) => {
      if (deck.slides.length === 0) return;
      const safeIndex = Math.min(Math.max(0, startIndex), deck.slides.length - 1);
      const slide = deck.slides[safeIndex];
      const secs = Math.max(1, slide.durationOverrideSeconds ?? deck.loopIntervalSeconds ?? 8);
      setSlideLoop({
        active: true,
        paused: false,
        kind: 'notice',
        itemId: deck.id,
        mode: 'element',
        wrap: deck.loopEnabled,
        intervalSeconds: secs,
        nextAdvanceAtMs: Date.now() + secs * 1000,
      });
      get().triggerNoticeSlide(deck, safeIndex, { keepLoop: true });
    },

    startPresentationLoop: (deck, startIndex = 0) => {
      if (deck.slides.length === 0) return;
      const safeIndex = Math.min(Math.max(0, startIndex), deck.slides.length - 1);
      const slide = deck.slides[safeIndex];
      const secs = Math.max(1, slide.durationOverrideSeconds ?? deck.loopIntervalSeconds ?? 8);
      setSlideLoop({
        active: true,
        paused: false,
        kind: 'presentation',
        itemId: deck.id,
        mode: 'element',
        wrap: deck.loopEnabled ?? true,
        intervalSeconds: secs,
        nextAdvanceAtMs: Date.now() + secs * 1000,
      });
      get().triggerPresentationSlide(deck, safeIndex, 0, { keepLoop: true });
    },

    toggleSlideLoopPause: () => {
      const loop = get().slideLoop;
      if (!loop.active) return;
      if (loop.paused) {
        setSlideLoop({
          ...loop,
          paused: false,
          nextAdvanceAtMs: Date.now() + loop.intervalSeconds * 1000,
        });
      } else {
        setSlideLoop({
          ...loop,
          paused: true,
          nextAdvanceAtMs: null,
        });
      }
    },

    stopSlideLoop: () => {
      setSlideLoop(INACTIVE_SLIDE_LOOP);
    },

    advanceSlideLoopTick: ({ songs, noticeDecks, presentations = [], themes, mediaAssets }) => {
      const loop = get().slideLoop;
      if (!loop.active || loop.paused || !loop.kind || !loop.itemId || !loop.nextAdvanceAtMs) {
        return;
      }
      if (Date.now() < loop.nextAdvanceAtMs) return;

      const currentSlide = get().live.slide;
      const keepLoop = loop.mode === 'element';

      if (loop.kind === 'song') {
        const song = songs.find((s) => s.id === loop.itemId);
        const flattened = song ? flattenSongSlides(song) : [];
        if (!song || flattened.length === 0) {
          get().stopSlideLoop();
          return;
        }
        const currentIdx =
          currentSlide?.kind === 'lyric' && currentSlide.songId === song.id
            ? currentSlide.slideIndex
            : -1;
        let nextIdx = currentIdx + 1;
        if (nextIdx >= flattened.length) {
          if (loop.wrap) nextIdx = 0;
          else {
            get().stopSlideLoop();
            return;
          }
        }
        const theme = themes.find((t) => t.id === song.defaultThemeId) ?? themes[0];
        get().triggerSongSlide(song, nextIdx, theme, { mediaAssets, keepLoop });
        return;
      }

      if (loop.kind === 'notice') {
        const deck = noticeDecks.find((d) => d.id === loop.itemId);
        if (!deck || deck.slides.length === 0) {
          get().stopSlideLoop();
          return;
        }
        const currentIdx =
          currentSlide?.kind === 'notice' && currentSlide.deckId === deck.id
            ? currentSlide.slideIndex
            : -1;
        let nextIdx = currentIdx + 1;
        if (nextIdx >= deck.slides.length) {
          if (loop.wrap) nextIdx = 0;
          else {
            get().stopSlideLoop();
            return;
          }
        }
        get().triggerNoticeSlide(deck, nextIdx, { keepLoop });
        return;
      }

      if (loop.kind === 'presentation') {
        const deck = presentations.find((p) => p.id === loop.itemId);
        if (!deck || deck.slides.length === 0) {
          get().stopSlideLoop();
          return;
        }
        if (
          currentSlide?.kind === 'presentation' &&
          currentSlide.deckId === deck.id &&
          currentSlide.buildStep < currentSlide.maxBuildStep
        ) {
          get().triggerPresentationSlide(deck, currentSlide.slideIndex, currentSlide.buildStep + 1, {
            keepLoop,
          });
          return;
        }
        const currentIdx =
          currentSlide?.kind === 'presentation' && currentSlide.deckId === deck.id
            ? currentSlide.slideIndex
            : -1;
        let nextIdx = currentIdx + 1;
        if (nextIdx >= deck.slides.length) {
          if (loop.wrap) nextIdx = 0;
          else {
            get().stopSlideLoop();
            return;
          }
        }
        get().triggerPresentationSlide(deck, nextIdx, 0, { keepLoop });
      }
    },

    // Legacy notice-loop aliases
    toggleNoticeLoopPause: () => get().toggleSlideLoopPause(),
    stopNoticeLoop: () => get().stopSlideLoop(),
    advanceNoticeLoopTick: (noticeDecks) =>
      get().advanceSlideLoopTick({
        songs: [],
        noticeDecks,
        presentations: [],
        themes: DEFAULT_THEMES,
        mediaAssets: [],
      }),

    sendVideoCommand: (command, value) => {
      const fg = get().live.foregroundVideo;
      if (!fg) return;

      if (command === 'play' || command === 'pause') {
        commitLive((prev) =>
          prev.foregroundVideo
            ? {
                ...prev,
                foregroundVideo: { ...prev.foregroundVideo, playing: command === 'play' },
              }
            : prev,
        );
      } else if (command === 'volume' && typeof value === 'number') {
        const clamped = Math.min(1, Math.max(0, value));
        commitLive((prev) =>
          prev.foregroundVideo
            ? {
                ...prev,
                foregroundVideo: { ...prev.foregroundVideo, volume: clamped, muted: clamped === 0 },
              }
            : prev,
        );
      } else if (command === 'restart') {
        commitLive((prev) =>
          prev.foregroundVideo
            ? {
                ...prev,
                foregroundVideo: {
                  ...prev.foregroundVideo,
                  playing: true,
                  revision: prev.foregroundVideo.revision + 1,
                },
              }
            : prev,
        );
      }

      syncBus.post({ type: 'VIDEO_COMMAND', command, value });
    },

    setForegroundVideoEndAction: (endAction) => {
      commitLive((prev) =>
        prev.foregroundVideo
          ? {
              ...prev,
              foregroundVideo: { ...prev.foregroundVideo, endAction },
            }
          : prev,
      );
    },

    handleVideoTelemetry: (telemetry) => {
      set({
        videoTelemetry: telemetry,
        audienceAudioUnlocked: telemetry.audioUnlocked || get().audienceAudioUnlocked,
      });
    },

    handleVideoEnded: (mediaId, endAction) => {
      const fg = get().live.foregroundVideo;
      if (!fg || fg.mediaId !== mediaId) return;

      if (endAction === 'loop') {
        get().sendVideoCommand('restart');
      } else if (endAction === 'hold-last-frame') {
        commitLive((prev) =>
          prev.foregroundVideo
            ? { ...prev, foregroundVideo: { ...prev.foregroundVideo, playing: false } }
            : prev,
        );
      } else if (endAction === 'clear-to-background') {
        get().clearVideo();
      } else {
        // clear-to-black
        get().clearAll();
      }
    },

    clearAll: () => {
      if (get().slideLoop.active) get().stopSlideLoop();
      commitLive((prev) => ({
        ...prev,
        background: null,
        slide: null,
        foregroundVideo: null,
        nextSlide: null,
      }));
    },

    clearSlide: () => {
      if (get().slideLoop.active) get().stopSlideLoop();
      commitLive((prev) => ({
        ...prev,
        slide: null,
        nextSlide: null,
      }));
    },

    clearBackground: () => {
      commitLive((prev) => ({
        ...prev,
        background: null,
        nextSlide:
          prev.nextSlide && prev.nextSlide.kind === 'lyric'
            ? { ...prev.nextSlide, previewBackground: null }
            : prev.nextSlide,
      }));
    },

    clearVideo: () => {
      commitLive((prev) => ({
        ...prev,
        foregroundVideo: null,
      }));
    },

    setStageAlert: (message) => {
      const clean = message?.trim() || null;
      commitLive((prev) => ({ ...prev, stageAlert: clean }));
    },

    setStageLayout: (stageLayout) => {
      commitLive((prev) => ({ ...prev, stageLayout }));
    },

    configureStageTimer: (patch) => {
      commitLive((prev) => ({
        ...prev,
        stageTimer: { ...prev.stageTimer, ...patch },
      }));
    },

    startStageTimer: () => {
      const timer = get().live.stageTimer;
      if (timer.running) return;
      commitLive((prev) => ({
        ...prev,
        stageTimer: {
          ...prev.stageTimer,
          running: true,
          startedAtMs: Date.now(),
        },
      }));
    },

    pauseStageTimer: () => {
      const timer = get().live.stageTimer;
      if (!timer.running || !timer.startedAtMs) return;
      const elapsedDelta = (Date.now() - timer.startedAtMs) / 1000;
      commitLive((prev) => ({
        ...prev,
        stageTimer: {
          ...prev.stageTimer,
          running: false,
          startedAtMs: null,
          accumulatedSeconds: prev.stageTimer.accumulatedSeconds + elapsedDelta,
        },
      }));
    },

    resetStageTimer: () => {
      commitLive((prev) => ({
        ...prev,
        stageTimer: {
          ...prev.stageTimer,
          running: false,
          startedAtMs: null,
          accumulatedSeconds: 0,
        },
      }));
    },

    setTransitionMs: (ms) => {
      commitLive((prev) => ({ ...prev, transitionMs: ms }));
    },

    setClock24h: (clock24h) => {
      commitLive((prev) => ({ ...prev, clock24h }));
    },

    setAudioOutputDeviceId: (audioOutputDeviceId) => {
      commitLive((prev) => ({ ...prev, audioOutputDeviceId: audioOutputDeviceId ?? '' }));
    },

    broadcastSnapshot: () => {
      syncBus.post({ type: 'LIVE_STATE_SNAPSHOT', state: get().live });
    },

    applyExternalSnapshot: (snapshot) => {
      set({ live: snapshot });
    },

    markPong: (from, audioUnlocked) => {
      const now = Date.now();
      if (from === 'audience') {
        set({
          audienceConnected: true,
          lastAudiencePongMs: now,
          ...(typeof audioUnlocked === 'boolean' ? { audienceAudioUnlocked: audioUnlocked } : {}),
        });
      } else {
        set({
          stageConnected: true,
          lastStagePongMs: now,
        });
      }
    },

    refreshConnectionLiveness: () => {
      const now = Date.now();
      const { lastAudiencePongMs, lastStagePongMs, audienceConnected, stageConnected } = get();
      const audAlive = now - lastAudiencePongMs < 4500;
      const stgAlive = now - lastStagePongMs < 4500;
      if (audAlive !== audienceConnected || stgAlive !== stageConnected) {
        set({
          audienceConnected: audAlive,
          stageConnected: stgAlive,
          ...(!audAlive ? { audienceAudioUnlocked: false } : {}),
        });
      }
    },
  };
});
