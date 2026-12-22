const { app, BrowserWindow, ipcMain, shell, dialog, session, clipboard } = require('electron');
const { spawn } = require('node:child_process');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const DiscordRPC = require('discord-rpc');
const { checkForUpdate, currentAppVersion, downloadAndInstallUpdate } = require('./updater');
const { getCreatorPatches, applyCreatorPatch, revertCreatorPatch } = require('./creatorMode');
const { getFiles, installFile } = require('./files');
const { getCatalog: getModCatalog, getModDetail } = require('./modCatalog');
const { getCatalog: getGta6ModCatalog, getModDetail: getGta6ModDetail } = require('./gta6Mods');

const PORTWATCH_ORIGIN = 'https://portwatch-vi.xyz';
const GITHUB_RELEASE_ORIGIN = 'https://github.com';
const DISCORD_ORIGIN = 'https://discord.com';
const LIBERTYCITY_ORIGIN = 'https://libertycity.net';
const LIBERTYCITY_FILES_ORIGIN = 'https://files.libertycity.net';
const GTA6MODS_ORIGIN = 'https://gta6-mods.fr';
const GTA6MODS_WWW_ORIGIN = 'https://www.gta6-mods.fr';
const DISCORD_CLIENT_ID = '1514687192318873691';
let mainWindow;
let splashWindow = null;
let discordClient = null;
let discordRetryTimer = null;
let discordActivityPage = 'Genel Bakış';
const discordStartTimestamp = Date.now();

app.setName('xMenu');
app.setAppUserModelId('com.xbar1s.xmenu');

function logDiscordWarning() {
  // Discord may be unreachable or blocked; fail silently without spamming logs.
}

function isDiscordTransportReady(client) {
  const socket = client?.transport?.socket;
  return Boolean(socket && !socket.destroyed && socket.writable);
}

function safeDestroyDiscordClient(client) {
  if (!client) return;
  try {
    if (isDiscordTransportReady(client)) {
      client.destroy().catch(() => { });
    }
  } catch {
    // Ignore transport teardown errors when Discord IPC is unavailable.
  }
}

function scheduleDiscordRetry() {
  if (discordRetryTimer) return;
  discordRetryTimer = setTimeout(() => {
    discordRetryTimer = null;
    startDiscordRichPresence();
  }, 60_000);
  discordRetryTimer.unref();
}

function setDiscordActivity(page = discordActivityPage) {
  discordActivityPage = String(page || 'Genel Bakış').slice(0, 128);
  if (!isDiscordTransportReady(discordClient)) return false;
  try {
    discordClient.setActivity({
      details: discordActivityPage,
      state: 'by:xbar1s',
      startTimestamp: discordStartTimestamp,
      instance: false,
    }).catch(() => { });
    return true;
  } catch {
    return false;
  }
}

function startDiscordRichPresence() {
  if (discordClient) return;
  let client;
  try {
    client = new DiscordRPC.Client({ transport: 'ipc' });
  } catch {
    scheduleDiscordRetry();
    return;
  }
  client.on('ready', () => {
    discordClient = client;
    setDiscordActivity();
  });
  client.on('disconnected', () => {
    if (discordClient === client) discordClient = null;
    scheduleDiscordRetry();
  });
  client.on('error', logDiscordWarning);
  client.transport?.on?.('error', logDiscordWarning);
  client.login({ clientId: DISCORD_CLIENT_ID }).catch(() => {
    if (discordClient === client) discordClient = null;
    safeDestroyDiscordClient(client);
    scheduleDiscordRetry();
  });
}

function getIcoPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'icon.ico')
    : path.join(app.getAppPath(), 'build', 'icon.ico');
}

function getIconPath() {
  const icoPath = getIcoPath();
  if (fs.existsSync(icoPath)) return icoPath;
  return app.isPackaged
    ? path.join(process.resourcesPath, 'icon.png')
    : path.join(app.getAppPath(), 'uygulamalogosu.png');
}

function setupJumpList() {
  if (process.platform !== 'win32') return;
  try {
    app.setUserTasks([]);
  } catch {
    // Ignore Jump List cleanup errors.
  }
}

function isAppNavigationAllowed(value) {
  try {
    const target = new URL(value);
    if (process.env.VITE_DEV_SERVER_URL) {
      return target.origin === new URL(process.env.VITE_DEV_SERVER_URL).origin;
    }
    if (target.protocol !== 'file:') return false;
    const appRoot = pathToFileURL(path.resolve(__dirname, '..')).href;
    return target.href.startsWith(appRoot);
  } catch {
    return false;
  }
}

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => event.preventDefault());
  contents.on('will-navigate', (event, url) => {
    if (!isAppNavigationAllowed(url)) event.preventDefault();
  });
});

function getWindowOptions() {
  return {
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    frame: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#080a0b',
      symbolColor: '#dbe4de',
      height: 40,
    },
    backgroundColor: '#080a0b',
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      spellcheck: false,
      navigateOnDragDrop: false,
      devTools: !app.isPackaged,
    },
  };
}

function sendMaximizedState(window, maximized) {
  if (!window.isDestroyed()) window.webContents.send('window-maximized', maximized);
}

function attachWindowEvents(window) {
  window.on('maximize', () => sendMaximizedState(window, true));
  window.on('unmaximize', () => sendMaximizedState(window, false));
}

function rendererUrl(hash = '') {
  if (process.env.VITE_DEV_SERVER_URL) return `${process.env.VITE_DEV_SERVER_URL}${hash}`;
  return `${pathToFileURL(path.join(__dirname, '..', 'dist', 'index.html')).href}${hash}`;
}

function createSplashWindow() {
  const splash = new BrowserWindow({
    width: 240,
    height: 240,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    icon: getIconPath(),
    backgroundColor: '#00000000',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      devTools: false,
    },
  });
  splash.setIgnoreMouseEvents(true);
  splash.loadFile(path.join(__dirname, 'splash.html'));
  splash.on('closed', () => {
    if (splashWindow === splash) splashWindow = null;
  });
  return splash;
}

function createMainWindow() {
  splashWindow = createSplashWindow();
  mainWindow = new BrowserWindow({ ...getWindowOptions(), show: false });
  attachWindowEvents(mainWindow);

  let windowReady = false;
  let splashDone = false;

  const revealMainWindow = () => {
    if (!windowReady || !splashDone) return;
    if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
      mainWindow.focus();
    }
  };

  mainWindow.once('ready-to-show', () => {
    windowReady = true;
    revealMainWindow();
  });

  const splashTimer = setTimeout(() => {
    splashDone = true;
    revealMainWindow();
  }, 3650);
  splashTimer.unref();

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.loadURL(rendererUrl());
  mainWindow.on('closed', () => {
    clearTimeout(splashTimer);
    if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
    mainWindow = null;
  });
}

function assertPortWatchUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.origin !== PORTWATCH_ORIGIN) throw new Error('PortWatch adresine izin verilmiyor.');
  return url;
}

function isAllowedExternalUrl(value, allowedOrigins) {
  const url = new URL(value);
  return url.protocol === 'https:' && allowedOrigins.includes(url.origin);
}

function resolveInstallerPath() {
  const packagedPath = path.join(process.resourcesPath, 'xMenu.cmd');
  const developmentPath = path.join(app.getAppPath(), 'xMenu.cmd');
  return app.isPackaged ? packagedPath : developmentPath;
}

async function fetchPortWatch(value) {
  const url = assertPortWatchUrl(value);
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`PortWatch isteği başarısız oldu (${response.status}).`);
  return response.json();
}

ipcMain.handle('launch-xmenu-cmd', () => {
  const installerPath = resolveInstallerPath();
  if (!fs.existsSync(installerPath)) throw new Error('xMenu.cmd bulunamadı.');
  const child = spawn('cmd.exe', ['/d', '/c', installerPath], {
    cwd: path.dirname(installerPath),
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
    shell: false,
  });
  child.unref();
  return { started: true };
});

ipcMain.handle('fetch-portwatch', (_event, url) => fetchPortWatch(url));
ipcMain.handle('get-version', () => currentAppVersion());
ipcMain.handle('get-user-name', () => {
  try {
    const user = String(os.userInfo().username || '').trim();
    if (user) return user;
  } catch {
    /* ignore */
  }
  try {
    return String(process.env.USERNAME || '').trim();
  } catch {
    return '';
  }
});
ipcMain.handle('set-discord-activity', (_event, page) => setDiscordActivity(page));
ipcMain.handle('check-for-update', (_event, options) => checkForUpdate({ force: Boolean(options?.force) }));
ipcMain.handle('download-update', async (event) => {
  try {
    return await downloadAndInstallUpdate(event.sender);
  } catch (error) {
    if (event.sender && !event.sender.isDestroyed()) {
      event.sender.send('update-progress', { phase: 'error', message: error.message });
    }
    throw error;
  }
});
ipcMain.handle('open-external', (_event, value) => {
  if (!isAllowedExternalUrl(value, [PORTWATCH_ORIGIN, GITHUB_RELEASE_ORIGIN, DISCORD_ORIGIN, LIBERTYCITY_ORIGIN, LIBERTYCITY_FILES_ORIGIN, GTA6MODS_ORIGIN, GTA6MODS_WWW_ORIGIN])) throw new Error('Bu harici adrese izin verilmiyor.');
  return shell.openExternal(value);
});
ipcMain.handle('open-release-page', (_event, value) => {
  if (!isAllowedExternalUrl(value, [GITHUB_RELEASE_ORIGIN])) throw new Error('Bu sürüm adresine izin verilmiyor.');
  return shell.openExternal(value);
});
ipcMain.handle('window-control', (event, action) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window) return false;
  if (action === 'minimize') window.minimize();
  if (action === 'toggle-maximize') window.isMaximized() ? window.unmaximize() : window.maximize();
  if (action === 'close') window.close();
  return true;
});
ipcMain.handle('window-is-maximized', (event) => BrowserWindow.fromWebContents(event.sender)?.isMaximized() || false);
ipcMain.handle('creator-mode:list', (_event, options) => getCreatorPatches({ force: Boolean(options?.force) }));
ipcMain.handle('creator-mode:apply', (_event, id, options) => applyCreatorPatch(String(id || ''), { targetDir: String(options?.targetDir || '') }));
ipcMain.handle('creator-mode:revert', (_event, id) => revertCreatorPatch(String(id || '')));
ipcMain.handle('creator-mode:pick-folder', async (event, options) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(window, {
    title: String(options?.title || 'Klasör seç'),
    defaultPath: String(options?.defaultPath || '') || undefined,
    buttonLabel: 'Bu klasörü seç',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return '';
  return result.filePaths[0];
});
ipcMain.handle('mod-catalog:list', (_event, options) => getModCatalog({ force: Boolean(options?.force) }));
ipcMain.handle('mod-catalog:detail', (_event, id, options) => getModDetail(String(id || ''), { force: Boolean(options?.force) }));
ipcMain.handle('gta6mods:list', (_event, options) => getGta6ModCatalog({ force: Boolean(options?.force) }));
ipcMain.handle('gta6mods:detail', (_event, id, options) => getGta6ModDetail(String(id || ''), { force: Boolean(options?.force) }));
ipcMain.handle('files:list', (_event, options) => getFiles({ force: Boolean(options?.force) }));
ipcMain.handle('copy-text', async (_event, value) => {
  const text = String(value || '').slice(0, 4096);
  if (!text) return false;
  await clipboard.writeText(text);
  return true;
});
ipcMain.handle('files:install', async (event, id) => {
  const fileId = String(id || '');
  const window = BrowserWindow.fromWebContents(event.sender);
  return installFile(fileId, {
    chooseFolder: async (file) => {
      const result = await dialog.showOpenDialog(window || mainWindow, {
        title: `${file.title} için oyun klasörünü seç`,
        buttonLabel: 'Bu klasöre çıkar',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (result.canceled || !result.filePaths.length) return '';
      return result.filePaths[0];
    },
    onProgress: (payload) => {
      if (event.sender && !event.sender.isDestroyed()) {
        event.sender.send('files:progress', { id: fileId, ...payload });
      }
    },
  });
});

app.whenReady().then(() => {
  try {
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
  } catch {
    // Permission handlers are best-effort hardening.
  }
  setupJumpList();
  createMainWindow();
  startDiscordRichPresence();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createMainWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => {
  if (discordRetryTimer) clearTimeout(discordRetryTimer);
  safeDestroyDiscordClient(discordClient);
});
