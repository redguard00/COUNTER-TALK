# G00 — Hazırlık (sen yaparsın, ~30 dk)

1. **Kurulumlar** (hepsi ücretsiz):
   - Node.js **LTS** sürümü: nodejs.org → "LTS" indir, kur. Kontrol: terminalde `node -v` ve `npm -v`.
   - Git: git-scm.com → kur (varsayılan ayarlar yeterli). Kontrol: `git --version`.
   - VS Code + Cline eklentisi (zaten varsa geç).
2. **Projeyi OneDrive dışına taşı.** OneDrive, `node_modules` ve `.git` klasörlerini eşitlemeye çalışıp
   kilitler ve yavaşlatır. Örnek: `C:\projeler\counter-talk`
   - Mevcut `sg 12` klasörünün içindekileri oraya kopyala.
3. **GitHub deposu:** github.com → New repository → ad: `counter-talk` → **Public** (arkadaşların indirebilsin)
   → README ekleme (boş oluştur).
4. Terminalde (`C:\projeler\counter-talk` içinde):
   ```
   git init
   git add -A
   git commit -m "Başlangıç: web sürümü"
   git branch -M main
   git remote add origin https://github.com/KULLANICI_ADIN/counter-talk.git
   git push -u origin main
   ```
5. Bu sohbete **depo adresini** yaz (ör. `KULLANICI_ADIN/counter-talk`). Claude G01 ve G02'yi doğrudan bu
   depoda yapar.

> `turn-worker.js` içinde gizli bilgi yok; depoya girebilir. Cloudflare'deki API Token'ı hiçbir dosyaya yazma.
