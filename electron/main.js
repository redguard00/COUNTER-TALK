// Counter Talk — Electron ana süreci
// Görevler: app:// protokolü, pencereler (açılış, ana, widget, izleme), izinler, ekran yakalama,
// pencereler arası mesaj yönlendirme. Sözleşme: docs/KONTRAT.md
'use strict';

const {
  app, BrowserWindow, Menu, desktopCapturer, ipcMain, net, protocol, screen, session, shell
} = require('electron');
const settings = require('./settings');
const { createTray, applyLoginItem } = require('./tray');
const { registerHotkeys } = require('./hotkeys');
const ducking = require('./ducking');
const kayit = require('./kayit');
const os = require('os');
const { initUpdater } = require('./updater');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const SCHEME = 'app';
const HOST = 'countertalk';
const ORIGIN = SCHEME + '://' + HOST;
const WEB_ROOT = path.join(__dirname, '..', 'web');
// Pencere ve görev çubuğu simgesi (Windows'ta .ico daha keskin görünür).
const ICON_PATH = path.join(__dirname, '..', 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
const IS_DEV = !app.isPackaged;

const WIDGET_SIZE = { width: 460, compact: 76, expanded: 196 };
const SPLASH_MIN_MS = 2800;   // açılıştaki ışık geçişi (2,6 sn) bitsin
const SPLASH_MAX_MS = 7000;   // ne olursa olsun açılış en geç bu sürede kapanır

// Widget'tan gelebilecek komutlar (KONTRAT §5c). Listede olmayan her şey yok sayılır.
const WIDGET_COMMANDS = new Set(['toggleMute', 'shareThisScreen', 'stopShare', 'openViewer', 'closeViewer', 'toggleSound']);
// Widget boyutları (oyunda daha az yer kaplasın diye küçültülebilir). Sayfa da aynı oranda yakınlaştırılır.
const WIDGET_SCALES = [0.7, 0.85, 1];
const DEFAULT_WIDGET_SCALE = 0.85;
// Uygulama sayfalarının isteyebileceği izinler. Başka site ya da izin: reddedilir.
const ALLOWED_PERMISSIONS = new Set(['media', 'display-capture', 'fullscreen', 'clipboard-sanitized-write', 'speaker-selection']);

// Chromium sohbet sırasında Windows mikrofon seviyesini kendi kendine oynatmasın
// (ses bir yükselip bir alçalıyor, cızırtılı geliyordu). Seviyeyi yazılım içi otomatik kazanç ayarlıyor.
app.commandLine.appendSwitch('disable-features', 'WebRtcAllowInputVolumeAdjustment');

// Ayarlar erken okunur: grafik hızlandırma kararı uygulama hazır olmadan verilmeli.
settings.load();
kayit.info('---- açılış', 'sürüm', app.getVersion(), 'electron', process.versions.electron,
  'windows', os.release(), os.arch(), 'paketli', app.isPackaged);

// Beyaz ekran / çizim sorunu: bazı ekran kartı sürücüleri Chromium ile sayfayı çizemiyor.
// Sorun algılanınca (aşağıda) ya da kullanıcı tepsiden seçince grafik hızlandırma kapatılır.
// Komut satırından da kapatılabilir: "Counter Talk.exe" --gpu-kapali
const GPU_OFF = !!settings.get('gpuOff') || process.argv.includes('--gpu-kapali');
if (GPU_OFF) {
  app.disableHardwareAcceleration();
  kayit.info('grafik hızlandırma kapalı');
}

process.on('uncaughtException', (err) => kayit.error('ana süreç hatası', err));
process.on('unhandledRejection', (err) => kayit.error('ana süreç (promise) hatası', err));

// Grafik hızlandırmayı kapatıp (ya da açıp) uygulamayı yeniden başlat.
function restartWithGpu(off, reason) {
  kayit.warn('grafik hızlandırma', off ? 'kapatılıyor' : 'açılıyor', '-', reason || '');
  settings.set('gpuOff', !!off);
  settings.flush();
  quitting = true;
  app.relaunch({ args: process.argv.slice(1).filter((a) => a !== '--gpu-kapali') });
  app.exit(0);
}

let gpuCrashes = 0;
let askedGpu = false;

// Sorun algılandı: kullanıcıya sor (bir kez), "Evet" derse grafik hızlandırmasız yeniden başlat.
function offerGpuOff(reason) {
  kayit.warn('çizim sorunu algılandı:', reason);
  if (askedGpu) return;
  askedGpu = true;
  const { dialog } = require('electron');
  if (GPU_OFF) {
    dialog.showMessageBox({
      type: 'warning',
      title: 'Counter Talk',
      message: 'Counter Talk ekranı çizemiyor.',
      detail: 'Grafik hızlandırma zaten kapalı. Lütfen hata kaydını (tepsi simgesi → Hata kaydını aç) uygulamayı veren kişiye gönder.',
      buttons: ['Hata kaydını aç', 'Kapat'],
      defaultId: 0,
      cancelId: 1
    }).then((r) => { if (r.response === 0) openLog(); });
    return;
  }
  dialog.showMessageBox({
    type: 'warning',
    title: 'Counter Talk',
    message: 'Ekran düzgün görüntülenemiyor gibi görünüyor.',
    detail: 'Bu genellikle ekran kartı sürücüsünden kaynaklanır. Grafik hızlandırmayı kapatıp Counter Talk\'u yeniden başlatalım mı? (Ses ve sohbet etkilenmez; tepsi menüsünden geri açabilirsin.)',
    buttons: ['Evet, yeniden başlat', 'Hayır'],
    defaultId: 0,
    cancelId: 1
  }).then((r) => { if (r.response === 0) restartWithGpu(true, reason); });
}

function openLog() {
  const { shell } = require('electron');
  const f = kayit.path();
  if (f) shell.openPath(f).catch(() => {});
}

// Pencerelerdeki yükleme hatası, çökme ve sayfa hatalarını kayda yaz.
function watchContents(win, label) {
  const wc = win.webContents;
  wc.on('did-fail-load', (e, code, desc, url, isMainFrame) => {
    if (isMainFrame) kayit.error(label, 'sayfa yüklenemedi', code, desc, url);
  });
  wc.on('render-process-gone', (e, details) => {
    kayit.error(label, 'sayfa süreci kapandı', details && details.reason, details && details.exitCode);
    if (label === 'ana' && details && details.reason !== 'clean-exit') offerGpuOff('ana sayfa süreci: ' + details.reason);
  });
  wc.on('unresponsive', () => kayit.warn(label, 'yanıt vermiyor'));
  let consoleErrors = 0;
  wc.on('console-message', (...args) => {
    // Electron 35+: tek nesne { level: 'error', message, lineNumber, sourceId }; eskisi: (event, level, message, line, source)
    const ev = args[0] || {};
    const level = typeof ev.level === 'string' ? ev.level : (args[1] === 3 ? 'error' : '');
    if (level !== 'error' || consoleErrors > 50) return;
    consoleErrors++;
    const message = typeof ev.message === 'string' ? ev.message : args[2];
    const line = ev.lineNumber != null ? ev.lineNumber : args[3];
    const source = ev.sourceId != null ? ev.sourceId : args[4];
    kayit.error(label, 'sayfa hatası:', String(message).slice(0, 400), '@', String(source || '').replace(/^.*\//, ''), line);
  });
}

// Ana pencere açıldıktan sonra gerçekten bir şey çizilmiş mi? Ekran görüntüsü tek renkse (bomboş) sorun var.
function checkPainted() {
  if (!alive(mainWin) || !mainWin.isVisible()) return;
  mainWin.webContents.capturePage().then((img) => {
    if (img.isEmpty()) { offerGpuOff('ekran görüntüsü boş'); return; }
    const size = img.getSize();
    const bmp = img.toBitmap();
    if (!size.width || !size.height || !bmp.length) { offerGpuOff('ekran görüntüsü boş'); return; }
    // Seyrek örnekle: renkler arası en büyük fark çok küçükse sayfa çizilmemiş demektir.
    let min = Infinity, max = -Infinity;   // üç kanal toplamı: 0–765
    const stride = size.width * 4;
    for (let y = 4; y < size.height; y += Math.max(1, Math.floor(size.height / 40))) {
      for (let x = 4; x < size.width; x += Math.max(1, Math.floor(size.width / 40))) {
        const i = y * stride + x * 4;
        const v = bmp[i] + bmp[i + 1] + bmp[i + 2];
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    if (max - min < 12) offerGpuOff('sayfa çizilmedi (tek renk ' + min + '-' + max + ', ' + size.width + 'x' + size.height + ')');
    else kayit.info('ana pencere çizildi', size.width + 'x' + size.height, 'renk aralığı', min + '-' + max);
  }).catch((err) => kayit.warn('ekran kontrolü yapılamadı', err && err.message));
}

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
}]);

let splashWin = null;
let mainWin = null;
let widgetWin = null;
let lastState = null;
let widgetWanted = true;      // kullanıcı widget'ı gizlemediyse true
let widgetExpanded = false;
let widgetForced = false;     // "W" modu: odada olmasan da widget görünür, ana pencere gizli
let pendingDisplayId = null;  // sıradaki ekran paylaşımında verilecek monitör
const viewerWindows = new Set(); // açık izleme pencereleri (BrowserWindow kimlikleri)
let quitting = false;
let tray = null;
let stopHotkeys = null;
let trayKey = '';               // tepsi menüsünü sadece ilgili bilgiler değişince yenile
const startHidden = process.argv.includes('--gizli'); // Windows açılışında: pencere yok, sadece tepsi
let splashShownAt = 0;        // açılış sahnesinin ekrana geldiği an (süre buradan sayılır)
let onSplashShown = null;

/* ------------------------------------------------------------------ yardımcılar */

// Not: Node'un URL.origin değeri özel adresler (app://) için "null" döner; o yüzden
// şema ve sunucu adı ayrı ayrı karşılaştırılır.
function isAppUrl(url) {
  try {
    const parsed = new URL(String(url || ''));
    return parsed.protocol === SCHEME + ':' && parsed.host === HOST;
  } catch (err) {
    return false;
  }
}

function isFrom(event, win) {
  return !!(win && !win.isDestroyed() && event.sender === win.webContents);
}

function alive(win) {
  return !!(win && !win.isDestroyed());
}

/* ------------------------------------------------------------------ app:// protokolü */

function registerAppProtocol() {
  protocol.handle(SCHEME, async (request) => {
    let url;
    try { url = new URL(request.url); } catch (err) { return new Response('Hatalı adres', { status: 400 }); }
    if (url.host !== HOST) return new Response('Bulunamadı', { status: 404 });

    let rel = decodeURIComponent(url.pathname || '/');
    if (rel === '/' || rel === '') rel = '/index.html';
    const file = path.normalize(path.join(WEB_ROOT, rel));
    // web/ klasörünün dışına çıkmaya çalışan istekler (../) reddedilir.
    if (!file.startsWith(WEB_ROOT + path.sep)) return new Response('Yasak', { status: 403 });

    try {
      const stat = await fs.promises.stat(file);
      if (!stat.isFile()) return new Response('Bulunamadı', { status: 404 });
    } catch (err) {
      return new Response('Bulunamadı', { status: 404 });
    }
    return net.fetch(pathToFileURL(file).toString());
  });
}

/* ------------------------------------------------------------------ izinler ve ekran yakalama */

function configureSession() {
  const ses = session.defaultSession;

  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const url = (details && (details.requestingUrl || details.securityOrigin)) || (webContents ? webContents.getURL() : '');
    callback(isAppUrl(url) && ALLOWED_PERMISSIONS.has(permission));
  });

  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    const url = requestingOrigin || (details && (details.requestingUrl || details.securityOrigin)) || (webContents ? webContents.getURL() : '');
    return (url === ORIGIN || isAppUrl(url)) && ALLOWED_PERMISSIONS.has(permission);
  });

  // getDisplayMedia: seçim penceresi yok. Widget'tan "bu ekranı paylaş" geldiyse o monitör,
  // değilse ana pencerenin bulunduğu monitör verilir. Sistem sesi şimdilik verilmez:
  // Windows'ta "loopback" bizim konuşma sesimizi de yakalar ve karşı tarafa yankı olarak döner.
  ses.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      const frameUrl = request.frame ? request.frame.url : (request.securityOrigin || '');
      if (!isAppUrl(frameUrl) && frameUrl !== ORIGIN) { callback({}); return; }
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
      if (!sources.length) { callback({}); return; }

      let wanted = pendingDisplayId;
      pendingDisplayId = null;
      if (!wanted && alive(mainWin)) wanted = screen.getDisplayMatching(mainWin.getBounds()).id;

      const source = sources.find((s) => String(s.display_id) === String(wanted)) || sources[0];
      callback({ video: source });
    } catch (err) {
      console.warn('[CounterTalk] ekran yakalanamadı:', err);
      callback({});
    }
  });
}

/* ------------------------------------------------------------------ pencereler */

function secureWebPreferences(preloadName) {
  return {
    preload: preloadName ? path.join(__dirname, preloadName) : undefined,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
    spellcheck: false
  };
}

// Dış linkler uygulamada değil, varsayılan tarayıcıda açılır; uygulama dışına gezinme engellenir.
function lockNavigation(win, extraOpenHandler) {
  const contents = win.webContents;
  contents.setWindowOpenHandler((details) => {
    if (extraOpenHandler) {
      const handled = extraOpenHandler(details);
      if (handled) return handled;
    }
    if (/^https?:\/\//i.test(details.url)) shell.openExternal(details.url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });
  // Geliştirme modunda F12 / Ctrl+Shift+I geliştirici araçlarını açar.
  if (IS_DEV) {
    contents.on('before-input-event', (event, input) => {
      const devKey = input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i');
      if (input.type === 'keyDown' && devKey) {
        contents.toggleDevTools();
        event.preventDefault();
      }
    });
  }
}

function createSplash() {
  if (!fs.existsSync(path.join(WEB_ROOT, 'splash.html'))) return null;
  const win = new BrowserWindow({
    width: 640,
    height: 360,
    frame: false,
    resizable: false,
    movable: true,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    center: true,
    backgroundColor: '#000000',
    icon: ICON_PATH,
    webPreferences: secureWebPreferences(null)
  });
  lockNavigation(win);
  win.once('ready-to-show', () => {
    win.show();
    splashShownAt = Date.now();
    if (onSplashShown) onSplashShown();
  });
  win.loadURL(ORIGIN + '/splash.html');
  return win;
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'Counter Talk',
    icon: ICON_PATH,
    backgroundColor: '#efefed',
    autoHideMenuBar: true,
    // Windows'un başlık çubuğu yok; sürükleme ve pencere düğmeleri sayfanın üst şeridinde.
    frame: false,
    webPreferences: Object.assign(secureWebPreferences('preload-main.js'), {
      // Oyun oynarken pencere arka planda/küçültülmüşken zamanlayıcılar yavaşlamasın
      // (bağlantı yoklaması, ses ölçümü, yeniden bağlanma hep zamanlayıcıyla çalışıyor).
      backgroundThrottling: false,
      // Gelen sesler "Sesi etkinleştir" düğmesine basmadan çalsın.
      autoplayPolicy: 'no-user-gesture-required'
    })
  });

  lockNavigation(win, (details) => {
    // İzleme penceresi (KONTRAT §6c). Görüntü bağlantısı G06'da.
    if (isAppUrl(details.url) && new URL(details.url).pathname === '/viewer.html') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 960,
          height: 560,
          minWidth: 320,
          minHeight: 180,
          frame: false,
          backgroundColor: '#000000',
          autoHideMenuBar: true,
          title: 'Counter Talk — izleme',
          icon: ICON_PATH,
          webPreferences: secureWebPreferences('preload-viewer.js')
        }
      };
    }
    return null;
  });

  win.on('blur', () => { mainBlurredAt = Date.now(); });
  // İzleme pencereleri: kimliklerini tut (sadece onlar "her zaman üstte" isteyebilir).
  win.webContents.on('did-create-window', (child, details) => {
    if (!isAppUrl(details.url) || new URL(details.url).pathname !== '/viewer.html') return;
    viewerWindows.add(child.id);
    lockNavigation(child);
    const id = child.id;
    child.on('closed', () => viewerWindows.delete(id));
  });
  const sendWinState = () => {
    if (!win.isDestroyed()) win.webContents.send('ct:win-state', { maximized: win.isMaximized() });
  };
  win.on('maximize', sendWinState);
  win.on('unmaximize', sendWinState);
  win.on('restore', sendWinState);
  // Kapatma düğmesi: ayar açıksa uygulama kapanmaz, tepsiye iner (odadaysan konuşma sürer).
  win.on('close', (event) => {
    // Odadayken × tepsiye indirir (konuşma sürer); odada değilken uygulamayı kapatır.
    if (!quitting && tray && settings.get('closeToTray') && lastState && lastState.joined) {
      event.preventDefault();
      win.hide();
      if (!settings.get('trayHintShown')) {
        settings.set('trayHintShown', true);
        tray.balloon('Counter Talk arka planda',
          'Uygulama kapanmadı, saatin yanındaki simgede. Tamamen çıkmak için simgeye sağ tıkla → Çıkış.');
      }
      return;
    }
    quitting = true;
  });
  win.on('closed', () => {
    mainWin = null;
    if (alive(widgetWin)) widgetWin.destroy();
    app.quit();
  });

  win.loadURL(ORIGIN + '/index.html');
  return win;
}

function widgetScale() {
  const v = Number(settings.get('widgetScale'));
  return WIDGET_SCALES.includes(v) ? v : DEFAULT_WIDGET_SCALE;
}

function widgetDims(expanded) {
  const k = widgetScale();
  return {
    width: Math.round(WIDGET_SIZE.width * k),
    height: Math.round((expanded ? WIDGET_SIZE.expanded : WIDGET_SIZE.compact) * k)
  };
}

// Widget her açılışta ana ekranın üst ortasında başlar (kullanıcı oturum içinde sürükleyebilir).
function defaultWidgetBounds() {
  const area = screen.getPrimaryDisplay().workArea;
  const d = widgetDims(false);
  return { x: Math.round(area.x + (area.width - d.width) / 2), y: area.y + 8, width: d.width, height: d.height };
}

// Boyut değişince ortası aynı yerde kalsın.
function setWidgetScale(delta) {
  if (!alive(widgetWin)) return;
  const i = WIDGET_SCALES.indexOf(widgetScale());
  const next = WIDGET_SCALES[Math.min(WIDGET_SCALES.length - 1, Math.max(0, i + (delta > 0 ? 1 : -1)))];
  if (next === widgetScale()) return;
  const before = widgetWin.getBounds();
  settings.set('widgetScale', next);
  const d = widgetDims(widgetExpanded);
  widgetWin.webContents.setZoomFactor(next);
  widgetWin.setResizable(true);
  widgetWin.setBounds({ x: Math.round(before.x + (before.width - d.width) / 2), y: before.y, width: d.width, height: d.height });
  widgetWin.setResizable(false);
}

function createWidget() {
  const win = new BrowserWindow(Object.assign(defaultWidgetBounds(), {
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    show: false,
    title: 'Counter Talk widget',
    backgroundColor: '#00000000',
    webPreferences: Object.assign(secureWebPreferences('preload-widget.js'), { backgroundThrottling: false })
  }));
  // Tam ekran pencereli oyunların da üstünde kalsın.
  win.setAlwaysOnTop(true, 'screen-saver');
  lockNavigation(win);

  win.on('closed', () => { widgetWin = null; });
  win.webContents.on('did-finish-load', () => {
    win.webContents.setZoomFactor(widgetScale());
    if (lastState) win.webContents.send('ct:state', lastState);
  });

  win.loadURL(ORIGIN + '/widget.html');
  return win;
}

// Widget sadece odadayken görünür (ve kullanıcı gizlemediyse). Gösterirken odak çalmaz,
// böylece oyun penceresi öne gelmiş olarak kalır.
function syncWidgetVisibility() {
  if (!alive(widgetWin)) return;
  const shouldShow = widgetWanted && (widgetForced || !!(lastState && lastState.joined));
  if (shouldShow && !widgetWin.isVisible()) {
    widgetWin.webContents.send('ct:widget-shown');   // soluklaşma sayacı baştan başlasın
    widgetWin.showInactive();
    widgetWin.setAlwaysOnTop(true, 'screen-saver');
  } else if (!shouldShow && widgetWin.isVisible()) {
    widgetWin.hide();
  }
}

function setWidgetWanted(on) {
  widgetWanted = !!on;
  settings.set('widgetVisible', widgetWanted);
  syncWidgetVisibility();
  updateTray();
}

// Tepsi menüsü / kısayol: widget'ı aç-kapa. Ana pencere de gizliyse hiçbir şey görünmez kalmasın.
function toggleWidget() {
  if (!alive(widgetWin)) return;
  if (widgetWin.isVisible()) {
    // W modundaysak (ana pencere gizli) önce ana pencereyi geri getir.
    if (alive(mainWin) && !mainWin.isVisible()) showMain();
    setWidgetWanted(false);
    return;
  }
  // Odada değilken widget normalde gizli; kısayolla istendiyse yine de göster.
  if (!(lastState && lastState.joined)) widgetForced = true;
  setWidgetWanted(true);
}

function toggleMute() {
  if (!alive(mainWin) || !(lastState && lastState.joined)) return;
  mainWin.webContents.send('ct:command', { type: 'toggleMute' });
}

function updateTray(force) {
  if (!tray) return;
  const st = lastState || {};
  const info = {
    joined: !!st.joined,
    muted: !!(st.me && st.me.muted),
    room: st.room || '',
    peerCount: (Array.isArray(st.peers) ? st.peers.length : 0) + (st.joined ? 1 : 0),
    widgetVisible: widgetWanted
  };
  const key = JSON.stringify(info);
  if (!force && key === trayKey) return;
  trayKey = key;
  tray.update(info);
}

function setWidgetExpanded(expanded) {
  if (!alive(widgetWin)) return;
  widgetExpanded = !!expanded;
  const b = widgetWin.getBounds();
  widgetWin.setResizable(true);
  const d = widgetDims(widgetExpanded);
  widgetWin.setBounds({ x: b.x, y: b.y, width: d.width, height: d.height });
  widgetWin.setResizable(false);
}

// Windows, arka plandaki bir pencerenin kendini öne almasını bazen engeller (sadece görev
// çubuğunda yanıp söner). Kısa süreliğine "her zaman üstte" yapıp bırakmak bunu aşar.
function showMain() {
  if (!alive(mainWin)) return;
  if (widgetForced) {
    widgetForced = false;
    syncWidgetVisibility();
  }
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.setAlwaysOnTop(true);
  mainWin.focus();
  mainWin.moveTop();
  setTimeout(() => { if (alive(mainWin)) mainWin.setAlwaysOnTop(false); }, 150);
}

// Widget'taki ana pencere düğmesi aç/kapa gibi çalışır: ana pencere az önce öndeydiyse
// (kullanıcı ondan widget'a tıkladıysa) küçültür, değilse öne getirir.
let mainBlurredAt = 0;
function toggleMain() {
  if (!alive(mainWin)) return;
  const wasInFront = mainWin.isVisible() && !mainWin.isMinimized() && Date.now() - mainBlurredAt < 600;
  if (wasInFront) mainWin.minimize();
  else showMain();
}

/* ------------------------------------------------------------------ pencereler arası mesajlar (KONTRAT §5d) */

function cleanCommand(cmd) {
  if (!cmd || typeof cmd !== 'object' || !WIDGET_COMMANDS.has(cmd.type)) return null;
  const out = { type: cmd.type };
  if (typeof cmd.peerId === 'string' && cmd.peerId.length > 0 && cmd.peerId.length <= 100) out.peerId = cmd.peerId;
  if ((out.type === 'openViewer' || out.type === 'closeViewer') && !out.peerId) return null;
  return out;
}

function registerIpc() {
  ipcMain.on('ct:state', (event, state) => {
    if (!isFrom(event, mainWin) || !state || typeof state !== 'object') return;
    lastState = state;
    if (alive(widgetWin)) widgetWin.webContents.send('ct:state', state);
    syncWidgetVisibility();
    updateTray();
  });

  ipcMain.on('ct:command', (event, raw) => {
    if (!isFrom(event, widgetWin) || !alive(mainWin)) return;
    const cmd = cleanCommand(raw);
    if (!cmd) return;

    if (cmd.type === 'shareThisScreen') {
      // Widget hangi monitördeyse o paylaşılır. getDisplayMedia bir kullanıcı hareketi ister;
      // ana pencerede kullanıcı tıklamış gibi çalıştırıyoruz (executeJavaScript'in ikinci parametresi).
      pendingDisplayId = screen.getDisplayMatching(widgetWin.getBounds()).id;
      mainWin.webContents.executeJavaScript('window.CounterTalk && window.CounterTalk.startShare()', true)
        .catch((err) => console.warn('[CounterTalk] paylaşım başlatılamadı:', err));
      return;
    }
    if (cmd.type === 'openViewer') {
      // window.open kullanıcı hareketi ister; aynı yöntemle çalıştırılır.
      mainWin.webContents.executeJavaScript('window.CounterTalk && window.CounterTalk.openViewer(' + JSON.stringify(cmd.peerId) + ')', true)
        .catch(() => {});
      return;
    }
    mainWin.webContents.send('ct:command', cmd);
  });

  ipcMain.on('ct:widget-expand', (event, expanded) => {
    if (isFrom(event, widgetWin)) setWidgetExpanded(expanded);
  });

  ipcMain.on('ct:widget-hide', (event) => {
    if (!isFrom(event, widgetWin)) return;
    // Ana pencere de gizliyken widget'ı kapatmak uygulamayı görünmez yapar; ana pencereyi de geri getir.
    if (alive(mainWin) && !mainWin.isVisible()) showMain();
    widgetForced = false;
    setWidgetWanted(false);
  });

  ipcMain.on('ct:widget-scale', (event, delta) => {
    if (isFrom(event, widgetWin)) setWidgetScale(Number(delta) || 0);
  });

  ipcMain.on('ct:widget-mode', (event) => {
    if (!isFrom(event, mainWin) || !alive(widgetWin)) return;
    widgetForced = true;
    setWidgetWanted(true);
    mainWin.hide();
  });

  ipcMain.handle('ct:ducking', (event, action) => {
    if (!isFrom(event, mainWin)) return { supported: false };
    if (!['get', 'fix', 'undo', 'open'].includes(action)) return { supported: false };
    return ducking.handle(action, settings);
  });

  ipcMain.on('ct:viewer-pin', (event, on) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || !viewerWindows.has(win.id)) return;
    win.setAlwaysOnTop(!!on, 'screen-saver');
  });

  ipcMain.on('ct:win', (event, action) => {
    if (!isFrom(event, mainWin)) return;
    if (action === 'minimize') mainWin.minimize();
    else if (action === 'toggleMaximize') {
      if (mainWin.isMaximized()) mainWin.unmaximize();
      else mainWin.maximize();
    } else if (action === 'close') mainWin.close();
    else if (action === 'getState') event.sender.send('ct:win-state', { maximized: mainWin.isMaximized() });
  });

  ipcMain.on('ct:show-main', (event) => {
    if (isFrom(event, widgetWin)) toggleMain();
  });

  ipcMain.on('ct:widget-visible', (event, visible) => {
    if (!isFrom(event, mainWin)) return;
    setWidgetWanted(visible);
  });
}

/* ------------------------------------------------------------------ başlangıç */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showMain());

  app.setAppUserModelId('com.redguard.countertalk');
  Menu.setApplicationMenu(null);

  app.whenReady().then(() => {
    registerAppProtocol();
    configureSession();
    registerIpc();

    // Otomatik güncellemeyi başlat
    initUpdater(() => mainWin);

    // Ekran kartı bilgisi (beyaz ekran sorunlarında en çok bu işe yarar). GPU süreci hazır olunca gelir.
    app.getGPUInfo('basic').then((info) => {
      const devices = (info && info.gpuDevice || []).map((d) => ({ vendor: d.vendorId, device: d.deviceId, active: d.active, driver: d.driverVersion }));
      let feature = null;
      try { feature = app.getGPUFeatureStatus(); } catch (err) {}
      kayit.info('ekran kartı', devices, 'durum', feature && { gpu: feature.gpu_compositing, webgl: feature.webgl, raster: feature.rasterization });
    }).catch((err) => kayit.warn('ekran kartı bilgisi alınamadı', err && err.message));
    // Widget her açılışta kapalı başlar; isteyen W düğmesi, tepsi menüsü ya da Alt+Shift+W ile açar.
    widgetWanted = false;
    // Windows kaydı ile ayar farklıysa (kullanıcı Görev Yöneticisi'nden kapattıysa) Windows'u esas al.
    try {
      const atLogin = !!app.getLoginItemSettings({ args: app.isPackaged ? ['--gizli'] : [app.getAppPath(), '--gizli'] }).openAtLogin;
      if (atLogin !== !!settings.get('launchAtStartup')) settings.set('launchAtStartup', atLogin);
    } catch (err) {}
    tray = createTray({
      iconPath: ICON_PATH,
      onShowMain: () => showMain(),
      onToggleWidget: () => toggleWidget(),
      onToggleMute: () => toggleMute(),
      onQuit: () => { quitting = true; app.quit(); },
      onToggleGpu: () => restartWithGpu(!settings.get('gpuOff'), 'tepsi menüsünden'),
      onOpenLog: () => openLog(),
      settings
    });
    updateTray(true);
    stopHotkeys = registerHotkeys(settings, { onToggleMute: toggleMute, onToggleWidget: toggleWidget });

    if (startHidden) {
      // Windows açılışında: açılış sahnesi ve ana pencere yok; tepsiden açılır.
      mainWin = createMainWindow();
      widgetWin = createWidget();
      watchContents(mainWin, 'ana');
      watchContents(widgetWin, 'widget');
      return;
    }

    splashWin = createSplash();
    mainWin = createMainWindow();
    widgetWin = createWidget();
    watchContents(mainWin, 'ana');
    watchContents(widgetWin, 'widget');

    let shown = false;
    let mainReady = false;
    const revealMain = () => {
      if (shown || !alive(mainWin)) return;
      shown = true;
      if (!mainReady) kayit.warn('ana pencere süre dolduğu için hazır olmadan gösterildi');
      mainWin.show();
      if (alive(splashWin)) splashWin.destroy();
      splashWin = null;
      // Gösterildikten biraz sonra gerçekten çizilmiş mi bak (beyaz ekran algılama).
      setTimeout(checkPainted, mainReady ? 2500 : 5000);
    };
    // Ana pencere hazır olunca: açılış sahnesi ekrandaysa en az SPLASH_MIN_MS göster,
    // henüz ekrana gelmediyse gelmesini bekle (yavaş bilgisayarlarda efekt yarıda kesilmesin).
    const revealWhenReady = () => {
      if (!mainReady) return;
      if (!alive(splashWin)) { revealMain(); return; }
      if (!splashShownAt) return;
      setTimeout(revealMain, Math.max(0, SPLASH_MIN_MS - (Date.now() - splashShownAt)));
    };
    onSplashShown = revealWhenReady;
    mainWin.once('ready-to-show', () => { mainReady = true; revealWhenReady(); });
    // Ne olursa olsun açılış en geç SPLASH_MAX_MS sonra kapanır.
    setTimeout(revealMain, SPLASH_MAX_MS);
  });

  app.on('child-process-gone', (e, details) => {
    kayit.error('alt süreç kapandı', details && details.type, details && details.reason, details && details.exitCode);
    if (details && details.type === 'GPU' && details.reason !== 'clean-exit') {
      gpuCrashes++;
      if (gpuCrashes >= 2 || details.reason === 'launch-failed') offerGpuOff('ekran kartı süreci ' + details.reason);
    }
  });

  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    quitting = true;
    settings.flush();
  });
  app.on('will-quit', () => {
    kayit.info('kapanış');
    if (stopHotkeys) stopHotkeys();
  });
}
