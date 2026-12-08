// modul: Counter Talk — CS:GO tarzı P2P sesli sohbet
(function () {
  'use strict';

  if (window.__counterTalkLoaded) return;
  window.__counterTalkLoaded = true;

  const ROOT_ID = 'modul-sesli-sohbet';
  // v3: sinyal mesajları oda koduyla şifreli; konu adında oda kodu yerine ondan türetilen gizli bir kimlik var.
  // Umumi sunucuyu dinleyen biri oda kodlarını, adları ve IP adreslerini göremez, odayı bulamaz.
  const TOPIC_PREFIX = 'countertalk/v3/';
  const KDF_ITERATIONS = 150000;            // oda kodundan anahtar türetme (kaba kuvvet denemelerini yavaşlatır)
  const MAX_PEERS = 16;                     // odaya sahte kişi doldurulmasına karşı sınır
  const MAX_WIRE = 64000;                   // tek sinyal mesajı en fazla (bayt)
  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];
  const VOICE_BITRATE = 64000;   // ses (Opus) üst sınırı, bit/sn
  // Yönetici kodu düz yazı olarak saklanmaz; sadece SHA-256 özeti. (Eğlence kilidi: istemci tarafında
  // çalıştığı için gerçek bir güvenlik değildir.)
  const ADMIN_HASH = '7bb7936ab2364b7bf1fcba964d83dc47e5dccaae92c7aae93a2713049d420f77';
  const QUALITY = {
    hafif: { fps: 15, w: 1280, h: 720, bitrate: 1200000, hint: 'detail' },
    dengeli: { fps: 30, w: 1280, h: 720, bitrate: 2500000, hint: 'motion' },
    yuksek: { fps: 30, w: 1920, h: 1080, bitrate: 5000000, hint: 'motion' }
  };
  const GIF_HOSTS = /(^|\.)(giphy\.com|tenor\.com|imgur\.com)$/i;
  const EMOJIS = ('😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😛 😜 🤪 🤔 🤨 😐 😑 🙄 😏 😴 😎 🤓 🥳 😤 😠 😡 🤬 😭 😢 😱 😨 😰 🤯 😳 🥺 🤗 🤫 🤭 🥴 🤢 🤮 😷 ' +
    '👍 👎 👌 🤞 🤟 🤘 👏 🙌 🙏 💪 👀 🧠 ❤️ 🧡 💛 💚 💙 💜 🖤 💔 🔥 ✨ ⭐ 💯 ✅ ❌ ⚡ 🎉 🎮 🏆 🎧 🎤 💀 👻 🤡 💩 🍕 🍔 🍟 🍺 ☕ 🚀 🌈 🐱 🐶 🐸 🦊 🎯 💣 🔫 🛡️ 🎲 🕹️').split(' ');
  // ---------------------------------------------------------------------------
  // TURN sunucusu (ÖNEMLİ): İki oyuncu da mobil hat / CGNAT / sıkı modem arkasındaysa
  // doğrudan (P2P) bağlantı kurulamaz; ses ancak TURN aktarıcısı üzerinden akar.
  // "Biri herkesi duyuyor ama şu ikisi birbirini duymuyor" sorununun asıl nedeni budur.
  //
  // Eskiden kullanılan herkese açık openrelayproject/openrelayproject şifresi artık çalışmıyor.
  // Önerilen (aylık 1.000 GB ücretsiz): Cloudflare TURN + turn-worker.js.
  //   Worker'ı kurup adresini aşağıdaki TURN_API alanına yaz (dagit.html'de adım adım).
  // Alternatif: sabit kullanıcı adı/şifre veren bir TURN sağlayıcısının listesini TURN = [ ... ] içine yapıştır.
  // ---------------------------------------------------------------------------
  const TURN = [
    // { urls: 'turn:standard.relay.metered.ca:80', username: 'KULLANICI', credential: 'SIFRE' },
    // { urls: 'turn:standard.relay.metered.ca:80?transport=tcp', username: 'KULLANICI', credential: 'SIFRE' },
    // { urls: 'turn:standard.relay.metered.ca:443', username: 'KULLANICI', credential: 'SIFRE' },
    // { urls: 'turns:standard.relay.metered.ca:443?transport=tcp', username: 'KULLANICI', credential: 'SIFRE' }
  ];
  const TURN_API = 'https://countertalk.redguard5454.workers.dev/';   // Cloudflare Worker (turn-worker.js)
  const STUN = [
    'stun:stun.l.google.com:19302',
    'stun:stun1.l.google.com:19302',
    'stun:stun.cloudflare.com:3478',
    'stun:global.stun.twilio.com:3478'
  ];
  const STUCK_MS = 15000;      // bu süre boyunca kesintisiz bağlanamayan eş bağlantısı sıfırdan kurulur
  const MAX_ATTEMPTS = 8;
  const STATS_MS = 3000;       // bağlantı türü / gecikme / ekran kalitesi ölçüm aralığı

  const STYLE = `
.ct-shell{display:grid;gap:16px;margin-top:28px;text-align:left;color:var(--ct-text)}
.ct-card{position:relative;min-width:0;border-radius:22px;padding:22px;background:var(--ct-glass);box-shadow:inset 0 0 0 1px var(--ct-rim),var(--ct-shadow);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
.ct-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.ct-kicker{margin:0 0 4px;color:var(--ct-faint);font-size:12.5px;font-weight:600}
.ct-card h2{margin:0;font-size:clamp(21px,2.6vw,28px);font-weight:650;line-height:1.1;letter-spacing:-.025em}
.ct-net{display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 12px 0 10px;border-radius:999px;background:var(--ct-well);color:var(--ct-muted);font-size:12px;font-weight:700;white-space:nowrap}
.ct-net::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;opacity:.7}
.ct-net[data-mode="ok"]{background:var(--ct-up-soft);color:var(--ct-up)}
.ct-net[data-mode="warn"]{background:var(--ct-warn-soft);color:var(--ct-warn)}
.ct-form{display:grid;grid-template-columns:1fr 1fr auto auto;gap:12px;align-items:end;margin-top:20px}
.ct-field{display:grid;gap:6px;min-width:0}
.ct-field label{font-size:12.5px;font-weight:600;color:var(--ct-muted)}
.ct-field label span{font-weight:500;color:var(--ct-faint)}
.ct-field input,.ct-share-opts select,.ct-chat-form input,.ct-gif-panel input{width:100%;height:44px;padding:0 14px;border:0;border-radius:14px;background:var(--ct-glass-2);box-shadow:inset 0 0 0 1px var(--ct-line-2);color:var(--ct-text);font:inherit;font-weight:600;outline:none;transition:box-shadow .2s}
.ct-field input::placeholder,.ct-chat-form input::placeholder,.ct-gif-panel input::placeholder{color:var(--ct-faint);font-weight:500}
.ct-field input:focus,.ct-share-opts select:focus,.ct-chat-form input:focus,.ct-gif-panel input:focus{box-shadow:inset 0 0 0 1.5px var(--ct-text)}
.ct-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 18px;border:0;border-radius:999px;background:var(--ct-glass-2);box-shadow:inset 0 0 0 1px var(--ct-line-2);color:var(--ct-text);font:inherit;font-size:13.5px;font-weight:650;white-space:nowrap;cursor:pointer;transition:background-color .2s,color .2s,transform .2s}
.ct-btn:hover{background:var(--ct-glass-3)}
.ct-btn:active{transform:translateY(1px)}
.ct-btn:focus-visible{outline:2px solid var(--ct-text);outline-offset:2px}
.ct-btn:disabled{cursor:not-allowed;opacity:.5}
.ct-btn-primary{background:var(--ct-pill);color:var(--ct-on-pill);box-shadow:none}
.ct-btn-primary:hover{background:color-mix(in srgb,var(--ct-pill) 86%,var(--ct-primary))}
.ct-btn-ghost{background:var(--ct-glass-2)}
.ct-btn-danger{background:transparent;box-shadow:inset 0 0 0 1px var(--ct-line-2);color:var(--ct-down)}
.ct-btn-danger:hover{background:var(--ct-down-soft)}
.ct-btn-mic{justify-content:flex-start;background:var(--ct-mint);color:var(--ct-tile-text);box-shadow:inset 0 0 0 1px rgba(0,0,0,.06)}
.ct-btn-mic:hover{background:color-mix(in srgb,var(--ct-mint) 88%,#000)}
.ct-btn-mic.is-muted{background:var(--ct-down-soft);color:var(--ct-down);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ct-down) 30%,transparent)}
.ct-btn-share{justify-content:flex-start;background:var(--ct-sky);color:var(--ct-on-sky);box-shadow:inset 0 0 0 1px rgba(0,0,0,.06)}
.ct-btn-share:hover{background:color-mix(in srgb,var(--ct-sky) 88%,#000)}
.ct-btn-share.is-on{background:var(--ct-up-soft);color:var(--ct-up);box-shadow:inset 0 0 0 1.5px var(--ct-up)}
.ct-btn-mini{height:34px;padding:0 13px;font-size:12.5px}
.ct-mic-icon{display:inline-grid;place-items:center;width:28px;height:28px;margin-left:-8px;border-radius:50%;background:rgba(255,255,255,.35)}
.ct-mic-icon svg{width:16px;height:16px}
.ct-btn-share.is-on .ct-mic-icon{background:transparent}
.ct-mute .i-off{display:none}
.ct-mute.is-muted .i-on{display:none}
.ct-mute.is-muted .i-off{display:block}
.ct-note{margin:14px 0 0;color:var(--ct-faint);font-size:12.5px;line-height:1.55}
.ct-note-small{margin-top:4px}
.ct-room-head{display:flex;align-items:flex-start;justify-content:space-between;gap:18px}
.ct-code-line{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ct-code{display:inline-flex;align-items:center;height:40px;padding:0 14px;border-radius:14px;background:var(--ct-lemon);color:var(--ct-tile-text);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:17px;font-weight:800;letter-spacing:.1em}
.ct-room-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ct-pill{display:inline-flex;align-items:center;height:30px;padding:0 11px;border-radius:999px;background:var(--ct-well);color:var(--ct-muted);font-size:12px;font-weight:700;font-variant-numeric:tabular-nums}
.ct-status{margin:0;padding:10px 12px;border-radius:14px;background:var(--ct-well);color:var(--ct-muted);font-size:12.5px;line-height:1.45}
.ct-status:empty{display:none}
.ct-participants{display:grid;gap:6px;overflow:auto;padding-right:2px;scrollbar-width:thin;scrollbar-color:var(--ct-line-2) transparent}
.ct-peer{display:flex;align-items:center;gap:11px;padding:10px 11px;border-radius:16px;background:var(--ct-glass-2);box-shadow:inset 0 0 0 1px var(--ct-line)}
.ct-peer-local{background:var(--ct-glass-3)}
.ct-avatar{display:grid;place-items:center;flex:0 0 auto;width:38px;height:38px;border-radius:50%;background:hsl(var(--h,206) calc(62% * var(--ct-sat)) 88%);color:hsl(var(--h,206) calc(45% * var(--ct-sat)) 24%);font-size:12.5px;font-weight:800;letter-spacing:.02em}
:root[data-theme="dark"] .ct-avatar{background:hsl(var(--h,206) calc(32% * var(--ct-sat)) 28%);color:hsl(var(--h,206) calc(80% * var(--ct-sat)) 88%)}
.ct-peer-body{flex:1;min-width:0}
.ct-peer-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ct-peer-top strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13.5px;font-weight:700}
.ct-you{padding:1px 8px;border-radius:999px;background:var(--ct-well);color:var(--ct-muted);font-size:11px;font-weight:700}
.ct-peer-sub{margin-top:2px;color:var(--ct-faint);font-size:11.5px}
.ct-peer-state{display:inline-flex;align-items:center;gap:5px;white-space:normal}
.ct-peer-state::before{content:"";width:6px;height:6px;flex:none;border-radius:50%;background:var(--ct-faint);opacity:.6}
.ct-peer-state.is-live{color:var(--ct-up)}
.ct-peer-state.is-live::before{background:var(--ct-up);opacity:1}
.ct-peer-state.is-muted{color:var(--ct-down)}
.ct-peer-state.is-muted::before{background:var(--ct-down);opacity:1}
.ct-peer-state.is-warn{color:var(--ct-warn)}
.ct-peer-state.is-warn::before{background:var(--ct-warn);opacity:1}
.ct-meter{display:block;height:5px;margin-top:7px;border-radius:999px;background:var(--ct-well);overflow:hidden}
.ct-meter-fill{display:block;height:100%;width:0;border-radius:inherit;background:var(--ct-up);transition:width .1s linear}
.ct-controls{display:grid;grid-template-columns:1fr;gap:8px}
.ct-btn-sound.is-on{background:var(--ct-up-soft);color:var(--ct-up);box-shadow:inset 0 0 0 1.5px var(--ct-up)}
.ct-admin{font-size:12.5px;color:var(--ct-muted)}
.ct-admin summary{cursor:pointer;width:max-content;padding:2px 0;user-select:none}
.ct-admin input{margin-top:6px;width:100%;box-sizing:border-box}
.ct-check{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-radius:14px;background:var(--ct-well);cursor:pointer;font-size:13px;color:var(--ct-text)}
.ct-check input{margin:2px 0 0;width:16px;height:16px;accent-color:var(--ct-up);flex:none;cursor:pointer}
.ct-check span{display:flex;flex-direction:column;gap:2px}
.ct-check small{color:var(--ct-muted);font-size:11.5px;line-height:1.35}
.ct-duck{display:flex;flex-direction:column;gap:8px;padding:11px 12px;border-radius:16px;background:var(--ct-warn-soft);color:var(--ct-warn);font-size:12.5px;font-weight:600;line-height:1.4}
.ct-duck.is-fixed{background:var(--ct-up-soft);color:var(--ct-up)}
.ct-duck-actions{display:flex;gap:6px;flex-wrap:wrap}
.ct-unlock{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:11px 12px;border-radius:16px;background:var(--ct-warn-soft);color:var(--ct-warn);font-size:12.5px;font-weight:600}
.ct-warning{margin:14px 0 0;padding:11px 13px;border-radius:14px;background:var(--ct-down-soft);color:var(--ct-down);font-size:12.5px;font-weight:600;line-height:1.5}
.ct-side .ct-warning{margin:0}
.ct-audio-holder{position:absolute;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none}
.ct-noscript{margin:14px 0 0;padding:12px;border-radius:14px;background:var(--ct-down-soft);color:var(--ct-down);font-size:13px}
.ct-share-opts{display:grid;grid-template-columns:1fr;gap:5px;padding:12px;border-radius:16px;background:var(--ct-well);font-size:12px;font-weight:600;color:var(--ct-muted)}
.ct-share-opts label:not(:first-child){margin-top:4px}
.ct-share-opts select{height:36px;padding:0 10px;border-radius:11px;font-size:12.5px}

.ct-room{margin-top:0}
.ct-app{display:grid;grid-template-columns:300px minmax(0,1fr);gap:14px;height:calc(100vh - 104px);min-height:560px}
.ct-app.has-screen{grid-template-columns:300px minmax(0,1fr) 340px}
.ct-side{grid-column:1;grid-row:1;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:16px;min-height:0;scrollbar-width:thin}
.ct-side h2{font-size:22px}
.ct-side .ct-participants{align-content:start;flex:1 0 auto;overflow:visible}
.ct-stage{display:grid;gap:12px;grid-column:2;grid-row:1;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));grid-auto-rows:minmax(240px,1fr);min-height:0;overflow:auto}
.ct-tile{display:flex;flex-direction:column;min-height:0;overflow:hidden;border-radius:22px;background:var(--ct-float);box-shadow:var(--ct-shadow-pop),inset 0 0 0 1px var(--ct-line)}
.ct-tile-video{position:relative;flex:1;min-height:0;margin:6px 6px 0;border-radius:17px;overflow:hidden;background:var(--ct-video)}
.ct-tile-video video{width:100%;height:100%;object-fit:contain;display:block}
.ct-tile-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:9px 10px 10px 14px}
.ct-tile-title{font-size:13px;font-weight:700}
.ct-tile-btns{display:flex;gap:6px;flex-wrap:wrap}
.ct-chat{grid-column:2;grid-row:1;display:flex;flex-direction:column;padding:0;min-height:0;overflow:hidden}
.ct-app.has-screen .ct-chat{grid-column:3}
.ct-chat-head{display:flex;flex-direction:column;gap:1px;padding:16px 18px 14px;border-bottom:1px solid var(--ct-line)}
.ct-chat-head strong{font-size:15px;font-weight:700}
.ct-chat-sub{font-size:12px;color:var(--ct-faint)}
.ct-chat-list{flex:1;min-height:0;overflow:auto;padding:16px 18px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin;scrollbar-color:var(--ct-line-2) transparent}
.ct-msg{max-width:88%;align-self:flex-start;display:grid;gap:3px}
.ct-msg.mine{align-self:flex-end}
.ct-msg-head{display:flex;gap:8px;align-items:baseline;padding:0 4px;font-size:11px;color:var(--ct-faint)}
.ct-msg.mine .ct-msg-head{justify-content:flex-end}
.ct-msg-head strong{color:var(--ct-muted);font-size:12px;font-weight:700}
.ct-msg-body{padding:9px 14px;border-radius:18px 18px 18px 6px;background:var(--ct-glass-3);box-shadow:inset 0 0 0 1px var(--ct-line);font-size:14px;line-height:1.45;overflow-wrap:anywhere;white-space:pre-wrap}
.ct-msg.mine .ct-msg-body{border-radius:18px 18px 6px 18px;background:var(--ct-pill);color:var(--ct-on-pill);box-shadow:none}
.ct-msg-body.big,.ct-msg.mine .ct-msg-body.big{font-size:34px;line-height:1.1;background:none;box-shadow:none;padding:2px 0}
.ct-msg-body.gif,.ct-msg.mine .ct-msg-body.gif{padding:4px;background:none;box-shadow:none}
.ct-msg-body img{display:block;max-width:100%;max-height:220px;border-radius:14px}
.ct-sys{align-self:center;padding:3px 10px;border-radius:999px;background:var(--ct-well);font-size:11.5px;color:var(--ct-faint)}
.ct-chat-form{display:flex;gap:6px;align-items:center;padding:10px;border-top:1px solid var(--ct-line)}
.ct-chat-form input{flex:1;min-width:0;height:40px;border-radius:999px;padding:0 16px;font-weight:500}
.ct-icon-btn{min-width:40px;padding:0 10px;font-size:15px}
.ct-picker{border-top:1px solid var(--ct-line);background:var(--ct-well);max-height:260px;overflow:auto;padding:10px}
.ct-emoji-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(38px,1fr));gap:4px}
.ct-emoji-grid button{height:38px;border:0;border-radius:10px;background:transparent;font-size:22px;cursor:pointer}
.ct-emoji-grid button:hover{background:var(--ct-glass-3)}
.ct-gif-panel{display:grid;gap:8px}
.ct-gif-panel input{height:38px}
.ct-gif-key p{margin:0 0 8px;font-size:12px;color:var(--ct-muted);line-height:1.5}
.ct-gif-key-row{display:flex;gap:8px}
.ct-gif-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px}
.ct-gif-grid button{padding:0;border:0;border-radius:12px;overflow:hidden;background:var(--ct-glass-2);cursor:pointer;aspect-ratio:1/1}
.ct-gif-grid img{width:100%;height:100%;object-fit:cover;display:block}
.ct-gif-note{grid-column:1/-1;font-size:12px;color:var(--ct-muted)}
[hidden]{display:none!important}
.ct-watch{margin-top:8px}
@media (max-width:900px){
  .ct-app,.ct-app.has-screen{grid-template-columns:1fr;height:auto;min-height:0}
  .ct-side,.ct-stage,.ct-chat,.ct-app.has-screen .ct-chat{grid-column:1;grid-row:auto}
  .ct-side{overflow:visible}
  .ct-stage{grid-auto-rows:auto;overflow:visible}
  .ct-tile-video{aspect-ratio:16/9;flex:none}
  .ct-chat{height:460px}
}
@media (max-width:760px){
  .ct-card{padding:16px;border-radius:20px}
  .ct-card-head{flex-direction:column}
  .ct-form{grid-template-columns:1fr}
  .ct-room-head{flex-direction:column}
  .ct-peer-top{align-items:flex-start;flex-direction:column;gap:3px}
}
`;

  const $ = (selector, root) => (root || document).querySelector(selector);

  const rand = (length) => {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const size = length || 10;
    let out = '';
    if (window.crypto && window.crypto.getRandomValues) {
      const bytes = new Uint8Array(size);
      window.crypto.getRandomValues(bytes);
      for (let i = 0; i < size; i++) out += chars[bytes[i] % chars.length];
    } else {
      for (let i = 0; i < size; i++) out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  };

  const uid = () => {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return rand(22);
  };

  const randRoom = () => rand(8).toUpperCase();

  /* ---------- sinyal şifreleme ---------- */

  const toB64 = (bytes) => {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const fromB64 = (text) => {
    const bin = atob(text);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };

  // Oda kodundan PBKDF2 ile 384 bit: ilk 256 bit AES-GCM anahtarı, sonraki 128 bit konu kimliği.
  async function deriveRoomSecrets(room) {
    if (!window.crypto || !crypto.subtle) {
      throw new Error('Bu bağlantı güvenli değil; şifreleme için HTTPS (ya da localhost) gerekli.');
    }
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey('raw', enc.encode(room), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('countertalk/v3/oda'), iterations: KDF_ITERATIONS },
      base, 384
    ));
    const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    const topic = Array.from(bits.slice(32, 48)).map((b) => b.toString(16).padStart(2, '0')).join('');
    return { key: key, topic: topic };
  }

  async function sealSignal(sec, text) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, sec.key, new TextEncoder().encode(text));
    return JSON.stringify({ v: 3, iv: toB64(iv), c: toB64(new Uint8Array(data)) });
  }

  async function openSignal(sec, wire) {
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(wire.iv) }, sec.key, fromB64(wire.c));
    return new TextDecoder().decode(data);
  }

  const roomTopic = (sec) => TOPIC_PREFIX + sec.topic;

  // Uzaktan gelen adlar: görünmez/yön değiştiren karakterler atılır, en fazla 18 karakter.
  const cleanName = (value) => String(value || '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, '')
    .trim()
    .slice(0, 18) || 'Oyuncu';

  const sanitizeRoom = (value) => String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);

  const esc = (value) => String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));

  const initials = (name) => {
    const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
  };

  // İsme göre sabit bir renk tonu (her oyuncunun avatarı hep aynı renkte görünür).
  const nameHue = (name) => {
    let h = 0;
    const text = String(name || '');
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
    return h;
  };

  const fmtTime = (ms) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
  };

  const storageGet = (key) => {
    try { return window.localStorage.getItem(key); } catch (err) { return null; }
  };

  const storageSet = (key, value) => {
    try { window.localStorage.setItem(key, value); } catch (err) {}
  };

  class MiniMqtt {
    constructor(clientId) {
      this.clientId = clientId || ('ct_' + rand(12));
      this.ws = null;
      this.connected = false;
      this.manualClose = false;
      this.pingTimer = null;
      this.onMessage = null;
      this.onClose = null;
      this.seq = 1;
    }

    _send(bytes) {
      if (!this.ws || this.ws.readyState !== 1) return false;
      try {
        this.ws.send(bytes);
        return true;
      } catch (err) {
        return false;
      }
    }

    _encodeLength(length) {
      const out = [];
      let n = length;
      do {
        let digit = n % 128;
        n = Math.floor(n / 128);
        if (n > 0) digit |= 0x80;
        out.push(digit);
      } while (n > 0);
      return out;
    }

    _packet(type, flags, body) {
      const bodyArray = body || [];
      return new Uint8Array([
        (type << 4) | (flags || 0),
        ...this._encodeLength(bodyArray.length),
        ...bodyArray
      ]);
    }

    _str(value) {
      const bytes = new TextEncoder().encode(String(value));
      return [bytes.length >> 8, bytes.length & 255, ...bytes];
    }

    _concat(parts) {
      const arrays = parts.map((part) => part instanceof Uint8Array ? part : Uint8Array.from(part));
      const total = arrays.reduce((sum, array) => sum + array.length, 0);
      const out = new Uint8Array(total);
      let offset = 0;
      for (const array of arrays) {
        out.set(array, offset);
        offset += array.length;
      }
      return out;
    }

    _detach(ws) {
      if (!ws) return;
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try { ws.close(); } catch (err) {}
      if (this.ws === ws) this.ws = null;
    }

    _stopPing() {
      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
    }

    _startPing() {
      this._stopPing();
      this.pingTimer = setInterval(() => {
        this._send(new Uint8Array([0xc0, 0x00]));
      }, 25000);
    }

    _cleanup() {
      this.connected = false;
      this._stopPing();
      this._detach(this.ws);
    }

    async connect(urls) {
      this.manualClose = false;
      this._cleanup();
      for (const url of urls) {
        try {
          await this._connectOne(url);
          return true;
        } catch (err) {
          this._cleanup();
        }
      }
      return false;
    }

    _connectOne(url) {
      return new Promise((resolve, reject) => {
        let settled = false;
        let ws;

        if (!window.WebSocket) {
          reject(new Error('WebSocket desteklenmiyor'));
          return;
        }

        try {
          ws = new WebSocket(url, 'mqtt');
        } catch (err) {
          reject(err);
          return;
        }

        this.ws = ws;
        ws.binaryType = 'arraybuffer';

        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          this._detach(ws);
          reject(new Error('Zaman aşımı'));
        }, 6000);

        ws.onopen = () => {
          const variable = this._concat([this._str('MQTT'), [4, 0x02, 0x00, 0x1e]]);
          const payload = this._concat([this._str(this.clientId)]);
          this._send(this._packet(1, 0, this._concat([variable, payload])));
        };

        ws.onmessage = (event) => {
          const bytes = event.data instanceof ArrayBuffer ? new Uint8Array(event.data) : null;
          if (!bytes) return;

          let offset = 0;
          while (offset < bytes.length) {
            const header = bytes[offset++];
            let multiplier = 1;
            let remaining = 0;
            let digit = 0;
            let guard = 0;

            do {
              if (offset >= bytes.length) return;
              digit = bytes[offset++];
              remaining += (digit & 127) * multiplier;
              multiplier *= 128;
              guard++;
            } while ((digit & 0x80) && guard < 4);

            if (offset + remaining > bytes.length) return;

            const body = bytes.slice(offset, offset + remaining);
            offset += remaining;
            const type = header >> 4;

            if (type === 2) {
              const ok = body.length >= 2 && body[1] === 0;
              if (!settled) {
                settled = true;
                clearTimeout(timer);
                if (ok) {
                  this.connected = true;
                  this._startPing();
                  resolve();
                } else {
                  this._detach(ws);
                  reject(new Error('Broker bağlantıyı reddetti'));
                }
              }
            } else if (type === 3) {
              this._handlePublish(header, body);
            }
          }
        };

        ws.onerror = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this._detach(ws);
          reject(new Error('WebSocket hatası'));
        };

        ws.onclose = () => {
          this.connected = false;
          this._stopPing();
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(new Error('Bağlantı kapandı'));
            return;
          }
          if (!this.manualClose && this.onClose) this.onClose();
        };
      });
    }

    _handlePublish(header, body) {
      if (!this.onMessage || body.length < 2) return;

      const topicLength = (body[0] << 8) | body[1];
      const topic = new TextDecoder().decode(body.slice(2, 2 + topicLength));
      let offset = 2 + topicLength;
      const qos = (header >> 1) & 3;
      if (qos > 0) offset += 2;

      const payload = new TextDecoder().decode(body.slice(offset));
      this.onMessage({ topic, payload });
    }

    subscribe(topic) {
      const packetId = this.seq++ & 0xffff;
      if (packetId === 0) this.seq = 1;
      const body = this._concat([
        [packetId >> 8, packetId & 255],
        this._str(topic),
        [0]
      ]);
      this._send(this._packet(8, 2, body));
    }

    publish(topic, payload) {
      if (!this.connected) return;
      const body = this._concat([
        this._str(topic),
        new TextEncoder().encode(String(payload))
      ]);
      this._send(this._packet(3, 0, body));
    }

    close() {
      this.manualClose = true;
      if (this.ws && this.ws.readyState === 1) {
        try { this.ws.send(new Uint8Array([0xe0, 0x00])); } catch (err) {}
      }
      this._cleanup();
    }
  }

  const els = {};

  const state = {
    me: { id: uid(), name: '' },
    room: '',
    sec: null,                 // { key, topic } oda kodundan türetilen şifreleme anahtarı ve gizli konu kimliği
    txChain: Promise.resolve(),
    rxChain: Promise.resolve(),
    joined: false,
    joinedAt: 0,
    localStream: null,
    peers: new Map(),
    links: [],
    bc: null,
    brokerOk: false,
    brokerAttempt: 0,
    muted: false,
    screen: null,
    level: 0,
    seen: new Set(),
    audioCtx: null,
    analyser: null,
    source: null,
    meterRaf: null,
    connecting: false,
    iceServers: null,
    timers: {
      clock: null,
      presence: null,
      stale: null,
      reconnect: null,
      stats: null
    }
  };

  // Kimin teklif başlatacağını belirleyen karşılaştırma. Eskiden localeCompare kullanılıyordu;
  // o, tarayıcıya ve dile (ör. tr-TR) göre farklı sonuç verebildiği için iki oyuncu aynı anda
  // "kibar" ya da aynı anda "kaba" olabiliyordu: ikisi de teklif beklediği için hiç bağlanmıyorlardı.
  // Düz karakter karşılaştırması her tarayıcıda aynı sonucu verir.
  const isPoliteTo = (otherId) => state.me.id > otherId;

  function hasTurn() {
    return (state.iceServers || []).some((s) => /^turns?:/.test([].concat(s.urls || s.url || '')[0] || ''));
  }

  async function loadIceServers() {
    let list = STUN.map((url) => ({ urls: url })).concat(TURN);
    if (TURN_API) {
      try {
        const response = await fetch(TURN_API, { cache: 'no-store' });
        if (response.ok) {
          const data = await response.json();
          const extra = Array.isArray(data) ? data : (data && Array.isArray(data.iceServers) ? data.iceServers : []);
          // 53 numaralı port tarayıcılarca engellenir; o adresler bağlantıyı sadece yavaşlatır.
          extra.forEach((server) => {
            const urls = [].concat(server.urls || server.url || []).filter((url) => !/:53(\?|$)/.test(url));
            if (urls.length) list.push(Object.assign({}, server, { urls: urls }));
          });
        }
      } catch (err) {}
    }
    state.iceServers = list;
  }

  function injectStyle() {
    if (document.getElementById('ct-style')) return;
    const style = document.createElement('style');
    style.id = 'ct-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }

  function buildUI() {
    let root = document.getElementById(ROOT_ID);

    if (!root) {
      root = document.createElement('div');
      root.id = ROOT_ID;
      document.body.appendChild(root);
    }

    root.innerHTML = `
      <div class="ct-shell">
        <section class="ct-card ct-setup" id="ct-setup" aria-labelledby="ct-setup-title">
          <div class="ct-card-head">
            <div>
              <p class="ct-kicker">Oda kur ya da katıl</p>
              <h2 id="ct-setup-title">Sesli sohbeti başlat</h2>
            </div>
            <span class="ct-net" id="ct-net">Hazır</span>
          </div>

          <form class="ct-form" id="ct-join-form">
            <div class="ct-field">
              <label for="ct-name">Görünen ad</label>
              <input id="ct-name" name="name" maxlength="18" autocomplete="nickname" placeholder="Örn. s1mple" required>
            </div>
            <div class="ct-field">
              <label for="ct-room">Oda kodu <span>boş = yeni oda</span></label>
              <input id="ct-room" name="room" maxlength="16" autocomplete="off" spellcheck="false" placeholder="ABC123">
            </div>
            <details class="ct-admin" id="ct-admin">
              <summary>Yönetici kodu</summary>
              <input id="ct-admin-code" type="password" maxlength="40" autocomplete="off" spellcheck="false" placeholder="Varsa yaz">
            </details>
            <button class="ct-btn ct-btn-primary" id="ct-join-btn" type="submit">Odaya gir</button>
            <button class="ct-btn ct-btn-ghost" id="ct-new-room" type="button">Yeni oda</button>
          </form>

          <p class="ct-warning" id="ct-setup-warning" role="alert" hidden></p>
          <p class="ct-note">Mikrofon izni istenir. Daha iyi sonuç için HTTPS veya localhost üzerinde aç.</p>
          <p class="ct-note ct-note-small">Ücretsiz umumi sinyal sunucusu kullanılır. Bağlantı, doğrudan (P2P) kurulamazsa ücretsiz TURN aktarıcısı denenir.</p>
        </section>

        <section class="ct-room" id="ct-room-panel" aria-labelledby="ct-room-title" hidden>
          <div class="ct-app" id="ct-app">

            <aside class="ct-card ct-side">
              <div>
                <p class="ct-kicker">Oda kodu</p>
                <h2 id="ct-room-title">Sesli kanal</h2>
              </div>
              <div class="ct-code-line">
                <span class="ct-code" id="ct-code">------</span>
                <button class="ct-btn ct-btn-mini ct-btn-ghost" id="ct-copy-code" type="button">Kopyala</button>
                <button class="ct-btn ct-btn-mini ct-btn-ghost" id="ct-copy-link" type="button">Davet linki</button>
              </div>
              <div class="ct-room-meta">
                <span class="ct-net" id="ct-net-room">Hazırlanıyor</span>
                <span class="ct-pill" id="ct-people">1 kişi</span>
                <span class="ct-pill" id="ct-timer">00:00</span>
              </div>

              <p class="ct-status" id="ct-status" role="status" aria-live="polite">Mikrofona izin veriliyor...</p>

              <div class="ct-participants" id="ct-participants" aria-label="Odadaki kişiler"></div>

              <div class="ct-controls">
                <button class="ct-btn ct-btn-mic ct-mute" id="ct-mute" type="button" aria-pressed="false">
                  <span class="ct-mic-icon" aria-hidden="true"><span class="i-on"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1"/><path d="M12 18v4"/></svg></span><span class="i-off"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 2l20 20"/><path d="M15 9.3V5a3 3 0 0 0-5.7-1.3"/><path d="M9 9v2a3 3 0 0 0 5.1 2.1"/><path d="M19 10v1a7 7 0 0 1-1.1 3.8"/><path d="M5 10v1a7 7 0 0 0 11.3 5.5"/><path d="M12 18v4"/></svg></span></span>
                  <span id="ct-mute-label">Mikrofonu kapat</span>
                </button>
                <button class="ct-btn ct-btn-share" id="ct-share" type="button" aria-pressed="false">
                  <span class="ct-mic-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg></span>
                  <span id="ct-share-label">Ekranı paylaş</span>
                </button>
                <div class="ct-share-opts">
                  <label for="ct-uplink">İnternet yükleme hızın</label>
                  <select id="ct-uplink">
                    <option value="3">Düşük (~3 Mbps)</option>
                    <option value="6" selected>Orta (~6 Mbps)</option>
                    <option value="12">Yüksek (~12 Mbps)</option>
                    <option value="25">Çok yüksek (25+ Mbps)</option>
                  </select>
                  <label for="ct-quality">Ekran kalitesi</label>
                  <select id="ct-quality">
                    <option value="dengeli">Dengeli (720p, 30 fps)</option>
                    <option value="yuksek">Yüksek (1080p, 30 fps)</option>
                    <option value="hafif">Hafif (720p, 15 fps)</option>
                  </select>
                </div>
                <button class="ct-btn ct-btn-danger" id="ct-leave" type="button">Odadan ayrıl</button>
              </div>

              <button class="ct-btn ct-btn-sound" id="ct-soundboard" type="button" aria-pressed="false" hidden>
                <span class="ct-mic-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></span>
                <span id="ct-soundboard-label">Sesi çal</span>
              </button>

              <label class="ct-check" for="ct-headset">
                <input type="checkbox" id="ct-headset">
                <span><strong>Kulaklık kullanıyorum</strong><small>Yankı engellemeyi kapatır: ses daha temiz, cızırtı azalır. Hoparlör kullanıyorsan kapalı bırak.</small></span>
              </label>

              <div class="ct-duck" id="ct-duck" hidden>
                <span id="ct-duck-text"></span>
                <div class="ct-duck-actions">
                  <button class="ct-btn ct-btn-mini" id="ct-duck-fix" type="button">Düzelt</button>
                  <button class="ct-btn ct-btn-mini ct-btn-ghost" id="ct-duck-undo" type="button" hidden>Geri al</button>
                  <button class="ct-btn ct-btn-mini ct-btn-ghost" id="ct-duck-open" type="button">Windows ses ayarı</button>
                </div>
              </div>

              <div class="ct-unlock" id="ct-audio-unlock" hidden>
                <span>Tarayıcı sesi engellediyse etkinleştir.</span>
                <button class="ct-btn ct-btn-mini ct-btn-ghost" id="ct-unlock-audio" type="button">Sesi etkinleştir</button>
              </div>

              <p class="ct-warning" id="ct-room-warning" role="alert" hidden></p>
              <div class="ct-audio-holder" id="ct-audio-holder" aria-hidden="true"></div>
            </aside>

            <div class="ct-stage" id="ct-stage" aria-label="Paylaşılan ekranlar" hidden></div>

            <section class="ct-card ct-chat" id="ct-chat" aria-label="Sohbet">
              <div class="ct-chat-head">
                <strong>Sohbet</strong>
                <span class="ct-chat-sub">Mesajlar doğrudan arkadaşlarına gider (P2P)</span>
              </div>
              <div class="ct-chat-list" id="ct-chat-list" role="log" aria-live="polite"></div>

              <div class="ct-picker" id="ct-picker" hidden>
                <div class="ct-emoji-grid" id="ct-emoji-panel" hidden></div>
                <div class="ct-gif-panel" id="ct-gif-panel" hidden>
                  <div class="ct-gif-key" id="ct-gif-key" hidden>
                    <p>GIF aramak için ücretsiz bir Giphy API anahtarı gerekir (developers.giphy.com). Bir kere girilir, bu tarayıcıda saklanır. Anahtarsız da GIF linkini sohbete yapıştırabilirsin.</p>
                    <div class="ct-gif-key-row">
                      <input id="ct-gif-key-input" type="text" placeholder="Giphy API anahtarı" autocomplete="off" spellcheck="false">
                      <button class="ct-btn ct-btn-mini ct-btn-primary" id="ct-gif-key-save" type="button">Kaydet</button>
                    </div>
                  </div>
                  <div class="ct-gif-search" id="ct-gif-search">
                    <input id="ct-gif-q" type="search" placeholder="GIF ara…" autocomplete="off">
                  </div>
                  <div class="ct-gif-grid" id="ct-gif-grid"></div>
                </div>
              </div>

              <form class="ct-chat-form" id="ct-chat-form" autocomplete="off">
                <button class="ct-btn ct-btn-ghost ct-btn-mini ct-icon-btn" id="ct-emoji-btn" type="button" aria-label="Emoji" aria-expanded="false">😊</button>
                <button class="ct-btn ct-btn-ghost ct-btn-mini ct-icon-btn" id="ct-gif-btn" type="button" aria-label="GIF" aria-expanded="false">GIF</button>
                <input id="ct-chat-input" type="text" maxlength="500" placeholder="Mesaj yaz…" aria-label="Mesaj">
                <button class="ct-btn ct-btn-primary ct-btn-mini" type="submit">Gönder</button>
              </form>
            </section>

          </div>
        </section>
      </div>
    `;

    els.root = root;
    els.setup = $('#ct-setup', root);
    els.form = $('#ct-join-form', root);
    els.name = $('#ct-name', root);
    els.room = $('#ct-room', root);
    els.joinBtn = $('#ct-join-btn', root);
    els.newRoom = $('#ct-new-room', root);
    els.setupWarning = $('#ct-setup-warning', root);
    els.roomPanel = $('#ct-room-panel', root);
    els.code = $('#ct-code', root);
    els.copyCode = $('#ct-copy-code', root);
    els.copyLink = $('#ct-copy-link', root);
    els.people = $('#ct-people', root);
    els.timer = $('#ct-timer', root);
    els.status = $('#ct-status', root);
    els.participants = $('#ct-participants', root);
    els.mute = $('#ct-mute', root);
    els.muteLabel = $('#ct-mute-label', root);
    els.leave = $('#ct-leave', root);
    els.audioUnlock = $('#ct-audio-unlock', root);
    els.unlockAudio = $('#ct-unlock-audio', root);
    els.roomWarning = $('#ct-room-warning', root);
    els.audioHolder = $('#ct-audio-holder', root);
    els.app = $('#ct-app', root);
    els.stage = $('#ct-stage', root);
    els.chatList = $('#ct-chat-list', root);
    els.chatForm = $('#ct-chat-form', root);
    els.chatInput = $('#ct-chat-input', root);
    els.picker = $('#ct-picker', root);
    els.emojiPanel = $('#ct-emoji-panel', root);
    els.gifPanel = $('#ct-gif-panel', root);
    els.emojiBtn = $('#ct-emoji-btn', root);
    els.gifBtn = $('#ct-gif-btn', root);
    els.gifKey = $('#ct-gif-key', root);
    els.gifKeyInput = $('#ct-gif-key-input', root);
    els.gifKeySave = $('#ct-gif-key-save', root);
    els.gifSearch = $('#ct-gif-search', root);
    els.gifQ = $('#ct-gif-q', root);
    els.gifGrid = $('#ct-gif-grid', root);
    els.share = $('#ct-share', root);
    els.shareLabel = $('#ct-share-label', root);
    els.quality = $('#ct-quality', root);
    els.headset = $('#ct-headset', root);
    els.adminCode = $('#ct-admin-code', root);
    els.soundboard = $('#ct-soundboard', root);
    els.soundLabel = $('#ct-soundboard-label', root);
    els.duck = $('#ct-duck', root);
    els.duckText = $('#ct-duck-text', root);
    els.duckFix = $('#ct-duck-fix', root);
    els.duckUndo = $('#ct-duck-undo', root);
    els.duckOpen = $('#ct-duck-open', root);
    els.uplink = $('#ct-uplink', root);
    els.net = $('#ct-net', root);
    els.netRoom = $('#ct-net-room', root);
  }

  function setStatus(text) {
    if (els.status) els.status.textContent = text;
  }

  function setNet(text, mode) {
    [els.net, els.netRoom].forEach((element) => {
      if (!element) return;
      element.textContent = text;
      if (mode) element.dataset.mode = mode;
      else delete element.dataset.mode;
    });
  }

  function showWarning(text) {
    const target = state.joined ? els.roomWarning : els.setupWarning;
    if (!target) return;
    if (!text) {
      target.hidden = true;
      target.textContent = '';
      return;
    }
    target.hidden = false;
    target.textContent = text;
  }

  function showAudioUnlock() {
    if (els.audioUnlock) els.audioUnlock.hidden = false;
  }

  async function unlockAudio() {
    const plays = [];

    state.peers.forEach((peer) => {
      if (!peer.audio) return;
      try {
        const result = peer.audio.play();
        if (result && result.then) plays.push(result);
      } catch (err) {}
    });

    if (state.audioCtx && state.audioCtx.state === 'suspended' && state.audioCtx.resume) {
      try {
        const resumed = state.audioCtx.resume();
        if (resumed && resumed.then) await resumed;
      } catch (err) {}
    }

    if (plays.length) {
      try { await Promise.all(plays); } catch (err) {}
    }

    if (els.audioUnlock) els.audioUnlock.hidden = true;
  }

  async function copyText(text, button) {
    let copied = false;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (err) {}

    if (!copied) {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try { copied = document.execCommand('copy'); } catch (err) {}
      textarea.remove();
    }

    if (copied && button) {
      const oldText = button.textContent;
      button.textContent = 'Kopyalandı';
      setTimeout(() => { button.textContent = oldText; }, 1200);
    } else if (!copied) {
      setStatus('Kopyalanamadı. Oda kodunu elle seçebilirsin.');
    }
  }

  function inviteLink() {
    try {
      const url = new URL(window.location.href);
      if (state.room) url.searchParams.set('oda', state.room);
      url.hash = '';
      return url.toString();
    } catch (err) {
      return window.location.href;
    }
  }

  function updateURL() {
    try {
      const url = new URL(window.location.href);
      if (state.room) url.searchParams.set('oda', state.room);
      else url.searchParams.delete('oda');
      window.history.replaceState(null, '', url.toString());
    } catch (err) {}
  }

  function sendSignal(type, data, to) {
    if (!state.joined || !state.room) return;

    const message = {
      v: 1,
      id: uid(),
      from: state.me.id,
      name: state.me.name,
      room: state.room,
      type: type,
      to: to || null,
      data: data || {},
      t: Date.now()
    };

    // RTCSessionDescription gibi nesneler BroadcastChannel ile kopyalanamaz; düz JSON metni şifrelenip gönderilir.
    const json = JSON.stringify(message);
    const sec = state.sec;
    if (!sec) return;
    const links = state.links;
    const bc = state.bc;
    const topic = roomTopic(sec) + (to ? '/u/' + to : '/ev');

    // Şifreleme eşzamansız: mesajların sırası (teklif → ICE) bozulmasın diye tek sırada gönderilir.
    state.txChain = state.txChain.then(async () => {
      const wire = await sealSignal(sec, json);
      // Odadan çıkarken ("bye") eski bağlantılar kullanılır; odadaysak güncel bağlantılar.
      const targetLinks = state.sec === sec ? state.links : links;
      const targetBc = state.sec === sec ? state.bc : bc;
      if (targetBc) {
        try { targetBc.postMessage(wire); } catch (err) {}
      }
      // Aynı mesaj bağlı tüm brokerlara gider; alıcı tarafta message.id ile tekilleştirilir.
      targetLinks.forEach((link) => {
        if (link.client && link.client.connected) link.client.publish(topic, wire);
      });
    }).catch(() => {});
  }

  function receiveSignal(raw) {
    if (!state.joined || !state.sec || typeof raw !== 'string' || raw.length > MAX_WIRE) return;
    let wire;
    try { wire = JSON.parse(raw); } catch (err) { return; }
    if (!wire || wire.v !== 3 || typeof wire.iv !== 'string' || typeof wire.c !== 'string') return;
    const sec = state.sec;
    // Çözme de eşzamansız: geliş sırasıyla işlensin.
    state.rxChain = state.rxChain.then(async () => {
      let plain;
      try { plain = await openSignal(sec, wire); } catch (err) { return; }   // yanlış anahtar / bozuk mesaj
      if (state.sec !== sec || !state.joined) return;
      handleSignalText(plain);
    }).catch(() => {});
  }

  function handleSignalText(raw) {
    let message = raw;
    if (typeof raw === 'string') {
      try { message = JSON.parse(raw); } catch (err) { return; }
    }

    if (!message || message.v !== 1) return;
    if (message.room !== state.room) return;
    if (!message.from || message.from === state.me.id) return;
    if (message.to && message.to !== state.me.id) return;
    if (!message.type || !message.id) return;
    if (state.seen.has(message.id)) return;

    state.seen.add(message.id);
    if (state.seen.size > 1000) {
      const first = state.seen.values().next().value;
      if (first !== undefined) state.seen.delete(first);
    }

    const existing = state.peers.get(message.from);
    if (existing) existing.lastHeard = Date.now();

    handleSignal(message);
  }

  function handleSignal(message) {
    const data = message.data || {};
    const from = message.from;
    const name = cleanName(data.name || message.name);

    switch (message.type) {
      case 'hello': {
        const peer = ensurePeer(from, name);
        if (peer) {
          if (data.mic) peer.micStreamId = data.mic;
          sendSignal('presence', presenceData(), from);
          maybeInitiate(from);
        }
        break;
      }
      case 'presence': {
        const peer = ensurePeer(from, name);
        if (peer) {
          if (data.mic) peer.micStreamId = data.mic;
          maybeInitiate(from);
        }
        break;
      }
      case 'offer':
      case 'answer':
        handleDescription(from, data, name);
        break;
      case 'ice':
        handleIce(from, data, name);
        break;
      case 'watch': {
        const peer = state.peers.get(from);
        if (peer && state.screen) {
          peer.wantsScreen = !!data.on;
          if (data.on) addScreenToPeer(peer);
          else dropScreenFromPeer(peer);
          renderParticipants();
        }
        break;
      }
      case 'retry': {
        const peer = state.peers.get(from);
        // Bağlantıyı az önce (yeni teklifle) kurduysak gecikmiş bir "retry" onu bozmasın:
        // aksi halde iki taraf birbirinin bağlantısını sırayla yıkıp duruyordu.
        if (peer && peer.pc && Date.now() - (peer.pcCreatedAt || 0) < 4000) break;
        if (peer) {
          resetPeerConnection(peer);
          if (!peer.polite) setTimeout(() => maybeInitiate(from), 500);
        }
        break;
      }
      case 'screen': {
        const peer = ensurePeer(from, name);
        if (peer) {
          peer.screenStreamId = data.on ? (data.streamId || null) : null;
          if (!data.on) {
            peer.watching = false;
            peer.watchingForViewer = false;
            peer.screenAnnounced = false;
            peer.screenStream = null;
            detachViewer(peer, 'stopped');
            removeScreen(peer);
          } else if (peer.watching) {
            sendSignal('watch', { on: true }, from);
          } else if (!peer.screenAnnounced) {
            peer.screenAnnounced = true;
            addSystemMsg(peer.name + ' ekran paylaşıyor. Soldaki listeden "İzle"ye bas.');
          }
          renderParticipants();
        }
        break;
      }
      case 'mute': {
        const peer = state.peers.get(from);
        if (peer) {
          peer.muted = !!data.muted;
          renderParticipants();
        }
        break;
      }
      case 'bye':
        closePeer(from);
        break;
      default:
        break;
    }
  }

  function ensurePeer(id, rawName) {
    if (!id || typeof id !== 'string' || id.length > 64 || id === state.me.id) return null;
    const name = rawName ? cleanName(rawName) : '';

    let peer = state.peers.get(id);

    if (peer) {
      if (name && peer.name !== name) {
        peer.name = name;
        renderParticipants();
      }
      peer.lastHeard = Date.now();
      return peer;
    }

    if (!state.localStream) return null;
    if (state.peers.size >= MAX_PEERS) return null;

    peer = {
      id: id,
      name: name || 'Oyuncu',
      pc: null,
      audio: null,
      stream: null,
      muted: false,
      state: 'new',
      lastHeard: Date.now(),
      iceQueue: [],
      makingOffer: false,
      ignoreOffer: false,
      settingAnswer: false,
      polite: isPoliteTo(id),
      chain: Promise.resolve(),
      localPcId: null,
      remotePcId: null,
      micStreamId: null,
      badSince: 0,
      route: '',
      rtt: null,
      limit: '',
      screenSenders: [],
      screenStreamId: null,
      screenAnnounced: false,
      wantsScreen: false,
      watching: false,
      screen: null
    };

    state.peers.set(id, peer);
    renderParticipants();
    return peer;
  }

  function maybeInitiate(id) {
    if (!state.joined || !state.localStream) return;

    const peer = state.peers.get(id);
    if (!peer || peer.pc) return;
    if (peer.polite) return;

    // Teklif, onnegotiationneeded içinde kendiliğinden gönderilir.
    createPeerConnection(peer);
  }

  // Aynı eşten gelen teklif / cevap / ICE mesajları sırayla işlenir.
  // Eskiden hepsi aynı anda (async) işleniyordu; bir teklif yarıdayken gelen ikinci teklif
  // "çakışma" sanılıp atılıyor, o ikili bir daha anlaşamıyordu (ses ya da ekran gelmiyordu).
  function enqueue(peer, job) {
    peer.chain = peer.chain.then(job).catch((err) => {
      try { console.warn('[CounterTalk] sinyal işlenemedi:', err); } catch (e) {}
    });
    return peer.chain;
  }

  function createPeerConnection(peer) {
    if (peer.pc) return peer.pc;
    if (!state.localStream) return null;

    const PC = window.RTCPeerConnection || window.webkitRTCPeerConnection;
    if (!PC) {
      showWarning('Bu tarayıcı WebRTC ses bağlantısını desteklemiyor.');
      return null;
    }

    let pc;
    try {
      pc = new PC({
        iceServers: state.iceServers || STUN.map((url) => ({ urls: url })).concat(TURN),
        iceCandidatePoolSize: 4
      });
    } catch (err) {
      showWarning('WebRTC bağlantısı başlatılamadı: ' + (err.message || err));
      return null;
    }

    peer.pc = pc;
    peer.localPcId = uid();
    peer.remotePcId = null;
    peer.state = 'new';
    peer.pcCreatedAt = Date.now();
    peer.badSince = Date.now();
    peer.route = '';
    peer.rtt = null;
    peer.limit = '';
    const myPcId = peer.localPcId;

    pc.onicecandidate = (event) => {
      if (!event.candidate || peer.pc !== pc) return;
      const candidate = event.candidate.toJSON ? event.candidate.toJSON() : event.candidate;
      // Her aday hangi bağlantıya ait olduğunu taşır; eski bağlantının adayları yenisine karışmaz.
      sendSignal('ice', { candidate: candidate, pc: myPcId }, peer.id);
    };

    // Sohbet: iki tarafta da aynı kimlikle açılan (negotiated) veri kanalı.
    try {
      const dc = pc.createDataChannel('chat', { negotiated: true, id: 1, ordered: true });
      peer.dc = dc;
      dc.onopen = () => {
        if (!peer.announced) {
          peer.announced = true;
          addSystemMsg(peer.name + ' sohbete katıldı');
        }
      };
      dc.onmessage = (event) => handleChatData(peer, event.data);
    } catch (err) {}

    // Mükemmel müzakere (perfect negotiation): ses ve ekran izleri sonradan
    // eklenip çıkarılabilsin diye iki taraf da teklif üretebilir.
    pc.onnegotiationneeded = async () => {
      if (peer.pc !== pc || pc.signalingState !== 'stable') return;
      try {
        peer.makingOffer = true;
        await pc.setLocalDescription();
        if (peer.pc !== pc || !pc.localDescription) return;
        sendSignal(pc.localDescription.type === 'answer' ? 'answer' : 'offer', { sdp: pc.localDescription, pc: myPcId }, peer.id);
        if (peer.state === 'new') peer.state = 'connecting';
        renderParticipants();
      } catch (err) {
        try { console.warn('[CounterTalk] teklif oluşturulamadı:', err); } catch (e) {}
      } finally {
        peer.makingOffer = false;
      }
    };

    pc.ontrack = (event) => {
      if (peer.pc !== pc) return;
      const stream = event.streams && event.streams[0]
        ? event.streams[0]
        : (window.MediaStream ? new window.MediaStream([event.track]) : null);
      if (!stream) return;

      // Hangi iz mikrofon, hangisi ekran sesi? Eskiden ekran paylaşımının sesi bazen mikrofon
      // sanılıp konuşmanın yerine geçiyordu (kişinin sesi kesiliyordu). Artık karşı tarafın
      // bildirdiği mikrofon akışı kimliğine göre ayırıyoruz.
      const sid = stream.id;
      let isScreen;
      if (event.track.kind === 'video') isScreen = true;
      else if (peer.screenStreamId && sid === peer.screenStreamId) isScreen = true;
      else if (peer.micStreamId && sid === peer.micStreamId) isScreen = false;
      else isScreen = !!(peer.stream && peer.stream.getAudioTracks().some((t) => t.readyState === 'live' && t !== event.track));

      if (isScreen) attachScreen(peer, stream);
      else attachRemote(peer, stream);
    };

    pc.onconnectionstatechange = () => {
      if (peer.pc !== pc) return;
      peer.state = pc.connectionState;
      if (pc.connectionState === 'connected') {
        peer.badSince = 0;
        peer.lastHeard = Date.now();
        peer.attempts = 0;
        peer.gaveUp = false;
        if (els.audioUnlock) els.audioUnlock.hidden = true;
        if (state.screen) tuneScreenSenders(peer);
        pollPeerStats(peer);
      } else if (!peer.badSince) {
        peer.badSince = Date.now();
      }
      if (pc.connectionState === 'failed') {
        recoverPeer(peer, pc);
      } else if (pc.connectionState === 'disconnected') {
        clearTimeout(peer.disconnectTimer);
        peer.disconnectTimer = setTimeout(() => {
          if (peer.pc === pc && pc.connectionState === 'disconnected') recoverPeer(peer, pc);
        }, 4000);
      } else if (pc.connectionState === 'connected') {
        clearTimeout(peer.disconnectTimer);
        peer.recoveries = 0;
      }
      renderParticipants();
    };

    state.localStream.getTracks().forEach((track) => {
      try {
        const sender = pc.addTrack(track, state.localStream);
        prioritizeVoice(sender);
      } catch (err) {}
    });

    if (state.screen) {
      sendSignal('screen', { on: true, streamId: state.screen.stream.id }, peer.id);
      if (peer.wantsScreen) addScreenToPeer(peer);
    }

    renderParticipants();
    return pc;
  }

  // Ses, ekran görüntüsüne göre öncelikli olsun (hat dolunca önce video geri çekilsin).
  function prioritizeVoice(sender) {
    try {
      const params = sender.getParameters();
      if (!params.encodings || !params.encodings.length) params.encodings = [{}];
      params.encodings[0].priority = 'high';
      params.encodings[0].networkPriority = 'high';
      // Varsayılan ~32 kbps; oyun gürültüsü ve küçük kayıplarda cızırtı yapıyordu.
      params.encodings[0].maxBitrate = VOICE_BITRATE;
      sender.setParameters(params).catch(() => {});
    } catch (err) {}
  }

  // Bağlantı koparsa: önce ICE yeniden başlat, olmazsa bağlantıyı sıfırdan kur.
  function recoverPeer(peer, pc) {
    if (!state.joined || peer.pc !== pc) return;
    peer.recoveries = (peer.recoveries || 0) + 1;

    if (peer.recoveries <= 2) {
      try { pc.restartIce(); } catch (err) {}
      return;
    }

    if (peer.recoveries > 6) {
      showWarning(turnHint(peer.name));
      return;
    }

    resetPeerConnection(peer);
    sendSignal('retry', {}, peer.id);
    if (!peer.polite) setTimeout(() => maybeInitiate(peer.id), 500);
  }

  function turnHint(name) {
    return hasTurn()
      ? name + ' ile bağlantı kurulamadı. Ağı çok kısıtlı olabilir; sayfayı yenileyip tekrar deneyin.'
      : name + ' ile bağlantı kurulamadı. İkiniz de doğrudan bağlantıya izin vermeyen bir ağdasınız (mobil hat / CGNAT). Çözüm: ücretsiz TURN sunucusu ekle (dagit.html).';
  }

  function resetPeerConnection(peer) {
    clearTimeout(peer.disconnectTimer);
    removeScreen(peer);
    if (peer.dc) { try { peer.dc.close(); } catch (err) {} peer.dc = null; }
    if (peer.pc) {
      const old = peer.pc;
      peer.pc = null;
      old.onconnectionstatechange = null;
      old.onnegotiationneeded = null;
      old.ontrack = null;
      old.onicecandidate = null;
      try { old.close(); } catch (err) {}
    }
    peer.screenSenders = [];
    peer.iceQueue = [];
    peer.makingOffer = false;
    peer.ignoreOffer = false;
    peer.settingAnswer = false;
    peer.localPcId = null;
    peer.remotePcId = null;
    peer.badSince = 0;
    peer.route = '';
    peer.rtt = null;
    peer.state = 'new';
    renderParticipants();
  }

  function handleDescription(from, data, name) {
    if (!data || !data.sdp) return;

    const peer = ensurePeer(from, name);
    if (!peer) return;

    enqueue(peer, () => applyDescription(peer, data.sdp, data.pc || null));
  }

  async function applyDescription(peer, description, remotePc) {
    if (!state.joined || state.peers.get(peer.id) !== peer) return;

    // Karşı taraf bağlantısını sıfırdan kurmuşsa (yeni bağlantı kimliği) eskisini biz de atarız.
    // Eskiden yeni teklif eski bağlantıya uygulanmaya çalışılıyor, hata verip takılıyordu.
    if (description.type === 'offer' && peer.pc && remotePc && peer.remotePcId && remotePc !== peer.remotePcId) {
      const keep = peer.iceQueue.filter((entry) => entry.pc === remotePc);
      resetPeerConnection(peer);
      peer.iceQueue = keep;
    }

    if (description.type === 'answer') {
      const pc = peer.pc;
      if (!pc || pc.signalingState !== 'have-local-offer') return;
      if (remotePc && peer.remotePcId && remotePc !== peer.remotePcId) return;
      peer.settingAnswer = true;
      try {
        await pc.setRemoteDescription(description);
      } finally {
        peer.settingAnswer = false;
      }
      if (peer.pc !== pc) return;
      if (remotePc) peer.remotePcId = remotePc;
      await flushIce(peer);
      return;
    }

    const pc = peer.pc || createPeerConnection(peer);
    if (!pc) return;

    const readyForOffer = !peer.makingOffer && (pc.signalingState === 'stable' || peer.settingAnswer);
    peer.ignoreOffer = !peer.polite && !readyForOffer;
    if (peer.ignoreOffer) return;

    await pc.setRemoteDescription(description);
    if (peer.pc !== pc) return;
    if (remotePc) peer.remotePcId = remotePc;
    await flushIce(peer);
    await pc.setLocalDescription();
    if (peer.pc !== pc || !pc.localDescription) return;
    sendSignal('answer', { sdp: pc.localDescription, pc: peer.localPcId }, peer.id);
    if (peer.state === 'new') peer.state = 'connecting';
    renderParticipants();
  }

  function handleIce(from, data, name) {
    const candidate = data && data.candidate;
    if (!candidate) return;

    const peer = state.peers.get(from) || ensurePeer(from, name);
    if (!peer) return;
    const tag = data.pc || null;

    enqueue(peer, async () => {
      const pc = peer.pc;
      const belongsHere = !tag || (peer.remotePcId && tag === peer.remotePcId);
      if (pc && pc.remoteDescription && belongsHere) {
        try { await pc.addIceCandidate(candidate); } catch (err) { /* geç gelen aday: yoksay */ }
        return;
      }
      // Henüz teklifi gelmemiş (yeni) bir bağlantının adayı olabilir: sakla.
      peer.iceQueue.push({ c: candidate, pc: tag });
      if (peer.iceQueue.length > 200) peer.iceQueue.splice(0, peer.iceQueue.length - 200);
    });
  }

  async function flushIce(peer) {
    if (!peer.pc || !peer.iceQueue.length) return;

    const pc = peer.pc;
    const queue = peer.iceQueue.splice(0);
    for (const entry of queue) {
      if (entry.pc && peer.remotePcId && entry.pc !== peer.remotePcId) continue;
      try { await pc.addIceCandidate(entry.c); } catch (err) {}
    }
  }

  /* ---------- bağlantı ölçümü: doğrudan mı / TURN mü, gecikme, ekran kalitesi sınırı ---------- */

  async function pollPeerStats(peer) {
    const pc = peer.pc;
    if (!pc || !pc.getStats || pc.connectionState !== 'connected') return;
    let stats;
    try { stats = await pc.getStats(); } catch (err) { return; }
    if (peer.pc !== pc) return;

    let pair = null;
    stats.forEach((report) => {
      if (report.type === 'transport' && report.selectedCandidatePairId) {
        pair = stats.get(report.selectedCandidatePairId) || pair;
      }
    });
    if (!pair) {
      stats.forEach((report) => {
        if (!pair && report.type === 'candidate-pair' && report.nominated && report.state === 'succeeded') pair = report;
      });
    }

    let route = '';
    let rtt = null;
    if (pair) {
      const local = stats.get(pair.localCandidateId);
      const remote = stats.get(pair.remoteCandidateId);
      const relay = (local && local.candidateType === 'relay') || (remote && remote.candidateType === 'relay');
      route = relay ? 'TURN' : 'doğrudan';
      if (typeof pair.currentRoundTripTime === 'number') rtt = Math.round(pair.currentRoundTripTime * 1000);
    }

    let limit = '';
    stats.forEach((report) => {
      if (report.type === 'outbound-rtp' && report.kind === 'video' && report.qualityLimitationReason && report.qualityLimitationReason !== 'none') {
        limit = report.qualityLimitationReason;
      }
    });

    // Bağlantının ilk saniyelerinde hız tahmini düşük başlar; uyarı ancak ~9 sn sürerse gösterilir.
    peer.limitHits = limit && limit === peer.rawLimit ? (peer.limitHits || 0) + 1 : (limit ? 1 : 0);
    peer.rawLimit = limit;
    limit = peer.limitHits >= 3 ? limit : '';

    const changed = route !== peer.route || limit !== peer.limit || (rtt !== null && Math.abs((peer.rtt || 0) - rtt) > 15);
    peer.route = route;
    peer.rtt = rtt;
    peer.limit = limit;
    if (changed) renderParticipants();
  }

  function startStats() {
    stopStats();
    state.timers.stats = setInterval(() => {
      state.peers.forEach((peer) => { pollPeerStats(peer); });
    }, STATS_MS);
  }

  function stopStats() {
    if (state.timers.stats) {
      clearInterval(state.timers.stats);
      state.timers.stats = null;
    }
  }

  /* ---------- ekran paylaşımı ---------- */

  function tuneScreenSenders(peer) {
    if (!state.screen) return;
    const quality = state.screen.quality;

    // Toplam yükleme bütçesi izleyici sayısına bölünür: herkes için ayrı video gönderildiği
    // için 5 izleyici = 5 kat yük. Hat dolarsa ses de bozulur.
    let viewers = 0;
    state.peers.forEach((other) => { if (other.screenSenders.length) viewers++; });
    viewers = Math.max(1, viewers);
    const budget = state.screen.uplink * 1000000 * 0.7;
    const perViewer = Math.max(250000, Math.min(quality.bitrate, Math.floor(budget / viewers)));

    peer.screenSenders.forEach((sender) => {
      if (!sender.track || sender.track.kind !== 'video') return;
      const apply = async () => {
        const params = sender.getParameters();
        if (!params.encodings || !params.encodings.length) params.encodings = [{}];
        params.encodings[0].maxBitrate = perViewer;
        const settings = sender.track.getSettings ? sender.track.getSettings() : {};
        // Çok izleyici varsa çözünürlük ve fps kademeli düşer (kişi başı bütçe azaldıkça).
        const ratio = perViewer / quality.bitrate;
        const targetHeight = ratio >= 0.6 ? quality.h : (ratio >= 0.3 ? Math.round(quality.h * 0.75) : Math.round(quality.h * 0.5));
        if (settings.height) {
          params.encodings[0].scaleResolutionDownBy = Math.max(1, settings.height / targetHeight);
        }
        params.encodings[0].maxFramerate = ratio < 0.3 ? Math.min(15, quality.fps) : quality.fps;
        params.degradationPreference = quality.hint === 'detail' ? 'maintain-resolution' : 'maintain-framerate';
        await sender.setParameters(params);
      };
      apply().catch(() => setTimeout(() => { apply().catch(() => {}); }, 1500));
    });
  }

  // Ekran kodlayıcısı seçimi. Eskiden herkese zorla H.264 veriliyordu; ekran kartında H.264
  // donanım kodlayıcısı olmayan bilgisayarlarda yazılımsal H.264 devreye giriyor ve görüntü
  // bozuluyordu ("bazılarınınki çok iyi, bazılarınınki bozuk"). Artık tarayıcıya soruyoruz:
  // bu bilgisayarda H.264 donanımla (verimli) kodlanabiliyorsa H.264, değilse tarayıcının
  // varsayılanı (VP8) kullanılır.
  async function pickScreenCodec(quality) {
    try {
      if (!navigator.mediaCapabilities || !navigator.mediaCapabilities.encodingInfo) return null;
      const info = await navigator.mediaCapabilities.encodingInfo({
        type: 'webrtc',
        video: { contentType: 'video/H264', width: quality.w, height: quality.h, bitrate: quality.bitrate, framerate: quality.fps }
      });
      if (info && info.supported && info.powerEfficient) return 'video/H264';
    } catch (err) {}
    return null;
  }

  function preferCodec(pc, sender, mime) {
    if (!mime) return;
    try {
      const transceiver = pc.getTransceivers().find((t) => t.sender === sender);
      const caps = window.RTCRtpSender && RTCRtpSender.getCapabilities && RTCRtpSender.getCapabilities('video');
      if (!transceiver || !transceiver.setCodecPreferences || !caps) return;
      const first = caps.codecs.filter((c) => c.mimeType === mime);
      const rest = caps.codecs.filter((c) => c.mimeType !== mime);
      if (first.length) transceiver.setCodecPreferences(first.concat(rest));
    } catch (err) {}
  }

  function addScreenToPeer(peer) {
    if (!state.screen || !peer.pc || peer.screenSenders.length) return;
    state.screen.stream.getTracks().forEach((track) => {
      try {
        const sender = peer.pc.addTrack(track, state.screen.stream);
        peer.screenSenders.push(sender);
        if (track.kind === 'video') preferCodec(peer.pc, sender, state.screen.codec);
      } catch (err) {}
    });
    retuneAllScreens();
  }

  function dropScreenFromPeer(peer) {
    peer.screenSenders.forEach((sender) => {
      try { if (peer.pc) peer.pc.removeTrack(sender); } catch (err) {}
    });
    peer.screenSenders = [];
    retuneAllScreens();
  }

  function setWatching(peerId, on, forViewer) {
    const peer = state.peers.get(peerId);
    if (!peer) return;
    if (!forViewer) peer.watchingForViewer = false;
    peer.watching = on;
    sendSignal('watch', { on: on }, peerId);
    if (!on) removeScreen(peer);
    renderParticipants();
  }

  function retuneAllScreens() {
    if (!state.screen) return;
    state.peers.forEach(tuneScreenSenders);
  }

  function updateShareUI() {
    const on = !!state.screen;
    if (els.share) {
      els.share.classList.toggle('is-on', on);
      els.share.setAttribute('aria-pressed', String(on));
    }
    if (els.shareLabel) els.shareLabel.textContent = on ? 'Paylaşımı durdur' : 'Ekranı paylaş';
    if (els.quality) els.quality.disabled = on;
    if (els.uplink) els.uplink.disabled = on;
  }

  async function startShare() {
    if (!state.joined || state.screen) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      showWarning('Bu tarayıcı ekran paylaşımını desteklemiyor. Bilgisayarda Chrome, Edge veya Firefox kullan.');
      return;
    }

    const quality = QUALITY[els.quality ? els.quality.value : 'dengeli'] || QUALITY.dengeli;

    let stream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: quality.fps, max: quality.fps },
          width: { ideal: quality.w, max: quality.w },
          height: { ideal: quality.h, max: quality.h },
          cursor: 'always'
        },
        audio: true
      });
    } catch (err) {
      if (err && err.name !== 'NotAllowedError' && err.name !== 'AbortError') {
        showWarning('Ekran paylaşımı başlatılamadı: ' + (err.message || err.name));
      }
      return;
    }

    if (!state.joined) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    const video = stream.getVideoTracks()[0];
    if (video) {
      try { video.contentHint = quality.hint; } catch (err) {}
      video.addEventListener('ended', stopShare);
    }

    const uplink = Number(els.uplink ? els.uplink.value : 6) || 6;
    const codec = await pickScreenCodec(quality);
    if (!state.joined) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    state.screen = { stream: stream, quality: quality, uplink: uplink, codec: codec };
    sendSignal('screen', { on: true, streamId: stream.id });
    updateShareUI();
    renderParticipants();
    showWarning('');
  }

  function releaseScreen() {
    if (!state.screen) return;
    const stream = state.screen.stream;
    state.screen = null;
    stream.getTracks().forEach((track) => { try { track.stop(); } catch (err) {} });
  }

  function stopShare() {
    if (!state.screen) return;

    releaseScreen();
    state.peers.forEach((peer) => {
      peer.screenSenders.forEach((sender) => {
        try { if (peer.pc) peer.pc.removeTrack(sender); } catch (err) {}
      });
      peer.screenSenders = [];
      peer.wantsScreen = false;
    });

    sendSignal('screen', { on: false });
    updateShareUI();
    renderParticipants();
  }

  function attachScreen(peer, stream) {
    if (!stream || !els.stage) return;

    if (!peer.screen) {
      const tile = document.createElement('div');
      tile.className = 'ct-tile';

      const box = document.createElement('div');
      box.className = 'ct-tile-video';
      const video = document.createElement('video');
      video.autoplay = true;
      video.muted = true;
      video.setAttribute('playsinline', '');
      box.appendChild(video);

      const bar = document.createElement('div');
      bar.className = 'ct-tile-bar';
      const title = document.createElement('span');
      title.className = 'ct-tile-title';
      title.textContent = peer.name + ' ekranını paylaşıyor';
      const buttons = document.createElement('div');
      buttons.className = 'ct-tile-btns';

      const makeBtn = (label, handler) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ct-btn ct-btn-mini ct-btn-ghost';
        b.textContent = label;
        b.addEventListener('click', () => handler(b));
        buttons.appendChild(b);
        return b;
      };

      makeBtn('Sesi aç', (b) => {
        video.muted = !video.muted;
        b.textContent = video.muted ? 'Sesi aç' : 'Sesi kapat';
        if (!video.muted) { try { video.play(); } catch (err) {} }
      });
      makeBtn('Tam ekran', () => {
        if (document.fullscreenElement) {
          if (document.exitFullscreen) document.exitFullscreen();
        } else if (box.requestFullscreen) {
          box.requestFullscreen().catch(() => {});
        } else if (video.webkitEnterFullscreen) {
          video.webkitEnterFullscreen();
        }
      });
      makeBtn('Ayrı pencere', () => openViewer(peer.id));
      makeBtn('Görüntü al', () => {
        if (!video.videoWidth) return;
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (!blob) return;
          const link = document.createElement('a');
          link.href = URL.createObjectURL(blob);
          link.download = 'ekran-goruntusu.png';
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 4000);
        }, 'image/png');
      });

      bar.appendChild(title);
      bar.appendChild(buttons);
      tile.appendChild(box);
      tile.appendChild(bar);
      els.stage.appendChild(tile);
      peer.screen = { tile: tile, video: video };
    }

    if (peer.screen.video.srcObject !== stream) peer.screen.video.srcObject = stream;
    try {
      const result = peer.screen.video.play();
      if (result && result.catch) result.catch(() => {});
    } catch (err) {}

    peer.screenStream = stream;
    attachViewer(peer);
    syncLayout();
    renderParticipants();
  }

  /* ---------- izleme penceresi (G06): birinin ekranı ayrı pencerede ---------- */
  // Pencere bu sayfadan (aynı adresten) açılır; görüntü akışı ona doğrudan verilir (ctViewerAttach).

  function viewerTarget(peerId) {
    return 'ct-viewer-' + String(peerId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  }

  function attachViewer(peer) {
    const win = peer.viewerWin;
    if (!win || win.closed || !peer.screenStream) return;
    let tries = 0;
    const tryAttach = () => {
      if (peer.viewerWin !== win || win.closed || !peer.screenStream) return;
      let attach = null;
      try { attach = win.ctViewerAttach; } catch (err) {}
      if (typeof attach === 'function') {
        try { attach({ stream: peer.screenStream, name: peer.name, hue: nameHue(peer.name) }); } catch (err) {}
        return;
      }
      if (++tries < 60) setTimeout(tryAttach, 100);   // pencere daha yükleniyor
    };
    tryAttach();
  }

  function detachViewer(peer, reason) {
    const win = peer.viewerWin;
    if (!win || win.closed) return;
    try { if (typeof win.ctViewerDetach === 'function') win.ctViewerDetach(reason || ''); } catch (err) {}
  }

  function openViewer(peerId) {
    const peer = state.peers.get(peerId);
    if (!peer || !peer.screenStreamId) return;
    if (peer.viewerWin && !peer.viewerWin.closed) {
      try { peer.viewerWin.focus(); } catch (err) {}
      return;
    }
    const win = window.open('viewer.html?peer=' + encodeURIComponent(peerId), viewerTarget(peerId), 'width=960,height=560');
    if (!win) {
      showWarning('İzleme penceresi açılamadı. Tarayıcı açılır pencereyi engellemiş olabilir.');
      return;
    }
    peer.viewerWin = win;
    peer.viewing = true;
    if (!peer.watching) {
      peer.watchingForViewer = true;
      setWatching(peerId, true, true);
    }
    attachViewer(peer);

    // Pencere kapanınca (kullanıcı kapattı ya da paylaşım bitti) temizle.
    clearInterval(peer.viewerPoll);
    peer.viewerPoll = setInterval(() => {
      if (!win.closed && peer.viewerWin === win) return;
      clearInterval(peer.viewerPoll);
      if (peer.viewerWin !== win) return;
      peer.viewerWin = null;
      peer.viewing = false;
      // İzlemeyi sadece bu pencere için başlattıysak, ana penceredeki görüntüyü de bırak.
      if (peer.watchingForViewer && state.peers.get(peer.id) === peer && peer.watching) {
        peer.watchingForViewer = false;
        setWatching(peer.id, false, true);
      }
      renderParticipants();
    }, 500);
    renderParticipants();
  }

  function closeViewer(peerId) {
    const peer = state.peers.get(peerId);
    if (!peer || !peer.viewerWin) return;
    try { peer.viewerWin.close(); } catch (err) {}
  }

  function watcherCount() {
    let count = 0;
    state.peers.forEach((peer) => { if (peer.screenSenders.length) count++; });
    return count;
  }

  function syncLayout() {
    const has = !!(els.stage && els.stage.children.length);
    if (els.stage) els.stage.hidden = !has;
    if (els.app) els.app.classList.toggle('has-screen', has);
  }

  function removeScreen(peer) {
    if (!peer || !peer.screen) return;
    try { peer.screen.video.pause(); } catch (err) {}
    peer.screen.video.srcObject = null;
    peer.screen.tile.remove();
    peer.screen = null;
    syncLayout();
  }

  function attachRemote(peer, stream) {
    if (!stream) return;

    peer.stream = stream;

    if (!peer.audio) {
      const audio = document.createElement('audio');
      audio.autoplay = true;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('aria-hidden', 'true');
      peer.audio = audio;
      if (els.audioHolder) els.audioHolder.appendChild(audio);
    }

    if (peer.audio.srcObject !== stream) peer.audio.srcObject = stream;

    try {
      const result = peer.audio.play();
      if (result && result.catch) result.catch(() => showAudioUnlock());
    } catch (err) {
      showAudioUnlock();
    }
  }

  function closePeer(id) {
    const peer = state.peers.get(id);
    if (!peer) return;

    if (peer.pc) {
      try { peer.pc.close(); } catch (err) {}
    }

    removeScreen(peer);
    peer.screenStream = null;
    detachViewer(peer, 'left');
    clearInterval(peer.viewerPoll);
    if (peer.announced) addSystemMsg(peer.name + ' ayrıldı');
    if (peer.dc) { try { peer.dc.close(); } catch (err) {} }

    if (peer.audio) {
      try { peer.audio.pause(); } catch (err) {}
      peer.audio.srcObject = null;
      peer.audio.remove();
    }

    state.peers.delete(id);
    retuneAllScreens();
    renderParticipants();
  }

  function peerRow(id, name, local, level, stateText, stateClass, action) {
    const meter = local
      ? `<span class="ct-meter" aria-hidden="true"><span class="ct-meter-fill" id="ct-local-meter-fill" style="width:${Math.round(Math.min(1, Math.max(0, level)) * 100)}%"></span></span>`
      : '';

    return `<div class="ct-peer${local ? ' ct-peer-local' : ''}" data-peer="${esc(id)}">
      <span class="ct-avatar" style="--h:${nameHue(name)}" aria-hidden="true">${esc(initials(name))}</span>
      <div class="ct-peer-body">
        <div class="ct-peer-top">
          <strong>${esc(name)}</strong>
          ${local ? '<span class="ct-you">Sen</span>' : ''}
        </div>
        <div class="ct-peer-sub">
          <span class="ct-peer-state ${stateClass}">${esc(stateText)}</span>
        </div>
        ${action || ''}
        ${meter}
      </div>
    </div>`;
  }

  // Ekran paylaşan kişiye görüntü neden düşük kalitede gidiyor, onu söyler.
  function screenLimitText() {
    let cpu = false;
    let net = false;
    state.peers.forEach((peer) => {
      if (!peer.screenSenders.length) return;
      if (peer.limit === 'cpu') cpu = true;
      if (peer.limit === 'bandwidth') net = true;
    });
    if (cpu) return ' • işlemci yetmiyor, kaliteyi düşür';
    if (net) return ' • yükleme hızı yetmiyor';
    return '';
  }

  function renderParticipants() {
    if (!els.participants) return;

    if (!state.joined) {
      els.participants.innerHTML = '';
      if (els.people) els.people.textContent = '0 kişi';
      return;
    }

    const rows = [];
    const localState = state.muted
      ? 'Sessizde'
      : (state.level > 0.06 ? 'Konuşuyor' : 'Mikrofon açık');
    const localClass = state.muted
      ? 'is-muted'
      : (state.level > 0.06 ? 'is-live' : '');

    rows.push(peerRow(
      state.me.id,
      state.me.name || 'Sen',
      true,
      state.level,
      localState + (state.screen ? ' • ekran (' + watcherCount() + ' izliyor)' + screenLimitText() : ''),
      localClass
    ));

    state.peers.forEach((peer) => {
      let text = 'Bağlanıyor';
      let cls = '';

      if (peer.state === 'connected') {
        text = 'Bağlı';
        cls = 'is-live';
        // Bağlantı türü: "doğrudan" en iyisi; "TURN" aktarıcı üzerinden demek.
        if (peer.route) text += ' • ' + peer.route;
        if (peer.rtt !== null && peer.rtt !== undefined) text += ' • ' + peer.rtt + ' ms';
      } else if (peer.state === 'failed' || peer.gaveUp) {
        text = 'Bağlantı yok';
        cls = 'is-warn';
      } else if (peer.state === 'disconnected') {
        text = 'Yeniden bağlanıyor';
        cls = 'is-warn';
      }
      if (peer.muted) {
        text = 'Sessizde' + (peer.state === 'connected' && peer.route ? ' • ' + peer.route : '');
        cls = 'is-muted';
      }

      let action = '';
      if (peer.screenStreamId) {
        text += ' • ekran';
        action = peer.watching
          ? '<button class="ct-btn ct-btn-mini ct-btn-ghost ct-watch" type="button" data-act="unwatch" data-peer="' + esc(peer.id) + '">İzlemeyi bırak</button>'
          : '<button class="ct-btn ct-btn-mini ct-btn-primary ct-watch" type="button" data-act="watch" data-peer="' + esc(peer.id) + '">Ekranı izle</button>';
      }

      rows.push(peerRow(
        peer.id,
        peer.name,
        false,
        0,
        text,
        cls,
        action
      ));
    });

    els.participants.innerHTML = rows.join('');
    if (els.people) els.people.textContent = (state.peers.size + 1) + ' kişi';
  }

  function stopMeter() {
    if (state.meterRaf) {
      cancelAnimationFrame(state.meterRaf);
      state.meterRaf = null;
    }

    if (state.source) {
      try { state.source.disconnect(); } catch (err) {}
    }

    if (state.audioCtx) {
      try {
        const closing = state.audioCtx.close();
        if (closing && closing.catch) closing.catch(() => {});
      } catch (err) {}
    }

    state.source = null;
    state.analyser = null;
    state.audioCtx = null;
    state.level = 0;
  }

  function startMeter(stream) {
    stopMeter();

    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    try {
      const ctx = new AC();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      state.audioCtx = ctx;
      state.analyser = analyser;
      state.source = source;

      const data = new Uint8Array(analyser.frequencyBinCount);

      let lastTick = 0;
      const tick = (ts) => {
        if (!state.analyser) return;
        if (ts && ts - lastTick < 80) {
          state.meterRaf = requestAnimationFrame(tick);
          return;
        }
        lastTick = ts || 0;

        state.analyser.getByteTimeDomainData(data);

        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const value = (data[i] - 128) / 128;
          sum += value * value;
        }

        const rms = Math.sqrt(sum / data.length);
        state.level = Math.min(1, rms * 4.5);

        const fill = document.getElementById('ct-local-meter-fill');
        if (fill) fill.style.width = (state.level * 100).toFixed(1) + '%';

        state.meterRaf = requestAnimationFrame(tick);
      };

      if (ctx.state === 'suspended' && ctx.resume) {
        try {
          const resumed = ctx.resume();
          if (resumed && resumed.catch) resumed.catch(() => {});
        } catch (err) {}
      }

      tick();
    } catch (err) {
      state.audioCtx = null;
      state.analyser = null;
      state.source = null;
    }
  }

  function startClock() {
    stopClock();

    const tick = () => {
      if (els.timer) els.timer.textContent = fmtTime(Date.now() - state.joinedAt);
    };

    tick();
    state.timers.clock = setInterval(tick, 1000);
  }

  function stopClock() {
    if (state.timers.clock) {
      clearInterval(state.timers.clock);
      state.timers.clock = null;
    }
    if (els.timer) els.timer.textContent = '00:00';
  }

  function presenceData() {
    return { name: state.me.name, mic: state.localStream ? state.localStream.id : null };
  }

  function startPresence() {
    stopPresence();
    sendSignal('hello', presenceData());

    state.timers.presence = setInterval(() => {
      if (state.joined) sendSignal('presence', presenceData());
    }, 10000);
  }

  function stopPresence() {
    if (state.timers.presence) {
      clearInterval(state.timers.presence);
      state.timers.presence = null;
    }
  }

  function startStale() {
    stopStale();

    state.timers.stale = setInterval(() => {
      const now = Date.now();
      const stale = [];

      state.peers.forEach((peer, id) => {
        // Ses bağlantısı hâlâ canlıysa, sadece sinyal sunucusu sustu diye eşi düşürme.
        const live = peer.pc && peer.pc.connectionState === 'connected';
        if (!live && now - peer.lastHeard > 45000) stale.push(id);
      });

      stale.forEach(closePeer);

      // Takılan bağlantı: teklif/cevap/ICE mesajı kaybolduysa (umumi broker garanti vermez)
      // bağlantıyı sıfırlayıp yeniden dene.
      state.peers.forEach((peer) => {
        if (!peer.pc || peer.pc.connectionState === 'connected') return;
        // Kapanmış (artık kullanılamayan) bağlantı hiç olay üretmez: hemen yeniden kurulsun.
        if (peer.pc.connectionState === 'closed' && !peer.badSince) peer.badSince = now - STUCK_MS;
        // Eskiden bağlantının *kurulduğu* andan sayılıyordu: kısa bir Wi-Fi kesintisinde bile
        // bağlantı hemen yıkılıp baştan kuruluyordu. Artık kesintisiz bozuk kaldığı süreye bakılır.
        if (!peer.badSince || now - peer.badSince < STUCK_MS) return;
        peer.attempts = (peer.attempts || 0) + 1;
        if (peer.attempts > MAX_ATTEMPTS) {
          if (!peer.gaveUp) {
            peer.gaveUp = true;
            showWarning(turnHint(peer.name));
          }
          return;
        }
        resetPeerConnection(peer);
        sendSignal('retry', {}, peer.id);
        if (!peer.polite) setTimeout(() => maybeInitiate(peer.id), 500);
      });
    }, 5000);
  }

  function stopStale() {
    if (state.timers.stale) {
      clearInterval(state.timers.stale);
      state.timers.stale = null;
    }
  }

  function clearReconnect() {
    if (state.timers.reconnect) {
      clearTimeout(state.timers.reconnect);
      state.timers.reconnect = null;
    }
  }

  function scheduleReconnect() {
    if (!state.joined || state.timers.reconnect) return;

    state.timers.reconnect = setTimeout(() => {
      state.timers.reconnect = null;
      if (state.joined) connectBroker();
    }, 8000);
  }

  function updateNetState() {
    const okCount = state.links.filter((link) => link.client && link.client.connected).length;
    state.brokerOk = okCount > 0;
    if (okCount > 0) {
      setNet('Bağlı (' + okCount + '/' + BROKERS.length + ')', 'ok');
    } else {
      setNet('Yeniden bağlanıyor', 'warn');
    }
  }

  function closeLinks() {
    state.links.forEach((link) => {
      clearTimeout(link.timer);
      link.dead = true;
      if (link.client) {
        const old = link.client;
        link.client = null;
        old.close();
      }
    });
    state.links = [];
  }

  // Önceden tek broker seçiliyordu: iki arkadaş farklı brokera düşerse birbirini hiç görmüyordu.
  // Şimdi odanın sinyali TÜM brokerlara aynı anda bağlanıp yayınlanır.
  async function openLink(link, attempt) {
    if (link.dead || !state.joined || attempt !== state.brokerAttempt) return;

    const client = new MiniMqtt();
    link.client = client;

    client.onMessage = (message) => {
      if (link.client !== client || link.dead) return;
      if (!state.sec) return;
      const base = roomTopic(state.sec);
      if (message.topic === base + '/ev' || message.topic === base + '/u/' + state.me.id) {
        receiveSignal(message.payload);
      }
    };

    const retry = () => {
      if (link.dead || !state.joined || attempt !== state.brokerAttempt) return;
      clearTimeout(link.timer);
      link.timer = setTimeout(() => openLink(link, attempt), 8000);
    };

    client.onClose = () => {
      if (link.client !== client || link.dead) return;
      updateNetState();
      retry();
    };

    let ok = false;
    try {
      ok = await client.connect([link.url]);
    } catch (err) {
      ok = false;
    }

    if (link.dead || !state.joined || attempt !== state.brokerAttempt || link.client !== client) {
      client.close();
      return;
    }

    if (!ok) {
      updateNetState();
      if (!state.brokerOk) {
        setStatus('Oda yerel olarak hazır. Sinyal sunucusu bekleniyor.');
        showWarning('Umumi sinyal sunucusuna bağlanılamadı. Yeniden deneniyor...');
      }
      retry();
      return;
    }

    client.subscribe(roomTopic(state.sec) + '/ev');
    client.subscribe(roomTopic(state.sec) + '/u/' + state.me.id);
    updateNetState();
    showWarning('');
    setStatus('Oda hazır. Arkadaşların katıldığında ses bağlantısı kurulur.');
    // Abonelik oturduktan sonra kendini duyur (hello, karşı tarafın yanıt vermesini sağlar).
    setTimeout(() => {
      if (link.client === client && state.joined) sendSignal('hello', presenceData());
    }, 400);
  }

  async function connectBroker() {
    if (!state.joined) return;

    const attempt = ++state.brokerAttempt;
    closeLinks();

    state.links = BROKERS.map((url) => ({ url: url, client: null, timer: null, dead: false }));
    state.links.forEach((link) => { openLink(link, attempt); });
  }

  function setupBroadcast() {
    if (state.bc) {
      try { state.bc.close(); } catch (err) {}
      state.bc = null;
    }

    try {
      if (!window.BroadcastChannel) return;
      state.bc = new BroadcastChannel(roomTopic(state.sec));
      state.bc.onmessage = (event) => receiveSignal(event.data);
    } catch (err) {
      state.bc = null;
    }
  }

  function setJoinBusy(busy) {
    [els.joinBtn, els.newRoom, els.name, els.room].forEach((element) => {
      if (element) element.disabled = busy;
    });

    if (els.joinBtn) els.joinBtn.textContent = busy ? 'Bağlanıyor...' : 'Odaya gir';
  }

  async function joinRoom(code) {
    if (state.connecting) return;

    const name = String(els.name ? els.name.value : '').trim().slice(0, 18);

    if (!name) {
      showWarning('Görünen ad gerekli.');
      if (els.name) els.name.focus();
      return;
    }

    const room = sanitizeRoom(code) || randRoom();

    const adminCode = String(els.adminCode ? els.adminCode.value : '').trim();
    const isAdmin = adminCode ? await checkAdminCode(adminCode) : false;
    if (adminCode && !isAdmin) {
      showWarning('Yönetici kodu yanlış. Normal girmek için kutuyu boş bırak.');
      if (els.adminCode) { els.adminCode.focus(); els.adminCode.select(); }
      return;
    }

    state.connecting = true;
    setJoinBusy(true);
    showWarning('');

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Bu tarayıcı mikrofon erişimine izin vermiyor. HTTPS veya localhost kullan.');
      }

      setStatus('Oda anahtarı hazırlanıyor...');
      const sec = await deriveRoomSecrets(room);

      const stream = await navigator.mediaDevices.getUserMedia(micConstraints());

      await loadIceServers();

      state.localStream = stream;
      state.me.name = name;
      state.room = room;
      state.sec = sec;
      state.txChain = Promise.resolve();
      state.rxChain = Promise.resolve();
      state.joined = true;
      state.joinedAt = Date.now();
      state.muted = false;
      state.level = 0;
      state.peers.clear();
      state.seen.clear();

      storageSet('countertalk:name', name);

      if (els.setup) els.setup.hidden = true;
      if (els.roomPanel) els.roomPanel.hidden = false;
      document.body.classList.add('ct-room-open');
      if (els.chatList) els.chatList.innerHTML = '';
      closePicker();
      if (els.code) els.code.textContent = room;
      if (els.audioUnlock) els.audioUnlock.hidden = true;

      if (els.mute) {
        els.mute.classList.remove('is-muted');
        els.mute.setAttribute('aria-pressed', 'false');
      }
      if (els.muteLabel) els.muteLabel.textContent = 'Mikrofonu kapat';

      updateURL();
      startMeter(stream);
      refreshDucking();
      state.admin = isAdmin;
      if (els.adminCode) els.adminCode.value = '';
      if (els.soundboard) els.soundboard.hidden = !isAdmin;
      updateSoundUI();
      setupBroadcast();
      startClock();
      startPresence();
      startStale();
      renderParticipants();

      setNet('Bağlanıyor...', 'warn');
      setStatus('Mikrofon açık. Oda hazırlanıyor...');

      startStats();
      await connectBroker();
    } catch (err) {
      let message = 'Odaya girilemedi.';

      if (err && err.name === 'NotAllowedError') {
        message = 'Mikrofon izni verilmedi. Tarayıcı ayarlarından mikrofon izni ver.';
      } else if (err && err.name === 'NotFoundError') {
        message = 'Mikrofon bulunamadı.';
      } else if (err && err.message) {
        message = err.message;
      }

      if (state.joined) {
        leaveRoom();
        showWarning(message);
        setStatus('Katılma tamamlanamadı.');
      } else {
        showWarning(message);
        setStatus('Katılma tamamlanamadı.');

        if (state.localStream) {
          state.localStream.getTracks().forEach((track) => track.stop());
          state.localStream = null;
        }

        stopMeter();
      }
    } finally {
      state.connecting = false;
      setJoinBusy(false);
    }
  }

  /* ---------- mikrofon ayarları: kulaklık modu ---------- */
  // Kulaklıkta yankı olmaz; yankı engelleme kapalıyken ses daha temiz gelir ve Windows
  // mikrofonu "görüşme" saymadığı için oyun sesini kısmaz (çoğu bilgisayarda).

  function headsetMode() {
    return storageGet('countertalk:kulaklik') === '1';
  }

  function micConstraints() {
    const headset = headsetMode();
    return {
      audio: {
        echoCancellation: !headset,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1
      },
      video: false
    };
  }

  // Odadayken ayar değişirse mikrofonu yeni ayarla yeniden aç; bağlantılar kopmadan
  // (replaceTrack) yeni ses gönderilir. Aynı MediaStream nesnesi kalır, kimliği değişmez.
  async function applyMicSettings() {
    if (!state.joined || !state.localStream || state.micSwitching) return;
    stopSounds();
    state.micSwitching = true;
    try {
      const fresh = await navigator.mediaDevices.getUserMedia(micConstraints());
      const newTrack = fresh.getAudioTracks()[0];
      const oldTrack = state.localStream.getAudioTracks()[0];
      if (!newTrack) return;
      if (!state.joined || !state.localStream) { newTrack.stop(); return; }
      newTrack.enabled = !state.muted;

      const jobs = [];
      state.peers.forEach((peer) => {
        if (!peer.pc) return;
        peer.pc.getSenders().forEach((sender) => {
          if (sender.track && sender.track === oldTrack) jobs.push(sender.replaceTrack(newTrack).catch(() => {}));
        });
      });
      await Promise.all(jobs);

      if (oldTrack) {
        state.localStream.removeTrack(oldTrack);
        try { oldTrack.stop(); } catch (err) {}
      }
      state.localStream.addTrack(newTrack);
      startMeter(state.localStream);
    } catch (err) {
      showWarning('Mikrofon yeni ayarla açılamadı: ' + (err && (err.message || err.name) || 'bilinmeyen hata'));
    } finally {
      state.micSwitching = false;
    }
  }

  function setHeadsetMode(on) {
    storageSet('countertalk:kulaklik', on ? '1' : '0');
    if (els.headset) els.headset.checked = !!on;
    applyMicSettings();
  }

  /* ---------- yönetici sesi (sadece yönetici) ---------- */
  // Uygulamayla gelen tek bir ses (web/sesler/). Müzik düğmesi: bas çalsın, tekrar bas dursun;
  // basılmazsa ses bitince kendiliğinden durur. Ses, yöneticinin mikrofonuna karıştırılıp herkese gider:
  // çalarken gönderilen iz geçici olarak "mikrofon + ses" karışımıyla değiştirilir (replaceTrack),
  // bitince mikrofona dönülür. Susturulmuşken de ses gider; yönetici kendisi de duyar.

  async function checkAdminCode(code) {
    try {
      if (!window.crypto || !crypto.subtle) return false;
      const bytes = new TextEncoder().encode('countertalk:' + code);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
      return hex === ADMIN_HASH;
    } catch (err) {
      return false;
    }
  }

  const SOUND_URL = 'sesler/vurma.mp3';
  const sb = { ctx: null, dest: null, micSrc: null, micTrack: null, mixTrack: null, src: null, gain: null, buffer: null, loading: false };

  function soundContext() {
    if (!sb.ctx || sb.ctx.state === 'closed') {
      const AC = window.AudioContext || window.webkitAudioContext;
      sb.ctx = new AC({ latencyHint: 'interactive' });
    }
    if (sb.ctx.state === 'suspended') sb.ctx.resume().catch(() => {});
    return sb.ctx;
  }

  async function loadSoundBuffer() {
    if (sb.buffer) return sb.buffer;
    const res = await fetch(SOUND_URL);
    if (!res.ok) throw new Error('ses dosyası bulunamadı');
    const data = await res.arrayBuffer();
    sb.buffer = await soundContext().decodeAudioData(data);
    return sb.buffer;
  }

  function micSenders(track) {
    const list = [];
    state.peers.forEach((peer) => {
      if (!peer.pc) return;
      peer.pc.getSenders().forEach((sender) => { if (sender.track && sender.track === track) list.push(sender); });
    });
    return list;
  }

  // Karışımı kur: mikrofon + ses → tek iz; gönderilen mikrofon izini onunla değiştir.
  function ensureMix() {
    if (sb.mixTrack) return true;
    const mic = state.localStream && state.localStream.getAudioTracks()[0];
    if (!mic) return false;
    const ctx = soundContext();
    sb.dest = ctx.createMediaStreamDestination();
    sb.micSrc = ctx.createMediaStreamSource(new MediaStream([mic]));
    sb.micSrc.connect(sb.dest);
    sb.micTrack = mic;
    sb.mixTrack = sb.dest.stream.getAudioTracks()[0];
    micSenders(mic).forEach((sender) => sender.replaceTrack(sb.mixTrack).catch(() => {}));
    return true;
  }

  function teardownMix() {
    if (!sb.mixTrack) return;
    const mix = sb.mixTrack;
    const mic = (state.localStream && state.localStream.getAudioTracks()[0]) || sb.micTrack;
    if (mic) micSenders(mix).forEach((sender) => sender.replaceTrack(mic).catch(() => {}));
    try { sb.micSrc.disconnect(); } catch (err) {}
    try { mix.stop(); } catch (err) {}
    sb.mixTrack = null; sb.micTrack = null; sb.micSrc = null; sb.dest = null;
  }

  function soundPlaying() {
    return !!sb.src || sb.loading;
  }

  function updateSoundUI() {
    if (!els.soundboard) return;
    const on = soundPlaying();
    els.soundboard.classList.toggle('is-on', on);
    els.soundboard.setAttribute('aria-pressed', String(on));
    if (els.soundLabel) els.soundLabel.textContent = on ? 'Sesi durdur' : 'Sesi çal';
  }

  async function playSound() {
    if (!state.admin || !state.joined || state.micSwitching || soundPlaying()) return;
    sb.loading = true;
    updateSoundUI();
    let buffer;
    try {
      buffer = await loadSoundBuffer();
    } catch (err) {
      sb.loading = false;
      updateSoundUI();
      showWarning('Ses çalınamadı: ' + (err.message || 'dosya okunamadı'));
      return;
    }
    if (!sb.loading) return;          // yüklenirken durduruldu
    sb.loading = false;
    if (!state.admin || !state.joined || !ensureMix()) { updateSoundUI(); return; }

    const ctx = soundContext();
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = 0.8;
    src.connect(gain);
    gain.connect(sb.dest);          // herkese
    gain.connect(ctx.destination);  // kendine
    src.onended = () => { if (sb.src === src) finishSound(); };
    sb.src = src;
    sb.gain = gain;
    src.start();
    updateSoundUI();
  }

  function finishSound() {
    const src = sb.src;
    const gain = sb.gain;
    sb.src = null;
    sb.gain = null;
    if (src) { try { src.onended = null; src.stop(); } catch (err) {} try { src.disconnect(); } catch (err) {} }
    if (gain) { try { gain.disconnect(); } catch (err) {} }
    teardownMix();
    updateSoundUI();
  }

  function stopSounds() {
    sb.loading = false;
    finishSound();
  }

  function toggleSound() {
    if (soundPlaying()) stopSounds();
    else playSound();
  }

  /* ---------- Windows'un diğer sesleri kısması (sadece masaüstü uygulaması) ---------- */

  async function refreshDucking() {
    const app = window.ctApp;
    if (!els.duck || !app || typeof app.ducking !== 'function') return;
    let info = null;
    try { info = await app.ducking('get'); } catch (err) {}
    if (!info || !info.supported) { els.duck.hidden = true; return; }
    const off = info.value === 3;
    els.duck.hidden = off && !state.duckJustFixed;
    els.duck.classList.toggle('is-fixed', off);
    if (els.duckText) {
      els.duckText.textContent = off
        ? 'Düzeltildi: Windows artık oyun sesini kısmayacak. Hâlâ kısılıyorsa bilgisayarı bir kez yeniden başlat.'
        : 'Windows, sesli sohbet sırasında oyunun ve diğer programların sesini kısıyor (' + duckingLabel(info.value) + ').';
    }
    if (els.duckFix) els.duckFix.hidden = off;
    if (els.duckUndo) els.duckUndo.hidden = !off;
  }

  function duckingLabel(v) {
    if (v === 0) return 'tamamen susturuyor';
    if (v === 2) return '%50 kısıyor';
    return '%80 kısıyor';
  }

  async function duckingAction(action) {
    const app = window.ctApp;
    if (!app || typeof app.ducking !== 'function') return;
    try {
      const res = await app.ducking(action);
      if (res && res.error) showWarning('Windows ses ayarı değiştirilemedi: ' + res.error);
    } catch (err) {}
    state.duckJustFixed = action === 'fix';
    if (action === 'undo') state.duckJustFixed = false;
    refreshDucking();
  }

  function toggleMute() {
    if (!state.localStream) return;

    state.muted = !state.muted;

    state.localStream.getAudioTracks().forEach((track) => {
      track.enabled = !state.muted;
    });

    if (els.mute) {
      els.mute.classList.toggle('is-muted', state.muted);
      els.mute.setAttribute('aria-pressed', String(state.muted));
    }

    if (els.muteLabel) {
      els.muteLabel.textContent = state.muted ? 'Mikrofonu aç' : 'Mikrofonu kapat';
    }

    sendSignal('mute', { muted: state.muted });
    renderParticipants();
  }

  function leaveRoom() {
    if (!state.joined && !state.localStream && !state.links.length && !state.bc) return;

    stopSounds();
    state.admin = false;
    if (els.soundboard) els.soundboard.hidden = true;
    sendSignal('bye', {});
    releaseScreen();
    updateShareUI();
    state.brokerAttempt++;

    stopPresence();
    stopClock();
    stopStale();
    stopStats();
    stopMeter();
    clearReconnect();

    // "bye" şifrelenip gönderilene kadar eski bağlantıları kısa bir süre açık tut.
    const oldLinks = state.links;
    const oldBc = state.bc;
    state.links = [];
    state.bc = null;
    state.sec = null;
    oldLinks.forEach((link) => { clearTimeout(link.timer); link.dead = true; });
    const closeOld = () => {
      if (oldBc) { try { oldBc.close(); } catch (err) {} }
      oldLinks.forEach((link) => {
        if (link.client) { const c = link.client; link.client = null; try { c.close(); } catch (err) {} }
      });
    };
    Promise.race([state.txChain, new Promise((resolve) => setTimeout(resolve, 800))]).then(closeOld, closeOld);

    Array.from(state.peers.keys()).forEach(closePeer);
    state.peers.clear();

    if (state.localStream) {
      state.localStream.getTracks().forEach((track) => track.stop());
      state.localStream = null;
    }

    state.joined = false;
    state.room = '';
    state.joinedAt = 0;
    state.brokerOk = false;
    state.muted = false;
    state.level = 0;
    state.seen.clear();

    if (els.stage) els.stage.innerHTML = '';
    syncLayout();
    document.body.classList.remove('ct-room-open');
    if (els.roomPanel) els.roomPanel.hidden = true;
    if (els.setup) els.setup.hidden = false;
    if (els.participants) els.participants.innerHTML = '';
    if (els.people) els.people.textContent = '1 kişi';
    if (els.code) els.code.textContent = '------';
    if (els.audioHolder) els.audioHolder.innerHTML = '';
    if (els.audioUnlock) els.audioUnlock.hidden = true;
    if (els.roomWarning) {
      els.roomWarning.hidden = true;
      els.roomWarning.textContent = '';
    }

    if (els.mute) {
      els.mute.classList.remove('is-muted');
      els.mute.setAttribute('aria-pressed', 'false');
    }
    if (els.muteLabel) els.muteLabel.textContent = 'Mikrofonu kapat';

    setNet('Hazır');
    setStatus('');
    showWarning('');
    updateURL();

    if (els.name) els.name.focus();
  }

  function restoreFromURL() {
    try {
      const url = new URL(window.location.href);
      const room = sanitizeRoom(url.searchParams.get('oda'));
      if (room && els.room) els.room.value = room;
    } catch (err) {}
  }


  /* ---------- sohbet, emoji, GIF ---------- */

  function safeGifUrl(value) {
    try {
      const url = new URL(String(value));
      if (url.protocol !== 'https:' || !GIF_HOSTS.test(url.hostname)) return null;
      if (!/\.(gif|webp|png|jpe?g|mp4)$/i.test(url.pathname) && !/giphy\.com|tenor\.com/i.test(url.hostname)) return null;
      return url.toString();
    } catch (err) {
      return null;
    }
  }

  function addSystemMsg(text) {
    if (!els.chatList) return;
    const row = document.createElement('div');
    row.className = 'ct-sys';
    row.textContent = text;
    els.chatList.appendChild(row);
    trimChat();
  }

  function trimChat() {
    while (els.chatList.children.length > 300) els.chatList.removeChild(els.chatList.firstChild);
    els.chatList.scrollTop = els.chatList.scrollHeight;
  }

  function addChatMsg(msg) {
    if (!els.chatList) return;
    const row = document.createElement('div');
    row.className = 'ct-msg' + (msg.mine ? ' mine' : '');

    const head = document.createElement('div');
    head.className = 'ct-msg-head';
    const who = document.createElement('strong');
    who.textContent = msg.mine ? 'Sen' : msg.name;
    const time = document.createElement('span');
    const now = new Date();
    time.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    head.appendChild(who);
    head.appendChild(time);

    const body = document.createElement('div');
    body.className = 'ct-msg-body';

    if (msg.gif) {
      body.classList.add('gif');
      const img = document.createElement('img');
      img.src = msg.gif;
      img.alt = 'GIF';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      body.appendChild(img);
    } else {
      body.textContent = msg.text;
      if (/^(\p{Extended_Pictographic}️?\s*){1,3}$/u.test(msg.text)) body.classList.add('big');
    }

    row.appendChild(head);
    row.appendChild(body);
    els.chatList.appendChild(row);
    trimChat();
  }

  function broadcastChat(payload) {
    const json = JSON.stringify(payload);
    state.peers.forEach((peer) => {
      if (peer.dc && peer.dc.readyState === 'open') {
        try { peer.dc.send(json); } catch (err) {}
      }
    });
  }

  function handleChatData(peer, raw) {
    if (typeof raw !== 'string' || raw.length > 4000) return;
    let data;
    try { data = JSON.parse(raw); } catch (err) { return; }
    if (!data || typeof data !== 'object') return;

    if (data.t === 'msg' && typeof data.text === 'string') {
      const text = data.text.slice(0, 500);
      if (text.trim()) addChatMsg({ name: peer.name, text: text });
    } else if (data.t === 'gif') {
      const url = safeGifUrl(data.url);
      if (url) addChatMsg({ name: peer.name, gif: url });
    }
  }

  function sendChatText(text) {
    const clean = String(text || '').trim().slice(0, 500);
    if (!clean) return;

    const gifUrl = safeGifUrl(clean);
    if (gifUrl && !/\s/.test(clean) && /\.(gif|webp)(\?|$)|giphy\.com|tenor\.com/i.test(clean)) {
      sendChatGif(gifUrl);
      return;
    }

    addChatMsg({ mine: true, text: clean });
    broadcastChat({ t: 'msg', text: clean });
  }

  function sendChatGif(url) {
    const safe = safeGifUrl(url);
    if (!safe) return;
    addChatMsg({ mine: true, gif: safe });
    broadcastChat({ t: 'gif', url: safe });
  }

  function closePicker() {
    if (els.picker) els.picker.hidden = true;
    if (els.emojiPanel) els.emojiPanel.hidden = true;
    if (els.gifPanel) els.gifPanel.hidden = true;
    if (els.emojiBtn) els.emojiBtn.setAttribute('aria-expanded', 'false');
    if (els.gifBtn) els.gifBtn.setAttribute('aria-expanded', 'false');
  }

  function openPicker(which) {
    const emoji = which === 'emoji';
    const alreadyOpen = !els.picker.hidden && (emoji ? !els.emojiPanel.hidden : !els.gifPanel.hidden);
    closePicker();
    if (alreadyOpen) return;

    els.picker.hidden = false;
    els.emojiPanel.hidden = !emoji;
    els.gifPanel.hidden = emoji;
    (emoji ? els.emojiBtn : els.gifBtn).setAttribute('aria-expanded', 'true');

    if (!emoji) {
      refreshGifPanel();
      if (!els.gifKey.hidden) els.gifKeyInput.focus(); else els.gifQ.focus();
    }
  }

  function buildEmojiPanel() {
    els.emojiPanel.innerHTML = '';
    EMOJIS.forEach((emoji) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = emoji;
      button.setAttribute('aria-label', emoji);
      button.addEventListener('click', () => {
        const input = els.chatInput;
        const start = input.selectionStart == null ? input.value.length : input.selectionStart;
        const end = input.selectionEnd == null ? start : input.selectionEnd;
        input.value = input.value.slice(0, start) + emoji + input.value.slice(end);
        const pos = start + emoji.length;
        input.focus();
        try { input.setSelectionRange(pos, pos); } catch (err) {}
      });
      els.emojiPanel.appendChild(button);
    });
  }

  let gifTimer = null;
  let gifSeq = 0;

  function refreshGifPanel() {
    const key = storageGet('countertalk:giphy');
    els.gifKey.hidden = !!key;
    els.gifSearch.hidden = !key;
    els.gifGrid.hidden = !key;
    if (key) searchGifs(els.gifQ.value.trim());
  }

  async function searchGifs(query) {
    const key = storageGet('countertalk:giphy');
    if (!key) return;
    const seq = ++gifSeq;
    els.gifGrid.innerHTML = '<p class="ct-gif-note">Yükleniyor…</p>';

    const endpoint = query
      ? 'https://api.giphy.com/v1/gifs/search?q=' + encodeURIComponent(query) + '&'
      : 'https://api.giphy.com/v1/gifs/trending?';
    const url = endpoint + 'api_key=' + encodeURIComponent(key) + '&limit=24&rating=pg-13';

    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const json = await response.json();
      if (seq !== gifSeq) return;

      els.gifGrid.innerHTML = '';
      const items = (json && json.data) || [];
      if (!items.length) {
        els.gifGrid.innerHTML = '<p class="ct-gif-note">Sonuç yok.</p>';
        return;
      }
      items.forEach((item) => {
        const images = item.images || {};
        const small = images.fixed_width_small || images.fixed_width || images.fixed_height_small;
        const full = images.fixed_height || images.fixed_width || images.original;
        if (!small || !full || !safeGifUrl(full.url)) return;

        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', item.title || 'GIF');
        const img = document.createElement('img');
        img.src = small.url;
        img.alt = item.title || 'GIF';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        button.appendChild(img);
        button.addEventListener('click', () => {
          sendChatGif(full.url);
          closePicker();
        });
        els.gifGrid.appendChild(button);
      });
    } catch (err) {
      if (seq !== gifSeq) return;
      els.gifGrid.innerHTML = '<p class="ct-gif-note">GIF\'ler alınamadı. Anahtarı kontrol et ya da GIF linkini sohbete yapıştır.</p>';
    }
  }

  function bindChat() {
    buildEmojiPanel();

    els.chatForm.addEventListener('submit', (event) => {
      event.preventDefault();
      sendChatText(els.chatInput.value);
      els.chatInput.value = '';
      closePicker();
    });

    els.emojiBtn.addEventListener('click', () => openPicker('emoji'));
    els.gifBtn.addEventListener('click', () => openPicker('gif'));

    els.chatInput.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closePicker();
    });

    els.gifQ.addEventListener('input', () => {
      clearTimeout(gifTimer);
      gifTimer = setTimeout(() => searchGifs(els.gifQ.value.trim()), 400);
    });

    els.gifKeySave.addEventListener('click', () => {
      const key = els.gifKeyInput.value.trim();
      if (!key) return;
      storageSet('countertalk:giphy', key);
      els.gifKeyInput.value = '';
      refreshGifPanel();
    });
  }

  function bindEvents() {
    if (els.form) {
      els.form.addEventListener('submit', (event) => {
        event.preventDefault();
        joinRoom(els.room ? els.room.value : '');
      });
    }

    if (els.newRoom) {
      els.newRoom.addEventListener('click', () => {
        const code = randRoom();

        if (els.room) els.room.value = code;

        if (els.name && els.name.value.trim()) {
          joinRoom(code);
        } else {
          showWarning('Önce görünen adını yaz.');
          if (els.name) els.name.focus();
        }
      });
    }

    if (els.room) {
      els.room.addEventListener('input', () => {
        els.room.value = els.room.value
          .toUpperCase()
          .replace(/[^A-Z0-9-]/g, '')
          .slice(0, 16);
      });
    }

    if (els.copyCode) {
      els.copyCode.addEventListener('click', () => {
        if (state.room) copyText(state.room, els.copyCode);
      });
    }

    if (els.copyLink) {
      els.copyLink.addEventListener('click', () => {
        if (state.room) copyText(inviteLink(), els.copyLink);
      });
    }

    bindChat();
    if (els.participants) {
      els.participants.addEventListener('click', (event) => {
        const button = event.target.closest('[data-act]');
        if (!button) return;
        setWatching(button.getAttribute('data-peer'), button.getAttribute('data-act') === 'watch');
      });
    }
    if (els.mute) els.mute.addEventListener('click', toggleMute);
    if (els.share) els.share.addEventListener('click', () => { if (state.screen) stopShare(); else startShare(); });
    if (els.headset) {
      els.headset.checked = headsetMode();
      els.headset.addEventListener('change', () => setHeadsetMode(els.headset.checked));
    }
    if (els.soundboard) els.soundboard.addEventListener('click', () => toggleSound());
    if (els.duckFix) els.duckFix.addEventListener('click', () => duckingAction('fix'));
    if (els.duckUndo) els.duckUndo.addEventListener('click', () => duckingAction('undo'));
    if (els.duckOpen) els.duckOpen.addEventListener('click', () => duckingAction('open'));
    if (els.leave) els.leave.addEventListener('click', leaveRoom);
    if (els.unlockAudio) els.unlockAudio.addEventListener('click', unlockAudio);

    window.addEventListener('beforeunload', () => {
      if (state.joined) sendSignal('bye', {});
    });
  }

  /* ---------- köprü API'si: window.CounterTalk (KONTRAT §4) ---------- */
  // Widget ve masaüstü uygulaması çekirdeğe sadece bu küçük arayüzden erişir.
  // Tarayıcıda da vardır; kimse abone olmazsa hiçbir şeyi değiştirmez.

  const bridge = {
    subscribers: new Set(),
    lastJson: '',
    timer: null
  };

  const level2 = (value) => Math.round(Math.max(0, Math.min(1, Number(value) || 0)) * 100) / 100;

  function connOf(peer) {
    if (peer.gaveUp || peer.state === 'failed') return 'failed';
    if (peer.state === 'connected') return 'connected';
    if (peer.state === 'disconnected') return 'reconnecting';
    return 'connecting';
  }

  // Karşı tarafın konuşma seviyesi. Önce RTP kaynağının seviyesine bakılır (en ucuzu); bazı
  // tarayıcılarda bu hep 0 döndüğü için mikrofon alıcısının istatistiği (inbound-rtp audioLevel)
  // de okunur. Ölçüm eş başına aynı anda tek istekle sınırlı, bekletmeden (async) yapılır.
  function micReceiver(peer) {
    try {
      const micTracks = peer.stream ? peer.stream.getAudioTracks() : [];
      if (!peer.pc || !micTracks.length) return null;
      return peer.pc.getReceivers().find((receiver) => receiver.track && micTracks.indexOf(receiver.track) >= 0) || null;
    } catch (err) {
      return null;
    }
  }

  function samplePeerLevels() {
    state.peers.forEach((peer) => {
      const receiver = micReceiver(peer);
      let level = 0;
      if (receiver) {
        try {
          (receiver.getSynchronizationSources ? receiver.getSynchronizationSources() : []).forEach((source) => {
            if (typeof source.audioLevel === 'number') level = Math.max(level, source.audioLevel);
          });
        } catch (err) {}
        if (!peer.levelBusy && receiver.getStats) {
          peer.levelBusy = true;
          receiver.getStats().then((stats) => {
            stats.forEach((report) => {
              if (report.type === 'inbound-rtp' && report.kind === 'audio' && typeof report.audioLevel === 'number') {
                peer.statsLevel = report.audioLevel;
              }
            });
          }).catch(() => {}).then(() => { peer.levelBusy = false; });
        }
        level = Math.max(level, peer.statsLevel || 0);
      }
      // Ölçek yerel mikrofon göstergesiyle aynı; hızlı yüksel, yavaş düş (halka titremesin).
      const scaled = Math.min(1, level * 4.5);
      peer.speaking = Math.max(scaled, (peer.speaking || 0) * 0.7);
    });
  }

  function buildState() {
    const peers = [];
    state.peers.forEach((peer) => {
      peers.push({
        id: peer.id,
        name: peer.name,
        hue: nameHue(peer.name),
        muted: !!peer.muted,
        speaking: peer.muted ? 0 : level2(peer.speaking),
        conn: connOf(peer),
        route: peer.route || '',
        rtt: typeof peer.rtt === 'number' ? peer.rtt : null,
        sharing: !!peer.screenStreamId,
        viewing: !!peer.viewing
      });
    });
    return {
      v: 1,
      joined: !!state.joined,
      room: state.room || '',
      net: !state.joined ? 'idle' : (state.brokerOk ? 'ok' : 'warn'),
      me: {
        id: state.me.id,
        name: state.me.name || '',
        hue: nameHue(state.me.name),
        muted: !!state.muted,
        speaking: state.muted ? 0 : level2(state.level),
        sharing: !!state.screen,
        admin: !!state.admin,
        soundPlaying: !!state.admin && soundPlaying()
      },
      peers: peers
    };
  }

  // Saniyede en fazla 10 kez; durum değişmediyse kimseye bir şey gönderilmez.
  function bridgeTick() {
    if (!bridge.subscribers.size) return;
    if (state.joined) samplePeerLevels();
    const snapshot = buildState();
    const json = JSON.stringify(snapshot);
    if (json === bridge.lastJson) return;
    bridge.lastJson = json;
    bridge.subscribers.forEach((fn) => {
      try { fn(JSON.parse(json)); } catch (err) { try { console.warn('[CounterTalk] abone hatası:', err); } catch (e) {} }
    });
  }

  function startBridgeTimer() {
    if (!bridge.timer) bridge.timer = setInterval(bridgeTick, 100);
  }

  const CounterTalk = {
    version: 1,
    getState: () => buildState(),
    subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      bridge.subscribers.add(fn);
      startBridgeTimer();
      try { fn(buildState()); } catch (err) {}
      return () => {
        bridge.subscribers.delete(fn);
        if (!bridge.subscribers.size && bridge.timer) {
          clearInterval(bridge.timer);
          bridge.timer = null;
          bridge.lastJson = '';
        }
      };
    },
    toggleMute() { if (state.joined) toggleMute(); },
    setMuted(value) { if (state.joined && state.muted !== !!value) toggleMute(); },
    startShare() { return startShare(); },
    stopShare() { stopShare(); },
    watch(peerId, on) {
      const peer = state.peers.get(peerId);
      if (peer && peer.screenStreamId) setWatching(peerId, !!on);
    },
    openViewer(peerId) { openViewer(peerId); },
    toggleSound() { toggleSound(); },
    closeViewer(peerId) { closeViewer(peerId); },
    leave() { leaveRoom(); }
  };

  try {
    Object.defineProperty(window, 'CounterTalk', { value: Object.freeze(CounterTalk), configurable: false, writable: false });
  } catch (err) {
    window.CounterTalk = CounterTalk;
  }

  // Masaüstü uygulamasında: durumu widget'a yayınla, widget'tan gelen komutları uygula.
  function connectDesktopApp() {
    const app = window.ctApp;
    if (!app || !app.isApp) return;
    CounterTalk.subscribe((snapshot) => app.publishState(snapshot));
    app.onCommand((cmd) => {
      if (!cmd || typeof cmd.type !== 'string') return;
      switch (cmd.type) {
        case 'toggleMute': CounterTalk.toggleMute(); break;
        case 'startShare': CounterTalk.startShare(); break;
        case 'stopShare': CounterTalk.stopShare(); break;
        case 'openViewer': CounterTalk.openViewer(cmd.peerId); break;
        case 'closeViewer': CounterTalk.closeViewer(cmd.peerId); break;
        case 'toggleSound': CounterTalk.toggleSound(); break;
        default: break;
      }
    });
  }

  function boot() {
    injectStyle();
    buildUI();
    bindEvents();
    restoreFromURL();

    const savedName = storageGet('countertalk:name');
    if (savedName && els.name) els.name.value = savedName.slice(0, 18);

    setNet('Hazır');
    connectDesktopApp();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
