/**
 * Oyun İçi Ortak Katılımcı / Skor Listesi Görünümü (Sonuç Ekranı + Açılır Modal)
 */
(function () {
  let activeFilter = "all"; // "all" | "solved" | "investigating"
  let currentSessionIdGetter = function () { return null; };
  let cachedList = [];

  function setSessionIdGetter(fn) {
    if (typeof fn === "function") {
      currentSessionIdGetter = fn;
    }
  }

  function buildUserRowHtml(item, currentSessionId) {
    const esc = window.UserStore.escapeHtml;
    const isMe = currentSessionId && item.id === currentSessionId;
    const isSolved = item.status === "solved";

    const badgeStyles = [
      "bg-amber-500/20 text-amber-300 border-amber-500/50",
      "bg-zinc-400/20 text-zinc-200 border-zinc-400/50",
      "bg-orange-700/20 text-orange-300 border-orange-600/50",
      "bg-zinc-900 text-zinc-400 border-zinc-800"
    ];

    let rankBadgeHtml;
    if (isSolved) {
      const rankIdx = Math.max(0, (item.rank || 4) - 1);
      const styleClass = badgeStyles[Math.min(rankIdx, 3)];
      rankBadgeHtml =
        '<span class="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg border font-mono-doc text-xs font-bold ' + styleClass + '">' +
          "#" + (item.rank || "-") +
        "</span>";
    } else {
      rankBadgeHtml =
        '<span title="Soruşturmada" class="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg border border-amber-700/50 bg-amber-950/30 font-mono-doc text-xs text-amber-400">' +
          "⏳" +
        "</span>";
    }

    const meTag = isMe
      ? '<span class="ml-1.5 px-1.5 py-0.5 rounded bg-red-950/90 border border-red-700/80 font-mono-doc text-[10px] text-red-300 uppercase">SEN</span>'
      : "";

    const statusSubtext = isSolved
      ? '<span class="text-[11px] font-mono-doc text-emerald-400">✓ Vakayı Çözdü</span>'
      : '<span class="text-[11px] font-mono-doc text-amber-400/90">Soruşturmada • ' + esc(item.stageLabel || "Dosya 01") + "</span>";

    const penaltyText = item.penalty > 0
      ? '<span class="block text-[10px] font-mono-doc text-red-400/90">+' + item.penalty + "sn ceza</span>"
      : (isSolved
          ? '<span class="block text-[10px] font-mono-doc text-zinc-500">Ceza yok</span>'
          : '<span class="block text-[10px] font-mono-doc text-zinc-600">0sn ceza</span>');

    const rowBorder = isMe
      ? "border-red-700/80 bg-red-950/20"
      : "border-zinc-800 bg-zinc-900/90";

    const displayTime = isSolved
      ? (item.timeFormatted || window.UserStore.formatTime(item.seconds))
      : (item.liveTimeFormatted || item.timeFormatted || window.UserStore.formatTime(item.seconds));

    return (
      '<div class="flex items-center justify-between px-3.5 py-2.5 rounded-xl border ' + rowBorder + ' transition">' +
        '<div class="flex items-center gap-2.5 min-w-0">' +
          rankBadgeHtml +
          '<div class="min-w-0">' +
            '<div class="flex items-center min-w-0">' +
              '<span class="font-semibold text-white text-xs sm:text-sm truncate">' + esc(item.name) + "</span>" +
              meTag +
            "</div>" +
            "<div>" + statusSubtext + "</div>" +
          "</div>" +
        "</div>" +
        '<div class="text-right shrink-0 ml-3">' +
          '<span class="font-mono-doc font-bold ' + (isSolved ? "text-red-400" : "text-zinc-300") + ' text-xs sm:text-sm">' +
            esc(displayTime) +
          "</span>" +
          penaltyText +
        "</div>" +
      "</div>"
    );
  }

  function filterList(users) {
    if (activeFilter === "solved") {
      return users.filter(function (u) { return u.status === "solved"; });
    }
    if (activeFilter === "investigating") {
      return users.filter(function (u) { return u.status !== "solved"; });
    }
    return users;
  }

  function updateCountBadges(allUsers) {
    const count = allUsers.length;
    const solvedCount = allUsers.filter(function (u) { return u.status === "solved"; }).length;
    const activeCount = count - solvedCount;

    ["introUserCountBadge", "introBottomUserCountBadge", "topUserCountBadge"].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.textContent = String(count);
    });

    const summaryEls = document.querySelectorAll(".js-user-summary-stats");
    summaryEls.forEach(function (el) {
      el.textContent = "Toplam: " + count + " • Çözen: " + solvedCount + " • Aktif: " + activeCount;
    });
  }

  function updateFilterButtonsUI() {
    document.querySelectorAll("[data-user-filter]").forEach(function (btn) {
      const val = btn.getAttribute("data-user-filter");
      if (val === activeFilter) {
        btn.className = "px-2.5 py-1 rounded-lg font-mono-doc text-xs font-bold bg-red-800 text-white border border-red-500/70 cursor-pointer transition";
      } else {
        btn.className = "px-2.5 py-1 rounded-lg font-mono-doc text-xs text-zinc-400 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 cursor-pointer transition";
      }
    });
  }

  function renderIntoContainers(allUsers) {
    cachedList = allUsers || [];
    updateCountBadges(cachedList);
    updateFilterButtonsUI();

    const filtered = filterList(cachedList);
    const currentId = currentSessionIdGetter();

    const emptyMessage = activeFilter === "solved"
      ? "Henüz vakayı çözen dedektif yok."
      : (activeFilter === "investigating"
          ? "Şu anda aktif soruşturmada olan katılımcı yok."
          : "Henüz kayıtlı dedektif / katılımcı yok.");

    const html = filtered.length === 0
      ? '<div class="text-center py-5 text-xs font-mono-doc text-zinc-500 border border-dashed border-zinc-800 rounded-xl">' +
          emptyMessage +
        "</div>"
      : filtered.map(function (item) {
          return buildUserRowHtml(item, currentId);
        }).join("");

    const mainContainer = document.getElementById("leaderboardList");
    if (mainContainer) mainContainer.innerHTML = html;

    const modalContainer = document.getElementById("modalUserListContainer");
    if (modalContainer) modalContainer.innerHTML = html;
  }

  async function refreshUserLists(useLocalImmediateFirst) {
    if (useLocalImmediateFirst !== false) {
      renderIntoContainers(window.UserStore.getLocalUsers("leaderboard"));
    }
    const cloudOrLocal = await window.UserStore.fetchUsers("leaderboard");
    renderIntoContainers(cloudOrLocal);
  }

  function setUserListFilter(filterName) {
    activeFilter = filterName || "all";
    if (window.GKAudio) window.GKAudio.playPaperSound();
    renderIntoContainers(window.UserStore.getLocalUsers("leaderboard"));
    window.UserStore.fetchUsers("leaderboard").then(renderIntoContainers);
  }

  function openUserListModal() {
    if (window.GKAudio) window.GKAudio.playPaperSound();
    const modal = document.getElementById("userListModal");
    if (!modal) return;
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    refreshUserLists(true);
  }

  function closeUserListModal() {
    if (window.GKAudio) window.GKAudio.playPaperSound();
    const modal = document.getElementById("userListModal");
    if (!modal) return;
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }

  // Escape tuşu ile modalı kapatma
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      const modal = document.getElementById("userListModal");
      if (modal && !modal.classList.contains("hidden")) {
        closeUserListModal();
      }
    }
  });

  // Canlı bulut SSE veya sekme güncellemesi geldiğinde anında çiz
  window.UserStore.subscribe(function () {
    renderIntoContainers(window.UserStore.getLocalUsers("leaderboard"));
  });

  // Modal veya sonuç ekranı açıkken aktif soruşturmadakilerin sayacını yerelde akıcı ilerlet
  setInterval(function () {
    const modal = document.getElementById("userListModal");
    const solved = document.getElementById("solvedContainer");
    const isModalOpen = modal && !modal.classList.contains("hidden");
    const isSolvedVisible = solved && !solved.classList.contains("hidden");
    if (isModalOpen || isSolvedVisible) {
      renderIntoContainers(window.UserStore.getLocalUsers("leaderboard"));
    }
  }, 1000);

  // Periyodik arka plan bulut yoklaması (SSE desteklemeyen ağlar için güvence)
  setInterval(function () {
    window.UserStore.fetchUsers("leaderboard").then(renderIntoContainers);
  }, 10000);

  window.GKLeaderboardUI = {
    setSessionIdGetter: setSessionIdGetter,
    refreshUserLists: refreshUserLists,
    setUserListFilter: setUserListFilter,
    openUserListModal: openUserListModal,
    closeUserListModal: closeUserListModal
  };

  window.openUserListModal = openUserListModal;
  window.closeUserListModal = closeUserListModal;
  window.setUserListFilter = setUserListFilter;
  window.refreshSharedLeaderboard = function () {
    if (window.GKAudio) window.GKAudio.playPaperSound();
    refreshUserLists(false);
  };
})();
