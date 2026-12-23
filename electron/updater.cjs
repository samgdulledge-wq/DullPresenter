const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');

const DEFAULT_GITHUB_RELEASES_API =
  'https://api.github.com/repos/samgdulledge-wq/DullPresenter/releases/latest';

function parseSemver(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] || null,
  };
}

function compareSemver(aRaw, bRaw) {
  const a = parseSemver(aRaw);
  const b = parseSemver(bRaw);
  if (!a || !b) return 0;
  if (a.major !== b.major) return a.major > b.major ? 1 : -1;
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;
  if (a.prerelease && !b.prerelease) return -1;
  if (!a.prerelease && b.prerelease) return 1;
  if (a.prerelease && b.prerelease) {
    return a.prerelease.localeCompare(b.prerelease);
  }
  return 0;
}

function detectMacAppBundlePath(execPath = process.execPath) {
  if (!execPath || typeof execPath !== 'string') return null;
  const idx = execPath.indexOf('.app/');
  if (idx === -1) return null;
  return execPath.slice(0, idx + 4);
}

function canInPlaceReplaceMacApp(execPath = process.execPath) {
  const bundlePath = detectMacAppBundlePath(execPath);
  if (!bundlePath) return false;
  // Don't attempt in-place replace when running Electron dev binary inside node_modules
  if (bundlePath.includes('node_modules')) return false;
  const parentDir = path.dirname(bundlePath);
  try {
    fs.accessSync(parentDir, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function selectPlatformAsset(
  assets,
  platform = process.platform,
  arch = process.arch,
  options = {},
) {
  const namedAssets = assets.filter(
    (a) => a && typeof a.name === 'string' && a.browser_download_url,
  );
  if (namedAssets.length === 0) return null;

  const isPortableWin =
    typeof options.isPortable === 'boolean'
      ? options.isPortable
      : Boolean(process.env.PORTABLE_EXECUTABLE_FILE);

  if (platform === 'darwin') {
    const archToken = arch === 'arm64' ? 'arm64' : 'x64';
    const preferZip =
      typeof options.preferMacZip === 'boolean'
        ? options.preferMacZip
        : canInPlaceReplaceMacApp(options.execPath);

    const findZip = () =>
      namedAssets.find(
        (a) => a.name.toLowerCase().includes(archToken) && a.name.toLowerCase().endsWith('.zip'),
      ) ||
      namedAssets.find(
        (a) => a.name.toLowerCase().includes('mac') && a.name.toLowerCase().endsWith('.zip'),
      );

    const findDmg = () =>
      namedAssets.find(
        (a) => a.name.toLowerCase().includes(archToken) && a.name.toLowerCase().endsWith('.dmg'),
      ) || namedAssets.find((a) => a.name.toLowerCase().endsWith('.dmg'));

    return preferZip ? findZip() || findDmg() || null : findDmg() || findZip() || null;
  }

  // Windows: prefer Portable when running as Portable exe, otherwise Setup installer
  if (isPortableWin) {
    return (
      namedAssets.find(
        (a) =>
          a.name.toLowerCase().includes('portable') && a.name.toLowerCase().endsWith('.exe'),
      ) ||
      namedAssets.find(
        (a) => a.name.toLowerCase().includes('setup') && a.name.toLowerCase().endsWith('.exe'),
      ) ||
      namedAssets.find(
        (a) => a.name.toLowerCase().endsWith('.exe') || a.name.toLowerCase().endsWith('.msi'),
      ) ||
      null
    );
  }

  return (
    namedAssets.find(
      (a) => a.name.toLowerCase().includes('setup') && a.name.toLowerCase().endsWith('.exe'),
    ) ||
    namedAssets.find(
      (a) => a.name.toLowerCase().endsWith('.exe') || a.name.toLowerCase().endsWith('.msi'),
    ) ||
    null
  );
}

function normalizeFeedResponse(
  data,
  platform = process.platform,
  arch = process.arch,
  options = {},
) {
  const latestVersion = data.version || data.tag_name || data.name || null;
  const releaseNotes = data.notes || data.body || '';
  const releasePageUrl = data.html_url || null;

  let downloadUrl = data.downloadUrl || null;
  let assetName = data.assetName || null;
  let assetSize = typeof data.assetSize === 'number' ? data.assetSize : null;

  if (!downloadUrl && Array.isArray(data.assets) && data.assets.length > 0) {
    const matchedAsset = selectPlatformAsset(data.assets, platform, arch, options);
    if (matchedAsset?.browser_download_url) {
      downloadUrl = matchedAsset.browser_download_url;
      assetName = matchedAsset.name || null;
      assetSize = typeof matchedAsset.size === 'number' ? matchedAsset.size : null;
    }
  }

  if (!downloadUrl) {
    downloadUrl = releasePageUrl;
  }

  return {
    latestVersion: latestVersion ? String(latestVersion).replace(/^v/i, '') : null,
    releaseNotes: String(releaseNotes || ''),
    downloadUrl,
    assetName,
    assetSize,
    releasePageUrl,
  };
}

async function checkRemoteUpdates(currentVersion, feedUrl) {
  const checkedAt = Date.now();
  const trimmedUrl = (feedUrl || DEFAULT_GITHUB_RELEASES_API).trim();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(trimmedUrl, {
      headers: {
        Accept: 'application/vnd.github+json, application/json',
        'User-Agent': `DullPresenter/${currentVersion}`,
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      if (res.status === 404 && trimmedUrl.includes('api.github.com')) {
        throw new Error(
          'HTTP 404 — no public GitHub Release found yet (make sure the repository is Public and has a published release).',
        );
      }
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    const parsed = normalizeFeedResponse(data);
    if (!parsed.latestVersion) {
      throw new Error('Update feed JSON is missing a "version" or "tag_name" field.');
    }

    const cmp = compareSemver(parsed.latestVersion, currentVersion);
    if (cmp > 0) {
      return {
        status: 'update-available',
        currentVersion,
        latestVersion: parsed.latestVersion,
        releaseNotes: parsed.releaseNotes,
        downloadUrl: parsed.downloadUrl,
        assetName: parsed.assetName,
        assetSize: parsed.assetSize,
        releasePageUrl: parsed.releasePageUrl,
        platform: process.platform,
        arch: process.arch,
        message: `DullPresenter v${parsed.latestVersion} is available (you have v${currentVersion}).`,
        checkedAt,
      };
    }

    return {
      status: 'up-to-date',
      currentVersion,
      latestVersion: parsed.latestVersion,
      releaseNotes: parsed.releaseNotes,
      downloadUrl: parsed.downloadUrl,
      assetName: parsed.assetName,
      assetSize: parsed.assetSize,
      releasePageUrl: parsed.releasePageUrl,
      platform: process.platform,
      arch: process.arch,
      message: `You're up to date on DullPresenter v${currentVersion}.`,
      checkedAt,
    };
  } catch (err) {
    const offline =
      err.name === 'AbortError' ||
      /fetch failed|ENOTFOUND|EAI_AGAIN|ERR_INTERNET_DISCONNECTED|network/i.test(
        String(err.message || err),
      );
    return {
      status: 'error',
      currentVersion,
      latestVersion: null,
      releaseNotes: '',
      downloadUrl: null,
      assetName: null,
      assetSize: null,
      releasePageUrl: null,
      platform: process.platform,
      arch: process.arch,
      message: offline
        ? `Offline — couldn't reach GitHub Releases. Continuing locally on v${currentVersion}.`
        : `Update check failed: ${err.message}`,
      checkedAt,
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function downloadUpdateAsset({ downloadUrl, assetName, tempDir, onProgress, abortSignal }) {
  if (!downloadUrl || !/^https?:\/\//i.test(downloadUrl)) {
    throw new Error('Invalid update download URL.');
  }

  const updatesDir = path.join(tempDir || os.tmpdir(), 'dullpresenter-updates');
  await fsp.mkdir(updatesDir, { recursive: true });

  const urlObj = new URL(downloadUrl);
  const inferredName = path.basename(decodeURIComponent(urlObj.pathname)) || 'DullPresenter-Update';
  const safeName = (assetName || inferredName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const finalPath = path.join(updatesDir, safeName);
  const partPath = `${finalPath}.part`;

  const res = await fetch(downloadUrl, {
    redirect: 'follow',
    headers: {
      'User-Agent': 'DullPresenter-Updater',
      Accept: 'application/octet-stream, */*',
    },
    signal: abortSignal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Download failed (HTTP ${res.status} ${res.statusText})`);
  }

  const totalBytes = Number(res.headers.get('content-length') || 0);
  let downloadedBytes = 0;
  let lastEmit = 0;

  const writer = fs.createWriteStream(partPath);
  const reader = res.body.getReader();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        downloadedBytes += value.byteLength;
        const ok = writer.write(Buffer.from(value));
        if (!ok) {
          await new Promise((resolve) => writer.once('drain', resolve));
        }
        const now = Date.now();
        if (now - lastEmit >= 120) {
          lastEmit = now;
          onProgress?.({
            phase: 'downloading',
            downloadedBytes,
            totalBytes,
            percent: totalBytes > 0 ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)) : 0,
            fileName: safeName,
          });
        }
      }
    }

    await new Promise((resolve, reject) => {
      writer.on('finish', resolve);
      writer.on('error', reject);
      writer.end();
    });

    await fsp.rm(finalPath, { force: true });
    await fsp.rename(partPath, finalPath);

    onProgress?.({
      phase: 'ready',
      downloadedBytes,
      totalBytes: totalBytes || downloadedBytes,
      percent: 100,
      fileName: safeName,
      filePath: finalPath,
    });

    return {
      ok: true,
      filePath: finalPath,
      fileName: safeName,
      totalBytes: totalBytes || downloadedBytes,
    };
  } catch (err) {
    writer.destroy();
    await fsp.rm(partPath, { force: true }).catch(() => {});
    throw err;
  }
}

async function installDownloadedUpdate({ filePath, shell, quitApp }) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error('Downloaded update file not found on disk.');
  }

  const lower = filePath.toLowerCase();

  if (process.platform === 'win32') {
    if (lower.endsWith('.exe')) {
      const isPortable = path.basename(lower).includes('portable');
      if (isPortable) {
        // Reveal portable exe so user can also move it, and launch it directly
        shell.showItemInFolder(filePath);
      }
      const child = spawn(filePath, [], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
      setTimeout(() => quitApp(), 500);
      return {
        ok: true,
        mode: isPortable ? 'windows-portable' : 'windows-installer',
        message: isPortable
          ? 'Launching new Portable DullPresenter and closing this version...'
          : 'Launching DullPresenter Setup installer and closing this app...',
      };
    }

    const errMsg = await shell.openPath(filePath);
    if (errMsg) throw new Error(errMsg);
    setTimeout(() => quitApp(), 500);
    return {
      ok: true,
      mode: 'windows-open',
      message: 'Opened installer — closing DullPresenter to complete update.',
    };
  }

  if (process.platform === 'darwin') {
    try {
      execFileSync('xattr', ['-cr', filePath], { stdio: 'ignore' });
    } catch {
      // Non-fatal if no extended attributes are present
    }

    const currentBundle = detectMacAppBundlePath(process.execPath);
    if (lower.endsWith('.zip') && currentBundle && canInPlaceReplaceMacApp(process.execPath)) {
      const scriptPath = path.join(os.tmpdir(), `dullpresenter-update-${Date.now()}.sh`);
      const scriptBody = `#!/bin/bash
set -e
PID="$1"
ZIP_FILE="$2"
TARGET_APP="$3"
STAGE_DIR=$(mktemp -d)

for _ in $(seq 1 30); do
  if ! kill -0 "$PID" 2>/dev/null; then
    break
  fi
  sleep 0.5
done

ditto -xk "$ZIP_FILE" "$STAGE_DIR"
NEW_APP=$(find "$STAGE_DIR" -maxdepth 2 -name "*.app" -type d | head -n 1)
if [ -n "$NEW_APP" ]; then
  BACKUP_APP="\${TARGET_APP}.old"
  rm -rf "$BACKUP_APP"
  mv "$TARGET_APP" "$BACKUP_APP"
  if mv "$NEW_APP" "$TARGET_APP"; then
    xattr -cr "$TARGET_APP" 2>/dev/null || true
    rm -rf "$BACKUP_APP"
    open "$TARGET_APP"
  else
    mv "$BACKUP_APP" "$TARGET_APP" || true
  fi
fi
rm -rf "$STAGE_DIR" "$ZIP_FILE" "$0"
`;
      await fsp.writeFile(scriptPath, scriptBody, { mode: 0o755 });
      const child = spawn('/bin/bash', [scriptPath, String(process.pid), filePath, currentBundle], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
      setTimeout(() => quitApp(), 350);
      return {
        ok: true,
        mode: 'macos-auto-replace',
        message: 'Installing update and relaunching DullPresenter...',
      };
    }

    // Fallback: mount DMG or reveal ZIP cleanly
    const errMsg = await shell.openPath(filePath);
    if (errMsg) throw new Error(errMsg);
    return {
      ok: true,
      mode: 'macos-dmg',
      message: 'Opened macOS installer disk image — drag DullPresenter into Applications.',
    };
  }

  const errMsg = await shell.openPath(filePath);
  if (errMsg) throw new Error(errMsg);
  return { ok: true, mode: 'generic', message: 'Opened downloaded update package.' };
}

module.exports = {
  DEFAULT_GITHUB_RELEASES_API,
  parseSemver,
  compareSemver,
  selectPlatformAsset,
  normalizeFeedResponse,
  checkRemoteUpdates,
  downloadUpdateAsset,
  installDownloadedUpdate,
};
