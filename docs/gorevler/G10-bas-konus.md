# G10 — Bas-konuş (oyun açıkken çalışan) · **Claude** · v0.2.0

**Önce:** v0.1.0 yayında.

## Neden ayrı?
Electron'un `globalShortcut`'u sadece "tuşa basıldı"yı yakalar, "bırakıldı"yı yakalamaz. Bas-konuş için
tuşun basılı tutulduğunu bilmek gerekir; bu da yerel bir klavye/fare kancası (ör. `uiohook-napi`) ister.
Yerel modül derleme, antivirüs uyumu ve oyunların kanca algısı gibi riskler var; o yüzden ilk sürümden sonra.

## Yapılacaklar
- Ayar: Ses modu = "Ses algılama (varsayılan)" / "Bas-konuş"; tuş seçimi (klavye tuşu veya fare yan tuşu, ör. Mouse4).
- Basılıyken mikrofon açık, bırakınca 150 ms gecikmeyle kapalı; widget'ta ve tepside durum.
- Yerel modül paketleme ayarı (G08'e ek), GitHub Actions'ta derlemenin geçtiğinin doğrulanması.

## Kabul kriterleri
- CS2 tam ekran pencereli açıkken bas-konuş çalışıyor; tuş bırakılınca karşı taraf sesi kesik duyuyor.
- Kancayla ilgili hata olursa uygulama çökmüyor, "ses algılama" moduna dönüyor.
