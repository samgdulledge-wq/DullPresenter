import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';

export interface TutorialStep {
  id: string;
  targetSelector?: string; // Matches [data-tour="..."] element; omit for centered welcome/finish card
  badge: string;
  title: string;
  description: string;
  tip: string;
  placement?: 'right' | 'left' | 'top' | 'bottom' | 'center';
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    badge: 'Welcome',
    title: 'Welcome to DullPresenter!',
    description:
      'Let’s take a quick 60-second click-through tour of the main screen so you can confidently run worship lyrics, notices, PowerPoint decks, videos, and multi-screen projectors.',
    tip: 'You can click through at your own pace with Next / Back (or your arrow keys), and you can replay this tutorial anytime from the Tour button in the top bar.',
    placement: 'center',
  },
  {
    id: 'library',
    targetSelector: '[data-tour="library-panel"]',
    badge: 'Step 1 • Library',
    title: 'Your Shared Church Library',
    description:
      'Browse all your Songs, Notice Decks, PowerPoint (.pptx) Presentations, and Foreground Videos here. Use the search box to filter, click + Song / + Deck / Import .pptx, or drag any item straight into your Service Order.',
    tip: 'All songs, notices, decks, and media remain shared across every user profile on this computer.',
    placement: 'right',
  },
  {
    id: 'service-order',
    targetSelector: '[data-tour="service-order"]',
    badge: 'Step 2 • Running Order',
    title: 'Build Your Service Order',
    description:
      'Create a service playlist for each Sunday or event. Drag items from the Library (or drop .pptx / video files from your computer) straight into the order you want. Click any cue to jump straight to it, or drag rows up and down to reorder live.',
    tip: 'You can even drag a background from the Media Bin onto a song row here to assign it for that service.',
    placement: 'right',
  },
  {
    id: 'event-view',
    targetSelector: '[data-tour="event-view"]',
    badge: 'Step 3 • Live Projection',
    title: 'Continuous Event View (Centre Workspace)',
    description:
      'Your entire service flows continuously from top to bottom — the end of one song, notice, or presentation sits directly above the start of the next. Click any slide card to project it live, then press Space or → to step smoothly across slides and straight into the next cue.',
    tip: 'Use Full Event / Focused Cue and S / M / L zoom at the top right, or hover a slide card to set custom per-slide auto-loop timers (⏱).',
    placement: 'left',
  },
  {
    id: 'media-bin',
    targetSelector: '[data-tour="media-bin"]',
    badge: 'Step 4 • Backgrounds & Videos',
    title: 'Media Bin & Custom Folders',
    description:
      'Organise worship motion loops, notice graphics, preach artwork, and audio videos into customisable folders. Click any background to play it behind your lyrics, or drag a background directly onto a song or notice slide.',
    tip: 'Click + Folder to create your own ministry folders, double-click any tab to rename it, or drag media cards onto another folder tab to re-file them.',
    placement: 'top',
  },
  {
    id: 'audience-deck',
    targetSelector: '[data-tour="audience-deck"]',
    badge: 'Step 5 • Live Monitor & Clear Bar',
    title: 'Audience Preview & Independent Clear Layers',
    description:
      'This live monitor shows exactly what the sanctuary sees. Underneath are 4 independent clear controls: Clear All (F1 / Esc), Slide/Lyrics only (F2 — keeps motion background flowing!), Background only (F3), and Video (F4).',
    tip: 'When a foreground video plays, a Video Transport card appears right here with scrub bar, volume, and On End actions.',
    placement: 'left',
  },
  {
    id: 'stage-deck',
    targetSelector: '[data-tour="stage-deck"]',
    badge: 'Step 6 • Stage Display Controls',
    title: 'Stage Display, Timers & Alerts (Or Minimise/Hide)',
    description:
      'Switch Stage Display layouts live (including Classic Text and exact Main Screen Mirror), run countdown/elapsed timers, and send private Stage-Only Alerts to your worship team or speaker.',
    tip: 'Don’t use a Stage Display? Click the Minimise (⌄) or Hide (👁) icons in the Stage header to tuck it away cleanly — saved to your profile!',
    placement: 'left',
  },
  {
    id: 'outputs',
    targetSelector: '[data-tour="topbar-outputs"]',
    badge: 'Step 7 • Connecting Screens',
    title: 'Audience, Stage & NDI Outputs',
    description:
      'Click Audience or Stage to open your live outputs — once assigned in Settings (gear icon), Cover Display mode immediately fills your projector borderlessly without minimising your Presenter window. You can also choose Windowed mode or broadcast over LAN with NDI.',
    tip: 'Inside Settings (gear icon), you can also pick your sound-desk audio device for videos and run a quick Test Sound chime.',
    placement: 'bottom',
  },
  {
    id: 'profiles',
    targetSelector: '[data-tour="topbar-profile"]',
    badge: 'Step 8 • Personalise Your View',
    title: 'User Profiles & Customisable Presenter View',
    description:
      'Every operator on your church team can have their own profile! Click your Profile button to switch layouts, hide/show panels, swap the Control Deck to the Left or Right, or drag panel dividers directly — while every church file stays shared.',
    tip: 'Try the built-in "Clean Projection (No Stage)" or "Wide Event Grid" presets for a fast head start.',
    placement: 'bottom',
  },
  {
    id: 'finish',
    targetSelector: '[data-tour="topbar-modes"]',
    badge: 'All Set!',
    title: 'Editors, Manual & Ready for Sunday!',
    description:
      'Use Reflow to type or arrange song lyrics, Notices to design 1920×1080 slides, Themes to style typography, and Ctrl+K (or Cmd+K on Mac) for instant Quick Jump search.',
    tip: 'Need more detail later? Click Manual in the top bar anytime to read the full illustrated guide offline, or click Tour to replay this walkthrough.',
    placement: 'bottom',
  },
];

interface TutorialOverlayProps {
  open: boolean;
  onClose: () => void;
  onOpenManual: () => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function TutorialOverlay({ open, onClose, onOpenManual }: TutorialOverlayProps) {
  const activeMode = useLibraryStore((s) => s.activeMode);
  const setActiveMode = useLibraryStore((s) => s.setActiveMode);
  const setTutorialCompleted = useLibraryStore((s) => s.setTutorialCompleted);

  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  // Reset to Step 0 and ensure Show Mode is visible whenever tutorial opens
  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
    if (activeMode !== 'show') {
      setActiveMode('show');
    }
  }, [open]);

  const step = TUTORIAL_STEPS[stepIdx] ?? TUTORIAL_STEPS[0];

  // Measure highlighted DOM target whenever step or window size changes
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      if (!step.targetSelector) {
        setTargetRect(null);
        return;
      }
      const el = document.querySelector(step.targetSelector) as HTMLElement | null;
      if (!el) {
        setTargetRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) {
        setTargetRect(null);
        return;
      }
      setTargetRect({
        top: Math.max(4, r.top - 4),
        left: Math.max(4, r.left - 4),
        width: Math.min(window.innerWidth - 8, r.width + 8),
        height: Math.min(window.innerHeight - 8, r.height + 8),
      });
    };

    measure();
    const tid = window.setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(tid);
      window.removeEventListener('resize', measure);
    };
  }, [open, stepIdx, step.targetSelector]);

  const finishTutorial = () => {
    void setTutorialCompleted(true);
    onClose();
  };

  // Keyboard navigation while tutorial is open
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishTutorial();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (stepIdx < TUTORIAL_STEPS.length - 1) {
          setStepIdx((i) => i + 1);
        } else {
          finishTutorial();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, stepIdx]);

  if (!open) return null;

  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TUTORIAL_STEPS.length - 1;

  // Compute safe floating tooltip card coordinates so it never clips off-screen
  const cardW = 390;
  const cardH = 265;
  const margin = 16;

  let cardStyle: React.CSSProperties = {
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
  };

  if (targetRect && step.placement !== 'center') {
    let top = viewport.h / 2 - cardH / 2;
    let left = viewport.w / 2 - cardW / 2;

    if (step.placement === 'right') {
      left = targetRect.left + targetRect.width + 16;
      top = targetRect.top + 12;
      if (left + cardW > viewport.w - margin) {
        left = targetRect.left - cardW - 16;
      }
    } else if (step.placement === 'left') {
      left = targetRect.left - cardW - 16;
      top = targetRect.top + 12;
      if (left < margin) {
        left = targetRect.left + targetRect.width + 16;
      }
    } else if (step.placement === 'top') {
      left = targetRect.left + targetRect.width / 2 - cardW / 2;
      top = targetRect.top - cardH - 16;
      if (top < margin) {
        top = targetRect.top + targetRect.height + 16;
      }
    } else if (step.placement === 'bottom') {
      left = targetRect.left + targetRect.width / 2 - cardW / 2;
      top = targetRect.top + targetRect.height + 16;
      if (top + cardH > viewport.h - margin) {
        top = targetRect.top - cardH - 16;
      }
    }

    // Clamp cleanly inside viewport bounds
    left = Math.max(margin, Math.min(viewport.w - cardW - margin, Math.round(left)));
    top = Math.max(margin, Math.min(viewport.h - cardH - margin, Math.round(top)));
    cardStyle = { top, left };
  }

  return (
    <div className="fixed inset-0 z-[70] select-none" role="dialog" aria-modal="true">
      {/* Backdrop: dark overlay when centered, or spotlight box-shadow cutout around target */}
      {targetRect ? (
        <div
          className="pointer-events-none fixed rounded-xl border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.72),0_0_28px_rgba(251,191,36,0.45)] transition-all duration-300"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-[2px]" />
      )}

      {/* Click-blocker layer behind card */}
      <div className="fixed inset-0" onClick={finishTutorial} />

      {/* Interactive Tutorial Step Card */}
      <div
        style={{ ...cardStyle, width: cardW }}
        onClick={(e) => e.stopPropagation()}
        className="fixed z-10 overflow-hidden rounded-2xl border border-amber-500/50 bg-zinc-950/98 shadow-[0_24px_60px_rgba(0,0,0,0.85)] transition-all duration-200"
      >
        {/* Top Accent Strip */}
        <div className="flex items-center justify-between border-b border-zinc-800 bg-gradient-to-r from-amber-500/15 via-zinc-950 to-zinc-950 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-amber-400" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              {step.badge}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] text-zinc-400">
              {stepIdx + 1} / {TUTORIAL_STEPS.length}
            </span>
            <button
              type="button"
              onClick={finishTutorial}
              className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              title="Skip Tutorial (Esc)"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Step Body */}
        <div className="space-y-3 p-4">
          <h3 className="text-base font-bold text-zinc-100">{step.title}</h3>
          <p className="text-xs leading-relaxed text-zinc-300">{step.description}</p>

          <div className="flex items-start gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 p-2.5 text-[11px] text-zinc-300">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>{step.tip}</span>
          </div>

          {/* Clickable Step Dots */}
          <div className="flex items-center justify-center gap-1.5 pt-1">
            {TUTORIAL_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIdx
                    ? 'w-5 bg-amber-400'
                    : idx < stepIdx
                      ? 'w-2 bg-amber-500/45 hover:bg-amber-400/70'
                      : 'w-2 bg-zinc-700 hover:bg-zinc-500'
                }`}
                title={`Jump to ${s.title}`}
              />
            ))}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-2 border-t border-zinc-800 bg-zinc-900/50 px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            {isFirst ? (
              <button
                type="button"
                onClick={finishTutorial}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              >
                Skip Tour
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}

            {(isFirst || isLast) && (
              <button
                type="button"
                onClick={() => {
                  finishTutorial();
                  onOpenManual();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-amber-500/40 hover:text-amber-200"
              >
                <BookOpen className="h-3.5 w-3.5 text-amber-400" />
                Manual
              </button>
            )}
          </div>

          {isLast ? (
            <button
              type="button"
              onClick={finishTutorial}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Start Presenting
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-400"
            >
              {isFirst ? 'Start Tour' : 'Next'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
