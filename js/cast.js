// 主線人物：阿蘭、七爺、八爺、土地公、四任屋主。頭型、比例、布料和一般人物（figures.js）一樣，
// 多做了刺繡、髮絲、睫毛、手指和會晃的配件，一眼看得出是故事裡的人。
// 每個造型是 CASTS 裡的一個函式：(look) → { kits 六塊身體, ax 肩寬, hs 頭的大小, map 刺繡圖, parts 會晃的配件, after 每幀補的動作 }
import { THREE } from './core.js';
import { Kit, mt, tone, soft, lathe, cyl, ball, tube, slab, rrect, surf, CLOTH, WOOD, SPECK, WEAVE, PIC, EMB } from './kit.js';
import { CASTS, HAND, HEAD, ARM, BLOBS, onHead, curve1, blush, paint, softShade } from './figures.js';
import { baseUrl, ver, pending } from './stage.js';
import { material } from './shade.js';

const PI = Math.PI, HP = PI / 2, TAU = PI * 2, { sin, cos } = Math;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const arc = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n * 2 - 1)), run = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
const cloth = (c, r = 0.88) => mt(c, r, { d: CLOTH });

// ====================================================================
// 刺繡圖：所有主線人物共用一張 1024×1024，第一次用到才畫
// ====================================================================
const SZ = 1024, CELL = {
  flora: [0, 0, 512, 72], leaf: [0, 72, 512, 44], gold: [0, 116, 512, 52], blue: [0, 168, 512, 52], teal: [0, 220, 512, 52],
  shou: [512, 0, 160, 160], cloud: [672, 0, 160, 96], cloudB: [832, 0, 160, 96], petal: [672, 96, 112, 144], petalB: [784, 96, 112, 144], orchid: [896, 96, 128, 128],
  apron: [0, 272, 200, 380], luck: [200, 272, 96, 380], peace: [296, 272, 96, 200], just: [392, 272, 96, 200], paint: [512, 240, 320, 320], card: [296, 472, 96, 124], star: [392, 472, 112, 112], lotus: [832, 240, 160, 120], stove: [512, 576, 320, 430],
};
let atlas = null;
function drawAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = SZ;
  const g = c.getContext('2d'), SERIF = '"Songti TC", "Noto Serif TC", "PMingLiU", serif';
  // 透明的地方先鋪一層極淡的線色，縮小時邊緣才不會發黑
  const cell = (name, thread, draw) => { const [x, y, w, h] = CELL[name]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); if (thread) { g.fillStyle = thread; g.globalAlpha = 0.045; g.fillRect(0, 0, w, h); g.globalAlpha = 1; } g.lineCap = g.lineJoin = 'round'; draw(w, h); g.restore(); };
  const line = (pts, w, s) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); for (const p of pts) g.lineTo(...p); g.stroke(); };
  const curl = (x, y, r, a, d, w, s) => line(run(22, t => { const q = a + d * t * 7.2, R = r * (1 - t * 0.82); return [x + cos(q) * R, y + sin(q) * R]; }), w, s);
  const leafAt = (x, y, l, a, s, f = 0.36) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = s; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -l * f, l, 0); g.quadraticCurveTo(l * 0.45, l * f, 0, 0); g.fill(); g.restore(); };
  const flower = (x, y, r, s, mid) => { g.fillStyle = s; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - HP; g.beginPath(); g.ellipse(x + cos(a) * r * 0.58, y + sin(a) * r * 0.58, r * 0.5, r * 0.4, a, 0, TAU); g.fill(); } g.fillStyle = mid; g.beginPath(); g.arc(x, y, r * 0.24, 0, TAU); g.fill(); };
  // 卷草紋：一條波浪，每個彎裡捲一個圈、長兩片葉子；頭尾接得起來
  const scroll = (w, h, n, s, { k = 1, edge = true, leaf = s } = {}) => {
    const p = w / n, m = h / 2, A = h * 0.21;
    line(run(n * 24, t => [t * w, m + A * sin(t * n * TAU)]), h * 0.062 * k, s);
    for (let i = 0; i < n * 2; i++) { const x = (i + 0.5) * p / 2, up = i % 2 ? 1 : -1; curl(x + p * 0.02, m + up * h * 0.03, h * 0.215, up * HP, up, h * 0.055 * k, s); leafAt(x - p * 0.2, m - up * h * 0.02, h * 0.24, -up * 1.0, leaf); leafAt(x + p * 0.22, m - up * h * 0.06, h * 0.2, up * 2.3, leaf); }
    if (edge) for (const y of [h * 0.055, h * 0.945]) line([[0, y], [w, y]], h * 0.06, s);
  };
  const cloudAt = (x, y, s, col, w, fill) => {   // 祥雲
    g.save(); g.translate(x, y); g.scale(s, s);
    if (fill) { g.fillStyle = fill; g.beginPath(); for (const [a, b, r] of [[-26, 2, 15], [-4, -9, 19], [22, 0, 16], [40, 8, 9], [-42, 10, 8]]) { g.moveTo(a + r, b); g.arc(a, b, r, 0, TAU); } g.rect(-44, 4, 88, 14); g.fill(); }
    curl(-22, 1, 13, PI * 0.9, 1, w, col); curl(4, -7, 17, PI * 0.8, 1, w, col); curl(28, 3, 12, 0.2, -1, w, col); line([[-52, 18], [-34, 15], [0, 17], [34, 15], [54, 19]], w, col); line([[-35, 5], [-48, 12], [-52, 18]], w, col); line([[40, 6], [50, 12], [54, 19]], w, col);
    g.restore();
  };
  cell('flora', '#dfe3ea', (w, h) => {
    const V = '#a9c1dd', F = '#f4ecd8';
    line(run(96, t => [t * w, h / 2 + h * 0.15 * sin(t * 4 * TAU)]), 3, V);
    for (let i = 0; i < 4; i++) { const x = (i + 0.5) * w / 4; for (const s of [-1, 1]) { curl(x + s * 37, h / 2 + s * 4, 12, s > 0 ? PI : 0, s, 2.8, V); leafAt(x + s * 26, h / 2 - s * 9, 13, s > 0 ? -0.9 : PI - 0.9, V); leafAt(x + s * 52, h / 2 + s * 10, 13, s > 0 ? 0.7 : PI + 0.7, V); } flower(x, h / 2, 17, F, '#dba94c'); flower((i ? i : 4) * w / 4, h / 2 + 1, 10, F, '#dba94c'); if (!i) flower(0, h / 2 + 1, 10, F, '#dba94c'); }
    for (const y of [5, h - 5]) line([[0, y], [w, y]], 4, '#b9cbe2');
  });
  cell('leaf', '#c9d6e6', (w, h) => { const V = '#a7bfdc'; line([[0, h / 2], [w, h / 2]], 2.2, V); for (let i = 0; i < 16; i++) { const x = (i + 0.5) * w / 16, u = i % 2 ? 1 : -1; leafAt(x - 5, h / 2, 17, -0.75, V); leafAt(x - 5, h / 2, 17, 0.75, V); if (i % 4 === 1) flower(x + 13, h / 2 + u, 8, '#efe8d6', '#d6a548'); } for (const y of [4, h - 4]) line([[0, y], [w, y]], 3.4, V); });
  cell('gold', '#d9a441', (w, h) => scroll(w, h, 5, '#dcab4c')); cell('blue', '#8fb0cc', (w, h) => scroll(w, h, 5, '#7f9fbd', { leaf: '#c9a55a' })); cell('teal', '#cdb676', (w, h) => scroll(w, h, 5, '#d8bd72'));
  cell('shou', '#dcab4c', (w, h) => {   // 團壽字
    const s = '#dca84a', x = w / 2, y = h / 2, H = (a, b, q) => line([[x - b, y + a], [x + b, y + a]], q, s);
    g.strokeStyle = s; g.lineWidth = 9; g.beginPath(); g.arc(x, y, 68, 0, TAU); g.stroke(); line([[x, y - 60], [x, y + 60]], 8, s);
    for (const [a, b] of [[-42, 34], [-24, 48], [-8, 24], [8, 50], [26, 30], [43, 34]]) H(a, b, 7);
    for (const q of [-1, 1]) { line([[x + q * 48, y - 24], [x + q * 48, y - 8], [x + q * 34, y - 8]], 6.5, s); line([[x + q * 50, y + 8], [x + q * 50, y + 26], [x + q * 40, y + 26]], 6.5, s); line([[x + q * 18, y + 26], [x + q * 18, y + 43]], 6, s); }
  });
  cell('cloud', '#dcab4c', (w, h) => cloudAt(w / 2, h / 2, 1.3, '#dcab4c', 4.4)); cell('cloudB', '#9fbcd6', (w, h) => cloudAt(w / 2, h / 2, 1.3, '#c79a45', 4, '#a9c6de'));
  const petal = (s, w, h) => { curl(w / 2 - 18, h * 0.36, 15, 0, -1, 4.6, s); curl(w / 2 + 18, h * 0.36, 15, PI, 1, 4.6, s); line([[w / 2, h * 0.16], [w / 2, h * 0.74]], 4.6, s); leafAt(w / 2, h * 0.86, 24, -HP, s, 0.42); leafAt(w / 2, h * 0.62, 27, -HP - 0.8, s); leafAt(w / 2, h * 0.62, 27, -HP + 0.8, s); };
  cell('petal', '#dcab4c', (w, h) => petal('#dcab4c', w, h)); cell('petalB', '#8fb0cc', (w, h) => petal('#7c9dbb', w, h));
  cell('orchid', '#f4ecd8', (w, h) => {   // 胸前的一朵蘭花
    line([[70, 66], [56, 92], [30, 112]], 4, '#7f9a76'); line([[62, 82], [90, 104]], 3.4, '#7f9a76'); leafAt(34, 110, 26, -2.7, '#86a37c'); leafAt(90, 104, 22, 0.5, '#86a37c'); leafAt(52, 96, 22, 1.2, '#86a37c');
    g.fillStyle = '#f7f1e2'; for (const [a, l, q] of [[-HP, 33, 12], [0.6, 31, 11], [PI - 0.6, 31, 11], [-0.32, 33, 17], [PI + 0.32, 33, 17]]) { g.beginPath(); g.ellipse(66 + cos(a) * l * 0.56, 52 + sin(a) * l * 0.56, l * 0.56, q, a, 0, TAU); g.fill(); } g.fillStyle = '#e0a73f'; g.beginPath(); g.ellipse(66, 57, 8, 9, 0, 0, TAU); g.fill(); g.fillStyle = '#c4655a'; g.beginPath(); g.arc(66, 61, 4, 0, TAU); g.fill();
    flower(100, 98, 9, '#f7f1e2', '#e0a73f');
  });
  cell('apron', null, (w, h) => {   // 官差圍裙：紅底金線，雲在上、浪在下
    const s = '#dcab4c'; g.fillStyle = '#a02c26'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = i % 2 ? 'rgba(60,8,8,0.07)' : 'rgba(255,170,140,0.05)'; g.fillRect(0, i * 1.5, w, 1); }
    g.strokeStyle = s; g.lineWidth = 3; g.strokeRect(17, 12, w - 34, h * 2);
    for (const [x, y, q] of [[66, 58, 0.62], [132, 92, 0.62], [72, 134, 0.62], [128, 172, 0.55]]) cloudAt(x, y, q, s, 5.4);
    for (let r = 0; r < 5; r++) for (let i = -1; i < 6; i++) { const x = i * 40 + (r % 2 ? 20 : 0) + 20, y = 290 + r * 20; for (const q of [20, 13, 6]) { g.fillStyle = '#a02c26'; g.strokeStyle = s; g.lineWidth = 3; g.beginPath(); g.arc(x, y, q, PI, TAU); g.fill(); g.stroke(); } }
    for (const [x, y, q, d] of [[62, 268, 1, 1], [104, 250, 1.2, -1], [142, 268, 1, -1]]) { g.fillStyle = s; g.beginPath(); g.moveTo(x - 18 * q, y + 20); g.quadraticCurveTo(x - 12 * q * d, y - 10 * q, x + 4 * d, y - 22 * q); g.quadraticCurveTo(x + 2 * d, y - 4 * q, x + 18 * q, y + 20); g.fill(); curl(x + 9 * d * q, y - 14 * q, 9 * q, PI, d, 3.4, s); }
    g.fillStyle = s; for (const [x, y, q] of [[48, 226, 4], [84, 218, 3], [124, 214, 4], [154, 230, 3], [104, 206, 2.6]]) { g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill(); }
  });
  const words = (str, w, h, size, ink, gap) => { g.fillStyle = ink; g.font = `900 ${size}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; [...str].forEach((q, i) => g.fillText(q, w / 2, h / 2 + (i - (str.length - 1) / 2) * gap)); };
  cell('luck', '#1d1716', (w, h) => words('一見大吉', w, h, 84, '#1d1716', 92)); cell('peace', '#3a1712', (w, h) => words('天下太平', w, h, 46, '#3a1712', 47)); cell('just', '#2a1a12', (w, h) => words('善惡分明', w, h, 44, '#2a1a12', 47));
  cell('paint', '#f3efe6', (w, h) => {   // 八爺的臉譜：左右對稱的白紋，眉心一簇金焰
    for (const q of [1, -1]) {
      g.save(); g.translate(w / 2, 0); g.scale(q, 1); const W = '#f1ede4';
      const s = (pts, a, b) => { g.fillStyle = W; const n = pts.length - 1, L = [], R = []; pts.forEach((p, i) => { const e = pts[Math.min(n, i + 1)], f = pts[Math.max(0, i - 1)], l = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1, t = i / n, r = lerp(a, b, t) * sin(PI * (0.12 + 0.86 * t)) ** 0.6; L.push([p[0] - (e[1] - f[1]) / l * r, p[1] + (e[0] - f[0]) / l * r]); R.unshift([p[0] + (e[1] - f[1]) / l * r, p[1] - (e[0] - f[0]) / l * r]); }); g.beginPath(); for (const p of [...L, ...R]) g.lineTo(...p); g.fill(); };
      const cv = (p, a, b) => s(new THREE.CatmullRomCurve3(p.map(e => new THREE.Vector3(...e, 0))).getPoints(24).map(e => [e.x, e.y]), a, b);
      cv([[14, 100], [22, 72], [40, 54], [58, 62], [54, 78]], 7, 4); cv([[30, 118], [36, 92], [58, 80]], 5, 3);
      cv([[112, 84], [134, 96], [146, 122], [136, 142]], 7, 4); cv([[122, 150], [142, 156], [153, 176], [140, 190]], 7, 4); cv([[36, 176], [62, 194], [98, 194], [120, 178]], 5.5, 5.5); cv([[72, 206], [100, 208], [126, 198]], 5, 3); cv([[16, 150], [14, 176], [26, 196]], 5, 3);
      g.restore();
    }
    g.fillStyle = '#e8b13f'; g.beginPath(); g.moveTo(w / 2, 34); g.bezierCurveTo(w / 2 + 6, 58, w / 2 + 25, 66, w / 2 + 15, 92); g.quadraticCurveTo(w / 2, 112, w / 2 - 15, 92); g.bezierCurveTo(w / 2 - 25, 66, w / 2 - 6, 58, w / 2, 34); g.fill(); g.fillStyle = '#a5381f'; g.beginPath(); g.ellipse(w / 2, 86, 6, 10, 0, 0, TAU); g.fill();
  });
  cell('card', null, (w, h) => { g.fillStyle = '#f6f5f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a78a8'; g.fillRect(0, 0, w, 22); g.fillStyle = '#c9d3dc'; g.fillRect(26, 34, 44, 46); g.fillStyle = '#6c7884'; g.beginPath(); g.arc(48, 52, 10, 0, TAU); g.fill(); g.beginPath(); g.ellipse(48, 78, 18, 14, 0, PI, TAU); g.fill(); g.fillStyle = '#8a949e'; g.fillRect(22, 90, 52, 7); g.fillRect(30, 103, 36, 6); });
  cell('star', '#fffdf4', (w, h) => { for (const [c, R] of [['#fffdf4', 45], ['#f2b93b', 37]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU - HP, r = R + 9 * cos(5 * (a + HP)); g.lineTo(w / 2 + cos(a) * r, h / 2 + 2 + sin(a) * r); } g.fill(); } g.fillStyle = '#4a3018'; for (const s of [-1, 1]) { g.beginPath(); g.arc(w / 2 + s * 13, h / 2 - 3, 4.6, 0, TAU); g.fill(); } g.strokeStyle = '#4a3018'; g.lineWidth = 4; g.beginPath(); g.arc(w / 2, h / 2 + 5, 11, 0.3, PI - 0.3); g.stroke(); });
  cell('lotus', '#a8772a', (w, h) => { const s = '#a06f24'; for (const a of [-1.15, -0.6, 0, 0.6, 1.15]) { const x = w / 2 + sin(a) * 6, y = h * 0.72, l = 46 - Math.abs(a) * 8; line([[x, y], [x + sin(a - 0.24) * l * 0.62, y - cos(a - 0.24) * l * 0.62], [x + sin(a) * l, y - cos(a) * l], [x + sin(a + 0.24) * l * 0.62, y - cos(a + 0.24) * l * 0.62], [x, y]], 3.6, s); } for (const q of [-1, 1]) { curl(w / 2 + q * 50, h * 0.56, 15, q > 0 ? PI : 0, q, 3.8, s); line([[w / 2 + q * 8, h * 0.76], [w / 2 + q * 30, h * 0.8], [w / 2 + q * 62, h * 0.7]], 3.6, s); } });
  cell('stove', null, (w, h) => { g.fillStyle = '#a8342a'; g.fillRect(0, 0, w, h); words('灶君', w, h, 130, '#f2d38a', 150); });   // 圖還沒載入前先頂著
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  pending.push(new Promise(ok => { const i = new Image(); i.onload = () => { g.drawImage(i, ...CELL.stove); t.needsUpdate = true; ok(); }; i.onerror = ok; i.src = baseUrl + 'stove-god.jpg' + ver; }));
  return t;
}
export const castMap = () => (atlas ||= drawAtlas());
// 廚房牆上的灶神年畫：rect 是它在圖上的位置
export const stoveArt = () => ({ rect: CELL.stove.map((v, i) => (v + (i < 2 ? 1 : -2)) / SZ), mat: material('live', { map: castMap() }) });

// ====================================================================
// 共用零件
// ====================================================================
const MX = new THREE.Matrix4(), NX = new THREE.Matrix3(), VX = new THREE.Vector3(), SX = new THREE.Vector3(), QX = new THREE.Quaternion(), EX = new THREE.Euler();
// 把做好的一組零件轉好角度，整個搬進另一組
function join(k, sub, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = 1, order = 'YXZ' } = {}) {
  MX.compose(VX.set(x, y, z), QX.setFromEuler(EX.set(rx, ry, rz, order)), SX.setScalar(s)); NX.getNormalMatrix(MX);
  const b = k.p.length / 3;
  for (let i = 0; i < sub.p.length; i += 3) { VX.fromArray(sub.p, i).applyMatrix4(MX); k.p.push(VX.x, VX.y, VX.z); VX.fromArray(sub.n, i).applyMatrix3(NX).normalize(); k.n.push(VX.x, VX.y, VX.z); }
  for (const v of sub.c) k.c.push(v); for (const v of sub.u) k.u.push(v); for (const v of sub.m) k.m.push(v); for (const v of sub.i) k.i.push(b + v);
  k.parts += sub.parts; return k;
}
// 衣服的形狀：ys＝[[高度, 半徑], …]，on(角度, 高度, 往外幾倍) 是表面上的一點（角度 0 正前方，正的在畫面右邊）
function shape(ys, { sz = 0.84, g = 1, wave = null } = {}) {
  const f = curve1(ys), r = y => f(y) * g;
  return { r, lo: ys[0][0], hi: ys[ys.length - 1][0], on: (a, y, q = 1) => { const R = r(y) * q * (wave ? wave(a, y) : 1); return [sin(a) * R, y, cos(a) * R * sz]; } };
}
const wrap = (k, m, S, y0, y1, { nu = 30, nv = 8, a0 = 0, a1 = TAU, q = 1, flip = false } = {}) => k.add(surf(nu, nv, (u, v) => S.on(lerp(a0, a1, u), lerp(y0, y1, v), q), { axis: true, wu: 1.2, wv: 0.6, flip }), m);
const hoop = (k, m, S, y, t, { q = 1, n = 30, seg = 5, a0 = PI, a1 = PI + TAU, flat = 1 } = {}) => k.add(tube(run(n, i => S.on(lerp(a0, a1, i), y, q)), t, seg, { caps: a1 - a0 < TAU - 0.01, flat }), m);
const under = (k, m, S, y, q = 0.97) => k.add(surf(20, 1, (u, v) => { const p = S.on(u * TAU, y, q); return [p[0] * v, y + 0.012 * (1 - v), p[2] * v]; }, { flip: true }), tone(m, 0.4));
// 繡片：fn(u, v) 是布面上的位置，u 左到右、v 下到上；n＝花邊橫向重複幾段
function stitch(k, m, name, nu, nv, fn, { n = 1, d = EMB, mir = false } = {}) {
  const [x, y, w, h] = CELL[name].map(v => v / SZ), e = 1.5 / SZ;
  for (let i = 0; i < n; i++) {
    const g = surf(nu, nv, (u, v) => fn((i + u) / n, v), { axis: true, wu: 1, wv: 1 });
    for (let q = 0; q < g.u.length; q += 2) { const a = mir ? 1 - g.u[q] : g.u[q]; g.u[q] = x + e + a * (w - e * 2); g.u[q + 1] = y + e + (1 - g.u[q + 1]) * (h - e * 2); }
    k.add(g, { ...m, d }, 0, 0, 0, { uv: [0, 0] });
  }
  return k;
}
const band = (k, m, S, name, y0, y1, n, { q = 1.012, nu = 9, nv = 1 } = {}) => stitch(k, m, name, nu, nv, (u, v) => S.on(u * TAU + PI, lerp(y0, y1, v), q), { n });
const badge = (k, m, name, S, a, y, w, h, { q = 1.012, nu = 6, nv = 5, d } = {}) => stitch(k, m, name, nu, nv, (u, v) => S.on(a + (u - 0.5) * w / S.r(y), y + (v - 0.5) * h, q), { d });
// 斜斜貼在衣服上的一條：pts＝[[角度, 高度], …]，w＝寬
function ribbon(S, pts, w, q = 1.014) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal'), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  return (u, v) => { c.getPoint(clamp(u), A); c.getPoint(clamp(u - 0.012), B); c.getPoint(clamp(u + 0.012), C); const r = S.r(A.y), dx = (C.x - B.x) * r, dy = C.y - B.y, l = Math.hypot(dx, dy) || 1, o = (v - 0.5) * w; return S.on(A.x + dy / l * o / r, A.y - dx / l * o, q); };
}
const piping = (k, m, rib, t = 0.005, n = 16, vs = [0, 1]) => { for (const v of vs) k.add(tube(run(n, i => rib(i, v)), t, 5), m); };
// 會往外張開的袖子：path＝中心線，rf＝半徑；開口跟著手臂的方向斜
function sleeve(path, rf, droop = 0) {
  const c = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)), false, 'centripetal'), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  return (a, t, q = 1) => { t = clamp(t); c.getPoint(t, A); c.getPoint(clamp(t - 0.03), B); c.getPoint(clamp(t + 0.03), C); const x = C.x - B.x, y = C.y - B.y, l = Math.hypot(x, y) || 1, r = rf(t) * q; return [A.x - y / l * sin(a) * r, A.y + x / l * sin(a) * r - droop * t * t * Math.max(0, -cos(a)) , A.z + cos(a) * r * (1 + droop * 2 * t)]; };
}
// surf 的法線是「離原點朝外」；袖子這種彎管改用自己的中心線來判斷內外
function pipeOn(k, m, S, { t0 = 0, t1 = 1, nu = 18, nv = 9, q = 1, name = null, n = 1, inside = false } = {}) {
  const [cx, cy, cw, ch] = name ? CELL[name].map(v => v / SZ) : [0, 0, 0, 0];
  for (let s = 0; s < n; s++) {
    const g = { p: [], n: [], u: [], i: [] };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = (s + i / nu) / n, a = u * TAU, t = lerp(t0, t1, j / nv), e = 0.004, p = S(a, t, q), o = S(a, t, q * 0.5), d1 = S(a + 0.02, t, q), d0 = S(a - 0.02, t, q), f1 = S(a, clamp(t + e), q), f0 = S(a, clamp(t - e), q);
      const ax = d1[0] - d0[0], ay = d1[1] - d0[1], az = d1[2] - d0[2], bx = f1[0] - f0[0], by = f1[1] - f0[1], bz = f1[2] - f0[2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.hypot(x, y, z) || 1, w = (x * (p[0] - o[0]) + y * (p[1] - o[1]) + z * (p[2] - o[2]) < 0) !== inside ? -1 / l : 1 / l;
      g.p.push(...p); g.n.push(x * w, y * w, z * w); if (name) g.u.push(cx + i / nu * cw, cy + (j / nv) * ch); else g.u.push(u * 0.6, t * 0.4);
    }
    const tri = (a, b, c) => { const A = a * 3, B = b * 3, C = c * 3, ux = g.p[B] - g.p[A], uy = g.p[B + 1] - g.p[A + 1], uz = g.p[B + 2] - g.p[A + 2], vx = g.p[C] - g.p[A], vy = g.p[C + 1] - g.p[A + 1], vz = g.p[C + 2] - g.p[A + 2]; const d = (uy * vz - uz * vy) * g.n[A] + (uz * vx - ux * vz) * g.n[A + 1] + (ux * vy - uy * vx) * g.n[A + 2]; if (d >= 0) g.i.push(a, b, c); else g.i.push(a, c, b); };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; tri(a, a + 1, b + 1); tri(a, b + 1, b); }
    k.add(g, name ? { ...m, d: EMB } : m, 0, 0, 0, name ? { uv: [0, 0] } : {});
  }
}
const cuffRim = (k, m, S, t, r, q = 1, n = 20) => k.add(tube(run(n, i => S(i * TAU, t, q)), r, 6, { caps: false }), m);

// ---------- 手：手掌、四根手指、大拇指 ----------
function hand(k, s, skin, [x, y, z] = HAND) {
  k.add(ball(0.049, 12, 9), skin, s * x, y + 0.006, z, { sx: 0.76, sy: 1.08, sz: 1.0 });
  for (let i = 0; i < 4; i++) { const zz = z + 0.034 - i * 0.0222, l = [0.044, 0.053, 0.05, 0.038][i]; k.add(tube([[s * (x + 0.004), y - 0.024, zz], [s * (x + 0.004), y - 0.034 - l * 0.6, zz + 0.002], [s * (x - 0.014), y - 0.038 - l, zz + 0.004]], t => 0.0146 * Math.sqrt(1 - 0.93 * clamp((t - 0.72) / 0.28) ** 2), 7, { curve: true, steps: 6 }), skin); }
  k.add(tube([[s * (x - 0.02), y + 0.022, z + 0.026], [s * (x - 0.032), y - 0.008, z + 0.05], [s * (x - 0.026), y - 0.04, z + 0.056]], t => 0.0162 * Math.sqrt(1 - 0.93 * clamp((t - 0.7) / 0.3) ** 2), 7, { curve: true, steps: 6 }), skin);
}
// 握拳：棍子沿著 Y 軸穿過去，指頭繞在 +Z 那一面
function fist(skin, r = 0.018) {
  const k = new Kit(); k.add(ball(0.05, 12, 9), skin, 0, 0, -0.022, { sx: 0.95, sy: 0.98, sz: 0.78 });
  for (let i = 0; i < 4; i++) { const y = 0.036 - i * 0.0235; k.add(tube([[0.044, y, -0.02], [0.046, y, 0.012], [0.026, y, r + 0.02], [-0.006, y, r + 0.019], [-0.026, y, r + 0.004]], t => 0.0142 * Math.sqrt(1 - 0.9 * clamp((t - 0.8) / 0.2) ** 2), 7, { curve: true, steps: 9 }), skin); }
  k.add(tube([[-0.034, 0.02, -0.02], [-0.044, 0.028, 0.008], [-0.022, 0.034, r + 0.026]], t => 0.0158 * Math.sqrt(1 - 0.9 * clamp((t - 0.75) / 0.25) ** 2), 7, { curve: true, steps: 7 }), skin);
  return k;
}
// ---------- 臉 ----------
// az/po 眼睛位置、r 大小、lid 眼皮蓋下來多少、white 要不要眼白、lash 睫毛幾根、liner 眼線、brow [粗, 內端高, 外端高, 弧度]
function visage(k, skin, o) {
  const { az = 0.375, po = 1.63, r = 0.0345, tall = 1.3, lid = 0, white = false, lash = 0, liner = 0x15100f, iris = 0x4a2c1c, brow, browAt = 1.33, browAz = 0.38, H, nose = 0.023, cheek = 0xec7f6c, ear = 1, smile = false } = o;
  const dark = mt(0x17110f, 0.1), lin = mt(liner, 0.45), sk2 = tone(skin, 0.84);
  k.add(surf(30, 22, (u, v) => onHead(u * TAU, Math.max(0.0005, v) * PI)), skin);
  for (const s of [-1, 1]) {
    const at = (x, y, q = 1.012) => onHead(s * (az + x), po + y, q);   // x 往外、y 往下（角度）
    if (smile) { k.add(tube(arc(10, t => at(t * 0.16, -0.085 * (1 - t * t) + 0.02)), t => 0.0105 * (0.55 + 0.45 * sin(t * PI)), 6), dark); for (const [x, y] of [[0.2, -0.03], [0.21, 0.035]]) k.add(tube([at(x, y, 1.004), at(x + 0.1, y * 2.1, 1.0)], t => 0.0036 * (1 - t * 0.7), 4), sk2); }
    else {
      const e = onHead(s * az, po, 0.985), ry = s * az;
      if (white) k.add(ball(r * 1.24, 16, 11), mt(0xfaf7ef, 0.2), ...onHead(s * az, po, 0.97), { ry, sx: 1.02, sy: tall * 1.0, sz: 0.62 });
      const b = k.p.length / 3; k.add(ball(r * (white ? 0.86 : 1), 16, 12), dark, ...(white ? onHead(s * (az - 0.025), po + 0.012, 1.052) : e), { ry, sx: 0.96, sy: tall, sz: white ? 0.42 : 0.66 });
      paint(k, b, iris, (x, y, z) => 0.75 * sm(e[1] - r * 0.15, e[1] - r * tall, y));   // 眼珠下緣透一點棕色
      const h = onHead(s * az - r * 1.15, po + r * (lid ? lid * 3.4 - 1.5 : -1.7), white ? 1.102 : 1.066); k.add(ball(r * 0.31, 8, 6), mt(0xffffff, 0.3, { e: 0.6 }), ...h, { sz: 0.7 });
      const h2 = onHead(s * az + r * 1.5, po + r * 1.9, white ? 1.095 : 1.058); k.add(ball(r * 0.14, 6, 5), mt(0xffffff, 0.3, { e: 0.5 }), ...h2);
      const w = r * 4.5, up = r * tall * 4.45 * (1 - lid * 0.95);
      if (lid) k.add(ball(r * 1.13, 18, 9, 0, 0.5), { ...tone(skin, 0.985), r: 0.85 }, ...onHead(s * az, po - r * tall * 4.2 * (0.5 - lid * 0.62), 0.985), { ry, sx: 1.03, sy: tall * 0.96, sz: 0.78 });
      k.add(tube(arc(10, t => at(t * w, -up * (1 - 0.62 * t * t) + (t > 0 ? t * t * r * 0.9 : 0), 1.024 + (lid ? 0.018 : 0))), t => r * 0.17 * (0.35 + 0.75 * t) * (t > 0.94 ? 0.5 : 1), 6, { flat: 0.8 }), lin);   // 上眼線，眼尾粗
      for (let i = 0; i < lash; i++) { const t = 0.98 - i * 0.2, y = -up * (1 - 0.62 * t * t) + t * t * r * 0.9; k.add(tube([at(t * w, y, 1.022), at(t * w + r * 1.15, y - r * (0.75 + i * 0.5), 1.05)], q => r * 0.125 * (1 - q) + 0.0006, 5), lin); }
      if (o.crease) k.add(tube(arc(8, t => at(t * w * 0.92, -up * (1 - 0.6 * t * t) - r * 1.6, 1.002)), 0.0028, 4), sk2);
      if (o.bag) k.add(tube(arc(8, t => at(t * w * 0.8, r * tall * 4.6 * (1 - 0.5 * t * t) + 0.02, 1.0)), t => 0.0052 * sin(PI * (0.1 + 0.8 * (t + 1) / 2)), 5, { flat: 0.6 }), mt(o.bag, 0.75));
    }
    if (brow) { const [th, a, b, c] = brow; k.add(tube(arc(8, t => onHead(s * (browAz + t * 0.17), browAt + lerp(a, b, (t + 1) / 2) - c * (1 - t * t), 1.014)), t => th * sin(PI * (0.16 + 0.76 * (1 - t) ** 0.9)) ** 0.75, 7, { flat: 0.62 }), H); }
    if (cheek) blush(k, s * 0.68, po + 0.26, 0.21, 0.165, skin, cheek);
    if (ear) k.add(ball(0.05 * ear, 12, 9), skin, s * 0.262, -0.024, -0.012, { sx: 0.5, sy: 1.16, sz: 0.82, ry: s * 0.25 }); if (ear) k.add(tube(arc(9, t => [s * (0.262 + 0.021 * ear), -0.024 + sin(t * 2.1 + 0.35) * 0.036 * ear, -0.004 + cos(t * 2.1 + 0.35) * 0.022 * ear]), t => 0.0062 * ear, 5), tone(skin, 0.93)); if (ear) k.add(ball(0.024 * ear, 8, 6), tone(skin, 0.82), s * (0.262 + 0.013 * ear), -0.026, 0.002, { sx: 0.35, sy: 1.1, sz: 0.75, ry: s * 0.25 });
  }
  const no = onHead(0, po + 0.13, 1.0); k.add(ball(nose, 12, 9), mt(new THREE.Color(skin.c).lerp(new THREE.Color(o.noseTo ?? 0xe58a72), o.noseMix ?? 0.24).getHex(), 0.45), ...no, { sx: 1.12, sy: 0.88, sz: o.noseZ ?? 0.62 });
}
const mouthLine = (k, c, w, y, bend, th = 0.0066) => k.add(tube(arc(10, t => onHead(t * w, y + bend * (1 - t * t), 1.01)), t => th * (0.5 + 0.5 * sin(t * PI)), 5), mt(c, 0.5));
const frames = (k, m, r, th, { tall = 1, y = 0, k: kk = 1.105, az = 0.375 } = {}) => {   // 眼鏡
  for (const s of [-1, 1]) { const c = onHead(s * az, 1.63, kk); k.add(tube(arc(24, t => [cos(t * PI) * r, sin(t * PI) * r * tall, 0]), th, 6, { caps: false }), m, c[0], c[1] + y, c[2], { ry: s * 0.3 }); const e = [c[0] + s * r * 0.95, c[1] + y + r * 0.25, c[2] - s * 0 - 0.02]; k.add(tube([e, [s * 0.262, e[1] + 0.004, 0.12], [s * 0.284, 0.0, -0.01]], th * 0.85, 5, { curve: true }), m); }
  const c = onHead(az, 1.63, kk), x = c[0] - r * 0.92; k.add(tube([[-x, c[1] + y + 0.006, c[2] + 0.014], [0, c[1] + y + 0.02, c[2] + 0.022], [x, c[1] + y + 0.006, c[2] + 0.014]], th * 0.9, 5, { curve: true }), m);
};
// ---------- 頭髮 ----------
// 頭皮上的一層，表面有一束一束的溝；front／side／back＝三個方向蓋到多低
function scalp(front, side, back, { th = 1.085, n = 20, deep = 0.016, twist = 0, nu = 80, nv = 11 } = {}) {
  const L = az => { const c = cos(az); return c > 0 ? lerp(side, front, sm(0.18, 0.72, c)) : lerp(side, back, sm(0, 0.8, -c)); };
  return surf(nu, nv, (u, v) => { const az = u * TAU, g = Math.abs(sin((az + twist * v) * n / 2)) ** 0.55 - 0.6; return onHead(az, Math.max(0.001, v * L(az)), (th - (th - 0.985) * sm(0.86, 1, v)) * (1 + deep * g * sm(0.12, 0.45, v))); });
}
// 一束頭髮：沿著 path(t) 走，寬的那一面永遠朝外（out），像捏好的黏土貼在頭上。W、D＝半寬、半厚；bow＝順著頭型彎的程度
const V3 = THREE.Vector3;
function strand(path, out, W, D, steps, seg, { cap = false, bow = 0 } = {}) {
  const g = { p: [], n: [], u: [], i: [] }, T = new V3(), O = new V3(), S = new V3(), q = new V3();
  for (let j = 0; j <= steps; j++) {
    const t = j / steps, p = path(t), w = Math.max(W(t), 1e-4), d = Math.max(D(t), 1e-4); T.subVectors(path(Math.min(1, t + 0.004)), path(Math.max(0, t - 0.004))).normalize(); out(p, O); O.addScaledVector(T, -O.dot(T)).normalize(); S.crossVectors(T, O);
    for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, x = cos(a) * w, y = sin(a) * d - x * x * bow; q.copy(p).addScaledVector(S, x).addScaledVector(O, y); g.p.push(q.x, q.y, q.z); q.set(0, 0, 0).addScaledVector(S, cos(a) / w).addScaledVector(O, sin(a) / d + 2 * x * bow * cos(a) / w).normalize(); g.n.push(q.x, q.y, q.z); g.u.push(i / seg * 0.2, t * 0.4); }
  }
  const tri = (A, B, C) => { const [x, y, z] = [A * 3, B * 3, C * 3], ux = g.p[y] - g.p[x], uy = g.p[y + 1] - g.p[x + 1], uz = g.p[y + 2] - g.p[x + 2], vx = g.p[z] - g.p[x], vy = g.p[z + 1] - g.p[x + 1], vz = g.p[z + 2] - g.p[x + 2]; if ((uy * vz - uz * vy) * g.n[x] + (uz * vx - ux * vz) * g.n[x + 1] + (ux * vy - uy * vx) * g.n[x + 2] >= 0) g.i.push(A, B, C); else g.i.push(A, C, B); };
  for (let j = 0; j < steps; j++) for (let i = 0; i < seg; i++) { const e = j * (seg + 1) + i, f = e + seg + 1; tri(e, e + 1, f + 1); tri(e, f + 1, f); }
  if (cap) { const o = g.p.length / 3, e = steps * (seg + 1), p = path(1); for (let i = 0; i <= seg; i++) { g.p.push(g.p[(e + i) * 3], g.p[(e + i) * 3 + 1], g.p[(e + i) * 3 + 2]); g.n.push(T.x, T.y, T.z); g.u.push(0, 0.4); } g.p.push(p.x, p.y, p.z); g.n.push(T.x, T.y, T.z); g.u.push(0, 0.4); for (let i = 0; i < seg; i++) tri(o + i, o + i + 1, o + seg + 1); }
  return g;
}
const through = pts => new THREE.CatmullRomCurve3(pts.map(p => new V3(...p)), false, 'centripetal');
// 貼著頭皮走的髮束，pts＝[[az, po, 離頭皮幾倍], …]；根埋在頭髮裡，blunt＝尾端是剪平的
function tress(pts, w, th, { blunt = false, n = 10, seg = 9, tip = 0.03 } = {}) {
  const c = through(pts), e = new V3(), f = blunt ? t => (0.45 + 0.55 * sm(0, 0.4, t)) * Math.sqrt(1 - 0.8 * clamp((t - 0.9) / 0.1) ** 2) : t => Math.max(tip, sin(PI * Math.min(1, t * 0.78 + 0.22)) ** 0.75) * (0.35 + 0.65 * sm(0, 0.28, t));
  return strand(t => { c.getPoint(t, e); return new V3(...onHead(e.x, e.y, e.z - 0.09 * (1 - sm(0, 0.24, t)))); }, (p, o) => o.copy(p), t => w * f(t), t => th * f(t), n, seg, { cap: blunt, bow: 1.5 });
}
// 垂下來的頭髮。w、th 可以是 t→半寬、半厚；cx、cz＝頭的中軸
function fall(pts, w, th, { steps = 14, seg = 9, cx = 0, cz = 0 } = {}) {
  const c = through(pts), f = t => Math.max(0.04, sin(PI * Math.min(1, t * 0.72 + 0.28)) ** 0.7), fn = v => (typeof v === 'function' ? v : t => v * f(t));
  return strand(t => c.getPoint(clamp(t)), (p, o) => o.set(p.x - cx, 0, p.z - cz), fn(w), fn(th), steps, seg);
}
const limb = (pts, r, seg = 9, steps = 12, o = {}) => tube(pts, r, seg, { curve: true, steps, ...o });

// ---------- 油紙傘：尖端在原點，往 +Y 收成一束，握把在最上面 ----------
function umbrella() {
  const k = new Kit(), RED = mt(0xa8473a, 0.7, { d: CLOTH }), WD = mt(0x7a5232, 0.5, { d: WOOD }), DK = mt(0x5a3b24, 0.5, { d: WOOD }), N = 14, f = curve1([[0.05, 0.026], [0.2, 0.05], [0.42, 0.068], [0.62, 0.077]]);
  k.add(lathe([[0, 0], [0.012, 0.002], [0.017, 0.022], [0.022, 0.03], [0.03, 0.07], [0.026, 0.075], [0, 0.075]], 12), DK);
  const b = k.p.length / 3; k.add(surf(N * 4, 8, (u, v) => { const a = u * TAU, y = lerp(0.05, 0.62, v), r = f(y) * (1 - 0.2 * Math.abs(cos(a * N / 2)) ** 5); return [sin(a) * r, y, cos(a) * r]; }, { axis: true }), RED);
  paint(k, b, 0x6e1f18, (x, y, z) => 0.75 * Math.abs(cos(Math.atan2(x, z) * N / 2)) ** 5);
  k.add(surf(18, 1, (u, v) => [sin(u * TAU) * 0.071 * v, 0.612, cos(u * TAU) * 0.071 * v]), mt(0x6e1f18, 0.8), 0, 0, 0);
  for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * TAU; k.add(cyl(0.0062, 0.0062, 0.045, 6, 0.001), DK, sin(a) * 0.07, 0.6, cos(a) * 0.07); }
  k.add(cyl(0.012, 0.012, 0.16, 8), WD, 0, 0.6, 0); k.add(lathe([[0, 0], [0.017, 0.003], [0.019, 0.02], [0.0165, 0.05], [0.0165, 0.12], [0.02, 0.135], [0.02, 0.152], [0.012, 0.16], [0, 0.161]], 12), WD, 0, 0.73, 0); for (const y of [0.765, 0.85]) k.add(tube(arc(12, t => [sin(t * PI) * 0.0175, y, cos(t * PI) * 0.0175]), 0.0035, 4, { caps: false }), DK);
  return k;
}
// 六塊身體都補上柔和的陰影
function finish(kits, ax, hs) {
  softShade(kits.body, 0, 0, 0, [1, 2, 5, 6]); softShade(kits.head, 0, HEAD, 0, [0], BLOBS, false, hs); softShade(kits.armL, -ax, ARM, 0, [5, 6]); softShade(kits.armR, ax, ARM, 0, [5, 6]); softShade(kits.legL, -0.105, 0.5, 0, [4]); softShade(kits.legR, 0.105, 0.5, 0, [3]);
}

// ====================================================================
// 阿蘭：藍布大襟衫、百褶裙、草鞋、背後一把油紙傘，頭上一朵蘭花，長辮子垂在胸前
// ====================================================================
CASTS.alan = () => {
  const SK = mt(0xd8e2ec, 0.5), N = cloth(0x5e7196), NV = cloth(0x4b536f), PIPE = mt(0xa9c0dd, 0.7), RED = mt(0xbf3d30, 0.45), HR = mt(0x2b272d, 0.6), HR2 = tone(HR, 1.28), STR = mt(0xcfae6e, 0.9, { d: WEAVE }), ax = 0.196, hs = 1.09;
  const body = new Kit(), S = shape([[0.505, 0.247], [0.56, 0.24], [0.66, 0.225], [0.8, 0.217], [0.9, 0.211], [0.965, 0.189], [1.02, 0.138], [1.056, 0.088]]);
  body.add(cyl(0.078, 0.076, 0.1, 14, 0), SK, 0, 1.01, 0);
  // 百褶裙
  const F = 22, pleat = a => { const p = (((a / TAU) * F) % 1 + 1) % 1; return p < 0.8 ? p / 0.8 : (1 - p) / 0.2; }, K = shape([[0.145, 0.284], [0.25, 0.268], [0.4, 0.247], [0.53, 0.226]], { wave: (a, y) => 0.945 + 0.1 * pleat(a) * (1 - sm(0.2, 0.6, y) * 0.72) });
  { const b = body.p.length / 3; wrap(body, NV, K, 0.145, 0.53, { nu: F * 5, nv: 6 }); paint(body, b, 0x1a2036, (x, y, z) => 0.62 * (1 - pleat(Math.atan2(x, z))) ** 2); paint(body, b, 0x1a2033, (x, y, z) => 0.85 * sm(0.205, 0.165, y + 0.012 * sin(Math.atan2(x, z) * 9) + 0.008 * sin(Math.atan2(x, z) * 23))); under(body, NV, K, 0.155); }   // 下襬泡過水，顏色深
  band(body, mt(0x4b536f, 0.6), K, 'leaf', 0.205, 0.248, 11, { nu: 10, q: 1.008 });
  // 大襟衫
  wrap(body, N, S, 0.505, 1.056, { nu: 34, nv: 12 }); under(body, N, S, 0.512); band(body, mt(0x5e7196, 0.6), S, 'flora', 0.518, 0.585, 5, { nu: 8 }); hoop(body, N, S, 0.508, 0.009, { q: 1.005 });
  const open = ribbon(S, [[0.42, 1.018], [0.05, 0.985], [-0.45, 0.925], [-0.95, 0.842], [-1.32, 0.77], [-1.5, 0.705]], 0.054), side = ribbon(S, [[-1.5, 0.72], [-1.5, 0.65], [-1.5, 0.575]], 0.046, 1.013);
  stitch(body, mt(0x5e7196, 0.6), 'flora', 22, 2, open); stitch(body, mt(0x5e7196, 0.6), 'flora', 8, 2, (u, v) => side(u, v)); piping(body, PIPE, open, 0.0042, 24); piping(body, PIPE, side, 0.0036, 6);
  { const C = shape([[1.012, 0.128], [1.04, 0.112], [1.084, 0.103]], { sz: 0.92 }); wrap(body, N, C, 1.012, 1.084, { nu: 24, nv: 3 }); wrap(body, tone(N, 0.6), C, 1.04, 1.084, { nu: 24, nv: 1, q: 0.94, flip: true }); hoop(body, PIPE, C, 1.084, 0.0048, { q: 0.985, n: 26 }); }
  const frog = (a, y, rz) => { const p = S.on(a, y, 1.035), f = new Kit(); for (const s of [-1, 1]) f.add(tube([[s * 0.008, 0, 0], [s * 0.028, 0.0075, 0], [s * 0.041, 0, 0], [s * 0.028, -0.0075, 0], [s * 0.008, 0, 0]], 0.0046, 5, { curve: true, steps: 14 }), RED); f.add(ball(0.0115, 9, 7), RED, 0, 0, 0.004); join(body, f, ...p, { ry: a, rz }); };
  join(body, (() => { const f = new Kit(); for (const s of [-1, 1]) f.add(tube([[s * 0.008, 0, 0], [s * 0.028, 0.0075, 0], [s * 0.041, 0, 0], [s * 0.028, -0.0075, 0], [s * 0.008, 0, 0]], 0.0046, 5, { curve: true, steps: 14 }), RED); f.add(ball(0.0115, 9, 7), RED, 0, 0, 0.004); return f; })(), 0, 1.045, 0.114, { rx: -0.2 }); frog(-0.72, 0.885, -0.62); frog(-1.5, 0.63, 0);
  badge(body, mt(0x5e7196, 0.6), 'orchid', S, 0.44, 0.865, 0.1, 0.1);
  // 背帶和背上的傘
  { const st = ribbon(S, [[1.15, 1.0], [0.75, 0.985], [0.3, 0.9], [-0.35, 0.785], [-0.95, 0.69], [-1.6, 0.625], [-2.3, 0.66], [-2.9, 0.77], [-3.5, 0.9], [-4.1, 0.985], [-4.7, 1.0]], 0.024, 1.03); body.add(surf(60, 1, st, { axis: true, wu: 1.2, wv: 0.05 }), mt(0x2a2f42, 0.7)); piping(body, mt(0x20242f, 0.7), st, 0.0035, 60); }
  join(body, umbrella(), 0.2, 0.43, -0.235, { rz: 0.62, rx: 0.05 });
  // 袖子：七分寬袖
  const arm = s => {
    const k = new Kit(), A = sleeve([[-s * 0.02, 0.0, 0], [s * 0.04, -0.09, 0], [s * 0.08, -0.2, 0.008], [s * 0.102, -0.318, 0.02]], t => lerp(0.072, 0.097, t ** 2.2));
    k.add(ball(0.0725, 14, 9), N, -s * 0.018, 0, 0, { sy: 0.95 }); pipeOn(k, N, A, { t0: 0, t1: 1, nu: 22, nv: 9 }); pipeOn(k, mt(0x5e7196, 0.6), A, { t0: 0.76, t1: 0.97, q: 1.018, nu: 12, nv: 2, name: 'flora', n: 2 }); cuffRim(k, N, A, 1, 0.0075); cuffRim(k, PIPE, A, 0.745, 0.0036, 1.02);
    pipeOn(k, tone(N, 0.55), A, { t0: 0.8, t1: 1, q: 0.95, nu: 18, nv: 1, inside: true }); k.add(surf(16, 1, (u, v) => { const p = A(u * TAU, 0.84, 0.94 * v); return p; }, { flip: true }), tone(N, 0.35));
    k.add(limb([[s * 0.075, -0.24, 0.014], [s * 0.094, -0.33, 0.028], [s * 0.099, -0.405, 0.04]], t => lerp(0.043, 0.037, t), 11, 6), SK); hand(k, s, SK, [0.1, -0.424, 0.042]); return k;
  };
  // 光腳穿草鞋
  const leg = s => {
    const k = new Kit(), y = -0.5; k.add(lathe([[0.034, -0.45], [0.043, -0.43], [0.047, -0.36], [0.054, -0.26], [0.056, -0.16], [0, -0.13]], 13), SK);
    k.add(soft(0.098, 0.062, 0.18, 0.029, 3, 0.006), SK, 0, y + 0.052, 0.022); for (let i = 0; i < 5; i++) k.add(ball([0.0205, 0.0165, 0.0155, 0.0145, 0.0135][i], 9, 7), SK, -s * (0.032 - [0, 0.0265, 0.045, 0.062, 0.077][i]), y + 0.04, 0.122 - [0, -0.002, 0.003, 0.012, 0.024][i], { sy: 0.92, sz: 1.2 });
    k.add(slab(rrect(0.124, 0.25, 0.06, 5), 0.02, 0.006), STR, 0, y + 0.011, 0.03, { rx: -HP }); k.add(tube(run(28, i => { const a = i * TAU; return [sin(a) * 0.06 * (1 + 0.06 * cos(a)), y + 0.02, 0.03 + cos(a) * 0.123]; }), 0.008, 6, { caps: false }), tone(STR, 0.85));
    for (const q of [-1, 1]) k.add(limb([[-s * 0.014, y + 0.026, 0.116], [-s * 0.014 + q * 0.014, y + 0.074, 0.088], [q * 0.042, y + 0.078, 0.04], [q * 0.057, y + 0.024, -0.018]], 0.0075, 6, 10), STR); return k;
  };
  // 頭
  const head = new Kit();
  visage(head, SK, { r: 0.0365, tall: 1.28, lash: 3, crease: true, brow: [0.0105, -0.075, 0.05, 0.012], browAt: 1.36, H: HR, nose: 0.0172, noseMix: 0.2, noseTo: 0xe59aa0, cheek: 0xe58f9c, iris: 0x3a2a2a });
  mouthLine(head, 0x8f5558, 0.085, 2.06, -0.03, 0.0052);
  head.add(scalp(1.14, 1.5, 2.5, { th: 1.085, n: 18, deep: 0.014, nu: 96, nv: 14 }), HR);
  for (const [a, b, w, m] of [[-0.58, -0.6, 0.064, HR2], [-0.29, -0.3, 0.068, HR], [0.0, 0.0, 0.07, HR2], [0.29, 0.3, 0.068, HR], [0.58, 0.6, 0.064, HR2]]) head.add(tress([[a * 0.9, 0.5, 1.05], [a, 0.85, 1.105], [b, 1.12, 1.1], [b, 1.29, 1.064]], w, 0.0235, { blunt: true }), m);   // 剪平的瀏海
  for (const s of [-1, 1]) {   // 從中分往兩邊梳，繞到耳後；耳前留一小撮
    head.add(tress([[s * 0.1, 0.1, 1.09], [s * 0.62, 0.6, 1.14], [s * 0.98, 1.05, 1.13], [s * 1.36, 1.52, 1.09]], 0.092, 0.027, { n: 18, seg: 10 }), HR2); head.add(tress([[s * 0.2, 0.1, 1.08], [s * 1.2, 0.6, 1.13], [s * 1.65, 1.05, 1.14], [s * 1.95, 1.6, 1.09]], 0.09, 0.026, { n: 18, seg: 10 }), HR);
    head.add(limb([onHead(s * 0.95, 0.95, 1.04), onHead(s * 1.1, 1.35, 1.09), onHead(s * 1.2, 1.7, 1.05), [s * 0.236, -0.13, 0.09], [s * 0.226, -0.2, 0.092], [s * 0.234, -0.24, 0.084]], t => 0.0185 * Math.max(0.05, sin(PI * Math.min(1, t * 0.8 + 0.2)) ** 0.8), 8, 14, { flat: 1.35 }), HR);
  }
  for (const [a, m] of [[-2.3, HR], [-2.75, HR2], [3.0, HR], [2.55, HR2], [2.1, HR]]) { const z = a < 0 ? a + TAU : a; head.add(tress([[lerp(z, PI, 0.4), 0.25, 1.09], [z, 0.95, 1.125], [lerp(z, 2.6, 0.38), 1.65, 1.12], [lerp(z, 2.6, 0.92), 2.2, 1.06]], 0.088, 0.026, { n: 12 }), m); }   // 後面往左邊收成一束
  head.add(limb([onHead(2.95, 1.9, 0.98), onHead(2.62, 2.2, 1.06), [0.12, -0.205, -0.125]], t => 0.064 * (1 - 0.45 * t), 10, 8), HR);
  {   // 右耳上方的白蘭花
    const f = new Kit(), W = mt(0xfaf6ee, 0.45), pe = (a, l, w, m = W, z = 0) => f.add(surf(8, 6, (u, v) => { const x = (u * 2 - 1), h = w * sin(PI * Math.min(1, 0.12 + v * 0.88)) ** 0.7; return [x * h, v * l, 0.016 * sin(v * PI * 0.8) - 0.012 * x * x + z + 0.02]; }), m, 0, 0, 0, { rz: a });
    for (const a of [0, 2.15, -2.15]) pe(a, 0.05, 0.0165); for (const a of [1.12, -1.12]) pe(a, 0.056, 0.029, W, 0.005);
    f.add(ball(0.0085, 9, 7), mt(0xe8b04a, 0.5), 0, 0.002, 0.034); f.add(ball(0.006, 8, 6), mt(0xd0716c, 0.5), 0, -0.008, 0.037, { sx: 1.3 }); f.add(ball(0.03, 10, 6), mt(0xe9e2d2, 0.6), 0, 0, 0.004, { sz: 0.35 });
    const p = onHead(-1.0, 1.2, 1.115); join(head, f, ...p, { ry: -0.9, rx: -0.14, s: 1.4 });
  }
  // 三股辮：從左後頸繞過肩膀垂到胸前
  const br = new Kit(), O = [0.165, 1.04, 0.02], way = new THREE.CatmullRomCurve3([[0.11, 1.1, -0.125], [0.17, 1.082, -0.04], [0.178, 1.045, 0.075], [0.158, 0.965, 0.178], [0.142, 0.87, 0.214], [0.134, 0.775, 0.232]].map(p => new THREE.Vector3(p[0] - O[0], p[1] - O[1], p[2] - O[2])));
  const frame = t => { const p = way.getPoint(clamp(t)), d = way.getTangent(clamp(t)), x = new THREE.Vector3(1, 0, 0).addScaledVector(d, -d.x).normalize(); return [p, x, new THREE.Vector3().crossVectors(d, x)]; };
  for (let i = 0; i < 3; i++) br.add(tube(run(66, t => { const [p, x, y] = frame(t), a = t * TAU * 3.6 + i * TAU / 3, w = 0.0245 * (1 - 0.18 * t); p.addScaledVector(x, sin(a) * w).addScaledVector(y, sin(a * 2) * w * 0.52); return [p.x, p.y, p.z]; }), t => 0.0245 * (1 - 0.2 * t), 7), [HR, HR2, tone(HR, 1.15)][i]);
  { const [p] = frame(1), q = [p.x, p.y - 0.012, p.z]; for (const y of [0.008, -0.004]) br.add(tube(arc(14, t => [q[0] + sin(t * PI) * 0.029, q[1] + y, q[2] + cos(t * PI) * 0.025]), 0.0068, 6, { caps: false }), RED); for (const s of [-1, 1]) { br.add(limb([[q[0], q[1], q[2] + 0.026], [q[0] + s * 0.028, q[1] + 0.012, q[2] + 0.034], [q[0] + s * 0.03, q[1] - 0.008, q[2] + 0.032], [q[0], q[1], q[2] + 0.028]], 0.0042, 5, 12), RED); br.add(limb([[q[0], q[1], q[2] + 0.028], [q[0] + s * 0.012, q[1] - 0.03, q[2] + 0.032], [q[0] + s * 0.018, q[1] - 0.055, q[2] + 0.028]], 0.0036, 5, 6), RED); } for (const [x, m] of [[0, HR], [-0.012, HR2], [0.012, HR]]) br.add(limb([[q[0], q[1] + 0.01, q[2]], [q[0] + x * 1.4, q[1] - 0.05, q[2] + 0.004], [q[0] + x * 0.5, q[1] - 0.12, q[2] - 0.004]], t => 0.024 * Math.max(0.04, sin(PI * (0.3 + 0.7 * t)) ** 0.8), 8, 8), m); }
  const kits = { body, head, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1) }; finish(kits, ax, hs); softShade(br, ...O, [1], BLOBS, false);
  return { kits, ax, hs, map: castMap(), parts: [{ name: 'braid', on: 'body', at: O, kit: br }], after(f, t, moving, pose, ph) { const b = f.bits.braid; b.rotation.z = sin(t * (moving ? 8.5 : 1.7) + ph) * (moving ? 0.06 : 0.025); b.rotation.x = (moving ? -0.1 : 0) + sin(t * 2.1 + ph) * 0.02; b.rotation.y = f.head.rotation.y * 0.16; } };
};

// ====================================================================
// 手上拿東西的那隻手：平常舉在身前，走路時少晃一點；抱頭、伸手這些動作照舊
// ====================================================================
const FREE = { idle: 1, talk: 1, beckon: 1, wave: 1 };
// 彎腰改彎少一點（腳還是站在原地）
function bend(f, a) { const h = 0.5 * f.body.scale.y, b = f.body.rotation.x; f.body.rotation.x = a; f.legL.rotation.x += b - a; f.legR.rotation.x += b - a; f.body.position.z = -sin(a) * h; f.body.position.y += (cos(b) - cos(a)) * h; }
function holdUp(f, moving, pose, x, z = 0) { if (FREE[pose]) { f.armL.rotation.x = x + (moving ? f.armL.rotation.x * 0.25 : 0); f.armL.rotation.z = z; } }
// ====================================================================
// 官差的行頭：雲肩、交領、腰帶獸頭扣、圍裙、寬袖，七爺八爺共用，顏色不同
// ====================================================================
// 雲肩的一片：從領口往外垂，兩側搭在肩膀上，前後貼著胸口
function cape(k, n, cols, trim, { S, r0 = 0.1, y0 = 1.06, out = 0.318, low = 0.94, front = 0.85, w = 1.1, turn = 0, tip = 0.05, name = null, thread = null }) {
  const face = (a, v, up = 0) => { const q = Math.abs(sin(a)) ** 2.2, r = lerp(fr(v), sr(v), q) + up + 0.006, y = lerp(fy(v), sy(v), q) + up * 0.7; return [sin(a) * r, y, cos(a) * r * lerp(0.86, 1, q)]; };
  const fy = curve1([[0, y0], [0.35, 1.01], [1, front]]), fr = v => Math.max(r0, S.r(fy(v)) * 1.07 + 0.012), sr = curve1([[0, r0], [0.45, r0 + 0.115], [1, out]]), sy = curve1([[0, y0], [0.45, 1.05], [1, low]]);
  for (let i = 0; i < n; i++) {
    const c = (i + turn) / n * TAU, W = PI / n * w, hw = v => W * (v < 0.5 ? lerp(0.86, 1, sin(v * PI)) : Math.sqrt(Math.max(0, 1 - ((v - 0.5) / 0.5) ** 2.3)));
    const at = (x, v, up = 0) => { const a = c + x * hw(Math.min(v, 1)), q = Math.abs(sin(a)) ** 2.2, vv = Math.min(1, v) * (1 - 0.1 * x * x * v) , r = lerp(fr(vv), sr(vv), q) + up + 0.006 * (1 - x * x), y = lerp(fy(vv), sy(vv), q) - tip * sm(0.8, 1, v) * (1 - Math.min(1, Math.abs(x) * 3)) * 0.4 + up * 0.7; return [sin(a) * r, y, cos(a) * r * lerp(0.86, 1, q)]; };
    k.add(surf(8, 7, (u, v) => at(u * 2 - 1, v), { axis: true, wu: 0.12, wv: 0.12 }), cols[i % cols.length]); k.add(surf(8, 5, (u, v) => { const p = at(u * 2 - 1, v, -0.006); return p; }, { axis: true, flip: true }), tone(cols[i % cols.length], 0.5));
    k.add(tube([...run(9, v => at(-1, v, 0.001)), ...run(9, v => at(1, 1 - v, 0.001)).slice(1)], 0.0052, 5), trim);
    if (name) stitch(k, { ...cols[i % cols.length], ...thread }, name[i % name.length], 4, 4, (u, v) => at((u * 2 - 1) * 0.74, 0.96 - v * 0.74, 0.0032), {});
  }
  return face;
}
function beastBuckle(k, x, y, z, s = 1, ry = 0) {   // 獸頭扣
  const f = new Kit(), G = mt(0xe6bf72, 0.34, { m: 0.5, e: 0.06 }), D = mt(0x4a2c10, 0.6);
  f.add(ball(0.042, 14, 10), G, 0, 0, 0, { sz: 0.55 }); f.add(ball(0.021, 10, 7), G, 0, -0.013, 0.02, { sx: 1.25, sy: 0.85 }); f.add(ball(0.0085, 8, 6), tone(G, 0.8), 0, -0.004, 0.038, { sx: 1.4 });
  for (const q of [-1, 1]) { f.add(ball(0.0135, 9, 7), G, q * 0.031, 0.033, 0.002, { sz: 0.7 }); f.add(ball(0.0062, 7, 5), D, q * 0.0155, 0.008, 0.0225); f.add(tube([[q * 0.005, 0.017, 0.024], [q * 0.017, 0.021, 0.021], [q * 0.03, 0.013, 0.014]], 0.0042, 5, { curve: true }), G); f.add(tube([[q * 0.004, -0.024, 0.034], [q * 0.016, -0.027, 0.028], [q * 0.025, -0.02, 0.021]], 0.0026, 4, { curve: true }), D); for (let i = 0; i < 4; i++) { const a = q * (0.9 + i * 0.45); f.add(ball(0.0115, 7, 5), tone(G, 0.86), sin(a) * 0.043, cos(a) * 0.041, -0.002, { sz: 0.6 }); } }
  join(k, f, x, y, z, { s, ry });
}
// c：robe 袍、trim 滾邊、line 花邊名字、belt 腰帶、petals 雲肩的顏色…
function official(c) {
  const { g, hem, flare } = c, body = new Kit(), S = shape([[hem, flare], [hem + 0.15, flare * 0.955], [0.48, 0.262], [0.6, 0.241], [0.68, 0.237], [0.8, 0.234], [0.93, 0.212], [1.0, 0.168], [1.056, 0.098]], { g, wave: (a, y) => 1 + 0.028 * sin(a * 8 + 0.7) * (1 - sm(hem, 0.62, y)) });
  const R = cloth(c.robe), L = { ...cloth(c.edge), r: 0.5, m: c.shine }, T = mt(c.trim, 0.36, { m: 0.42, e: 0.05 });
  body.add(cyl(0.08, 0.078, 0.09, 14, 0), c.skin, 0, 1.015, 0); wrap(body, R, S, hem, 1.056, { nu: 40, nv: 14 }); under(body, R, S, hem + 0.01, 0.975);
  // 下襬、交領、前襟的花邊
  wrap(body, cloth(c.edge), S, hem, hem + 0.066, { nu: 40, nv: 1, q: 1.008 }); band(body, L, S, c.line, hem + 0.008, hem + 0.06, 6, { q: 1.014, nu: 8 }); hoop(body, T, S, hem + 0.069, 0.0052, { q: 1.012, n: 40 }); hoop(body, T, S, hem, 0.0062, { q: 1.004, n: 40 });
  const over = ribbon(S, [[0.62, 1.03], [0.3, 0.97], [-0.12, 0.88], [-0.5, 0.78], [-0.86, 0.68]], 0.058, 1.016), low = ribbon(S, [[-0.5, 1.02], [-0.22, 0.97], [-0.02, 0.92]], 0.05, 1.008), side = ribbon(S, [[-0.62, 0.6], [-0.56, 0.45], [-0.52, 0.3], [-0.5, hem + 0.06]], 0.05, 1.014);
  for (const [r, n] of [[low, 6], [over, 18], [side, 10]]) { body.add(surf(n, 2, r, { axis: true }), cloth(c.edge)); if (r !== low) stitch(body, L, c.line, n, 2, (u, v) => { const p = r(u, 0.06 + v * 0.88); return [p[0] * 1.004, p[1], p[2] * 1.004]; }); piping(body, T, r, 0.0046, n + 4); }
  { const C = shape([[1.02, 0.112], [1.05, 0.1], [1.086, 0.096]], { sz: 0.94 }); wrap(body, cloth(c.edge), C, 1.02, 1.086, { nu: 22, nv: 3 }); wrap(body, tone(cloth(c.edge), 0.6), C, 1.04, 1.086, { nu: 22, nv: 1, q: 0.93, flip: true }); hoop(body, T, C, 1.086, 0.0048, { q: 0.985, n: 24 }); }
  const over8 = cape(body, 8, c.petals, T, { S, name: c.motif, thread: { r: 0.45, m: c.shine }, ...(c.cape || {}) });
  // 腰帶、圍裙
  const B = cloth(c.belt, 0.7), by = 0.612, bh = 0.064; wrap(body, B, S, by, by + bh, { nu: 34, nv: 2, q: 1.045 }); band(body, { ...B, r: 0.45, m: 0.35 }, S, 'gold', by + 0.007, by + bh - 0.007, 5, { q: 1.052, nu: 8 }); for (const y of [by, by + bh]) hoop(body, T, S, y, 0.0062, { q: 1.05, n: 36 });
  const half = y => lerp(0.112, 0.078, sm(hem + 0.1, by, y)) * g, ap = (u, v, up = 0) => { const x = (u * 2 - 1), bot = hem + 0.03 + 0.055 * Math.abs(x), y = lerp(bot, by + 0.012, v), X = x * half(y), r = S.r(y) * 1.045 + up; const a = Math.asin(clamp(X / r, -0.98, 0.98)); return [X, y, cos(a) * r * 0.84 + 0.012]; };
  stitch(body, { ...cloth(0xffffff, 0.75) }, 'apron', 10, 12, ap, { d: PIC }); body.add(tube([...run(12, t => ap(0, 1 - t)), ...run(10, t => ap(t, 0)).slice(1), ...run(12, t => ap(1, t)).slice(1)], 0.0062, 6), T);
  { const p = S.on(0, by + bh / 2, 1.06); beastBuckle(body, 0, p[1], p[2] + 0.012, 1.16); }
  // 寬袖
  const arm = (s, hold) => {
    const k = new Kit(), A = sleeve([[-s * 0.02, 0.015, 0], [s * 0.045, -0.095, 0.004], [s * 0.08, -0.215, 0.014], [s * 0.1, -0.345, 0.03]], t => lerp(0.079, 0.118, t ** 1.8), 0.045);
    k.add(ball(0.08, 14, 9), R, -s * 0.018, 0.012, 0, { sy: 0.95 }); pipeOn(k, R, A, { nu: 22, nv: 9 }); pipeOn(k, cloth(c.edge), A, { t0: 0.8, t1: 1, q: 1.014, nu: 22, nv: 2 }); pipeOn(k, L, A, { t0: 0.82, t1: 0.98, q: 1.026, nu: 12, nv: 2, name: c.line, n: 2 }); cuffRim(k, T, A, 1, 0.0062, 1.01); cuffRim(k, T, A, 0.79, 0.0046, 1.02);
    pipeOn(k, tone(cloth(c.edge), 0.6), A, { t0: 0.78, t1: 1, q: 0.95, nu: 18, nv: 1, inside: true }); k.add(surf(16, 1, (u, v) => A(u * TAU, 0.82, 0.94 * v), { flip: true }), tone(R, 0.3));
    k.add(limb([[s * 0.085, -0.28, 0.02], [s * 0.1, -0.4, 0.042]], t => lerp(0.042, 0.037, t), 11, 4), c.skin); if (hold) hold(k, s); else hand(k, s, c.skin, [0.104, -0.424, 0.044]); return k;
  };
  const boot = s => { const k = new Kit(), y = -0.5, BL = mt(0x343338, 0.62), W = mt(0xeae6dc, 0.6); if (c.pants) { k.add(lathe([[0, -0.3], [0.07, -0.3], [0.098, -0.285], [0.106, -0.24], [0.1, -0.17], [0.09, -0.05], [0, 0]], 16), cloth(c.pants)); }
    k.add(lathe([[0.066, -0.42], [0.071, -0.36], [0.079, -0.29], [0.081, -0.24], [0.06, -0.235], [0, -0.235]], 16), BL); k.add(tube(arc(16, t => [sin(t * PI) * 0.081, -0.242, cos(t * PI) * 0.081]), 0.005, 5, { caps: false }), tone(BL, 1.5)); k.add(soft(0.136, 0.11, 0.232, 0.05, 3, 0.01), BL, 0, y + 0.076, 0.034); k.add(tube([[0, y + 0.13, 0.07], [0, y + 0.115, 0.11], [0, y + 0.07, 0.148]], 0.0045, 5, { curve: true }), tone(BL, 1.6)); k.add(slab(rrect(0.146, 0.25, 0.066, 5), 0.028, 0.006), W, 0, y + 0.015, 0.036, { rx: -HP }); return k; };
  return { body, S, arm, boot, T, face: over8 };
}

// 大師兄：白袍寬袖鑲粗黑邊，領口露一點白；頭髮往上梳成髻，旁邊兩圈髮環；細長的八字鬍，眉毛倒豎
CASTS.senior = () => {
  const SK = mt(0xe6b98e, 0.5), HR = mt(0x17161b, 0.5), HR2 = tone(HR, 1.55), W = cloth(0xf3f0e8), K = cloth(0x1d1c22, 0.8), IN = cloth(0xfaf8f2), SV = mt(0xc9ccd6, 0.28, { m: 0.7 }), g = 1, ax = 0.205, hs = 1.06, hem = 0.1;
  const body = new Kit(), S = shape([[hem, 0.318], [hem + 0.15, 0.298], [0.48, 0.262], [0.6, 0.238], [0.68, 0.234], [0.8, 0.238], [0.93, 0.218], [1.0, 0.172], [1.056, 0.098]], { g, wave: (a, y) => 1 + 0.032 * sin(a * 7 + 0.4) * (1 - sm(hem, 0.62, y)) });
  body.add(cyl(0.08, 0.078, 0.1, 14, 0), SK, 0, 1.015, 0); wrap(body, W, S, hem, 1.056, { nu: 44, nv: 14 }); under(body, W, S, hem + 0.01, 0.975);
  // 前面露出來的黑色內襟，兩邊是白袍的粗黑邊
  wrap(body, K, S, hem + 0.005, 0.64, { nu: 12, nv: 8, a0: -0.3, a1: 0.3, q: 1.006 });
  { const inn = [ribbon(S, [[0.5, 1.045], [0.2, 0.985], [-0.04, 0.915], [-0.2, 0.86]], 0.034, 1.006), ribbon(S, [[-0.5, 1.045], [-0.2, 0.985], [0.04, 0.915]], 0.034, 1.004)]; for (const r of inn) body.add(surf(12, 2, r, { axis: true }), IN); }
  const edge = (s, q) => ribbon(S, [[s * 0.66, 1.03], [s * 0.4, 0.97], [s * 0.12, 0.87], [s * -0.12, 0.77], [s * -0.2, 0.68]], 0.082, q), down = s => ribbon(S, [[s * 0.36, 0.63], [s * 0.38, 0.48], [s * 0.4, 0.3], [s * 0.42, hem + 0.01]], 0.086, 1.018);
  for (const [r, n] of [[edge(-1, 1.022), 16], [edge(1, 1.03), 16], [down(-1), 12], [down(1), 12]]) { body.add(surf(n, 3, r, { axis: true }), K); piping(body, tone(K, 1.9), r, 0.0028, n + 2); }
  wrap(body, K, S, hem, hem + 0.05, { nu: 44, nv: 1, q: 1.01 }); hoop(body, tone(K, 1.4), S, hem, 0.0065, { q: 1.004, n: 44 });
  { const C = shape([[1.02, 0.114], [1.05, 0.102], [1.088, 0.097]], { sz: 0.94 }); wrap(body, K, C, 1.02, 1.088, { nu: 24, nv: 3, a0: 0.55, a1: TAU - 0.55 }); wrap(body, IN, C, 1.03, 1.096, { nu: 24, nv: 2, q: 0.92, a0: 0.35, a1: TAU - 0.35 }); }
  // 黑腰帶：打一個結，垂下兩條
  wrap(body, K, S, 0.6, 0.69, { nu: 36, nv: 3, q: 1.05 }); for (const y of [0.6, 0.69]) hoop(body, tone(K, 1.7), S, y, 0.005, { q: 1.052, n: 36 });
  { const p = S.on(0.12, 0.645, 1.08); body.add(soft(0.062, 0.05, 0.03, 0.014, 3, 0.004), tone(K, 1.35), ...p); for (const [x, l, r] of [[0.0, 0.3, 0.05], [0.045, 0.25, 0.14]]) body.add(slab([[-0.02, 0], [0.02, 0], [0.026, -l], [-0.022, -l]], 0.008, 0.002), tone(K, 1.35), p[0] - 0.02 + x, 0.63, p[2] + 0.004, { rx: -0.13, rz: r }); }
  // 寬袖：袖口很大，鑲一圈粗黑邊
  const arm = s => {
    const k = new Kit(), A = sleeve([[-s * 0.02, 0.012, 0], [s * 0.05, -0.095, 0.004], [s * 0.088, -0.22, 0.014], [s * 0.108, -0.35, 0.03]], t => lerp(0.08, 0.148, t ** 1.5), 0.075);
    k.add(ball(0.081, 14, 9), W, -s * 0.018, 0.01, 0, { sy: 0.95 }); pipeOn(k, W, A, { nu: 24, nv: 10 }); pipeOn(k, K, A, { t0: 0.7, t1: 1, q: 1.018, nu: 24, nv: 3 }); cuffRim(k, tone(K, 1.5), A, 1, 0.0075, 1.012); cuffRim(k, tone(K, 1.9), A, 0.7, 0.0035, 1.022);
    pipeOn(k, tone(K, 0.8), A, { t0: 0.7, t1: 1, q: 0.95, nu: 20, nv: 1, inside: true }); k.add(surf(18, 1, (u, v) => A(u * TAU, 0.74, 0.94 * v)), tone(W, 0.32));
    k.add(limb([[s * 0.088, -0.26, 0.02], [s * 0.102, -0.4, 0.042]], t => lerp(0.043, 0.038, t), 11, 4), SK); hand(k, s, SK, [0.106, -0.424, 0.044]); return k;
  };
  const leg = s => { const k = new Kit(), y = -0.5, B = mt(0x1b1a1f, 0.6); k.add(cyl(0.062, 0.07, 0.3, 12), IN, 0, -0.36, 0); k.add(soft(0.13, 0.1, 0.23, 0.046, 3, 0.008), B, 0, y + 0.072, 0.036); k.add(slab(rrect(0.14, 0.246, 0.064, 5), 0.026, 0.005), mt(0xeae6dc, 0.6), 0, y + 0.014, 0.036, { rx: -HP }); return k; };
  // 頭：髮際線正中央有一個尖
  const head = new Kit();
  visage(head, SK, { r: 0.031, tall: 1.12, lid: 0.3, po: 1.62, H: HR, brow: [0.0205, 0.075, -0.1, 0.012], browAt: 1.385, browAz: 0.37, nose: 0.027, noseMix: 0.12, noseZ: 0.8, cheek: 0xd89a74, iris: 0x33201a });
  for (const s of [-1, 1]) head.add(tube([onHead(s * 0.1, 1.36, 1.012), onHead(s * 0.075, 1.47, 1.014)], t => 0.0042 * sin(PI * (0.2 + 0.7 * t)), 5), tone(SK, 0.72));   // 眉心兩道皺紋
  mouthLine(head, 0x7a3f34, 0.115, 2.09, -0.035, 0.0068);
  for (const s of [-1, 1]) head.add(limb([onHead(s * 0.02, 1.945, 1.018), onHead(s * 0.12, 1.955, 1.034), onHead(s * 0.225, 2.04, 1.034), onHead(s * 0.265, 2.2, 1.03), [s * 0.062, -0.262, 0.2], [s * 0.066, -0.325, 0.198]], t => 0.0125 * (1 - t) ** 0.65 + 0.0014, 8, 18, { flat: 0.85 }), HR);   // 細長的八字鬍，垂到下巴底下
  head.add(scalp(0.95, 1.42, 2.05, { th: 1.075, n: 44, deep: 0.014, nu: 132, nv: 12 }), HR);
  head.add(tress([[0, 0.42, 1.07], [0, 0.75, 1.08], [0, 0.98, 1.07], [0, 1.12, 1.03]], 0.05, 0.016, { n: 10 }), HR);   // 美人尖
  for (const s of [-1, 1]) {   // 全部往上梳，一束一束收到頭頂
    head.add(tress([[s * 0.4, 0.9, 1.055], [s * 0.38, 0.72, 1.095], [s * 0.34, 0.42, 1.105], [s * 0.18, 0.16, 1.1]], 0.05, 0.014, { n: 12 }), HR2); head.add(tress([[s * 0.86, 0.93, 1.055], [s * 0.82, 0.74, 1.095], [s * 0.72, 0.42, 1.105], [s * 0.46, 0.15, 1.1]], 0.055, 0.014, { n: 12 }), HR);
    head.add(tress([[s * 1.45, 1.42, 1.05], [s * 1.5, 0.95, 1.125], [s * 1.5, 0.5, 1.125], [s * 1.2, 0.15, 1.1]], 0.084, 0.025, { n: 12 }), HR2); head.add(tress([[s * 2.1, 1.75, 1.05], [s * 2.15, 1.15, 1.125], [s * 2.2, 0.6, 1.125], [s * 2.2, 0.15, 1.1]], 0.09, 0.026, { n: 12 }), HR);
    head.add(tress([[s * 2.75, 1.95, 1.05], [s * 2.8, 1.3, 1.125], [s * 2.8, 0.65, 1.125], [s * 2.8, 0.15, 1.1]], 0.09, 0.026, { n: 12 }), HR2);
    head.add(limb([onHead(s * 1.22, 1.3, 1.05), onHead(s * 1.24, 1.55, 1.06), onHead(s * 1.2, 1.75, 1.035)], t => 0.0165 * (1 - t) ** 0.7 + 0.001, 7, 8), HR);   // 鬢角
  }
  // 頭頂的髻：銀箍、一球圓髻、左右兩圈髮環
  head.add(lathe([[0.066, 0], [0.074, 0.008], [0.071, 0.026], [0.062, 0.034]], 20), SV, 0, 0.262, -0.016); head.add(lathe([[0, 0], [0.058, 0], [0.05, 0.03], [0.046, 0.05]], 16), HR, 0, 0.28, -0.016);
  head.add(ball(0.066, 18, 12), HR2, 0, 0.362, -0.016, { sy: 0.92 }); for (let i = 0; i < 5; i++) { const a = i / 5 * PI; head.add(tube(arc(14, t => [cos(a) * sin(t * PI) * 0.0675, 0.362 + cos(t * PI) * 0.062, -0.016 + sin(a) * sin(t * PI) * 0.0675]), 0.0052, 5, { caps: false }), HR); }
  for (const s of [-1, 1]) head.add(limb([[s * 0.04, 0.3, -0.02], [s * 0.1, 0.302, -0.01], [s * 0.148, 0.335, -0.004], [s * 0.138, 0.382, -0.004], [s * 0.1, 0.378, -0.008], [s * 0.094, 0.345, -0.012], [s * 0.118, 0.334, -0.014]], t => 0.0185 * (1 - 0.72 * t), 9, 24), s > 0 ? HR : HR2);
  head.add(limb([[-0.11, 0.312, 0.03], [0, 0.306, 0.05], [0.11, 0.312, 0.03]], 0.0055, 6, 8), SV);
  const kits = { body, head, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1) }; finish(kits, ax, hs);
  return { kits, ax, hs, map: castMap() };
};

// 七爺：白袍、高帽「一見大吉」、長舌頭、羽扇，背一把傘
CASTS.seven = () => {
  const SK = mt(0xdfe5ec, 0.5), HR = mt(0x26242a, 0.58), HR2 = tone(HR, 1.3), W = cloth(0xf0ece2), g = 0.92, ax = 0.19, hs = 1.04;
  const o = official({ g, hem: 0.13, flare: 0.292, skin: SK, robe: 0xf0ece2, edge: 0xb9cddc, trim: 0xe8c988, shine: 0.1, line: 'blue', belt: 0x3c7f86, petals: [cloth(0xa9c4d8, 0.75), cloth(0xf1ece0, 0.75)], motif: ['petal', 'petalB'] }), { body, S, T } = o;
  join(body, umbrella(), 0.2, 0.42, -0.262, { rz: 0.62, rx: 0.05 });
  // 羽扇：黑木柄，兩層白羽毛
  const fan = (k, s) => {
    join(k, fist(SK, 0.012), s * 0.104, -0.436, 0.05, { rz: s * 1.45, rx: 0.25 });
    const f = new Kit(), FE = mt(0xf6f3ea, 0.8), DK = mt(0x4a3022, 0.4, { d: WOOD }), QU = mt(0xd9d3c2, 0.7);
    f.add(lathe([[0, -0.085], [0.009, -0.082], [0.0095, -0.07], [0.0075, -0.06], [0.0085, 0.04], [0, 0.045]], 10), DK); f.add(ball(0.0105, 9, 7), T, 0, -0.088, 0);
    for (const [n, l, w, a, z, y] of [[9, 0.19, 0.03, 1.22, 0, 0.04], [7, 0.135, 0.026, 0.98, 0.007, 0.045], [6, 0.12, 0.024, 0.85, -0.007, 0.045]]) for (let i = 0; i < n; i++) { const q = (i / (n - 1) * 2 - 1) * a, L = l * (1 - 0.1 * Math.abs(q)); f.add(surf(5, 7, (u, v) => { const x = u * 2 - 1, h = w * sin(PI * Math.min(1, 0.06 + v * 0.93)) ** 0.62 * (0.55 + 0.45 * v); return [x * h, v * L, 0.006 * (1 - x * x) * (z < 0 ? -1 : 1) + z]; }, { flip: z < 0 }), i % 2 ? FE : tone(FE, 0.93), 0, y, 0, { rz: -q }); f.add(tube([[0, 0.01, z + (z < 0 ? -0.0068 : 0.0068)], [0, L * 0.92, z + (z < 0 ? -0.0066 : 0.0066)]], 0.0014, 3), QU, 0, y, 0, { rz: -q }); if (!z) f.add(surf(5, 7, (u, v) => { const x = u * 2 - 1, h = w * sin(PI * Math.min(1, 0.06 + v * 0.93)) ** 0.62 * (0.55 + 0.45 * v); return [x * h, v * L, -0.006 * (1 - x * x)]; }, { flip: true }), FE, 0, y, 0, { rz: -q }); }
    f.add(slab(run(10, t => { const a = lerp(-1.25, 1.25, t); return [sin(a) * 0.036, cos(a) * 0.032]; }).concat([[0.012, -0.012], [-0.012, -0.012]]), 0.022, 0.004), DK, 0, 0.036, 0); f.add(ball(0.0085, 8, 6), T, 0, 0.046, 0.012);
    join(k, f, s * 0.092, -0.43, 0.066, { rz: s * 1.12, ry: s * 0.3, rx: 0.42 });
  };
  const head = new Kit();
  visage(head, SK, { r: 0.0345, tall: 1.26, lash: 3, crease: true, po: 1.67, browAt: 1.44, brow: [0.0105, -0.055, 0.075, 0.018], H: HR, nose: 0.0172, noseMix: 0.18, noseTo: 0xe59aa0, cheek: 0xe89aa0, iris: 0x3a2a26, ear: 0 });
  for (const s of [-1, 1]) head.add(tube([onHead(s * 0.5, 1.56, 1.02), onHead(s * 0.56, 1.585, 1.02), onHead(s * 0.625, 1.57, 1.018)], t => 0.0066 * sin(PI * (0.25 + 0.7 * t)), 6, { flat: 0.6 }), mt(0xc8605a, 0.6));   // 眼尾一抹紅
  head.add(tube(arc(12, t => onHead(t * 0.215, 1.985 - 0.06 * t * t, 1.012)), t => 0.0062 * (0.55 + 0.45 * sin(t * PI)), 5), mt(0x7a3a38, 0.5)); head.add(surf(12, 5, (u, v) => { const x = u * 2 - 1; return onHead(x * 0.185, 1.985 - 0.045 * x * x + v * 0.15 * Math.sqrt(1 - x * x), 1.006); }), mt(0x6a2a2a, 0.6));
  // 黑長髮：後面一束一束垂到腰，前面兩束垂在胸前
  head.add(scalp(1.0, 1.55, 2.2, { th: 1.075, n: 18, deep: 0.016, nu: 64, nv: 8 }), HR);
  for (const [n, r, k2, m, l0] of [[8, 0.985, 1.03, HR, -0.54], [9, 1.05, 1.08, HR2, -0.5]]) for (let i = 0; i < n; i++) {   // 裡外兩層，長短錯開
    const q = (i / (n - 1) * 2 - 1), a = PI + q * 1.4, b = Math.abs(q), l = l0 + 0.09 * b + (i % 2 ? 0.04 : 0);
    head.add(fall([onHead(a, 1.1, k2 - 0.03), onHead(a, 1.65, k2), [sin(a) * 0.268 * r, -0.2, cos(a) * 0.24 * r - 0.012], [sin(a) * 0.258 * r, -0.36, cos(a) * 0.225 * r - 0.02], [sin(a) * 0.236 * r, l, cos(a) * 0.205 * r - 0.022]], 0.066, 0.027, { steps: 11, seg: 8 }), i % 2 ? m : tone(m, 0.92));
  }
  for (const s of [-1, 1]) head.add(fall([onHead(s * 1.12, 1.15, 1.04), onHead(s * 1.2, 1.6, 1.07), [s * 0.232, -0.18, 0.115], [s * 0.2, -0.3, 0.19], [s * 0.172, -0.41, 0.235], [s * 0.168, -0.47, 0.236]], 0.031, 0.019, { steps: 15, seg: 8 }), HR);
  // 高帽
  const Y0 = 0.072, Y1 = 0.66, rh = y => lerp(0.292, 0.226, clamp((y - Y0) / (Y1 - Y0)) ** 0.9), hat = (a, y, q = 1) => [sin(a) * rh(y) * q, y, cos(a) * rh(y) * q * 0.95 - 0.008], HS = { on: hat, r: rh }, bandTop = a => 0.176 + 0.075 * Math.max(0, cos(a)) ** 9;
  head.add(surf(40, 7, (u, v) => hat(u * TAU, lerp(Y0, Y1, v)), { axis: true, wu: 1.6, wv: 0.6 }), W); head.add(lathe([[0.224, 0], [0.206, 0.014], [0, 0.022]], 30), W, 0, Y1, -0.008, { sz: 0.95 }); head.add(surf(24, 1, (u, v) => { const p = hat(u * TAU, Y0 + 0.012, 0.97 * v); return p; }, { flip: true }), tone(W, 0.4));
  const HB = cloth(0xf4f0e6); head.add(surf(48, 3, (u, v) => { const a = u * TAU, p = hat(a, lerp(Y0, bandTop(a), v), 1.035); return p; }, { axis: true, wu: 1.6, wv: 0.12 }), HB); stitch(head, { ...HB, r: 0.5 }, 'blue', 10, 1, (u, v) => { const a = u * TAU + PI; return hat(a, lerp(Y0 + 0.014, Y0 + 0.092, v), 1.045); }, { n: 5 });
  for (const f of [a => Y0, a => bandTop(a)]) head.add(tube(run(48, i => hat(i * TAU + PI, f(i * TAU + PI), 1.042)), 0.0092, 6, { caps: false }), T); head.add(tube(run(36, i => hat(i * TAU + PI, Y1 + 0.002, 1.0)), 0.0085, 6, { caps: false }), T);
  for (const s of [-1, 1]) { head.add(tube(run(8, i => hat(s * lerp(0.36, 0.4, i), lerp(bandTop(s * 0.36), Y1, i), 1.006)), 0.0062, 5), T); badge(head, { ...W, r: 0.5, m: 0.15 }, 'cloudB', HS, s * 0.86, 0.285, 0.165, 0.099, { q: 1.008 }); }
  badge(head, { ...W, r: 0.7 }, 'luck', HS, 0, 0.448, 0.106, 0.38, { q: 1.008, nu: 5, nv: 6 });
  { const p = hat(0, 0.176, 1.06); head.add(ball(0.029, 14, 10), mt(0xc22f27, 0.12), p[0], p[1], p[2], { sz: 0.6 }); head.add(tube(arc(20, t => [cos(t * PI) * 0.034, p[1] + sin(t * PI) * 0.034, p[2] + 0.002]), 0.0068, 6, { caps: false }), T); }
  // 長舌頭：會晃
  const tg = new Kit(); tg.add(surf(12, 14, (u, v) => { const x = u * 2 - 1, w = 0.0335 * Math.sqrt(1 - clamp((v - 0.72) / 0.2801) ** 2) * (0.8 + 0.2 * sm(0, 0.3, v)); return [x * w, 0.002 - 0.208 * v, -0.03 + 0.056 * sin(Math.min(1, v * 7) * HP) + 0.0125 * Math.sqrt(Math.max(0, 1 - x * x)) - 0.006 * Math.exp(-((x / 0.2) ** 2))]; }), mt(0xd9736a, 0.42)); tg.add(surf(8, 8, (u, v) => { const x = u * 2 - 1, w = 0.0335 * Math.sqrt(1 - clamp((v - 0.72) / 0.2801) ** 2); return [x * w, 0.002 - 0.208 * v, -0.03 + 0.056 * sin(Math.min(1, v * 7) * HP) - 0.004]; }, { flip: true }), mt(0xa8433d, 0.5));
  const O = onHead(0, 2.02, 1.0), kits = { body, head, armL: o.arm(-1, fan), armR: o.arm(1), legL: o.boot(-1), legR: o.boot(1) }; finish(kits, ax, hs);
  return { kits, ax, hs, map: castMap(), parts: [{ name: 'tongue', on: 'head', at: O, kit: tg }], after(f, t, moving, pose, ph) { const b = f.bits.tongue; b.rotation.x = 0.03 + sin(t * (moving ? 8.5 : 2) + ph) * (moving ? 0.1 : 0.03) - Math.max(0, f.body.rotation.x) * 0.9 - f.head.rotation.x; b.rotation.z = sin(t * (moving ? 4.2 : 1.3) + ph) * 0.09 - f.head.rotation.z; holdUp(f, moving, pose, -0.42 + (moving ? 0 : sin(t * 1.9 + ph) * 0.09)); } };
};

// 八爺：黑袍、官帽「天下太平」、墨青花臉、虎頭牌和鐵鍊
CASTS.eight = () => {
  const SK = mt(0x626872, 0.55), HR = mt(0x28272b, 0.78), g = 1.13, ax = 0.226, hs = 1.12, BK = cloth(0x37363c);
  const o = official({ g, hem: 0.235, flare: 0.286, skin: SK, robe: 0x37363c, edge: 0x2c2b31, trim: 0xe8c988, shine: 0.35, line: 'gold', belt: 0x8a2f34, petals: [cloth(0x8a3238, 0.72)], motif: ['petal'], pants: 0x2f2e34, cape: { out: 0.318, low: 0.9, front: 0.85 } }), { body, S, T } = o, IR = mt(0x7a7d84, 0.36, { m: 0.75 });
  const link = (k, p, d, i, r = 0.0165, th = 0.0046) => { const e = new Kit(); e.add(tube(arc(12, t => [cos(t * PI) * r * 0.72, sin(t * PI) * r, 0]), th, 5, { caps: false }), IR); const D = new THREE.Vector3(...d).normalize(); join(k, e, ...p, { ry: i % 2 ? HP * 0.92 : 0.1, rz: -Math.atan2(D.x, Math.abs(D.y)) * (D.y < 0 ? -1 : 1), rx: 0 }); };
  {   // 背上斜掛的鐵鍊
    const c = new THREE.CatmullRomCurve3([o.face(0.5, 0.97, 0.014), o.face(0.6, 0.6, 0.014), o.face(0.95, 0.34, 0.013), o.face(1.6, 0.26, 0.013), o.face(2.2, 0.34, 0.013), o.face(2.55, 0.8, 0.014), S.on(2.95, 0.82, 1.11), S.on(3.5, 0.735, 1.1), S.on(4.0, 0.672, 1.1)].map(p => new THREE.Vector3(...p)), false, 'centripetal'), N = Math.round(c.getLength() / 0.0265); for (let i = 0; i <= N; i++) { const p = c.getPointAt(i / N), d = c.getTangentAt(i / N), e = new Kit(); e.add(tube(arc(12, t => [cos(t * PI) * 0.0125, sin(t * PI) * 0.018, 0]), 0.0048, 5, { caps: false }), IR); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i % 2 ? HP + 0.4 : 0.4)), u = new THREE.Euler().setFromQuaternion(q, 'YXZ'); join(body, e, p.x, p.y, p.z, { rx: u.x, ry: u.y, rz: u.z }); }
  }
  const tablet = (k, s) => {   // 令牌：六角木牌包金邊
    join(k, fist(SK, 0.014), s * 0.104, -0.436, 0.05, { rz: s * 1.45, rx: 0.2 });
    const f = new Kit(), WD = mt(0x9a6a3c, 0.5, { d: WOOD }), out = [[-0.026, 0], [0.026, 0], [0.045, 0.17], [0, 0.215], [-0.045, 0.17]]; f.add(cyl(0.0125, 0.0125, 0.11, 9), WD, 0, -0.085, 0); f.add(ball(0.016, 9, 7), T, 0, -0.088, 0); f.add(slab(out, 0.026, 0.006), WD, 0, 0.03, 0); f.add(tube([...out, out[0]].map(p => [p[0], p[1] + 0.03, 0.012]), 0.0055, 5, { caps: false }), T); f.add(tube([...out, out[0]].map(p => [p[0], p[1] + 0.03, -0.012]), 0.0055, 5, { caps: false }), T);
    for (const q of [1, -1]) { const t = new Kit(); stitch(t, { c: 0xb98a55, r: 0.6, m: 0 }, 'just', 1, 1, (u, v) => [(u - 0.5) * 0.058, 0.05 + v * 0.152, 0.0142]); join(f, t, 0, 0, 0, { ry: q > 0 ? 0 : PI }); }
    join(k, f, s * 0.092, -0.432, 0.068, { rz: s * 1.2, ry: s * 0.3, rx: 0.42 });
  };
  const head = new Kit();
  visage(head, SK, { r: 0.0385, tall: 1.12, white: true, po: 1.64, az: 0.4, browAt: 1.36, browAz: 0.42, brow: [0.021, 0.085, -0.09, 0.0], H: HR, nose: 0.026, noseMix: 0.1, noseTo: 0x9a5a50, cheek: 0xb8604c, iris: 0x2a2020, ear: 1.05 });
  stitch(head, { ...SK, e: 0.04 }, 'paint', 24, 18, (u, v) => onHead((u - 0.5) * 2.3, 2.33 - v * 1.08, 1.0065)); mouthLine(head, 0x2c2024, 0.13, 2.02, -0.045, 0.0072); head.add(tube(arc(8, t => onHead(t * 0.07, 2.1 + 0.006 * (1 - t * t), 1.004)), t => 0.0075 * (0.4 + 0.6 * sin(t * PI)), 6), mt(0x8a5a54, 0.5));
  head.add(scalp(0.9, 1.5, 2.12, { th: 1.05, n: 22, deep: 0.042, nu: 88, nv: 8 }), HR); for (const s of [-1, 1]) head.add(limb([onHead(s * 1.18, 1.1, 1.03), onHead(s * 1.24, 1.45, 1.05), onHead(s * 1.2, 1.72, 1.03)], t => 0.024 * (1 - t * 0.85), 7, 6, { flat: 1.3 }), HR);
  // 官帽：後面高、前面矮兩層，左右一對帽翅，頂上紅絨球
  const dome = (a, p, q = 1) => { const v = onHead(a, p, 1.185 * q); return [v[0], v[1] * (1 + 0.16 * Math.max(0, -cos(a) * 0.5 + 0.6)), v[2] - 0.008]; }, lowD = (a, p, q = 1) => { const v = onHead(a, p, 1.2 * q); return [v[0] * 0.99, v[1] * 0.93, v[2]]; };
  head.add(surf(36, 9, (u, v) => dome(u * TAU, Math.max(0.001, v * 1.24)), { wu: 1.6, wv: 0.4 }), BK); head.add(surf(22, 7, (u, v) => lowD(lerp(-1.62, 1.62, u), lerp(0.52, 1.2, v)), { wu: 1, wv: 0.3 }), BK); head.add(tube(run(24, u => lowD(lerp(-1.62, 1.62, u), 0.52, 1.0)), 0.006, 5), T);
  const rim = (a, v, q = 1) => { const p = onHead(a, 1.21, 1.2 * q); return [p[0] * (1 - 0.03 * v), p[1] - 0.022 + v * 0.088, p[2] * (1 - 0.03 * v)]; }; head.add(surf(36, 2, (u, v) => rim(u * TAU, v), { axis: true, wu: 1.6, wv: 0.1 }), BK); stitch(head, { ...BK, r: 0.42, m: 0.4 }, 'gold', 9, 1, (u, v) => rim(u * TAU + PI, lerp(0.09, 0.91, v), 1.008), { n: 5 }); for (const v of [0, 1]) head.add(tube(run(36, i => rim(i * TAU + PI, v, 1.004)), 0.0066, 6, { caps: false }), T);
  head.add(surf(24, 1, (u, v) => { const p = rim(u * TAU, 0.1, 0.985); return [p[0] * v, p[1], p[2] * v]; }, { flip: true }), tone(BK, 0.4));
  for (const a of [0, PI, HP, -HP]) head.add(tube(run(12, t => dome(a, lerp(0.03, a === 0 ? 0.56 : 1.1, t), 1.006)), a === HP || a === -HP ? 0.0045 : 0.0082, 5, { flat: a === HP || a === -HP ? 1 : 0.7 }), T);
  for (const s of [-1, 1]) { const w = [[0, -0.022], [0.09, -0.036], [0.17, -0.046], [0.205, -0.03], [0.212, 0.004], [0.2, 0.034], [0.165, 0.046], [0.08, 0.026], [0, 0.018]].map(p => [s * p[0], p[1]]); const e = new Kit(); e.add(slab(w, 0.022, 0.007), BK); e.add(tube([...w, w[0]].map(p => [p[0], p[1], 0.0]), 0.0085, 6, { curve: true, steps: 40, caps: false }), T); join(head, e, s * 0.262, 0.098, -0.03, { ry: s * 0.18, rz: s * 0.07 }); }
  { const f = new Kit(); f.add(slab(rrect(0.104, 0.176, 0.016, 3), 0.018, 0.005), mt(0xe2b048, 0.3, { m: 0.7, e: 0.06 })); f.add(tube([...rrect(0.106, 0.178, 0.018, 3), rrect(0.106, 0.178, 0.018, 3)[0]].map(p => [p[0], p[1], 0.006]), 0.0055, 5, { caps: false }), T); stitch(f, { c: 0xe8b954, r: 0.4, m: 0 }, 'peace', 1, 1, (u, v) => [(u - 0.5) * 0.082, (v - 0.5) * 0.166, 0.0098]); const p = lowD(0, 0.98, 1.05); join(head, f, 0, p[1] + 0.02, p[2] + 0.024, { rx: -0.3 }); }
  { const c = dome(0, 0.001), R = mt(0xc5332b, 0.9, { d: SPECK }); head.add(ball(0.056, 14, 10), R, 0, c[1] + 0.042, -0.012); for (let i = 0; i < 44; i++) { const y = 1 - (i + 0.5) / 22, a = i * 2.4, r = Math.sqrt(Math.max(0, 1 - y * y)); head.add(ball(0.0155, 6, 4), i % 3 ? R : tone(R, 1.18), sin(a) * r * 0.05, c[1] + 0.042 + y * 0.05, cos(a) * r * 0.05 - 0.012); } }
  // 胸前垂下來的鐵鍊和手銬圈：會晃
  const ch = new Kit(), O = o.face(0.5, 0.98, 0.016); for (let i = 0; i < 12; i++) { const y = -i * 0.026, z = 0.004 + 0.022 * sin(Math.min(1, i / 6) * HP); link(ch, [0.012 * Math.min(1, i / 4), y, z], [0.01, -1, 0], i, 0.0185, 0.0052); } ch.add(tube(arc(20, t => [0.012 + sin(t * PI) * 0.043, -0.357 + cos(t * PI) * 0.05, 0.026]), 0.0105, 7, { caps: false }), IR); ch.add(cyl(0.0105, 0.0105, 0.026, 9), IR, 0.012, -0.314, 0.026);
  const kits = { body, head, armL: o.arm(-1, tablet), armR: o.arm(1), legL: o.boot(-1), legR: o.boot(1) }; finish(kits, ax, hs); softShade(ch, ...O, [1], BLOBS, false);
  return { kits, ax, hs, map: castMap(), parts: [{ name: 'chain', on: 'body', at: O, kit: ch }], after(f, t, moving, pose, ph) { const b = f.bits.chain; b.rotation.z = sin(t * (moving ? 8.5 : 1.5) + ph) * (moving ? 0.09 : 0.02); b.rotation.x = -Math.max(0, f.body.rotation.x) * 0.9 + (moving ? -0.06 + sin(t * 8.5 + ph) * 0.05 : 0); holdUp(f, moving, pose, -0.38); } };
};

// ====================================================================
// 土地公：只有主線最後才穿成這樣現身。軟帽、白鬍子、金披肩、團壽紅袍，一手龍頭枴杖、一手元寶
// ====================================================================
CASTS.earth = () => {
  const SK = mt(0xf3c9a4, 0.52), W = mt(0xf4f2ec, 0.72), W2 = mt(0xe2ded4, 0.75), RB = cloth(0x9d443d), MR = cloth(0x74363c), TL = cloth(0x3a8088), GC = cloth(0xe0b45c, 0.62), G = mt(0xe8c988, 0.34, { m: 0.42, e: 0.05 }), JD = mt(0x3f9a62, 0.12), ax = 0.206, hs = 1.09, g = 1.06;
  const body = new Kit(), S = shape([[0.165, 0.3], [0.3, 0.286], [0.48, 0.264], [0.62, 0.244], [0.8, 0.236], [0.93, 0.212], [1.0, 0.168], [1.056, 0.098]], { g, wave: (a, y) => 1 + 0.022 * sin(a * 7 + 0.4) * (1 - sm(0.17, 0.62, y)) }), U = shape([[0.092, 0.292], [0.3, 0.27], [0.62, 0.225]], { g, wave: (a, y) => 1 + 0.03 * sin(a * 11) * (1 - sm(0.1, 0.5, y)) });
  body.add(cyl(0.08, 0.078, 0.09, 14, 0), SK, 0, 1.015, 0); wrap(body, MR, U, 0.092, 0.62, { nu: 40, nv: 5 }); under(body, MR, U, 0.1, 0.97);
  wrap(body, RB, S, 0.6, 1.056, { nu: 36, nv: 9 });   // 上身
  const gap = y => 0.09 + 0.2 * (1 - sm(0.17, 0.6, y)); body.add(surf(40, 8, (u, v) => { const y = lerp(0.165, 0.62, v), e = gap(y); return S.on(lerp(e, TAU - e, u), y); }, { axis: true, wu: 1.2, wv: 0.6 }), RB); body.add(surf(24, 2, (u, v) => { const y = lerp(0.165, 0.4, v), e = gap(y); return S.on(lerp(e, TAU - e, u), y, 0.975); }, { axis: true, flip: true }), tone(RB, 0.45));   // 下襬前面開衩
  body.add(tube(run(40, i => { const e = gap(0.165); return S.on(lerp(e, TAU - e, i), 0.165, 1.004); }), 0.0072, 6), G); for (const s of [-1, 1]) body.add(tube(run(12, i => { const y = lerp(0.165, 0.61, i); return S.on(s * gap(y), y, 1.006); }), 0.0072, 6), G);
  for (const [a, y, d] of [[0, 0.86, 0.14], [0.72, 0.505, 0.125], [-0.72, 0.505, 0.125], [0.5, 0.29, 0.13], [-0.5, 0.29, 0.13], [1.2, 0.3, 0.13], [-1.2, 0.3, 0.13], [1.75, 0.49, 0.125], [-1.75, 0.49, 0.125], [2.3, 0.3, 0.13], [-2.3, 0.3, 0.13], [2.55, 0.5, 0.125], [-2.55, 0.5, 0.125], [PI, 0.3, 0.13], [PI, 0.77, 0.14]]) badge(body, { ...RB, r: 0.45, m: 0.3 }, 'shou', S, a, y, d, d, { q: 1.012 });
  const over = ribbon(S, [[0.62, 1.03], [0.3, 0.97], [-0.12, 0.88], [-0.5, 0.78], [-0.86, 0.68]], 0.06, 1.018); body.add(surf(18, 2, over, { axis: true }), TL); stitch(body, { ...TL, r: 0.5, m: 0.3 }, 'teal', 18, 2, (u, v) => { const p = over(u, 0.06 + v * 0.88); return [p[0] * 1.004, p[1], p[2] * 1.004]; }); piping(body, G, over, 0.0046, 20);
  { const C = shape([[1.02, 0.114], [1.05, 0.102], [1.088, 0.098]], { sz: 0.94 }); wrap(body, TL, C, 1.02, 1.088, { nu: 22, nv: 3 }); hoop(body, G, C, 1.088, 0.0048, { q: 0.985, n: 24 }); }
  // 腰帶和玉扣
  wrap(body, TL, S, 0.605, 0.662, { nu: 34, nv: 2, q: 1.045 }); for (const y of [0.605, 0.662]) hoop(body, G, S, y, 0.0062, { q: 1.05, n: 36 }); { const p = S.on(0, 0.633, 1.07); body.add(ball(0.03, 16, 10), JD, ...p, { sx: 1.3, sz: 0.5 }); body.add(tube(arc(24, t => [cos(t * PI) * 0.041, p[1] + sin(t * PI) * 0.031, p[2] + 0.002]), 0.0062, 6, { caps: false }), G); }
  // 金披肩：一圈荷葉邊，壓蓮花紋
  {
    const N = 10, sr = curve1([[0, 0.1], [0.45, 0.218], [1, 0.335]]), sy = curve1([[0, 1.066], [0.45, 1.052], [1, 0.925]]), fy = curve1([[0, 1.066], [0.35, 1.015], [1, 0.86]]);
    const at = (a, v, up = 0) => { const q = Math.abs(sin(a)) ** 2, sc = 1 - 0.13 * (1 - Math.abs(sin(a * N / 2)) ** 0.7), w = v * (0.55 + 0.45 * sc) , r = lerp(Math.max(0.1, S.r(fy(w)) * 1.09 + 0.014), sr(w), q) + up, y = lerp(fy(w), sy(w), q) + up * 0.6; return [sin(a) * r, y, cos(a) * r * lerp(0.87, 1, q)]; };
    body.add(surf(80, 7, (u, v) => at(u * TAU, v), { axis: true, wu: 1.4, wv: 0.2 }), GC); body.add(surf(60, 2, (u, v) => at(u * TAU, lerp(0.55, 1, v), -0.008), { axis: true, flip: true }), tone(GC, 0.45)); body.add(tube(run(90, i => at(i * TAU, 1, 0.001)), 0.0066, 6, { caps: false }), G); body.add(tube(run(60, i => at(i * TAU, 0.84, 0.003)), 0.0028, 4, { caps: false }), tone(GC, 0.72));
    for (let i = 0; i < N; i++) stitch(body, { ...GC, r: 0.55 }, 'lotus', 5, 3, (u, v) => at(((i + 0.5) + (u - 0.5) * 0.86) / N * TAU, lerp(0.8, 0.34, v), 0.004));
  }
  // 手臂：彎起來，一手拄枴杖、一手托元寶
  const arm = (s, end) => {
    const k = new Kit();
    // 前臂往前彎的袖子：開口朝前、下緣垂下來
    const path = new THREE.CatmullRomCurve3([[-s * 0.02, 0.012, 0], [s * 0.054, -0.1, 0.006], [s * 0.094, -0.2, 0.04], [s * 0.112, -0.25, 0.135]].map(p => new THREE.Vector3(...p)), false, 'centripetal'), T1 = new THREE.Vector3(), PT = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
    const B = (a, t, q = 1) => { t = clamp(t); path.getPoint(t, PT); path.getTangent(t, T1); X.set(1, 0, 0).addScaledVector(T1, -T1.x).normalize(); Y.crossVectors(T1, X); if (Y.y < 0) Y.negate(); const r = lerp(0.079, 0.094, t ** 1.6) * q, dn = Math.max(0, -cos(a)), d = 1 + 1.15 * dn * sm(0.5, 1, t); return [PT.x + X.x * sin(a) * r + Y.x * cos(a) * r * d, PT.y + X.y * sin(a) * r + Y.y * cos(a) * r * d, PT.z + X.z * sin(a) * r + Y.z * cos(a) * r * d]; };
    k.add(ball(0.08, 14, 9), RB, -s * 0.018, 0.012, 0, { sy: 0.95 }); pipeOn(k, RB, B, { nu: 24, nv: 11 }); pipeOn(k, TL, B, { t0: 0.9, t1: 1, q: 1.016, nu: 24, nv: 1 }); pipeOn(k, { ...TL, r: 0.5, m: 0.3 }, B, { t0: 0.905, t1: 0.995, q: 1.024, nu: 12, nv: 1, name: 'teal', n: 2 }); cuffRim(k, G, B, 1, 0.006, 1.012, 28); cuffRim(k, G, B, 0.895, 0.0044, 1.02, 28); pipeOn(k, TL, B, { t0: 0.7, t1: 1, q: 0.95, nu: 20, nv: 2, inside: true });
    k.add(surf(18, 1, (u, v) => B(u * TAU, 0.72, 0.94 * v), { flip: true }), tone(TL, 0.4)); badge(k, { ...RB, r: 0.45, m: 0.3 }, 'shou', { on: (a, y, q) => B(a, y, q), r: () => 0.09 }, s * HP * 0.96, 0.4, 0.105, 0.5, { q: 1.02 });
    k.add(limb([[s * 0.1, -0.22, 0.07], [s * 0.114, -0.247, 0.14], [s * 0.114, -0.24, 0.182]], t => lerp(0.05, 0.047, t), 12, 6), cloth(0xf4f0e6)); k.add(limb([[s * 0.114, -0.243, 0.16], [s * 0.114, -0.238, 0.205]], 0.036, 11, 3), SK); end(k, s, [s * 0.114, -0.234, 0.222]); return k;
  };
  const WD = mt(0x8a6844, 0.6, { d: WOOD }), WL = tone(WD, 1.22);
  const cane = (k, s, [x, y, z]) => {   // 龍頭枴杖
    join(k, fist(SK, 0.016), x, y, z, { ry: s * 0.5 });
    const c = new Kit(), way = [[0, -0.71, 0], [0.012, -0.55, 0.004], [-0.01, -0.38, -0.004], [0.01, -0.2, 0.004], [-0.004, 0, 0], [0.008, 0.16, 0], [-0.004, 0.3, 0.002], [0.006, 0.4, 0]]; c.add(limb(way, t => 0.0165 * (1 + 0.16 * sin(t * 26) * sin(t * 11)), 9, 36), WD); for (const [i, a] of [[1, 0.8], [2, 2.6], [3, 4.2], [5, 1.2], [6, 5.2]]) c.add(ball(0.0125, 7, 5), WL, way[i][0] + sin(a) * 0.012, way[i][1], way[i][2] + cos(a) * 0.012);
    const d = new Kit();   // 龍頭（朝外看）
    d.add(ball(0.04, 14, 10), WD, 0, 0, 0, { sx: 1.05, sy: 0.95 }); d.add(tube([[0.02, 0.0, 0], [0.055, 0.004, 0], [0.088, -0.002, 0]], t => lerp(0.031, 0.021, t), 10), WD); d.add(ball(0.0225, 10, 7), WD, 0.092, 0.003, 0, { sy: 0.85 }); d.add(tube([[0.015, -0.022, 0], [0.05, -0.034, 0], [0.078, -0.036, 0]], t => lerp(0.022, 0.012, t), 8), WL); d.add(tube([[0.03, -0.016, 0], [0.082, -0.017, 0]], 0.012, 7), mt(0x5a2a20, 0.7)); d.add(tube([[-0.03, -0.03, 0], [-0.012, -0.05, 0], [0.0, -0.075, 0]], t => lerp(0.03, 0.018, t), 9), WD);
    for (const q of [-1, 1]) { d.add(ball(0.0095, 8, 6), WL, 0.103, 0.014, q * 0.0125); d.add(ball(0.0085, 8, 6), G, 0.036, 0.021, q * 0.0265); d.add(tube([[0.05, 0.032, q * 0.02], [0.03, 0.038, q * 0.029], [0.012, 0.03, q * 0.034]], t => 0.0082 * (1 - t * 0.5), 6, { curve: true }), WL); d.add(limb([[0.0, 0.03, q * 0.018], [-0.03, 0.062, q * 0.03], [-0.066, 0.075, q * 0.034], [-0.088, 0.1, q * 0.03]], t => 0.0115 * (1 - t * 0.8), 7, 10), WL); d.add(limb([[-0.04, 0.068, q * 0.032], [-0.038, 0.092, q * 0.042]], t => 0.0066 * (1 - t * 0.8), 6, 4), WL); for (const [a, l] of [[0.5, 0.062], [0.05, 0.068], [-0.4, 0.06], [-0.85, 0.05]]) d.add(limb([[-0.016, 0.004 - a * -0.018, q * 0.022], [-0.046, sin(a) * 0.03, q * 0.034], [-0.03 - l * cos(a) * 0.9, sin(a) * l + 0.012, q * 0.03]], t => 0.0125 * (1 - t * 0.9), 6, 7), WD); d.add(limb([[0.095, 0.004, q * 0.02], [0.11, -0.012, q * 0.034], [0.098, -0.044, q * 0.04]], t => 0.0036 * (1 - t * 0.7), 5, 8), WL); for (const x of [0.06, 0.076, 0.09]) d.add(ball(0.0042, 6, 4), mt(0xf0e6cc, 0.4), x, -0.0195, q * 0.0135, { sy: 1.7 }); }
    join(c, d, 0.004, 0.455, 0, { ry: s > 0 ? 0 : PI, s: 1.12 });
    const RD = mt(0xb23a30, 0.55), GD = mt(0xc9924a, 0.4); for (const h of [0.35, 0.36, 0.37]) c.add(tube(arc(12, t => [sin(t * PI) * 0.0195, h, cos(t * PI) * 0.0195]), 0.0045, 5, { caps: false }), RD);
    c.add(tube([[s * 0.012, 0.36, 0.012], [s * 0.045, 0.345, 0.018], [s * 0.056, 0.31, 0.018]], 0.0036, 5, { curve: true }), RD); c.add(lathe([[0, 0], [0.028, 0.004], [0.045, 0.028], [0.042, 0.056], [0.022, 0.078], [0.03, 0.1], [0.027, 0.12], [0.012, 0.136], [0.008, 0.15], [0, 0.151]], 18), GD, s * 0.056, 0.165, 0.018); for (const h of [0.242, 0.248]) c.add(tube(arc(16, t => [s * 0.056 + sin(t * PI) * 0.0245, h, 0.018 + cos(t * PI) * 0.0245]), 0.0042, 5, { caps: false }), RD); for (const q of [-1, 1]) c.add(limb([[s * 0.056, 0.245, 0.044], [s * 0.056 + q * 0.012, 0.222, 0.056], [s * 0.056 + q * 0.018, 0.192, 0.062]], 0.0034, 5, 6), RD);
    join(k, c, x, y, z + 0.004, {});
  };
  const ingot = (k, s, [x, y, z]) => {   // 掌心朝上托著金元寶
    k.add(ball(0.05, 12, 9), SK, x, y - 0.004, z + 0.014, { sy: 0.55, sz: 1.05 }); for (let i = 0; i < 4; i++) { const q = x - s * 0.036 + s * i * 0.0235; k.add(limb([[q, y - 0.006, z + 0.045], [q, y + 0.002, z + 0.078], [q, y + 0.022, z + 0.088]], t => 0.0142 * Math.sqrt(1 - 0.9 * clamp((t - 0.75) / 0.25) ** 2), 7, 6), SK); } k.add(limb([[x - s * 0.04, y - 0.002, z + 0.01], [x - s * 0.062, y + 0.014, z + 0.032], [x - s * 0.058, y + 0.034, z + 0.044]], t => 0.0155 * Math.sqrt(1 - 0.9 * clamp((t - 0.75) / 0.25) ** 2), 7, 6), SK);
    const GO = mt(0xf2c04c, 0.2, { m: 0.75, e: 0.14 }), f = new Kit(), R = a => 1 + 0.42 * Math.abs(sin(a)) ** 3; f.add(surf(32, 9, (u, v) => { const a = u * TAU, h = v < 0.7 ? v / 0.7 : 1, q = v < 0.7 ? lerp(0.5, 1, sin(h * HP)) : lerp(1, 0.62, (v - 0.7) / 0.3), y1 = 0.052 * (1 + 0.62 * Math.abs(sin(a)) ** 4); return [sin(a) * 0.058 * q * R(a), v < 0.7 ? h * y1 : y1 - (v - 0.7) / 0.3 * 0.02, cos(a) * 0.05 * q]; }, { axis: true }), GO); f.add(surf(18, 1, (u, v) => [sin(u * TAU) * 0.045 * v, 0.0, cos(u * TAU) * 0.026 * v], { flip: true }), GO); f.add(ball(0.034, 16, 10), GO, 0, 0.044, 0, { sx: 1.15, sy: 0.95 }); join(k, f, x, y + 0.022, z + 0.022, { ry: s * 0.2, s: 1.12 });
  };
  const leg = s => { const k = new Kit(), y = -0.5, BK = cloth(0x3a393e, 0.75), WH = mt(0xf1eee4, 0.6); k.add(cyl(0.058, 0.064, 0.34, 14), cloth(0xf1eee4), 0, -0.44, 0); k.add(soft(0.132, 0.09, 0.226, 0.042, 3, 0.01), BK, 0, y + 0.066, 0.036); k.add(tube(arc(16, t => [sin(t * PI) * 0.05, y + 0.107 + cos(t * PI) * -0.012, 0.012 + cos(t * PI) * 0.062]), 0.006, 5, { caps: false }), tone(BK, 1.4)); k.add(slab(rrect(0.142, 0.244, 0.064, 5), 0.028, 0.006), WH, 0, y + 0.015, 0.036, { rx: -HP }); return k; };
  // ---------- 頭 ----------
  const head = new Kit();
  visage(head, SK, { smile: true, po: 1.66, az: 0.39, browAt: 1.44, browAz: 0.41, brow: [0.0225, 0.0, 0.05, 0.05], H: W, nose: 0.0335, noseZ: 0.85, noseMix: 0.42, noseTo: 0xe0705c, cheek: 0xea7a64, ear: 1.16 });
  for (const [y, w] of [[1.29, 0.24], [1.345, 0.19]]) head.add(tube(arc(10, t => onHead(t * w, y - 0.015 * cos(t * PI), 1.002)), t => 0.0036 * sin(PI * (0.08 + 0.84 * t)), 4), tone(SK, 0.86));
  head.add(surf(14, 5, (u, v) => { const x = u * 2 - 1; return onHead(x * 0.17, 2.02 - 0.05 * x * x + v * 0.15 * (1 - x * x) ** 0.7, 1.01 + 0.003 * sin(v * PI)); }), mt(0x8a3a34, 0.5)); head.add(surf(8, 2, (u, v) => { const x = u * 2 - 1; return onHead(x * 0.1, 2.13 - 0.02 * x * x + v * 0.03 * (1 - x * x), 1.02); }), mt(0xd9736a, 0.5));
  for (const s of [-1, 1]) { head.add(fall([[s * 0.008, -0.074, 0.262], [s * 0.06, -0.088, 0.268], [s * 0.112, -0.125, 0.25], [s * 0.128, -0.185, 0.243], [s * 0.112, -0.235, 0.25]], t => 0.023 * Math.max(0.05, sin(PI * (0.22 + 0.76 * t)) ** 0.75), t => 0.018 * Math.max(0.05, sin(PI * (0.22 + 0.76 * t)) ** 0.75), { steps: 14 }), W); }   // 八字鬍
  head.add(scalp(0.95, 1.5, 2.3, { th: 1.07, n: 22, deep: 0.022, nu: 80, nv: 9 }), W); for (const s of [-1, 1]) for (const [a, m] of [[1.28, W], [1.44, W2]]) head.add(fall([onHead(s * a, 1.05, 1.04), onHead(s * a, 1.5, 1.06), onHead(s * (a - 0.04), 1.95, 1.045)], 0.03, 0.02, { steps: 7, seg: 7 }), m);   // 鬢角接到鬍子
  { head.add(ball(0.066, 18, 13), W, 0, -0.12, -0.285); for (let i = 0; i < 5; i++) head.add(tube(run(12, t => { const a = lerp(0.3, PI - 0.3, t), q = i / 5 * PI; return [cos(a) * 0.066 * cos(q) * 1.02, -0.12 + cos(a) * 0.066 * sin(q) * 1.02, -0.285 - sin(a) * 0.067]; }), 0.0052, 5), W2); }   // 後腦的小髻
  // 軟帽：寬帽圈、上面一頂往後折的方帽，前面鑲玉，後面兩條飄帶
  const rm = (a, v, q = 1) => { const p = onHead(a, 1.2, 1.17 * q); return [p[0], p[1] - 0.03 + v * 0.115, p[2]]; }, peak = a => 1 + 0.36 * Math.max(0, cos(a)) ** 14; head.add(surf(48, 3, (u, v) => rm(u * TAU, v * peak(u * TAU)), { axis: true, wu: 1.6, wv: 0.12 }), MR); stitch(head, { ...MR, r: 0.45, m: 0.35 }, 'gold', 9, 1, (u, v) => rm(u * TAU + PI, lerp(0.1, 0.8, v), 1.008), { n: 5 });
  head.add(tube(run(40, i => rm(i * TAU + PI, 0, 1.006)), 0.0082, 6, { caps: false }), G); head.add(tube(run(56, i => rm(i * TAU + PI, peak(i * TAU + PI), 1.006)), 0.0074, 6, { caps: false }), G); head.add(surf(24, 1, (u, v) => { const p = rm(u * TAU, 0.1, 0.98); return [p[0] * v, p[1], p[2] * v]; }, { flip: true }), tone(MR, 0.4));
  { const p = rm(0, 0.62, 1.05); head.add(ball(0.03, 16, 11), JD, p[0], p[1], p[2], { sx: 1.25, sz: 0.55 }); head.add(tube(arc(24, t => [cos(t * PI) * 0.0405, p[1] + sin(t * PI) * 0.0325, p[2] + 0.002]), 0.0068, 6, { caps: false }), G); }
  const sq = (a, r, n = 4) => { const c = cos(a), s = sin(a), d = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n); return [s * d * r, c * d * r]; }, crown = (a, v, q = 1) => { const [x, z] = sq(a, lerp(0.272, 0.292, v) * q, lerp(2.4, 4.2, v)); return [x * lerp(1, 0.94, v), 0.16 + v * 0.18 + 0.028 * v * Math.max(0, cos(a)) - 0.018 * v * Math.max(0, -cos(a)), z * 0.86 * lerp(0.98, 0.9, v) - 0.012 * v]; };
  head.add(surf(48, 6, (u, v) => crown(u * TAU, v), { axis: true, wu: 1.6, wv: 0.3 }), MR); head.add(surf(36, 4, (u, v) => { const p = crown(u * TAU, 1, v); return [p[0], lerp(0.335, p[1], v) + 0.026 * (1 - v * v), p[2]]; }, { wu: 0.8, wv: 0.4 }), MR);
  for (const s of [-1, 1]) { head.add(tube([...run(4, t => crown(s * 0.42, lerp(0.05, 0.78, t), 1.012)), ...run(10, t => crown(s * lerp(0.42, 1.5, t), lerp(0.78, 0.5, t ** 1.5), 1.012)).slice(1)], 0.0068, 6), G); }
  head.add(surf(14, 8, (u, v) => { const x = u * 2 - 1, w = lerp(0.235, 0.268, v), y = 0.352 - 0.215 * v; return [x * w, y - 0.012 * x * x * v, -0.225 - 0.075 * sin(v * 1.5) - 0.012 * (1 - x * x) * v]; }, { wu: 0.8, wv: 0.3 }), tone(MR, 1.06)); head.add(surf(14, 4, (u, v) => { const x = u * 2 - 1, w = lerp(0.235, 0.268, v), y = 0.352 - 0.215 * v; return [x * w, y - 0.012 * x * x * v, -0.215 - 0.075 * sin(v * 1.5) - 0.012 * (1 - x * x) * v]; }, { flip: true }), tone(MR, 0.5));
  head.add(tube(arc(14, t => { const x = t; return [x * 0.268, 0.137 - 0.012 * x * x, -0.225 - 0.0748 - 0.012 * (1 - x * x)]; }), 0.0095, 6), tone(MR, 0.86));
  for (const s of [-1, 1]) { const fn = q => (u, v) => { const x = (u * 2 - 1) * lerp(0.017, 0.03, v); return [s * (0.02 + 0.13 * sin(v * 1.35)) + x, 0.1 - 0.34 * v + (v > 0.92 ? -Math.abs(x) * 0.4 : 0), -0.3 - 0.028 * sin(v * PI) + q]; }; const DKB = cloth(0x4a3034); head.add(surf(3, 10, fn(-0.004), { wu: 0.05, wv: 0.4 }), DKB); head.add(surf(3, 10, fn(0.004), { flip: true, wu: 0.05, wv: 0.4 }), DKB); for (const e of [0, 1]) head.add(tube(run(10, v => fn(0)(e, v)), 0.0045, 5), G); head.add(tube([fn(0)(0, 1), fn(0)(0.5, 1), fn(0)(1, 1)], 0.0045, 5), G); const c = fn(-0.009)(0.5, 0.9); head.add(ball(0.0085, 8, 5), G, ...c, { sz: 0.6 }); } head.add(ball(0.03, 12, 9), MR, 0, 0.104, -0.305, { sx: 1.05, sz: 0.7 });
  // 白鬍子：一束一束往下收成尖，會輕輕晃
  const bd = new Kit(), O = [0, -0.1, 0.2], wide = curve1([[0, 1.02], [0.25, 1], [0.5, 0.84], [0.76, 0.5], [1, 0.05]]), off = p => [p[0] - O[0], p[1] - O[1], p[2] - O[2]];
  bd.add(surf(52, 13, (u, v) => { const a = lerp(-1.98, 1.98, u), s = sin(a), side = Math.abs(a / 1.98) ** 2.4, tuck = 1 - 0.13 * (1 - sm(0, 0.14, v)), q = 1 + 0.075 * (Math.abs(sin(a * 6 + v * 1.1)) ** 0.6 - 0.6) * sm(0.05, 0.3, v), D = lerp(0.22, 0.055, v), front = lerp(0.27, 0.232, v) + 0.036 * sin(v * PI), w = wide(v) * 0.215 * q * tuck; return off([s * w, lerp(-0.12 + 0.19 * side, -0.41 + 0.09 * side, v) - 0.014 * cos(a * 6) * v * (1 - v) * 4, (front - D) + cos(a) * D * q * tuck]); }, { axis: true }), W);
  for (const [x, l, w] of [[-0.085, -0.35, 0.034], [0.085, -0.35, 0.034], [-0.03, -0.41, 0.034], [0.034, -0.4, 0.034]]) bd.add(fall([[x * 1.3, -0.16, 0.262 - x * x * 3], [x * 1.15, -0.25, 0.287 - x * x * 3], [x * 0.55, l, 0.252]].map(off), t => w * Math.max(0.03, sin(PI * (0.03 + 0.94 * t)) ** 0.8), t => 0.02 * Math.max(0.05, sin(PI * (0.03 + 0.94 * t)) ** 0.8), { steps: 12, seg: 8, cz: -0.3 }), W2);
  const kits = { body, head, armL: arm(-1, cane), armR: arm(1, ingot), legL: leg(-1), legR: leg(1) }; finish(kits, ax, hs); softShade(bd, O[0], HEAD + O[1] * hs, O[2], [0], BLOBS, false, hs);
  return { kits, ax, hs, map: castMap(), parts: [{ name: 'beard', on: 'head', at: O, kit: bd }], after(f, t, moving, pose, ph) {
    const b = f.bits.beard; b.rotation.x = sin(t * (moving ? 8.5 : 1.8) + ph) * (moving ? 0.05 : 0.016); b.rotation.z = sin(t * 1.3 + ph) * 0.03;
    if (pose === 'bow') { bend(f, 0.28); f.head.rotation.x = 0.16; f.armL.rotation.set(-0.28, 0, 0); f.armR.rotation.set(-0.28, 0, 0); }
    if (FREE[pose]) { f.armL.rotation.x = moving ? f.armL.rotation.x * 0.5 : 0.0; f.armL.rotation.z = 0; if (pose !== 'wave' && pose !== 'beckon') { f.armR.rotation.x = moving ? f.armR.rotation.x * 0.15 : pose === 'talk' ? sin(t * 3 + ph) * 0.08 - 0.04 : sin(t * 1.6 + ph) * 0.02; f.armR.rotation.z = 0; } }
  } };
};

// ====================================================================
// 四任屋主：上班族、夜班工程師、年輕爸爸、學生。平常在家，都穿拖鞋
// ====================================================================
const TRUNK = [[0.48, 0.222], [0.54, 0.231], [0.66, 0.237], [0.8, 0.234], [0.9, 0.225], [0.965, 0.199], [1.02, 0.146], [1.058, 0.092]];
// 前面打開的外衣：gap(高度)＝開口一半的角度
const coat = (k, m, S, y0, y1, gap, { nu = 38, nv = 11, q = 1, flip = false } = {}) => k.add(surf(nu, nv, (u, v) => { const y = lerp(y0, y1, v), e = gap(y); return S.on(lerp(e, TAU - e, u), y, q); }, { axis: true, wu: 1.2, wv: 0.6, flip }), m);
const along = (S, gap, s, y0, y1, q, n = 16, da = 0) => run(n, i => { const y = lerp(y0, y1, i); return S.on(s * (gap(y) + da), y, q); });
// 一條一條的羅紋：下襬、袖口的鬆緊帶
const ribs = (k, m, S, y0, y1, n, { q = 1, gap = 0 } = {}) => k.add(surf(n * 4, 2, (u, v) => S.on(lerp(gap, TAU - gap, u), lerp(y0, y1, v), q * (1 + 0.011 * cos(u * n * TAU)) * (1 + 0.012 * sin(v * PI))), { axis: true, wu: 1, wv: 0.1 }), m);
// 貼在衣服上的一塊布（口袋、門襟）：四周壓一圈車線
function patchOn(k, m, S, a, y, w, h, q, { line = tone(m, 0.78), cut = 0, th = 0.0032 } = {}) {
  const f = (u, v) => { const x = (u - 0.5) * (1 - cut * v); return S.on(a + x * w / S.r(y), y + (v - 0.5) * h, q); }; k.add(surf(6, 4, f, { axis: true, wu: 0.1, wv: 0.1 }), m);
  k.add(tube([...run(4, t => f(0, 1 - t)), ...run(6, t => f(t, 0)).slice(1), ...run(4, t => f(1, t)).slice(1)], th, 5), line); return f;
}
// 襯衫領：兩片往外翻
function shirtCollar(k, m, open, { y = 1.074, r = 0.102, tip = 0.07, back = 0.036, z = 0.006 } = {}) {
  for (const s of [-1, 1]) { const f = (u, v, up = 0) => { const a = s * lerp(PI, open, u), d = lerp(back, tip, sm(0.5, 1, u)), R = lerp(r, r + 0.045 + 0.02 * sm(0.5, 1, u), v ** 0.85) + up; return [sin(a) * R, y - 0.014 * u - d * v + 0.01 * sin(v * PI), cos(a) * R * 0.96 + z]; }; k.add(surf(18, 4, f, { axis: true, wu: 0.3, wv: 0.05 }), m); k.add(surf(10, 1, (u, v) => { const p = f(u, v, -0.006); return p; }, { axis: true, flip: true }), tone(m, 0.6)); k.add(tube([...run(16, u => f(u, 1, 0.001)), ...run(4, v => f(1, 1 - v, 0.001)).slice(1)], 0.0034, 5), tone(m, 0.88)); }
}
const button = (k, m, p, a, r = 0.0118) => { const b = new Kit(); b.add(cyl(r, r * 0.92, 0.0055, 12, 0.0015), m, 0, 0, 0, { rx: HP }); b.add(ball(r * 0.55, 7, 4), tone(m, 0.7), 0, 0, 0.0045, { sz: 0.25 }); join(k, b, ...p, { ry: a }); };
// 長袖：手肘有皺褶，袖口是羅紋
function longArm(s, m, skin, { fat = 0, cuff = tone(m, 0.88), stripe = null } = {}) {
  const k = new Kit(), A = sleeve([[-s * 0.02, 0.002, 0], [s * 0.04, -0.09, 0], [s * 0.076, -0.22, 0.01], [s * 0.084, -0.338, 0.026]], t => (lerp(0.0755, 0.066, t) + fat * sin(t * 2.6) ** 2) * (1 + 0.034 * sin(t * 34) * sm(0.36, 0.5, t) * (1 - sm(0.78, 0.92, t))) * (1 - 0.17 * sm(0.9, 1, t)));
  k.add(ball(0.076, 14, 9), m, -s * 0.018, 0, 0, { sy: 0.95 }); pipeOn(k, m, A, { nu: 20, nv: 16 }); if (stripe) for (const d of [-0.17, 0.17]) k.add(surf(2, 16, (u, v) => A(s * (HP + d) + (u - 0.5) * 0.16, lerp(0.0, 0.93, v), 1.018), { wu: 0.02, wv: 0.4 }), stripe);
  const C = sleeve([[s * 0.083, -0.325, 0.024], [s * 0.085, -0.35, 0.028], [s * 0.085, -0.378, 0.032]], t => 0.0545 + 0.003 * sin(t * PI)); pipeOn(k, cuff, (a, t, q = 1) => C(a, t, q * (1 + 0.02 * cos(a * 15))), { nu: 60, nv: 2 }); k.add(surf(14, 1, (u, v) => C(u * TAU, 1, v), { flip: true }), tone(cuff, 0.5));
  k.add(limb([[s * 0.084, -0.34, 0.028], [s * 0.085, -0.405, 0.035]], 0.0365, 11, 3), skin); hand(k, s, skin, [0.085, -0.42, 0.036]); return k;
}
// 腳：光腳或襪子
function foot(k, s, m, toes) {
  const y = -0.5; k.add(lathe([[0.034, -0.45], [0.044, -0.43], [0.049, -0.34], [0.054, -0.22], [0.056, -0.1], [0, -0.07]], 14), m); k.add(soft(0.1, 0.064, 0.186, 0.03, 3, 0.006), m, 0, y + 0.056, 0.02);
  if (toes) for (let i = 0; i < 5; i++) k.add(ball([0.0205, 0.0165, 0.0155, 0.0145, 0.0135][i], 9, 7), m, -s * (0.032 - [0, 0.0265, 0.045, 0.062, 0.077][i]), y + 0.045, 0.122 - [0, -0.002, 0.003, 0.012, 0.024][i], { sy: 0.92, sz: 1.2 }); else if (toes === false) k.add(soft(0.094, 0.052, 0.07, 0.025, 3, 0.004), m, 0, y + 0.05, 0.098);   // null：腳尖包在鞋子裡
}
// 拖鞋：sole 鞋底、strap 鞋面、groove 鞋面上的壓紋
function slides(k, sole, base, strap, { z0 = 0.004, z1 = 0.088, groove = 3 } = {}) {
  const e = new Kit(); e.add(slab(rrect(0.132, 0.256, 0.063, 6), 0.012, 0.004), base, 0, 0.007, 0.03, { rx: -HP }); e.add(slab(rrect(0.13, 0.254, 0.062, 6), 0.02, 0.006), sole, 0, 0.018, 0.03, { rx: -HP });
  const f = (u, v, up = 0) => { const a = lerp(-HP, HP, u); return [sin(a) * (0.065 + up), 0.02 + Math.max(0, cos(a)) ** 0.8 * (0.081 - 0.012 * v + up), lerp(z0, z1, v) - 0.014 * sin(a) ** 2 + 0.012 * v * (1 - Math.abs(sin(a)))]; }; e.add(surf(16, 5, f), strap); e.add(surf(16, 1, (u, v) => f(u, v, -0.005), { flip: true }), tone(strap, 0.5));
  for (const v of [0, 1]) e.add(tube(run(16, u => f(u, v)), 0.0042, 5), tone(strap, 0.92)); for (let i = 1; i <= groove; i++) e.add(tube(run(10, u => f(lerp(0.2, 0.8, u), i / (groove + 1), 0.0012)), t => 0.0032 * sin(PI * (0.08 + 0.84 * t)), 4), tone(strap, 0.62));
  join(k, e, 0, -0.5, 0);
}
const folds = (k, m, r, ys) => { for (const [y, w, a] of ys) k.add(tube(arc(8, t => [sin(a + t * w) * r(y), y - 0.007 * t * t, cos(a + t * w) * r(y)]), t => 0.0042 * sin(PI * (0.08 + 0.84 * t)), 4, { flat: 1.4 }), tone(m, 0.86)); };

CASTS.owner = look => {
  const who = look.profile || 'office', g = look.girth ?? 1, ax = 0.206 * g, hs = 1.09, SK = mt(look.skin, 0.52), HR = mt(look.hair, 0.7), HR2 = tone(HR, 1.3), W = cloth(0xf4f1ea);
  const S = shape(TRUNK, { g }), body = new Kit(), head = new Kit(), parts = []; let armL, armR, after = null; const LEG = {}, leg = fn => { for (const s of [-1, 1]) { const k = new Kit(); fn(k, s); LEG[s] = k; } };
  body.add(cyl(0.082, 0.079, 0.1, 14, 0), SK, 0, 1.01, 0);
  const hips = m => body.add(surf(30, 5, (u, v) => { const f = curve1([[0.4, 0.06], [0.425, 0.16], [0.47, 0.213], [0.56, 0.219], [0.6, 0.2]]), y = lerp(0.4, 0.6, v), a = u * TAU; return [sin(a) * f(y) * g, y, cos(a) * f(y) * g * 0.84]; }, { axis: true, wu: 1.2, wv: 0.2 }), m), base = (m, y = 0.49) => under(body, m, S, y, 0.985);
  const trouser = [[0, -0.43], [0.078, -0.43], [0.09, -0.42], [0.0925, -0.38], [0.086, -0.31], [0.092, -0.2], [0.1, -0.08], [0.107, 0.02], [0.096, 0.075], [0, 0.09]], lr = curve1(trouser.slice(1, -1).map(p => [p[1], p[0]]));
  const DN = look.pants, blue = (k, s) => slides(k, mt(0xf5f5f0, 0.5), mt(0x2f6fb4, 0.5), mt(0x3a7cc2, 0.42));
  if (who === 'office') {
    const M = cloth(look.shirt), ML = tone(M, 1.22), TN = cloth(DN), BR = mt(0x5b3a26, 0.4), gap = y => lerp(0.46, 0.34, sm(0.5, 0.98, y)) + 0.05 * sm(0.62, 0.5, y);
    hips(TN); wrap(body, W, S, 0.53, 1.046, { nu: 30, nv: 9, q: 0.975 }); hoop(body, tone(W, 0.94), S, 1.043, 0.0115, { q: 0.965, n: 26 });
    { const B = shape([[0.52, 0.226], [0.6, 0.23]], { g }); wrap(body, BR, B, 0.548, 0.588, { nu: 30, nv: 1 }); const p = B.on(0, 0.568, 1.03), b = new Kit(), BS = mt(0xd2a550, 0.3, { m: 0.7 }); b.add(tube([[-0.026, -0.019, 0], [0.026, -0.019, 0], [0.026, 0.019, 0], [-0.026, 0.019, 0], [-0.026, -0.019, 0]], 0.0048, 5, { caps: false }), BS); b.add(tube([[-0.026, 0, 0.003], [0.016, 0, 0.004]], 0.0036, 5), BS); join(body, b, ...p); for (const a of [-0.28, 0.28]) body.add(soft(0.014, 0.05, 0.008, 0.003, 1), tone(TN, 0.92), ...B.on(a, 0.568, 1.03), { ry: a }); }
    // 牛津布襯衫沒扣，兩片往外
    const hem = (a, y) => y - 0.022 * (1 - sm(0.5, 0.62, y)) * Math.max(0, cos(a * 2)); const SS = { ...S, on: (a, y, q = 1) => { const p = S.on(a, y, q); p[1] = hem(a, y); return p; } };
    coat(body, M, SS, 0.485, 1.056, gap, { q: 1.055 }); body.add(surf(30, 1, (u, v) => { const e = gap(0.5), a = lerp(e, TAU - e, u), p = SS.on(a, 0.485, lerp(1.055, 0.95, v)); return p; }, { flip: true }), tone(M, 0.5));
    for (const s of [-1, 1]) { const r = (u, v) => { const y = lerp(0.488, 1.02, u); return SS.on(s * (gap(y) + v * 0.13), y, 1.062); }; body.add(surf(12, 2, r, { axis: true, wu: 0.5, wv: 0.04 }), tone(M, 1.06)); body.add(tube(run(14, u => r(u, 0)), 0.0068, 6), tone(M, 1.02)); body.add(tube(run(14, u => r(u, 1)), 0.0022, 4), tone(M, 0.8)); if (s < 0) for (const y of [0.545, 0.64, 0.735, 0.83, 0.92]) { const p = SS.on(s * (gap(y) + 0.065), y, 1.07); button(body, mt(0xf1ece0, 0.45), p, s * (gap(y) + 0.065)); } }
    patchOn(body, tone(M, 1.03), S, 0.86, 0.845, 0.088, 0.09, 1.07); body.add(tube(run(6, u => S.on(0.86 + (u - 0.5) * 0.088 / S.r(0.88), 0.878, 1.074)), 0.0024, 4), tone(M, 0.8)); hoop(body, tone(M, 0.85), { on: (a, y, q) => SS.on(a, y, q) }, 0.498, 0.0032, { q: 1.06, a0: gap(0.5) + 0.02, a1: TAU - gap(0.5) - 0.02, n: 32 });
    shirtCollar(body, tone(M, 1.06), 0.36, { tip: 0.08, r: 0.106 });
    const arm = s => {   // 袖子捲到手肘；左手戴錶
      const k = new Kit(), A = sleeve([[-s * 0.02, 0.002, 0], [s * 0.038, -0.085, 0], [s * 0.071, -0.195, 0.007]], t => lerp(0.0755, 0.082, t) * (1 + 0.02 * sin(t * 30) * sm(0.45, 0.6, t))); k.add(ball(0.076, 14, 9), M, -s * 0.018, 0, 0, { sy: 0.95 }); pipeOn(k, M, A, { nu: 20, nv: 10 }); for (const [a, b, q] of [[0.72, 0.99, 1.06], [0.86, 1, 1.1]]) { pipeOn(k, ML, A, { t0: a, t1: b, q, nu: 20, nv: 2 }); cuffRim(k, ML, A, b, 0.0052, q - 0.01); cuffRim(k, tone(ML, 0.9), A, a, 0.0046, q - 0.012); } k.add(surf(16, 1, (u, v) => A(u * TAU, 0.95, 1.02 * v), { flip: true }), tone(M, 0.35));
      k.add(limb([[s * 0.052, -0.14, 0.004], [s * 0.076, -0.27, 0.014], [s * 0.085, -0.405, 0.035]], t => lerp(0.051, 0.037, t), 12, 8), SK); hand(k, s, SK, [0.085, -0.42, 0.036]);
      if (s > 0) { const w = new Kit(), ST = mt(0x4a3324, 0.5); w.add(lathe([[0.0385, -0.0125], [0.0425, -0.011], [0.0425, 0.011], [0.0385, 0.0125]], 18), ST); w.add(cyl(0.0205, 0.0205, 0.009, 18, 0.002), mt(0xd6d3cc, 0.3, { m: 0.6 }), 0.039, 0, 0.012, { rz: -HP, ry: -0.3 }); w.add(cyl(0.0165, 0.0165, 0.0015, 16, 0), mt(0xf7f5ee, 0.25), 0.0475, 0, 0.0145, { rz: -HP, ry: -0.3 }); for (const [a, l] of [[0.4, 0.011], [2.2, 0.0085]]) w.add(tube([[0.0495, 0, 0.015], [0.0495, cos(a) * l, 0.015 - sin(a) * l]], 0.0011, 4), mt(0x2a2420, 0.5)); join(k, w, s * 0.0815, -0.352, 0.0265, { rz: 0.07, rx: 0.12 }); } return k;
    }; armL = arm(-1); armR = arm(1);
    leg((k, s) => { k.add(lathe(trouser, 18), TN); k.add(tube([[0, -0.37, lr(-0.37) + 0.001], [0, -0.2, lr(-0.2) + 0.001], [0, 0.0, lr(0) + 0.001]], 0.0026, 4, { curve: true }), tone(TN, 1.14)); folds(k, TN, y => lr(y) + 0.001, [[-0.2, 0.55, 0.5 * s], [-0.235, 0.42, -0.4 * s], [-0.33, 0.6, 0.3]]); k.add(lathe([[0.082, -0.436], [0.0985, -0.434], [0.1015, -0.424], [0.101, -0.382], [0.0965, -0.373], [0.086, -0.373]], 20), tone(TN, 1.12)); foot(k, s, SK, true); blue(k, s); });
    visage(head, SK, { r: 0.034, tall: 1.24, lid: 0.36, brow: [0.0175, 0.02, 0.012, 0.022], browAt: 1.32, H: HR, nose: 0.021, ear: 1.08, bag: 0xdba585 }); mouthLine(head, 0x8a4c40, 0.12, 2.02, 0.032, 0.0062);
    // 旁分油頭：從畫面右邊的分線往左梳
    head.add(scalp(0.9, 1.42, 2.12, { th: 1.065, n: 20, deep: 0.026, nu: 88, nv: 10 }), HR); for (const [a, p, e, m] of [[0.5, 0.94, 1.36, HR], [0.46, 0.8, 1.22, HR2], [0.42, 0.64, 1.04, HR], [0.36, 0.47, 0.86, HR2], [0.26, 0.3, 0.7, HR], [0.0, 0.16, 0.56, HR2]]) head.add(tress([[a, p, 1.09], [a - 0.3, p * 0.88, 1.085 + 0.09 * p], [-0.5, p * 0.87 + 0.03, 1.09 + 0.09 * p], [-1.02, lerp(p, e, 0.55), 1.09 + 0.045 * e], [-1.36, e, 1.06]], 0.078, 0.028, { n: 18, seg: 10 }), m);
    for (const [p, e, m] of [[0.95, 1.38, HR2], [0.78, 1.24, HR], [0.6, 1.08, HR2], [0.42, 0.92, HR]]) head.add(tress([[0.42, p, 1.09], [0.74, p * 0.98, 1.125], [1.08, lerp(p, e, 0.6), 1.115], [1.36, e, 1.055]], 0.064, 0.025, { n: 14, seg: 9 }), m);
    for (const s of [-1, 1]) for (const [a, p, m] of [[1.28, 1.62, HR], [1.46, 1.5, HR2]]) head.add(tress([[s * (a - 0.06), 0.95, 1.05], [s * a, 1.3, 1.065], [s * (a - 0.03), p, 1.03]], 0.045, 0.017, { n: 7, seg: 7 }), m);
    // 識別證：掛在脖子上會晃
    const O = S.on(0, 0.835, 1.03), cd = new Kit(), GR = mt(0x8b95a0, 0.6); for (const s of [-1, 1]) body.add(tube([[s * 0.092, 1.055, 0.03], [s * 0.092, 1.02, 0.107], S.on(s * 0.3, 0.955, 1.03), S.on(s * 0.1, 0.875, 1.035), [O[0], O[1], O[2] + 0.004]], 0.0068, 5, { curve: true, steps: 12, flat: 0.4 }), GR);
    cd.add(ball(0.0095, 8, 6), mt(0xc9ced4, 0.3, { m: 0.7 }), 0, 0, 0.007); cd.add(soft(0.012, 0.036, 0.006, 0.002, 1), mt(0xc9ced4, 0.3, { m: 0.7 }), 0, -0.02, 0.009); cd.add(soft(0.08, 0.106, 0.008, 0.0035, 2), mt(0xe9ecee, 0.35), 0, -0.088, 0.01); stitch(cd, mt(0xffffff, 0.4), 'card', 1, 1, (u, v) => [(u - 0.5) * 0.068, -0.135 + v * 0.093, 0.0146], { d: PIC }); parts.push({ name: 'card', on: 'torso', at: O, kit: cd }); after = (f, t, moving, pose, ph) => { const b = f.bits.card; b.rotation.z = sin(t * (moving ? 8.5 : 1.5) + ph) * (moving ? 0.13 : 0.02); b.rotation.x = -Math.max(0, f.body.rotation.x) * 0.95; };
  } else if (who === 'night') {
    const M = cloth(look.shirt), MD = tone(M, 0.86), GY = cloth(DN), GD = tone(GY, 0.85), DK = mt(0x3a3b40, 0.45), H = shape([[0.49, 0.222], [0.525, 0.25], [0.6, 0.256], [0.7, 0.248], [0.8, 0.24], [0.9, 0.229], [0.965, 0.203], [1.02, 0.15], [1.05, 0.11]], { g, wave: (a, y) => 1 + 0.012 * sin(a * 6 + y * 18) * (1 - sm(0.56, 0.72, y)) });
    hips(GY); wrap(body, M, H, 0.515, 1.05, { nu: 38, nv: 13 }); ribs(body, MD, shape([[0.462, 0.228], [0.53, 0.236]], { g }), 0.464, 0.528, 34); under(body, M, shape([[0.46, 0.226], [0.5, 0.226]], { g }), 0.468);
    { const f = (u, v) => { const x = u * 2 - 1, w = lerp(0.148, 0.084, sm(0.12, 1, v)); return H.on(x * w / 0.25, lerp(0.548, 0.712, v), 1.026); }; body.add(surf(14, 7, f, { axis: true, wu: 0.4, wv: 0.2 }), tone(M, 0.95)); body.add(tube([...run(10, t => f(0, 1 - t)), ...run(12, t => f(t, 0)).slice(1), ...run(10, t => f(1, t)).slice(1), ...run(8, t => f(1 - t, 1)).slice(1)], 0.0036, 5), MD); for (const s of [0, 1]) body.add(tube(run(8, t => { const p = f(s ? 1 : 0, lerp(0.16, 0.96, t)); return [p[0] * 1.004, p[1], p[2] + 0.004]; }), 0.0062, 6), MD); }
    // 帽子垂在背後，領口一圈厚厚的
    { const c = a => lerp(0.0, 1, 0.5 - 0.5 * cos(a)), hd = (a, b) => { const k0 = c(a), R = lerp(0.128, 0.17, k0), th = lerp(0.03, 0.056, k0), y = lerp(0.992, 1.036, k0); return [sin(a) * (R + cos(b) * th), y + sin(b) * th * 0.82, cos(a) * (R + cos(b) * th) * 0.96 + 0.006]; }; const gg = new Kit(); gg.add(tube(run(40, t => { const a = t * TAU, k0 = c(a); return [sin(a) * lerp(0.13, 0.172, k0), lerp(0.99, 1.036, k0), cos(a) * lerp(0.13, 0.168, k0) + 0.008]; }), t => lerp(0.029, 0.054, c(t * TAU)), 11, { caps: false }), M); join(body, gg, 0, 0, 0); }
    body.add(surf(20, 10, (u, v) => { const a = lerp(HP * 1.12, 3 * PI / 2 - HP * 0.12, u), k0 = Math.max(0, -cos(a)), y = lerp(1.05, 0.865 + 0.07 * (1 - k0), v), R = lerp(0.205, 0.215, v) + 0.075 * sin(v * PI * 0.8 + 0.2) * k0 ** 0.7 - 0.05 * sm(0.75, 1, v); return [sin(a) * R * 0.98, y - 0.03 * k0 * v, cos(a) * R]; }, { axis: true, wu: 0.6, wv: 0.3 }), M); body.add(tube(run(12, t => { const v = t, k0 = 1, y = lerp(1.05, 0.865, v), R = lerp(0.205, 0.215, v) + 0.075 * sin(v * PI * 0.8 + 0.2) - 0.05 * sm(0.75, 1, v); return [0, y - 0.03 * v, -R - 0.001]; }), 0.003, 4), MD);
    // 耳機掛在脖子上
    body.add(tube(run(20, t => { const a = lerp(0.95, TAU - 0.95, t); return [sin(a) * 0.176, 1.05 + 0.03 * -cos(a), cos(a) * 0.176 + 0.012]; }), 0.0125, 7), DK); for (const s of [-1, 1]) { const e = new Kit(); e.add(cyl(0.056, 0.051, 0.03, 20, 0.008), DK, 0, 0, 0, { sz: 1.12 }); e.add(cyl(0.034, 0.034, 0.0035, 16, 0.001), mt(0x55565c, 0.35, { m: 0.4 }), 0, 0.03, 0, { sz: 1.12 }); e.add(lathe([[0.02, -0.018], [0.051, -0.019], [0.057, -0.009], [0.051, 0.002], [0, 0.002]], 20), mt(0x26262a, 0.8), 0, 0, 0, { sz: 1.12 }); join(body, e, s * 0.112, 0.992, 0.168, { rx: 1.2, rz: -s * 0.42, order: 'ZXY' }); }
    const O = [0, 0.985, 0.158]; { const ds = new Kit(); for (const s of [-1, 1]) { ds.add(limb([[s * 0.045, 0, 0], [s * 0.05, -0.05, 0.046], [s * 0.046, -0.13, 0.062], [s * 0.048, s > 0 ? -0.195 : -0.175, 0.062]], 0.0052, 6, 9), tone(M, 1.2)); ds.add(cyl(0.0062, 0.0062, 0.018, 7, 0.001), mt(0xb9b6bf, 0.35, { m: 0.6 }), s * 0.048, (s > 0 ? -0.195 : -0.175) - 0.012, 0.062); body.add(tube(arc(10, t => [s * 0.045 + cos(t * PI) * 0.0085, 0.985 + sin(t * PI) * 0.0085, 0.162]), 0.0026, 4, { caps: false }), mt(0xb9b6bf, 0.35, { m: 0.6 })); } parts.push({ name: 'cord', on: 'torso', at: O, kit: ds }); after = (f, t, moving, pose, ph) => { const b = f.bits.cord; b.rotation.z = sin(t * (moving ? 8.5 : 1.4) + ph) * (moving ? 0.09 : 0.015); b.rotation.x = -Math.max(0, f.body.rotation.x) * 0.7; }; }
    for (const s of [-1, 1]) body.add(limb([[s * 0.012, 0.47, 0.188], [s * 0.02, 0.43, 0.196], [s * 0.017, 0.395, 0.19]], 0.0045, 6, 5), tone(GY, 1.5));
    armL = longArm(-1, M, SK, { fat: 0.008, cuff: MD }); armR = longArm(1, M, SK, { fat: 0.008, cuff: MD });
    leg((k, s) => { const pts = [[0, -0.4], [0.062, -0.402], [0.086, -0.39], [0.099, -0.35], [0.1, -0.29], [0.096, -0.2], [0.102, -0.08], [0.108, 0.02], [0.096, 0.075], [0, 0.09]], r = curve1(pts.slice(1, -1).map(p => [p[1], p[0]])); k.add(lathe(pts, 18), GY); k.add(surf(60, 2, (u, v) => { const a = u * TAU, R = (0.0605 + 0.003 * sin(v * PI)) * (1 + 0.02 * cos(a * 15)); return [sin(a) * R, lerp(-0.445, -0.396, v), cos(a) * R]; }, { axis: true }), GD); folds(k, GY, y => r(y) + 0.001, [[-0.34, 0.7, 0.2], [-0.3, 0.5, -0.5 * s], [-0.2, 0.5, 0.4 * s], [-0.37, 0.8, -0.1]]); foot(k, s, cloth(0xa9abb0), false); slides(k, mt(0x4a4b50, 0.7), mt(0x3a3b40, 0.7), mt(0x505157, 0.6), { groove: 1, z0: -0.004, z1: 0.092 }); });
    visage(head, SK, { r: 0.0335, tall: 1.2, lid: 0.45, brow: [0.0125, -0.012, 0.028, 0.006], browAt: 1.29, H: HR, nose: 0.02, ear: 1.08, bag: 0xc3a2a6, cheek: 0xe6a79a }); mouthLine(head, 0x7a4a48, 0.085, 2.03, 0.0, 0.0056); frames(head, mt(0x242327, 0.35), 0.0735, 0.0088, { tall: 1.0, y: -0.002 });
    // 睡翹的亂髮
    head.add(scalp(0.95, 1.42, 2.2, { th: 1.07, n: 18, deep: 0.03, nu: 84, nv: 10 }), HR); for (const [a, b, p, q, w, m] of [[-0.72, -0.86, 1.36, 1.16, 0.062, HR], [-0.42, -0.36, 1.33, 1.15, 0.064, HR2], [-0.12, -0.18, 1.24, 1.16, 0.06, HR], [0.16, 0.1, 1.36, 1.15, 0.064, HR2], [0.42, 0.5, 1.26, 1.16, 0.062, HR], [0.74, 0.88, 1.36, 1.16, 0.062, HR2]]) head.add(tress([[a * 0.5, 0.3, 1.09], [a * 0.85, 0.75, 1.17], [b, 1.05, q], [b * 1.05, p, 1.09]], w, 0.026, { n: 13, seg: 9 }), m);
    for (const s of [-1, 1]) for (const [a0, a, p0, p, k1, w, m] of [[0.5, 1.12, 0.5, 1.3, 1.17, 0.056, HR2], [0.8, 1.42, 0.55, 1.12, 1.24, 0.05, HR], [1.2, 1.22, 0.95, 1.74, 1.07, 0.036, HR], [1.2, 1.9, 0.6, 1.22, 1.22, 0.056, HR2], [1.6, 1.95, 0.95, 1.62, 1.16, 0.056, HR], [2.0, 2.4, 0.7, 1.45, 1.21, 0.058, HR2], [2.2, 2.35, 1.1, 2.02, 1.15, 0.056, HR]]) head.add(tress([[s * a0, p0, 1.08], [s * lerp(a0, a, 0.6), lerp(p0, p, 0.5), 1.15], [s * a, p, k1]], w, 0.024, { n: 11, seg: 8 }), m); for (const [a, p, k1, m] of [[2.9, 1.5, 1.24, HR], [-2.9, 2.05, 1.18, HR2], [2.8, 2.1, 1.16, HR]]) head.add(tress([[a, 0.7, 1.08], [a, lerp(0.7, p, 0.6), 1.15], [a, p, k1]], 0.06, 0.024, { n: 11, seg: 8 }), m);
    for (const [x, y, z, m] of [[-0.075, 0.375, 0.05, HR], [0.09, 0.35, 0.0, HR2]]) head.add(limb([[0, 0.24, -0.02], [x * 0.25, 0.32, 0.0], [x, y, z]], t => 0.021 * Math.max(0.04, 1 - t) ** 0.7, 8, 9), m);
  } else if (who === 'family') {
    const M = cloth(look.shirt, 0.95), MD = tone(M, 0.86), PL = cloth(0xefe3c6), JN = cloth(DN), BT = mt(0x6a4228, 0.4), gap = y => 0.135 + 0.6 * sm(0.72, 1.03, y);
    hips(JN); wrap(body, PL, S, 0.51, 1.05, { nu: 30, nv: 9, q: 0.985 }); under(body, PL, S, 0.515, 0.97); shirtCollar(body, PL, 0.2, { tip: 0.074, r: 0.103 }); body.add(surf(3, 6, (u, v) => S.on(lerp(-0.1, 0.1, u), lerp(0.86, 1.0, v), 0.998), { axis: true }), tone(PL, 0.95)); for (const y of [0.955, 0.9]) button(body, mt(0xfaf6ea, 0.4), S.on(0, y, 1.004), 0, 0.0095);
    coat(body, M, S, 0.53, 1.052, gap, { nu: 40, nv: 12, q: 1.065 }); ribs(body, MD, shape([[0.462, 0.2325], [0.54, 0.2465]], { g }), 0.466, 0.536, 34, { gap: 0.14 }); body.add(surf(30, 1, (u, v) => { const a = lerp(0.14, TAU - 0.14, u); return S.on(a, 0.482, lerp(1.0, 0.9, v)); }, { flip: true }), tone(M, 0.45));
    for (let i = 0; i < 26; i++) { const a = lerp(0.42, TAU - 0.42, i / 25), d = Math.min(a, TAU - a); let top = 0.985; while (gap(top) + 0.14 > d) top -= 0.01; body.add(tube(run(7, t => S.on(a, lerp(0.545, top, t), 1.0665)), 0.0026, 4, { flat: 1.6 }), tone(M, 1.12)); }   // 針織的直紋
    // 門襟和領口一圈羅紋
    { const pt = (u, v, q) => { const y = lerp(0.468, 1.048, u); return S.on((gap(y) + (v - 0.35) * 0.115), y, q); }, w = s => (u, v) => { const p = pt(u, v, 1.078 + 0.008 * sin(v * PI)); return [p[0] * s, p[1], p[2]]; }; for (const s of [-1, 1]) { const f = w(s); body.add(surf(22, 3, f, { axis: true, wu: 0.6, wv: 0.04 }), MD); for (const v of [0, 1]) body.add(tube(run(20, u => f(u, v)), 0.0034, 4), tone(M, 0.76)); for (let i = 0; i < 26; i++) { const u = (i + 0.5) / 26; body.add(tube([f(u, 0.12), f(u, 0.5), f(u, 0.88)].map(p => [p[0] * 1.002, p[1], p[2] + 0.0008]), 0.0017, 3), tone(M, 0.7)); } } const bk = shape([[1.0, 0.18], [1.03, 0.142], [1.062, 0.118]], { sz: 0.94, g }); wrap(body, MD, bk, 1.02, 1.06, { nu: 20, nv: 2, a0: 0.75, a1: TAU - 0.75, q: 1.04 }); for (const y of [0.51, 0.585, 0.66, 0.735]) button(body, BT, S.on(-(gap(y) + 0.015), y, 1.092), -0.14, 0.0135); }
    for (const s of [-1, 1]) { patchOn(body, tone(M, 0.97), S, s * 0.66, 0.615, 0.1, 0.092, 1.08, { line: tone(M, 0.72) }); patchOn(body, MD, S, s * 0.66, 0.655, 0.104, 0.024, 1.09, { line: tone(M, 0.72) }); } badge(body, { ...M, r: 0.45 }, 'star', S, 0.76, 0.845, 0.074, 0.074, { q: 1.082, nu: 4, nv: 3 });
    armL = longArm(-1, M, SK, { cuff: MD }); armR = longArm(1, M, SK, { cuff: MD });
    const bk = mt(0x7a4a2c, 0.34); leg((k, s) => { k.add(lathe(trouser, 18), JN); k.add(tube([[s * lr(-0.4), -0.4, 0], [s * lr(-0.2), -0.2, 0], [s * lr(0), 0, 0]], 0.0028, 4, { curve: true }), tone(JN, 1.4)); for (const y of [-0.424, -0.402]) k.add(tube(arc(20, t => [sin(t * PI) * (lr(y) + 0.0012), y, cos(t * PI) * (lr(y) + 0.0012)]), y < -0.41 ? 0.0058 : 0.0018, 5, { caps: false }), tone(JN, y < -0.41 ? 0.9 : 1.5)); { const b = k.p.length / 3; folds(k, JN, y => lr(y) + 0.001, [[-0.2, 0.55, 0.4 * s], [-0.24, 0.42, -0.3 * s], [-0.35, 0.6, 0.2], [-0.375, 0.7, -0.2]]); }
      foot(k, s, cloth(0x3c4458), null); const y = 0, e = new Kit(); e.add(slab(rrect(0.134, 0.256, 0.063, 6), 0.022, 0.006), mt(0x4a3020, 0.6), 0, y + 0.013, 0.03, { rx: -HP }); e.add(surf(20, 8, (u, v) => { const a = lerp(-HP, HP, u), r = Math.sqrt(1 - (1 - v) ** 2.8); return [sin(a) * 0.0655 * r, y + 0.022 + Math.max(0, cos(a)) ** 0.8 * 0.081 * Math.max(0.02, r) * (1 - 0.2 * (1 - v)), lerp(0.156, 0.012, v) - 0.02 * Math.abs(sin(a)) * v]; }), bk); e.add(tube(run(14, u => { const a = lerp(-HP, HP, u); return [sin(a) * 0.066, y + 0.022 + Math.max(0, cos(a)) ** 0.8 * 0.082, 0.012 - 0.02 * Math.abs(sin(a))]; }), 0.0052, 5), tone(bk, 0.8)); e.add(tube(run(12, u => { const a = lerp(-1.25, 1.25, u); return [sin(a) * 0.066, y + 0.026 + Math.max(0, cos(a)) ** 0.8 * 0.082, 0.05 - 0.016 * Math.abs(sin(a))]; }), 0.0088, 6, { flat: 0.5 }), tone(bk, 0.86)); join(k, e, 0, -0.5, 0); });
    visage(head, SK, { r: 0.0355, tall: 1.26, brow: [0.0155, 0.012, 0.022, 0.03], browAt: 1.33, H: HR, nose: 0.021, ear: 1.05, liner: 0x2a1a14 }); mouthLine(head, 0x8a4438, 0.17, 2.0, 0.05, 0.0062);
    // 棕色旁分短髮，瀏海往左撥
    head.add(scalp(0.92, 1.42, 2.1, { th: 1.065, n: 20, deep: 0.026, nu: 88, nv: 10 }), HR); for (const [a, p, b, e, m] of [[0.52, 0.86, -0.2, 1.17, HR], [0.46, 0.76, -0.52, 1.24, HR2], [0.4, 0.62, -0.86, 1.26, HR], [0.34, 0.48, -1.12, 1.18, HR2], [0.28, 0.34, -1.32, 1.02, HR], [0.2, 0.2, -1.5, 0.84, HR2]]) head.add(tress([[a, p, 1.075], [lerp(a, b, 0.35), p * 0.9, 1.08 + 0.08 * p], [lerp(a, b, 0.72), lerp(p, e, 0.5), 1.085 + 0.065 * e], [b, e, 1.08]], 0.07, 0.028, { n: 16, seg: 10 }), m);
    for (const [p, a, e, m] of [[0.86, 0.96, 1.26, HR2], [0.7, 1.22, 1.24, HR], [0.5, 1.42, 1.08, HR2], [0.34, 1.62, 0.9, HR]]) head.add(tress([[0.5, p, 1.08], [lerp(0.5, a, 0.5), p * 0.98, 1.145], [a, e, 1.07]], 0.062, 0.025, { n: 11, seg: 9 }), m); head.add(tress([[-0.5, 0.42, 1.12], [-0.85, 0.55, 1.2], [-1.12, 0.62, 1.3]], 0.04, 0.02, { n: 9, seg: 8 }), HR2);
    for (const s of [-1, 1]) for (const [a, p, m] of [[1.26, 1.64, HR], [1.46, 1.5, HR2]]) head.add(tress([[s * (a - 0.06), 0.95, 1.05], [s * a, 1.3, 1.07], [s * (a - 0.04), p, 1.03]], 0.046, 0.018, { n: 7, seg: 7 }), m);
  } else {
    const M = cloth(look.shirt, 0.75), MD = tone(M, 0.84), JN = cloth(DN), MT = mt(0xc9ccd0, 0.3, { m: 0.75 }), WS = cloth(0xf7f3ea, 0.8), gap = y => lerp(0.4, 0.3, sm(0.5, 0.95, y));
    hips(JN); wrap(body, W, S, 0.475, 1.046, { nu: 30, nv: 9, q: 0.985 }); under(body, W, S, 0.482, 0.97); hoop(body, tone(W, 0.94), S, 1.043, 0.0115, { q: 0.965, n: 26 });
    coat(body, M, S, 0.525, 1.056, gap, { q: 1.07 }); ribs(body, MD, shape([[0.468, 0.232], [0.535, 0.2475]], { g }), 0.47, 0.532, 34, { gap: 0.41 }); body.add(surf(30, 1, (u, v) => { const a = lerp(0.41, TAU - 0.41, u); return S.on(a, 0.484, lerp(1.02, 0.92, v)); }, { flip: true }), tone(M, 0.45));
    for (const s of [-1, 1]) {   // 拉鍊：一條滾邊，上面一格一格的金屬齒
      const l = along(S, gap, s, 0.472, 1.03, 1.078, 24); body.add(tube(l, 0.0078, 6), tone(M, 0.7)); for (let i = 0; i < 40; i++) { const y = lerp(0.478, 1.02, i / 39), p = S.on(s * (gap(y) - 0.022), y, 1.079); body.add(soft(0.0085, 0.0056, 0.0048, 0.0012, 1), MT, ...p, { ry: s * gap(y) }); }
      body.add(tube(run(8, t => S.on(s * lerp(0.62, 0.86, t), lerp(0.7, 0.585, t), 1.078)), 0.0048, 5), MD); body.add(tube(run(8, t => S.on(s * lerp(0.6, 0.84, t), lerp(0.7, 0.585, t), 1.077)), 0.0026, 4), WS);
    }
    { const p = S.on(gap(0.5) - 0.02, 0.476, 1.085); body.add(soft(0.012, 0.036, 0.006, 0.002, 1), MT, p[0], p[1] - 0.014, p[2], { ry: gap(0.5) }); } patchOn(body, WS, S, 0.72, 0.9, 0.04, 0.011, 1.082, { line: WS, th: 0.0012 });
    // 立領，前面敞開
    { const C = shape([[1.0, 0.176], [1.035, 0.142], [1.085, 0.136]], { sz: 0.95 }), e = y => lerp(0.4, 0.62, sm(1.0, 1.085, y)); coat(body, M, C, 1.0, 1.085, e, { nu: 26, nv: 4 }); coat(body, tone(M, 0.72), C, 1.02, 1.085, e, { nu: 26, nv: 2, q: 0.94, flip: true }); body.add(tube(run(24, t => { const a = lerp(e(1.085), TAU - e(1.085), t); return C.on(a, 1.085, 0.985); }), 0.0066, 6), MD); for (const s of [-1, 1]) body.add(tube(run(5, t => C.on(s * e(lerp(1.0, 1.085, t)), lerp(1.0, 1.085, t), 1.0)), 0.0052, 5), tone(M, 0.7)); }
    armL = longArm(-1, M, SK, { fat: 0.005, cuff: MD, stripe: WS }); armR = longArm(1, M, SK, { fat: 0.005, cuff: MD, stripe: WS });
    leg((k, s) => { k.add(lathe([[0, -0.215], [0.1, -0.215], [0.112, -0.205], [0.1125, -0.1], [0.11, 0.02], [0.096, 0.075], [0, 0.09]], 20), JN); k.add(lathe([[0.1, -0.222], [0.1155, -0.22], [0.1185, -0.21], [0.118, -0.178], [0.1135, -0.17], [0.104, -0.17]], 22), tone(JN, 1.28)); k.add(tube(arc(22, t => [sin(t * PI) * 0.119, -0.186, cos(t * PI) * 0.119]), 0.0016, 4, { caps: false }), mt(0xe0c48a, 0.7)); k.add(tube([[s * 0.113, -0.165, 0], [s * 0.112, -0.08, 0], [s * 0.111, 0, 0]], 0.0028, 4), tone(JN, 1.35)); folds(k, JN, y => 0.1135, [[-0.05, 0.5, 0.4 * s], [-0.14, 0.4, -0.3 * s]]);
      foot(k, s, SK, false); const SO = cloth(0xf4f1ea), y = -0.5; k.add(lathe([[0.046, -0.452], [0.0515, -0.44], [0.0555, -0.37], [0.0575, -0.335], [0.05, -0.333]], 16), SO); for (const [q, c] of [[-0.345, 0xe7b93f], [-0.364, 0x4a86b8], [-0.383, 0xe7b93f]]) k.add(tube(arc(16, t => { const r = lerp(0.0545, 0.0572, (q + 0.39) / 0.05); return [sin(t * PI) * r, q, cos(t * PI) * r]; }), 0.0068, 5, { caps: false, flat: 0.45 }), cloth(c)); k.add(soft(0.104, 0.068, 0.19, 0.032, 3, 0.006), SO, 0, y + 0.056, 0.02); k.add(soft(0.098, 0.056, 0.074, 0.027, 3, 0.004), SO, 0, y + 0.05, 0.098); blue(k, s); });
    visage(head, SK, { r: 0.036, tall: 1.24, brow: [0.0135, 0.008, 0.02, 0.026], browAt: 1.33, H: HR, nose: 0.0205, ear: 1.08 }); mouthLine(head, 0x8a4438, 0.15, 2.0, 0.045, 0.006); frames(head, mt(0xb9b4a8, 0.25, { m: 0.8 }), 0.0765, 0.0045, { tall: 0.98 });
    // 蓬蓬的學生頭：瀏海一撮一撮尖尖的，頭頂兩片小葉子一樣翹起來
    head.add(scalp(0.98, 1.42, 2.15, { th: 1.075, n: 20, deep: 0.03, nu: 84, nv: 10 }), HR); for (const [a, b, p, m] of [[-0.78, -0.92, 1.3, HR], [-0.52, -0.6, 1.36, HR2], [-0.26, -0.32, 1.28, HR], [0.0, -0.05, 1.37, HR2], [0.26, 0.22, 1.28, HR], [0.52, 0.52, 1.37, HR2], [0.78, 0.86, 1.3, HR]]) head.add(tress([[a * 0.5, 0.25, 1.09], [a * 0.9, 0.7, 1.165], [lerp(a, b, 0.6), 1.04, 1.16], [b, p, 1.085]], 0.061, 0.027, { n: 14, seg: 9 }), m);
    for (const s of [-1, 1]) for (const [a0, a, p0, p, k1, w, m] of [[0.6, 1.14, 0.4, 1.32, 1.12, 0.056, HR2], [0.8, 1.44, 0.5, 1.14, 1.2, 0.05, HR], [1.2, 1.24, 0.95, 1.62, 1.06, 0.036, HR], [1.2, 1.9, 0.5, 1.36, 1.15, 0.058, HR2], [1.7, 2.3, 0.6, 1.62, 1.13, 0.06, HR], [2.2, 2.75, 0.6, 1.9, 1.1, 0.06, HR2]]) head.add(tress([[s * a0, p0, 1.085], [s * lerp(a0, a, 0.6), lerp(p0, p, 0.5), 1.15], [s * a, p, k1]], w, 0.025, { n: 11, seg: 8 }), m); head.add(tress([[3.14, 0.4, 1.09], [3.14, 1.2, 1.14], [3.14, 1.98, 1.1]], 0.064, 0.025, { n: 11, seg: 8 }), HR);
    for (const [x, y, z, m] of [[-0.085, 0.325, 0.045, HR], [0.08, 0.335, 0.03, HR2]]) head.add(limb([[0, 0.25, -0.01], [x * 0.35, 0.315, 0.01], [x, y, z]], t => 0.022 * Math.max(0.05, sin(PI * (0.3 + 0.68 * t))) ** 0.8, 8, 9, { flat: 1.4 }), m);
  }
  const kits = { body, head, armL, armR, legL: LEG[-1], legR: LEG[1] }; finish(kits, ax, hs);
  return { kits, ax, hs, map: castMap(), parts, after };
};
