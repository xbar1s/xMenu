import { app, BrowserWindow, ipcMain } from 'electron'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDirectory = path.dirname(fileURLToPath(import.meta.url))
const projectDirectory = path.resolve(currentDirectory, '..')

app.setName('xMenu')
app.setAppUserModelId('com.xbar1s.xmenu')

function getIconPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'icon.png')
    : path.join(projectDirectory, 'build', 'icon.png')
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#0a0a0f',
    show: false,
    autoHideMenuBar: true,
    title: 'xMenu',
    icon: getIconPath(),
    frame: false,
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(currentDirectory, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  window.setIcon(getIconPath())
  window.once('ready-to-show', () => window.show())
  window.on('maximize', () => window.webContents.send('window-maximized', true))
  window.on('unmaximize', () => window.webContents.send('window-maximized', false))

  if (app.isPackaged) {
    window.loadFile(path.join(projectDirectory, 'dist', 'index.html'))
  }
  else {
    window.loadURL('http://localhost:5173')
  }
}

function getCmdPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'xMenu.cmd')
    : path.join(projectDirectory, 'xMenu.cmd')
}

ipcMain.handle('launch-xmenu-cmd', () => {
  const cmdPath = getCmdPath()
  const child = spawn('cmd.exe', ['/d', '/c', cmdPath], {
    cwd: path.dirname(cmdPath),
    detached: true,
    windowsHide: false,
    shell: false,
  })
  child.unref()
  return true
})

ipcMain.handle('window-control', (event, action) => {
  const window = BrowserWindow.fromWebContents(event.sender)
  if (!window) {
    throw new Error('Pencere bulunamadi.')
  }

  switch (action) {
    case 'minimize':
      window.minimize()
      break
    case 'toggle-maximize':
      if (window.isMaximized()) {
        window.unmaximize()
      }
      else {
        window.maximize()
      }
      break
    case 'close':
      window.close()
      break
    default:
      throw new Error(`Desteklenmeyen pencere islemi: ${action}`)
  }
})

ipcMain.handle('window-is-maximized', (event) => {
  const window = BrowserWindow.fromWebContents(event.sender)
  return window?.isMaximized() ?? false
})

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
