# Counter Talk simgesi: mor degrade süper elips içinde "C" halkası, ortasında "T" ve sağda bir nokta (nişangâh).
# Çıktılar: icon.png (1024), icon.ico (16–256), icon.svg (ana çizim), ../web/favicon.png (128)
# Çalıştırma: python build/ikon-uret.py  (Pillow gerekir: pip install pillow)
import math
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
S = 1024
TOP_LEFT = (191, 90, 242)      # Apple mor  #BF5AF2
BOTTOM_RIGHT = (94, 92, 230)   # Apple indigo #5E5CE6
WHITE = (255, 255, 255, 255)

# 1024'lük tuval üzerindeki ölçüler (icon.svg ile aynı)
INSET = 40                     # süper elipsin kenardan boşluğu
C_CENTER, C_R, C_W = (512, 512), 262, 92          # C halkası: merkez, yarıçap, kalınlık
C_FROM, C_TO = 30, 330                            # açıklık sağda (derece, saat yönü)
T_BAR = (392, 440, 632, 518)                      # T çatısı (x1, y1, x2, y2)
T_STEM = (473, 440, 551, 650)                     # T gövdesi
DOT = (800, 512, 40)                              # nokta (x, y, yarıçap)


def squircle_points(scale, n=5):
    r = (S - 2 * INSET) / 2 * scale
    c = S / 2 * scale
    pts = []
    for i in range(720):
        t = 2 * math.pi * i / 720
        ct, st = math.cos(t), math.sin(t)
        x = c + r * abs(ct) ** (2 / n) * (1 if ct >= 0 else -1)
        y = c + r * abs(st) ** (2 / n) * (1 if st >= 0 else -1)
        pts.append((x, y))
    return pts


def draw(size):
    ss = 4 if size < 512 else 2                       # büyük çizip küçültmek kenarları yumuşatır
    big = size * ss
    k = big / S

    # degrade zemin (sol üst → sağ alt) ve üstte hafif parlama
    grad = Image.new('RGBA', (big, big))
    gp = grad.load()
    for y in range(big):
        for x in range(0, big):
            t = (x + y) / (2 * big)
            g = max(0.0, 0.22 * (1 - y / big))       # parlama
            r = TOP_LEFT[0] + (BOTTOM_RIGHT[0] - TOP_LEFT[0]) * t
            gg = TOP_LEFT[1] + (BOTTOM_RIGHT[1] - TOP_LEFT[1]) * t
            b = TOP_LEFT[2] + (BOTTOM_RIGHT[2] - TOP_LEFT[2]) * t
            gp[x, y] = (round(r + (255 - r) * g), round(gg + (255 - gg) * g), round(b + (255 - b) * g), 255)
    mask = Image.new('L', (big, big), 0)
    ImageDraw.Draw(mask).polygon(squircle_points(k), fill=255)
    img = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    img.paste(grad, (0, 0), mask)

    d = ImageDraw.Draw(img)
    # C halkası (yuvarlak uçlu yay)
    cx, cy = C_CENTER[0] * k, C_CENTER[1] * k
    r, w = C_R * k, C_W * k
    d.arc([cx - r - w / 2, cy - r - w / 2, cx + r + w / 2, cy + r + w / 2], C_FROM, C_TO, fill=WHITE, width=round(w))
    for a in (C_FROM, C_TO):
        ex, ey = cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))
        d.ellipse([ex - w / 2, ey - w / 2, ex + w / 2, ey + w / 2], fill=WHITE)
    # T
    for x1, y1, x2, y2 in (T_BAR, T_STEM):
        rad = min(x2 - x1, y2 - y1) / 2 * k
        d.rounded_rectangle([x1 * k, y1 * k, x2 * k, y2 * k], radius=rad, fill=WHITE)
    # nokta
    dx, dy, dr = DOT
    d.ellipse([(dx - dr) * k, (dy - dr) * k, (dx + dr) * k, (dy + dr) * k], fill=WHITE)

    return img.resize((size, size), Image.LANCZOS)


def svg():
    pts = ' L'.join(f'{x:.1f},{y:.1f}' for x, y in squircle_points(1)[::4])
    cx, cy = C_CENTER
    def pt(a):
        return cx + C_R * math.cos(math.radians(a)), cy + C_R * math.sin(math.radians(a))
    (x0, y0), (x1, y1) = pt(C_FROM), pt(C_TO)
    bx1, by1, bx2, by2 = T_BAR
    sx1, sy1, sx2, sy2 = T_STEM
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#BF5AF2"/><stop offset="1" stop-color="#5E5CE6"/></linearGradient>
<linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
<path d="M{pts}Z" fill="url(#g)"/><path d="M{pts}Z" fill="url(#gl)"/>
<path d="M{x0:.1f},{y0:.1f} A{C_R},{C_R} 0 1 1 {x1:.1f},{y1:.1f}" fill="none" stroke="#fff" stroke-width="{C_W}" stroke-linecap="round"/>
<rect x="{bx1}" y="{by1}" width="{bx2 - bx1}" height="{by2 - by1}" rx="{(by2 - by1) / 2}" fill="#fff"/>
<rect x="{sx1}" y="{sy1}" width="{sx2 - sx1}" height="{sy2 - sy1}" rx="{(sx2 - sx1) / 2}" fill="#fff"/>
<circle cx="{DOT[0]}" cy="{DOT[1]}" r="{DOT[2]}" fill="#fff"/>
</svg>
'''


if __name__ == '__main__':
    master = draw(1024)
    master.save(os.path.join(HERE, 'icon.png'))
    sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
    frames = {s: draw(s) for s in sizes}
    frames[256].save(os.path.join(HERE, 'icon.ico'), sizes=[(s, s) for s in sizes],
                     append_images=[frames[s] for s in sizes if s != 256])
    with open(os.path.join(HERE, 'icon.svg'), 'w', encoding='utf-8') as f:
        f.write(svg())
    draw(128).save(os.path.join(HERE, '..', 'web', 'favicon.png'))
    print('tamam: icon.png, icon.ico, icon.svg, web/favicon.png')
