import { create } from 'zustand';
import { db, ensureSeeded } from '../db/database';
import { deleteMediaBinary, importMediaFile, requestPersistentStorage } from '../db/mediaStore';
import { syncBus } from '../sync/broadcastSync';
import type {
  AppSettings,
  LyricTheme,
  MediaAsset,
  MediaCategory,
  MediaFolder,
  MediaFolderAccent,
  MediaFolderRole,
  NoticeDeck,
  NoticeSlide,
  PlaylistItem,
  PlaylistItemType,
  PresentationDeck,
  PresenterLayoutConfig,
  ProfileAvatarColor,
  ServicePlaylist,
  Song,
  UserProfile,
  VideoEndAction,
} from '../types/models';
import { createId } from '../utils/hash';
import { importPowerPointFile, type PptxImportResult } from '../utils/pptxImporter';
import { parseReflowLyrics } from '../utils/reflowParser';
import { DEFAULT_APP_SETTINGS, DEFAULT_MEDIA_FOLDERS, DEFAULT_THEMES } from '../utils/seedData';
import {
  clampLayoutConfig,
  createUserProfileObject,
  DEFAULT_LAYOUT_CONFIG,
  getActiveUserProfile,
  getNormalizedProfiles,
  LAYOUT_PRESETS,
  type LayoutPresetId,
} from '../utils/userProfiles';

export type OperatorMode = 'show' | 'reflow' | 'notice-edit' | 'themes';
export type EventViewMode = 'continuous' | 'focused';

export interface SelectedItemRef {
  kind: PlaylistItemType;
  id: string;
  playlistItemId?: string;
}

interface LibraryStore {
  ready: boolean;
  songs: Song[];
  noticeDecks: NoticeDeck[];
  presentations: PresentationDeck[];
  playlists: ServicePlaylist[];
  themes: LyricTheme[];
  mediaAssets: MediaAsset[];
  mediaFolders: MediaFolder[];
  settings: AppSettings;

  activeMode: OperatorMode;
  eventViewMode: EventViewMode;
  activePlaylistId: string | null;
  selectedItem: SelectedItemRef | null;
  editingNoticeSlideId: string | null;
  scrollRequestNonce: number;

  initialize: () => Promise<void>;
  reloadAll: () => Promise<void>;

  setActiveMode: (mode: OperatorMode) => void;
  setEventViewMode: (mode: EventViewMode) => void;
  setActivePlaylistId: (id: string | null) => void;
  setSelectedItem: (item: SelectedItemRef | null) => void;
  setEditingNoticeSlideId: (slideId: string | null) => void;

  // Songs
  createSong: (title: string, rawLyrics?: string, artist?: string) => Promise<Song>;
  saveSong: (song: Song) => Promise<void>;
  deleteSong: (id: string) => Promise<void>;

  // Notice Decks
  createNoticeDeck: (title: string) => Promise<NoticeDeck>;
  saveNoticeDeck: (deck: NoticeDeck) => Promise<void>;
  deleteNoticeDeck: (id: string) => Promise<void>;
  importImagesIntoNoticeDeck: (deckId: string, files: File[]) => Promise<NoticeSlide[]>;
  reorderNoticeSlides: (deckId: string, fromIndex: number, toIndex: number) => Promise<void>;

  // PowerPoint Presentations
  importPowerPointFiles: (files: File[]) => Promise<PptxImportResult[]>;
  savePresentation: (deck: PresentationDeck) => Promise<void>;
  deletePresentation: (id: string) => Promise<void>;
  reorderPresentationSlides: (deckId: string, fromIndex: number, toIndex: number) => Promise<void>;

  // Playlists
  createPlaylist: (title: string, serviceDate?: string) => Promise<ServicePlaylist>;
  savePlaylist: (playlist: ServicePlaylist) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addItemToPlaylist: (
    playlistId: string,
    type: PlaylistItemType,
    refId: string,
    extras?: Partial<PlaylistItem>,
  ) => Promise<PlaylistItem | null>;
  insertItemIntoPlaylist: (
    playlistId: string,
    type: PlaylistItemType,
    refId: string,
    insertIndex: number,
    extras?: Partial<PlaylistItem>,
  ) => Promise<PlaylistItem | null>;
  removeItemFromPlaylist: (playlistId: string, playlistItemId: string) => Promise<void>;
  reorderPlaylistItems: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;
  updatePlaylistItem: (
    playlistId: string,
    playlistItemId: string,
    patch: Partial<PlaylistItem>,
  ) => Promise<void>;

  // Themes
  createTheme: (baseTheme?: LyricTheme) => Promise<LyricTheme>;
  saveTheme: (theme: LyricTheme) => Promise<void>;
  deleteTheme: (id: string) => Promise<void>;

  // Media & Folders
  uploadMediaFiles: (
    files: File[],
    category: MediaCategory,
    folderId?: string,
  ) => Promise<MediaAsset[]>;
  deleteMediaAsset: (id: string) => Promise<void>;
  moveMediaAssetToFolder: (assetId: string, folderId: string) => Promise<void>;
  createMediaFolder: (
    name: string,
    role: MediaFolderRole,
    accentColor?: MediaFolderAccent,
  ) => Promise<MediaFolder>;
  renameMediaFolder: (folderId: string, name: string) => Promise<void>;
  updateMediaFolder: (folderId: string, patch: Partial<MediaFolder>) => Promise<void>;
  deleteMediaFolder: (folderId: string) => Promise<void>;

  // Settings & User Profiles (Customisable Presenter View Layouts — shared church library!)
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  switchUserProfile: (profileId: string) => Promise<void>;
  createUserProfile: (
    name: string,
    presetId?: LayoutPresetId,
    avatarColor?: ProfileAvatarColor,
  ) => Promise<UserProfile>;
  duplicateUserProfile: (profileId: string, newName?: string) => Promise<UserProfile | null>;
  renameUserProfile: (
    profileId: string,
    name: string,
    avatarColor?: ProfileAvatarColor,
  ) => Promise<void>;
  deleteUserProfile: (profileId: string) => Promise<void>;
  updateActiveProfileLayout: (patch: Partial<PresenterLayoutConfig>) => Promise<void>;
  applyLayoutPresetToActiveProfile: (presetId: LayoutPresetId) => Promise<void>;
  resetActiveProfileLayout: () => Promise<void>;
  setTutorialCompleted: (completed: boolean) => Promise<void>;
}

export const useLibraryStore = create<LibraryStore>((set, get) => ({
  ready: false,
  songs: [],
  noticeDecks: [],
  presentations: [],
  playlists: [],
  themes: [],
  mediaAssets: [],
  mediaFolders: DEFAULT_MEDIA_FOLDERS,
  settings: DEFAULT_APP_SETTINGS,

  activeMode: 'show',
  eventViewMode: 'continuous',
  activePlaylistId: null,
  selectedItem: null,
  editingNoticeSlideId: null,
  scrollRequestNonce: 0,

  initialize: async () => {
    await ensureSeeded();
    void requestPersistentStorage();
    await get().reloadAll();
    const state = get();
    if (!state.activePlaylistId && state.playlists.length > 0) {
      const firstPlaylist = state.playlists[0];
      const firstItem = firstPlaylist.items[0];
      set({
        activePlaylistId: firstPlaylist.id,
        selectedItem: firstItem
          ? { kind: firstItem.type, id: firstItem.refId, playlistItemId: firstItem.id }
          : state.songs[0]
            ? { kind: 'song', id: state.songs[0].id }
            : null,
      });
    } else if (!state.selectedItem && state.songs.length > 0) {
      set({ selectedItem: { kind: 'song', id: state.songs[0].id } });
    }
    set({ ready: true });
  },

  reloadAll: async () => {
    const [songs, noticeDecks, presentations, playlists, themes, mediaAssets, mediaFolders, settings] =
      await Promise.all([
        db.songs.orderBy('title').toArray(),
        db.noticeDecks.orderBy('updatedAt').reverse().toArray(),
        db.presentations.orderBy('updatedAt').reverse().toArray(),
        db.playlists.orderBy('updatedAt').reverse().toArray(),
        db.themes.toArray(),
        db.mediaAssets.orderBy('createdAt').reverse().toArray(),
        db.mediaFolders.orderBy('order').toArray(),
        db.settings.get('app-settings'),
      ]);

    const rawSettings = settings ?? DEFAULT_APP_SETTINGS;
    const normalizedProfiles = getNormalizedProfiles(rawSettings);
    const activeProfile =
      normalizedProfiles.find((p) => p.id === rawSettings.activeProfileId) ?? normalizedProfiles[0];
    const hydratedSettings: AppSettings = {
      ...rawSettings,
      userProfiles: normalizedProfiles,
      activeProfileId: activeProfile.id,
    };

    set((prev) => ({
      songs,
      noticeDecks,
      presentations,
      playlists,
      themes: themes.length > 0 ? themes : DEFAULT_THEMES,
      mediaAssets,
      mediaFolders: mediaFolders.length > 0 ? mediaFolders : DEFAULT_MEDIA_FOLDERS,
      settings: hydratedSettings,
      eventViewMode: prev.ready ? prev.eventViewMode : activeProfile.layout.eventViewMode,
    }));
  },

  setActiveMode: (mode) => set({ activeMode: mode }),
  setEventViewMode: (eventViewMode) => set({ eventViewMode }),
  setActivePlaylistId: (id) => set({ activePlaylistId: id }),
  setSelectedItem: (item) => {
    set((s) => ({
      selectedItem: item,
      scrollRequestNonce: item?.playlistItemId ? s.scrollRequestNonce + 1 : s.scrollRequestNonce,
    }));
    if (item?.kind === 'notice-deck') {
      const deck = get().noticeDecks.find((d) => d.id === item.id);
      if (deck && deck.slides[0]) {
        set({ editingNoticeSlideId: deck.slides[0].id });
      }
    }
  },
  setEditingNoticeSlideId: (slideId) => set({ editingNoticeSlideId: slideId }),

  createSong: async (title, rawLyrics, artist) => {
    const now = Date.now();
    const sections = parseReflowLyrics(
      rawLyrics?.trim() || '[Verse 1]\nEnter first verse lyrics here\n\n[Chorus]\nEnter chorus lyrics here',
    );
    const arrId = createId('arr');
    const song: Song = {
      id: createId('song'),
      title: title.trim() || 'Untitled Song',
      artist: artist?.trim() || undefined,
      defaultThemeId: get().settings.defaultThemeId || get().themes[0]?.id || 'theme_classic_center',
      defaultBackgroundId: 'preset:midnight-worship',
      sections,
      arrangements: [
        {
          id: arrId,
          name: 'Master',
          sectionIds: sections.map((s) => s.id),
        },
      ],
      activeArrangementId: arrId,
      createdAt: now,
      updatedAt: now,
    };
    await db.songs.put(song);
    await get().reloadAll();
    set({ selectedItem: { kind: 'song', id: song.id } });
    return song;
  },

  saveSong: async (song) => {
    const updated: Song = { ...song, updatedAt: Date.now() };
    await db.songs.put(updated);
    set((s) => ({
      songs: s.songs
        .map((existing) => (existing.id === updated.id ? updated : existing))
        .sort((a, b) => a.title.localeCompare(b.title)),
    }));
  },

  deleteSong: async (id) => {
    await db.songs.delete(id);
    // Clean dangling playlist references
    const playlists = get().playlists;
    for (const pl of playlists) {
      if (pl.items.some((i) => i.type === 'song' && i.refId === id)) {
        const cleaned = {
          ...pl,
          items: pl.items.filter((i) => !(i.type === 'song' && i.refId === id)),
          updatedAt: Date.now(),
        };
        await db.playlists.put(cleaned);
      }
    }
    await get().reloadAll();
    if (get().selectedItem?.kind === 'song' && get().selectedItem?.id === id) {
      const fallback = get().songs[0];
      set({ selectedItem: fallback ? { kind: 'song', id: fallback.id } : null });
    }
  },

  createNoticeDeck: async (title) => {
    const now = Date.now();
    const slideId = createId('nsld');
    const deck: NoticeDeck = {
      id: createId('deck'),
      title: title.trim() || 'New Notice Deck',
      loopEnabled: true,
      loopIntervalSeconds: 8,
      slides: [
        {
          id: slideId,
          name: 'Slide 1',
          background: {
            type: 'gradient',
            value: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #172554 100%)',
          },
          elements: [
            {
              id: createId('el'),
              type: 'text',
              x: 220,
              y: 360,
              width: 1480,
              height: 160,
              opacity: 1,
              text: title.trim() || 'Church Announcement',
              fontFamily: 'Montserrat',
              fontSize: 92,
              fontWeight: 800,
              color: '#ffffff',
              textAlign: 'center',
              verticalAlign: 'middle',
              lineHeight: 1.15,
              shadowEnabled: true,
            },
            {
              id: createId('el'),
              type: 'text',
              x: 300,
              y: 550,
              width: 1320,
              height: 140,
              opacity: 0.9,
              text: 'Double-click or use the Visual Editor to customize this notice slide.',
              fontFamily: 'Inter',
              fontSize: 44,
              fontWeight: 400,
              color: '#e4e4e7',
              textAlign: 'center',
              verticalAlign: 'middle',
              lineHeight: 1.35,
            },
          ],
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    await db.noticeDecks.put(deck);
    await get().reloadAll();
    set({
      selectedItem: { kind: 'notice-deck', id: deck.id },
      editingNoticeSlideId: slideId,
    });
    return deck;
  },

  saveNoticeDeck: async (deck) => {
    const updated: NoticeDeck = { ...deck, updatedAt: Date.now() };
    await db.noticeDecks.put(updated);
    set((s) => ({
      noticeDecks: s.noticeDecks.map((d) => (d.id === updated.id ? updated : d)),
    }));
  },

  deleteNoticeDeck: async (id) => {
    await db.noticeDecks.delete(id);
    for (const pl of get().playlists) {
      if (pl.items.some((i) => i.type === 'notice-deck' && i.refId === id)) {
        await db.playlists.put({
          ...pl,
          items: pl.items.filter((i) => !(i.type === 'notice-deck' && i.refId === id)),
          updatedAt: Date.now(),
        });
      }
    }
    await get().reloadAll();
    if (get().selectedItem?.kind === 'notice-deck' && get().selectedItem?.id === id) {
      set({ selectedItem: null, editingNoticeSlideId: null });
    }
  },

  importImagesIntoNoticeDeck: async (deckId, files) => {
    const deck = get().noticeDecks.find((d) => d.id === deckId);
    if (!deck) return [];
    const imageFiles = files.filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(f.name));
    const createdSlides: NoticeSlide[] = [];

    for (const file of imageFiles) {
      const { asset } = await importMediaFile(file, file.name, 'graphic');
      createdSlides.push({
        id: createId('nsld'),
        name: asset.name,
        background: {
          type: 'color',
          value: '#000000',
        },
        elements: [
          {
            id: createId('el'),
            type: 'image',
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
            opacity: 1,
            mediaId: asset.id,
            objectFit: 'contain',
          },
        ],
      });
    }

    if (createdSlides.length > 0) {
      const updatedDeck: NoticeDeck = {
        ...deck,
        slides: [...deck.slides, ...createdSlides],
        updatedAt: Date.now(),
      };
      await db.noticeDecks.put(updatedDeck);
      await get().reloadAll();
      set({ editingNoticeSlideId: createdSlides[0].id });
      syncBus.post({ type: 'MEDIA_UPDATED' });
    }

    return createdSlides;
  },

  reorderNoticeSlides: async (deckId, fromIndex, toIndex) => {
    const deck = get().noticeDecks.find((d) => d.id === deckId);
    if (!deck || fromIndex === toIndex) return;
    if (fromIndex < 0 || toIndex < 0 || fromIndex >= deck.slides.length || toIndex >= deck.slides.length) {
      return;
    }
    const slides = [...deck.slides];
    const [moved] = slides.splice(fromIndex, 1);
    slides.splice(toIndex, 0, moved);
    await get().saveNoticeDeck({ ...deck, slides });
  },

  importPowerPointFiles: async (files) => {
    const pptxFiles = files.filter((f) => /\.pptx$/i.test(f.name) || f.type.includes('presentationml'));
    const results: PptxImportResult[] = [];

    for (const file of pptxFiles) {
      const res = await importPowerPointFile(file, file.name);
      await db.presentations.put(res.deck);
      results.push(res);
    }

    if (results.length > 0) {
      await get().reloadAll();
      const first = results[0].deck;
      set({
        selectedItem: { kind: 'presentation', id: first.id },
        activeMode: 'show',
      });
      syncBus.post({ type: 'MEDIA_UPDATED' });
    }

    return results;
  },

  savePresentation: async (deck) => {
    const updated: PresentationDeck = { ...deck, updatedAt: Date.now() };
    await db.presentations.put(updated);
    set((s) => ({
      presentations: s.presentations.map((p) => (p.id === updated.id ? updated : p)),
    }));
  },

  deletePresentation: async (id) => {
    const targetPres = await db.presentations.get(id);
    await db.presentations.delete(id);
    for (const pl of get().playlists) {
      if (pl.items.some((i) => i.type === 'presentation' && i.refId === id)) {
        await db.playlists.put({
          ...pl,
          items: pl.items.filter((i) => !(i.type === 'presentation' && i.refId === id)),
          updatedAt: Date.now(),
        });
      }
    }

    // Clean up orphaned presentation-only media assets not referenced by any remaining presentation
    if (targetPres) {
      const candidateIds = new Set<string>();
      for (const s of targetPres.slides) {
        if (s.background.mediaId) candidateIds.add(s.background.mediaId);
        for (const el of s.elements) {
          if (el.type === 'image' && el.mediaId) candidateIds.add(el.mediaId);
        }
      }
      if (candidateIds.size > 0) {
        const remaining = await db.presentations.toArray();
        const stillUsed = new Set<string>();
        for (const p of remaining) {
          for (const s of p.slides) {
            if (s.background.mediaId) stillUsed.add(s.background.mediaId);
            for (const el of s.elements) {
              if (el.type === 'image' && el.mediaId) stillUsed.add(el.mediaId);
            }
          }
        }
        for (const mid of candidateIds) {
          if (stillUsed.has(mid)) continue;
          const asset = await db.mediaAssets.get(mid);
          if (asset?.category === 'presentation-asset') {
            await deleteMediaBinary(mid);
            await db.mediaAssets.delete(mid);
          }
        }
      }
    }

    await get().reloadAll();
    if (get().selectedItem?.kind === 'presentation' && get().selectedItem?.id === id) {
      set({ selectedItem: null });
    }
  },

  reorderPresentationSlides: async (deckId, fromIndex, toIndex) => {
    const deck = get().presentations.find((p) => p.id === deckId);
    if (!deck || fromIndex === toIndex) return;
    if (fromIndex < 0 || toIndex < 0 || fromIndex >= deck.slides.length || toIndex >= deck.slides.length) {
      return;
    }
    const slides = [...deck.slides];
    const [moved] = slides.splice(fromIndex, 1);
    slides.splice(toIndex, 0, moved);
    await get().savePresentation({ ...deck, slides });
  },

  createPlaylist: async (title, serviceDate) => {
    const now = Date.now();
    const playlist: ServicePlaylist = {
      id: createId('pl'),
      title: title.trim() || 'New Service',
      serviceDate: serviceDate || new Date().toISOString().slice(0, 10),
      items: [],
      createdAt: now,
      updatedAt: now,
    };
    await db.playlists.put(playlist);
    await get().reloadAll();
    set({ activePlaylistId: playlist.id });
    return playlist;
  },

  savePlaylist: async (playlist) => {
    const updated: ServicePlaylist = { ...playlist, updatedAt: Date.now() };
    await db.playlists.put(updated);
    set((s) => ({
      playlists: s.playlists.map((p) => (p.id === updated.id ? updated : p)),
    }));
  },

  deletePlaylist: async (id) => {
    await db.playlists.delete(id);
    await get().reloadAll();
    if (get().activePlaylistId === id) {
      set({ activePlaylistId: get().playlists[0]?.id ?? null });
    }
  },

  addItemToPlaylist: async (playlistId, type, refId, extras) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    if (!pl) return null;
    const newItem: PlaylistItem = {
      id: createId('pli'),
      type,
      refId,
      videoEndAction: type === 'video' ? ('clear-to-black' as VideoEndAction) : undefined,
      ...extras,
    };
    await get().savePlaylist({ ...pl, items: [...pl.items, newItem] });
    return newItem;
  },

  insertItemIntoPlaylist: async (playlistId, type, refId, insertIndex, extras) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    if (!pl) return null;
    const newItem: PlaylistItem = {
      id: createId('pli'),
      type,
      refId,
      videoEndAction: type === 'video' ? ('clear-to-black' as VideoEndAction) : undefined,
      ...extras,
    };
    const items = [...pl.items];
    const safeIdx = Math.max(0, Math.min(items.length, insertIndex));
    items.splice(safeIdx, 0, newItem);
    await get().savePlaylist({ ...pl, items });
    return newItem;
  },

  removeItemFromPlaylist: async (playlistId, playlistItemId) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    if (!pl) return;
    await get().savePlaylist({
      ...pl,
      items: pl.items.filter((i) => i.id !== playlistItemId),
    });
  },

  reorderPlaylistItems: async (playlistId, fromIndex, toIndex) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    if (!pl || fromIndex === toIndex) return;
    if (fromIndex < 0 || toIndex < 0 || fromIndex >= pl.items.length || toIndex >= pl.items.length) {
      return;
    }
    const items = [...pl.items];
    const [moved] = items.splice(fromIndex, 1);
    items.splice(toIndex, 0, moved);
    await get().savePlaylist({ ...pl, items });
  },

  updatePlaylistItem: async (playlistId, playlistItemId, patch) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    if (!pl) return;
    await get().savePlaylist({
      ...pl,
      items: pl.items.map((i) => (i.id === playlistItemId ? { ...i, ...patch } : i)),
    });
  },

  createTheme: async (baseTheme) => {
    const template = baseTheme ?? get().themes[0] ?? DEFAULT_THEMES[0];
    const theme: LyricTheme = {
      ...template,
      id: createId('theme'),
      name: `${template.name} Copy`,
      updatedAt: Date.now(),
    };
    await db.themes.put(theme);
    await get().reloadAll();
    return theme;
  },

  saveTheme: async (theme) => {
    const updated: LyricTheme = { ...theme, updatedAt: Date.now() };
    await db.themes.put(updated);
    set((s) => ({
      themes: s.themes.map((t) => (t.id === updated.id ? updated : t)),
    }));
  },

  deleteTheme: async (id) => {
    if (get().themes.length <= 1) return;
    await db.themes.delete(id);
    await get().reloadAll();
  },

  uploadMediaFiles: async (files, category, folderId) => {
    const uploaded: MediaAsset[] = [];
    for (const file of files) {
      let resolvedCategory = category;
      // Smart category refinement when uploading to background bin
      if (category === 'background-video' && file.type.startsWith('image/')) {
        resolvedCategory = 'background-image';
      } else if (category === 'background-image' && file.type.startsWith('video/')) {
        resolvedCategory = 'background-video';
      }
      const { asset } = await importMediaFile(file, file.name, resolvedCategory, { folderId });
      uploaded.push(asset);
    }
    await get().reloadAll();
    syncBus.post({ type: 'MEDIA_UPDATED' });
    return uploaded;
  },

  deleteMediaAsset: async (id) => {
    await deleteMediaBinary(id);
    await db.mediaAssets.delete(id);
    await get().reloadAll();
    syncBus.post({ type: 'MEDIA_UPDATED' });
  },

  moveMediaAssetToFolder: async (assetId, folderId) => {
    const asset = await db.mediaAssets.get(assetId);
    const folder = await db.mediaFolders.get(folderId);
    if (!asset || !folder) return;
    let nextCategory = asset.category;
    if (folder.role === 'foreground-video' && asset.mimeType.startsWith('video/')) {
      nextCategory = 'foreground-video';
    } else if (folder.role === 'background') {
      nextCategory = asset.mimeType.startsWith('video/') ? 'background-video' : 'background-image';
    }
    await db.mediaAssets.put({ ...asset, folderId, category: nextCategory });
    await get().reloadAll();
    syncBus.post({ type: 'MEDIA_UPDATED' });
  },

  createMediaFolder: async (name, role, accentColor) => {
    const now = Date.now();
    const existing = get().mediaFolders;
    const maxOrder = existing.reduce((max, f) => Math.max(max, f.order), -1);
    const folder: MediaFolder = {
      id: createId('mfold'),
      name: name.trim() || 'New Folder',
      role,
      accentColor: accentColor ?? (role === 'foreground-video' ? 'amber' : 'sky'),
      includePresets: false,
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    await db.mediaFolders.put(folder);
    await get().reloadAll();
    return folder;
  },

  renameMediaFolder: async (folderId, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const folder = await db.mediaFolders.get(folderId);
    if (!folder) return;
    await db.mediaFolders.put({ ...folder, name: trimmed, updatedAt: Date.now() });
    await get().reloadAll();
  },

  updateMediaFolder: async (folderId, patch) => {
    const folder = await db.mediaFolders.get(folderId);
    if (!folder) return;
    await db.mediaFolders.put({ ...folder, ...patch, updatedAt: Date.now() });
    await get().reloadAll();
  },

  deleteMediaFolder: async (folderId) => {
    const folders = get().mediaFolders;
    if (folders.length <= 1) return;
    const target = folders.find((f) => f.id === folderId);
    if (!target) return;
    const fallback =
      folders.find((f) => f.id !== folderId && f.role === target.role) ??
      folders.find((f) => f.id !== folderId);
    if (!fallback) return;

    // Preserve all user media files by relocating them into the fallback folder
    const assetsInFolder = await db.mediaAssets.where('folderId').equals(folderId).toArray();
    if (assetsInFolder.length > 0) {
      await db.mediaAssets.bulkPut(
        assetsInFolder.map((a) => ({ ...a, folderId: fallback.id })),
      );
    }
    await db.mediaFolders.delete(folderId);
    await get().reloadAll();
  },

  updateSettings: async (patch) => {
    const updated: AppSettings = { ...get().settings, ...patch, id: 'app-settings' };
    await db.settings.put(updated);
    set({ settings: updated });
  },

  switchUserProfile: async (profileId) => {
    const profiles = getNormalizedProfiles(get().settings);
    const target = profiles.find((p) => p.id === profileId);
    if (!target) return;
    await get().updateSettings({
      userProfiles: profiles,
      activeProfileId: target.id,
    });
    set({ eventViewMode: target.layout.eventViewMode });
  },

  createUserProfile: async (name, presetId = 'standard', avatarColor = 'sky') => {
    const profiles = getNormalizedProfiles(get().settings);
    const created = createUserProfileObject(name, presetId, avatarColor);
    const nextProfiles = [...profiles, created];
    await get().updateSettings({
      userProfiles: nextProfiles,
      activeProfileId: created.id,
    });
    set({ eventViewMode: created.layout.eventViewMode });
    return created;
  },

  duplicateUserProfile: async (profileId, newName) => {
    const profiles = getNormalizedProfiles(get().settings);
    const source = profiles.find((p) => p.id === profileId);
    if (!source) return null;
    const now = Date.now();
    const copy: UserProfile = {
      id: createId('profile'),
      name: (newName ?? `${source.name} Copy`).trim() || `${source.name} Copy`,
      avatarColor: source.avatarColor,
      layout: clampLayoutConfig({ ...source.layout }),
      createdAt: now,
      updatedAt: now,
    };
    const nextProfiles = [...profiles, copy];
    await get().updateSettings({
      userProfiles: nextProfiles,
      activeProfileId: copy.id,
    });
    set({ eventViewMode: copy.layout.eventViewMode });
    return copy;
  },

  renameUserProfile: async (profileId, name, avatarColor) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const profiles = getNormalizedProfiles(get().settings);
    const nextProfiles = profiles.map((p) =>
      p.id === profileId
        ? {
            ...p,
            name: trimmed,
            avatarColor: avatarColor ?? p.avatarColor,
            updatedAt: Date.now(),
          }
        : p,
    );
    await get().updateSettings({ userProfiles: nextProfiles });
  },

  deleteUserProfile: async (profileId) => {
    const profiles = getNormalizedProfiles(get().settings);
    if (profiles.length <= 1) return;
    const remaining = profiles.filter((p) => p.id !== profileId);
    const nextActive =
      get().settings.activeProfileId === profileId
        ? remaining[0].id
        : (get().settings.activeProfileId ?? remaining[0].id);
    await get().updateSettings({
      userProfiles: remaining,
      activeProfileId: nextActive,
    });
    const activeProfile = remaining.find((p) => p.id === nextActive) ?? remaining[0];
    set({ eventViewMode: activeProfile.layout.eventViewMode });
  },

  updateActiveProfileLayout: async (patch) => {
    const profiles = getNormalizedProfiles(get().settings);
    const active = getActiveUserProfile(get().settings);
    const nextLayout = clampLayoutConfig({ ...active.layout, ...patch });
    const nextProfiles = profiles.map((p) =>
      p.id === active.id ? { ...p, layout: nextLayout, updatedAt: Date.now() } : p,
    );
    await get().updateSettings({
      userProfiles: nextProfiles,
      activeProfileId: active.id,
    });
    if (patch.eventViewMode) {
      set({ eventViewMode: nextLayout.eventViewMode });
    }
  },

  applyLayoutPresetToActiveProfile: async (presetId) => {
    const preset = LAYOUT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    await get().updateActiveProfileLayout({ ...preset.layout });
  },

  resetActiveProfileLayout: async () => {
    await get().updateActiveProfileLayout({ ...DEFAULT_LAYOUT_CONFIG });
  },

  setTutorialCompleted: async (completed) => {
    await get().updateSettings({ tutorialCompleted: completed });
  },
}));
