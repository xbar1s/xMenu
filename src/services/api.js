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
