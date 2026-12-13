/**
 * Admin Kullanıcı & Skor Takip Paneli Mantığı (admin.html)
 */
(function () {
  const PIN_SESSION_KEY = "golgekapi_001_admin_unlocked";
  let cachedUsers = [];
  let statusFilter = "all"; // "all" | "solved" | "investigating"
  let searchQuery = "";
  let sortMode = "leaderboard";
  let isAutoRefresh = true;
  let pollTimer = null;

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
    const badge = document.getElementById("syncModeBadge");
    if (!badge) return;

    const info = window.UserStore.getSyncModeInfo
      ? window.UserStore.getSyncModeInfo()
      : { mode: window.UserStore.isCloudEnabled() ? "cloud" : "local", label: "Canlı Senkron" };

    if (info.mode === "firebase" || info.mode === "cloud") {
      badge.textContent = "🟢 " + info.label;
      badge.className = "px-3 py-1.5 rounded-lg border border-emerald-700/80 bg-emerald-950/50 font-mono-doc text-xs text-emerald-300";
    } else {
      badge.textContent = "🟡 " + info.label;
      badge.className = "px-3 py-1.5 rounded-lg border border-amber-700/70 bg-amber-950/40 font-mono-doc text-xs text-amber-300";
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
    cachedUsers = await window.UserStore.fetchUsers(sortMode);
    renderTable();
  }

  function startPolling() {
    clearInterval(pollTimer);
    if (isAutoRefresh) {
      pollTimer = setInterval(refreshAdminData, 5000);
    }
  }

  function toggleAutoRefresh() {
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
    statusFilter = filter || "all";
    renderTable();
  }

  function handleAdminSearch() {
    const input = document.getElementById("adminSearchInput");
    searchQuery = input ? input.value : "";
    renderTable();
  }

  function handleAdminSortChange() {
    const sel = document.getElementById("adminSortSelect");
    sortMode = sel ? sel.value : "leaderboard";
    renderTable();
  }

  async function removeSingleUser(userId) {
    const target = cachedUsers.find(function (u) { return u.id === userId; });
    const label = target ? target.name : userId;
    if (!window.confirm('"' + label + '" adlı katılımcı kaydını silmek istediğinize emin misiniz?')) {
      return;
    }
    await window.UserStore.deleteUser(userId);
    await refreshAdminData();
  }

  async function confirmClearAllUsers() {
    if (cachedUsers.length === 0) return;
    if (!window.confirm("Tüm katılımcı ve skor listesini kalıcı olarak sıfırlamak istediğinize emin misiniz?")) {
      return;
    }
    await window.UserStore.clearAllUsers();
    await refreshAdminData();
  }

  function exportUsersToCSV() {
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
    const panel = document.getElementById("cloudConfigPanel");
    if (!panel) return;
    panel.classList.toggle("hidden");
    updateSyncBadgeUI();
  }

  async function saveCloudUrlFromAdmin(event) {
    event.preventDefault();
    const input = document.getElementById("cloudUrlInput");
    const val = input ? input.value.trim() : "";
    window.UserStore.setCloudUrlOverride(val);
    updateSyncBadgeUI();
    await refreshAdminData();
  }

  async function clearCloudUrlFromAdmin() {
    window.UserStore.setCloudUrlOverride("");
    const input = document.getElementById("cloudUrlInput");
    if (input) input.value = "";
    updateSyncBadgeUI();
    await refreshAdminData();
  }

  function checkPinGate() {
    const configuredPin = String((window.GK_CONFIG && window.GK_CONFIG.adminPin) || "").trim();
    const gate = document.getElementById("adminPinGate");
    const main = document.getElementById("adminMainContent");

    if (!configuredPin) {
      gate.classList.add("hidden");
      main.classList.remove("hidden");
      return true;
    }

    let isUnlocked = false;
    try {
      isUnlocked = sessionStorage.getItem(PIN_SESSION_KEY) === "1";
    } catch (e) {}

    if (isUnlocked) {
      gate.classList.add("hidden");
      main.classList.remove("hidden");
      return true;
    }

    gate.classList.remove("hidden");
    main.classList.add("hidden");
    return false;
  }

  function handleAdminPinSubmit(event) {
    event.preventDefault();
    const configuredPin = String((window.GK_CONFIG && window.GK_CONFIG.adminPin) || "").trim();
    const input = document.getElementById("adminPinInput");
    const err = document.getElementById("adminPinError");

    if (input && input.value.trim() === configuredPin) {
      try {
        sessionStorage.setItem(PIN_SESSION_KEY, "1");
      } catch (e) {}
      err.classList.add("hidden");
      checkPinGate();
      initAdminPanel();
    } else {
      err.classList.remove("hidden");
    }
  }

  function initAdminPanel() {
    cachedUsers = window.UserStore.getLocalUsers(sortMode);
    renderTable();
    refreshAdminData();
    startPolling();

    // SSE veya sekme olayı geldiğinde anında tabloyu yenile
    window.UserStore.subscribe(function () {
      cachedUsers = window.UserStore.getLocalUsers(sortMode);
      renderTable();
    });

    // Aktif soruşturmadaki oyuncuların sürelerini yerelde her saniye akıcı ilerlet
    setInterval(function () {
      if (isAutoRefresh && cachedUsers.some(function (u) { return u.status !== "solved"; })) {
        cachedUsers = window.UserStore.getLocalUsers(sortMode);
        renderTable();
      }
    }, 1000);
  }

  document.addEventListener("DOMContentLoaded", function () {
    updateSyncBadgeUI();
    if (checkPinGate()) {
      initAdminPanel();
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
})();
