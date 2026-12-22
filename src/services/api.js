export function getDesktopApi() {
  return window.xMenuDesktop;
}

export async function launchInstaller() {
  const bridge = getDesktopApi();
  if (!bridge?.launchInstaller) throw new Error('Kurulum aracı masaüstü uygulamasında kullanılabilir.');
  return bridge.launchInstaller();
}

export async function openExternal(url) {
  const bridge = getDesktopApi();
  if (!bridge?.openExternal) throw new Error('Harici bağlantılar masaüstü uygulamasında açılabilir.');
  return bridge.openExternal(url);
}

export async function getAppVersion() {
  const bridge = getDesktopApi();
  return bridge?.getVersion ? bridge.getVersion() : 'web-preview';
}

export async function getUserName() {
  const bridge = getDesktopApi();
  if (!bridge?.getUserName) {
    const previewName = window.__XMENU_DEV_USER_NAME__;
    return typeof previewName === 'string' ? previewName.trim() : '';
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const value = String((await bridge.getUserName()) || '').trim();
      if (value) return value;
    } catch {
      /* tekrar dene */
    }
    if (attempt === 0) await new Promise((resolve) => { setTimeout(resolve, 300); });
  }
  return '';
}

export async function checkForUpdate(options = {}) {
  const bridge = getDesktopApi();
  if (!bridge?.checkForUpdate) throw new Error('Güncelleme kontrolü masaüstü uygulamasında kullanılabilir.');
  return bridge.checkForUpdate(options);
}

export async function downloadUpdate() {
  const bridge = getDesktopApi();
  if (!bridge?.downloadUpdate) throw new Error('Güncelleme indirme masaüstü uygulamasında kullanılabilir.');
  return bridge.downloadUpdate();
}

export function onUpdateProgress(callback) {
  const bridge = getDesktopApi();
  if (!bridge?.onUpdateProgress) return () => {};
  return bridge.onUpdateProgress(callback);
}

export async function getCreatorPatches(options = {}) {
  const bridge = getDesktopApi();
  if (!bridge?.getCreatorPatches) throw new Error('xMod Özel yalnızca masaüstü uygulamasında kullanılabilir.');
  return bridge.getCreatorPatches(options);
}

export async function applyCreatorPatch(id, options = {}) {
  const bridge = getDesktopApi();
  if (!bridge?.applyCreatorPatch) throw new Error('Yama uygulama yalnızca masaüstü uygulamasında kullanılabilir.');
  return bridge.applyCreatorPatch(id, options);
}

export async function pickCreatorFolder(options = {}) {
  const bridge = getDesktopApi();
  if (!bridge?.pickCreatorFolder) throw new Error('Klasör seçimi yalnızca masaüstü uygulamasında kullanılabilir.');
  return bridge.pickCreatorFolder(options);
}

export async function revertCreatorPatch(id) {
  const bridge = getDesktopApi();
  if (!bridge?.revertCreatorPatch) throw new Error('Yama kaldırma yalnızca masaüstü uygulamasında kullanılabilir.');
  return bridge.revertCreatorPatch(id);
}

export async function copyText(value) {
  const bridge = getDesktopApi();
  if (!bridge?.copyText) return false;
  return bridge.copyText(String(value || ''));
}

export async function getFiles(options = {}) {
  const bridge = getDesktopApi();
  if (!bridge?.getFiles) throw new Error('Dosyalar yalnızca masaüstü uygulamasında kullanılabilir.');
  return bridge.getFiles(options);
}

export async function installFile(id) {
  const bridge = getDesktopApi();
  if (!bridge?.installFile) throw new Error('Dosya indirme yalnızca masaüstü uygulamasında kullanılabilir.');
  return bridge.installFile(id);
}

export function onFilesProgress(callback) {
  const bridge = getDesktopApi();
  if (!bridge?.onFilesProgress) return () => {};
  return bridge.onFilesProgress(callback);
}

export async function getLibertyCityMods(options = {}) {
  const bridge = getDesktopApi();
  if (!bridge?.getLibertyCityMods) throw new Error('LibertyCity kataloğu yalnızca masaüstü uygulamasında kullanılabilir.');
  return bridge.getLibertyCityMods(options);
}

export async function getModDetail(id, options = {}) {
  const bridge = getDesktopApi();
  if (!bridge?.getModDetail) throw new Error('Mod detayları yalnızca masaüstü uygulamasında kullanılabilir.');
  return bridge.getModDetail(id, options);
}

export function onModCatalogUpdated(callback) {
  const bridge = getDesktopApi();
  if (!bridge?.onModCatalogUpdated) return () => {};
  return bridge.onModCatalogUpdated(callback);
}

export async function getGta6Mods(options = {}) {
  const bridge = getDesktopApi();
  if (!bridge?.getGta6Mods) throw new Error('GTA6-Mods kataloğu yalnızca masaüstü uygulamasında kullanılabilir.');
  return bridge.getGta6Mods(options);
}

export async function getGta6ModDetail(id, options = {}) {
  const bridge = getDesktopApi();
  if (!bridge?.getGta6ModDetail) throw new Error('GTA6-Mods mod detayları yalnızca masaüstü uygulamasında kullanılabilir.');
  return bridge.getGta6ModDetail(id, options);
}

export function onGta6ModsUpdated(callback) {
  const bridge = getDesktopApi();
  if (!bridge?.onGta6ModsUpdated) return () => {};
  return bridge.onGta6ModsUpdated(callback);
}

