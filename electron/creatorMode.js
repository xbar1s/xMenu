const { app } = require('electron');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const unrar = require('node-unrar-js');

const MANIFEST_URL = process.env.XMENU_CREATOR_MANIFEST_URL || 'https://raw.githubusercontent.com/xbar1s/xMenu/main/patches/creator-mode.json';
const MANIFEST_TIMEOUT_MS = 15000;
const POWERSHELL_TIMEOUT_MS = 90000;
const BROWSER_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
const DRIVE_HOSTS = ['drive.google.com', 'drive.usercontent.google.com'];
const TRUSTED_DOWNLOAD_SUFFIXES = ['googleusercontent.com'];
const DEFAULT_PROCESS_PATTERNS = ['larp', 'clancy', 'vodka', 'minixs', 'mothercore', 'gta6', 'gta vi', 'fivem'];

function cachePath() {
  return path.join(app.getPath('userData'), 'creator-mode-cache.json');
}

function downloadsDir() {
  return path.join(os.tmpdir(), 'xMenu-patches');
}

function readCache() {
  try {
    const raw = fs.readFileSync(cachePath(), 'utf8');
    const data = normalizeManifest(JSON.parse(raw));
    if (data && data.patches.length) return data;
  } catch {
    /* no cache */
  }
  return null;
}

function normalizeSha256(value) {
  const clean = String(value || '').trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(clean) ? clean : '';
}

function sha256Hex(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function sanitizeName(value) {
  return String(value || '').trim();
}

function normalizeStep(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = String(raw.type || '').trim();
  const label = sanitizeName(raw.label) || null;
  if (type === 'env') {
    const name = sanitizeName(raw.name);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return null;
    return { type, name, value: String(raw.value ?? ''), label };
  }
  if (type === 'registry') {
    const keyPath = sanitizeName(raw.path);
    const name = sanitizeName(raw.name);
    if (!/^HK(LM|CU)[\\/][^<>|&;$`]+$/i.test(keyPath)) return null;
    if (!/^[A-Za-z0-9_. -]+$/.test(name)) return null;
    return { type, path: keyPath, name, value: Number(raw.value) || 0, optional: Boolean(raw.optional), label };
  }
  if (type === 'download') {
    const url = sanitizeName(raw.url);
    if (!/^https:\/\//i.test(url)) return null;
    const file = sanitizeName(raw.file).replace(/[^A-Za-z0-9._-]/g, '_');
    if (!file) return null;
    return { type, url, file, sha256: normalizeSha256(raw.sha256), label, deleteAfter: raw.deleteAfter !== false };
  }
  if (type === 'run') {
    const file = sanitizeName(raw.file);
    if (!file) return null;
    const args = Array.isArray(raw.args) ? raw.args.map((item) => String(item)) : [];
    return { type, file, args, label, timeoutMs: Number(raw.timeoutMs) || 0 };
  }
  return null;
}

function normalizeStringList(value) {
  return Array.isArray(value) ? value.map((item) => sanitizeName(item)).filter(Boolean) : [];
}

function normalizeInstall(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const url = sanitizeName(raw.url);
  if (!/^https:\/\//i.test(url)) return null;
  const file = sanitizeName(raw.file).replace(/[^A-Za-z0-9._-]/g, '_');
  if (!file) return null;
  const target = raw.target === 'path' ? 'path' : 'select';
  const targetPath = target === 'path' ? sanitizeName(raw.path) : '';
  if (target === 'path' && !targetPath) return null;
  const stripRoot = sanitizeName(raw.stripRoot);
  const safeStripRoot = stripRoot && !/[\\/]/.test(stripRoot) && stripRoot !== '.' && stripRoot !== '..' ? stripRoot : '';
  return { url, file, sha256: normalizeSha256(raw.sha256), target, path: targetPath, stripRoot: safeStripRoot, label: sanitizeName(raw.label) || null };
}

function normalizeEditFile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const file = sanitizeName(raw.file);
  if (!file || /[\\/]/.test(file) || file === '.' || file === '..') return null;
  const content = String(raw.append ?? raw.content ?? '');
  if (!content.trim()) return null;
  return { file, append: content, label: sanitizeName(raw.label) || null };
}

function normalizePatch(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = sanitizeName(raw.id);
  const title = sanitizeName(raw.title);
  if (!id || !title) return null;
  if (!/^[a-z0-9-]+$/i.test(id)) return null;
  const steps = Array.isArray(raw.steps) ? raw.steps.map(normalizeStep).filter(Boolean) : [];
  const patterns = Array.isArray(raw.processPatterns)
    ? raw.processPatterns.map((item) => sanitizeName(item).toLowerCase()).filter(Boolean)
    : DEFAULT_PROCESS_PATTERNS;
  const install = normalizeInstall(raw.install);
  const editFile = normalizeEditFile(raw.editFile);
  return {
    id,
    title,
    summary: sanitizeName(raw.summary),
    category: sanitizeName(raw.category) || 'Yama',
    details: sanitizeName(raw.details),
    author: sanitizeName(raw.author),
    closeGame: raw.closeGame !== false,
    processPatterns: patterns,
    steps,
    install,
    editFile,
    requiresFolder: (Boolean(install) && install.target === 'select') || Boolean(editFile),
    folderHint: sanitizeName(raw.folderHint) || 'Kurulum klasörünü seç',
    defaultPaths: normalizeStringList(raw.defaultPaths),
    expect: normalizeStringList(raw.expect),
  };
}

function normalizeManifest(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.patches)) return null;
  return {
    version: Number(data.version) || 1,
    updated: sanitizeName(data.updated) || null,
    patches: data.patches.map(normalizePatch).filter(Boolean),
  };
}

async function downloadManifest() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MANIFEST_TIMEOUT_MS);
  try {
    const response = await fetch(MANIFEST_URL, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { 'User-Agent': 'xMenu-creator-mode' },
    });
    if (!response.ok) throw new Error(`GitHub ${response.status}`);
    const data = normalizeManifest(await response.json());
    if (!data || !data.patches.length) throw new Error('Manifest boş veya geçersiz.');
    try {
      fs.mkdirSync(path.dirname(cachePath()), { recursive: true });
      fs.writeFileSync(cachePath(), JSON.stringify(data), 'utf8');
    } catch {
      /* cache yazılamadı, sorun değil */
    }
    return { ...data, source: 'github' };
  } finally {
    clearTimeout(timer);
  }
}

async function getManifest({ force = false } = {}) {
  if (!force) {
    const cached = readCache();
    if (cached) {
      downloadManifest().catch(() => {});
      return { ...cached, source: 'cache' };
    }
  }
  try {
    return await downloadManifest();
  } catch (error) {
    const cached = readCache();
    if (cached) return { ...cached, source: 'cache', warning: error.message };
    throw error;
  }
}

function runPowerShell(script, timeoutMs = POWERSHELL_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true },
    );
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill(); } catch { /* ignore */ }
      reject(new Error('PowerShell zaman aşımına uğradı.'));
    }, timeoutMs);
    child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

function parseJsonOutput(result) {
  const text = String(result?.stdout || '').trim();
  if (!text) throw new Error(String(result?.stderr || '').trim() || 'Yama betiği yanıt vermedi.');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error(text.slice(0, 200));
  return JSON.parse(text.slice(start, end + 1));
}

function writeManifestTemp(manifest) {
  const file = path.join(os.tmpdir(), `xmenu-creator-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
  fs.writeFileSync(file, JSON.stringify({ patches: manifest.patches }), 'utf8');
  return file;
}

function quotePs(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function resultFilePath(prefix) {
  return path.join(os.tmpdir(), `xmenu-creator-${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
}

function readResultFile(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').trim();
  if (!text) throw new Error('Yama betiği yanıt vermedi.');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error(text.slice(0, 200));
  return JSON.parse(text.slice(start, end + 1));
}

async function runPowerShellJson(buildScript, timeoutMs) {
  const file = resultFilePath('result');
  try {
    const output = await runPowerShell(buildScript(file), timeoutMs);
    if (fs.existsSync(file)) return readResultFile(file);
    return parseJsonOutput(output);
  } finally {
    try { fs.unlinkSync(file); } catch { /* ignore */ }
  }
}

const STATE_SCRIPT = (manifestPath, outPath) => `
$ErrorActionPreference = 'SilentlyContinue'
$data = Get-Content -Raw -Encoding UTF8 -LiteralPath ${quotePs(manifestPath)} | ConvertFrom-Json
$result = @{}
foreach ($patch in $data.patches) {
  $steps = @()
  $installed = $true
  foreach ($step in $patch.steps) {
    $done = $false
    if ($step.type -eq 'env') {
      $current = [Environment]::GetEnvironmentVariable([string]$step.name, 'User')
      $done = ($current -ne $null) -and ([string]$current -eq [string]$step.value)
    } elseif ($step.type -eq 'registry') {
      $regPath = ([string]$step.path) -replace '^HKLM\\\\', 'HKLM:\\' -replace '^HKCU\\\\', 'HKCU:\\'
      $value = (Get-ItemProperty -Path $regPath -Name ([string]$step.name) -ErrorAction SilentlyContinue).([string]$step.name)
      $done = ($null -ne $value) -and ([int64]$value -eq [int64]$step.value)
    }
    $steps += $done
    if (-not $done -and -not $step.optional) { $installed = $false }
  }
  if ($patch.steps.Count -eq 0) { $installed = $false }
  $result[$patch.id] = @{ installed = $installed; steps = $steps }
}
$json = $result | ConvertTo-Json -Depth 5 -Compress
[System.IO.File]::WriteAllText(${quotePs(outPath)}, $json, (New-Object System.Text.UTF8Encoding($false)))
`;

const APPLY_SCRIPT = (manifestPath, patchId, outPath) => `
$ErrorActionPreference = 'SilentlyContinue'
$data = Get-Content -Raw -Encoding UTF8 -LiteralPath ${quotePs(manifestPath)} | ConvertFrom-Json
$patch = $data.patches | Where-Object { $_.id -eq ${quotePs(patchId)} } | Select-Object -First 1
if (-not $patch) { [System.IO.File]::WriteAllText(${quotePs(outPath)}, '{"error":"Yama bulunamadi"}', (New-Object System.Text.UTF8Encoding($false))); exit 1 }
$killed = @()
if ($patch.closeGame) {
  $patterns = @($patch.processPatterns)
  Get-Process | ForEach-Object {
    $proc = $_
    if ($proc.ProcessName -eq 'xMenu' -or $proc.ProcessName -eq 'electron') { return }
    $exe = ''
    try { $exe = [string]$proc.Path } catch {}
    $hay = ($proc.ProcessName + ' ' + $exe).ToLower()
    foreach ($pattern in $patterns) {
      if ($pattern -and $hay.Contains([string]$pattern)) {
        try { $proc.Kill(); $killed += $proc.ProcessName } catch {}
        break
      }
    }
  }
  if ($killed.Count -gt 0) { Start-Sleep -Milliseconds 1200 }
}
$applied = @(); $skipped = @(); $failed = @()
foreach ($step in $patch.steps) {
  $label = if ($step.label) { [string]$step.label } else { [string]$step.name }
  if ($step.type -eq 'env') {
    try {
      [Environment]::SetEnvironmentVariable([string]$step.name, [string]$step.value, 'User')
      $applied += $label
    } catch { $failed += $label }
  } elseif ($step.type -eq 'registry') {
    $regPath = ([string]$step.path) -replace '^HKLM\\\\', 'HKLM:\\' -replace '^HKCU\\\\', 'HKCU:\\'
    try {
      if (-not (Test-Path -LiteralPath $regPath)) { throw 'registry path yok' }
      New-ItemProperty -Path $regPath -Name ([string]$step.name) -Value ([int64]$step.value) -PropertyType DWord -Force -ErrorAction Stop | Out-Null
      $applied += $label
    } catch {
      if ($step.optional) { $skipped += $label } else { $failed += $label }
    }
  } elseif ($step.type -eq 'run') {
    try {
      $target = [string]$step.file
      if (-not (Test-Path -LiteralPath $target)) { throw 'dosya yok' }
      $stepArgs = @($step.args)
      if ($target.ToLower().EndsWith('.ps1')) {
        & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $target @stepArgs | Out-Null
      } else {
        Start-Process -FilePath $target -ArgumentList $stepArgs -Wait -WindowStyle Hidden
      }
      $applied += $label
    } catch {
      if ($step.optional) { $skipped += $label } else { $failed += $label }
    }
  }
}
$json = @{ killed = @($killed | Sort-Object -Unique); applied = @($applied); skipped = @($skipped); failed = @($failed) } | ConvertTo-Json -Depth 4 -Compress
[System.IO.File]::WriteAllText(${quotePs(outPath)}, $json, (New-Object System.Text.UTF8Encoding($false)))
`;

const REVERT_SCRIPT = (manifestPath, patchId, outPath) => `
$ErrorActionPreference = 'SilentlyContinue'
$data = Get-Content -Raw -Encoding UTF8 -LiteralPath ${quotePs(manifestPath)} | ConvertFrom-Json
$patch = $data.patches | Where-Object { $_.id -eq ${quotePs(patchId)} } | Select-Object -First 1
if (-not $patch) { [System.IO.File]::WriteAllText(${quotePs(outPath)}, '{"error":"Yama bulunamadi"}', (New-Object System.Text.UTF8Encoding($false))); exit 1 }
$removed = @(); $failed = @(); $skipped = @()
foreach ($step in $patch.steps) {
  $label = if ($step.label) { [string]$step.label } else { [string]$step.name }
  if ($step.type -eq 'env') {
    try { [Environment]::SetEnvironmentVariable([string]$step.name, $null, 'User'); $removed += $label } catch { $failed += $label }
  } elseif ($step.type -eq 'registry') {
    $regPath = ([string]$step.path) -replace '^HKLM\\\\', 'HKLM:\\' -replace '^HKCU\\\\', 'HKCU:\\'
    if (-not (Test-Path -LiteralPath $regPath)) { if ($step.optional) { $skipped += $label } else { $failed += $label }; continue }
    try {
      Remove-ItemProperty -Path $regPath -Name ([string]$step.name) -ErrorAction Stop
      $removed += $label
    } catch {
      $current = (Get-ItemProperty -Path $regPath -Name ([string]$step.name) -ErrorAction SilentlyContinue)
      if ($null -eq $current -or $step.optional) { $skipped += $label } else { $failed += $label }
    }
  }
}
$json = @{ removed = @($removed); skipped = @($skipped); failed = @($failed) } | ConvertTo-Json -Depth 4 -Compress
[System.IO.File]::WriteAllText(${quotePs(outPath)}, $json, (New-Object System.Text.UTF8Encoding($false)))
`;

async function withManifest(fn, { fresh = false } = {}) {
  const manifest = await getManifest({ force: fresh });
  const tempFile = writeManifestTemp(manifest);
  try {
    return await fn(manifest, tempFile);
  } finally {
    try { fs.unlinkSync(tempFile); } catch { /* ignore */ }
  }
}

async function getCreatorPatches({ force = false } = {}) {
  const manifest = await getManifest({ force });
  const tempFile = writeManifestTemp(manifest);
  let states = {};
  try {
    states = await runPowerShellJson((resultFile) => STATE_SCRIPT(tempFile, resultFile), 45000);
  } catch (error) {
    states = {};
  } finally {
    try { fs.unlinkSync(tempFile); } catch { /* ignore */ }
  }
  return {
    source: manifest.source,
    updated: manifest.updated,
    warning: manifest.warning || null,
    patches: manifest.patches.map((patch) => {
      const payloadState = patch.install ? readPatchState(patch.id) : null;
      const editState = patch.editFile ? readFileEditState(patch) : null;
      return {
        id: patch.id,
        title: patch.title,
        summary: patch.summary,
        category: patch.category,
        details: patch.details,
        author: patch.author,
        closeGame: patch.closeGame,
        kind: patch.install ? 'files' : patch.editFile ? 'file-edit' : 'system',
        requiresFolder: patch.requiresFolder,
        folderHint: patch.folderHint,
        defaultFolder: patch.requiresFolder ? defaultFolder(patch) : '',
        targetFile: patch.editFile ? patch.editFile.file : '',
        stepCount: patch.install ? patch.steps.length + 1 : patch.editFile ? 1 : patch.steps.length,
        installed: Boolean(states?.[patch.id]?.installed) || Boolean(payloadState) || Boolean(editState),
        targetDir: payloadState?.targetDir || editState?.targetDir || '',
        fileCount: payloadState ? (payloadState.added?.length || 0) + (payloadState.overwritten?.length || 0) : editState ? 1 : 0,
      };
    }),
  };
}

async function downloadStepFiles(patch) {
  const downloaded = new Map();
  const directory = downloadsDir();
  for (const step of patch.steps.filter((item) => item.type === 'download')) {
    fs.mkdirSync(directory, { recursive: true });
    const target = path.join(directory, step.file);
    const response = await fetch(step.url, { headers: { 'User-Agent': 'xMenu-creator-mode' } });
    if (!response.ok) throw new Error(`${step.file} indirilemedi (HTTP ${response.status})`);
    const buffer = Buffer.from(await response.arrayBuffer());
    if (step.sha256 && sha256Hex(buffer) !== step.sha256) {
      throw new Error(`${step.file} bütünlük doğrulamasından geçemedi (SHA-256 uyuşmuyor).`);
    }
    fs.writeFileSync(target, buffer);
    downloaded.set(step.file, target);
  }
  return downloaded;
}

function cleanupDownloads(patch, downloaded) {
  for (const step of patch.steps.filter((item) => item.type === 'download' && item.deleteAfter)) {
    const file = downloaded.get(step.file);
    if (!file) continue;
    try { fs.unlinkSync(file); } catch { /* ignore */ }
  }
  try {
    const directory = downloadsDir();
    if (fs.existsSync(directory) && fs.readdirSync(directory).length === 0) fs.rmdirSync(directory);
  } catch { /* ignore */ }
}

function stateDir() {
  return path.join(app.getPath('userData'), 'creator-state');
}

function backupRoot() {
  return path.join(app.getPath('userData'), 'creator-backups');
}

function statePath(id) {
  return path.join(stateDir(), `${id}.json`);
}

function readPatchState(id) {
  try {
    const data = JSON.parse(fs.readFileSync(statePath(id), 'utf8'));
    if (data && typeof data.targetDir === 'string') return data;
  } catch {
    /* yok */
  }
  return null;
}

function writePatchState(id, value) {
  fs.mkdirSync(stateDir(), { recursive: true });
  fs.writeFileSync(statePath(id), JSON.stringify(value, null, 2), 'utf8');
}

function clearPatchState(id) {
  try { fs.unlinkSync(statePath(id)); } catch { /* ignore */ }
}

function expandEnv(value) {
  return String(value).replace(/%([^%]+)%/g, (match, name) => process.env[name] ?? match);
}

function defaultFolder(patch) {
  for (const entry of patch.defaultPaths) {
    const expanded = expandEnv(entry);
    try {
      if (expanded && fs.existsSync(expanded) && fs.statSync(expanded).isDirectory()) return expanded;
    } catch {
      /* ignore */
    }
  }
  return '';
}

function isInside(parent, child) {
  const root = path.resolve(parent);
  const target = path.resolve(child);
  return target === root || target.startsWith(root + path.sep);
}

function walkFiles(root, prefix = '') {
  const entries = fs.readdirSync(prefix ? path.join(root, prefix) : root, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...walkFiles(root, rel));
    else files.push(rel);
  }
  return files;
}

function pruneEmptyDirs(targetRoot, rel) {
  let dir = path.dirname(path.resolve(targetRoot, rel));
  const root = path.resolve(targetRoot);
  while (dir.startsWith(root + path.sep)) {
    try {
      if (fs.readdirSync(dir).length) break;
      fs.rmdirSync(dir);
    } catch {
      break;
    }
    dir = path.dirname(dir);
  }
}

function parseDriveId(value) {
  const url = sanitizeName(value);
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

function parseDriveConfirmUrl(html, fileId) {
  const forms = [...String(html).matchAll(/<form[^>]*action="([^"]+)"[^>]*>([\s\S]*?)<\/form>/gi)];
  for (const [, action, inner] of forms) {
    try {
      const target = new URL(String(action).replace(/&amp;/g, '&'));
      for (const match of String(inner).matchAll(/<input[^>]*name="([^"]+)"[^>]*value="([^"]*)"[^>]*>/gi)) {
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

async function fetchInstallResponse(install) {
  const driveId = parseDriveId(install.url);
  if (!driveId) {
    const response = await fetch(install.url, { headers: { 'User-Agent': 'xMenu-creator-mode' } });
    if (!response.ok) throw new Error(`Yama paketi indirilemedi (HTTP ${response.status}).`);
    return response;
  }

  const directUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`;
  let response = await fetch(directUrl, {
    redirect: 'follow',
    headers: { 'User-Agent': BROWSER_USER_AGENT, Accept: '*/*' },
  });
  let cookies = cookieHeader(response);
  const type = String(response.headers.get('content-type') || '').toLowerCase();
  if (type.includes('text/html')) {
    const html = await response.text();
    const nextUrl = parseDriveConfirmUrl(html, driveId);
    response = await fetch(nextUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: '*/*',
        ...(cookies ? { Cookie: cookies } : {}),
      },
    });
    cookies = cookieHeader(response) || cookies;
    const nextType = String(response.headers.get('content-type') || '').toLowerCase();
    if (nextType.includes('text/html')) {
      throw new Error('Google Drive yama dosyası indirilemedi. Bağlantının herkese açık olduğundan emin ol.');
    }
  }

  const finalUrl = new URL(response.url || directUrl);
  if (finalUrl.protocol !== 'https:' || !isTrustedDriveHost(finalUrl.hostname)) {
    throw new Error('Google Drive indirme adresi doğrulanamadı.');
  }
  if (!response.ok) throw new Error(`Yama paketi indirilemedi (HTTP ${response.status}).`);
  return response;
}

function archiveKind(buffer) {
  if (buffer.length >= 6 && buffer.subarray(0, 6).toString('hex') === '526172211a07') return 'rar';
  if (buffer.length >= 4 && ['504b0304', '504b0506'].includes(buffer.subarray(0, 4).toString('hex'))) return 'zip';
  return '';
}

function safeArchivePath(name) {
  const value = String(name || '').replace(/\\/g, '/');
  if (!value || value.startsWith('/') || /^[A-Za-z]:/.test(value)) {
    throw new Error('Paket güvenli olmayan bir yol içeriyor.');
  }
  const parts = value.split('/').filter((part) => part && part !== '.');
  if (!parts.length || parts.some((part) => part === '..')) {
    throw new Error('Paket güvenli olmayan bir yol içeriyor.');
  }
  return parts.join(path.sep);
}

async function extractRar(archivePath, destination) {
  const extractor = await unrar.createExtractorFromFile({
    filepath: archivePath,
    targetPath: destination,
    filenameTransform: safeArchivePath,
  });
  const extracted = extractor.extract();
  for (const item of extracted.files) {
    if (item.fileHeader?.flags?.directory) continue;
  }
}

const EXPAND_SCRIPT = (zipPath, destination) => `
$ErrorActionPreference = 'Stop'
Expand-Archive -LiteralPath ${quotePs(zipPath)} -DestinationPath ${quotePs(destination)} -Force
`;

async function installPayload(patch, targetDir) {
  const directory = downloadsDir();
  fs.mkdirSync(directory, { recursive: true });
  const archivePath = path.join(directory, patch.install.file);
  const response = await fetchInstallResponse(patch.install);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!patch.install.sha256) throw new Error('Yama paketi için güvenlik özeti eksik; manifest güncellenemedi.');
  if (sha256Hex(buffer) !== patch.install.sha256) {
    throw new Error('Yama paketi bütünlük doğrulamasından geçemedi (SHA-256 uyuşmuyor).');
  }
  const kind = archiveKind(buffer);
  if (!kind) throw new Error('Yama paketi geçerli bir RAR veya ZIP arşivi değil.');
  fs.writeFileSync(archivePath, buffer);

  const extractDir = path.join(directory, `extract-${patch.id}-${Date.now()}`);
  fs.mkdirSync(extractDir, { recursive: true });
  try {
    if (kind === 'rar') {
      await extractRar(archivePath, extractDir);
    } else {
      const expanded = await runPowerShell(EXPAND_SCRIPT(archivePath, extractDir), 180000);
      if (expanded.code !== 0) throw new Error(`Paket açılamadı: ${String(expanded.stderr || '').trim() || expanded.code}`);
    }

    let sourceRoot = extractDir;
    if (patch.install.stripRoot) {
      const stripped = path.resolve(extractDir, patch.install.stripRoot);
      if (isInside(extractDir, stripped) && fs.existsSync(stripped) && fs.statSync(stripped).isDirectory()) {
        sourceRoot = stripped;
      }
    }

    const files = walkFiles(sourceRoot);
    if (!files.length) throw new Error('Yama paketi boş görünüyor.');

    const targetRoot = path.resolve(targetDir);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(backupRoot(), `${patch.id}-${stamp}`);
    const added = [];
    const overwritten = [];

    try {
      for (const rel of files) {
        const source = path.join(sourceRoot, rel);
        const destination = path.resolve(targetRoot, rel);
        if (!isInside(targetRoot, destination)) throw new Error('Paket, seçilen klasörün dışına yazmaya çalışıyor.');
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        if (fs.existsSync(destination)) {
          const backupPath = path.join(backupDir, rel);
          fs.mkdirSync(path.dirname(backupPath), { recursive: true });
          fs.copyFileSync(destination, backupPath);
          overwritten.push(rel);
        } else {
          added.push(rel);
        }
        fs.copyFileSync(source, destination);
      }
    } finally {
      if (added.length || overwritten.length) {
        writePatchState(patch.id, {
          targetDir: targetRoot,
          backupDir,
          added,
          overwritten,
          installedAt: new Date().toISOString(),
        });
      }
    }

    return { targetDir: targetRoot, fileCount: files.length, added: added.length, overwritten: overwritten.length };
  } finally {
    try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.unlinkSync(archivePath); } catch { /* ignore */ }
    try {
      if (fs.existsSync(directory) && fs.readdirSync(directory).length === 0) fs.rmdirSync(directory);
    } catch { /* ignore */ }
  }
}

function restorePayload(patchId) {
  const state = readPatchState(patchId);
  if (!state) return { removed: 0, restored: 0 };
  const targetRoot = path.resolve(state.targetDir);
  let removed = 0;
  let restored = 0;
  for (const rel of state.added || []) {
    const file = path.resolve(targetRoot, rel);
    if (!isInside(targetRoot, file)) continue;
    try {
      fs.unlinkSync(file);
      removed += 1;
      pruneEmptyDirs(targetRoot, rel);
    } catch { /* ignore */ }
  }
  for (const rel of state.overwritten || []) {
    const source = path.join(state.backupDir, rel);
    const destination = path.resolve(targetRoot, rel);
    if (!isInside(targetRoot, destination)) continue;
    try {
      fs.copyFileSync(source, destination);
      restored += 1;
    } catch { /* ignore */ }
  }
  try { fs.rmSync(state.backupDir, { recursive: true, force: true }); } catch { /* ignore */ }
  clearPatchState(patchId);
  return { removed, restored };
}

function normalizeBlockText(value) {
  return String(value || '').replace(/\r\n?/g, '\n').replace(/\n*$/, '\n');
}

function readFileEditState(patch) {
  const state = readPatchState(patch.id);
  if (!state || state.kind !== 'file-edit' || !state.targetDir || !state.file || !state.block) return null;
  const filePath = path.resolve(state.targetDir, state.file);
  if (!isInside(state.targetDir, filePath)) return null;
  try {
    const content = fs.readFileSync(filePath, 'utf8').replace(/\r\n?/g, '\n');
    if (content.includes(String(state.block).replace(/\n$/, ''))) return state;
  } catch {
    /* dosya yok veya okunamadı */
  }
  return null;
}

function applyFileEdit(patch, targetDir) {
  if (!targetDir) throw new Error('Düzenlenecek dosyanın klasörü seçilmedi.');
  const targetRoot = path.resolve(targetDir);
  if (!fs.existsSync(targetRoot) || !fs.statSync(targetRoot).isDirectory()) throw new Error('Seçilen klasör bulunamadı.');
  const filePath = path.resolve(targetRoot, patch.editFile.file);
  if (!isInside(targetRoot, filePath)) throw new Error('Dosya yolu seçilen klasörün dışında.');
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    throw new Error(`Seçilen klasörde ${patch.editFile.file} bulunamadı. LarpMoreBetter klasörünü seçtiğinden emin ol.`);
  }
  const existing = readPatchState(patch.id);
  if (existing) {
    if (readFileEditState(patch)) throw new Error('Bu yama zaten yüklü. Önce kaldır, sonra yeniden uygula.');
    clearPatchState(patch.id);
  }
  const original = fs.readFileSync(filePath, 'utf8');
  const block = normalizeBlockText(patch.editFile.append);
  const normalizedOriginal = original.replace(/\r\n?/g, '\n');
  if (normalizedOriginal.includes(block.replace(/\n$/, ''))) {
    throw new Error(`${patch.editFile.file} içinde bu ayarlar zaten bulunuyor.`);
  }
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const blockText = block.replace(/\n/g, eol);
  const needsSeparator = original.length > 0 && !original.endsWith('\n') && !original.endsWith('\r');
  const addition = (needsSeparator ? eol : '') + blockText;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(backupRoot(), `${patch.id}-${stamp}`);
  const backupPath = path.join(backupDir, patch.editFile.file);
  fs.mkdirSync(backupDir, { recursive: true });
  fs.copyFileSync(filePath, backupPath);
  try {
    fs.writeFileSync(filePath, original + addition, 'utf8');
    writePatchState(patch.id, {
      kind: 'file-edit',
      targetDir: targetRoot,
      file: patch.editFile.file,
      filePath,
      block,
      addition,
      backupPath,
      installedAt: new Date().toISOString(),
    });
  } catch (error) {
    try { fs.rmSync(backupDir, { recursive: true, force: true }); } catch { /* ignore */ }
    clearPatchState(patch.id);
    throw new Error(`${patch.editFile.file} güncellenemedi: ${error.message}`);
  }
  return {
    id: patch.id,
    killed: [],
    applied: [patch.editFile.label || `${patch.editFile.file} güncellendi`],
    skipped: [],
    failed: [],
    files: 1,
    overwritten: 0,
    added: 0,
    targetDir: targetRoot,
  };
}

function revertFileEdit(patch) {
  const state = readPatchState(patch.id);
  if (!state || state.kind !== 'file-edit') {
    return {
      id: patch.id,
      removed: [],
      skipped: [`${patch.editFile.file} için yüklü kayıt yok`],
      failed: [],
      filesRemoved: 0,
      filesRestored: 0,
    };
  }
  const targetRoot = path.resolve(state.targetDir || '');
  const filePath = path.resolve(targetRoot, state.file || patch.editFile.file);
  const removed = [];
  const skipped = [];
  const failed = [];
  let filesRestored = 0;
  if (!isInside(targetRoot, filePath)) {
    failed.push(`${state.file} yolu geçersiz`);
  } else if (!fs.existsSync(filePath)) {
    skipped.push(`${state.file} bulunamadı`);
  } else {
    try {
      const current = fs.readFileSync(filePath, 'utf8');
      const block = normalizeBlockText(state.block || patch.editFile.append);
      let updated = null;
      if (state.addition && current.endsWith(state.addition)) {
        updated = current.slice(0, current.length - state.addition.length);
      } else {
        const lfCurrent = current.replace(/\r\n?/g, '\n');
        const index = lfCurrent.lastIndexOf(block);
        if (index >= 0) {
          const lfUpdated = lfCurrent.slice(0, index) + lfCurrent.slice(index + block.length);
          const eol = current.includes('\r\n') ? '\r\n' : '\n';
          updated = lfUpdated.replace(/\n/g, eol);
        }
      }
      if (updated === null) {
        skipped.push(`${state.file} içinde eklenen blok bulunamadı`);
      } else {
        fs.writeFileSync(filePath, updated, 'utf8');
        removed.push(`${state.file} düzenlemesi geri alındı`);
        filesRestored = 1;
      }
    } catch (error) {
      failed.push(`${state.file}: ${error.message}`);
    }
  }
  if (!failed.length) {
    try {
      if (state.backupPath) fs.rmSync(path.dirname(state.backupPath), { recursive: true, force: true });
    } catch { /* ignore */ }
    clearPatchState(patch.id);
  }
  return { id: patch.id, removed, skipped, failed, filesRemoved: 0, filesRestored };
}

async function applyCreatorPatch(patchId, { targetDir = '' } = {}) {
  return withManifest(async (manifest, tempFile) => {
    const patch = manifest.patches.find((item) => item.id === patchId);
    if (!patch) throw new Error('Yama bulunamadı.');
    if (patch.editFile) return applyFileEdit(patch, targetDir);
    if (patch.install) {
      if (readPatchState(patch.id)) throw new Error('Bu yama zaten yüklü. Önce kaldır, sonra yeniden uygula.');
      if (!targetDir) throw new Error('Kurulum için klasör seçilmedi.');
      if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) throw new Error('Seçilen klasör bulunamadı.');
      const missing = patch.expect.filter((entry) => !fs.existsSync(path.join(targetDir, entry)));
      if (missing.length) throw new Error(`Seçilen klasör bu yama için uygun değil: ${missing.join(', ')} bulunamadı.`);
    }
    const downloaded = await downloadStepFiles(patch);
    const prepared = {
      patches: manifest.patches.map((item) => ({
        ...item,
        steps: item.steps.map((step) => {
          if (step.type !== 'download') return step;
          return { ...step, type: 'run', file: downloaded.get(step.file) || '' };
        }),
      })),
    };
    const preparedFile = path.join(os.tmpdir(), `xmenu-creator-run-${Date.now()}.json`);
    fs.writeFileSync(preparedFile, JSON.stringify(prepared), 'utf8');
    try {
      const result = await runPowerShellJson((resultFile) => APPLY_SCRIPT(preparedFile, patchId, resultFile));
      let payload = null;
      if (patch.install) payload = await installPayload(patch, targetDir);
      const applied = Array.isArray(result.applied) ? result.applied : [];
      if (payload) applied.push(`${payload.fileCount} dosya yazıldı (${payload.overwritten} dosya yedeklendi)`);
      return {
        id: patchId,
        killed: Array.isArray(result.killed) ? result.killed : [],
        applied,
        skipped: Array.isArray(result.skipped) ? result.skipped : [],
        failed: Array.isArray(result.failed) ? result.failed : [],
        files: payload?.fileCount ?? 0,
        overwritten: payload?.overwritten ?? 0,
        added: payload?.added ?? 0,
        targetDir: payload?.targetDir || '',
      };
    } finally {
      try { fs.unlinkSync(preparedFile); } catch { /* ignore */ }
      cleanupDownloads(patch, downloaded);
    }
  }, { fresh: true });
}

async function revertCreatorPatch(patchId) {
  return withManifest(async (manifest, tempFile) => {
    const patch = manifest.patches.find((item) => item.id === patchId);
    if (patch?.editFile) return revertFileEdit(patch);
    const result = await runPowerShellJson((resultFile) => REVERT_SCRIPT(tempFile, patchId, resultFile));
    const payload = patch?.install ? restorePayload(patchId) : { removed: 0, restored: 0 };
    const removed = Array.isArray(result.removed) ? [...result.removed] : [];
    if (payload.restored) removed.push(`${payload.restored} dosya geri yüklendi`);
    if (payload.removed) removed.push(`${payload.removed} dosya silindi`);
    return {
      id: patchId,
      removed,
      skipped: Array.isArray(result.skipped) ? result.skipped : [],
      failed: Array.isArray(result.failed) ? result.failed : [],
      filesRemoved: payload.removed,
      filesRestored: payload.restored,
    };
  });
}

module.exports = { getCreatorPatches, applyCreatorPatch, revertCreatorPatch };
