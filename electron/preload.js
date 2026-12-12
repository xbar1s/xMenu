import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('xMenuDesktop', {
  launchInstaller: () => ipcRenderer.invoke('launch-xmenu-cmd'),
  windowControl: (action) => ipcRenderer.invoke('window-control', action),
  isMaximized: () => ipcRenderer.invoke('window-is-maximized'),
  onMaximizedChanged: (callback) => {
    const listener = (_event, isMaximized) => callback(isMaximized)
    ipcRenderer.on('window-maximized', listener)
    return () => ipcRenderer.removeListener('window-maximized', listener)
  },
})
