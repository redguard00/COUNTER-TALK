# G06 — İzleme penceresine görüntüyü bağlama · **Claude**

**Önce:** G02, G05.

## Yapılacaklar
- `CounterTalk.openViewer(peerId)`: gerekirse `watch(peerId, true)`; `window.open('viewer.html?peer=…')` ile pencere aç;
  yüklenince `child.ctViewerAttach({ stream, name })` — aynı adresten açılan pencereye `MediaStream` doğrudan verilir.
  (Önce küçük bir deneme ile Electron'da çalıştığını doğrula; olmazsa yedek plan: ana pencerenin kendisini "izleme modu"na almak.)
- Paylaşım bitince/kişi ayrılınca `ctViewerDetach`; pencere kapanınca `viewing=false` ve gerekirse `watch(false)`.
- `main.js` `setWindowOpenHandler`: çerçevesiz, yeniden boyutlanabilir, en az 320×180, `ctViewerPin` için küçük preload.
- Ana penceredeki izleme döşemesi ile izleme penceresi aynı anda açık olabilir.

## Kabul kriterleri
- Widget'tan avatara tıklayınca izleme penceresi açılıyor, görüntü geliyor, büyütülüp küçültülüyor, her zaman üstte yapılabiliyor.
- Paylaşan durdurunca pencere mesaj gösterip kapanıyor.
