import {
  BookOpen,
  Download,
  FileText,
  GraduationCap,
  Printer,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { APP_VERSION } from '../../utils/updateChecker';

interface ManualViewerModalProps {
  open: boolean;
  onClose: () => void;
  onStartTutorial?: () => void;
}

const MANUAL_CHAPTERS: { id: string; num: string; title: string }[] = [
  { id: 'sec-quickstart', num: '★', title: '5-Minute Quick Start' },
  { id: 'ch-1', num: '1', title: 'Installation (Win & Mac)' },
  { id: 'ch-2', num: '2', title: 'Displays & Audio Routing' },
  { id: 'ch-3', num: '3', title: 'Event View, Profiles & Stage' },
  { id: 'ch-4', num: '4', title: 'Songs, Reflow & Timers' },
  { id: 'ch-5', num: '5', title: 'Lyric Theme Designer' },
  { id: 'ch-6', num: '6', title: 'Notices & Visual Editor' },
  { id: 'ch-7', num: '7', title: 'PowerPoint (.pptx) Import' },
  { id: 'ch-8', num: '8', title: 'Media Bin Folders & Videos' },
  { id: 'ch-9', num: '9', title: 'NDI Network Screens' },
  { id: 'ch-10', num: '10', title: 'Service Bundles & Backups' },
  { id: 'ch-11', num: '11', title: 'Updates & Bug Reports' },
  { id: 'ch-12', num: '12', title: 'Shortcuts & Troubleshooting' },
];

export function ManualViewerModal({
  open,
  onClose,
  onStartTutorial,
}: ManualViewerModalProps) {
  const [viewMode, setViewMode] = useState<'guide' | 'pdf'>('guide');
  const [activeChapterId, setActiveChapterId] = useState<string>('sec-quickstart');
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  if (!open) return null;

  const jumpToChapter = (chapterId: string) => {
    setActiveChapterId(chapterId);
    setViewMode('guide');
    try {
      const doc = iframeRef.current?.contentDocument;
      const target = doc?.getElementById(chapterId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch {
      // Fallback via hash navigation if iframe is still loading
      if (iframeRef.current) {
        iframeRef.current.src = `./manual/manual.html#${chapterId}`;
      }
    }
  };

  const handlePrint = () => {
    try {
      iframeRef.current?.contentWindow?.print();
    } catch {
      window.open('./manual/DullPresenter-User-Manual.pdf', '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-zinc-100">
                DullPresenter User Manual
                <span className="ml-2 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                  v{APP_VERSION}
                </span>
              </h2>
              <p className="text-[11px] text-zinc-400">
                Offline setup &amp; operator reference built directly into DullPresenter
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Guide vs Raw PDF Switch */}
            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode('guide')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  viewMode === 'guide'
                    ? 'bg-zinc-800 text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <BookOpen className="h-3 w-3" /> Interactive Guide
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pdf')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  viewMode === 'pdf'
                    ? 'bg-zinc-800 text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <FileText className="h-3 w-3" /> PDF Document
              </button>
            </div>

            {onStartTutorial && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartTutorial();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
                title="Launch the step-by-step interactive walkthrough"
              >
                <GraduationCap className="h-3.5 w-3.5" />
                Interactive Tutorial
              </button>
            )}

            <a
              href="./manual/DullPresenter-User-Manual.pdf"
              download={`DullPresenter-User-Manual-v${APP_VERSION}.pdf`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-amber-500/50 hover:text-amber-300"
              title="Save a printable PDF copy of this manual"
            >
              <Download className="h-3.5 w-3.5 text-amber-400" />
              Save PDF
            </a>

            <button
              type="button"
              onClick={handlePrint}
              className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
              title="Print manual"
            >
              <Printer className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              title="Close Manual"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Chapter Sidebar + Embedded Offline Manual */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {viewMode === 'guide' && (
            <nav className="hidden w-56 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-zinc-800 bg-zinc-950 p-2.5 md:flex">
              <div className="px-2 pt-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                Contents
              </div>
              {MANUAL_CHAPTERS.map((ch) => {
                const active = activeChapterId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => jumpToChapter(ch.id)}
                    className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                      active
                        ? 'bg-amber-500/15 font-semibold text-amber-200 ring-1 ring-amber-500/40'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold ${
                        active ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      {ch.num}
                    </span>
                    <span className="truncate">{ch.title}</span>
                  </button>
                );
              })}
            </nav>
          )}

          <div className="relative min-w-0 flex-1 bg-zinc-900">
            {viewMode === 'guide' ? (
              <iframe
                ref={iframeRef}
                title="DullPresenter Interactive User Manual"
                src="./manual/manual.html"
                className="h-full w-full border-0 bg-white"
              />
            ) : (
              <iframe
                ref={iframeRef}
                title="DullPresenter User Manual PDF"
                src="./manual/DullPresenter-User-Manual.pdf"
                className="h-full w-full border-0 bg-zinc-900"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
