export function createId(prefix = ''): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}_${raw}` : raw;
}

export async function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Computes a fast, deterministic content hash for media deduplication.
 * For large video files (>8MB), hashes size + head/middle/tail chunks (1MB each)
 * so hashing a 500MB video takes ~15ms instead of stalling the browser.
 */
export async function computeContentHash(blob: Blob): Promise<string> {
  const CHUNK_SIZE = 1024 * 1024; // 1MB
  let sampleBuffer: ArrayBuffer;

  if (blob.size <= CHUNK_SIZE * 4) {
    sampleBuffer = await blobToArrayBuffer(blob);
  } else {
    const head = await blobToArrayBuffer(blob.slice(0, CHUNK_SIZE));
    const midStart = Math.floor(blob.size / 2 - CHUNK_SIZE / 2);
    const mid = await blobToArrayBuffer(blob.slice(midStart, midStart + CHUNK_SIZE));
    const tail = await blobToArrayBuffer(blob.slice(blob.size - CHUNK_SIZE));

    const combined = new Uint8Array(8 + head.byteLength + mid.byteLength + tail.byteLength);
    const sizeView = new DataView(combined.buffer);
    sizeView.setFloat64(0, blob.size, false);
    combined.set(new Uint8Array(head), 8);
    combined.set(new Uint8Array(mid), 8 + head.byteLength);
    combined.set(new Uint8Array(tail), 8 + head.byteLength + mid.byteLength);
    sampleBuffer = combined.buffer;
  }

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', sampleBuffer);
    const bytes = new Uint8Array(digest);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Fallback FNV-1a 64-bit-like hash for non-secure test contexts
  const bytes = new Uint8Array(sampleBuffer);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 0x01000193);
    h2 = Math.imul(h2 ^ bytes[i], 0x85ebca6b);
  }
  return `${blob.size.toString(16)}-${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDuration(totalSeconds: number | undefined): string {
  if (totalSeconds == null || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '0:00';
  }
  const rounded = Math.floor(totalSeconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
