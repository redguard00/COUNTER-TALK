# G04 — Açılış sahnesi · **Haiku 4.5 (veya başka ajan)**

**Önce:** yok (tarayıcıda geliştirilebilir).

## Amaç
Uygulama açılırken 640×360 siyah bir pencerede büyük, içi boş harflerle **COUNTER TALK** yazısı; üstünden
sıvı cam efekti geçer. Altında küçük yazı: **redguard katkılarıyla**.

## Dokunabileceğin dosyalar
- `web/splash.html`, `web/splash.js` (oluştur). **Başka dosyaya dokunma.**

## Kaynak
`docs/kaynak/fluid-type-kaynak.txt` içinde React + TypeScript ile yazılmış `FluidType` bileşeni var.
Bizim projede **React, TypeScript, Tailwind, npm paketi yok**. Görevin bunu **düz JavaScript'e** çevirmek:

- Shader metinlerini (`VERT`, `COPY`, `BLUR`, `PAINT`, `DISPLAY`) **aynen** kopyala, değiştirme.
- `useEffect` içindeki her şey → `splash.js` içinde bir `initFluidType(hostElement, options)` fonksiyonu.
  `useRef` → doğrudan DOM elemanları. `settings.current` → sabit bir `options` nesnesi.
- TypeScript tiplerini sil (`: number`, `as …`, `!`, `type …`).
- `demo.tsx` dosyasındaki **ReactHive yazısı, logo (`mark`) ve Host Grotesk fontu kullanılmayacak.**
  `mark` seçeneğini tamamen kaldırabilirsin.

## Ayarlar
```js
initFluidType(document.getElementById('fx'), {
  lines: ['COUNTER', 'TALK'],
  colors: ['#0a45ff', '#22d3ee', '#e8321f', '#ff8a1f'],
  spill: 0.16, linger: 1, swirl: 1, aberration: 50,
  outline: 'rgba(255,255,255,0.22)'
});
```
- Yazı tipi: kapsayıcıya `font-family: 'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif; font-weight: 800; letter-spacing: -0.04em;`
  (Windows'ta hazır gelen font; dış ağdan font yükleme yok).
- Altta ortada, `bottom: 22px`: `redguard katkılarıyla` — 13 px, `rgba(255,255,255,.55)`, 600 ağırlık;
  sahne açıldıktan 0,4 sn sonra 0,9 sn'de aşağıdan yukarı belirsin (kaynaktaki `rh-rise` animasyonu gibi).
- `<html>` ve `<body>` siyah, kaydırma çubuğu yok, metin seçilemez (`user-select: none`), imleç varsayılan.

## Dikkat
- Açılış efekti (`intro`) sayfa açılınca kendiliğinden oynasın; fare gezdirince de çalışsın.
- WebGL2 yoksa ya da `prefers-reduced-motion: reduce` ise: aynı yazıyı **CSS ile** sabit, ince beyaz çizgili
  (`-webkit-text-stroke: 1.5px rgba(255,255,255,.35); color: transparent`) göster. Hata fırlatma.
- `IntersectionObserver` küçük pencerede de çalışsın (eşik 0.25 sorun çıkarırsa 0 yap).
- Temizlik kodu (`return () => {…}`) gerekmez ama sayfa kapanırken `cancelAnimationFrame` yeterli.

## Kabul kriterleri
1. `web/splash.html` tarayıcıda 640×360 pencere boyutunda açılınca efekt kendiliğinden oynuyor, iki satır yazı tam sığıyor.
2. Fare hareketi iz bırakıyor.
3. "redguard katkılarıyla" yazısı görünüyor.
4. Chrome'da `chrome://flags` ile WebGL kapatınca yedek görünüm çıkıyor; konsolda hata yok.
5. Dosyada React/TypeScript kalıntısı yok; dış bağlantı (CDN, font) yok.
