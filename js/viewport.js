/**
 * Dinamik Ekran Boyutu Algılama ve Otomatik Sığdırma Motoru (GKViewport)
 *
 * - Mobil (iOS/Android) adres çubuğu ve çentik alanlarını (visualViewport + safe-area) hesaba katar.
 * - Açılış ekranını (Intro) tüm telefon ve bilgisayar ekranlarına kaydırmasız %100 sığdırır.
 * - Masaüstü/Dizüstü ekranlarda soruşturma dosyalarını (Dosya 01-05) ekran çözünürlüğüne göre
 *   orantısal ölçekleyerek tek ekrana tam oturtur; telefonlarda ise tam ekran kart çerçevesi kurar.
 */
(function () {
  let rafId = null;
  let lastGoodMobileHeight = window.innerHeight || 700;

  function isFormInputFocused() {
    const el = document.activeElement;
    if (!el || !el.tagName) return false;
    return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  }

  function computeViewportMetrics() {
    const vv = window.visualViewport;
    const rawW = Math.round(vv ? vv.width : window.innerWidth);
    const rawH = Math.round(vv ? vv.height : window.innerHeight);
    const isMobileWidth = rawW < 768;

    // Mobilde sanal klavye açıldığında ekranın ezilmesini önle
    const keyboardLikelyOpen =
      isMobileWidth &&
      isFormInputFocused() &&
      window.innerHeight - rawH > 130;

    if (!keyboardLikelyOpen && rawH > 260) {
      lastGoodMobileHeight = rawH;
    }

    const effectiveH = keyboardLikelyOpen ? lastGoodMobileHeight : rawH;
    return {
      vw: rawW,
      vh: effectiveH,
      isDesktop: rawW >= 768,
      isCompactPhone: isMobileWidth && effectiveH < 700,
      keyboardOpen: keyboardLikelyOpen
    };
  }

  function fitIntroScreen(metrics) {
    const intro = document.getElementById("introScreen");
    if (!intro || intro.classList.contains("hidden")) return;

    const stage = document.getElementById("introFitStage");
    const box = document.getElementById("introScaleBox");
    if (!stage || !box) return;

    box.style.transform = "none";
    box.style.marginBottom = "0px";

    const availW = Math.max(260, stage.clientWidth - 16);
    const availH = Math.max(240, stage.clientHeight - 12);

    const naturalW = box.offsetWidth || 1;
    const naturalH = box.offsetHeight || 1;

    let scale = Math.min(availW / naturalW, availH / naturalH);

    if (metrics.vw >= 1440 && metrics.vh >= 900) {
      scale = Math.min(scale, 1.08);
    } else {
      scale = Math.min(scale, 1.0);
    }

    scale = Math.max(0.62, scale);

    if (Math.abs(scale - 1) > 0.015) {
      box.style.transformOrigin = "center center";
      box.style.transform = "scale(" + scale.toFixed(4) + ")";
    }
  }

  function fitInvestigationScreen(metrics) {
    const shell = document.getElementById("gameShell");
    if (!shell || shell.classList.contains("hidden")) return;

    const viewportArea = document.getElementById("investigationViewport");
    const scaleBox = document.getElementById("investigationScaleBox");
    if (!viewportArea || !scaleBox) return;

    // Önce önceki ölçek değerlerini temizle
    scaleBox.style.transform = "none";
    scaleBox.style.width = "";
    scaleBox.style.height = "";
    document.documentElement.removeAttribute("data-desktop-overflow");

    // Telefonlarda (<768px) tam ekran esnek kart düzeni (flex 100dvh) aktif çalışır
    if (!metrics.isDesktop) {
      return;
    }

    // Masaüstü & Dizüstü (>=768px): Aktif sekmeyi ölç ve ekrana tam sığacak ölçeği uygula
    const availW = Math.max(640, viewportArea.clientWidth - 28);
    const availH = Math.max(360, viewportArea.clientHeight - 18);

    const baseWidth = Math.min(960, Math.max(760, availW));
    scaleBox.style.width = baseWidth + "px";

    const naturalH = scaleBox.offsetHeight || 1;
    const maxScale = metrics.vw >= 1680 && metrics.vh >= 960 ? 1.08 : 1.0;

    let rawScale = Math.min(availW / baseWidth, availH / naturalH, maxScale);

    // Çok basık pencere boyutlarında okunabilirlik için alt sınır 0.72; aşarsa kart içi kaydırma açılır
    const minReadableScale = 0.72;
    if (rawScale < minReadableScale) {
      rawScale = minReadableScale;
      document.documentElement.setAttribute("data-desktop-overflow", "true");
      scaleBox.style.height = Math.floor(availH / rawScale) + "px";
    }

    scaleBox.style.transformOrigin = "top center";
    if (Math.abs(rawScale - 1) > 0.01) {
      scaleBox.style.transform = "scale(" + rawScale.toFixed(4) + ")";
    }
  }

  function performFit() {
    rafId = null;
    const metrics = computeViewportMetrics();
    const root = document.documentElement;

    root.style.setProperty("--app-vw", metrics.vw + "px");
    root.style.setProperty("--app-vh", metrics.vh + "px");
    root.setAttribute("data-device", metrics.isDesktop ? "desktop" : "mobile");

    if (metrics.isCompactPhone) {
      root.setAttribute("data-compact-phone", "true");
    } else {
      root.removeAttribute("data-compact-phone");
    }

    fitIntroScreen(metrics);
    fitInvestigationScreen(metrics);
  }

  function requestFit() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
    }
    rafId = requestAnimationFrame(performFit);
  }

  window.addEventListener("resize", requestFit, { passive: true });
  window.addEventListener("orientationchange", function () {
    setTimeout(requestFit, 80);
    setTimeout(requestFit, 260);
  }, { passive: true });

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", requestFit, { passive: true });
  }

  document.addEventListener("focusout", function () {
    setTimeout(requestFit, 120);
  });

  document.addEventListener("DOMContentLoaded", function () {
    performFit();
    // Web fontları yüklendikten sonra yükseklikleri tekrar hassas ölç
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(requestFit);
    }
  });

  window.GKViewport = {
    fit: requestFit,
    fitImmediate: performFit
  };
})();
