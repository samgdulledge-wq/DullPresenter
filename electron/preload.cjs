const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  getDisplays: () => ipcRenderer.invoke('dp:get-displays'),
  openOutputWindow: (target, preferredLabel, outputMode) =>
    ipcRenderer.invoke('dp:open-output', target, preferredLabel, outputMode),
  closeOutputWindow: (target) => ipcRenderer.invoke('dp:close-output', target),
  toggleFullscreen: () => ipcRenderer.invoke('dp:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('dp:is-fullscreen'),
  getNdiStatus: () => ipcRenderer.invoke('dp:ndi-get-status'),
  startNdiOutput: (config) => ipcRenderer.invoke('dp:ndi-start', config),
  stopNdiOutput: (target) => ipcRenderer.invoke('dp:ndi-stop', target),
  getAppVersion: () => ipcRenderer.invoke('dp:get-app-version'),
  getPlatformInfo: () => ipcRenderer.invoke('dp:get-platform-info'),
  checkForUpdates: (feedUrl) => ipcRenderer.invoke('dp:check-for-updates', feedUrl),
  downloadUpdate: (downloadUrl, assetName) =>
    ipcRenderer.invoke('dp:download-update', downloadUrl, assetName),
  cancelUpdateDownload: () => ipcRenderer.invoke('dp:cancel-update-download'),
  installUpdate: (filePath) => ipcRenderer.invoke('dp:install-update', filePath),
  onUpdateProgress: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('dp:update-progress', handler);
    return () => ipcRenderer.removeListener('dp:update-progress', handler);
  },
  openExternalUrl: (url) => ipcRenderer.invoke('dp:open-external', url),
});
