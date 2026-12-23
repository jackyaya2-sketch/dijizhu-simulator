# 產生現代風的地磚、淺木地板、地毯、掛畫（assets/*.jpg）。用法：python3 tools/bake/modern.py
# 全部由程式畫出來，沒有用到外部圖片。
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from textures import fbm, rgb, mix, save, OUT

def tiles():   # 80 公分的拋光磚，一張 2x2 片，淡淡的石紋
    n = 1024; v = fbm(n, n, 3, 3, 5, 5); w = fbm(n, n, 5, 4, 41, 5)
    vein = np.clip(1 - np.abs(v - 0.5) * 26, 0, 1) * 0.35 + np.clip(1 - np.abs(w - 0.52) * 34, 0, 1) * 0.2
    img = mix(np.ones((n, n, 3)) * rgb(0xf0ebe0), rgb(0xf9f6ee), fbm(n, n, 6, 6, 9, 4)); img = mix(img, rgb(0xd9d0c0), vein)
    h = n // 2; shade = [1.0, 0.985, 0.978, 0.995]
    for i in range(4):
        y, x = (i // 2) * h, (i % 2) * h; img[y:y + h, x:x + h] *= shade[i]
    g = np.minimum(np.arange(n) % h, h - 1 - np.arange(n) % h).astype(float); k = np.clip(1.6 - g / 1.5, 0, 1)
    k = np.maximum(k[:, None], k[None, :]); save('tiles.jpg', mix(img, rgb(0xbfb7a8), k * 0.85), 88)

def oak():   # 房間的淺橡木長條地板
    n = 1024; rows = 8; h = n // rows; img = np.zeros((n, n, 3)); r = random.Random(4)
    for i in range(rows):
        g = fbm(h, n, 7, 3, 60 + i * 7, 5); f = fbm(h, n, 26, 5, 90 + i * 3, 3); t = np.clip(g * 0.7 + f * 0.5 - 0.1, 0, 1); cut = r.randrange(n)
        row = mix(np.ones((h, n, 3)) * rgb(0xc79f70), rgb(0xe6c89c), t); row[:, :cut] *= 0.95 + r.random() * 0.08; row[:, cut:] *= 0.95 + r.random() * 0.08
        row[:2] *= 0.72; row[:, cut:cut + 3] *= 0.75; img[i * h:(i + 1) * h] = row
    save('oak.jpg', img, 84)

def cloth(im, amp=10):
    a = np.asarray(im.convert('RGB')).astype(float); n = np.random.default_rng(3).normal(0, amp, a.shape[:2])[..., None]
    y = np.arange(a.shape[0])[:, None, None]; return Image.fromarray(np.clip(a + n + np.where(y % 6 < 3, 3, -3), 0, 255).astype('uint8'))
def rugs():
    S = 512; out = Image.new('RGB', (S * 2, S * 2))
    def make(draw, bg):
        im = Image.new('RGB', (S * 2, S * 2), bg); draw(ImageDraw.Draw(im)); return cloth(im.resize((S, S), Image.LANCZOS), 7)
    def a(d):   # 客廳：大色塊
        d.rectangle([0, 0, 1024, 1024], fill='#e9e6df'); d.pieslice([-420, -420, 520, 520], 0, 90, fill='#48b3ac'); d.pieslice([560, 520, 1420, 1420], 180, 270, fill='#f7c648'); d.pieslice([620, -360, 1320, 340], 90, 180, fill='#8f99a3'); d.ellipse([250, 560, 520, 830], fill='#f58a70'); d.rectangle([14, 14, 1010, 1010], outline='#c9c5bb', width=12)
        for i in range(5): d.line([560 + i * 34, 420, 700 + i * 34, 560], fill='#5d6873', width=10)
    def b(d):
        for i in range(0, 1024, 64): d.line([0, i, 1024, i], fill='#c3c7ca', width=8)
        d.rectangle([24, 24, 1000, 1000], outline='#8f99a3', width=22)
    def c(d):
        for y in range(8):
            for x in range(8):
                if (x + y) % 2: d.rectangle([x * 128, y * 128, x * 128 + 128, y * 128 + 128], fill='#f8d06a')
        d.rectangle([0, 0, 1023, 1023], outline='#e8a93a', width=26)
    def e(d):
        for y in range(-1, 5):
            for x in range(-1, 5):
                cx, cy = x * 256 + (128 if y % 2 else 0) + 128, y * 256 + 200
                for r, col in ((128, '#f4f1e8'), (92, '#43aca6'), (56, '#f4f1e8'), (24, '#f7c648')): d.pieslice([cx - r, cy - r, cx + r, cy + r], 180, 360, fill=col)
        d.rectangle([0, 0, 1023, 1023], outline='#f4f1e8', width=30)
    for i, (f, bg) in enumerate(((a, '#e9e6df'), (b, '#dfe1e1'), (c, '#fbf4e2'), (e, '#43aca6'))): out.paste(make(f, bg), ((i % 2) * S, (i // 2) * S))
    out.save(os.path.join(OUT, 'rugs.jpg'), quality=84, optimize=True)

def arts():
    W, H, K = 296, 330, 3; w, h = W * K, H * K; out = Image.new('RGB', (W * 4, H * 2))
    def grad(a, b):
        t = np.linspace(0, 1, h)[:, None, None]; return Image.fromarray(np.broadcast_to((np.array(rgb(a)) * (1 - t) + np.array(rgb(b)) * t) * 255, (h, w, 3)).astype('uint8').copy())
    def hill(d, y, amp, f, p, col): d.polygon([(0, h)] + [(x, y + amp * math.sin(x / w * f + p) + amp * 0.4 * math.sin(x / w * f * 2.7 + p * 2)) for x in range(0, w + 8, 8)] + [(w, h)], fill=col)
    def city():
        im = grad(0xf9a26c, 0xfde2a7); d = ImageDraw.Draw(im); d.ellipse([w * .55, h * .2, w * .82, h * .2 + w * .27], fill='#fff3c9'); hill(d, h * .7, 30, 7, 1, '#e98b6d'); r = random.Random(2)
        x = 0
        while x < w: b = r.randint(50, 95); t = h * (.62 + r.random() * .2); d.rectangle([x, t, x + b, h], fill=r.choice(['#5a6b8c', '#6d7ea0', '#4b5a78'])); [d.rectangle([x + 12 + i * 22, t + 18 + j * 34, x + 22 + i * 22, t + 32 + j * 34], fill='#ffe08a') for i in range(b // 26) for j in range(6) if r.random() < .5]; x += b
        cx = w * .38
        for i in range(8): y = h * .72 - i * h * .055; d.polygon([(cx - 38, y), (cx + 38, y), (cx + 52, y - h * .053), (cx - 52, y - h * .053)], fill='#3f8f8b' if i % 2 else '#4aa5a0')
        d.rectangle([cx - 50, h * .72, cx + 50, h], fill='#3a817e'); d.polygon([(cx - 24, h * .285), (cx + 24, h * .285), (cx + 5, h * .2), (cx, h * .1), (cx - 5, h * .2)], fill='#3a817e'); return im
    def leafp():
        im = Image.new('RGB', (w, h), '#f4efe4'); d = ImageDraw.Draw(im)
        for (cx, cy, s, a, col) in ((.36, .42, 1.0, -.5, '#3f9b78'), (.68, .62, .8, .6, '#7cc09a'), (.6, .22, .55, 2.6, '#f4b942')):
            pts = []
            for i in range(60): t = i / 59 * math.pi * 2; r = 250 * s * (1 - .25 * math.cos(t)) * (1 - (.28 if i % 8 in (3, 4) and 8 < i < 52 else 0)); pts.append((cx * w + r * math.sin(t + a), cy * h - r * math.cos(t + a)))
            d.polygon(pts, fill=col); d.line([(cx * w, cy * h), (cx * w - 330 * s * math.sin(a), cy * h + 330 * s * math.cos(a))], fill='#2f6d55', width=12)
        return im
    def boba():
        im = Image.new('RGB', (w, h), '#8fd3cf'); d = ImageDraw.Draw(im); cx = w / 2; d.ellipse([cx - 320, h * .5 - 320, cx + 320, h * .5 + 320], fill='#fbe3a0'); d.line([(cx + 20, h * .5), (cx + 95, h * .1)], fill='#f0705a', width=38)
        d.polygon([(cx - 175, h * .3), (cx + 175, h * .3), (cx + 130, h * .84), (cx - 130, h * .84)], fill='#d9a46c'); d.polygon([(cx - 175, h * .3), (cx + 175, h * .3), (cx + 168, h * .39), (cx - 168, h * .39)], fill='#f7ead2'); d.rounded_rectangle([cx - 195, h * .265, cx + 195, h * .315], 20, fill='#ffffff'); r = random.Random(5)
        for i in range(26): x = cx + r.uniform(-112, 112); y = h * .82 - r.random() * h * .16; d.ellipse([x - 21, y - 21, x + 21, y + 21], fill='#3c2620')
        for s in (-1, 1): d.ellipse([cx + s * 60 - 13, h * .5 - 13, cx + s * 60 + 13, h * .5 + 13], fill='#3c2620')
        d.arc([cx - 30, h * .5, cx + 30, h * .5 + 44], 10, 170, fill='#3c2620', width=9); return im
    def sea():
        im = grad(0x9fdcf0, 0xfff1cf); d = ImageDraw.Draw(im); d.ellipse([w * .62, h * .12, w * .8, h * .12 + w * .18], fill='#ffd25e'); hill(d, h * .42, 60, 5, 2, '#7fc3a5'); hill(d, h * .5, 50, 6, 4.2, '#4f9f86'); d.rectangle([0, h * .6, w, h], fill='#35a7b5')
        for i, c2 in enumerate(('#4fbcc6', '#78d0d3', '#b7e6e0', '#fbf0cf')): hill(d, h * (.68 + i * .08), 16, 12, i * 1.7, c2)
        d.polygon([(w * .3, h * .62), (w * .46, h * .62), (w * .43, h * .665), (w * .33, h * .665)], fill='#f0705a'); d.polygon([(w * .38, h * .605), (w * .38, h * .47), (w * .45, h * .6)], fill='#ffffff'); return im
    def cat():
        im = Image.new('RGB', (w, h), '#f7c648'); d = ImageDraw.Draw(im); cx, cy = w / 2, h * .56
        for s in (-1, 1): d.polygon([(cx + s * 250, cy - 60), (cx + s * 235, cy - 330), (cx + s * 60, cy - 215)], fill='#f08a3c'); d.polygon([(cx + s * 215, cy - 120), (cx + s * 208, cy - 262), (cx + s * 112, cy - 200)], fill='#f9c9a8')
        d.ellipse([cx - 285, cy - 245, cx + 285, cy + 235], fill='#f08a3c'); d.ellipse([cx - 130, cy + 10, cx + 130, cy + 205], fill='#fff3e0')
        for i in (-1, 0, 1): d.rounded_rectangle([cx + i * 62 - 14, cy - 240, cx + i * 62 + 14, cy - 130 - abs(i) * -20], 14, fill='#c9601f')
        for s in (-1, 1): d.ellipse([cx + s * 125 - 44, cy - 74, cx + s * 125 + 44, cy + 22], fill='#2b2422'); d.ellipse([cx + s * 125 - 26, cy - 56, cx + s * 125, cy - 30], fill='#ffffff'); [d.line([(cx + s * 170, cy + 70 + j * 26), (cx + s * 320, cy + 50 + j * 42)], fill='#ffffff', width=8) for j in range(2)]
        d.polygon([(cx - 24, cy + 48), (cx + 24, cy + 48), (cx, cy + 74)], fill='#e0605a'); d.arc([cx - 60, cy + 58, cx, cy + 112], 0, 160, fill='#2b2422', width=8); d.arc([cx, cy + 58, cx + 60, cy + 112], 20, 180, fill='#2b2422', width=8); return im
    def lantern():
        im = grad(0x2c3a78, 0xb07ab8); d = ImageDraw.Draw(im); r = random.Random(8)
        for i in range(60): x, y = r.random() * w, r.random() * h * .6; d.ellipse([x, y, x + 5, y + 5], fill='#ffffff')
        for x, y, s in ((.5, .36, 1.2), (.22, .24, .7), (.78, .2, .6), (.74, .56, .85), (.2, .58, .6)): X, Y, q = x * w, y * h, 110 * s; d.polygon([(X - q * .7, Y - q), (X + q * .7, Y - q), (X + q, Y + q * .9), (X - q, Y + q * .9)], fill='#ff9a4a'); d.polygon([(X - q * .35, Y - q * .1), (X + q * .35, Y - q * .1), (X + q * .6, Y + q * .9), (X - q * .6, Y + q * .9)], fill='#ffd86e')
        hill(d, h * .86, 34, 8, 1, '#23294f'); return im
    def shapes():
        im = Image.new('RGB', (w, h), '#f6f1e6'); d = ImageDraw.Draw(im); d.ellipse([w * .12, h * .12, w * .62, h * .12 + w * .5], fill='#f58a70'); d.pieslice([w * .3, h * .4, w * 1.0, h * .4 + w * .7], 90, 270, fill='#43aca6'); d.rectangle([w * .64, h * .16, w * .86, h * .56], fill='#f7c648')
        for i in range(6): d.line([w * .14, h * (.74 + i * .03), w * .5, h * (.74 + i * .03)], fill='#4b5a68', width=9)
        return im
    def drum():
        im = Image.new('RGB', (w, h), '#f58a70'); d = ImageDraw.Draw(im); d.ellipse([w * .1, h * .16, w * .9, h * .16 + w * .8], fill='#ffe3b0'); L = Image.new('RGBA', (w, h), (0, 0, 0, 0)); q = ImageDraw.Draw(L); cx, cy = w / 2, h * .42
        q.rounded_rectangle([cx - 28, cy + 100, cx + 28, cy + 360], 26, fill='#fdf3dc'); q.ellipse([cx - 58, cy + 320, cx + 8, cy + 392], fill='#fdf3dc'); q.ellipse([cx - 8, cy + 320, cx + 58, cy + 392], fill='#fdf3dc'); q.ellipse([cx - 165, cy - 220, cx + 165, cy + 190], fill='#c56a28'); q.ellipse([cx - 120, cy - 180, cx + 40, cy - 20], fill='#e0913f')
        im.paste(L.rotate(-28, center=(cx, cy), resample=Image.BICUBIC), (0, 0), L.rotate(-28, center=(cx, cy), resample=Image.BICUBIC)); return im
    for i, f in enumerate((sea, leafp, boba, city, sea, cat, lantern, shapes)):
        im = (drum() if i == 0 else f()).resize((W, H), Image.LANCZOS); out.paste(im, ((i % 4) * W, (i // 4) * H))
    out.save(os.path.join(OUT, 'paintings.jpg'), quality=86, optimize=True)
tiles(); oak(); rugs(); arts()
