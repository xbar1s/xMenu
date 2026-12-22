const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xMenuDesktop', {
  launchInstaller: () => ipcRenderer.invoke('launch-xmenu-cmd'),
  fetchPortWatch: (url) => ipcRenderer.invoke('fetch-portwatch', url),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  getVersion: () => ipcRenderer.invoke('get-version'),
  getUserName: () => ipcRenderer.invoke('get-user-name'),
  setDiscordActivity: (page) => ipcRenderer.invoke('set-discord-activity', page),
  checkForUpdate: (options) => ipcRenderer.invoke('check-for-update', options),
  downloadUpdate: () => ipcRenderer.invoke('download-update'),
  openReleasePage: (url) => ipcRenderer.invoke('open-release-page', url),
  getCreatorPatches: (options) => ipcRenderer.invoke('creator-mode:list', options),
  applyCreatorPatch: (id, options) => ipcRenderer.invoke('creator-mode:apply', id, options),
  revertCreatorPatch: (id) => ipcRenderer.invoke('creator-mode:revert', id),
  pickCreatorFolder: (options) => ipcRenderer.invoke('creator-mode:pick-folder', options),
  getFiles: (options) => ipcRenderer.invoke('files:list', options),
  getLibertyCityMods: (options) => ipcRenderer.invoke('mod-catalog:list', options),
  getModDetail: (id, options) => ipcRenderer.invoke('mod-catalog:detail', id, options),
  getGta6Mods: (options) => ipcRenderer.invoke('gta6mods:list', options),
  getGta6ModDetail: (id, options) => ipcRenderer.invoke('gta6mods:detail', id, options),
  copyText: (value) => ipcRenderer.invoke('copy-text', value),
  installFile: (id) => ipcRenderer.invoke('files:install', id),
  onModCatalogUpdated: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('mod-catalog:updated', listener);
    return () => ipcRenderer.removeListener('mod-catalog:updated', listener);
  },
  onGta6ModsUpdated: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('gta6mods:updated', listener);
    return () => ipcRenderer.removeListener('gta6mods:updated', listener);
  },
  onFilesProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('files:progress', listener);
    return () => ipcRenderer.removeListener('files:progress', listener);
  },
  windowControl: (action) => ipcRenderer.invoke('window-control', action),
  isMaximized: () => ipcRenderer.invoke('window-is-maximized'),
  onUpdateProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('update-progress', listener);
    return () => ipcRenderer.removeListener('update-progress', listener);
  },
  onMaximizedChanged: (callback) => {
    const listener = (_event, maximized) => callback(maximized);
    ipcRenderer.on('window-maximized', listener);
    return () => ipcRenderer.removeListener('window-maximized', listener);
  },
});
