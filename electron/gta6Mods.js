const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const CACHE_VERSION = 1;
const SOURCE_ORIGIN = 'https://gta6-mods.fr';
const SOURCE_HOSTS = new Set(['gta6-mods.fr', 'www.gta6-mods.fr']);
const LISTING_URL = `${SOURCE_ORIGIN}/tr/modlar/`;
const API_URL = `${SOURCE_ORIGIN}/wp-json/wp/v2/mods`;
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 xMenu/1.2.8';
const PER_PAGE = 100;
const MAX_PAGES = 6;
const PAGE_TIMEOUT_MS = 20000;
const DETAIL_TIMEOUT_MS = 25000;
const PAGE_DELAY_MS = 350;
const FULL_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;
const QUICK_SYNC_INTERVAL_MS = 10 * 60 * 1000;
const DESCRIPTION_MAX_CHARS = 1400;

const state = {
  loaded: false,
  items: {},
  updatedAt: 0,
  lastFullSync: 0,
  lastQuickSync: 0,
  initialSyncDone: false,
  totalPages: 0,
  lastError: '',
  progress: null,
  fullSyncRunning: false,
  quickSyncRunning: false,
  initialPromise: null,
  fullSyncPromise: null,
  timer: null,
  notifyTimer: null,
};

function logError(scope, error) {
  const message = error && error.message ? error.message : String(error);
  console.warn(`[gta6mods] ${scope}: ${message}`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cachePath() {
  return path.join(app.getPath('userData'), 'gta6mods-catalog-cache.json');
}

function ensureLoaded() {
  if (state.loaded) return;
  state.loaded = true;
  try {
    const raw = fs.readFileSync(cachePath(), 'utf8');
    const data = JSON.parse(raw);
    if (data && data.version === CACHE_VERSION && data.items && typeof data.items === 'object') {
      for (const [id, item] of Object.entries(data.items)) {
        if (item && typeof item === 'object' && item.id && item.name) state.items[id] = item;
      }
      state.updatedAt = Number(data.updatedAt) || 0;
      state.lastFullSync = Number(data.lastFullSync) || 0;
      state.lastQuickSync = Number(data.lastQuickSync) || 0;
      state.initialSyncDone = Boolean(data.initialSyncDone);
      state.totalPages = Number(data.totalPages) || 0;
    }
  } catch {
    /* no cache yet or invalid */
  }
  startAutoRefresh();
}

function saveCache() {
  try {
    const target = cachePath();
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const payload = JSON.stringify({
      version: CACHE_VERSION,
      updatedAt: state.updatedAt,
      lastFullSync: state.lastFullSync,
      lastQuickSync: state.lastQuickSync,
      initialSyncDone: state.initialSyncDone,
      totalPages: state.totalPages,
      items: state.items,
    });
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, payload, 'utf8');
    try {
      fs.renameSync(tmp, target);
    } catch {
      fs.writeFileSync(target, payload, 'utf8');
      try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    }
  } catch (error) {
    logError('cache write', error);
  }
}

function getMeta() {
  return {
    source: 'gta6mods',
    sourceLabel: 'GTA6-Mods',
    sourceUrl: LISTING_URL,
    updatedAt: state.updatedAt,
    lastFullSync: state.lastFullSync,
    lastQuickSync: state.lastQuickSync,
    total: Object.keys(state.items).length,
    totalPages: state.totalPages,
    initialSyncDone: state.initialSyncDone,
    syncing: state.fullSyncRunning || state.quickSyncRunning,
    progress: state.progress,
    lastError: state.lastError,
  };
}

function scheduleNotify() {
  if (state.notifyTimer) return;
  state.notifyTimer = setTimeout(() => {
    state.notifyTimer = null;
    try {
      const meta = getMeta();
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed() && window.webContents && !window.webContents.isDestroyed()) {
          window.webContents.send('gta6mods:updated', meta);
        }
      }
    } catch (error) {
      logError('notify', error);
    }
  }, 900);
  state.notifyTimer.unref?.();
}

function assertAllowedUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !SOURCE_HOSTS.has(url.hostname)) {
    throw new Error('GTA6-Mods adresine izin verilmiyor.');
  }
  return url;
}

async function fetchText(url, accept = 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8', timeoutMs = PAGE_TIMEOUT_MS) {
  assertAllowedUrl(url);
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'User-Agent': USER_AGENT,
          Accept: accept,
          'Accept-Language': 'en-US,en;q=0.9,tr;q=0.8',
        },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const finalUrl = new URL(response.url || url);
      if (finalUrl.protocol !== 'https:' || !SOURCE_HOSTS.has(finalUrl.hostname)) {
        throw new Error('Beklenmeyen yönlendirme adresi.');
      }
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt === 0) await sleep(700);
    }
  }
  throw lastError;
}

async function fetchJson(url, timeoutMs = PAGE_TIMEOUT_MS) {
  const text = await fetchText(url, 'application/json', timeoutMs);
  return JSON.parse(text);
}

const ENTITY_MAP = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', times: '×', bull: '•',
  copy: '©', reg: '®', deg: '°', eacute: 'é', egrave: 'è', agrave: 'à',
  ccedil: 'ç', ecirc: 'ê', ocirc: 'ô', ucirc: 'û', icirc: 'î',
};

function decodeEntities(value) {
  return String(value || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try { return String.fromCodePoint(parseInt(hex, 16)); } catch { return ''; }
    })
    .replace(/&#(\d+);/g, (_, num) => {
      try { return String.fromCodePoint(Number(num)); } catch { return ''; }
    })
    .replace(/&([a-z]+);/gi, (match, name) => (ENTITY_MAP[name.toLowerCase()] ?? match));
}

function stripTags(html, { keepBreaks = false } = {}) {
  let text = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, keepBreaks ? '\n' : ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, keepBreaks ? '\n' : ' ')
    .replace(/<[^>]+>/g, ' ');
  text = decodeEntities(text).replace(/\u00a0/g, ' ');
  if (keepBreaks) {
    return text
      .split('\n')
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  return text.replace(/\s+/g, ' ').trim();
}

function htmlToPlainText(html) {
  let text = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  text = decodeEntities(text).replace(/\u00a0/g, ' ');
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function truncateAtWord(text, maxChars) {
  const value = String(text || '');
  if (value.length <= maxChars) return value;
  const slice = value.slice(0, maxChars);
  const lastBreak = Math.max(slice.lastIndexOf('\n'), slice.lastIndexOf(' '));
  const cut = lastBreak > maxChars * 0.6 ? slice.slice(0, lastBreak) : slice;
  return `${cut.replace(/[\s,.;:–—-]+$/, '').trim()}…`;
}

function resolveCategoryKey(mainSlug, subSlugs = []) {
  const has = (slug) => subSlugs.includes(slug);
  if (mainSlug === 'armes') return 'weapons';
  if (mainSlug === 'graphiques') return 'graphics';
  if (mainSlug === 'joueur') return 'player';
  if (mainSlug === 'maps') return 'maps';
  if (mainSlug === 'vehicules') return 'fun';
  if (mainSlug === 'outils') return has('script-hook') ? 'scripthook' : 'tools';
  if (mainSlug === 'divers') {
    if (has('sons-divers') || has('son')) return 'audio';
    if (has('compatibilite-configuration')) return 'fixes';
    if (has('traductions')) return 'other';
    if (has('telephone') || has('animations')) return 'fun';
    return 'other';
  }
  if (mainSlug === 'scripts') {
    if (has('trainer')) return 'modmenu';
    if (has('script-hook')) return 'scripthook';
    if (has('armes')) return 'weapons';
    if (has('joueur')) return 'player';
    if (has('interface-hud')) return 'graphics';
    if (has('monde-environnement')) return 'maps';
    if (has('gestionnaire-de-mods')) return 'tools';
    if (has('missions') || has('vehicules') || has('gameplay') || has('pnj-ia') || has('police-urgence')) return 'fun';
    if (has('editeur-de-config') || has('editeur-darchives-fichiers-du-jeu') || has('editeur-de-maps')) return 'tools';
    return 'scripthook';
  }
  return 'other';
}

function timestampFromIso(value) {
  const text = String(value || '').trim();
  if (!text) return 0;
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(text) ? `${text}Z` : text;
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseRestItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const embedded = raw._embedded && typeof raw._embedded === 'object' ? raw._embedded : {};
  const terms = (Array.isArray(embedded['wp:term']) ? embedded['wp:term'] : []).flat().filter((term) => term && typeof term === 'object');
  const termById = new Map(terms.map((term) => [term.id, term]));
  const mainTerms = (Array.isArray(raw.mod_category) ? raw.mod_category : []).map((id) => termById.get(id)).filter(Boolean);
  const mainNames = [...new Set(mainTerms.map((term) => decodeEntities(term.name)).filter(Boolean))];
  const mainSlugs = mainTerms.map((term) => String(term.slug || '').toLowerCase()).filter(Boolean);
  const subTerms = terms.filter((term) => /^sous-categor/i.test(String(term.taxonomy || '')));
  const subNames = [...new Set(subTerms.map((term) => decodeEntities(term.name)).filter(Boolean))];
  const subSlugs = subTerms.map((term) => String(term.slug || '').toLowerCase()).filter(Boolean);
  const name = stripTags(raw.title?.rendered || '');
  const slug = String(raw.slug || '').trim();
  if (!raw.id || !slug || !name) return null;
  const author = decodeEntities(embedded.author?.[0]?.name || '');
  const media = embedded['wp:featuredmedia']?.[0] || {};
  const imageUrl = typeof media.source_url === 'string' ? decodeEntities(media.source_url) : '';
  const datePublished = String(raw.date || raw.date_gmt || '').slice(0, 10);
  const publishedAt = timestampFromIso(raw.date_gmt || raw.date);
  const encodedSlug = encodeURIComponent(slug);
  const sourceCategory = [...mainNames, ...subNames].join(' / ') || 'GTA 6';
  return {
    id: `g6-${raw.id}`,
    source: 'gta6mods',
    sourceId: String(raw.id),
    sourceLabel: 'GTA6-Mods',
    sourceUrl: LISTING_URL,
    slug,
    name,
    category: mainNames[0] || 'Other',
    categoryKey: resolveCategoryKey(mainSlugs[0] || '', subSlugs),
    sourceCategory,
    summary: '',
    description: '',
    author,
    version: '',
    datePublished,
    publishedAt,
    sizeText: '',
    downloads: 0,
    likes: 0,
    rating: null,
    ratingCount: 0,
    bannerUrl: imageUrl,
    iconUrl: imageUrl,
    thumbs: imageUrl ? [imageUrl] : [],
    images: imageUrl ? [imageUrl] : [],
    pageUrl: `${SOURCE_ORIGIN}/en/${encodedSlug}/`,
    pageUrlTr: `${SOURCE_ORIGIN}/tr/${encodedSlug}/`,
    downloadUrl: '',
    externalUrl: '',
    repo: '',
    repoUrl: '',
    works: [],
    status: 'GTA6-Mods',
    detailLoaded: false,
  };
}

function parseRestList(list) {
  return (Array.isArray(list) ? list : []).map(parseRestItem).filter(Boolean);
}

function mergeListingItems(rawItems, { initial = false } = {}) {
  let changed = 0;
  const now = Date.now();
  for (const raw of rawItems) {
    const existing = state.items[raw.id];
    if (existing) {
      const merged = {
        ...existing,
        name: raw.name || existing.name,
        slug: raw.slug || existing.slug,
        category: raw.category || existing.category,
        categoryKey: raw.categoryKey || existing.categoryKey,
        sourceCategory: raw.sourceCategory || existing.sourceCategory,
        author: raw.author || existing.author,
        datePublished: raw.datePublished || existing.datePublished,
        publishedAt: raw.publishedAt || existing.publishedAt,
        bannerUrl: existing.detailLoaded ? existing.bannerUrl : (raw.bannerUrl || existing.bannerUrl),
        iconUrl: existing.detailLoaded ? existing.iconUrl : (raw.iconUrl || existing.iconUrl),
        thumbs: existing.detailLoaded ? existing.thumbs : (raw.thumbs?.length ? raw.thumbs : existing.thumbs),
        images: existing.detailLoaded ? existing.images : (raw.images?.length ? raw.images : existing.images),
        pageUrl: raw.pageUrl || existing.pageUrl,
        pageUrlTr: raw.pageUrlTr || existing.pageUrlTr,
        listedAt: existing.listedAt || raw.publishedAt || now,
      };
      if (JSON.stringify(merged) !== JSON.stringify(existing)) {
        state.items[raw.id] = merged;
        changed += 1;
      }
    } else {
      state.items[raw.id] = {
        ...raw,
        detailLoaded: false,
        listedAt: initial ? (raw.publishedAt || now) : now,
      };
      changed += 1;
    }
  }
  if (changed > 0) state.updatedAt = now;
  return changed;
}

async function fetchListingPage(page) {
  const url = page <= 1
    ? `${API_URL}?per_page=${PER_PAGE}&page=1&_embed=1`
    : `${API_URL}?per_page=${PER_PAGE}&page=${page}&_embed=1`;
  const data = await fetchJson(url);
  if (!Array.isArray(data)) throw new Error('GTA6-Mods listesi beklenmeyen biçimde döndü.');
  return parseRestList(data);
}

async function syncFull({ initial = false } = {}) {
  if (state.fullSyncRunning) return state.fullSyncPromise;
  const run = (async () => {
    state.fullSyncRunning = true;
    try {
      const firstUrl = `${API_URL}?per_page=${PER_PAGE}&page=1&_embed=1`;
      // İlk sayfayı başlıklardaki toplam sayfa bilgisiyle birlikte al.
      let totalPages = 1;
      let firstText;
      try {
        const response = await fetch(firstUrl, {
          redirect: 'follow',
          signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', 'Accept-Language': 'en-US,en;q=0.9,tr;q=0.8' },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const finalUrl = new URL(response.url || firstUrl);
        if (finalUrl.protocol !== 'https:' || !SOURCE_HOSTS.has(finalUrl.hostname)) throw new Error('Beklenmeyen yönlendirme adresi.');
        totalPages = Math.max(1, Math.min(MAX_PAGES, Number(response.headers.get('x-wp-totalpages')) || 1));
        firstText = await response.text();
      } catch (error) {
        state.lastError = error && error.message ? error.message : String(error);
        throw error;
      }
      const firstData = JSON.parse(firstText);
      if (!Array.isArray(firstData)) throw new Error('GTA6-Mods listesi beklenmeyen biçimde döndü.');
      let changed = mergeListingItems(parseRestList(firstData), { initial });
      state.totalPages = totalPages;
      state.updatedAt = Date.now();
      state.lastError = '';
      state.lastQuickSync = Date.now();
      saveCache();
      scheduleNotify();

      for (let page = 2; page <= totalPages; page += 1) {
        state.progress = { phase: 'listing', current: page, total: totalPages };
        scheduleNotify();
        try {
          const rawItems = await fetchListingPage(page);
          changed += mergeListingItems(rawItems, { initial });
        } catch (error) {
          logError(`sync page ${page}`, error);
        }
        if (page <= totalPages) await sleep(PAGE_DELAY_MS);
      }
      state.lastFullSync = Date.now();
      state.initialSyncDone = true;
      state.updatedAt = Date.now();
      saveCache();
      scheduleNotify();
      return changed;
    } finally {
      state.fullSyncRunning = false;
      state.progress = null;
      saveCache();
      scheduleNotify();
    }
  })();
  state.fullSyncPromise = run;
  try {
    return await run;
  } finally {
    state.fullSyncPromise = null;
  }
}

async function quickSync() {
  if (state.quickSyncRunning) return 0;
  state.quickSyncRunning = true;
  state.progress = { phase: 'quick', current: 1, total: 1 };
  scheduleNotify();
  try {
    const rawItems = await fetchListingPage(1);
    if (!rawItems.length) throw new Error('GTA6-Mods listesi boş döndü.');
    const changed = mergeListingItems(rawItems);
    state.updatedAt = Date.now();
    state.lastQuickSync = Date.now();
    state.lastError = '';
    saveCache();
    scheduleNotify();
    return changed;
  } finally {
    state.quickSyncRunning = false;
    state.progress = null;
    saveCache();
    scheduleNotify();
  }
}

function syncIsStale() {
  const now = Date.now();
  if (!state.lastFullSync || now - state.lastFullSync > FULL_SYNC_INTERVAL_MS) return true;
  return false;
}

function kickBackgroundSync() {
  if (state.fullSyncRunning || state.quickSyncRunning) return;
  if (syncIsStale()) {
    fullSync({ initial: !state.initialSyncDone || Object.keys(state.items).length === 0 }).catch((error) => logError('background full sync', error));
    return;
  }
  if (!state.lastQuickSync || Date.now() - state.lastQuickSync > QUICK_SYNC_INTERVAL_MS) {
    quickSync().catch((error) => {
      state.lastError = error && error.message ? error.message : String(error);
      logError('background quick sync', error);
    });
  }
}

function startAutoRefresh() {
  if (state.timer) return;
  state.timer = setInterval(() => {
    kickBackgroundSync();
  }, 60 * 1000);
  state.timer.unref?.();
}

function fullSync() {
  return syncFull({ initial: false });
}

function sortedItems() {
  return Object.values(state.items).sort((a, b) => {
    const aDate = a.publishedAt || a.listedAt || 0;
    const bDate = b.publishedAt || b.listedAt || 0;
    return bDate - aDate || String(a.name).localeCompare(String(b.name), 'tr');
  });
}

async function getCatalog(options = {}) {
  ensureLoaded();
  const force = Boolean(options.force);
  if (force) {
    try {
      await fullSync();
    } catch (error) {
      state.lastError = error && error.message ? error.message : String(error);
      logError('force refresh', error);
    }
  } else if (Object.keys(state.items).length === 0) {
    if (!state.initialPromise) {
      state.initialPromise = syncFull({ initial: true })
        .catch((error) => {
          state.lastError = error && error.message ? error.message : String(error);
          logError('initial sync', error);
        })
        .finally(() => { state.initialPromise = null; });
    }
    if (state.initialPromise) await state.initialPromise;
  }
  kickBackgroundSync();
  return { items: sortedItems(), meta: getMeta() };
}

function balancedDivInner(html, startIndex) {
  const openEnd = html.indexOf('>', startIndex);
  if (openEnd < 0) return '';
  let depth = 1;
  let cursor = openEnd + 1;
  while (cursor < html.length && depth > 0) {
    const nextOpen = html.indexOf('<div', cursor);
    const nextClose = html.indexOf('</div>', cursor);
    if (nextClose < 0) break;
    if (nextOpen >= 0 && nextOpen < nextClose) {
      depth += 1;
      cursor = nextOpen + 4;
    } else {
      depth -= 1;
      cursor = nextClose + 6;
    }
  }
  return html.slice(openEnd + 1, depth === 0 ? cursor - 6 : cursor);
}

function extractDescription(html) {
  const patterns = [
    /<div[^>]*class="[^"]*cdt-translated-content-description[^"]*"[^>]*>/i,
    /<div[^>]*class="[^"]*cdt-shortcode-description[^"]*"[^>]*>/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(html);
    if (!match) continue;
    const inner = balancedDivInner(html, match.index);
    const text = htmlToPlainText(inner);
    if (text) return text;
  }
  return '';
}

function firstLinesSummary(text) {
  const lines = String(text || '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line && !/^[=\-_*]{3,}$/.test(line));
  if (!lines.length) return '';
  let summary = lines[0];
  if (summary.length < 80 && lines[1] && !/^[=\-_*]{2,}/.test(lines[1])) {
    summary = `${summary} ${lines[1]}`;
  }
  summary = summary.replace(/\s+/g, ' ').trim();
  return summary.length > 220 ? `${summary.slice(0, 217).trimEnd()}…` : summary;
}

function parseDetailPage(html, existing = {}) {
  const source = String(html || '');
  const detail = {};

  const fullDescription = extractDescription(source);
  if (fullDescription) {
    detail.description = truncateAtWord(fullDescription, DESCRIPTION_MAX_CHARS);
    const summary = firstLinesSummary(fullDescription);
    if (summary) detail.summary = summary;
  }

  const versionMatch = source.match(/<div[^>]*class="[^"]*\bversion1\b[^"]*"[^>]*>[\s\S]{0,1400}?<div[^>]*class="[^"]*elementor-heading-title[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
  if (versionMatch) {
    const version = stripTags(versionMatch[1]);
    if (version && version.length <= 32) detail.version = version;
  }

  const sizeMatch = source.match(/<span[^>]*class="[^"]*gta6-file-size[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
  if (sizeMatch) {
    const sizeText = stripTags(sizeMatch[1]).replace(/^[([\s]+|[)\]]+$/g, '').trim();
    if (sizeText) detail.sizeText = sizeText;
  }

  const downloadMatch = source.match(/href="(https:\/\/gta6-mods\.fr\/(?:tr|en)\/[^"]+\/telechargement\/\d+\/?)"/i)
    || source.match(/href="([^"]*\/telechargement\/\d+\/?)"/i);
  if (downloadMatch) {
    try {
      const href = decodeEntities(downloadMatch[1]);
      const resolved = new URL(href, SOURCE_ORIGIN);
      if (resolved.protocol === 'https:' && SOURCE_HOSTS.has(resolved.hostname)) {
        detail.downloadUrl = resolved.href;
        detail.externalUrl = resolved.href;
      }
    } catch { /* ignore */ }
  }

  const statValue = (name, extraFallback = '') => {
    const idx = source.indexOf(`data-gta6-stat="${name}"`);
    if (idx < 0) return null;
    const slice = source.slice(idx, idx + 3200);
    const h3 = slice.match(/<h3[^>]*class="[^"]*elementor-icon-box-title[^"]*"[^>]*>([\s\S]*?)<\/h3>/i);
    const text = h3 ? stripTags(h3[1]) : '';
    const digits = text.replace(/[^\d]/g, '');
    if (digits) return Number(digits) || 0;
    if (extraFallback) {
      const fallback = slice.match(extraFallback);
      if (fallback) return Number(String(fallback[1]).replace(/[^\d]/g, '')) || 0;
    }
    return null;
  };
  const downloads = statValue('downloads', /gta6-download-count-value[^>]*>([\s\S]*?)<\/span>/i);
  if (downloads != null) detail.downloads = downloads;
  const likes = statValue('likes', /data-store="likes"[^>]*>([\s\S]*?)<\/span>/i);
  if (likes != null) detail.likes = likes;

  const ratingIdx = source.indexOf('data-gta6-rating-card');
  if (ratingIdx >= 0) {
    const ratingSlice = source.slice(ratingIdx, ratingIdx + 2600);
    const ratingText = stripTags(ratingSlice);
    const ratingMatch = ratingText.match(/([\d]+(?:[.,]\d+)?)\s*\/\s*5/);
    if (ratingMatch) {
      const rating = Number(ratingMatch[1].replace(',', '.'));
      if (Number.isFinite(rating) && rating > 0) detail.rating = rating;
    }
    const voteMatch = ratingText.match(/\(([\d.,]+)\s*(?:oy|votes?)\)/i);
    if (voteMatch) detail.ratingCount = Number(voteMatch[1].replace(/[^\d]/g, '')) || 0;
  }

  const dateMatch = source.match(/<time[^>]*class="[^"]*gta6-simple-date[^"]*"[^>]*data-date="(\d{4}-\d{2}-\d{2})"/i);
  if (dateMatch) {
    detail.datePublished = dateMatch[1];
    detail.publishedAt = timestampFromIso(`${dateMatch[1]}T12:00:00Z`);
  }

  const h1Match = source.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1Match && !existing.name) {
    const title = stripTags(h1Match[1]);
    if (title) detail.name = title;
  }

  const images = [...new Set([...source.matchAll(/https:\/\/img\.gta6-mods\.fr\/images-mods\/[^"'\s\\]+/g)].map((match) => decodeEntities(match[0])))]
    .filter((url) => /\.(webp|jpe?g|png|gif|avif)$/i.test(url))
    .slice(0, 12);
  if (images.length) {
    detail.images = images;
    detail.thumbs = images;
    detail.bannerUrl = images[0];
    detail.iconUrl = images[0];
  }

  return detail;
}

async function getModDetail(id, options = {}) {
  ensureLoaded();
  const rawKey = String(id || '');
  const key = rawKey.startsWith('g6-') ? rawKey : `g6-${rawKey}`;
  const existing = state.items[key];
  if (!existing) throw new Error('Mod bulunamadı.');
  if (existing.detailLoaded && !options.force) return { item: existing, meta: getMeta() };
  const slug = String(existing.slug || '').trim();
  if (!slug) throw new Error('Mod bağlantısı bulunamadı.');
  let html;
  try {
    html = await fetchText(`${SOURCE_ORIGIN}/en/${encodeURIComponent(slug)}/`, 'text/html,application/xhtml+xml', DETAIL_TIMEOUT_MS);
  } catch (error) {
    html = await fetchText(`${SOURCE_ORIGIN}/tr/${encodeURIComponent(slug)}/`, 'text/html,application/xhtml+xml', DETAIL_TIMEOUT_MS);
  }
  const detail = parseDetailPage(html, existing);
  const merged = { ...existing, ...detail, detailLoaded: true, detailFetchedAt: Date.now() };
  state.items[key] = merged;
  state.updatedAt = Date.now();
  state.lastError = '';
  saveCache();
  scheduleNotify();
  return { item: merged, meta: getMeta() };
}

function resetMemoryForTests() {
  if (state.timer) clearInterval(state.timer);
  if (state.notifyTimer) clearTimeout(state.notifyTimer);
  state.loaded = false;
  state.items = {};
  state.updatedAt = 0;
  state.lastFullSync = 0;
  state.lastQuickSync = 0;
  state.initialSyncDone = false;
  state.totalPages = 0;
  state.lastError = '';
  state.progress = null;
  state.fullSyncRunning = false;
  state.quickSyncRunning = false;
  state.initialPromise = null;
  state.fullSyncPromise = null;
  state.timer = null;
  state.notifyTimer = null;
}

module.exports = {
  getCatalog,
  getModDetail,
  parseRestItem,
  parseRestList,
  parseDetailPage,
  resolveCategoryKey,
  getMeta,
  _resetMemoryForTests: resetMemoryForTests,
};
