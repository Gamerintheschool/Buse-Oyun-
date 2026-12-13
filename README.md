# Gölgekapı Hastanesi – Gizli Soruşturma Dosyası 001

**Hemşirelikte İş Doyumunu Kim Öldürdü?** interaktif vaka soruşturması oyunu ve canlı katılımcı/skor takip sistemi.

---

## 📁 Dosya Düzeni

```text
├── index.html              # Ana oyun ekranı (Katılımcı girişi, 5 soruşturma dosyası ve ortak liste)
├── admin.html              # Yönetici (Admin) Katılımcı & Skor Takip Paneli (/admin veya /admin.html)
├── css/
│   └── styles.css          # Oyunun orijinal karanlık dosya teması, UV ışık ve EKG animasyon stilleri
├── js/
│   ├── config.js           # Ortak veritabanı (Firebase URL), Admin PIN ve oyun kuralları ayarları
│   ├── storage.js          # Ortak kullanıcı veri katmanı (Firebase REST + LocalStorage senkronizasyonu)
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

## 👥 Kullanıcı Liste Sistemi Nasıl Çalışır?

1. **Oyuna Giriş Kaydı:** Katılımcı adını yazıp **Soruşturmayı Başlat** dediğinde anında listeye `Soruşturmada (Dosya 01)` durumuyla eklenir.
2. **Canlı İlerleme & Ceza Takibi:** Katılımcının hangi dosyada olduğu, aldığı süre cezaları (`+15 sn`, `+20 sn`) ve hatalı deneme sayısı canlı güncellenir.
3. **Ortak Skor Sıralaması:** Vakayı çözenler en düşük toplam süreye (çözüm + ceza) göre `#1, #2, #3...` şeklinde sıralanır. Hem sonuç ekranından hem de sol üst / üst çubuktaki **Katılımcı Listesi** butonundan her an görüntülenebilir.
4. **Admin Takip Paneli (`admin.html`):** Oyuncular oyunu normal oynarken yönetici `/admin.html` (Vercel/Netlify üzerinde `/admin`) adresinden katılan herkesi canlı takip edebilir, tekil kayıt silebilir, tüm listeyi sıfırlayabilir veya **CSV / Excel** olarak indirebilir.

---

## 🌐 Farklı Telefon/Cihazların Ortak Listeyi Görmesi (Ücretsiz 2 Dakikalık Kurulum)

Statik hosting (Vercel, Netlify, GitHub Pages) sunucusuz çalıştığı için **farklı telefonlardan giren kişilerin aynı ortak listede görünmesi** adına ücretsiz **Firebase Realtime Database** bağlantısı hazır olarak entegre edilmiştir:

1. [Firebase Console](https://console.firebase.google.com/) adresine girip **Create a project (Proje Oluştur)** deyin.
2. Sol menüden **Build → Realtime Database → Create Database** adımlarını izleyin ve **Start in test mode** seçeneğiyle oluşturun.
3. Ekranda verilen veritabanı adresini (örn. `https://proje-adi-default-rtdb.europe-west1.firebasedatabase.app`) kopyalayın.
4. `js/config.js` dosyasını açıp `firebaseDatabaseUrl` satırına yapıştırın:
   ```js
   cloudSync: {
     firebaseDatabaseUrl: "https://proje-adi-default-rtdb.europe-west1.firebasedatabase.app",
     collectionPath: "golgekapi_001_users"
   },
   ```
5. İsterseniz Admin Paneline şifre koymak için aynı dosyadaki `adminPin: "1234"` alanını doldurabilirsiniz.

> **Not:** `firebaseDatabaseUrl` boş bırakıldığında oyun hiçbir hata vermeden cihaz içi (`LocalStorage`) modda çalışmaya devam eder (aynı bilgisayarda sırayla oynanan sunumlar için ek ayar gerekmez).

---

## 🚀 Statik Deploy Rehberi

### Seçenek 1: Netlify (En Hızlı – Sürükle Bırak)
1. [Netlify Drop](https://app.netlify.com/drop) sayfasını açın.
2. Bu proje klasörünü doğrudan tarayıcı penceresine sürükleyip bırakın.
3. Siteniz saniyeler içinde yayına girer:
   - Oyun: `https://site-adiniz.netlify.app`
   - Admin Paneli: `https://site-adiniz.netlify.app/admin`

### Seçenek 2: Vercel
1. Projeyi bir GitHub deposuna yükleyin (veya `npx vercel` komutunu çalıştırın).
2. [Vercel](https://vercel.com) üzerinden **Add New Project** diyerek depoyu seçin; Framework ayarını **Other** bırakıp **Deploy** butonuna basın.
   - Oyun: `https://site-adiniz.vercel.app`
   - Admin Paneli: `https://site-adiniz.vercel.app/admin`

### Seçenek 3: GitHub Pages
1. Dosyaları bir GitHub deposunun `main` dalına yükleyin.
2. Depo ayarlarından **Settings → Pages → Source: Deploy from a branch (`main` / `/root`)** seçip kaydedin.
   - Oyun: `https://kullanici-adi.github.io/depo-adi/`
   - Admin Paneli: `https://kullanici-adi.github.io/depo-adi/admin.html`
