import {
  ArrowUpCircle,
  BookOpen,
  Bug,
  Download,
  FileText,
  GraduationCap,
  Monitor,
  Palette,
  PenSquare,
  Presentation,
  Radio,
  Search,
  Settings,
  Tv,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useLibraryStore, type OperatorMode } from '../../store/useLibraryStore';
import { useLiveStore } from '../../store/useLiveStore';
import { useToastStore } from '../../store/useToastStore';
import type { NdiStatusSnapshot } from '../../types/models';
import {
  exportServiceBundle,
  importServiceBundle,
  triggerBlobDownload,
} from '../../utils/bundle';
import { launchOutputWindow } from '../../utils/displayManager';
import { getActiveUserProfile, PROFILE_AVATAR_STYLES } from '../../utils/userProfiles';

interface TopBarProps {
  onOpenSettings: () => void;
  onOpenQuickJump: () => void;
  onOpenNdi: () => void;
  onOpenFeedback: () => void;
  onOpenManual: () => void;
  onOpenTutorial: () => void;
  onOpenProfiles: () => void;
  onCheckUpdates: () => void;
  ndiStatus: NdiStatusSnapshot | null;
  updateAvailable: boolean;
  checkingUpdates: boolean;
}

const MODE_TABS: { id: OperatorMode; label: string; icon: typeof Presentation }[] = [
  { id: 'show', label: 'Show', icon: Presentation },
  { id: 'reflow', label: 'Reflow', icon: FileText },
  { id: 'notice-edit', label: 'Notices', icon: PenSquare },
  { id: 'themes', label: 'Themes', icon: Palette },
];

export function TopBar({
  onOpenSettings,
  onOpenQuickJump,
  onOpenNdi,
  onOpenFeedback,
  onOpenManual,
  onOpenTutorial,
  onOpenProfiles,
  onCheckUpdates,
  ndiStatus,
  updateAvailable,
  checkingUpdates,
}: TopBarProps) {
  const activeMode = useLibraryStore((s) => s.activeMode);
  const setActiveMode = useLibraryStore((s) => s.setActiveMode);
  const activePlaylistId = useLibraryStore((s) => s.activePlaylistId);
  const settings = useLibraryStore((s) => s.settings);
  const updateSettings = useLibraryStore((s) => s.updateSettings);
  const reloadAll = useLibraryStore((s) => s.reloadAll);

  const activeProfile = getActiveUserProfile(settings);
  const profileStyle =
    PROFILE_AVATAR_STYLES[activeProfile.avatarColor] ?? PROFILE_AVATAR_STYLES.amber;

  const audienceConnected = useLiveStore((s) => s.audienceConnected);
  const stageConnected = useLiveStore((s) => s.stageConnected);
  const transitionMs = useLiveStore((s) => s.live.transitionMs);
  const setTransitionMs = useLiveStore((s) => s.setTransitionMs);
  const broadcastSnapshot = useLiveStore((s) => s.broadcastSnapshot);

  const pushToast = useToastStore((s) => s.push);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [busyBundle, setBusyBundle] = useState(false);

  const handleLaunchOutput = async (target: 'audience' | 'stage') => {
    const preferredLabel =
      target === 'audience' ? settings.audienceScreenLabel : settings.stageScreenLabel;
    const outputMode =
      target === 'audience'
        ? (settings.audienceOutputMode ?? 'cover-display')
        : (settings.stageOutputMode ?? 'cover-display');

    const opened = await launchOutputWindow(target, preferredLabel, outputMode);
    if (!opened) {
      pushToast(
        'Popup blocked by browser — please allow popups for DullPresenter to open external display windows.',
        'warning',
        5500,
      );
      return;
    }
    setTimeout(() => broadcastSnapshot(), 350);
  };

  const handleExportService = async () => {
    if (!activePlaylistId) {
      pushToast('Select or create a service playlist first to export.', 'warning');
      return;
    }
    setBusyBundle(true);
    try {
      const { blob, filename, mediaCount } = await exportServiceBundle(activePlaylistId);
      triggerBlobDownload(blob, filename);
      pushToast(
        `Exported "${filename}" (${mediaCount} media file${mediaCount === 1 ? '' : 's'})`,
        'success',
      );
    } catch (err) {
      pushToast(`Export failed: ${(err as Error).message}`, 'error');
    } finally {
      setBusyBundle(false);
    }
  };

  const handleImportBundleFile = async (file: File) => {
    setBusyBundle(true);
    try {
      const summary = await importServiceBundle(file);
      await reloadAll();
      const presPart =
        summary.presentationsImported > 0
          ? `, ${summary.presentationsImported} presentation(s)`
          : '';
      pushToast(
        `Imported ${summary.playlistsImported} service(s), ${summary.songsImported} song(s), ${summary.noticeDecksImported} notice deck(s)${presPart}, ${summary.mediaImported} new media (${summary.mediaDeduplicated} reused).`,
        'success',
        5500,
      );
    } catch (err) {
      pushToast(`Import failed: ${(err as Error).message}`, 'error', 5000);
    } finally {
      setBusyBundle(false);
    }
  };

  return (
    <header className="flex h-13 shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-zinc-800 bg-zinc-950 px-2.5 select-none">
      {/* Brand + Mode Switcher */}
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex shrink-0 items-center gap-2 pr-0.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-600 text-zinc-950 shadow">
            <Presentation className="h-4 w-4 stroke-[2.4]" />
          </div>
          <span className="hidden text-sm font-bold tracking-tight text-zinc-100 lg:inline">
            DullPresenter
          </span>
        </div>

        <nav
          data-tour="topbar-modes"
          className="flex shrink-0 items-center rounded-lg border border-zinc-800 bg-zinc-900 p-0.5"
        >
          {MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveMode(tab.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-zinc-800 text-amber-400 shadow-xs'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden md:inline">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onOpenQuickJump}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/70 px-2 py-1.5 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          title="Quick Jump (Ctrl+K)"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden 2xl:inline">Jump...</span>
          <kbd className="hidden rounded bg-zinc-800 px-1 py-0.5 font-mono text-[10px] text-zinc-500 2xl:inline">
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* Right Controls: Transition, Bundle Export/Import, Outputs, NDI, Updates, Settings */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div className="hidden items-center gap-1 2xl:flex">
          <span className="text-[11px] text-zinc-500">Fade</span>
          <select
            aria-label="Transition duration"
            value={transitionMs}
            onChange={(e) => {
              const ms = Number(e.target.value);
              setTransitionMs(ms);
              void updateSettings({ transitionMs: ms });
            }}
            className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 outline-none focus:border-amber-500/60"
          >
            <option value={0}>Cut (0ms)</option>
            <option value={250}>Fast (0.25s)</option>
            <option value={450}>Smooth (0.45s)</option>
            <option value={900}>Slow (0.9s)</option>
          </select>
        </div>

        {/* Portable Service Bundle Buttons */}
        <button
          type="button"
          disabled={busyBundle || !activePlaylistId}
          onClick={() => void handleExportService()}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 disabled:opacity-40"
          title="Export active service (songs, notices & media) as a portable .dullpresenter.zip bundle"
        >
          <Download className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="hidden 2xl:inline">Export</span>
        </button>

        <button
          type="button"
          disabled={busyBundle}
          onClick={() => importInputRef.current?.click()}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 disabled:opacity-40"
          title="Import a .dullpresenter.zip service bundle or backup"
        >
          <Upload className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span className="hidden 2xl:inline">Import</span>
        </button>
        <input
          ref={importInputRef}
          type="file"
          accept=".zip,.dullpresenter"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImportBundleFile(file);
            e.target.value = '';
          }}
        />

        <div className="h-5 w-px bg-zinc-800" />

        {/* Live Output Launchers */}
        <div data-tour="topbar-outputs" className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleLaunchOutput('audience')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
              audienceConnected
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            }`}
            title="Open or focus the Audience Projector output window"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                audienceConnected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-zinc-500'
              }`}
            />
            <Monitor className="h-3.5 w-3.5 shrink-0" />
            <span>Audience</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLaunchOutput('stage')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
              stageConnected
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
            }`}
            title="Open or focus the Stage Display confidence monitor"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                stageConnected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-zinc-600'
              }`}
            />
            <Tv className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Stage</span>
          </button>

          {/* NDI Network Screens Button */}
          <button
            type="button"
            onClick={onOpenNdi}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
              ndiStatus?.channels.audience.active || ndiStatus?.channels.stage.active
                ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
                : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
            }`}
            title="Configure and broadcast NDI Network Screens (Audience & Stage)"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                ndiStatus?.channels.audience.active || ndiStatus?.channels.stage.active
                  ? 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'
                  : 'bg-cyan-500/50'
              }`}
            />
            <Radio className="h-3.5 w-3.5 shrink-0" />
            <span>
              NDI
              {(() => {
                const activeCount =
                  (ndiStatus?.channels.audience.active ? 1 : 0) +
                  (ndiStatus?.channels.stage.active ? 1 : 0);
                return activeCount > 0 ? ` (${activeCount})` : '';
              })()}
            </span>
          </button>
        </div>

        <div className="h-5 w-px bg-zinc-800" />

        {/* User Profile & Customisable Layout Button */}
        <button
          data-tour="topbar-profile"
          type="button"
          onClick={onOpenProfiles}
          className="inline-flex max-w-28 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-amber-500/50 hover:text-amber-200"
          title={`Active Profile: ${activeProfile.name} — Switch user profiles or customise Presenter View layout`}
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${profileStyle.dot}`} />
          <span className="truncate">{activeProfile.name}</span>
        </button>

        {/* Built-In User Manual & Interactive Tutorial */}
        <button
          type="button"
          onClick={onOpenManual}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-amber-500/50 hover:text-amber-200"
          title="Open the built-in DullPresenter User Manual (offline)"
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="hidden xl:inline">Manual</span>
        </button>

        <button
          type="button"
          onClick={onOpenTutorial}
          className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 transition hover:border-sky-500/50 hover:text-sky-300"
          title="Start Interactive Click-Through Tutorial"
        >
          <GraduationCap className="h-4 w-4" />
        </button>

        {/* Check for Updates Button */}
        <button
          type="button"
          onClick={onCheckUpdates}
          className={`relative inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
            updateAvailable
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
              : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
          }`}
          title="Check for DullPresenter updates"
        >
          <ArrowUpCircle
            className={`h-3.5 w-3.5 shrink-0 ${
              checkingUpdates
                ? 'animate-spin text-amber-400'
                : updateAvailable
                  ? 'text-emerald-400'
                  : 'text-zinc-400'
            }`}
          />
          <span className="hidden xl:inline">{updateAvailable ? 'Update!' : 'Updates'}</span>
          {updateAvailable && (
            <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-emerald-400" />
          )}
        </button>

        {/* Bug Report & Feature Request Button */}
        <button
          type="button"
          onClick={onOpenFeedback}
          className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 transition hover:border-zinc-700 hover:text-rose-300"
          title="Report a Bug (with App Data) or Request a Feature"
        >
          <Bug className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
          title="Display Placement, Storage & Backup Settings"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
