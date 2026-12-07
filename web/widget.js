/**
 * Counter Talk — Widget (G03)
 * Oyunun üstünde duran küçük şerit. Daraltılmış: 460×76, genişletilmiş: 460×196.
 * Veri: window.ctWidget (Electron) ya da widget-mock.js (tarayıcıda deneme).
 *
 * Kurallar:
 *  - Durum saniyede 10 kez gelir; DOM baştan kurulmaz, var olan öğeler güncellenir.
 *  - Tıklamalar tek bir dinleyiciyle (olay devri) yakalanır; her güncellemede dinleyici eklenmez.
 *  - Karşı taraftan gelen her metin (isim, kimlik) textContent / dataset ile yazılır, HTML olarak değil.
 */
(function () {
  'use strict';

  var api = window.ctWidget;
  var MAX_AVATARS = 5;
  var SPEAKING = 0.08;

  var state = null;
  var expanded = false;

  var $ = function (id) { return document.getElementById(id); };
  var els = {
    root: $('ct-widget'),
    avatars: $('ct-avatars'),
    notJoined: $('ct-not-joined'),
    mute: $('ct-mute-btn'),
    share: $('ct-share-btn'),
    sound: $('ct-sound-btn'),
    close: $('ct-close-btn'),
    sizeDown: $('ct-size-down'),
    sizeUp: $('ct-size-up'),
    showMain: $('ct-show-main-btn'),
    expand: $('ct-expand-btn'),
    panel: $('ct-panel'),
    room: $('ct-room-code'),
    net: $('ct-net-status'),
    list: $('ct-peers-list')
  };

  if (!api) {
    els.notJoined.hidden = false;
    els.notJoined.querySelector('p').textContent = 'Widget bağlantısı yok';
    return;
  }

  /* ---------------------------------------------------------------- yardımcılar */

  function initials(name) {
    var parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return (parts[0].charAt(0) + (parts[1] ? parts[1].charAt(0) : '')).toUpperCase();
  }

  function hueOf(person) {
    var h = Number(person && person.hue);
    return isFinite(h) ? Math.round(h) % 360 : 0;
  }

  function statusText(peer) {
    if (peer.muted) return 'Sessizde' + (peer.route ? ' • ' + peer.route : '');
    switch (peer.conn) {
      case 'connecting': return 'Bağlanıyor…';
      case 'reconnecting': return 'Yeniden bağlanıyor…';
      case 'failed': return 'Bağlantı yok';
      default: {
        var text = 'Bağlı';
        if (peer.route) text += ' • ' + peer.route;
        if (typeof peer.rtt === 'number') text += ' • ' + peer.rtt + ' ms';
        return text;
      }
    }
  }

  function svg(paths) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  }
  var ICON_MUTED = svg('<path d="M2 2l20 20"/><path d="M15 9.3V5a3 3 0 0 0-5.7-1.3"/><path d="M19 10v1a7 7 0 0 1-1.1 3.8"/><path d="M5 10v1a7 7 0 0 0 11.3 5.5"/>');
  var ICON_SCREEN = svg('<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4"/>');
  var ICON_EYE = svg('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>');

  /* ---------------------------------------------------------------- avatarlar (şerit) */

  // Her avatar bir kez oluşturulur; sonra sadece sınıfları ve yazıları güncellenir.
  function makeAvatar() {
    var node = document.createElement('div');
    node.className = 'ct-avatar';
    node.innerHTML = '<span class="ct-avatar-text"></span>' +
      '<span class="ct-avatar-badge muted-icon" hidden>' + ICON_MUTED + '</span>' +
      '<span class="ct-avatar-badge sharing-icon" hidden>' + ICON_SCREEN + '</span>';
    return node;
  }

  function updateAvatar(node, person, isMe) {
    node.dataset.peerId = isMe ? '' : String(person.id || '');
    node.style.setProperty('--avatar-hue', hueOf(person));
    var text = node.querySelector('.ct-avatar-text');
    var label = initials(person.name);
    if (text.textContent !== label) text.textContent = label;

    var speaking = !person.muted && Number(person.speaking) > SPEAKING;
    node.classList.toggle('speaking', speaking);
    node.style.setProperty('--level', speaking ? Math.min(1, Number(person.speaking) || 0).toFixed(2) : '0');
    node.classList.toggle('muted', !!person.muted);
    node.classList.toggle('disconnected', !isMe && person.conn && person.conn !== 'connected');
    node.classList.toggle('me', isMe);

    var canView = !isMe && !!person.sharing;
    node.classList.toggle('can-view', canView);
    node.classList.toggle('viewing', canView && !!person.viewing);
    node.querySelector('.muted-icon').hidden = !person.muted;
    node.querySelector('.sharing-icon').hidden = !canView;

    var title = isMe
      ? person.name + ' (sen)' + (person.muted ? ' • Sessizde' : '')
      : person.name + ' — ' + statusText(person) + (canView ? (person.viewing ? ' • izlemeyi kapatmak için tıkla' : ' • ekranını izlemek için tıkla') : '');
    if (node.title !== title) node.title = title;
    if (canView) {
      node.setAttribute('role', 'button');
      node.setAttribute('tabindex', '0');
      node.setAttribute('aria-label', title);
    } else {
      node.removeAttribute('role');
      node.removeAttribute('tabindex');
      node.removeAttribute('aria-label');
    }
  }

  function renderAvatars() {
    var people = [state.me].concat((state.peers || []).slice(0, MAX_AVATARS - 1));
    var extra = Math.max(0, (state.peers || []).length - (MAX_AVATARS - 1));

    var nodes = els.avatars.querySelectorAll('.ct-avatar');
    for (var i = 0; i < people.length; i++) {
      var node = nodes[i] || els.avatars.insertBefore(makeAvatar(), els.avatars.querySelector('.ct-more'));
      updateAvatar(node, people[i], i === 0);
    }
    for (var j = people.length; j < nodes.length; j++) nodes[j].remove();

    var more = els.avatars.querySelector('.ct-more');
    if (extra > 0) {
      if (!more) {
        more = document.createElement('div');
        more.className = 'ct-more';
        els.avatars.appendChild(more);
      }
      more.textContent = '+' + extra;
      more.title = extra + ' kişi daha';
    } else if (more) {
      more.remove();
    }
  }

  /* ---------------------------------------------------------------- liste (genişletilmiş) */

  function makeRow() {
    var row = document.createElement('div');
    row.className = 'ct-peer-item';
    row.innerHTML = '<span class="ct-peer-avatar"></span>' +
      '<span class="ct-peer-info"><span class="ct-peer-name"></span><span class="ct-peer-status"></span></span>' +
      '<button class="ct-btn-watch" type="button">' + ICON_EYE + '<span></span></button>';
    return row;
  }

  function updateRow(row, peer) {
    row.dataset.peerId = String(peer.id || '');
    var avatar = row.querySelector('.ct-peer-avatar');
    avatar.style.setProperty('--avatar-hue', hueOf(peer));
    avatar.textContent = initials(peer.name);
    avatar.classList.toggle('speaking', !peer.muted && Number(peer.speaking) > SPEAKING);
    row.querySelector('.ct-peer-name').textContent = peer.name;
    var status = row.querySelector('.ct-peer-status');
    status.textContent = statusText(peer);
    status.classList.toggle('muted', !!peer.muted);
    status.classList.toggle('warn', peer.conn === 'failed' || peer.conn === 'reconnecting');
    var watch = row.querySelector('.ct-btn-watch');
    watch.hidden = !peer.sharing;
    watch.classList.toggle('on', !!peer.viewing);
    watch.querySelector('span').textContent = peer.viewing ? 'Kapat' : 'İzle';
    watch.setAttribute('aria-label', (peer.viewing ? 'İzlemeyi kapat: ' : 'Ekranını izle: ') + peer.name);
  }

  function renderList() {
    els.room.textContent = state.room ? 'Oda ' + state.room : '';
    var netText = state.net === 'ok' ? 'Sinyal bağlı' : (state.net === 'warn' ? 'Sinyal yeniden bağlanıyor' : '');
    els.net.textContent = netText;
    els.net.classList.toggle('warn', state.net === 'warn');

    var peers = state.peers || [];
    var rows = els.list.querySelectorAll('.ct-peer-item');
    for (var i = 0; i < peers.length; i++) updateRow(rows[i] || els.list.appendChild(makeRow()), peers[i]);
    for (var j = peers.length; j < rows.length; j++) rows[j].remove();

    var empty = els.list.querySelector('.ct-empty');
    if (!peers.length && !empty) {
      empty = document.createElement('p');
      empty.className = 'ct-empty';
      empty.textContent = 'Odada senden başka kimse yok.';
      els.list.appendChild(empty);
    } else if (peers.length && empty) {
      empty.remove();
    }
  }

  /* ---------------------------------------------------------------- durum */

  function render(next) {
    state = next && typeof next === 'object' ? next : null;
    var joined = !!(state && state.joined && state.me);

    els.notJoined.hidden = joined;
    els.avatars.hidden = !joined;
    els.mute.disabled = !joined;
    els.share.disabled = !joined;
    els.expand.disabled = !joined;
    // Müzik düğmesi sadece yönetici koduyla girene görünür: bas çalsın, tekrar bas dursun.
    els.sound.hidden = !(joined && state.me.admin);
    var playing = !!(joined && state.me.soundPlaying);
    els.sound.classList.toggle('is-on', playing);
    els.sound.title = playing ? 'Sesi durdur' : 'Sesi çal';
    els.sound.setAttribute('aria-label', els.sound.title);
    els.sound.setAttribute('aria-pressed', String(playing));
    if (!joined) {
      if (expanded) setExpanded(false);
      return;
    }

    renderAvatars();
    if (expanded) renderList();

    var muted = !!state.me.muted;
    els.mute.classList.toggle('is-muted', muted);
    els.mute.title = muted ? 'Mikrofonu aç' : 'Mikrofonu kapat';
    els.mute.setAttribute('aria-label', els.mute.title);
    els.mute.setAttribute('aria-pressed', String(muted));

    var sharing = !!state.me.sharing;
    els.share.classList.toggle('is-on', sharing);
    els.share.title = sharing ? 'Paylaşımı durdur' : 'Bu ekranı paylaş';
    els.share.setAttribute('aria-label', els.share.title);
    els.share.setAttribute('aria-pressed', String(sharing));
  }

  function setExpanded(value) {
    expanded = !!value;
    els.root.dataset.state = expanded ? 'expanded' : 'collapsed';
    els.panel.hidden = !expanded;
    els.expand.setAttribute('aria-expanded', String(expanded));
    els.expand.title = expanded ? 'Ayrıntıları gizle' : 'Ayrıntıları göster';
    els.expand.setAttribute('aria-label', els.expand.title);
    if (expanded && state && state.joined) renderList();
    if (api.setExpanded) api.setExpanded(expanded);
  }

  /* ---------------------------------------------------------------- olaylar (tek seferlik) */

  function toggleViewer(peerId) {
    if (!peerId || !state) return;
    var peer = (state.peers || []).find(function (p) { return String(p.id) === peerId; });
    if (!peer || !peer.sharing) return;
    api.command({ type: peer.viewing ? 'closeViewer' : 'openViewer', peerId: peer.id });
  }

  els.avatars.addEventListener('click', function (event) {
    var node = event.target.closest('.ct-avatar.can-view');
    if (node) toggleViewer(node.dataset.peerId);
  });
  els.avatars.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    var node = event.target.closest('.ct-avatar.can-view');
    if (node) { event.preventDefault(); toggleViewer(node.dataset.peerId); }
  });
  els.list.addEventListener('click', function (event) {
    var button = event.target.closest('.ct-btn-watch');
    var row = button && button.closest('.ct-peer-item');
    if (row) toggleViewer(row.dataset.peerId);
  });

  els.mute.addEventListener('click', function () { api.command({ type: 'toggleMute' }); });
  els.share.addEventListener('click', function () {
    api.command({ type: state && state.me && state.me.sharing ? 'stopShare' : 'shareThisScreen' });
  });
  els.close.addEventListener('click', function () { if (api.hide) api.hide(); });
  els.sizeDown.addEventListener('click', function () { if (api.scale) api.scale(-1); });
  els.sizeUp.addEventListener('click', function () { if (api.scale) api.scale(1); });
  // Ctrl + fare tekerleği ile de boyut değişir.
  window.addEventListener('wheel', function (event) {
    if (!event.ctrlKey || !api.scale) return;
    event.preventDefault();
    api.scale(event.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  els.sound.addEventListener('click', function () { api.command({ type: 'toggleSound' }); });
  els.showMain.addEventListener('click', function () { if (api.showMain) api.showMain(); });
  els.expand.addEventListener('click', function () { setExpanded(!expanded); });

  /* ---------------------------------------------------------------- boşta soluklaşma */

  var IDLE_MS = 2000;
  var idleTimer = null;
  var hovering = false;

  function wake() {
    els.root.classList.remove('is-idle');
    clearTimeout(idleTimer);
    if (hovering) return;
    idleTimer = setTimeout(function () { els.root.classList.add('is-idle'); }, IDLE_MS);
  }

  document.documentElement.addEventListener('mouseenter', function () { hovering = true; wake(); });
  document.documentElement.addEventListener('mouseleave', function () { hovering = false; wake(); });
  document.addEventListener('mousemove', function () { if (!hovering) { hovering = true; wake(); } });
  document.addEventListener('focusin', wake);
  // Widget her göründüğünde önce tam görünür başlasın, 2 sn sonra soluklaşsın.
  if (api.onShown) api.onShown(function () { hovering = false; wake(); });
  wake();

  render(null);
  api.onState(render);
})();
