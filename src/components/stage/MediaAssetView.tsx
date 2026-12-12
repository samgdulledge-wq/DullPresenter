import { useEffect, useState } from 'react';
import { getCachedMediaUrl, resolveMediaUrl } from '../../db/mediaStore';
import { syncBus } from '../../sync/broadcastSync';

export function useMediaUrl(mediaId: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() =>
    mediaId ? getCachedMediaUrl(mediaId) : null,
  );
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const unsub = syncBus.subscribe((msg) => {
      if (msg.type === 'MEDIA_UPDATED') {
        setReloadTick((t) => t + 1);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!mediaId) {
      setUrl(null);
      return;
    }
    let cancelled = false;
    const cached = getCachedMediaUrl(mediaId);
    if (cached) {
      setUrl(cached);
    }
    void resolveMediaUrl(mediaId).then((resolved) => {
      if (!cancelled) {
        setUrl(resolved);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mediaId, reloadTick]);

  return url;
}

interface MediaBackgroundProps {
  mediaId: string;
  isVideo: boolean;
  staticPreview?: boolean;
}

export function MediaBackground({ mediaId, isVideo, staticPreview = false }: MediaBackgroundProps) {
  const url = useMediaUrl(mediaId);
  if (!url) {
    return <div className="h-full w-full bg-zinc-950" />;
  }

  if (isVideo) {
    return (
      <video
        key={url}
        src={url}
        autoPlay={!staticPreview}
        loop
        muted
        playsInline
        preload="auto"
        className="h-full w-full object-cover"
      />
    );
  }

  return (
    <img
      src={url}
      alt=""
      draggable={false}
      className="h-full w-full object-cover select-none"
    />
  );
}
