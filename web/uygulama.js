// Masaüstü uygulamasına özel: çerçevesiz pencere düğmeleri ve "W" (widget modu) düğmesi.
// Tarayıcıda window.ctApp olmadığı için hiçbir şey yapmaz; düğmeler gizli kalır.
(function () {
  'use strict';

  var app = window.ctApp;
  if (!app || !app.isApp) return;
  document.documentElement.classList.add('is-app');

  function bind() {
    var box = document.getElementById('app-ctl');
    if (!box) return;
    box.hidden = false;

    var on = function (id, fn) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };
    on('app-widget', function () { app.enterWidgetMode(); });
    on('app-min', function () { app.windowControl('minimize'); });
    on('app-max', function () { app.windowControl('toggleMaximize'); });
    on('app-close', function () { app.windowControl('close'); });

    bindFontSize();

    var max = document.getElementById('app-max');
    if (app.onWindowState) {
      app.onWindowState(function (state) {
        var maximized = !!(state && state.maximized);
        document.documentElement.classList.toggle('is-maximized', maximized);
        if (max) {
          max.title = maximized ? 'Eski boyutuna getir' : 'Büyüt';
          max.setAttribute('aria-label', max.title);
        }
      });
    }
  }

  /* ---- yazı boyutu (herkes kendi ekranına göre ayarlar; bu bilgisayarda hatırlanır) ---- */
  var SIZES = [0.9, 1, 1.1, 1.2, 1.35, 1.5];
  var DEFAULT_SIZE = 1.1;

  function readSize() {
    var v = NaN;
    try { v = parseFloat(window.localStorage.getItem('countertalk:yazi')); } catch (err) {}
    return SIZES.indexOf(v) >= 0 ? v : DEFAULT_SIZE;
  }

  function applySize(v) {
    if (app.setZoom) app.setZoom(v);
    try { window.localStorage.setItem('countertalk:yazi', String(v)); } catch (err) {}
    var val = document.getElementById('font-val');
    if (val) val.textContent = Math.round(v * 100) + '%';
    var down = document.getElementById('font-down');
    var up = document.getElementById('font-up');
    if (down) down.disabled = v <= SIZES[0];
    if (up) up.disabled = v >= SIZES[SIZES.length - 1];
  }

  function stepSize(dir) {
    var i = SIZES.indexOf(readSize());
    var next = dir === 0 ? DEFAULT_SIZE : SIZES[Math.min(SIZES.length - 1, Math.max(0, i + dir))];
    applySize(next);
  }

  function bindFontSize() {
    var box = document.getElementById('font-ctl');
    if (!box || !app.setZoom) return;
    box.hidden = false;
    document.getElementById('font-down').addEventListener('click', function () { stepSize(-1); });
    document.getElementById('font-up').addEventListener('click', function () { stepSize(1); });
    // Ctrl + / Ctrl − / Ctrl 0 (uygulama menüsü olmadığı için kendimiz dinliyoruz)
    window.addEventListener('keydown', function (e) {
      if (!e.ctrlKey || e.altKey) return;
      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { e.preventDefault(); stepSize(1); }
      else if (e.key === '-' || e.code === 'NumpadSubtract') { e.preventDefault(); stepSize(-1); }
      else if (e.key === '0' || e.code === 'Numpad0') { e.preventDefault(); stepSize(0); }
    });
    applySize(readSize());
  }

  if (app.setZoom) app.setZoom(readSize());   // sayfa çizilmeden önce uygula

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
