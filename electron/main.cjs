const {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  Menu,
  nativeImage,
  shell,
  session,
} = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { ndiBridge } = require('./ndiBridge.cjs');
const {
  checkRemoteUpdates,
  downloadUpdateAsset,
  installDownloadedUpdate,
} = require('./updater.cjs');

// Allow foreground videos on Audience Output to play with sound immediately without a click gate
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const FIXED_PORT = 41730;
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
};

let staticServer = null;
let appOrigin = `http://127.0.0.1:${FIXED_PORT}`;
let mainWindow = null;

const outputWindows = {
  audience: null,
  stage: null,
};

// Active offscreen NDI output channels
const ndiChannels = {
  audience: null,
  stage: null,
};

function getDistDir() {
  return path.join(__dirname, '..', 'dist');
}

function getAppIcon() {
  const candidates = [
    path.join(getDistDir(), 'icon-192.png'),
    path.join(__dirname, '..', 'public', 'icon-192.png'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) return img;
    }
  }
  return undefined;
}

function startStaticServer() {
  const distDir = getDistDir();

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let relPath = decodeURIComponent(reqUrl.pathname);

      if (relPath === '/' || relPath === '/audience' || relPath === '/stage') {
        relPath = '/index.html';
      }

      const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(distDir, safePath);

      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(filePath).pipe(res);
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        server.listen(0, '127.0.0.1', () => {
          const addr = server.address();
          appOrigin = `http://127.0.0.1:${addr.port}`;
          staticServer = server;
          resolve(appOrigin);
        });
      } else {
        reject(err);
      }
    });

    server.listen(FIXED_PORT, '127.0.0.1', () => {
      appOrigin = `http://127.0.0.1:${FIXED_PORT}`;
      staticServer = server;
      resolve(appOrigin);
    });
  });
}

function listDisplays() {
  const primary = screen.getPrimaryDisplay();
  return screen.getAllDisplays().map((d, idx) => {
    const isPrimary = d.id === primary.id;
    const rawLabel =
      d.label && d.label.trim()
        ? d.label.trim()
        : isPrimary
          ? 'Primary Display'
          : `External Display ${idx + 1}`;
    return {
      id: `electron-display-${d.id}`,
      nativeId: d.id,
      label: `${rawLabel} (${d.size.width}×${d.size.height})`,
      left: d.bounds.x,
      top: d.bounds.y,
      width: d.size.width,
      height: d.size.height,
      availLeft: d.workArea.x,
      availTop: d.workArea.y,
      availWidth: d.workArea.width,
      availHeight: d.workArea.height,
      isPrimary,
      isInternal: d.internal,
    };
  });
}

// --- Offscreen NDI Output Management ---

function stopNdiChannel(target) {
  const ch = ndiChannels[target];
  if (!ch) return;
  ndiChannels[target] = null;

  if (ch.keepaliveTimer) {
    clearInterval(ch.keepaliveTimer);
  }
  if (ch.window && !ch.window.isDestroyed()) {
    try {
      ch.window.destroy();
    } catch {
      // Ignore
    }
  }
  if (ch.sender) {
    ch.sender.destroy();
  }
}

function stopAllNdiChannels() {
  stopNdiChannel('audience');
  stopNdiChannel('stage');
  ndiBridge.shutdown();
}

function startNdiChannel(config) {
  const target = config.target === 'stage' ? 'stage' : 'audience';
  const width = Math.max(640, Math.min(3840, Number(config.width) || 1920));
  const height = Math.max(360, Math.min(2160, Number(config.height) || 1080));
  const fps = Math.max(15, Math.min(60, Number(config.fps) || 30));
  const alpha = target === 'audience' && Boolean(config.alpha);
  const sourceName =
    (config.sourceName && String(config.sourceName).trim()) ||
    (target === 'audience' ? 'DullPresenter - Audience' : 'DullPresenter - Stage');

  stopNdiChannel(target);

  const sender = ndiBridge.createSender(sourceName);

  const win = new BrowserWindow({
    show: false,
    width,
    height,
    useContentSize: true,
    transparent: alpha,
    backgroundColor: alpha ? '#00000000' : '#000000',
    webPreferences: {
      offscreen: true,
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  win.setContentSize(width, height);
  win.webContents.setFrameRate(fps);

  const channel = {
    target,
    sourceName,
    width,
    height,
    fps,
    alpha,
    sender,
    window: win,
    framesSent: 0,
    lastPaintMs: 0,
    lastFrameBuffer: null,
    keepaliveTimer: null,
    error: null,
  };

  win.webContents.on('paint', (_event, _dirty, image) => {
    if (!ndiChannels[target] || ndiChannels[target] !== channel) return;
    try {
      const size = image.getSize();
      if (size.width === 0 || size.height === 0) return;

      const finalImg =
        size.width !== width || size.height !== height
          ? image.resize({ width, height, quality: 'good' })
          : image;
      const bitmap = finalImg.toBitmap();
      channel.lastFrameBuffer = bitmap;
      channel.lastPaintMs = Date.now();
      channel.sender.sendBgraFrame(bitmap, width, height, fps, alpha);
      channel.framesSent += 1;
    } catch (err) {
      channel.error = err.message;
    }
  });

  // Periodic keepalive frame so newly connected NDI Studio Monitor viewers see static slides immediately
  channel.keepaliveTimer = setInterval(() => {
    if (!ndiChannels[target] || ndiChannels[target] !== channel) return;
    if (!channel.lastFrameBuffer) {
      // Force initial paint if page is already settled
      if (!win.isDestroyed()) {
        win.webContents.invalidate();
      }
      return;
    }
    if (Date.now() - channel.lastPaintMs >= 450) {
      try {
        channel.sender.sendBgraFrame(channel.lastFrameBuffer, width, height, fps, alpha);
        channel.framesSent += 1;
      } catch (err) {
        channel.error = err.message;
      }
    }
  }, 500);

  win.on('closed', () => {
    if (ndiChannels[target] === channel) {
      stopNdiChannel(target);
    }
  });

  const url = `${appOrigin}/?view=${target}&ndi=1&alpha=${alpha ? '1' : '0'}`;
  win.loadURL(url);

  ndiChannels[target] = channel;
  return getNdiStatusSnapshot();
}

function serializeNdiChannel(target) {
  const ch = ndiChannels[target];
  if (!ch) {
    return {
      active: false,
      target,
      sourceName: target === 'audience' ? 'DullPresenter - Audience' : 'DullPresenter - Stage',
      width: target === 'audience' ? 1920 : 1280,
      height: target === 'audience' ? 1080 : 720,
      fps: 30,
      alpha: false,
      connections: 0,
      framesSent: 0,
      error: null,
    };
  }
  return {
    active: true,
    target: ch.target,
    sourceName: ch.sourceName,
    width: ch.width,
    height: ch.height,
    fps: ch.fps,
    alpha: ch.alpha,
    connections: ch.sender ? ch.sender.getConnectionCount() : 0,
    framesSent: ch.framesSent,
    error: ch.error,
  };
}

function getNdiStatusSnapshot() {
  const runtime = ndiBridge.ensureLoaded();
  return {
    runtimeAvailable: runtime.available,
    runtimeVersion: runtime.version,
    dllPath: runtime.dllPath,
    runtimeError: runtime.error,
    channels: {
      audience: serializeNdiChannel('audience'),
      stage: serializeNdiChannel('stage'),
    },
  };
}

// --- Standard Operator & Physical Output Windows ---

function createMainWindow() {
  const primary = screen.getPrimaryDisplay();
  const { width, height } = primary.workAreaSize;

  mainWindow = new BrowserWindow({
    width: Math.min(1440, width),
    height: Math.min(900, height),
    minWidth: 1024,
    minHeight: 680,
    title: 'DullPresenter',
    backgroundColor: '#09090b',
    icon: getAppIcon(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.loadURL(`${appOrigin}/`);

  mainWindow.on('closed', () => {
    mainWindow = null;
    for (const key of ['audience', 'stage']) {
      const win = outputWindows[key];
      if (win && !win.isDestroyed()) {
        win.close();
      }
      outputWindows[key] = null;
    }
    stopAllNdiChannels();
  });
}

const outputWindowMeta = {
  audience: null,
  stage: null,
};

function ensureMainWindowVisible(shouldFocus = true) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  if (shouldFocus) {
    mainWindow.focus();
  }
}

function openOutputWindow(target, preferredLabel, outputMode = 'cover-display') {
  const mode = outputMode === 'windowed' ? 'windowed' : 'cover-display';
  const displays = listDisplays();
  const mainDisplay =
    mainWindow && !mainWindow.isDestroyed()
      ? screen.getDisplayMatching(mainWindow.getBounds())
      : screen.getPrimaryDisplay();
  const externalDisplays = displays.filter((d) =>
    mainDisplay ? d.nativeId !== mainDisplay.id : !d.isPrimary,
  );

  let chosen = preferredLabel ? displays.find((d) => d.label === preferredLabel) : null;
  if (!chosen && mode === 'cover-display') {
    if (target === 'audience' && externalDisplays[0]) {
      chosen = externalDisplays[0];
    } else if (target === 'stage' && externalDisplays[1]) {
      chosen = externalDisplays[1];
    } else if (target === 'stage' && externalDisplays[0]) {
      chosen = externalDisplays[0];
    }
  }

  const coverDisplay = mode === 'cover-display' && Boolean(chosen);
  const isSameDisplayAsMain = Boolean(
    chosen && mainDisplay && chosen.nativeId === mainDisplay.id,
  );

  const existing = outputWindows[target];
  const prevMeta = outputWindowMeta[target];
  if (existing && !existing.isDestroyed()) {
    const sameConfig =
      prevMeta &&
      prevMeta.coverDisplay === coverDisplay &&
      prevMeta.displayId === (chosen ? chosen.id : null);

    if (sameConfig) {
      if (coverDisplay && chosen) {
        existing.setBounds({
          x: chosen.left,
          y: chosen.top,
          width: chosen.width,
          height: chosen.height,
        });
        existing.showInactive();
        if (!isSameDisplayAsMain) {
          ensureMainWindowVisible(true);
        }
      } else {
        existing.show();
        existing.focus();
        ensureMainWindowVisible(false);
      }
      return { opened: true, reused: true, fullscreen: coverDisplay, mode };
    }

    // Output mode or target display changed -> cleanly recreate window without disturbing mainWindow
    outputWindows[target] = null;
    outputWindowMeta[target] = null;
    existing.destroy();
    ensureMainWindowVisible(false);
  }

  const fallbackW = target === 'audience' ? 1280 : 1024;
  const fallbackH = target === 'audience' ? 720 : 640;
  const targetForWindowed = chosen || displays.find((d) => d.isPrimary) || displays[0];
  const winX = coverDisplay
    ? chosen.left
    : targetForWindowed
      ? Math.round(
          targetForWindowed.availLeft +
            Math.max(24, (targetForWindowed.availWidth - fallbackW) / 2),
        )
      : undefined;
  const winY = coverDisplay
    ? chosen.top
    : targetForWindowed
      ? Math.round(
          targetForWindowed.availTop +
            Math.max(24, (targetForWindowed.availHeight - fallbackH) / 2),
        )
      : undefined;

  const winOptions = {
    title:
      target === 'audience' ? 'DullPresenter — Audience Output' : 'DullPresenter — Stage Display',
    backgroundColor: '#000000',
    icon: getAppIcon(),
    show: false, // Never flash a windowed frame before covering the target display
    autoHideMenuBar: true,
    frame: !coverDisplay,
    resizable: !coverDisplay,
    movable: !coverDisplay,
    minimizable: !coverDisplay,
    maximizable: !coverDisplay,
    // Keep fullscreenable=false while covering a display so macOS Spaces never steals or minimises the Presenter window
    fullscreenable: !coverDisplay,
    enableLargerThanScreen: coverDisplay,
    x: winX,
    y: winY,
    width: coverDisplay ? chosen.width : fallbackW,
    height: coverDisplay ? chosen.height : fallbackH,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  };

  const win = new BrowserWindow(winOptions);
  win.setMenuBarVisibility(false);

  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    if (coverDisplay && chosen) {
      win.setBounds({
        x: chosen.left,
        y: chosen.top,
        width: chosen.width,
        height: chosen.height,
      });
      // NOTE: Never call win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }) on macOS —
      // it triggers Electron's TransformProcessType, which hides/minimises mainWindow and the Dock.
      // Using 'screen-saver' level on a separate display cleanly covers its menu bar/taskbar without hiding Presenter.
      if (!isSameDisplayAsMain) {
        win.setAlwaysOnTop(true, 'screen-saver');
      }
      // Show covering the entire target display immediately without stealing Operator keyboard focus
      win.showInactive();
      if (!isSameDisplayAsMain) {
        ensureMainWindowVisible(true);
        setTimeout(() => ensureMainWindowVisible(true), 60);
      }
    } else {
      win.show();
      // Keep Presenter visible (never minimise it behind/away on macOS or Windows)
      ensureMainWindowVisible(false);
    }
  });

  win.loadURL(`${appOrigin}/?view=${target}`);

  win.on('closed', () => {
    if (outputWindows[target] === win) {
      outputWindows[target] = null;
      outputWindowMeta[target] = null;
    }
    ensureMainWindowVisible(false);
  });

  outputWindows[target] = win;
  outputWindowMeta[target] = {
    coverDisplay,
    mode,
    displayId: chosen ? chosen.id : null,
  };
  return { opened: true, reused: false, fullscreen: coverDisplay, mode };
}

// Single-instance lock ensures persistent IndexedDB/OPFS port & focuses existing window if relaunched
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    if (process.platform === 'darwin') {
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          { role: 'appMenu' },
          { role: 'editMenu' },
          { role: 'windowMenu' },
        ]),
      );
    } else {
      Menu.setApplicationMenu(null);
    }

    // Clear stale HTTP cache while keeping IndexedDB & OPFS church library media intact
    try {
      await session.defaultSession.clearCache();
    } catch {
      // Ignore cleanup errors
    }

    // Allow local app origin to enumerate audio output devices & apply setSinkId audio routing
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      const url = webContents?.getURL?.() || '';
      const isLocal = url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost');
      const allowed = new Set(['media', 'speaker-selection', 'window-management', 'fullscreen']);
      callback(isLocal && allowed.has(permission));
    });
    session.defaultSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
      const isLocal =
        requestingOrigin.startsWith('http://127.0.0.1') ||
        requestingOrigin.startsWith('http://localhost');
      const allowed = new Set(['media', 'speaker-selection', 'window-management', 'fullscreen']);
      return isLocal && allowed.has(permission);
    });

    if (process.env.DULLPRESENTER_DEV_URL) {
      appOrigin = process.env.DULLPRESENTER_DEV_URL;
    } else {
      await startStaticServer();
    }

    ipcMain.handle('dp:get-displays', () => listDisplays());
    ipcMain.handle('dp:open-output', (_event, target, preferredLabel, outputMode) => {
      if (target !== 'audience' && target !== 'stage') return { opened: false };
      return openOutputWindow(target, preferredLabel, outputMode);
    });
    ipcMain.handle('dp:close-output', (_event, target) => {
      const win = outputWindows[target];
      if (win && !win.isDestroyed()) {
        win.close();
      }
      outputWindows[target] = null;
      outputWindowMeta[target] = null;
      return true;
    });
    ipcMain.handle('dp:toggle-fullscreen', (event) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win) return false;
      const targetKey =
        outputWindows.audience === win
          ? 'audience'
          : outputWindows.stage === win
            ? 'stage'
            : null;
      if (targetKey && outputWindowMeta[targetKey]?.coverDisplay) {
        // Switching out of Cover Display via F key -> switch to Windowed mode on that display
        openOutputWindow(targetKey, undefined, 'windowed');
        return false;
      }
      if (!win.isFullScreenable()) {
        win.setFullScreenable(true);
      }
      const next = !win.isFullScreen();
      win.setFullScreen(next);
      return next;
    });
    ipcMain.handle('dp:is-fullscreen', (event) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win) return false;
      const isCovering =
        (outputWindows.audience === win && Boolean(outputWindowMeta.audience?.coverDisplay)) ||
        (outputWindows.stage === win && Boolean(outputWindowMeta.stage?.coverDisplay));
      return isCovering || win.isFullScreen();
    });

    // NDI Screens IPC
    ipcMain.handle('dp:ndi-get-status', () => getNdiStatusSnapshot());
    ipcMain.handle('dp:ndi-start', (_event, config) => {
      try {
        return { ok: true, status: startNdiChannel(config) };
      } catch (err) {
        return { ok: false, error: err.message, status: getNdiStatusSnapshot() };
      }
    });
    ipcMain.handle('dp:ndi-stop', (_event, target) => {
      if (target === 'audience' || target === 'stage') {
        stopNdiChannel(target);
      }
      return { ok: true, status: getNdiStatusSnapshot() };
    });

    // Updates & External Links IPC
    let activeUpdateAbort = null;
    ipcMain.handle('dp:get-app-version', () => app.getVersion());
    ipcMain.handle('dp:get-platform-info', () => ({
      platform: process.platform,
      arch: process.arch,
      version: app.getVersion(),
      isPortable: Boolean(process.env.PORTABLE_EXECUTABLE_FILE),
      electronVersion: process.versions.electron,
      nodeVersion: process.versions.node,
    }));
    ipcMain.handle('dp:check-for-updates', (_event, feedUrl) =>
      checkRemoteUpdates(app.getVersion(), feedUrl),
    );
    ipcMain.handle('dp:download-update', async (event, downloadUrl, assetName) => {
      if (activeUpdateAbort) {
        activeUpdateAbort.abort();
      }
      activeUpdateAbort = new AbortController();
      try {
        const res = await downloadUpdateAsset({
          downloadUrl,
          assetName,
          tempDir: app.getPath('temp'),
          abortSignal: activeUpdateAbort.signal,
          onProgress: (progress) => {
            if (!event.sender.isDestroyed()) {
              event.sender.send('dp:update-progress', progress);
            }
          },
        });
        return res;
      } catch (err) {
        const cancelled = err.name === 'AbortError';
        if (!event.sender.isDestroyed()) {
          event.sender.send('dp:update-progress', {
            phase: cancelled ? 'cancelled' : 'error',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            error: cancelled ? 'Download cancelled.' : err.message,
          });
        }
        return { ok: false, cancelled, error: err.message };
      } finally {
        activeUpdateAbort = null;
      }
    });
    ipcMain.handle('dp:cancel-update-download', () => {
      if (activeUpdateAbort) {
        activeUpdateAbort.abort();
        activeUpdateAbort = null;
      }
      return true;
    });
    ipcMain.handle('dp:install-update', async (_event, filePath) => {
      try {
        return await installDownloadedUpdate({
          filePath,
          shell,
          quitApp: () => app.quit(),
        });
      } catch (err) {
        return { ok: false, error: err.message };
      }
    });
    ipcMain.handle('dp:open-external', async (_event, url) => {
      if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
        await shell.openExternal(url);
        return true;
      }
      return false;
    });

    createMainWindow();

    app.on('activate', async () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        if (!process.env.DULLPRESENTER_DEV_URL && !staticServer) {
          await startStaticServer();
        }
        createMainWindow();
      }
    });
  });

  app.on('before-quit', () => {
    stopAllNdiChannels();
    if (staticServer) {
      staticServer.close();
      staticServer = null;
    }
  });

  app.on('window-all-closed', () => {
    stopAllNdiChannels();
    if (process.platform !== 'darwin') {
      if (staticServer) {
        staticServer.close();
        staticServer = null;
      }
      app.quit();
    }
  });
}
