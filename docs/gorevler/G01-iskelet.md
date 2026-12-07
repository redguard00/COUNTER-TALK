# G01 — Electron iskeleti · **Claude**

**Önce:** G00. **Sonra açılanlar:** G02, G03, G04, G05, G07, G08.

## Yapılacaklar
- Klasör yapısını KONTRAT §2'ye çevir: web dosyaları `web/` altına; `package.json` (`electron` geliştirici bağımlılığı,
  `npm start` = uygulamayı aç); `.gitignore` (`node_modules/`, `dist/`); `.clineignore` (`node_modules/`, `dist/`, `yedek/`).
- `electron/main.js`:
  - `app://countertalk/` özel protokolü (`registerSchemesAsPrivileged`: standard, secure, supportFetchAPI, corsEnabled, stream) → `web/` klasöründen dosya sunar; klasör dışına çıkış (`..`) engellenir.
  - Tek örnek kilidi (`requestSingleInstanceLock`): ikinci kez açılırsa mevcut pencere öne gelir.
  - Pencereler: açılış (G04 hazır değilse atlanır), ana pencere, widget (KONTRAT §6b), izleme pencereleri için `setWindowOpenHandler` (§6c).
  - Mikrofon/ekran izinleri: `session.setPermissionRequestHandler` sadece `app://countertalk` için `media` izni verir.
  - `setDisplayMediaRequestHandler`: `desktopCapturer` ile ekran seçer; widget'ın bulunduğu monitör notu (KONTRAT §5c), sistem sesi `loopback`.
  - IPC yönlendirici (KONTRAT §5d). Gelen veriler doğrulanır (komut tipi listede değilse yok sayılır).
  - Dış linkler (`http(s)://`) uygulama içinde değil, varsayılan tarayıcıda açılır.
  - Widget konumunu kaydet/geri yükle (G07 gelene kadar basit bir JSON dosyası).
- `electron/preload-main.js` → `window.ctApp`, `electron/preload-widget.js` → `window.ctWidget` (KONTRAT §5).
- Geçici `web/widget.html` (G03 gelene kadar: sadece isimler + mikrofon düğmesi) — uçtan uca bağlantıyı denemek için.
- Cloudflare: `ALLOWED_ORIGINS` listesine `app://countertalk` eklenmesini kullanıcıya hatırlat; uygulamadan Worker'a istek atıldığında Origin başlığının bu olduğunu doğrula.

## Kabul kriterleri
- `npm install && npm start` → ana pencere açılır, odaya girilir, tarayıcıdaki biriyle konuşulur.
- Geçici widget üstte durur, mikrofon düğmesi çalışır.
- Ekran paylaşımı uygulamadan çalışır (seçim penceresi çıkmadan, widget'ın monitörü).
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` (widget ve izleme), `webSecurity` açık.
