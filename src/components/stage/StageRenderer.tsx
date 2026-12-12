import { useEffect, useRef, useState } from 'react';
import { syncBus } from '../../sync/broadcastSync';
import type {
  ActiveBackgroundState,
  ActiveForegroundVideoState,
  LiveOutputState,
  VideoTelemetry,
} from '../../types/models';
import { MediaBackground, useMediaUrl } from './MediaAssetView';
import { SlideContentView } from './SlideContent';

export const VIRTUAL_WIDTH = 1920;
export const VIRTUAL_HEIGHT = 1080;

interface DoubleBufferState<T> {
  active: 'a' | 'b';
  slotA: T | null;
  slotB: T | null;
}

function useDoubleBufferedCrossfade<T extends { key: string }>(
  incoming: T | null,
  transitionMs: number,
): DoubleBufferState<T> {
  const [buf, setBuf] = useState<DoubleBufferState<T>>({
    active: 'a',
    slotA: incoming,
    slotB: null,
  });

  const activeKeyRef = useRef<string | null>(incoming?.key ?? null);

  useEffect(() => {
    const nextKey = incoming?.key ?? null;
    if (nextKey === activeKeyRef.current) {
      // Update payload in place if key is unchanged (e.g. minor metadata tweak)
      setBuf((prev) =>
        prev.active === 'a'
          ? { ...prev, slotA: incoming }
          : { ...prev, slotB: incoming },
      );
      return;
    }

    activeKeyRef.current = nextKey;

    setBuf((prev) => {
      if (prev.active === 'a') {
        return { active: 'b', slotA: prev.slotA, slotB: incoming };
      }
      return { active: 'a', slotA: incoming, slotB: prev.slotB };
    });

    const cleanupMs = Math.max(80, transitionMs + 90);
    const timer = window.setTimeout(() => {
      setBuf((prev) =>
        prev.active === 'a'
          ? { ...prev, slotB: null }
          : { ...prev, slotA: null },
      );
    }, cleanupMs);

    return () => window.clearTimeout(timer);
  }, [incoming, transitionMs]);

  return buf;
}

function BackgroundSlotView({
  bg,
  staticPreview,
}: {
  bg: ActiveBackgroundState;
  staticPreview: boolean;
}) {
  if (bg.type === 'preset') {
    return (
      <div
        className={`h-full w-full ${bg.animated && !staticPreview ? 'animate-gradient-slow' : ''}`}
        style={{ background: bg.cssGradient ?? '#09090b' }}
      />
    );
  }
  if (!bg.mediaId) return null;
  return (
    <MediaBackground
      mediaId={bg.mediaId}
      isVideo={bg.type === 'video'}
      staticPreview={staticPreview}
    />
  );
}

interface ForegroundVideoLayerProps {
  fg: ActiveForegroundVideoState;
  authoritative: boolean;
  muted: boolean;
  transitionMs: number;
  onAudioUnlockChange?: (unlocked: boolean) => void;
  onTelemetry?: (telemetry: VideoTelemetry) => void;
  onEnded?: (mediaId: string, endAction: ActiveForegroundVideoState['endAction']) => void;
}

function ForegroundVideoLayer({
  fg,
  authoritative,
  muted,
  transitionMs,
  onAudioUnlockChange,
  onTelemetry,
  onEnded,
}: ForegroundVideoLayerProps) {
  const url = useMediaUrl(fg.mediaId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // Restart when revision increments
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !url) return;
    vid.currentTime = 0;
    if (fg.playing) {
      vid
        .play()
        .then(() => onAudioUnlockChange?.(!vid.muted))
        .catch(() => {
          // Autoplay with audio was blocked; fall back to muted play so picture is never frozen
          vid.muted = true;
          onAudioUnlockChange?.(false);
          void vid.play().catch(() => {});
        });
    }
  }, [fg.revision, url]);

  // Sync play/pause & volume props
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !url) return;
    vid.volume = fg.volume;
    vid.muted = muted || fg.muted;

    if (fg.playing) {
      vid
        .play()
        .then(() => {
          if (!muted && !fg.muted) onAudioUnlockChange?.(true);
        })
        .catch(() => {
          vid.muted = true;
          onAudioUnlockChange?.(false);
          void vid.play().catch(() => {});
        });
    } else {
      vid.pause();
    }
  }, [fg.playing, fg.volume, fg.muted, muted, url]);

  // Listen for direct BroadcastChannel VIDEO_COMMANDs (seek, play, pause, restart)
  useEffect(() => {
    const unsub = syncBus.subscribe((msg) => {
      const vid = videoRef.current;
      if (!vid) return;

      if (msg.type === 'VIDEO_COMMAND') {
        if (msg.command === 'seek' && typeof msg.value === 'number') {
          vid.currentTime = Math.max(0, Math.min(vid.duration || msg.value, msg.value));
        } else if (msg.command === 'restart') {
          vid.currentTime = 0;
          void vid.play().catch(() => {});
        } else if (msg.command === 'play') {
          void vid.play().catch(() => {});
        } else if (msg.command === 'pause') {
          vid.pause();
        } else if (msg.command === 'volume' && typeof msg.value === 'number') {
          vid.volume = Math.min(1, Math.max(0, msg.value));
          if (!muted) vid.muted = msg.value === 0;
        }
      } else if (!authoritative && msg.type === 'VIDEO_TELEMETRY') {
        // Keep muted operator preview gently synced to authoritative Audience video
        if (msg.telemetry.mediaId === fg.mediaId) {
          const drift = Math.abs(vid.currentTime - msg.telemetry.currentTime);
          if (drift > 0.65 && Number.isFinite(msg.telemetry.currentTime)) {
            vid.currentTime = msg.telemetry.currentTime;
          }
        }
      }
    });
    return unsub;
  }, [authoritative, fg.mediaId, muted]);

  // Authoritative telemetry emitter (every 250ms)
  useEffect(() => {
    if (!authoritative) return;
    const emit = () => {
      const vid = videoRef.current;
      if (!vid) return;
      const telemetry: VideoTelemetry = {
        mediaId: fg.mediaId,
        currentTime: Number.isFinite(vid.currentTime) ? vid.currentTime : 0,
        duration: Number.isFinite(vid.duration) ? vid.duration : 0,
        paused: vid.paused,
        ended: vid.ended,
        audioUnlocked: !vid.muted,
        updatedAt: Date.now(),
      };
      onTelemetry?.(telemetry);
    };

    const interval = window.setInterval(emit, 250);
    return () => window.clearInterval(interval);
  }, [authoritative, fg.mediaId, onTelemetry]);

  if (!url) {
    return <div className="absolute inset-0 bg-black" />;
  }

  return (
    <div
      className="absolute inset-0 z-30 bg-black"
      style={{
        opacity: visible ? 1 : 0,
        transition: `opacity ${transitionMs}ms ease-in-out`,
      }}
    >
      <video
        ref={videoRef}
        src={url}
        playsInline
        preload="auto"
        loop={fg.endAction === 'loop'}
        muted={muted || fg.muted}
        onEnded={() => {
          if (authoritative && fg.endAction !== 'loop') {
            onEnded?.(fg.mediaId, fg.endAction);
          }
        }}
        className="h-full w-full object-contain bg-black"
      />
    </div>
  );
}

export interface StageRendererProps {
  live: LiveOutputState;
  role: 'audience' | 'preview';
  /** True when this renderer owns audio playback and emits video telemetry */
  authoritativeVideo?: boolean;
  /** Keep preview muted when Audience window is live to avoid echo */
  muteVideo?: boolean;
  /** Render transparent canvas instead of black base (for NDI BGRA alpha key/fill) */
  transparentBase?: boolean;
  staticPreview?: boolean;
  onAudioUnlockChange?: (unlocked: boolean) => void;
  onVideoTelemetry?: (telemetry: VideoTelemetry) => void;
  onVideoEnded?: (mediaId: string, endAction: ActiveForegroundVideoState['endAction']) => void;
}

export function StageRenderer({
  live,
  role,
  authoritativeVideo = false,
  muteVideo = true,
  transparentBase = false,
  staticPreview = false,
  onAudioUnlockChange,
  onVideoTelemetry,
  onVideoEnded,
}: StageRendererProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.25);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setScale(Math.min(rect.width / VIRTUAL_WIDTH, rect.height / VIRTUAL_HEIGHT));
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const transitionMs = staticPreview ? 0 : live.transitionMs;
  const bgBuf = useDoubleBufferedCrossfade(live.background, transitionMs);
  const slideBuf = useDoubleBufferedCrossfade(live.slide, transitionMs);

  return (
    <div
      ref={containerRef}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden select-none ${
        transparentBase ? 'bg-transparent' : 'bg-black'
      }`}
      data-stage-role={role}
    >
      <div
        className={`relative shrink-0 overflow-hidden ${transparentBase ? 'bg-transparent' : 'bg-black'}`}
        style={{
          width: `${VIRTUAL_WIDTH}px`,
          height: `${VIRTUAL_HEIGHT}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        {/* Layer 1: Double-Buffered Background Layer */}
        <div className="absolute inset-0 z-10 overflow-hidden">
          {bgBuf.slotA && (
            <div
              className="absolute inset-0"
              style={{
                opacity: bgBuf.active === 'a' ? 1 : 0,
                zIndex: bgBuf.active === 'a' ? 2 : 1,
                transition: `opacity ${transitionMs}ms ease-in-out`,
              }}
            >
              <BackgroundSlotView bg={bgBuf.slotA} staticPreview={staticPreview} />
            </div>
          )}
          {bgBuf.slotB && (
            <div
              className="absolute inset-0"
              style={{
                opacity: bgBuf.active === 'b' ? 1 : 0,
                zIndex: bgBuf.active === 'b' ? 2 : 1,
                transition: `opacity ${transitionMs}ms ease-in-out`,
              }}
            >
              <BackgroundSlotView bg={bgBuf.slotB} staticPreview={staticPreview} />
            </div>
          )}
        </div>

        {/* Layer 2: Double-Buffered Slide / Lyrics / Notice Layer */}
        <div className="absolute inset-0 z-20 overflow-hidden">
          {slideBuf.slotA && (
            <div
              className="absolute inset-0"
              style={{
                opacity: slideBuf.active === 'a' ? 1 : 0,
                zIndex: slideBuf.active === 'a' ? 2 : 1,
                transition: `opacity ${transitionMs}ms ease-in-out`,
              }}
            >
              <SlideContentView slide={slideBuf.slotA} />
            </div>
          )}
          {slideBuf.slotB && (
            <div
              className="absolute inset-0"
              style={{
                opacity: slideBuf.active === 'b' ? 1 : 0,
                zIndex: slideBuf.active === 'b' ? 2 : 1,
                transition: `opacity ${transitionMs}ms ease-in-out`,
              }}
            >
              <SlideContentView slide={slideBuf.slotB} />
            </div>
          )}
        </div>

        {/* Layer 3: Foreground Video Layer */}
        {live.foregroundVideo && (
          <ForegroundVideoLayer
            key={live.foregroundVideo.mediaId}
            fg={live.foregroundVideo}
            authoritative={authoritativeVideo}
            muted={muteVideo}
            transitionMs={transitionMs}
            onAudioUnlockChange={onAudioUnlockChange}
            onTelemetry={onVideoTelemetry}
            onEnded={onVideoEnded}
          />
        )}
      </div>
    </div>
  );
}
