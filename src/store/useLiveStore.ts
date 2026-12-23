import { create } from 'zustand';
import { syncBus } from '../sync/broadcastSync';
import type {
  ActiveBackgroundState,
  ActiveForegroundVideoState,
  LiveOutputState,
  LyricTheme,
  MediaAsset,
  NextSlidePreview,
  NoticeDeck,
  PresentationDeck,
  Song,
  StageTimerState,
  VideoEndAction,
  VideoTelemetry,
} from '../types/models';
import { computeNextSongSlide, flattenSongSlides } from '../utils/arrangement';
import { getSlideMaxBuildStep } from '../utils/pptxImporter';
import { DEFAULT_THEMES, PRESET_BACKGROUNDS } from '../utils/seedData';

export interface NoticeLoopStatus {
  active: boolean;
  paused: boolean;
  deckId: string | null;
  intervalSeconds: number;
  nextAdvanceAtMs: number | null;
}

interface LiveStore {
  live: LiveOutputState;
  noticeLoop: NoticeLoopStatus;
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
    options?: { backgroundId?: string; mediaAssets?: MediaAsset[]; forceBackground?: boolean },
  ) => void;
  triggerNoticeSlide: (deck: NoticeDeck, slideIndex: number, options?: { keepLoop?: boolean }) => void;
  triggerPresentationSlide: (
    deck: PresentationDeck,
    slideIndex: number,
    buildStep?: number,
  ) => void;
  setPresentationBuildStep: (deck: PresentationDeck, buildStep: number) => void;
  triggerBackground: (backgroundId: string, mediaAssets: MediaAsset[]) => void;
  triggerForegroundVideo: (asset: MediaAsset, endAction?: VideoEndAction) => void;

  // Step forward/backward in currently live song, notice deck, or presentation (including build steps)
  stepLiveSlide: (
    delta: 1 | -1,
    context: {
      songs: Song[];
      noticeDecks: NoticeDeck[];
      presentations?: PresentationDeck[];
      themes: LyricTheme[];
      mediaAssets: MediaAsset[];
    },
  ) => boolean;

  // Notice auto-loop
  startNoticeLoop: (deck: NoticeDeck, startIndex?: number) => void;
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
  configureStageTimer: (patch: Partial<StageTimerState>) => void;
  startStageTimer: () => void;
  pauseStageTimer: () => void;
  resetStageTimer: () => void;

  // Global output preferences
  setTransitionMs: (ms: number) => void;
  setClock24h: (clock24h: boolean) => void;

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

  return {
    live: INITIAL_LIVE_STATE,
    noticeLoop: {
      active: false,
      paused: false,
      deckId: null,
      intervalSeconds: 8,
      nextAdvanceAtMs: null,
    },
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
      const nextPreview = computeNextSongSlide(flattened, flatIndex);

      // Stop notice auto-loop whenever a worship song slide is cued
      if (get().noticeLoop.active) {
        get().stopNoticeLoop();
      }

      commitLive((prev) => {
        let background = prev.background;
        const candidateBgId = options?.backgroundId ?? song.defaultBackgroundId;
        const shouldAttachBg =
          Boolean(candidateBgId) &&
          (options?.forceBackground ||
            !prev.background ||
            (prev.slide?.kind === 'lyric' && prev.slide.songId !== song.id) ||
            prev.slide?.kind === 'notice');

        if (shouldAttachBg && candidateBgId) {
          const resolvedBg = resolveBackgroundSpec(candidateBgId, options?.mediaAssets ?? []);
          if (resolvedBg) {
            background = resolvedBg;
          }
        }

        return {
          ...prev,
          background,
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
        };
      });
    },

    triggerNoticeSlide: (deck, slideIndex, options) => {
      const slide = deck.slides[slideIndex];
      if (!slide) return;

      if (!options?.keepLoop && get().noticeLoop.active && get().noticeLoop.deckId !== deck.id) {
        get().stopNoticeLoop();
      }

      const nextIdx =
        slideIndex + 1 < deck.slides.length
          ? slideIndex + 1
          : deck.loopEnabled && deck.slides.length > 1
            ? 0
            : -1;
      const nextNotice = nextIdx >= 0 ? deck.slides[nextIdx] : null;
      const nextPreview: NextSlidePreview = nextNotice
        ? {
            label: `Notice ${nextIdx + 1}/${deck.slides.length}`,
            text: nextNotice.name,
            kind: 'notice',
          }
        : {
            label: 'End of Notices',
            text: '— End of notice deck —',
            kind: 'end',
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

      // If loop is active for this deck, refresh the countdown deadline for the newly selected slide
      const loop = get().noticeLoop;
      if (loop.active && loop.deckId === deck.id && !loop.paused) {
        const secs = slide.durationOverrideSeconds ?? deck.loopIntervalSeconds;
        set({
          noticeLoop: {
            ...loop,
            intervalSeconds: secs,
            nextAdvanceAtMs: Date.now() + secs * 1000,
          },
        });
      }
    },

    triggerPresentationSlide: (deck, slideIndex, buildStep = 0) => {
      const slide = deck.slides[slideIndex];
      if (!slide) return;

      if (get().noticeLoop.active) {
        get().stopNoticeLoop();
      }

      const maxBuildStep = getSlideMaxBuildStep(slide);
      const clampedStep = Math.max(0, Math.min(maxBuildStep, buildStep));

      const nextSlideObj = deck.slides[slideIndex + 1] ?? null;
      const nextPreview: NextSlidePreview =
        clampedStep < maxBuildStep
          ? {
              label: `Build Step ${clampedStep + 1}/${maxBuildStep}`,
              text: `Next animation on "${slide.name}"`,
              kind: 'presentation',
            }
          : nextSlideObj
            ? {
                label: `Slide ${slideIndex + 2}/${deck.slides.length}`,
                text: nextSlideObj.name,
                kind: 'presentation',
              }
            : {
                label: 'End of Presentation',
                text: '— End of presentation —',
                kind: 'end',
              };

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
    },

    setPresentationBuildStep: (deck, buildStep) => {
      const current = get().live.slide;
      if (!current || current.kind !== 'presentation' || current.deckId !== deck.id) return;
      get().triggerPresentationSlide(deck, current.slideIndex, buildStep);
    },

    triggerBackground: (backgroundId, mediaAssets) => {
      const bg = resolveBackgroundSpec(backgroundId, mediaAssets);
      if (!bg) return;
      commitLive((prev) => ({
        ...prev,
        background: bg,
      }));
    },

    triggerForegroundVideo: (asset, endAction = 'clear-to-black') => {
      if (get().noticeLoop.active) {
        get().stopNoticeLoop();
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
        },
      }));
    },

    stepLiveSlide: (delta, { songs, noticeDecks, presentations = [], themes, mediaAssets }) => {
      const current = get().live.slide;
      if (!current) return false;

      if (current.kind === 'lyric') {
        const song = songs.find((s) => s.id === current.songId);
        if (!song) return false;
        const flattened = flattenSongSlides(song);
        const target = current.slideIndex + delta;
        if (target < 0 || target >= flattened.length) return false;
        const theme = themes.find((t) => t.id === song.defaultThemeId) ?? themes[0];
        get().triggerSongSlide(song, target, theme, { mediaAssets });
        return true;
      }

      if (current.kind === 'notice') {
        const deck = noticeDecks.find((d) => d.id === current.deckId);
        if (!deck || deck.slides.length === 0) return false;
        let target = current.slideIndex + delta;
        if (target < 0) target = deck.loopEnabled ? deck.slides.length - 1 : 0;
        if (target >= deck.slides.length) {
          if (deck.loopEnabled) target = 0;
          else return false;
        }
        get().triggerNoticeSlide(deck, target, { keepLoop: true });
        return true;
      }

      if (current.kind === 'presentation') {
        const deck = presentations.find((p) => p.id === current.deckId);
        if (!deck || deck.slides.length === 0) return false;

        if (delta > 0) {
          // Step through click animations on the current slide first
          if (current.buildStep < current.maxBuildStep) {
            get().triggerPresentationSlide(deck, current.slideIndex, current.buildStep + 1);
            return true;
          }
          // Otherwise advance to next slide at buildStep 0
          const nextIdx = current.slideIndex + 1;
          if (nextIdx >= deck.slides.length) return false;
          get().triggerPresentationSlide(deck, nextIdx, 0);
          return true;
        }

        // Stepping backwards
        if (current.buildStep > 0) {
          get().triggerPresentationSlide(deck, current.slideIndex, current.buildStep - 1);
          return true;
        }
        const prevIdx = current.slideIndex - 1;
        if (prevIdx < 0) return false;
        const prevMax = getSlideMaxBuildStep(deck.slides[prevIdx]);
        get().triggerPresentationSlide(deck, prevIdx, prevMax);
        return true;
      }

      return false;
    },

    startNoticeLoop: (deck, startIndex = 0) => {
      if (deck.slides.length === 0) return;
      const safeIndex = Math.min(Math.max(0, startIndex), deck.slides.length - 1);
      const slide = deck.slides[safeIndex];
      const secs = Math.max(2, slide.durationOverrideSeconds ?? deck.loopIntervalSeconds);
      set({
        noticeLoop: {
          active: true,
          paused: false,
          deckId: deck.id,
          intervalSeconds: secs,
          nextAdvanceAtMs: Date.now() + secs * 1000,
        },
      });
      get().triggerNoticeSlide(deck, safeIndex, { keepLoop: true });
    },

    toggleNoticeLoopPause: () => {
      const loop = get().noticeLoop;
      if (!loop.active) return;
      if (loop.paused) {
        set({
          noticeLoop: {
            ...loop,
            paused: false,
            nextAdvanceAtMs: Date.now() + loop.intervalSeconds * 1000,
          },
        });
      } else {
        set({
          noticeLoop: {
            ...loop,
            paused: true,
            nextAdvanceAtMs: null,
          },
        });
      }
    },

    stopNoticeLoop: () => {
      set({
        noticeLoop: {
          active: false,
          paused: false,
          deckId: null,
          intervalSeconds: 8,
          nextAdvanceAtMs: null,
        },
      });
    },

    advanceNoticeLoopTick: (noticeDecks) => {
      const loop = get().noticeLoop;
      if (!loop.active || loop.paused || !loop.deckId || !loop.nextAdvanceAtMs) return;
      if (Date.now() < loop.nextAdvanceAtMs) return;

      const deck = noticeDecks.find((d) => d.id === loop.deckId);
      if (!deck || deck.slides.length === 0) {
        get().stopNoticeLoop();
        return;
      }

      const currentSlide = get().live.slide;
      const currentIdx =
        currentSlide?.kind === 'notice' && currentSlide.deckId === deck.id
          ? currentSlide.slideIndex
          : -1;
      const nextIdx = (currentIdx + 1) % deck.slides.length;
      get().triggerNoticeSlide(deck, nextIdx, { keepLoop: true });
    },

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
      if (get().noticeLoop.active) get().stopNoticeLoop();
      commitLive((prev) => ({
        ...prev,
        background: null,
        slide: null,
        foregroundVideo: null,
        nextSlide: null,
      }));
    },

    clearSlide: () => {
      if (get().noticeLoop.active) get().stopNoticeLoop();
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
