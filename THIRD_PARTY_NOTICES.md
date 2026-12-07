# Üçüncü taraf bildirimleri / Third-party notices

Counter Talk'un kendi kodu "Tüm hakları saklıdır" lisansıyla korunur (bkz. `LICENSE`).
Aşağıdaki bileşenler ise kendi lisanslarının koşullarına tabidir.

---

## Fluid Type (açılış sahnesindeki sıvı cam efekti)

- Yazar: ReactHive — https://21st.dev/@reacthive/components/fluid-type
- Lisans: MIT
- Kullanıldığı yer: `web/splash.js` (WebGL shader'ları ve efekt mantığı, React'sız JavaScript'e çevrildi ve
  açılıştaki otomatik geçiş için fırça kalınlığı ayarlandı)

```
MIT License

Copyright (c) ReactHive

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## Electron ve Chromium

- Masaüstü uygulaması Electron ile çalışır (MIT lisansı, https://www.electronjs.org), Electron da
  Chromium'u içerir. Bu bileşenlerin lisans metinleri kurulum klasöründe `LICENSE.electron.txt` ve
  `LICENSES.chromium.html` dosyalarında yer alır (paketleme aracı otomatik ekler).

---

## Yazı tipi

- Urbanist (SIL Open Font License 1.1), çalışma sırasında Google Fonts'tan yüklenir; uygulamanın içinde
  dağıtılmaz. Bağlantı yoksa Windows'un kendi yazı tipleri kullanılır.

---

## Corbel — Sales Analytics Dashboard (renk paletleri ve arka plan)

- Yazar: Code And Chill — https://21st.dev/@codeandchill/components/corbel-sales-dashboard
- Lisans: MIT
- Kullanıldığı yer: `web/style.css` (mono / pastel / okyanus / adaçayı paletlerinin açık-koyu renk değerleri,
  kayan renk lekeli arka plan animasyonu), avatar renk formülü (`web/widget.css`, `web/modul_sesli_sohbet.js`),
  tema geçişindeki dairesel açılma (`web/tema.js`). Düzen ve bileşenler Counter Talk için ayrıca yazıldı.

```
MIT License

Copyright (c) Code And Chill

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
