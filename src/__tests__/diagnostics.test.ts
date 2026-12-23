import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, ensureSeeded, resetSeedGuardForTests } from '../db/database';
import { importMediaFile } from '../db/mediaStore';
import {
  buildGitHubIssueUrl,
  clearDiagnosticLogs,
  collectSystemDiagnostics,
  exportDiagnosticBundle,
  getDiagnosticLogs,
  recordDiagnosticEvent,
} from '../utils/diagnostics';
import { blobToArrayBuffer } from '../utils/hash';
import { GITHUB_REPO_URL } from '../utils/updateChecker';

describe('diagnostics, bug report & feature request packaging', () => {
  beforeEach(async () => {
    clearDiagnosticLogs();
    await db.delete();
    await db.open();
    resetSeedGuardForTests();
    await ensureSeeded();
  });

  it('captures diagnostic error & warning logs and builds pre-filled GitHub Issue URLs', async () => {
    recordDiagnosticEvent('warn', 'Test warning message');
    recordDiagnosticEvent('error', 'Simulated projector disconnect', 'Error: disconnect\n  at test:1:1');

    const logs = getDiagnosticLogs();
    expect(logs).toHaveLength(2);
    expect(logs[1].level).toBe('error');

    const diagnostics = await collectSystemDiagnostics();
    expect(diagnostics.recentErrorCount).toBe(1);
    expect(diagnostics.libraryCounts.songs).toBeGreaterThanOrEqual(3);

    const bugUrl = buildGitHubIssueUrl({
      kind: 'bug',
      title: 'Projector blank on resume',
      description: 'Audience screen stays black after sleep.',
      stepsToReproduce: '1. Put laptop to sleep\n2. Wake up',
      expectedBehavior: 'Audience screen resumes live slide.',
      category: 'Audience / Stage Output',
      includeSystemInfo: true,
      attachedBundleFilename: 'DullPresenter_Diagnostics_test.zip',
      diagnostics,
    });

    expect(bugUrl.startsWith(`${GITHUB_REPO_URL}/issues/new?`)).toBe(true);
    const bugParams = new URL(bugUrl).searchParams;
    expect(bugParams.get('title')).toBe('[Bug] Projector blank on resume');
    expect(bugParams.get('labels')).toBe('bug');
    expect(bugParams.get('body')).toContain('Simulated projector disconnect');
    expect(bugParams.get('body')).toContain('DullPresenter_Diagnostics_test.zip');

    const featureUrl = buildGitHubIssueUrl({
      kind: 'feature',
      title: 'Add lower-third sermon timer',
      description: 'Show a subtle speaker timer in the corner.',
      expectedBehavior: 'Helps speakers finish on time.',
      category: 'Stage Display',
      includeSystemInfo: false,
      diagnostics,
    });
    const featureParams = new URL(featureUrl).searchParams;
    expect(featureParams.get('title')).toBe('[Feature] Add lower-third sermon timer');
    expect(featureParams.get('labels')).toBe('enhancement');
    expect(featureParams.get('body')).not.toContain('## Environment & Diagnostics');
  });

  it('exports a Diagnostic Bundle ZIP containing logs, system diagnostics, app data, and media', async () => {
    recordDiagnosticEvent('error', 'Sample crash trace', 'Stack line 1');

    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 9, 8, 7, 6]);
    const { asset } = await importMediaFile(
      new Blob([pngBytes], { type: 'image/png' }),
      'sunday-banner.png',
      'background-image',
    );

    const { blob, filename, mediaCount } = await exportDiagnosticBundle({
      kind: 'bug',
      title: 'Export check',
      description: 'Verifying app data attachment.',
      includeAppData: true,
      includeMediaFiles: true,
    });

    expect(filename).toMatch(/^DullPresenter_Diagnostics_.*\.zip$/);
    expect(mediaCount).toBe(1);

    const unzipped = unzipSync(new Uint8Array(await blobToArrayBuffer(blob)));
    expect(unzipped['report.md']).toBeDefined();
    expect(unzipped['diagnostics.json']).toBeDefined();
    expect(unzipped['error-log.txt']).toBeDefined();
    expect(unzipped['app-data.json']).toBeDefined();
    expect(unzipped[`media/${asset.id}.png`]).toBeDefined();

    const errorLogText = strFromU8(unzipped['error-log.txt']);
    expect(errorLogText).toContain('Sample crash trace');

    const appData = JSON.parse(strFromU8(unzipped['app-data.json'])) as {
      songs: unknown[];
      noticeDecks: unknown[];
      presentations: unknown[];
      playlists: unknown[];
      mediaAssets: Array<{ id: string }>;
    };
    expect(appData.songs.length).toBeGreaterThanOrEqual(3);
    expect(appData.noticeDecks.length).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(appData.presentations)).toBe(true);
    expect(appData.mediaAssets.some((m) => m.id === asset.id)).toBe(true);
  });
});
