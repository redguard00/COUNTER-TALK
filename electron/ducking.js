// Windows'un "iletişim etkinliği algılandığında diğer sesleri kıs" ayarı (Denetim Masası → Ses → İletişim).
// Sesli sohbet mikrofonu açınca Windows varsayılan olarak oyunun sesini %80 kısar.
// Ayar kullanıcıya ait (HKCU), yönetici izni gerekmez. Değerler: 0 sustur, 1 %80 (varsayılan), 2 %50, 3 hiçbir şey yapma.
'use strict';

const path = require('path');
const { execFile } = require('child_process');

const KEY = 'HKCU\\Software\\Microsoft\\Multimedia\\Audio';
const VALUE = 'UserDuckingPreference';
const DO_NOTHING = 3;
const WINDOWS_DEFAULT = 1;

function systemExe(name) {
  return path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', name);
}

// Testte değiştirilebilir: (exe, args) => Promise<{ code, stdout }>
let runner = (exe, args) => new Promise((resolve) => {
  execFile(exe, args, { windowsHide: true, timeout: 8000 }, (err, stdout) => {
    resolve({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout: String(stdout || '') });
  });
});

function supported() {
  return process.platform === 'win32' || runner.fake === true;
}

// Değer hiç yoksa Windows varsayılanı (%80) geçerlidir.
async function read() {
  const res = await runner(systemExe('reg.exe'), ['query', KEY, '/v', VALUE]);
  if (res.code !== 0) return { value: WINDOWS_DEFAULT, exists: false };
  const m = /UserDuckingPreference\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(res.stdout);
  if (!m) return { value: WINDOWS_DEFAULT, exists: false };
  return { value: parseInt(m[1], 16), exists: true };
}

async function write(value) {
  const res = await runner(systemExe('reg.exe'), ['add', KEY, '/v', VALUE, '/t', 'REG_DWORD', '/d', String(value), '/f']);
  return res.code === 0;
}

async function remove() {
  const res = await runner(systemExe('reg.exe'), ['delete', KEY, '/v', VALUE, '/f']);
  return res.code === 0;
}

// action: 'get' | 'fix' | 'undo' | 'open'. settings: önceki değeri saklamak için (geri al).
async function handle(action, settings) {
  if (!supported()) return { supported: false };
  try {
    if (action === 'fix') {
      const cur = await read();
      if (cur.value !== DO_NOTHING && settings.get('duckingPrev') == null) {
        settings.set('duckingPrev', cur.exists ? cur.value : -1); // -1: değer yoktu
      }
      if (!(await write(DO_NOTHING))) return Object.assign({ supported: true, error: 'kayıt defterine yazılamadı' }, await read());
    } else if (action === 'undo') {
      const prev = settings.get('duckingPrev');
      const ok = (prev == null || prev === -1) ? await remove() : await write(prev);
      settings.set('duckingPrev', null);
      if (!ok) return Object.assign({ supported: true, error: 'kayıt defterine yazılamadı' }, await read());
    } else if (action === 'open') {
      // Ses → İletişim sekmesi
      runner(systemExe('control.exe'), ['mmsys.cpl,,3']);
    }
    const cur = await read();
    return { supported: true, value: cur.value };
  } catch (err) {
    return { supported: true, value: WINDOWS_DEFAULT, error: String(err && err.message || err) };
  }
}

module.exports = {
  handle,
  _setRunner(fn) { runner = fn; runner.fake = true; }
};
