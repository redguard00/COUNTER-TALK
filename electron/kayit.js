// Hata kaydı: userData/kayit/counter-talk.log. Uygulama başka bilgisayarda sorun çıkarırsa (beyaz ekran,
// çökme, yüklenemeyen sayfa) ne olduğunu bu dosya söyler. Tepsi menüsü → "Hata kaydını aç".
// Kişisel veri yazılmaz: oda kodu, ad, IP, mesaj yok; sadece sürüm, sistem ve hata bilgisi.
'use strict';

const fs = require('fs');
const path = require('path');

const MAX_BYTES = 512 * 1024;   // dosya bunu geçince eskisi .1 olarak saklanır
let filePath = null;
let lines = 0;

function dir() {
  const { app } = require('electron');
  return path.join(app.getPath('userData'), 'kayit');
}

function file() {
  if (filePath) return filePath;
  try {
    const d = dir();
    fs.mkdirSync(d, { recursive: true });
    filePath = path.join(d, 'counter-talk.log');
    try {
      if (fs.statSync(filePath).size > MAX_BYTES) fs.renameSync(filePath, filePath + '.1');
    } catch (err) {}
  } catch (err) {
    filePath = null;
  }
  return filePath;
}

// Aşırı yazmayı önle (sonsuz hata döngüsünde disk dolmasın).
function write(level, ...parts) {
  if (lines > 2000) return;
  lines++;
  const text = parts.map((p) => {
    if (p instanceof Error) return p.stack || p.message;
    if (typeof p === 'object') { try { return JSON.stringify(p); } catch (err) { return String(p); } }
    return String(p);
  }).join(' ').replace(/\s+$/, '');
  const line = new Date().toISOString() + ' [' + level + '] ' + text + '\n';
  const f = file();
  if (f) { try { fs.appendFileSync(f, line, 'utf8'); } catch (err) {} }
}

module.exports = {
  info: (...p) => write('bilgi', ...p),
  warn: (...p) => write('uyarı', ...p),
  error: (...p) => write('HATA', ...p),
  path: () => file(),
  dir
};
