/**
 * hotkeys.js — Küresel klavye kısayolları
 * Electron dışında da yüklenir; require('electron') sadece fonksiyonlarda çağrılır.
 */

/**
 * Küresel kısayolları kaydet ve yönet
 * @param {object} settings — settings modülü
 * @param {object} options
 *   - onToggleMute: function — Mute kısayolu basıldı
 *   - onToggleWidget: function — Widget kısayolu basıldı
 * @returns {function} stop — kısayolları kaldıran fonksiyon
 */
function registerHotkeys(settings, options) {
  const { onToggleMute, onToggleWidget } = options;
  const { globalShortcut } = require('electron');

  let registeredShortcuts = [];

  /**
   * Kısayolları yeniden kaydet (ayarlar değişince çağrılır)
   */
  function register() {
    // Önceki kayıtları temizle
    registeredShortcuts.forEach(shortcut => {
      try {
        globalShortcut.unregister(shortcut);
      } catch (err) {
        // Zaten kayıtlı değilse hata görmezden gel
      }
    });
    registeredShortcuts = [];

    const muteHotkey = settings.get('muteHotkey');
    const widgetHotkey = settings.get('widgetHotkey');

    // Mute kısayolunu kaydet
    try {
      if (globalShortcut.register(muteHotkey, onToggleMute)) {
        registeredShortcuts.push(muteHotkey);
      } else {
        console.warn(`Mute kısayolu kaydedilemedi: ${muteHotkey} (başka program kullanıyor olabilir)`);
      }
    } catch (err) {
      console.warn(`Mute kısayolu kaydedilirken hata: ${err.message}`);
    }

    // Widget kısayolunu kaydet
    try {
      if (globalShortcut.register(widgetHotkey, onToggleWidget)) {
        registeredShortcuts.push(widgetHotkey);
      } else {
        console.warn(`Widget kısayolu kaydedilemedi: ${widgetHotkey} (başka program kullanıyor olabilir)`);
      }
    } catch (err) {
      console.warn(`Widget kısayolu kaydedilirken hata: ${err.message}`);
    }
  }

  // İlk kayıt
  register();

  // settings değişikliğini dinle
  const unsubscribe = settings.onChange((key, value) => {
    if (key === 'muteHotkey' || key === 'widgetHotkey') {
      register();
    }
  });

  /**
   * Tüm kısayolları kaldır
   */
  function stop() {
    registeredShortcuts.forEach(shortcut => {
      try {
        globalShortcut.unregister(shortcut);
      } catch (err) {
        console.warn(`Kısayol kaldırılırken hata: ${err.message}`);
      }
    });
    registeredShortcuts = [];
    unsubscribe();
  }

  return stop;
}

module.exports = { registerHotkeys };
