import { beforeEach, describe, expect, it } from 'vitest';
import { computeTimerDisplay } from '../components/outputs/StageWindow';
import { useLiveStore } from '../store/useLiveStore';
import { createStarterNoticeDeck, createStarterSongs, DEFAULT_THEMES } from '../utils/seedData';

describe('useLiveStore live presentation controls', () => {
  beforeEach(() => {
    useLiveStore.getState().clearAll();
    useLiveStore.getState().setStageAlert(null);
    useLiveStore.getState().resetStageTimer();
  });

  it('triggers lyric slides with background and clears layers independently', () => {
    const song = createStarterSongs()[0];
    const store = useLiveStore.getState();

    store.triggerSongSlide(song, 0, DEFAULT_THEMES[0]);
    let state = useLiveStore.getState().live;
    expect(state.slide?.kind).toBe('lyric');
    expect(state.background?.presetId).toBe('preset:midnight-worship');
    expect(state.nextSlide?.kind).toBe('lyric');

    // Clear Slide ONLY keeps motion background running
    useLiveStore.getState().clearSlide();
    state = useLiveStore.getState().live;
    expect(state.slide).toBeNull();
    expect(state.background?.presetId).toBe('preset:midnight-worship');

    // Clear Background removes background
    useLiveStore.getState().clearBackground();
    expect(useLiveStore.getState().live.background).toBeNull();
  });

  it('steps through notice decks with auto-loop wrap-around and stops loop on song trigger', () => {
    const deck = createStarterNoticeDeck();
    const song = createStarterSongs()[0];

    useLiveStore.getState().startNoticeLoop(deck, 0);
    expect(useLiveStore.getState().noticeLoop.active).toBe(true);
    expect(useLiveStore.getState().live.slide?.kind).toBe('notice');
    expect(useLiveStore.getState().live.slide?.slideIndex).toBe(0);

    // Step forward through all 3 notices and wrap around to index 0
    const ctx = { songs: [song], noticeDecks: [deck], themes: DEFAULT_THEMES, mediaAssets: [] };
    useLiveStore.getState().stepLiveSlide(1, ctx);
    expect(useLiveStore.getState().live.slide?.slideIndex).toBe(1);
    useLiveStore.getState().stepLiveSlide(1, ctx);
    expect(useLiveStore.getState().live.slide?.slideIndex).toBe(2);
    useLiveStore.getState().stepLiveSlide(1, ctx);
    expect(useLiveStore.getState().live.slide?.slideIndex).toBe(0);

    // Triggering a song automatically stops the notice auto-loop
    useLiveStore.getState().triggerSongSlide(song, 0, DEFAULT_THEMES[0]);
    expect(useLiveStore.getState().noticeLoop.active).toBe(false);
    expect(useLiveStore.getState().live.slide?.kind).toBe('lyric');
  });

  it('computes countdown warning and overtime states for Stage Display timer', () => {
    const base = 1_000_000;
    const warning = computeTimerDisplay(
      {
        mode: 'countdown',
        durationSeconds: 300,
        running: true,
        startedAtMs: base,
        accumulatedSeconds: 250,
      },
      base + 10_000,
    );
    expect(warning.formatted).toBe('00:40');
    expect(warning.isWarning).toBe(true);
    expect(warning.isOvertime).toBe(false);

    const overtime = computeTimerDisplay(
      {
        mode: 'countdown',
        durationSeconds: 60,
        running: true,
        startedAtMs: base,
        accumulatedSeconds: 75,
      },
      base,
    );
    expect(overtime.isOvertime).toBe(true);
    expect(overtime.formatted).toBe('-00:15');
  });
});
