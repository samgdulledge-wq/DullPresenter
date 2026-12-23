import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, ensureSeeded, resetSeedGuardForTests } from '../db/database';
import { importMediaFile } from '../db/mediaStore';
import { useLibraryStore } from '../store/useLibraryStore';
import { useLiveStore } from '../store/useLiveStore';
import type { PresentationDeck } from '../types/models';
import { applyAudioSink } from '../utils/audioRouting';
import { exportFullLibraryBackup, importServiceBundle } from '../utils/bundle';
import { createStarterNoticeDeck, createStarterSongs, DEFAULT_THEMES } from '../utils/seedData';

describe('v1.1.1 features: universal slide timers, stage mirror layouts, media folders & audio routing', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    resetSeedGuardForTests();
    await ensureSeeded();
    await useLibraryStore.getState().reloadAll();
    useLiveStore.getState().clearAll();
    useLiveStore.getState().setStageLayout('classic');
    useLiveStore.getState().setAudioOutputDeviceId('');
  });

  it('auto-advances and loops Songs, Notices, and Presentations with per-slide duration overrides', () => {
    const song = createStarterSongs()[0];
    song.loopEnabled = true;
    song.loopIntervalSeconds = 6;
    // Set an individual custom override on slide 0 (12s) and slide 1 (3s)
    song.sections[0].slides[0].durationOverrideSeconds = 12;
    song.sections[0].slides[1].durationOverrideSeconds = 3;

    const pres: PresentationDeck = {
      id: 'pres_timer_test',
      title: 'Sunday Talk',
      loopEnabled: true,
      loopIntervalSeconds: 5,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      slides: [
        {
          id: 'p1',
          name: 'Slide 1',
          background: { type: 'color', value: '#000000' },
          elements: [],
          durationOverrideSeconds: 10,
        },
        {
          id: 'p2',
          name: 'Slide 2',
          background: { type: 'color', value: '#111111' },
          elements: [],
        },
      ],
    };

    const ctx = {
      songs: [song],
      noticeDecks: [createStarterNoticeDeck()],
      presentations: [pres],
      themes: DEFAULT_THEMES,
      mediaAssets: [],
    };

    // 1. Song element loop honors per-slide override on Slide 0 (12s) -> Slide 1 (3s) -> Slide 2 (default 6s)
    useLiveStore.getState().startSongLoop(song, 0, DEFAULT_THEMES[0]);
    expect(useLiveStore.getState().slideLoop.active).toBe(true);
    expect(useLiveStore.getState().slideLoop.kind).toBe('song');
    expect(useLiveStore.getState().slideLoop.intervalSeconds).toBe(12);

    // Force deadline elapsed and tick
    useLiveStore.setState((s) => ({
      slideLoop: { ...s.slideLoop, nextAdvanceAtMs: Date.now() - 100 },
    }));
    useLiveStore.getState().advanceSlideLoopTick(ctx);
    expect(useLiveStore.getState().live.slide?.slideIndex).toBe(1);
    expect(useLiveStore.getState().slideLoop.intervalSeconds).toBe(3);

    // Next tick advances to slide 2 with element default 6s
    useLiveStore.setState((s) => ({
      slideLoop: { ...s.slideLoop, nextAdvanceAtMs: Date.now() - 100 },
    }));
    useLiveStore.getState().advanceSlideLoopTick(ctx);
    expect(useLiveStore.getState().live.slide?.slideIndex).toBe(2);
    expect(useLiveStore.getState().slideLoop.intervalSeconds).toBe(6);

    // 2. Presentation element loop honors Slide 1 override (10s), Slide 2 default (5s), and wraps to Slide 1
    useLiveStore.getState().startPresentationLoop(pres, 0);
    expect(useLiveStore.getState().slideLoop.kind).toBe('presentation');
    expect(useLiveStore.getState().slideLoop.intervalSeconds).toBe(10);

    useLiveStore.setState((s) => ({
      slideLoop: { ...s.slideLoop, nextAdvanceAtMs: Date.now() - 100 },
    }));
    useLiveStore.getState().advanceSlideLoopTick(ctx);
    expect(useLiveStore.getState().live.slide?.slideIndex).toBe(1);
    expect(useLiveStore.getState().slideLoop.intervalSeconds).toBe(5);

    useLiveStore.setState((s) => ({
      slideLoop: { ...s.slideLoop, nextAdvanceAtMs: Date.now() - 100 },
    }));
    useLiveStore.getState().advanceSlideLoopTick(ctx);
    expect(useLiveStore.getState().live.slide?.slideIndex).toBe(0);

    // 3. Individual single-slide timer auto-advances when triggered manually (even without Start Loop)
    useLiveStore.getState().stopSlideLoop();
    useLiveStore.getState().triggerPresentationSlide(pres, 0, 0);
    expect(useLiveStore.getState().slideLoop.active).toBe(true);
    expect(useLiveStore.getState().slideLoop.mode).toBe('single-slide');
    expect(useLiveStore.getState().slideLoop.intervalSeconds).toBe(10);

    useLiveStore.setState((s) => ({
      slideLoop: { ...s.slideLoop, nextAdvanceAtMs: Date.now() - 100 },
    }));
    useLiveStore.getState().advanceSlideLoopTick(ctx);
    expect(useLiveStore.getState().live.slide?.slideIndex).toBe(1);
    // Slide 2 has no individual override so single-slide timer stops automatically
    expect(useLiveStore.getState().slideLoop.active).toBe(false);
  });

  it('switches Stage Display layouts and populates exact visual nextSlide previews', () => {
    const song = createStarterSongs()[0];
    useLiveStore.getState().setStageLayout('mirror-both');
    expect(useLiveStore.getState().live.stageLayout).toBe('mirror-both');

    useLiveStore.getState().triggerSongSlide(song, 0, DEFAULT_THEMES[0]);
    const next = useLiveStore.getState().live.nextSlide;
    expect(next?.kind).toBe('lyric');
    expect(next?.previewSlide?.kind).toBe('lyric');
    expect(next?.previewSlide?.slideIndex).toBe(1);
    expect(next?.previewBackground?.presetId).toBe('preset:midnight-worship');

    const deck = createStarterNoticeDeck();
    useLiveStore.getState().triggerNoticeSlide(deck, 0);
    const nextNotice = useLiveStore.getState().live.nextSlide;
    expect(nextNotice?.kind).toBe('notice');
    expect(nextNotice?.previewSlide?.kind).toBe('notice');
    expect(nextNotice?.previewSlide?.slideIndex).toBe(1);
  });

  it('seeds default Media Bin folders, creates/renames/deletes folders safely, moves assets & exports in backups', async () => {
    const folders = useLibraryStore.getState().mediaFolders;
    expect(folders.map((f) => f.name)).toEqual([
      'Lyric Backgrounds',
      'Notices Graphics',
      'Preach Slides',
      'Foreground Videos',
    ]);

    // Create & rename a custom folder
    const custom = await useLibraryStore
      .getState()
      .createMediaFolder('Christmas Graphics', 'background', 'rose');
    await useLibraryStore.getState().renameMediaFolder(custom.id, 'Advent & Christmas');

    const renamed = useLibraryStore.getState().mediaFolders.find((f) => f.id === custom.id);
    expect(renamed?.name).toBe('Advent & Christmas');

    // Import an image into that custom folder
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 4, 5, 6, 7]);
    const { asset } = await importMediaFile(
      new Blob([pngBytes], { type: 'image/png' }),
      'advent-candle.png',
      'background-image',
      { folderId: custom.id },
    );
    await useLibraryStore.getState().reloadAll();
    expect(asset.folderId).toBe(custom.id);

    // Export full backup, wipe DB, and verify custom folder + asset folderId restore cleanly
    const { blob } = await exportFullLibraryBackup();
    await db.mediaFolders.clear();
    await db.mediaAssets.clear();
    await db.mediaBlobs.clear();

    await importServiceBundle(blob);
    await useLibraryStore.getState().reloadAll();
    expect(
      useLibraryStore.getState().mediaFolders.some((f) => f.name === 'Advent & Christmas'),
    ).toBe(true);
    const restoredAsset = await db.mediaAssets.get(asset.id);
    expect(restoredAsset?.folderId).toBe(custom.id);

    // Deleting the custom folder relocates its assets to a fallback folder rather than deleting media
    await useLibraryStore.getState().deleteMediaFolder(custom.id);
    const relocated = await db.mediaAssets.get(asset.id);
    expect(relocated).toBeDefined();
    expect(relocated?.folderId).not.toBe(custom.id);
  });

  it('routes audio output device ID via setSinkId and syncs audioOutputDeviceId in live state', async () => {
    useLiveStore.getState().setAudioOutputDeviceId('usb-sound-desk-1');
    expect(useLiveStore.getState().live.audioOutputDeviceId).toBe('usb-sound-desk-1');

    const fakeAudio = { sinkId: '', setSinkId: vi.fn() } as unknown as HTMLMediaElement & {
      sinkId: string;
      setSinkId: ReturnType<typeof vi.fn>;
    };
    fakeAudio.setSinkId.mockImplementation(async (id: string) => {
      fakeAudio.sinkId = id;
    });
    const ok = await applyAudioSink(fakeAudio, 'usb-sound-desk-1');
    expect(ok).toBe(true);
    expect(fakeAudio.setSinkId).toHaveBeenCalledWith('usb-sound-desk-1');

    const resetOk = await applyAudioSink(fakeAudio, 'default');
    expect(resetOk).toBe(true);
    expect(fakeAudio.setSinkId).toHaveBeenCalledWith('');
  });
});
