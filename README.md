**LARP Fixer**, DLSS Frame Generation desteklemeyen ekran kartlarında oyunların yerleşik **FSR Kare Oluşturma (Frame Generation)** özelliği açıldığında ortaya çıkan **ghosting (gölgelenme) ve hareket izi (smearing)** sorunlarını gidermek için geliştirilmiş bir görüntü iyileştirme aracıdır.

# 🚀 Ne İşe Yarar?

Özellikle RTX 20/30 serisi, GTX veya AMD/Intel ekran kartlarında oyunların kendi FSR Frame Generation seçeneği aktif edildiğinde; hareketli nesnelerin arkasında iz kalması, karakter etrafında titreme ve araç sürerken arka kısımda oluşan yansıma/gölgelenme bozulmaları meydana gelir. **LARP Fixer**, kare oluşturma verilerini optimize ederek şu sorunları çözer:

* **Ghosting (Gölgelenme) Önleme:** Karakter hareket ederken veya kamera dönerken arkasında oluşan hayalet görüntüleri, izleri ve ufak takılma hissini ortadan kaldırır.
* **Araç ve Hızlı Nesne Netliği:** Yarış ve açık dünya oyunlarında araç sürerken arka tampon/egzoz çevresinde oluşan yapay yansıma ve bulanıklık bozulmalarını temizler.
* **Hareket Vektörü (Motion Vector) Düzeltmesi:** Oyun motorunun sahte kareleri üretirken kullandığı hareket ve derinlik verilerini düzenleyerek arayüz (HUD) ve nesne kenarlarındaki bozulmaları en aza indirir.
* **Geniş Ekran Kartı Uyumluluğu:** Donanımsal DLSS 3 Frame Generation desteği bulunmayan kartlarda, FSR Kare Oluşturma teknolojisinin çok daha temiz ve akıcı bir görüntü sunmasını sağlar.

## 🎯 Kimler Kullanmalı?

Oyun içi ayarlardan FSR Kare Oluşturma'yı açtığında FPS'i yükseldiği halde **fare gecikmesi, nişan almada zorluk veya akıcılık kaybı,arabada ghosing,kaplama hatası** yaşayan tüm oyuncular için uygundur.

## 🛠️ Kurulum ve Kullanım

1. En güncel sürümü [Releases](#) sekmesinden indirin.
2. Arşivi oyunun kurulu olduğu ana dizine (`.exe` dosyasının yanına) çıkartın.
3. Oyunu başlatın ve oyun içi ayarlardan ve backspace tuşu kullanarak menüden **FSR Frame Generation** özelliğini aktif edin.

## ⚠️ Uyarı ve Sorumluluk Reddi (Disclaimer)

Lütfen yazılımı kullanmadan önce aşağıdaki maddeleri dikkatlice okuyunuz:

* **Dosya Bütünlüğü:** Kurulum veya kullanım sırasında oyun dosyalarında meydana gelebilecek herhangi bir bozulma, veri kaybı veya çökme tamamen kullanan kişinin sorumluluğundadır. İşlem yapmadan önce oyun dosyalarınızın yedeğini almanız önerilir.
* **Garanti Yoktur:** Yazılım "olduğu gibi" (as-is) sunulmaktadır. Geliştirici; donanım uyuşmazlıkları, sürücü hataları veya oyun güncellemeleri sonrası oluşabilecek sorunlardan sorumlu tutulamaz.
* **Sürücü Uyumu:** En iyi sonuç ve kararlılık için ekran kartı sürücülerinizin (NVIDIA / AMD / Intel) güncel olduğundan emin olun.
