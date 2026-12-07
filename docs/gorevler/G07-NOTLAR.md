# G07 — Sistem tepsisi, ayarlar, kısayollar · NOTLAR

## Kullanım Örneği

### 1. Ayarları başlat ve kısayolları kaydet

```js
// electron/main.js'de (Claude tarafından bağlanacak)
const settings = require('./settings');
const { createTray } = require('./tray');
const { registerHotkeys } = require('./hotkeys');

// Uygulama başlarken
app.on('ready', () => {
  // Ayarları yükle
  settings.load();

  // Sistem tepsisini oluştur
  const tray = createTray({
    iconPath: path.join(__dirname, '../build/icon.ico'),
    onShowMain: () => mainWindow.show(),
    onToggleWidget: () => toggleWidget(),
    onToggleMute: () => toggleMute(),
    onQuit: () => app.quit(),
    settings: settings
  });

  // Küresel kısayolları kaydet
  const stopHotkeys = registerHotkeys(settings, {
    onToggleMute: () => toggleMute(),
    onToggleWidget: () => toggleWidget()
  });

  // Ayar değişikliklerini dinle
  settings.onChange((key, value) => {
    if (key === 'widgetVisible') {
      tray.update({ widgetVisible: value });
    }
    // ... diğer ayarlar
  });

  app.on('before-quit', () => {
    stopHotkeys();
  });
});
```

### 2. Ayarları kullan

```js
// Widget hızlı gizleme / gösterme
settings.set('widgetVisible', false);
settings.flush(); // İsteğe bağlı: hemen kaydet (300 ms bekleme yok)

// Tepsiyi güncelle
tray.update({
  joined: true,
  muted: false,
  room: 'ABC12345',
  peerCount: 3,
  widgetVisible: settings.get('widgetVisible')
});
```

### 3. Ayarları bozuk dosyada sakla

Ayarlar.json parse edilemezse:
- Bozuk dosya `ayarlar.bozuk.json` olarak saklanır
- Varsayılan ayarlar yüklenir
- `console.warn` ile uyarı verilir

## Teknik Detaylar

### settings.js
- **Singleton modülü**: Her yükleme aynı örneği döndürür
- **Lazy flush**: 300 ms içinde `set()` çağrıları birleştirilir, sonra bir kez diske yazılır
- **Test modu**: `load(klasorYolu)` parametresiyle geçici klasör kullanılabilir
- **Üretim modu**: `app.getPath('userData')` (/Roaming/AppData/counter-talk/ gibi) kullanılır
- **onChange dinleyici**: `fn(key, value)` şeklinde çağrılır, abonelikten çık fonksiyonu döner

### tray.js
- **Menü dili**: Türkçe (G07'de belirtildiği gibi)
- **Tek tık**: Tepsi ikonuna tıklama ana pencereyi açar (double-click değil, single click)
- **Windows başlat**: `app.setLoginItemSettings` ile yönetilir
- **İpucu**: Durum gösterir ("ABC12345 • 3 kişi" veya "odada değil")

### hotkeys.js
- **Genel kısayollar**: `globalShortcut` ile kayıt edilir
- **Dinamik**: Ayarlar değişince kısayollar otomatik güncellenir
- **Hata işleme**: Başka program kısayolu kullanıyorsa `console.warn` ve devam eder
- **Temizleme**: `stop()` fonksiyonu kapatmadan önce çağrılmalı

## İçerdikleri Kurallar

- ✅ `require('electron')` sadece fonksiyonlarda çağrılır
- ✅ Pencere ayarlarına (`nodeIntegration`, `contextIsolation`, `webSecurity`, `sandbox`) hiç dokunulmadı
- ✅ CommonJS (`module.exports`) kullanılır
- ✅ 300 ms debounce ile yazma işlemi birleştirilir
- ✅ Bozuk JSON dosyası `ayarlar.bozuk.json` olarak saklanır
- ✅ onChange dinleyici döndürülür

## Claude'un bağlarken yaptığı değişiklikler

- Varsayılan kısayollar **Alt+Shift+M** (mikrofon) ve **Alt+Shift+W** (widget) oldu. Ctrl+Shift+M Discord'un
  susturma kısayolu, Ctrl+Shift+W tarayıcıda "tüm pencereleri kapat"; genel kısayol bunları diğer programlardan çalardı.
- Bozuk `ayarlar.json` kopyalanmıyor, `ayarlar.bozuk.json` olarak **taşınıyor** (her açılışta aynı uyarı çıkmasın).
  Dosya nesne değilse (ör. `[]`, `null`) o da bozuk sayılıyor.
- `onChange` dinleyicilerinden biri hata verirse diğerleri yine çalışıyor.
- `tray.js`: "Windows ile başlat" geliştirme modunda (`npm start`) proje klasörünü de veriyor ve `--gizli`
  ile açıyor (pencere göstermeden tepsiye iner). `applyLoginItem`, `balloon()`, `destroy()` eklendi.
- `main.js` bağlantısı: kapat düğmesi `closeToTray` açıkken tepsiye indirir (ilk seferde bilgi balonu),
  widget görünürlüğü `widgetVisible` ayarında saklanır, tepsi menüsü sadece oda/mikrofon/kişi sayısı değişince yenilenir,
  çıkışta ayarlar hemen yazılır ve kısayollar kaldırılır. Widget konumu hâlâ `pencere.json`'da (`widgetBounds` kullanılmıyor).
