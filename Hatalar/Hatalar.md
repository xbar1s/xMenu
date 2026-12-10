## Hata Çözümleri (VRAM Bazlı)

Aşağıdaki çözümler, program içerisindeki **"Tüm Hatalar"** menüsünde kullanıcılara sunulmaktadır.

### 6–8 GB VRAM (En Riskli Grup)
- **`0x887A0005` / `0x887A0006` (Device Removed/Hung):** `series-s.cmd` kullanın. `stream_budget = default` bırakın veya `2500` yapın. VRAM yiyen arka plan uygulamalarını (tarayıcı, Wallpaper Engine) kapatın.
- **`-1073740791` (`0xC0000409` - WaterTarget):** Doku kopyalama hatası. `series-s.cmd` kullanın, sanal belleği SSD'de "System managed" yapın. 
- **`0x887A0005` (NVIDIA):** Shader heap dolması. `larp.exe nv-profile --mb 1024` komutunu yönetici olarak çalıştırın.
- **`0x887A0005` / `0x887A0006` (AMD):** `series-s.cmd` ile başlatın, `options.ini` içinden `stream_budget = 2500` yapın.

### 10–12 GB VRAM (Orta Grup)
- **`0x887A0005` (NVIDIA):** Shader heap dolması. `larp.exe nv-profile --mb 2048` komutunu yönetici olarak çalıştırın.
- **`0x887A0005` (NVIDIA - Linux/Proton):** Kart belleği tükenmesi. `LARP_WINE_NO_SPARSE=0` deneyin.
- **`-1073740791` (`0xC0000409` - WaterTarget):** `stream_budget = 2500` yapın, arka plan VRAM temizliği yapın.

### 16 GB+ VRAM (Görece Güvenli)
- **`0x887A0005` / `0x887A0006` (AMD RDNA 3/4):** `amdxc64.dll` derleyici hatası. En yeni AMD Test sürümünü kurun ve **`Larp\cache`** klasörünü tamamen silin.
- **`0x887A0006` (Intel Arc):** DRED testi yapın (`LARP_D3D12_DRED=1`).
- **`0x887A0005` (NVIDIA):** Sırasıyla `LARP_D3D12_DRED=1`, `LARP_BYTE_VIEWS=0`, `LARP_SHADER_REPLACE=0` ayarlarını deneyin.

### Tüm VRAM Grupları İçin Geçerli Hatalar
- **`-2147483645` (`0x80000003` - Crash Offsetleri):**
    - `+0x3e42541`: `ttdb_graphics.ttpf` dosyası eksik (34.411.776 byte olmalı).
    - `+0x247af2d`: Çözünürlük değişikliği hatası. Güncel sürüme geçin veya `settings.ini`'den `resolution` satırını silin.
    - `+0x2219650`: Series S boot ekranı hatası. `upscaler_mode` ayarını `quality` yapın.
    - `+0x2237178` / `+0x2237320`: `appdata0.rpf` eksik/bozuk.
    - `+0x1ce6e13` / `+0x29defb1`: Bozuk `.rpf` dosyası.
- **`78` (`0x4E` - DXR Yok):** GTX 10/16 serisi gibi DXR desteklemeyen kartlar. Maalesef desteklenmiyor.
