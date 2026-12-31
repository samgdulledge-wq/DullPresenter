import { useEffect, useRef, useState } from 'react';
import { QuickJumpModal } from './components/common/QuickJumpModal';
import { ToastContainer } from './components/common/ToastContainer';
import { DisplaySettingsModal } from './components/operator/DisplaySettingsModal';
import { FeedbackModal } from './components/operator/FeedbackModal';
import { LeftSidebar } from './components/operator/LeftSidebar';
import { ManualViewerModal } from './components/operator/ManualViewerModal';
import { MediaBin } from './components/operator/MediaBin';
import { NdiPanelModal } from './components/operator/NdiPanelModal';
import { NoticeSlideEditor } from './components/operator/NoticeSlideEditor';
import { ProfileLayoutModal } from './components/operator/ProfileLayoutModal';
import { ReflowEditor } from './components/operator/ReflowEditor';
import { RightControlDeck } from './components/operator/RightControlDeck';
import { SlideGrid } from './components/operator/SlideGrid';
import { ThemeEditor } from './components/operator/ThemeEditor';
import { TopBar } from './components/operator/TopBar';
import { TutorialOverlay } from './components/operator/TutorialOverlay';
import { UpdateModal } from './components/operator/UpdateModal';
import { AudienceWindow } from './components/outputs/AudienceWindow';
import { StageWindow } from './components/outputs/StageWindow';
import { useLibraryStore } from './store/useLibraryStore';
import { useLiveStore } from './store/useLiveStore';
import { syncBus } from './sync/broadcastSync';
import type { NdiStatusSnapshot } from './types/models';
import { isDesktopApp } from './utils/displayManager';
import { checkForAppUpdates, type UpdateCheckResult } from './utils/updateChecker';
import { getActiveUserProfile } from './utils/userProfiles';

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
  const activeMode = useLibraryStore((s) => s.activeMode);
  const settings = useLibraryStore((s) => s.settings);
  const updateActiveProfileLayout = useLibraryStore((s) => s.updateActiveProfileLayout);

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

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [ndiOpen, setNdiOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [profilesOpen, setProfilesOpen] = useState(false);
  const [ndiStatus, setNdiStatus] = useState<NdiStatusSnapshot | null>(null);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);

  // Smooth live panel-resize overrides while dragging vertical panel borders
  const [dragLeftWidth, setDragLeftWidth] = useState<number | null>(null);
  const [dragRightWidth, setDragRightWidth] = useState<number | null>(null);
  const autoTutorialCheckedRef = useRef(false);

  const activeProfile = getActiveUserProfile(settings);
  const layout = activeProfile.layout;
  const effectiveLeftWidth = dragLeftWidth ?? layout.leftSidebarWidth;
  const effectiveRightWidth = dragRightWidth ?? layout.rightDeckWidth;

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

  // Show interactive click-through tutorial automatically on first launch
  useEffect(() => {
    if (!ready || autoTutorialCheckedRef.current) return;
    autoTutorialCheckedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('skipTutorial') === '1') return;
    if (!settings.tutorialCompleted) {
      setTutorialOpen(true);
    }
  }, [ready, settings.tutorialCompleted]);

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
      if (tutorialOpen) return;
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
  }, [activeMode, tutorialOpen, clearAll, clearSlide, clearBackground, clearVideo, stepLiveSlide]);

  const startPanelResize = (
    panel: 'leftSidebar' | 'rightDeck',
    direction: 1 | -1,
    e: React.PointerEvent,
  ) => {
    e.preventDefault();
    const startX = e.clientX;
    const origW = panel === 'leftSidebar' ? effectiveLeftWidth : effectiveRightWidth;
    let latestW = origW;

    const onMove = (ev: PointerEvent) => {
      const delta = (ev.clientX - startX) * direction;
      const minW = panel === 'leftSidebar' ? 210 : 250;
      const nextW = Math.max(minW, Math.min(440, Math.round(origW + delta)));
      latestW = nextW;
      if (panel === 'leftSidebar') setDragLeftWidth(nextW);
      else setDragRightWidth(nextW);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (panel === 'leftSidebar') {
        setDragLeftWidth(null);
        void updateActiveProfileLayout({ leftSidebarWidth: latestW });
      } else {
        setDragRightWidth(null);
        void updateActiveProfileLayout({ rightDeckWidth: latestW });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (!ready) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        Loading DullPresenter offline library...
      </div>
    );
  }

  const showLibraryPanel =
    activeMode === 'reflow' || (activeMode === 'show' && layout.showLeftSidebar);
  const showControlDeckPanel = activeMode === 'show' && layout.showRightDeck;
  const swappedSides = activeMode === 'show' && layout.controlDeckSide === 'left';

  const libraryBlock = showLibraryPanel ? (
    <>
      {swappedSides && (
        <div
          onPointerDown={(e) => startPanelResize('leftSidebar', -1, e)}
          className="w-1 shrink-0 cursor-col-resize bg-zinc-900 transition hover:bg-amber-500/60"
          title="Drag to resize Library & Service Order width"
        />
      )}
      <LeftSidebar width={effectiveLeftWidth} side={swappedSides ? 'right' : 'left'} />
      {!swappedSides && (
        <div
          onPointerDown={(e) => startPanelResize('leftSidebar', 1, e)}
          className="w-1 shrink-0 cursor-col-resize bg-zinc-900 transition hover:bg-amber-500/60"
          title="Drag to resize Library & Service Order width"
        />
      )}
    </>
  ) : null;

  const controlDeckBlock = showControlDeckPanel ? (
    <>
      {!swappedSides && (
        <div
          onPointerDown={(e) => startPanelResize('rightDeck', -1, e)}
          className="w-1 shrink-0 cursor-col-resize bg-zinc-900 transition hover:bg-amber-500/60"
          title="Drag to resize Control Deck width"
        />
      )}
      <RightControlDeck width={effectiveRightWidth} side={swappedSides ? 'left' : 'right'} />
      {swappedSides && (
        <div
          onPointerDown={(e) => startPanelResize('rightDeck', 1, e)}
          className="w-1 shrink-0 cursor-col-resize bg-zinc-900 transition hover:bg-amber-500/60"
          title="Drag to resize Control Deck width"
        />
      )}
    </>
  ) : null;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
      <TopBar
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenQuickJump={() => setQuickJumpOpen(true)}
        onOpenNdi={() => setNdiOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
        onOpenManual={() => setManualOpen(true)}
        onOpenTutorial={() => setTutorialOpen(true)}
        onOpenProfiles={() => setProfilesOpen(true)}
        onCheckUpdates={() => void handleCheckUpdates()}
        ndiStatus={ndiStatus}
        updateAvailable={updateResult?.status === 'update-available'}
        checkingUpdates={checkingUpdates}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {swappedSides ? controlDeckBlock : libraryBlock}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {activeMode === 'show' && (
            <>
              <SlideGrid />
              {layout.showMediaBin && <MediaBin />}
            </>
          )}
          {activeMode === 'reflow' && <ReflowEditor />}
          {activeMode === 'notice-edit' && <NoticeSlideEditor />}
          {activeMode === 'themes' && <ThemeEditor />}
        </main>

        {swappedSides ? libraryBlock : controlDeckBlock}
      </div>

      <DisplaySettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <ProfileLayoutModal open={profilesOpen} onClose={() => setProfilesOpen(false)} />
      <ManualViewerModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        onStartTutorial={() => setTutorialOpen(true)}
      />
      <TutorialOverlay
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onOpenManual={() => setManualOpen(true)}
      />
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
