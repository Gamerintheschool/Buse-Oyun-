/**
 * Kronometre ve Ceza Süresi Yönetimi
 */
(function () {
  let startTime = null;
  let penaltySeconds = 0;
  let baseElapsedSeconds = 0;
  let totalElapsedSeconds = 0;
  let timerInterval = null;
  let isRunning = false;

  function formatTime(totalSec) {
    return window.UserStore.formatTime(totalSec);
  }

  function updateDisplay() {
    const timerEl = document.getElementById("timerDisplay");
    if (timerEl) {
      timerEl.textContent = formatTime(totalElapsedSeconds);
    }
  }

  function startTimer(onPeriodicSync) {
    startTime = Date.now();
    penaltySeconds = 0;
    baseElapsedSeconds = 0;
    totalElapsedSeconds = 0;
    isRunning = true;
    let lastSyncedSec = 0;

    clearInterval(timerInterval);
    updateDisplay();

    timerInterval = setInterval(function () {
      if (!isRunning) return;
      baseElapsedSeconds = Math.floor((Date.now() - startTime) / 1000);
      totalElapsedSeconds = baseElapsedSeconds + penaltySeconds;
      updateDisplay();

      // Her 10 saniyede bir aktif oyuncunun süresini ortak listeye yansıt
      if (typeof onPeriodicSync === "function" && baseElapsedSeconds - lastSyncedSec >= 10) {
        lastSyncedSec = baseElapsedSeconds;
        onPeriodicSync(getState());
      }
    }, 250);
  }

  function addPenalty(seconds) {
    penaltySeconds += seconds;
    if (startTime) {
      baseElapsedSeconds = Math.floor((Date.now() - startTime) / 1000);
    }
    totalElapsedSeconds = baseElapsedSeconds + penaltySeconds;
    updateDisplay();

    const indicator = document.getElementById("penaltyIndicator");
    if (indicator) {
      indicator.textContent = "+" + seconds + " SN CEZA!";
      indicator.classList.remove("hidden", "penalty-badge");
      void indicator.offsetWidth; // reflow
      indicator.classList.add("penalty-badge");
    }

    return getState();
  }

  function stopTimer() {
    isRunning = false;
    clearInterval(timerInterval);
    baseElapsedSeconds = Math.max(1, startTime ? Math.floor((Date.now() - startTime) / 1000) : 1);
    totalElapsedSeconds = baseElapsedSeconds + penaltySeconds;
    const formatted = formatTime(totalElapsedSeconds);

    updateDisplay();

    const finalTimeEl = document.getElementById("finalTimeText");
    if (finalTimeEl) finalTimeEl.textContent = formatted;

    const finalPenaltyEl = document.getElementById("finalPenaltyNote");
    if (finalPenaltyEl) {
      finalPenaltyEl.textContent = penaltySeconds > 0
        ? "(Dahil edilen ceza süresi: +" + penaltySeconds + " sn)"
        : "(Ceza süresi yok — Kusursuz analiz!)";
    }

    return getState();
  }

  function resetTimer() {
    isRunning = false;
    clearInterval(timerInterval);
    startTime = null;
    penaltySeconds = 0;
    baseElapsedSeconds = 0;
    totalElapsedSeconds = 0;
    updateDisplay();
  }

  function getState() {
    if (isRunning && startTime) {
      baseElapsedSeconds = Math.floor((Date.now() - startTime) / 1000);
      totalElapsedSeconds = baseElapsedSeconds + penaltySeconds;
    }
    return {
      baseSeconds: baseElapsedSeconds,
      penaltySeconds: penaltySeconds,
      totalSeconds: totalElapsedSeconds,
      timeFormatted: formatTime(totalElapsedSeconds)
    };
  }

  window.GKTimer = {
    formatTime: formatTime,
    startTimer: startTimer,
    addPenalty: addPenalty,
    stopTimer: stopTimer,
    resetTimer: resetTimer,
    getState: getState
  };
})();
