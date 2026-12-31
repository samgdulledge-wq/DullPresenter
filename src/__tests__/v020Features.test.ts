import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it } from 'vitest';
import { TUTORIAL_STEPS } from '../components/operator/TutorialOverlay';
import { db, ensureSeeded, resetSeedGuardForTests } from '../db/database';
import { useLibraryStore } from '../store/useLibraryStore';
import { DND_MIME, isInternalAppDrag } from '../utils/dnd';
import { APP_VERSION, compareSemver } from '../utils/updateChecker';
import { getActiveUserProfile, getNormalizedProfiles } from '../utils/userProfiles';

const require = createRequire(import.meta.url);
const pkg = require('../../package.json') as { version: string };

describe('v0.2.0 features: 0.x versioning, profiles, stage hide/minimise, DnD guard & tutorial', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    resetSeedGuardForTests();
    await ensureSeeded();
    useLibraryStore.setState({ ready: false });
    await useLibraryStore.getState().initialize();
  });

  it('uses consistent 0.x pre-1.0 versioning across package.json and updateChecker', () => {
    expect(APP_VERSION).toMatch(/^0\.\d+\.\d+$/);
    expect(pkg.version).toBe(APP_VERSION);
    expect(compareSemver('0.2.1', '0.2.0')).toBe(1);
    expect(compareSemver('0.3.0', '0.2.0')).toBe(1);
  });

  it('identifies internal app drags so Media Bin drops inside the same bin never copy files', () => {
    const internalMediaDt = { types: [DND_MIME.MEDIA_ID, DND_MIME.BACKGROUND, 'Files'] } as unknown as DataTransfer;
    const internalPresetDt = { types: [DND_MIME.BACKGROUND] } as unknown as DataTransfer;
    const externalOsFileDt = { types: ['Files'] } as unknown as DataTransfer;

    expect(isInternalAppDrag(internalMediaDt)).toBe(true);
    expect(isInternalAppDrag(internalPresetDt)).toBe(true);
    expect(isInternalAppDrag(externalOsFileDt)).toBe(false);
    expect(isInternalAppDrag(null)).toBe(false);
  });

  it('supports multiple customisable user profiles while sharing all church songs, notices & services', async () => {
    const store = useLibraryStore.getState();
    const initialSongCount = store.songs.length;
    const initialDeckCount = store.noticeDecks.length;
    const initialPlaylistCount = store.playlists.length;

    // Default profile exists immediately
    const defaultProfile = getActiveUserProfile(store.settings);
    expect(defaultProfile.layout.stagePanelMode).toBe('full');

    // Create a second operator profile with Clean Projection (Stage removed)
    const samProfile = await store.createUserProfile('Sam', 'clean-projection', 'emerald');
    expect(samProfile.layout.stagePanelMode).toBe('hidden');
    expect(getActiveUserProfile(useLibraryStore.getState().settings).id).toBe(samProfile.id);

    // Customise Sam's layout (swap control deck to left, change widths)
    await useLibraryStore.getState().updateActiveProfileLayout({
      controlDeckSide: 'left',
      leftSidebarWidth: 320,
      stagePanelMode: 'minimised',
    });

    // Create a song while on Sam's profile
    await useLibraryStore.getState().createSong('Shared Worship Song');

    // Switch back to Default profile -> layout reverts to Default's preferences,
    // while ALL church files (including Sam's new song!) remain visible
    await useLibraryStore.getState().switchUserProfile(defaultProfile.id);
    const afterSwitch = useLibraryStore.getState();
    const activeAfterSwitch = getActiveUserProfile(afterSwitch.settings);

    expect(activeAfterSwitch.id).toBe(defaultProfile.id);
    expect(activeAfterSwitch.layout.stagePanelMode).toBe('full');
    expect(activeAfterSwitch.layout.controlDeckSide).toBe('right');
    expect(afterSwitch.songs.length).toBe(initialSongCount + 1);
    expect(afterSwitch.noticeDecks.length).toBe(initialDeckCount);
    expect(afterSwitch.playlists.length).toBe(initialPlaylistCount);

    // Switch back to Sam -> Sam's customisations persisted
    await useLibraryStore.getState().switchUserProfile(samProfile.id);
    const samReloaded = getActiveUserProfile(useLibraryStore.getState().settings);
    expect(samReloaded.layout.stagePanelMode).toBe('minimised');
    expect(samReloaded.layout.controlDeckSide).toBe('left');
    expect(samReloaded.layout.leftSidebarWidth).toBe(320);

    // Delete Sam's profile -> falls back to Default without deleting any songs/files
    await useLibraryStore.getState().deleteUserProfile(samProfile.id);
    const remainingProfiles = getNormalizedProfiles(useLibraryStore.getState().settings);
    expect(remainingProfiles).toHaveLength(1);
    expect(useLibraryStore.getState().songs.length).toBe(initialSongCount + 1);
  });

  it('tracks first-time interactive tutorial completion and defines multi-step tour', async () => {
    expect(TUTORIAL_STEPS.length).toBeGreaterThanOrEqual(8);
    expect(useLibraryStore.getState().settings.tutorialCompleted).toBeFalsy();

    await useLibraryStore.getState().setTutorialCompleted(true);
    expect(useLibraryStore.getState().settings.tutorialCompleted).toBe(true);

    const persisted = await db.settings.get('app-settings');
    expect(persisted?.tutorialCompleted).toBe(true);
  });
});
