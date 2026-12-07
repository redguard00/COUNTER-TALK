# G05 — İzleme penceresi arayüzü · **Haiku 4.5 (veya başka ajan)**

**Önce:** yok (tarayıcıda geliştirilebilir). **Sonra:** G06 (Claude görüntüyü bağlar).

## Amaç
Biri ekran paylaşınca, widget'tan avatarına tıklayan kişi o ekranı **ayrı, büyütülüp küçültülebilen** bir
pencerede izler. İkinci monitörü olmayanlar pencereyi küçültüp oyunun köşesine koyabilir.

## Dokunabileceğin dosyalar
- `web/viewer.html`, `web/viewer.css`, `web/viewer.js` (oluştur). **Başka dosyaya dokunma.**

## Okuman gerekenler
- `docs/KONTRAT.md` §6c, `web/style.css` (renk değişkenleri), `web/tema.js`

## Görünüm
- Pencerenin tamamı video (`object-fit: contain`, arka plan `var(--ct-video)`), köşeler 14 px yuvarlak, çerçevesiz.
- Üstte ince araç çubuğu (36 px), **sadece fare pencerenin üstündeyken** görünür (1,5 sn hareketsizlikte kaybolur):
  - solda: avatar rengi nokta + `"Burak ekranını paylaşıyor"`
  - sağda düğmeler: sesi aç/kapat · her zaman üstte (iğne ikonu, açıkken dolu) · tam ekran · kapat
  - araç çubuğu boş alanı sürükleme alanı (`-webkit-app-region: drag`), düğmeler `no-drag`.
- Sağ alt köşede küçük yeniden boyutlandırma ipucu (çerçevesiz pencere olduğu için).
- Görüntü yokken: ortada "Görüntü bekleniyor…" ve küçük dönen gösterge.
- Paylaşım bitince (`ctViewerDetach`): "Burak paylaşımı durdurdu" yazısı; 3 sn sonra pencere kendini kapatır.

## KONTRAT'taki zorunlu parçalar
```js
// viewer.js
window.ctViewerAttach = function ({ stream, name }) { /* video.srcObject = stream; başlığı yaz */ };
window.ctViewerDetach = function (reason) { /* mesaj göster, 3 sn sonra window.close() */ };
// "Her zaman üstte" düğmesi: window.ctViewerPin varsa onu çağır (main.js sağlar), yoksa düğmeyi gizle.
```
- `<video id="ct-viewer-video" autoplay playsinline muted>` — ses varsayılan **kapalı**; "Sesi aç" `muted=false` + `play()`.
- Tam ekran: `document.documentElement.requestFullscreen()`; Esc ile çıkış.
- Çift tıklama → tam ekran aç/kapat.

## Tarayıcıda deneme
`viewer.html?demo=1` ile açılınca `canvas.captureStream()` ile renk değiştiren sahte bir görüntü üret ve
`ctViewerAttach({ stream, name: 'Demo' })` çağır. 10 sn sonra `ctViewerDetach()` çağır.

## Kabul kriterleri
1. `viewer.html?demo=1` sahte görüntüyü gösteriyor; araç çubuğu fareyle beliriyor, hareketsizlikte kayboluyor.
2. Ses, tam ekran, kapat düğmeleri çalışıyor; `ctViewerPin` yokken iğne düğmesi gizli.
3. 320×180'e kadar küçültünce de düzgün; araç çubuğu dar pencerede sadece ikonları gösteriyor.
4. 4 palet × açık/koyu temada okunaklı. Konsolda hata yok.
