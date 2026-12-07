# G02 — Çekirdek köprüsü · **Claude**

**Önce:** G01.

## Yapılacaklar (`web/modul_sesli_sohbet.js`)
- `window.CounterTalk` API'si ve State yapısı (KONTRAT §4). Değişiklikte en fazla saniyede 10 kez bildirim; değişmeyen durum gönderilmez.
- Karşı tarafların konuşma seviyesi: `RTCRtpReceiver.getSynchronizationSources()` → `audioLevel` (ucuz; saniyede ~8 kez).
- `window.ctApp` varsa: durumu `publishState` ile yayınla, `onCommand` ile gelen komutları uygula (KONTRAT §5c).
- `openViewer/closeViewer` için yer tutucu (asıl bağlantı G06).
- Tarayıcıda (ctApp yokken) hiçbir davranış değişmez; mevcut testler (iki sekme: bağlanma, ses, sohbet, ekran, kopma sonrası toparlanma) yine geçer.

## Kabul kriterleri
- Tarayıcı konsolunda `CounterTalk.subscribe(console.log)` odaya girince durumu basar; biri konuşunca `speaking` artar.
- Uygulamada widget'tan mikrofon aç/kapat ve "bu ekranı paylaş" çalışır.
