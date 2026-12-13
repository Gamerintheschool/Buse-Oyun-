/**
 * Ortak Kullanıcı Listesi ve Skor Veri Katmanı (UserStore)
 * - Statik hosting üzerinde Firebase Realtime Database REST API ile tüm cihazlar arası ortak senkronizasyon sağlar.
 * - Bulut URL tanımlı değilse veya bağlantı yoksa otomatik olarak LocalStorage + BroadcastChannel ile çalışır.
 */
(function () {
  const CFG = window.GK_CONFIG || {};
  const KEYS = CFG.storageKeys || {
    users: "golgekapi_001_users_v2",
    legacyLeaderboard: "golgekapi_001_hard_leaderboard",
    activeSession: "golgekapi_001_active_session"
  };
  const CLOUD_OVERRIDE_KEY = "golgekapi_001_cloud_url_override";
  const CHANNEL_NAME = "golgekapi_001_sync_channel";

  let broadcastChannel = null;
  try {
    if ("BroadcastChannel" in window) {
      broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
    }
  } catch (e) {}

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, function (m) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[m];
    });
  }

  function formatTime(totalSec) {
    const safe = Math.max(0, Math.floor(Number(totalSec) || 0));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
  }

  function generateSessionId() {
    const rand = Math.random().toString(36).substring(2, 8);
    return "usr_" + Date.now().toString(36) + "_" + rand;
  }

  function getCloudBaseUrl() {
    let raw = (CFG.cloudSync && CFG.cloudSync.firebaseDatabaseUrl) || "";
    if (!raw) {
      try {
        raw = localStorage.getItem(CLOUD_OVERRIDE_KEY) || "";
      } catch (e) {}
    }
    raw = raw.trim().replace(/\/+$/, "").replace(/\.json$/i, "");
    if (!raw || !/^https?:\/\//i.test(raw)) {
      return "";
    }
    return raw;
  }

  function getCollectionPath() {
    const p = (CFG.cloudSync && CFG.cloudSync.collectionPath) || "golgekapi_001_users";
    return p.replace(/^\/+|\/+$/g, "");
  }

  function isCloudEnabled() {
    return Boolean(getCloudBaseUrl());
  }

  function setCloudUrlOverride(url) {
    try {
      const cleaned = String(url || "").trim().replace(/\/+$/, "").replace(/\.json$/i, "");
      if (cleaned) {
        localStorage.setItem(CLOUD_OVERRIDE_KEY, cleaned);
      } else {
        localStorage.removeItem(CLOUD_OVERRIDE_KEY);
      }
      notifyListeners();
    } catch (e) {}
  }

  function getCloudUrlOverride() {
    try {
      return localStorage.getItem(CLOUD_OVERRIDE_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  // Eski tek-dosya sürümündeki kayıtları yeni yapıya aktar
  function migrateLegacyRecordsIfNeeded() {
    try {
      const existingRaw = localStorage.getItem(KEYS.users);
      if (existingRaw) return;

      const legacyRaw = localStorage.getItem(KEYS.legacyLeaderboard);
      if (!legacyRaw) return;

      const legacyList = JSON.parse(legacyRaw);
      if (!Array.isArray(legacyList) || legacyList.length === 0) return;

      const nowIso = new Date().toISOString();
      const migrated = legacyList.map(function (item, idx) {
        const secs = Number(item.seconds) || 0;
        const pen = Number(item.penalty) || 0;
        return {
          id: "legacy_" + idx + "_" + Date.now().toString(36),
          name: String(item.name || "Dedektif"),
          status: "solved",
          currentTab: 5,
          stageLabel: "Vaka Çözüldü",
          lockSolved: true,
          markedLogsCount: 3,
          seconds: secs,
          baseSeconds: Math.max(0, secs - pen),
          penalty: pen,
          wrongAttempts: pen > 0 ? Math.max(1, Math.round(pen / 15)) : 0,
          timeFormatted: item.timeFormatted || formatTime(secs),
          startedAt: nowIso,
          updatedAt: nowIso,
          completedAt: nowIso
        };
      });

      localStorage.setItem(KEYS.users, JSON.stringify(migrated));
    } catch (e) {}
  }

  function normalizeUserRecord(rec) {
    const secs = Math.max(0, Math.floor(Number(rec.seconds) || 0));
    const penalty = Math.max(0, Math.floor(Number(rec.penalty) || 0));
    const status = rec.status === "solved" ? "solved" : "investigating";
    return {
      id: String(rec.id || generateSessionId()),
      name: String(rec.name || "Dedektif").trim().slice(0, 32) || "Dedektif",
      status: status,
      currentTab: Number(rec.currentTab) || 1,
      stageLabel: String(rec.stageLabel || (status === "solved" ? "Vaka Çözüldü" : "Dosya 01")),
      lockSolved: Boolean(rec.lockSolved),
      markedLogsCount: Math.max(0, Math.min(3, Number(rec.markedLogsCount) || 0)),
      seconds: secs,
      baseSeconds: Math.max(0, rec.baseSeconds !== undefined ? Number(rec.baseSeconds) : secs - penalty),
      penalty: penalty,
      wrongAttempts: Math.max(0, Math.floor(Number(rec.wrongAttempts) || 0)),
      timeFormatted: rec.timeFormatted || formatTime(secs),
      startedAt: rec.startedAt || new Date().toISOString(),
      updatedAt: rec.updatedAt || new Date().toISOString(),
      completedAt: status === "solved" ? (rec.completedAt || rec.updatedAt || new Date().toISOString()) : null
    };
  }

  function getLocalUsers() {
    migrateLegacyRecordsIfNeeded();
    try {
      const raw = localStorage.getItem(KEYS.users);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(normalizeUserRecord);
    } catch (e) {
      return [];
    }
  }

  function saveLocalUsers(users, shouldBroadcast) {
    try {
      const normalized = users.map(normalizeUserRecord);
      localStorage.setItem(KEYS.users, JSON.stringify(normalized));
      if (shouldBroadcast !== false) {
        notifyListeners();
        if (broadcastChannel) {
          broadcastChannel.postMessage({ type: "users_updated", timestamp: Date.now() });
        }
      }
    } catch (e) {}
  }

  function sortUsers(users, sortMode) {
    const list = (users || []).map(normalizeUserRecord);

    // Önce çözenlere genel sıralama derecesi (rank) ata
    const solvedBySpeed = list
      .filter(function (u) { return u.status === "solved"; })
      .sort(function (a, b) {
        if (a.seconds !== b.seconds) return a.seconds - b.seconds;
        if (a.penalty !== b.penalty) return a.penalty - b.penalty;
        return String(a.completedAt || "").localeCompare(String(b.completedAt || ""));
      });

    const rankMap = {};
    solvedBySpeed.forEach(function (u, index) {
      rankMap[u.id] = index + 1;
    });

    const enriched = list.map(function (u) {
      return Object.assign({}, u, {
        rank: rankMap[u.id] || null
      });
    });

    if (sortMode === "recent") {
      return enriched.sort(function (a, b) {
        return String(b.startedAt || "").localeCompare(String(a.startedAt || ""));
      });
    }

    if (sortMode === "penalty") {
      return enriched.sort(function (a, b) {
        if (b.penalty !== a.penalty) return b.penalty - a.penalty;
        return b.seconds - a.seconds;
      });
    }

    if (sortMode === "name") {
      return enriched.sort(function (a, b) {
        return a.name.localeCompare(b.name, "tr");
      });
    }

    // Varsayılan ("leaderboard"): Vakayı çözenler en hızlıdan yavaş olana, ardından aktif soruşturmadakiler
    return enriched.sort(function (a, b) {
      if (a.status !== b.status) {
        return a.status === "solved" ? -1 : 1;
      }
      if (a.status === "solved") {
        return (a.rank || 9999) - (b.rank || 9999);
      }
      return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
    });
  }

  async function fetchUsers(sortMode) {
    const baseUrl = getCloudBaseUrl();
    if (!baseUrl) {
      return sortUsers(getLocalUsers(), sortMode || "leaderboard");
    }

    const endpoint = baseUrl + "/" + getCollectionPath() + ".json";
    try {
      const res = await fetch(endpoint, {
        method: "GET",
        cache: "no-store"
      });
      if (!res.ok) {
        throw new Error("Cloud fetch HTTP " + res.status);
      }
      const data = await res.json();
      const cloudList = data && typeof data === "object"
        ? Object.keys(data).map(function (key) {
            return normalizeUserRecord(Object.assign({ id: key }, data[key]));
          })
        : [];

      saveLocalUsers(cloudList, false);
      return sortUsers(cloudList, sortMode || "leaderboard");
    } catch (err) {
      console.warn("[UserStore] Bulut okuma başarısız, yerel önbellek kullanılıyor:", err);
      return sortUsers(getLocalUsers(), sortMode || "leaderboard");
    }
  }

  async function upsertUser(partialOrFullRecord) {
    const list = getLocalUsers();
    const idx = list.findIndex(function (u) { return u.id === partialOrFullRecord.id; });
    const nowIso = new Date().toISOString();

    let merged;
    if (idx >= 0) {
      merged = normalizeUserRecord(Object.assign({}, list[idx], partialOrFullRecord, {
        updatedAt: nowIso
      }));
      list[idx] = merged;
    } else {
      merged = normalizeUserRecord(Object.assign({
        startedAt: nowIso,
        updatedAt: nowIso
      }, partialOrFullRecord));
      list.push(merged);
    }

    saveLocalUsers(list, true);

    const baseUrl = getCloudBaseUrl();
    if (baseUrl) {
      const endpoint = baseUrl + "/" + getCollectionPath() + "/" + encodeURIComponent(merged.id) + ".json";
      try {
        await fetch(endpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(merged)
        });
      } catch (err) {
        console.warn("[UserStore] Bulut yazma başarısız (yerel kayıt korundu):", err);
      }
    }

    return merged;
  }

  async function deleteUser(userId) {
    const filtered = getLocalUsers().filter(function (u) { return u.id !== userId; });
    saveLocalUsers(filtered, true);

    const baseUrl = getCloudBaseUrl();
    if (baseUrl) {
      const endpoint = baseUrl + "/" + getCollectionPath() + "/" + encodeURIComponent(userId) + ".json";
      try {
        await fetch(endpoint, { method: "DELETE" });
      } catch (err) {
        console.warn("[UserStore] Bulut silme başarısız:", err);
      }
    }
  }

  async function clearAllUsers() {
    try {
      localStorage.removeItem(KEYS.users);
      localStorage.removeItem(KEYS.legacyLeaderboard);
    } catch (e) {}
    saveLocalUsers([], true);

    const baseUrl = getCloudBaseUrl();
    if (baseUrl) {
      const endpoint = baseUrl + "/" + getCollectionPath() + ".json";
      try {
        await fetch(endpoint, { method: "DELETE" });
      } catch (err) {
        console.warn("[UserStore] Bulut sıfırlama başarısız:", err);
      }
    }
  }

  const listeners = new Set();

  function notifyListeners() {
    listeners.forEach(function (fn) {
      try { fn(); } catch (e) {}
    });
  }

  function subscribe(callback) {
    if (typeof callback === "function") {
      listeners.add(callback);
    }
    return function unsubscribe() {
      listeners.delete(callback);
    };
  }

  window.addEventListener("storage", function (e) {
    if (!e.key || e.key === KEYS.users || e.key === CLOUD_OVERRIDE_KEY) {
      notifyListeners();
    }
  });

  if (broadcastChannel) {
    broadcastChannel.onmessage = function () {
      notifyListeners();
    };
  }

  window.UserStore = {
    escapeHtml: escapeHtml,
    formatTime: formatTime,
    generateSessionId: generateSessionId,
    isCloudEnabled: isCloudEnabled,
    getCloudBaseUrl: getCloudBaseUrl,
    setCloudUrlOverride: setCloudUrlOverride,
    getCloudUrlOverride: getCloudUrlOverride,
    getLocalUsers: function (sortMode) {
      return sortUsers(getLocalUsers(), sortMode || "leaderboard");
    },
    fetchUsers: fetchUsers,
    upsertUser: upsertUser,
    deleteUser: deleteUser,
    clearAllUsers: clearAllUsers,
    sortUsers: sortUsers,
    subscribe: subscribe
  };
})();
