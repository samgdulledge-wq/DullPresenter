import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { compareSemver, parseReleaseManifest, parseSemver } from '../utils/updateChecker';

const require = createRequire(import.meta.url);
const electronUpdater = require('../../electron/updater.cjs') as {
  selectPlatformAsset: (
    assets: Array<{ name: string; browser_download_url: string; size?: number }>,
    platform?: string,
    arch?: string,
    options?: { isPortable?: boolean; preferMacZip?: boolean },
  ) => { name: string; browser_download_url: string; size?: number } | null;
  normalizeFeedResponse: (
    data: Record<string, unknown>,
    platform?: string,
    arch?: string,
    options?: { isPortable?: boolean; preferMacZip?: boolean },
  ) => {
    latestVersion: string | null;
    releaseNotes: string;
    downloadUrl: string | null;
    assetName: string | null;
    assetSize: number | null;
    releasePageUrl: string | null;
  };
};

const SAMPLE_RELEASE_ASSETS = [
  {
    name: 'DullPresenter-Setup-1.2.0.exe',
    size: 92_000_000,
    browser_download_url:
      'https://github.com/samgdulledge-wq/DullPresenter/releases/download/v1.2.0/DullPresenter-Setup-1.2.0.exe',
  },
  {
    name: 'DullPresenter-Portable-1.2.0.exe',
    size: 95_000_000,
    browser_download_url:
      'https://github.com/samgdulledge-wq/DullPresenter/releases/download/v1.2.0/DullPresenter-Portable-1.2.0.exe',
  },
  {
    name: 'DullPresenter-1.2.0-mac-arm64.dmg',
    size: 110_000_000,
    browser_download_url:
      'https://github.com/samgdulledge-wq/DullPresenter/releases/download/v1.2.0/DullPresenter-1.2.0-mac-arm64.dmg',
  },
  {
    name: 'DullPresenter-1.2.0-mac-arm64.zip',
    size: 108_000_000,
    browser_download_url:
      'https://github.com/samgdulledge-wq/DullPresenter/releases/download/v1.2.0/DullPresenter-1.2.0-mac-arm64.zip',
  },
  {
    name: 'DullPresenter-1.2.0-mac-x64.dmg',
    size: 112_000_000,
    browser_download_url:
      'https://github.com/samgdulledge-wq/DullPresenter/releases/download/v1.2.0/DullPresenter-1.2.0-mac-x64.dmg',
  },
  {
    name: 'DullPresenter-1.2.0-mac-x64.zip',
    size: 110_000_000,
    browser_download_url:
      'https://github.com/samgdulledge-wq/DullPresenter/releases/download/v1.2.0/DullPresenter-1.2.0-mac-x64.zip',
  },
];

describe('updateChecker semver & release manifest parsing', () => {
  it('parses and compares semantic versions cleanly', () => {
    expect(parseSemver('v1.2.3')).toEqual({
      major: 1,
      minor: 2,
      patch: 3,
      prerelease: null,
    });
    expect(compareSemver('1.0.1', '1.0.0')).toBe(1);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '1.1.0')).toBe(-1);
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1);
    expect(compareSemver('1.2.0-beta.1', '1.2.0')).toBe(-1);
  });

  it('extracts version, notes, asset metadata, and Windows .exe URL from GitHub Releases JSON', () => {
    const ghRelease = {
      tag_name: 'v1.2.0',
      body: 'Added NDI Alpha Key/Fill and faster bundle export.',
      html_url: 'https://github.com/samgdulledge-wq/DullPresenter/releases/tag/v1.2.0',
      assets: SAMPLE_RELEASE_ASSETS,
    };

    const parsed = parseReleaseManifest(ghRelease, 'win32');
    expect(parsed.latestVersion).toBe('1.2.0');
    expect(parsed.releaseNotes).toContain('NDI Alpha');
    expect(parsed.downloadUrl).toContain('DullPresenter-Setup-1.2.0.exe');
    expect(parsed.assetName).toBe('DullPresenter-Setup-1.2.0.exe');
    expect(parsed.assetSize).toBe(92_000_000);
    expect(parsed.releasePageUrl).toBe(ghRelease.html_url);
  });

  it('extracts macOS .dmg asset URL in browser/PWA manifest parsing', () => {
    const ghRelease = {
      tag_name: 'v1.2.0',
      body: 'Cross-platform Windows and macOS build.',
      html_url: 'https://github.com/samgdulledge-wq/DullPresenter/releases/tag/v1.2.0',
      assets: SAMPLE_RELEASE_ASSETS,
    };

    const parsedMac = parseReleaseManifest(ghRelease, 'darwin');
    expect(parsedMac.downloadUrl).toContain('DullPresenter-1.2.0-mac-arm64.dmg');
    expect(parsedMac.assetName).toBe('DullPresenter-1.2.0-mac-arm64.dmg');
  });

  it('parses simple custom JSON update manifests', () => {
    const custom = {
      version: '1.1.0',
      notes: 'Bug fixes',
      downloadUrl: 'https://example.org/dullpresenter.exe',
    };
    const parsed = parseReleaseManifest(custom);
    expect(parsed).toEqual({
      latestVersion: '1.1.0',
      releaseNotes: 'Bug fixes',
      downloadUrl: 'https://example.org/dullpresenter.exe',
      assetName: null,
      assetSize: null,
      releasePageUrl: null,
    });
  });

  it('selects exact platform/architecture installer in Electron main-process updater', () => {
    // Windows standard installer vs portable exe
    expect(
      electronUpdater.selectPlatformAsset(SAMPLE_RELEASE_ASSETS, 'win32', 'x64', {
        isPortable: false,
      })?.name,
    ).toBe('DullPresenter-Setup-1.2.0.exe');

    expect(
      electronUpdater.selectPlatformAsset(SAMPLE_RELEASE_ASSETS, 'win32', 'x64', {
        isPortable: true,
      })?.name,
    ).toBe('DullPresenter-Portable-1.2.0.exe');

    // macOS Apple Silicon arm64 (.zip when in-place auto-update is supported, .dmg otherwise)
    expect(
      electronUpdater.selectPlatformAsset(SAMPLE_RELEASE_ASSETS, 'darwin', 'arm64', {
        preferMacZip: true,
      })?.name,
    ).toBe('DullPresenter-1.2.0-mac-arm64.zip');

    expect(
      electronUpdater.selectPlatformAsset(SAMPLE_RELEASE_ASSETS, 'darwin', 'arm64', {
        preferMacZip: false,
      })?.name,
    ).toBe('DullPresenter-1.2.0-mac-arm64.dmg');

    // macOS Intel x64
    expect(
      electronUpdater.selectPlatformAsset(SAMPLE_RELEASE_ASSETS, 'darwin', 'x64', {
        preferMacZip: true,
      })?.name,
    ).toBe('DullPresenter-1.2.0-mac-x64.zip');

    expect(
      electronUpdater.selectPlatformAsset(SAMPLE_RELEASE_ASSETS, 'darwin', 'x64', {
        preferMacZip: false,
      })?.name,
    ).toBe('DullPresenter-1.2.0-mac-x64.dmg');

    // normalizeFeedResponse carries size & release page URL through
    const normalized = electronUpdater.normalizeFeedResponse(
      {
        tag_name: 'v1.2.0',
        body: 'Release notes',
        html_url: 'https://github.com/samgdulledge-wq/DullPresenter/releases/tag/v1.2.0',
        assets: SAMPLE_RELEASE_ASSETS,
      },
      'darwin',
      'arm64',
      { preferMacZip: true },
    );
    expect(normalized.latestVersion).toBe('1.2.0');
    expect(normalized.assetName).toBe('DullPresenter-1.2.0-mac-arm64.zip');
    expect(normalized.assetSize).toBe(108_000_000);
    expect(normalized.releasePageUrl).toContain('/releases/tag/v1.2.0');
  });
});
