import type {
  AppSettings,
  LyricTheme,
  MediaFolder,
  NoticeDeck,
  PresetBackground,
  ServicePlaylist,
  Song,
} from '../types/models';
import { parseReflowLyrics } from './reflowParser';

export const PRESET_BACKGROUNDS: PresetBackground[] = [
  {
    id: 'preset:midnight-worship',
    name: 'Midnight Worship',
    cssGradient: 'linear-gradient(135deg, #090d1e 0%, #172554 45%, #312e81 100%)',
    animated: true,
  },
  {
    id: 'preset:golden-dawn',
    name: 'Golden Dawn',
    cssGradient: 'linear-gradient(135deg, #1c1917 0%, #78350f 48%, #b45309 100%)',
    animated: true,
  },
  {
    id: 'preset:deep-teal',
    name: 'Sanctuary Teal',
    cssGradient: 'linear-gradient(135deg, #042f2e 0%, #115e59 50%, #0f172a 100%)',
    animated: true,
  },
  {
    id: 'preset:velvet-dusk',
    name: 'Velvet Dusk',
    cssGradient: 'linear-gradient(135deg, #1e1b4b 0%, #581c87 50%, #831843 100%)',
    animated: true,
  },
  {
    id: 'preset:charcoal-minimal',
    name: 'Charcoal Minimal',
    cssGradient: 'radial-gradient(circle at 50% 35%, #27272a 0%, #09090b 85%)',
    animated: false,
  },
  {
    id: 'preset:emerald-light',
    name: 'Emerald Light',
    cssGradient: 'linear-gradient(135deg, #052e16 0%, #14532d 50%, #064e3b 100%)',
    animated: true,
  },
];

export const DEFAULT_THEMES: LyricTheme[] = [
  {
    id: 'theme_classic_center',
    name: 'Centered Worship',
    fontFamily: 'Montserrat',
    fontSize: 80,
    fontWeight: 700,
    textColor: '#ffffff',
    textAlign: 'center',
    verticalAlign: 'middle',
    lineHeight: 1.32,
    uppercase: false,
    shadowEnabled: true,
    shadowColor: 'rgba(0,0,0,0.85)',
    shadowBlur: 24,
    shadowOffsetY: 6,
    strokeEnabled: false,
    strokeColor: '#000000',
    strokeWidth: 2,
    paddingX: 160,
    paddingY: 110,
    scrimEnabled: true,
    scrimStyle: 'full',
    scrimColor: '#000000',
    scrimOpacity: 0.22,
    updatedAt: Date.now(),
  },
  {
    id: 'theme_bold_upper',
    name: 'Bold Modern (Caps)',
    fontFamily: 'Oswald',
    fontSize: 92,
    fontWeight: 700,
    textColor: '#ffffff',
    textAlign: 'center',
    verticalAlign: 'middle',
    lineHeight: 1.25,
    uppercase: true,
    shadowEnabled: true,
    shadowColor: 'rgba(0,0,0,0.9)',
    shadowBlur: 28,
    shadowOffsetY: 8,
    strokeEnabled: true,
    strokeColor: 'rgba(0,0,0,0.65)',
    strokeWidth: 2,
    paddingX: 140,
    paddingY: 100,
    scrimEnabled: true,
    scrimStyle: 'full',
    scrimColor: '#000000',
    scrimOpacity: 0.25,
    updatedAt: Date.now(),
  },
  {
    id: 'theme_lower_third',
    name: 'Lower Third',
    fontFamily: 'Inter',
    fontSize: 64,
    fontWeight: 600,
    textColor: '#ffffff',
    textAlign: 'center',
    verticalAlign: 'bottom',
    lineHeight: 1.3,
    uppercase: false,
    shadowEnabled: true,
    shadowColor: 'rgba(0,0,0,0.9)',
    shadowBlur: 18,
    shadowOffsetY: 4,
    strokeEnabled: false,
    strokeColor: '#000000',
    strokeWidth: 2,
    paddingX: 140,
    paddingY: 72,
    scrimEnabled: true,
    scrimStyle: 'bottom-gradient',
    scrimColor: '#000000',
    scrimOpacity: 0.72,
    updatedAt: Date.now(),
  },
  {
    id: 'theme_warm_serif',
    name: 'Hymn Serif',
    fontFamily: 'Merriweather',
    fontSize: 72,
    fontWeight: 700,
    textColor: '#fef3c7',
    textAlign: 'center',
    verticalAlign: 'middle',
    lineHeight: 1.4,
    uppercase: false,
    shadowEnabled: true,
    shadowColor: 'rgba(0,0,0,0.85)',
    shadowBlur: 22,
    shadowOffsetY: 6,
    strokeEnabled: false,
    strokeColor: '#000000',
    strokeWidth: 2,
    paddingX: 170,
    paddingY: 110,
    scrimEnabled: true,
    scrimStyle: 'full',
    scrimColor: '#09090b',
    scrimOpacity: 0.28,
    updatedAt: Date.now(),
  },
];

export function createStarterSongs(): Song[] {
  const now = Date.now();

  const amazingSections = parseReflowLyrics(`[Verse 1]
Amazing grace, how sweet the sound
That saved a wretch like me

I once was lost, but now am found
Was blind, but now I see

[Verse 2]
'Twas grace that taught my heart to fear
And grace my fears relieved

How precious did that grace appear
The hour I first believed

[Chorus]
My chains are gone, I've been set free
My God, my Savior has ransomed me

And like a flood His mercy reigns
Unending love, amazing grace

[Verse 3]
When we've been there ten thousand years
Bright shining as the sun

We've no less days to sing God's praise
Than when we first begun`);

  const visionSections = parseReflowLyrics(`[Verse 1]
Be Thou my Vision, O Lord of my heart
Naught be all else to me, save that Thou art

Thou my best thought, by day or by night
Waking or sleeping, Thy presence my light

[Verse 2]
Be Thou my Wisdom, and Thou my true Word
I ever with Thee and Thou with me, Lord

Thou my great Father, and I Thy true son
Thou in me dwelling, and I with Thee one

[Verse 3]
High King of heaven, my victory won
May I reach heaven's joys, O bright heaven's Sun

Heart of my own heart, whatever befall
Still be my Vision, O Ruler of all`);

  const greatSections = parseReflowLyrics(`[Verse 1]
O Lord my God, when I in awesome wonder
Consider all the worlds Thy hands have made

I see the stars, I hear the rolling thunder
Thy power throughout the universe displayed

[Chorus]
Then sings my soul, my Savior God, to Thee
How great Thou art, how great Thou art

Then sings my soul, my Savior God, to Thee
How great Thou art, how great Thou art

[Verse 2]
And when I think that God, His Son not sparing
Sent Him to die, I scarce can take it in

That on the cross, my burden gladly bearing
He bled and died to take away my sin`);

  return [
    {
      id: 'song_amazing_grace',
      title: 'Amazing Grace',
      artist: 'John Newton (Public Domain)',
      defaultThemeId: 'theme_classic_center',
      defaultBackgroundId: 'preset:midnight-worship',
      sections: amazingSections,
      arrangements: [
        {
          id: 'arr_ag_master',
          name: 'Sunday Full',
          sectionIds: [
            amazingSections[0].id,
            amazingSections[1].id,
            amazingSections[2].id,
            amazingSections[3].id,
            amazingSections[2].id,
          ],
        },
        {
          id: 'arr_ag_short',
          name: 'Short (No V2)',
          sectionIds: [amazingSections[0].id, amazingSections[2].id, amazingSections[3].id],
        },
      ],
      activeArrangementId: 'arr_ag_master',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'song_be_thou_my_vision',
      title: 'Be Thou My Vision',
      artist: 'Traditional Irish Hymn (Public Domain)',
      defaultThemeId: 'theme_warm_serif',
      defaultBackgroundId: 'preset:golden-dawn',
      sections: visionSections,
      arrangements: [
        {
          id: 'arr_btmv_master',
          name: 'Standard',
          sectionIds: visionSections.map((s) => s.id),
        },
      ],
      activeArrangementId: 'arr_btmv_master',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'song_how_great_thou_art',
      title: 'How Great Thou Art',
      artist: 'Carl Boberg / Stuart Hine',
      defaultThemeId: 'theme_bold_upper',
      defaultBackgroundId: 'preset:velvet-dusk',
      sections: greatSections,
      arrangements: [
        {
          id: 'arr_hgta_master',
          name: 'Standard',
          sectionIds: [
            greatSections[0].id,
            greatSections[1].id,
            greatSections[2].id,
            greatSections[1].id,
          ],
        },
      ],
      activeArrangementId: 'arr_hgta_master',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createStarterNoticeDeck(): NoticeDeck {
  const now = Date.now();
  return {
    id: 'deck_sunday_notices',
    title: 'Weekly Church Notices',
    loopEnabled: true,
    loopIntervalSeconds: 8,
    slides: [
      {
        id: 'notice_welcome',
        name: 'Welcome Slide',
        background: {
          type: 'gradient',
          value: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #0c4a6e 100%)',
        },
        elements: [
          {
            id: 'el_w_card',
            type: 'shape',
            x: 180,
            y: 250,
            width: 1560,
            height: 580,
            opacity: 1,
            fillColor: '#09090b',
            fillOpacity: 0.45,
            borderColor: '#38bdf8',
            borderWidth: 3,
            borderRadius: 36,
          },
          {
            id: 'el_w_eyebrow',
            type: 'text',
            x: 260,
            y: 330,
            width: 1400,
            height: 80,
            opacity: 1,
            text: 'SUNDAY MORNING GATHERING',
            fontFamily: 'Montserrat',
            fontSize: 36,
            fontWeight: 700,
            color: '#38bdf8',
            textAlign: 'center',
            verticalAlign: 'middle',
            lineHeight: 1.2,
          },
          {
            id: 'el_w_title',
            type: 'text',
            x: 240,
            y: 430,
            width: 1440,
            height: 170,
            opacity: 1,
            text: 'Welcome Home!',
            fontFamily: 'Montserrat',
            fontSize: 112,
            fontWeight: 800,
            color: '#ffffff',
            textAlign: 'center',
            verticalAlign: 'middle',
            lineHeight: 1.1,
            shadowEnabled: true,
          },
          {
            id: 'el_w_sub',
            type: 'text',
            x: 280,
            y: 620,
            width: 1360,
            height: 130,
            opacity: 0.92,
            text: 'So glad you are with us today. Tea & coffee served in the hall after the service.',
            fontFamily: 'Inter',
            fontSize: 42,
            fontWeight: 500,
            color: '#e4e4e7',
            textAlign: 'center',
            verticalAlign: 'middle',
            lineHeight: 1.35,
          },
        ],
      },
      {
        id: 'notice_midweek',
        name: 'Midweek Prayer & Groups',
        background: {
          type: 'gradient',
          value: 'linear-gradient(135deg, #18181b 0%, #451a03 55%, #78350f 100%)',
        },
        elements: [
          {
            id: 'el_m_badge',
            type: 'text',
            x: 160,
            y: 160,
            width: 560,
            height: 76,
            opacity: 1,
            text: 'THIS WEDNESDAY • 7:30 PM',
            fontFamily: 'Montserrat',
            fontSize: 32,
            fontWeight: 700,
            color: '#09090b',
            textAlign: 'center',
            verticalAlign: 'middle',
            lineHeight: 1.1,
            backgroundColor: '#f59e0b',
            backgroundOpacity: 1,
            borderRadius: 999,
            padding: 16,
          },
          {
            id: 'el_m_heading',
            type: 'text',
            x: 160,
            y: 290,
            width: 1600,
            height: 170,
            opacity: 1,
            text: 'Midweek Prayer & Connect Groups',
            fontFamily: 'Montserrat',
            fontSize: 82,
            fontWeight: 800,
            color: '#ffffff',
            textAlign: 'left',
            verticalAlign: 'middle',
            lineHeight: 1.15,
            shadowEnabled: true,
          },
          {
            id: 'el_m_body',
            type: 'text',
            x: 160,
            y: 500,
            width: 1520,
            height: 280,
            opacity: 0.95,
            text: 'Join us in the Main Hall or in local homes across town for worship, scripture discussion, and prayer for our community.\n\nSign up at the Welcome Desk after the service.',
            fontFamily: 'Inter',
            fontSize: 44,
            fontWeight: 400,
            color: '#fef3c7',
            textAlign: 'left',
            verticalAlign: 'top',
            lineHeight: 1.45,
          },
        ],
      },
      {
        id: 'notice_youth',
        name: 'Youth Friday Night',
        background: {
          type: 'gradient',
          value: 'linear-gradient(135deg, #064e3b 0%, #0f766e 50%, #164e63 100%)',
        },
        elements: [
          {
            id: 'el_y_title',
            type: 'text',
            x: 180,
            y: 260,
            width: 1560,
            height: 180,
            opacity: 1,
            text: 'FRIDAY NIGHT YOUTH',
            fontFamily: 'Oswald',
            fontSize: 118,
            fontWeight: 700,
            color: '#ffffff',
            textAlign: 'center',
            verticalAlign: 'middle',
            lineHeight: 1.1,
            shadowEnabled: true,
          },
          {
            id: 'el_y_info',
            type: 'text',
            x: 240,
            y: 480,
            width: 1440,
            height: 180,
            opacity: 1,
            text: 'Ages 11–18 • Games, Pizza & Hangout\nFriday 7:00 PM – 9:00 PM in the Youth Lounge',
            fontFamily: 'Inter',
            fontSize: 48,
            fontWeight: 600,
            color: '#ccfbf1',
            textAlign: 'center',
            verticalAlign: 'middle',
            lineHeight: 1.5,
          },
        ],
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export function createStarterPlaylist(): ServicePlaylist {
  const now = Date.now();
  return {
    id: 'playlist_sunday_demo',
    title: 'Sunday Morning Service',
    serviceDate: new Date().toISOString().slice(0, 10),
    items: [
      {
        id: 'pli_1',
        type: 'notice-deck',
        refId: 'deck_sunday_notices',
      },
      {
        id: 'pli_2',
        type: 'song',
        refId: 'song_amazing_grace',
        backgroundOverrideId: 'preset:midnight-worship',
      },
      {
        id: 'pli_3',
        type: 'song',
        refId: 'song_how_great_thou_art',
        backgroundOverrideId: 'preset:velvet-dusk',
      },
      {
        id: 'pli_4',
        type: 'song',
        refId: 'song_be_thou_my_vision',
        backgroundOverrideId: 'preset:golden-dawn',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export const DEFAULT_MEDIA_FOLDERS: MediaFolder[] = [
  {
    id: 'folder_lyric_backgrounds',
    name: 'Lyric Backgrounds',
    role: 'background',
    accentColor: 'violet',
    includePresets: true,
    order: 0,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 'folder_notice_graphics',
    name: 'Notices Graphics',
    role: 'background',
    accentColor: 'emerald',
    includePresets: false,
    order: 1,
    createdAt: 2,
    updatedAt: 2,
  },
  {
    id: 'folder_preach_slides',
    name: 'Preach Slides',
    role: 'background',
    accentColor: 'sky',
    includePresets: false,
    order: 2,
    createdAt: 3,
    updatedAt: 3,
  },
  {
    id: 'folder_foreground_videos',
    name: 'Foreground Videos',
    role: 'foreground-video',
    accentColor: 'amber',
    includePresets: false,
    order: 3,
    createdAt: 4,
    updatedAt: 4,
  },
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'app-settings',
  transitionMs: 450,
  clock24h: false,
  stageLayout: 'classic',
  defaultThemeId: 'theme_classic_center',
  updateFeedUrl: 'https://api.github.com/repos/samgdulledge-wq/DullPresenter/releases/latest',
};
