/**
 * tray.js — Sistem tepsisi menüsü
 * Electron dışında da yüklenir; require('electron') sadece fonksiyonlarda çağrılır.
 */

/**
 * Sistem tepsisini oluştur ve yönet
 * @param {object} options
 *   - iconPath: string — tepsi ikonu yolu (build/icon.ico)
 *   - onShowMain: function — "Counter Talk'u aç" seçildi
 *   - onToggleWidget: function — Widget seçildi
 *   - onToggleMute: function — Mikrofon seçildi
 *   - onQuit: function — Çıkış seçildi
 *   - settings: object — settings modülü (onChange dinlemek için)
 * @returns {object} tray — update(state) metodu olan nesne
 */
// Windows açılışında başlat. Kurulu uygulamada sadece exe yeterli; geliştirirken (npm start)
// electron.exe'ye proje klasörü de verilmeli. "--gizli": açılışta pencere göstermeden tepsiye in.
function applyLoginItem(on) {
  const { app } = require('electron');
  const args = app.isPackaged ? [] : [app.getAppPath()];
  try {
    app.setLoginItemSettings({ openAtLogin: !!on, path: process.execPath, args: args.concat(['--gizli']) });
  } catch (err) {
    console.warn('Windows ile başlatma ayarlanamadı:', err.message);
  }
}

function createTray(options) {
  const { Tray, Menu } = require('electron');
  const { iconPath, onShowMain, onToggleWidget, onToggleMute, onQuit, onToggleGpu, onOpenLog, settings } = options;

  let currentState = {
    joined: false,
    muted: false,
    room: null,
    peerCount: 0,
    widgetVisible: true
  };

  const tray = new Tray(iconPath);

  /**
   * Menüyü güncelle ve ipucunu ayarla
   */
  function updateMenu() {
    const tooltipText = currentState.joined
      ? `Counter Talk — ${currentState.room} • ${currentState.peerCount} kişi`
      : 'Counter Talk — odada değil';

    tray.setToolTip(tooltipText);

    const menu = Menu.buildFromTemplate([
      {
        label: 'Counter Talk\'u aç',
        click: onShowMain
      },
      {
        label: 'Widget',
        type: 'checkbox',
        checked: currentState.widgetVisible,
        click: onToggleWidget
      },
      {
        label: 'Mikrofon kapalı',
        type: 'checkbox',
        checked: currentState.muted,
        enabled: currentState.joined,
        click: onToggleMute
      },
      { type: 'separator' },
      {
        label: 'Windows ile başlat',
        type: 'checkbox',
        checked: settings.get('launchAtStartup'),
        click: () => {
          const newValue = !settings.get('launchAtStartup');
          settings.set('launchAtStartup', newValue);
          applyLoginItem(newValue);
        }
      },
      { type: 'separator' },
      {
        // Beyaz ekran / görüntü bozulması için. Değişince uygulama yeniden başlar.
        label: 'Grafik hızlandırmayı kapat (beyaz ekran olursa)',
        type: 'checkbox',
        checked: !!settings.get('gpuOff'),
        visible: typeof onToggleGpu === 'function',
        click: () => { if (onToggleGpu) onToggleGpu(); }
      },
      {
        label: 'Hata kaydını aç',
        visible: typeof onOpenLog === 'function',
        click: () => { if (onOpenLog) onOpenLog(); }
      },
      { type: 'separator' },
      {
        label: 'Çıkış',
        click: onQuit
      }
    ]);

    tray.setContextMenu(menu);
  }

  // İlk menüyü oluştur
  updateMenu();

  // Tepsi ikonuna tek tık: ana pencereyi aç
  tray.on('click', () => {
    onShowMain();
  });

  // settings.onChange dinle
  settings.onChange((key, value) => {
    if (key === 'launchAtStartup') {
      updateMenu();
    }
  });

  return {
    /**
     * Durum güncelle ve menüyü yenile
     * @param {object} state
     *   - joined: bool
     *   - muted: bool
     *   - room: string|null
     *   - peerCount: number
     *   - widgetVisible: bool
     */
    update(state) {
      currentState = { ...currentState, ...state };
      updateMenu();
    },

    // Windows bildirim balonu (bir kerelik bilgiler için)
    balloon(title, content) {
      try { tray.displayBalloon({ iconType: 'info', title, content }); } catch (err) {}
    },

    destroy() {
      try { tray.destroy(); } catch (err) {}
    }
  };
}

module.exports = { createTray, applyLoginItem };
