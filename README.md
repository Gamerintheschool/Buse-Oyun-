# Gölgekapı Hastanesi – Gizli Soruşturma Dosyası 001

**Hemşirelikte İş Doyumunu Kim Öldürdü?** interaktif vaka soruşturması oyunu, dinamik ekran ölçekleme sistemi ve şifre korumalı yönetici (admin) takip paneli.

---

## 📁 Dosya Düzeni

```text
├── index.html              # Ana oyun ekranı (Oyuncular yalnızca kendi oyununu ve sonucunu görür)
├── admin.html              # Şifre Korumalı Yönetici Katılımcı & Skor Takip Paneli (/admin veya /admin.html)
├── css/
│   └── styles.css          # Karanlık dosya teması, 100dvh mobil/masaüstü yerleşim ve animasyon stilleri
├── js/
│   ├── config.js           # Otomatik bulut kanalları, SHA-256 yönetici doğrulama özeti ve oyun kuralları
│   ├── storage.js          # Çift katmanlı bulut (Canlı Akış + Kalıcı Depo) ve LocalStorage veri katmanı
│   ├── viewport.js         # Telefon ve bilgisayar ekran boyutlarına göre otomatik sığdırma motoru
│   ├── audio.js            # Web Audio API gerilim ambiyansı, kalp atışı ve ses efektleri
│   ├── timer.js            # Kronometre ve ceza süresi (+15 sn / +20 sn) yönetimi
│   ├── game.js             # Oyun akışı, sekmeler, UV tarayıcı, log işaretleme, kilit ve hüküm mantığı
│   └── admin.js            # Tuzlanmış SHA-256 kimlik doğrulama, canlı izleme ve CSV (Excel) dışa aktarma
├── vercel.json             # Vercel statik deploy yapılandırması (/admin temiz URL desteği)
├── netlify.toml            # Netlify statik deploy yapılandırması (/admin yönlendirmesi)
├── .nojekyll               # GitHub Pages uyumluluk dosyası
└── .gitignore              # Git temizlik kuralları
```

---

## 🔐 Güvenlik ve Yetkilendirme

- **Yalnızca Yönetici Görünümü:** Katılımcı ve skor listesi oyuncu ekranından (`index.html`) tamamen kaldırılmıştır; oyuncular diğer katılımcıların isimlerini veya sürelerini göremez.
- **Tuzlanmış (Salted) SHA-256 Şifre Koruması:** Yönetici şifresi kaynak kodda açık metin olarak yer almaz; `10.000` turlu tuzlanmış SHA-256 özeti üzerinden doğrulanır.
- **Ön-Yükleme Koruması:** Doğru yönetici şifresi girilene kadar sunucudan hiçbir katılımcı verisi çekilmez ve sayfaya işlenmez; art arda hatalı denemelerde otomatik bekleme kilidi devreye girer.
