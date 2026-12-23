import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { syncBus } from '../../sync/broadcastSync';
import type {
  ActiveBackgroundState,
  ActiveForegroundVideoState,
  ActiveSlideState,
  LiveOutputState,
  SlideTransitionSpec,
  VideoTelemetry,
} from '../../types/models';
import { applyAudioSink } from '../../utils/audioRouting';
import { MediaBackground, useMediaUrl } from './MediaAssetView';
import { SlideContentView } from './SlideContent';

export const VIRTUAL_WIDTH = 1920;
export const VIRTUAL_HEIGHT = 1080;

interface DoubleBufferState<T> {
  active: 'a' | 'b';
  slotA: T | null;
  slotB: T | null;
  transitionRevision: number;
  transitionSpec: SlideTransitionSpec;
}

function resolveSlideTransition(
  incoming: ActiveSlideState | null,
  fallbackMs: number,
): SlideTransitionSpec {
  if (
    incoming &&
    (incoming.kind === 'presentation' || incoming.kind === 'notice') &&
    incoming.slide.transition
  ) {
    return incoming.slide.transition;
  }
  return { type: fallbackMs <= 0 ? 'cut' : 'fade', durationMs: fallbackMs };
}

function slideSlotTransitionStyle(
  isIncoming: boolean,
  spec: SlideTransitionSpec,
  inTransition: boolean,
): CSSProperties {
  const dur = Math.max(0, spec.durationMs);
  if (!inTransition || spec.type === 'cut' || dur === 0) {
    return {
      opacity: isIncoming ? 1 : 0,
      zIndex: isIncoming ? 2 : 1,
    };
  }

  const timing = 'cubic-bezier(0.25, 0.8, 0.25, 1)';
  const base: CSSProperties = {
    zIndex: isIncoming ? 2 : 1,
    animationDuration: `${dur}ms`,
    animationTimingFunction: timing,
    animationFillMode: 'both',
  };

  switch (spec.type) {
    case 'push-left':
      return {
        ...base,
        animationName: isIncoming ? 'dp-slide-push-left-in' : 'dp-slide-push-left-out',
      };
    case 'push-right':
      return {
        ...base,
        animationName: isIncoming ? 'dp-slide-push-right-in' : 'dp-slide-push-right-out',
      };
    case 'push-up':
      return {
        ...base,
        animationName: isIncoming ? 'dp-slide-push-up-in' : 'dp-slide-push-up-out',
      };
    case 'push-down':
      return {
        ...base,
        animationName: isIncoming ? 'dp-slide-push-down-in' : 'dp-slide-push-down-out',
      };
    case 'cover-left':
      return isIncoming
        ? { ...base, animationName: 'dp-slide-push-left-in' }
        : { zIndex: 1, opacity: 1 };
    case 'cover-right':
      return isIncoming
        ? { ...base, animationName: 'dp-slide-push-right-in' }
        : { zIndex: 1, opacity: 1 };
    case 'cover-up':
      return isIncoming
        ? { ...base, animationName: 'dp-slide-push-up-in' }
        : { zIndex: 1, opacity: 1 };
    case 'cover-down':
      return isIncoming
        ? { ...base, animationName: 'dp-slide-push-down-in' }
        : { zIndex: 1, opacity: 1 };
    case 'wipe-left':
      return isIncoming
        ? { ...base, animationName: 'dp-slide-wipe-left-in' }
        : { zIndex: 1, opacity: 1 };
    case 'wipe-right':
      return isIncoming
        ? { ...base, animationName: 'dp-slide-wipe-right-in' }
        : { zIndex: 1, opacity: 1 };
    case 'wipe-up':
      return isIncoming
        ? { ...base, animationName: 'dp-slide-wipe-up-in' }
        : { zIndex: 1, opacity: 1 };
    case 'wipe-down':
      return isIncoming
        ? { ...base, animationName: 'dp-slide-wipe-down-in' }
        : { zIndex: 1, opacity: 1 };
    case 'split':
      return isIncoming
        ? { ...base, animationName: 'dp-slide-split-in' }
        : { zIndex: 1, opacity: 1 };
    case 'zoom':
      return {
        ...base,
        animationName: isIncoming ? 'dp-slide-zoom-in' : 'dp-slide-zoom-out',
      };
    case 'fade':
    default:
      return {
        ...base,
        animationName: isIncoming ? 'dp-slide-fade-in' : 'dp-slide-fade-out',
      };
  }
}

function useDoubleBufferedCrossfade<T extends { key: string }>(
  incoming: T | null,
  transitionSpec: SlideTransitionSpec,
): DoubleBufferState<T> & { inTransition: boolean } {
  const [buf, setBuf] = useState<DoubleBufferState<T>>({
    active: 'a',
    slotA: incoming,
    slotB: null,
    transitionRevision: 0,
    transitionSpec,
  });
  const [inTransition, setInTransition] = useState(false);

  const activeKeyRef = useRef<string | null>(incoming?.key ?? null);

  useEffect(() => {
    const nextKey = incoming?.key ?? null;
    if (nextKey === activeKeyRef.current) {
      // Same slide key (e.g., buildStep incremented on a PowerPoint slide) -> update in place
      setBuf((prev) =>
        prev.active === 'a' ? { ...prev, slotA: incoming } : { ...prev, slotB: incoming },
      );
      return;
    }

    activeKeyRef.current = nextKey;
    const dur = transitionSpec.type === 'cut' ? 0 : transitionSpec.durationMs;

    setBuf((prev) => {
      if (prev.active === 'a') {
        return {
          active: 'b',
          slotA: prev.slotA,
          slotB: incoming,
          transitionRevision: prev.transitionRevision + 1,
          transitionSpec,
        };
      }
      return {
        active: 'a',
        slotA: incoming,
        slotB: prev.slotB,
        transitionRevision: prev.transitionRevision + 1,
        transitionSpec,
      };
    });

    if (dur > 0) {
      setInTransition(true);
    } else {
      setInTransition(false);
    }

    const cleanupMs = Math.max(40, dur + 80);
    const timer = window.setTimeout(() => {
      setInTransition(false);
      setBuf((prev) =>
        prev.active === 'a' ? { ...prev, slotB: null } : { ...prev, slotA: null },
      );
    }, cleanupMs);

    return () => window.clearTimeout(timer);
  }, [incoming, transitionSpec.type, transitionSpec.durationMs]);

  return { ...buf, inTransition };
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
  audioOutputDeviceId?: string;
  transitionMs: number;
  onAudioUnlockChange?: (unlocked: boolean) => void;
  onTelemetry?: (telemetry: VideoTelemetry) => void;
  onEnded?: (mediaId: string, endAction: ActiveForegroundVideoState['endAction']) => void;
}

function ForegroundVideoLayer({
  fg,
  authoritative,
  muted,
  audioOutputDeviceId,
  transitionMs,
  onAudioUnlockChange,
  onTelemetry,
  onEnded,
}: ForegroundVideoLayerProps) {
  const url = useMediaUrl(fg.mediaId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastRevisionRef = useRef<number>(fg.revision);
  const [visible, setVisible] = useState(false);

  const shouldMute = muted || fg.muted || fg.volume <= 0;

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // Route audio to selected output device (e.g. USB sound desk / HDMI / System Default)
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !url || muted) return;
    void applyAudioSink(vid, audioOutputDeviceId);
  }, [audioOutputDeviceId, url, muted]);

  // Unified playback, volume, mute & restart synchronization (prevents double-play AbortError self-muting)
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !url) return;

    let cancelled = false;
    const isRestart = lastRevisionRef.current !== fg.revision;
    if (isRestart) {
      lastRevisionRef.current = fg.revision;
      vid.currentTime = 0;
    }

    vid.volume = Math.min(1, Math.max(0, fg.volume));
    vid.muted = shouldMute;

    const attemptPlay = async () => {
      if (!fg.playing) {
        vid.pause();
        return;
      }
      if (!muted) {
        await applyAudioSink(vid, audioOutputDeviceId);
      }
      if (cancelled) return;
      vid.muted = shouldMute;
      try {
        await vid.play();
        if (!cancelled && !shouldMute) {
          onAudioUnlockChange?.(true);
        }
      } catch (err) {
        if (cancelled) return;
        const errName = (err as { name?: string })?.name;
        // ONLY fall back to muted playback on genuine browser autoplay denial (NotAllowedError).
        // Never self-mute on AbortError caused by source load/seek races!
        if (errName === 'NotAllowedError' && !shouldMute) {
          vid.muted = true;
          onAudioUnlockChange?.(false);
          try {
            await vid.play();
          } catch {
            // Ignore secondary failure
          }
        }
      }
    };

    void attemptPlay();
    return () => {
      cancelled = true;
    };
  }, [fg.playing, fg.volume, fg.muted, fg.revision, shouldMute, muted, audioOutputDeviceId, url]);

  // Listen for direct BroadcastChannel VIDEO_COMMANDs (seek, play, pause, restart, volume)
  useEffect(() => {
    const unsub = syncBus.subscribe((msg) => {
      const vid = videoRef.current;
      if (!vid) return;

      if (msg.type === 'VIDEO_COMMAND') {
        if (msg.command === 'seek' && typeof msg.value === 'number') {
          vid.currentTime = Math.max(0, Math.min(vid.duration || msg.value, msg.value));
        } else if (msg.command === 'restart') {
          vid.currentTime = 0;
          vid.muted = shouldMute;
          void vid.play().catch(() => {});
        } else if (msg.command === 'play') {
          vid.muted = shouldMute;
          void vid.play().catch(() => {});
        } else if (msg.command === 'pause') {
          vid.pause();
        } else if (msg.command === 'volume' && typeof msg.value === 'number') {
          const nextVol = Math.min(1, Math.max(0, msg.value));
          vid.volume = nextVol;
          if (!muted) vid.muted = nextVol === 0;
        }
      } else if (!authoritative && msg.type === 'VIDEO_TELEMETRY') {
        if (msg.telemetry.mediaId === fg.mediaId) {
          const drift = Math.abs(vid.currentTime - msg.telemetry.currentTime);
          if (drift > 0.65 && Number.isFinite(msg.telemetry.currentTime)) {
            vid.currentTime = msg.telemetry.currentTime;
          }
        }
      }
    });
    return unsub;
  }, [authoritative, fg.mediaId, muted, shouldMute]);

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
        muted={shouldMute}
        onCanPlay={() => {
          const vid = videoRef.current;
          if (!vid || !fg.playing || !vid.paused) return;
          vid.muted = shouldMute;
          vid.volume = Math.min(1, Math.max(0, fg.volume));
          void vid.play().catch((err) => {
            if ((err as { name?: string })?.name === 'NotAllowedError' && !shouldMute) {
              vid.muted = true;
              onAudioUnlockChange?.(false);
              void vid.play().catch(() => {});
            }
          });
        }}
        onEnded={() => {
          if (authoritative && fg.endAction !== 'loop') {
            onEnded?.(fg.mediaId, fg.endAction);
          }
        }}
        className="h-full w-full bg-black object-contain"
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
  const bgSpec: SlideTransitionSpec = {
    type: transitionMs <= 0 ? 'cut' : 'fade',
    durationMs: transitionMs,
  };
  const slideSpec = staticPreview
    ? { type: 'cut' as const, durationMs: 0 }
    : resolveSlideTransition(live.slide, transitionMs);

  const bgBuf = useDoubleBufferedCrossfade(live.background, bgSpec);
  const slideBuf = useDoubleBufferedCrossfade(live.slide, slideSpec);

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

        {/* Layer 2: Double-Buffered Slide / Lyrics / Notice / PowerPoint Presentation Layer */}
        <div className="absolute inset-0 z-20 overflow-hidden">
          {slideBuf.slotA && (
            <div
              key={`slotA-${slideBuf.slotA.key}`}
              className="absolute inset-0"
              style={slideSlotTransitionStyle(
                slideBuf.active === 'a',
                slideBuf.transitionSpec,
                slideBuf.inTransition,
              )}
            >
              <SlideContentView slide={slideBuf.slotA} staticPreview={staticPreview} />
            </div>
          )}
          {slideBuf.slotB && (
            <div
              key={`slotB-${slideBuf.slotB.key}`}
              className="absolute inset-0"
              style={slideSlotTransitionStyle(
                slideBuf.active === 'b',
                slideBuf.transitionSpec,
                slideBuf.inTransition,
              )}
            >
              <SlideContentView slide={slideBuf.slotB} staticPreview={staticPreview} />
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
            audioOutputDeviceId={live.audioOutputDeviceId}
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
