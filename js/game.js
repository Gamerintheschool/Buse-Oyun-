/**
 * Gölgekapı Hastanesi – Gizli Soruşturma Dosyası 001
 * Ana Oyun Akışı, Dosya Sekmeleri, UV Işık, Log İşaretleme, Kilit ve Hüküm Mantığı
 */
(function () {
  const RULES = (window.GK_CONFIG && window.GK_CONFIG.rules) || {
    maxMarkedLogs: 3,
    lockPenaltySeconds: 15,
    verdictPenaltySeconds: 20,
    correctLockAnswers: { q1: "1", q2: "Senem", q3: "asiri_yuk" },
    correctVerdict: { suspect: "Senem", cause: "Aşırı İş Yükü" }
  };

  let currentSessionId = null;
  let sessionStartedAtIso = null;
  let sessionStartedAtMs = 0;
  let lastCloudTabSyncMs = 0;

  let detectiveName = "Dedektif";
  let currentTab = 1;
  let isUVOn = false;
  let markedLogs = new Set();
  let isLockSolved = false;
  let selectedSuspect = null;
  let selectedCause = null;
  let isCaseSolved = false;
  let wrongAttempts = 0;

  window.GKLeaderboardUI.setSessionIdGetter(function () {
    return currentSessionId;
  });

  function refitScreen() {
    if (window.GKViewport && typeof window.GKViewport.fit === "function") {
      window.GKViewport.fit();
    }
  }

  function getStageLabelForState() {
    if (isCaseSolved) return "Vaka Çözüldü";
    if (currentTab === 4) return isLockSolved ? "Dosya 04 (Kilit Açık)" : "Dosya 04 (Kilit)";
    if (currentTab === 5) return "Dosya 05 (Hüküm)";
    return "Dosya 0" + currentTab;
  }

  function syncActiveUserSession(extraFields, options) {
    if (!currentSessionId) return Promise.resolve();
    const timerState = window.GKTimer.getState();
    const payload = Object.assign({
      id: currentSessionId,
      name: detectiveName,
      status: isCaseSolved ? "solved" : "investigating",
      currentTab: currentTab,
      stageLabel: getStageLabelForState(),
      lockSolved: isLockSolved,
      markedLogsCount: markedLogs.size,
      seconds: timerState.totalSeconds,
      baseSeconds: timerState.baseSeconds,
      penalty: timerState.penaltySeconds,
      wrongAttempts: wrongAttempts,
      timeFormatted: timerState.timeFormatted,
      startedAt: sessionStartedAtIso,
      startedAtMs: sessionStartedAtMs
    }, extraFields || {});

    return window.UserStore.upsertUser(payload, options);
  }

  // ==========================================
  // BAŞLATMA VE SEKME GEÇİŞLERİ
  // ==========================================
  function handleStartSubmit(event) {
    event.preventDefault();
    const input = document.getElementById("startDetectiveName");
    const val = input ? input.value.trim() : "";
    if (!val) return;

    if (input) input.blur();

    detectiveName = val;
    currentSessionId = window.UserStore.generateSessionId();
    sessionStartedAtMs = Date.now();
    sessionStartedAtIso = new Date(sessionStartedAtMs).toISOString();
    lastCloudTabSyncMs = sessionStartedAtMs;
    wrongAttempts = 0;
    isCaseSolved = false;

    window.GKAudio.enableAudioForInvestigation();

    const badge = document.getElementById("activeDetectiveBadge");
    if (badge) badge.textContent = "• Dedektif: " + detectiveName;

    document.getElementById("introScreen").classList.add("hidden");
    document.getElementById("gameShell").classList.remove("hidden");

    // Yerel süreyi güncelle (ağ trafiği üretmeden yerel süreyi taze tutar)
    window.GKTimer.startTimer(function () {
      if (!isCaseSolved) {
        syncActiveUserSession(null, { localOnly: true });
      }
    });

    openTab(1, true);

    // Katılımcıyı tüm cihazların ortak bulut listesine anında kaydet
    syncActiveUserSession({ completedAt: null }, { immediate: true }).then(function () {
      window.GKLeaderboardUI.refreshUserLists(true);
    });
  }

  function openTab(tabNumber, skipSync) {
    currentTab = tabNumber;
    window.GKAudio.playPaperSound();

    for (let i = 1; i <= 5; i++) {
      const panel = document.getElementById("file" + i);
      const btn = document.getElementById("tabBtn" + i);
      if (!panel || !btn) continue;

      if (i === tabNumber) {
        panel.classList.remove("hidden");
        btn.classList.add("active");
      } else {
        panel.classList.add("hidden");
        btn.classList.remove("active");
      }
    }

    if (tabNumber === 5) {
      if (isLockSolved) {
        document.getElementById("file5LockedGuard").classList.add("hidden");
        document.getElementById("file5UnlockedContent").classList.remove("hidden");
      } else {
        document.getElementById("file5LockedGuard").classList.remove("hidden");
        document.getElementById("file5UnlockedContent").classList.add("hidden");
      }
    }

    const activeBody = document.querySelector("#file" + tabNumber + " .file-scroll-area");
    if (activeBody) activeBody.scrollTop = 0;

    if (!skipSync && currentSessionId && !isCaseSolved) {
      const now = Date.now();
      const shouldPushCloud = (now - lastCloudTabSyncMs) >= 6000;
      if (shouldPushCloud) lastCloudTabSyncMs = now;
      syncActiveUserSession(null, { localOnly: !shouldPushCloud });
    }

    refitScreen();
  }

  // ==========================================
  // DOSYA 01: UV MOR IŞIK TARAYICI
  // ==========================================
  function toggleUVLight() {
    isUVOn = !isUVOn;
    window.GKAudio.playPaperSound();

    const card = document.getElementById("uvNoteCard");
    const stamp = document.getElementById("uvHiddenStamp");
    const btnText = document.getElementById("uvBtnText");

    if (isUVOn) {
      card.classList.add("uv-active-box");
      stamp.classList.remove("uv-hidden-ink");
      stamp.classList.add("uv-revealed-ink");
      btnText.textContent = "Mor Işık (UV) Tarayıcıyı Kapat";
    } else {
      card.classList.remove("uv-active-box");
      stamp.classList.remove("uv-revealed-ink");
      stamp.classList.add("uv-hidden-ink");
      btnText.textContent = "Mor Işık (UV) Tarayıcıyı Aç";
    }
  }

  // ==========================================
  // DOSYA 03: LOG SATIRI İŞARETLEME (MAX 3)
  // ==========================================
  function toggleLogMark(logId, rowEl) {
    window.GKAudio.playPaperSound();
    const pill = rowEl.querySelector(".mark-pill");

    if (markedLogs.has(logId)) {
      markedLogs.delete(logId);
      rowEl.classList.remove("border-amber-500/80", "bg-amber-950/20");
      rowEl.classList.add("border-zinc-800", "bg-zinc-950");
      pill.textContent = "İşaretle";
      pill.classList.remove("border-amber-500", "text-amber-300", "bg-amber-950/60");
      pill.classList.add("border-zinc-700", "text-zinc-400");
    } else {
      if (markedLogs.size >= RULES.maxMarkedLogs) {
        window.GKAudio.playErrorSound();
        const counter = document.getElementById("markedLogCounter");
        counter.classList.add("shake-animate", "text-red-400");
        setTimeout(function () {
          counter.classList.remove("shake-animate", "text-red-400");
        }, 450);
        return;
      }
      markedLogs.add(logId);
      rowEl.classList.remove("border-zinc-800", "bg-zinc-950");
      rowEl.classList.add("border-amber-500/80", "bg-amber-950/20");
      pill.textContent = "Kanıt ✓";
      pill.classList.remove("border-zinc-700", "text-zinc-400");
      pill.classList.add("border-amber-500", "text-amber-300", "bg-amber-950/60");
    }

    document.getElementById("markedLogCounter").textContent =
      "İŞARETLİ KANIT: " + markedLogs.size + " / " + RULES.maxMarkedLogs;

    if (currentSessionId && !isCaseSolved) {
      syncActiveUserSession(null, { localOnly: true });
    }
  }

  // ==========================================
  // DOSYA 04: 3 SORULUK ANALİZ KİLİDİ
  // ==========================================
  function verifyAnalysisLock(event) {
    event.preventDefault();
    const q1El = document.querySelector('input[name="q1"]:checked');
    const q2El = document.querySelector('input[name="q2"]:checked');
    const q3El = document.querySelector('input[name="q3"]:checked');

    const q1 = q1El ? q1El.value : null;
    const q2 = q2El ? q2El.value : null;
    const q3 = q3El ? q3El.value : null;

    const feedback = document.getElementById("lockFeedbackBox");

    if (!q1 || !q2 || !q3) {
      window.GKAudio.playErrorSound();
      feedback.innerHTML = "⚠️ Kilidi test etmek için 3 sorunun tamamını yanıtlamalısın.";
      feedback.classList.remove("hidden");
      refitScreen();
      return;
    }

    const ans = RULES.correctLockAnswers;
    if (q1 === ans.q1 && q2 === ans.q2 && q3 === ans.q3) {
      isLockSolved = true;
      window.GKAudio.playSuccessSound();
      feedback.classList.add("hidden");

      document.getElementById("lockForm").classList.add("hidden");
      document.getElementById("lockUnlockedBanner").classList.remove("hidden");

      const badge = document.getElementById("lockStatusBadge");
      badge.textContent = "🔓 KİLİT AÇILDI";
      badge.className = "px-3 py-1 rounded-md bg-emerald-950/70 border border-emerald-700 font-mono-doc text-xs text-emerald-300";

      const tab5 = document.getElementById("tabBtn5");
      tab5.classList.remove("text-zinc-500");
      tab5.classList.add("text-red-400", "border-red-800/70");
      document.getElementById("tab5LockIcon").textContent = "🔓 HÜKÜM";

      syncActiveUserSession(null, { immediate: true });
      refitScreen();
    } else {
      wrongAttempts += 1;
      window.GKAudio.playErrorSound();
      window.GKTimer.addPenalty(RULES.lockPenaltySeconds);

      feedback.innerHTML =
        '<div class="font-bold text-red-400">❌ DOĞRULAMA BAŞARISIZ — +' + RULES.lockPenaltySeconds + " SANİYE CEZA EKLENDİ!</div>" +
        '<div class="mt-1 text-zinc-300">Yanıtlardan en az biri Dosya 01 (UV damga) ve Dosya 03 (HBYS logları) ile çelişiyor.</div>';

      feedback.classList.remove("hidden", "shake-animate");
      void feedback.offsetWidth;
      feedback.classList.add("shake-animate");

      syncActiveUserSession(null, { immediate: false });
      refitScreen();
    }
  }

  // ==========================================
  // DOSYA 05: FİNAL EŞLEŞME VE HÜKÜM
  // ==========================================
  function selectSuspect(name, btnEl) {
    selectedSuspect = name;
    window.GKAudio.playPaperSound();
    document.querySelectorAll(".suspect-btn").forEach(function (btn) {
      btn.classList.remove("border-red-500", "bg-red-950/35", "ring-1", "ring-red-500");
      btn.classList.add("border-zinc-800", "bg-zinc-950");
    });
    btnEl.classList.remove("border-zinc-800", "bg-zinc-950");
    btnEl.classList.add("border-red-500", "bg-red-950/35", "ring-1", "ring-red-500");
    hideFeedback();
  }

  function selectCause(cause, btnEl) {
    selectedCause = cause;
    window.GKAudio.playPaperSound();
    document.querySelectorAll(".cause-btn").forEach(function (btn) {
      btn.classList.remove("border-red-500", "bg-red-950/35", "ring-1", "ring-red-500");
      btn.classList.add("border-zinc-800", "bg-zinc-950");
    });
    btnEl.classList.remove("border-zinc-800", "bg-zinc-950");
    btnEl.classList.add("border-red-500", "bg-red-950/35", "ring-1", "ring-red-500");
    hideFeedback();
  }

  function hideFeedback() {
    const box = document.getElementById("feedbackBox");
    if (!box) return;
    const wasVisible = !box.classList.contains("hidden");
    box.classList.add("hidden");
    box.classList.remove("shake-animate");
    if (wasVisible) refitScreen();
  }

  async function submitSolution() {
    const box = document.getElementById("feedbackBox");

    if (!selectedSuspect || !selectedCause) {
      window.GKAudio.playErrorSound();
      box.innerHTML = "⚠️ Hüküm mühürlemek için hem <strong>Sorumlu Kişiyi</strong> hem de <strong>Temel Kök Nedeni</strong> seçmelisin.";
      box.className = "mb-3 p-3 rounded-xl border border-amber-600/80 bg-amber-950/40 text-amber-200 font-mono-doc text-xs sm:text-sm";
      box.classList.remove("hidden");
      refitScreen();
      return;
    }

    // DOĞRU EŞLEŞME: Senem + Aşırı İş Yükü
    if (
      selectedSuspect === RULES.correctVerdict.suspect &&
      selectedCause === RULES.correctVerdict.cause
    ) {
      isCaseSolved = true;
      window.GKTimer.stopTimer();
      window.GKAudio.playSuccessSound();

      document.getElementById("decisionForm").classList.add("hidden");
      document.getElementById("solvedContainer").classList.remove("hidden");
      refitScreen();

      await syncActiveUserSession({
        status: "solved",
        stageLabel: "Vaka Çözüldü",
        completedAt: new Date().toISOString()
      }, { immediate: true });

      await window.GKLeaderboardUI.refreshUserLists(true);
      refitScreen();
    } else {
      wrongAttempts += 1;
      window.GKAudio.playErrorSound();
      window.GKTimer.addPenalty(RULES.verdictPenaltySeconds);

      box.innerHTML =
        '<div class="font-bold text-red-400">HÜKÜM REDDEDİLDİ — Yanlış şüpheli veya ikincil semptom seçildi. +' +
          RULES.verdictPenaltySeconds + " saniye ceza eklendi!</div>" +
        '<div class="mt-1 text-zinc-300">İkincil stresörleri değil, Buse Hemşire\'yi istifaya sürükleyen doğrudan kök nedeni ve faili seç.</div>';
      box.className = "mb-3 p-3 rounded-xl border border-red-600/80 bg-red-950/50 text-red-200 font-mono-doc text-xs sm:text-sm shake-animate";
      box.classList.remove("hidden");

      syncActiveUserSession(null, { immediate: false });
      refitScreen();
    }
  }

  function resetForNewPlayer() {
    currentSessionId = null;
    sessionStartedAtIso = null;
    sessionStartedAtMs = 0;
    isUVOn = false;
    markedLogs.clear();
    isLockSolved = false;
    selectedSuspect = null;
    selectedCause = null;
    isCaseSolved = false;
    wrongAttempts = 0;
    window.GKTimer.resetTimer();

    // UV sıfırla
    const card = document.getElementById("uvNoteCard");
    const stamp = document.getElementById("uvHiddenStamp");
    card.classList.remove("uv-active-box");
    stamp.classList.remove("uv-revealed-ink");
    stamp.classList.add("uv-hidden-ink");
    document.getElementById("uvBtnText").textContent = "Mor Işık (UV) Tarayıcıyı Aç";

    // Log işaretlemelerini sıfırla
    document.querySelectorAll(".log-row").forEach(function (row) {
      row.classList.remove("border-amber-500/80", "bg-amber-950/20");
      row.classList.add("border-zinc-800", "bg-zinc-950");
      const pill = row.querySelector(".mark-pill");
      pill.textContent = "İşaretle";
      pill.classList.remove("border-amber-500", "text-amber-300", "bg-amber-950/60");
      pill.classList.add("border-zinc-700", "text-zinc-400");
    });
    document.getElementById("markedLogCounter").textContent = "İŞARETLİ KANIT: 0 / " + RULES.maxMarkedLogs;

    // Dosya 04 kilidini sıfırla
    document.getElementById("lockForm").reset();
    document.getElementById("lockForm").classList.remove("hidden");
    document.getElementById("lockUnlockedBanner").classList.add("hidden");
    document.getElementById("lockFeedbackBox").classList.add("hidden");
    const badge = document.getElementById("lockStatusBadge");
    badge.textContent = "🔒 KİLİTLİ (YANLIŞ CEVAP: +" + RULES.lockPenaltySeconds + " SN)";
    badge.className = "px-3 py-1 rounded-md bg-red-950/70 border border-red-800/70 font-mono-doc text-xs text-red-300";

    // Dosya 05 sıfırla
    const tab5 = document.getElementById("tabBtn5");
    tab5.classList.add("text-zinc-500");
    tab5.classList.remove("text-red-400", "border-red-800/70");
    document.getElementById("tab5LockIcon").textContent = "🔒 HÜKÜM";

    document.querySelectorAll(".choice-btn").forEach(function (btn) {
      btn.classList.remove("border-red-500", "bg-red-950/35", "ring-1", "ring-red-500");
      btn.classList.add("border-zinc-800", "bg-zinc-950");
    });
    hideFeedback();
    document.getElementById("solvedContainer").classList.add("hidden");
    document.getElementById("decisionForm").classList.remove("hidden");

    // Açılış ekranına dön
    document.getElementById("startDetectiveName").value = "";
    document.getElementById("gameShell").classList.add("hidden");
    document.getElementById("introScreen").classList.remove("hidden");

    window.GKLeaderboardUI.refreshUserLists(true);
    refitScreen();
  }

  // Sayfa yüklendiğinde ortak katılımcı listesini buluttan çek ve ekranı otomatik ölçekle
  document.addEventListener("DOMContentLoaded", function () {
    window.GKLeaderboardUI.refreshUserLists(true);
    refitScreen();
  });

  window.handleStartSubmit = handleStartSubmit;
  window.openTab = openTab;
  window.toggleUVLight = toggleUVLight;
  window.toggleLogMark = toggleLogMark;
  window.verifyAnalysisLock = verifyAnalysisLock;
  window.selectSuspect = selectSuspect;
  window.selectCause = selectCause;
  window.submitSolution = submitSolution;
  window.resetForNewPlayer = resetForNewPlayer;
})();
