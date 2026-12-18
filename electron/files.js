const { app } = require('electron');
const crypto = require('node:crypto');
const fsp = require('node:fs/promises');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const unrar = require('node-unrar-js');

const MANIFEST_URL = 'https://raw.githubusercontent.com/xbar1s/xMenu/main/files/files.json';
const MANIFEST_TIMEOUT_MS = 15000;
const MANIFEST_CACHE_MS = 5 * 60 * 1000;
const MAX_ARCHIVE_BYTES = 8 * 1024 * 1024 * 1024;
const DRIVE_HOSTS = ['drive.google.com', 'drive.usercontent.google.com'];
const TRUSTED_DOWNLOAD_SUFFIXES = ['googleusercontent.com'];
const USER_AGENT = 'xMenu-files';

let cachedManifest = null;
let cachedAt = 0;

function cachePath() {
  return path.join(app.getPath('userData'), 'files-cache.json');
}

function normalizeSha256(value) {
  const clean = String(value || '').trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(clean) ? clean : '';
}

function normalizeText(value, fallback = '') {
  return String(value || fallback).trim();
}

function sanitizeFileName(value) {
  const base = path.basename(normalizeText(value));
  if (!base || base === '.' || base === '..') return '';
  return base.replace(/[^A-Za-z0-9._-]/g, '_');
}

function parseDriveId(value) {
  const url = normalizeText(value);
  if (!url) return '';
  const patterns = [
    /\/file\/d\/([^/?#]+)/i,
    /[?&]id=([^&#]+)/i,
    /\/d\/([^/?#]+)/i,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return '';
}

function normalizeArchive(value, fileName) {
  const archive = normalizeText(value).toLowerCase();
  if (archive === 'rar' || archive === 'zip') return archive;
  const extension = path.extname(fileName).toLowerCase().replace('.', '');
  return extension === 'zip' ? 'zip' : 'rar';
}

function normalizeFile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = normalizeText(raw.id);
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(id)) return null;
  const driveId = parseDriveId(raw.driveUrl || raw.url);
  if (!driveId) return null;
  const fileName = sanitizeFileName(raw.fileName) || `${id}.rar`;
  const size = Number(raw.size);
  return {
    id,
    title: normalizeText(raw.title, id),
    description: normalizeText(raw.description),
    category: normalizeText(raw.category, 'Dosya'),
    version: normalizeText(raw.version),
    fileName,
    driveId,
    size: Number.isFinite(size) && size > 0 ? size : 0,
    sha256: normalizeSha256(raw.sha256),
    archive: normalizeArchive(raw.archive, fileName),
  };
}

function normalizeManifest(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.files)) return null;
  const files = raw.files.map(normalizeFile).filter(Boolean);
  if (!files.length) return null;
  return {
    version: Number(raw.version) || 1,
    updated: normalizeText(raw.updated) || null,
    files,
  };
}

function readBundledManifest() {
  try {
    const file = path.join(__dirname, '..', 'files', 'files.json');
    return normalizeManifest(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    return null;
  }
}

function readCache() {
  try {
    const raw = fs.readFileSync(cachePath(), 'utf8');
    return normalizeManifest(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeCache(manifest) {
  try {
    fs.mkdirSync(path.dirname(cachePath()), { recursive: true });
    fs.writeFileSync(cachePath(), JSON.stringify({ version: manifest.version, updated: manifest.updated, files: manifest.files }), 'utf8');
  } catch {
    /* cache is best-effort */
  }
}

async function fetchManifest() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MANIFEST_TIMEOUT_MS);
  try {
    const response = await fetch(MANIFEST_URL, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Liste alınamadı (HTTP ${response.status}).`);
    return normalizeManifest(await response.json());
  } finally {
    clearTimeout(timer);
  }
}

async function getFiles({ force = false } = {}) {
  if (!force && cachedManifest && Date.now() - cachedAt < MANIFEST_CACHE_MS) {
    return { source: 'github', updated: cachedManifest.updated, files: cachedManifest.files, warning: '' };
  }
  try {
    const manifest = await fetchManifest();
    if (!manifest) throw new Error('Liste biçimi geçersiz.');
    cachedManifest = manifest;
    cachedAt = Date.now();
    writeCache(manifest);
    return { source: 'github', updated: manifest.updated, files: manifest.files, warning: '' };
  } catch {
    const cached = readCache();
    if (cached) {
      cachedManifest = cached;
      cachedAt = Date.now();
      return {
        source: 'cache',
        updated: cached.updated,
        files: cached.files,
        warning: 'Liste GitHub\'dan alınamadı; önbellekteki dosya listesi gösteriliyor.',
      };
    }
    const bundled = readBundledManifest();
    if (bundled) {
      return {
        source: 'bundled',
        updated: bundled.updated,
        files: bundled.files,
        warning: 'Liste GitHub\'dan alınamadı; uygulamayla gelen dosya listesi gösteriliyor.',
      };
    }
    throw new Error('Dosya listesi alınamadı. İnternet bağlantını kontrol et.');
  }
}

function driveDirectUrl(id) {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
}

function isTrustedDriveHost(hostname) {
  return DRIVE_HOSTS.includes(hostname)
    || TRUSTED_DOWNLOAD_SUFFIXES.some((suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`));
}

function cookieHeader(response) {
  const values = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : (response.headers.get('set-cookie') ? [response.headers.get('set-cookie')] : []);
  return values.map((value) => String(value).split(';')[0]).filter(Boolean).join('; ');
}

function parseConfirmUrl(html, fileId) {
  const forms = [...String(html).matchAll(/<form[^>]*action="([^"]+)"[^>]*>([\s\S]*?)<\/form>/gi)];
  for (const [, action, inner] of forms) {
    try {
      const target = new URL(String(action).replace(/&amp;/g, '&'));
      for (const match of String(inner).matchAll(/<input[^>]*name="([^"]+)"[^>]*value="([^"]*)"/gi)) {
        target.searchParams.set(match[1], match[2].replace(/&amp;/g, '&'));
      }
      if (!target.searchParams.has('id')) target.searchParams.set('id', fileId);
      if (!target.searchParams.has('export')) target.searchParams.set('export', 'download');
      if (!target.searchParams.has('confirm')) target.searchParams.set('confirm', 't');
      return target.toString();
    } catch {
      /* try the next form */
    }
  }
  const token = String(html).match(/confirm=([0-9A-Za-z_-]+)/)?.[1];
  return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=${encodeURIComponent(token || 't')}`;
}

async function fetchDriveResponse(file) {
  let response = await fetch(driveDirectUrl(file.driveId), {
    redirect: 'follow',
    headers: { 'User-Agent': USER_AGENT, Accept: '*/*' },
  });
  let cookies = cookieHeader(response);
  const type = String(response.headers.get('content-type') || '').toLowerCase();
  if (type.includes('text/html')) {
    const html = await response.text();
    const nextUrl = parseConfirmUrl(html, file.driveId);
    response = await fetch(nextUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: '*/*',
        ...(cookies ? { Cookie: cookies } : {}),
      },
    });
    cookies = cookieHeader(response) || cookies;
    const nextType = String(response.headers.get('content-type') || '').toLowerCase();
    if (nextType.includes('text/html')) {
      throw new Error('Google Drive dosyası indirilemedi. Bağlantının herkese açık olduğundan emin ol.');
    }
  }
  const finalUrl = new URL(response.url || driveDirectUrl(file.driveId));
  if (finalUrl.protocol !== 'https:' || !isTrustedDriveHost(finalUrl.hostname)) {
    throw new Error('Google Drive indirme adresi doğrulanamadı.');
  }
  if (!response.ok || !response.body) {
    throw new Error(`Dosya indirilemedi (HTTP ${response.status}).`);
  }
  return response;
}

function isRarMagic(buffer) {
  return buffer.length >= 6 && buffer.subarray(0, 6).toString('hex') === '526172211a07';
}

function isZipMagic(buffer) {
  return buffer.length >= 4 && buffer.subarray(0, 4).toString('hex') === '504b0304';
}

async function downloadArchive(file, onProgress) {
  const directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'xMenu-files-'));
  const archivePath = path.join(directory, file.fileName);
  try {
    const response = await fetchDriveResponse(file);
    const declared = Number(response.headers.get('content-length')) || 0;
    const total = file.size || declared;
    if (total > MAX_ARCHIVE_BYTES) throw new Error('Dosya izin verilen boyuttan büyük.');

    const handle = await fsp.open(archivePath, 'w');
    const hasher = crypto.createHash('sha256');
    const reader = response.body.getReader();
    let received = 0;
    let lastReport = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value?.byteLength) continue;
        received += value.byteLength;
        if (received > MAX_ARCHIVE_BYTES) throw new Error('Dosya izin verilen boyuttan büyük.');
        await handle.write(value);
        hasher.update(value);
        const now = Date.now();
        if (onProgress && (now - lastReport > 200 || (total && received === total))) {
          lastReport = now;
          onProgress({
            phase: 'downloading',
            received,
            total,
            percent: total ? Math.min(100, Math.round((received / total) * 100)) : null,
            message: total
              ? `${formatBytes(received)} / ${formatBytes(total)} indirildi`
              : `${formatBytes(received)} indirildi`,
          });
        }
      }
    } finally {
      await handle.close();
    }

    if (!received) throw new Error('Google Drive boş bir yanıt döndürdü.');
    if (file.size && received !== file.size) {
      throw new Error(`İndirilen dosya boyutu beklenenle uyuşmuyor (${formatBytes(received)} / ${formatBytes(file.size)}).`);
    }
    if (declared && received !== declared) {
      throw new Error('İndirme tamamlanmadı, lütfen tekrar dene.');
    }

    const digest = hasher.digest('hex');
    if (file.sha256 && digest !== file.sha256) {
      throw new Error('Dosya bütünlük doğrulamasından geçemedi (SHA-256 uyuşmuyor).');
    }

    const head = Buffer.alloc(8);
    const headHandle = await fsp.open(archivePath, 'r');
    try {
      await headHandle.read(head, 0, head.length, 0);
    } finally {
      await headHandle.close();
    }
    if (file.archive === 'rar' && !isRarMagic(head)) throw new Error('İndirilen dosya geçerli bir RAR arşivi değil.');
    if (file.archive === 'zip' && !isZipMagic(head)) throw new Error('İndirilen dosya geçerli bir ZIP arşivi değil.');

    return { file, archivePath, directory, size: received, sha256: digest };
  } catch (error) {
    await fsp.rm(directory, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function safeArchivePath(name) {
  const value = String(name || '').replace(/\\/g, '/');
  if (!value || value.startsWith('/') || /^[A-Za-z]:/.test(value)) {
    throw new Error('Arşiv güvenli olmayan bir yol içeriyor.');
  }
  const parts = value.split('/').filter((part) => part && part !== '.');
  if (!parts.length || parts.some((part) => part === '..')) {
    throw new Error('Arşiv güvenli olmayan bir yol içeriyor.');
  }
  return parts.join(path.sep);
}

async function extractRar(download, targetDir, onProgress) {
  await fsp.mkdir(targetDir, { recursive: true });
  const extractor = await unrar.createExtractorFromFile({
    filepath: download.archivePath,
    targetPath: targetDir,
    filenameTransform: safeArchivePath,
  });
  const list = extractor.getFileList();
  const headers = [...list.fileHeaders];
  const expected = headers.filter((header) => !header.flags.directory).length;
  onProgress?.({ phase: 'extracting', extracted: 0, total: expected, percent: 0, message: 'Arşiv çıkarılıyor...' });

  const extracted = extractor.extract();
  let count = 0;
  const names = [];
  for (const item of extracted.files) {
    if (item.fileHeader.flags.directory) continue;
    count += 1;
    names.push(item.fileHeader.name);
    onProgress?.({
      phase: 'extracting',
      extracted: count,
      total: expected,
      percent: expected ? Math.min(100, Math.round((count / expected) * 100)) : null,
      message: `${count} / ${expected} dosya çıkarıldı`,
    });
  }
  return { extracted: count, names };
}

function runTar(args) {
  const { spawn } = require('node:child_process');
  return new Promise((resolve, reject) => {
    const child = spawn('tar.exe', args, { windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr.trim() || 'Arşiv çıkarılamadı.'));
    });
  });
}

async function extractZip(download, targetDir, onProgress) {
  // ZIP desteği ileride eklenecek dosyalar için hazır tutulur; mevcut manifest RAR kullanır.
  await fsp.mkdir(targetDir, { recursive: true });
  onProgress?.({ phase: 'extracting', percent: null, message: 'Arşiv çıkarılıyor...' });
  const listing = await runTar(['-tf', download.archivePath]);
  const entries = listing.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (const entry of entries) safeArchivePath(entry);
  await runTar(['-xf', download.archivePath, '-C', targetDir]);
  const names = entries.filter((entry) => !entry.endsWith('/'));
  return { extracted: names.length, names };
}

async function installFile(fileId, { chooseFolder, onProgress } = {}) {
  const data = await getFiles({ force: true });
  const file = data.files.find((item) => item.id === fileId);
  if (!file) throw new Error('Dosya bulunamadı veya listeden kaldırılmış.');

  onProgress?.({ phase: 'starting', percent: 0, message: 'Google Drive bağlantısı hazırlanıyor...' });
  const download = await downloadArchive(file, onProgress);
  try {
    onProgress?.({ phase: 'choosing-folder', percent: 100, message: 'İndirme tamamlandı. Oyun klasörünü seç.' });
    const targetDir = typeof chooseFolder === 'function' ? await chooseFolder(file) : '';
    if (!targetDir) return { cancelled: true, file };

    const stat = await fsp.stat(targetDir).catch(() => null);
    if (!stat?.isDirectory()) throw new Error('Seçilen klasör bulunamadı.');

    onProgress?.({ phase: 'extracting', percent: 0, message: 'Arşiv çıkarılıyor...' });
    const result = file.archive === 'zip'
      ? await extractZip(download, targetDir, onProgress)
      : await extractRar(download, targetDir, onProgress);

    onProgress?.({ phase: 'done', percent: 100, message: 'Dosyalar seçtiğin klasöre yerleştirildi.' });
    return { cancelled: false, file, targetDir, size: download.size, ...result };
  } finally {
    await fsp.rm(download.directory, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { getFiles, installFile };
