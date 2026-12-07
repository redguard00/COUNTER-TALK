# Counter Talk simgesi: koyu yuvarlatılmış kare içinde beyaz nişangah (sitedeki logo ile aynı).
# Çıktılar: icon.png (1024), icon.ico (16–256), ../web/favicon.png (64)
# Çalıştırma: python build/ikon-uret.py  (Pillow gerekir: pip install pillow)
from PIL import Image, ImageDraw
import os

HERE = os.path.dirname(os.path.abspath(__file__))
S = 1024          # çizim boyutu; küçük boyutlar bundan küçültülür
SS = 4            # kenar yumuşatma için 4 kat büyük çizip küçültüyoruz
BG = (18, 18, 18, 255)
FG = (246, 246, 244, 255)

def draw(size):
    big = size * SS
    img = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = round(big * 0.04)
    d.rounded_rectangle([pad, pad, big - pad, big - pad], radius=round(big * 0.23), fill=BG)
    c = big / 2
    r = big * 0.24                  # nişangah dairesi
    w = max(SS, round(big * 0.065))  # çizgi kalınlığı
    d.ellipse([c - r, c - r, c + r, c + r], outline=FG, width=w)
    arm_in, arm_out = big * 0.10, big * 0.37
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        x1, y1 = c + dx * arm_in, c + dy * arm_in
        x2, y2 = c + dx * arm_out, c + dy * arm_out
        d.line([x1, y1, x2, y2], fill=FG, width=w)
        # yuvarlak uçlar
        for x, y in ((x1, y1), (x2, y2)):
            d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=FG)
    dot = big * 0.03
    d.ellipse([c - dot, c - dot, c + dot, c + dot], fill=FG)
    return img.resize((size, size), Image.LANCZOS)

master = draw(S)
master.save(os.path.join(HERE, 'icon.png'))
master.save(os.path.join(HERE, 'icon.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
draw(64).save(os.path.join(HERE, '..', 'web', 'favicon.png'))
print('tamam')
