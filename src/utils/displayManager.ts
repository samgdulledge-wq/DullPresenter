import type { NdiChannelConfig, NdiStatusSnapshot, OutputWindowMode } from '../types/models';
import type {
  DesktopPlatformInfo,
  UpdateCheckResult,
  UpdateDownloadProgress,
} from './updateChecker';

export interface DetectedScreen {
  id: string;
  label: string;
  left: number;
  top: number;
  width: number;
  height: number;
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  isPrimary: boolean;
  isInternal?: boolean;
}

export interface ElectronDesktopAPI {
  isElectron: true;
  platform: string;
  getDisplays: () => Promise<DetectedScreen[]>;
  openOutputWindow: (
    target: 'audience' | 'stage',
    preferredLabel?: string,
    outputMode?: OutputWindowMode,
  ) => Promise<{ opened: boolean; reused?: boolean; fullscreen?: boolean; mode?: OutputWindowMode }>;
  closeOutputWindow: (target: 'audience' | 'stage') => Promise<boolean>;
  toggleFullscreen: () => Promise<boolean>;
  isFullscreen: () => Promise<boolean>;
  getNdiStatus: () => Promise<NdiStatusSnapshot>;
  startNdiOutput: (
    config: NdiChannelConfig,
  ) => Promise<{ ok: boolean; error?: string; status: NdiStatusSnapshot }>;
  stopNdiOutput: (
    target: 'audience' | 'stage',
  ) => Promise<{ ok: boolean; status: NdiStatusSnapshot }>;
  getAppVersion: () => Promise<string>;
  getPlatformInfo?: () => Promise<DesktopPlatformInfo>;
  checkForUpdates: (feedUrl?: string) => Promise<UpdateCheckResult>;
  downloadUpdate?: (
    downloadUrl: string,
    assetName?: string | null,
  ) => Promise<{ ok: boolean; filePath?: string; fileName?: string; cancelled?: boolean; error?: string }>;
  cancelUpdateDownload?: () => Promise<boolean>;
  installUpdate?: (
    filePath: string,
  ) => Promise<{ ok: boolean; mode?: string; message?: string; error?: string }>;
  onUpdateProgress?: (cb: (progress: UpdateDownloadProgress) => void) => () => void;
  openExternalUrl: (url: string) => Promise<boolean>;
}

interface ScreenDetailedLike {
  label?: string;
  left: number;
  top: number;
  width: number;
  height: number;
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  isPrimary: boolean;
  isInternal?: boolean;
}

interface ScreenDetailsLike {
  screens: ScreenDetailedLike[];
  currentScreen: ScreenDetailedLike;
}

declare global {
  interface Window {
    getScreenDetails?: () => Promise<ScreenDetailsLike>;
    electronAPI?: ElectronDesktopAPI;
  }
}

export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);
}

export function supportsWindowManagement(): boolean {
  return (
    isDesktopApp() ||
    (typeof window !== 'undefined' && typeof window.getScreenDetails === 'function')
  );
}

export async function detectConnectedScreens(): Promise<{
  screens: DetectedScreen[];
  supported: boolean;
  permissionDenied: boolean;
}> {
  if (isDesktopApp()) {
    try {
      const screens = await window.electronAPI!.getDisplays();
      return { screens, supported: true, permissionDenied: false };
    } catch {
      // Fall through to web fallback
    }
  }

  if (typeof window === 'undefined' || typeof window.getScreenDetails !== 'function') {
    return {
      screens: [
        {
          id: 'screen-0',
          label: `Primary Display (${window.screen.width}×${window.screen.height})`,
          left: 0,
          top: 0,
          width: window.screen.width,
          height: window.screen.height,
          availLeft: 0,
          availTop: 0,
          availWidth: window.screen.availWidth,
          availHeight: window.screen.availHeight,
          isPrimary: true,
        },
      ],
      supported: false,
      permissionDenied: false,
    };
  }

  try {
    const details = await window.getScreenDetails();
    const screens: DetectedScreen[] = details.screens.map((s, idx) => ({
      id: `screen-${idx}`,
      label:
        s.label?.trim() ||
        `${s.isPrimary ? 'Primary Display' : `External Display ${idx + 1}`} (${s.width}×${s.height})`,
      left: s.left,
      top: s.top,
      width: s.width,
      height: s.height,
      availLeft: s.availLeft,
      availTop: s.availTop,
      availWidth: s.availWidth,
      availHeight: s.availHeight,
      isPrimary: s.isPrimary,
      isInternal: s.isInternal,
    }));
    return { screens, supported: true, permissionDenied: false };
  } catch {
    return {
      screens: [],
      supported: true,
      permissionDenied: true,
    };
  }
}

const openedWindows = new Map<'audience' | 'stage', Window>();

export async function launchOutputWindow(
  target: 'audience' | 'stage',
  preferredLabel?: string,
  outputMode: OutputWindowMode = 'cover-display',
): Promise<boolean> {
  if (isDesktopApp()) {
    const res = await window.electronAPI!.openOutputWindow(target, preferredLabel, outputMode);
    return Boolean(res?.opened);
  }

  const existing = openedWindows.get(target);
  if (existing && !existing.closed) {
    existing.focus();
    return true;
  }

  let preferredScreen: DetectedScreen | null = null;
  if (preferredLabel) {
    const { screens } = await detectConnectedScreens();
    preferredScreen = screens.find((s) => s.label === preferredLabel) ?? null;
  }

  const url = `${window.location.origin}${window.location.pathname}?view=${target}`;
  const windowName = target === 'audience' ? 'DullPresenter_Audience' : 'DullPresenter_Stage';

  let features: string;
  if (preferredScreen && outputMode === 'cover-display') {
    features = [
      `left=${Math.round(preferredScreen.availLeft)}`,
      `top=${Math.round(preferredScreen.availTop)}`,
      `width=${Math.round(preferredScreen.availWidth)}`,
      `height=${Math.round(preferredScreen.availHeight)}`,
      'popup=yes',
      'menubar=no',
      'toolbar=no',
      'location=no',
      'status=no',
    ].join(',');
  } else {
    const width = target === 'audience' ? 1280 : 1024;
    const height = target === 'audience' ? 720 : 640;
    const left = preferredScreen ? Math.round(preferredScreen.availLeft + 80) : target === 'audience' ? 120 : 180;
    const top = preferredScreen ? Math.round(preferredScreen.availTop + 60) : target === 'audience' ? 80 : 140;
    features = `popup=yes,left=${left},top=${top},width=${width},height=${height},menubar=no,toolbar=no,location=no,status=no`;
  }

  const win = window.open(url, windowName, features);
  if (win) {
    openedWindows.set(target, win);
    return true;
  }
  return false;
}

export async function closeOutputWindow(target: 'audience' | 'stage'): Promise<void> {
  if (isDesktopApp()) {
    await window.electronAPI!.closeOutputWindow(target);
    return;
  }
  const existing = openedWindows.get(target);
  if (existing && !existing.closed) {
    existing.close();
  }
  openedWindows.delete(target);
}
