# Gölgekapı Hastanesi – Gizli Soruşturma Dosyası 001

**Hemşirelikte İş Doyumunu Kim Öldürdü?** interaktif vaka soruşturması oyunu, dinamik ekran ölçekleme sistemi ve tüm cihazlar arası canlı katılımcı/skor takip paneli.

---

## 📁 Dosya Düzeni

```text
├── index.html              # Ana oyun ekranı (Her telefon ve bilgisayar ekranına tam sığan dinamik sahne)
├── admin.html              # Yönetici (Admin) Katılımcı & Skor Takip Paneli (/admin veya /admin.html)
├── css/
│   └── styles.css          # Karanlık dosya teması, 100dvh mobil/masaüstü yerleşim ve animasyon stilleri
├── js/
│   ├── config.js           # Otomatik bulut kanalları, isteğe bağlı özel Firebase URL ve oyun ayarları
│   ├── storage.js          # Çift katmanlı bulut (Canlı Akış + Kalıcı Depo) ve LocalStorage veri katmanı
│   ├── viewport.js         # Telefon ve bilgisayar ekran boyutlarına göre otomatik sığdırma motoru
│   ├── audio.js            # Web Audio API gerilim ambiyansı, kalp atışı ve ses efektleri
│   ├── timer.js            # Kronometre ve ceza süresi (+15 sn / +20 sn) yönetimi
│   ├── leaderboard-ui.js   # Oyun içi ortak katılımcı/skor listesi ve açılır liste modalı
│   ├── game.js             # Oyun akışı, sekmeler, UV tarayıcı, log işaretleme, kilit ve hüküm mantığı
│   └── admin.js            # Admin paneli canlı izleme, arama/filtreleme ve CSV (Excel) dışa aktarma
├── vercel.json             # Vercel statik deploy yapılandırması (/admin temiz URL desteği)
├── netlify.toml            # Netlify statik deploy yapılandırması (/admin yönlendirmesi)
├── .nojekyll               # GitHub Pages uyumluluk dosyası
└── .gitignore              # Git temizlik kuralları
```

---

## ✨ Temel Özellikler

1. **Tüm Ekranlara Otomatik Sığma (`js/viewport.js`):**
   - **Bilgisayar & Dizüstü:** Ekran çözünürlüğünü dinamik ölçerek tüm soruşturma dosyalarını (Dosya 01–05) sayfa kaydırmasına gerek kalmadan tek ekrana orantısal olarak oturtur.
   - **Telefon (iOS / Android):** `visualViewport` ve `safe-area` ölçümleriyle adres çubuğu taşmalarını ve iOS yakınlaştırma bozulmasını engeller; dosya sekmeleri ve alt aksiyon butonları her zaman ekranda görünür kalır.
2. **Kurulumsuz Çoklu Cihaz Ortak Oyuncu Listesi (`js/storage.js`):**
   - Farklı telefonlardan ve bilgisayarlardan oyuna giren herkes ek bir veritabanı kurulumu gerektirmeden ortak bulut kanalına anlık (`<0.3 sn`) kaydedilir.
   - İsteğe bağlı olarak `js/config.js` içindeki `firebaseDatabaseUrl` alanına özel Firebase Realtime Database adresi de bağlanabilir.
3. **Canlı Admin Takip Paneli (`admin.html`):**
   - Oyuna katılan herkesi, aktif hangi dosyada olduklarını, sürelerini, aldıkları cezaları ve tamamlama durumlarını canlı izler; **Türkçe Excel uyumlu CSV** çıktısı verir.
