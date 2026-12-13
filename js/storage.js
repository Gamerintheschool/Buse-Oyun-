/**
 * Ortak Kullanıcı Listesi ve Skor Veri Katmanı (UserStore v3)
 *
 * Tüm telefon ve bilgisayarların statik hosting (GitHub Pages, Vercel, Netlify)
 * üzerinde ek kurulum gerektirmeden aynı oyuncu listesini görmesini sağlar:
 *   1. İsteğe bağlı Özel Firebase Realtime Database (tanımlıysa)
 *   2. Varsayılan Çift Katmanlı Bulut Senkronizasyonu:
 *      - Canlı Olay Akışı (ntfy SSE + NDJSON): Çakışmasız gerçek zamanlı (<0.3sn) kayıt
 *      - Kalıcı Bulut Anlık Görüntüsü (REST JSON Object): Uzun süreli kalıcı depolama
 *   3. Yerel Önbellek (LocalStorage + BroadcastChannel): Çevrimdışı yedek ve anlık UI tepkisi
 */
(function () {
  const CFG = window.GK_CONFIG || {};
  const CLOUD = CFG.cloudSync || {};
  const KEYS = CFG.storageKeys || {
    stateV3: "golgekapi_001_state_v3",
    usersV2: "golgekapi_001_users_v2",
    legacyLeaderboard: "golgekapi_001_hard_leaderboard"
  };
  const CLOUD_OVERRIDE_KEY = "golgekapi_001_cloud_url_override";
  const CHANNEL_NAME = "golgekapi_001_sync_channel";

  let broadcastChannel = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
    }
  } catch (e) {}

  let sseSource = null;
  let snapshotCheckpointTimer = null;
  let lastConnectionMode = "cloud"; // "firebase" | "cloud" | "local"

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

  function parseMs(isoOrNum, fallback) {
    if (typeof isoOrNum === "number" && isFinite(isoOrNum) && isoOrNum > 0) {
      return isoOrNum;
    }
    if (typeof isoOrNum === "string" && isoOrNum) {
      const t = Date.parse(isoOrNum);
      if (!isNaN(t)) return t;
    }
    return fallback || Date.now();
  }

  function getFirebaseBaseUrl() {
    let raw = CLOUD.firebaseDatabaseUrl || "";
    if (!raw) {
      try {
        raw = localStorage.getItem(CLOUD_OVERRIDE_KEY) || "";
      } catch (e) {}
    }
    raw = String(raw || "").trim().replace(/\/+$/, "").replace(/\.json$/i, "");
    if (!raw || !/^https?:\/\//i.test(raw)) return "";
    return raw;
  }

  function getFirebaseCollection() {
    const p = CLOUD.collectionPath || "golgekapi_001_users";
    return p.replace(/^\/+|\/+$/g, "");
  }

  function hasDefaultCloudRelay() {
    return Boolean(
      (CLOUD.liveStreamUrl && CLOUD.liveStreamTopic) ||
      (CLOUD.snapshotApiUrl && CLOUD.snapshotObjectId)
    );
  }

  function isCloudEnabled() {
    return Boolean(getFirebaseBaseUrl() || hasDefaultCloudRelay());
  }

  function getSyncModeInfo() {
    if (getFirebaseBaseUrl()) {
      return { mode: "firebase", label: "Firebase Bulut Aktif (Tüm Cihazlar)" };
    }
    if (hasDefaultCloudRelay()) {
      return {
        mode: lastConnectionMode === "local" ? "local_fallback" : "cloud",
        label: lastConnectionMode === "local"
          ? "Çevrimdışı Önbellek (Bağlantı Bekleniyor)"
          : "Canlı Bulut Senkron Aktif (Tüm Cihazlar)"
      };
    }
    return { mode: "local", label: "Yerel Mod (Bu Tarayıcı)" };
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

  function normalizeUserRecord(rec) {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const status = rec && rec.status === "solved" ? "solved" : "investigating";
    const penalty = Math.max(0, Math.floor(Number(rec && rec.penalty) || 0));
    const secs = Math.max(0, Math.floor(Number(rec && rec.seconds) || 0));
    const startedAtMs = parseMs(rec && (rec.startedAtMs || rec.startedAt), nowMs);
    const updatedAtMs = parseMs(rec && (rec.updatedAtMs || rec.updatedAt), startedAtMs);

    return {
      id: String((rec && rec.id) || generateSessionId()),
      name: String((rec && rec.name) || "Dedektif").trim().slice(0, 32) || "Dedektif",
      status: status,
      currentTab: Math.max(1, Math.min(5, Number(rec && rec.currentTab) || 1)),
      stageLabel: String((rec && rec.stageLabel) || (status === "solved" ? "Vaka Çözüldü" : "Dosya 01")),
      lockSolved: Boolean(rec && rec.lockSolved),
      markedLogsCount: Math.max(0, Math.min(3, Number(rec && rec.markedLogsCount) || 0)),
      seconds: secs,
      baseSeconds: Math.max(
        0,
        rec && rec.baseSeconds !== undefined ? Math.floor(Number(rec.baseSeconds) || 0) : secs - penalty
      ),
      penalty: penalty,
      wrongAttempts: Math.max(0, Math.floor(Number(rec && rec.wrongAttempts) || 0)),
      timeFormatted: (rec && rec.timeFormatted) || formatTime(secs),
      startedAt: (rec && rec.startedAt) || new Date(startedAtMs).toISOString(),
      startedAtMs: startedAtMs,
      updatedAt: (rec && rec.updatedAt) || new Date(updatedAtMs).toISOString(),
      updatedAtMs: updatedAtMs,
      completedAt: status === "solved"
        ? ((rec && rec.completedAt) || (rec && rec.updatedAt) || nowIso)
        : null
    };
  }

  // Aktif soruşturmadaki oyuncuların canlı geçen süresini anlık hesapla
  function getEffectiveSeconds(user) {
    if (!user) return 0;
    if (user.status === "solved") {
      return user.seconds;
    }
    const now = Date.now();
    const lastActiveAgeMs = now - (user.updatedAtMs || user.startedAtMs || now);
    // 45 dakikadan uzun süredir hiç etkileşim yoksa son kayıtlı süreyi dondur
    if (lastActiveAgeMs > 45 * 60 * 1000) {
      return user.seconds;
    }
    if (user.startedAtMs && user.startedAtMs <= now) {
      const liveBase = Math.floor((now - user.startedAtMs) / 1000);
      return Math.max(user.seconds, liveBase + (user.penalty || 0));
    }
    return user.seconds;
  }

  function createEmptyState() {
    return {
      version: 3,
      clearedAt: 0,
      deleted: {},
      users: {}
    };
  }

  function sanitizeState(raw) {
    const state = createEmptyState();
    if (!raw || typeof raw !== "object") return state;

    state.clearedAt = Math.max(0, Number(raw.clearedAt) || 0);

    if (raw.deleted && typeof raw.deleted === "object") {
      Object.keys(raw.deleted).forEach(function (id) {
        const ts = Number(raw.deleted[id]) || 1;
        if (ts > 0) state.deleted[id] = ts;
      });
    }

    if (raw.users && typeof raw.users === "object") {
      Object.keys(raw.users).forEach(function (id) {
        const u = normalizeUserRecord(Object.assign({}, raw.users[id], { id: id }));
        if (u.startedAtMs <= state.clearedAt) return;
        if (state.deleted[u.id] && state.deleted[u.id] >= u.startedAtMs) return;
        state.users[u.id] = u;
      });
    }

    return state;
  }

  function pickNewerRecord(existing, incoming) {
    if (!existing) return incoming;
    if (!incoming) return existing;

    // "solved" durumu her zaman "investigating" durumuna göre önceliklidir
    if (existing.status === "solved" && incoming.status !== "solved") {
      return existing;
    }
    if (incoming.status === "solved" && existing.status !== "solved") {
      return incoming;
    }

    if ((incoming.updatedAtMs || 0) >= (existing.updatedAtMs || 0)) {
      return incoming;
    }
    return existing;
  }

  function mergeTwoStates(stateA, stateB) {
    const a = sanitizeState(stateA);
    const b = sanitizeState(stateB);
    const out = createEmptyState();

    out.clearedAt = Math.max(a.clearedAt, b.clearedAt);

    Object.keys(a.deleted).forEach(function (id) {
      out.deleted[id] = a.deleted[id];
    });
    Object.keys(b.deleted).forEach(function (id) {
      out.deleted[id] = Math.max(out.deleted[id] || 0, b.deleted[id]);
    });

    function tryInsert(rec) {
      if (!rec || !rec.id) return;
      if (rec.startedAtMs <= out.clearedAt) return;
      if (out.deleted[rec.id] && out.deleted[rec.id] >= rec.startedAtMs) return;
      out.users[rec.id] = pickNewerRecord(out.users[rec.id], rec);
    }

    Object.keys(a.users).forEach(function (id) { tryInsert(a.users[id]); });
    Object.keys(b.users).forEach(function (id) { tryInsert(b.users[id]); });

    return out;
  }

  function applyStreamEventToState(state, evt) {
    if (!evt || typeof evt !== "object") return state;
    const next = sanitizeState(state);
    const ts = Number(evt.ts) || Date.now();

    if (evt.op === "clear") {
      next.clearedAt = Math.max(next.clearedAt, ts);
      Object.keys(next.users).forEach(function (id) {
        if ((next.users[id].startedAtMs || 0) <= next.clearedAt) {
          delete next.users[id];
        }
      });
      return next;
    }

    if (evt.op === "delete" && evt.id) {
      next.deleted[evt.id] = Math.max(next.deleted[evt.id] || 0, ts);
      delete next.users[evt.id];
      return next;
    }

    if (evt.op === "upsert" && evt.record && evt.record.id) {
      const rec = normalizeUserRecord(evt.record);
      if (rec.startedAtMs <= next.clearedAt) return next;
      if (next.deleted[rec.id] && next.deleted[rec.id] >= rec.startedAtMs) return next;
      next.users[rec.id] = pickNewerRecord(next.users[rec.id], rec);
      return next;
    }

    return next;
  }

  // Eski v1/v2 kayıtlarını v3 durumuna taşı
  function loadLocalState() {
    try {
      const rawV3 = localStorage.getItem(KEYS.stateV3);
      if (rawV3) {
        return sanitizeState(JSON.parse(rawV3));
      }

      const migratedState = createEmptyState();
      const rawV2 = localStorage.getItem(KEYS.usersV2);
      if (rawV2) {
        const arr = JSON.parse(rawV2);
        if (Array.isArray(arr)) {
          arr.forEach(function (item) {
            const norm = normalizeUserRecord(item);
            migratedState.users[norm.id] = norm;
          });
        }
      } else {
        const rawV1 = localStorage.getItem(KEYS.legacyLeaderboard);
        if (rawV1) {
          const legacyArr = JSON.parse(rawV1);
          if (Array.isArray(legacyArr)) {
            legacyArr.forEach(function (item, idx) {
              const secs = Number(item.seconds) || 0;
              const pen = Number(item.penalty) || 0;
              const norm = normalizeUserRecord({
                id: "legacy_" + idx + "_" + secs,
                name: item.name || "Dedektif",
                status: "solved",
                currentTab: 5,
                stageLabel: "Vaka Çözüldü",
                lockSolved: true,
                markedLogsCount: 3,
                seconds: secs,
                baseSeconds: Math.max(0, secs - pen),
                penalty: pen,
                wrongAttempts: pen > 0 ? Math.max(1, Math.round(pen / 15)) : 0,
                timeFormatted: item.timeFormatted || formatTime(secs)
              });
              migratedState.users[norm.id] = norm;
            });
          }
        }
      }

      localStorage.setItem(KEYS.stateV3, JSON.stringify(migratedState));
      return migratedState;
    } catch (e) {
      return createEmptyState();
    }
  }

  function saveLocalState(state, shouldBroadcast) {
    const clean = sanitizeState(state);
    try {
      localStorage.setItem(KEYS.stateV3, JSON.stringify(clean));
    } catch (e) {}

    if (shouldBroadcast !== false) {
      notifyListeners();
      if (broadcastChannel) {
        try {
          broadcastChannel.postMessage({ type: "users_updated", ts: Date.now() });
        } catch (e) {}
      }
    }
    return clean;
  }

  function stateToUserArray(state) {
    const clean = sanitizeState(state);
    return Object.keys(clean.users).map(function (id) {
      const u = clean.users[id];
      const effSec = getEffectiveSeconds(u);
      return Object.assign({}, u, {
        liveSeconds: effSec,
        liveTimeFormatted: formatTime(effSec)
      });
    });
  }

  function sortUsers(users, sortMode) {
    const list = (users || []).map(function (item) {
      const u = normalizeUserRecord(item);
      const effSec = getEffectiveSeconds(u);
      return Object.assign({}, u, {
        liveSeconds: effSec,
        liveTimeFormatted: u.status === "solved"
          ? (u.timeFormatted || formatTime(u.seconds))
          : formatTime(effSec)
      });
    });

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
        return (b.startedAtMs || 0) - (a.startedAtMs || 0);
      });
    }

    if (sortMode === "penalty") {
      return enriched.sort(function (a, b) {
        if (b.penalty !== a.penalty) return b.penalty - a.penalty;
        return (b.liveSeconds || b.seconds) - (a.liveSeconds || a.seconds);
      });
    }

    if (sortMode === "name") {
      return enriched.sort(function (a, b) {
        return a.name.localeCompare(b.name, "tr");
      });
    }

    // Varsayılan ("leaderboard"): Vakayı çözenler en düşük süreyle üstte, ardından aktif soruşturmadakiler
    return enriched.sort(function (a, b) {
      if (a.status !== b.status) {
        return a.status === "solved" ? -1 : 1;
      }
      if (a.status === "solved") {
        return (a.rank || 9999) - (b.rank || 9999);
      }
      return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
    });
  }

  // =========================================================
  // BULUT SENKRONİZASYON KATMANI (Canlı Akış + Kalıcı Depo)
  // =========================================================

  async function publishStreamEvent(eventPayload) {
    if (!CLOUD.liveStreamUrl || !CLOUD.liveStreamTopic) return false;
    const url = CLOUD.liveStreamUrl.replace(/\/+$/, "") + "/" + encodeURIComponent(CLOUD.liveStreamTopic);
    try {
      const res = await fetch(url, {
        method: "POST",
        // text/plain basit CORS isteği gönderir (OPTIONS preflight gecikmesini sıfırlar)
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
        body: JSON.stringify(eventPayload),
        keepalive: true
      });
      if (res.ok) lastConnectionMode = "cloud";
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  async function fetchStreamEvents() {
    if (!CLOUD.liveStreamUrl || !CLOUD.liveStreamTopic) return null;
    const url =
      CLOUD.liveStreamUrl.replace(/\/+$/, "") +
      "/" +
      encodeURIComponent(CLOUD.liveStreamTopic) +
      "/json?poll=1&since=0";
    try {
      const res = await fetch(url, { method: "GET", cache: "no-store" });
      if (!res.ok) return null;
      const text = await res.text();
      if (!text || !text.trim()) return [];
      const events = [];
      text.split("\n").forEach(function (line) {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
          const wrapper = JSON.parse(trimmed);
          if (wrapper && wrapper.event === "message" && wrapper.message) {
            const inner = JSON.parse(wrapper.message);
            if (inner && inner.op) {
              events.push(inner);
            }
          }
        } catch (e) {}
      });
      return events;
    } catch (e) {
      return null;
    }
  }

  async function fetchPersistentSnapshot() {
    if (!CLOUD.snapshotApiUrl || !CLOUD.snapshotObjectId) return null;
    const url =
      CLOUD.snapshotApiUrl.replace(/\/+$/, "") +
      "/" +
      encodeURIComponent(CLOUD.snapshotObjectId);
    try {
      const res = await fetch(url, { method: "GET", cache: "no-store" });
      if (!res.ok) return null;
      const payload = await res.json();
      if (payload && payload.data && typeof payload.data === "object") {
        return sanitizeState(payload.data);
      }
      return createEmptyState();
    } catch (e) {
      return null;
    }
  }

  async function pushPersistentSnapshot(stateToSave) {
    if (!CLOUD.snapshotApiUrl || !CLOUD.snapshotObjectId) return false;
    const url =
      CLOUD.snapshotApiUrl.replace(/\/+$/, "") +
      "/" +
      encodeURIComponent(CLOUD.snapshotObjectId);
    try {
      // Önce en güncel uzak görüntüyü oku ve birleştir (eşzamanlı kayıt kaybını önler)
      const remoteSnap = await fetchPersistentSnapshot();
      const merged = remoteSnap ? mergeTwoStates(remoteSnap, stateToSave) : sanitizeState(stateToSave);

      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "golgekapi_hastanesi_001_shared_users",
          data: {
            version: 3,
            clearedAt: merged.clearedAt,
            deleted: merged.deleted,
            users: merged.users
          }
        })
      });
      if (res.ok) {
        lastConnectionMode = "cloud";
        saveLocalState(merged, false);
      }
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  function scheduleSnapshotCheckpoint(immediate) {
    clearTimeout(snapshotCheckpointTimer);
    if (immediate) {
      pushPersistentSnapshot(loadLocalState());
    } else {
      snapshotCheckpointTimer = setTimeout(function () {
        pushPersistentSnapshot(loadLocalState());
      }, 1500);
    }
  }

  function startRealtimeSubscription() {
    if (getFirebaseBaseUrl()) return;
    if (!CLOUD.liveStreamUrl || !CLOUD.liveStreamTopic) return;
    if (typeof EventSource === "undefined" || sseSource) return;

    const sseUrl =
      CLOUD.liveStreamUrl.replace(/\/+$/, "") +
      "/" +
      encodeURIComponent(CLOUD.liveStreamTopic) +
      "/sse";

    try {
      sseSource = new EventSource(sseUrl);
      sseSource.onmessage = function (ev) {
        if (!ev || !ev.data) return;
        try {
          const wrapper = JSON.parse(ev.data);
          if (wrapper && wrapper.event === "message" && wrapper.message) {
            const inner = JSON.parse(wrapper.message);
            if (inner && inner.op) {
              lastConnectionMode = "cloud";
              const updated = applyStreamEventToState(loadLocalState(), inner);
              saveLocalState(updated, true);
            }
          }
        } catch (e) {}
      };
      sseSource.onerror = function () {
        // Tarayıcı EventSource bağlantısını otomatik yeniden dener
      };
    } catch (e) {}
  }

  function stopRealtimeSubscription() {
    if (sseSource) {
      try {
        sseSource.close();
      } catch (e) {}
      sseSource = null;
    }
  }

  // =========================================================
  // ANA OKUMA / YAZMA / SİLME METOTLARI
  // =========================================================

  async function fetchUsers(sortMode) {
    const fbBase = getFirebaseBaseUrl();
    if (fbBase) {
      const endpoint = fbBase + "/" + getFirebaseCollection() + ".json";
      try {
        const res = await fetch(endpoint, { method: "GET", cache: "no-store" });
        if (!res.ok) throw new Error("Firebase HTTP " + res.status);
        const data = await res.json();
        const fbState = createEmptyState();
        if (data && typeof data === "object") {
          Object.keys(data).forEach(function (key) {
            const norm = normalizeUserRecord(Object.assign({ id: key }, data[key]));
            fbState.users[norm.id] = norm;
          });
        }
        lastConnectionMode = "firebase";
        saveLocalState(fbState, false);
        return sortUsers(stateToUserArray(fbState), sortMode || "leaderboard");
      } catch (err) {
        console.warn("[UserStore] Firebase okuma hatası, önbellek kullanılıyor:", err);
        return sortUsers(stateToUserArray(loadLocalState()), sortMode || "leaderboard");
      }
    }

    if (!hasDefaultCloudRelay()) {
      return sortUsers(stateToUserArray(loadLocalState()), sortMode || "leaderboard");
    }

    // Kalıcı bulut kaydı ve canlı olay akışını paralel çek ve yerel durumla birleştir
    const results = await Promise.allSettled([
      fetchPersistentSnapshot(),
      fetchStreamEvents()
    ]);

    const snapState = results[0].status === "fulfilled" ? results[0].value : null;
    const streamEvents = results[1].status === "fulfilled" ? results[1].value : null;

    if (!snapState && !streamEvents) {
      lastConnectionMode = "local";
      return sortUsers(stateToUserArray(loadLocalState()), sortMode || "leaderboard");
    }

    lastConnectionMode = "cloud";
    let combined = snapState ? sanitizeState(snapState) : createEmptyState();

    if (Array.isArray(streamEvents)) {
      streamEvents.forEach(function (ev) {
        combined = applyStreamEventToState(combined, ev);
      });
    }

    // Bu cihazda yeni oluşturulmuş yerel kayıtları da koru (clearedAt / deleted kurallarına uyarak)
    const localNow = loadLocalState();
    combined = mergeTwoStates(combined, localNow);

    saveLocalState(combined, false);
    return sortUsers(stateToUserArray(combined), sortMode || "leaderboard");
  }

  async function upsertUser(partialOrFullRecord, options) {
    const opts = options || {};
    const localState = loadLocalState();
    const id = String((partialOrFullRecord && partialOrFullRecord.id) || generateSessionId());
    const existing = localState.users[id] || null;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const mergedRecord = normalizeUserRecord(
      Object.assign({}, existing || {}, partialOrFullRecord, {
        id: id,
        startedAt: (existing && existing.startedAt) || (partialOrFullRecord && partialOrFullRecord.startedAt) || nowIso,
        startedAtMs: (existing && existing.startedAtMs) || (partialOrFullRecord && partialOrFullRecord.startedAtMs) || nowMs,
        updatedAt: nowIso,
        updatedAtMs: nowMs
      })
    );

    localState.users[id] = mergedRecord;
    delete localState.deleted[id];
    saveLocalState(localState, true);

    const fbBase = getFirebaseBaseUrl();
    if (fbBase) {
      const endpoint = fbBase + "/" + getFirebaseCollection() + "/" + encodeURIComponent(id) + ".json";
      try {
        await fetch(endpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mergedRecord),
          keepalive: true
        });
        lastConnectionMode = "firebase";
      } catch (e) {}
      return mergedRecord;
    }

    if (hasDefaultCloudRelay() && opts.localOnly !== true) {
      const isMilestone = mergedRecord.status === "solved" || opts.immediate === true;
      if (isMilestone) {
        clearTimeout(snapshotCheckpointTimer);
        await Promise.allSettled([
          publishStreamEvent({ op: "upsert", ts: nowMs, record: mergedRecord }),
          pushPersistentSnapshot(localState)
        ]);
      } else {
        await publishStreamEvent({
          op: "upsert",
          ts: nowMs,
          record: mergedRecord
        });
        scheduleSnapshotCheckpoint(false);
      }
    }

    return mergedRecord;
  }

  async function deleteUser(userId) {
    const nowMs = Date.now();
    const next = applyStreamEventToState(loadLocalState(), {
      op: "delete",
      id: userId,
      ts: nowMs
    });
    saveLocalState(next, true);

    const fbBase = getFirebaseBaseUrl();
    if (fbBase) {
      const endpoint = fbBase + "/" + getFirebaseCollection() + "/" + encodeURIComponent(userId) + ".json";
      try {
        await fetch(endpoint, { method: "DELETE" });
      } catch (e) {}
      return;
    }

    if (hasDefaultCloudRelay()) {
      await publishStreamEvent({ op: "delete", id: userId, ts: nowMs });
      await pushPersistentSnapshot(next);
    }
  }

  async function clearAllUsers() {
    const nowMs = Date.now();
    try {
      localStorage.removeItem(KEYS.usersV2);
      localStorage.removeItem(KEYS.legacyLeaderboard);
    } catch (e) {}

    const clearedState = createEmptyState();
    clearedState.clearedAt = nowMs;
    saveLocalState(clearedState, true);

    const fbBase = getFirebaseBaseUrl();
    if (fbBase) {
      const endpoint = fbBase + "/" + getFirebaseCollection() + ".json";
      try {
        await fetch(endpoint, { method: "DELETE" });
      } catch (e) {}
      return;
    }

    if (hasDefaultCloudRelay()) {
      await publishStreamEvent({ op: "clear", ts: nowMs });
      if (CLOUD.snapshotApiUrl && CLOUD.snapshotObjectId) {
        const url =
          CLOUD.snapshotApiUrl.replace(/\/+$/, "") +
          "/" +
          encodeURIComponent(CLOUD.snapshotObjectId);
        try {
          await fetch(url, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: "golgekapi_hastanesi_001_shared_users",
              data: { version: 3, clearedAt: nowMs, deleted: {}, users: {} }
            })
          });
        } catch (e) {}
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
    if (!e.key || e.key === KEYS.stateV3 || e.key === CLOUD_OVERRIDE_KEY) {
      notifyListeners();
    }
  });

  if (broadcastChannel) {
    broadcastChannel.onmessage = function () {
      notifyListeners();
    };
  }

  // Güvenlik: Gerçek zamanlı liste dinleyicisi oyuncu sayfasında başlatılmaz;
  // yalnızca Admin şifresi doğrulandıktan sonra admin.js tarafından başlatılır.

  window.UserStore = {
    escapeHtml: escapeHtml,
    formatTime: formatTime,
    generateSessionId: generateSessionId,
    isCloudEnabled: isCloudEnabled,
    getSyncModeInfo: getSyncModeInfo,
    getCloudBaseUrl: getFirebaseBaseUrl,
    setCloudUrlOverride: setCloudUrlOverride,
    getCloudUrlOverride: getCloudUrlOverride,
    startRealtimeSubscription: startRealtimeSubscription,
    stopRealtimeSubscription: stopRealtimeSubscription,
    getLocalUsers: function (sortMode) {
      return sortUsers(stateToUserArray(loadLocalState()), sortMode || "leaderboard");
    },
    fetchUsers: fetchUsers,
    upsertUser: upsertUser,
    deleteUser: deleteUser,
    clearAllUsers: clearAllUsers,
    sortUsers: sortUsers,
    subscribe: subscribe
  };
})();
