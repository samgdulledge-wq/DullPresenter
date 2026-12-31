import {
  Check,
  ChevronDown,
  ChevronUp,
  Film,
  Folder,
  FolderInput,
  FolderPlus,
  Image as ImageIcon,
  Pencil,
  Play,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useLiveStore } from '../../store/useLiveStore';
import { useToastStore } from '../../store/useToastStore';
import type { MediaAsset, MediaFolder, MediaFolderAccent, MediaFolderRole } from '../../types/models';
import { DND_MIME, isInternalAppDrag, setDragJson } from '../../utils/dnd';
import { formatDuration } from '../../utils/hash';
import { PRESET_BACKGROUNDS } from '../../utils/seedData';
import { getActiveUserProfile } from '../../utils/userProfiles';

const ACCENT_STYLES: Record<
  MediaFolderAccent,
  { activeText: string; dot: string; ring: string }
> = {
  violet: { activeText: 'text-violet-300', dot: 'bg-violet-400', ring: 'ring-violet-400/50' },
  emerald: { activeText: 'text-emerald-300', dot: 'bg-emerald-400', ring: 'ring-emerald-400/50' },
  sky: { activeText: 'text-sky-300', dot: 'bg-sky-400', ring: 'ring-sky-400/50' },
  amber: { activeText: 'text-amber-300', dot: 'bg-amber-400', ring: 'ring-amber-400/50' },
  rose: { activeText: 'text-rose-300', dot: 'bg-rose-400', ring: 'ring-rose-400/50' },
  zinc: { activeText: 'text-zinc-200', dot: 'bg-zinc-400', ring: 'ring-zinc-400/50' },
};

function assetBelongsToFolder(asset: MediaAsset, folder: MediaFolder): boolean {
  // PowerPoint slide media remains scoped inside its presentation and never clutters the Media Bin
  if (asset.category === 'presentation-asset') {
    return false;
  }
  if (asset.folderId) {
    return asset.folderId === folder.id;
  }
  // Legacy fallback for media without explicit folderId
  if (folder.role === 'foreground-video') {
    return asset.category === 'foreground-video';
  }
  if (folder.id === 'folder_notice_graphics') {
    return asset.category === 'graphic';
  }
  if (folder.id === 'folder_lyric_backgrounds') {
    return asset.category === 'background-video' || asset.category === 'background-image';
  }
  return false;
}

export function MediaBin() {
  const mediaAssets = useLibraryStore((s) => s.mediaAssets);
  const mediaFolders = useLibraryStore((s) => s.mediaFolders);
  const activePlaylistId = useLibraryStore((s) => s.activePlaylistId);
  const settings = useLibraryStore((s) => s.settings);
  const updateActiveProfileLayout = useLibraryStore((s) => s.updateActiveProfileLayout);
  const uploadMediaFiles = useLibraryStore((s) => s.uploadMediaFiles);
  const deleteMediaAsset = useLibraryStore((s) => s.deleteMediaAsset);
  const moveMediaAssetToFolder = useLibraryStore((s) => s.moveMediaAssetToFolder);
  const createMediaFolder = useLibraryStore((s) => s.createMediaFolder);
  const renameMediaFolder = useLibraryStore((s) => s.renameMediaFolder);
  const deleteMediaFolder = useLibraryStore((s) => s.deleteMediaFolder);
  const addItemToPlaylist = useLibraryStore((s) => s.addItemToPlaylist);

  const activeBgKey = useLiveStore((s) => s.live.background?.key);
  const activeFgId = useLiveStore((s) => s.live.foregroundVideo?.mediaId);
  const triggerBackground = useLiveStore((s) => s.triggerBackground);
  const triggerForegroundVideo = useLiveStore((s) => s.triggerForegroundVideo);

  const pushToast = useToastStore((s) => s.push);

  const activeProfile = getActiveUserProfile(settings);
  const collapsed = activeProfile.layout.mediaBinCollapsed;
  const setCollapsed = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(collapsed) : next;
    void updateActiveProfileLayout({ mediaBinCollapsed: resolved });
  };
  const [liveHeight, setLiveHeight] = useState<number | null>(null);
  const stripHeight = liveHeight ?? activeProfile.layout.mediaBinHeight;

  const startHeightResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const origH = stripHeight;
    let latestH = origH;
    const onMove = (ev: PointerEvent) => {
      const nextH = Math.max(96, Math.min(280, Math.round(origH + (startY - ev.clientY))));
      latestH = nextH;
      setLiveHeight(nextH);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setLiveHeight(null);
      void updateActiveProfileLayout({ mediaBinHeight: latestH, mediaBinCollapsed: false });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  const [activeFolderId, setActiveFolderId] = useState<string>(
    mediaFolders[0]?.id ?? 'folder_lyric_backgrounds',
  );
  const [dragOver, setDragOver] = useState(false);
  const [dragTargetFolderId, setDragTargetFolderId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Folder creation & inline rename states
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderRole, setNewFolderRole] = useState<MediaFolderRole>('background');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [movingAssetId, setMovingAssetId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const internalDragActiveRef = useRef(false);

  // Keep activeFolderId valid if folders change
  useEffect(() => {
    if (!mediaFolders.some((f) => f.id === activeFolderId) && mediaFolders[0]) {
      setActiveFolderId(mediaFolders[0].id);
    }
  }, [mediaFolders, activeFolderId]);

  const activeFolder =
    mediaFolders.find((f) => f.id === activeFolderId) ?? mediaFolders[0] ?? null;

  const activeAssets = activeFolder
    ? mediaAssets.filter((a) => assetBelongsToFolder(a, activeFolder))
    : [];

  const handleFiles = async (fileList: FileList | File[], targetFolder = activeFolder) => {
    const files = Array.from(fileList);
    if (files.length === 0 || !targetFolder) return;

    setUploading(true);
    try {
      const targetCategory =
        targetFolder.role === 'foreground-video' ? 'foreground-video' : 'background-image';
      const uploaded = await uploadMediaFiles(files, targetCategory, targetFolder.id);
      pushToast(
        `Imported ${uploaded.length} file${uploaded.length === 1 ? '' : 's'} into "${targetFolder.name}"`,
        'success',
      );
    } catch (err) {
      pushToast(`Media import error: ${(err as Error).message}`, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateFolderSubmit = async () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const accents: MediaFolderAccent[] = ['sky', 'emerald', 'violet', 'rose', 'amber'];
    const accent =
      newFolderRole === 'foreground-video'
        ? 'amber'
        : accents[mediaFolders.length % accents.length];
    const created = await createMediaFolder(trimmed, newFolderRole, accent);
    setActiveFolderId(created.id);
    setNewFolderName('');
    setCreatingFolder(false);
    setCollapsed(false);
    pushToast(`Created folder "${created.name}"`, 'success', 2200);
  };

  const handleRenameSubmit = async () => {
    if (!renamingFolderId || !renameDraft.trim()) {
      setRenamingFolderId(null);
      return;
    }
    await renameMediaFolder(renamingFolderId, renameDraft.trim());
    pushToast(`Renamed folder to "${renameDraft.trim()}"`, 'success', 2000);
    setRenamingFolderId(null);
  };

  const handleDeleteActiveFolder = async () => {
    if (!activeFolder || mediaFolders.length <= 1) return;
    if (
      !window.confirm(
        `Delete folder "${activeFolder.name}"? Any media files inside will be safely moved to another folder.`,
      )
    ) {
      return;
    }
    await deleteMediaFolder(activeFolder.id);
    pushToast(`Deleted folder "${activeFolder.name}"`, 'info', 2500);
  };

  return (
    <section
      data-tour="media-bin"
      className={`shrink-0 bg-zinc-950 transition-all select-none ${
        dragOver ? 'ring-2 ring-inset ring-amber-400' : ''
      }`}
      onDragOver={(e) => {
        if (internalDragActiveRef.current || isInternalAppDrag(e.dataTransfer)) {
          return;
        }
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        setDragOver(false);
        // Never treat an internal drag dropped back inside the Media Bin as an OS file upload
        if (internalDragActiveRef.current || isInternalAppDrag(e.dataTransfer)) {
          internalDragActiveRef.current = false;
          return;
        }
        e.preventDefault();
        if (e.dataTransfer.files.length > 0) {
          void handleFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Top Resize Handle */}
      <div
        onPointerDown={startHeightResize}
        className="h-1.5 cursor-row-resize border-t border-zinc-800 bg-zinc-900/60 transition hover:bg-amber-500/45"
        title="Drag to resize Media Bin height (saved to active User Profile)"
      />

      {/* Header Bar with Customisable Folder Tabs */}
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-1.5 border-b border-zinc-900 px-3 py-1">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-zinc-300 hover:text-zinc-100"
          >
            {collapsed ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            <span>Media Bin</span>
          </button>

          {/* Folder Tabs */}
          <div className="flex items-center gap-1 rounded-md bg-zinc-900/90 p-0.5 text-[11px]">
            {mediaFolders.map((folder) => {
              const isActive = activeFolder?.id === folder.id;
              const isDropHover = dragTargetFolderId === folder.id;
              const style = ACCENT_STYLES[folder.accentColor] ?? ACCENT_STYLES.zinc;
              const itemCount =
                mediaAssets.filter((a) => assetBelongsToFolder(a, folder)).length +
                (folder.includePresets ? PRESET_BACKGROUNDS.length : 0);

              if (renamingFolderId === folder.id) {
                return (
                  <div key={folder.id} className="flex items-center gap-1 px-1">
                    <input
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleRenameSubmit();
                        if (e.key === 'Escape') setRenamingFolderId(null);
                      }}
                      className="w-28 rounded border border-amber-500/70 bg-zinc-950 px-1.5 py-0.5 text-[11px] text-zinc-100 outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => void handleRenameSubmit()}
                      className="rounded bg-amber-500 p-0.5 text-zinc-950 hover:bg-amber-400"
                      title="Save folder name"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingFolderId(null)}
                      className="rounded p-0.5 text-zinc-400 hover:text-zinc-100"
                      title="Cancel rename"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              }

              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => {
                    setActiveFolderId(folder.id);
                    setCollapsed(false);
                    setMovingAssetId(null);
                  }}
                  onDoubleClick={() => {
                    setRenamingFolderId(folder.id);
                    setRenameDraft(folder.name);
                  }}
                  onDragOver={(e) => {
                    const isMediaDrag = e.dataTransfer.types.includes(DND_MIME.MEDIA_ID);
                    const isOsFileDrag =
                      !internalDragActiveRef.current &&
                      !isInternalAppDrag(e.dataTransfer) &&
                      e.dataTransfer.types.includes('Files');
                    if (isMediaDrag || isOsFileDrag) {
                      e.preventDefault();
                      e.stopPropagation();
                      setDragTargetFolderId(folder.id);
                    }
                  }}
                  onDragLeave={() => setDragTargetFolderId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDragTargetFolderId(null);
                    setDragOver(false);
                    const draggedAssetId = e.dataTransfer.getData(DND_MIME.MEDIA_ID);
                    if (draggedAssetId) {
                      internalDragActiveRef.current = false;
                      const existingAsset = mediaAssets.find((a) => a.id === draggedAssetId);
                      // Dropping into the SAME folder is a no-op (never copies or duplicates!)
                      if (!existingAsset || assetBelongsToFolder(existingAsset, folder)) {
                        return;
                      }
                      void moveMediaAssetToFolder(draggedAssetId, folder.id);
                      pushToast(`Moved media to "${folder.name}"`, 'success', 2000);
                      return;
                    }
                    // Ignore any other internal app drags dropped onto a folder tab
                    if (internalDragActiveRef.current || isInternalAppDrag(e.dataTransfer)) {
                      internalDragActiveRef.current = false;
                      return;
                    }
                    if (e.dataTransfer.files.length > 0) {
                      setActiveFolderId(folder.id);
                      void handleFiles(e.dataTransfer.files, folder);
                    }
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2 py-0.5 font-medium transition ${
                    isDropHover
                      ? `bg-zinc-800 ${style.activeText} ring-1 ${style.ring}`
                      : isActive
                        ? `bg-zinc-800 ${style.activeText}`
                        : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  title={`${folder.name} (${folder.role === 'foreground-video' ? 'Foreground Videos with Audio' : 'Backgrounds & Graphics'}) • Double-click to rename or drag media here`}
                >
                  {folder.role === 'foreground-video' ? (
                    <Film className="h-3 w-3 shrink-0" />
                  ) : (
                    <Folder className="h-3 w-3 shrink-0" />
                  )}
                  <span>{folder.name}</span>
                  <span className="text-[10px] opacity-65">({itemCount})</span>
                </button>
              );
            })}

            {/* Add Custom Folder Button / Inline Form */}
            {creatingFolder ? (
              <div className="flex items-center gap-1 px-1">
                <input
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleCreateFolderSubmit();
                    if (e.key === 'Escape') {
                      setCreatingFolder(false);
                      setNewFolderName('');
                    }
                  }}
                  placeholder="Folder name..."
                  className="w-28 rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 text-[11px] text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500"
                  autoFocus
                />
                <select
                  aria-label="New folder type"
                  value={newFolderRole}
                  onChange={(e) => setNewFolderRole(e.target.value as MediaFolderRole)}
                  className="rounded border border-zinc-700 bg-zinc-950 px-1 py-0.5 text-[10px] text-zinc-300 outline-none"
                >
                  <option value="background">Graphics / BG</option>
                  <option value="foreground-video">Video (Audio)</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleCreateFolderSubmit()}
                  className="rounded bg-amber-500 p-0.5 text-zinc-950 hover:bg-amber-400"
                  title="Create folder"
                >
                  <Check className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingFolder(false);
                    setNewFolderName('');
                  }}
                  className="rounded p-0.5 text-zinc-400 hover:text-zinc-100"
                  title="Cancel"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCreatingFolder(true);
                  setNewFolderName('');
                  setNewFolderRole('background');
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-zinc-400 transition hover:bg-zinc-800 hover:text-amber-300"
                title="Add a custom Media Bin folder (e.g. Easter Graphics, Kids Ministry, Youth BGs)"
              >
                <FolderPlus className="h-3 w-3" />
                <span>Folder</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Actions: Rename Active Folder, Delete Active Folder, Upload into Active Folder */}
        <div className="flex shrink-0 items-center gap-1.5">
          {activeFolder && renamingFolderId !== activeFolder.id && (
            <>
              <button
                type="button"
                onClick={() => {
                  setRenamingFolderId(activeFolder.id);
                  setRenameDraft(activeFolder.name);
                }}
                className="rounded-md border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
                title={`Rename "${activeFolder.name}"`}
              >
                <Pencil className="h-3 w-3" />
              </button>
              {mediaFolders.length > 1 && (
                <button
                  type="button"
                  onClick={() => void handleDeleteActiveFolder()}
                  className="rounded-md border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:border-rose-500/40 hover:text-rose-400"
                  title={`Delete "${activeFolder.name}"`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </>
          )}

          <button
            type="button"
            disabled={uploading || !activeFolder}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-amber-500 hover:text-zinc-950 disabled:opacity-50"
          >
            <Upload className="h-3 w-3" />
            {uploading
              ? 'Importing...'
              : activeFolder?.role === 'foreground-video'
                ? 'Add Videos'
                : 'Add Media'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={
              activeFolder?.role === 'foreground-video'
                ? 'video/mp4,video/webm,video/quicktime'
                : 'video/mp4,video/webm,image/png,image/jpeg,image/webp,image/gif'
            }
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Media Thumbnails Strip */}
      {!collapsed && activeFolder && (
        <div
          style={{ height: stripHeight }}
          className="flex items-center gap-2.5 overflow-x-auto px-3 py-2.5"
        >
          {/* Built-in Animated Gradient Presets inside folders with includePresets (e.g., Lyric Backgrounds) */}
          {activeFolder.includePresets &&
            PRESET_BACKGROUNDS.map((preset) => {
              const isLive = activeBgKey === `preset:${preset.id}`;
              return (
                <button
                  key={preset.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    internalDragActiveRef.current = true;
                    setDragJson(e.dataTransfer, DND_MIME.BACKGROUND, {
                      backgroundId: preset.id,
                      label: preset.name,
                    });
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onDragEnd={() => {
                    internalDragActiveRef.current = false;
                  }}
                  onClick={() => triggerBackground(preset.id, mediaAssets)}
                  className={`group relative flex h-24 w-40 shrink-0 cursor-grab flex-col justify-end overflow-hidden rounded-lg border text-left transition active:cursor-grabbing ${
                    isLive
                      ? 'border-amber-400 ring-2 ring-amber-400/50'
                      : 'border-zinc-800 hover:border-zinc-600'
                  }`}
                  style={{ background: preset.cssGradient }}
                  title={`Click to send live or drag onto any Song / Notice slide to assign "${preset.name}"`}
                >
                  <div className="bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2 py-1.5">
                    <div className="truncate text-[11px] font-medium text-white">
                      {preset.name}
                    </div>
                    <div className="text-[9px] uppercase tracking-wide text-zinc-300/80">
                      {preset.animated ? 'Motion Gradient' : 'Static'}
                    </div>
                  </div>
                </button>
              );
            })}

          {/* Empty state when folder has no user items (and no presets) */}
          {!activeFolder.includePresets && activeAssets.length === 0 && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-zinc-800 text-xs text-zinc-500 transition hover:border-amber-500/50 hover:text-zinc-300"
            >
              {activeFolder.role === 'foreground-video' ? (
                <Film className="h-5 w-5 text-zinc-600" />
              ) : (
                <ImageIcon className="h-5 w-5 text-zinc-600" />
              )}
              <span>
                Drop files into <strong>{activeFolder.name}</strong> or click to import (
                {activeFolder.role === 'foreground-video'
                  ? 'MP4 / WebM videos with audio'
                  : 'PNG / JPG / WebP graphics or looping MP4 / WebM backgrounds'}
                )
              </span>
            </button>
          )}

          {/* User Media Cards */}
          {activeAssets.map((asset) => {
            const isForeground = activeFolder.role === 'foreground-video';
            const isLive = isForeground
              ? activeFgId === asset.id
              : activeBgKey === `media:${asset.id}`;
            const isVideo =
              asset.mimeType.startsWith('video/') ||
              asset.category === 'background-video' ||
              asset.category === 'foreground-video';

            return (
              <div
                key={asset.id}
                draggable
                onDragStart={(e) => {
                  internalDragActiveRef.current = true;
                  e.dataTransfer.setData(DND_MIME.MEDIA_ID, asset.id);
                  if (isForeground) {
                    setDragJson(e.dataTransfer, DND_MIME.LIBRARY_ITEM, {
                      type: 'video',
                      refId: asset.id,
                      label: asset.name,
                    });
                  } else {
                    setDragJson(e.dataTransfer, DND_MIME.BACKGROUND, {
                      backgroundId: asset.id,
                      label: asset.name,
                    });
                  }
                  e.dataTransfer.effectAllowed = 'copyMove';
                }}
                onDragEnd={() => {
                  internalDragActiveRef.current = false;
                }}
                onClick={() => {
                  if (isForeground) {
                    triggerForegroundVideo(asset, 'clear-to-black');
                  } else {
                    triggerBackground(asset.id, mediaAssets);
                  }
                }}
                className={`group relative flex h-24 w-42 shrink-0 cursor-pointer flex-col justify-end overflow-hidden rounded-lg border bg-zinc-900 transition ${
                  isLive
                    ? 'border-amber-400 ring-2 ring-amber-400/60'
                    : 'border-zinc-800 hover:border-zinc-600'
                }`}
              >
                {asset.thumbnailDataUrl ? (
                  <img
                    src={asset.thumbnailDataUrl}
                    alt={asset.name}
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-zinc-600">
                    {isVideo ? <Film className="h-6 w-6" /> : <ImageIcon className="h-6 w-6" />}
                  </div>
                )}

                {/* Card Hover Action Buttons (Add to Playlist, Move Folder, Delete) */}
                <div className="absolute top-1 right-1 z-20 flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                  {isForeground && activePlaylistId && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void addItemToPlaylist(activePlaylistId, 'video', asset.id);
                        pushToast(`Added "${asset.name}" to service playlist`, 'success', 2200);
                      }}
                      className="rounded bg-black/75 p-1 text-amber-300 hover:bg-amber-500 hover:text-zinc-950"
                      title="Add to active Service Playlist"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  )}

                  {mediaFolders.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMovingAssetId((cur) => (cur === asset.id ? null : asset.id));
                      }}
                      className="rounded bg-black/75 p-1 text-zinc-300 hover:bg-sky-500 hover:text-zinc-950"
                      title="Move to another folder"
                    >
                      <FolderInput className="h-3 w-3" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm(`Delete media "${asset.name}"?`)) {
                        void deleteMediaAsset(asset.id);
                      }
                    }}
                    className="rounded bg-black/75 p-1 text-zinc-300 hover:bg-rose-600 hover:text-white"
                    title="Delete media"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                {/* Inline Move-To-Folder Selector Overlay */}
                {movingAssetId === asset.id && (
                  <div
                    className="absolute inset-0 z-30 flex flex-col justify-between bg-zinc-950/95 p-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                      <span>Move to folder</span>
                      <button
                        type="button"
                        onClick={() => setMovingAssetId(null)}
                        className="text-zinc-500 hover:text-zinc-200"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="flex flex-1 flex-col gap-0.5 overflow-y-auto pt-1">
                      {mediaFolders
                        .filter((f) => f.id !== activeFolder.id)
                        .map((target) => (
                          <button
                            key={target.id}
                            type="button"
                            onClick={() => {
                              void moveMediaAssetToFolder(asset.id, target.id);
                              setMovingAssetId(null);
                              pushToast(`Moved "${asset.name}" to "${target.name}"`, 'success', 2000);
                            }}
                            className="truncate rounded px-1.5 py-0.5 text-left text-[10px] text-zinc-200 hover:bg-zinc-800 hover:text-amber-300"
                          >
                            → {target.name}
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                <div className="relative z-10 bg-gradient-to-t from-black/95 via-black/50 to-transparent px-2 py-1.5">
                  <div className="flex items-center gap-1 text-[11px] font-medium text-white">
                    {isForeground && (
                      <Play className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                    )}
                    <span className="truncate">{asset.name}</span>
                  </div>
                  <div className="text-[9px] text-zinc-300">
                    {isForeground
                      ? `${formatDuration(asset.durationSeconds)} • Play w/ Audio`
                      : isVideo
                        ? `Loop Video • ${formatDuration(asset.durationSeconds)}`
                        : 'Graphic / Backdrop'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
