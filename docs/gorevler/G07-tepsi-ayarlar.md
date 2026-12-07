# G07 — Sistem tepsisi, ayarlar, kısayollar · **Haiku 4.5 (veya başka ajan)**

**Önce:** G01.

## Amaç
Uygulama kapatılınca tamamen kapanmasın, saatin yanındaki tepsiye insin; widget ve mikrofon oradan ve
klavye kısayoluyla da yönetilebilsin. Ayarlar diskte saklansın.

## Dokunabileceğin dosyalar
- `electron/settings.js`, `electron/tray.js`, `electron/hotkeys.js`, `docs/gorevler/G07-NOTLAR.md` (oluştur).
- **`electron/main.js`'e dokunma.** Bağlantıyı Claude yapacak; sen sadece aşağıdaki arayüzleri yaz.

## İstenen arayüzler (CommonJS, `module.exports`)

### `settings.js`
```js
const settings = require('./settings');
settings.load();                 // userData/ayarlar.json'u okur; yoksa varsayılanlar
settings.get('muteHotkey');      // değer
settings.set('widgetVisible', false); // kaydeder (yazma işlemini 300 ms geciktirip birleştir)
settings.onChange((key, value) => {});
```
Varsayılanlar:
```js
{ widgetVisible: true, widgetBounds: null, widgetOpacity: 1,
  muteHotkey: 'Control+Shift+M', widgetHotkey: 'Control+Shift+W',
  launchAtStartup: false, closeToTray: true }
```
Bozuk JSON dosyası → varsayılanlarla devam et, bozuk dosyayı `ayarlar.bozuk.json` olarak kenara al.

### `tray.js`
```js
const { createTray } = require('./tray');
const tray = createTray({
  iconPath,                       // build/icon.ico
  onShowMain, onToggleWidget, onToggleMute, onQuit,
  settings                        // settings modülü
});
tray.update({ joined, muted, room, peerCount, widgetVisible }); // menü ve ipucunu yeniler
```
Menü (Türkçe): **Counter Talk'u aç** · **Widget** (onay işaretli) · **Mikrofon kapalı** (onay işaretli, odada değilken pasif) ·
ayraç · **Windows ile başlat** (onay işaretli; `app.setLoginItemSettings`) · ayraç · **Çıkış**.
İpucu: `Counter Talk — ABC12345 • 3 kişi` / `Counter Talk — odada değil`. Tepsi ikonuna tek tık: ana pencereyi aç.

### `hotkeys.js`
```js
const { registerHotkeys } = require('./hotkeys');
const stop = registerHotkeys(settings, { onToggleMute, onToggleWidget }); // globalShortcut ile kaydeder
```
- Ayar değişince kısayolları yeniden kaydet. Kayıt başarısızsa (başka program kullanıyorsa) `console.warn` ve devam.
- `stop()` hepsini kaldırır (uygulama kapanırken).

## Kabul kriterleri
1. Üç dosya `node -e "require('./electron/settings')"` ile hatasız yükleniyor (Electron dışında `require('electron')` gerekiyorsa fonksiyon içinde çağır).
2. Kodda `nodeIntegration`, `contextIsolation`, `webSecurity` gibi pencere ayarlarına **hiç** dokunulmuyor.
3. Kısa bir kullanım örneği `docs/gorevler/G07-NOTLAR.md` dosyasına yazıldı (Claude bağlarken bakacak).
