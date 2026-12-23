const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const CACHE_VERSION = 2;
const SOURCE_ORIGIN = 'https://libertycity.net';
const LISTING_URL = `${SOURCE_ORIGIN}/files/gta-6/`;
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 xMenu/1.2.8';
const PAGE_TIMEOUT_MS = 20000;
const DETAIL_TIMEOUT_MS = 25000;
const PAGE_DELAY_MS = 550;
const FULL_SYNC_INTERVAL_MS = 12 * 60 * 60 * 1000;
const QUICK_SYNC_INTERVAL_MS = 10 * 60 * 1000;
const MAX_PAGES = 80;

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
  initialPagePromise: null,
  fullSyncPromise: null,
  timer: null,
  notifyTimer: null,
};

function logError(scope, error) {
  const message = error && error.message ? error.message : String(error);
  console.warn(`[mod-catalog] ${scope}: ${message}`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cachePath() {
  return path.join(app.getPath('userData'), 'mod-catalog-cache.json');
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
    source: 'libertycity',
    sourceLabel: 'LibertyCity',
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
          window.webContents.send('mod-catalog:updated', meta);
        }
      }
    } catch (error) {
      logError('notify', error);
    }
  }, 900);
  state.notifyTimer.unref?.();
}

async function fetchText(url, timeoutMs = PAGE_TIMEOUT_MS) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const finalUrl = new URL(response.url || url);
      if (finalUrl.protocol !== 'https:' || !(finalUrl.hostname === 'libertycity.net' || finalUrl.hostname.endsWith('.libertycity.net'))) {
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

const ENTITY_MAP = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', times: '×', bull: '•',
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

const MONTHS = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function parseLcDate(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const iso = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const named = text.match(/(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})/);
  if (named) {
    const month = MONTHS[named[2].toLowerCase()];
    if (month) return `${named[3]}-${String(month).padStart(2, '0')}-${String(named[1]).padStart(2, '0')}`;
  }
  const numeric = text.match(/(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  if (numeric) return `${numeric[3]}-${String(numeric[2]).padStart(2, '0')}-${String(numeric[1]).padStart(2, '0')}`;
  return '';
}

function dateToTimestamp(dateText) {
  if (!dateText) return 0;
  const value = Date.parse(`${dateText}T12:00:00Z`);
  return Number.isFinite(value) ? value : 0;
}

function mapCategory(parts) {
  const pathText = parts.join(' / ').toLowerCase();
  if (/mod\s*menu|trainer|cheat/.test(pathText)) return 'Mod Menüsü';
  if (/launcher|loader|injector|bootstrap/.test(pathText)) return 'Başlatıcılar';
  if (/script/.test(pathText)) return 'Script Hook';
  if (/multiplayer|online|co-?op|network/.test(pathText)) return 'Multiplayer';
  if (/graphic|texture|visual|weather|reshade|enb|shader/.test(pathText)) return 'Graphics';
  if (/save/.test(pathText)) return 'Kayıtlar';
  if (/fix|patch|performance|optim|update/.test(pathText)) return 'Fixes';
  if (/sound|music|audio|radio/.test(pathText)) return 'Ses';
  if (/weapon|vehicle|car|character|player|gameplay|fun|animation/.test(pathText)) return 'Fun';
  if (/program|tool/.test(pathText)) return 'Araçlar';
  if (/wallpaper|screenshot|artwork|trailer|video/.test(pathText)) return 'Graphics';
  if (/clothes|clothing|outfit|wardrobe|fashion/.test(pathText)) return 'Fun';
  if (/translation|localization|localisation|various/.test(pathText)) return 'Other';
  const last = parts[parts.length - 1];
  return last || 'Other';
}

function parseCategoryFromTitles(titles) {
  const parts = titles
    .map((item) => decodeEntities(item).replace(/\s*\/\s*GTA 6\s*$/i, '').trim())
    .filter((item) => item && !/^gta\s*6$/i.test(item));
  return {
    category: mapCategory(parts),
    sourceCategory: parts.join(' / ') || 'GTA 6',
  };
}

function extractCategory(chunk) {
  const breadcrumb = chunk.match(/<div class="p_value m_value">([\s\S]*?)<\/div>/i)
    || chunk.match(/<div class="gp2 cat">([\s\S]*?)<\/div>/i);
  if (breadcrumb) {
    const titles = [...breadcrumb[1].matchAll(/<a[^>]*title="([^"]*)"[^>]*>[\s\S]*?<\/a>/gi)].map((m) => m[1]);
    if (titles.length) return parseCategoryFromTitles(titles);
    const texts = [...breadcrumb[1].matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => stripTags(m[1]));
    if (texts.length) return parseCategoryFromTitles(texts);
  }
  return { category: 'Other', sourceCategory: 'GTA 6' };
}

function parseImages(chunk) {
  const thumbs = [];
  const fulls = [];
  const seen = new Set();
  for (const match of chunk.matchAll(/<li[^>]*data-thumb="([^"]+)"[^>]*data-src="([^"]+)"[^>]*>/gi)) {
    const thumb = decodeEntities(match[1]);
    const full = decodeEntities(match[2]);
    if (!thumb || seen.has(thumb)) continue;
    seen.add(thumb);
    thumbs.push(thumb);
    fulls.push(full || thumb);
  }
  if (!thumbs.length) {
    for (const match of chunk.matchAll(/<img[^>]*itemprop="image"[^>]*src="([^"]+)"[^>]*>/gi)) {
      const src = decodeEntities(match[1]);
      if (src && !seen.has(src)) {
        seen.add(src);
        thumbs.push(src);
        fulls.push(src);
      }
    }
  }
  return { thumbs, images: fulls };
}

function parseListingPage(html) {
  const items = [];
  if (typeof html !== 'string' || !html) return items;
  const chunks = html.split(/<div\s+class="[^"]*\bfileblock\b[^"]*">/i).slice(1);
  for (const chunk of chunks) {
    const titleMatch = chunk.match(/<h3[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!titleMatch) continue;
    const pageUrl = new URL(decodeEntities(titleMatch[1]), SOURCE_ORIGIN).href;
    const idMatch = pageUrl.match(/\/files\/(?:gta-6\/)?(\d+)-/) || pageUrl.match(/\/files\/(?:gta-6\/)?file(\d+)\.html/);
    if (!idMatch) continue;
    const sourceId = idMatch[1];
    const pageUrlSafe = pageUrl;
    if (!pageUrlSafe.startsWith(`${SOURCE_ORIGIN}/files/`)) continue;
    const name = stripTags(titleMatch[2]);
    if (!name) continue;

    const uploadedBlock = chunk.match(/<div class="icons">([\s\S]*?)<\/div>/i);
    const uploadedMatch = chunk.match(/<span class="p_title">Uploaded:<\/span>\s*<div class="p_value">([^<]+)<\/div>/i);
    const datePublished = parseLcDate(uploadedMatch ? uploadedMatch[1] : (uploadedBlock ? stripTags(uploadedBlock[1]) : ''));

    const authorMatch = chunk.match(/<span class="p_title">Author:<\/span>\s*<div class="p_value"[^>]*>([\s\S]*?)<\/div>/i);
    const author = authorMatch ? stripTags(authorMatch[1]) : '';

    const uploaderMatch = chunk.match(/<span class="p_title">Uploaded by:<\/span>\s*<div class="p_value"[^>]*>([\s\S]*?)<\/div>/i);
    const uploader = uploaderMatch ? stripTags(uploaderMatch[1]) : '';

    const sizeMatch = chunk.match(/<span class="p_title">Size:<\/span>\s*<div class="p_value">([^<]+)<\/div>/i);
    const sizeText = sizeMatch ? stripTags(sizeMatch[1]) : '';

    const downloadsMatch = chunk.match(/<span class="p_title">Downloads:<\/span>\s*<div class="p_value">([^<]+)<\/div>/i);
    const downloads = downloadsMatch ? Number(String(downloadsMatch[1]).replace(/[^\d]/g, '')) || 0 : 0;

    let summary = '';
    const descIndex = chunk.search(/<div class="description"/i);
    if (descIndex >= 0) {
      const descSlice = chunk.slice(descIndex, descIndex + 6000);
      const desk = descSlice.match(/<div class="desk_only">([\s\S]*?)<\/div>/i);
      const mob = descSlice.match(/<div class="mob_only">([\s\S]*?)<\/div>/i);
      summary = stripTags((desk && desk[1]) || (mob && mob[1]) || '');
    }
    summary = summary.replace(/\s*\.\.\.\s*$/, '').trim();

    const { category, sourceCategory } = extractCategory(chunk);
    const { thumbs, images } = parseImages(chunk);
    const downloadUrl = `${SOURCE_ORIGIN}/index.php?do=files&op=showfile&v2=0&lid=${sourceId}`;

    items.push({
      id: `lc-${sourceId}`,
      source: 'libertycity',
      sourceId,
      sourceLabel: 'LibertyCity',
      name,
      category,
      sourceCategory,
      summary: summary || 'Bu mod için açıklama bulunmuyor.',
      description: summary || '',
      author: author || uploader || '',
      uploader,
      version: '',
      datePublished,
      publishedAt: dateToTimestamp(datePublished),
      sizeText,
      downloads,
      rating: null,
      ratingCount: 0,
      bannerUrl: thumbs[0] || '',
      iconUrl: thumbs[0] || '',
      thumbs,
      images,
      pageUrl: pageUrlSafe,
      downloadUrl,
      externalUrl: downloadUrl,
      repoUrl: '',
      repo: '',
      works: [],
      likes: downloads,
      status: 'LibertyCity',
      detailLoaded: false,
    });
  }
  return items;
}

function detectTotalPages(html) {
  let max = 0;
  for (const match of String(html || '').matchAll(/\/files\/gta-6\/page(\d+)\//gi)) {
    const page = Number(match[1]);
    if (Number.isFinite(page) && page > max) max = page;
  }
  return max ? Math.min(max, MAX_PAGES) : 1;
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
        category: raw.category || existing.category,
        sourceCategory: raw.sourceCategory || existing.sourceCategory,
        summary: raw.summary || existing.summary,
        author: raw.author || existing.author,
        uploader: raw.uploader || existing.uploader,
        datePublished: raw.datePublished || existing.datePublished,
        publishedAt: raw.publishedAt || existing.publishedAt,
        sizeText: raw.sizeText || existing.sizeText,
        downloads: raw.downloads || existing.downloads,
        likes: raw.downloads || existing.likes,
        bannerUrl: existing.detailLoaded ? existing.bannerUrl : (raw.bannerUrl || existing.bannerUrl),
        iconUrl: existing.detailLoaded ? existing.iconUrl : (raw.iconUrl || existing.iconUrl),
        thumbs: existing.detailLoaded ? existing.thumbs : (raw.thumbs?.length ? raw.thumbs : existing.thumbs),
        images: existing.detailLoaded ? existing.images : (raw.images?.length ? raw.images : existing.images),
        pageUrl: raw.pageUrl || existing.pageUrl,
        externalUrl: raw.downloadUrl || existing.externalUrl,
        downloadUrl: existing.detailLoaded ? existing.downloadUrl : (raw.downloadUrl || existing.downloadUrl),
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

function listingPageUrl(page) {
  return page <= 1 ? LISTING_URL : `${SOURCE_ORIGIN}/files/gta-6/page${page}/`;
}

async function fetchListingPage(page, options = {}) {
  const html = await fetchText(listingPageUrl(page));
  const rawItems = parseListingPage(html);
  const totalPages = page === 1 ? detectTotalPages(html) : state.totalPages;
  if (page === 1) state.totalPages = totalPages;
  const initial = Boolean(options.initial);
  const changed = mergeListingItems(rawItems, { initial });
  state.updatedAt = Date.now();
  if (page === 1) state.lastQuickSync = Date.now();
  state.lastError = '';
  saveCache();
  scheduleNotify();
  return { rawItems, changed, totalPages };
}

async function quickSync({ initial = false } = {}) {
  if (state.quickSyncRunning) return 0;
  state.quickSyncRunning = true;
  state.progress = { phase: 'quick', current: 1, total: 1 };
  scheduleNotify();
  try {
    const result = await fetchListingPage(1, { initial });
    if (result.rawItems.length === 0) throw new Error('LibertyCity listesi boş döndü.');
    return result.changed;
  } finally {
    state.quickSyncRunning = false;
    state.progress = null;
    saveCache();
    scheduleNotify();
  }
}

async function fullSync({ initial = false } = {}) {
  if (state.fullSyncRunning) return state.fullSyncPromise;
  const run = (async () => {
    state.fullSyncRunning = true;
    let page = 1;
    let totalPages = state.totalPages || 1;
    let failures = 0;
    try {
      while (page <= Math.min(totalPages, MAX_PAGES)) {
        state.progress = { phase: 'listing', current: page, total: totalPages };
        scheduleNotify();
        try {
          const result = await fetchListingPage(page, { initial });
          if (page === 1) {
            totalPages = result.totalPages || totalPages;
            if (result.rawItems.length === 0) throw new Error('LibertyCity listesi boş döndü.');
          } else if (result.rawItems.length === 0) {
            break;
          }
          if (page === 1 && totalPages <= 1 && result.rawItems.length >= 10) {
            state.totalPages = totalPages;
          }
        } catch (error) {
          failures += 1;
          logError(`full sync page ${page}`, error);
          if (page === 1) {
            state.lastError = error && error.message ? error.message : String(error);
            break;
          }
        }
        page += 1;
        if (page <= Math.min(totalPages, MAX_PAGES)) await sleep(PAGE_DELAY_MS);
      }
      if (failures < Math.max(1, Math.floor(totalPages / 2))) {
        state.lastFullSync = Date.now();
        state.initialSyncDone = true;
      }
      state.updatedAt = state.updatedAt || Date.now();
    } finally {
      state.fullSyncRunning = false;
      state.progress = null;
      saveCache();
      scheduleNotify();
    }
  })();
  state.fullSyncPromise = run;
  try {
    await run;
  } finally {
    state.fullSyncPromise = null;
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
    const initial = !state.initialSyncDone || Object.keys(state.items).length === 0;
    fullSync({ initial }).catch((error) => logError('background full sync', error));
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
      await quickSync();
    } catch (error) {
      state.lastError = error && error.message ? error.message : String(error);
      logError('force refresh', error);
    }
  } else if (Object.keys(state.items).length === 0) {
    if (!state.initialPagePromise) {
      state.initialPagePromise = quickSync({ initial: true })
        .catch((error) => {
          state.lastError = error && error.message ? error.message : String(error);
          logError('initial page', error);
        })
        .finally(() => { state.initialPagePromise = null; });
    }
    if (state.initialPagePromise) await state.initialPagePromise;
  }
  kickBackgroundSync();
  return { items: sortedItems(), meta: getMeta() };
}

function parseDetailPage(html, existing) {
  const detail = {
    images: existing.images || [],
    thumbs: existing.thumbs || [],
    gallery: existing.images || [],
  };
  const ldMatch = String(html).match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  if (ldMatch) {
    try {
      const ld = JSON.parse(ldMatch[1]);
      if (ld.name && !existing.name) detail.name = decodeEntities(ld.name);
      if (ld.author?.name) detail.author = decodeEntities(ld.author.name);
      if (ld.datePublished) {
        const date = parseLcDate(ld.datePublished);
        if (date) {
          detail.datePublished = date;
          detail.publishedAt = dateToTimestamp(date);
        }
      }
      if (ld.category) {
        const parts = String(ld.category).split('/').map((part) => part.trim()).filter(Boolean);
        const parsed = parseCategoryFromTitles(parts);
        detail.category = parsed.category;
        detail.sourceCategory = parsed.sourceCategory;
      }
      if (ld.aggregateRating) {
        detail.rating = Number(ld.aggregateRating.ratingValue) || null;
        detail.ratingCount = Number(ld.aggregateRating.ratingCount) || 0;
      }
      if (Array.isArray(ld.image) && ld.image.length) {
        detail.thumbs = ld.image.map((url) => decodeEntities(url));
        if (!detail.images?.length) detail.images = detail.thumbs;
      } else if (typeof ld.image === 'string' && ld.image) {
        detail.thumbs = [decodeEntities(ld.image)];
      }
      detail.pageUrl = existing.pageUrl;
    } catch (error) {
      logError('ld+json parse', error);
    }
  }

  // Category from breadcrumb
  const catMatch = String(html).match(/<div class="gp2 cat">([\s\S]*?)<\/div>/i);
  if (catMatch) {
    const titles = [...catMatch[1].matchAll(/<a[^>]*title="([^"]*)"[^>]*>[\s\S]*?<\/a>/gi)].map((m) => m[1]);
    if (titles.length) {
      const parsed = parseCategoryFromTitles(titles);
      detail.category = parsed.category;
      detail.sourceCategory = parsed.sourceCategory;
    }
  }

  // Full description from article blocks
  const storyIdx = String(html).search(/<div class="file_story"/i);
  if (storyIdx >= 0) {
    const story = String(html).slice(storyIdx, storyIdx + 40000);
    const blocks = [...story.matchAll(/<div class="article_block a_text">([\s\S]*?)<\/div>/gi)]
      .map((match) => stripTags(match[1], { keepBreaks: true }))
      .filter(Boolean);
    if (blocks.length) {
      const text = blocks.join('\n\n').slice(0, 8000);
      detail.description = text;
      const firstLine = text.split('\n')[0]?.trim() || '';
      if (firstLine && firstLine.length > 40) detail.summary = firstLine.slice(0, 260) + (firstLine.length > 260 ? '…' : '');
    }
  }

  // Gallery (full images)
  const galleryIdx = String(html).search(/id="file_gallery"/i);
  if (galleryIdx >= 0) {
    const gallery = String(html).slice(galleryIdx, galleryIdx + 12000);
    const fulls = [];
    const thumbs = [];
    for (const match of gallery.matchAll(/<li[^>]*data-thumb="([^"]+)"[^>]*data-src="([^"]+)"[^>]*>/gi)) {
      thumbs.push(decodeEntities(match[1]));
      fulls.push(decodeEntities(match[2]));
    }
    if (!fulls.length) {
      for (const match of gallery.matchAll(/data-src="([^"]+)"/gi)) fulls.push(decodeEntities(match[1]));
    }
    if (fulls.length) {
      detail.images = fulls;
      detail.gallery = fulls;
      if (thumbs.length) detail.thumbs = thumbs;
    }
  }
  if (detail.images?.length) {
    detail.bannerUrl = detail.thumbs?.[0] || detail.images[0];
    detail.iconUrl = detail.bannerUrl;
  }

  // File info (version / filename / download link)
  const listMatch = String(html).match(/<ul class="download_files_list"[^>]*>([\s\S]*?)<\/ul>/i);
  if (listMatch) {
    const internal = listMatch[1].match(/<li class="internal">([\s\S]*?)<\/li>/i);
    const li = internal ? internal[1] : listMatch[1];
    const note = li.match(/<div class="filenote">([\s\S]*?)<\/div>/i);
    if (note) {
      const version = stripTags(note[1]);
      if (version) detail.version = version.slice(0, 40);
    }
    const filename = li.match(/<span[^>]*class="filename"[^>]*>([\s\S]*?)<\/span>/i);
    if (filename) detail.fileName = stripTags(filename[1]).slice(0, 180);
    const dataHref = li.match(/data-href="([^"]+)"/i);
    if (dataHref) {
      try {
        const href = decodeEntities(dataHref[1]);
        if (href && !/^javascript:/i.test(href)) {
          detail.downloadUrl = new URL(href, SOURCE_ORIGIN).href;
          detail.externalUrl = detail.downloadUrl;
        }
      } catch { /* keep fallback */ }
    }
    const downloadTitle = li.match(/title="Download \(([^)]+)\)"/i);
    if (downloadTitle) detail.sizeText = decodeEntities(downloadTitle[1]).trim();
  }

  const downloadsMatch = String(html).match(/Total downloads:\s*([\d.,]+)/i);
  if (downloadsMatch) {
    const downloads = Number(downloadsMatch[1].replace(/[^\d]/g, '')) || existing.downloads || 0;
    detail.downloads = downloads;
    detail.likes = downloads;
  }

  const uploaded = String(html).match(/<div class="fdate">[\s\S]*?<\/i>\s*([^<]+)<\/div>/i);
  if (uploaded) {
    const date = parseLcDate(uploaded[1]);
    if (date) {
      detail.datePublished = date;
      detail.publishedAt = dateToTimestamp(date);
    }
  }

  if (!detail.version) {
    const versionFromTitle = String(existing.name || '').match(/\bv?(\d+(?:\.\d+){1,3}[a-z]?)\b/i);
    if (versionFromTitle) detail.version = versionFromTitle[1];
  }
  if (!detail.downloadUrl) {
    detail.downloadUrl = existing.downloadUrl || `${SOURCE_ORIGIN}/index.php?do=files&op=showfile&v2=0&lid=${existing.sourceId}`;
    detail.externalUrl = detail.downloadUrl;
  }
  detail.pageUrl = existing.pageUrl;
  detail.downloadUrl = detail.downloadUrl.startsWith('https://') ? detail.downloadUrl : existing.downloadUrl;
  return detail;
}

async function getModDetail(id, options = {}) {
  ensureLoaded();
  const key = String(id || '').startsWith('lc-') ? String(id) : `lc-${String(id || '')}`;
  const existing = state.items[key];
  if (!existing) throw new Error('Mod bulunamadı.');
  if (existing.detailLoaded && !options.force) return { item: existing, meta: getMeta() };
  const html = await fetchText(existing.pageUrl, DETAIL_TIMEOUT_MS);
  const detail = parseDetailPage(html, existing);
  const merged = { ...existing, ...detail, detailLoaded: true, detailFetchedAt: Date.now() };
  state.items[key] = merged;
  state.updatedAt = Date.now();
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
  state.initialPagePromise = null;
  state.fullSyncPromise = null;
  state.timer = null;
  state.notifyTimer = null;
}

module.exports = {
  getCatalog,
  getModDetail,
  parseListingPage,
  parseDetailPage,
  parseLcDate,
  detectTotalPages,
  getMeta,
  _resetMemoryForTests: resetMemoryForTests,
};
