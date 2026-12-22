# 產生地板、草地、牆面的無縫貼圖（assets/*.jpg）。用法：python3 tools/bake/textures.py
# 全部由程式畫出來，沒有用到外部圖片；想換花色就改這裡的顏色再跑一次。
import os, sys
import numpy as np
from PIL import Image, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets')
rng = np.random.default_rng(7)

def noise(h, w, cy, cx, seed):   # 會無縫接起來的平滑亂數，cy、cx＝格數
    r = np.random.default_rng(seed).random((cy, cx))
    y = np.arange(h) / h * cy; x = np.arange(w) / w * cx
    y0 = np.floor(y).astype(int); x0 = np.floor(x).astype(int)
    fy = (y - y0)[:, None]; fx = (x - x0)[None, :]
    fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    a = r[y0 % cy][:, x0 % cx]; b = r[y0 % cy][:, (x0 + 1) % cx]; c = r[(y0 + 1) % cy][:, x0 % cx]; d = r[(y0 + 1) % cy][:, (x0 + 1) % cx]
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
def fbm(h, w, cy, cx, seed, n=4):
    out = 0; amp = 1; tot = 0
    for i in range(n):
        out = out + amp * noise(h, w, cy << i, cx << i, seed + i * 17); tot += amp; amp *= 0.5
    return out / tot
def rgb(hexv): return np.array([(hexv >> 16) & 255, (hexv >> 8) & 255, hexv & 255], float) / 255
def mix(a, b, t): return a + (b - a) * t[..., None]
def save(name, img, q=84):
    Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype('uint8')).save(os.path.join(OUT, name), quality=q, optimize=True, progressive=True)
    print(name, img.shape, os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')

def grain(h, w, seed):   # 沿 x 走向的木紋
    warp = fbm(h, w, 3, 2, seed, 3)
    y = np.arange(h)[:, None] / h
    ring = np.sin((y * 9 + warp * 3.2) * np.pi * 2)
    fine = noise(h, w, h // 3, max(2, w // 90), seed + 5); fine2 = noise(h, w, h // 2, max(2, w // 34), seed + 9)
    return 0.5 + 0.20 * ring * 0.5 + 0.34 * (fine - 0.5) + 0.22 * (fine2 - 0.5) + 0.3 * (warp - 0.5)

def parquet():   # 籃編拼花：一塊 0.32 m，五條木片，相鄰的轉 90 度。整張 1.28 m
    S, B, N = 1024, 256, 5
    img = np.zeros((S, S, 3)); g = grain(1024, 1024, 11); base = rgb(0x966644); dark = rgb(0x6f4930); lite = rgb(0xb08561)
    r = np.random.default_rng(4)
    for by in range(4):
        for bx in range(4):
            block = np.zeros((B, B, 3))
            edges = np.round(np.linspace(0, B, N + 1)).astype(int)
            for s in range(N):
                a, b = edges[s], edges[s + 1]; h = b - a
                oy, ox = r.integers(0, 1024 - h), r.integers(0, 1024 - B)
                gg = g[oy:oy + h, ox:ox + B] - 0.5
                tone = r.normal(0, 0.12); t = np.clip(0.46 + tone + gg * 0.8, 0, 1)
                strip = np.where((t < 0.5)[..., None], mix(dark, base, np.clip(t * 2, 0, 1)), mix(base, lite, np.clip(t * 2 - 1, 0, 1)))
                strip = strip * (1 + r.normal(0, 0.045, 3) * 0.6)
                e = np.minimum(np.arange(h), h - 1 - np.arange(h))[:, None]; f = np.minimum(np.arange(B), B - 1 - np.arange(B))[None, :]
                d = np.minimum(e, f); strip = strip * (0.5 + 0.5 * np.clip((d + 0.35) / 2.0, 0, 1))[..., None]
                block[a:b] = strip
            if (bx + by) % 2: block = block.transpose(1, 0, 2)
            img[by * B:(by + 1) * B, bx * B:(bx + 1) * B] = block
    wear = fbm(S, S, 3, 3, 90, 3); img = img * (0.92 + 0.16 * wear)[..., None]
    save('parquet.jpg', img, 82)

def terrazzo():   # 磨石子＋銅條，整張 1.2 m
    S = 1024; base = rgb(0xcfc2a8); img = np.ones((S, S, 3)) * base
    img *= (0.95 + 0.1 * fbm(S, S, 8, 8, 21))[..., None]
    chips = [0xa79c8a, 0xe6dcc6, 0x8d8475, 0xbfa47c, 0xa8765a, 0x81937c, 0xdccfb2, 0x756d62, 0xb3a993, 0xd2bd94]
    p = [0.17, 0.2, 0.13, 0.1, 0.06, 0.07, 0.12, 0.07, 0.05, 0.03]; r = np.random.default_rng(5); yy, xx = np.mgrid[0:S, 0:S]
    for size, n in ((8.5, 520), (5.5, 1700), (3.2, 4200)):
        for _ in range(n):
            cx, cy = r.random(2) * S; c = rgb(chips[r.choice(len(chips), p=p)]) * (0.9 + 0.2 * r.random()); rad = size * (0.6 + 0.8 * r.random()); k = r.integers(4, 7)
            ang = np.sort(r.random(k) * 2 * np.pi); nr = rad * (0.75 + 0.4 * r.random(k)); R = int(rad * 1.5) + 2
            ys = np.arange(int(cy) - R, int(cy) + R + 1); xs = np.arange(int(cx) - R, int(cx) + R + 1); dy = ys[:, None] - cy; dx = xs[None, :] - cx
            m = np.full((len(ys), len(xs)), 9.0)
            for a, q in zip(ang, nr): m = np.minimum(m, q - (dx * np.cos(a) + dy * np.sin(a)))
            m = np.minimum(m, rad * 1.25 - np.hypot(dx, dy)); al = np.clip(m + 0.5, 0, 1)[..., None]
            iy, ix = np.ix_(ys % S, xs % S); img[iy, ix] = img[iy, ix] * (1 - al) + c * al
    d = np.minimum(np.minimum(xx, S - xx), np.minimum(yy, S - yy)).astype(float); brass = np.clip(2.4 - d, 0, 1)[..., None]; sh = np.clip(4.6 - d, 0, 1)[..., None]
    img = img * (1 - 0.35 * sh) ; img = img * (1 - brass) + rgb(0xc99a48) * brass
    save('terrazzo.jpg', img, 80)

def tatami():   # 一張蓋兩疊：1.8 x 1.8 m（每疊 0.9 x 1.8），布邊深綠
    S = 768; y, x = np.mgrid[0:S, 0:S]; base = rgb(0xb9b67e); weave = 0.5 + 0.5 * np.sin(y / S * np.pi * 2 * 128); rib = 0.5 + 0.5 * np.sin(x / S * np.pi * 2 * 24)
    straw = noise(S, S, 256, 24, 31); tone = fbm(S, S, 4, 4, 33, 3); img = base * (0.80 + 0.13 * weave + 0.05 * rib + 0.12 * straw + 0.1 * (tone - 0.5))[..., None]
    img[:, :S // 2] *= np.array([0.985, 1.0, 0.96]); edge = np.minimum(np.minimum(x % (S // 2), (S // 2 - 1) - x % (S // 2)), 10 ** 6); band = np.clip((15 - edge) / 1.2, 0, 1)
    cloth = rgb(0x2f4a35) * (0.8 + 0.35 * (((x // 3) + (y // 3)) % 2))[..., None]; pat = (((x % (S // 2)) < 9) | ((x % (S // 2)) > S // 2 - 9)) & ((y // 12) % 3 == 0); cloth = np.where(pat[..., None], rgb(0x9a8b4e), cloth)
    img = img * (1 - band[..., None]) + cloth * band[..., None]; seam = np.clip(1.6 - np.minimum(y, S - 1 - y), 0, 1); seam = np.maximum(seam, np.clip(1.6 - edge, 0, 1)); img *= (1 - 0.6 * seam)[..., None]
    save('tatami.jpg', img, 80)

def plaster():   # 灰泥牆：很淡的抹痕，乘在牆色上
    S = 512; a = fbm(S, S, 4, 4, 41, 5); b = fbm(S, S, 14, 14, 47, 3); c = noise(S, S, 170, 170, 51); v = 0.93 + 0.11 * (a - 0.5) + 0.07 * (b - 0.5) + 0.03 * (c - 0.5)
    ridge = np.abs(fbm(S, S, 6, 6, 61, 4) - 0.5); v = v + 0.03 * np.clip(1 - ridge * 26, 0, 1); img = v[..., None] * np.array([1.0, 0.995, 0.985]); save('plaster.jpg', img, 78)

def grass():   # 草地 4 m：短草加零星小花
    S = 1024; t = fbm(S, S, 7, 7, 71, 5); img = mix(rgb(0x567f3b), rgb(0x7a9d4b), np.clip(t * 1.2 - 0.1, 0, 1)); r = np.random.default_rng(8)
    for _ in range(26000):
        cx, cy = r.random(2) * S; l = 5 + r.random() * 8; a = -np.pi / 2 + r.normal(0, 0.7); c = rgb([0x4a7434, 0x6d9743, 0x86a951, 0x5a863e, 0x95b35b][r.integers(0, 5)]) * (0.85 + 0.3 * r.random()); n = int(l)
        q = np.arange(n); xs = (cx + np.cos(a) * q + 0.02 * q * q * r.normal(0, 1)).astype(int) % S; ys = (cy + np.sin(a) * q).astype(int) % S; w = (1 - q / n * 0.7)[:, None]
        img[ys, xs] = img[ys, xs] * (1 - w) + c * w; img[ys, (xs + 1) % S] = img[ys, (xs + 1) % S] * (1 - w * 0.45) + c * 0.8 * w * 0.45
    for _ in range(70):
        cx, cy = r.integers(0, S, 2); c = rgb([0xf6f1e0, 0xf2d160, 0xe9a7b8][r.integers(0, 3)])
        for dx, dy in ((0, 0), (3, 0), (-3, 0), (0, 3), (0, -3), (2, 2), (-2, -2)): img[(cy + dy) % S, (cx + dx) % S] = c; img[(cy + dy + 1) % S, (cx + dx) % S] = c * 0.94
    save('grass.jpg', img, 74)

todo = sys.argv[1:] or ['parquet', 'terrazzo', 'tatami', 'plaster', 'grass']
os.makedirs(OUT, exist_ok=True)
for n in todo: globals()[n]()
