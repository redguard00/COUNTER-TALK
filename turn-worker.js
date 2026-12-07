// Counter Talk — TURN şifre üretici (Cloudflare Worker)
//
// Ne işe yarar? Cloudflare TURN'ün asıl anahtarı gizli kalmalı; tarayıcıya yazılamaz.
// Bu küçük Worker anahtarı Cloudflare'de saklar ve her istekte 24 saatlik geçici
// TURN şifresi üretip siteye verir. Cloudflare'de aylık 1.000 GB ücretsiz.
//
// Kurulum (dagit.html'de resimsiz adım adım anlatım var):
//   1) dash.cloudflare.com -> Realtime -> TURN Server -> Create: "Turn Token ID" ve "API Token" verir.
//   2) Workers & Pages -> Create -> Worker -> "Hello World" -> Deploy -> Edit code: bu dosyanın tamamını yapıştır -> Deploy.
//   3) Worker -> Settings -> Variables and Secrets:
//        TURN_KEY_ID        = Turn Token ID          (Text)
//        TURN_KEY_API_TOKEN = API Token              (Secret)
//        ALLOWED_ORIGINS    = https://senin-siten.netlify.app,http://localhost:8000   (Text, virgülle ayır)
//   4) Worker adresini (https://....workers.dev) modul_sesli_sohbet.js içindeki TURN_API alanına yaz.

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const originOk = allowed.length === 0 || allowed.includes(origin);

    const cors = {
      'Access-Control-Allow-Origin': originOk && origin ? origin : 'null',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!originOk) return new Response('Bu site için izin yok', { status: 403, headers: cors });
    if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) {
      return new Response('TURN_KEY_ID / TURN_KEY_API_TOKEN ayarlanmamış', { status: 500, headers: cors });
    }

    const upstream = await fetch(
      'https://rtc.live.cloudflare.com/v1/turn/keys/' + env.TURN_KEY_ID + '/credentials/generate-ice-servers',
      {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + env.TURN_KEY_API_TOKEN,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ttl: 86400 })
      }
    );

    if (!upstream.ok) {
      return new Response('Cloudflare TURN hatası: ' + upstream.status, { status: 502, headers: cors });
    }

    const data = await upstream.json();
    return new Response(JSON.stringify(data), {
      headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors)
    });
  }
};
