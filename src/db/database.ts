import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  LyricTheme,
  MediaAsset,
  MediaFolder,
  NoticeDeck,
  PresentationDeck,
  ServicePlaylist,
  Song,
} from '../types/models';
import {
  createStarterNoticeDeck,
  createStarterPlaylist,
  createStarterSongs,
  DEFAULT_APP_SETTINGS,
  DEFAULT_MEDIA_FOLDERS,
  DEFAULT_THEMES,
} from '../utils/seedData';

export interface MediaBlobRecord {
  id: string;
  buffer: ArrayBuffer;
  mimeType: string;
}

class DullPresenterDB extends Dexie {
  songs!: Table<Song, string>;
  noticeDecks!: Table<NoticeDeck, string>;
  presentations!: Table<PresentationDeck, string>;
  playlists!: Table<ServicePlaylist, string>;
  themes!: Table<LyricTheme, string>;
  mediaAssets!: Table<MediaAsset, string>;
  mediaFolders!: Table<MediaFolder, string>;
  mediaBlobs!: Table<MediaBlobRecord, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('DullPresenterDB');
    this.version(1).stores({
      songs: 'id, title, updatedAt',
      noticeDecks: 'id, title, updatedAt',
      playlists: 'id, title, serviceDate, updatedAt',
      themes: 'id, name, updatedAt',
      mediaAssets: 'id, name, category, contentHash, createdAt',
      mediaBlobs: 'id',
      settings: 'id',
    });
    this.version(2).stores({
      songs: 'id, title, updatedAt',
      noticeDecks: 'id, title, updatedAt',
      presentations: 'id, title, updatedAt',
      playlists: 'id, title, serviceDate, updatedAt',
      themes: 'id, name, updatedAt',
      mediaAssets: 'id, name, category, contentHash, createdAt',
      mediaBlobs: 'id',
      settings: 'id',
    });
    this.version(3).stores({
      songs: 'id, title, updatedAt',
      noticeDecks: 'id, title, updatedAt',
      presentations: 'id, title, updatedAt',
      playlists: 'id, title, serviceDate, updatedAt',
      themes: 'id, name, updatedAt',
      mediaAssets: 'id, name, category, folderId, contentHash, createdAt',
      mediaFolders: 'id, order, name',
      mediaBlobs: 'id',
      settings: 'id',
    });
  }
}

export const db = new DullPresenterDB();

let seedPromise: Promise<void> | null = null;

/**
 * Ensures initial themes, starter demo hymns, notices, playlist, and settings exist on first run.
 */
export function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const existingSettings = await db.settings.get('app-settings');
      const themeCount = await db.themes.count();
      const folderCount = await db.mediaFolders.count();

      if (themeCount === 0) {
        await db.themes.bulkPut(DEFAULT_THEMES);
      }

      if (folderCount === 0) {
        await db.mediaFolders.bulkPut(DEFAULT_MEDIA_FOLDERS);
      }

      // Keep PowerPoint slide assets isolated from Media Bin folders, and assign default folders to legacy Media Bin items
      const [allAssets, allPresentations, allNoticeDecks] = await Promise.all([
        db.mediaAssets.toArray(),
        db.presentations.toArray(),
        db.noticeDecks.toArray(),
      ]);

      const presMediaIds = new Set<string>();
      for (const p of allPresentations) {
        for (const s of p.slides) {
          if (s.background.mediaId) presMediaIds.add(s.background.mediaId);
          for (const el of s.elements) {
            if (el.type === 'image' && el.mediaId) presMediaIds.add(el.mediaId);
          }
        }
      }
      const noticeMediaIds = new Set<string>();
      for (const d of allNoticeDecks) {
        for (const s of d.slides) {
          if (s.background.mediaId) noticeMediaIds.add(s.background.mediaId);
          for (const el of s.elements) {
            if (el.type === 'image' && el.mediaId) noticeMediaIds.add(el.mediaId);
          }
        }
      }

      const migratedAssets: MediaAsset[] = [];
      for (const a of allAssets) {
        if (
          a.category === 'graphic' &&
          presMediaIds.has(a.id) &&
          !noticeMediaIds.has(a.id)
        ) {
          migratedAssets.push({ ...a, category: 'presentation-asset', folderId: undefined });
        } else if (a.category === 'presentation-asset' && a.folderId) {
          migratedAssets.push({ ...a, folderId: undefined });
        } else if (a.category !== 'presentation-asset' && !a.folderId) {
          migratedAssets.push({
            ...a,
            folderId:
              a.category === 'foreground-video'
                ? 'folder_foreground_videos'
                : a.category === 'graphic'
                  ? 'folder_notice_graphics'
                  : 'folder_lyric_backgrounds',
          });
        }
      }
      if (migratedAssets.length > 0) {
        await db.mediaAssets.bulkPut(migratedAssets);
      }

      if (!existingSettings) {
        await db.settings.put(DEFAULT_APP_SETTINGS);

        const songCount = await db.songs.count();
        const deckCount = await db.noticeDecks.count();
        const playlistCount = await db.playlists.count();

        if (songCount === 0) {
          await db.songs.bulkPut(createStarterSongs());
        }
        if (deckCount === 0) {
          await db.noticeDecks.put(createStarterNoticeDeck());
        }
        if (playlistCount === 0) {
          await db.playlists.put(createStarterPlaylist());
        }
      }
    })();
  }
  return seedPromise;
}

export function resetSeedGuardForTests(): void {
  seedPromise = null;
}
