export type SectionGroupType =
  | 'verse'
  | 'chorus'
  | 'pre-chorus'
  | 'bridge'
  | 'tag'
  | 'intro'
  | 'outro'
  | 'other';

export interface LyricSlide {
  id: string;
  text: string;
  notes?: string;
  durationOverrideSeconds?: number;
}

export interface SongSection {
  id: string;
  label: string;
  groupType: SectionGroupType;
  slides: LyricSlide[];
}

export interface SongArrangement {
  id: string;
  name: string;
  sectionIds: string[];
}

export interface Song {
  id: string;
  title: string;
  artist?: string;
  defaultThemeId: string;
  defaultBackgroundId?: string; // Can be a MediaAsset id OR a built-in preset background id ('preset:...')
  loopEnabled?: boolean;
  loopIntervalSeconds?: number;
  sections: SongSection[];
  arrangements: SongArrangement[];
  activeArrangementId: string;
  createdAt: number;
  updatedAt: number;
}

export type FontFamilyKey = 'Inter' | 'Montserrat' | 'Merriweather' | 'Oswald';

export interface LyricTheme {
  id: string;
  name: string;
  fontFamily: FontFamilyKey;
  fontSize: number; // Virtual 1920x1080 px (e.g. 78)
  fontWeight: 400 | 500 | 600 | 700 | 800;
  textColor: string;
  textAlign: 'left' | 'center' | 'right';
  verticalAlign: 'top' | 'middle' | 'bottom';
  lineHeight: number; // e.g., 1.25
  uppercase: boolean;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetY: number;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  paddingX: number; // Virtual px
  paddingY: number; // Virtual px
  scrimEnabled: boolean; // Subtle dark gradient/band behind lyrics for readability
  scrimStyle: 'full' | 'bottom-gradient' | 'pill';
  scrimColor: string;
  scrimOpacity: number; // 0 to 1
  updatedAt: number;
}

export type SlideElementType = 'text' | 'image' | 'shape';

export interface BaseSlideElement {
  id: string;
  type: SlideElementType;
  x: number; // 0..1920
  y: number; // 0..1080
  width: number;
  height: number;
  opacity: number; // 0..1
  rotation?: number;
}

export type SlideTransitionType =
  | 'fade'
  | 'cut'
  | 'push-left'
  | 'push-right'
  | 'push-up'
  | 'push-down'
  | 'wipe-left'
  | 'wipe-right'
  | 'wipe-up'
  | 'wipe-down'
  | 'cover-left'
  | 'cover-right'
  | 'cover-up'
  | 'cover-down'
  | 'zoom'
  | 'split';

export interface SlideTransitionSpec {
  type: SlideTransitionType;
  durationMs: number;
  advanceAfterMs?: number;
}

export type ElementAnimationClass = 'entrance' | 'exit' | 'emphasis';

export type ElementAnimationEffect =
  | 'appear'
  | 'fade'
  | 'fly-left'
  | 'fly-right'
  | 'fly-up'
  | 'fly-down'
  | 'float-up'
  | 'float-down'
  | 'zoom'
  | 'wipe-left'
  | 'wipe-right'
  | 'wipe-up'
  | 'wipe-down'
  | 'split'
  | 'pulse'
  | 'grow'
  | 'spin';

export interface ElementBuildAnimation {
  id: string;
  elementId: string;
  step: number; // 0 = auto on slide entry; 1..N = click-triggered build steps
  trigger: 'onClick' | 'withPrevious' | 'afterPrevious';
  animClass: ElementAnimationClass;
  effect: ElementAnimationEffect;
  durationMs: number;
  delayMs: number;
  paragraphStart?: number;
  paragraphEnd?: number;
}

export interface RichTextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  fontSize?: number;
  fontFamily?: string;
}

export interface RichTextParagraph {
  align?: 'left' | 'center' | 'right';
  bullet?: string;
  spaceAfter?: number;
  runs: RichTextRun[];
}

export interface TextSlideElement extends BaseSlideElement {
  type: 'text';
  text: string;
  paragraphs?: RichTextParagraph[];
  fontFamily: FontFamilyKey | string;
  fontSize: number;
  fontWeight: 400 | 500 | 600 | 700 | 800;
  color: string;
  textAlign: 'left' | 'center' | 'right';
  verticalAlign: 'top' | 'middle' | 'bottom';
  lineHeight: number;
  backgroundColor?: string;
  backgroundOpacity?: number;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  padding?: number;
  shadowEnabled?: boolean;
}

export interface ImageSlideElement extends BaseSlideElement {
  type: 'image';
  mediaId: string;
  objectFit: 'cover' | 'contain';
  borderRadius?: number;
}

export interface ShapeSlideElement extends BaseSlideElement {
  type: 'shape';
  shapeKind?: 'rect' | 'roundRect' | 'ellipse' | 'triangle' | 'line';
  fillColor: string;
  fillOpacity: number;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
}

export type SlideElement = TextSlideElement | ImageSlideElement | ShapeSlideElement;

export interface SlideBackgroundSpec {
  type: 'color' | 'gradient' | 'image' | 'video';
  value: string; // hex color, CSS gradient string, or mediaId
  mediaId?: string;
  animated?: boolean;
}

export interface NoticeSlide {
  id: string;
  name: string;
  background: SlideBackgroundSpec;
  elements: SlideElement[];
  transition?: SlideTransitionSpec;
  animations?: ElementBuildAnimation[];
  durationOverrideSeconds?: number;
  notes?: string;
}

export interface NoticeDeck {
  id: string;
  title: string;
  loopEnabled: boolean;
  loopIntervalSeconds: number;
  slides: NoticeSlide[];
  createdAt: number;
  updatedAt: number;
}

export interface PresentationDeck {
  id: string;
  title: string;
  sourceFilename?: string;
  originalWidth?: number;
  originalHeight?: number;
  loopEnabled?: boolean;
  loopIntervalSeconds?: number;
  slides: NoticeSlide[];
  createdAt: number;
  updatedAt: number;
}

export type MediaCategory =
  | 'background-video'
  | 'background-image'
  | 'foreground-video'
  | 'graphic'
  | 'presentation-asset';

export type MediaFolderRole = 'background' | 'foreground-video';

export type MediaFolderAccent = 'violet' | 'emerald' | 'sky' | 'amber' | 'rose' | 'zinc';

export interface MediaFolder {
  id: string;
  name: string;
  role: MediaFolderRole;
  accentColor: MediaFolderAccent;
  includePresets?: boolean;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  category: MediaCategory;
  folderId?: string;
  mimeType: string;
  fileSize: number;
  contentHash: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  thumbnailDataUrl?: string;
  createdAt: number;
}

export type PlaylistItemType = 'song' | 'notice-deck' | 'presentation' | 'video';

export interface PlaylistItem {
  id: string;
  type: PlaylistItemType;
  refId: string; // songId, noticeDeckId, or mediaAssetId
  labelOverride?: string;
  backgroundOverrideId?: string; // Optional per-service-item motion/image background
  videoEndAction?: VideoEndAction;
}

export interface ServicePlaylist {
  id: string;
  title: string;
  serviceDate?: string;
  items: PlaylistItem[];
  createdAt: number;
  updatedAt: number;
}

export type VideoEndAction = 'clear-to-black' | 'clear-to-background' | 'hold-last-frame' | 'loop';

export interface PresetBackground {
  id: string;
  name: string;
  cssGradient: string;
  animated: boolean;
}

// --- Live Presentation State (Synced over BroadcastChannel) ---

export interface ActiveBackgroundState {
  key: string; // Unique key for A/B crossfade change detection
  type: 'preset' | 'image' | 'video';
  presetId?: string;
  cssGradient?: string;
  animated?: boolean;
  mediaId?: string;
  label: string;
}

export interface ActiveLyricSlidePayload {
  kind: 'lyric';
  key: string;
  songId: string;
  songTitle: string;
  sectionLabel: string;
  sectionGroup: SectionGroupType;
  slideId: string;
  slideIndex: number;
  totalSlides: number;
  text: string;
  notes?: string;
  theme: LyricTheme;
}

export interface ActiveNoticeSlidePayload {
  kind: 'notice';
  key: string;
  deckId: string;
  deckTitle: string;
  slideId: string;
  slideIndex: number;
  totalSlides: number;
  slide: NoticeSlide;
}

export interface ActivePresentationSlidePayload {
  kind: 'presentation';
  key: string;
  deckId: string;
  deckTitle: string;
  slideId: string;
  slideIndex: number;
  totalSlides: number;
  buildStep: number;
  maxBuildStep: number;
  slide: NoticeSlide;
}

export type ActiveSlideState =
  | ActiveLyricSlidePayload
  | ActiveNoticeSlidePayload
  | ActivePresentationSlidePayload;

export interface ActiveForegroundVideoState {
  key: string;
  mediaId: string;
  title: string;
  endAction: VideoEndAction;
  playing: boolean;
  volume: number; // 0..1
  muted: boolean;
  revision: number; // Incremented on explicit restart
}

export interface VideoTelemetry {
  mediaId: string | null;
  currentTime: number;
  duration: number;
  paused: boolean;
  ended: boolean;
  audioUnlocked: boolean;
  updatedAt: number;
}

export interface StageTimerState {
  mode: 'countdown' | 'elapsed';
  durationSeconds: number; // Target for countdown
  running: boolean;
  startedAtMs: number | null; // Epoch ms when last started/resumed
  accumulatedSeconds: number; // Elapsed seconds accumulated prior to current run
}

export type StageLayoutMode =
  | 'classic'
  | 'mirror-both'
  | 'mirror-current'
  | 'speaker-notes';

export interface NextSlidePreview {
  label: string;
  text: string;
  kind: 'lyric' | 'notice' | 'presentation' | 'video' | 'end';
  previewSlide?: ActiveSlideState | null;
  previewBackground?: ActiveBackgroundState | null;
}

export interface LiveOutputState {
  transitionMs: number;
  background: ActiveBackgroundState | null;
  slide: ActiveSlideState | null;
  foregroundVideo: ActiveForegroundVideoState | null;
  nextSlide: NextSlidePreview | null;
  currentItemTitle: string;
  stageAlert: string | null;
  stageTimer: StageTimerState;
  stageLayout: StageLayoutMode;
  audioOutputDeviceId?: string;
  clock24h: boolean;
  updatedAt: number;
}

// --- BroadcastChannel Protocol ---

export type SyncMessage =
  | { type: 'REQUEST_STATE_SYNC'; sender: 'audience' | 'stage' }
  | { type: 'LIVE_STATE_SNAPSHOT'; state: LiveOutputState }
  | {
      type: 'VIDEO_COMMAND';
      command: 'play' | 'pause' | 'seek' | 'restart' | 'volume';
      value?: number;
    }
  | { type: 'VIDEO_TELEMETRY'; telemetry: VideoTelemetry }
  | { type: 'VIDEO_ENDED'; mediaId: string; endAction: VideoEndAction }
  | { type: 'HEARTBEAT_PING'; from: 'operator' }
  | { type: 'HEARTBEAT_PONG'; from: 'audience' | 'stage'; audioUnlocked?: boolean }
  | { type: 'MEDIA_UPDATED' };

export interface NdiChannelConfig {
  target: 'audience' | 'stage';
  sourceName: string;
  width: number;
  height: number;
  fps: number;
  alpha: boolean;
}

export interface NdiChannelStatus extends NdiChannelConfig {
  active: boolean;
  connections: number;
  framesSent: number;
  error: string | null;
}

export interface NdiStatusSnapshot {
  runtimeAvailable: boolean;
  runtimeVersion: string | null;
  dllPath: string | null;
  runtimeError: string | null;
  channels: {
    audience: NdiChannelStatus;
    stage: NdiChannelStatus;
  };
}

export type OutputWindowMode = 'cover-display' | 'windowed';

export type StagePanelVisibility = 'full' | 'minimised' | 'hidden';
export type SlideZoomLevel = 'sm' | 'md' | 'lg';
export type PanelSide = 'left' | 'right';
export type ProfileAvatarColor = 'amber' | 'sky' | 'emerald' | 'violet' | 'rose';

export interface PresenterLayoutConfig {
  showLeftSidebar: boolean;
  leftSidebarWidth: number; // px (220..420)
  librarySplitPercent: number; // % height for Library vs Service Order (28..74)
  showMediaBin: boolean;
  mediaBinCollapsed: boolean;
  mediaBinHeight: number; // px for thumbnail strip (104..260)
  showRightDeck: boolean;
  rightDeckWidth: number; // px (260..440)
  controlDeckSide: PanelSide; // 'right' (default) or 'left'
  stagePanelMode: StagePanelVisibility; // 'full' | 'minimised' | 'hidden'
  showStageTimer: boolean;
  showStageAlert: boolean;
  eventViewMode: 'continuous' | 'focused';
  slideZoom: SlideZoomLevel;
}

export interface UserProfile {
  id: string;
  name: string;
  avatarColor: ProfileAvatarColor;
  layout: PresenterLayoutConfig;
  createdAt: number;
  updatedAt: number;
}

export interface AppSettings {
  id: 'app-settings';
  transitionMs: number;
  clock24h: boolean;
  stageLayout?: StageLayoutMode;
  audioOutputDeviceId?: string;
  audienceScreenLabel?: string;
  stageScreenLabel?: string;
  audienceOutputMode?: OutputWindowMode;
  stageOutputMode?: OutputWindowMode;
  defaultThemeId: string;
  updateFeedUrl?: string;
  ndiAudienceConfig?: NdiChannelConfig;
  ndiStageConfig?: NdiChannelConfig;
  userProfiles?: UserProfile[];
  activeProfileId?: string;
  tutorialCompleted?: boolean;
}

export interface FlattenedSongSlide {
  flatIndex: number;
  sectionIndex: number;
  sectionId: string;
  sectionLabel: string;
  sectionGroup: SectionGroupType;
  slideIndexInSection: number;
  slide: LyricSlide;
}
