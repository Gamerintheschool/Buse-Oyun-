/**
 * Gölgekapı Hastanesi – Gizli Soruşturma Dosyası 001
 * Uygulama ve Güvenli Yönetici Yapılandırması
 *
 * Güvenlik Notu:
 * Admin şifresi kaynak kodda açık metin (plaintext) olarak TUTULMAZ.
 * Yalnızca 10.000 turlu tuzlanmış (salted) SHA-256 doğrulayıcı özeti saklanır.
 */
window.GK_CONFIG = {
  // Ortak Bulut Veritabanı Ayarları (Oyuncular yalnızca kendi oturumunu yazar; listeyi yalnızca Admin okur)
  cloudSync: {
    liveStreamUrl: "https://ntfy.sh",
    liveStreamTopic: "gk001_816d0142ea8f17018ccb",
    snapshotApiUrl: "https://api.restful-api.dev/objects",
    snapshotObjectId: "ff808181a2289a8e01a26fa6e1e81978",

    // İsteğe bağlı özel Firebase Realtime Database adresi
    firebaseDatabaseUrl: "",
    collectionPath: "golgekapi_001_users"
  },

  // Kriptografik Admin Kimlik Doğrulama Parametreleri (Salted Iterated SHA-256)
  adminAuth: {
    salt: "4f92acf1aaf46e2b513c2ace6e93fe36",
    rounds: 10000,
    verifier: "f5ff27fddad51e3b15e7811e5789e0ed1d09d25a2504b0a0b767a6186c7ab967",
    maxAttempts: 5,
    lockoutSeconds: 30
  },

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
