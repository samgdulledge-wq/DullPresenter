const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  getDisplays: () => ipcRenderer.invoke('dp:get-displays'),
  openOutputWindow: (target, preferredLabel) =>
    ipcRenderer.invoke('dp:open-output', target, preferredLabel),
  closeOutputWindow: (target) => ipcRenderer.invoke('dp:close-output', target),
  toggleFullscreen: () => ipcRenderer.invoke('dp:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('dp:is-fullscreen'),
  getNdiStatus: () => ipcRenderer.invoke('dp:ndi-get-status'),
  startNdiOutput: (config) => ipcRenderer.invoke('dp:ndi-start', config),
  stopNdiOutput: (target) => ipcRenderer.invoke('dp:ndi-stop', target),
  getAppVersion: () => ipcRenderer.invoke('dp:get-app-version'),
  checkForUpdates: (feedUrl) => ipcRenderer.invoke('dp:check-for-updates', feedUrl),
  openExternalUrl: (url) => ipcRenderer.invoke('dp:open-external', url),
});
