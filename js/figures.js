// 人物模型：三頭身的公仔。活人和靈體共用同一套外觀（所以不能靠衣服認人），另外有地基主本人和橘貓。
// 每個人六塊：身體、頭、雙手、雙腳，各自會動；全部用同一種材質（shade.js 的 live）。
import { THREE, pick } from './core.js';
import { Kit, P, mt, tone, rb, soft, lathe, cyl, ball, tube, slab, rrect, sheet, surf, CLOTH, WOOD, SPECK, WEAVE, PIC } from './kit.js';
import { material, depthOnly } from './shade.js';

const PI = Math.PI, HP = PI / 2, TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const chance = p => Math.random() < p, rnd = (a, b) => a + (b - a) * Math.random();

// ====================================================================
// 外觀：大家從同一個池子抽
// ====================================================================
const SHIRTS = [
  [0xbe4a41, '紅衣'], [0x5179b0, '藍衣'], [0x5f9468, '綠衣'], [0xdbad48, '黃衣'], [0x836aa8, '紫衣'],
  [0xf1ece0, '白衣'], [0x848b95, '灰衣'], [0xdb8343, '橘衣'], [0xda8499, '粉紅衣'], [0x38393f, '黑衣'],
];
const PANTS = [0x2f3b52, 0x3f4a5a, 0x2d4a78, 0x8a7a66, 0x33363c, 0x6a5f52, 0xa08a68];
const SKINS = [0xf4cfa8, 0xeabf94, 0xdcab7e, 0xf6d9ba];
const HAIRS = [0x26221f, 0x3a2a20, 0x1c1b1d, 0x5a4030];
const HAIR_STYLES = ['short', 'short', 'side', 'long', 'bun', 'bob', 'pony'];
const OLD_STYLES = ['short', 'bun', 'thin', 'perm'];
const CAPS = [0x2f4a7c, 0xa8362e, 0x3a6a48, 0x33363c, 0xc79a4a];
const SKIRTY = ['long', 'bun', 'bob', 'pony', 'perm', 'pigtails'];

export function randomLook(t = {}) {
  const shirt = t.shirt ? SHIRTS.find(s => s[1] === t.shirt) : pick(SHIRTS);
  const old = t.old ?? chance(0.18), small = (t.scale || 1) < 0.7;
  const hairStyle = t.hairStyle || (old ? pick(OLD_STYLES) : small ? pick(['short', 'bob', 'pigtails', 'short']) : pick(HAIR_STYLES));
  const top = t.hat === 'tao' ? 'tao' : t.hat === 'tall' ? 'robe' : t.carry === 'case' ? 'shirt' : t.carry === 'toolbox' ? pick(['overall', 'tee', 'polo'])
    : SKIRTY.includes(hairStyle) && chance(0.45) ? pick(['dress', 'blouse']) : old ? pick(['shirt', 'polo', 'vest', 'open']) : pick(['tee', 'tee', 'polo', 'shirt', 'open', 'vest', 'jacket']);
  return {
    shirt: shirt[0], shirtName: shirt[1],
    pants: pick(PANTS), skin: pick(SKINS),
    hair: old ? pick([0xa9adb2, 0xd9d9d6, 0xc4c2bd]) : pick(HAIRS),
    hairStyle, top, tie: t.carry === 'case',
    legs: top === 'dress' ? 'bare' : top === 'overall' || t.carry === 'case' || chance(0.62) ? 'long' : 'short',
    shoes: t.carry === 'case' ? 'leather' : pick(['sneaker', 'sneaker', 'leather', 'slipper']),
    eyes: old ? pick(['dot', 'smile', 'smile']) : pick(['dot', 'dot', 'dot', 'smile']), beard: old && ['short', 'thin'].includes(hairStyle) && chance(0.4),
    glasses: chance(old ? 0.25 : 0.14), girth: small ? 1.06 : rnd(0.94, 1.12),
    hat: t.hat || null, hatColor: t.hatColor ?? pick(CAPS), hatKind: pick(['cap', 'cap', 'sun', 'straw']),
    carry: t.carry || null, prop: pick([0, 1, 2]),
    scale: t.scale || 0.94 + Math.random() * 0.12,
    old,
  };
}

// ====================================================================
// 造型零件
// ====================================================================
// 通過各點的平滑曲線：[[y, 值], …]
function curve1(pts) {
  return y => {
    let i = 0; while (i < pts.length - 2 && y > pts[i + 1][0]) i++;
    const [x1, b] = pts[i], [x2, c] = pts[i + 1], a = pts[i - 1] || pts[i], d = pts[i + 2] || pts[i + 1], h = x2 - x1, t = clamp((y - x1) / h);
    const m1 = i ? (c - a[1]) / (x2 - a[0]) * h : c - b, m2 = i < pts.length - 2 ? (d[1] - b) / (d[0] - x1) * h : c - b;
    return (2 * t ** 3 - 3 * t * t + 1) * b + (t ** 3 - 2 * t * t + t) * m1 + (3 * t * t - 2 * t ** 3) * c + (t ** 3 - t * t) * m2;
  };
}
// 橫切面是橢圓的筒子（身體、裙子、袍子）；a0~a1＝包住的角度（0 是正前方），wave＝衣褶
function barrel(ys, { sz = 0.84, nu = 20, nv = 9, a0 = 0, a1 = TAU, wave = null, k = 1 } = {}) {
  const f = curve1(ys), y0 = ys[0][0], y1 = ys[ys.length - 1][0];
  return surf(nu, nv, (u, v) => { const y = lerp(y0, y1, v), a = lerp(a0, a1, u), r = f(y) * k * (wave ? wave(a, v) : 1); return [Math.sin(a) * r, y, Math.cos(a) * r * sz]; }, { axis: true, wu: 1.2, wv: 0.6 });
}
const ring = (y, r, t, { sz = 0.84, a0 = PI, a1 = PI + TAU, n = 18, flat = 1, seg = 5, drop = 0 } = {}) => tube(Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [Math.sin(a) * r, y - drop * Math.max(0, Math.cos(a)), Math.cos(a) * r * sz]; }), t, seg, { caps: a1 - a0 < TAU - 0.01, flat });

// ---------- 頭：上圓下寬的腮幫子。az＝左右角度（0 正前方），po＝從頭頂算下來的角度 ----------
const dir = (az, po) => [Math.sin(az) * Math.sin(po), Math.cos(po), Math.cos(az) * Math.sin(po)];
const onHead = (az, po, k = 1) => {
  const [x, y, z] = dir(az, po), w = 1 + 0.075 * Math.exp(-(((y + 0.4) / 0.36) ** 2));
  return [x * 0.258 * w * k, (y < 0 ? y * 0.236 : y * 0.262) * k, z * 0.247 * (1 + 0.025 * Math.exp(-(((y + 0.35) / 0.4) ** 2))) * k];
};
const arc = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n * 2 - 1));
// 把最後加進去的一片改成由中心往外漸層（腮紅）
function blush(k, az, po, ra, rb2, skin, c) {
  const g = surf(14, 3, (u, v) => { const a = u * TAU; return onHead(az + Math.sin(a) * ra * v, po + Math.cos(a) * rb2 * v, 1.008); });
  const b = k.p.length / 3; k.add(g, skin);
  const A = new THREE.Color(skin.c).convertLinearToSRGB(), B = new THREE.Color(c).convertLinearToSRGB();
  for (let j = 0; j <= 3; j++) for (let i = 0; i <= 14; i++) { const t = [1, 0.82, 0.36, 0][j] * 0.8, q = (b + j * 15 + i) * 4; k.c[q] = lerp(A.r, B.r, t); k.c[q + 1] = lerp(A.g, B.g, t); k.c[q + 2] = lerp(A.b, B.b, t); }
}
// 在已經加進去的零件上塗色：f(x,y,z) 回傳 0~1 的濃淡
function paint(k, from, color, f) {
  const c = new THREE.Color(color).convertLinearToSRGB(), q = [c.r, c.g, c.b];
  for (let i = from, n = k.p.length / 3; i < n; i++) { const w = f(k.p[i * 3], k.p[i * 3 + 1], k.p[i * 3 + 2]); if (w > 0) for (let j = 0; j < 3; j++) k.c[i * 4 + j] = lerp(k.c[i * 4 + j], q[j], Math.min(1, w)); }
}
// 一撮頭髮：貼著頭皮從 (az0, po0) 長到 (az1, po1)，w＝寬、th＝厚、lift＝中間翹起多少
const lock = (az0, po0, az1, po1, w, th = 0.02, lift = 0.03, k = 1.04, n = 7) => {
  th *= 1.35; lift *= 0.7;
  const pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return onHead(lerp(az0, az1, t), lerp(po0, po1, t), k + lift * Math.sin(t * PI)); });
  return tube(pts, t => th * Math.max(0.03, Math.sin(PI * Math.min(1, t * 0.8 + 0.2)) ** 0.7), 8, { flat: w / th, caps: false });
};
// 頭皮上的一層頭髮；front／side／back＝三個方向各蓋到多低（角度）
function hairCap(front, side, back, th = 1.075, nu = 26, nv = 9) {
  const L = az => { const c = Math.cos(az); return c > 0 ? lerp(side, front, sm(0.18, 0.72, c)) : lerp(side, back, sm(0, 0.8, -c)); };
  return surf(nu, nv, (u, v) => { const az = u * TAU; return onHead(az, Math.max(0.001, v * L(az)), (th - (th - 0.985) * sm(0.86, 1, v)) * (1 + 0.012 * Math.sin(az * 13) * sm(0.3, 0.9, v))); });
}
// 披下來的長髮：後面一整片，兩側各一束垂在肩膀前面
function hairFall(a0, y0, y1, r0, r1, th = 0.045, wave = 0.012) {
  return surf(36, 8, (u, v) => {
    const q = u * 2, out = q <= 1, t = out ? q : 2 - q, az = lerp(a0, TAU - a0, t), e = Math.sin(t * PI) ** 0.3, close = 1 - sm(0.75, 1, v) * 0.7;
    const s = sm(0, 0.35, v), r = (lerp(r0, r1, v) - 0.026 * (1 - s) + Math.sin(az * 11) * wave * v) * (0.84 + 0.16 * e), d = th * e * close * (0.2 + 0.8 * s); const R = r + (out ? d : -d) * 0.5;
    return [Math.sin(az) * R, lerp(y0, y1, v) + (1 - Math.sin(t * PI)) * 0.04 * v, Math.cos(az) * R * 0.93 - 0.012];
  }, { axis: true });
}
const strand = (k, H, pts, r) => { for (const s of [-1, 1]) k.add(tube(pts.map(([x, y, z]) => [s * x, y, z]), t => r * Math.max(0.06, Math.sin(PI * Math.min(1, t * 0.72 + 0.28)) ** 0.75), 10, { curve: true, steps: 9, flat: 1.25 }), s > 0 ? H : tone(H, 1.06)); };
function hairOn(k, style, H, hasHat) {
  const D = tone(H, 0.86), top = !hasHat;
  if (style === 'bald') return;
  if (style === 'thin') {   // 只剩兩側和後腦一圈
    k.add(surf(30, 7, (u, v) => { const az = lerp(1.42, TAU - 1.42, u), e = Math.sin(u * PI) ** 0.45; return onHead(az, 1.66 + (v - 0.5) * 0.86 * e, 0.985 + 0.085 * e * Math.sin(clamp(v, 0.01, 0.99) * PI) ** 0.5 + 0.008 * Math.sin(az * 15)); }), H);
    if (top) for (const [a, b] of [[-0.35, 0.3], [0.1, 0.42], [0.45, 0.25]]) k.add(lock(a, 0.35, a * 1.6, 0.95, 0.018, 0.008, 0.02, 1.0), D);
    return;
  }
  if (style === 'short') {
    k.add(hairCap(0.98, 1.5, 2.0), H);
    if (top) { for (const [a0, p0, a1, p1, w] of [[-0.9, 0.35, -1.0, 1.22, 0.075], [-0.35, 0.3, -0.62, 1.24, 0.08], [0.12, 0.3, -0.12, 1.26, 0.085], [0.5, 0.3, 0.42, 1.2, 0.08], [0.95, 0.4, 0.98, 1.24, 0.07]]) k.add(lock(a0, p0, a1, p1, w, 0.022, 0.04), H); for (const [a, p] of [[0.4, 0.5], [2.4, 0.5], [4.2, 0.45]]) k.add(lock(a, 0.02, a + 0.5, p + 0.5, 0.055, 0.02, 0.07, 1.06), tone(H, 1.12)); }
    for (const s of [-1, 1]) k.add(lock(s * 1.5, 1.0, s * 1.36, 1.72, 0.045, 0.014, 0.01, 1.04), H);
  } else if (style === 'side') {
    k.add(hairCap(0.92, 1.48, 1.98), H);
    if (top) { k.add(lock(0.75, 0.3, -0.95, 1.15, 0.1, 0.03, 0.07, 1.05, 10), H); k.add(lock(0.6, 0.25, -0.35, 1.02, 0.085, 0.028, 0.08, 1.06, 9), tone(H, 1.12)); k.add(lock(0.8, 0.35, 1.15, 1.2, 0.07, 0.02, 0.03), H); }
    for (const s of [-1, 1]) k.add(lock(s * 1.5, 1.0, s * 1.38, 1.7, 0.042, 0.014, 0.01, 1.04), H);
  } else if (style === 'perm') {
    k.add(hairCap(0.95, 1.6, 2.1), D);
    for (const [po, n, o, r] of [[0.0, 1, 0, 0.1], [0.55, 6, 0, 0.1], [1.05, 9, 0.3, 0.095], [1.55, 7, 0, 0.09], [2.0, 5, 0, 0.08]]) for (let i = 0; i < n; i++) {
      const az = po > 1.3 ? lerp(1.35, TAU - 1.35, n > 1 ? i / (n - 1) : 0) : i / n * TAU + o; if (hasHat && po < 1.2) continue;
      if (po > 1 && po < 1.3 && Math.cos(az) > 0.92) continue; const q = onHead(az, po, 1.02); k.add(ball(r, 9, 7), i % 2 ? H : tone(H, 1.1), ...q);
    }
  } else {
    // 女生髮型：齊瀏海＋各種後面
    k.add(hairCap(style === 'bun' ? 0.95 : 1.02, 1.62, 2.15), H);
    if (top) {
      if (style === 'bun') { for (const s of [-1, 1]) k.add(lock(s * 0.08, 0.35, s * 1.15, 1.35, 0.085, 0.022, 0.04, 1.05, 9), H); }
      else for (const [a, w] of [[-0.78, 0.075], [-0.42, 0.08], [-0.05, 0.08], [0.32, 0.08], [0.7, 0.075]]) k.add(lock(a * 0.6, 0.3, a, 1.27, w, 0.02, 0.035), a > 0 ? H : tone(H, 1.06));
    }
    for (const s of [-1, 1]) k.add(lock(s * 1.3, 0.9, s * 1.25, style === 'bun' ? 1.75 : 1.98, 0.05, 0.016, 0.012, 1.05), H);
    if (style === 'long') { k.add(hairFall(1.5, 0.1, -0.46, 0.262, 0.225, 0.075), H); strand(k, H, [[0.242, 0.03, 0.02], [0.268, -0.1, 0.03], [0.245, -0.24, 0.075], [0.205, -0.36, 0.13], [0.185, -0.45, 0.14]], 0.05); }
    if (style === 'bob') { k.add(hairFall(1.45, 0.1, -0.225, 0.268, 0.25, 0.085, 0.004), H); strand(k, H, [[0.244, 0.05, 0.03], [0.272, -0.05, 0.05], [0.268, -0.14, 0.07], [0.235, -0.215, 0.1]], 0.05); }
    if (style === 'bun') { k.add(ball(0.105, 14, 10), H, 0, top ? 0.235 : 0.0, top ? -0.17 : -0.285); k.add(tube(arc(16, t => [Math.cos(t * PI) * 0.075, 0, Math.sin(t * PI) * 0.075]), 0.012, 5, { caps: false }), P.redWood, 0, top ? 0.17 : -0.02, top ? -0.13 : -0.22, { rx: top ? -0.65 : -HP }); }
    if (style === 'pony') { k.add(tube([[0, 0.12, -0.24], [0, 0.13, -0.35], [0.01, -0.02, -0.41], [0, -0.2, -0.37], [0, -0.32, -0.33]], t => 0.062 * Math.sin(PI * Math.min(1, t * 0.86 + 0.14)) ** 0.6 + 0.004, 10, { curve: true }), H); k.add(ball(0.045, 10, 7), P.redWood, 0, 0.125, -0.27, { sz: 0.6 }); }
    if (style === 'pigtails') for (const s of [-1, 1]) { k.add(tube([[s * 0.24, 0.02, -0.06], [s * 0.33, 0.03, -0.07], [s * 0.37, -0.09, -0.06], [s * 0.35, -0.22, -0.04]], t => 0.055 * Math.sin(PI * Math.min(1, t * 0.84 + 0.16)) ** 0.6 + 0.004, 9, { curve: true }), H); k.add(ball(0.035, 9, 7), mt(0xd0453c, 0.4), s * 0.275, 0.03, -0.065); }
  }
}
// ---------- 臉 ----------
function face(k, look, skin, H) {
  // look.brow／ear／nose／eye：地基主的五官比較大
  const old = look.old, dark = mt(0x1b1614, 0.12), brow = old ? tone(H, 1.0) : tone(H, 0.9), small = look.scale < 0.7;
  for (const s of [-1, 1]) {
    if (look.eyes === 'smile') k.add(tube(arc(8, t => onHead(s * 0.38 + t * 0.15, 1.6 - 0.075 * (1 - t * t), 1.012)), 0.0095, 5), dark);
    else {
      const e = onHead(s * 0.37, 1.6, 0.985); k.add(ball(look.eye || 0.0285, 12, 9), dark, ...e, { ry: s * 0.37, sx: 0.95, sy: 1.35, sz: 0.62 });
      const h = onHead(s * 0.37 - 0.036, 1.548, 1.055); k.add(ball(0.0092, 7, 5), mt(0xffffff, 0.3, { e: 0.5 }), ...h);
    }
    k.add(tube(arc(6, t => onHead(s * 0.38 + t * 0.15, (old ? 1.28 : 1.3) - 0.035 * (1 - t * t) - t * s * (look.worry ? -0.05 : 0.015), 1.012 + (old ? 0.01 : 0))), t => (look.brow || (old ? 0.016 : 0.0105)) * (0.55 + 0.45 * Math.sin(t * PI)), 6, { flat: 0.6 }), brow);
    blush(k, s * 0.66, 1.86, 0.2, 0.16, skin, look.cheek ?? 0xec7f6c);
    const E = look.ear || 1; k.add(ball(0.05 * E, 10, 8), skin, s * 0.262, -0.02, -0.012, { sx: 0.5, sy: 1.15, sz: 0.82, ry: s * 0.25 }); k.add(ball(0.028 * E, 8, 6), tone(skin, 0.86), s * (0.262 + 0.017 * E), -0.02, 0.0, { sx: 0.35, sy: 1.15, sz: 0.8, ry: s * 0.25 });
  }
  const no = onHead(0, 1.74, 1.0); k.add(ball(look.nose || (old ? 0.034 : 0.024), 10, 8), mt(new THREE.Color(skin.c).lerp(new THREE.Color(0xe58a72), 0.3).getHex(), 0.5), ...no, { sx: 1.12, sy: 0.86, sz: 0.85 });
  const beard = look.beard;
  if (!beard) {
    if (small || look.prop === 1) {   // 開口笑
      const g = surf(12, 5, (u, v) => { const x = (u * 2 - 1), y = (1 - x * x) * v; return onHead(x * 0.15, 1.985 + y * 0.13, 1.006 + 0.004 * Math.sin(v * PI)); }); k.add(g, mt(0x7c2f2a, 0.5));
      k.add(tube(arc(6, t => onHead(t * 0.12, 2.0 + 0.012 * (1 - t * t), 1.012)), 0.0085, 4, { flat: 0.6 }), P.white);
    } else k.add(tube(arc(8, t => onHead(t * 0.13, 2.02 + 0.05 * (1 - t * t), 1.01)), 0.0072, 5), mt(0x8a3f34, 0.5));
  } else {   // 鬍子
    const B = tone(H, 1.08); for (const s of [-1, 1]) k.add(tube([[s * 0.008, -0.085, 0.258], [s * 0.06, -0.102, 0.256], [s * 0.115, -0.09, 0.232], [s * 0.15, -0.058, 0.2]], t => 0.024 * Math.max(0.1, Math.sin(PI * Math.min(1, t * 0.8 + 0.2))), 8, { curve: true, flat: 0.75 }), B);
    k.add(beardShape(0.2, -0.29), B);
  }
  if (look.tash) { for (const s of [-1, 1]) k.add(tube([[s * 0.012, -0.09, 0.262], [s * 0.055, -0.098, 0.26], [s * 0.09, -0.115, 0.245]], t => 0.011 * (1 - t * 0.75), 6, { curve: true, flat: 0.8 }), H); k.add(lathe([[0, 0], [0.014, 0.02], [0.024, 0.05], [0.018, 0.075], [0, 0.08]], 8), H, 0, -0.262, 0.205, { sz: 0.7, rx: -0.12 }); }
  if (look.glasses) { const g = mt(0x3a3230, 0.3); for (const s of [-1, 1]) { const c = onHead(s * 0.37, 1.6, 1.09); k.add(tube(arc(16, t => [Math.cos(t * PI) * 0.058, Math.sin(t * PI) * 0.056, 0]), 0.0065, 5, { caps: false }), g, ...c, { ry: s * 0.32 }); k.add(tube([[s * 0.15, 0.0, 0.245], [s * 0.235, 0.005, 0.15], [s * 0.272, 0.01, 0.02]], 0.0055, 4, { curve: true }), g); } k.add(tube([[-0.036, 0.0, 0.274], [0, 0.008, 0.279], [0.036, 0.0, 0.274]], 0.0055, 4), g); }
}
// 長鬍子：從兩邊鬢角包過下巴，往下收成一個尖。W＝最寬處的一半，yb＝尖端高度
function beardShape(W, yb) {
  const wide = curve1([[0, 1.04], [0.25, 1], [0.5, 0.84], [0.76, 0.5], [1, 0.05]]);
  return surf(34, 11, (u, v) => {
    const a = lerp(-1.95, 1.95, u), s = Math.sin(a), side = Math.abs(a / 1.95) ** 2.4, tuck = 1 - 0.13 * (1 - sm(0, 0.14, v)), g = 1 + 0.035 * Math.sin(a * 9 + v * 2.2) * sm(0.08, 0.4, v);
    const D = lerp(0.215, 0.055, v), front = lerp(0.268, 0.215, v) + 0.03 * Math.sin(v * PI), w = wide(v) * W * 1.04 * g * tuck;
    return [s * w, lerp(-0.125 + 0.165 * side, yb + 0.05 * side, v) - 0.012 * Math.cos(a * 5) * v * (1 - v) * 4, (front - D) + Math.cos(a) * D * g * tuck];
  }, { axis: true });
}

// ---------- 帽子 ----------
function hatOn(k, look) {
  if (look.hat === 'cap') {
    const m = mt(look.hatColor, 0.8, { d: CLOTH }), kind = look.hatKind;
    if (kind === 'straw' || kind === 'sun') {
      const s = kind === 'straw' ? P.straw : m, b = kind === 'straw' ? mt(0x7a3f2a, 0.8) : tone(m, 0.7);
      k.add(lathe([[0.268, 0.1], [0.275, 0.13], [0.262, 0.24], [0.21, 0.31], [0.1, 0.335], [0, 0.337]], 24), s, 0, 0, -0.01); k.add(lathe([[0.279, 0.105], [0.283, 0.115], [0.279, 0.165], [0.27, 0.17]], 24), b, 0, 0, -0.01);
      k.add(surf(28, 3, (u, v) => { const a = u * TAU, r = lerp(0.262, 0.43, v); return [Math.sin(a) * r, 0.108 - 0.035 * v - 0.02 * Math.cos(2 * a) * v, Math.cos(a) * r - 0.01]; }, { flip: false }), s); k.add(surf(28, 3, (u, v) => { const a = u * TAU, r = lerp(0.262, 0.43, v); return [Math.sin(a) * r, 0.098 - 0.035 * v - 0.02 * Math.cos(2 * a) * v, Math.cos(a) * r - 0.01]; }, { flip: true }), tone(s, 0.72));
      k.add(tube(arc(28, t => { const a = t * PI; return [Math.sin(a) * 0.43, 0.068 - 0.02 * Math.cos(2 * a), Math.cos(a) * 0.43 - 0.01]; }), 0.008, 5, { caps: false }), tone(s, 0.88));
    } else {
      k.add(surf(24, 7, (u, v) => { const az = u * TAU; return onHead(az, Math.max(0.001, v * lerp(1.32, 1.22, sm(0, 1, Math.cos(az)))), 1.13 - 0.03 * sm(0.9, 1, v)); }), m);
      k.add(surf(16, 3, (u, v) => { const a = lerp(-0.86, 0.86, u), r = lerp(0, 0.155, v) * Math.cos(a * 1.05) ** 0.35; return [Math.sin(a) * (0.284 + r * 0.55), 0.092 - 0.028 * v - 0.05 * Math.sin(a) ** 2 * v, Math.cos(a) * 0.272 + r]; }), tone(m, 0.88)); k.add(surf(16, 3, (u, v) => { const a = lerp(-0.86, 0.86, u), r = lerp(0, 0.155, v) * Math.cos(a * 1.05) ** 0.35; return [Math.sin(a) * (0.284 + r * 0.55), 0.08 - 0.028 * v - 0.05 * Math.sin(a) ** 2 * v, Math.cos(a) * 0.272 + r]; }, { flip: true }), tone(m, 0.6));
      k.add(ball(0.016, 8, 5), m, 0, 0.3, 0); k.add(slab(rrect(0.085, 0.055, 0.02, 3), 0.008, 0.003), P.white, 0, 0.17, 0.262, { rx: -0.42 });
    }
  } else if (look.hat === 'helmet') {   // 機車安全帽
    const m = mt(look.prop ? 0xf1efe8 : 0x3d6fb4, 0.14), d = mt(0x2a2d33, 0.3);
    k.add(surf(28, 11, (u, v) => { const az = u * TAU, c = Math.cos(az), L = c > 0 ? lerp(1.98, 1.12, sm(0.32, 0.62, c)) : 2.05; return onHead(az, Math.max(0.001, v * L), 1.2 - 0.06 * sm(0.9, 1, v)); }), m);
    k.add(tube(arc(20, t => { const az = t * 1.24, c = Math.cos(az); return onHead(az, lerp(1.98, 1.12, sm(0.32, 0.62, c)), 1.17); }), 0.014, 6), d);
    k.add(surf(16, 3, (u, v) => { const a = lerp(-0.8, 0.8, u); return [Math.sin(a) * (0.31 + 0.02 * v), 0.135 + 0.05 * v, Math.cos(a) * (0.3 + 0.075 * v)]; }, { axis: true }), mt(0x6fa9c4, 0.08)); k.add(tube(arc(24, t => { const az = t * PI + PI; return onHead(az, 0.75 + 0.05 * Math.cos(az), 1.206); }), 0.011, 5, { caps: false, flat: 2 }), mt(look.prop === 1 ? 0xe07b34 : 0xc8423a, 0.3));
  } else if (look.hat === 'tao') {
    const m = mt(0x23232a, 0.7, { d: CLOTH }), gold = P.gold;
    if (look.old) {   // 高功法師：盤髮、金冠、橫簪
      k.add(ball(0.09, 14, 9), mt(look.hair, 0.5), 0, 0.29, -0.02); k.add(lathe([[0.075, 0], [0.105, 0.008], [0.108, 0.03], [0.1, 0.035], [0.118, 0.12], [0.112, 0.122], [0.092, 0.045], [0, 0.045]], 20), gold, 0, 0.25, -0.02);
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; k.box(0.014, 0.085, 0.01, m, Math.sin(a) * 0.112, 0.335, Math.cos(a) * 0.112 - 0.02, { ry: a, rx: 0.12 }); } k.add(tube([[-0.2, 0.33, -0.02], [0.2, 0.33, -0.02]], 0.0085, 6), gold); k.add(ball(0.022, 8, 6), gold, -0.2, 0.33, -0.02); k.add(ball(0.014, 8, 6), gold, 0.2, 0.33, -0.02); k.add(ball(0.022, 10, 7), mt(0x2f9a63, 0.15), 0, 0.31, 0.09);
    } else if (look.carry === 'bell') {   // 徒弟：圓頂小帽
      k.add(surf(24, 7, (u, v) => onHead(u * TAU, Math.max(0.001, v * 1.24), 1.12)), m); k.add(tube(arc(24, t => onHead(t * PI, 1.2, 1.115)), 0.024, 7, { caps: false }), tone(m, 1.35)); k.add(ball(0.05, 12, 8), m, 0, 0.32, 0);
    } else {   // 方形道帽：上寬下窄，前面一塊白玉
      k.add(tube(arc(24, t => onHead(t * PI, 1.18, 1.1)), 0.034, 7, { caps: false }), tone(m, 1.3)); k.add(surf(24, 3, (u, v) => onHead(u * TAU, Math.max(0.001, v * 1.2), 1.07)), m);
      const h = 0.21, a = 0.225, b = 0.27; k.add(slab([[-a, 0], [a, 0], [b, h], [-b, h]], 0.42, 0.018), m, 0, 0.13, -0.01, { rx: -0.05 }); k.add(slab(rrect(0.075, 0.052, 0.014, 3), 0.016, 0.005), mt(0xe9f1e4, 0.15), 0, 0.128, 0.292, { rx: -0.2 });
    }
  } else if (look.hat === 'tall') {   // 七爺八爺的高帽
    const w = look.hatColor > 0x808080, m = mt(w ? 0xf3f0e8 : 0x26262b, 0.75, { d: CLOTH }), t = w ? mt(0xd8d2c4, 0.6) : P.gold, h = w ? 0.62 : 0.5;
    k.add(lathe([[0.272, 0.075], [0.282, 0.085], [0.275, 0.13], [0.222, h * 0.9], [0.205, h + 0.05], [0.19, h + 0.075], [0, h + 0.085]], 24), m, 0, 0, -0.01, { sz: 0.94 }); k.add(tube(arc(24, q => [Math.sin(q * PI) * 0.284, 0.095, Math.cos(q * PI) * 0.267 - 0.01]), 0.016, 6, { caps: false }), t);
    for (const s of [-1, 1]) k.add(tube([[s * 0.005, h + 0.06, 0.185], [s * 0.05, 0.36, 0.226], [s * 0.16, 0.2, 0.215], [s * 0.25, 0.14, 0.12]], 0.007, 5, { curve: true }), t);
    k.add(ball(0.035, 12, 9), mt(0xc22f27, 0.15), 0, 0.165, 0.256, { sz: 0.6 }); k.add(tube(arc(14, q => [Math.cos(q * PI) * 0.045, 0.165 + Math.sin(q * PI) * 0.045, 0.255]), 0.008, 5, { caps: false }), P.gold);
  }
}

// ---------- 手、腳 ----------
const HAND = [0.084, -0.41, 0.036];
function hand(k, s, skin, [x, y, z] = HAND) {
  k.add(ball(0.056, 11, 8), skin, s * x, y, z, { sx: 0.82, sy: 1.06, sz: 0.98 }); k.add(ball(0.024, 8, 6), skin, s * (x - 0.036), y + 0.012, z + 0.034, { sy: 1.35 });
}
function armKit(s, sleeve, skin, { len = 'short', cuff = null, wide = 0, trim = null } = {}) {
  const k = new Kit(), pts = [[-s * 0.016, -0.004, 0], [s * 0.04, -0.09, 0], [s * 0.076, -0.23, 0.012], [s * 0.084, -0.362, 0.03]];
  if (len === 'wide') {   // 道袍、官袍的大袖子
    const path = t => [s * lerp(-0.02, 0.1, sm(0, 0.85, t)), lerp(0.045, -0.37, t), 0.028 * t];
    k.add(surf(18, 7, (u, v) => { const a = u * TAU, c = path(v), q = 1 - clamp(v / 0.2), r = lerp(0.08, 0.118 + wide, v ** 1.3) * Math.sqrt(Math.max(0.0004, 1 - q * q)); return [c[0] + Math.sin(a) * r * 0.86, c[1] - Math.max(0, -Math.cos(a)) * 0.05 * v * v, c[2] + Math.cos(a) * r * (1 + 0.28 * v)]; }, { wu: 0.6 }), sleeve);
    const e = path(1), R = 0.118 + wide, rim = tube(arc(18, t => { const a = t * PI; return [e[0] + Math.sin(a) * R * 0.86, e[1] - Math.max(0, -Math.cos(a)) * 0.05, e[2] + Math.cos(a) * R * 1.28]; }), 0.017, 6, { caps: false }); k.add(rim, trim || sleeve);
    k.add(surf(14, 1, (u, v) => { const a = u * TAU; return [e[0] + Math.sin(a) * R * 0.84 * v, e[1] + 0.03 * (1 - v) - Math.max(0, -Math.cos(a)) * 0.05 * v, e[2] + Math.cos(a) * R * 1.25 * v]; }, { flip: true }), tone(sleeve, 0.45)); hand(k, s, skin, [0.1, -0.425, 0.045]);
    return k;
  }
  k.add(ball(0.073, 12, 8), sleeve, -s * 0.012, -0.006, 0, { sx: 1.0, sy: 0.92 });
  if (len === 'long') { k.add(tube(pts, t => lerp(0.076, 0.058, t), 11, { curve: true, steps: 7 }), sleeve); k.add(tube(arc(12, t => [s * 0.084 + Math.sin(t * PI) * 0.056, -0.358, 0.03 + Math.cos(t * PI) * 0.056]), 0.012, 5, { caps: false }), cuff || tone(sleeve, 0.82)); }
  else {
    k.add(tube([[s * 0.04, -0.08, 0], [s * 0.072, -0.2, 0.006], [s * 0.084, -0.37, 0.032]], t => lerp(0.052, 0.044, t), 10, { curve: true, steps: 5 }), skin);
    k.add(tube([[-s * 0.014, -0.004, 0], [s * 0.038, -0.085, 0], [s * 0.066, -0.172, 0.004]], t => lerp(0.073, 0.081, t), 11, { curve: true, steps: 5, caps: false }), sleeve); k.add(tube(arc(14, t => [s * 0.068 + Math.sin(t * PI) * 0.078, -0.172 + s * Math.sin(t * PI) * 0.018, 0.004 + Math.cos(t * PI) * 0.078]), 0.0095, 5, { caps: false }), cuff || tone(sleeve, 0.84)); k.add(surf(12, 1, (u, v) => [s * 0.068 + Math.sin(u * TAU) * 0.077 * v, -0.169 + s * Math.sin(u * TAU) * 0.018 * v, 0.004 + Math.cos(u * TAU) * 0.077 * v], { flip: false }), tone(sleeve, 0.45));
  }
  hand(k, s, skin);
  return k;
}
function shoe(k, look, skin, robe = false) {
  const y = -0.5, z = 0.035;
  if (look.shoes === 'slipper' && !robe) {   // 藍白拖
    k.add(slab(rrect(0.124, 0.24, 0.058, 4), 0.028, 0.006), P.white, 0, y + 0.014, z, { rx: -HP }); k.add(soft(0.1, 0.06, 0.2, 0.028, 2, 0.006), skin, 0, y + 0.056, z - 0.002); k.add(surf(12, 2, (u, v) => { const a = lerp(-HP, HP, u); return [Math.sin(a) * 0.062, y + 0.024 + Math.cos(a) * 0.075, z + lerp(0.005, 0.075, v) - 0.0]; }, { axis: true }), mt(0x3f7fc0, 0.5));
    return;
  }
  const m = robe || look.shoes === 'leather' ? mt(robe ? 0x26252a : 0x4a2f22, robe ? 0.8 : 0.28) : mt([0xe9e4d8, 0x3f5f8f, 0xb8483c][look.prop], 0.7, { d: CLOTH });
  k.add(soft(0.13, 0.095, 0.225, 0.044, 3, 0.008), m, 0, y + 0.068, z); k.add(slab(rrect(0.138, 0.24, 0.062, 4), 0.026, 0.005), robe ? mt(0xe9e4d8, 0.6) : look.shoes === 'leather' ? mt(0x2a2220, 0.5) : P.white, 0, y + 0.014, z, { rx: -HP });
  if (!robe && look.shoes === 'sneaker') { k.add(soft(0.11, 0.05, 0.07, 0.024, 2), P.white, 0, y + 0.052, z + 0.086); for (const q of [0.01, 0.036]) k.add(tube([[-0.036, y + 0.112 - q * 0.6, z + q], [0.036, y + 0.112 - q * 0.6, z + q]], 0.0055, 4), P.white); }
}
function legKit(s, look, pants, skin) {
  const k = new Kit(), kind = look.legs, robe = look.top === 'tao' || look.top === 'robe';
  if (robe) { k.add(cyl(0.062, 0.07, 0.4, 10), mt(0xe9e4d8, 0.9, { d: CLOTH }), 0, -0.44, 0); shoe(k, look, skin, true); return k; }
  if (kind === 'long') { k.add(lathe([[0, -0.43], [0.08, -0.43], [0.09, -0.42], [0.091, -0.38], [0.083, -0.3], [0.094, -0.1], [0.106, 0.02], [0.095, 0.075], [0, 0.09]], 14), pants, 0, 0, 0, { sz: 1.0 }); k.add(tube(arc(12, t => [Math.sin(t * PI) * 0.089, -0.415, Math.cos(t * PI) * 0.089]), 0.0085, 5, { caps: false }), tone(pants, 0.8)); }
  else {
    k.add(lathe([[0.034, -0.44], [0.044, -0.43], [0.049, -0.33], [0.053, -0.2], [0.056, -0.08], [0, -0.06]], 11), skin);
    if (kind === 'short') { k.add(lathe([[0, -0.2], [0.098, -0.2], [0.108, -0.195], [0.109, -0.1], [0.108, 0.02], [0.095, 0.075], [0, 0.09]], 14), pants); k.add(tube(arc(12, t => [Math.sin(t * PI) * 0.107, -0.192, Math.cos(t * PI) * 0.107]), 0.008, 5, { caps: false }), tone(pants, 0.8)); }
    if (look.shoes !== 'slipper') k.add(lathe([[0.046, -0.45], [0.053, -0.44], [0.055, -0.37], [0.058, -0.36], [0.056, -0.345], [0.046, -0.345]], 11), P.white);
  }
  shoe(k, look, skin);
  return k;
}

// ---------- 身體 ----------
const TORSO = [[0.49, 0.222], [0.54, 0.23], [0.66, 0.236], [0.8, 0.234], [0.9, 0.226], [0.965, 0.2], [1.02, 0.146], [1.06, 0.09]];
const buttons = (k, m, ys, r, z = 0.84) => { const f = curve1(TORSO); for (const y of ys) k.add(ball(0.012, 8, 5), m, 0, y, f(y) * r * z + 0.004, { sz: 0.6 }); };
function collar(k, m, open = 0.3, w = 0.05) {   // 襯衫領：左右兩片翻領
  k.add(ring(1.03, 0.118, 0.018, { a0: open, a1: TAU - open, flat: 1.7, sz: 0.92, drop: 0.012 }), m);
  for (const s of [-1, 1]) k.add(slab([[0, 0], [s * 0.075, 0.03], [s * 0.088, -0.022], [s * 0.034, -0.062]], 0.014, 0.004), m, s * 0.012, 1.012, 0.125, { rx: -0.62, ry: s * 0.24 });
}
function robeShape(k, m, trim, { hem = 0.13, top = 1.055, belt = null, flare = 0.3, inner = 0xf1ece0 } = {}) {
  const pts = [[hem, flare], [hem + 0.16, flare * 0.955], [0.5, 0.262], [0.66, 0.24], [0.8, 0.236], [0.93, 0.213], [1.0, 0.168], [top, 0.098]], w = (a, v) => 1 + 0.03 * Math.sin(a * 7 + 0.6) * (1 - v) ** 2.2, f = curve1(pts);
  k.add(barrel(pts, { nu: 28, nv: 13, wave: w }), m); k.add(barrel([[hem, flare * 1.012], [hem + 0.055, flare * 1.004]], { nu: 28, nv: 1, wave: (a) => 1 + 0.03 * Math.sin(a * 7 + 0.6) }), trim);
  k.add(surf(20, 1, (u, v) => { const a = u * TAU; return [Math.sin(a) * flare * v, hem + 0.02 * (1 - v), Math.cos(a) * flare * 0.84 * v]; }, { flip: true }), tone(m, 0.4));
  // 交領：右衽，裡面露出一點白
  k.add(slab([[-0.075, 1.075], [0.075, 1.075], [0.0, 0.93]], 0.02, 0.004), mt(inner, 0.9, { d: CLOTH }), 0, 0, 0.118, { rx: -0.32, order: 'XYZ' });
  const on = (x, y, k2 = 1.03) => { const r = f(y) * k2, a = Math.asin(clamp(x / r, -0.95, 0.95)); return [x, y, Math.cos(a) * r * 0.84]; };
  for (const s of [1, -1]) k.add(tube([[s * 0.06, 1.095, -0.02], [s * 0.1, 1.06, 0.06], on(s * 0.05, 0.97), on(-s * 0.02, 0.86), on(-s * 0.13, 0.7)].slice(0, s > 0 ? 5 : 4), 0.022, 6, { curve: true, flat: 0.5 }), trim); k.add(ring(1.09, 0.085, 0.016, { a0: 0.7, a1: TAU - 0.7, sz: 0.95 }), trim);
  if (belt) { k.add(barrel([[0.6, 0.252], [0.63, 0.258], [0.665, 0.252]], { nu: 26, nv: 2 }), belt); }
  return { f, on };
}
// 雲紋：兩個捲捲加一條尾巴
export const cloud = (k, m, x, y, z, s = 1, ry = 0, rx = 0) => { for (const q of [-1, 1]) k.add(tube([[q * 0.006, 0, 0], [q * 0.03, 0.026, 0], [q * 0.062, 0.014, 0], [q * 0.054, -0.012, 0], [q * 0.036, -0.004, 0]], 0.0048, 4, { curve: true, steps: 10 }), m, x, y, z, { s, ry, rx }); k.add(tube([[-0.085, -0.024, 0], [-0.03, -0.018, 0], [0.03, -0.018, 0], [0.085, -0.024, 0]], 0.0042, 4, { curve: true, steps: 6 }), m, x, y, z, { s, ry, rx }); };
function bagua(k, x, y, z, r = 0.075) {   // 八卦＋太極
  const oct = q => Array.from({ length: 8 }, (_, i) => [Math.sin((i + 0.5) / 8 * TAU) * q, Math.cos((i + 0.5) / 8 * TAU) * q]);
  k.add(slab(oct(r), 0.014, 0.004), P.gold, x, y, z); k.add(slab(oct(r * 0.86), 0.016, 0.002), mt(0x7d1f1a, 0.6), x, y, z);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const a = i / 8 * TAU, q = r * (0.56 + j * 0.095); k.box(r * 0.3, r * 0.045, 0.004, P.gold, x + Math.sin(a) * q, y + Math.cos(a) * q, z + 0.0095, { rz: -a, r: 0.001 }); }
  k.add(slab(Array.from({ length: 18 }, (_, i) => [Math.cos(i / 18 * TAU) * r * 0.42, Math.sin(i / 18 * TAU) * r * 0.42]), 0.02, 0.002), P.white, x, y, z);
  const half = []; for (let i = 0; i <= 10; i++) { const a = HP + i / 10 * PI; half.push([Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42]); } for (let i = 0; i <= 6; i++) { const a = -HP + i / 6 * PI; half.push([Math.cos(a) * r * 0.21, Math.sin(a) * r * 0.21 - r * 0.21]); } for (let i = 1; i < 6; i++) { const a = -HP - i / 6 * PI; half.push([Math.cos(a) * r * 0.21, Math.sin(a) * r * 0.21 + r * 0.21]); }
  k.add(slab(half, 0.004, 0.001), P.black, x, y, z + 0.0115); for (const s of [-1, 1]) k.add(cyl(r * 0.065, r * 0.065, 0.004, 8, 0), s > 0 ? P.black : P.white, x + (s > 0 ? 0 : 0), y + s * r * 0.21, z + 0.0105 + (s > 0 ? 0 : 0.003), { rx: HP });
}
function bodyKit(look, S, pants, skin) {
  const k = new Kit(), g = look.girth ?? 1, W = P.white, line = tone(S, 0.72), top = look.top;
  k.add(cyl(0.082, 0.078, 0.1, 12, 0), skin, 0, 1.01, 0);
  if (top === 'tao' || top === 'robe') {
    const tao = top === 'tao', trim = tao ? (look.old ? P.gold : look.carry === 'bell' ? tone(S, 0.72) : mt(0x26252a, 0.85, { d: CLOTH })) : look.hatColor > 0x808080 ? mt(0xcfd6dc, 0.8, { d: CLOTH }) : P.gold;
    const { on } = robeShape(k, S, trim, { belt: tao ? (look.old ? null : mt(0x26252a, 0.85, { d: CLOTH })) : look.hatColor > 0x808080 ? mt(0xe9e4d8, 0.8, { d: CLOTH }) : mt(0x1c1b1f, 0.6), flare: look.hatColor < 0x808080 && !tao ? 0.33 : 0.3, hem: look.hat === 'tall' ? 0.09 : 0.13 });
    if (tao && look.old) {   // 法衣：八卦、雲紋
      const b = on(0, 0.79, 1.06); bagua(k, 0, 0.79, b[2] + 0.012, 0.092); for (const [x, y] of [[-0.13, 0.42], [0.13, 0.42], [0, 0.3], [-0.19, 0.6], [0.19, 0.6]]) { const q = on(x, y, 1.035); cloud(k, P.gold, ...q, 0.85, Math.asin(clamp(x / 0.27, -1, 1)) * 1.1); }
      for (const s of [-1, 1]) k.add(tube([on(s * 0.085, 0.66, 1.03), on(s * 0.09, 0.4, 1.02), on(s * 0.1, 0.2, 1.02)], 0.009, 5, { curve: true }), P.gold); for (const a of [2.3, 3.14, 3.98]) { const r = 0.292; cloud(k, P.gold, Math.sin(a) * r, 0.3, Math.cos(a) * r * 0.85, 0.95, a); }
      const c = on(0, 0.88, 1.0); bagua(k, 0, 0.84, -c[2] - 0.035, 0.1);
    } else if (tao) { k.add(slab([[-0.035, 0], [0.035, 0], [0.05, -0.34], [-0.05, -0.34]], 0.01, 0.003), trim, 0.02, 0.62, 0.232, { rx: -0.13 }); k.add(ball(0.026, 8, 6), trim, 0.02, 0.632, 0.225, { sz: 0.6 }); }
    else if (look.hatColor < 0x808080) { for (const s of [-1, 1]) k.add(tube([on(s * 0.03, 0.6, 1.03), on(s * 0.05, 0.4, 1.02), on(s * 0.06, 0.16, 1.02)], 0.007, 5, { curve: true }), P.gold); }
    return k;
  }
  // 褲頭、屁股
  k.add(barrel([[0.4, 0.06], [0.425, 0.16], [0.47, 0.213], [0.56, 0.218], [0.6, 0.2]], { k: g, nv: 5 }), top === 'dress' ? S : pants);
  const f = curve1(TORSO), at = (x, y, q = 1.02) => { const r = f(y) * g * q, a = Math.asin(clamp(x / r, -0.98, 0.98)); return [x, y, Math.cos(a) * r * 0.84]; };
  const shell = (m, q = 1, gap = 0, from = 0) => k.add(barrel(TORSO.map(([y, r]) => [y + from * (1 - (y - 0.49) / 0.565), r * q]), { k: g, a0: gap, a1: TAU - gap, nu: gap ? 24 : 20 }), m);
  const under = (y = 0.497, r = 0.218) => k.add(surf(18, 1, (u, v) => [Math.sin(u * TAU) * r * g * v, y, Math.cos(u * TAU) * r * g * 0.84 * v], { flip: true }), tone(S, 0.4));
  if (top === 'dress' || top === 'blouse') {
    shell(S); const hem = top === 'dress' ? 0.27 : 0.46, fl = top === 'dress' ? 0.3 : 0.252, wv = (a, v) => 1 + 0.035 * Math.sin(a * 9) * (1 - v) ** 1.5;
    k.add(barrel([[hem, fl], [hem + 0.1, fl * 0.95], [0.6, 0.238], [0.69, 0.22]], { k: g, nu: 30, nv: 6, wave: wv }), S); under(hem + 0.01, fl * 0.96); k.add(ring(hem + 0.012, fl * g * 1.004, 0.009, { n: 28 }), W);
    k.add(barrel([[0.67, 0.236], [0.69, 0.241], [0.715, 0.236]], { k: g, nv: 2 }), look.prop ? line : W); const c = look.prop === 2 ? line : W;   // 圓領片
    for (const s of [-1, 1]) k.add(surf(10, 3, (u, v) => { const a = s * lerp(0.08, 1.7, u), r = lerp(0.1, 0.196, v), y = lerp(1.055, 0.978, v); return [Math.sin(a) * r, y - 0.03 * Math.cos(a) * v, Math.cos(a) * r * 0.9 + 0.012]; }), c); k.add(ball(0.013, 8, 6), look.prop ? P.gold : line, 0, 1.0, 0.142);
    if (top === 'blouse') buttons(k, W, [0.9, 0.81, 0.6], 1.03 * g);
    for (let i = 0; i < 26 && look.prop !== 1; i++) { const a = i * TAU * 0.7549, y = 0.3 + (i * 0.5698 % 1) * 0.64; if (y < hem + 0.04) continue; const r = (y < 0.66 ? lerp(fl, 0.236, clamp((y - hem) / (0.66 - hem))) : f(y)) * g * 1.012; k.add(ball(0.016, 6, 3, 0, 0.5, 0.006), i % 3 ? W : mt(0xf0c566, 0.8), Math.sin(a) * r, y, Math.cos(a) * r * 0.84, { ry: a, rx: HP }); }
    return k;
  }
  if (top === 'open' || top === 'vest' || top === 'jacket') {   // 外搭：裡面一件白的
    const gap = top === 'jacket' ? 0.1 : 0.42, inner = top === 'vest' && look.prop === 0 ? mt(0xf0d9a8, 0.95, { d: CLOTH }) : mt(0xf1ece0, 0.95, { d: CLOTH });
    k.add(barrel(TORSO, { k: g * 0.985 }), inner); shell(S, 1.05, gap); under(); k.add(ring(1.045, 0.098, 0.014, { sz: 0.92, drop: 0.02 }), inner);
    for (const s of [-1, 1]) { const e = Array.from({ length: 7 }, (_, i) => { const y = lerp(0.5, 1.03, i / 6), r = f(y) * g * 1.055; return [Math.sin(s * gap) * r, y, Math.cos(gap) * r * 0.84 + 0.002]; }); k.add(tube(e, top === 'jacket' ? 0.011 : 0.013, 6, { flat: 0.7 }), top === 'jacket' ? P.metal : tone(S, 0.86)); }
    k.add(ring(0.498, 0.23 * g, 0.012, { a0: gap, a1: TAU - gap }), line); if (top === 'open') collar(k, tone(S, 0.92), 0.55); else if (top === 'jacket') k.add(ring(1.045, 0.112, 0.024, { a0: 0.35, a1: TAU - 0.35, flat: 1.4, sz: 0.94 }), line);
    if (top !== 'open') for (const s of [-1, 1]) { const q = at(s * 0.135, 0.63, 1.06); k.add(soft(0.085, 0.085, 0.014, 0.006, 1), tone(S, 0.88), ...q, { ry: s * 0.68 }); }
    return k;
  }
  shell(S); under(); k.add(ring(0.496, 0.219 * g, 0.012), line);
  if (top === 'tee' || top === 'overall') {
    k.add(ring(1.036, 0.112, 0.016, { sz: 0.92, drop: 0.03 }), line);
    if (top === 'tee' && look.prop) { if (look.prop === 1) for (const y of [0.84, 0.76, 0.68]) k.add(ring(y, f(y) * g * 1.0, 0.0125, { n: 22, flat: 0.5 }), tone(W, 0.95)); else { const q = at(0, 0.8, 1.0); k.add(slab(rrect(0.13, 0.1, 0.03, 3), 0.008, 0.003), W, 0, 0.8, q[2] + 0.002, { rx: -0.05 }); k.add(ball(0.03, 10, 6), mt(0xe2ae3a, 0.7), 0, 0.8, q[2] + 0.004, { sz: 0.25 }); } }
    if (top === 'overall') {   // 吊帶工作褲
      k.add(barrel([[0.47, 0.217], [0.55, 0.234], [0.66, 0.244], [0.7, 0.243]], { k: g }), pants); k.add(ring(0.7, 0.243 * g, 0.009), tone(pants, 0.75));
      k.add(surf(12, 4, (u, v) => at(lerp(-0.12, 0.12, u) * (1 - 0.12 * v), lerp(0.68, 0.9, v), 1.055)), pants); k.add(soft(0.12, 0.085, 0.012, 0.005, 1), tone(pants, 0.86), ...at(0, 0.8, 1.075));
      for (const s of [-1, 1]) { k.add(tube([at(s * 0.095, 0.89, 1.06), at(s * 0.13, 0.97, 1.1), [s * 0.135, 1.045, 0], [s * 0.1, 0.96, -0.165], [s * 0.05, 0.75, -0.214]], 0.017, 5, { curve: true, flat: 0.45 }), pants); k.add(ball(0.014, 8, 5), P.brass, ...at(s * 0.095, 0.88, 1.085), { sz: 0.5 }); }
    }
    return k;
  }
  // 襯衫、POLO 衫
  collar(k, top === 'polo' ? line : tone(S, 0.94));
  if (top === 'polo') { buttons(k, W, [0.95, 0.9], 1.01 * g); k.add(surf(3, 4, (u, v) => at(lerp(-0.022, 0.022, u), lerp(0.86, 1.0, v), 1.012)), tone(S, 0.86)); }
  else { k.add(surf(3, 8, (u, v) => at(lerp(-0.019, 0.019, u), lerp(0.51, 1.0, v), 1.01)), tone(S, 0.92)); if (!look.tie) buttons(k, look.shirt > 0xd00000 ? mt(0x9a8f80, 0.5) : W, [0.93, 0.84, 0.75, 0.66, 0.57], 1.012 * g); const q = at(0.1, 0.83, 1.012); k.add(soft(0.075, 0.07, 0.01, 0.004, 1), tone(S, 0.9), ...q, { ry: 0.45 }); }
  if (look.tie) { const m = mt([0xa8362e, 0x2f4a7c, 0x4c6b4a][look.prop], 0.6, { d: CLOTH }); k.add(slab([[-0.018, 0], [0.018, 0], [0.026, 0.035], [-0.026, 0.035]], 0.022, 0.006), m, 0, 0.972, 0.152, { rx: -0.42 }); k.add(slab([[0, 0], [0.03, 0.045], [0.014, 0.27], [-0.014, 0.27], [-0.03, 0.045]], 0.012, 0.004), m, 0, 0.7, at(0, 0.82, 1.03)[2], { rx: -0.045 }); k.add(ring(0.556, 0.222 * g, 0.013, { flat: 1.8 }), P.black); k.box(0.04, 0.034, 0.012, P.brass, 0, 0.556, 0.222 * g * 0.84 + 0.012); }
  return k;
}

// 主人拜拜時手上的三炷香（原點在兩手中間，掛在身體上）
export const JOSS_AT = [0, 0.896, 0.381];
export function jossSticks() {
  const k = new Kit(), RED = mt(0xc23b4a, 0.7), INC = mt(0xb08a55, 0.85), TIP = mt(0xff8a3c, 0.5, { e: 3 });
  for (const i of [-1, 0, 1]) { const at = t => [i * (0.007 + t * 0.09), t, t * 0.24]; k.add(tube([at(-0.07), at(0.1)], 0.0042, 5), RED); k.add(tube([at(0.1), at(0.27)], 0.005, 5), INC); k.add(ball(0.008, 7, 5), TIP, ...at(0.272)); }
  return k;
}

// ---------- 手上、背上的東西：只是「傾向」，壞人也會拿工具箱偽裝 ----------
export const parcel = gift => {   // 放在地上的紙箱、禮盒（中心在原點）
  const k = new Kit(), RED = mt(0xc4372e, 0.5), G = P.gold;
  if (gift) { k.on(0.24, 0.17, 0.19, RED, 0, -0.11, 0, { r: 0.012 }); k.on(0.254, 0.045, 0.204, tone(RED, 0.85), 0, 0.055, 0, { r: 0.012 }); k.on(0.032, 0.215, 0.21, G, 0, -0.11, 0, { r: 0.004 }); k.on(0.26, 0.215, 0.032, G, 0, -0.11, 0, { r: 0.004 }); for (const s of [-1, 1]) k.add(tube([[0, 0, 0], [s * 0.05, 0.045, 0], [s * 0.085, 0.015, 0], [s * 0.045, -0.004, 0], [0, 0, 0]], 0.011, 6, { curve: true, flat: 0.5 }), G, 0, 0.108, 0, { ry: 0.5 }); k.add(ball(0.018, 8, 6), G, 0, 0.115, 0); return k; }
  k.box(0.36, 0.28, 0.3, P.card, 0, 0, 0, { r: 0.008 }); k.box(0.362, 0.006, 0.05, mt(0xe5cfa0, 0.35), 0, 0.139, 0); k.box(0.362, 0.07, 0.05, mt(0xe5cfa0, 0.35), 0, 0.106, 0, { r: 0.002 }); k.box(0.12, 0.08, 0.004, P.white, 0.06, 0.02, 0.151, { r: 0.001 }); for (let i = 0; i < 4; i++) k.box(0.08 - (i % 2) * 0.03, 0.006, 0.003, P.dark, 0.05 - (i % 2) * 0.012, 0.045 - i * 0.016, 0.1535, { r: 0.0005 }); for (const s of [-1, 1]) k.box(0.004, 0.03, 0.09, tone(P.card, 0.45), s * 0.18, 0.05, 0, { r: 0.001 });
  return k;
};
function carryKit(kind, look) {   // 回傳 [零件組, 掛在哪裡, 位置]
  const k = new Kit(), H = HAND;
  if (kind === 'box') return [parcel(false), 'body', [0, 0.78, 0.37]];
  if (kind === 'gift') { k.put(parcel(true), 0, -0.16, 0); k.add(tube([[-0.06, -0.05, 0], [-0.045, 0.0, 0], [0.045, 0.0, 0], [0.06, -0.05, 0]], 0.006, 5, { curve: true }), P.gold); return [k, 'armL', [-H[0], H[1] - 0.02, H[2]]]; }
  if (kind === 'toolbox') {
    const R = mt(0xc23a30, 0.35); k.on(0.15, 0.12, 0.33, R, 0, -0.24, 0, { r: 0.012 }); k.add(slab([[-0.075, 0], [0.075, 0], [0.05, 0.05], [-0.05, 0.05]], 0.33, 0.006), tone(R, 0.9), 0, -0.12, 0); k.on(0.156, 0.012, 0.336, P.dark, 0, -0.125, 0); for (const s of [-1, 1]) { k.box(0.02, 0.05, 0.012, P.metal, 0.078, -0.13, s * 0.1); k.add(tube([[0, -0.075, s * 0.1], [0, -0.01, s * 0.085]], 0.007, 5), P.metal); } k.add(tube([[0, -0.005, -0.09], [0, -0.005, 0.09]], 0.014, 7), P.dark);
    return [k, 'armR', [H[0], H[1] - 0.03, H[2]]];
  }
  if (kind === 'case') {
    const L = mt([0x5a3a28, 0x3a3634, 0x6b4a30][look.prop], 0.4, { d: SPECK }); k.add(soft(0.085, 0.25, 0.36, 0.02, 2), L, 0, -0.17, 0); k.box(0.09, 0.012, 0.365, tone(L, 0.6), 0, -0.1, 0); for (const s of [-1, 1]) k.box(0.012, 0.04, 0.03, P.brass, 0.045, -0.1, s * 0.1); k.add(tube([[0, -0.045, -0.06], [0, 0.0, -0.045], [0, 0.0, 0.045], [0, -0.045, 0.06]], 0.011, 6, { curve: true }), tone(L, 0.7));
    return [k, 'armR', [H[0], H[1] - 0.025, H[2]]];
  }
  if (kind === 'bag') {
    const B = mt([0x4a5a48, 0x3a4658, 0x7a4a34][look.prop], 0.85, { d: CLOTH }), d = tone(B, 0.72); k.add(soft(0.31, 0.37, 0.16, 0.06, 3, 0.012), B, 0, 0, 0); k.add(soft(0.23, 0.17, 0.05, 0.022, 2, 0.006), d, 0, -0.08, -0.092); k.add(soft(0.29, 0.1, 0.15, 0.045, 2), d, 0, 0.155, -0.01); k.box(0.03, 0.06, 0.01, P.brass, 0, 0.0, -0.118);
    for (const s of [-1, 1]) k.add(tube([[s * 0.1, 0.13, 0.06], [s * 0.13, 0.225, 0.2], [s * 0.15, 0.15, 0.415], [s * 0.165, 0.0, 0.42], [s * 0.2, -0.12, 0.25], [s * 0.13, -0.14, 0.06]], 0.02, 6, { curve: true, flat: 0.45, steps: 14 }), d); k.add(tube([[-0.03, 0.2, -0.01], [-0.02, 0.24, -0.01], [0.02, 0.24, -0.01], [0.03, 0.2, -0.01]], 0.008, 5, { curve: true }), d);
    return [k, 'body', [0, 0.82, -0.275]];
  }
  if (kind === 'sword') {   // 桃木劍
    const w = mt(0xa8683a, 0.45, { d: WOOD }); k.add(slab([[-0.02, 0], [0.02, 0], [0.026, 0.1], [0.024, 0.46], [0, 0.55], [-0.024, 0.46], [-0.026, 0.1]], 0.014, 0.006), w, 0, 0.08, 0); k.add(slab([[-0.05, 0], [0.05, 0], [0.036, 0.034], [-0.036, 0.034]], 0.03, 0.008), tone(w, 0.8), 0, 0.05, 0); k.add(cyl(0.015, 0.015, 0.12, 8), tone(w, 0.65), 0, -0.06, 0); k.add(ball(0.022, 8, 6), tone(w, 0.8), 0, -0.07, 0); for (let i = 0; i < 3; i++) k.box(0.012, 0.05, 0.002, mt(0xc4372e, 0.7), 0, 0.2 + i * 0.09, 0.0085, { r: 0.0005 }); k.add(tube([[0, -0.085, 0], [0.01, -0.13, 0.01], [0.004, -0.2, 0.012]], t => 0.005 + t * 0.012, 6), mt(0xc4372e, 0.8));
    return [k, 'armR', [0.1, -0.43, 0.05], { rx: 1.1 }];
  }
  if (kind === 'bell') { k.add(lathe([[0.07, 0], [0.074, 0.006], [0.066, 0.03], [0.055, 0.085], [0.03, 0.11], [0.012, 0.118], [0.012, 0.13], [0, 0.13]], 16), P.brass, 0, -0.19, 0); k.add(cyl(0.068, 0.064, 0.004, 14, 0), P.dark, 0, -0.186, 0); k.add(ball(0.016, 8, 6), P.dark, 0, -0.194, 0); k.add(cyl(0.011, 0.013, 0.11, 8), P.redWood, 0, -0.06, 0); k.add(tube([[-0.028, 0.095, 0], [-0.024, 0.06, 0], [0, 0.05, 0], [0.024, 0.06, 0], [0.028, 0.095, 0]], 0.0065, 5, { curve: true }), P.brass); k.add(cyl(0.006, 0.003, 0.055, 6), P.brass, 0, 0.05, 0); return [k, 'armR', [0.1, -0.43, 0.05]]; }
  if (kind === 'mirror') { bagua(k, 0, 0, 0, 0.13); k.add(cyl(0.05, 0.05, 0.006, 18, 0.002), mt(0xeef4f6, 0.06, { m: 0.9 }), 0, 0, 0.012, { rx: HP }); k.add(cyl(0.012, 0.012, 0.12, 8), P.redWood, 0, -0.235, 0); return [k, 'armR', [0.1, -0.3, 0.12]]; }
  if (kind === 'phone') { k.add(tube([[0, -0.03, 0], [0, 0.16, 0.13]], 0.008, 6), P.dark); k.add(cyl(0.013, 0.013, 0.07, 8), P.rubber, 0, -0.05, -0.012, { rx: 0.6 }); k.box(0.085, 0.165, 0.012, P.black, 0, 0.245, 0.15, { rx: -0.12, r: 0.005 }); k.box(0.075, 0.15, 0.003, mt(0xa9d8f0, 0.2, { e: 0.8 }), 0, 0.245, 0.1428, { rx: -0.12, r: 0.001 }); k.add(tube(arc(14, t => [Math.cos(t * PI) * 0.055, 0.35 + Math.sin(t * PI) * 0.0, 0.16]), 0.004, 4), P.dark); k.add(ball(0.017, 8, 6), mt(0xffffff, 0.2, { e: 1.2 }), 0, 0.345, 0.148); return [k, 'armR', [H[0], H[1], H[2]]]; }
  return null;
}

// ---------- 柔和的陰影：下巴底下、腋下、兩腿中間暗一點 ----------
const HEAD = 1.3, ARM = 0.945;   // 頭、肩膀的高度
const BLOBS = [[0, HEAD, 0, 0.27], [0, 0.9, 0, 0.19], [0, 0.68, 0, 0.215], [0.11, 0.25, 0, 0.075], [-0.11, 0.25, 0, 0.075], [0.31, 0.74, 0.01, 0.065], [-0.31, 0.74, 0.01, 0.065]];
export function softShade(k, px, py, pz, skip = [], list = BLOBS, floor = true, s = 1) {
  for (let i = 0, n = k.p.length / 3; i < n; i++) {
    const x = k.p[i * 3] * s + px, y = k.p[i * 3 + 1] * s + py, z = k.p[i * 3 + 2] * s + pz, nx = k.n[i * 3], ny = k.n[i * 3 + 1], nz = k.n[i * 3 + 2]; let a = 1;
    for (let j = 0; j < list.length; j++) {
      if (skip.includes(j)) continue; const b = list[j], dx = b[0] - x, dy = b[1] - y, dz = b[2] - z, l = Math.hypot(dx, dy, dz), h = Math.max(1, l / b[3]);
      a *= 1 - 0.78 * Math.max(0, (nx * dx + ny * dy + nz * dz) / (l || 1)) / (h * h);
    }
    if (floor) a *= 1 - 0.55 * (0.5 - 0.5 * ny) * Math.exp(-Math.max(0, y) * 3.2);
    k.c[i * 4 + 3] *= a;
  }
  return k;
}

// ====================================================================
// 組一個人
// ====================================================================
function makeKits(look) {
  const skin = mt(look.skin, 0.55), S = mt(look.shirt, 0.88, { d: CLOTH }), pants = mt(look.pants, 0.88, { d: CLOTH }), H = mt(look.hair, 0.5), robe = look.top === 'tao' || look.top === 'robe';
  const head = new Kit(), hatted = !!look.hat && !(look.hat === 'tao' && look.old);
  head.add(surf(26, 18, (u, v) => onHead(u * TAU, Math.max(0.0005, v) * PI)), skin);
  face(head, look, skin, H); hairOn(head, look.hairStyle, H, hatted); hatOn(head, look);
  const sleeve = look.top === 'vest' ? mt(look.prop === 0 ? 0xf0d9a8 : 0xf1ece0, 0.92, { d: CLOTH }) : S;
  const wideTrim = look.top === 'tao' ? (look.old ? P.gold : look.carry === 'bell' ? tone(S, 0.72) : mt(0x26252a, 0.85, { d: CLOTH })) : look.hatColor > 0x808080 ? mt(0xcfd6dc, 0.8, { d: CLOTH }) : P.gold;
  const arm = robe ? { len: 'wide', trim: wideTrim } : { len: look.top === 'jacket' || look.tie || (look.top === 'shirt' && look.prop !== 1) || (look.top === 'dress' && look.prop === 1) ? 'long' : 'short', cuff: look.top === 'dress' ? P.white : look.top === 'polo' ? tone(S, 0.72) : null };
  const kits = { body: bodyKit(look, S, pants, skin), head, armL: armKit(-1, sleeve, skin, arm), armR: armKit(1, sleeve, skin, arm), legL: legKit(-1, look, pants, skin), legR: legKit(1, look, pants, skin) };
  const ax = 0.206 * (look.girth ?? 1), hs = look.scale < 0.7 ? 1.24 : look.hat === 'tall' ? 1.02 : 1.09;
  softShade(kits.body, 0, 0, 0, [1, 2, 5, 6]); softShade(head, 0, HEAD, 0, [0], BLOBS, false, hs); softShade(kits.armL, -ax, ARM, 0, [5, 6]); softShade(kits.armR, ax, ARM, 0, [5, 6]); softShade(kits.legL, -0.105, 0.5, 0, [4]); softShade(kits.legR, 0.105, 0.5, 0, [3]);
  const c = look.carry && carryKit(look.carry, look);
  return { kits, carry: c, ax, hs };
}
const figMat = () => { const m = material('live', { skin: true, ghost: 0.001, solid: 0.6 }); m.userData.own = true; return m; };
export function buildFigure(look) {
  look = { top: 'open', legs: 'long', shoes: 'sneaker', eyes: 'dot', girth: 1, prop: 0, scale: 1, hatColor: 0x33363c, hatKind: 'cap', ...look };
  if (look.hat === 'tao' && !look.old) { look.tash = look.carry !== 'bell' && !look.beard; look.worry = look.carry === 'bell'; look.eyes = 'dot'; look.glasses = false; }
  if (look.hat === 'tao' && look.old) { look.beard = true; look.hairStyle = 'bald'; look.eyes = 'smile'; look.hairBack = true; }
  if (look.hat === 'tall') { const w = look.hatColor > 0x808080; Object.assign(look, { hairStyle: w ? 'long' : 'short', hair: 0x1c1b1d, beard: false, glasses: false, eyes: w ? 'dot' : 'smile', skin: w ? 0xf3e6d8 : 0xe3b48c, girth: w ? 0.92 : 1.2, legs: 'long', cheek: w ? 0xe88a86 : 0xdc6a55 }); }
  const mat = figMat(), { kits, carry: c, ax, hs } = makeKits(look), mesh = k => new THREE.Mesh(k.geometry(), mat);
  const g = new THREE.Group(), body = new THREE.Group(), part = (k, x, y, z) => { const q = new THREE.Group(); q.position.set(x, y, z); q.add(mesh(k)); body.add(q); return q; };
  g.add(body);
  const torso = mesh(kits.body); body.add(torso);
  const legL = part(kits.legL, -0.105, 0.5, 0), legR = part(kits.legR, 0.105, 0.5, 0), armL = part(kits.armL, -ax, ARM, 0), armR = part(kits.armR, ax, ARM, 0), head = part(kits.head, 0, HEAD, 0);
  head.scale.setScalar(hs);
  let carry = null;
  if (c) { carry = mesh(c[0]); carry.position.set(...c[2]); if (c[3]) carry.rotation.set(c[3].rx || 0, c[3].ry || 0, c[3].rz || 0); ({ body, armL, armR })[c[1]].add(carry); }
  body.scale.setScalar(look.scale || 1);
  return { group: g, body, head, armL, armR, legL, legR, mats: [mat], mat, carry, look, torso, pre: null };
}
// 換一身打扮（換了新屋主）
export function restyle(fig, change) {
  Object.assign(fig.look, change);
  const { kits, ax } = makeKits(fig.look);
  const swap = (m, k) => { m.geometry.dispose(); m.geometry = k.geometry(); };
  swap(fig.torso, kits.body); for (const n of ['head', 'armL', 'armR', 'legL', 'legR']) swap(fig[n].children[0], kits[n]);
  fig.armL.position.x = -ax; fig.armR.position.x = ax;
}
// 半透明的人：先畫深度再上色，看起來是一整個透明公仔
export function addPrepass(root, mat) {
  const list = []; root.traverse(o => { if (o.isMesh && o.material === mat) list.push(o); });
  return list.map(o => { const d = new THREE.Mesh(o.geometry, depthOnly); d.renderOrder = 2.9; o.renderOrder = 3; o.add(d); return d; });
}
// o＝1 是一般的樣子；小於 1 變成看得出來的靈體，再往下就慢慢淡掉
export function setFigureOpacity(fig, o, glow = null) {
  const m = fig.mat, ghost = o < 1;
  m.uniforms.uAlpha.value = ghost ? Math.min(1, o / 0.62) : 1; m.uniforms.uGhost.value = ghost ? 1 : 0; m.transparent = ghost; m.depthWrite = !ghost;
  if (glow) m.uniforms.uGlow.value.set(glow);
  if (ghost && !fig.pre) fig.pre = addPrepass(fig.group, m);
  if (fig.pre) for (const p of fig.pre) p.visible = ghost;
}

// 彎腰：從腰部折下去，腳留在原地
function lean(f, a) {
  const h = 0.5 * f.body.scale.y;
  f.body.rotation.x = a; f.legL.rotation.x -= a; f.legR.rotation.x -= a;
  f.body.position.z = -Math.sin(a) * h; f.body.position.y += (1 - Math.cos(a)) * h;
}
// 兩隻手在身體前面合起來，up＝手臂抬多高
function join(f, up) {
  const z = Math.acos((0.036 - f.armR.position.x) / Math.hypot(HAND[0], HAND[1])) - Math.atan2(-HAND[1], HAND[0]);
  f.armL.rotation.x = f.armR.rotation.x = -up; f.armL.rotation.z = z; f.armR.rotation.z = -z;
}
// pose：idle / carry / bow / rummage / cower / talk / sneak / shiver / drunk / sleep / sit / chair / pray / wave
export function animateFigure(f, t, moving, pose = 'idle', phase = 0) {
  const w = t * (pose === 'sneak' ? 5.5 : 8.5) + phase;
  const sw = moving ? Math.sin(w) * 0.55 : 0;
  f.legL.rotation.x = sw; f.legR.rotation.x = -sw;
  f.legL.rotation.z = 0; f.legR.rotation.z = 0;
  f.armL.rotation.x = -sw * 0.8; f.armR.rotation.x = sw * 0.8;
  f.armL.rotation.z = 0; f.armR.rotation.z = 0;
  f.body.position.y = moving ? Math.abs(Math.sin(w)) * 0.04 : 0; f.body.position.z = 0; f.head.rotation.x = 0;
  f.body.rotation.x = 0; f.body.rotation.z = moving ? Math.sin(w) * 0.03 : 0;
  // 站著的時候輕輕呼吸、頭微微晃
  const br = moving ? 0 : Math.sin(t * 2 + phase);
  f.torso.scale.set(1 + br * 0.008, 1 + br * 0.006, 1 + br * 0.012); f.head.position.y = HEAD + br * 0.006; f.head.rotation.z = moving ? Math.sin(w) * 0.035 : Math.sin(t * 0.9 + phase) * 0.025;
  if (!moving) { f.armL.rotation.z = -0.03 - br * 0.02; f.armR.rotation.z = 0.03 + br * 0.02; }
  if (pose === 'carry' && f.look.carry === 'box') {
    f.armL.rotation.x = -1.15; f.armR.rotation.x = -1.15; f.armL.rotation.z = 0.12; f.armR.rotation.z = -0.12;
  } else if (pose === 'bow') {
    lean(f, 0.75); f.head.rotation.x = 0.2;
    join(f, 0.9);
  } else if (pose === 'rummage') {
    lean(f, 0.55); f.head.rotation.x = 0.15;
    f.armL.rotation.x = -1.3 + Math.sin(t * 9 + phase) * 0.4;
    f.armR.rotation.x = -1.3 + Math.cos(t * 9 + phase) * 0.4;
  } else if (pose === 'cower') {
    lean(f, 0.42); f.head.rotation.x = 0.25;
    f.armL.rotation.x = -2.7; f.armR.rotation.x = -2.7; f.armL.rotation.z = 0.25; f.armR.rotation.z = -0.25;
    f.body.rotation.z = Math.sin(t * 30) * 0.02;
  } else if (pose === 'talk') {
    f.armR.rotation.x = -0.7 + Math.sin(t * 5 + phase) * 0.35;
  } else if (pose === 'sneak') {
    lean(f, 0.32); f.head.rotation.x = -0.18; f.armL.rotation.x -= 0.5; f.armR.rotation.x -= 0.5;
  } else if (pose === 'drunk') {
    f.body.rotation.z = Math.sin(t * 2.6 + phase) * 0.2;
    f.body.rotation.x = 0.12;
  } else if (pose === 'sleep') {
    f.body.rotation.x = -1.5;   // 躺在沙發上
    f.body.position.y = 0.7 + Math.sin(t * 1.5) * 0.01;
    f.armL.rotation.x = 0; f.armR.rotation.x = 0;
  } else if (pose === 'sit') {   // 盤腿坐在蒲團上
    f.body.position.y = -0.3 + Math.sin(t * 1.5) * 0.008;
    f.legL.rotation.x = -1.42; f.legR.rotation.x = -1.42;
    f.legL.rotation.z = 0.5; f.legR.rotation.z = -0.5;
    f.armL.rotation.x = -0.75; f.armR.rotation.x = -0.75;
  } else if (pose === 'chair') {   // 坐在椅子或沙發上，腳往前伸
    f.body.position.y = 0.02 + br * 0.004; f.body.rotation.x = -0.05;
    f.legL.rotation.x = -1.36; f.legR.rotation.x = -1.36; f.legL.rotation.z = 0.1; f.legR.rotation.z = -0.1;
    f.armL.rotation.x = -0.72; f.armR.rotation.x = -0.72; f.armL.rotation.z = 0.05; f.armR.rotation.z = -0.05; f.head.rotation.x = 0.06;
  } else if (pose === 'pray') {   // 雙手拿香，過一會兒拜一下
    const k = Math.max(0, Math.sin(t * 1.15 + phase)) ** 2; lean(f, 0.05 + 0.5 * k); f.head.rotation.x = 0.12 + 0.12 * k;
    join(f, 1.35);
  } else if (pose === 'wave') {
    f.armR.rotation.x = -2.7; f.armR.rotation.z = Math.sin(t * 9) * 0.35;
  } else if (pose === 'shiver') {
    f.body.rotation.z = Math.sin(t * 42) * 0.035;
    f.armL.rotation.x = -1.0; f.armR.rotation.x = -1.0;
    f.armL.rotation.z = 0.5; f.armR.rotation.z = -0.5;
  }
}

// ====================================================================
// 地基主本人：烏紗帽、白鬍子、紅官袍、捲頭木杖。平時半透明帶金光，顯靈時變實體
// ====================================================================
export function buildPlayerAvatar() {
  const RED = mt(0xb4473a, 0.8, { d: CLOTH }), DK = mt(0x9a3329, 0.8, { d: CLOTH }), GOLD = mt(0xdcae5a, 0.45, { m: 0.35, e: 0.08 }), HAT = mt(0x36343a, 0.62, { d: CLOTH }), BLK = mt(0x2a282c, 0.5), WH = mt(0xf6f3ec, 0.6), skin = mt(0xf4cba4, 0.55);
  const mat = material('live', { skin: true, ghost: true, solid: 0.84, glow: 0xffc765, transparent: true });
  // 大頭小身體：頭放大、身體壓矮加寬
  const BW = 1.12, BH = 0.83, HY = 1.08, HS = 1.22, AY = 0.775, AX = 0.232;
  const h = new Kit();
  h.add(surf(28, 20, (u, v) => onHead(u * TAU, Math.max(0.0005, v) * PI)), skin);
  face(h, { old: true, eyes: 'dot', scale: 1, prop: 1, cheek: 0xe9705c, skin: 0xf4cba4, brow: 0.03, ear: 1.3, nose: 0.047, eye: 0.03 }, skin, WH);
  for (const s of [-1, 1]) h.add(tube([[s * 0.004, -0.092, 0.268], [s * 0.06, -0.122, 0.283], [s * 0.125, -0.12, 0.262], [s * 0.178, -0.078, 0.222]], t => 0.043 * Math.max(0.08, Math.sin(PI * Math.min(1, t * 0.76 + 0.24))), 10, { curve: true, flat: 0.8 }), WH);
  h.add(beardShape(0.243, -0.385), WH); h.add(hairCap(0.9, 1.72, 2.42, 1.085, 34, 10), WH);
  // 烏紗帽：前低後高兩個圓頂，兩邊一對翅膀，中間一塊玉
  const rimY = az => 0.088 + 0.034 * Math.cos(az), capAt = (az, t, q = 1) => { const S = Math.sin(t) ** 0.62, y = rimY(az); return [Math.sin(az) * 0.29 * S * q, y + (0.315 - y) * Math.cos(t) ** 0.8, Math.cos(az) * 0.278 * S * q - 0.004]; };
  h.add(surf(32, 10, (u, v) => capAt(u * TAU, Math.max(0.001, v) * HP)), HAT); h.add(surf(28, 12, (u, v) => { const az = u * TAU, t = Math.max(0.001, v) * HP, S = Math.sin(t) ** 0.7; return [Math.sin(az) * 0.222 * S, 0.19 + Math.cos(t) ** 0.85 * 0.27, Math.cos(az) * 0.168 * S - 0.1]; }), HAT);
  h.add(tube(arc(32, t => { const q = capAt(t * PI, HP, 1.0); return [q[0], q[1] + 0.006, q[2]]; }), 0.02, 7, { caps: false }), tone(HAT, 0.82)); h.add(tube(arc(24, t => { const a = t * 1.5; return [Math.sin(a) * 0.224, 0.262 + 0.02 * Math.cos(a), Math.cos(a) * 0.17 - 0.098]; }), 0.0075, 5), tone(HAT, 0.75));
  const wing = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * TAU, x = 0.12 + Math.cos(a) * 0.13; wing.push([x, Math.sin(a) * (0.032 + 0.03 * sm(0.02, 0.2, x))]); }
  for (const s of [-1, 1]) { const o = { rz: s * 0.06, ry: s * 0.2 }; h.add(slab(wing.map(([x, y]) => [x * s, y]), 0.034, 0.014, true), HAT, s * 0.262, 0.112, -0.06, o); for (const f of [1, -1]) h.add(tube(Array.from({ length: 15 }, (_, i) => { const a = i / 14 * 8.2, r = 0.04 * (1 - i / 17); return [s * (0.193 + Math.cos(a) * r), Math.sin(a) * r, f * 0.019]; }), 0.0055, 4), tone(HAT, 1.55), s * 0.262, 0.112, -0.06, o); }
  const jp = capAt(0, 1.17), jr = { rx: -0.34 }; h.add(slab(rrect(0.105, 0.068, 0.03, 4), 0.018, 0.007), GOLD, jp[0], jp[1], jp[2] + 0.004, jr); h.add(soft(0.072, 0.04, 0.026, 0.012, 2, 0.005), mt(0x3aa868, 0.08), jp[0], jp[1] + 0.004, jp[2] + 0.013, jr);
  // 官袍：圓圓的肚子、金邊、前襟、雲紋和背後的團花
  const b = new Kit(), pts = [[0.12, 0.3], [0.22, 0.3], [0.42, 0.29], [0.58, 0.274], [0.74, 0.268], [0.86, 0.25], [0.945, 0.212], [1.01, 0.155], [1.055, 0.1]], f = curve1(pts), wave = (a, v) => 1 + 0.022 * Math.sin(a * 6 + 0.5) * (1 - v) ** 2;
  const on = (a, y, k = 1.02) => { const r = f(y) * k * wave(a, (y - 0.12) / 0.935); return [Math.sin(a) * r, y, Math.cos(a) * r * 0.88]; };
  b.add(barrel(pts, { nu: 32, nv: 14, sz: 0.88, wave }), RED); b.add(surf(30, 1, (u, v) => on(u * TAU, lerp(0.12, 0.185, v), 1.016), { axis: true }), GOLD); b.add(tube(arc(30, t => on(t * PI, 0.122, 1.0)), 0.011, 5, { caps: false }), GOLD); b.add(surf(20, 1, (u, v) => { const a = u * TAU; return [Math.sin(a) * 0.298 * v, 0.13 + 0.02 * (1 - v), Math.cos(a) * 0.262 * v]; }, { flip: true }), tone(RED, 0.35));
  b.add(surf(12, 8, (u, v) => on(lerp(-0.5, 0.5, u) * lerp(1, 0.86, v), lerp(0.19, 0.6, v), 1.018), { axis: true }), DK);
  for (const s of [-1, 1]) b.add(tube(Array.from({ length: 8 }, (_, i) => on(s * lerp(0.5, 0.43, i / 7), lerp(0.16, 0.62, i / 7), 1.022)), 0.013, 5, { flat: 1.4 }), GOLD);
  for (const [a, y, s] of [[0, 0.47, 1.1], [-0.19, 0.31, 0.85], [0.19, 0.31, 0.85]]) cloud(b, GOLD, ...on(a, y, 1.03), s, a, 0);
  for (const a of [2.35, 3.14, 3.93]) cloud(b, GOLD, ...on(a, 0.29, 1.02), 1.25, a, 0); cloud(b, GOLD, ...on(PI, 0.79, 1.02), 1.5, PI, 0); b.add(tube(arc(20, t => { const a = t * PI, q = on(PI - Math.cos(a) * 0.46, 0.79 + Math.sin(a) * 0.105, 1.016); return q; }), 0.0068, 5, { caps: false }), GOLD);
  b.add(barrel([[0.585, 0.284], [0.62, 0.293], [0.675, 0.284]], { nu: 28, nv: 2, sz: 0.89 }), BLK); b.add(slab(rrect(0.085, 0.078, 0.014, 3), 0.014, 0.005), GOLD, 0, 0.63, 0.262); b.add(slab(rrect(0.052, 0.044, 0.008, 3), 0.018, 0.004), mt(0x3aa868, 0.1), 0, 0.63, 0.262);
  b.add(ring(1.02, 0.145, 0.03, { flat: 1.5, sz: 0.95, drop: 0.02 }), GOLD); b.add(tube([on(0.5, 0.97, 1.04), on(0.12, 0.87, 1.035), on(-0.42, 0.74, 1.03), on(-0.72, 0.66, 1.03)], 0.02, 6, { curve: true, flat: 0.5 }), GOLD);
  // 袖子：袖口一圈寬金邊
  const armOf = s => {
    const k = new Kit(), path = t => [s * lerp(-0.03, 0.1, sm(0, 0.85, t)), lerp(0.05, -0.33, t), 0.03 * t], R = v => lerp(0.092, 0.136, v ** 1.2), at = (a, v, q = 1) => { const c = path(v), z = 1 - clamp(v / 0.2), r = R(v) * q * Math.sqrt(Math.max(0.0004, 1 - z * z)); return [c[0] + Math.sin(a) * r * 0.88, c[1] - Math.max(0, -Math.cos(a)) * 0.055 * v * v, c[2] + Math.cos(a) * r * (1 + 0.24 * v)]; };
    k.add(surf(20, 8, (u, v) => at(u * TAU, v), { wu: 0.6 }), RED); k.add(surf(20, 1, (u, v) => at(u * TAU, lerp(0.84, 1, v), 1.03)), GOLD); k.add(tube(arc(20, t => at(t * PI, 1, 0.985)), 0.012, 6, { caps: false }), GOLD); k.add(surf(16, 1, (u, v) => { const p = at(u * TAU, 1, 0.97), c = path(1); return [lerp(c[0], p[0], v), lerp(c[1] + 0.04, p[1], v), lerp(c[2], p[2], v)]; }, { flip: true }), tone(RED, 0.4));
    hand(k, s, skin, [0.1, -0.385, 0.05]); return softShade(k, s * AX, AY, 0, [0, 1], [[0, 0.55, 0, 0.24], [0, 0.72, 0, 0.22], [0, HY, 0, 0.3]].slice(0));
  };
  // 木杖：從地上到臉頰那麼高，頭是捲起來的
  const cane = new Kit(), W = mt(0x7a4c2c, 0.5, { d: WOOD }), drop = AY - 0.385; cane.add(tube([[0, -drop, 0], [0.008, -0.2, 0.006], [-0.006, 0.05, 0], [0.006, 0.3, 0.004], [0, 0.46, 0], [0.004, 0.58, 0.024], [0.004, 0.64, 0.09], [0, 0.6, 0.15], [0, 0.54, 0.14], [0, 0.53, 0.095]], t => lerp(0.0185, 0.03, t) * (t > 0.94 ? 0.85 : 1), 9, { curve: true, steps: 34 }), W); for (const [y, x] of [[-0.22, 0.014], [0.16, -0.012], [0.42, 0.014]]) cane.add(ball(0.024, 8, 6), tone(W, 0.85), x, y, 0.006); cane.add(tube([[0, 0.45, 0.02], [0.014, 0.37, 0.05], [0.008, 0.26, 0.055]], t => 0.005 + 0.011 * t, 6), mt(0xc4483a, 0.7)); cane.add(ball(0.016, 8, 6), P.gold, 0.008, 0.38, 0.046);
  const foot = new Kit(); shoe(foot, { shoes: 'leather', prop: 0 }, skin, true);
  softShade(b, 0, 0, 0, [1, 2, 3, 4, 5, 6]); softShade(h, 0, HY, 0, [], [[0, 0.66, 0, 0.25], [0, 0.5, 0, 0.27]], false, HS);
  const mesh = k => new THREE.Mesh(k.geometry(), mat), g = new THREE.Group(), spin = new THREE.Group(), body = new THREE.Group(), part = (k, x, y, z) => { const q = new THREE.Group(); q.position.set(x, y, z); q.add(mesh(k)); body.add(q); return q; };
  spin.rotation.y = PI; spin.add(body); g.add(spin); const torso = mesh(b); torso.scale.set(BW, BH, BW); body.add(torso);   // 模型朝 +Z，地基主往前走是 -Z
  const head = part(h, 0, HY, 0), armR = part(armOf(-1), -AX, AY, 0), armL = part(armOf(1), AX, AY, 0), footL = part(foot, 0.11, 0.5, 0.015), footR = part(foot, -0.11, 0.5, 0.015), stick = new THREE.Group(); head.scale.setScalar(HS);
  stick.add(mesh(cane)); stick.position.set(0.108, -0.385, 0.075); armL.add(stick);
  const pre = addPrepass(g, mat);
  // 腳下一圈金光
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 6, 64, 64, 63); gr.addColorStop(0, 'rgba(255,214,120,0.75)'); gr.addColorStop(0.45, 'rgba(255,196,90,0.4)'); gr.addColorStop(0.72, 'rgba(255,205,110,0.5)'); gr.addColorStop(0.82, 'rgba(255,190,80,0.16)'); gr.addColorStop(1, 'rgba(255,180,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false })); halo.rotation.x = -HP; halo.position.y = 0.03;
  g.add(halo); g.scale.setScalar(0.52);
  return { group: g, spin, body, head, armL, armR, footL, footR, torso, cane: stick, halo, mat, pre, base: { torso: BH, arm: AY, head: HY } };
}

// ====================================================================
// 家貓「橘子」：坐著，條紋尾巴會掃來掃去。牠看得見靈體
// ====================================================================
export function buildCat() {
  const FUR = 0xe8a35c, DARK = 0xb8652c, CREAM = 0xf8efe0, O = mt(FUR, 0.85, { d: SPECK }), W = mt(CREAM, 0.85, { d: SPECK }), PK = mt(0xe8968a, 0.6), DK = mt(0x1b1614, 0.1), mat = material('live', { skin: true });
  const f = curve1([[0, 0.128], [0.05, 0.158], [0.13, 0.156], [0.22, 0.12], [0.3, 0.088], [0.36, 0.05]]), b = new Kit(), at = (a, y) => { const r = f(y); return [Math.sin(a) * r * 0.95, y, Math.cos(a) * r * 1.02 - 0.035 * (1 - y / 0.36)]; };
  const band = (x, w) => sm(1 - w, 1 - w * 0.45, Math.cos(x));   // 週期性的條紋
  b.add(surf(40, 30, (u, v) => at(u * TAU, lerp(0.002, 0.36, v)), { axis: true, wu: 0.4, wv: 0.3 }), O);
  const ang = (x, y, z) => Math.abs(Math.atan2(x, z + 0.035 * (1 - y / 0.36)));   // 0＝正前方
  paint(b, 0, DARK, (x, y, z) => { const a = ang(x, y, z); return 0.85 * sm(0.95, 1.35, a) * sm(0.03, 0.08, y) * Math.max(band((y - 0.018 * Math.cos(a * 2)) * TAU / 0.062, 0.62), sm(0.3, 0.12, PI - a) * 0.8); });
  paint(b, 0, CREAM, (x, y, z) => sm(0.72, 0.5, ang(x, y, z) + 0.35 * sm(0.24, 0.34, y)) * sm(0.03, 0.08, y));
  for (const s of [-1, 1]) {
    b.add(tube([[s * 0.058, 0.2, 0.07], [s * 0.053, 0.1, 0.106], [s * 0.05, 0.025, 0.12]], t => lerp(0.046, 0.031, t), 10, { curve: true }), O); b.add(ball(0.038, 11, 8), W, s * 0.05, 0.022, 0.136, { sy: 0.62, sz: 1.2 });   // 前腳
    const q = b.p.length / 3; b.add(ball(0.084, 18, 14), O, s * 0.11, 0.075, 0, { sx: 0.62, sy: 1, sz: 1.18 }); paint(b, q, DARK, (x, y) => 0.8 * band((y + 0.01) * TAU / 0.058, 0.55) * sm(0.02, 0.05, y)); b.add(ball(0.037, 11, 8), W, s * 0.126, 0.02, 0.08, { sy: 0.6, sz: 1.35 });   // 後腿
  }
  b.add(tube(arc(18, t => { const p = at(t * PI, 0.325); return [p[0] * 1.03, p[1] - 0.012 * Math.cos(t * PI), p[2] * 1.03 + 0.002]; }), 0.0115, 6, { caps: false }), mt(0xc4483a, 0.4)); b.add(ball(0.022, 10, 7), P.gold, 0, 0.296, 0.09);
  const h = new Kit(), hp = (az, po, k = 1) => { const [x, y, z] = dir(az, po), w = 1 + 0.05 * Math.exp(-(((y + 0.3) / 0.4) ** 2)); return [x * 0.15 * w * k, y * 0.122 * k, z * 0.132 * k]; };
  h.add(surf(40, 26, (u, v) => hp(u * TAU, Math.max(0.0005, v) * PI)), O);
  paint(h, 0, DARK, (x, y, z) => {
    const d = Math.hypot(x / 0.15, y / 0.122, z / 0.132) || 1, po = Math.acos(clamp(y / 0.122 / d, -1, 1)), az = Math.abs(Math.atan2(x, z));
    const m = sm(1.2, 0.95, po) * band(az * TAU / 0.44, 0.55) * sm(0.7, 0.55, az), c = sm(0.95, 1.2, az) * sm(2.6, 2.2, az) * band((po + az * 0.12) * TAU / 0.34, 0.55) * sm(1.0, 1.2, po), t = sm(1.5, 1.9, az) * band(po * TAU / 0.42, 0.55); return 0.85 * Math.max(m, c, t * 0.8);
  });
  paint(h, 0, CREAM, (x, y, z) => sm(0.075, 0.045, Math.hypot(x * 0.85, y + 0.055)) * sm(0, 0.05, z));
  for (const s of [-1, 1]) {
    const ear = (r, y0, H, z0, n) => surf(16, 5, (u, v) => { const a = u * TAU, q = r * Math.sqrt(Math.max(0, 1 - v ** 1.7)); return [s * (0.088 + Math.sin(a) * q) + s * 0.016 * v, y0 + H * v, z0 + Math.cos(a) * q * n]; });
    h.add(ear(0.056, 0.066, 0.122, -0.006, 0.5), O); h.add(ear(0.036, 0.082, 0.085, 0.016, 0.38), PK);
    const e = hp(s * 0.47, 1.52, 0.965); h.add(ball(0.0275, 14, 10), mt(0xb9c45a, 0.15), ...e, { ry: s * 0.47, sy: 1.12, sz: 0.5 }); const q = hp(s * 0.45, 1.53, 1.055); h.add(ball(0.019, 12, 9), DK, ...q, { ry: s * 0.47, sx: 0.85, sy: 1.2, sz: 0.4 }); const w = hp(s * 0.45 - 0.07, 1.43, 1.105); h.add(ball(0.0065, 6, 5), mt(0xffffff, 0.3, { e: 0.6 }), ...w);
    h.add(ball(0.034, 12, 8), W, s * 0.024, -0.04, 0.115, { sy: 0.76, sz: 0.6 }); for (const j of [-1, 0, 1]) h.add(tube([[s * 0.052, -0.037 + j * 0.008, 0.122], [s * 0.1, -0.034 + j * 0.015, 0.112], [s * 0.14, -0.04 + j * 0.024, 0.086]], 0.0011, 3), P.white);
  }
  h.add(slab([[-0.013, 0.008], [0.013, 0.008], [0, -0.009]], 0.012, 0.004), PK, 0, -0.02, 0.137); h.add(tube([[-0.018, -0.046, 0.136], [-0.008, -0.051, 0.14], [0, -0.042, 0.141], [0.008, -0.051, 0.14], [0.018, -0.046, 0.136]], 0.0026, 4, { curve: true }), DK);
  const tk = new Kit(), path = [[0, 0, 0], [0.09, 0.0, -0.05], [0.185, 0.004, 0.0], [0.2, 0.01, 0.1], [0.145, 0.016, 0.175]]; tk.add(tube(path, t => 0.031 * (1 - 0.3 * t) * Math.sqrt(1 - clamp((t - 0.9) / 0.1001) ** 2), 11, { curve: true, steps: 40 }), O);
  paint(tk, 0, DARK, (x, y, z) => 0.9 * band((Math.atan2(z - 0.06, x - 0.06) + 0.1) * TAU / 0.62, 0.6)); paint(tk, 0, CREAM, (x, y, z) => sm(0.125, 0.155, z) * sm(0.19, 0.17, x));
  const LB = [[0, 0.13, -0.02, 0.13], [0, 0.42, 0.04, 0.12]]; softShade(b, 0, 0, 0, [0], LB); softShade(h, 0, 0.42, 0.04, [1], LB, false); softShade(tk, 0, 0.03, -0.12, [], LB);
  const mesh = k => new THREE.Mesh(k.geometry(), mat), g = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group();
  body.add(mesh(b)); head.add(mesh(h)); head.position.set(0, 0.42, 0.045); tail.add(mesh(tk)); tail.position.set(0.02, 0.035, -0.135); g.add(body, head, tail);
  return { group: g, head, tail, body };
}

// ====================================================================
// 黑令旗、水鬼的濕腳印
// ====================================================================
export function buildFlag() {
  const g = new THREE.Group(), k = new Kit(), gold = P.gold; g.position.set(0.3, 0.95, -0.12);
  k.add(cyl(0.02, 0.018, 1.75, 10), mt(0x7d1f1a, 0.35), 0, -0.25, 0); k.add(lathe([[0, 0], [0.03, 0.01], [0.018, 0.04], [0.036, 0.09], [0.012, 0.2], [0, 0.22]], 10), gold, 0, 1.49, 0, { sz: 0.6 }); k.add(ball(0.03, 10, 7), gold, 0, 1.47, 0); for (const y of [0.92, 1.42]) k.add(tube(arc(10, t => [Math.cos(t * PI) * 0.024, 0, Math.sin(t * PI) * 0.024]), 0.006, 5, { caps: false }), gold, 0, y, 0); k.add(tube([[0.02, 1.44, 0], [0.05, 1.3, 0.02], [0.045, 1.12, 0.03]], t => 0.006 + 0.013 * t, 7, { curve: true }), mt(0xc4372e, 0.8));
  const c = document.createElement('canvas'); c.width = 256; c.height = 192;
  const x = c.getContext('2d'); x.fillStyle = '#0d0c10'; x.fillRect(0, 0, 256, 192);
  x.strokeStyle = '#e0a93c'; x.lineWidth = 5; x.strokeRect(14, 14, 228, 164); x.fillStyle = '#c4372e';
  for (let i = 0; i < 16; i++) for (const y of [0, 192]) { x.beginPath(); x.moveTo(i * 16, y); x.lineTo(i * 16 + 8, y ? 180 : 12); x.lineTo(i * 16 + 16, y); x.fill(); } for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo(256, i * 16); x.lineTo(244, i * 16 + 8); x.lineTo(256, i * 16 + 16); x.fill(); }
  x.strokeStyle = '#e0a93c'; x.lineWidth = 4; x.beginPath(); x.arc(128, 96, 62, 0, 7); x.stroke(); x.fillStyle = '#f0503c'; x.font = '900 92px "PingFang TC","Noto Sans TC","Microsoft JhengHei",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('令', 128, 100);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const f = new Kit(), q = surf(14, 8, (u, v) => [0.02 + u * 0.76, 0.92 + v * 0.52 - 0.05 * u * u, Math.sin(u * 5.2 + v * 0.8) * 0.045 * u], { wu: 1, wv: 1 }); q.u.forEach((v, i) => { if (i % 2) q.u[i] = v; }); f.add(q, { c: 0xffffff, r: 0.85, m: 0, d: PIC, e: 0.25 }, 0, 0, 0, { uv: [0, 0] });
  const fm = material('live', { map, double: true }); fm.userData.own = true;
  g.add(new THREE.Mesh(k.geometry(), material('live')), new THREE.Mesh(f.geometry(), fm)); g.visible = false;
  return g;
}
let printTex = null;
export function footprint() {   // 一個濕答答的腳印
  if (!printTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = 'rgba(120,190,215,0.9)'; const e = (a, b, r, s, q = 0) => { x.beginPath(); x.ellipse(a, b, r, s, q, 0, 7); x.fill(); }; e(32, 46, 8, 10); e(32, 28, 11, 12); for (const [a, b, r] of [[22, 12, 4], [29, 9, 3.6], [35, 9, 3.3], [40, 11, 3], [45, 15, 2.8]]) e(a, b, r, r * 1.2); printTex = new THREE.CanvasTexture(c); printTex.colorSpace = THREE.SRGBColorSpace; }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: printTex, transparent: true, depthWrite: false })); m.rotation.x = -HP; return m;
}

// ====================================================================
// 小道具：主人搬家的皮箱、符包、身世舊物
// ====================================================================
export function suitcase() {   // 提把在原點
  const k = new Kit(), L = mt(0x8a5a38, 0.45, { d: SPECK }), D = tone(L, 0.55); k.add(soft(0.13, 0.3, 0.42, 0.028, 2, 0.004), L, 0, -0.205, 0);
  for (const s of [-1, 1]) { k.box(0.138, 0.306, 0.03, D, 0, -0.205, s * 0.11, { r: 0.006 }); k.box(0.012, 0.034, 0.036, P.brass, 0.07, -0.13, s * 0.11); for (const t of [-1, 1]) k.add(ball(0.03, 8, 6), D, t * 0.045, -0.34, s * 0.19); }
  k.box(0.134, 0.01, 0.424, D, 0, -0.15, 0, { r: 0.003 }); k.add(tube([[0, -0.055, -0.07], [0, 0.0, -0.05], [0, 0.0, 0.05], [0, -0.055, 0.07]], 0.013, 7, { curve: true }), D);
  return k;
}
export function charmPacket() {   // 仇家塞在床底的符包
  const k = new Kit(), R = mt(0x9d2a22, 0.8, { d: CLOTH }), Y = mt(0xe6b93f, 0.8); k.add(soft(0.2, 0.075, 0.15, 0.03, 3, 0.012), R); k.add(tube([[-0.102, 0, 0.0], [0, 0.047, 0.0], [0.102, 0, 0.0]], 0.007, 5, { curve: true }), P.black); k.add(tube([[0, 0, -0.078], [0, 0.047, 0], [0, 0, 0.078]], 0.007, 5, { curve: true }), P.black);
  k.box(0.055, 0.004, 0.1, Y, 0.045, 0.042, 0.0, { ry: 0.35, rz: -0.16, r: 0.001 }); for (let i = 0; i < 3; i++) k.box(0.03 - i * 0.006, 0.003, 0.006, R, 0.045 + i * 0.004, 0.0455, -0.025 + i * 0.025, { ry: 0.35, rz: -0.16, r: 0.0005 }); k.add(ball(0.018, 8, 6), P.black, 0, 0.05, 0); return k;
}
export function memento(i) {
  const k = new Kit(), old = mt(0xe9d6a6, 0.9), ink = mt(0x4a3a2a, 0.9), red = mt(0xb03528, 0.8);
  const lines = (w, d, y, n) => { for (let j = 0; j < n; j++) k.box(0.008, 0.002, d * (j % 3 ? 0.72 : 0.5), ink, w / 2 - 0.03 - j * (w - 0.06) / (n - 1), y, -d * (j % 3 ? 0.04 : 0.15), { r: 0.0005 }); };
  if (i === 0) { k.box(0.36, 0.006, 0.26, old, 0, 0, 0, { r: 0.002 }); lines(0.36, 0.26, 0.0045, 8); k.box(0.045, 0.003, 0.045, red, -0.13, 0.0045, 0.08, { r: 0.001 }); for (const s of [-1, 1]) k.add(cyl(0.016, 0.016, 0.26, 10), old, s * 0.185, 0.01, -0.13, { rx: HP }); }
  else if (i === 1) { k.box(0.3, 0.018, 0.23, P.darkWood, 0, 0.006, 0); k.box(0.25, 0.004, 0.18, mt(0xcdbb98, 0.5), 0, 0.016, 0, { r: 0.001 }); k.add(slab([[-0.09, 0], [0.09, 0], [0.09, 0.055], [0, 0.1], [-0.09, 0.055]], 0.003, 0.001), mt(0x8a7656, 0.6), -0.02, 0.0195, 0.05, { rx: -HP }); k.add(slab([[-0.012, 0], [0.012, 0], [0.014, 0.036], [0, 0.056], [-0.014, 0.036]], 0.003, 0.001), ink, 0.09, 0.0195, 0.055, { rx: -HP }); }
  else if (i === 2) { k.box(0.3, 0.014, 0.17, mt(0xf0e6cc, 0.85), 0, 0.004, 0, { ry: 0.12, r: 0.004 }); k.add(slab([[-0.145, 0], [0.145, 0], [0, 0.095]], 0.003, 0.001), mt(0xe2d4b0, 0.85), -0.01, 0.0125, -0.08, { rx: HP, ry: 0.12 }); k.box(0.05, 0.003, 0.09, red, 0.0, 0.0125, 0.03, { ry: 0.12, r: 0.001 }); k.add(cyl(0.017, 0.019, 0.006, 12, 0.002), red, -0.005, 0.013, 0.012); }
  else { k.box(0.38, 0.006, 0.24, mt(0xe6b93f, 0.6), 0, 0, 0, { r: 0.002 }); k.box(0.33, 0.003, 0.19, old, 0, 0.004, 0, { r: 0.001 }); lines(0.33, 0.19, 0.0065, 7); k.box(0.07, 0.004, 0.07, red, -0.07, 0.0075, 0.035, { r: 0.001 }); for (const s of [-1, 1]) { k.add(cyl(0.017, 0.017, 0.27, 10), P.redWood, s * 0.195, 0.012, -0.135, { rx: HP }); for (const t of [-1, 1]) k.add(ball(0.022, 8, 6), P.gold, s * 0.195, 0.012, t * 0.142); } }
  return k;
}
