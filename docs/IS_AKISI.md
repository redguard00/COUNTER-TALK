# Counter Talk Windows uygulaması — iş akışı

**Hedef:** GitHub'dan indirilip normal program gibi kurulan bir Windows uygulaması. İçinde:
açılış sahnesi, ana pencere (bugünkü arayüz), oyun üstünde duran küçük **widget**, birinin ekranını ayrı
ve büyütülüp küçültülebilen **izleme penceresi**, sistem tepsisi ve otomatik güncelleme.

**Kod ne kadar?** Toplam yaklaşık 1.500–2.000 satır yeni kod. Çok büyük değil. Zor ve hataya açık kısım
(~%35) Claude'da; geri kalanı tarifi net, başka ajanlara verilebilecek işler.

Teknik ayrıntılar ve tüm parçaların uyması gereken kurallar: **`docs/KONTRAT.md`**.

## Durum

| Görev | Durum |
|---|---|
| G01 Electron iskeleti | ✅ bitti (Claude). Geçici `web/widget.html` var; G03 bunu tamamen değiştirecek |
| G02 Çekirdek köprüsü | ✅ bitti (Claude) |
| G03 Widget | ✅ bitti (Haiku yazdı, Claude düzeltti: fonksiyon çağrılmıyordu, tıklama dinleyicileri katlanıyordu) |
| G04 Açılış sahnesi | ✅ bitti (Haiku yazdı, Claude düzeltti: shader metni bozuktu, yazı tipi yanlış yerden okunuyordu, otomatik geçiş görünmüyordu) |
| G05 İzleme penceresi arayüzü | ✅ bitti (Haiku yazdı, Claude düzeltti: bekleme ekranında araç çubuğu yoktu, sınıf adı çakışıyordu, ses simgesi ters çalışıyordu) |
| Ek işler | ✅ uygulama simgesi, çerçevesiz pencere, W (widget modu) düğmesi, kaydırma çubuğu düzeltmesi |
| Lisans | ✅ `LICENSE` (tüm hakları saklı) + `THIRD_PARTY_NOTICES.md` (ReactHive ve Code And Chill MIT bildirimleri) |
| G06 İzleme penceresi bağlantısı | ✅ bitti (Claude) |
| G07 Tepsi, ayarlar, kısayollar | ✅ bitti (Haiku yazdı, Claude düzeltip bağladı) |
| G08 Paketleme, GitHub yayını, güncelleme | ✅ bitti (Haiku; Claude güncelleme penceresini düzeltti) |
| Ses: cızırtı, oyun sesinin kısılması | ✅ bitti (Claude) |
| Yönetici sesi + yönetici kodu | ✅ bitti (Claude) |
| v0.1.0 yayını | ✅ yayında (GitHub Releases) |
| v0.1.1 güvenlik: şifreli sinyal, kişi sınırı, CSP | ✅ yayında |
| v0.1.2 beyaz ekran algılama, hata kaydı, grafik hızlandırma seçeneği | ✅ bitti (Claude) |
| G09 README | ⏳ ajana verilebilir |
| G10 | ⏳ v0.1.0'dan sonra (Claude) |

**Çalıştırma:** `npm install` → `npm start`. Geliştirme modunda F12 her pencerede geliştirici araçlarını açar.
Tarayıcıda denemek için: `npm run web` → `http://localhost:8000`.

---

## Kim ne yapar?

| Kim | Ne için | Neden |
|---|---|---|
| **Claude (bu sohbet, Pro)** | G01, G02, G06, G10, son kontrol ve birleştirme | Electron güvenliği, pencereler arası bağlantı, ekran yakalama, WebRTC: küçük hata büyük sorun çıkarır |
| **Haiku 4.5 (Bedrock, Cline içinde)** | G03, G04, G05, G07, G08 | Tarifi net ama uzun işler; ucuz ve kodda iyi |
| **Ücretsiz ajanlar / yerel Qwen 9B** | G09, küçük CSS ve metin düzeltmeleri | Basit, riski düşük |
| **Sen** | G00, arayüz değişiklikleri, test, yayın | Karar ve zevk senin |

İstersen Haiku'nun işlerini başka ücretli/ücretsiz bir ajana da verebilirsin; görev dosyaları ajandan bağımsız yazıldı.

---

## Sıra

```
Aşama 0  G00 Hazırlık (sen)
Aşama 1  G01 Electron iskeleti (Claude)  →  G02 Çekirdek köprüsü (Claude)
Aşama 2  (aynı anda, birbirinden bağımsız)
         G03 Widget ── G04 Açılış sahnesi ── G05 İzleme penceresi arayüzü ── G07 Tepsi+ayarlar ── G09 README
Aşama 3  G06 İzleme penceresi bağlantısı (Claude, G05'ten sonra)
         G08 Paketleme + GitHub yayını (G01'den sonra, ne zaman istersen)
Aşama 4  Birleştirme + test + v0.1.0 yayını (Claude + sen)
Aşama 5  G10 Bas-konuş tuşu, oyun açıkken çalışan (Claude) → v0.2.0
```

Aşama 2'deki işler birbirini beklemez: iki ajanı aynı anda çalıştırabilirsin. G03, G04 ve G05 Electron olmadan,
tarayıcıda denenebilecek şekilde tarif edildi.

---

## Görev listesi

| No | Görev | Kim | Dosya | Tahmini kod |
|---|---|---|---|---|
| G00 | Hazırlık: kurulumlar, GitHub deposu | Sen | `gorevler/G00-hazirlik.md` | — |
| G01 | Electron iskeleti: pencereler, `app://`, IPC, ekran yakalama | Claude | `gorevler/G01-iskelet.md` | ~350 |
| G02 | Çekirdeğe köprü API'si + karşı tarafın konuşma seviyesi | Claude | `gorevler/G02-kopru.md` | ~150 |
| G03 | Widget arayüzü | Haiku | `gorevler/G03-widget.md` | ~400 |
| G04 | Açılış sahnesi (sıvı cam efekti, React'sız) | Haiku | `gorevler/G04-acilis.md` | ~450 (çoğu hazır shader) |
| G05 | İzleme penceresi arayüzü | Haiku | `gorevler/G05-izleme-arayuz.md` | ~200 |
| G06 | İzleme penceresine görüntüyü bağlama | Claude | `gorevler/G06-izleme-baglanti.md` | ~120 |
| G07 | Sistem tepsisi, ayarlar, kısayol (mikrofon aç/kapat) | Haiku | `gorevler/G07-tepsi-ayarlar.md` | ~250 |
| G08 | Paketleme (.exe), ikon, GitHub Actions, otomatik güncelleme | Haiku | `gorevler/G08-paketleme.md` | ~150 |
| G09 | README ve arkadaşlar için kurulum rehberi | Ücretsiz ajan / Qwen | `gorevler/G09-readme.md` | metin |
| G10 | Bas-konuş tuşu (oyun açıkken) | Claude | `gorevler/G10-bas-konus.md` | ~150 |

---

## Bir görevi ajana nasıl verirsin?

1. Yeni bir dal aç: `git checkout -b g03-widget` (her görev kendi dalında; bozulursa ana kod etkilenmez).
2. Ajana (Cline vb.) **yeni bir sohbet** aç ve şunu yapıştır (görev numarasını değiştir):

   > Counter Talk projesinde çalışıyorsun. Önce `docs/KONTRAT.md` ve `docs/gorevler/G08-paketleme.md`
   > dosyalarını baştan sona oku. Sadece görev dosyasında "Dokunabileceğin dosyalar" altında yazan
   > dosyaları oluştur veya değiştir; başka hiçbir dosyaya dokunma. KONTRAT'a uymayan bir şey gerekirse
   > dur ve bana sor. Kabul kriterlerini gerçekten test et: sayfayı tarayıcıda aç (`npm run web` →
   > http://localhost:8000) ve düğmelere tıkla. Kodun içinde kelime arayan test betiği yazma. Görev
   > dosyasında listelenmeyen hiçbir dosya oluşturma; geçici dosya gerekirse bitince sil. Bitirince
   > kabul kriterlerini tek tek yaz ve her birini nasıl denediğini söyle.

3. Bitince: `git add -A && git commit -m "G03 widget"` ve `git push -u origin g03-widget`.
4. Bu sohbete gel ve şunu yaz: **"G03 bitti, dal: g03-widget"**. Claude kodu çekip inceler, gerekirse düzeltir
   ve ana dala birleştirir.

**Kural:** Ajan "bitti" dese bile, birleştirmeden önce Claude'a göster. Özellikle `electron/` klasörüne
dokunan işler (G07, G08) güvenlik ayarlarını yanlışlıkla gevşetebilir.

---

## Token tasarrufu

- Her görev için **yeni sohbet**. Eski sohbetin geçmişi her mesajda tekrar okunur ve kredi yer.
- Ajana sadece ilgili dosyaları okut: görev dosyası zaten hangilerine bakacağını söylüyor.
- `node_modules/`, `dist/`, `yedek/` klasörlerini `.clineignore` dosyasına yaz (G01 ekler).
- Küçük düzeltmeleri (renk, yazı, boşluk) yerel Qwen 9B ile yap; Haiku'yu yeni özellik için sakla.

---

## Yayın (G08 bittikten sonra)

1. `package.json` içindeki `version` değerini artır (ör. `0.1.0`).
2. `git tag v0.1.0 && git push --tags`
3. GitHub Actions Windows'ta derler ve **Releases** sayfasına `CounterTalk-Setup-0.1.0.exe` koyar.
4. Arkadaşların oradan indirip kurar. Sonraki sürümlerde uygulama kendini otomatik günceller.

İlk kurulumda Windows "Bilinmeyen yayıncı / Windows kişisel bilgisayarınızı korudu" uyarısı verir, çünkü
uygulama imzalı değil. **Ek bilgi → Yine de çalıştır** ile geçilir. README'de resimli anlatılacak (G09).

---

## Senin arayüz değişikliklerin

Görünümü değiştirmekte serbestsin: `web/style.css`, `web/index.html`, `modul_sesli_sohbet.js` içindeki
`STYLE` bölümü. Sadece `KONTRAT.md` bölüm 7'deki id'lere dokunma. Değişikliklerini ayrı bir dalda yap
(`git checkout -b arayuz`) ve bitince Claude'a göster.

---

## Kontrol listesi (v0.1.0)

- [ ] Uygulama açılınca açılış sahnesi, sonra ana pencere geliyor
- [ ] Odaya girip konuşulabiliyor; tarayıcıdan giren arkadaşla da aynı odada buluşuluyor
- [ ] Widget oyun (tam ekran pencereli) üstünde görünüyor, oyunu küçültmüyor
- [ ] Widget'tan: mikrofon aç/kapat, bu ekranı paylaş, birinin ekranına tıklayıp izleme penceresinde açma
- [ ] İzleme penceresi büyütülüp küçültülebiliyor, her zaman üstte yapılabiliyor
- [ ] Tepsi menüsü: widget göster/gizle, ana pencere, çıkış
- [ ] Cloudflare `ALLOWED_ORIGINS` içinde `app://countertalk` var; TURN çalışıyor
- [ ] GitHub Releases'ta `.exe` var; başka bir bilgisayarda kurulup çalışıyor
