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

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
