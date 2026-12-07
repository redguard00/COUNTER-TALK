/**
 * settings.js — Ayarları diske kaydeden modül
 * Electron dışında da yüklenir; require('electron') sadece fonksiyonlarda çağrılır.
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_SETTINGS = {
  widgetVisible: true,
  widgetBounds: null,
  widgetOpacity: 1,
  // Ctrl+Shift+M Discord'da, Ctrl+Shift+W tarayıcıda "tüm pencereleri kapat"; çakışmasın diye Alt+Shift.
  muteHotkey: 'Alt+Shift+M',
  widgetHotkey: 'Alt+Shift+W',
  launchAtStartup: false,
  closeToTray: true
};

class Settings {
  constructor() {
    this.data = { ...DEFAULT_SETTINGS };
    this.dirty = false;
    this.writeTimer = null;
    this.changeListeners = [];
    this.configDir = null; // Test modu için kaydedilmiş klasör
  }

  /**
   * Ayarları yükle. userData/ayarlar.json'u okur; yoksa varsayılanlar kullanılır.
   * @param {string} [userDataPath] - Test için isteğe bağlı klasör yolu. Yoksa app.getPath('userData') kullanılır.
   */
  load(userDataPath) {
    try {
      let configDir;
      if (userDataPath) {
        // Test modu: sağlanan klasörü kullan
        configDir = userDataPath;
        this.configDir = userDataPath; // Sakla
      } else {
        // Üretim modu: Electron'dan userData yolu al
        const { app } = require('electron');
        configDir = app.getPath('userData');
        this.configDir = null; // Test modunda değil
      }

      const filePath = path.join(configDir, 'ayarlar.json');
      
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf-8');
        const loaded = JSON.parse(content);
        if (!loaded || typeof loaded !== 'object' || Array.isArray(loaded)) throw new Error('ayar dosyası nesne değil');
        // Yeni anahtarlar eklenirse varsayılanları koruyup mevcut değerleri yaz
        this.data = { ...DEFAULT_SETTINGS, ...loaded };
      } else {
        this.data = { ...DEFAULT_SETTINGS };
      }
    } catch (error) {
      // JSON parse hatası veya diğer sorunlar: varsayılanları kullan, bozuk dosyayı sakla
      console.warn('Ayarlar yüklenirken hata:', error.message);
      
      let configDir;
      if (userDataPath) {
        configDir = userDataPath;
        this.configDir = userDataPath;
      } else {
        const { app } = require('electron');
        configDir = app.getPath('userData');
        this.configDir = null;
      }

      const filePath = path.join(configDir, 'ayarlar.json');
      const brokenPath = path.join(configDir, 'ayarlar.bozuk.json');
      
      // Bozuk dosyayı sakla
      try {
        // Kenara al (her açılışta aynı uyarı tekrar çıkmasın diye taşı).
        if (fs.existsSync(filePath)) {
          fs.renameSync(filePath, brokenPath);
        }
      } catch (err) {
        console.warn('Bozuk ayarlar dosyası saklanırken hata:', err.message);
      }

      this.data = { ...DEFAULT_SETTINGS };
    }

    this.dirty = false;
    this.writeTimer = null;
  }

  /**
   * Bir ayarı oku
   * @param {string} key
   * @returns {*} değer
   */
  get(key) {
    return this.data[key];
  }

  /**
   * Bir ayarı yaz ve 300ms sonra diske kaydet (birden fazla set çağrısı birleştirilir)
   * @param {string} key
   * @param {*} value
   */
  set(key, value) {
    if (this.data[key] === value) {
      return; // Değişiklik yok
    }

    this.data[key] = value;
    this.dirty = true;

    // Önceki timer'ı temizle
    if (this.writeTimer) {
      clearTimeout(this.writeTimer);
    }

    // 300ms sonra kaydet
    this.writeTimer = setTimeout(() => {
      this._flush();
    }, 300);

    // onChange dinleyicilerini çağır
    // Bir dinleyicideki hata diğerlerini ve kaydı bozmasın.
    this.changeListeners.forEach(fn => {
      try { fn(key, value); } catch (err) { console.warn('Ayar dinleyicisi hata verdi:', err); }
    });
  }

  /**
   * Ayarları diske kaydet (dahili)
   */
  _flush() {
    if (!this.dirty) {
      return;
    }

    try {
      let configDir;
      if (this.configDir) {
        // Test modunda saklanan klasörü kullan
        configDir = this.configDir;
      } else {
        // Üretim modunda Electron'dan al
        try {
          const { app } = require('electron');
          configDir = app.getPath('userData');
        } catch (err) {
          // Test modunda Electron yoksa ve configDir de yoksa, hiç yazma yapma
          return;
        }
      }

      // Klasörü oluştur
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }

      const filePath = path.join(configDir, 'ayarlar.json');
      fs.writeFileSync(filePath, JSON.stringify(this.data, null, 2), 'utf-8');
      this.dirty = false;
      this.writeTimer = null;
    } catch (error) {
      console.error('Ayarlar kaydedilirken hata:', error);
    }
  }

  /**
   * Ayar değişikliğini dinle
   * @param {function} fn - fn(key, value) şeklinde çağrılacak
   * @returns {function} abonelikten çık fonksiyonu
   */
  onChange(fn) {
    this.changeListeners.push(fn);
    return () => {
      this.changeListeners = this.changeListeners.filter(f => f !== fn);
    };
  }

  /**
   * Hemen diske kaydet (test veya kapatış için)
   */
  flush() {
    if (this.writeTimer) {
      clearTimeout(this.writeTimer);
      this.writeTimer = null;
    }
    this._flush();
  }
}

// Singleton olarak dış aktörlere yardım et
const instance = new Settings();

module.exports = instance;
