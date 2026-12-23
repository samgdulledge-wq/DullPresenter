import type { CSSProperties } from 'react';
import type {
  ActiveSlideState,
  ElementAnimationEffect,
  ElementBuildAnimation,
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
    case 'Inter':
      return "'Inter', system-ui, sans-serif";
    default:
      return `'${family}', 'Inter', system-ui, sans-serif`;
  }
}

function keyframeForBuild(anim: ElementBuildAnimation): string {
  const eff: ElementAnimationEffect = anim.effect;
  if (anim.animClass === 'emphasis') {
    if (eff === 'grow') return 'dp-anim-grow';
    if (eff === 'spin') return 'dp-anim-spin';
    return 'dp-anim-pulse';
  }
  if (anim.animClass === 'exit') {
    switch (eff) {
      case 'appear':
        return 'dp-anim-appear-out';
      case 'fly-up':
        return 'dp-anim-fly-up-out';
      case 'fly-down':
        return 'dp-anim-fly-down-out';
      case 'fly-left':
        return 'dp-anim-fly-left-out';
      case 'fly-right':
        return 'dp-anim-fly-right-out';
      case 'float-up':
        return 'dp-anim-float-up-out';
      case 'float-down':
        return 'dp-anim-float-down-out';
      case 'zoom':
        return 'dp-anim-zoom-out';
      default:
        return 'dp-anim-fade-out';
    }
  }
  // entrance
  switch (eff) {
    case 'appear':
      return 'dp-anim-appear-in';
    case 'fly-up':
      return 'dp-anim-fly-up-in';
    case 'fly-down':
      return 'dp-anim-fly-down-in';
    case 'fly-left':
      return 'dp-anim-fly-left-in';
    case 'fly-right':
      return 'dp-anim-fly-right-in';
    case 'float-up':
      return 'dp-anim-float-up-in';
    case 'float-down':
      return 'dp-anim-float-down-in';
    case 'zoom':
      return 'dp-anim-zoom-in';
    case 'wipe-up':
      return 'dp-anim-wipe-up-in';
    case 'wipe-down':
      return 'dp-anim-wipe-down-in';
    case 'wipe-left':
      return 'dp-anim-wipe-left-in';
    case 'wipe-right':
      return 'dp-anim-wipe-right-in';
    case 'split':
      return 'dp-anim-split-in';
    default:
      return 'dp-anim-fade-in';
  }
}

export function evaluateBuildAnimationStyle(
  matchingAnims: ElementBuildAnimation[],
  buildStep: number | undefined,
  animateBuilds: boolean,
): { hidden: boolean; style: CSSProperties; animKey: string } {
  if (buildStep === undefined || matchingAnims.length === 0) {
    return { hidden: false, style: {}, animKey: 'static' };
  }

  const entrances = matchingAnims.filter((a) => a.animClass === 'entrance');
  const exits = matchingAnims.filter((a) => a.animClass === 'exit');
  const emphases = matchingAnims.filter((a) => a.animClass === 'emphasis');

  // If element has entrance animation(s), hide it until its earliest entrance step is reached
  if (entrances.length > 0) {
    const firstEntranceStep = Math.min(...entrances.map((e) => e.step));
    if (buildStep < firstEntranceStep) {
      return { hidden: true, style: { opacity: 0, visibility: 'hidden' }, animKey: 'pre-enter' };
    }
  }

  // If element already exited on an earlier step, keep hidden
  const pastExit = exits.find((e) => e.step < buildStep);
  if (pastExit) {
    return { hidden: true, style: { opacity: 0, visibility: 'hidden' }, animKey: 'post-exit' };
  }

  // Check if an exit fires right on this step
  const activeExit = exits.find((e) => e.step === buildStep);
  if (activeExit) {
    if (!animateBuilds) {
      return { hidden: true, style: { opacity: 0, visibility: 'hidden' }, animKey: 'exit-static' };
    }
    const kf = keyframeForBuild(activeExit);
    return {
      hidden: false,
      animKey: `exit-${activeExit.id}-${buildStep}`,
      style: {
        animationName: kf,
        animationDuration: `${activeExit.durationMs}ms`,
        animationDelay: `${activeExit.delayMs}ms`,
        animationTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
        animationFillMode: 'both',
      },
    };
  }

  // Check if an entrance fires right on this step
  const activeEntrance = entrances.find((e) => e.step === buildStep);
  if (activeEntrance && animateBuilds) {
    const kf = keyframeForBuild(activeEntrance);
    return {
      hidden: false,
      animKey: `enter-${activeEntrance.id}-${buildStep}`,
      style: {
        animationName: kf,
        animationDuration: `${activeEntrance.durationMs}ms`,
        animationDelay: `${activeEntrance.delayMs}ms`,
        animationTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
        animationFillMode: 'both',
      },
    };
  }

  // Check if an emphasis animation fires on this step
  const activeEmphasis = emphases.find((e) => e.step === buildStep);
  if (activeEmphasis && animateBuilds) {
    const kf = keyframeForBuild(activeEmphasis);
    return {
      hidden: false,
      animKey: `emph-${activeEmphasis.id}-${buildStep}`,
      style: {
        animationName: kf,
        animationDuration: `${activeEmphasis.durationMs}ms`,
        animationDelay: `${activeEmphasis.delayMs}ms`,
        animationTimingFunction: 'ease-in-out',
        animationFillMode: 'both',
      },
    };
  }

  return { hidden: false, style: {}, animKey: 'settled' };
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
      <div className="relative z-10 flex w-full flex-col" style={{ alignItems }}>
        <div style={textStyle}>{text}</div>
      </div>
    </div>
  );
}

function NoticeImageElementView({ el }: { el: ImageSlideElement }) {
  const url = useMediaUrl(el.mediaId);
  if (!url) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-zinc-900/70 text-2xl text-zinc-400">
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

function NoticeTextElementView({
  el,
  paragraphAnims,
  buildStep,
  animateBuilds,
}: {
  el: TextSlideElement;
  paragraphAnims?: ElementBuildAnimation[];
  buildStep?: number;
  animateBuilds?: boolean;
}) {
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
        border:
          el.borderColor && el.borderWidth
            ? `${el.borderWidth}px solid ${el.borderColor}`
            : undefined,
        borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
        padding: el.padding ? `${el.padding}px` : undefined,
      }}
    >
      {el.paragraphs && el.paragraphs.length > 0 ? (
        <div
          style={{
            fontFamily: fontStackFor(el.fontFamily),
            fontSize: `${el.fontSize}px`,
            fontWeight: el.fontWeight,
            color: el.color,
            lineHeight: el.lineHeight,
            textShadow: el.shadowEnabled ? '0 6px 24px rgba(0,0,0,0.75)' : 'none',
          }}
        >
          {el.paragraphs.map((p, pIdx) => {
            const pAnims = (paragraphAnims ?? []).filter(
              (a) =>
                a.paragraphStart !== undefined &&
                a.paragraphEnd !== undefined &&
                pIdx >= a.paragraphStart &&
                pIdx <= a.paragraphEnd,
            );
            const pEval = evaluateBuildAnimationStyle(pAnims, buildStep, Boolean(animateBuilds));
            return (
              <div
                key={`${pIdx}-${pEval.animKey}`}
                style={{
                  textAlign: p.align ?? el.textAlign,
                  marginBottom: p.spaceAfter ? `${p.spaceAfter}px` : '0.25em',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  ...pEval.style,
                }}
              >
                {p.bullet && <span>{p.bullet}</span>}
                {p.runs.map((run, rIdx) => (
                  <span
                    key={rIdx}
                    style={{
                      fontWeight: run.bold ? 700 : undefined,
                      fontStyle: run.italic ? 'italic' : undefined,
                      textDecoration: run.underline ? 'underline' : undefined,
                      color: run.color,
                      fontSize: run.fontSize ? `${run.fontSize}px` : undefined,
                      fontFamily: run.fontFamily ? fontStackFor(run.fontFamily) : undefined,
                    }}
                  >
                    {run.text}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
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
      )}
    </div>
  );
}

function NoticeShapeElementView({ el }: { el: ShapeSlideElement }) {
  const isTriangle = el.shapeKind === 'triangle';
  const isEllipse = el.shapeKind === 'ellipse';
  return (
    <div
      className="h-full w-full"
      style={{
        backgroundColor: hexToRgba(el.fillColor, el.fillOpacity),
        border:
          !isTriangle && el.borderColor && el.borderWidth
            ? `${el.borderWidth}px solid ${el.borderColor}`
            : undefined,
        borderRadius: isEllipse
          ? '9999px'
          : el.borderRadius
            ? `${el.borderRadius}px`
            : undefined,
        clipPath: isTriangle ? 'polygon(50% 0%, 0% 100%, 100% 100%)' : undefined,
      }}
    />
  );
}

export function NoticeElementRenderer({
  el,
  paragraphAnims,
  buildStep,
  animateBuilds,
}: {
  el: SlideElement;
  paragraphAnims?: ElementBuildAnimation[];
  buildStep?: number;
  animateBuilds?: boolean;
}) {
  if (el.type === 'text') {
    return (
      <NoticeTextElementView
        el={el}
        paragraphAnims={paragraphAnims}
        buildStep={buildStep}
        animateBuilds={animateBuilds}
      />
    );
  }
  if (el.type === 'image') return <NoticeImageElementView el={el} />;
  return <NoticeShapeElementView el={el} />;
}

export function NoticeSlideView({
  slide,
  buildStep,
  animateBuilds = false,
}: {
  slide: NoticeSlide;
  buildStep?: number;
  animateBuilds?: boolean;
}) {
  const bgImageUrl = useMediaUrl(
    slide.background.type === 'image' ? slide.background.mediaId ?? slide.background.value : undefined,
  );

  const bgStyle: CSSProperties =
    slide.background.type === 'color'
      ? { backgroundColor: slide.background.value }
      : slide.background.type === 'gradient'
        ? { background: slide.background.value }
        : { backgroundColor: '#000000' };

  const allAnims = slide.animations ?? [];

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
      {slide.elements.map((el) => {
        const elAnims = allAnims.filter(
          (a) => a.elementId === el.id && a.paragraphStart === undefined,
        );
        const paragraphAnims = allAnims.filter(
          (a) => a.elementId === el.id && a.paragraphStart !== undefined,
        );
        const evalRes = evaluateBuildAnimationStyle(elAnims, buildStep, animateBuilds);

        return (
          <div
            key={el.id}
            style={{
              position: 'absolute',
              left: `${el.x}px`,
              top: `${el.y}px`,
              width: `${el.width}px`,
              height: `${el.height}px`,
              opacity: evalRes.hidden ? 0 : el.opacity,
              visibility: evalRes.hidden ? 'hidden' : 'visible',
              transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
            }}
          >
            <div key={evalRes.animKey} className="h-full w-full" style={evalRes.style}>
              <NoticeElementRenderer
                el={el}
                paragraphAnims={paragraphAnims}
                buildStep={buildStep}
                animateBuilds={animateBuilds}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SlideContentView({
  slide,
  staticPreview = false,
}: {
  slide: ActiveSlideState;
  staticPreview?: boolean;
}) {
  if (slide.kind === 'lyric') {
    return <LyricSlideView text={slide.text} theme={slide.theme} />;
  }
  if (slide.kind === 'presentation') {
    return (
      <NoticeSlideView
        slide={slide.slide}
        buildStep={slide.buildStep}
        animateBuilds={!staticPreview}
      />
    );
  }
  return <NoticeSlideView slide={slide.slide} />;
}
