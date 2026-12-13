const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xMenuDesktop', {
  launchInstaller: () => ipcRenderer.invoke('launch-xmenu-cmd'),
  fetchPortWatch: (url) => ipcRenderer.invoke('fetch-portwatch', url),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  getVersion: () => ipcRenderer.invoke('get-version'),
  setDiscordActivity: (page) => ipcRenderer.invoke('set-discord-activity', page),
  checkForUpdate: () => ipcRenderer.invoke('check-for-update'),
  openReleasePage: (url) => ipcRenderer.invoke('open-release-page', url),
  windowControl: (action) => ipcRenderer.invoke('window-control', action),
  isMaximized: () => ipcRenderer.invoke('window-is-maximized'),
  onMaximizedChanged: (callback) => {
    const listener = (_event, maximized) => callback(maximized);
    ipcRenderer.on('window-maximized', listener);
    return () => ipcRenderer.removeListener('window-maximized', listener);
  },
});
