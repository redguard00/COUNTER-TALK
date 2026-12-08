# Counter Talk — Uygulama sözleşmesi (KONTRAT)

Bu dosya, uygulamanın parçalarının birbiriyle **nasıl konuştuğunu** sabitler. Farklı ajanlar farklı
parçaları yazacağı için herkes buna uyar. **Bu dosyayı değiştirmek gerekiyorsa önce Claude'a sor.**

---

## 1. Hedef

- Windows masaüstü uygulaması (Electron). GitHub Releases'tan `CounterTalk-Setup-x.y.z.exe` indirilip kurulur.
- Aynı web kodu tarayıcıda da (Netlify) çalışmaya devam eder; uygulama kullanan ve tarayıcı kullanan
  arkadaşlar **aynı odada** buluşabilir.
- Ek pencereler: **açılış sahnesi**, **widget** (oyun üstünde küçük şerit), **izleme penceresi** (birinin ekranı).

> **Bilinen sınır:** Widget, oyun **"Tam ekran (pencereli)" / "Fullscreen Windowed"** modundayken oyunun
> üstünde görünür. Oyun **özel tam ekran (exclusive fullscreen)** modundaysa hiçbir normal pencere üstte
> görünemez. (Discord'un oyun içi katmanı DirectX'e kanca atarak çalışır; bu projenin kapsamı dışında.)
> CS2: Ayarlar → Video → Görüntü modu → **Tam ekran pencereli**.

---

## 2. Klasör yapısı

```
counter-talk/
├─ web/                      ← tarayıcıda da çalışan her şey (Netlify buraya bakar)
│  ├─ index.html             ← ana sayfa (mevcut)
│  ├─ style.css              ← renk paletleri + sayfa (mevcut)
│  ├─ tema.js                ← tema/palet seçimi (mevcut)
│  ├─ modul_sesli_sohbet.js  ← sesli sohbet çekirdeği (mevcut) + köprü API (G02)
│  ├─ dagit.html             ← rehber (mevcut)
│  ├─ splash.html / splash.js           ← açılış sahnesi (G04)
│  ├─ widget.html / widget.css / widget.js   ← widget (G03)
│  ├─ widget-mock.js         ← widget'ı tarayıcıda Electron'suz denemek için sahte veri (G03)
│  └─ viewer.html / viewer.css / viewer.js   ← izleme penceresi (G05)
├─ electron/                 ← sadece masaüstü uygulamasında çalışan kod
│  ├─ main.js                ← pencereler, protokol, IPC yönlendirici (G01)
│  ├─ preload-main.js        ← ana pencere köprüsü → window.ctApp (G01)
│  ├─ preload-widget.js      ← widget köprüsü → window.ctWidget (G01)
│  ├─ tray.js                ← sistem tepsisi menüsü (G07)
│  ├─ settings.js            ← ayarların diske kaydı (G07)
│  └─ updater.js             ← otomatik güncelleme (G08)
├─ build/icon.ico            ← uygulama ikonu (G08)
├─ turn-worker.js            ← Cloudflare Worker (uygulamaya girmez, Cloudflare'de çalışır)
├─ docs/                     ← bu belgeler
├─ .github/workflows/release.yml   ← GitHub'da otomatik derleme (G08)
└─ package.json              ← (G01 oluşturur, G08 paketleme ayarlarını ekler)
```

---

## 3. Uygulamanın adresi (origin)

- Uygulama web dosyalarını `app://countertalk/` adresinden yükler (ör. `app://countertalk/index.html`).
  `file://` kullanılmaz (mikrofon izni, localStorage ve CORS sorunları yüzünden).
- Cloudflare Worker'daki `ALLOWED_ORIGINS` listesine **`app://countertalk`** eklenmelidir.
- Tüm pencereler aynı adresten yüklendiği için **localStorage ortaktır** (tema/palet seçimi widget'a da geçer).

---

## 4. Çekirdek köprüsü: `window.CounterTalk` (ana pencerede, G02)

`modul_sesli_sohbet.js` sayfaya şu nesneyi koyar. Tarayıcıda da vardır; widget olmasa da zararsızdır.

```js
window.CounterTalk = {
  version: 1,
  getState(),            // → State (aşağıda)
  subscribe(fn),         // fn(State) değişiklikte çağrılır (en fazla saniyede 10 kez). Dönüş: abonelikten çık fonksiyonu
  toggleMute(),
  setMuted(bool),
  startShare(),          // ekran paylaşımını başlatır (uygulamada hangi ekranın seçileceğine main.js karar verir)
  stopShare(),
  watch(peerId, on),     // birinin ekranını izlemeye başla / bırak
  openViewer(peerId),    // o kişinin ekranını ayrı İZLEME PENCERESİNDE aç (gerekirse önce watch eder)
  closeViewer(peerId),
  leave()
};
```

### State (durum) yapısı

```js
{
  v: 1,
  joined: true,                  // odada mı?
  room: "ABC12345",
  net: "ok",                     // "idle" | "ok" | "warn"   (sinyal sunucusu durumu)
  me: {
    id: "…", name: "Ayse", hue: 210,
    muted: false,
    speaking: 0.0,               // 0..1 ses seviyesi
    sharing: false               // ekranımı paylaşıyor muyum?
  },
  peers: [
    {
      id: "…", name: "Burak", hue: 34,
      muted: false,
      speaking: 0.0,             // 0..1 (karşı tarafın sesinden ölçülür)
      conn: "connected",         // "connecting" | "connected" | "reconnecting" | "failed"
      route: "doğrudan",         // "doğrudan" | "TURN" | ""
      rtt: 42,                   // ms veya null
      sharing: true,             // ekran paylaşıyor mu?
      viewing: false             // ben onun ekranını izleme penceresinde açtım mı?
    }
  ]
}
```

`hue`: isimden üretilen 0–359 arası renk tonu (avatar rengi). Avatar arka planı:
`hsl(hue 62% 88%)`, yazı rengi: `hsl(hue 45% 24%)` (koyu temada `hsl(hue 32% 28%)` / `hsl(hue 80% 88%)`).

---

## 5. Electron köprüleri (preload)

Güvenlik: tüm pencerelerde `contextIsolation: true`, `nodeIntegration: false`. Sayfalar Node'a erişemez;
sadece aşağıdaki küçük API'leri görür.

### 5a. Ana pencere: `window.ctApp` (preload-main.js)

```js
window.ctApp = {
  isApp: true,
  publishState(state),     // ana pencere durumu yayınlar → main.js → widget
  onCommand(fn),           // widget'tan gelen komutlar: fn(command)
  setWidgetVisible(bool),
  enterWidgetMode(),       // "W" düğmesi: ana pencere gizlenir, sadece widget kalır
  windowControl(action),   // çerçevesiz pencere: "minimize" | "toggleMaximize" | "close"
  onWindowState(fn),       // fn({ maximized })
  platform: "win32"
};
```

Ana pencere **çerçevesizdir** (Windows başlık çubuğu yok). Sürükleme alanı sayfanın üst şerididir
(`.topbar`, sadece `<html class="is-app">` iken); pencere düğmeleri ve W düğmesi `web/uygulama.js` ile bağlanır.
**Widget modu:** W'ye basınca ana pencere gizlenir, widget odada olmasan da görünür. Widget'taki
"ana pencere" düğmesi ana pencereyi geri getirir ve widget modundan çıkar.

`modul_sesli_sohbet.js`, `window.ctApp` varsa `CounterTalk.subscribe` ile durumu `publishState`'e aktarır ve
`onCommand` ile gelen komutları uygular (G02).

### 5b. Widget: `window.ctWidget` (preload-widget.js)

```js
window.ctWidget = {
  onState(fn),             // fn(State) — ana pencereden gelen son durum
  command(cmd),            // komut gönder (aşağıdaki liste)
  setExpanded(bool),       // widget'ı genişlet/daralt (main.js pencere boyunu ayarlar)
  showMain(),              // ana pencereyi öne getir
  hide()                   // widget'ı gizle (tepsiden tekrar açılır)
};
```

### 5c. Komut listesi (widget → ana pencere)

| Komut | Anlamı |
|---|---|
| `{ type: "toggleMute" }` | mikrofonu aç/kapat |
| `{ type: "shareThisScreen" }` | widget hangi monitördeyse **o monitörü** paylaş |
| `{ type: "stopShare" }` | paylaşımı durdur |
| `{ type: "openViewer", peerId }` | o kişinin ekranını izleme penceresinde aç |
| `{ type: "closeViewer", peerId }` | izleme penceresini kapat |

`shareThisScreen` akışı: widget komutu gönderir → `main.js` widget'ın bulunduğu monitörü bulur ve
"sıradaki paylaşım bu monitör" diye not eder → ana pencereye `startShare` iletir → çekirdek
`getDisplayMedia` çağırır → `main.js`'deki `setDisplayMediaRequestHandler` notu kullanıp o monitörü
(sistem sesiyle, `audio: 'loopback'`) verir. Not yoksa birincil monitör verilir.

### 5d. IPC kanal adları (sadece electron/ içindeki dosyalar kullanır)

| Kanal | Yön | Veri |
|---|---|---|
| `ct:state` | ana pencere → main → widget | State |
| `ct:command` | widget → main → ana pencere | Komut |
| `ct:widget-expand` | widget → main | bool |
| `ct:widget-hide` | widget → main | — |
| `ct:show-main` | widget → main | — |
| `ct:widget-visible` | ana pencere → main | bool |
| `ct:widget-mode` | ana pencere → main | — |
| `ct:win` | ana pencere → main | "minimize" / "toggleMaximize" / "close" / "getState" |
| `ct:win-state` | main → ana pencere | { maximized } |
| `ct:viewer-pin` | izleme penceresi → main | bool (her zaman üstte). Sadece `viewer.html` pencerelerinden kabul edilir |
| `ct:ducking` | ana pencere → main (invoke) | 'get' / 'fix' / 'undo' / 'open' → { supported, value, error? } (Windows'un diğer sesleri kısma ayarı, `electron/ducking.js`) |
| `ct:widget-scale` | widget → main | -1 / +1 (boyut 0.7 / 0.85 / 1, `ayarlar.json` → `widgetScale`) |

---

## 6. Pencereler

### 6a. Açılış sahnesi (`splash.html`, G04)
- 640×360, çerçevesiz, ortada, görev çubuğunda yok. Arka plan siyah.
- En az 1,8 sn görünür; ana pencere hazır olunca (en geç 6 sn) kapanır. Kendi başına hiçbir şey beklemez.
- Hiçbir köprü/API kullanmaz. İçerik: sıvı cam efektli "COUNTER TALK" + altında **"redguard katkılarıyla"**.

### 6b. Widget (`widget.html`, G03)
- Çerçevesiz, **şeffaf** arka plan, **her zaman üstte** (`screen-saver` seviyesi), görev çubuğunda yok,
  boyutu kullanıcı değiştiremez.
- Daraltılmış: **460×76**. Genişletilmiş: **460×196** (altta kontroller/ayrıntı).
- Ekranın üst ortasında başlar; sürüklenebilir; son konumu hatırlanır (main.js).
- Sürükleme: tutamağa `-webkit-app-region: drag`, düğmelere `-webkit-app-region: no-drag`.
- Renkler `style.css`'teki `--ct-*` değişkenlerinden; `tema.js` yüklenir (palet/tema ortak).

### 6c. İzleme penceresi (`viewer.html`, G05 arayüz + G06 bağlantı)
- Ana pencere `window.open('viewer.html?peer=<id>', 'ct-viewer-<id>')` ile açar; main.js boyutunu
  (varsayılan 960×560, en az 320×180) ve çerçevesiz/yeniden boyutlanabilir ayarlarını verir.
- `viewer.html` içinde mutlaka bulunur:
  - `<video id="ct-viewer-video" autoplay playsinline muted>`
  - `window.ctViewerAttach = function ({ stream, name, hue }) { … }` — ana pencere görüntü akışını bununla verir
    (pencere yüklenene kadar ana pencere 100 ms'de bir dener, en çok 6 sn; paylaşım yeniden başlarsa tekrar çağırır).
  - `window.ctViewerDetach = function (reason) { … }` — paylaşım bitince ana pencere çağırır.
- Düğmeler: sesi aç/kapat, **her zaman üstte** aç/kapat (`window.ctViewerPin(bool)`, `electron/preload-viewer.js`), tam ekran, kapat.
- Açan taraf (G06): `CounterTalk.openViewer(peerId)` / `closeViewer(peerId)`, ana penceredeki ekran kutusunda
  **"Ayrı pencere"** düğmesi, widget'ta paylaşan avatara tıklama. Kişi o an izlenmiyorsa izleme sadece pencere için
  açılır ve pencere kapanınca bırakılır. Durumda `peers[].viewing` = pencere açık mı.

---

### 6j. Hata kaydı ve beyaz ekran (v0.1.2)
- `electron/kayit.js` → `userData/kayit/counter-talk.log` (512 KB'ta `.1` olarak döner). Kişisel veri yazılmaz.
  Yazılanlar: sürüm/Windows/ekran kartı, sayfa yüklenemedi, sayfa/GPU süreci çöktü, yanıt vermiyor, sayfa konsol hataları.
- Beyaz ekran algılama: ana pencere gösterildikten 2,5 sn (hazır değilse 5 sn) sonra `capturePage`; görüntü tek renkse
  ya da ana sayfa süreci çöktüyse ya da GPU süreci 2 kez çöktüyse kullanıcıya sorulur → `gpuOff: true`, `app.relaunch()`.
- `ayarlar.json → gpuOff` ya da `--gpu-kapali` → `app.disableHardwareAcceleration()` (uygulama hazır olmadan; bu yüzden
  `settings.load()` artık dosyanın başında). Tepsi: "Grafik hızlandırmayı kapat (beyaz ekran olursa)", "Hata kaydını aç".

### 6i. Güvenlik (v0.1.1)
- **Sinyal şifreleme:** oda kodundan PBKDF2-SHA256 (150.000 tur, tuz `countertalk/v3/oda`) ile 384 bit türetilir:
  ilk 256 bit AES-GCM anahtarı, sonraki 128 bit konu kimliği. Konu: `countertalk/v3/<kimlik>/ev` ve `/u/<kişi id>`.
  Kablodaki mesaj `{ v: 3, iv, c }` (base64); içi eski düz mesaj (`v:1`, `room`, `type` …). Şifresi çözülemeyen ya da
  64 KB'tan büyük mesaj yok sayılır. Gönderme ve çözme tek sırada (`txChain` / `rxChain`), teklif → ICE sırası korunur.
  Odadan çıkarken "bye" gidene kadar (en çok 800 ms) eski bağlantılar açık tutulur. v0.1.0 (v2, şifresiz) ile uyumsuz.
- **Sınırlar:** odada en çok 16 kişi (`MAX_PEERS`), uzak adlar `cleanName` ile temizlenir (görünmez/yön karakterleri, 18 karakter).
- **CSP:** index/widget/viewer/splash sayfalarında `<meta http-equiv="Content-Security-Policy">`. Yeni bir dış sunucu
  (broker, API, resim sitesi) eklenirse index.html'deki `connect-src` / `img-src` listesine de eklenmeli.
- Google Fonts kaldırıldı (sistem yazı tipi kullanılıyor; açılışta Google'a istek gitmiyor).

### 6h. Görünüm: paletler ve yazı boyutu
- Paletler Apple sistem renklerine göre: kimlikler değişmedi (`pastel`=Mavi, varsayılan; `ocean`=İndigo;
  `sage`=Yeşil; `mono`=Grafit). Vurgu rengi `--ct-accent`, `--ct-pill` ondan gelir. Yazı tipi sistem yazı tipi
  (Windows'ta Segoe UI Variable).
- Yazı boyutu (sadece masaüstü): üst çubukta A− / % / A+, Ctrl + / − / 0. `ctApp.setZoom(f)` → `webFrame.setZoomFactor`,
  adımlar 90–150%, varsayılan %110, `localStorage countertalk:yazi`.

### 6g. Widget davranışı (v0.1.0 öncesi düzenleme)
- Uygulama her açıldığında widget **kapalı** başlar; W düğmesi, tepsi menüsü ya da Alt+Shift+W ile açılır.
- Her açılışta ana ekranın üst ortasında başlar (konum kaydedilmez). Şeritte küçük × (`ctWidget.hide()`),
  açılır panelde A− / A+ ve Ctrl + tekerlek ile boyut (`ctWidget.scale(±1)`); sayfa aynı oranda yakınlaştırılır.
- Fare üzerinde değilken 2 sn sonra %42 opaklığa soluklaşır (`.is-idle`), fare gelince geri döner. Her gösterilişte
  main `ct:widget-shown` gönderir (`ctWidget.onShown`), sayaç baştan başlar.
- Ana penceredeki ×: odadaysan tepsiye indirir (konuşma sürer), odada değilsen uygulamayı kapatır.

### 6f. Yönetici sesi (sadece yönetici)
- Katılma formunda "Yönetici kodu" (`#ct-admin-code`). Kod düz yazı tutulmaz; `SHA-256('countertalk:' + kod)` →
  `ADMIN_HASH`. Yanlış kod → odaya girilmez, uyarı. Doğruysa `state.admin`, durumda `me.admin: true`.
  Bu istemci tarafı bir "eğlence kilidi"dir, gerçek güvenlik değildir (kod açık depoda özet olarak durur).
- Ses uygulamayla gelir: `web/sesler/vurma.mp3` (kaynağın 2.–14. saniyesi, 12 sn). Ekleme/düzenleme arayüzü yok.
- Düğmeler (sadece yöneticiye görünür): widget'ta müzik notası (`ct:command {type:'toggleSound'}`), ana pencerede
  `#ct-soundboard`. Bas çalsın, tekrar bas dursun; basılmazsa ses bitince durur. Durumda `me.soundPlaying`.
  API: `CounterTalk.toggleSound()`.
- Çalma: mikrofon + ses WebAudio ile karıştırılır, gönderilen mikrofon izi geçici olarak karışımla değiştirilir
  (`replaceTrack`), bitince mikrofona dönülür. Susturulmuşken de ses gider. Yönetici kendisi de duyar.

### 6e. Ses ayarları (Claude, G07 sonrası)
- Ses gönderimi en çok 64 kbps (`VOICE_BITRATE`), Opus FEC Chromium'da varsayılan açık.
- "Kulaklık kullanıyorum" (`#ct-headset`, `localStorage countertalk:kulaklik`): yankı engelleme kapanır; odadayken
  değişirse mikrofon `replaceTrack` ile bağlantı kopmadan yenilenir (aynı MediaStream, kimlik değişmez).
- Masaüstünde `#ct-duck` satırı: Windows `HKCU\Software\Microsoft\Multimedia\Audio\UserDuckingPreference`
  3 değilse görünür; "Düzelt" 3 yazar (önceki değer `ayarlar.json` → `duckingPrev`), "Geri al" eski hâline döndürür.
- main.js: `--disable-features=WebRtcAllowInputVolumeAdjustment` (Chromium Windows mikrofon seviyesini oynatmasın).

### 6d. Tepsi, ayarlar, kısayollar (G07)
- `electron/settings.js` → `userData/ayarlar.json` (bkz. G07 görev dosyası). Ek anahtar: `trayHintShown`.
- Kısayollar (varsayılan): **Alt+Shift+M** mikrofon aç/kapat (sadece odadayken), **Alt+Shift+W** widget aç/kapat.
- Kapat düğmesi uygulamayı kapatmaz, tepsiye indirir (`closeToTray`). Tamamen çıkış: tepsi menüsü → Çıkış.
- `--gizli` argümanıyla açılırsa pencere göstermez (Windows açılışında kullanılır).

---

## 7. Değiştirilmemesi gerekenler (arayüz değişikliği yaparken)

- `modul_sesli_sohbet.js`'nin kullandığı `id="ct-…"` adları (ör. `ct-name`, `ct-room`, `ct-mute`, `ct-share`,
  `ct-participants`, `ct-chat-list` …) ve `#modul-sesli-sohbet` kapsayıcısı. Görünümü (CSS) serbestçe değiştir,
  ama bu id'leri silme/yeniden adlandırma.
- `TOPIC_PREFIX`, şifreleme parametreleri (§6i), sinyal mesaj tipleri (`hello`, `offer`, `ice` …) — değişirse eski sürümle bağlantı kopar.
- Bu dosyadaki API adları.
