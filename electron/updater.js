const { app, shell } = require('electron');
const crypto = require('node:crypto');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');

const RELEASES_API_URL = 'https://api.github.com/repos/xbar1s/xMenu/releases/latest';
const RELEASE_DOWNLOAD_HOST = 'github.com';
const RELEASE_DOWNLOAD_PREFIX = '/xbar1s/xMenu/releases/download/';
const SETUP_ASSET_PATTERN = /^xMenu-(.+)-Setup\.exe$/i;
const CHECK_CACHE_MS = 60_000;
const TRUSTED_DOWNLOAD_SUFFIXES = ['github.com', 'githubusercontent.com'];

let cachedCheck = null;
let activeDownload = null;

// Paketlenmemiş (geliştirme / test) çalıştırmada app.getVersion() Electron'un
// sürümünü döndürür; bu yüzden paket sürümünü package.json'dan oku.
function currentAppVersion() {
  if (app.isPackaged) return app.getVersion();
  try {
    const pkg = require('../package.json');
    if (pkg && pkg.version) return String(pkg.version);
  } catch {
    /* ignore */
  }
  return app.getVersion();
}

function parseVersion(value) {
  const match = String(value ?? '').trim().match(/(\d+)\.(\d+)\.(\d+)(?:[-.]?([0-9A-Za-z.-]+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] ? match[4].replace(/^\./, '') : '',
  };
}

function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return 0;
  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) return left[key] > right[key] ? 1 : -1;
  }
  if (!left.pre && !right.pre) return 0;
  if (!left.pre) return 1;
  if (!right.pre) return -1;
  const leftParts = left.pre.split('.');
  const rightParts = right.pre.split('.');
  const length = Math.max(leftParts.length, rightParts.length);
  for (let i = 0; i < length; i += 1) {
    const l = leftParts[i];
    const r = rightParts[i];
    if (l === r) continue;
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    const ln = /^\d+$/.test(l) ? Number(l) : null;
    const rn = /^\d+$/.test(r) ? Number(r) : null;
    if (ln !== null && rn !== null) return ln > rn ? 1 : -1;
    return l > r ? 1 : -1;
  }
  return 0;
}

function normalizeVersionLabel(value) {
  const parsed = parseVersion(value);
  if (!parsed) return String(value ?? '').trim().replace(/^v/i, '');
  return `${parsed.major}.${parsed.minor}.${parsed.patch}${parsed.pre ? `-${parsed.pre}` : ''}`;
}

function pickInstallerAsset(release) {
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  const executables = assets.filter(
    (asset) => asset && typeof asset.name === 'string' && /\.exe$/i.test(asset.name) && typeof asset.browser_download_url === 'string',
  );
  const setupAsset = executables.find((asset) => SETUP_ASSET_PATTERN.test(asset.name));
  return setupAsset || executables.find((asset) => /setup/i.test(asset.name)) || null;
}

function describeRelease(release, currentVersion) {
  const asset = pickInstallerAsset(release);
  const assetVersion = asset ? SETUP_ASSET_PATTERN.exec(asset.name)?.[1] : null;
  const rawLatest = assetVersion || release?.tag_name || release?.name || '';
  const latest = normalizeVersionLabel(rawLatest);
  const hasUpdate = Boolean(latest) && compareVersions(latest, currentVersion) > 0;

  return {
    current: currentVersion,
    latest,
    hasUpdate,
    canAutoInstall: Boolean(asset),
    releaseUrl: typeof release?.html_url === 'string' ? release.html_url : 'https://github.com/xbar1s/xMenu/releases',
    releaseName: String(release?.name || release?.tag_name || ''),
    notes: String(release?.body || '').slice(0, 1200),
    publishedAt: release?.published_at || null,
    asset: asset ? { name: asset.name, size: Number(asset.size) || 0 } : null,
    checkedAt: Date.now(),
  };
}

async function fetchLatestRelease() {
  const response = await fetch(RELEASES_API_URL, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': `xMenu/${currentAppVersion()}`,
    },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Güncelleme kontrolü başarısız oldu (${response.status}).`);
  return response.json();
}

async function checkForUpdate(options = {}) {
  const currentVersion = normalizeVersionLabel(currentAppVersion());
  if (!options.force && cachedCheck && Date.now() - cachedCheck.at < CHECK_CACHE_MS) {
    return { ...cachedCheck.data, current: currentVersion };
  }

  const release = await fetchLatestRelease();
  if (!release) {
    const data = {
      current: currentVersion,
      latest: currentVersion,
      hasUpdate: false,
      canAutoInstall: false,
      releaseUrl: 'https://github.com/xbar1s/xMenu/releases',
      releaseName: '',
      notes: '',
      publishedAt: null,
      asset: null,
      checkedAt: Date.now(),
    };
    cachedCheck = { at: Date.now(), data };
    return data;
  }

  const data = describeRelease(release, currentVersion);
  cachedCheck = { at: Date.now(), data };
  return data;
}

function isTrustedReleaseAssetUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && url.host === RELEASE_DOWNLOAD_HOST
      && url.pathname.startsWith(RELEASE_DOWNLOAD_PREFIX)
      && /\.exe$/i.test(url.pathname);
  } catch {
    return false;
  }
}

function resolveInstallerTarget(assetName) {
  const safeName = path.basename(String(assetName || 'xMenu-Setup.exe')).replace(/[^\w.-]+/g, '-');
  return path.join(app.getPath('temp'), 'xMenu-updates', safeName);
}

async function fetchInstallerAssetUrl(assetName) {
  const rawAssets = await fetchLatestRelease();
  const asset = pickInstallerAsset(rawAssets);
  if (!asset || asset.name !== assetName) throw new Error('Güncelleme dosyası bulunamadı.');
  if (!isTrustedReleaseAssetUrl(asset.browser_download_url)) throw new Error('Güncelleme adresi doğrulanamadı.');
  const rawDigest = typeof asset.digest === 'string' ? asset.digest.trim().toLowerCase() : '';
  if (!/^sha256:[a-f0-9]{64}$/.test(rawDigest)) throw new Error('Güncelleme dosyasının güvenlik özeti doğrulanamadı.');
  return { url: asset.browser_download_url, size: Number(asset.size) || 0, digest: rawDigest.slice(7) };
}

function sendUpdateEvent(sender, payload) {
  if (sender && !sender.isDestroyed()) sender.send('update-progress', payload);
}

async function downloadAndInstallUpdate(sender) {
  if (activeDownload) return activeDownload;

  activeDownload = (async () => {
    const release = await checkForUpdate({ force: true });
    if (!release.hasUpdate || !release.asset) throw new Error('Kurulabilir yeni sürüm bulunamadı.');

    const { url, size, digest } = await fetchInstallerAssetUrl(release.asset.name);
    const targetPath = resolveInstallerTarget(release.asset.name);
    await fsp.mkdir(path.dirname(targetPath), { recursive: true });
    await fsp.rm(targetPath, { force: true });

    sendUpdateEvent(sender, { phase: 'downloading', received: 0, total: size, percent: 0, version: release.latest });

    const response = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': `xMenu/${currentAppVersion()}`, Accept: 'application/octet-stream' },
    });
    if (!response.ok || !response.body) throw new Error(`Güncelleme indirilemedi (${response.status}).`);
    try {
      const finalUrl = new URL(response.url || url);
      const trustedHost = finalUrl.protocol === 'https:'
        && TRUSTED_DOWNLOAD_SUFFIXES.some((suffix) => finalUrl.hostname === suffix || finalUrl.hostname.endsWith(`.${suffix}`));
      if (!trustedHost) throw new Error('Güncelleme adresi doğrulanamadı.');
    } catch (error) {
      if (error?.message === 'Güncelleme adresi doğrulanamadı.') throw error;
      throw new Error('Güncelleme adresi doğrulanamadı.');
    }

    const total = Number(response.headers.get('content-length')) || size || 0;
    const handle = await fsp.open(targetPath, 'w');
    const reader = response.body.getReader();
    const hasher = crypto.createHash('sha256');
    let received = 0;
    let lastReport = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength) {
          await handle.write(value);
          hasher.update(value);
          received += value.byteLength;
          const now = Date.now();
          if (now - lastReport > 120 || (total && received >= total)) {
            lastReport = now;
            sendUpdateEvent(sender, {
              phase: 'downloading',
              received,
              total,
              percent: total ? Math.min(99, Math.round((received / total) * 100)) : 0,
              version: release.latest,
            });
          }
        }
      }
    } finally {
      await handle.close();
    }

    if ((total && received !== total) || (size > 0 && received !== size)) {
      await fsp.rm(targetPath, { force: true });
      throw new Error('İndirme tamamlanmadı, lütfen tekrar deneyin.');
    }

    if (hasher.digest('hex') !== digest) {
      await fsp.rm(targetPath, { force: true });
      throw new Error('Güncelleme dosyası doğrulanamadı, lütfen tekrar deneyin.');
    }

    sendUpdateEvent(sender, { phase: 'installing', received, total, percent: 100, version: release.latest });
    await launchInstaller(targetPath);
    return { started: true, version: release.latest, path: targetPath };
  })();

  try {
    return await activeDownload;
  } finally {
    activeDownload = null;
  }
}

async function launchInstaller(installerPath) {
  try {
    const child = spawn(installerPath, ['--updated', '/S', '--force-run'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      shell: false,
    });
    child.unref();
    setTimeout(() => app.quit(), 1200).unref();
    return;
  } catch {
    // Fall back to letting Windows run the downloaded installer.
  }

  const result = await shell.openPath(installerPath);
  if (result) throw new Error(`Kurulum başlatılamadı: ${result}`);
  setTimeout(() => app.quit(), 1500).unref();
}

function resetUpdateCache() {
  cachedCheck = null;
}

module.exports = {
  checkForUpdate,
  currentAppVersion,
  downloadAndInstallUpdate,
  resetUpdateCache,
  compareVersions,
  normalizeVersionLabel,
};
