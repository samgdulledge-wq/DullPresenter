import {
  Calendar,
  ChevronDown,
  ChevronUp,
  FileUp,
  Film,
  GripVertical,
  LayoutGrid,
  ListMusic,
  Music,
  Plus,
  Presentation,
  Search,
  Trash2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useToastStore } from '../../store/useToastStore';
import type { PanelSide, PlaylistItemType } from '../../types/models';
import {
  DND_MIME,
  getDragJson,
  hasDragType,
  isInternalAppDrag,
  setDragJson,
  type DragBackgroundPayload,
  type DragLibraryItemPayload,
  type DragPlaylistIndexPayload,
} from '../../utils/dnd';
import { getActiveUserProfile } from '../../utils/userProfiles';

interface LeftSidebarProps {
  width?: number;
  side?: PanelSide;
}

export function LeftSidebar({ width, side = 'left' }: LeftSidebarProps) {
  const songs = useLibraryStore((s) => s.songs);
  const noticeDecks = useLibraryStore((s) => s.noticeDecks);
  const presentations = useLibraryStore((s) => s.presentations);
  const playlists = useLibraryStore((s) => s.playlists);
  const mediaAssets = useLibraryStore((s) => s.mediaAssets);
  const activePlaylistId = useLibraryStore((s) => s.activePlaylistId);
  const activeMode = useLibraryStore((s) => s.activeMode);
  const selectedItem = useLibraryStore((s) => s.selectedItem);
  const settings = useLibraryStore((s) => s.settings);
  const updateActiveProfileLayout = useLibraryStore((s) => s.updateActiveProfileLayout);

  const asideRef = useRef<HTMLElement | null>(null);
  const activeProfile = getActiveUserProfile(settings);
  const [liveSplitPct, setLiveSplitPct] = useState<number | null>(null);
  const splitPct = liveSplitPct ?? activeProfile.layout.librarySplitPercent;

  const startSplitResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const asideEl = asideRef.current;
    if (!asideEl) return;
    const rect = asideEl.getBoundingClientRect();
    let latestPct = splitPct;

    const onMove = (ev: PointerEvent) => {
      const pct = Math.max(24, Math.min(76, Math.round(((ev.clientY - rect.top) / rect.height) * 100)));
      latestPct = pct;
      setLiveSplitPct(pct);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setLiveSplitPct(null);
      void updateActiveProfileLayout({ librarySplitPercent: latestPct });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const setActivePlaylistId = useLibraryStore((s) => s.setActivePlaylistId);
  const setSelectedItem = useLibraryStore((s) => s.setSelectedItem);
  const setEventViewMode = useLibraryStore((s) => s.setEventViewMode);
  const setActiveMode = useLibraryStore((s) => s.setActiveMode);
  const createSong = useLibraryStore((s) => s.createSong);
  const deleteSong = useLibraryStore((s) => s.deleteSong);
  const createNoticeDeck = useLibraryStore((s) => s.createNoticeDeck);
  const deleteNoticeDeck = useLibraryStore((s) => s.deleteNoticeDeck);
  const importPowerPointFiles = useLibraryStore((s) => s.importPowerPointFiles);
  const deletePresentation = useLibraryStore((s) => s.deletePresentation);
  const uploadMediaFiles = useLibraryStore((s) => s.uploadMediaFiles);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const savePlaylist = useLibraryStore((s) => s.savePlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const addItemToPlaylist = useLibraryStore((s) => s.addItemToPlaylist);
  const insertItemIntoPlaylist = useLibraryStore((s) => s.insertItemIntoPlaylist);
  const removeItemFromPlaylist = useLibraryStore((s) => s.removeItemFromPlaylist);
  const reorderPlaylistItems = useLibraryStore((s) => s.reorderPlaylistItems);
  const updatePlaylistItem = useLibraryStore((s) => s.updatePlaylistItem);

  const pushToast = useToastStore((s) => s.push);

  const [libTab, setLibTab] = useState<'songs' | 'notices' | 'presentations' | 'videos'>('songs');
  const [search, setSearch] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropRowIndex, setDropRowIndex] = useState<number | null>(null);
  const [dropBgRowId, setDropBgRowId] = useState<string | null>(null);
  const [serviceListDragOver, setServiceListDragOver] = useState(false);
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const [creatingItem, setCreatingItem] = useState<'song' | 'notice' | null>(null);
  const [newItemTitle, setNewItemTitle] = useState('');
  const [importingPptx, setImportingPptx] = useState(false);
  const pptxInputRef = useRef<HTMLInputElement | null>(null);

  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) ?? null;
  const fgVideos = mediaAssets.filter((m) => m.category === 'foreground-video');

  const q = search.trim().toLowerCase();
  const filteredSongs = songs.filter(
    (s) => !q || s.title.toLowerCase().includes(q) || s.artist?.toLowerCase().includes(q),
  );
  const filteredDecks = noticeDecks.filter((d) => !q || d.title.toLowerCase().includes(q));
  const filteredPresentations = presentations.filter((p) => !q || p.title.toLowerCase().includes(q));
  const filteredVideos = fgVideos.filter((v) => !q || v.name.toLowerCase().includes(q));

  const ensureActivePlaylistId = async (): Promise<string> => {
    if (activePlaylistId) return activePlaylistId;
    const pl = await createPlaylist('Sunday Service');
    return pl.id;
  };

  const handleImportPptx = async (files: File[], addToServiceAtIndex?: number) => {
    if (files.length === 0) return;
    setImportingPptx(true);
    try {
      const imported = await importPowerPointFiles(files);
      if (imported.length === 0) {
        pushToast('Please select valid Microsoft PowerPoint (.pptx) files.', 'warning');
      } else {
        const totalSlides = imported.reduce((acc, r) => acc + r.slideCount, 0);
        const totalTrans = imported.reduce((acc, r) => acc + r.transitionCount, 0);
        const totalAnims = imported.reduce((acc, r) => acc + r.animationCount, 0);
        setLibTab('presentations');

        if (typeof addToServiceAtIndex === 'number') {
          const plId = await ensureActivePlaylistId();
          let idx = addToServiceAtIndex;
          for (const res of imported) {
            await insertItemIntoPlaylist(plId, 'presentation', res.deck.id, idx++);
          }
          setEventViewMode('continuous');
        }

        pushToast(
          `Imported ${imported.length} PowerPoint deck${imported.length === 1 ? '' : 's'} (${totalSlides} slides, ${totalTrans} transitions, ${totalAnims} animations).`,
          'success',
          5000,
        );
      }
    } catch (err) {
      pushToast(`PowerPoint import failed: ${(err as Error).message}`, 'error', 5500);
    } finally {
      setImportingPptx(false);
    }
  };

  const handleQuickAddToPlaylist = async (type: PlaylistItemType, refId: string, label: string) => {
    const targetPlId = await ensureActivePlaylistId();
    await addItemToPlaylist(targetPlId, type, refId);
    pushToast(`Added "${label}" to service order`, 'success', 2200);
  };

  const handleDropOntoServiceOrder = async (
    e: React.DragEvent,
    targetIndex: number,
    targetRowItem?: { id: string; type: PlaylistItemType; refId: string },
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDropRowIndex(null);
    setDropBgRowId(null);
    setServiceListDragOver(false);

    const plId = await ensureActivePlaylistId();

    // 1. Dropped a Media Bin Background onto a Song cue row
    const bgPayload = getDragJson<DragBackgroundPayload>(e.dataTransfer, DND_MIME.BACKGROUND);
    if (bgPayload && targetRowItem?.type === 'song') {
      await updatePlaylistItem(plId, targetRowItem.id, {
        backgroundOverrideId: bgPayload.backgroundId,
      });
      pushToast(`Set background "${bgPayload.label}" on song cue`, 'success', 2200);
      return;
    }

    // 2. Dropped an internal Library item or Media Bin Foreground Video
    const libPayload = getDragJson<DragLibraryItemPayload>(e.dataTransfer, DND_MIME.LIBRARY_ITEM);
    if (libPayload) {
      const inserted = await insertItemIntoPlaylist(
        plId,
        libPayload.type,
        libPayload.refId,
        targetIndex,
      );
      if (inserted) {
        setEventViewMode('continuous');
        setSelectedItem({
          kind: inserted.type,
          id: inserted.refId,
          playlistItemId: inserted.id,
        });
      }
      pushToast(`Added "${libPayload.label}" to service order`, 'success', 2200);
      return;
    }

    // 3. Reordering an existing Service Order item
    const plPayload = getDragJson<DragPlaylistIndexPayload>(e.dataTransfer, DND_MIME.PLAYLIST_INDEX);
    const fromIdx = plPayload?.fromIndex ?? dragIndex;
    if (fromIdx !== null && fromIdx !== undefined && activePlaylist && fromIdx !== targetIndex) {
      const boundedTarget = Math.min(activePlaylist.items.length - 1, Math.max(0, targetIndex));
      await reorderPlaylistItems(activePlaylist.id, fromIdx, boundedTarget);
      setDragIndex(null);
      return;
    }

    // 4. Dropped external OS files (.pptx or foreground videos) directly into Service Order
    if (!isInternalAppDrag(e.dataTransfer) && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files);
      const pptxFiles = files.filter((f) => /\.pptx$/i.test(f.name));
      const videoFiles = files.filter((f) => f.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(f.name));

      if (pptxFiles.length > 0) {
        await handleImportPptx(pptxFiles, targetIndex);
      }
      if (videoFiles.length > 0) {
        const uploaded = await uploadMediaFiles(
          videoFiles,
          'foreground-video',
          'folder_foreground_videos',
        );
        let idx = targetIndex;
        for (const asset of uploaded) {
          await insertItemIntoPlaylist(plId, 'video', asset.id, idx++);
        }
        pushToast(`Imported & added ${uploaded.length} video(s) to service order`, 'success', 3000);
      }
    }
    setDragIndex(null);
  };

  const handleCreateItemSubmit = async () => {
    const title = newItemTitle.trim();
    if (!title) return;
    if (creatingItem === 'song') {
      await createSong(title);
      setActiveMode('reflow');
      pushToast(`Created song "${title}" — paste lyrics in Reflow`, 'success');
    } else if (creatingItem === 'notice') {
      await createNoticeDeck(title);
      setActiveMode('notice-edit');
      pushToast(`Created notice deck "${title}"`, 'success');
    }
    setNewItemTitle('');
    setCreatingItem(null);
  };

  const handleCreatePlaylistSubmit = async () => {
    const title = newPlaylistTitle.trim();
    if (!title) return;
    await createPlaylist(title);
    setNewPlaylistTitle('');
    setCreatingPlaylist(false);
    pushToast(`Created service "${title}"`, 'success');
  };

  const resolvePlaylistItemMeta = (type: PlaylistItemType, refId: string) => {
    if (type === 'song') {
      const s = songs.find((x) => x.id === refId);
      return { title: s?.title ?? '(Deleted Song)', sub: 'Song', icon: Music, color: 'text-sky-400' };
    }
    if (type === 'notice-deck') {
      const d = noticeDecks.find((x) => x.id === refId);
      return {
        title: d?.title ?? '(Deleted Notice Deck)',
        sub: d ? `${d.slides.length} slides${d.loopEnabled ? ' • Loop' : ''}` : 'Notices',
        icon: LayoutGrid,
        color: 'text-emerald-400',
      };
    }
    if (type === 'presentation') {
      const p = presentations.find((x) => x.id === refId);
      return {
        title: p?.title ?? '(Deleted Presentation)',
        sub: p ? `PowerPoint • ${p.slides.length} slides` : 'Presentation',
        icon: Presentation,
        color: 'text-violet-400',
      };
    }
    const v = mediaAssets.find((x) => x.id === refId);
    return {
      title: v?.name ?? '(Missing Video)',
      sub: 'Foreground Video',
      icon: Film,
      color: 'text-amber-400',
    };
  };

  return (
    <aside
      ref={asideRef}
      style={width ? { width } : undefined}
      className={`flex h-full shrink-0 flex-col bg-zinc-950 select-none ${
        side === 'right' ? 'border-l border-zinc-800' : 'border-r border-zinc-800'
      } ${width ? '' : 'w-64 lg:w-72'}`}
    >
      {/* TOP HALF: Library */}
      <div
        data-tour="library-panel"
        style={{ height: `${splitPct}%` }}
        className="flex min-h-0 shrink-0 flex-col"
      >
        <div className="flex items-center justify-between px-3 pt-2.5 pb-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Library
          </span>
          <div className="flex items-center gap-1">
            {(libTab === 'songs' || libTab === 'notices') && (
              <button
                type="button"
                onClick={() => {
                  setCreatingItem(libTab === 'songs' ? 'song' : 'notice');
                  setNewItemTitle('');
                }}
                className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-200 transition hover:bg-amber-500 hover:text-zinc-950"
              >
                <Plus className="h-3 w-3" />
                {libTab === 'songs' ? 'Song' : 'Deck'}
              </button>
            )}
            {libTab === 'presentations' && (
              <button
                type="button"
                disabled={importingPptx}
                onClick={() => pptxInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md bg-violet-600 px-2 py-0.5 text-[11px] font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
              >
                <FileUp className="h-3 w-3" />
                {importingPptx ? 'Importing...' : 'Import .pptx'}
              </button>
            )}
            <input
              ref={pptxInputRef}
              type="file"
              multiple
              accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              className="hidden"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                if (files.length > 0) void handleImportPptx(files);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Library Tabs */}
        <div className="mx-3 mb-2 grid grid-cols-2 gap-0.5 rounded-lg bg-zinc-900 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setLibTab('songs')}
            className={`rounded-md py-1 font-medium transition ${
              libTab === 'songs' ? 'bg-zinc-800 text-sky-300' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Songs ({songs.length})
          </button>
          <button
            type="button"
            onClick={() => setLibTab('notices')}
            className={`rounded-md py-1 font-medium transition ${
              libTab === 'notices'
                ? 'bg-zinc-800 text-emerald-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Notices ({noticeDecks.length})
          </button>
          <button
            type="button"
            onClick={() => setLibTab('presentations')}
            className={`rounded-md py-1 font-medium transition ${
              libTab === 'presentations'
                ? 'bg-zinc-800 text-violet-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Presentations ({presentations.length})
          </button>
          <button
            type="button"
            onClick={() => setLibTab('videos')}
            className={`rounded-md py-1 font-medium transition ${
              libTab === 'videos'
                ? 'bg-zinc-800 text-amber-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Videos ({fgVideos.length})
          </button>
        </div>

        {/* Inline Creation Input */}
        {creatingItem && (
          <div className="mx-3 mb-2 rounded-lg border border-amber-500/50 bg-zinc-900 p-2">
            <input
              autoFocus
              value={newItemTitle}
              onChange={(e) => setNewItemTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCreateItemSubmit();
                if (e.key === 'Escape') setCreatingItem(null);
              }}
              placeholder={creatingItem === 'song' ? 'New song title...' : 'New notice deck title...'}
              className="w-full rounded bg-zinc-950 px-2 py-1 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-amber-500"
            />
            <div className="mt-1.5 flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setCreatingItem(null)}
                className="rounded px-2 py-0.5 text-[11px] text-zinc-400 hover:text-zinc-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleCreateItemSubmit()}
                className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400"
              >
                Create
              </button>
            </div>
          </div>
        )}

        {/* Library Filter */}
        <div className="relative mx-3 mb-2">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter library (drag to Service)..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900/80 py-1 pr-2 pl-8 text-xs text-zinc-200 placeholder-zinc-500 outline-none focus:border-zinc-700"
          />
        </div>

        {/* Library Items List (All draggable into Service Order & Event View) */}
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {libTab === 'songs' &&
            filteredSongs.map((song) => {
              const selected =
                selectedItem?.kind === 'song' &&
                selectedItem.id === song.id &&
                !selectedItem.playlistItemId;
              return (
                <div
                  key={song.id}
                  draggable
                  onDragStart={(e) => {
                    setDragJson<DragLibraryItemPayload>(e.dataTransfer, DND_MIME.LIBRARY_ITEM, {
                      type: 'song',
                      refId: song.id,
                      label: song.title,
                    });
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() => setSelectedItem({ kind: 'song', id: song.id })}
                  className={`group mb-0.5 flex cursor-grab items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition active:cursor-grabbing ${
                    selected
                      ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-500/40'
                      : 'text-zinc-300 hover:bg-zinc-900'
                  }`}
                  title="Click to preview or drag into Service Order / Event View"
                >
                  <GripVertical className="h-3 w-3 shrink-0 text-zinc-700 opacity-0 transition group-hover:opacity-100" />
                  <Music className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span className="min-w-0 flex-1 truncate font-medium">{song.title}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleQuickAddToPlaylist('song', song.id, song.title);
                    }}
                    className="rounded p-0.5 text-zinc-500 opacity-0 transition hover:bg-zinc-800 hover:text-amber-400 group-hover:opacity-100"
                    title="Add to active Service Order"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm(`Delete song "${song.title}"?`)) {
                        void deleteSong(song.id);
                      }
                    }}
                    className="rounded p-0.5 text-zinc-500 opacity-0 transition hover:bg-zinc-800 hover:text-rose-400 group-hover:opacity-100"
                    title="Delete song"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}

          {libTab === 'notices' &&
            filteredDecks.map((deck) => {
              const selected =
                selectedItem?.kind === 'notice-deck' &&
                selectedItem.id === deck.id &&
                !selectedItem.playlistItemId;
              return (
                <div
                  key={deck.id}
                  draggable
                  onDragStart={(e) => {
                    setDragJson<DragLibraryItemPayload>(e.dataTransfer, DND_MIME.LIBRARY_ITEM, {
                      type: 'notice-deck',
                      refId: deck.id,
                      label: deck.title,
                    });
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() => setSelectedItem({ kind: 'notice-deck', id: deck.id })}
                  className={`group mb-0.5 flex cursor-grab items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition active:cursor-grabbing ${
                    selected
                      ? 'bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-500/40'
                      : 'text-zinc-300 hover:bg-zinc-900'
                  }`}
                  title="Click to preview or drag into Service Order / Event View"
                >
                  <GripVertical className="h-3 w-3 shrink-0 text-zinc-700 opacity-0 transition group-hover:opacity-100" />
                  <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{deck.title}</div>
                    <div className="text-[10px] text-zinc-500">{deck.slides.length} slides</div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleQuickAddToPlaylist('notice-deck', deck.id, deck.title);
                    }}
                    className="rounded p-0.5 text-zinc-500 opacity-0 transition hover:bg-zinc-800 hover:text-amber-400 group-hover:opacity-100"
                    title="Add to active Service Order"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm(`Delete notice deck "${deck.title}"?`)) {
                        void deleteNoticeDeck(deck.id);
                      }
                    }}
                    className="rounded p-0.5 text-zinc-500 opacity-0 transition hover:bg-zinc-800 hover:text-rose-400 group-hover:opacity-100"
                    title="Delete notice deck"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}

          {libTab === 'presentations' && (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const files = Array.from(e.dataTransfer.files).filter((f) =>
                  /\.pptx$/i.test(f.name),
                );
                if (files.length > 0) void handleImportPptx(files);
              }}
              className="min-h-full"
            >
              {filteredPresentations.length === 0 ? (
                <button
                  type="button"
                  disabled={importingPptx}
                  onClick={() => pptxInputRef.current?.click()}
                  className="mt-1 flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-800 p-5 text-center text-[11px] text-zinc-400 transition hover:border-violet-500/60 hover:text-zinc-200"
                >
                  <FileUp className="h-5 w-5 text-violet-400" />
                  <span className="font-medium">Import PowerPoint (.pptx)</span>
                  <span className="text-[10px] text-zinc-500">
                    Keeps slide transitions, build animations &amp; speaker notes
                  </span>
                </button>
              ) : (
                filteredPresentations.map((pres) => {
                  const selected =
                    selectedItem?.kind === 'presentation' &&
                    selectedItem.id === pres.id &&
                    !selectedItem.playlistItemId;
                  return (
                    <div
                      key={pres.id}
                      draggable
                      onDragStart={(e) => {
                        setDragJson<DragLibraryItemPayload>(e.dataTransfer, DND_MIME.LIBRARY_ITEM, {
                          type: 'presentation',
                          refId: pres.id,
                          label: pres.title,
                        });
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => {
                        setSelectedItem({ kind: 'presentation', id: pres.id });
                        setActiveMode('show');
                      }}
                      className={`group mb-0.5 flex cursor-grab items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition active:cursor-grabbing ${
                        selected
                          ? 'bg-violet-500/20 text-violet-100 ring-1 ring-violet-500/40'
                          : 'text-zinc-300 hover:bg-zinc-900'
                      }`}
                      title="Click to preview or drag into Service Order / Event View"
                    >
                      <GripVertical className="h-3 w-3 shrink-0 text-zinc-700 opacity-0 transition group-hover:opacity-100" />
                      <Presentation className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{pres.title}</div>
                        <div className="text-[10px] text-zinc-500">
                          {pres.slides.length} slide{pres.slides.length === 1 ? '' : 's'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleQuickAddToPlaylist('presentation', pres.id, pres.title);
                        }}
                        className="rounded p-0.5 text-zinc-500 opacity-0 transition hover:bg-zinc-800 hover:text-amber-400 group-hover:opacity-100"
                        title="Add to active Service Order"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`Delete presentation "${pres.title}"?`)) {
                            void deletePresentation(pres.id);
                          }
                        }}
                        className="rounded p-0.5 text-zinc-500 opacity-0 transition hover:bg-zinc-800 hover:text-rose-400 group-hover:opacity-100"
                        title="Delete presentation"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {libTab === 'videos' &&
            (filteredVideos.length === 0 ? (
              <div className="px-2 py-6 text-center text-[11px] text-zinc-500">
                Import foreground videos in the bottom Media Bin to drag or add them to services.
              </div>
            ) : (
              filteredVideos.map((vid) => (
                <div
                  key={vid.id}
                  draggable
                  onDragStart={(e) => {
                    setDragJson<DragLibraryItemPayload>(e.dataTransfer, DND_MIME.LIBRARY_ITEM, {
                      type: 'video',
                      refId: vid.id,
                      label: vid.name,
                    });
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() => setSelectedItem({ kind: 'video', id: vid.id })}
                  className={`group mb-0.5 flex cursor-grab items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition active:cursor-grabbing ${
                    selectedItem?.kind === 'video' &&
                    selectedItem.id === vid.id &&
                    !selectedItem.playlistItemId
                      ? 'bg-amber-500/20 text-amber-100 ring-1 ring-amber-500/40'
                      : 'text-zinc-300 hover:bg-zinc-900'
                  }`}
                  title="Click to preview or drag into Service Order / Event View"
                >
                  <GripVertical className="h-3 w-3 shrink-0 text-zinc-700 opacity-0 transition group-hover:opacity-100" />
                  <Film className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span className="min-w-0 flex-1 truncate font-medium">{vid.name}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleQuickAddToPlaylist('video', vid.id, vid.name);
                    }}
                    className="rounded p-0.5 text-zinc-500 opacity-0 transition hover:bg-zinc-800 hover:text-amber-400 group-hover:opacity-100"
                    title="Add to active Service Order"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            ))}
        </div>
      </div>

      {/* Draggable Split Divider between Library & Service Order */}
      <div
        onPointerDown={startSplitResize}
        className="h-1.5 shrink-0 cursor-row-resize border-y border-zinc-800 bg-zinc-900/70 transition hover:bg-amber-500/40"
        title="Drag to resize Library & Service Order split (saved to active User Profile)"
      />

      {/* BOTTOM HALF: Active Service Order (Full Drag & Drop Target) */}
      <div data-tour="service-order" className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between px-3 pt-2.5 pb-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
            <ListMusic className="h-3.5 w-3.5" />
            <span>Service Order</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreatingPlaylist(true);
              setNewPlaylistTitle('');
            }}
            className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-200 transition hover:bg-amber-500 hover:text-zinc-950"
          >
            <Plus className="h-3 w-3" />
            Service
          </button>
        </div>

        {creatingPlaylist && (
          <div className="mx-3 mb-2 rounded-lg border border-amber-500/50 bg-zinc-900 p-2">
            <input
              autoFocus
              value={newPlaylistTitle}
              onChange={(e) => setNewPlaylistTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCreatePlaylistSubmit();
                if (e.key === 'Escape') setCreatingPlaylist(false);
              }}
              placeholder="e.g. Sunday Morning - Dec 27"
              className="w-full rounded bg-zinc-950 px-2 py-1 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-amber-500"
            />
            <div className="mt-1.5 flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setCreatingPlaylist(false)}
                className="rounded px-2 py-0.5 text-[11px] text-zinc-400"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleCreatePlaylistSubmit()}
                className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-zinc-950"
              >
                Create
              </button>
            </div>
          </div>
        )}

        {/* Service Selector + Date */}
        <div className="mx-3 mb-2 flex items-center gap-1.5">
          <select
            aria-label="Active Service Playlist"
            value={activePlaylistId ?? ''}
            onChange={(e) => {
              setActivePlaylistId(e.target.value || null);
              setEventViewMode('continuous');
            }}
            className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs font-medium text-zinc-100 outline-none focus:border-amber-500/60"
          >
            {playlists.length === 0 && <option value="">No services yet</option>}
            {playlists.map((pl) => (
              <option key={pl.id} value={pl.id}>
                {pl.title}
              </option>
            ))}
          </select>
          {activePlaylist && playlists.length > 1 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Delete service playlist "${activePlaylist.title}"?`)) {
                  void deletePlaylist(activePlaylist.id);
                }
              }}
              className="rounded-lg border border-zinc-800 bg-zinc-900 p-1 text-zinc-500 hover:text-rose-400"
              title="Delete active service playlist"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {activePlaylist && (
          <div className="mx-3 mb-2 flex items-center gap-1.5 text-[11px] text-zinc-500">
            <Calendar className="h-3 w-3" />
            <input
              type="date"
              value={activePlaylist.serviceDate ?? ''}
              onChange={(e) =>
                void savePlaylist({ ...activePlaylist, serviceDate: e.target.value })
              }
              className="bg-transparent text-[11px] text-zinc-400 outline-none hover:text-zinc-200"
            />
            <span className="ml-auto text-[10px] text-zinc-600">
              {activePlaylist.items.length} cues
            </span>
          </div>
        )}

        {/* Drag-and-drop Service Order List */}
        <div
          className={`flex-1 overflow-y-auto px-2 pb-2 transition ${
            serviceListDragOver ? 'bg-amber-500/5 ring-1 ring-inset ring-amber-400/50' : ''
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setServiceListDragOver(true);
          }}
          onDragLeave={() => {
            setServiceListDragOver(false);
            setDropRowIndex(null);
            setDropBgRowId(null);
          }}
          onDrop={(e) =>
            void handleDropOntoServiceOrder(e, activePlaylist?.items.length ?? 0)
          }
        >
          {!activePlaylist || activePlaylist.items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-800 p-4 text-center text-[11px] text-zinc-500">
              Drag any song, notice, PowerPoint, or video here (or click{' '}
              <span className="font-semibold text-zinc-300">+</span>) to build your service order.
            </div>
          ) : (
            activePlaylist.items.map((item, idx) => {
              const meta = resolvePlaylistItemMeta(item.type, item.refId);
              const Icon = meta.icon;
              const isSelected = selectedItem?.playlistItemId === item.id;
              const isDropLine = dropRowIndex === idx;
              const isBgDrop = dropBgRowId === item.id;

              return (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => {
                    setDragIndex(idx);
                    setDragJson<DragPlaylistIndexPayload>(
                      e.dataTransfer,
                      DND_MIME.PLAYLIST_INDEX,
                      { playlistId: activePlaylist.id, fromIndex: idx },
                    );
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDropRowIndex(null);
                    setDropBgRowId(null);
                    setServiceListDragOver(false);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (item.type === 'song' && hasDragType(e.dataTransfer, DND_MIME.BACKGROUND)) {
                      setDropBgRowId(item.id);
                      setDropRowIndex(null);
                    } else {
                      setDropRowIndex(idx);
                      setDropBgRowId(null);
                    }
                  }}
                  onDrop={(e) => void handleDropOntoServiceOrder(e, idx, item)}
                  onClick={() => {
                    setSelectedItem({
                      kind: item.type,
                      id: item.refId,
                      playlistItemId: item.id,
                    });
                    if (activeMode === 'themes') setActiveMode('show');
                  }}
                  className={`group mb-1 flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition ${
                    isBgDrop
                      ? 'bg-violet-500/25 text-violet-100 ring-2 ring-violet-400'
                      : isDropLine
                        ? 'border-t-2 border-amber-400 bg-amber-500/10 text-zinc-100'
                        : isSelected
                          ? 'bg-amber-500/20 text-amber-100 ring-1 ring-amber-500/50'
                          : 'bg-zinc-900/50 text-zinc-300 hover:bg-zinc-900'
                  }`}
                >
                  <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-zinc-600 group-hover:text-zinc-400" />
                  <span className="w-4 shrink-0 font-mono text-[10px] text-zinc-500">
                    {idx + 1}.
                  </span>
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${meta.color}`} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{item.labelOverride || meta.title}</div>
                    <div className="truncate text-[10px] text-zinc-500">{meta.sub}</div>
                  </div>
                  <div className="flex items-center opacity-0 transition group-hover:opacity-100">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        void reorderPlaylistItems(activePlaylist.id, idx, idx - 1);
                      }}
                      className="rounded p-0.5 text-zinc-500 hover:text-zinc-200 disabled:opacity-20"
                      title="Move Up"
                    >
                      <ChevronUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === activePlaylist.items.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        void reorderPlaylistItems(activePlaylist.id, idx, idx + 1);
                      }}
                      className="rounded p-0.5 text-zinc-500 hover:text-zinc-200 disabled:opacity-20"
                      title="Move Down"
                    >
                      <ChevronDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void removeItemFromPlaylist(activePlaylist.id, item.id);
                      }}
                      className="rounded p-0.5 text-zinc-500 hover:text-rose-400"
                      title="Remove from Service"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
