import type { PlaylistItemType } from '../types/models';

export const DND_MIME = {
  LIBRARY_ITEM: 'application/x-dp-library-item',
  PLAYLIST_INDEX: 'application/x-dp-playlist-index',
  BACKGROUND: 'application/x-dp-background',
  MEDIA_ID: 'text/dp-media-id',
  NOTICE_SLIDE: 'application/x-dp-notice-slide',
  PRES_SLIDE: 'application/x-dp-pres-slide',
  ARRANGEMENT_CHIP: 'application/x-dp-arrangement-chip',
  ARRANGEMENT_SECTION: 'application/x-dp-arrangement-section',
} as const;

export interface DragLibraryItemPayload {
  type: PlaylistItemType;
  refId: string;
  label: string;
}

export interface DragPlaylistIndexPayload {
  playlistId: string;
  fromIndex: number;
}

export interface DragBackgroundPayload {
  backgroundId: string;
  label: string;
}

export interface DragSlideReorderPayload {
  deckId: string;
  fromIndex: number;
}

export function setDragJson<T>(dt: DataTransfer, mime: string, payload: T): void {
  try {
    dt.setData(mime, JSON.stringify(payload));
  } catch {
    // Ignore restricted drag targets
  }
}

export function getDragJson<T>(dt: DataTransfer, mime: string): T | null {
  try {
    const raw = dt.getData(mime);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function hasDragType(dt: DataTransfer, mime: string): boolean {
  return Array.from(dt.types || []).includes(mime);
}

const INTERNAL_MIME_LIST: string[] = Object.values(DND_MIME);

/**
 * Returns true when a drag-and-drop operation originated from inside DullPresenter
 * (Media Bin card, Library item, Service Order row, Slide card, Reflow chip, etc.),
 * so OS file-import drop handlers never accidentally duplicate internal thumbnails.
 */
export function isInternalAppDrag(dt: DataTransfer | null | undefined): boolean {
  if (!dt) return false;
  const types = Array.from(dt.types || []);
  return INTERNAL_MIME_LIST.some((mime) => types.includes(mime));
}
