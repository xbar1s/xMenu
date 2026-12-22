// Yerel, API'siz İngilizce → Türkçe mod metni çevirisi.
// Çalışma zamanında hiçbir çeviri servisine istek atılmaz; katalog metinlerinin
// Türkçe karşılıkları uygulamaya gömülü sözlükten (modTranslations.json) okunur.
import MOD_TRANSLATIONS from '../data/modTranslations.json';

const CATEGORY_LABELS = {
  'Tümü': 'Tümü',
  'tümü': 'Tümü',
  'Mod Menüsü': 'Mod Menüsü',
  'mod menüsü': 'Mod Menüsü',
  menus: 'Mod Menüsü',
  menu: 'Mod Menüsü',
  'Script Hook': 'Script Hook',
  'script hook': 'Script Hook',
  hooks: 'Script Hook',
  hook: 'Script Hook',
  scripts: 'Script Hook',
  script: 'Script Hook',
  'Başlatıcılar': 'Başlatıcılar',
  'başlatıcılar': 'Başlatıcılar',
  launchers: 'Başlatıcılar',
  launcher: 'Başlatıcılar',
  'Grafikler': 'Grafikler',
  graphics: 'Grafikler',
  graphic: 'Grafikler',
  'Düzeltmeler': 'Düzeltmeler',
  fixes: 'Düzeltmeler',
  fix: 'Düzeltmeler',
  'Çok Oyunculu': 'Çok Oyunculu',
  multiplayer: 'Çok Oyunculu',
  mp: 'Çok Oyunculu',
  'Ses': 'Ses',
  ses: 'Ses',
  sounds: 'Ses',
  sound: 'Ses',
  audio: 'Ses',
  music: 'Ses',
  'Kayıtlar': 'Kayıtlar',
  kayıtlar: 'Kayıtlar',
  saves: 'Kayıtlar',
  save: 'Kayıtlar',
  'Araçlar': 'Araçlar',
  araçlar: 'Araçlar',
  vehicles: 'Araçlar',
  vehicle: 'Araçlar',
  tools: 'Araçlar',
  tool: 'Araçlar',
  'Eğlence': 'Eğlence',
  fun: 'Eğlence',
  'Diğer': 'Diğer',
  diğer: 'Diğer',
  other: 'Diğer',
  others: 'Diğer',
  misc: 'Diğer',
  miscellaneous: 'Diğer',
};

export const CATALOG_CATEGORY_KEYS = [
  'all',
  'modmenu',
  'scripthook',
  'launchers',
  'graphics',
  'fixes',
  'multiplayer',
  'audio',
  'saves',
  'tools',
  'fun',
  'weapons',
  'player',
  'maps',
  'other',
];

const CATALOG_CATEGORY_LABELS = {
  tr: {
    all: 'Tümü',
    modmenu: 'Mod Menüsü',
    scripthook: 'Script Hook',
    launchers: 'Başlatıcılar',
    graphics: 'Grafikler',
    fixes: 'Düzeltmeler',
    multiplayer: 'Çok Oyunculu',
    audio: 'Ses',
    saves: 'Kayıtlar',
    tools: 'Araçlar',
    fun: 'Eğlence',
    weapons: 'Silahlar',
    player: 'Oyuncu',
    maps: 'Haritalar',
    other: 'Diğer',
  },
  en: {
    all: 'All',
    modmenu: 'Mod Menu',
    scripthook: 'Script Hook',
    launchers: 'Launchers',
    graphics: 'Graphics',
    fixes: 'Fixes',
    multiplayer: 'Multiplayer',
    audio: 'Audio',
    saves: 'Saves',
    tools: 'Tools',
    fun: 'Fun',
    weapons: 'Weapons',
    player: 'Player',
    maps: 'Maps',
    other: 'Other',
  },
};

const CATEGORY_KEY_ALIASES = {
  all: 'all', tümü: 'all', tumu: 'all',
  modmenu: 'modmenu', 'mod menüsü': 'modmenu', 'mod menu': 'modmenu',
  menus: 'modmenu', menu: 'modmenu',
  scripthook: 'scripthook', 'script hook': 'scripthook', hooks: 'scripthook', hook: 'scripthook',
  scripts: 'scripthook', script: 'scripthook', 'script-hook': 'scripthook',
  launchers: 'launchers', launcher: 'launchers', 'başlatıcılar': 'launchers', baslaticilar: 'launchers',
  graphics: 'graphics', graphic: 'graphics', grafikler: 'graphics', graphismes: 'graphics', graphiques: 'graphics',
  fixes: 'fixes', fix: 'fixes', 'düzeltmeler': 'fixes', duzeltmeler: 'fixes',
  'compatibilite-configuration': 'fixes', 'compatibilite': 'fixes',
  multiplayer: 'multiplayer', mp: 'multiplayer', 'çok oyunculu': 'multiplayer', 'cok oyunculu': 'multiplayer',
  audio: 'audio', ses: 'audio', sounds: 'audio', sound: 'audio', music: 'audio', son: 'audio', 'sons-divers': 'audio',
  saves: 'saves', save: 'saves', 'kayıtlar': 'saves', kayitlar: 'saves',
  tools: 'tools', tool: 'tools', 'araçlar': 'tools', araclar: 'tools', outils: 'tools',
  'gestionnaire-de-mods': 'tools', 'editeur-de-config': 'tools', 'editeur-de-maps': 'tools',
  'editeur-darchives-fichiers-du-jeu': 'tools',
  fun: 'fun', 'eğlence': 'fun', eglence: 'fun',
  vehicles: 'fun', vehicle: 'fun', 'véhicules': 'fun', vehicules: 'fun', animations: 'fun',
  'telephone': 'fun', 'missions': 'fun', 'gameplay': 'fun', 'pnj-ia': 'fun', 'police-urgence': 'fun',
  weapons: 'weapons', weapon: 'weapons', 'silahlar': 'weapons', armes: 'weapons',
  player: 'player', 'oyuncu': 'player', joueur: 'player',
  maps: 'maps', map: 'maps', 'haritalar': 'maps', 'monde-environnement': 'maps',
  other: 'other', others: 'other', misc: 'other', miscellaneous: 'other', 'diğer': 'other', diger: 'other',
  divers: 'other', traductions: 'other',
};

export function categoryKeyFromRaw(value) {
  const raw = String(value || '').trim().toLocaleLowerCase('tr');
  if (!raw) return 'other';
  if (Object.prototype.hasOwnProperty.call(CATEGORY_KEY_ALIASES, raw)) return CATEGORY_KEY_ALIASES[raw];
  for (const [alias, key] of Object.entries(CATEGORY_KEY_ALIASES)) {
    if (raw.includes(alias) && alias.length > 2) return key;
  }
  return 'other';
}

export function categoryLabel(key, lang = 'tr') {
  const table = CATALOG_CATEGORY_LABELS[lang === 'en' ? 'en' : 'tr'];
  const normalized = Object.prototype.hasOwnProperty.call(CATEGORY_KEY_ALIASES, String(key || '').toLocaleLowerCase('tr'))
    ? CATEGORY_KEY_ALIASES[String(key || '').toLocaleLowerCase('tr')]
    : String(key || 'other');
  return table[normalized] || table.other;
}

export function localizeCategory(value) {
  const raw = String(value || '').trim();
  if (!raw) return 'Diğer';
  return CATEGORY_LABELS[raw] || CATEGORY_LABELS[raw.toLowerCase()] || raw;
}

function normalize(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

function lookup(text) {
  const key = normalize(text);
  if (!key) return '';
  if (!Object.prototype.hasOwnProperty.call(MOD_TRANSLATIONS, key)) return '';
  const value = MOD_TRANSLATIONS[key];
  return typeof value === 'string' ? value : '';
}

// Gömülü sözlükte bulunmayan yeni mod adları için küçük, güvenli başlık çevirisi.
const TITLE_WORDS = {
  new: 'yeni', add: 'ekle', addon: 'eklenti', 'add-on': 'eklenti', pack: 'paketi', weapon: 'silah', weapons: 'silahlar',
  car: 'araba', cars: 'arabalar', vehicle: 'araç', vehicles: 'araçlar', mobile: 'mobil',
  mechanic: 'tamirci', speedometer: 'hız göstergesi', analog: 'analog', digital: 'dijital', hud: 'HUD',
  menu: 'menü', mod: 'mod', mods: 'modları', trainer: 'eğitmen', script: 'betik', hook: 'kanca',
  loader: 'yükleyici', launcher: 'başlatıcı', manager: 'yöneticisi', tool: 'aracı', tools: 'araçları',
  editor: 'düzenleyici', fix: 'düzeltme', fixes: 'düzeltmeler', patch: 'yama', graphic: 'grafik', graphics: 'grafikler',
  sound: 'ses', audio: 'ses', radio: 'radyo', music: 'müzik', map: 'harita', mission: 'görev', missions: 'görevler',
  save: 'kayıt', saves: 'kayıtları', phone: 'telefon', combat: 'savaş', realistic: 'gerçekçi',
  manual: 'manuel', automatic: 'otomatik', transmission: 'şanzıman', handling: 'kullanım', camera: 'kamera',
  weather: 'hava durumu', time: 'zaman', speed: 'hız', garage: 'garaj', shop: 'dükkan', store: 'mağaza',
  bank: 'banka', money: 'para', heist: 'soygun', heists: 'soygunlar', police: 'polis', wanted: 'aranma',
  online: 'çevrimiçi', multiplayer: 'çok oyunculu', single: 'tek', player: 'oyuncu', character: 'karakter',
  outfit: 'kıyafet', clothes: 'kıyafetler', tattoo: 'dövme', hair: 'saç', fitness: 'form', gym: 'spor salonu',
  night: 'gece', day: 'gündüz', sunset: 'gün batımı', vice: 'Vice', city: 'şehir', leonida: 'Leonida',
  for: 'için', and: 've', the: '', a: '', an: '', of: '', in: '', on: '', with: 'ile', to: '',
  better: 'daha iyi', improved: 'geliştirilmiş', advanced: 'gelişmiş', simple: 'basit', custom: 'özel',
  ultimate: 'nihai', pro: 'pro', plus: 'artı', remastered: 'yeniden düzenlenmiş', enhanced: 'güçlendirilmiş',
};

function translateTitleWords(name) {
  const raw = String(name || '').trim();
  if (!raw) return raw;
  const tokens = raw.split(/(\s+|[—–\-:(),/])/);
  const wordTokens = tokens.filter((token) => /^[A-Za-z][A-Za-z'-]*$/.test(token));
  if (!wordTokens.length || wordTokens.length > 8) return raw;
  let known = 0;
  const translated = tokens.map((token) => {
    if (!/^[A-Za-z][A-Za-z'-]*$/.test(token)) return token;
    const lower = token.toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(TITLE_WORDS, lower)) return token;
    known += 1;
    const value = TITLE_WORDS[lower];
    if (!value) return '';
    if (token[0] === token[0].toUpperCase() && token.slice(1) === token.slice(1).toLowerCase()) {
      return value[0].toLocaleUpperCase('tr') + value.slice(1);
    }
    return value;
  });
  if (known / wordTokens.length < 0.6) return raw;
  return translated.join('').replace(/\s{2,}/g, ' ').replace(/\s+([,.:;!?])/g, '$1').trim();
}

export function translateModName(name) {
  const raw = String(name ?? '');
  if (!raw.trim()) return raw;
  const embedded = lookup(raw);
  if (embedded) return embedded;
  return translateTitleWords(raw);
}

export function translateModSummary(summary) {
  const raw = String(summary ?? '');
  if (!raw.trim()) return raw;
  const embedded = lookup(raw);
  return embedded || raw.trim();
}

export function translateModDescription(description) {
  const raw = String(description ?? '');
  if (!raw.trim()) return '';
  return raw
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      return lookup(trimmed) || trimmed;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
