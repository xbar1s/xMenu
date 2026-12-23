import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { PortAvatarImg } from '../components/PortAvatar';
import { StatusDot } from '../components/StatusDot';
import { Markdown } from '../components/Markdown';
import { applyCreatorPatch, copyText, getCreatorPatches, getFiles, installFile, launchInstaller, onFilesProgress, openExternal, pickCreatorFolder, revertCreatorPatch } from '../services/api';
import hatalarMarkdown from '../content/hatalar.md?raw';
import { portWatchApi } from '../services/portwatch';
import { buildCatalogCategories, buildModSearchText, formatModCount, formatModDate, getModCategoryLabel, getModDateValue, getModDisplayDescription, getModDisplayName, getModDisplaySummary, getModPageUrl, getModPopularity, loadModCatalog, loadModDetail, normalizeCatalogQuery, onCatalogUpdated } from '../services/modCatalog';

function DataState({ loading, error, empty, children, lang = 'tr' }) {
  const copy = CATALOG_COPY[lang === 'en' ? 'en' : 'tr'];
  if (loading) return <div className="data-state"><span className="loading-ring" /><h3>{copy.loadingTitle}</h3><p>{copy.loadingText}</p></div>;
  if (error) return <div className="data-state"><span className="state-mark error-mark"><Icon name="close" size={22} /></span><h3>{copy.errorTitle}</h3><p>{error}</p></div>;
  if (empty) return <div className="data-state"><span className="state-mark"><Icon name="layers" size={22} /></span><h3>{copy.emptyTitle}</h3><p>{copy.emptyText}</p></div>;
  return children;
}

function PageHeader({ eyebrow, title, description, action, onAction }) {
  return <div className="page-intro compact-intro">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1><p>{description}</p>{action && <button className="primary-button" onClick={onAction}><Icon name="arrow" size={16} /> {action}</button>}</div>;
}

async function openSafeUrl(url, setMessage) {
  if (!url) return;
  try { await openExternal(url); } catch (reason) { setMessage(reason.message); }
}

function FpsSpecSelect({ value, onChange, groups = [], emptyLabel = 'Fark etmez', ariaLabel }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const allOptions = groups.flatMap((group) => group.options);
  const selected = allOptions.find((option) => option.value === value);

  const pick = (next) => {
    setOpen(false);
    if (next !== value) onChange(next);
  };

  return (
    <div className={`fps-select${open ? ' is-open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className="fps-select-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || emptyLabel}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={selected ? undefined : 'is-placeholder'}>{selected ? selected.label : emptyLabel}</span>
        <Icon name="chevron" size={14} />
      </button>
      {open && (
        <div className="fps-select-menu" role="listbox">
          <button
            type="button"
            role="option"
            aria-selected={!value}
            className={`fps-select-option${!value ? ' is-selected' : ''}`}
            onClick={() => pick('')}
          >
            <span>{emptyLabel}</span>
            {!value && <Icon name="check" size={13} />}
          </button>
          {groups.map((group) => (
            <div className="fps-select-group" key={group.label}>
              {group.label && <span className="fps-select-group-label">{group.label}</span>}
              {group.options.map((option) => (
                <button
                  type="button"
                  role="option"
                  key={option.value}
                  aria-selected={option.value === value}
                  className={`fps-select-option${option.value === value ? ' is-selected' : ''}`}
                  onClick={() => pick(option.value)}
                >
                  <span>{option.label}</span>
                  {option.value === value && <Icon name="check" size={13} />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SecurityTicker({ label = 'GÜVENLİK UYARISI', items = [], duration = 38 }) {  if (!items.length) return null;
  const renderItems = (prefix) => items.map((text, index) => (
    <span className="security-ticker-item" key={`${prefix}-${index}`}>
      <i className="security-ticker-dot" aria-hidden="true" />
      <span>{text}</span>
    </span>
  ));
  return (
    <div className="security-ticker" role="note" aria-label={label}>
      <span className="security-ticker-badge">
        <Icon name="alert" size={13} />
        <span>{label}</span>
      </span>
      <div className="security-ticker-viewport">
        <div className="security-ticker-track" style={{ '--ticker-duration': `${duration}s` }}>
          <div className="security-ticker-group">{renderItems('a')}</div>
          <div className="security-ticker-group" aria-hidden="true">{renderItems('b')}</div>
        </div>
      </div>
    </div>
  );
}

const MOD_TICKER_ITEMS = [
  'Modlar bağımsız geliştiriciler tarafından yayınlanır; xMenu dosyaları barındırmaz veya resmi olarak doğrulamaz.',
  'İndirdiğiniz tüm dosya ve çalıştırılabilir (.exe / .dll) paketleri açmadan önce VirusTotal ve Windows Defender ile tarayınız.',
  'Kaynağı belirsiz, şüpheli veya yeni paylaşılmış modlara karşı dikkatli olunuz; kurulum sorumluluğu kullanıcıya aittir.',
  'Mümkünse açık kaynaklı ve topluluk tarafından incelenmiş GitHub depolarını tercih ediniz.',
];

const MOD_TICKER_ITEMS_EN = [
  'Mods are published by independent developers; xMenu does not host files or officially verify them.',
  'Scan every downloaded file and executable (.exe / .dll) package with VirusTotal and Windows Defender before opening it.',
  'Be careful with unknown, suspicious or newly shared mods; installation is at your own responsibility.',
  'Prefer open-source GitHub repositories reviewed by the community whenever possible.',
];

const FPS_TICKER_ITEMS = [
  'Listelenen portlar bağımsız geliştiricilere aittir; xMenu dosyaları barındırmaz ve güvenlik garantisi vermez.',
  'Yeni açılmış, düşük tester sayısına sahip veya sahte yüksek FPS raporu girilmiş portlar zararlı yazılım içerebilir.',
  'İndirdiğiniz tüm port dosyalarını çalıştırmadan önce VirusTotal ve Windows Defender ile tarayınız.',
  'Güvenliğiniz için yalnızca 50+ tester ve kanıtlı rapor şartını geçen portlar öne çıkarılır; harici indirmelerde yine de dikkatli olunuz.',
];

const CREATOR_TICKER_ITEMS = [
  'Yama uygulanırken açık oyun ve launcher pencereleri (VODKA launcher dahil) otomatik kapatılır.',
  'Yönetici izni gerektiren adımlar izin yoksa sessizce atlanır ve sonuç bildiriminde ayrıca belirtilir.',
  'İndirilen yardımcı dosyalar geçici klasörde tutulur, iş bitince otomatik silinir.',
  '··· menüsündeki Kaldır ile yapılan değişiklikler geri alınır.',
];

const FILES_TICKER_ITEMS = [
  'Dosyalar Google Drive üzerinden doğrudan uygulama içinde indirilir; tarayıcı açman gerekmez.',
  'İndirme başladıktan sonra oyun klasörünü seçmen istenir; arşivdeki dosyalar seçtiğin klasöre çıkarılır.',
  'İndirilen arşivler geçici klasörde tutulur ve çıkarma işlemi bitince otomatik silinir.',
  'Yeni dosyalar ve Google Drive bağlantıları GitHub üzerindeki dosya listesi güncellenerek eklenir.',
];

const QBIT_MAGNET_URI = 'magnet:?xt=urn:btih:465d6a0eac381e68ca77115f44f19f0c968b9590';

const HATALAR_TICKER_ITEMS = [
  'Yamalar oyun dosyalarını değiştirir; değiştirilen her dosyanın yedeği otomatik alınır ve "Kaldır" ile geri yüklenir.',
  'Kurulumdan önce oyunu kapat ve klasör seçiminde doğru dizini göster; yanlış klasör seçersen dosyalar oraya yazılır.',
  'Yönetici izni isteyen adımlar izinsiz çalışmaz, sessizce atlanır.',
  'Yama dosyaları üçüncü taraf kaynaklardan gelir; xMenu yalnızca kurulumu kolaylaştırır, içeriği garanti etmez.',
];

function UnverifiedRepoModal({ target, onCancel, onConfirm }) {
  if (!target) return null;
  return (
    <div className="modal-backdrop" onMouseDown={onCancel}>
      <section className="security-modal panel-glow" role="alertdialog" aria-modal="true" aria-labelledby="security-modal-title" onMouseDown={(event) => event.stopPropagation()}>
        <button className="modal-close" aria-label="Kapat" onClick={onCancel}><Icon name="close" size={16} /></button>
        <div className="security-modal-head">
          <span className="security-modal-icon"><Icon name="alert" size={22} /></span>
          <div>
            <small>GÜVENLİK UYARISI</small>
            <h2 id="security-modal-title">{target.name} doğrulanmamış bir port</h2>
          </div>
        </div>
        <p className="security-modal-copy">
          Bu proje yeterli topluluk doğrulamasına ulaşmadığı için zararlı yazılım veya sahte performans raporu riski taşıyabilir.
          Yeni açılan depolara sahte yüksek FPS raporları gönderilerek kullanıcıların indirmeye yönlendirildiği durumlara karşı dikkatli olun.
        </p>
        {target.reasons?.length > 0 && (
          <ul className="security-reason-list">
            {target.reasons.map((reason) => (
              <li key={reason}><Icon name="alert" size={13} /> <span>{reason}</span></li>
            ))}
          </ul>
        )}
        {target.repoSlug && (
          <div className="security-repo-pill">
            <Icon name="github" size={14} />
            <span>{target.repoSlug}</span>
          </div>
        )}
        <p className="security-modal-tip">
          Devam ederseniz çalıştırmadan önce kaynak kodu incelemeniz ve çalıştırılabilir dosyaları VirusTotal / Windows Defender ile taramanız önerilir.
        </p>
        <div className="modal-actions">
          <button type="button" className="primary-button" onClick={onCancel}>Vazgeç (Güvenli)</button>
          <button type="button" className="ghost-button is-danger" onClick={onConfirm}>Riski Anlıyorum, GitHub'a Git</button>
        </div>
      </section>
    </div>
  );
}

function ModVisual({ mod, src, alt = '', className = '', onOpen, zoomLabel = 'Görseli büyüt' }) {
  const [failed, setFailed] = useState(false);
  const imageUrl = src || mod?.bannerUrl || mod?.iconUrl;
  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);
  if (!imageUrl || failed) {
    return (
      <div className={`mod-visual mod-visual-fallback${className ? ` ${className}` : ''}`} aria-hidden="true">
        <div className="mod-no-banner-frame">
          <Icon name="imageOff" size={26} stroke={1.6} />
        </div>
      </div>
    );
  }
  return (
    <div
      className={`mod-visual${className ? ` ${className}` : ''}${onOpen ? ' is-zoomable' : ''}`}
      onClick={onOpen || undefined}
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      aria-label={onOpen ? zoomLabel : undefined}
      onKeyDown={onOpen ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(); } } : undefined}
    >
      <img src={imageUrl} alt={alt} loading="lazy" onError={() => setFailed(true)} />
      {onOpen && <span className="mod-visual-zoom"><Icon name="zoom" size={14} /> Büyüt</span>}
    </div>
  );
}

const NEW_MOD_WINDOW_MS = 24 * 60 * 60 * 1000;

function isNewMod(mod) {
  const listedAt = Number(mod.listedAt ?? 0);
  if (!listedAt) return false;
  const elapsed = Date.now() - listedAt;
  return elapsed >= 0 && elapsed < NEW_MOD_WINDOW_MS;
}

const CATALOG_PAGE_SIZE = 20;
const CATALOG_LANG_STORAGE_KEY = 'xmenu:modCatalogLang';
const SOURCE_LABELS = { libertycity: 'LibertyCity', portwatch: 'PortWatch', gta6mods: 'GTA6-Mods' };
const SOURCE_ICONS = { libertycity: 'sparkles', portwatch: 'shield', gta6mods: 'gamepad' };

const SORT_OPTIONS = [
  { id: 'newest', labelKey: 'sortNewest' },
  { id: 'popular', labelKey: 'sortPopular' },
  { id: 'recent', labelKey: 'sortRecent' },
];

const CATALOG_COPY = {
  tr: {
    eyebrow: 'Canlı mod kataloğu',
    title: 'Mod Kataloğu',
    description: 'GTA VI PC modlarını LibertyCity, PortWatch ve GTA6-Mods kaynaklarından otomatik olarak keşfet.',
    langLabel: 'Katalog dili',
    loadingTitle: 'Veriler yükleniyor',
    loadingText: 'Güvenli masaüstü bağlantısı hazırlanıyor.',
    errorTitle: 'Veri alınamadı',
    emptyTitle: 'Henüz kayıt yok',
    emptyText: 'Bu bölüm için henüz sonuç döndürülmedi.',
    sourceAll: 'Tüm Kaynaklar',
    sourceAllShort: 'Tümü',
    sourceAllDesc: 'Birleşik GTA 6 kataloğu',
    sourceLibertyDesc: 'Otomatik taranan GTA 6 modları',
    sourcePortwatchDesc: 'Port uyumluluk kataloğu',
    sourceGta6Desc: 'GTA6-Mods.fr mod arşivi',
    scanning: 'taranıyor',
    libertySync: 'LibertyCity senkronu',
    portwatchSync: 'PortWatch senkronu',
    gta6Sync: 'GTA6-Mods senkronu',
    gta6PreviewHint: 'Açıklama detay penceresinde yüklenir.',
    refresh: 'Şimdi yenile',
    refreshing: 'Yenileniyor…',
    searchPlaceholder: 'Mod adı, açıklama, yapımcı veya kategori ara',
    sortLabel: 'Sırala',
    sortAria: 'Modları sırala',
    sortNewest: 'En yeni modlar',
    sortPopular: 'Popüler modlar',
    sortRecent: 'Son eklenenler',
    modSuffix: 'mod',
    portLabel: 'Port',
    allPorts: 'Tümü',
    newBadge: 'YENİ',
    newBadgeAria: 'Yeni eklenen mod',
    noDescription: 'Bu mod için açıklama bulunmuyor.',
    detailsButton: 'Detayları gör',
    portCount: (n) => `${n} port`,
    pageSuffix: 'sayfa',
    showingRange: (from, to) => `${from}–${to} arası gösteriliyor`,
    perPage: (n) => `sayfa başına ${n} mod`,
    prevPage: 'Önceki sayfa',
    nextPage: 'Sonraki sayfa',
    paginationAria: 'Mod kataloğu sayfaları',
    pageAria: (n) => `${n}. sayfa`,
    scrollTop: 'Yukarı çık',
    close: 'Kapat',
    zoom: 'Görseli büyüt',
    detailLoadingLiberty: 'LibertyCity detayları, tam açıklama ve galeri yükleniyor…',
    detailLoadingGta6: 'GTA6-Mods detayları, tam açıklama ve galeri yükleniyor…',
    retry: 'Tekrar dene',
    detailError: 'Mod detayları alınamadı.',
    category: 'Kategori',
    source: 'Kaynak',
    published: 'Yayınlanma',
    author: 'Yapımcı',
    version: 'Sürüm',
    notSpecified: 'Belirtilmedi',
    community: 'Topluluk',
    downloads: 'İndirme',
    likes: 'Beğeni',
    gallery: 'Galeri',
    galleryHint: 'görsel · büyütmek için tıkla',
    galleryAria: (n) => `${n}. görseli büyüt`,
    workedPorts: 'Çalıştığı portlar',
    githubRepo: 'GitHub reposu',
    originalPage: 'Orijinal sayfa',
    downloadPage: 'İndirme sayfası',
    releasePage: 'Sürüm sayfası',
    lightboxAria: 'Görsel önizleme',
    prevImage: 'Önceki görsel',
    nextImage: 'Sonraki görsel',
    imageAlt: (name, n) => `${name} görseli ${n}`,
    catalogLoadError: 'Mod kataloğu yüklenemedi.',
    catalogRefreshError: 'Katalog yenilenemedi.',
  },
  en: {
    eyebrow: 'Live mod catalog',
    title: 'Mod Catalog',
    description: 'Automatically discover GTA VI PC mods from LibertyCity, PortWatch and GTA6-Mods sources.',
    langLabel: 'Catalog language',
    loadingTitle: 'Loading data',
    loadingText: 'Preparing the secure desktop connection.',
    errorTitle: 'Could not load data',
    emptyTitle: 'No records yet',
    emptyText: 'No results have been returned for this section yet.',
    sourceAll: 'All Sources',
    sourceAllShort: 'All',
    sourceAllDesc: 'Combined GTA 6 catalog',
    sourceLibertyDesc: 'Automatically scanned GTA 6 mods',
    sourcePortwatchDesc: 'Port compatibility catalog',
    sourceGta6Desc: 'GTA6-Mods.fr mod archive',
    scanning: 'scanning',
    libertySync: 'LibertyCity sync',
    portwatchSync: 'PortWatch sync',
    gta6Sync: 'GTA6-Mods sync',
    gta6PreviewHint: 'Description loads in the detail view.',
    refresh: 'Refresh now',
    refreshing: 'Refreshing…',
    searchPlaceholder: 'Search mod name, description, author or category',
    sortLabel: 'Sort',
    sortAria: 'Sort mods',
    sortNewest: 'Newest mods',
    sortPopular: 'Popular mods',
    sortRecent: 'Recently added',
    modSuffix: 'mods',
    portLabel: 'Port',
    allPorts: 'All',
    newBadge: 'NEW',
    newBadgeAria: 'Newly added mod',
    noDescription: 'No description available for this mod.',
    detailsButton: 'View details',
    portCount: (n) => `${n} ${n === 1 ? 'port' : 'ports'}`,
    pageSuffix: 'pages',
    showingRange: (from, to) => `Showing ${from}–${to}`,
    perPage: (n) => `${n} mods per page`,
    prevPage: 'Previous page',
    nextPage: 'Next page',
    paginationAria: 'Mod catalog pages',
    pageAria: (n) => `Page ${n}`,
    scrollTop: 'Back to top',
    close: 'Close',
    zoom: 'Zoom image',
    detailLoadingLiberty: 'Loading LibertyCity details, full description and gallery…',
    detailLoadingGta6: 'Loading GTA6-Mods details, full description and gallery…',
    retry: 'Try again',
    detailError: 'Could not load mod details.',
    category: 'Category',
    source: 'Source',
    published: 'Published',
    author: 'Author',
    version: 'Version',
    notSpecified: 'Not specified',
    community: 'Community',
    downloads: 'Downloads',
    likes: 'Likes',
    gallery: 'Gallery',
    galleryHint: 'images · click to enlarge',
    galleryAria: (n) => `Enlarge image ${n}`,
    workedPorts: 'Working ports',
    githubRepo: 'GitHub repo',
    originalPage: 'Original page',
    downloadPage: 'Download page',
    releasePage: 'Release page',
    lightboxAria: 'Image preview',
    prevImage: 'Previous image',
    nextImage: 'Next image',
    imageAlt: (name, n) => `${name} image ${n}`,
    catalogLoadError: 'Could not load the mod catalog.',
    catalogRefreshError: 'Could not refresh the catalog.',
  },
};

function readCatalogLang() {
  try {
    return window.localStorage.getItem(CATALOG_LANG_STORAGE_KEY) === 'en' ? 'en' : 'tr';
  } catch {
    return 'tr';
  }
}

function buildCatalogPageList(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((value) => pages.add(value));
  if (current >= total - 2) [total - 3, total - 2, total - 1].forEach((value) => pages.add(value));
  const sorted = [...pages].filter((value) => value >= 1 && value <= total).sort((a, b) => a - b);
  const result = [];
  sorted.forEach((value, index) => {
    if (index > 0 && value - sorted[index - 1] > 1) result.push(`ellipsis-${sorted[index - 1]}`);
    result.push(value);
  });
  return result;
}

export function ModCatalogPage() {
  const [mods, setMods] = useState([]);
  const [meta, setMeta] = useState(null);
  const [gta6Meta, setGta6Meta] = useState(null);
  const [sourceErrors, setSourceErrors] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [portFilter, setPortFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lang, setLang] = useState(readCatalogLang);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selectedMod, setSelectedMod] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailAttempt, setDetailAttempt] = useState(0);
  const [lightbox, setLightbox] = useState(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const mountedRef = useRef(true);
  const loadingCatalogRef = useRef(false);
  const pendingRefreshRef = useRef(false);
  const reloadTimerRef = useRef(null);
  const copy = CATALOG_COPY[lang === 'en' ? 'en' : 'tr'];

  useEffect(() => {
    try {
      window.localStorage.setItem(CATALOG_LANG_STORAGE_KEY, lang);
    } catch {
      /* ignore */
    }
  }, [lang]);

  const fetchCatalog = useCallback(async (options = {}) => {
    const { force = false, silent = false } = options;
    if (loadingCatalogRef.current) {
      pendingRefreshRef.current = true;
      return;
    }
    loadingCatalogRef.current = true;
    if (silent) setRefreshing(true);
    else setLoading(true);
    if (force) setError('');
    try {
      const payload = await loadModCatalog({ force });
      if (!mountedRef.current) return;
      setMods(payload.items);
      setMeta(payload.meta);
      setGta6Meta(payload.gta6Meta || null);
      setSourceErrors(payload.errors || []);
      setError('');
      if (force) setMessage('');
    } catch (reason) {
      if (!mountedRef.current) return;
      const currentCopy = CATALOG_COPY[readCatalogLang()];
      if (silent) setMessage(reason?.message || currentCopy.catalogRefreshError);
      else setError(reason?.message || currentCopy.catalogLoadError);
    } finally {
      if (mountedRef.current) setLoading(false);
      if (mountedRef.current) setRefreshing(false);
      loadingCatalogRef.current = false;
      if (pendingRefreshRef.current) {
        pendingRefreshRef.current = false;
        if (mountedRef.current) fetchCatalog({ silent: true });
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    fetchCatalog();
    const unsubscribe = onCatalogUpdated((incoming) => {
      if (!mountedRef.current) return;
      if (incoming?.source === 'gta6mods') {
        if (incoming.meta && typeof incoming.meta === 'object') {
          setGta6Meta((previous) => ({ ...(previous || {}), ...incoming.meta }));
        }
      } else if (incoming?.meta && typeof incoming.meta === 'object') {
        setMeta((previous) => ({ ...(previous || {}), ...incoming.meta }));
      }
      if (reloadTimerRef.current) window.clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = window.setTimeout(() => {
        reloadTimerRef.current = null;
        if (mountedRef.current) fetchCatalog({ silent: true });
      }, 700);
    });
    return () => {
      mountedRef.current = false;
      if (typeof unsubscribe === 'function') unsubscribe();
      if (reloadTimerRef.current) window.clearTimeout(reloadTimerRef.current);
    };
  }, [fetchCatalog]);

  useEffect(() => {
    const scroller = document.querySelector('.page-content');
    if (!scroller) return undefined;
    const onScroll = () => setShowScrollTop(scroller.scrollTop > 280);
    onScroll();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const needsDetail = selectedMod
      && (selectedMod.source === 'libertycity' || selectedMod.source === 'gta6mods')
      && !selectedMod.detailLoaded;
    if (!needsDetail) {
      setDetailLoading(false);
      return undefined;
    }
    let active = true;
    setDetailLoading(true);
    setDetailError('');
    loadModDetail(selectedMod)
      .then(({ item }) => {
        if (!active) return;
        setSelectedMod((current) => (current && current.id === item.id ? { ...current, ...item } : current));
        setMods((previous) => previous.map((entry) => (entry.id === item.id ? { ...entry, ...item } : entry)));
      })
      .catch((reason) => {
        if (active) setDetailError(reason?.message || 'error');
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => { active = false; };
  }, [selectedMod?.id, detailAttempt]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (lightbox) setLightbox(null);
        else if (selectedMod) setSelectedMod(null);
        return;
      }
      if (!lightbox) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        setLightbox((current) => {
          if (!current || current.images.length < 2) return current;
          const delta = event.key === 'ArrowRight' ? 1 : -1;
          return { ...current, index: (current.index + delta + current.images.length) % current.images.length };
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox, selectedMod]);

  const scrollToTop = () => {
    document.querySelector('.page-content')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const categories = useMemo(() => buildCatalogCategories(mods, lang), [mods, lang]);
  const portOptions = useMemo(() => [...new Set(mods.flatMap((mod) => (mod.works || []).map((item) => item.name ?? item.build).filter(Boolean)))].sort((a, b) => a.localeCompare(b, 'tr')), [mods]);
  const sourceCounts = useMemo(() => ({
    all: mods.length,
    libertycity: mods.filter((mod) => mod.source === 'libertycity').length,
    portwatch: mods.filter((mod) => mod.source === 'portwatch').length,
    gta6mods: mods.filter((mod) => mod.source === 'gta6mods').length,
  }), [mods]);

  const filtered = useMemo(() => {
    const needle = normalizeCatalogQuery(query);
    const items = mods.filter((mod) => {
      const worksOnPort = portFilter === 'all' || (mod.works || []).some((item) => (item.name ?? item.build) === portFilter);
      const sourceMatches = sourceFilter === 'all' || mod.source === sourceFilter;
      const categoryMatches = category === 'all' || mod.categoryKey === category;
      const queryMatches = !needle || buildModSearchText(mod).includes(needle);
      return sourceMatches && categoryMatches && worksOnPort && queryMatches;
    });
    const compareByName = (a, b) => String(getModDisplayName(a, lang) || '').localeCompare(String(getModDisplayName(b, lang) || ''), lang === 'en' ? 'en' : 'tr');
    items.sort((a, b) => {
      if (sortBy === 'popular') {
        return getModPopularity(b) - getModPopularity(a) || getModDateValue(b) - getModDateValue(a) || compareByName(a, b);
      }
      if (sortBy === 'recent') {
        return (Number(b.listedAt) || 0) - (Number(a.listedAt) || 0) || getModDateValue(b) - getModDateValue(a) || compareByName(a, b);
      }
      return getModDateValue(b) - getModDateValue(a) || (Number(b.listedAt) || 0) - (Number(a.listedAt) || 0) || compareByName(a, b);
    });
    return items;
  }, [mods, query, category, portFilter, sourceFilter, sortBy, lang]);

  useEffect(() => {
    setPage(1);
  }, [query, category, portFilter, sourceFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / CATALOG_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedMods = useMemo(() => {
    const start = (currentPage - 1) * CATALOG_PAGE_SIZE;
    return filtered.slice(start, start + CATALOG_PAGE_SIZE);
  }, [filtered, currentPage]);
  const pageList = useMemo(() => buildCatalogPageList(currentPage, totalPages), [currentPage, totalPages]);

  const goToPage = (nextPage) => {
    const target = Math.max(1, Math.min(totalPages, nextPage));
    if (target === currentPage) return;
    setPage(target);
    document.querySelector('.page-content')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openMod = (mod) => {
    setSelectedMod(mod);
    setDetailError('');
    setDetailLoading((mod.source === 'libertycity' || mod.source === 'gta6mods') && !mod.detailLoaded);
    setDetailAttempt(0);
    setLightbox(null);
  };

  const closeMod = () => {
    setSelectedMod(null);
    setLightbox(null);
    setDetailError('');
  };

  const openLightbox = (images, index = 0) => {
    const clean = (images || []).filter(Boolean);
    if (!clean.length) return;
    setLightbox({ images: clean, index: Math.max(0, Math.min(index, clean.length - 1)) });
  };

  const detailImages = useMemo(() => {
    if (!selectedMod) return [];
    const full = Array.isArray(selectedMod.images) && selectedMod.images.length ? selectedMod.images : [];
    const thumbs = Array.isArray(selectedMod.thumbs) && selectedMod.thumbs.length ? selectedMod.thumbs : [];
    const fallback = [selectedMod.bannerUrl, selectedMod.iconUrl].filter(Boolean);
    return [...new Set([...full, ...(full.length ? [] : thumbs), ...fallback])];
  }, [selectedMod]);

  const libertyProgress = meta?.progress && meta.progress.total ? `${meta.progress.current}/${meta.progress.total}` : '';
  const gta6Progress = gta6Meta?.progress && gta6Meta.progress.total ? `${gta6Meta.progress.current}/${gta6Meta.progress.total}` : '';
  const portwatchError = sourceErrors.some((item) => /^PortWatch\s*:/i.test(item));
  const gta6Error = Boolean(gta6Meta?.lastError) || sourceErrors.some((item) => /^GTA6-Mods\s*:/i.test(item));
  const visibleSourceErrors = sourceErrors.filter((item) => {
    if (sourceFilter === 'portwatch') return /^PortWatch\s*:/i.test(item);
    if (sourceFilter === 'libertycity') return /^LibertyCity\s*:/i.test(item);
    if (sourceFilter === 'gta6mods') return /^GTA6-Mods\s*:/i.test(item);
    return true;
  });
  const sourceLabel = SOURCE_LABELS[selectedMod?.source] || 'Mod';
  const syncSources = sourceFilter === 'all' ? ['libertycity', 'portwatch', 'gta6mods'] : [sourceFilter];
  const showLibertyError = syncSources.includes('libertycity');
  const showGta6Error = syncSources.includes('gta6mods');
  const sourceFilters = [
    { id: 'all', label: copy.sourceAll, icon: 'layers', description: copy.sourceAllDesc },
    { id: 'libertycity', label: 'LibertyCity', icon: 'sparkles', description: copy.sourceLibertyDesc },
    { id: 'portwatch', label: 'PortWatch', icon: 'shield', description: copy.sourcePortwatchDesc },
    { id: 'gta6mods', label: 'GTA6-Mods', icon: 'gamepad', description: copy.sourceGta6Desc },
  ];
  const selectedDisplayName = selectedMod ? getModDisplayName(selectedMod, lang) : '';

  return (
    <section className="data-page mod-catalog-page">
      <div className="catalog-page-head">
        <PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
        <div className="catalog-lang-switch" role="group" aria-label={copy.langLabel}>
          <Icon name="globe" size={13} />
          <button type="button" className={lang === 'tr' ? 'is-active' : ''} aria-pressed={lang === 'tr'} onClick={() => setLang('tr')}>TR</button>
          <button type="button" className={lang === 'en' ? 'is-active' : ''} aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
        </div>
      </div>
      <SecurityTicker label={lang === 'en' ? 'SECURITY WARNING' : 'GÜVENLİK UYARISI'} items={lang === 'en' ? MOD_TICKER_ITEMS_EN : MOD_TICKER_ITEMS} duration={40} />

      <div className="catalog-source-strip">
        {sourceFilters.map((source) => {
          const isSyncing = source.id === 'libertycity' ? Boolean(meta?.syncing) : source.id === 'gta6mods' ? Boolean(gta6Meta?.syncing) : false;
          const sourceProgress = source.id === 'gta6mods' ? gta6Progress : libertyProgress;
          return (
            <button
              type="button"
              key={source.id}
              className={`catalog-source-card panel-glow${sourceFilter === source.id ? ' is-active' : ''}${source.id === 'libertycity' ? ' is-lc' : ''}${source.id === 'gta6mods' ? ' is-gta6mods' : ''}`}
              onClick={() => setSourceFilter(source.id)}
              aria-pressed={sourceFilter === source.id}
            >
              <span className="catalog-source-icon"><Icon name={source.icon} size={18} /></span>
              <span className="catalog-source-copy">
                <strong>{source.label}</strong>
                <small>{isSyncing ? `${source.description} · ${sourceProgress || copy.scanning}` : source.description}</small>
              </span>
              <b className="catalog-source-count">{formatModCount(sourceCounts[source.id] || 0, lang)}</b>
            </button>
          );
        })}
      </div>

      <div className="catalog-sync-row">
        {syncSources.map((sourceId) => {
          if (sourceId === 'libertycity') {
            const syncing = Boolean(meta?.syncing);
            return (
              <span key={sourceId} className={`catalog-sync-pill${syncing ? ' is-syncing' : ''}${meta?.lastError ? ' is-error' : ''}`}>
                <StatusDot color={meta?.lastError ? 'orange' : 'green'} /> {syncing ? `${copy.libertySync} ${copy.scanning}${libertyProgress ? ` · ${libertyProgress}` : ''}` : copy.libertySync}
              </span>
            );
          }
          if (sourceId === 'portwatch') {
            return (
              <span key={sourceId} className={`catalog-sync-pill${portwatchError ? ' is-error' : ''}`}>
                <StatusDot color={portwatchError ? 'orange' : 'green'} /> {copy.portwatchSync}
              </span>
            );
          }
          if (sourceId === 'gta6mods') {
            const syncing = Boolean(gta6Meta?.syncing);
            return (
              <span key={sourceId} className={`catalog-sync-pill${syncing ? ' is-syncing' : ''}${gta6Error ? ' is-error' : ''}`}>
                <StatusDot color={gta6Error ? 'orange' : 'green'} /> {syncing ? `${copy.gta6Sync} ${copy.scanning}${gta6Progress ? ` · ${gta6Progress}` : ''}` : copy.gta6Sync}
              </span>
            );
          }
          return null;
        })}
        <button type="button" className="ghost-button catalog-refresh-button" onClick={() => fetchCatalog({ force: true, silent: true })} disabled={refreshing}>
          <Icon name="refresh" size={14} /> {refreshing ? copy.refreshing : copy.refresh}
        </button>
      </div>

      {visibleSourceErrors.length > 0 && (
        <div className="inline-message catalog-source-warning"><StatusDot color="orange" /> {visibleSourceErrors.join(' · ')}</div>
      )}
      {showLibertyError && meta?.lastError && (
        <div className="inline-message catalog-source-warning"><StatusDot color="orange" /> {copy.libertySync}: {meta.lastError}</div>
      )}
      {showGta6Error && gta6Meta?.lastError && (
        <div className="inline-message catalog-source-warning"><StatusDot color="orange" /> {copy.gta6Sync}: {gta6Meta.lastError}</div>
      )}

      <div className="data-toolbar catalog-toolbar">
        <label className="search-field"><Icon name="search" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={copy.searchPlaceholder} /></label>
        <label className="catalog-sort-select">
          <span>{copy.sortLabel}</span>
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label={copy.sortAria}>
            {SORT_OPTIONS.map((option) => <option key={option.id} value={option.id}>{copy[option.labelKey]}</option>)}
          </select>
        </label>
        <span className="result-count">{formatModCount(filtered.length, lang)} / {formatModCount(mods.length, lang)} {copy.modSuffix}</span>
      </div>

      <div className="filter-row">
        {categories.map((item) => (
          <button type="button" key={item.key} className={category === item.key ? 'filter-chip is-active' : 'filter-chip'} onClick={() => setCategory(item.key)}>{item.label}</button>
        ))}
        {portOptions.length > 0 && (
          <label className="port-select filter-port-select"><span>{copy.portLabel}</span><select value={portFilter} onChange={(event) => setPortFilter(event.target.value)}><option value="all">{copy.allPorts}</option>{portOptions.map((port) => <option key={port} value={port}>{port}</option>)}</select></label>
        )}
      </div>

      <DataState loading={loading} error={error} empty={!filtered.length && !loading && !error} lang={lang}>
        <div className="mod-grid">
          {pagedMods.map((mod) => {
            const displayName = getModDisplayName(mod, lang);
            const displaySummary = getModDisplaySummary(mod, lang) || (mod.source === 'gta6mods' ? copy.gta6PreviewHint : copy.noDescription);
            const sourceIcon = SOURCE_ICONS[mod.source] || 'layers';
            return (
              <article className={`mod-card panel-glow is-${mod.source}`} key={mod.id} onClick={() => openMod(mod)} onKeyDown={(event) => { if (event.key === 'Enter') openMod(mod); }} tabIndex={0} role="button">
                {isNewMod(mod) && <span className="mod-new-badge" aria-label={copy.newBadgeAria}>{copy.newBadge}</span>}
                <ModVisual mod={mod} zoomLabel={copy.zoom} />
                <div className="mod-card-body">
                  <div className="mod-card-top">
                    <span className="mod-category">{getModCategoryLabel(mod, lang)}</span>
                    <span className={`mod-source-badge is-${mod.source}`}><Icon name={sourceIcon} size={11} /> {mod.sourceLabel}</span>
                  </div>
                  <h3>{displayName}</h3>
                  <p>{displaySummary}</p>
                  <div className="mod-meta">
                    <span><Icon name={mod.source === 'portwatch' ? 'activity' : 'user'} size={12} /> {mod.author || copy.community}</span>
                    {mod.datePublished && <span><Icon name="calendar" size={12} /> {formatModDate(mod.publishedAt || mod.datePublished, lang)}</span>}
                    <span><Icon name={mod.source === 'portwatch' ? 'flame' : 'download'} size={12} /> {formatModCount(getModPopularity(mod), lang)}</span>
                  </div>
                  <div className="mod-actions">
                    <button type="button" className="ghost-button" onClick={(event) => { event.stopPropagation(); openMod(mod); }}>{copy.detailsButton} <Icon name="arrow" size={14} /></button>
                    <span>{mod.works?.length ? copy.portCount(mod.works.length) : mod.version ? `v${mod.version}` : mod.sourceLabel}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        {totalPages > 1 && (
          <nav className="catalog-pagination" aria-label={copy.paginationAria}>
            <span className="catalog-pagination-info">
              <span><b>{currentPage}</b> / {totalPages} {copy.pageSuffix}</span>
              <em>·</em>
              <span>{copy.showingRange((currentPage - 1) * CATALOG_PAGE_SIZE + 1, Math.min(filtered.length, currentPage * CATALOG_PAGE_SIZE))}</span>
              <em>·</em>
              <span>{copy.perPage(CATALOG_PAGE_SIZE)}</span>
            </span>
            <div className="catalog-pagination-controls">
              <button type="button" className="page-btn is-nav is-prev" onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} aria-label={copy.prevPage}>
                <Icon name="chevron" size={14} />
              </button>
              {pageList.map((entry) => (typeof entry === 'number' ? (
                <button
                  type="button"
                  key={entry}
                  className={`page-btn${entry === currentPage ? ' is-active' : ''}`}
                  onClick={() => goToPage(entry)}
                  aria-label={copy.pageAria(entry)}
                  aria-current={entry === currentPage ? 'page' : undefined}
                >
                  {entry}
                </button>
              ) : (
                <span className="page-btn is-ellipsis" key={entry} aria-hidden="true">…</span>
              )))}
              <button type="button" className="page-btn is-nav is-next" onClick={() => goToPage(currentPage + 1)} disabled={currentPage === totalPages} aria-label={copy.nextPage}>
                <Icon name="chevron" size={14} />
              </button>
            </div>
          </nav>
        )}
      </DataState>

      {message && <div className="inline-message"><StatusDot color="orange" /> {message}</div>}
      <button
        type="button"
        className={`scroll-top-button ${showScrollTop ? 'is-visible' : ''}`}
        aria-label={copy.scrollTop}
        title={copy.scrollTop}
        tabIndex={showScrollTop ? 0 : -1}
        onClick={scrollToTop}
      >
        <Icon name="arrowUp" size={18} />
      </button>

      {selectedMod && (
        <div className="modal-backdrop mod-detail-backdrop" onMouseDown={closeMod}>
          <section className="mod-modal mod-detail-modal panel-glow" role="dialog" aria-modal="true" aria-labelledby="mod-modal-title" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" aria-label={copy.close} onClick={closeMod}><Icon name="close" size={16} /></button>
            <div className="mod-detail-hero">
              <ModVisual mod={selectedMod} src={detailImages[0]} alt={selectedDisplayName} className="mod-detail-banner" onOpen={() => openLightbox(detailImages, 0)} zoomLabel={copy.zoom} />
              <div className="mod-detail-hero-badges">
                <span className={`mod-source-badge is-${selectedMod.source}`}><Icon name={SOURCE_ICONS[selectedMod.source] || 'layers'} size={11} /> {sourceLabel}</span>
                <span className="mod-category">{getModCategoryLabel(selectedMod, lang)}</span>
              </div>
            </div>
            <div className="mod-modal-body">
              <h2 id="mod-modal-title">{selectedDisplayName}</h2>
              <div className="mod-detail-quick-tags">
                {selectedMod.author && <span><Icon name="user" size={12} /> {selectedMod.author}</span>}
                {selectedMod.version && <span><Icon name="layers" size={12} /> v{selectedMod.version}</span>}
                {selectedMod.datePublished && <span><Icon name="calendar" size={12} /> {formatModDate(selectedMod.publishedAt || selectedMod.datePublished, lang)}</span>}
                {selectedMod.sourceCategory && <span><Icon name="filter" size={12} /> {selectedMod.source === 'gta6mods' ? getModCategoryLabel(selectedMod, lang) : selectedMod.sourceCategory}</span>}
              </div>

              {detailLoading && (
                <div className="mod-detail-loading"><span className="loading-ring" /> {selectedMod.source === 'gta6mods' ? copy.detailLoadingGta6 : copy.detailLoadingLiberty}</div>
              )}
              {detailError && (
                <div className="inline-message mod-detail-error">
                  <span><StatusDot color="orange" /> {detailError === 'error' ? copy.detailError : detailError}</span>
                  <button type="button" className="ghost-button" onClick={() => setDetailAttempt((value) => value + 1)}><Icon name="refresh" size={13} /> {copy.retry}</button>
                </div>
              )}

              <p className="mod-detail-description">{getModDisplayDescription(selectedMod, lang) || copy.noDescription}</p>

              <div className="mod-detail-grid">
                <span><small>{copy.source}</small><b>{sourceLabel}</b></span>
                <span><small>{copy.category}</small><b>{getModCategoryLabel(selectedMod, lang)}</b></span>
                <span><small>{copy.published}</small><b>{selectedMod.datePublished ? formatModDate(selectedMod.publishedAt || selectedMod.datePublished, lang) : copy.notSpecified}</b></span>
                <span><small>{copy.author}</small><b>{selectedMod.author || copy.notSpecified}</b></span>
                <span><small>{copy.version}</small><b>{selectedMod.version ? `v${selectedMod.version}` : copy.notSpecified}</b></span>
                <span><small>{selectedMod.source === 'portwatch' ? copy.likes : copy.downloads}</small><b>{formatModCount(getModPopularity(selectedMod), lang)}{selectedMod.sizeText ? ` · ${selectedMod.sizeText}` : ''}</b></span>
              </div>

              {detailImages.length > 1 && (
                <div className="mod-gallery">
                  <div className="mod-gallery-head">
                    <small>{copy.gallery}</small>
                    <span>{detailImages.length} {copy.galleryHint}</span>
                  </div>
                  <div className="mod-gallery-thumbs">
                    {detailImages.map((imageUrl, index) => (
                      <button type="button" key={`${imageUrl}-${index}`} className="mod-gallery-thumb" onClick={() => openLightbox(detailImages, index)} aria-label={copy.galleryAria(index + 1)}>
                        <img src={imageUrl} alt="" loading="lazy" />
                        <span><Icon name="zoom" size={13} /></span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(selectedMod.works || []).length > 0 && (
                <div className="worked-ports">
                  <small>{copy.workedPorts}</small>
                  <div>{selectedMod.works.map((item) => <span key={item.build ?? item.name}>{item.name ?? item.build}</span>)}</div>
                </div>
              )}

              <div className="modal-actions">
                {selectedMod.repoUrl && (
                  <button type="button" className="ghost-button" onClick={() => openSafeUrl(selectedMod.repoUrl, setMessage)}><Icon name="github" size={14} /> {copy.githubRepo}</button>
                )}
                {getModPageUrl(selectedMod, lang) && (
                  <button type="button" className="ghost-button" onClick={() => openSafeUrl(getModPageUrl(selectedMod, lang), setMessage)}><Icon name="external" size={14} /> {copy.originalPage}</button>
                )}
                {(selectedMod.downloadUrl || selectedMod.externalUrl) && (
                  <button type="button" className="primary-button" onClick={() => openSafeUrl(selectedMod.downloadUrl || selectedMod.externalUrl, setMessage)}><Icon name="download" size={14} /> {selectedMod.source === 'portwatch' ? copy.releasePage : copy.downloadPage}</button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {lightbox && (
        <div className="lightbox-backdrop" role="dialog" aria-modal="true" aria-label={copy.lightboxAria} onMouseDown={() => setLightbox(null)}>
          <div className="lightbox-frame" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="lightbox-close" aria-label={copy.close} onClick={() => setLightbox(null)}><Icon name="close" size={18} /></button>
            {lightbox.images.length > 1 && (
              <button type="button" className="lightbox-nav is-prev" aria-label={copy.prevImage} onClick={() => setLightbox((current) => ({ ...current, index: (current.index - 1 + current.images.length) % current.images.length }))}><Icon name="chevron" size={24} /></button>
            )}
            <img className="lightbox-image" src={lightbox.images[lightbox.index]} alt={copy.imageAlt(selectedDisplayName || 'Mod', lightbox.index + 1)} />
            {lightbox.images.length > 1 && (
              <button type="button" className="lightbox-nav is-next" aria-label={copy.nextImage} onClick={() => setLightbox((current) => ({ ...current, index: (current.index + 1) % current.images.length }))}><Icon name="chevron" size={24} /></button>
            )}
            {lightbox.images.length > 1 && <span className="lightbox-counter">{lightbox.index + 1} / {lightbox.images.length}</span>}
          </div>
        </div>
      )}
    </section>
  );
}

const MILESTONES = [
  { key: 'loads', label: 'Exe runs', fallbackOrder: 0 },
  { key: 'boots', label: 'First frame', fallbackOrder: 1 },
  { key: 'menu', label: 'Main menu', fallbackOrder: 2 },
  { key: 'world', label: 'In the world', fallbackOrder: 3 },
  { key: 'playable', label: 'Playable', fallbackOrder: 4 },
];

const REACHED_LABELS = {
  playable: 'Playable',
  world: 'In the world',
  menu: 'Main menu',
  boots: 'First frame',
  loads: 'Exe runs',
  groundwork: 'Groundwork',
};

const FEATURE_LABELS = {
  lighting: 'Işıklandırma',
  shadows: 'Gölgeler',
  textures: 'Dokular',
  characters: 'Karakterler',
  vegetation: 'Bitki örtüsü',
  water: 'Su',
  sky: 'Gökyüzü',
  reflections: 'Yansımalar',
  raytracing: 'Ray tracing',
  vehicles: 'Araçlar',
  hud: 'HUD / Arayüz',
};

const TRACK_LABELS = {
  perf: 'Performans',
  render: 'Grafik kalitesi',
  renderCounted: 'Sayılan render',
  memory: 'Bellek verimi',
};

function PortAvatar({ port }) {
  return <PortAvatarImg port={port} className="pt-avatar" fallbackClassName="pt-avatar pt-avatar-fallback" />;
}

function resolvePortMode(port, modeKey) {
  const chosen = port.modes?.[modeKey];
  if (chosen && (chosen.reports > 0 || chosen.score > 0)) {
    return {
      modeKey,
      score: Number(chosen.score ?? port.score ?? 0),
      reached: chosen.reached ?? port.reached ?? 'groundwork',
      fps: chosen.fps ?? null,
      fpsRange: chosen.fpsRange ?? [],
      render: chosen.render ?? chosen.gta?.render ?? chosen.tracks?.render ?? null,
      vramGb: chosen.vramGb ?? chosen.gta?.vramGb ?? null,
      ramGb: chosen.ramGb ?? chosen.gta?.ramGb ?? null,
      reports: chosen.reports ?? port.reports ?? 0,
      testers: chosen.testers ?? port.testers ?? 0,
      withEvidence: chosen.withEvidence ?? port.withEvidence ?? 0,
      worksShare: chosen.worksShare ?? port.worksShare ?? null,
      crashesPerHour: chosen.crashesPerHour ?? port.crashesPerHour ?? null,
      tracks: chosen.tracks ?? port.tracks ?? {},
      gta: chosen.gta ?? port.gta ?? {},
      byVendor: Object.keys(chosen.byVendor ?? {}).length ? chosen.byVendor : (port.byVendor ?? {}),
      byOs: Object.keys(chosen.byOs ?? {}).length ? chosen.byOs : (port.byOs ?? {}),
    };
  }
  return {
    modeKey: port.rt === 'on' ? 'on' : 'off',
    score: Number(port.score ?? 0),
    reached: port.reached || 'groundwork',
    fps: port.fps ?? port.gta?.fps ?? null,
    fpsRange: port.fpsRange ?? [],
    render: port.gta?.render ?? port.tracks?.render ?? null,
    vramGb: port.gta?.vramGb ?? null,
    ramGb: port.gta?.ramGb ?? null,
    reports: port.reports ?? 0,
    testers: port.testers ?? 0,
    withEvidence: port.withEvidence ?? 0,
    worksShare: port.worksShare ?? null,
    crashesPerHour: port.crashesPerHour ?? null,
    tracks: port.tracks ?? {},
    gta: port.gta ?? {},
    byVendor: port.byVendor ?? {},
    byOs: port.byOs ?? {},
  };
}

function crashTier(crashes) {
  if (crashes == null) return 'is-neutral';
  if (crashes <= 0.35) return 'is-good';
  if (crashes <= 1.0) return 'is-warn';
  return 'is-bad';
}

function PortDetailedCard({ port, trust, rank, onOpenEstimate, onOpenRepo, onMessage }) {
  const defaultMode = port.rt === 'on' ? 'on' : 'off';
  const [modeKey, setModeKey] = useState(defaultMode);
  const [expanded, setExpanded] = useState(false);

  const hasOff = Boolean(port.modes?.off && (port.modes.off.reports > 0 || port.modes.off.score > 0));
  const hasOn = Boolean(port.modes?.on && (port.modes.on.reports > 0 || port.modes.on.score > 0));
  const canToggleRt = hasOff && hasOn;

  const active = resolvePortMode(port, modeKey);
  const scorePct = Math.max(0, Math.min(100, Number(active.score) || 0));
  const fidelityPct = active.render != null ? Math.round(Number(active.render) * 100) : null;
  const perfPct = active.tracks?.perf != null
    ? Math.min(100, Math.round(Number(active.tracks.perf) * 100))
    : (active.fps ? Math.min(100, Math.round((active.fps / 35) * 100)) : 0);
  const memoryPct = active.tracks?.memory != null
    ? Math.min(100, Math.round(Number(active.tracks.memory) * 100))
    : (active.vramGb || active.ramGb ? 65 : 0);

  const memoryParts = [];
  if (active.vramGb) memoryParts.push(`${active.vramGb} GB video`);
  if (active.ramGb) memoryParts.push(`${active.ramGb} GB RAM`);
  const memoryLabel = memoryParts.length ? memoryParts.join(' | ') : '—';

  const fallbackReachedIndex = MILESTONES.findIndex((item) => item.key === active.reached);
  const osList = Object.keys(active.byOs || {});
  const vendorList = Object.keys(active.byVendor || {});
  const statusBadge = port.status && port.status !== 'testing' ? port.status : null;

  return (
    <article className="pt-card" data-rank={rank}>
      <div className="pt-rank">{rank}</div>
      <div className="pt-card-body">
        <header className="pt-header">
          <div className="pt-identity">
            <PortAvatar port={port} />
            <div className="pt-title-block">
              <div className="pt-title-line">
                <h3>{port.name}</h3>
                {trust?.trusted ? (
                  <span className="pt-status-chip is-verified" title="50+ tester, kanıtlı rapor ve yaş doğrulamasından geçti">
                    <Icon name="shield" size={11} /> Doğrulanmış
                  </span>
                ) : (
                  <span className="pt-status-chip is-unverified" title={(trust?.reasons || []).join(' · ')}>
                    <Icon name="alert" size={11} /> Doğrulanmamış
                  </span>
                )}
                {port.burst && <span className="pt-status-chip is-burst">Aktif yükseliş</span>}
                {statusBadge && <span className={`pt-status-chip is-${statusBadge}`}>{statusBadge}</span>}
              </div>
              <small>{port.repoSlug || 'Yerel / Bilinmeyen repo'}</small>
            </div>
          </div>
          <div className="pt-score-block">
            <strong>{active.score ? active.score.toFixed(1) : '0.0'}<span>%</span></strong>
            <small>{REACHED_LABELS[active.reached] || active.reached || 'Groundwork'}</small>
          </div>
        </header>

        <div className="pt-tags-row">
          <div className="pt-tags-left">
            <button
              type="button"
              className={`pt-tag pt-tag-rt ${active.modeKey === 'on' ? 'is-rt-on' : 'is-rt-off'} ${canToggleRt ? 'is-clickable' : ''}`}
              onClick={() => { if (canToggleRt) setModeKey((current) => (current === 'on' ? 'off' : 'on')); }}
              title={canToggleRt ? 'RT Off / RT On modları arasında geçiş yap' : 'Ray Tracing modu'}
              disabled={!canToggleRt}
            >
              <Icon name={active.modeKey === 'on' ? 'rayon' : 'rayoff'} size={12} />
              <span>{active.modeKey === 'on' ? 'RT on' : 'RT off'}</span>
            </button>

            {osList.map((osName) => (
              <span key={osName} className="pt-tag pt-tag-os">
                <Icon name={osName.toLowerCase() === 'linux' ? 'linux' : 'windows'} size={12} />
                <span>{osName}</span>
              </span>
            ))}

            {vendorList.map((vendor) => (
              <span key={vendor} className={`pt-tag pt-tag-vendor is-${vendor.toLowerCase()}`}>
                {vendor}
              </span>
            ))}
          </div>

          <div className="pt-tags-right">
            <span className="pt-meta-pill" title={`${active.testers || 0} tester · ${active.reports || 0} rapor`}>
              <Icon name="users" size={12} />
              <span>{active.reports || active.testers || 0}</span>
            </span>
            <span className={`pt-crash-pill ${crashTier(active.crashesPerHour)}`} title="Saatlik ortalama çökme oranı">
              <Icon name="bolt" size={12} />
              <span>{active.crashesPerHour != null ? `${active.crashesPerHour.toFixed(2)}/h` : '—/h'}</span>
            </span>
          </div>
        </div>

        <div className="pt-progress-wrap">
          <div className="pt-progress-track">
            <div className="pt-progress-fill" style={{ width: `${scorePct}%` }} />
          </div>
          <div className="pt-milestones">
            {MILESTONES.map((item, idx) => {
              const gtaVal = active.gta?.[item.key];
              const reached = gtaVal != null ? Number(gtaVal) >= 1 : idx <= fallbackReachedIndex;
              const partial = !reached && gtaVal != null && Number(gtaVal) > 0;
              return (
                <span key={item.key} className={`pt-milestone ${reached ? 'is-reached' : partial ? 'is-partial' : ''}`}>
                  <i />
                  <span>{item.label}</span>
                </span>
              );
            })}
          </div>
        </div>

        <div className="pt-submetrics">
          <div className="pt-submetric">
            <div className="pt-submetric-head">
              <span><Icon name="gauge" size={12} /> Kare hızı</span>
              <b>
                {active.fps ? `${active.fps} fps` : '—'}
                {active.fpsRange?.length === 2 && <small> ({active.fpsRange[0]}–{active.fpsRange[1]})</small>}
              </b>
            </div>
            <div className="pt-mini-bar"><span style={{ width: `${perfPct}%` }} /></div>
          </div>

          <div className="pt-submetric">
            <div className="pt-submetric-head">
              <span><Icon name="image" size={12} /> Grafik kalitesi</span>
              <b>{fidelityPct != null ? `${fidelityPct}%` : '—'}</b>
            </div>
            <div className="pt-mini-bar"><span style={{ width: `${fidelityPct ?? 0}%` }} /></div>
          </div>

          <div className="pt-submetric">
            <div className="pt-submetric-head">
              <span><Icon name="memory" size={12} /> Bellek kullanımı</span>
              <b>{memoryLabel}</b>
            </div>
            <div className="pt-mini-bar"><span style={{ width: `${memoryPct}%` }} /></div>
          </div>
        </div>

        {!trust?.trusted && trust?.reasons?.length > 0 && (
          <div className="pt-unverified-note">
            <Icon name="alert" size={13} />
            <span>{trust.reasons.slice(0, 2).join(' · ')}</span>
          </div>
        )}

        <footer className="pt-actions">
          <div className="pt-actions-left">
            <button
              className="pt-btn-report"
              onClick={() => openSafeUrl(`https://portwatch-vi.xyz/lab/#report/${encodeURIComponent(port.id || String(port.name || '').toLowerCase())}`, onMessage)}
            >
              Test Raporla
            </button>
            <button
              className={`pt-btn-stats ${expanded ? 'is-open' : ''}`}
              onClick={() => setExpanded((current) => !current)}
            >
              <Icon name="chart" size={13} />
              <span>İstatistikler</span>
              <Icon name="chevron" size={13} />
            </button>
            <button className="pt-btn-fps" onClick={() => onOpenEstimate(port)}>
              <Icon name="gauge" size={13} />
              <span>FPS Tahmini</span>
            </button>
          </div>

          <button
            className="pt-btn-github"
            onClick={() => onOpenRepo?.(port, trust)}
            disabled={!port.repo}
          >
            <Icon name="github" size={14} />
            <span>GitHub</span>
          </button>
        </footer>

        {expanded && (
          <div className="pt-drawer">
            <div className="pt-drawer-kpis">
              <div><small>Çalışma oranı</small><b>{active.worksShare != null ? `%${Math.round(active.worksShare * 100)}` : '—'}</b></div>
              <div><small>Tester / Rapor</small><b>{active.testers || 0} / {active.reports || 0}</b></div>
              <div><small>Kanıtlı rapor</small><b>{active.withEvidence || 0}</b></div>
              <div><small>Topluluk onayı</small><b>{port.endorsements || 0}</b></div>
            </div>

            {canToggleRt && (
              <div className="pt-rt-compare">
                <span className="pt-drawer-title">Ray Tracing Karşılaştırması</span>
                <div className="pt-rt-compare-grid">
                  <button type="button" className={modeKey === 'off' ? 'is-active' : ''} onClick={() => setModeKey('off')}>
                    <small>RT Off</small>
                    <b>{port.modes.off.score.toFixed(1)}% · {port.modes.off.fps || '—'} fps</b>
                    <span>{port.modes.off.reports} rapor · {port.modes.off.crashesPerHour ?? '—'}/h</span>
                  </button>
                  <button type="button" className={modeKey === 'on' ? 'is-active' : ''} onClick={() => setModeKey('on')}>
                    <small>RT On</small>
                    <b>{port.modes.on.score.toFixed(1)}% · {port.modes.on.fps || '—'} fps</b>
                    <span>{port.modes.on.reports} rapor · {port.modes.on.crashesPerHour ?? '—'}/h</span>
                  </button>
                </div>
              </div>
            )}

            <div className="pt-drawer-columns">
              {Object.keys(active.tracks || {}).length > 0 && (
                <div className="pt-drawer-box">
                  <span className="pt-drawer-title">Performans Katmanları</span>
                  <div className="pt-bar-list">
                    {Object.entries(active.tracks).map(([key, value]) => {
                      const pct = Math.min(100, Math.round(Number(value) * 100));
                      return (
                        <div className="pt-bar-row" key={key}>
                          <span>{TRACK_LABELS[key] || key}</span>
                          <b>{pct}%</b>
                          <i><em style={{ width: `${pct}%` }} /></i>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-drawer-box">
                <span className="pt-drawer-title">GPU & İşletim Sistemi Dağılımı</span>
                <div className="pt-split-grid">
                  {Object.entries(active.byVendor || {}).map(([vendor, val]) => (
                    <div className="pt-split-card" key={`v-${vendor}`}>
                      <span>{vendor}</span>
                      <b>{val.fps ? `${val.fps} fps` : '—'}</b>
                      <small>{val.reports || 0} rapor</small>
                    </div>
                  ))}
                  {Object.entries(active.byOs || {}).map(([osName, val]) => (
                    <div className="pt-split-card" key={`os-${osName}`}>
                      <span>{osName}</span>
                      <b>{val.fps ? `${val.fps} fps` : '—'}</b>
                      <small>{val.reports || 0} rapor</small>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {Object.keys(port.features || {}).length > 0 && (
              <div className="pt-drawer-box pt-features-box">
                <span className="pt-drawer-title">Görsel & Özellik Matrisi</span>
                <div className="pt-feature-grid">
                  {Object.entries(port.features).map(([key, value]) => {
                    const pct = Math.min(100, Math.round(Number(value) * 100));
                    return (
                      <div className="pt-bar-row" key={key}>
                        <span>{FEATURE_LABELS[key] || key}</span>
                        <b>{pct}%</b>
                        <i><em style={{ width: `${pct}%` }} /></i>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export function PortTrackerPage({ onOpenEstimate }) {
  const [ports, setPorts] = useState([]);
  const [meta, setMeta] = useState(null);
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState('scored');
  const [sortBy, setSortBy] = useState('score');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [pendingRepo, setPendingRepo] = useState(null);

  useEffect(() => {
    let active = true;
    portWatchApi.getPortsBundle()
      .then(({ ports: items, meta: metaInfo }) => {
        if (!active) return;
        setPorts(items);
        setMeta(metaInfo);
      })
      .catch((reason) => { if (active) setError(reason.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const portsWithTrust = useMemo(
    () => ports.map((port) => ({ ...port, trust: portWatchApi.assessPortTrust(port) })),
    [ports],
  );

  const summary = useMemo(() => {
    const activeCount = portsWithTrust.filter((item) => item.status === 'testing').length;
    const verifiedCount = portsWithTrust.filter((item) => item.trust.trusted).length;
    const totalReports = meta?.totals?.reports ?? portsWithTrust.reduce((sum, item) => sum + Number(item.reports || 0), 0);
    const totalTesters = meta?.totals?.testers ?? portsWithTrust.reduce((sum, item) => sum + Number(item.testers || 0), 0);
    return { total: portsWithTrust.length, activeCount, verifiedCount, totalReports, totalTesters };
  }, [portsWithTrust, meta]);

  const visiblePorts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('tr');
    const filtered = portsWithTrust.filter((port) => {
      if (filterMode === 'scored' && !port.trust.trusted) return false;
      if (filterMode === 'testing' && port.status !== 'testing') return false;
      if (filterMode === 'playable' && port.reached !== 'playable') return false;
      if (filterMode === 'retired' && port.status !== 'retired') return false;
      if (!normalizedQuery) return true;
      const hay = `${port.name} ${port.repoSlug} ${port.status}`.toLocaleLowerCase('tr');
      return hay.includes(normalizedQuery);
    });

    return [...filtered].sort((a, b) => {
      if (a.trust.trusted !== b.trust.trusted) return a.trust.trusted ? -1 : 1;
      if (sortBy === 'fps') return (b.fps || 0) - (a.fps || 0) || b.score - a.score;
      if (sortBy === 'reports') return (b.reports || 0) - (a.reports || 0) || b.score - a.score;
      if (sortBy === 'stability') {
        const aCrash = a.crashesPerHour ?? 999;
        const bCrash = b.crashesPerHour ?? 999;
        return aCrash - bCrash || b.score - a.score;
      }
      return (b.score || 0) - (a.score || 0) || (b.reports || 0) - (a.reports || 0);
    });
  }, [portsWithTrust, query, filterMode, sortBy]);

  const handleOpenRepo = (port, trust) => {
    if (!port?.repo) return;
    if (trust?.trusted) {
      openSafeUrl(port.repo, setMessage);
      return;
    }
    setPendingRepo({
      name: port.name,
      repo: port.repo,
      repoSlug: port.repoSlug,
      reasons: trust?.reasons || ['Bu port henüz 50+ tester ve kanıt doğrulamasını geçmedi.'],
    });
  };

  const filterOptions = [
    { key: 'scored', label: 'Doğrulanmış (50+)' },
    { key: 'testing', label: 'Aktif (Tümü)' },
    { key: 'playable', label: 'Playable' },
    { key: 'retired', label: 'Arşiv (Retired)' },
    { key: 'all', label: 'Tümü' },
  ];

  return (
    <section className="data-page port-tracker-detailed">
      <PageHeader
        title="Port Takibi"
        description={meta?.reference ? `Referans test sistemi: ${meta.reference}` : 'Portların aşama ilerlemelerini, FPS, grafik kalitesi, bellek kullanımı ve kararlılık metriklerini canlı karşılaştır.'}
      />

      {!loading && !error && (
        <div className="pt-summary-strip">
          <div><small>Takip edilen port</small><b>{summary.total}</b></div>
          <div><small>Doğrulanmış (50+)</small><b>{summary.verifiedCount}</b></div>
          <div><small>Aktif testte</small><b>{summary.activeCount}</b></div>
          <div><small>Toplam test raporu</small><b>{summary.totalReports.toLocaleString('tr-TR')}</b></div>
          <div><small>Toplam tester</small><b>{summary.totalTesters.toLocaleString('tr-TR')}</b></div>
        </div>
      )}

      <div className="pt-controls">
        <label className="search-field">
          <Icon name="search" size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Port adı veya GitHub reposu ara (örn. vodka, larpcity)" />
        </label>
        <div className="pt-sort-wrap">
          <span>Sırala</span>
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="score">Puana göre</option>
            <option value="fps">FPS değerine göre</option>
            <option value="reports">Rapor sayısına göre</option>
            <option value="stability">Kararlılığa göre (en az çökme)</option>
          </select>
        </div>
      </div>

      <div className="filter-row">
        {filterOptions.map((item) => (
          <button
            key={item.key}
            className={filterMode === item.key ? 'filter-chip is-active' : 'filter-chip'}
            onClick={() => setFilterMode(item.key)}
          >
            {item.label}
          </button>
        ))}
        <span className="result-count pt-count-right">{visiblePorts.length} port gösteriliyor</span>
      </div>

      <DataState loading={loading} error={error} empty={!visiblePorts.length && !loading && !error}>
        <div className="pt-list">
          {visiblePorts.map((port, index) => (
            <PortDetailedCard
              key={port.id}
              port={port}
              trust={port.trust}
              rank={index + 1}
              onOpenEstimate={(selected) => onOpenEstimate?.(selected)}
              onOpenRepo={handleOpenRepo}
              onMessage={setMessage}
            />
          ))}
        </div>
      </DataState>

      {message && <div className="inline-message"><StatusDot color="orange" /> {message}</div>}
      <UnverifiedRepoModal
        target={pendingRepo}
        onCancel={() => setPendingRepo(null)}
        onConfirm={() => {
          const url = pendingRepo?.repo;
          setPendingRepo(null);
          if (url) openSafeUrl(url, setMessage);
        }}
      />
    </section>
  );
}

const FPS_SPEC_KEY = 'xmenu_fps_spec_v1';
const FPS_AXIS_MAX = 60;
const CONF_LABELS = { high: 'Yüksek', medium: 'Orta', low: 'Düşük' };

function detectLocalGpuName(gpuOptions) {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    const normalized = renderer.toUpperCase().replace(/[^A-Z0-9]+/g, ' ');
    let best = null;
    let bestLen = 0;
    gpuOptions.forEach((gpu) => {
      const token = gpu.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
      if (token && normalized.includes(token) && token.length > bestLen) {
        best = gpu;
        bestLen = token.length;
      }
    });
    return best;
  } catch {
    return null;
  }
}

function groupGpus(gpus) {
  const collator = new Intl.Collator('tr', { numeric: true, sensitivity: 'base' });
  const groups = { NVIDIA: [], AMD: [], Intel: [], Diğer: [] };
  gpus.forEach((name) => {
    const u = name.toUpperCase();
    if (u.includes('RTX') || u.includes('GTX') || u.includes('NVIDIA') || u.includes('GEFORCE')) groups.NVIDIA.push(name);
    else if (u.includes('RX ') || u.includes('RADEON') || u.includes('AMD')) groups.AMD.push(name);
    else if (u.includes('ARC') || u.includes('INTEL')) groups.Intel.push(name);
    else groups.Diğer.push(name);
  });
  Object.keys(groups).forEach((key) => {
    groups[key].sort((a, b) => collator.compare(a, b));
    if (!groups[key].length) delete groups[key];
  });
  return groups;
}

function groupCpus(cpus) {
  const collator = new Intl.Collator('tr', { numeric: true, sensitivity: 'base' });
  const groups = { AMD: [], Intel: [], Diğer: [] };
  cpus.forEach((name) => {
    const u = name.toUpperCase();
    if (u.includes('RYZEN') || u.includes('THREADRIPPER') || u.includes('AMD')) groups.AMD.push(name);
    else if (u.includes('CORE') || u.includes('XEON') || u.includes('CELERON') || u.includes('INTEL')) groups.Intel.push(name);
    else groups.Diğer.push(name);
  });
  Object.keys(groups).forEach((key) => {
    groups[key].sort((a, b) => collator.compare(a, b));
    if (!groups[key].length) delete groups[key];
  });
  return groups;
}

function clampFpsPos(fps) {
  return Math.max(2, Math.min(98, (Number(fps || 0) / FPS_AXIS_MAX) * 100));
}

function FpsScatterPlot({ result }) {
  const [tip, setTip] = useState(null);
  const points = result.points || [];
  const columns = useMemo(() => {
    const grouped = new Map();
    points.forEach((pt, index) => {
      const value = Math.max(0, Math.min(FPS_AXIS_MAX, Number(pt.fps) || 0));
      const key = Math.round(value);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push({ pt, index, value });
    });
    return [...grouped.entries()].sort((a, b) => a[0] - b[0]).map(([key, items]) => ({ key, items }));
  }, [points]);
  const activeIndex = tip ? tip.index : null;
  const active = activeIndex != null ? points[activeIndex] : null;
  const bandLeft = clampFpsPos(result.low);
  const bandRight = clampFpsPos(result.high);
  const bandWidth = Math.max(1.6, bandRight - bandLeft);

  const clearTip = () => setTip(null);
  const showTip = (index, event) => {
    const rect = event?.currentTarget?.getBoundingClientRect?.();
    if (!rect) return;
    setTip({ index, x: rect.left + rect.width / 2, y: rect.top });
  };

  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const placeBelow = Boolean(tip) && tip.y < 230;
  const tipStyle = tip && active ? {
    left: `${Math.min(Math.max(tip.x, 142), Math.max(142, viewportWidth - 142))}px`,
    top: `${tip.y}px`,
    transform: placeBelow ? 'translate(-50%, 16px)' : 'translate(-50%, calc(-100% - 14px))',
  } : undefined;

  return (
    <div className="fps-scatter-wrap">
      <div className="fps-scatter-head">
        <span className="fps-scatter-title">Rapor dağılımı</span>
        <span className="fps-scatter-key"><b>{result.reports}</b> rapor · <b>{result.exactGpuCount}</b> birebir · FPS</span>
      </div>
      <div className="fps-scatter-stage" onMouseLeave={clearTip}>
        <div className="fps-scatter-plot">
          {[15, 30, 45].map((tick) => (
            <span className="fps-scatter-gridline" key={`grid-${tick}`} style={{ left: `${(tick / FPS_AXIS_MAX) * 100}%` }} />
          ))}
          <span className="fps-scatter-band" style={{ left: `${bandLeft}%`, width: `${bandWidth}%` }} />
          <span className="fps-scatter-target" style={{ left: `${(30 / FPS_AXIS_MAX) * 100}%` }} />
          <span className="fps-scatter-median" style={{ left: `${clampFpsPos(result.fps)}%` }} />
          {columns.map((column) => column.items.map((item, order) => {
            const count = column.items.length;
            const gapPx = count > 1 ? Math.min(10, 52 / (count - 1)) : 0;
            const offset = (order - (count - 1) / 2) * gapPx;
            const isActive = activeIndex === item.index;
            return (
              <span
                key={`${result.id}-pt-${item.index}`}
                className={`fps-scatter-dot ${item.pt.exact ? 'is-exact' : 'is-near'}${isActive ? ' is-active' : ''}`}
                style={{ left: `${clampFpsPos(item.value)}%`, top: `calc(50% + ${offset}px)` }}
                onMouseEnter={(event) => showTip(item.index, event)}
                onFocus={(event) => showTip(item.index, event)}
                onBlur={clearTip}
                onClick={(event) => {
                  if (activeIndex === item.index) clearTip();
                  else showTip(item.index, event);
                }}
                tabIndex={0}
                role="button"
                aria-label={`${item.pt.fps} FPS · ${item.pt.gpu || 'Bilinmeyen ekran kartı'} · ${item.pt.cpu || 'Bilinmeyen işlemci'}`}
              />
            );
          }))}
        </div>
        <div className="fps-axis">
          {[0, 15, 30, 45, 60].map((tick) => (
            <span
              key={`axis-${tick}`}
              className={`fps-axis-tick${tick === 30 ? ' is-target' : ''}`}
              style={{ left: `${(tick / FPS_AXIS_MAX) * 100}%` }}
            >
              {tick === 60 ? '60+' : tick}
            </span>
          ))}
        </div>
        {active && (
          <div className={`fps-dot-tip ${placeBelow ? 'is-below' : 'is-above'}`} style={tipStyle}>
            <div className="fps-dot-tip-head">
              <strong>{active.fps}<span>FPS</span></strong>
              <em className={active.exact ? 'is-exact' : 'is-near'}>{active.exact ? 'Aynı ekran kartı' : 'Benzer donanım'}</em>
            </div>
            <dl className="fps-dot-tip-list">
              <div><dt>GPU</dt><dd>{active.gpu || '—'}</dd></div>
              <div><dt>CPU</dt><dd>{active.cpu || '—'}</dd></div>
              <div><dt>RAM</dt><dd>{active.ram ? `${active.ram} GB` : '—'}</dd></div>
              <div><dt>Sistem</dt><dd>{active.os || '—'}</dd></div>
            </dl>
            <div className="fps-dot-tip-foot">
              {active.proof > 0 ? `${active.proof} doğrulama kanıtı` : 'Kanıtsız rapor'}
              {active.low ? ` · %1 düşük ${active.low} FPS` : ''}
            </div>
          </div>
        )}
      </div>
      <div className="fps-dot-legend">
        <span><i className="is-exact" /> Birebir aynı ekran kartı raporu</span>
        <span><i className="is-near" /> Benzer / aynı marka donanım raporu</span>
        <span><i className="is-mid" /> Tahmini medyan ({result.fps} FPS)</span>
        <span><i className="is-target" /> 30 FPS hedefi</span>
      </div>
    </div>
  );
}

export function FpsEstimatorPage({ focusedPort = null, onClearFocus, onNavigate }) {
  const [samples, setSamples] = useState([]);
  const [ports, setPorts] = useState([]);
  const [meta, setMeta] = useState({ at: null, days: 30 });
  const [detectedGpu, setDetectedGpu] = useState(null);
  const [expandedId, setExpandedId] = useState(focusedPort?.id || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showUnverified, setShowUnverified] = useState(false);
  const [pendingRepo, setPendingRepo] = useState(null);

  const [selection, setSelection] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(FPS_SPEC_KEY) || '{}');
      return {
        gpu: saved.gpu || '',
        cpu: saved.cpu || '',
        ram: saved.ram || '16',
        os: saved.os || 'Windows',
        rayTracing: focusedPort ? focusedPort.rt === 'on' : Boolean(saved.rayTracing),
      };
    } catch {
      return { gpu: '', cpu: '', ram: '16', os: 'Windows', rayTracing: Boolean(focusedPort?.rt === 'on') };
    }
  });

  useEffect(() => {
    if (focusedPort) {
      setExpandedId(focusedPort.id);
      setSelection((current) => ({ ...current, rayTracing: focusedPort.rt === 'on' }));
    }
  }, [focusedPort]);

  useEffect(() => {
    let active = true;
    Promise.all([portWatchApi.getSamplesBundle(), portWatchApi.getPorts()])
      .then(([bundle, portItems]) => {
        if (!active) return;
        setSamples(bundle.samples);
        setPorts(portItems);
        setMeta({ at: bundle.at, days: bundle.days });

        const allGpus = [...new Set(bundle.samples.map((s) => s.gpu).filter(Boolean))];
        const detected = detectLocalGpuName(allGpus);
        setDetectedGpu(detected);

        setSelection((current) => {
          const validGpu = current.gpu && allGpus.includes(current.gpu) ? current.gpu : '';
          return {
            ...current,
            gpu: validGpu || detected || (allGpus.includes('RTX 4070') ? 'RTX 4070' : allGpus[0] || ''),
          };
        });
      })
      .catch((reason) => { if (active) setError(reason.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const gpuGroups = useMemo(
    () => groupGpus([...new Set(samples.map((s) => s.gpu).filter(Boolean))]),
    [samples],
  );
  const cpuGroups = useMemo(
    () => groupCpus([...new Set(samples.map((s) => s.cpu).filter(Boolean))]),
    [samples],
  );
  const portLookup = useMemo(() => {
    const map = new Map();
    ports.forEach((p) => {
      map.set(p.id, p);
      if (p.name) map.set(p.name.toLowerCase(), p);
    });
    return map;
  }, [ports]);

  const results = useMemo(() => portWatchApi.estimateFps(samples, selection, ports), [samples, selection, ports]);
  const trustedResults = useMemo(() => results.filter((r) => r.trusted), [results]);
  const untrustedResults = useMemo(() => results.filter((r) => !r.trusted), [results]);

  const heroResult = useMemo(() => {
    if (focusedPort) {
      const match = results.find(
        (r) => r.id === focusedPort.id || r.name.toLowerCase() === focusedPort.name?.toLowerCase(),
      );
      if (match) return { ...match, isFocused: true };
    }
    if (!trustedResults.length) return null;
    return { ...trustedResults[0], isFocused: false };
  }, [results, trustedResults, focusedPort]);

  const handleOpenRepo = (portObj, trustInfo) => {
    if (!portObj?.repo) return;
    if (trustInfo?.trusted) {
      openSafeUrl(portObj.repo, setMessage);
      return;
    }
    setPendingRepo({
      name: portObj.name,
      repo: portObj.repo,
      repoSlug: portObj.repoSlug,
      reasons: trustInfo?.reasons || ['Bu port henüz 50+ tester ve kanıt doğrulamasını geçmedi.'],
    });
  };

  const change = (key, value) => {
    setSelection((current) => {
      const next = { ...current, [key]: value };
      try { window.localStorage.setItem(FPS_SPEC_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const updatedLabel = useMemo(() => {
    if (!meta.at) return '';
    return new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(new Date(meta.at));
  }, [meta.at]);

  const heroPortObj = heroResult ? (portLookup.get(heroResult.id) || portLookup.get(heroResult.name.toLowerCase()) || { name: heroResult.name }) : null;

  return (
    <section className="data-page fps-page">
      <div className="fps-header">
        <div>
          <h1>Bilgisayarında Nasıl Çalışır?</h1>
          <div className="fps-basis-strip">
            <span><b>{samples.length.toLocaleString('tr-TR')}</b> gerçek test raporundan</span>
            <i />
            <span>1440p → 4K upscaled (Frame Gen kapalı)</span>
            {updatedLabel && (
              <>
                <i />
                <span>Son veri: {updatedLabel}</span>
              </>
            )}
          </div>
        </div>
        {focusedPort && (
          <button type="button" className="fps-clear-focus" onClick={() => onClearFocus?.()}>
            En iyi sonuca dön <Icon name="close" size={13} />
          </button>
        )}
      </div>

      <SecurityTicker label="GÜVENLİK UYARISI" items={FPS_TICKER_ITEMS} duration={42} />

      <form className="fps-spec-bar" onSubmit={(e) => e.preventDefault()}>
        <div className="fps-spec-field fps-gpu-field">
          <span className="fps-spec-label">
            Ekran Kartı
            {detectedGpu && selection.gpu === detectedGpu && <em className="fps-detected-tag">Algılandı</em>}
          </span>
          <FpsSpecSelect
            value={selection.gpu}
            onChange={(next) => change('gpu', next)}
            emptyLabel="Kart seç"
            ariaLabel="Ekran kartı"
            groups={Object.entries(gpuGroups).map(([vendor, list]) => ({
              label: vendor,
              options: list.map((gpu) => ({ value: gpu, label: gpu })),
            }))}
          />
        </div>

        <div className="fps-spec-field">
          <span className="fps-spec-label">İşlemci</span>
          <FpsSpecSelect
            value={selection.cpu}
            onChange={(next) => change('cpu', next)}
            emptyLabel="Fark etmez"
            ariaLabel="İşlemci"
            groups={Object.entries(cpuGroups).map(([vendor, list]) => ({
              label: vendor,
              options: list.map((cpu) => ({ value: cpu, label: cpu })),
            }))}
          />
        </div>

        <div className="fps-spec-field fps-ram-field">
          <span className="fps-spec-label">RAM</span>
          <FpsSpecSelect
            value={selection.ram}
            onChange={(next) => change('ram', next)}
            emptyLabel="Fark etmez"
            ariaLabel="RAM"
            groups={[{
              label: '',
              options: ['8', '16', '32', '48', '64'].map((amount) => ({ value: amount, label: `${amount} GB` })),
            }]}
          />
        </div>

        <div className="fps-spec-field">
          <span className="fps-spec-label">Sistem</span>
          <div className="fps-seg">
            <button type="button" className={selection.os === 'Windows' ? 'is-active' : ''} onClick={() => change('os', 'Windows')}>Windows</button>
            <button type="button" className={selection.os === 'Linux' ? 'is-active' : ''} onClick={() => change('os', 'Linux')}>Linux</button>
          </div>
        </div>

        <div className="fps-spec-field">
          <span className="fps-spec-label">Ray Tracing</span>
          <div className="fps-seg">
            <button type="button" className={!selection.rayTracing ? 'is-active' : ''} onClick={() => change('rayTracing', false)}>Kapalı</button>
            <button type="button" className={selection.rayTracing ? 'is-active' : ''} onClick={() => change('rayTracing', true)}>Açık</button>
          </div>
        </div>
      </form>

      <DataState loading={loading} error={error} empty={!trustedResults.length && !untrustedResults.length && !loading && !error}>
        {heroResult && (
          <section className={`fps-hero-card ${!heroResult.trusted ? 'is-unverified-hero' : ''}`}>
            <div className="fps-hero-left">
              <div className="fps-hero-badges">
                <span className="fps-hero-tag">
                  {heroResult.isFocused
                    ? (heroResult.trusted ? 'Seçili port tahmini' : 'Seçili port (Doğrulanmamış)')
                    : 'Sisteminde en yüksek FPS'}
                </span>
                {heroResult.trusted ? (
                  <span className="fps-verified-pill">
                    <Icon name="shield" size={11} /> Doğrulanmış ({heroResult.portTesters} tester)
                  </span>
                ) : (
                  <span className="fps-unverified-pill">
                    <Icon name="alert" size={11} /> Doğrulanmamış · Riskli
                  </span>
                )}
                <span className={`fps-playable-pill ${heroResult.fps >= 30 ? 'is-playable' : 'is-low'}`}>
                  {heroResult.fps >= 30 ? '30+ FPS Akıcı' : '30 FPS Altı'}
                </span>
              </div>
              <div className="fps-hero-title">
                <PortAvatarImg port={heroPortObj} className="fps-hero-avatar" fallbackClassName="fps-hero-avatar pt-avatar-fallback" />
                <div>
                  <h2>{heroResult.name}</h2>
                  <small>{selection.gpu || 'Tüm kartlar'} · {selection.rayTracing ? 'RT Açık' : 'RT Kapalı'} · {selection.os}</small>
                </div>
              </div>
              <div className="fps-hero-chips">
                <span>Tahmini aralık: <b>{heroResult.low}–{heroResult.high} FPS</b></span>
                <span>%1 Düşük: <b>{heroResult.onePercentLow} FPS</b></span>
                <span>Dayanak: <b>{heroResult.exactGpuCount > 0 ? `${heroResult.exactGpuCount} birebir` : `${heroResult.reports} benzer`} test</b></span>
                <span className={`fps-conf-pill is-${heroResult.confidence}`}>
                  <i className="fps-conf-bars"><em /><em /><em /></i>
                  {CONF_LABELS[heroResult.confidence]} güven
                </span>
              </div>
              {!heroResult.trusted && heroResult.trustReasons?.length > 0 && (
                <div className="fps-hero-warning">
                  <Icon name="alert" size={14} />
                  <span>{heroResult.trustReasons.join(' · ')}</span>
                </div>
              )}
            </div>

            <div className="fps-hero-right">
              <div className="fps-hero-number">
                <strong>{heroResult.fps}</strong>
                <span>FPS</span>
              </div>
              <div className="fps-hero-actions">
                {heroPortObj?.repo && (
                  <button
                    type="button"
                    className="fps-hero-btn"
                    onClick={() => handleOpenRepo(heroPortObj, { trusted: heroResult.trusted, reasons: heroResult.trustReasons })}
                  >
                    <Icon name="github" size={13} /> GitHub
                  </button>
                )}
                <button type="button" className="fps-hero-btn is-primary" onClick={() => onNavigate?.('Port Takibi')}>
                  Port Takibi <Icon name="arrow" size={13} />
                </button>
              </div>
            </div>
          </section>
        )}

        {trustedResults.length > 0 ? (
          <div className="fps-table-card">
            <div className="fps-axis-header">
              <span>Port & Güven</span>
              <div className="fps-axis-scale">
                <span>0 FPS</span>
                <span className="is-30">30 FPS hedef</span>
                <span>60+ FPS</span>
              </div>
              <span className="fps-axis-right">Tahmin</span>
            </div>

            <div className="fps-rows">
              {trustedResults.map((result) => {
                const portObj = portLookup.get(result.id) || portLookup.get(result.name.toLowerCase()) || { name: result.name };
                const isOpen = expandedId === result.id;
                const bandStart = clampFpsPos(result.low);
                const bandEnd = clampFpsPos(result.high);
                const midPos = clampFpsPos(result.fps);
                const target30Pos = clampFpsPos(30);

                return (
                  <div className={`fps-row ${isOpen ? 'is-open' : ''} ${heroResult?.id === result.id ? 'is-hero-match' : ''}`} key={result.id}>
                    <button
                      type="button"
                      className="fps-row-summary"
                      onClick={() => setExpandedId((current) => (current === result.id ? null : result.id))}
                      aria-expanded={isOpen}
                    >
                      <div className="fps-row-name">
                        <PortAvatarImg port={portObj} className="fps-row-avatar" fallbackClassName="fps-row-avatar pt-avatar-fallback" />
                        <div>
                          <b>{result.name}</b>
                          <div className="fps-row-chips">
                            <span>%1 düşük {result.onePercentLow}</span>
                            <span>{result.reports} rapor</span>
                            <span>{result.portTesters} tester</span>
                            <span className={`fps-conf-pill is-${result.confidence}`}>
                              <i className="fps-conf-bars"><em /><em /><em /></i>
                              {CONF_LABELS[result.confidence]}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="fps-track" aria-hidden="true">
                        <span className="fps-track-30" style={{ left: `${target30Pos}%` }} />
                        <span className="fps-track-base" />
                        <span
                          className="fps-track-band"
                          style={{ left: `${bandStart}%`, width: `${Math.max(2, bandEnd - bandStart)}%` }}
                        />
                        <span className={`fps-track-dot ${result.fps >= 30 ? 'is-good' : 'is-low'}`} style={{ left: `${midPos}%` }} />
                      </div>

                      <div className="fps-row-value">
                        <strong>{result.fps}<span>FPS</span></strong>
                        <small>{result.low}–{result.high}</small>
                      </div>

                      <Icon name="chevron" size={16} />
                    </button>

                    {isOpen && (
                      <div className="fps-row-body">
                        <FpsScatterPlot result={result} />
                        <div className="fps-detail-tiles">
                          <div><small>Tahmini Medyan</small><b>{result.fpsExact} FPS</b></div>
                          <div><small>Tahmini Aralık</small><b>{result.low}–{result.high} FPS</b></div>
                          <div><small>%1 Düşük</small><b>{result.onePercentLow} FPS</b></div>
                          <div><small>Birebir / Kanıtlı</small><b>{result.exactGpuCount} / {result.proofCount}</b></div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : untrustedResults.length > 0 ? (
          <div className="data-state">
            <span className="state-mark"><Icon name="shield" size={22} /></span>
            <h3>Doğrulanmış port sonucu bulunamadı</h3>
            <p>Seçili donanım ve Ray Tracing modu için 50+ tester ve kanıt şartını sağlayan bir port henüz yok.</p>
          </div>
        ) : null}

        {untrustedResults.length > 0 && (
          <div className="fps-security-bar">
            <div className="fps-security-copy">
              <Icon name="shield" size={16} />
              <span>
                <b>Güvenlik filtresi aktif:</b> Yeni açılmış, 50 testerın altında kalan veya kanıtsız <b>{untrustedResults.length}</b> port sahte FPS/zararlı repo riskine karşı ana öneriden gizlendi.
              </span>
            </div>
            <button type="button" className="fps-security-toggle" onClick={() => setShowUnverified((v) => !v)}>
              {showUnverified ? 'Riskli portları gizle' : `Yine de incele (${untrustedResults.length})`}
            </button>
          </div>
        )}

        {showUnverified && untrustedResults.length > 0 && (
          <div className="fps-table-card is-unverified-table">
            <div className="fps-unverified-banner">
              <Icon name="alert" size={15} />
              <span><b>Doğrulanmamış / Düşük Tester Portları:</b> Bu portlar en az 50 tester, 24 saat yaş ve kanıtlı rapor şartını karşılamaz. Önerilmez.</span>
            </div>
            <div className="fps-rows">
              {untrustedResults.map((result) => {
                const portObj = portLookup.get(result.id) || portLookup.get(result.name.toLowerCase()) || { name: result.name };
                const isOpen = expandedId === result.id;
                const bandStart = clampFpsPos(result.low);
                const bandEnd = clampFpsPos(result.high);
                const midPos = clampFpsPos(result.fps);
                const target30Pos = clampFpsPos(30);

                return (
                  <div className={`fps-row is-unverified-row ${isOpen ? 'is-open' : ''}`} key={result.id}>
                    <button
                      type="button"
                      className="fps-row-summary"
                      onClick={() => setExpandedId((current) => (current === result.id ? null : result.id))}
                      aria-expanded={isOpen}
                    >
                      <div className="fps-row-name">
                        <PortAvatarImg port={portObj} className="fps-row-avatar" fallbackClassName="fps-row-avatar pt-avatar-fallback" />
                        <div>
                          <b>{result.name}</b>
                          <div className="fps-row-chips">
                            <span className="fps-unverified-tag">Doğrulanmamış</span>
                            <span>{result.portTesters} tester</span>
                            <span>{result.reports} rapor</span>
                            <span className={`fps-conf-pill is-${result.confidence}`}>
                              <i className="fps-conf-bars"><em /><em /><em /></i>
                              {CONF_LABELS[result.confidence]}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="fps-track" aria-hidden="true">
                        <span className="fps-track-30" style={{ left: `${target30Pos}%` }} />
                        <span className="fps-track-base" />
                        <span
                          className="fps-track-band"
                          style={{ left: `${bandStart}%`, width: `${Math.max(2, bandEnd - bandStart)}%` }}
                        />
                        <span className="fps-track-dot is-low" style={{ left: `${midPos}%` }} />
                      </div>

                      <div className="fps-row-value">
                        <strong>{result.fps}<span>FPS</span></strong>
                        <small>{result.low}–{result.high}</small>
                      </div>

                      <Icon name="chevron" size={16} />
                    </button>

                    {isOpen && (
                      <div className="fps-row-body">
                        <div className="fps-unverified-reasons">
                          <Icon name="alert" size={14} />
                          <span>{result.trustReasons.join(' · ')}</span>
                          {portObj?.repo && (
                            <button
                              type="button"
                              className="fps-hero-btn"
                              onClick={() => handleOpenRepo(portObj, { trusted: false, reasons: result.trustReasons })}
                            >
                              <Icon name="github" size={13} /> GitHub
                            </button>
                          )}
                        </div>
                        <FpsScatterPlot result={result} />
                        <div className="fps-detail-tiles">
                          <div><small>Tahmini Medyan</small><b>{result.fpsExact} FPS</b></div>
                          <div><small>Tahmini Aralık</small><b>{result.low}–{result.high} FPS</b></div>
                          <div><small>%1 Düşük</small><b>{result.onePercentLow} FPS</b></div>
                          <div><small>Birebir / Kanıtlı</small><b>{result.exactGpuCount} / {result.proofCount}</b></div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <details className="fps-how-card">
          <summary>Tahmin nasıl hesaplanır ve güvenlik nasıl sağlanır?</summary>
          <ol>
            <li><b>50+ Tester ve Kanıt Şartı:</b> Ana öneride yalnızca aktif testte olan, en az 50 farklı testera, yeterli kanıtlı rapora ve en az 24 saat geçmişe sahip portlar gösterilir.</li>
            <li><b>Kanıt Ağırlıklandırma:</b> Ekran görüntüsü/video/log kanıtı içeren raporlar, kanıtsız raporlardan daha yüksek ağırlık alır; yalnızca kanıtsız raporlara sahip portların güven seviyesi "Düşük" ile sınırlandırılır.</li>
            <li><b>Benzer donanım ağırlığı:</b> Seçtiğin ekran kartına birebir uyan testler en yüksek ağırlığı alır; ardından aynı marka GPU, işlemci, RAM ve işletim sistemi benzerliği hesaba katılır.</li>
            <li><b>Ray Tracing ve Aralık:</b> RT Açık ve RT Kapalı verileri ayrı değerlendirilir; kaynak yalnızca tek bir RT modu yayınladıysa (ör. RT Kapalı verisi yoksa) mevcut raporlar her iki seçimde de kullanılır. Çubuk %10–%90 aralığını, orta nokta ağırlıklı medyan FPS değerini gösterir.</li>
          </ol>
        </details>
      </DataState>

      {message && <div className="inline-message"><StatusDot color="orange" /> {message}</div>}
      <UnverifiedRepoModal
        target={pendingRepo}
        onCancel={() => setPendingRepo(null)}
        onConfirm={() => {
          const url = pendingRepo?.repo;
          setPendingRepo(null);
          if (url) openSafeUrl(url, setMessage);
        }}
      />
    </section>
  );
}

export function InstalledModsPage() {
  const [message, setMessage] = useState('');
  const install = async () => { try { await launchInstaller(); setMessage('xMenu.cmd ayrı pencerede başlatıldı.'); } catch (reason) { setMessage(reason.message); } };
  return <section className="data-page"><PageHeader eyebrow="Yerel mod yönetimi" title="Yüklü Modlar" description="Bilgisayarındaki kurulumları yönet. Yerel kurulum listesi bağlanana kadar xMenu.cmd aracını kullanabilirsin." action="Kurulum aracını aç" onAction={install} /><div className="empty-local panel-glow"><span className="state-mark"><Icon name="toolbox" size={24} /></span><h3>Yerel mod listesi hazır değil</h3><p>Kurulum verisi henüz dosya sistemi taramasına bağlanmadı. Mevcut kurulum akışını değiştirmeden aracı ayrı Windows penceresinde açabilirsin.</p>{message && <span className="inline-message"><StatusDot /> {message}</span>}</div></section>;
}

function CreatorPatchRow({ patch, busy, openMenu, showDetails, onMenu, onApply, onRevert, onDetails }) {
  const removable = (patch.kind === 'files' || patch.kind === 'file-edit') && patch.installed;
  return (
    <article className={`creator-row panel-glow${patch.installed ? ' is-installed' : ''}${busy ? ' is-busy' : ''}${openMenu ? ' is-open' : ''}`}>
      <div className="creator-row-main">
        <span className="creator-row-title">
          <i className="creator-dot" aria-hidden="true" />
          <b>{patch.title}</b>
        </span>
        <p>{patch.summary || 'Bu yama için açıklama eklenmedi.'}</p>
        <div className="creator-row-tags">
          <span>{patch.category}</span>
          <span>{patch.stepCount} adım</span>
          {patch.requiresFolder && <span className="is-folder">klasör seçer</span>}
          {patch.kind === 'file-edit' && patch.targetFile && <span>{patch.targetFile}</span>}
          {patch.kind === 'files' && patch.installed && patch.fileCount > 0 && <span className="is-on">{patch.fileCount} dosya</span>}
          {patch.closeGame && <span className="is-warn">oyunu kapatır</span>}
        </div>
        {showDetails && (
          <div className="creator-row-detail">
            {patch.details || 'Ek ayrıntı yok. Yama uygulanırken adımlar tek tek çalıştırılır ve sonuç yukarıdaki bildirimde gösterilir.'}
            {patch.requiresFolder && <small>Klasör seçimi: {patch.folderHint}</small>}
            {patch.installed && patch.targetDir && <small>Kurulu klasör: {patch.targetDir}</small>}
            {patch.author && <small>Hazırlayan: {patch.author}</small>}
          </div>
        )}
      </div>
      <span className={`creator-state${patch.installed ? ' is-on' : ''}`}>{patch.installed ? 'Yüklü' : 'Yüklü değil'}</span>
      {removable && !busy ? (
        <button type="button" className="creator-install is-remove" onClick={onRevert}>
          <Icon name="close" size={14} /> Kaldır
        </button>
      ) : (
        <button type="button" className="creator-install" disabled={busy} onClick={onApply}>
          <Icon name={busy ? 'refresh' : patch.installed ? 'refresh' : 'download'} size={14} />
          {busy ? (patch.kind === 'files' || patch.kind === 'file-edit' ? 'Kuruluyor' : 'Uygulanıyor') : patch.installed ? 'Yeniden uygula' : 'Yükle'}
        </button>
      )}
      <button type="button" className="creator-more" aria-label="Diğer işlemler" onClick={onMenu}>···</button>
      {openMenu && (
        <div className="creator-menu" role="menu">
          <button type="button" role="menuitem" onClick={onDetails}>{showDetails ? 'Ayrıntıyı gizle' : 'Ayrıntılar'}</button>
          {patch.installed && <button type="button" role="menuitem" className="is-danger" onClick={onRevert}>Kaldır</button>}
        </div>
      )}
    </article>
  );
}

function CreatorHelp() {
  return (
    <div className="creator-help panel-glow">
      <div className="creator-help-head">
        <span><Icon name="help" size={15} /> Hatalar ve çözümleri</span>
        <small>VRAM bazlı hata çözümleri</small>
      </div>
      <div className="creator-help-body"><Markdown text={hatalarMarkdown} /></div>
    </div>
  );
}

export function HatalarPage() {
  return (
    <section className="data-page creator-page">
      <PageHeader eyebrow="Sorun giderme" title="Hatalar" description="Larp'ta karşılaşılan hatalar, kodları ve VRAM grubuna göre çözümleri." />
      <SecurityTicker label="UYARI" items={HATALAR_TICKER_ITEMS} duration={46} />
      <CreatorHelp />
    </section>
  );
}

export function CreatorModePage() {
  const [patches, setPatches] = useState([]);
  const [meta, setMeta] = useState({ source: '', updated: null, warning: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [menuId, setMenuId] = useState('');
  const [detailsId, setDetailsId] = useState('');
  const [notice, setNotice] = useState(null);

  const load = async (force = false) => {
    try {
      const data = await getCreatorPatches({ force });
      setPatches(data.patches || []);
      setMeta({ source: data.source || '', updated: data.updated || null, warning: data.warning || '' });
      setError('');
    } catch (reason) {
      setError(reason.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(true); }, []);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 12000);
    return () => clearTimeout(timer);
  }, [notice]);

  const applyPatch = async (patch) => {
    setMenuId('');
    setNotice(null);
    let targetDir = '';
    if (patch.requiresFolder) {
      try {
        targetDir = await pickCreatorFolder({ title: patch.folderHint || 'Kurulum klasörünü seç', defaultPath: patch.defaultFolder || '' });
      } catch (reason) {
        setNotice({ tone: 'error', title: 'Klasör seçilemedi', text: reason.message });
        return;
      }
      if (!targetDir) {
        setNotice({ tone: 'warn', title: 'Kurulum iptal edildi', text: 'Klasör seçilmediği için hiçbir dosya değiştirilmedi.' });
        return;
      }
    }
    setBusyId(patch.id);
    try {
      const result = await applyCreatorPatch(patch.id, { targetDir });
      const bits = [];
      if (result.killed?.length) bits.push(`${result.killed.length} uygulama kapatıldı (${result.killed.join(', ')})`);
      if (result.applied?.length) bits.push(`uygulandı: ${result.applied.join(', ')}`);
      if (result.skipped?.length) bits.push(`yönetici izni gerektiği için atlandı: ${result.skipped.join(', ')}`);
      if (result.failed?.length) bits.push(`başarısız: ${result.failed.join(', ')}`);
      setNotice({
        tone: result.failed?.length ? 'warn' : 'ok',
        title: result.failed?.length ? 'Yama kısmen uygulandı' : 'Yama uygulandı',
        text: bits.join(' · ') || 'Çalıştırılacak adım bulunamadı.',
      });
      await load(false);
    } catch (reason) {
      setNotice({ tone: 'error', title: 'Yama uygulanamadı', text: reason.message });
    } finally {
      setBusyId('');
    }
  };

  const revertPatch = async (patch) => {
    setBusyId(patch.id);
    setMenuId('');
    try {
      const result = await revertCreatorPatch(patch.id);
      const parts = [];
      if (result.removed?.length) parts.push(`geri alındı: ${result.removed.join(', ')}`);
      if (result.skipped?.length) parts.push(`zaten yoktu: ${result.skipped.join(', ')}`);
      if (result.failed?.length) parts.push(`başarısız: ${result.failed.join(', ')}`);
      setNotice({
        tone: result.failed?.length ? 'warn' : 'ok',
        title: result.failed?.length ? 'Kaldırma kısmen tamamlandı' : 'Yama kaldırıldı',
        text: parts.join(' · ') || 'Değişiklik yok.',
      });
      await load(false);
    } catch (reason) {
      setNotice({ tone: 'error', title: 'Yama kaldırılamadı', text: reason.message });
    } finally {
      setBusyId('');
    }
  };

  const installedCount = patches.filter((patch) => patch.installed).length;

  return (
    <section className="data-page creator-page">
      <PageHeader
        eyebrow="Yerel performans yamaları"
        title="xMod Özel"
        description="Portların doku akışı, shader önbelleği ve takılma sorunları için hazırlanmış yamalar. Liste GitHub'dan çekilir, yama tek tıkla uygulanır."
        action="Listeyi yenile"
        onAction={() => load(true)}
      />

      {notice && (
        <div className={`creator-banner is-${notice.tone}`} role="status">
          <span className="creator-banner-icon"><Icon name={notice.tone === 'ok' ? 'check' : 'alert'} size={16} /></span>
          <div className="creator-banner-text">
            <b>{notice.title}</b>
            <p>{notice.text}</p>
          </div>
          <button type="button" className="creator-banner-close" aria-label="Kapat" onClick={() => setNotice(null)}><Icon name="close" size={14} /></button>
        </div>
      )}

      <SecurityTicker label="BİLGİLENDİRME" items={CREATOR_TICKER_ITEMS} duration={34} />

      <div className="creator-meta">
        <span><StatusDot color={error ? 'orange' : 'green'} /> {installedCount} / {patches.length} yama yüklü</span>
        <span>{meta.source === 'github' ? "GitHub'dan alındı" : meta.source === 'cache' ? 'Önbellekteki liste' : 'Liste'}{meta.updated ? ` · ${meta.updated}` : ''}</span>
      </div>
      {meta.warning && <div className="inline-message"><StatusDot color="orange" /> {meta.warning}</div>}

      <DataState loading={loading} error={error} empty={false}>
        <div className="creator-list">
          {patches.map((patch) => (
            <CreatorPatchRow
              key={patch.id}
              patch={patch}
              busy={busyId === patch.id}
              openMenu={menuId === patch.id}
              showDetails={detailsId === patch.id}
              onMenu={() => setMenuId((current) => (current === patch.id ? '' : patch.id))}
              onDetails={() => setDetailsId((current) => (current === patch.id ? '' : patch.id))}
              onApply={() => applyPatch(patch)}
              onRevert={() => revertPatch(patch)}
            />
          ))}
        </div>
      </DataState>
      {!loading && !error && !patches.length && (
        <div className="creator-empty panel-glow">
          <span className="state-mark"><Icon name="bolt" size={22} /></span>
          <h3>Yama listesi boş</h3>
          <p>GitHub'daki manifest henüz yayınlanmadı veya internet bağlantısı yok. "Listeyi yenile" ile tekrar deneyebilirsin.</p>
        </div>
      )}
    </section>
  );
}

const FILE_PHASE_LABELS = {
  starting: 'Hazırlanıyor',
  downloading: 'İndiriliyor',
  'choosing-folder': 'Klasör seçimi',
  extracting: 'Arşiv çıkarılıyor',
  done: 'Tamamlandı',
};

function formatFileSize(bytes) {
  const value = Number(bytes) || 0;
  if (!value) return '';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function FileRow({ file, busy, locked, progress, onInstall }) {
  return (
    <div className={`file-row ${busy ? 'is-busy' : ''}`}>
      <span className="file-row-icon"><Icon name="download" size={18} /></span>
      <div className="file-row-main">
        <div className="file-row-title">
          <b>{file.title}</b>
          {file.version && <span className="file-version">v{file.version}</span>}
        </div>
        {file.description && <p>{file.description}</p>}
        <div className="creator-row-tags file-row-tags">
          {file.category && <span>{file.category}</span>}
          {file.fileName && <span>{file.fileName}</span>}
          {!!file.size && <span>{formatFileSize(file.size)}</span>}
        </div>
        {busy && progress && (
          <div className="file-progress">
            <div className="file-progress-head">
              <span><span className="loading-ring" /> {FILE_PHASE_LABELS[progress.phase] || 'İndiriliyor'}</span>
              <small>{progress.message || ''}{progress.percent != null ? ` · %${progress.percent}` : ''}</small>
            </div>
            <div className={`file-progress-track ${progress.percent == null ? 'is-indeterminate' : ''}`}>
              <i style={{ width: `${progress.percent == null ? 40 : Math.max(0, Math.min(100, progress.percent))}%` }} />
            </div>
          </div>
        )}
      </div>
      <button type="button" className="creator-install file-install" disabled={locked} onClick={() => onInstall(file)}>
        {busy ? <><span className="loading-ring" /> İndiriliyor</> : <><Icon name="download" size={14} /> İndir</>}
      </button>
    </div>
  );
}

export function FilesPage() {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState('');
  const [progress, setProgress] = useState(null);
  const [notice, setNotice] = useState(null);
  const [qbitCopied, setQbitCopied] = useState(false);
  const activeIdRef = useRef('');
  const qbitInputRef = useRef(null);

  useEffect(() => {
    if (!qbitCopied) return undefined;
    const timer = setTimeout(() => setQbitCopied(false), 2400);
    return () => clearTimeout(timer);
  }, [qbitCopied]);

  const copyQbitAddress = async () => {
    try {
      if (await copyText(QBIT_MAGNET_URI)) {
        setQbitCopied(true);
        return;
      }
    } catch {
      /* fall back to selection copy */
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(QBIT_MAGNET_URI);
        setQbitCopied(true);
        return;
      }
    } catch {
      /* fall back to selection copy */
    }
    try {
      const input = qbitInputRef.current;
      input?.focus();
      input?.select();
      input?.setSelectionRange(0, QBIT_MAGNET_URI.length);
      const ok = document.execCommand('copy');
      setQbitCopied(ok);
      if (!ok) setNotice({ tone: 'error', title: 'Adres kopyalanamadı', text: 'Adresi seçip Ctrl+C ile kopyalayabilirsin.' });
    } catch {
      setNotice({ tone: 'error', title: 'Adres kopyalanamadı', text: 'Adresi seçip Ctrl+C ile kopyalayabilirsin.' });
    }
  };

  const load = async (force = false) => {
    try {
      const data = await getFiles({ force });
      setFiles(data.files || []);
      setError('');
    } catch (reason) {
      setError(reason.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(true); }, []);

  useEffect(() => onFilesProgress((payload) => {
    if (!payload?.id || payload.id !== activeIdRef.current) return;
    setProgress((current) => ({ ...(current || {}), ...payload }));
  }), []);

  useEffect(() => {
    if (!notice || notice.tone === 'error') return undefined;
    const timer = setTimeout(() => setNotice(null), 12000);
    return () => clearTimeout(timer);
  }, [notice]);

  const install = async (file) => {
    if (activeIdRef.current) return;
    activeIdRef.current = file.id;
    setActiveId(file.id);
    setProgress({ phase: 'starting', percent: 0, message: 'Google Drive bağlantısı hazırlanıyor...' });
    try {
      const result = await installFile(file.id);
      if (result?.cancelled) {
        setNotice({ tone: 'warn', title: 'İşlem iptal edildi', text: 'Oyun klasörü seçilmediği için arşiv çıkarılmadı.' });
      } else {
        const names = Array.isArray(result?.names) ? result.names : [];
        const extracted = Number(result?.extracted) || names.length;
        setNotice({
          tone: 'ok',
          title: extracted ? `${extracted} dosya çıkarıldı` : 'Dosyalar çıkarıldı',
          text: `${names.length ? names.join(', ') : file.fileName} → ${result?.targetDir || 'seçilen klasör'}`,
        });
      }
    } catch (reason) {
      setNotice({ tone: 'error', title: 'Dosya indirilemedi veya çıkarılamadı', text: reason.message });
    } finally {
      activeIdRef.current = '';
      setActiveId('');
      setProgress(null);
    }
  };

  return (
    <section className="data-page creator-page files-page">
      <PageHeader
        eyebrow="İndirilebilir dosyalar"
        title="Dosyalar"
        description="Listedeki dosyalar Google Drive üzerinden doğrudan uygulama içinde indirilir. İndirme başladıktan sonra oyun klasörünü seçmen istenir; arşivdeki dosyalar seçtiğin klasöre çıkarılır."
        action="Listeyi yenile"
        onAction={() => load(true)}
      />

      {notice && (
        <div className={`creator-banner is-${notice.tone}`} role="status">
          <span className="creator-banner-icon"><Icon name={notice.tone === 'ok' ? 'check' : 'alert'} size={16} /></span>
          <div className="creator-banner-text">
            <b>{notice.title}</b>
            <p>{notice.text}</p>
          </div>
          <button type="button" className="creator-banner-close" aria-label="Kapat" onClick={() => setNotice(null)}><Icon name="close" size={14} /></button>
        </div>
      )}

      <SecurityTicker label="BİLGİLENDİRME" items={FILES_TICKER_ITEMS} duration={32} />

      <div className="qbit-card">
        <span className="qbit-card-icon"><Icon name="download" size={18} /></span>
        <div className="qbit-card-main">
          <b>qBittorrent Adresi</b>
          <p>Oyunu indirmek için bu adresi kopyalayıp qBittorrent içine ekle.</p>
          <input
            ref={qbitInputRef}
            className="qbit-input"
            type="text"
            readOnly
            value={QBIT_MAGNET_URI}
            aria-label="qBittorrent adresi"
            onFocus={(event) => event.target.select()}
            onClick={(event) => event.target.select()}
          />
        </div>
        <button type="button" className={`qbit-copy ${qbitCopied ? 'is-copied' : ''}`} onClick={copyQbitAddress}>
          <Icon name={qbitCopied ? 'check' : 'copy'} size={15} /> {qbitCopied ? 'Kopyalandı' : 'Kopyala'}
        </button>
      </div>

      <DataState loading={loading} error={error} empty={false}>
        <div className="creator-list">
          {files.map((file) => (
            <FileRow
              key={file.id}
              file={file}
              busy={activeId === file.id}
              locked={Boolean(activeId)}
              progress={activeId === file.id ? progress : null}
              onInstall={install}
            />
          ))}
        </div>
      </DataState>
      {!loading && !error && !files.length && (
        <div className="creator-empty panel-glow">
          <span className="state-mark"><Icon name="download" size={22} /></span>
          <h3>Dosya listesi boş</h3>
          <p>GitHub'daki dosya listesi henüz yayınlanmadı veya internet bağlantısı yok. "Listeyi yenile" ile tekrar deneyebilirsin.</p>
        </div>
      )}
    </section>
  );
}


