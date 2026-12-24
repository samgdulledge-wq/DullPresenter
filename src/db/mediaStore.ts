import type { MediaAsset, MediaCategory } from '../types/models';
import { blobToArrayBuffer, computeContentHash, createId } from '../utils/hash';
import { db } from './database';

const OPFS_DIR_NAME = 'dullpresenter-media';
const objectUrlCache = new Map<string, string>();
const pendingUrlLoads = new Map<string, Promise<string | null>>();

let opfsSupportedCache: boolean | null = null;

async function getOpfsMediaDir(): Promise<FileSystemDirectoryHandle | null> {
  if (opfsSupportedCache === false) return null;
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
    opfsSupportedCache = false;
    return null;
  }
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(OPFS_DIR_NAME, { create: true });
    // Verify createWritable exists on FileSystemFileHandle (Safari main thread lacks it)
    const testHandle = await dir.getFileHandle('__probe__', { create: true });
    const canWrite = typeof testHandle.createWritable === 'function';
    try {
      await dir.removeEntry('__probe__');
    } catch {
      // Ignore cleanup failures
    }
    if (!canWrite) {
      opfsSupportedCache = false;
      return null;
    }
    opfsSupportedCache = true;
    return dir;
  } catch {
    opfsSupportedCache = false;
    return null;
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore
  }
  return false;
}

export async function getStorageQuota(): Promise<{
  usage: number;
  quota: number;
  persisted: boolean;
  backend: 'OPFS' | 'IndexedDB';
}> {
  let usage = 0;
  let quota = 0;
  let persisted = false;
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      usage = est.usage ?? 0;
      quota = est.quota ?? 0;
    }
    if (navigator.storage?.persisted) {
      persisted = await navigator.storage.persisted();
    }
  } catch {
    // Ignore
  }
  const dir = await getOpfsMediaDir();
  return {
    usage,
    quota,
    persisted,
    backend: dir ? 'OPFS' : 'IndexedDB',
  };
}

export async function writeMediaBinary(mediaId: string, blob: Blob): Promise<void> {
  const dir = await getOpfsMediaDir();
  if (dir) {
    try {
      const fileHandle = await dir.getFileHandle(mediaId, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch {
      // Fall back to IndexedDB if OPFS write fails
    }
  }
  const buffer = await blobToArrayBuffer(blob);
  await db.mediaBlobs.put({ id: mediaId, buffer, mimeType: blob.type || 'application/octet-stream' });
}

export async function readMediaBinary(mediaId: string): Promise<Blob | null> {
  const dir = await getOpfsMediaDir();
  if (dir) {
    try {
      const fileHandle = await dir.getFileHandle(mediaId);
      return await fileHandle.getFile();
    } catch {
      // Might live in IndexedDB fallback
    }
  }
  const record = await db.mediaBlobs.get(mediaId);
  if (!record) return null;
  return new Blob([record.buffer], { type: record.mimeType || 'application/octet-stream' });
}

export async function deleteMediaBinary(mediaId: string): Promise<void> {
  revokeMediaUrl(mediaId);
  const dir = await getOpfsMediaDir();
  if (dir) {
    try {
      await dir.removeEntry(mediaId);
    } catch {
      // Not present in OPFS
    }
  }
  await db.mediaBlobs.delete(mediaId);
}

export function revokeMediaUrl(mediaId: string): void {
  const existing = objectUrlCache.get(mediaId);
  if (existing) {
    URL.revokeObjectURL(existing);
    objectUrlCache.delete(mediaId);
  }
}

export function getCachedMediaUrl(mediaId: string): string | null {
  return objectUrlCache.get(mediaId) ?? null;
}

/**
 * Resolves a mediaId from local OPFS / IndexedDB storage to a cached Object URL
 * usable by <img> and <video> elements across any same-origin window.
 */
export async function resolveMediaUrl(mediaId: string): Promise<string | null> {
  const cached = objectUrlCache.get(mediaId);
  if (cached) return cached;

  const inflight = pendingUrlLoads.get(mediaId);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const blob = await readMediaBinary(mediaId);
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      objectUrlCache.set(mediaId, url);
      return url;
    } finally {
      pendingUrlLoads.delete(mediaId);
    }
  })();

  pendingUrlLoads.set(mediaId, promise);
  return promise;
}

interface ExtractedMediaMeta {
  width?: number;
  height?: number;
  durationSeconds?: number;
  thumbnailDataUrl?: string;
}

async function extractImageMeta(blob: Blob): Promise<ExtractedMediaMeta> {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return {};
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const maxW = 360;
        const scale = Math.min(1, maxW / (img.naturalWidth || maxW));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, w, h);
        const thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve({
          width: img.naturalWidth,
          height: img.naturalHeight,
          thumbnailDataUrl,
        });
      } catch {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({});
    };
    img.src = url;
  });
}

async function extractVideoMeta(blob: Blob): Promise<ExtractedMediaMeta> {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return {};
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let settled = false;
    const finish = (meta: ExtractedMediaMeta) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      video.src = '';
      URL.revokeObjectURL(url);
      resolve(meta);
    };

    const timeoutId = setTimeout(() => {
      finish({
        width: video.videoWidth || undefined,
        height: video.videoHeight || undefined,
        durationSeconds: Number.isFinite(video.duration) ? video.duration : undefined,
      });
    }, 5000);

    video.onloadeddata = () => {
      const seekTo =
        Number.isFinite(video.duration) && video.duration > 1.5
          ? Math.min(1.5, video.duration * 0.15)
          : 0;
      if (seekTo > 0) {
        video.currentTime = seekTo;
      } else {
        captureFrame();
      }
    };

    const captureFrame = () => {
      try {
        const vw = video.videoWidth || 360;
        const vh = video.videoHeight || 202;
        const maxW = 360;
        const scale = Math.min(1, maxW / vw);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
        const thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.78);
        finish({
          width: video.videoWidth || undefined,
          height: video.videoHeight || undefined,
          durationSeconds: Number.isFinite(video.duration) ? video.duration : undefined,
          thumbnailDataUrl,
        });
      } catch {
        finish({
          width: video.videoWidth || undefined,
          height: video.videoHeight || undefined,
          durationSeconds: Number.isFinite(video.duration) ? video.duration : undefined,
        });
      }
    };

    video.onseeked = captureFrame;
    video.onerror = () => finish({});
    video.src = url;
  });
}

/**
 * Imports a user-selected File/Blob into local media storage with automatic
 * content-hash deduplication and thumbnail/metadata extraction.
 */
export async function importMediaFile(
  file: File | Blob,
  name: string,
  category: MediaCategory,
  options?: { idOverride?: string; skipDedupe?: boolean; folderId?: string },
): Promise<{ asset: MediaAsset; deduplicated: boolean }> {
  const contentHash = await computeContentHash(file);
  const defaultFolderId =
    category === 'presentation-asset'
      ? undefined
      : (options?.folderId ??
        (category === 'foreground-video'
          ? 'folder_foreground_videos'
          : category === 'graphic'
            ? 'folder_notice_graphics'
            : 'folder_lyric_backgrounds'));

  if (!options?.skipDedupe) {
    const existing = await db.mediaAssets
      .where('contentHash')
      .equals(contentHash)
      .first();
    if (existing && existing.category === category) {
      const binaryExists = await readMediaBinary(existing.id);
      if (binaryExists) {
        if (options?.folderId && existing.folderId !== options.folderId) {
          const moved: MediaAsset = { ...existing, folderId: options.folderId };
          await db.mediaAssets.put(moved);
          return { asset: moved, deduplicated: true };
        }
        return { asset: existing, deduplicated: true };
      }
    }
  }

  const mimeType = file.type || inferMimeFromName(name);
  const isVideo = mimeType.startsWith('video/');
  const isImage = mimeType.startsWith('image/');

  const meta = isVideo
    ? await extractVideoMeta(file)
    : isImage
      ? await extractImageMeta(file)
      : {};

  const id = options?.idOverride ?? createId('med');
  await writeMediaBinary(id, file);

  const asset: MediaAsset = {
    id,
    name: name.replace(/\.[^/.]+$/, '') || name,
    category,
    folderId: defaultFolderId,
    mimeType,
    fileSize: file.size,
    contentHash,
    width: meta.width,
    height: meta.height,
    durationSeconds: meta.durationSeconds,
    thumbnailDataUrl: meta.thumbnailDataUrl,
    createdAt: Date.now(),
  };

  await db.mediaAssets.put(asset);
  return { asset, deduplicated: false };
}

export function inferMimeFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

export function extensionFromMime(mimeType: string): string {
  switch (mimeType) {
    case 'video/mp4':
      return 'mp4';
    case 'video/webm':
      return 'webm';
    case 'video/quicktime':
      return 'mov';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    case 'image/svg+xml':
      return 'svg';
    case 'image/jpeg':
      return 'jpg';
    default:
      return 'bin';
  }
}
