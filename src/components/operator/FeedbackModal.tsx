import {
  Bug,
  Check,
  Copy,
  Download,
  ExternalLink,
  Lightbulb,
  Package,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToastStore } from '../../store/useToastStore';
import { triggerBlobDownload } from '../../utils/bundle';
import {
  buildFeedbackMarkdown,
  buildGitHubIssueUrl,
  collectSystemDiagnostics,
  exportDiagnosticBundle,
  type SystemDiagnosticsSummary,
} from '../../utils/diagnostics';
import { isDesktopApp } from '../../utils/displayManager';
import { formatBytes } from '../../utils/hash';

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORIES = [
  'Live Projection / Multi-Screen',
  'Songs & Lyrics / Reflow',
  'Notices & Visual Editor',
  'PowerPoint (.pptx) Import',
  'Media & Videos',
  'NDI Network Output',
  'Stage Display',
  'Updates / Installation',
  'Other',
];

export function FeedbackModal({ open, onClose }: FeedbackModalProps) {
  const pushToast = useToastStore((s) => s.push);

  const [kind, setKind] = useState<'bug' | 'feature'>('bug');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [expectedBehavior, setExpectedBehavior] = useState('');

  const [includeSystemInfo, setIncludeSystemInfo] = useState(true);
  const [exportBundleOnSubmit, setExportBundleOnSubmit] = useState(true);
  const [includeAppData, setIncludeAppData] = useState(true);
  const [includeMediaFiles, setIncludeMediaFiles] = useState(false);

  const [diagnostics, setDiagnostics] = useState<SystemDiagnosticsSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    void collectSystemDiagnostics().then(setDiagnostics);
  }, [open]);

  if (!open) return null;

  const openExternal = async (url: string) => {
    if (isDesktopApp() && window.electronAPI?.openExternalUrl) {
      await window.electronAPI.openExternalUrl(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleExportBundleOnly = async () => {
    setBusy(true);
    try {
      const { blob, filename } = await exportDiagnosticBundle({
        kind,
        title: title || 'Diagnostic Snapshot',
        description,
        stepsToReproduce,
        expectedBehavior,
        category,
        includeAppData,
        includeMediaFiles,
      });
      triggerBlobDownload(blob, filename);
      pushToast(`Saved diagnostic bundle "${filename}" (${formatBytes(blob.size)})`, 'success', 4500);
    } catch (err) {
      pushToast(`Failed to create diagnostic bundle: ${(err as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitGitHub = async () => {
    if (!title.trim() || !description.trim()) {
      pushToast('Please enter a short title and description before submitting.', 'warning');
      return;
    }

    setBusy(true);
    try {
      let bundleName: string | null = null;
      if (kind === 'bug' && exportBundleOnSubmit) {
        const { blob, filename } = await exportDiagnosticBundle({
          kind,
          title,
          description,
          stepsToReproduce,
          expectedBehavior,
          category,
          includeAppData,
          includeMediaFiles,
        });
        triggerBlobDownload(blob, filename);
        bundleName = filename;
      }

      const url = buildGitHubIssueUrl({
        kind,
        title,
        description,
        stepsToReproduce,
        expectedBehavior,
        category,
        includeSystemInfo,
        attachedBundleFilename: bundleName,
        diagnostics,
      });

      await openExternal(url);
      pushToast(
        bundleName
          ? `Opened pre-filled GitHub Issue & saved "${bundleName}" — drag the ZIP into the GitHub comment box to attach!`
          : 'Opened pre-filled GitHub Issue in your browser!',
        'success',
        6000,
      );
    } catch (err) {
      pushToast(`Could not prepare report: ${(err as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyMarkdown = async () => {
    const md = buildFeedbackMarkdown({
      kind,
      title,
      description,
      stepsToReproduce,
      expectedBehavior,
      category,
      includeSystemInfo,
      diagnostics,
    });
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      pushToast('Copied report markdown to clipboard', 'success', 2000);
    } catch {
      pushToast('Could not access clipboard', 'warning');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            {kind === 'bug' ? (
              <Bug className="h-4 w-4 text-rose-400" />
            ) : (
              <Lightbulb className="h-4 w-4 text-amber-400" />
            )}
            <h2 className="text-sm font-bold text-zinc-100">
              Send Bug Report or Feature Request
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Bug vs Feature Switcher */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-zinc-900 p-1">
            <button
              type="button"
              onClick={() => setKind('bug')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                kind === 'bug'
                  ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-500/40'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Bug className="h-3.5 w-3.5" />
              Report a Bug
            </button>
            <button
              type="button"
              onClick={() => setKind('feature')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                kind === 'feature'
                  ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              Request a Feature
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-medium text-zinc-300">Summary Title *</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  kind === 'bug'
                    ? 'e.g. Slide transitions freeze after waking from sleep'
                    : 'e.g. Add lower-third countdown overlay on Audience output'
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500/60"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-zinc-300">Area</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-200 outline-none focus:border-amber-500/60"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-zinc-300">
              {kind === 'bug' ? 'What happened? *' : 'Describe your feature idea *'}
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                kind === 'bug'
                  ? 'Describe what went wrong and what was on screen at the time...'
                  : 'Describe how this feature should work during a church service...'
              }
              className="w-full resize-none rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500/60"
            />
          </div>

          {kind === 'bug' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-zinc-400">
                  Steps to Reproduce (Optional)
                </label>
                <textarea
                  rows={3}
                  value={stepsToReproduce}
                  onChange={(e) => setStepsToReproduce(e.target.value)}
                  placeholder="1. Open service...&#10;2. Click slide..."
                  className="w-full resize-none rounded-lg border border-zinc-800 bg-zinc-900 p-2.5 text-xs text-zinc-200 placeholder-zinc-600 outline-none focus:border-amber-500/60"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-zinc-400">
                  Expected Behavior (Optional)
                </label>
                <textarea
                  rows={3}
                  value={expectedBehavior}
                  onChange={(e) => setExpectedBehavior(e.target.value)}
                  placeholder="What did you expect to happen?"
                  className="w-full resize-none rounded-lg border border-zinc-800 bg-zinc-900 p-2.5 text-xs text-zinc-200 placeholder-zinc-600 outline-none focus:border-amber-500/60"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="mb-1 block font-medium text-zinc-400">
                How does this help your church / workflow? (Optional)
              </label>
              <textarea
                rows={2}
                value={expectedBehavior}
                onChange={(e) => setExpectedBehavior(e.target.value)}
                placeholder="e.g. Saves time for volunteers switching between songs and sermon slides..."
                className="w-full resize-none rounded-lg border border-zinc-800 bg-zinc-900 p-2.5 text-xs text-zinc-200 placeholder-zinc-600 outline-none focus:border-amber-500/60"
              />
            </div>
          )}

          {/* Diagnostics & App Data Attachment Options */}
          <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-200">
                <Package className="h-3.5 w-3.5 text-sky-400" />
                App Data &amp; Diagnostic Bundle
              </span>
              {diagnostics && (
                <span className="font-mono text-[10px] text-zinc-400">
                  v{diagnostics.appVersion} • {diagnostics.platform}/{diagnostics.arch} •{' '}
                  {diagnostics.recentErrorCount} errors logged
                </span>
              )}
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
              <input
                type="checkbox"
                checked={includeSystemInfo}
                onChange={(e) => setIncludeSystemInfo(e.target.checked)}
                className="accent-amber-400"
              />
              <span>Include system info, library stats &amp; recent error logs in GitHub Issue</span>
            </label>

            {kind === 'bug' && (
              <>
                <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
                  <input
                    type="checkbox"
                    checked={exportBundleOnSubmit}
                    onChange={(e) => setExportBundleOnSubmit(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span>
                    Save attachable <code>DullPresenter_Diagnostics.zip</code> when submitting
                  </span>
                </label>

                {exportBundleOnSubmit && (
                  <div className="ml-5 space-y-1.5 border-l border-zinc-800 pl-3 text-[11px] text-zinc-400">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={includeAppData}
                        onChange={(e) => {
                          setIncludeAppData(e.target.checked);
                          if (!e.target.checked) setIncludeMediaFiles(false);
                        }}
                        className="accent-sky-400"
                      />
                      <span>
                        Include full app library data (songs, notices, presentations, playlists,
                        themes &amp; settings JSON)
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!includeAppData}
                        checked={includeMediaFiles}
                        onChange={(e) => setIncludeMediaFiles(e.target.checked)}
                        className="accent-sky-400 disabled:opacity-40"
                      />
                      <span>
                        Also bundle raw media files (images/videos —{' '}
                        {diagnostics ? formatBytes(diagnostics.libraryCounts.totalMediaBytes) : '0 B'}
                        ; GitHub Issues allows up to 25 MB attachments)
                      </span>
                    </label>
                  </div>
                )}

                <div className="flex items-start gap-1.5 rounded-lg bg-zinc-950/80 p-2 text-[10px] text-zinc-500">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400/80" />
                  <span>
                    Diagnostic bundles are saved locally on your computer so you stay in control —
                    simply drag the saved <code>.zip</code> onto the opened GitHub Issue to send it.
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-800 bg-zinc-950 px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExportBundleOnly()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
              title="Download diagnostic ZIP offline without opening GitHub"
            >
              <Download className="h-3.5 w-3.5 text-sky-400" />
              Save ZIP Only
            </button>
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-zinc-400" />
              )}
              {copied ? 'Copied' : 'Copy Text'}
            </button>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSubmitGitHub()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {busy
              ? 'Preparing...'
              : kind === 'bug'
                ? 'Open Bug Report on GitHub'
                : 'Open Feature Request on GitHub'}
          </button>
        </div>
      </div>
    </div>
  );
}
