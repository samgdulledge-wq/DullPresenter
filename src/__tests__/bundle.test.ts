import { beforeEach, describe, expect, it } from 'vitest';
import { db, ensureSeeded, resetSeedGuardForTests } from '../db/database';
import { importMediaFile, readMediaBinary } from '../db/mediaStore';
import { exportServiceBundle, importServiceBundle } from '../utils/bundle';

describe('portable service bundle (.dullpresenter.zip)', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    resetSeedGuardForTests();
    await ensureSeeded();
  });

  it('exports a service with songs, notices & media and imports cleanly after wiping DB', async () => {
    // Attach a test binary image to the starter playlist as a background override & notice image
    const sampleBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4, 5, 6, 7, 8]);
    const fakePng = new Blob([sampleBytes], { type: 'image/png' });
    const { asset } = await importMediaFile(fakePng, 'worship-bg.png', 'background-image');

    const playlist = (await db.playlists.toArray())[0];
    await db.playlists.put({
      ...playlist,
      items: playlist.items.map((item, idx) =>
        idx === 1 ? { ...item, backgroundOverrideId: asset.id } : item,
      ),
    });

    const { blob, filename, mediaCount } = await exportServiceBundle(playlist.id);
    expect(filename).toMatch(/\.dullpresenter\.zip$/);
    expect(mediaCount).toBe(1);
    expect(blob.size).toBeGreaterThan(100);

    // Wipe database completely (simulating moving to a brand new church booth PC / Googlebook)
    await db.songs.clear();
    await db.noticeDecks.clear();
    await db.playlists.clear();
    await db.themes.clear();
    await db.mediaAssets.clear();
    await db.mediaBlobs.clear();

    const firstImport = await importServiceBundle(blob);
    expect(firstImport.playlistsImported).toBe(1);
    expect(firstImport.songsImported).toBe(3);
    expect(firstImport.noticeDecksImported).toBe(1);
    expect(firstImport.mediaImported).toBe(1);
    expect(firstImport.mediaDeduplicated).toBe(0);

    const restoredMedia = await db.mediaAssets.get(asset.id);
    expect(restoredMedia?.name).toBe('worship-bg');
    const restoredBin = await readMediaBinary(asset.id);
    expect(restoredBin?.size).toBe(sampleBytes.byteLength);

    // Re-importing the same bundle deduplicates existing media by contentHash
    const secondImport = await importServiceBundle(blob);
    expect(secondImport.mediaImported).toBe(0);
    expect(secondImport.mediaDeduplicated).toBe(1);
  });
});
