# G03 — Widget arayüzü · **Haiku 4.5 (veya başka ajan)**

**Önce:** G01 (sadece klasör yapısı için; Electron olmadan tarayıcıda geliştirilebilir).

## Amaç
CS:GO'da ekranın üstündeki takım şeridi gibi, oyunun üstünde duran **küçük, yarı saydam bir şerit**.
Oyunda yer kaplamadan kimin konuştuğunu gösterir ve en sık işlere tek tıkla erişim verir.

## Dokunabileceğin dosyalar
- `web/widget.html`, `web/widget.css`, `web/widget.js` (oluştur; G01'in geçici `widget.html`'ini tamamen değiştir)
- `web/widget-mock.js` (oluştur)
- **Başka hiçbir dosyaya dokunma.**

## Okuman gerekenler
- `docs/KONTRAT.md` §4 (State), §5b (`window.ctWidget`), §5c (komutlar), §6b (pencere ölçüleri)
- `web/style.css` (renk değişkenleri `--ct-*`; paletler `<html data-palette data-theme>` ile), `web/tema.js`

## Görünüm
Daraltılmış hâl (pencere 460×76; içerik kenarlardan 6 px içeride, köşeler 22 px yuvarlak):

```
┌──────────────────────────────────────────────────────────────┐
│ ⠿  (AY)(BU)(CE)(DE)(+2)            🎙  🖥  ⬜  ▾            │
└──────────────────────────────────────────────────────────────┘
  │   └ avatarlar                       │   │   │   └ genişlet/daralt
  └ sürükleme tutamağı                  │   │   └ ana pencereyi aç (showMain)
                                        │   └ bu ekranı paylaş / paylaşımı durdur
                                        └ mikrofon aç/kapat
```

- Arka plan: `var(--ct-glass)` + `backdrop-filter: blur(18px)` + `box-shadow: inset 0 0 0 1px var(--ct-rim), var(--ct-shadow)`.
  `html, body` arka planı **tamamen saydam** olmalı (pencere şeffaf).
- **Avatar** (40 px daire): içinde baş harfler; renk KONTRAT §4'teki `hue` formülü. İlk avatar "ben".
  - Konuşurken (`speaking > 0.08`): avatarın çevresinde `var(--ct-up)` renkli 2,5 px halka, seviyeye göre hafif parlama. Halka geçişi 120 ms.
  - Sessizde (`muted`): sağ altta küçük kırmızı (`--ct-down`) üstü çizili mikrofon rozeti.
  - Ekran paylaşıyorsa (`sharing`): sol üstte küçük monitör rozeti; **avatara tıklayınca** `openViewer` (izleniyorsa `closeViewer`). İzleniyorsa rozet dolu renk.
  - Bağlantı yoksa (`conn` "connecting"/"reconnecting"/"failed"): avatar %45 saydam.
  - Fare üstüne gelince küçük ipucu (title): `Burak — Bağlı • doğrudan • 42 ms`.
  - 5'ten fazla kişi varsa ilk 5 + `+N` dairesi.
- **Mikrofon düğmesi**: açıkken `--ct-mint` zemin, kapalıyken `--ct-down-soft` zemin + `--ct-down` ikon.
- **Ekran düğmesi**: `me.sharing` false → "bu ekranı paylaş" (`shareThisScreen`); true → yeşil çerçeve, tıklayınca `stopShare`.
- İkonlar satır içi SVG (Lucide tarzı, 2 px çizgi): mic, mic-off, monitor, maximize/app-window, chevron-down/up, grip.
- Odada değilken (`joined: false`): avatarlar yerine "Odaya girmedin" yazısı + ana pencereyi aç düğmesi.

Genişletilmiş hâl (460×196; `ctWidget.setExpanded(true)` çağır):
- Şeridin altında kişi listesi: her satırda avatar (28 px), isim, durum yazısı (`Bağlı • doğrudan • 42 ms`, `TURN`, `Sessizde`),
  ekran paylaşıyorsa "İzle" düğmesi. Oda kodu ve `net` durumu üstte küçük yazıyla.
- 4'ten fazla kişi varsa liste kendi içinde kaydırılır.

## Davranış
- `window.ctWidget` varsa onu kullan; **yoksa** `widget-mock.js` aynı arayüzde sahte bir `ctWidget` sağlar:
  4 kişi, rastgele konuşma seviyeleri (saniyede 10 güncelleme), birinin ekran paylaşması, komutlarda `console.log`.
  `widget.html` mock'u sadece `ctWidget` tanımsızsa yükler.
- Durum geldikçe DOM'u **yeniden kurma**; var olan avatarları güncelle (saniyede 10 güncellemede titreme olmasın).
- Tüm düğmelerde `-webkit-app-region: no-drag`; tutamakta ve boş alanda `drag`.
- Klavye: düğmeler `<button>`; `aria-label`'lar Türkçe ("Mikrofonu kapat", "Bu ekranı paylaş" …).
- `prefers-reduced-motion`'da parlama animasyonu yok.
- Yazı tipi: `Urbanist` varsa o, yoksa `system-ui`. Dış ağdan font yükleme (widget çevrimdışı da açılmalı).

## Kabul kriterleri
1. `web/widget.html` dosyasını `python -m http.server` ile açınca mock verilerle çalışıyor; konuşma halkaları canlı değişiyor.
2. 4 palet × açık/koyu temada okunaklı (tema.js ile değiştirip bak).
3. 460×76'ya sığıyor, taşma yok; genişletince 460×196 içinde kalıyor.
4. Düğmeler doğru komutları gönderiyor (konsolda gör).
5. Konsolda hata yok.
