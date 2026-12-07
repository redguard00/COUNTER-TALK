# G08 — Paketleme, GitHub yayını, otomatik güncelleme · **Haiku 4.5 (veya başka ajan)**

**Önce:** G01.

## Amaç
`git tag v0.1.0 && git push --tags` yapınca GitHub kendi Windows makinesinde uygulamayı derlesin ve
**Releases** sayfasına `CounterTalk-Setup-0.1.0.exe` koysun. Kurulu uygulamalar yeni sürümü kendisi bulsun.

## Dokunabileceğin dosyalar
- `package.json` (sadece: `scripts`, `build` bölümü, `devDependencies`/`dependencies` eklemeleri, `version`, `productName`, `repository`)
- `build/icon.ico`, `build/icon.png` (oluştur)
- `.github/workflows/release.yml` (oluştur)
- `electron/updater.js` (oluştur)
- **`electron/main.js` ve `web/` klasörüne dokunma.**

## İstenenler
1. **electron-builder** (devDependency) ve **electron-updater** (dependency).
2. `package.json` `build`:
   - `appId: "com.redguard.countertalk"`, `productName: "Counter Talk"`
   - `files`: `electron/**`, `web/**`, `package.json` — `docs/`, `yedek/`, `turn-worker.js` **girmez**
   - Windows hedefi **nsis**: kullanıcı kurulum klasörünü seçebilsin, masaüstü kısayolu, başlat menüsü kısayolu,
     yönetici izni istemesin (`perMachine: false`), Türkçe kurulum (`installerLanguages: ["tr_TR"]`, `language: "1055"`).
   - Çıktı adı: `CounterTalk-Setup-${version}.exe`
   - `publish: { provider: "github" }`
3. `scripts`: `"dist": "electron-builder --win --publish never"`, `"release": "electron-builder --win --publish always"`.
4. **İkon:** beyaz zemin üstüne siyah yuvarlatılmış kare içinde nişangah (web/index.html'deki `brand-mark` SVG'si). 256×256 PNG üret,
   aynı görselden çok boyutlu `.ico` (16, 24, 32, 48, 64, 128, 256) yap. Üretmek için küçük bir Node betiği kullanabilirsin
   (`build/ikon-uret.js`); betik de depoya girsin.
5. **`.github/workflows/release.yml`:** `v*` etiketi gelince `windows-latest` üzerinde: checkout → Node LTS → `npm ci` →
   `npm run release` (`GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}`). İzin: `contents: write`.
6. **`electron/updater.js`:** `module.exports = { initUpdater(getMainWindow) }`
   - Açılıştan 10 sn sonra ve her 6 saatte bir kontrol; geliştirme modunda (`!app.isPackaged`) hiçbir şey yapma.
   - İndirme bitince Türkçe iletişim kutusu: "Yeni sürüm hazır (x.y.z). Şimdi yeniden başlatılsın mı?" → Evet: `quitAndInstall`; Hayır: çıkışta kurulur.
   - Hata olursa sadece günlüğe yaz, kullanıcıyı rahatsız etme.

## Kabul kriterleri
1. Windows'ta `npm run dist` → `dist/CounterTalk-Setup-<sürüm>.exe` oluşuyor; kurulup açılıyor; kaldırılabiliyor.
2. Kurulu uygulamanın içinde `docs/` ve `turn-worker.js` yok.
3. Etiket gönderilince Actions sekmesinde iş yeşil bitiyor, Release'te `.exe` ve `latest.yml` var.
4. `updater.js` `node -e` ile sözdizimi hatasız (Electron dışında çalıştırılmayacak).
