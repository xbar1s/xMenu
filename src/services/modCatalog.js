import { getLibertyCityMods, getModDetail, onModCatalogUpdated } from './api';
import { portWatchApi } from './portwatch';
import { localizeCategory, translateModDescription, translateModName, translateModSummary } from './modTranslate';

const RESTRICTED_DOWNLOAD_PATTERN = /libertycity\.net/i;

function timestampFromDate(value) {
  if (!value) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const text = String(value);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const parsed = Date.parse(iso ? `${iso[1]}-${iso[2]}-${iso[3]}T12:00:00Z` : text);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isoDateFromTimestamp(value) {
  const timestamp = Number(value) || 0;
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function normalizePortWatchMod(mod) {
  const pageUrl = mod.repoUrl || (/^https?:\/\//i.test(mod.repo || '') ? mod.repo : '');
  const downloadUrl = mod.externalUrl || mod.repoUrl || '';
  const publishedAt = Number(mod.listedAt) || 0;
  const rawName = mod.name || '';
  const rawSummary = mod.summary || '';
  return {
    ...mod,
    id: `pw-${mod.id}`,
    source: 'portwatch',
    sourceLabel: 'PortWatch',
    sourceUrl: 'https://portwatch-vi.xyz',
    name: translateModName(rawName),
    category: localizeCategory(mod.category || 'other'),
    summary: translateModSummary(rawSummary),
    description: '',
    pageUrl,
    downloadUrl,
    externalUrl: mod.externalUrl || downloadUrl,
    author: '',
    version: '',
    datePublished: isoDateFromTimestamp(publishedAt),
    publishedAt,
    listedAt: publishedAt,
    downloads: 0,
    thumbs: mod.bannerUrl ? [mod.bannerUrl] : [],
    images: mod.bannerUrl ? [mod.bannerUrl] : [],
    detailLoaded: false,
  };
}

function normalizeLibertyCityMod(mod) {
  const publishedAt = Number(mod.publishedAt) || timestampFromDate(mod.datePublished);
  const datePublished = mod.datePublished || isoDateFromTimestamp(publishedAt);
  const downloadUrl = mod.downloadUrl || mod.externalUrl || '';
  const rawName = mod.name || '';
  const rawSummary = mod.summary || 'Bu mod için açıklama bulunmuyor.';
  const rawDescription = mod.description || '';
  const summary = translateModSummary(rawSummary);
  const description = rawDescription && rawDescription.trim() !== rawSummary.trim()
    ? translateModDescription(rawDescription)
    : summary;
  return {
    ...mod,
    source: 'libertycity',
    sourceLabel: 'LibertyCity',
    sourceUrl: 'https://libertycity.net/files/gta-6/',
    name: translateModName(rawName),
    category: localizeCategory(mod.category || 'Other'),
    sourceCategory: mod.sourceCategory || 'GTA 6',
    summary,
    description,
    author: mod.author || mod.uploader || '',
    version: mod.version || '',
    datePublished,
    publishedAt,
    listedAt: Number(mod.listedAt) || publishedAt || 0,
    downloads: Number(mod.downloads) || 0,
    likes: Number(mod.downloads ?? mod.likes ?? 0) || 0,
    bannerUrl: mod.bannerUrl || mod.iconUrl || mod.thumbs?.[0] || mod.images?.[0] || '',
    iconUrl: mod.iconUrl || mod.bannerUrl || mod.thumbs?.[0] || '',
    thumbs: Array.isArray(mod.thumbs) ? mod.thumbs : [],
    images: Array.isArray(mod.images) && mod.images.length ? mod.images : (Array.isArray(mod.thumbs) ? mod.thumbs : []),
    pageUrl: mod.pageUrl || '',
    downloadUrl,
    externalUrl: mod.externalUrl || downloadUrl,
    works: Array.isArray(mod.works) ? mod.works : [],
    status: 'LibertyCity',
  };
}

export function getModPopularity(mod) {
  return Math.max(Number(mod.downloads || 0), Number(mod.likes || 0));
}

export function getModDateValue(mod) {
  return Number(mod.publishedAt || mod.listedAt || 0) || 0;
}

function mergeCatalogItems(portwatchItems, libertyCityItems) {
  const merged = [
    ...portwatchItems.map(normalizePortWatchMod),
    ...libertyCityItems.map(normalizeLibertyCityMod),
  ];
  return merged.sort((a, b) => getModDateValue(b) - getModDateValue(a) || String(a.name).localeCompare(String(b.name), 'tr'));
}

function makeMeta(libertyMeta) {
  if (!libertyMeta || typeof libertyMeta !== 'object') {
    return {
      source: 'libertycity',
      sourceLabel: 'LibertyCity',
      syncing: false,
      progress: null,
      updatedAt: 0,
      lastFullSync: 0,
      lastQuickSync: 0,
      total: 0,
      totalPages: 0,
      initialSyncDone: false,
      lastError: '',
    };
  }
  return libertyMeta;
}

export async function loadModCatalog(options = {}) {
  const [portwatchResult, libertyResult] = await Promise.allSettled([
    portWatchApi.getMods(),
    getLibertyCityMods({ force: Boolean(options.force) }),
  ]);

  const errors = [];
  let portwatchItems = [];
  let libertyCityItems = [];
  let libertyMeta = null;

  if (portwatchResult.status === 'fulfilled') {
    portwatchItems = Array.isArray(portwatchResult.value) ? portwatchResult.value : [];
  } else {
    errors.push(`PortWatch: ${portwatchResult.reason?.message || 'veri alınamadı'}`);
  }

  if (libertyResult.status === 'fulfilled') {
    const payload = libertyResult.value;
    libertyCityItems = Array.isArray(payload?.items) ? payload.items : [];
    libertyMeta = payload?.meta || null;
  } else {
    errors.push(`LibertyCity: ${libertyResult.reason?.message || 'veri alınamadı'}`);
  }

  if (portwatchResult.status === 'rejected' && libertyResult.status === 'rejected') {
    throw new Error(errors.join(' · '));
  }

  return {
    items: mergeCatalogItems(portwatchItems, libertyCityItems),
    meta: makeMeta(libertyMeta),
    errors,
    counts: {
      portwatch: portwatchItems.length,
      libertycity: libertyCityItems.length,
    },
  };
}

export async function loadModDetail(mod, options = {}) {
  if (!mod) throw new Error('Mod bulunamadı.');
  if (mod.source !== 'libertycity') {
    if (!mod.detailLoaded) return { item: { ...mod, detailLoaded: true }, meta: null };
    return { item: mod, meta: null };
  }
  const payload = await getModDetail(mod.id, options);
  if (!payload?.item) throw new Error('Mod detayı alınamadı.');
  return {
    item: normalizeLibertyCityMod(payload.item),
    meta: payload.meta || null,
  };
}

export function onCatalogUpdated(callback) {
  return onModCatalogUpdated(callback);
}

export function buildCatalogCategories(items) {
  const preferredOrder = [
    'Tümü',
    'Mod Menüsü',
    'Script Hook',
    'Başlatıcılar',
    'Grafikler',
    'Düzeltmeler',
    'Çok Oyunculu',
    'Ses',
    'Kayıtlar',
    'Araçlar',
    'Eğlence',
    'Diğer',
  ];
  const present = new Set(items.map((item) => item.category).filter(Boolean));
  const known = preferredOrder.filter((category) => category === 'Tümü' || present.has(category));
  const extra = [...present]
    .filter((category) => !preferredOrder.includes(category))
    .sort((a, b) => a.localeCompare(b, 'tr'));
  return [...known, ...extra];
}

export function formatModDate(value) {
  const timestamp = typeof value === 'number' ? value : timestampFromDate(value);
  if (!timestamp) return 'Tarih yok';
  try {
    return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(timestamp));
  } catch {
    return 'Tarih yok';
  }
}

export function formatModCount(value) {
  const number = Number(value) || 0;
  if (number <= 0) return '0';
  try {
    return new Intl.NumberFormat('tr-TR', { notation: number >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(number);
  } catch {
    return String(number);
  }
}

export function isDownloadUrl(url) {
  return Boolean(url) && RESTRICTED_DOWNLOAD_PATTERN.test(url);
}
