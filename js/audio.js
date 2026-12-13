/**
 * Web Audio API: Gerilim Ambiyansı, Kalp Atışı (EKG Nabız) ve Ses Efektleri
 * Orijinal prosedürel ses sentezleme sistemi birebir korunmuştur.
 */
(function () {
  let audioCtx = null;
  let isAudioEnabled = false;
  let ambientOsc1 = null;
  let ambientOsc2 = null;
  let heartbeatInterval = null;

  function initAudioContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playHeartbeatPulse() {
    if (!isAudioEnabled || !audioCtx) return;
    try {
      const now = audioCtx.currentTime;
      // Çift vuruşlu kalp atışı (lub-dub)
      [0, 0.22].forEach(function (offset, i) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(i === 0 ? 58 : 48, now + offset);
        osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.14);

        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.linearRampToValueAtTime(i === 0 ? 0.16 : 0.11, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.17);
      });
    } catch (e) {}
  }

  function startAmbientAndHeartbeat() {
    try {
      initAudioContext();
      if (!ambientOsc1) {
        const ambientGain = audioCtx.createGain();
        ambientGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        ambientGain.gain.exponentialRampToValueAtTime(0.03, audioCtx.currentTime + 2);

        ambientOsc1 = audioCtx.createOscillator();
        ambientOsc1.type = "sawtooth";
        ambientOsc1.frequency.setValueAtTime(55, audioCtx.currentTime);

        ambientOsc2 = audioCtx.createOscillator();
        ambientOsc2.type = "sine";
        ambientOsc2.frequency.setValueAtTime(58.27, audioCtx.currentTime);

        const filter = audioCtx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(135, audioCtx.currentTime);

        ambientOsc1.connect(filter);
        ambientOsc2.connect(filter);
        filter.connect(ambientGain);
        ambientGain.connect(audioCtx.destination);

        ambientOsc1.start();
        ambientOsc2.start();
      }

      if (!heartbeatInterval) {
        playHeartbeatPulse();
        heartbeatInterval = setInterval(playHeartbeatPulse, 1350);
      }
    } catch (e) {}
  }

  function stopAmbientAndHeartbeat() {
    try {
      if (ambientOsc1) {
        ambientOsc1.stop();
        ambientOsc1.disconnect();
        ambientOsc1 = null;
      }
      if (ambientOsc2) {
        ambientOsc2.stop();
        ambientOsc2.disconnect();
        ambientOsc2 = null;
      }
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
      }
    } catch (e) {}
  }

  function updateAudioUI() {
    const topIcon = document.getElementById("audioIcon");
    const topLabel = document.getElementById("audioLabel");
    const introIcon = document.getElementById("introAudioIcon");
    const introLabel = document.getElementById("introAudioLabel");

    if (isAudioEnabled) {
      if (topIcon) topIcon.textContent = "🔊";
      if (topLabel) topLabel.textContent = "Ses Açık";
      if (introIcon) introIcon.textContent = "🔊";
      if (introLabel) introLabel.textContent = "Gerilim Sesi Açık";
    } else {
      if (topIcon) topIcon.textContent = "🔇";
      if (topLabel) topLabel.textContent = "Ses Kapalı";
      if (introIcon) introIcon.textContent = "🔇";
      if (introLabel) introLabel.textContent = "Gerilim Sesi Kapalı";
    }
  }

  function toggleAudio() {
    isAudioEnabled = !isAudioEnabled;
    if (isAudioEnabled) {
      startAmbientAndHeartbeat();
      playPaperSound();
    } else {
      stopAmbientAndHeartbeat();
    }
    updateAudioUI();
  }

  function enableAudioForInvestigation() {
    isAudioEnabled = true;
    startAmbientAndHeartbeat();
    playPaperSound();
    updateAudioUI();
  }

  function playPaperSound() {
    if (!isAudioEnabled) return;
    try {
      initAudioContext();
      const bufferSize = audioCtx.sampleRate * 0.12;
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }

      const noise = audioCtx.createBufferSource();
      noise.buffer = buffer;

      const filter = audioCtx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1150, audioCtx.currentTime);

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.12);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      noise.start();
    } catch (e) {}
  }

  function playErrorSound() {
    if (!isAudioEnabled) return;
    try {
      initAudioContext();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(145, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(60, audioCtx.currentTime + 0.38);

      gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.38);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.39);
    } catch (e) {}
  }

  function playSuccessSound() {
    if (!isAudioEnabled) return;
    try {
      initAudioContext();
      const notes = [261.63, 329.63, 392.00, 523.25];
      notes.forEach(function (freq, idx) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "triangle";
        const start = audioCtx.currentTime + idx * 0.09;
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.14, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.46);
      });
    } catch (e) {}
  }

  window.GKAudio = {
    toggleAudio: toggleAudio,
    enableAudioForInvestigation: enableAudioForInvestigation,
    playPaperSound: playPaperSound,
    playErrorSound: playErrorSound,
    playSuccessSound: playSuccessSound,
    updateAudioUI: updateAudioUI
  };

  window.toggleAudio = toggleAudio;
})();
