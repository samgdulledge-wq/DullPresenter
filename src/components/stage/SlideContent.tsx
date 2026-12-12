import type { CSSProperties } from 'react';
import type {
  ActiveSlideState,
  ImageSlideElement,
  LyricTheme,
  NoticeSlide,
  ShapeSlideElement,
  SlideElement,
  TextSlideElement,
} from '../../types/models';
import { useMediaUrl } from './MediaAssetView';

export function hexToRgba(hex: string, opacity: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }
  return hex;
}

export function fontStackFor(family: string): string {
  switch (family) {
    case 'Montserrat':
      return "'Montserrat', 'Inter', sans-serif";
    case 'Merriweather':
      return "'Merriweather', Georgia, serif";
    case 'Oswald':
      return "'Oswald', 'Inter', sans-serif";
    default:
      return "'Inter', system-ui, sans-serif";
  }
}

interface LyricViewProps {
  text: string;
  theme: LyricTheme;
}

export function LyricSlideView({ text, theme }: LyricViewProps) {
  const justifyContent =
    theme.verticalAlign === 'top'
      ? 'flex-start'
      : theme.verticalAlign === 'bottom'
        ? 'flex-end'
        : 'center';

  const alignItems =
    theme.textAlign === 'left'
      ? 'flex-start'
      : theme.textAlign === 'right'
        ? 'flex-end'
        : 'center';

  const scrimOverlayStyle: CSSProperties | null = !theme.scrimEnabled
    ? null
    : theme.scrimStyle === 'full'
      ? {
          backgroundColor: hexToRgba(theme.scrimColor, theme.scrimOpacity),
        }
      : theme.scrimStyle === 'bottom-gradient'
        ? {
            background: `linear-gradient(to top, ${hexToRgba(
              theme.scrimColor,
              theme.scrimOpacity,
            )} 0%, ${hexToRgba(theme.scrimColor, theme.scrimOpacity * 0.6)} 32%, rgba(0,0,0,0) 64%)`,
          }
        : null;

  const textStyle: CSSProperties = {
    fontFamily: fontStackFor(theme.fontFamily),
    fontSize: `${theme.fontSize}px`,
    fontWeight: theme.fontWeight,
    color: theme.textColor,
    textAlign: theme.textAlign,
    lineHeight: theme.lineHeight,
    textTransform: theme.uppercase ? 'uppercase' : 'none',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    maxWidth: '100%',
    textShadow: theme.shadowEnabled
      ? `0 ${theme.shadowOffsetY}px ${theme.shadowBlur}px ${theme.shadowColor}`
      : 'none',
    WebkitTextStroke: theme.strokeEnabled
      ? `${theme.strokeWidth}px ${theme.strokeColor}`
      : undefined,
    paintOrder: theme.strokeEnabled ? 'stroke fill' : undefined,
    ...(theme.scrimEnabled && theme.scrimStyle === 'pill'
      ? {
          backgroundColor: hexToRgba(theme.scrimColor, theme.scrimOpacity),
          padding: '32px 56px',
          borderRadius: '28px',
        }
      : {}),
  };

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden"
      style={{
        justifyContent,
        alignItems,
        paddingLeft: `${theme.paddingX}px`,
        paddingRight: `${theme.paddingX}px`,
        paddingTop: `${theme.paddingY}px`,
        paddingBottom: `${theme.paddingY}px`,
      }}
    >
      {scrimOverlayStyle && (
        <div className="pointer-events-none absolute inset-0" style={scrimOverlayStyle} />
      )}
      <div className="relative z-10 w-full flex flex-col" style={{ alignItems }}>
        <div style={textStyle}>{text}</div>
      </div>
    </div>
  );
}

function NoticeImageElementView({ el }: { el: ImageSlideElement }) {
  const url = useMediaUrl(el.mediaId);
  if (!url) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-zinc-900/70 text-zinc-400 text-2xl">
        Missing Image
      </div>
    );
  }
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      className="h-full w-full select-none"
      style={{
        objectFit: el.objectFit,
        borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
      }}
    />
  );
}

function NoticeTextElementView({ el }: { el: TextSlideElement }) {
  const justifyContent =
    el.verticalAlign === 'top'
      ? 'flex-start'
      : el.verticalAlign === 'bottom'
        ? 'flex-end'
        : 'center';

  const bg =
    el.backgroundColor && (el.backgroundOpacity ?? 0) > 0
      ? hexToRgba(el.backgroundColor, el.backgroundOpacity ?? 1)
      : 'transparent';

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden"
      style={{
        justifyContent,
        backgroundColor: bg,
        borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
        padding: el.padding ? `${el.padding}px` : undefined,
      }}
    >
      <div
        style={{
          fontFamily: fontStackFor(el.fontFamily),
          fontSize: `${el.fontSize}px`,
          fontWeight: el.fontWeight,
          color: el.color,
          textAlign: el.textAlign,
          lineHeight: el.lineHeight,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          textShadow: el.shadowEnabled ? '0 6px 24px rgba(0,0,0,0.75)' : 'none',
        }}
      >
        {el.text}
      </div>
    </div>
  );
}

function NoticeShapeElementView({ el }: { el: ShapeSlideElement }) {
  return (
    <div
      className="h-full w-full"
      style={{
        backgroundColor: hexToRgba(el.fillColor, el.fillOpacity),
        border:
          el.borderColor && el.borderWidth
            ? `${el.borderWidth}px solid ${el.borderColor}`
            : undefined,
        borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
      }}
    />
  );
}

export function NoticeElementRenderer({ el }: { el: SlideElement }) {
  if (el.type === 'text') return <NoticeTextElementView el={el} />;
  if (el.type === 'image') return <NoticeImageElementView el={el} />;
  return <NoticeShapeElementView el={el} />;
}

export function NoticeSlideView({ slide }: { slide: NoticeSlide }) {
  const bgImageUrl = useMediaUrl(
    slide.background.type === 'image' ? slide.background.mediaId ?? slide.background.value : undefined,
  );

  const bgStyle: CSSProperties =
    slide.background.type === 'color'
      ? { backgroundColor: slide.background.value }
      : slide.background.type === 'gradient'
        ? { background: slide.background.value }
        : { backgroundColor: '#000000' };

  return (
    <div className="relative h-full w-full overflow-hidden" style={bgStyle}>
      {slide.background.type === 'image' && bgImageUrl && (
        <img
          src={bgImageUrl}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover select-none"
        />
      )}
      {slide.elements.map((el) => (
        <div
          key={el.id}
          style={{
            position: 'absolute',
            left: `${el.x}px`,
            top: `${el.y}px`,
            width: `${el.width}px`,
            height: `${el.height}px`,
            opacity: el.opacity,
            transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
          }}
        >
          <NoticeElementRenderer el={el} />
        </div>
      ))}
    </div>
  );
}

export function SlideContentView({ slide }: { slide: ActiveSlideState }) {
  if (slide.kind === 'lyric') {
    return <LyricSlideView text={slide.text} theme={slide.theme} />;
  }
  return <NoticeSlideView slide={slide.slide} />;
}
