/**
 * Güvenli Admin Kullanıcı & Skor Takip Paneli Mantığı (admin.html)
 *
 * Güvenlik Mimarisi:
 * - Şifre açık metin olarak hiçbir dosyada bulunmaz; 10.000 turlu tuzlanmış (salted) SHA-256 ile doğrulanır.
 * - Doğrulama gerçekleşmeden bulut bağlantısı açılmaz, veriler çekilmez ve DOM'a yazılmaz
 *   (Tarayıcı geliştirici araçlarından gizli katmanı açmak tabloyu veya verileri göstermez).
 * - Oturum anahtarı olarak türetilmiş kriptografik jeton (token) kullanılır; sahte değerle atlanamaz.
 * - Art arda hatalı giriş denemelerine karşı geçici kilitleme (brute-force koruması) uygulanır.
 */
(function () {
  const AUTH_TOKEN_KEY = "golgekapi_001_admin_token_v2";
  const LOCKOUT_STORAGE_KEY = "golgekapi_001_admin_lockout_v2";

  let isAuthenticated = false;
  let cachedUsers = [];
  let statusFilter = "all"; // "all" | "solved" | "investigating"
  let searchQuery = "";
  let sortMode = "leaderboard";
  let isAutoRefresh = true;
  let pollTimer = null;
  let liveTickTimer = null;
  let unsubscribeStore = null;
  let lockoutCountdownTimer = null;

  // =========================================================
  // SAF JS UTF-8 SHA-256 & SABİT ZAMANLI DOĞRULAMA MOTORU
  // (HTTPS, HTTP ve yerel file:// ortamlarının tamamında çalışır)
  // =========================================================
  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function utf8ToBytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(str);
    }
    const utf8 = unescape(encodeURIComponent(str));
    const arr = new Uint8Array(utf8.length);
    for (let i = 0; i < utf8.length; i++) {
      arr[i] = utf8.charCodeAt(i);
    }
    return arr;
  }

  function rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  function sha256Hex(inputStr) {
    const msg = utf8ToBytes(String(inputStr));
    const bitLenHi = Math.floor((msg.length * 8) / 0x100000000);
    const bitLenLo = (msg.length * 8) >>> 0;

    const padLen = ((msg.length + 9 + 63) & ~63);
    const buf = new Uint8Array(padLen);
    buf.set(msg);
    buf[msg.length] = 0x80;

    const view = new DataView(buf.buffer);
    view.setUint32(padLen - 8, bitLenHi, false);
    view.setUint32(padLen - 4, bitLenLo, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

    const w = new Uint32Array(64);

    for (let offset = 0; offset < padLen; offset += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;

      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
      h5 = (h5 + f) >>> 0;
      h6 = (h6 + g) >>> 0;
      h7 = (h7 + h) >>> 0;
    }

    return [h0, h1, h2, h3, h4, h5, h6, h7]
      .map(function (v) { return v.toString(16).padStart(8, "0"); })
      .join("");
  }

  function constantTimeEqual(a, b) {
    const strA = String(a || "");
    const strB = String(b || "");
    if (strA.length !== strB.length || strA.length === 0) return false;
    let diff = 0;
    for (let i = 0; i < strA.length; i++) {
      diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
    }
    return diff === 0;
  }

  function getAuthConfig() {
    const cfg = (window.GK_CONFIG && window.GK_CONFIG.adminAuth) || {};
    return {
      salt: String(cfg.salt || ""),
      rounds: Math.max(1, Number(cfg.rounds) || 10000),
      verifier: String(cfg.verifier || ""),
      maxAttempts: Math.max(3, Number(cfg.maxAttempts) || 5),
      lockoutSeconds: Math.max(10, Number(cfg.lockoutSeconds) || 30)
    };
  }

  function deriveTokenFromPassword(password) {
    const auth = getAuthConfig();
    if (!auth.salt || !auth.verifier) return "";
    let digest = sha256Hex(auth.salt + ":" + password);
    for (let i = 1; i < auth.rounds; i++) {
      digest = sha256Hex(digest + ":" + auth.salt);
    }
    return digest;
  }

  function isValidSessionToken(token) {
    const auth = getAuthConfig();
    if (!token || !auth.verifier) return false;
    const candidateVerifier = sha256Hex("gk_admin_v1:" + token);
    return constantTimeEqual(candidateVerifier, auth.verifier);
  }

  // =========================================================
  // HATALI GİRİŞ DENEMESİ KİLİDİ (BRUTE-FORCE KORUMASI)
  // =========================================================
  function getLockoutState() {
    try {
      const raw = localStorage.getItem(LOCKOUT_STORAGE_KEY);
      if (!raw) return { attempts: 0, lockedUntil: 0 };
      const parsed = JSON.parse(raw);
      return {
        attempts: Number(parsed.attempts) || 0,
        lockedUntil: Number(parsed.lockedUntil) || 0
      };
    } catch (e) {
      return { attempts: 0, lockedUntil: 0 };
    }
  }

  function saveLockoutState(attempts, lockedUntil) {
    try {
      localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify({
        attempts: attempts,
        lockedUntil: lockedUntil
      }));
    } catch (e) {}
  }

  function clearLockoutState() {
    try {
      localStorage.removeItem(LOCKOUT_STORAGE_KEY);
    } catch (e) {}
  }

  function updateLockoutUI() {
    clearInterval(lockoutCountdownTimer);
    const state = getLockoutState();
    const errEl = document.getElementById("adminPinError");
    const btn = document.getElementById("adminLoginBtn");
    const input = document.getElementById("adminPinInput");

    const remainingMs = state.lockedUntil - Date.now();
    if (remainingMs <= 0) {
      if (btn) btn.disabled = false;
      if (input) input.disabled = false;
      return false;
    }

    function tick() {
      const remSec = Math.ceil((state.lockedUntil - Date.now()) / 1000);
      if (remSec <= 0) {
        clearInterval(lockoutCountdownTimer);
        saveLockoutState(0, 0);
        if (btn) btn.disabled = false;
        if (input) input.disabled = false;
        if (errEl) errEl.classList.add("hidden");
        return;
      }
      if (btn) btn.disabled = true;
      if (input) input.disabled = true;
      if (errEl) {
        errEl.textContent = "Çok fazla hatalı giriş denemesi. Lütfen " + remSec + " saniye bekleyin.";
        errEl.classList.remove("hidden");
      }
    }

    tick();
    lockoutCountdownTimer = setInterval(tick, 500);
    return true;
  }

  // =========================================================
  // OTURUM YÖNETİMİ VE GİRİŞ / ÇIKIŞ
  // =========================================================
  function togglePasswordVisibility() {
    const input = document.getElementById("adminPinInput");
    const btn = document.getElementById("togglePwdBtn");
    if (!input) return;
    if (input.type === "password") {
      input.type = "text";
      if (btn) btn.textContent = "🙈";
    } else {
      input.type = "password";
      if (btn) btn.textContent = "👁️";
    }
  }

  function applyUnlockedView() {
    const gate = document.getElementById("adminPinGate");
    const main = document.getElementById("adminMainContent");
    const authedControls = document.getElementById("adminAuthedControls");

    if (gate) gate.classList.add("hidden");
    if (main) main.classList.remove("hidden");
    if (authedControls) {
      authedControls.classList.remove("hidden");
      authedControls.classList.add("flex");
    }
  }

  function applyLockedView() {
    const gate = document.getElementById("adminPinGate");
    const main = document.getElementById("adminMainContent");
    const authedControls = document.getElementById("adminAuthedControls");
    const tbody = document.getElementById("adminUsersTableBody");
    const input = document.getElementById("adminPinInput");

    if (main) main.classList.add("hidden");
    if (authedControls) {
      authedControls.classList.add("hidden");
      authedControls.classList.remove("flex");
    }
    if (tbody) tbody.innerHTML = "";
    if (input) {
      input.value = "";
      input.type = "password";
    }
    if (gate) gate.classList.remove("hidden");
  }

  function lockAdminSession() {
    isAuthenticated = false;
    cachedUsers = [];
    clearInterval(pollTimer);
    clearInterval(liveTickTimer);
    if (unsubscribeStore) {
      unsubscribeStore();
      unsubscribeStore = null;
    }
    if (window.UserStore && window.UserStore.stopRealtimeSubscription) {
      window.UserStore.stopRealtimeSubscription();
    }
    try {
      sessionStorage.removeItem(AUTH_TOKEN_KEY);
    } catch (e) {}
    applyLockedView();
  }

  function handleAdminPinSubmit(event) {
    event.preventDefault();
    if (updateLockoutUI()) return;

    const input = document.getElementById("adminPinInput");
    const err = document.getElementById("adminPinError");
    const card = document.getElementById("adminPinCard");
    const entered = input ? input.value : "";

    const token = deriveTokenFromPassword(entered);
    if (isValidSessionToken(token)) {
      isAuthenticated = true;
      clearLockoutState();
      try {
        sessionStorage.setItem(AUTH_TOKEN_KEY, token);
      } catch (e) {}
      if (err) err.classList.add("hidden");
      if (input) input.value = "";
      applyUnlockedView();
      startAuthenticatedDashboard();
    } else {
      const auth = getAuthConfig();
      const lockState = getLockoutState();
      const nextAttempts = lockState.attempts + 1;

      if (nextAttempts >= auth.maxAttempts) {
        const until = Date.now() + auth.lockoutSeconds * 1000;
        saveLockoutState(nextAttempts, until);
        updateLockoutUI();
      } else {
        saveLockoutState(nextAttempts, 0);
        const left = auth.maxAttempts - nextAttempts;
        if (err) {
          err.textContent = "Hatalı yönetici şifresi. (Kalan deneme hakkı: " + left + ")";
          err.classList.remove("hidden");
        }
      }

      if (card) {
        card.classList.remove("shake-animate");
        void card.offsetWidth;
        card.classList.add("shake-animate");
      }
    }
  }

  // =========================================================
  // YETKİLİ YÖNETİCİ PANELİ VERİ VE TABLO İŞLEMLERİ
  // =========================================================
  function formatClockTime(isoStr) {
    if (!isoStr) return "--:--:--";
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return "--:--:--";
      return d.toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
    } catch (e) {
      return "--:--:--";
    }
  }

  function updateSyncBadgeUI() {
    if (!isAuthenticated) return;
    const badge = document.getElementById("syncModeBadge");
    if (!badge) return;

    const info = window.UserStore.getSyncModeInfo
      ? window.UserStore.getSyncModeInfo()
      : { mode: window.UserStore.isCloudEnabled() ? "cloud" : "local", label: "Canlı Senkron" };

    if (info.mode === "firebase" || info.mode === "cloud") {
      badge.textContent = "🟢 " + info.label;
      badge.className = "px-2.5 sm:px-3 py-1.5 rounded-lg border border-emerald-700/80 bg-emerald-950/50 font-mono-doc text-[11px] sm:text-xs text-emerald-300";
    } else {
      badge.textContent = "🟡 " + info.label;
      badge.className = "px-2.5 sm:px-3 py-1.5 rounded-lg border border-amber-700/70 bg-amber-950/40 font-mono-doc text-[11px] sm:text-xs text-amber-300";
    }

    const input = document.getElementById("cloudUrlInput");
    if (input && document.activeElement !== input) {
      input.value = window.UserStore.getCloudBaseUrl() || "";
    }
  }

  function updateFilterButtonsUI() {
    document.querySelectorAll("[data-admin-filter]").forEach(function (btn) {
      const val = btn.getAttribute("data-admin-filter");
      if (val === statusFilter) {
        btn.className = "px-3 py-1.5 rounded-xl font-mono-doc text-xs font-bold bg-red-800 text-white border border-red-500/70 cursor-pointer transition";
      } else {
        btn.className = "px-3 py-1.5 rounded-xl font-mono-doc text-xs text-zinc-400 bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 cursor-pointer transition";
      }
    });
  }

  function updateStatsCards(users) {
    if (!isAuthenticated) return;
    const total = users.length;
    const solvedList = users.filter(function (u) { return u.status === "solved"; });
    const solvedCount = solvedList.length;
    const activeCount = total - solvedCount;
    const completionPct = total > 0 ? Math.round((solvedCount / total) * 100) : 0;

    document.getElementById("statTotalUsers").textContent = String(total);
    document.getElementById("statSolvedUsers").textContent = String(solvedCount);
    document.getElementById("statActiveUsers").textContent = String(activeCount);
    document.getElementById("statCompletionRate").textContent = "Tamamlama oranı: %" + completionPct;
    document.getElementById("statLastUpdated").textContent =
      "Son güncelleme: " + formatClockTime(new Date().toISOString());

    if (solvedCount > 0) {
      const minSec = Math.min.apply(null, solvedList.map(function (u) { return u.seconds; }));
      const sumSec = solvedList.reduce(function (acc, u) { return acc + u.seconds; }, 0);
      const avgSec = Math.round(sumSec / solvedCount);
      document.getElementById("statBestTime").textContent = window.UserStore.formatTime(minSec);
      document.getElementById("statAvgTime").textContent =
        "Ortalama çözüm: " + window.UserStore.formatTime(avgSec);
    } else {
      document.getElementById("statBestTime").textContent = "--:--";
      document.getElementById("statAvgTime").textContent = "Ortalama çözüm: --:--";
    }
  }

  function getFilteredAndSortedUsers() {
    if (!isAuthenticated) return [];
    const sorted = window.UserStore.sortUsers(cachedUsers, sortMode);
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");

    return sorted.filter(function (u) {
      if (statusFilter === "solved" && u.status !== "solved") return false;
      if (statusFilter === "investigating" && u.status === "solved") return false;
      if (q && !u.name.toLocaleLowerCase("tr-TR").includes(q)) return false;
      return true;
    });
  }

  function renderTable() {
    if (!isAuthenticated) return;
    updateSyncBadgeUI();
    updateFilterButtonsUI();
    updateStatsCards(cachedUsers);

    const rows = getFilteredAndSortedUsers();
    const tbody = document.getElementById("adminUsersTableBody");
    const countLabel = document.getElementById("adminShowingCount");

    countLabel.textContent =
      rows.length + " katılımcı görüntüleniyor (Toplam: " + cachedUsers.length + ")";

    if (rows.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="8" class="py-12 px-4 text-center font-mono-doc text-xs sm:text-sm text-zinc-500">' +
          "Henüz katılımcı kaydı bulunmuyor. Telefon veya bilgisayardan oyuna giren herkes burada anlık listelenir." +
        "</td></tr>";
      return;
    }

    const esc = window.UserStore.escapeHtml;
    const badgeStyles = [
      "bg-amber-500/20 text-amber-300 border-amber-500/50",
      "bg-zinc-400/20 text-zinc-200 border-zinc-400/50",
      "bg-orange-700/20 text-orange-300 border-orange-600/50",
      "bg-zinc-900 text-zinc-400 border-zinc-800"
    ];

    tbody.innerHTML = rows.map(function (u) {
      const isSolved = u.status === "solved";

      let rankHtml;
      if (isSolved && u.rank) {
        const cls = badgeStyles[Math.min(u.rank - 1, 3)];
        rankHtml =
          '<span class="inline-flex w-8 h-8 items-center justify-center rounded-lg border font-mono-doc text-xs font-bold ' + cls + '">' +
            "#" + u.rank +
          "</span>";
      } else {
        rankHtml =
          '<span class="inline-flex w-8 h-8 items-center justify-center rounded-lg border border-amber-700/50 bg-amber-950/30 font-mono-doc text-xs text-amber-400">' +
            "⏳" +
          "</span>";
      }

      const statusBadge = isSolved
        ? '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-950/60 border border-emerald-700/70 font-mono-doc text-xs text-emerald-300 whitespace-nowrap">✓ Vakayı Çözdü</span>'
        : '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-950/50 border border-amber-700/60 font-mono-doc text-xs text-amber-300 whitespace-nowrap">⏳ ' + esc(u.stageLabel || "Dosya 01") + "</span>";

      const lockInfo = u.lockSolved
        ? '<span class="text-emerald-400">🔓 Kilit Açık</span>'
        : '<span class="text-zinc-500">🔒 Kilitli</span>';

      const progressHtml =
        '<div class="font-mono-doc text-xs space-y-0.5 whitespace-nowrap">' +
          "<div>" + lockInfo + "</div>" +
          '<div class="text-zinc-500">İşaretli Log: ' + u.markedLogsCount + "/3</div>" +
        "</div>";

      const shownTime = isSolved
        ? (u.timeFormatted || window.UserStore.formatTime(u.seconds))
        : (u.liveTimeFormatted || u.timeFormatted || window.UserStore.formatTime(u.seconds));

      const netSec = isSolved
        ? u.baseSeconds
        : Math.max(0, (u.liveSeconds || u.seconds) - u.penalty);

      const timeHtml =
        '<div class="font-mono-doc whitespace-nowrap">' +
          '<div class="font-bold text-sm ' + (isSolved ? "text-white" : "text-zinc-300") + '">' +
            esc(shownTime) +
          "</div>" +
          '<div class="text-[11px] text-zinc-500">Net: ' + window.UserStore.formatTime(netSec) + "</div>" +
        "</div>";

      const penaltyHtml = u.penalty > 0
        ? '<div class="font-mono-doc whitespace-nowrap">' +
            '<span class="px-2 py-0.5 rounded bg-red-950/70 border border-red-800/70 text-xs text-red-300 font-bold">+' + u.penalty + " sn</span>" +
            '<div class="text-[11px] text-zinc-500 mt-0.5">' + u.wrongAttempts + " hatalı deneme</div>" +
          "</div>"
        : '<span class="font-mono-doc text-xs text-emerald-400/90 whitespace-nowrap">Kusursuz (0 sn)</span>';

      const timestampsHtml =
        '<div class="font-mono-doc text-xs text-zinc-400 whitespace-nowrap">' +
          "<div>Giriş: " + formatClockTime(u.startedAt) + "</div>" +
          (isSolved
            ? '<div class="text-emerald-400/90">Bitiş: ' + formatClockTime(u.completedAt) + "</div>"
            : '<div class="text-zinc-600">Son iz: ' + formatClockTime(u.updatedAt) + "</div>") +
        "</div>";

      return (
        '<tr class="hover:bg-zinc-900/50 transition">' +
          '<td class="py-3 px-3 sm:px-4">' + rankHtml + "</td>" +
          '<td class="py-3 px-3 sm:px-4 font-semibold text-white whitespace-nowrap">' + esc(u.name) + "</td>" +
          '<td class="py-3 px-3 sm:px-4">' + statusBadge + "</td>" +
          '<td class="py-3 px-3 sm:px-4">' + progressHtml + "</td>" +
          '<td class="py-3 px-3 sm:px-4">' + timeHtml + "</td>" +
          '<td class="py-3 px-3 sm:px-4">' + penaltyHtml + "</td>" +
          '<td class="py-3 px-3 sm:px-4">' + timestampsHtml + "</td>" +
          '<td class="py-3 px-3 sm:px-4 text-right">' +
            '<button type="button" onclick="removeSingleUser(\'' + esc(u.id) + '\')" ' +
              'class="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-red-950 border border-zinc-800 hover:border-red-800 font-mono-doc text-xs text-zinc-400 hover:text-red-300 cursor-pointer transition">' +
              "Sil" +
            "</button>" +
          "</td>" +
        "</tr>"
      );
    }).join("");
  }

  async function refreshAdminData() {
    if (!isAuthenticated) return;
    cachedUsers = await window.UserStore.fetchUsers(sortMode);
    renderTable();
  }

  function startPolling() {
    clearInterval(pollTimer);
    if (isAuthenticated && isAutoRefresh) {
      pollTimer = setInterval(refreshAdminData, 5000);
    }
  }

  function toggleAutoRefresh() {
    if (!isAuthenticated) return;
    isAutoRefresh = !isAutoRefresh;
    const btn = document.getElementById("autoRefreshBtn");
    if (isAutoRefresh) {
      btn.textContent = "● Canlı: Açık (5sn)";
      btn.className = "px-3 py-2 rounded-xl bg-emerald-950/50 border border-emerald-700/70 font-mono-doc text-xs text-emerald-300 cursor-pointer transition";
      refreshAdminData();
    } else {
      btn.textContent = "○ Canlı: Duraklatıldı";
      btn.className = "px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 font-mono-doc text-xs text-zinc-400 cursor-pointer transition";
    }
    startPolling();
  }

  function setAdminFilter(filter) {
    if (!isAuthenticated) return;
    statusFilter = filter || "all";
    renderTable();
  }

  function handleAdminSearch() {
    if (!isAuthenticated) return;
    const input = document.getElementById("adminSearchInput");
    searchQuery = input ? input.value : "";
    renderTable();
  }

  function handleAdminSortChange() {
    if (!isAuthenticated) return;
    const sel = document.getElementById("adminSortSelect");
    sortMode = sel ? sel.value : "leaderboard";
    renderTable();
  }

  async function removeSingleUser(userId) {
    if (!isAuthenticated) return;
    const target = cachedUsers.find(function (u) { return u.id === userId; });
    const label = target ? target.name : userId;
    if (!window.confirm('"' + label + '" adlı katılımcı kaydını silmek istediğinize emin misiniz?')) {
      return;
    }
    await window.UserStore.deleteUser(userId);
    await refreshAdminData();
  }

  async function confirmClearAllUsers() {
    if (!isAuthenticated) return;
    if (cachedUsers.length === 0) return;
    if (!window.confirm("Tüm katılımcı ve skor listesini kalıcı olarak sıfırlamak istediğinize emin misiniz?")) {
      return;
    }
    await window.UserStore.clearAllUsers();
    await refreshAdminData();
  }

  function exportUsersToCSV() {
    if (!isAuthenticated) return;
    const rows = getFilteredAndSortedUsers();
    if (rows.length === 0) {
      window.alert("Dışa aktarılacak katılımcı kaydı bulunmuyor.");
      return;
    }

    const headers = [
      "Sıra",
      "Katılımcı Adı",
      "Durum",
      "Aşama",
      "Toplam Süre",
      "Toplam Saniye",
      "Net Süre (sn)",
      "Ceza Süresi (sn)",
      "Hatalı Deneme",
      "Dosya 04 Kilidi",
      "İşaretli Kanıt Sayısı",
      "Giriş Zamanı",
      "Bitiş Zamanı"
    ];

    function csvCell(val) {
      const s = String(val === null || val === undefined ? "" : val).replace(/"/g, '""');
      return '"' + s + '"';
    }

    const lines = [headers.map(csvCell).join(";")];
    rows.forEach(function (u) {
      const totalSecs = u.status === "solved" ? u.seconds : (u.liveSeconds || u.seconds);
      lines.push([
        u.rank ? u.rank : "-",
        u.name,
        u.status === "solved" ? "Vakayı Çözdü" : "Soruşturmada",
        u.stageLabel,
        u.status === "solved" ? u.timeFormatted : (u.liveTimeFormatted || u.timeFormatted),
        totalSecs,
        Math.max(0, totalSecs - u.penalty),
        u.penalty,
        u.wrongAttempts,
        u.lockSolved ? "Açıldı" : "Kilitli",
        u.markedLogsCount,
        u.startedAt || "",
        u.completedAt || ""
      ].map(csvCell).join(";"));
    });

    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateTag = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = "golgekapi-katilimci-listesi-" + dateTag + ".csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function toggleCloudConfigPanel() {
    if (!isAuthenticated) return;
    const panel = document.getElementById("cloudConfigPanel");
    if (!panel) return;
    panel.classList.toggle("hidden");
    updateSyncBadgeUI();
  }

  async function saveCloudUrlFromAdmin(event) {
    event.preventDefault();
    if (!isAuthenticated) return;
    const input = document.getElementById("cloudUrlInput");
    const val = input ? input.value.trim() : "";
    window.UserStore.setCloudUrlOverride(val);
    updateSyncBadgeUI();
    await refreshAdminData();
  }

  async function clearCloudUrlFromAdmin() {
    if (!isAuthenticated) return;
    window.UserStore.setCloudUrlOverride("");
    const input = document.getElementById("cloudUrlInput");
    if (input) input.value = "";
    updateSyncBadgeUI();
    await refreshAdminData();
  }

  function startAuthenticatedDashboard() {
    if (!isAuthenticated) return;
    if (window.UserStore.startRealtimeSubscription) {
      window.UserStore.startRealtimeSubscription();
    }

    cachedUsers = window.UserStore.getLocalUsers(sortMode);
    renderTable();
    refreshAdminData();
    startPolling();

    if (unsubscribeStore) unsubscribeStore();
    unsubscribeStore = window.UserStore.subscribe(function () {
      if (!isAuthenticated) return;
      cachedUsers = window.UserStore.getLocalUsers(sortMode);
      renderTable();
    });

    clearInterval(liveTickTimer);
    liveTickTimer = setInterval(function () {
      if (isAuthenticated && isAutoRefresh && cachedUsers.some(function (u) { return u.status !== "solved"; })) {
        cachedUsers = window.UserStore.getLocalUsers(sortMode);
        renderTable();
      }
    }, 1000);
  }

  document.addEventListener("DOMContentLoaded", function () {
    updateLockoutUI();

    // Mevcut sekme oturumunda doğrulanmış kriptografik jeton var mı kontrol et
    let savedToken = "";
    try {
      savedToken = sessionStorage.getItem(AUTH_TOKEN_KEY) || "";
    } catch (e) {}

    if (savedToken && isValidSessionToken(savedToken)) {
      isAuthenticated = true;
      applyUnlockedView();
      startAuthenticatedDashboard();
    } else {
      isAuthenticated = false;
      applyLockedView();
    }
  });

  window.setAdminFilter = setAdminFilter;
  window.handleAdminSearch = handleAdminSearch;
  window.handleAdminSortChange = handleAdminSortChange;
  window.toggleAutoRefresh = toggleAutoRefresh;
  window.refreshAdminData = refreshAdminData;
  window.removeSingleUser = removeSingleUser;
  window.confirmClearAllUsers = confirmClearAllUsers;
  window.exportUsersToCSV = exportUsersToCSV;
  window.toggleCloudConfigPanel = toggleCloudConfigPanel;
  window.saveCloudUrlFromAdmin = saveCloudUrlFromAdmin;
  window.clearCloudUrlFromAdmin = clearCloudUrlFromAdmin;
  window.handleAdminPinSubmit = handleAdminPinSubmit;
  window.togglePasswordVisibility = togglePasswordVisibility;
  window.lockAdminSession = lockAdminSession;
})();
