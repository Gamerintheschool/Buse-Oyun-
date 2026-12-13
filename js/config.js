/**
 * Gölgekapı Hastanesi – Gizli Soruşturma Dosyası 001
 * Uygulama ve Ortak Kullanıcı Listesi Yapılandırması
 *
 * Statik Hosting (Vercel, Netlify, GitHub Pages) üzerinde tüm telefon ve
 * bilgisayarların aynı ortak kullanıcı/skor listesini görmesi için:
 *   1. Ücretsiz bir Firebase Realtime Database oluşturun (README.md içinde 3 adımlı rehber var).
 *   2. Veritabanı adresini aşağıdaki `firebaseDatabaseUrl` alanına yapıştırın.
 *   Boş bırakıldığında sistem otomatik olarak tarayıcı içi (LocalStorage) modda çalışır.
 */
window.GK_CONFIG = {
  // Ortak Bulut Veritabanı Ayarları (Statik Hosting için Sunucusuz Senkronizasyon)
  cloudSync: {
    // Örnek: "https://golgekapi-oyun-default-rtdb.europe-west1.firebasedatabase.app"
    firebaseDatabaseUrl: "",
    // Firebase içindeki koleksiyon düğümü adı
    collectionPath: "golgekapi_001_users"
  },

  // Admin Paneli (/admin.html) Giriş Şifresi
  // Boş ("") bırakılırsa şifresiz doğrudan açılır. Şifre koymak için örn: "001" veya "1234" yazın.
  adminPin: "",

  // Yerel Depolama Anahtarları
  storageKeys: {
    users: "golgekapi_001_users_v2",
    legacyLeaderboard: "golgekapi_001_hard_leaderboard",
    activeSession: "golgekapi_001_active_session"
  },

  // Oyun Kuralları ve Ceza Süreleri (Orijinal Değerler)
  rules: {
    maxMarkedLogs: 3,
    lockPenaltySeconds: 15,
    verdictPenaltySeconds: 20,
    correctLockAnswers: {
      q1: "1",
      q2: "Senem",
      q3: "asiri_yuk"
    },
    correctVerdict: {
      suspect: "Senem",
      cause: "Aşırı İş Yükü"
    }
  }
};
