// Tema (açık/koyu) ve renk paleti. <head> içinde, CSS'ten önce yüklenir ki sayfa yanlış renkte yanıp sönmesin.
(function () {
  'use strict';

  var root = document.documentElement;
  var PALETTES = ['mono', 'pastel', 'ocean', 'sage'];

  function get(key) {
    try { return window.localStorage.getItem(key); } catch (err) { return null; }
  }
  function set(key, value) {
    try { window.localStorage.setItem(key, value); } catch (err) {}
  }

  var prefersDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var savedTheme = get('countertalk:theme');
  var savedPalette = get('countertalk:palette');
  root.dataset.theme = savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : (prefersDark ? 'dark' : 'light');
  root.dataset.palette = PALETTES.indexOf(savedPalette) >= 0 ? savedPalette : 'pastel';  // varsayılan: mavi

  function sync() {
    var buttons = document.querySelectorAll('[data-set-palette]');
    for (var i = 0; i < buttons.length; i++) {
      var on = buttons[i].getAttribute('data-set-palette') === root.dataset.palette;
      buttons[i].setAttribute('aria-checked', String(on));
      buttons[i].tabIndex = on ? 0 : -1;
    }
    var toggle = document.getElementById('theme-toggle');
    if (toggle) toggle.setAttribute('aria-label', root.dataset.theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç');
  }

  function setPalette(name) {
    if (PALETTES.indexOf(name) < 0) return;
    root.dataset.palette = name;
    set('countertalk:palette', name);
    sync();
  }

  // Tema değişimi: destekleyen tarayıcılarda düğmeden yayılan dairesel geçiş.
  function toggleTheme(button) {
    var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    var flip = function () {
      root.dataset.theme = next;
      set('countertalk:theme', next);
      sync();
    };
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduce || !button) { flip(); return; }
    var r = button.getBoundingClientRect();
    var x = r.left + r.width / 2;
    var y = r.top + r.height / 2;
    var end = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    document.startViewTransition(flip).ready.then(function () {
      document.documentElement.animate(
        { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + end + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 560, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(function () {});
  }

  function bind() {
    var group = document.querySelector('.swatches');
    if (group) {
      group.addEventListener('click', function (event) {
        var button = event.target.closest('[data-set-palette]');
        if (button) setPalette(button.getAttribute('data-set-palette'));
      });
      group.addEventListener('keydown', function (event) {
        var step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : (event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0);
        if (!step) return;
        event.preventDefault();
        var index = (PALETTES.indexOf(root.dataset.palette) + step + PALETTES.length) % PALETTES.length;
        setPalette(PALETTES[index]);
        var next = group.querySelector('[data-set-palette="' + PALETTES[index] + '"]');
        if (next) next.focus();
      });
    }
    var toggle = document.getElementById('theme-toggle');
    if (toggle) toggle.addEventListener('click', function () { toggleTheme(toggle); });
    sync();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
