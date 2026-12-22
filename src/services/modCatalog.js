import { getGta6ModDetail, getGta6Mods, getLibertyCityMods, getModDetail, onGta6ModsUpdated, onModCatalogUpdated } from './api';
import { portWatchApi } from './portwatch';
import {
  CATALOG_CATEGORY_KEYS,
  categoryKeyFromRaw,
  categoryLabel,
  translateModDescription,
  translateModName,
  translateModSummary,
} from './modTranslate';

const RESTRICTED_DOWNLOAD_PATTERN = /libertycity\.net/i;
const GTA6_SOURCE_URL = 'https://gta6-mods.fr/tr/modlar/';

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

function brief(text, max = 220) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function uniqueList(list) {
  return [...new Set((Array.isArray(list) ? list : []).filter((item) => typeof item === 'string' && item.trim()))];
}

function normalizePortWatchMod(mod) {
  const pageUrl = mod.repoUrl || (/^https?:\/\//i.test(mod.repo || '') ? mod.repo : '');
  const downloadUrl = mod.externalUrl || mod.repoUrl || '';
  const publishedAt = Number(mod.listedAt) || 0;
  const rawName = mod.name || '';
  const rawSummary = mod.summary || '';
  const rawDescription = mod.description || '';
  const rawCategory = String(mod.category || 'other');
  const categoryKey = categoryKeyFromRaw(rawCategory);
  return {
    ...mod,
    id: `pw-${mod.id}`,
    source: 'portwatch',
    sourceLabel: 'PortWatch',
    sourceUrl: 'https://portwatch-vi.xyz',
    rawName,
    rawSummary,
    rawDescription: rawDescription || rawSummary,
    rawCategory,
    rawSourceCategory: 'PortWatch',
    name: translateModName(rawName),
    category: categoryLabel(categoryKey, 'tr'),
    categoryKey,
    sourceCategory: 'PortWatch',
    summary: translateModSummary(rawSummary),
    description: rawDescription ? translateModDescription(rawDescription) : translateModSummary(rawSummary),
    pageUrl,
    downloadUrl,
    externalUrl: mod.externalUrl || downloadUrl,
    author: mod.author || '',
    version: mod.version || '',
    datePublished: isoDateFromTimestamp(publishedAt),
    publishedAt,
    listedAt: publishedAt,
    downloads: 0,
    likes: Number(mod.likes) || 0,
    thumbs: mod.bannerUrl ? [mod.bannerUrl] : [],
    images: mod.bannerUrl ? [mod.bannerUrl] : [],
    detailLoaded: false,
    status: 'PortWatch',
  };
}

function normalizeLibertyCityMod(mod) {
  const publishedAt = Number(mod.publishedAt) || timestampFromDate(mod.datePublished);
  const datePublished = mod.datePublished || isoDateFromTimestamp(publishedAt);
  const downloadUrl = mod.downloadUrl || mod.externalUrl || '';
  const rawName = mod.rawName || mod.name || '';
  const rawSummary = mod.rawSummary ?? mod.summary ?? '';
  const rawDescription = mod.rawDescription ?? mod.description ?? '';
  const rawCategory = String(mod.rawCategory || mod.category || 'Other');
  const rawSourceCategory = String(mod.rawSourceCategory || mod.sourceCategory || 'GTA 6');
  const categoryKey = mod.categoryKey || categoryKeyFromRaw(rawCategory);
  const summary = translateModSummary(rawSummary);
  const description = rawDescription && rawDescription.trim() !== rawSummary.trim()
    ? translateModDescription(rawDescription)
    : summary;
  return {
    ...mod,
    source: 'libertycity',
    sourceLabel: 'LibertyCity',
    sourceUrl: 'https://libertycity.net/files/gta-6/',
    rawName,
    rawSummary,
    rawDescription,
    rawCategory,
    rawSourceCategory,
    name: translateModName(rawName),
    category: categoryLabel(categoryKey, 'tr'),
    categoryKey,
    sourceCategory: rawSourceCategory,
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

function normalizeGta6Mod(mod) {
  const publishedAt = Number(mod.publishedAt) || timestampFromDate(mod.datePublished);
  const datePublished = mod.datePublished || isoDateFromTimestamp(publishedAt);
  const rawName = mod.rawName || mod.name || '';
  const rawSummary = mod.rawSummary ?? mod.summary ?? '';
  const rawDescription = mod.rawDescription ?? mod.description ?? '';
  const rawCategory = String(mod.rawCategory || mod.category || 'Other');
  const rawSourceCategory = String(mod.rawSourceCategory || mod.sourceCategory || 'GTA 6');
  const categoryKey = mod.categoryKey || categoryKeyFromRaw(rawCategory);
  const rawImages = uniqueList([
    ...(Array.isArray(mod.images) ? mod.images : []),
    ...(Array.isArray(mod.thumbs) ? mod.thumbs : []),
    mod.bannerUrl,
    mod.iconUrl,
  ]);
  const summary = translateModSummary(rawSummary);
  const description = rawDescription ? translateModDescription(rawDescription) : summary;
  const downloadUrl = mod.downloadUrl || mod.externalUrl || '';
  return {
    ...mod,
    id: String(mod.id || '').startsWith('g6-') ? mod.id : `g6-${mod.id}`,
    source: 'gta6mods',
    sourceLabel: 'GTA6-Mods',
    sourceUrl: mod.sourceUrl || GTA6_SOURCE_URL,
    rawName,
    rawSummary,
    rawDescription,
    rawCategory,
    rawSourceCategory,
    name: translateModName(rawName),
    category: categoryLabel(categoryKey, 'tr'),
    categoryKey,
    sourceCategory: rawSourceCategory,
    summary,
    description,
    author: mod.author || '',
    version: mod.version || '',
    datePublished,
    publishedAt,
    listedAt: Number(mod.listedAt) || publishedAt || 0,
    downloads: Number(mod.downloads) || 0,
    likes: Number(mod.likes) || 0,
    rating: mod.rating != null ? Number(mod.rating) || null : null,
    ratingCount: Number(mod.ratingCount) || 0,
    sizeText: mod.sizeText || '',
    bannerUrl: mod.bannerUrl || mod.iconUrl || rawImages[0] || '',
    iconUrl: mod.iconUrl || mod.bannerUrl || rawImages[0] || '',
    thumbs: Array.isArray(mod.thumbs) && mod.thumbs.length ? mod.thumbs : rawImages,
    images: Array.isArray(mod.images) && mod.images.length ? mod.images : rawImages,
    pageUrl: mod.pageUrl || '',
    pageUrlTr: mod.pageUrlTr || '',
    downloadUrl,
    externalUrl: mod.externalUrl || downloadUrl,
    repo: mod.repo || '',
    repoUrl: mod.repoUrl || '',
    works: Array.isArray(mod.works) ? mod.works : [],
    detailLoaded: Boolean(mod.detailLoaded),
    status: 'GTA6-Mods',
  };
}

export function getModPopularity(mod) {
  return Math.max(Number(mod.downloads || 0), Number(mod.likes || 0));
}

export function getModDateValue(mod) {
  return Number(mod.publishedAt || mod.listedAt || 0) || 0;
}

export function getModDisplayName(mod, lang = 'tr') {
  if (!mod) return '';
  if (lang === 'en') return mod.rawName || mod.name || '';
  return mod.name || mod.rawName || '';
}

export function getModDisplaySummary(mod, lang = 'tr') {
  if (!mod) return '';
  if (lang === 'en') return mod.rawSummary || brief(mod.rawDescription) || mod.summary || '';
  return mod.summary || mod.rawSummary || brief(mod.rawDescription) || '';
}

export function getModDisplayDescription(mod, lang = 'tr') {
  if (!mod) return '';
  if (lang === 'en') return mod.rawDescription || mod.rawSummary || mod.description || mod.summary || '';
  return mod.description || mod.summary || mod.rawDescription || mod.rawSummary || '';
}

export function getModCategoryLabel(mod, lang = 'tr') {
  return categoryLabel(mod?.categoryKey || categoryKeyFromRaw(mod?.rawCategory || mod?.category), lang);
}

export function getModPageUrl(mod, lang = 'tr') {
  if (!mod) return '';
  if (mod.source === 'gta6mods' && lang === 'tr' && mod.pageUrlTr) return mod.pageUrlTr;
  return mod.pageUrl || '';
}

export function foldSearchText(value) {
  return String(value ?? '')
    .replace(/[İIı]/g, 'i')
    .replace(/[Şş]/g, 's')
    .replace(/[Ğğ]/g, 'g')
    .replace(/[Üü]/g, 'u')
    .replace(/[Öö]/g, 'o')
    .replace(/[Çç]/g, 'c')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function normalizeCatalogQuery(value) {
  return foldSearchText(value).replace(/\s+/g, ' ').trim();
}

export function buildModSearchText(mod) {
  return foldSearchText([
    mod?.name,
    mod?.rawName,
    mod?.summary,
    mod?.rawSummary,
    mod?.description,
    mod?.rawDescription,
    mod?.author,
    mod?.version,
    mod?.rawCategory,
    mod?.rawSourceCategory,
    mod?.sourceCategory,
    mod?.sourceLabel,
    mod?.repo,
    mod?.slug,
    categoryLabel(mod?.categoryKey, 'tr'),
    categoryLabel(mod?.categoryKey, 'en'),
  ].filter(Boolean).join(' '));
}

function mergeCatalogItems(portwatchItems, libertyCityItems, gta6Items) {
  const merged = [
    ...portwatchItems.map(normalizePortWatchMod),
    ...libertyCityItems.map(normalizeLibertyCityMod),
    ...gta6Items.map(normalizeGta6Mod),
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

function makeGta6Meta(gta6Meta) {
  if (!gta6Meta || typeof gta6Meta !== 'object') {
    return {
      source: 'gta6mods',
      sourceLabel: 'GTA6-Mods',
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
  return gta6Meta;
}

export async function loadModCatalog(options = {}) {
  const force = Boolean(options.force);
  const [portwatchResult, libertyResult, gta6Result] = await Promise.allSettled([
    portWatchApi.getMods(),
    getLibertyCityMods({ force }),
    getGta6Mods({ force }),
  ]);

  const errors = [];
  let portwatchItems = [];
  let libertyCityItems = [];
  let gta6Items = [];
  let libertyMeta = null;
  let gta6Meta = null;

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

  if (gta6Result.status === 'fulfilled') {
    const payload = gta6Result.value;
    gta6Items = Array.isArray(payload?.items) ? payload.items : [];
    gta6Meta = payload?.meta || null;
  } else {
    errors.push(`GTA6-Mods: ${gta6Result.reason?.message || 'veri alınamadı'}`);
  }

  if (portwatchResult.status === 'rejected' && libertyResult.status === 'rejected' && gta6Result.status === 'rejected') {
    throw new Error(errors.join(' · '));
  }

  return {
    items: mergeCatalogItems(portwatchItems, libertyCityItems, gta6Items),
    meta: makeMeta(libertyMeta),
    gta6Meta: makeGta6Meta(gta6Meta),
    errors,
    counts: {
      portwatch: portwatchItems.length,
      libertycity: libertyCityItems.length,
      gta6mods: gta6Items.length,
    },
  };
}

export async function loadModDetail(mod, options = {}) {
  if (!mod) throw new Error('Mod bulunamadı.');
  if (mod.source === 'libertycity') {
    const payload = await getModDetail(mod.id, options);
    if (!payload?.item) throw new Error('Mod detayı alınamadı.');
    return {
      item: normalizeLibertyCityMod(payload.item),
      meta: payload.meta || null,
    };
  }
  if (mod.source === 'gta6mods') {
    const payload = await getGta6ModDetail(mod.id, options);
    if (!payload?.item) throw new Error('Mod detayı alınamadı.');
    return {
      item: normalizeGta6Mod(payload.item),
      meta: payload.meta || null,
    };
  }
  if (!mod.detailLoaded) return { item: { ...mod, detailLoaded: true }, meta: null };
  return { item: mod, meta: null };
}

export function onCatalogUpdated(callback) {
  const unsubscribeLiberty = onModCatalogUpdated((meta) => {
    callback({ source: 'libertycity', meta });
  });
  const unsubscribeGta6 = onGta6ModsUpdated((meta) => {
    callback({ source: 'gta6mods', meta });
  });
  return () => {
    if (typeof unsubscribeLiberty === 'function') unsubscribeLiberty();
    if (typeof unsubscribeGta6 === 'function') unsubscribeGta6();
  };
}

export function buildCatalogCategories(items, lang = 'tr') {
  const present = new Set((items || []).map((item) => item.categoryKey || categoryKeyFromRaw(item.category)).filter(Boolean));
  return CATALOG_CATEGORY_KEYS
    .filter((key) => key === 'all' || present.has(key))
    .map((key) => ({ key, label: categoryLabel(key, lang) }));
}

export function formatModDate(value, lang = 'tr') {
  const timestamp = typeof value === 'number' ? value : timestampFromDate(value);
  if (!timestamp) return lang === 'en' ? 'No date' : 'Tarih yok';
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(timestamp));
  } catch {
    return lang === 'en' ? 'No date' : 'Tarih yok';
  }
}

export function formatModCount(value, lang = 'tr') {
  const number = Number(value) || 0;
  if (number <= 0) return '0';
  try {
    return new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'tr-TR', { notation: number >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(number);
  } catch {
    return String(number);
  }
}

export function isDownloadUrl(url) {
  return Boolean(url) && RESTRICTED_DOWNLOAD_PATTERN.test(url);
}
