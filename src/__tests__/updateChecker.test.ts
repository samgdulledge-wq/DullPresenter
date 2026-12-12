import { describe, expect, it } from 'vitest';
import { compareSemver, parseReleaseManifest, parseSemver } from '../utils/updateChecker';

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

  it('extracts version, notes, and Windows .exe asset URL from GitHub Releases JSON', () => {
    const ghRelease = {
      tag_name: 'v1.2.0',
      body: 'Added NDI Alpha Key/Fill and faster bundle export.',
      html_url: 'https://github.com/example/dullpresenter/releases/tag/v1.2.0',
      assets: [
        {
          name: 'DullPresenter-Portable-1.2.0.exe',
          browser_download_url:
            'https://github.com/example/dullpresenter/releases/download/v1.2.0/DullPresenter-Portable-1.2.0.exe',
        },
      ],
    };

    const parsed = parseReleaseManifest(ghRelease, 'win32');
    expect(parsed.latestVersion).toBe('1.2.0');
    expect(parsed.releaseNotes).toContain('NDI Alpha');
    expect(parsed.downloadUrl).toContain('DullPresenter-Portable-1.2.0.exe');
  });

  it('extracts macOS .dmg asset URL when running on macOS', () => {
    const ghRelease = {
      tag_name: 'v1.2.0',
      body: 'Cross-platform Windows and macOS build.',
      html_url: 'https://github.com/example/dullpresenter/releases/tag/v1.2.0',
      assets: [
        {
          name: 'DullPresenter-Portable-1.2.0.exe',
          browser_download_url:
            'https://github.com/example/dullpresenter/releases/download/v1.2.0/DullPresenter-Portable-1.2.0.exe',
        },
        {
          name: 'DullPresenter-1.2.0-mac-arm64.dmg',
          browser_download_url:
            'https://github.com/example/dullpresenter/releases/download/v1.2.0/DullPresenter-1.2.0-mac-arm64.dmg',
        },
      ],
    };

    const parsedMac = parseReleaseManifest(ghRelease, 'darwin');
    expect(parsedMac.downloadUrl).toContain('DullPresenter-1.2.0-mac-arm64.dmg');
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
    });
  });
});
