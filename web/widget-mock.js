/**
 * Counter Talk — Widget Mock Verisi (G03)
 * 
 * widget.html açılırken window.ctWidget yoksa, bu script sahte veriyi sağlar.
 * Tarayıcıda Electron olmadan widget'ı test etmek için kullanılır.
 * - 4 kişi (ben + 3 başkası)
 * - Rastgele konuşma seviyeleri
 * - Saniyede 10 güncelleme
 */

(function () {
  'use strict';

  // Zaten gerçek API varsa, mock'u yükleme
  if (window.ctWidget) {
    return;
  }

  // =========================================================================
  // Mock Verisi
  // =========================================================================

  var PEOPLE = [
    { id: 'me-1', name: 'Ahmet', hue: 210, role: 'me' },
    { id: 'peer-1', name: 'Burak', hue: 34 },
    { id: 'peer-2', name: 'Çiğdem', hue: 280 },
    { id: 'peer-3', name: 'Duygu', hue: 120 }
  ];

  var mockState = {
    v: 1,
    joined: true,
    room: 'ABC12345',
    net: 'ok',
    me: {
      id: PEOPLE[0].id,
      name: PEOPLE[0].name,
      hue: PEOPLE[0].hue,
      muted: false,
      speaking: 0,
      sharing: false
    },
    peers: [
      {
        id: PEOPLE[1].id,
        name: PEOPLE[1].name,
        hue: PEOPLE[1].hue,
        muted: false,
        speaking: 0.5,
        conn: 'connected',
        route: 'doğrudan',
        rtt: 42,
        sharing: true,
        viewing: false
      },
      {
        id: PEOPLE[2].id,
        name: PEOPLE[2].name,
        hue: PEOPLE[2].hue,
        muted: true,
        speaking: 0,
        conn: 'connected',
        route: 'doğrudan',
        rtt: 38,
        sharing: false,
        viewing: false
      },
      {
        id: PEOPLE[3].id,
        name: PEOPLE[3].name,
        hue: PEOPLE[3].hue,
        muted: false,
        speaking: 0.3,
        conn: 'connected',
        route: 'TURN',
        rtt: 156,
        sharing: false,
        viewing: false
      }
    ]
  };

  // =========================================================================
  // Mock API
  // =========================================================================

  var stateListeners = [];
  var expanded = false;

  window.ctWidget = {
    onState: function (callback) {
      stateListeners.push(callback);
      // Hemen mevcut durumu gönder
      callback(mockState);
      // Dinleyiciden çık fonksiyonu döndür
      return function () {
        var idx = stateListeners.indexOf(callback);
        if (idx >= 0) stateListeners.splice(idx, 1);
      };
    },

    command: function (cmd) {
      console.log('[widget-mock] Komut:', cmd);
      
      if (cmd.type === 'toggleMute') {
        mockState.me.muted = !mockState.me.muted;
        broadcastState();
      } else if (cmd.type === 'shareThisScreen') {
        mockState.me.sharing = true;
        broadcastState();
      } else if (cmd.type === 'stopShare') {
        mockState.me.sharing = false;
        broadcastState();
      } else if (cmd.type === 'openViewer') {
        var peer = mockState.peers.find(function (p) { return p.id === cmd.peerId; });
        if (peer) peer.viewing = true;
        broadcastState();
      } else if (cmd.type === 'closeViewer') {
        var peer = mockState.peers.find(function (p) { return p.id === cmd.peerId; });
        if (peer) peer.viewing = false;
        broadcastState();
      }
    },

    setExpanded: function (value) {
      expanded = value;
      console.log('[widget-mock] Genişlet:', value);
    },

    showMain: function () {
      console.log('[widget-mock] Ana pencereyi göster');
    }
  };

  // =========================================================================
  // Durum Yayınlama
  // =========================================================================

  function broadcastState() {
    stateListeners.forEach(function (listener) {
      try {
        listener(mockState);
      } catch (err) {
        console.error('[widget-mock] Dinleyici hatası:', err);
      }
    });
  }

  // =========================================================================
  // Rastgele Konuşma Seviyeleri
  // =========================================================================

  function randomSpeakingLevel() {
    var rand = Math.random();
    if (rand < 0.3) return 0; // 30% sessiz
    if (rand < 0.6) return Math.random() * 0.3; // 30% hafif konuşan
    return 0.3 + Math.random() * 0.7; // 40% orta-yüksek konuşan
  }

  // Saniyede 10 kez güncelle (100ms aralıklar)
  setInterval(function () {
    // Ben konuşma seviyesi
    mockState.me.speaking = randomSpeakingLevel();

    // Diğerleri konuşma seviyeleri
    if (mockState.peers) {
      mockState.peers.forEach(function (peer) {
        if (!peer.muted) {
          peer.speaking = randomSpeakingLevel();
        } else {
          peer.speaking = 0;
        }
      });
    }

    broadcastState();
  }, 100);

  console.log('[widget-mock] Mock API yüklendi. 4 kişi, rastgele konuşma seviyeleri.');
})();
