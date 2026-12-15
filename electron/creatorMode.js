const { app } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MANIFEST_URL = 'https://raw.githubusercontent.com/xbar1s/xMenu/main/patches/creator-mode.json';
const MANIFEST_TIMEOUT_MS = 15000;
const POWERSHELL_TIMEOUT_MS = 90000;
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
    const data = JSON.parse(raw);
    if (Array.isArray(data.patches)) return data;
  } catch {
    /* no cache */
  }
  return null;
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
    return { type, url, file, label, deleteAfter: raw.deleteAfter !== false };
  }
  if (type === 'run') {
    const file = sanitizeName(raw.file);
    if (!file) return null;
    const args = Array.isArray(raw.args) ? raw.args.map((item) => String(item)) : [];
    return { type, file, args, label, timeoutMs: Number(raw.timeoutMs) || 0 };
  }
  return null;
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

async function withManifest(fn) {
  const manifest = await getManifest();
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
    patches: manifest.patches.map((patch) => ({
      id: patch.id,
      title: patch.title,
      summary: patch.summary,
      category: patch.category,
      details: patch.details,
      author: patch.author,
      closeGame: patch.closeGame,
      stepCount: patch.steps.length,
      installed: Boolean(states?.[patch.id]?.installed),
    })),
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

async function applyCreatorPatch(patchId) {
  return withManifest(async (manifest, tempFile) => {
    const patch = manifest.patches.find((item) => item.id === patchId);
    if (!patch) throw new Error('Yama bulunamadı.');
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
      return {
        id: patchId,
        killed: Array.isArray(result.killed) ? result.killed : [],
        applied: Array.isArray(result.applied) ? result.applied : [],
        skipped: Array.isArray(result.skipped) ? result.skipped : [],
        failed: Array.isArray(result.failed) ? result.failed : [],
      };
    } finally {
      try { fs.unlinkSync(preparedFile); } catch { /* ignore */ }
      cleanupDownloads(patch, downloaded);
    }
  });
}

async function revertCreatorPatch(patchId) {
  return withManifest(async (_manifest, tempFile) => {
    const result = await runPowerShellJson((resultFile) => REVERT_SCRIPT(tempFile, patchId, resultFile));
    return {
      id: patchId,
      removed: Array.isArray(result.removed) ? result.removed : [],
      skipped: Array.isArray(result.skipped) ? result.skipped : [],
      failed: Array.isArray(result.failed) ? result.failed : [],
    };
  });
}

module.exports = { getCreatorPatches, applyCreatorPatch, revertCreatorPatch };
