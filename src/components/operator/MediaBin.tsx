import {
  ChevronDown,
  ChevronUp,
  Film,
  Image as ImageIcon,
  Layers,
  Play,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useLiveStore } from '../../store/useLiveStore';
import { useToastStore } from '../../store/useToastStore';
import { formatDuration } from '../../utils/hash';
import { PRESET_BACKGROUNDS } from '../../utils/seedData';

export function MediaBin() {
  const mediaAssets = useLibraryStore((s) => s.mediaAssets);
  const activePlaylistId = useLibraryStore((s) => s.activePlaylistId);
  const uploadMediaFiles = useLibraryStore((s) => s.uploadMediaFiles);
  const deleteMediaAsset = useLibraryStore((s) => s.deleteMediaAsset);
  const addItemToPlaylist = useLibraryStore((s) => s.addItemToPlaylist);

  const activeBgKey = useLiveStore((s) => s.live.background?.key);
  const activeFgId = useLiveStore((s) => s.live.foregroundVideo?.mediaId);
  const triggerBackground = useLiveStore((s) => s.triggerBackground);
  const triggerForegroundVideo = useLiveStore((s) => s.triggerForegroundVideo);

  const pushToast = useToastStore((s) => s.push);

  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState<'backgrounds' | 'foreground-videos'>('backgrounds');
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const backgroundMedia = mediaAssets.filter(
    (m) => m.category === 'background-video' || m.category === 'background-image',
  );
  const foregroundVideos = mediaAssets.filter((m) => m.category === 'foreground-video');

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploading(true);
    try {
      const targetCategory = tab === 'backgrounds' ? 'background-video' : 'foreground-video';
      const uploaded = await uploadMediaFiles(files, targetCategory);
      pushToast(
        `Imported ${uploaded.length} ${
          tab === 'backgrounds' ? 'background' : 'foreground video'
        } file${uploaded.length === 1 ? '' : 's'} into offline storage`,
        'success',
      );
    } catch (err) {
      pushToast(`Media import error: ${(err as Error).message}`, 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <section
      className={`shrink-0 border-t border-zinc-800 bg-zinc-950 transition-all select-none ${
        dragOver ? 'ring-2 ring-inset ring-amber-400' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files.length > 0) {
          void handleFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Header Bar */}
      <div className="flex h-9 items-center justify-between border-b border-zinc-900 px-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-300 hover:text-zinc-100"
          >
            {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>Media Bin</span>
          </button>

          <div className="flex items-center rounded-md bg-zinc-900 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setTab('backgrounds');
                setCollapsed(false);
              }}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition ${
                tab === 'backgrounds'
                  ? 'bg-zinc-800 text-amber-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Layers className="h-3 w-3" />
              Backgrounds ({PRESET_BACKGROUNDS.length + backgroundMedia.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('foreground-videos');
                setCollapsed(false);
              }}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition ${
                tab === 'foreground-videos'
                  ? 'bg-zinc-800 text-amber-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Film className="h-3 w-3" />
              Foreground Videos ({foregroundVideos.length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden text-[10px] text-zinc-500 2xl:inline">
            {tab === 'backgrounds'
              ? 'Muted looping MP4/WebM or JPG/PNG • Click to change live background'
              : 'Videos with audio • Click to play fullscreen'}
          </span>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-amber-500 hover:text-zinc-950 disabled:opacity-50"
          >
            <Upload className="h-3 w-3" />
            {uploading ? 'Importing...' : tab === 'backgrounds' ? 'Add Backgrounds' : 'Add Videos'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={
              tab === 'backgrounds'
                ? 'video/mp4,video/webm,image/png,image/jpeg,image/webp'
                : 'video/mp4,video/webm,video/quicktime'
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
      {!collapsed && (
        <div className="flex h-32 items-center gap-2.5 overflow-x-auto px-3 py-2.5">
          {tab === 'backgrounds' ? (
            <>
              {PRESET_BACKGROUNDS.map((preset) => {
                const isLive = activeBgKey === `preset:${preset.id}`;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => triggerBackground(preset.id, mediaAssets)}
                    className={`group relative flex h-24 w-40 shrink-0 flex-col justify-end overflow-hidden rounded-lg border text-left transition ${
                      isLive
                        ? 'border-amber-400 ring-2 ring-amber-400/50'
                        : 'border-zinc-800 hover:border-zinc-600'
                    }`}
                    style={{ background: preset.cssGradient }}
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

              {backgroundMedia.map((asset) => {
                const isLive = activeBgKey === `media:${asset.id}`;
                const isVideo = asset.category === 'background-video';
                return (
                  <div
                    key={asset.id}
                    onClick={() => triggerBackground(asset.id, mediaAssets)}
                    className={`group relative flex h-24 w-40 shrink-0 cursor-pointer flex-col justify-end overflow-hidden rounded-lg border bg-zinc-900 transition ${
                      isLive
                        ? 'border-amber-400 ring-2 ring-amber-400/50'
                        : 'border-zinc-800 hover:border-zinc-600'
                    }`}
                  >
                    {asset.thumbnailDataUrl ? (
                      <img
                        src={asset.thumbnailDataUrl}
                        alt={asset.name}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-zinc-600">
                        {isVideo ? <Film className="h-6 w-6" /> : <ImageIcon className="h-6 w-6" />}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(`Delete media "${asset.name}"?`)) {
                          void deleteMediaAsset(asset.id);
                        }
                      }}
                      className="absolute top-1 right-1 rounded bg-black/70 p-1 text-zinc-300 opacity-0 transition hover:bg-rose-600 hover:text-white group-hover:opacity-100"
                      title="Delete background"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                    <div className="relative z-10 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-2 py-1.5">
                      <div className="truncate text-[11px] font-medium text-white">{asset.name}</div>
                      <div className="text-[9px] text-zinc-300">
                        {isVideo ? `Loop Video • ${formatDuration(asset.durationSeconds)}` : 'Image'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          ) : foregroundVideos.length === 0 ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-zinc-800 text-xs text-zinc-500 transition hover:border-amber-500/50 hover:text-zinc-300"
            >
              <Film className="h-5 w-5 text-zinc-600" />
              <span>Drop MP4 / WebM announcement or sermon videos here, or click to import</span>
            </button>
          ) : (
            foregroundVideos.map((asset) => {
              const isLive = activeFgId === asset.id;
              return (
                <div
                  key={asset.id}
                  onClick={() => triggerForegroundVideo(asset, 'clear-to-black')}
                  className={`group relative flex h-24 w-44 shrink-0 cursor-pointer flex-col justify-end overflow-hidden rounded-lg border bg-zinc-900 transition ${
                    isLive
                      ? 'border-amber-400 ring-2 ring-amber-400/60'
                      : 'border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  {asset.thumbnailDataUrl ? (
                    <img
                      src={asset.thumbnailDataUrl}
                      alt={asset.name}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-zinc-600">
                      <Film className="h-6 w-6" />
                    </div>
                  )}
                  <div className="absolute top-1 right-1 flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                    {activePlaylistId && (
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
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(`Delete video "${asset.name}"?`)) {
                          void deleteMediaAsset(asset.id);
                        }
                      }}
                      className="rounded bg-black/75 p-1 text-zinc-300 hover:bg-rose-600 hover:text-white"
                      title="Delete video"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="relative z-10 bg-gradient-to-t from-black/95 via-black/50 to-transparent px-2 py-1.5">
                    <div className="flex items-center gap-1 text-[11px] font-medium text-white">
                      <Play className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                      <span className="truncate">{asset.name}</span>
                    </div>
                    <div className="text-[9px] text-zinc-300">
                      {formatDuration(asset.durationSeconds)} • Click to play live
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
