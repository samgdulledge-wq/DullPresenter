import type {
  AppSettings,
  PresenterLayoutConfig,
  ProfileAvatarColor,
  UserProfile,
} from '../types/models';
import { createId } from './hash';

export const DEFAULT_PROFILE_ID = 'profile_default';

export const DEFAULT_LAYOUT_CONFIG: PresenterLayoutConfig = {
  showLeftSidebar: true,
  leftSidebarWidth: 280,
  librarySplitPercent: 48,
  showMediaBin: true,
  mediaBinCollapsed: false,
  mediaBinHeight: 128,
  showRightDeck: true,
  rightDeckWidth: 316,
  controlDeckSide: 'right',
  stagePanelMode: 'full',
  showStageTimer: true,
  showStageAlert: true,
  eventViewMode: 'continuous',
  slideZoom: 'md',
};

export type LayoutPresetId = 'standard' | 'clean-projection' | 'wide-event' | 'left-hand';

export interface LayoutPresetMeta {
  id: LayoutPresetId;
  name: string;
  description: string;
  layout: PresenterLayoutConfig;
}

export const LAYOUT_PRESETS: LayoutPresetMeta[] = [
  {
    id: 'standard',
    name: 'Standard Studio',
    description: 'Full Library & Service Order, Continuous Event View, Media Bin, and Stage Display.',
    layout: { ...DEFAULT_LAYOUT_CONFIG },
  },
  {
    id: 'clean-projection',
    name: 'Clean Projection (No Stage)',
    description: 'Removes Stage Display info for a cleaner Control Deck focused purely on Audience Output.',
    layout: {
      ...DEFAULT_LAYOUT_CONFIG,
      stagePanelMode: 'hidden',
      showStageTimer: false,
      showStageAlert: false,
      rightDeckWidth: 300,
    },
  },
  {
    id: 'wide-event',
    name: 'Wide Event Grid',
    description: 'Maximises space for lyrics & cues: compact sidebars, minimised Stage info, collapsed Media Bin.',
    layout: {
      ...DEFAULT_LAYOUT_CONFIG,
      leftSidebarWidth: 244,
      rightDeckWidth: 278,
      mediaBinCollapsed: true,
      stagePanelMode: 'minimised',
      slideZoom: 'sm',
    },
  },
  {
    id: 'left-hand',
    name: 'Control Deck on Left',
    description: 'Swaps panels so Audience Preview & Clear Bar sit on the left and Library/Service on the right.',
    layout: {
      ...DEFAULT_LAYOUT_CONFIG,
      controlDeckSide: 'left',
    },
  },
];

export const PROFILE_AVATAR_STYLES: Record<
  ProfileAvatarColor,
  { dot: string; badgeBg: string; badgeText: string; ring: string }
> = {
  amber: {
    dot: 'bg-amber-400',
    badgeBg: 'bg-amber-500/15',
    badgeText: 'text-amber-300',
    ring: 'ring-amber-400/50',
  },
  sky: {
    dot: 'bg-sky-400',
    badgeBg: 'bg-sky-500/15',
    badgeText: 'text-sky-300',
    ring: 'ring-sky-400/50',
  },
  emerald: {
    dot: 'bg-emerald-400',
    badgeBg: 'bg-emerald-500/15',
    badgeText: 'text-emerald-300',
    ring: 'ring-emerald-400/50',
  },
  violet: {
    dot: 'bg-violet-400',
    badgeBg: 'bg-violet-500/15',
    badgeText: 'text-violet-300',
    ring: 'ring-violet-400/50',
  },
  rose: {
    dot: 'bg-rose-400',
    badgeBg: 'bg-rose-500/15',
    badgeText: 'text-rose-300',
    ring: 'ring-rose-400/50',
  },
};

export function clampLayoutConfig(
  input?: Partial<PresenterLayoutConfig> | null,
): PresenterLayoutConfig {
  const merged = { ...DEFAULT_LAYOUT_CONFIG, ...(input ?? {}) };
  return {
    ...merged,
    leftSidebarWidth: Math.max(210, Math.min(440, Math.round(merged.leftSidebarWidth))),
    librarySplitPercent: Math.max(24, Math.min(76, Math.round(merged.librarySplitPercent))),
    mediaBinHeight: Math.max(96, Math.min(280, Math.round(merged.mediaBinHeight))),
    rightDeckWidth: Math.max(250, Math.min(440, Math.round(merged.rightDeckWidth))),
    controlDeckSide: merged.controlDeckSide === 'left' ? 'left' : 'right',
    stagePanelMode:
      merged.stagePanelMode === 'minimised' || merged.stagePanelMode === 'hidden'
        ? merged.stagePanelMode
        : 'full',
    eventViewMode: merged.eventViewMode === 'focused' ? 'focused' : 'continuous',
    slideZoom:
      merged.slideZoom === 'sm' || merged.slideZoom === 'lg' ? merged.slideZoom : 'md',
  };
}

export function createDefaultUserProfile(): UserProfile {
  const now = Date.now();
  return {
    id: DEFAULT_PROFILE_ID,
    name: 'Default',
    avatarColor: 'amber',
    layout: { ...DEFAULT_LAYOUT_CONFIG },
    createdAt: now,
    updatedAt: now,
  };
}

export function createUserProfileObject(
  name: string,
  presetId: LayoutPresetId = 'standard',
  avatarColor: ProfileAvatarColor = 'sky',
): UserProfile {
  const preset = LAYOUT_PRESETS.find((p) => p.id === presetId) ?? LAYOUT_PRESETS[0];
  const now = Date.now();
  return {
    id: createId('profile'),
    name: name.trim() || 'Operator',
    avatarColor,
    layout: clampLayoutConfig(preset.layout),
    createdAt: now,
    updatedAt: now,
  };
}

export function getNormalizedProfiles(settings: AppSettings): UserProfile[] {
  const existing = settings.userProfiles;
  if (!existing || existing.length === 0) {
    return [createDefaultUserProfile()];
  }
  return existing.map((p) => ({
    ...p,
    layout: clampLayoutConfig(p.layout),
  }));
}

export function getActiveUserProfile(settings: AppSettings): UserProfile {
  const profiles = getNormalizedProfiles(settings);
  return profiles.find((p) => p.id === settings.activeProfileId) ?? profiles[0];
}
