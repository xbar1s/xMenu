# xMenu

xMenu, React + Vite arayüzünü Electron ile Windows masaüstü uygulamasına dönüştüren mod launcher projesidir.

## Geliştirme

```powershell
npm install
npm run electron:dev
```

## Windows `.exe` üretimi

```powershell
npm run dist:win
```

Üretilen çalıştırılabilir dosya:

```text
release\win-unpacked\xMenu.exe
```

## xMenu.cmd entegrasyonu

Uygulamadaki **Kurulum Araçları** düğmesi, paket içindeki `xMenu.cmd` dosyasını ayrı Windows penceresinde çalıştırır. Geliştirme sırasında proje kökündeki `xMenu.cmd` kullanılır.

## Masaüstü arayüzü

- Pencere küçültme, büyütme ve kapatma düğmeleri uygulama üst çubuğuna gömülüdür.
- Uygulama içindeki fare imleci, kodlanmış neon ok şeklidir; logo kaynaklı değildir.
- Windows görev çubuğu için `com.xbar1s.xmenu` uygulama kimliği ve özel xMenu ikonu kullanılır.
