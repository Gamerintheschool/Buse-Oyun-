/**
 * Gölgekapı Hastanesi – Gizli Soruşturma Dosyası 001
 * Uygulama ve Ortak Kullanıcı Listesi Yapılandırması
 *
 * Sistem kutudan çıktığı anda tüm telefon ve bilgisayarlar arasında ortak çalışan
 * çift katmanlı bulut senkronizasyonu (Canlı Olay Akışı + Kalıcı Bulut Kaydı) ile gelir.
 * İsteğe bağlı olarak özel bir Firebase Realtime Database URL'si de tanımlanabilir.
 */
window.GK_CONFIG = {
  // Ortak Bulut Veritabanı Ayarları (Tüm Cihazlar Arası Otomatik Senkronizasyon)
  cloudSync: {
    // Varsayılan aktif sunucusuz bulut kanalları (Statik hosting'de ek kurulum gerektirmez)
    liveStreamUrl: "https://ntfy.sh",
    liveStreamTopic: "gk001_816d0142ea8f17018ccb",
    snapshotApiUrl: "https://api.restful-api.dev/objects",
    snapshotObjectId: "ff808181a2289a8e01a26fa6e1e81978",

    // İsteğe bağlı özel Firebase Realtime Database adresi (Doldurulursa birincil kaynak olur)
    firebaseDatabaseUrl: "",
    collectionPath: "golgekapi_001_users"
  },

  // Admin Paneli (/admin.html) Giriş Şifresi
  // Boş ("") bırakılırsa şifresiz doğrudan açılır. Şifre koymak için örn: "1234" yazın.
  adminPin: "",

  // Yerel Depolama Anahtarları
  storageKeys: {
    stateV3: "golgekapi_001_state_v3",
    usersV2: "golgekapi_001_users_v2",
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
