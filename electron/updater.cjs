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

function selectPlatformAsset(assets, platform = process.platform, arch = process.arch) {
  const namedAssets = assets.filter((a) => a && typeof a.name === 'string' && a.browser_download_url);
  if (namedAssets.length === 0) return null;

  if (platform === 'darwin') {
    const archToken = arch === 'arm64' ? 'arm64' : 'x64';
    return (
      namedAssets.find((a) => a.name.toLowerCase().includes(archToken) && a.name.toLowerCase().endsWith('.dmg')) ||
      namedAssets.find((a) => a.name.toLowerCase().endsWith('.dmg')) ||
      namedAssets.find((a) => a.name.toLowerCase().includes(archToken) && a.name.toLowerCase().endsWith('.zip')) ||
      namedAssets.find((a) => a.name.toLowerCase().includes('mac') && a.name.toLowerCase().endsWith('.zip')) ||
      null
    );
  }

  return (
    namedAssets.find(
      (a) => a.name.toLowerCase().endsWith('.exe') || a.name.toLowerCase().endsWith('.msi'),
    ) || null
  );
}

function normalizeFeedResponse(data, platform = process.platform, arch = process.arch) {
  // Supports GitHub Releases API (/repos/:owner/:repo/releases/latest)
  // as well as simple custom JSON manifests ({ version, notes, downloadUrl })
  const latestVersion = data.version || data.tag_name || data.name || null;
  const releaseNotes = data.notes || data.body || '';

  let downloadUrl = data.downloadUrl || data.html_url || null;
  if (!data.downloadUrl && Array.isArray(data.assets) && data.assets.length > 0) {
    const matchedAsset = selectPlatformAsset(data.assets, platform, arch);
    if (matchedAsset?.browser_download_url) {
      downloadUrl = matchedAsset.browser_download_url;
    }
  }

  return {
    latestVersion: latestVersion ? String(latestVersion).replace(/^v/i, '') : null,
    releaseNotes: String(releaseNotes || ''),
    downloadUrl,
  };
}

async function checkRemoteUpdates(currentVersion, feedUrl) {
  const checkedAt = Date.now();
  const trimmedUrl = (feedUrl || '').trim();

  if (!trimmedUrl) {
    return {
      status: 'not-configured',
      currentVersion,
      latestVersion: null,
      releaseNotes: '',
      downloadUrl: null,
      message: `Running DullPresenter v${currentVersion}. Add a GitHub Releases API URL or JSON manifest URL in Settings to check for remote updates.`,
      checkedAt,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(trimmedUrl, {
      headers: {
        Accept: 'application/vnd.github+json, application/json',
        'User-Agent': `DullPresenter/${currentVersion}`,
      },
      signal: controller.signal,
    });

    if (!res.ok) {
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
      message: offline
        ? `Offline — couldn't reach update server. Continuing locally on v${currentVersion}.`
        : `Update check failed: ${err.message}`,
      checkedAt,
    };
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  parseSemver,
  compareSemver,
  normalizeFeedResponse,
  checkRemoteUpdates,
};
