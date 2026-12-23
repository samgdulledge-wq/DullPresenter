import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { db } from '../db/database';
import {
  extensionFromMime,
  readMediaBinary,
  writeMediaBinary,
} from '../db/mediaStore';
import type {
  LyricTheme,
  MediaAsset,
  MediaFolder,
  NoticeDeck,
  NoticeSlide,
  PresentationDeck,
  ServicePlaylist,
  Song,
} from '../types/models';
import { blobToArrayBuffer, createId } from './hash';

export const BUNDLE_SCHEMA_VERSION = 1;

export interface BundleManifest {
  schemaVersion: number;
  app: 'DullPresenter';
  bundleKind: 'service' | 'full-backup';
  exportedAt: number;
  playlists: ServicePlaylist[];
  songs: Song[];
  noticeDecks: NoticeDeck[];
  presentations?: PresentationDeck[];
  themes: LyricTheme[];
  mediaAssets: MediaAsset[];
  mediaFolders?: MediaFolder[];
  mediaFileMap: Record<string, string>; // mediaId -> relative path inside zip
}

export interface BundleImportSummary {
  playlistsImported: number;
  songsImported: number;
  noticeDecksImported: number;
  presentationsImported: number;
  themesImported: number;
  mediaImported: number;
  mediaDeduplicated: number;
}

function collectMediaIdsFromSlides(slides: NoticeSlide[], out: Set<string>): void {
  for (const slide of slides) {
    if (slide.background.mediaId) {
      out.add(slide.background.mediaId);
    }
    for (const el of slide.elements) {
      if (el.type === 'image' && el.mediaId) {
        out.add(el.mediaId);
      }
    }
  }
}

function isMediaAssetId(id: string | undefined): id is string {
  return Boolean(id && !id.startsWith('preset:'));
}

/**
 * Exports a single ServicePlaylist (plus all referenced Songs, NoticeDecks, Themes, and Media files)
 * into a portable `.dullpresenter.zip` Blob.
 * Binary media files are stored at ZIP level 0 (STORE) for fast export without re-compressing MP4/JPGs.
 */
export async function exportServiceBundle(playlistId: string): Promise<{
  blob: Blob;
  filename: string;
  mediaCount: number;
}> {
  const playlist = await db.playlists.get(playlistId);
  if (!playlist) {
    throw new Error('Playlist not found');
  }

  const songIds = new Set<string>();
  const deckIds = new Set<string>();
  const presIds = new Set<string>();
  const themeIds = new Set<string>();
  const mediaIds = new Set<string>();

  for (const item of playlist.items) {
    if (isMediaAssetId(item.backgroundOverrideId)) {
      mediaIds.add(item.backgroundOverrideId);
    }
    if (item.type === 'song') {
      songIds.add(item.refId);
    } else if (item.type === 'notice-deck') {
      deckIds.add(item.refId);
    } else if (item.type === 'presentation') {
      presIds.add(item.refId);
    } else if (item.type === 'video') {
      mediaIds.add(item.refId);
    }
  }

  const songs = (await db.songs.bulkGet(Array.from(songIds))).filter((s): s is Song => Boolean(s));
  for (const song of songs) {
    if (song.defaultThemeId) themeIds.add(song.defaultThemeId);
    if (isMediaAssetId(song.defaultBackgroundId)) mediaIds.add(song.defaultBackgroundId);
  }

  const noticeDecks = (await db.noticeDecks.bulkGet(Array.from(deckIds))).filter(
    (d): d is NoticeDeck => Boolean(d),
  );
  for (const deck of noticeDecks) {
    collectMediaIdsFromSlides(deck.slides, mediaIds);
  }

  const presentations = (await db.presentations.bulkGet(Array.from(presIds))).filter(
    (p): p is PresentationDeck => Boolean(p),
  );
  for (const pres of presentations) {
    collectMediaIdsFromSlides(pres.slides, mediaIds);
  }

  const themes = (await db.themes.bulkGet(Array.from(themeIds))).filter(
    (t): t is LyricTheme => Boolean(t),
  );
  const mediaAssets = (await db.mediaAssets.bulkGet(Array.from(mediaIds))).filter(
    (m): m is MediaAsset => Boolean(m),
  );
  const folderIds = Array.from(
    new Set(mediaAssets.map((m) => m.folderId).filter((id): id is string => Boolean(id))),
  );
  const mediaFolders = (await db.mediaFolders.bulkGet(folderIds)).filter(
    (f): f is MediaFolder => Boolean(f),
  );

  const { blob, mediaCount } = await buildZipFromEntities({
    bundleKind: 'service',
    playlists: [playlist],
    songs,
    noticeDecks,
    presentations,
    themes,
    mediaAssets,
    mediaFolders,
  });

  const safeName = playlist.title
    .replace(/[^a-z0-9-_ ]/gi, '')
    .trim()
    .replace(/\s+/g, '_') || 'service';
  const dateTag = playlist.serviceDate || new Date().toISOString().slice(0, 10);

  return {
    blob,
    filename: `${safeName}_${dateTag}.dullpresenter.zip`,
    mediaCount,
  };
}

/**
 * Exports the entire local DullPresenter library (all playlists, songs, notices, themes, and media).
 */
export async function exportFullLibraryBackup(): Promise<{
  blob: Blob;
  filename: string;
  mediaCount: number;
}> {
  const [playlists, songs, noticeDecks, presentations, themes, mediaAssets, mediaFolders] =
    await Promise.all([
      db.playlists.toArray(),
      db.songs.toArray(),
      db.noticeDecks.toArray(),
      db.presentations.toArray(),
      db.themes.toArray(),
      db.mediaAssets.toArray(),
      db.mediaFolders.toArray(),
    ]);

  const { blob, mediaCount } = await buildZipFromEntities({
    bundleKind: 'full-backup',
    playlists,
    songs,
    noticeDecks,
    presentations,
    themes,
    mediaAssets,
    mediaFolders,
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  return {
    blob,
    filename: `DullPresenter_Backup_${dateTag}.dullpresenter.zip`,
    mediaCount,
  };
}

async function buildZipFromEntities(input: {
  bundleKind: 'service' | 'full-backup';
  playlists: ServicePlaylist[];
  songs: Song[];
  noticeDecks: NoticeDeck[];
  presentations: PresentationDeck[];
  themes: LyricTheme[];
  mediaAssets: MediaAsset[];
  mediaFolders?: MediaFolder[];
}): Promise<{ blob: Blob; mediaCount: number }> {
  const files: Zippable = {};
  const mediaFileMap: Record<string, string> = {};
  let mediaCount = 0;

  for (const asset of input.mediaAssets) {
    const binary = await readMediaBinary(asset.id);
    if (!binary) continue;
    const ext = extensionFromMime(asset.mimeType);
    const relPath = `media/${asset.id}.${ext}`;
    const bytes = new Uint8Array(await blobToArrayBuffer(binary));
    // level: 0 (STORE) avoids wasting CPU trying to deflate already-compressed MP4/JPG/PNG files
    files[relPath] = [bytes, { level: 0 }];
    mediaFileMap[asset.id] = relPath;
    mediaCount++;
  }

  const manifest: BundleManifest = {
    schemaVersion: BUNDLE_SCHEMA_VERSION,
    app: 'DullPresenter',
    bundleKind: input.bundleKind,
    exportedAt: Date.now(),
    playlists: input.playlists,
    songs: input.songs,
    noticeDecks: input.noticeDecks,
    presentations: input.presentations,
    themes: input.themes,
    mediaAssets: input.mediaAssets,
    mediaFolders: input.mediaFolders,
    mediaFileMap,
  };

  files['manifest.json'] = [strToU8(JSON.stringify(manifest, null, 2)), { level: 6 }];

  const zipped = zipSync(files);
  // Copy into a standard ArrayBuffer-backed Uint8Array for strict TS BlobPart compatibility
  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);
  return {
    blob: new Blob([copy], { type: 'application/zip' }),
    mediaCount,
  };
}

/**
 * Imports a `.dullpresenter.zip` Service Bundle or Full Library Backup.
 * Deduplicates incoming media by `contentHash` and rewrites mediaId references transparently.
 */
export async function importServiceBundle(file: Blob): Promise<BundleImportSummary> {
  const rawBytes = new Uint8Array(await blobToArrayBuffer(file));
  const entries = unzipSync(rawBytes);
  const manifestBytes = entries['manifest.json'];
  if (!manifestBytes) {
    throw new Error('Invalid bundle: missing manifest.json');
  }

  const manifest = JSON.parse(strFromU8(manifestBytes)) as BundleManifest;
  if (manifest.app !== 'DullPresenter' || !manifest.schemaVersion) {
    throw new Error('Unrecognized bundle format');
  }

  const summary: BundleImportSummary = {
    playlistsImported: 0,
    songsImported: 0,
    noticeDecksImported: 0,
    presentationsImported: 0,
    themesImported: 0,
    mediaImported: 0,
    mediaDeduplicated: 0,
  };

  // Map old mediaId -> resolved local mediaId (for deduplication)
  const mediaIdRemap = new Map<string, string>();

  for (const incomingAsset of manifest.mediaAssets ?? []) {
    const existingByHash = incomingAsset.contentHash
      ? await db.mediaAssets.where('contentHash').equals(incomingAsset.contentHash).first()
      : undefined;

    if (existingByHash) {
      const existingBin = await readMediaBinary(existingByHash.id);
      if (existingBin) {
        mediaIdRemap.set(incomingAsset.id, existingByHash.id);
        summary.mediaDeduplicated++;
        continue;
      }
    }

    const relPath = manifest.mediaFileMap?.[incomingAsset.id];
    const fileBytes = relPath ? entries[relPath] : undefined;
    if (fileBytes) {
      const copy = new Uint8Array(fileBytes.byteLength);
      copy.set(fileBytes);
      const blob = new Blob([copy], { type: incomingAsset.mimeType || 'application/octet-stream' });
      const targetId = (await db.mediaAssets.get(incomingAsset.id))
        ? createId('med')
        : incomingAsset.id;
      await writeMediaBinary(targetId, blob);
      await db.mediaAssets.put({ ...incomingAsset, id: targetId });
      mediaIdRemap.set(incomingAsset.id, targetId);
      summary.mediaImported++;
    }
  }

  const remapMedia = (id: string | undefined): string | undefined => {
    if (!id) return id;
    return mediaIdRemap.get(id) ?? id;
  };

  // Upsert custom media folders before media assets
  for (const folder of manifest.mediaFolders ?? []) {
    await db.mediaFolders.put(folder);
  }

  // Upsert themes
  for (const theme of manifest.themes ?? []) {
    await db.themes.put(theme);
    summary.themesImported++;
  }

  // Upsert songs with remapped media IDs
  for (const song of manifest.songs ?? []) {
    const updatedSong: Song = {
      ...song,
      defaultBackgroundId: remapMedia(song.defaultBackgroundId),
    };
    await db.songs.put(updatedSong);
    summary.songsImported++;
  }

  // Upsert notice decks with remapped media IDs
  for (const deck of manifest.noticeDecks ?? []) {
    const updatedDeck: NoticeDeck = {
      ...deck,
      slides: deck.slides.map((s) => ({
        ...s,
        background: {
          ...s.background,
          mediaId: remapMedia(s.background.mediaId),
          value: s.background.mediaId ? (remapMedia(s.background.mediaId) ?? s.background.value) : s.background.value,
        },
        elements: s.elements.map((el) =>
          el.type === 'image' ? { ...el, mediaId: remapMedia(el.mediaId) ?? el.mediaId } : el,
        ),
      })),
    };
    await db.noticeDecks.put(updatedDeck);
    summary.noticeDecksImported++;
  }

  // Upsert presentations with remapped media IDs
  for (const pres of manifest.presentations ?? []) {
    const updatedPres: PresentationDeck = {
      ...pres,
      slides: pres.slides.map((s) => ({
        ...s,
        background: {
          ...s.background,
          mediaId: remapMedia(s.background.mediaId),
          value: s.background.mediaId
            ? (remapMedia(s.background.mediaId) ?? s.background.value)
            : s.background.value,
        },
        elements: s.elements.map((el) =>
          el.type === 'image' ? { ...el, mediaId: remapMedia(el.mediaId) ?? el.mediaId } : el,
        ),
      })),
    };
    await db.presentations.put(updatedPres);
    summary.presentationsImported++;
  }

  // Upsert playlists with remapped media IDs
  for (const playlist of manifest.playlists ?? []) {
    const updatedPlaylist: ServicePlaylist = {
      ...playlist,
      items: playlist.items.map((item) => ({
        ...item,
        refId: item.type === 'video' ? (remapMedia(item.refId) ?? item.refId) : item.refId,
        backgroundOverrideId: remapMedia(item.backgroundOverrideId),
      })),
    };
    await db.playlists.put(updatedPlaylist);
    summary.playlistsImported++;
  }

  return summary;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
