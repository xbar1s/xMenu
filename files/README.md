# xMenu Dosyalar manifesti

Uygulamadaki **Dosyalar** menüsü bu JSON dosyasını GitHub'dan çeker. Yeni dosya eklemek için `files` dizisine yeni bir kayıt ekleyip bu dosyayı `xbar1s/xMenu` public deposundaki `files/files.json` yoluyla güncellemek yeterlidir.

Alanlar:

- `id`: benzersiz kısa kimlik (`a-z`, `0-9`, `-`, `_`).
- `title`: listede görünen ad.
- `description`: kısa açıklama.
- `category`: etiket (ör. `Araç`).
- `version`: sürüm etiketi.
- `fileName`: indirilecek arşivin dosya adı (`.rar`).
- `driveUrl`: Google Drive paylaşım bağlantısı (`https://drive.google.com/file/d/<ID>/view` gibi).
- `size`: isteğe bağlı bayt cinsinden boyut; doluysa indirme sonunda doğrulanır.
- `sha256`: isteğe bağlı dosya SHA-256 özeti; doluysa indirme sonunda doğrulanır.
- `archive`: `rar` (arşiv türü).

Google Drive bağlantısı herkese açık olmalıdır; uygulama dosyayı doğrudan indirir, kullanıcı tarayıcı açmaz. İndirme tamamlanınca kullanıcıdan oyun klasörünü seçmesi istenir ve arşivdeki dosyalar o klasöre çıkarılır.
