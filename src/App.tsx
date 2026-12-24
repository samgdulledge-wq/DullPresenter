import { useEffect, useState } from 'react';
import { QuickJumpModal } from './components/common/QuickJumpModal';
import { ToastContainer } from './components/common/ToastContainer';
import { DisplaySettingsModal } from './components/operator/DisplaySettingsModal';
import { FeedbackModal } from './components/operator/FeedbackModal';
import { LeftSidebar } from './components/operator/LeftSidebar';
import { MediaBin } from './components/operator/MediaBin';
import { NdiPanelModal } from './components/operator/NdiPanelModal';
import { NoticeSlideEditor } from './components/operator/NoticeSlideEditor';
import { ReflowEditor } from './components/operator/ReflowEditor';
import { RightControlDeck } from './components/operator/RightControlDeck';
import { SlideGrid } from './components/operator/SlideGrid';
import { ThemeEditor } from './components/operator/ThemeEditor';
import { TopBar } from './components/operator/TopBar';
import { UpdateModal } from './components/operator/UpdateModal';
import { AudienceWindow } from './components/outputs/AudienceWindow';
import { StageWindow } from './components/outputs/StageWindow';
import { useLibraryStore } from './store/useLibraryStore';
import { useLiveStore } from './store/useLiveStore';
import { useToastStore } from './store/useToastStore';
import { syncBus } from './sync/broadcastSync';
import type { NdiStatusSnapshot } from './types/models';
import { importServiceBundle } from './utils/bundle';
import { isDesktopApp } from './utils/displayManager';
import { checkForAppUpdates, type UpdateCheckResult } from './utils/updateChecker';

function detectWindowView(): 'operator' | 'audience' | 'stage' {
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view')?.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();

  if (viewParam === 'audience' || path.endsWith('/audience') || hash.includes('/audience')) {
    return 'audience';
  }
  if (viewParam === 'stage' || path.endsWith('/stage') || hash.includes('/stage')) {
    return 'stage';
  }
  return 'operator';
}

function OperatorConsole() {
  const ready = useLibraryStore((s) => s.ready);
  const initialize = useLibraryStore((s) => s.initialize);
  const reloadAll = useLibraryStore((s) => s.reloadAll);
  const activeMode = useLibraryStore((s) => s.activeMode);
  const settings = useLibraryStore((s) => s.settings);

  const broadcastSnapshot = useLiveStore((s) => s.broadcastSnapshot);
  const markPong = useLiveStore((s) => s.markPong);
  const refreshConnectionLiveness = useLiveStore((s) => s.refreshConnectionLiveness);
  const handleVideoTelemetry = useLiveStore((s) => s.handleVideoTelemetry);
  const handleVideoEnded = useLiveStore((s) => s.handleVideoEnded);
  const setTransitionMs = useLiveStore((s) => s.setTransitionMs);
  const setClock24h = useLiveStore((s) => s.setClock24h);
  const setStageLayout = useLiveStore((s) => s.setStageLayout);
  const setAudioOutputDeviceId = useLiveStore((s) => s.setAudioOutputDeviceId);
  const stepLiveSlide = useLiveStore((s) => s.stepLiveSlide);
  const advanceSlideLoopTick = useLiveStore((s) => s.advanceSlideLoopTick);
  const clearAll = useLiveStore((s) => s.clearAll);
  const clearSlide = useLiveStore((s) => s.clearSlide);
  const clearBackground = useLiveStore((s) => s.clearBackground);
  const clearVideo = useLiveStore((s) => s.clearVideo);

  const pushToast = useToastStore((s) => s.push);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [ndiOpen, setNdiOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [ndiStatus, setNdiStatus] = useState<NdiStatusSnapshot | null>(null);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);

  // Poll NDI status periodically in Electron desktop mode so TopBar pill stays live
  useEffect(() => {
    if (!isDesktopApp() || !window.electronAPI?.getNdiStatus) return;
    const poll = () => {
      void window.electronAPI!.getNdiStatus().then(setNdiStatus);
    };
    poll();
    const id = window.setInterval(poll, 2500);
    return () => window.clearInterval(id);
  }, []);

  const handleCheckUpdates = async () => {
    setUpdateOpen(true);
    setCheckingUpdates(true);
    try {
      const res = await checkForAppUpdates(settings.updateFeedUrl);
      setUpdateResult(res);
    } finally {
      setCheckingUpdates(false);
    }
  };

  // Initialize local DB + starter church data
  useEffect(() => {
    void initialize();
  }, [initialize]);

  // Apply persisted transition, clock, stage layout & audio output device once loaded
  useEffect(() => {
    if (!ready) return;
    setTransitionMs(settings.transitionMs);
    setClock24h(settings.clock24h);
    if (settings.stageLayout) {
      setStageLayout(settings.stageLayout);
    }
    setAudioOutputDeviceId(settings.audioOutputDeviceId ?? '');
  }, [
    ready,
    settings.transitionMs,
    settings.clock24h,
    settings.stageLayout,
    settings.audioOutputDeviceId,
    setTransitionMs,
    setClock24h,
    setStageLayout,
    setAudioOutputDeviceId,
  ]);

  // PWA LaunchQueue File Handler (double-click .dullpresenter.zip on Windows/macOS/Googlebook OS)
  useEffect(() => {
    const win = window as unknown as {
      launchQueue?: {
        setConsumer: (
          cb: (launchParams: { files: Array<{ getFile: () => Promise<File> }> }) => void,
        ) => void;
      };
    };
    if (!win.launchQueue) return;
    win.launchQueue.setConsumer((launchParams) => {
      if (!launchParams.files?.length) return;
      void (async () => {
        for (const handle of launchParams.files) {
          try {
            const file = await handle.getFile();
            const summary = await importServiceBundle(file);
            await reloadAll();
            pushToast(
              `Opened bundle "${file.name}": ${summary.playlistsImported} service(s), ${summary.songsImported} song(s)`,
              'success',
              5000,
            );
          } catch (err) {
            pushToast(`Could not open bundle: ${(err as Error).message}`, 'error');
          }
        }
      })();
    });
  }, [reloadAll, pushToast]);

  // BroadcastChannel coordinator loop (sync requests, heartbeats, video telemetry)
  useEffect(() => {
    const unsub = syncBus.subscribe((msg) => {
      if (msg.type === 'REQUEST_STATE_SYNC') {
        broadcastSnapshot();
      } else if (msg.type === 'HEARTBEAT_PONG') {
        markPong(msg.from, msg.audioUnlocked);
      } else if (msg.type === 'VIDEO_TELEMETRY') {
        handleVideoTelemetry(msg.telemetry);
      } else if (msg.type === 'VIDEO_ENDED') {
        handleVideoEnded(msg.mediaId, msg.endAction);
      }
    });

    const pingInterval = window.setInterval(() => {
      syncBus.post({ type: 'HEARTBEAT_PING', from: 'operator' });
      refreshConnectionLiveness();
    }, 1500);

    return () => {
      unsub();
      window.clearInterval(pingInterval);
    };
  }, [
    broadcastSnapshot,
    markPong,
    refreshConnectionLiveness,
    handleVideoTelemetry,
    handleVideoEnded,
  ]);

  // Universal Slide Auto-Loop / Per-Slide Timer ticker (checks every 250ms for Songs, Notices & Presentations)
  useEffect(() => {
    const id = window.setInterval(() => {
      const lib = useLibraryStore.getState();
      advanceSlideLoopTick({
        songs: lib.songs,
        noticeDecks: lib.noticeDecks,
        presentations: lib.presentations,
        themes: lib.themes,
        mediaAssets: lib.mediaAssets,
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [advanceSlideLoopTick]);

  // Global Operator Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickJumpOpen((o) => !o);
        return;
      }

      if (isTyping) return;

      if (e.key === 'F1') {
        e.preventDefault();
        clearAll();
      } else if (e.key === 'F2') {
        e.preventDefault();
        clearSlide();
      } else if (e.key === 'F3') {
        e.preventDefault();
        clearBackground();
      } else if (e.key === 'F4') {
        e.preventDefault();
        clearVideo();
      } else if (activeMode === 'show') {
        const lib = useLibraryStore.getState();
        const activePl = lib.playlists.find((p) => p.id === lib.activePlaylistId) ?? null;
        if (e.key === 'ArrowRight' || e.key === ' ') {
          e.preventDefault();
          stepLiveSlide(1, {
            songs: lib.songs,
            noticeDecks: lib.noticeDecks,
            presentations: lib.presentations,
            themes: lib.themes,
            mediaAssets: lib.mediaAssets,
            activePlaylist: activePl,
          });
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepLiveSlide(-1, {
            songs: lib.songs,
            noticeDecks: lib.noticeDecks,
            presentations: lib.presentations,
            themes: lib.themes,
            mediaAssets: lib.mediaAssets,
            activePlaylist: activePl,
          });
        } else if (e.key === 'Escape') {
          e.preventDefault();
          clearAll();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMode, clearAll, clearSlide, clearBackground, clearVideo, stepLiveSlide]);

  if (!ready) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        Loading DullPresenter offline library...
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
      <TopBar
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenQuickJump={() => setQuickJumpOpen(true)}
        onOpenNdi={() => setNdiOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
        onCheckUpdates={() => void handleCheckUpdates()}
        ndiStatus={ndiStatus}
        updateAvailable={
          updateResult?.status === 'update-available' ||
          updateResult?.status === 'pwa-update-ready'
        }
        checkingUpdates={checkingUpdates}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {(activeMode === 'show' || activeMode === 'reflow') && <LeftSidebar />}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {activeMode === 'show' && (
            <>
              <SlideGrid />
              <MediaBin />
            </>
          )}
          {activeMode === 'reflow' && <ReflowEditor />}
          {activeMode === 'notice-edit' && <NoticeSlideEditor />}
          {activeMode === 'themes' && <ThemeEditor />}
        </main>

        {activeMode === 'show' && <RightControlDeck />}
      </div>

      <DisplaySettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <NdiPanelModal
        open={ndiOpen}
        onClose={() => setNdiOpen(false)}
        ndiStatus={ndiStatus}
        onStatusChange={setNdiStatus}
      />
      <UpdateModal
        open={updateOpen}
        onClose={() => setUpdateOpen(false)}
        result={updateResult}
        checking={checkingUpdates}
        onResultChange={setUpdateResult}
        onCheckingChange={setCheckingUpdates}
      />
      <QuickJumpModal open={quickJumpOpen} onClose={() => setQuickJumpOpen(false)} />
      <ToastContainer />
    </div>
  );
}

export function App() {
  const [view] = useState<'operator' | 'audience' | 'stage'>(() => detectWindowView());

  if (view === 'audience') return <AudienceWindow />;
  if (view === 'stage') return <StageWindow />;
  return <OperatorConsole />;
}

export default App;
