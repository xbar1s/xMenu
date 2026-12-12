# 🎮 xMenu — Mod Launcher Frontend Prompt

> GTA 6 / Vodka LARP tarzı oyun başlatıcılarında **FPS artırıcı modlar** sunan masaüstü uygulamasının arayüzü.

---

## 🛠️ TEKNOLOJİ STACK

- **React 18 + Vite**
- **Tailwind CSS** (utility-first styling)
- **Framer Motion** (animasyonlar, tab geçişleri)
- **Lucide React** (ikonlar)
- **React Router DOM** (sayfa geçişleri)
- **Google Fonts**: `Inter` veya `Space Grotesk`

---

## 🎨 GENEL TASARIM DİLİ

- **Koyu tema (dark mode)** ana tema
- Arka plan: `#0a0a0f` → `#12121a` dikey gradient
- **Neon vurgu renkleri** (GTA 6 Vice City vibe):
  - Mor: `#a855f7`
  - Cyan: `#06b6d4`
  - Pembe: `#ec4899`
  - Gradyan kombinasyonları kullan
- **Glassmorphism**: `backdrop-blur`, yarı saydam kartlar (`bg-white/5`, `border-white/10`)
- **Yuvarlatılmış köşeler**: `rounded-2xl`
- **Yumuşak gölgeler**: `shadow-[0_0_40px_rgba(168,85,247,0.15)]`
- Modern, **oyunlaştırılmış (gamified)** his — ama abartısız, profesyonel
- Sol tarafta ince animasyonlu **"glow" efekti** (blur edilmiş gradient blob)
- Hover'da kartlarda hafif **scale (1.02)** + **glow** artışı

---

## 🧱 LAYOUT YAPISI

### 1. Sol Sidebar (sabit, ~240px genişlik)

- **Üstte logo + uygulama adı**: `xMenu`
  - Gradient text: `bg-gradient-to-r from-purple-400 via-pink-500 to-cyan-400 bg-clip-text text-transparent`
  - Yanında küçük bir ikon (⚡ veya 🎮)
- **Kullanıcı profil kartı**:
  - Avatar (yuvarlak, neon ring)
  - Kullanıcı adı
  - `Premium` badge (gradient arka plan)
- **Menü öğeleri** (ikonlu, hover'da sola doğru neon çizgi animasyonu):
  - 🏠 Ana Sayfa / Dashboard
  - 🎮 Mod Menüsü
  - ⚡ FPS Artırıcı
  - 📦 Yüklü Modlar
  - 📊 Performans
  - ⚙️ Ayarlar
  - 💬 Discord / Topluluk
- **En altta**: `Sürüm v2.1.0` küçük gri yazı

### 2. Ana İçerik Alanı (sağ taraf)

- **Üst bar (topbar)**:
  - Arama çubuğu (geniş, glassmorphism)
  - Bildirim ikonu (badge ile)
  - Senkron durum göstergesi (yeşil nokta = bağlı)
  - Ayarlar ikonu
- **Sayfa başlığı** + kısa açıklama (dinamik, aktif sekmeye göre değişir)

---

## 📑 SEKMELER (TABS) — ANA ÖZELLİK

Ana Sayfa'da üstte **yatay sekmeler**. Framer Motion `layoutId` ile **animasyonlu alt çizgi** geçişi.

### 🔥 Tab 1: "Öne Çıkanlar" (Dashboard)

- **3 adet büyük "featured" kart** (grid, ilki 2x genişlik):
  - **FPS Boost Modu** — büyük kart, arka planda bulanık oyun görseli placeholder, üzerinde neon **"İNDİR"** butonu
  - **Grafik Optimizer**
  - **Düşük Gecikme Modu**
- Altında **"Popüler Modlar"** başlığı + küçük kart grid'i (3 sütun):
  - Mod adı
  - Kısa açıklama
  - İndirme sayısı (indirme ikonu ile)
  - Rating yıldızları
  - **"İndir"** butonu (neon outline)

### 🎮 Tab 2: "Mod Menüsü"

- **Filtreleme çubuğu** (pill şeklinde kategori butonları):
  - FPS, Grafik, Ses, Araç, Karakter, Tümü
  - Seçili olan: neon gradient arka plan
- **Arama input'u**
- **Grid / List view toggle**
- **Mod listesi** — her mod kartında:
  - Mod ikonu / görseli
  - Ad + versiyon badge (örn. `v1.2.0`)
  - Açıklama (2 satır, `line-clamp-2`)
  - Yazar adı + **doğrulanmış badge** (mavi tik)
  - İndirme sayısı, boyut (örn. `45 MB`), son güncelleme tarihi
  - **"İndir"** ve **"Detay"** butonları

### ⚡ Tab 3: "FPS Artırıcı"

- **Büyük performans paneli**:
  - Mevcut FPS göstergesi (büyük rakam, neon glow)
  - Grafik (line chart placeholder — Recharts önerilir)
  - CPU / GPU / RAM kullanım bar'ları
- **Toggle switch'ler** (mod aç/kapa):
  - Doku kalitesi düşürme
  - Gölge optimizasyonu
  - Arka plan işlemlerini kapat
- **"Optimize Et"** büyük gradient buton (pulse animasyonu)

### 📦 Tab 4: "Yüklü Modlar"

- Yüklü modların listesi
- Her satırda: mod adı, versiyon, durum (aktif/pasif toggle), 
  güncelleme butonu, kaldır butonu (kırmızı)

### 📊 Tab 5: "Performans"

- Son 7 günün ortalama FPS grafiği
- Oyun bazlı performans istatistikleri
- Toplam kazanılan FPS (büyük rakam + yeşil ok)

---

## 🧩 BİLEŞENLER (Component List)

| Bileşen | Açıklama |
|---|---|
| `Sidebar` | Sol menü, logo, profil |
| `Topbar` | Arama, bildirim, durum |
| `Tabs` | Animasyonlu sekmeler |
| `FeaturedCard` | Büyük öne çıkan kart |
| `ModCard` | Küçük mod kartı (grid) |
| `ModListItem` | Liste görünümü satırı |
| `DownloadButton` | Neon gradient buton (loading state) |
| `CategoryPill` | Filtre pill'i |
| `StatCard` | FPS / performans istatistiği |
| `Toggle` | Aç/kapa anahtarı |
| `SearchBar` | Glassmorphism arama |
| `Badge` | Versiyon, Premium, doğrulanmış |
| `ProgressBar` | İndirme / kullanım bar'ı |

---

## 🎬 ANİMASYONLAR (Framer Motion)

- **Tab geçişi**: `layoutId="tab-underline"` ile alt çizgi kayması
- **Sayfa geçişi**: `AnimatePresence` + fade + slide
- **Kart hover**: `scale: 1.02`, glow artışı, 0.2s ease
- **Buton tıklama**: `scale: 0.97` (tap effect)
- **İndirme başlatılınca**: buton içinde spinner + progress bar
- **Sidebar item aktif**: sola doğru neon çizgi `layoutId` ile kayar

---

## 📐 RESPONSIVE

- **Desktop (≥1280px)**: sidebar açık, 3 sütun grid
- **Tablet (768–1279px)**: sidebar daraltılmış (ikonlar), 2 sütun grid
- **Mobil (<768px)**: sidebar hamburger menü, 1 sütun grid
- *(Opsiyonel: masaüstü uygulaması olduğu için mobil zorunlu değil ama olsun)*

---

## 🔌 BACKEND ENTEGRASYON NOKTALARI

Frontend'de **mock data** ile çalışacak ama aşağıdaki noktalar 
backend'e bağlanacak şekilde **soyutlanmalı**:

- `GET /api/mods` — mod listesi
- `GET /api/mods/:id` — mod detayı
- `POST /api/mods/:id/download` — indirme başlat
- `GET /api/user` — kullanıcı bilgisi
- `GET /api/stats` — performans istatistikleri
- WebSocket: indirme progress, FPS canlı verisi

> **Not**: Tüm API çağrıları bir `services/api.js` dosyasında toplanmalı, 
> mock data `mocks/` klasöründe dursun. Backend hazır olduğunda sadece 
> base URL değişsin.

---

## ✅ ÇIKTI BEKLENTİSİ

1. Tam çalışan **React + Vite** projesi
2. **Tailwind config** neon renklerle ayarlanmış
3. Tüm bileşenler `src/components/` altında ayrı dosyalarda
4. Sayfalar `src/pages/` altında (Dashboard, ModMenu, FPSBooster, Installed, Performance, Settings)
5. `mocks/mods.js` içinde en az **12 örnek mod** (gerçekçi isimler + açıklamalar)
6. **Koyu tema**, **glassmorphism**, **neon gradient** tutarlı kullanılmış
7. Tüm sekmeler **çalışır** (içerik dolu, boş sayfa yok)
8. Animasyonlar **pürüzsüz** (60fps hissi)
9. Kod **temiz, okunabilir, yorumlu**
10. `README.md` ile kurulum talimatları

---

## 🎯 TASARIM REFERANSLARI (İlham)

- **Vodka LARP** — launcher UI, mod menüsü
- **GTA 6** — Vice City neon renk paleti
- **Steam** — kart grid düzeni
- **Modrinth / CurseForge** — mod listeleme mantığı
- **Linear.app** — glassmorphism + neon örnekleri

---

## 🚀 BAŞLANGIÇ KOMUTU

Sen deneyimli bir frontend geliştiricisi ve UI/UX tasarımcısısın.
Yukarıdaki spec'e göre **xMenu** uygulamasının frontend'ini 
React + Vite + Tailwind CSS + Framer Motion + Lucide React ile kodla.
Tüm sekmeler dolu, animasyonlar çalışır, mock data hazır olsun.
Kod üretmeye başla.