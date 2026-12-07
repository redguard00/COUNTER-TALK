// Counter Talk — İzleme penceresi script

(function() {
  'use strict';

  // DOM elemanları
  const container = document.getElementById('ct-viewer-container');
  const videoContainer = document.getElementById('ct-viewer-video-container');
  const video = document.getElementById('ct-viewer-video');
  const toolbar = document.getElementById('ct-viewer-toolbar');
  const avatarDot = document.getElementById('ct-viewer-avatar');
  const nameEl = document.getElementById('ct-viewer-name');
  const muteBtn = document.getElementById('ct-viewer-mute');
  const pinBtn = document.getElementById('ct-viewer-pin');
  const fullscreenBtn = document.getElementById('ct-viewer-fullscreen');
  const closeBtn = document.getElementById('ct-viewer-close');
  const loadingEl = document.getElementById('ct-viewer-loading');
  const stoppedEl = document.getElementById('ct-viewer-stopped');
  const stoppedText = document.getElementById('ct-viewer-stopped-text');

  // Durum
  let currentName = '';
  let isMuted = true;
  let toolbarHideTimer = null;
  let isFullscreen = false;
  let isDemoMode = false;
  let demoFrameCount = 0;

  // =========================================================================
  // KONTRAT zorunlu fonksiyonları
  // =========================================================================

  let closeTimer = null;

  window.ctViewerAttach = function({ stream, name, hue }) {
    // Paylaşım kısa süre kesilip geri geldiyse, bekleyen "kapan" zamanlayıcısını iptal et.
    clearTimeout(closeTimer);
    currentName = name || 'Kullanıcı';
    nameEl.textContent = currentName + ' ekranını paylaşıyor';
    document.title = currentName + ' — Counter Talk';
    updateAvatarColor(currentName, hue);
    
    // Video stream'i bağla
    video.srcObject = stream;
    
    // Görüntü yükleniyor state'i gizle, video göster
    loadingEl.style.display = 'none';
    stoppedEl.classList.remove('show');
    video.style.display = 'block';
    
    showToolbar();
  };

  window.ctViewerDetach = function(reason) {
    
    // Video kapatılsın
    video.style.display = 'none';
    
    // Durdurma mesajı göster
    stoppedText.textContent = currentName + ' paylaşımı durdurdu';
    stoppedEl.classList.add('show');
    
    // 3 saniye sonra pencereyi kapat
    clearTimeout(closeTimer);
    closeTimer = setTimeout(function() {
      window.close();
    }, 3000);
  };

  // =========================================================================
  // Ses kontrolü
  // =========================================================================

  muteBtn.addEventListener('click', function(e) {
    e.preventDefault();
    isMuted = !isMuted;
    video.muted = isMuted;
    
    // Görsel güncelle: ses açıkken hoparlör simgesi, kapalıyken üstü çizili hoparlör
    muteBtn.classList.toggle('is-on', !isMuted);
    muteBtn.title = isMuted ? 'Sesi aç' : 'Sesi kapat';
    muteBtn.setAttribute('aria-label', muteBtn.title);
    
    // Çal (ses varsa)
    if (!isMuted) {
      video.play();
    }
  });

  // =========================================================================
  // Her zaman üstte düğmesi
  // =========================================================================

  if (typeof window.ctViewerPin === 'function') {
    pinBtn.hidden = false;
    pinBtn.addEventListener('click', function(e) {
      e.preventDefault();
      const next = !pinBtn.classList.contains('pinned');
      window.ctViewerPin(next);
      pinBtn.classList.toggle('pinned', next);
      pinBtn.title = next ? 'Her zaman üstte: açık' : 'Her zaman üstte';
      pinBtn.setAttribute('aria-pressed', String(next));
    });
  } else {
    pinBtn.hidden = true;
  }

  // =========================================================================
  // Tam ekran
  // =========================================================================

  fullscreenBtn.addEventListener('click', function(e) {
    e.preventDefault();
    if (!isFullscreen) {
      document.documentElement.requestFullscreen().then(function() {
        isFullscreen = true;
      }).catch(function(err) {
        console.error('[Viewer] Fullscreen request failed:', err);
      });
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen().then(function() {
          isFullscreen = false;
        });
      }
    }
  });

  // Esc ile tam ekrandan çık
  document.addEventListener('fullscreenchange', function() {
    isFullscreen = !!document.fullscreenElement;
  });

  // =========================================================================
  // Çift tıklamayla tam ekran aç/kapat
  // =========================================================================

  videoContainer.addEventListener('dblclick', function(e) {
    e.preventDefault();
    fullscreenBtn.click();
  });

  // =========================================================================
  // Kapat düğmesi
  // =========================================================================

  closeBtn.addEventListener('click', function(e) {
    e.preventDefault();
    window.close();
  });

  // =========================================================================
  // Araç çubuğu görünürlüğü (fareyle otomatik gizle)
  // =========================================================================

  function showToolbar() {
    toolbar.classList.remove('hidden');
    clearTimeout(toolbarHideTimer);
    
    toolbarHideTimer = setTimeout(function() {
      if (!document.fullscreenElement) {
        toolbar.classList.add('hidden');
      }
    }, 1500);
  }

  videoContainer.addEventListener('mousemove', showToolbar);
  videoContainer.addEventListener('mouseenter', showToolbar);
  toolbar.addEventListener('mouseenter', function() {
    clearTimeout(toolbarHideTimer);
  });

  // Başlangıçta toolbar göster
  showToolbar();

  // =========================================================================
  // Demo modu
  // =========================================================================

  function getDemoParams() {
    const params = new URLSearchParams(window.location.search);
    return {
      demo: params.has('demo') && params.get('demo') !== '0',
      peer: params.get('peer')
    };
  }

  function createDemoStream() {
    // Canvas oluştur ve renk değiştiren görüntü yarat
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    
    const ctx = canvas.getContext('2d');
    let hue = 0;
    
    function drawFrame() {
      hue = (hue + 1) % 360;
      
      // Gradyan arka plan
      const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      gradient.addColorStop(0, 'hsl(' + hue + ', 100%, 50%)');
      gradient.addColorStop(1, 'hsl(' + (hue + 180) % 360 + ', 100%, 50%)');
      
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      // Daire
      ctx.fillStyle = 'hsl(' + (hue + 180) % 360 + ', 100%, 50%)';
      ctx.beginPath();
      ctx.arc(canvas.width / 2, canvas.height / 2, 100 + 50 * Math.sin(demoFrameCount / 10), 0, Math.PI * 2);
      ctx.fill();
      
      // Metin
      ctx.fillStyle = 'white';
      ctx.font = 'bold 48px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DEMO — Renk Değiştiren Görüntü', canvas.width / 2, canvas.height / 2 - 100);
      ctx.fillText('Frame: ' + demoFrameCount, canvas.width / 2, canvas.height / 2 + 100);
      
      demoFrameCount++;
      requestAnimationFrame(drawFrame);
    }
    
    drawFrame();
    return canvas.captureStream(30); // 30 FPS
  }

  // Demo modunu başlat
  const demoParams = getDemoParams();
  if (demoParams.demo) {
    isDemoMode = true;
    
    // 100ms sonra demo başlat
    setTimeout(function() {
      const demoStream = createDemoStream();
      window.ctViewerAttach({
        stream: demoStream,
        name: 'Demo'
      });
      
      // 10 saniye sonra detach çağrı
      setTimeout(function() {
        window.ctViewerDetach('Demo sona erdi');
      }, 10000);
    }, 100);
  } else {
    // Normal modda: görüntü bekleniyor göster (araç çubuğu görünür kalır; kapatılabilsin)
    nameEl.textContent = 'Bağlanıyor…';
    loadingEl.style.display = 'flex';
    video.style.display = 'none';
    stoppedEl.classList.remove('show');
  }

  // =========================================================================
  // Avatar rengi (HSL oluştur)
  // =========================================================================

  // Addan renk oluştur
  function nameToHue(name) {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = ((hash << 5) - hash) + name.charCodeAt(i);
      hash = hash & hash; // 32-bit convert
    }
    return Math.abs(hash) % 360;
  }

  // Avatar'ın rengini ayarla (ana pencere KONTRAT'taki hue değerini verirse onu kullan)
  let currentHue = null;
  function updateAvatarColor(name, givenHue) {
    if (typeof givenHue === 'number' && isFinite(givenHue)) currentHue = givenHue;
    const hue = currentHue !== null ? currentHue : nameToHue(name);
    const isDark = document.documentElement.dataset.theme === 'dark';
    const lightness = isDark ? '28%' : '88%';
    avatarDot.style.backgroundColor = 'hsl(' + hue + ' 62% ' + lightness + ')';
  }

  // Başlangıçta ve tema değişiminde update et
  updateAvatarColor(currentName || 'Kullanıcı');

  // Tema değişimini dinle
  const observer = new MutationObserver(function() {
    updateAvatarColor(currentName || 'Kullanıcı');
  });

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  });

})();

