// 後來加的擺設：屏風、縫紉機、地球儀、盆景、大圓桌、水缸……，以及屋外的木窗板和腳踏車。
// 正面都朝 +Z，原點在地面中央（掛牆的原點在背面中央）。
import { Kit, P, mt, tone, soft, lathe, cyl, ball, tube, slab, rrect, leaf, blossom, seeded, WOOD, CLOTH, SPECK, WEAVE, TILE, BRICK } from './kit.js';
import { cabinet, cup, teapot, panel, knob, drawer, bucket } from './models.js';
import { potKit, drape, bloomPot, fern, snakePlant } from './build.js';

const PI = Math.PI, HP = PI / 2;
const ring = (r, y, z = 0, n = 25) => Array.from({ length: n }, (_, i) => [Math.cos(i / (n - 1) * PI * 2) * r, y + Math.sin(i / (n - 1) * PI * 2) * r, z]);
const jar = (k, x, y, z, s, mat, lid = P.wood) => { k.add(lathe([[0, 0], [0.055, 0], [0.085, 0.05], [0.09, 0.11], [0.06, 0.165], [0.05, 0.175], [0.05, 0.19], [0, 0.19]], 16), mat, x, y, z, { s }); if (lid) k.add(lathe([[0.056, 0], [0.056, 0.014], [0.014, 0.022], [0.016, 0.04], [0, 0.044]], 12), lid, x, y + 0.188 * s, z, { s }); };

export function globe() {   // 地球儀（放在小几或櫃子上）
  const k = new Kit(), r = 0.13, y = 0.22, sea = mt(0x4f86a8, 0.35), land = mt(0x9db36a, 0.7);
  k.add(lathe([[0, 0], [0.085, 0], [0.09, 0.012], [0.03, 0.03], [0.014, 0.05], [0.014, 0.085], [0, 0.085]], 16), P.darkWood);
  k.add(ball(r, 18, 12), sea, 0, y, 0, { rz: 0.4 });
  for (const [a, b, w, h] of [[0.2, 0.3, 0.075, 0.06], [0.9, -0.15, 0.055, 0.085], [2.1, 0.45, 0.085, 0.05], [2.8, 0.1, 0.06, 0.07], [3.9, 0.35, 0.09, 0.06], [4.4, -0.35, 0.05, 0.045], [5.4, 0.2, 0.05, 0.06]]) k.add(ball(1, 9, 5, 0, 0.5, 1), land, Math.sin(a) * Math.cos(b) * (r - 0.012), y + Math.sin(b) * (r - 0.012), Math.cos(a) * Math.cos(b) * (r - 0.012), { ry: a, rx: HP - b, sx: w, sz: h, sy: 0.016 });
  k.add(tube(Array.from({ length: 15 }, (_, i) => { const a = -HP - 0.15 + i / 14 * (PI + 0.3); return [Math.cos(a) * (r + 0.016), y + Math.sin(a) * (r + 0.016), 0]; }), 0.006, 6), P.brass);
  return k;
}
export function foldScreen(rects, w = 2.2, h = 1.75) {   // 屏風：四片，折成鋸齒形，中間是一幅連著的畫
  const k = new Kit(), n = rects.length, pw = w / n, m = P.darkWood;
  rects.forEach((q, i) => {
    const t = (i % 2 ? 1 : -1) * 0.34, x = -w / 2 + pw * (i + 0.5), p = new Kit();
    for (const s of [-1, 1]) p.on(0.04, h, 0.03, m, s * (pw / 2 - 0.014), 0, 0, { grain: 1 });
    for (const [y, hh] of [[0.1, 0.045], [0.46, 0.035], [h - 0.06, 0.05]]) p.on(pw - 0.05, hh, 0.028, m, 0, y, 0);
    p.on(pw - 0.05, 0.32, 0.012, tone(m, 1.15), 0, 0.14, 0);
    p.box(pw - 0.05, h - 0.55, 0.008, mt(0xe9dcbc, 0.9), 0, 0.495 + (h - 0.55) / 2, 0);
    for (const f of [0, 1]) p.pic(pw - 0.06, h - 0.57, q, 0, 0.495 + (h - 0.55) / 2, f ? -0.0045 : 0.0045, f ? PI : 0);
    k.put(p, x, 0, 0, t);
  });
  return k;
}
export function sewingMachine() {   // 腳踏縫紉機：鑄鐵腳、木桌面、黑色車頭描金線
  const k = new Kit(), iron = P.iron, body = mt(0x1c1d20, 0.2);
  k.on(1.1, 0.035, 0.46, P.wood, 0, 0.72, 0, { r: 0.012 }); for (const s of [-1, 1]) { k.on(0.17, 0.1, 0.4, tone(P.wood, 0.92), s * 0.42, 0.62, 0, { r: 0.008 }); k.box(0.12, 0.06, 0.01, P.wood, s * 0.42, 0.67, 0.205); k.add(ball(0.012, 8, 6), P.brass, s * 0.42, 0.67, 0.216); }
  for (const s of [-1, 1]) {
    for (const z of [-0.17, 0.17]) { k.add(tube([[s * 0.36, 0, z * 1.15], [s * 0.36, 0.18, z * 0.7], [s * 0.36, 0.42, z * 0.55], [s * 0.36, 0.62, z * 1.05]], 0.013, 6, { curve: true }), iron); k.add(ball(0.02, 8, 5), iron, s * 0.36, 0.015, z * 1.15); }
    for (const [y, r] of [[0.2, 0.07], [0.42, 0.055]]) k.add(tube(ring(r, 0).map(([x, yy]) => [s * 0.36, y + yy, x]), 0.008, 5, { caps: false }), iron);
  }
  k.add(tube([[-0.36, 0.13, -0.05], [0.36, 0.13, -0.05]], 0.012, 6), iron); k.box(0.36, 0.016, 0.24, iron, 0, 0.12, 0.05, { rx: 0.16 });
  k.add(tube(ring(0.15, 0).map(([x, y]) => [0.3, 0.32 + y, x]), 0.012, 6, { caps: false }), iron); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; k.add(tube([[0.3, 0.32, 0], [0.3, 0.32 + Math.sin(a) * 0.15, Math.cos(a) * 0.15]], 0.006, 4), iron); }
  k.on(0.4, 0.035, 0.18, body, 0, 0.755, 0, { r: 0.01 }); k.add(soft(0.09, 0.2, 0.1, 0.035, 3), body, 0.14, 0.885, 0); k.add(soft(0.34, 0.075, 0.075, 0.03, 3), body, 0.0, 0.985, 0); k.add(soft(0.075, 0.13, 0.075, 0.028, 3), body, -0.145, 0.93, 0);
  k.add(tube([[-0.145, 0.87, 0], [-0.145, 0.79, 0]], 0.005, 5), P.metal); k.add(cyl(0.062, 0.062, 0.022, 18), P.metal, 0.19, 0.985, 0, { rz: -HP }); k.add(tube([[0.05, 1.02, 0], [0.05, 1.06, 0]], 0.004, 5), P.metal); k.add(cyl(0.018, 0.018, 0.035, 10), mt(0xc8322a, 0.8), 0.05, 1.025, 0);
  for (const y of [0.96, 1.008]) k.box(0.24, 0.004, 0.002, P.gold, 0.0, y, 0.0385); k.box(0.3, 0.004, 0.002, P.gold, 0, 0.775, 0.0905);
  k.add(soft(0.26, 0.012, 0.3, 0.005, 2), mt(0xd9694f, 0.95, { d: CLOTH }), -0.2, 0.764, 0.09, { ry: 0.2 });
  return k;
}
export function catCushion() {   // 貓咪的花布坐墊
  const k = new Kit(), m = mt(0xd9b98a, 0.95, { d: CLOTH }); k.add(soft(0.72, 0.13, 0.56, 0.06, 3, 0.02, 4), m, 0, 0.065, 0);
  const r = seeded(9); for (let i = 0; i < 16; i++) { const x = (r() - 0.5) * 0.54, z = (r() - 0.5) * 0.4, fx = 1 - (x / 0.36) ** 2, fz = 1 - (z / 0.28) ** 2; k.add(blossom(0.036), mt([0xc4574a, 0x6f8f6a, 0xe9dcc0, 0xb8743a][i % 4], 0.95, { d: CLOTH }), x, 0.131 + 0.02 * fx * fz, z, { sy: 0.18, ry: i }); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(ball(0.022, 8, 6), mt(0xb8743a, 0.95, { d: CLOTH }), x * 0.345, 0.065, z * 0.265);
  return k;
}
export function bonsai(s = 1) {   // 松樹盆景
  const k = new Kit(), bark = P.trunk; k.add(slab(rrect(0.36, 0.24, 0.05, 4), 0.09, 0.012, true), mt(0x3f5a78, 0.25), 0, 0.055 * s, 0, { rx: -HP, s }); k.add(slab(rrect(0.31, 0.19, 0.04, 4), 0.02, 0.004, true), P.soil, 0, 0.096 * s, 0, { rx: -HP, s });
  k.add(tube([[-0.02, 0.09, 0], [0.05, 0.17, 0.01], [-0.03, 0.27, 0.0], [0.06, 0.37, -0.01], [0.02, 0.46, 0]], t => 0.026 - t * 0.014, 7, { curve: true, steps: 10 }), bark, 0, 0, 0, { s });
  for (const [x, y, z, r] of [[0.02, 0.48, 0, 0.12], [-0.15, 0.31, 0.03, 0.11], [0.17, 0.38, -0.02, 0.1], [0.12, 0.22, 0.05, 0.08], [-0.06, 0.41, -0.07, 0.09]]) { k.add(tube([[0.01, y - 0.08, 0], [x, y - 0.01, z]], 0.008, 5), bark, 0, 0, 0, { s }); const g = ball(r, 10, 6); for (let i = 0; i < g.p.length; i += 3) { const q = 1 + 0.12 * Math.sin(g.p[i] * 90) * Math.sin(g.p[i + 2] * 80 + x * 9); g.p[i] *= q; g.p[i + 2] *= q; } g.leafy = 1; k.add(g, mt(0x3c6b3a, 0.95, { d: SPECK }), x * s, y * s, z * s, { s, sx: s, sz: s, sy: 0.42 * s, grad: [0x7ba455, -r * 0.4, r] }); }
  return k;
}
export function flowerStand(h = 0.8) { const k = new Kit(), m = P.darkWood; k.on(0.36, 0.03, 0.36, m, 0, h - 0.03, 0, { r: 0.01 }); k.on(0.3, 0.05, 0.3, m, 0, h - 0.08, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(tube([[x * 0.13, h - 0.05, z * 0.13], [x * 0.125, h * 0.5, z * 0.125], [x * 0.16, 0, z * 0.16]], 0.016, 6, { curve: true }), m); k.on(0.26, 0.016, 0.26, m, 0, h * 0.28, 0); return k; }
export function roundTable() {   // 請客的大圓桌：黃桌布、玻璃轉盤、幾道菜
  const k = new Kit(), red = mt(0xf9d777, 0.9, { d: CLOTH }), h = 0.76, dish = (x, z, r, f, c) => { k.add(lathe([[0, 0], [r * 0.6, 0], [r * 0.95, 0.018], [r, 0.022], [r * 0.9, 0.022], [0, 0.01]], 18), P.white, x, h + 0.045, z); k.add(ball(r * 0.72, 12, 4, 0, 0.5, 0.045), mt(c, 0.6, { d: SPECK }), x, h + 0.06, z); f && f(x, h + 0.085, z); };
  k.add(lathe([[0.68, -0.18], [0.7, -0.09], [0.68, -0.012], [0.67, 0], [0, 0.002]], 32), red, 0, h, 0); const w = lathe([[0.72, -0.24], [0.69, -0.1], [0.68, -0.012]], 40); for (let i = 0; i < w.p.length; i += 3) { const a = Math.atan2(w.p[i], w.p[i + 2]), d = 1 + 0.02 * Math.sin(a * 14) * Math.max(0, -w.p[i + 1] * 5); w.p[i] *= d; w.p[i + 2] *= d; } k.add(w, tone(red, 0.92), 0, h, 0);
  k.add(lathe([[0, 0], [0.26, 0], [0.27, 0.03], [0.07, 0.08], [0.05, 0.16], [0.06, h - 0.1], [0.2, h - 0.03], [0, h - 0.02]], 18), P.wood);
  k.add(lathe([[0.4, 0.018], [0.405, 0.026], [0.4, 0.034], [0, 0.035]], 32), mt(0xbcd3cf, 0.05, { m: 0.2 }), 0, h, 0);
  dish(0, 0.0, 0.13, (x, y, z) => { k.add(soft(0.17, 0.05, 0.07, 0.024, 3), mt(0xc07a3a, 0.4), x, y, z, { ry: 0.6 }); k.add(leaf(0.07, 0.03, 0.3, { seg: 2 }), P.leafLight, x + 0.06, y + 0.01, z + 0.05, { ry: 1 }); }, 0x8a4a24); dish(0.23, 0.12, 0.1, null, 0x5f9a45); dish(-0.2, 0.17, 0.1, null, 0xe0a04a); dish(-0.08, -0.24, 0.1, null, 0xc4452e); dish(0.2, -0.17, 0.085, null, 0xe9dcc0);
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.3, x = Math.sin(a) * 0.54, z = Math.cos(a) * 0.54; k.add(lathe([[0, 0], [0.028, 0], [0.055, 0.04], [0.05, 0.04], [0, 0.012]], 12), P.white, x, h + 0.003, z); k.box(0.005, 0.005, 0.2, P.redWood, x * 0.93 + Math.cos(a) * 0.09, h + 0.008, z * 0.93 - Math.sin(a) * 0.09, { ry: a, r: 0.001 }); }
  return k;
}
export function waterVat() {   // 大水缸：褐釉、木蓋、瓢
  const k = new Kit(), m = mt(0x7a4a2a, 0.28, { d: SPECK }); k.add(lathe([[0, 0], [0.2, 0], [0.24, 0.06], [0.33, 0.32], [0.34, 0.5], [0.29, 0.62], [0.3, 0.66], [0.27, 0.67], [0, 0.64]], 24), m); for (const y of [0.3, 0.52]) k.add(tube(Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * PI * 2) * 0.338, y, Math.sin(i / 24 * PI * 2) * 0.338]), 0.012, 5, { caps: false }), tone(m, 0.75));
  k.add(cyl(0.3, 0.3, 0.03, 22), P.lightWood, 0, 0.668, 0); k.box(0.36, 0.03, 0.05, P.wood, 0, 0.71, 0); k.add(lathe([[0, 0], [0.06, 0.012], [0.085, 0.06], [0.08, 0.06], [0, 0.02]], 14), P.straw, 0.08, 0.7, 0.13); k.add(tube([[0.1, 0.75, 0.14], [0.28, 0.79, 0.2]], 0.01, 6), P.lightWood); return k;
}
export function coatStand() { const k = new Kit(), m = P.wood; k.add(lathe([[0.022, 0], [0.024, 0.9], [0.018, 1.62], [0.03, 1.66], [0.02, 1.7], [0, 1.72]], 10), m); for (let i = 0; i < 4; i++) { const a = i * HP + 0.4; k.add(tube([[0, 0.24, 0], [Math.sin(a) * 0.14, 0.2, Math.cos(a) * 0.14], [Math.sin(a) * 0.26, 0.012, Math.cos(a) * 0.26]], 0.015, 6, { curve: true }), m); k.add(tube([[0, 1.5, 0], [Math.sin(a) * 0.1, 1.52, Math.cos(a) * 0.1], [Math.sin(a) * 0.16, 1.62, Math.cos(a) * 0.16]], 0.011, 6, { curve: true }), m); k.add(ball(0.016, 8, 6), m, Math.sin(a) * 0.16, 1.63, Math.cos(a) * 0.16); } k.add(soft(0.36, 0.72, 0.12, 0.05, 3), mt(0x6f7d62, 0.95, { d: CLOTH }), 0.1, 1.14, 0.1, { ry: 0.5 }); k.add(lathe([[0.15, 0], [0.155, 0.006], [0.085, 0.016], [0.08, 0.08], [0, 0.095]], 18), P.straw, -0.1, 1.6, -0.09, { rx: -0.5, ry: 0.8 }); return k; }
export function suitcases() {   // 疊起來的老皮箱
  const k = new Kit(); [[0.74, 0.2, 0.46, 0x7a4a2a, 0], [0.64, 0.17, 0.4, 0x3f5f5a, 0.1], [0.46, 0.14, 0.32, 0xa8743a, -0.12]].reduce((y, [w, h, d, c, t]) => { const p = new Kit(), m = mt(c, 0.5, { d: SPECK }); p.add(soft(w, h, d, 0.03, 3), m, 0, h / 2, 0); for (const s of [-1, 1]) { p.on(0.035, h + 0.006, d + 0.008, tone(m, 0.62), s * w * 0.3, -0.003, 0, { r: 0.006 }); p.box(0.03, 0.035, 0.012, P.brass, s * w * 0.3, h * 0.55, d / 2 + 0.008); } p.add(tube([[-0.06, h * 0.5, d / 2], [-0.05, h * 0.5, d / 2 + 0.035], [0.05, h * 0.5, d / 2 + 0.035], [0.06, h * 0.5, d / 2]], 0.009, 6, { curve: true }), tone(m, 0.55)); k.put(p, 0, y, 0, t); return y + h; }, 0); return k;
}
export function teaShelf(w = 2.4, h = 0.72, d = 0.4) {   // 和室的矮櫃：開放格子裡是茶罐和茶壺
  const k = new Kit(), m = P.wood, y1 = 0.3; k.on(w, 0.035, d, m, 0, h - 0.035, 0, { r: 0.01 }); k.on(w - 0.04, 0.03, d - 0.02, m, 0, 0.06, 0); k.on(w - 0.04, 0.024, d - 0.02, m, 0, y1, 0); k.on(w - 0.06, h - 0.1, 0.012, tone(m, 0.55), 0, 0.07, -d / 2 + 0.02);
  for (let i = 0; i <= 3; i++) k.on(0.034, h - 0.04, d - 0.02, m, -w / 2 + 0.03 + (w - 0.06) * i / 3, 0, 0, { grain: 1 }); const cw = (w - 0.06) / 3; for (let i = 0; i < 3; i++) { const x = -w / 2 + 0.03 + cw * (i + 0.5); k.on(cw - 0.05, y1 - 0.1, 0.016, tone(m, 1.08), x, 0.095, d / 2 - 0.02); k.add(ball(0.013, 8, 6), P.brass, x, 0.2, d / 2); }
  const X = i => -w / 2 + 0.03 + cw * (i + 0.5), y = y1 + 0.024; jar(k, X(0) - 0.2, y, 0.02, 1, P.celadon); jar(k, X(0) + 0.05, y, 0.0, 0.85, P.purpleClay); jar(k, X(0) + 0.25, y, 0.04, 0.7, mt(0xe9dcc0, 0.3)); teapot(k, X(1) - 0.16, y, 0.03, 0.95, P.purpleClay); teapot(k, X(1) + 0.16, y, 0.0, 0.85, mt(0x4d6a62, 0.3)); for (let i = 0; i < 4; i++) cup(k, X(2) - 0.22 + i * 0.14, y, 0.05 - (i % 2) * 0.08, i % 2 ? P.celadon : P.ivory);
  jar(k, -w / 2 + 0.3, h, 0, 1.55, mt(0x6f6a4c, 0.35)); jar(k, -w / 2 + 0.62, h, 0.02, 1.05, mt(0xb58a5a, 0.5)); jar(k, w / 2 - 0.35, h, 0, 1.3, P.blueGlaze, null); return k;
}
export const tokoBoard = (w = 2.2, d = 0.62) => { const k = new Kit(); k.on(d, 0.085, w, P.darkWood, 0, 0, 0, { r: 0.012, grain: 2 }); k.on(d - 0.05, 0.012, w - 0.05, P.honey, 0, 0.085, 0, { r: 0.004, grain: 2 }); return k; };
export function bathShelf() {   // 浴室矮櫃：毛巾、瓶瓶罐罐
  const k = cabinet(0.95, 0.78, 0.38, { mat: P.wood, cols: 2, drawers: false }), y = 0.78, bottle = (x, z, h, c) => { k.add(lathe([[0, 0], [0.026, 0], [0.028, h * 0.66], [0.012, h * 0.8], [0.012, h * 0.9], [0, h * 0.9]], 12), mt(c, 0.25), x, y, z); k.add(cyl(0.014, 0.014, h * 0.14, 10), P.white, x, y + h * 0.88, z); };
  for (let i = 0; i < 3; i++) k.add(soft(0.26, 0.06, 0.2, 0.026, 3), mt([0xf0ead8, 0x8fbfa4, 0xe9b8a2][i], 0.95, { d: CLOTH }), -0.26, y + 0.032 + i * 0.058, 0, { ry: i * 0.06 }); bottle(0.02, -0.05, 0.17, 0xe9dcc0); bottle(0.1, 0.02, 0.14, 0x7a4a2a); bottle(0.18, -0.06, 0.2, 0x6fa08c); k.add(soft(0.1, 0.035, 0.065, 0.015, 3), mt(0xf2d9b8, 0.4), 0.32, y + 0.03, 0.05); k.add(lathe([[0, 0], [0.06, 0], [0.075, 0.014], [0, 0.01]], 14), P.white, 0.32, y, 0.05); return k;
}
export function shutters(w = 1.9, h = 1.15) {   // 屋外關著的木窗板（屋裡那一面是電視牆，沒有窗）。背面 z=0
  const k = new Kit(), m = mt(0xf4f6f6, 0.35), g = mt(0xdfe5e6, 0.5); for (const s of [-1, 1]) k.box(0.09, h + 0.18, 0.07, m, s * (w / 2 + 0.045), 0, 0.035, { grain: 1 }); k.box(w + 0.18, 0.09, 0.07, m, 0, h / 2 + 0.045, 0.035); k.box(w + 0.32, 0.06, 0.13, mt(0xcabfa6, 0.9, { d: SPECK }), 0, -h / 2 - 0.06, 0.06);
  const n = 4, cw = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + cw * (i + 0.5); for (const s of [-1, 1]) k.box(0.05, h - 0.01, 0.035, g, x + s * (cw / 2 - 0.028), 0, 0.03, { grain: 1 }); for (const y of [-h / 2 + 0.035, 0, h / 2 - 0.035]) k.box(cw - 0.06, 0.06, 0.035, g, x, y, 0.03); for (let j = 0; j < 14; j++) { const y = -h / 2 + 0.09 + (h - 0.16) * (j + 0.5) / 14; if (Math.abs(y) < 0.05) continue; k.box(cw - 0.08, 0.055, 0.008, tone(g, 0.92), x, y, 0.026, { rx: 0.6, r: 0.002 }); } } return k;
}
export function bicycle(c = 0x2f4a42) {   // 老鐵馬，車頭朝 +X
  const k = new Kit(), m = mt(c, 0.3), t = P.rubber, W = 0.33, wheel = x => { k.add(tube(ring(W, W, 0, 29).map(([a, b]) => [x + a, b, 0]), 0.018, 6, { caps: false }), t); k.add(tube(ring(W - 0.025, W, 0, 25).map(([a, b]) => [x + a, b, 0]), 0.008, 5, { caps: false }), P.metal); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; k.add(tube([[x, W, 0], [x + Math.cos(a) * (W - 0.03), W + Math.sin(a) * (W - 0.03), 0]], 0.0022, 3, { caps: false }), P.metal); } k.add(cyl(0.025, 0.025, 0.08, 10), P.metal, x, W, -0.04, { rx: HP }); const f = []; for (let i = 0; i <= 12; i++) { const a = 0.15 + i / 12 * (PI * 0.72) + (x < 0 ? 0.4 : 0); f.push([x + Math.cos(a) * (W + 0.035), W + Math.sin(a) * (W + 0.035), 0]); } k.add(tube(f, 0.028, 6, { flat: 0.4 }), m); };
  wheel(-0.52); wheel(0.56); const bar = (a, b, r = 0.014) => k.add(tube([a, b], r, 7), m); bar([-0.12, 0.3, 0], [-0.22, 0.82, 0]); bar([-0.12, 0.3, 0], [0.36, 0.78, 0]); bar([-0.21, 0.76, 0], [0.34, 0.82, 0]); bar([0.33, 0.9, 0], [0.56, 0.33, 0]); for (const z of [-0.045, 0.045]) { bar([-0.12, 0.3, z * 0.4], [-0.52, 0.33, z], 0.01); bar([-0.2, 0.74, z * 0.4], [-0.52, 0.33, z], 0.009); }
  k.add(soft(0.25, 0.06, 0.15, 0.028, 3), P.brownHide, -0.23, 0.87, 0); k.add(tube([[0.33, 0.88, 0], [0.31, 0.98, 0]], 0.012, 7), P.metal); k.add(tube([[0.18, 0.97, -0.26], [0.3, 1.0, -0.12], [0.31, 0.99, 0.12], [0.18, 0.97, 0.26]], 0.01, 7, { curve: true }), P.metal); for (const s of [-1, 1]) k.add(tube([[0.2, 0.975, s * 0.24], [0.1, 0.965, s * 0.28]], 0.016, 7), P.rubber);
  k.add(cyl(0.085, 0.085, 0.012, 18), P.metal, -0.12, 0.3, 0.03, { rx: HP }); k.add(tube([[-0.12, 0.3, 0.05], [-0.05, 0.16, 0.06]], 0.009, 5), P.metal); k.box(0.08, 0.02, 0.09, P.rubber, -0.05, 0.15, 0.1); k.box(0.34, 0.015, 0.13, P.iron, -0.55, 0.71, 0); for (const z of [-0.05, 0.05]) k.add(tube([[-0.7, 0.7, z], [-0.52, 0.34, z]], 0.006, 4), P.iron); k.add(ball(0.045, 10, 7), P.metal, 0.42, 0.88, 0, { sx: 1.2 }); return k;
}

// ---------- 家裡的東西：開飲機、冷氣、掃地機器人、紙箱、吊扇、桔子樹、洗衣台…… ----------
export function waterCooler() {   // 開飲機：上面一桶水，底座 0.4 x 0.36
  const k = new Kit(), m = mt(0xf6f8f8, 0.3); k.add(soft(0.4, 0.98, 0.36, 0.04, 3), m, 0, 0.5, 0); k.on(0.3, 0.26, 0.02, P.dark, 0, 0.62, 0.172, { r: 0.008 }); for (const [x, c] of [[-0.07, 0x3f8fd8], [0.07, 0xf0503c]]) { k.add(cyl(0.02, 0.02, 0.05, 10), m, x, 0.8, 0.18, { rx: HP }); k.box(0.032, 0.022, 0.03, mt(c, 0.35), x, 0.82, 0.22, { r: 0.006 }); } k.on(0.26, 0.014, 0.1, P.metal, 0, 0.62, 0.21); k.box(0.05, 0.02, 0.006, mt(0x4ade80, 0.4, { e: 1 }), 0, 0.93, 0.18);
  k.add(lathe([[0.05, 0], [0.06, 0.05], [0.135, 0.09], [0.14, 0.16], [0.132, 0.19], [0.14, 0.22], [0.14, 0.36], [0.12, 0.4], [0, 0.405]], 22), mt(0x8fcff0, 0.08), 0, 0.98, 0); return k;
}
export function splitAC(w = 1.05) {   // 分離式冷氣，背面 z=0
  const k = new Kit(), m = mt(0xfbfcfc, 0.3); k.add(soft(w, 0.3, 0.2, 0.05, 3), m, 0, 0, 0.1); k.box(w - 0.1, 0.05, 0.05, P.dark, 0, -0.125, 0.165, { rx: 0.5 }); k.box(w - 0.12, 0.045, 0.01, m, 0, -0.11, 0.2, { rx: 0.7, r: 0.003 }); k.box(0.07, 0.022, 0.004, mt(0x59e0d0, 0.4, { e: 1.3 }), w / 2 - 0.16, 0.02, 0.201); k.box(w - 0.06, 0.004, 0.004, mt(0xc9d2d4, 0.5), 0, 0.06, 0.2); return k;
}
export function slatWall(w, h) {   // 電視牆：一條一條的淺木格柵。背面 z=0，底在地上
  const k = new Kit(), n = Math.round(w / 0.086); k.on(w, h, 0.012, mt(0x8d99a1, 0.8), 0, 0, 0.006, { r: 0.002 }); for (let i = 0; i < n; i++) k.on(0.05, h, 0.026, P.honey, -w / 2 + w * (i + 0.5) / n, 0, 0.024, { grain: 1, r: 0.004 }); return k;
}
export function beanBag(c) {   // 懶骨頭，凹下去的那面朝 +Z
  const k = new Kit(), m = mt(c, 0.9, { d: CLOTH }), g = lathe([[0, 0], [0.34, 0.01], [0.44, 0.09], [0.45, 0.22], [0.36, 0.42], [0.2, 0.6], [0.06, 0.68], [0, 0.69]], 26);
  for (let i = 0; i < g.p.length; i += 3) { const y = g.p[i + 1], z = g.p[i + 2]; if (y > 0.25 && z > -0.05) { g.p[i + 1] = y - (y - 0.25) * 0.55 * Math.min(1, (z + 0.05) * 6); } g.p[i + 2] -= Math.max(0, y - 0.3) * 0.35; }
  k.add(g, m); k.add(ball(0.035, 9, 6), tone(m, 0.8), 0, 0.68, -0.13); return k;
}
export function catTree() {   // 貓跳台：0.5 x 0.45、高 1.3
  const k = new Kit(), c = mt(0xf3ead8, 0.95, { d: CLOTH }), r = mt(0xd9b98a, 0.9, { d: WEAVE }); k.on(0.5, 0.06, 0.44, c, 0, 0, 0, { r: 0.02 }); for (const [x, z, h] of [[-0.16, -0.12, 1.15], [0.16, 0.1, 0.6]]) k.add(cyl(0.045, 0.045, h, 14), r, x, 0.05, z);
  k.on(0.34, 0.26, 0.32, c, 0.02, 0.62, 0.02, { r: 0.05 }); k.add(cyl(0.085, 0.085, 0.01, 18), P.dark, 0.02, 0.75, 0.176, { rx: HP }); k.add(lathe([[0, 0], [0.17, 0], [0.2, 0.08], [0.18, 0.09], [0.15, 0.03], [0, 0.025]], 20), c, -0.12, 1.18, -0.08); k.add(tube([[0.2, 0.62, 0.15], [0.21, 0.45, 0.17]], 0.003, 4), P.dark); k.add(ball(0.03, 9, 7), P.rust, 0.21, 0.43, 0.17); return k;
}
export function toys() {   // 散在地上的積木和小車
  const k = new Kit(), C = [0xf5826a, 0xf7c648, 0x35b0a8, 0x5b8fd6]; for (const [i, x, z, y] of [[0, 0, 0, 0], [1, 0.12, 0.05, 0], [2, 0.05, 0.02, 0.09], [3, -0.24, 0.16, 0], [1, 0.32, -0.12, 0], [0, -0.1, -0.24, 0]]) k.on(0.09, 0.09, 0.09, mt(C[i], 0.35), x, y, z, { ry: x * 7 + z * 3, r: 0.01 });
  const q = new Kit(); q.add(soft(0.2, 0.06, 0.1, 0.025, 2), mt(0xf0503c, 0.25), 0, 0.055, 0); q.add(soft(0.1, 0.05, 0.085, 0.02, 2), mt(0xbfe6ef, 0.15), -0.01, 0.1, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) q.add(cyl(0.026, 0.026, 0.02, 12), P.rubber, a * 0.06, 0.026, b * 0.05 - 0.01, { rx: HP }); k.put(q, 0.3, 0, 0.22, 0.9); return k;
}
export function robotVac() {   // 掃地機器人，朝 +Z 走
  const k = new Kit(), m = mt(0xf7f8f8, 0.25); k.add(lathe([[0, 0.012], [0.165, 0.012], [0.175, 0.03], [0.175, 0.075], [0.162, 0.09], [0, 0.092]], 30), m); k.add(lathe([[0.1, 0.09], [0.1, 0.096], [0, 0.097]], 24), mt(0x35b0a8, 0.3)); k.add(cyl(0.045, 0.04, 0.03, 18), P.dark, 0, 0.094, -0.06); k.add(tube(Array.from({ length: 13 }, (_, i) => { const a = -1.2 + i * 0.2; return [Math.sin(a) * 0.178, 0.05, Math.cos(a) * 0.178]; }), 0.014, 6), P.dark);
  for (const s of [-1, 1]) k.add(ball(0.016, 9, 7), P.black, s * 0.045, 0.1, 0.06); k.add(tube([[-0.03, 0.099, 0.095], [0, 0.099, 0.108], [0.03, 0.099, 0.095]], 0.005, 5, { curve: true }), P.black); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.add(tube([[0.14, 0.012, 0.1], [0.14 + Math.sin(a) * 0.08, 0.01, 0.1 + Math.cos(a) * 0.08]], 0.004, 4), P.dark); } return k;
}
export function parcels() {   // 剛到貨的網購紙箱和外送紙袋
  const k = new Kit(), tape = mt(0xe9c98c, 0.4), box = (w, h, d, x, y, z, ry) => { const q = new Kit(); q.on(w, h, d, P.card, 0, 0, 0, { r: 0.006 }); q.on(0.05, 0.003, d + 0.004, tape, 0, h, 0); q.on(0.05, h * 0.4, 0.003, tape, 0, h * 0.6, d / 2 + 0.001); q.on(0.11, 0.07, 0.003, P.white, w * 0.26, h * 0.35, d / 2 + 0.001); k.put(q, x, y, z, ry); };
  box(0.5, 0.34, 0.4, 0, 0, 0, 0.1); box(0.36, 0.22, 0.3, 0.02, 0.34, 0.01, -0.25); box(0.3, 0.26, 0.26, 0.46, 0, 0.06, 0.35); return k;
}
export function ceilingFan() {   // 吊扇：原點在天花板，葉片在下面半公尺
  const k = new Kit(), m = mt(0xfafafa, 0.3);
  k.add(lathe([[0, -0.07], [0.045, -0.07], [0.075, -0.035], [0.08, 0], [0, 0]], 16), m); k.add(tube([[0, -0.04, 0], [0, -0.42, 0]], 0.014, 8), P.metal);
  k.add(lathe([[0, -0.61], [0.045, -0.61], [0.09, -0.575], [0.13, -0.53], [0.135, -0.475], [0.1, -0.43], [0.03, -0.4], [0, -0.4]], 22), m); k.add(lathe([[0.133, 0], [0.139, 0.006], [0.133, 0.012]], 22), P.metal, 0, -0.51, 0);
  for (let i = 0; i < 4; i++) { const a = i * HP; k.box(0.17, 0.01, 0.045, P.metal, Math.cos(a) * 0.17, -0.545, -Math.sin(a) * 0.17, { ry: a, r: 0.003 }); k.add(slab(rrect(0.5, 0.135, 0.05, 4), 0.012, 0.003, true), P.lightWood, Math.cos(a) * 0.46, -0.548, -Math.sin(a) * 0.46, { ry: a, rx: -HP + 0.17 }); }
  return k;
}
export const fu = (rect, s = 0.32) => new Kit().box(s, s, 0.004, mt(0xb91c1c, 0.8), 0, 0, 0.004, { rz: PI / 4, r: 0.001 }).pic(s - 0.004, s - 0.004, rect, 0, 0, 0.007, 0, { rz: PI / 4 });   // 斜著貼的福字
export function kumquat() {   // 過年的桔子樹：紅盆子、金緞帶
  const k = new Kit(), r = seeded(77), top = 1.0; potKit(k, 0.2, 0.34, mt(0xb3261e, 0.2)); k.add(tube(Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * PI * 2) * 0.189, 0.2, Math.sin(i / 24 * PI * 2) * 0.189]), 0.012, 6, { caps: false, flat: 0.6 }), P.gold);
  for (const s of [-1, 1]) { k.add(tube([[0, 0.2, 0.2], [s * 0.07, 0.235, 0.21], [s * 0.085, 0.195, 0.21], [0, 0.2, 0.2]], 0.01, 5, { curve: true, flat: 0.5 }), P.gold); k.add(tube([[0, 0.2, 0.2], [s * 0.035, 0.12, 0.205]], 0.008, 5, { flat: 0.5 }), P.gold); }
  k.add(tube([[0, 0.28, 0], [0.025, 0.48, 0.01], [-0.01, 0.74, 0]], t => 0.024 - t * 0.008, 7, { curve: true }), P.trunk);
  const g = ball(0.31, 14, 10); for (let i = 0; i < g.p.length; i += 3) { const q = 1 + 0.07 * Math.sin(g.p[i] * 26 + 1) * Math.sin(g.p[i + 1] * 24) + 0.05 * Math.sin(g.p[i + 2] * 31); g.p[i] *= q; g.p[i + 1] *= q; g.p[i + 2] *= q; } g.leafy = 1; k.add(g, mt(0x2f6e35, 0.85, { d: SPECK }), 0, top, 0, { sy: 1.12, grad: [0x4f8f3e, -0.3, 0.34] });
  const spot = i => { const y = 1 - (i + 0.5) / 45 * 1.86, q = Math.sqrt(1 - y * y), a = i * 2.39996 + r() * 0.5; return [Math.sin(a) * q, y, Math.cos(a) * q, a, y]; };
  for (let i = 0; i < 90; i++) { const [x, y, z, a, e] = spot(i / 2); if (i % 5 < 2) k.add(ball(0.031 + r() * 0.007, 9, 6), mt(i % 2 ? 0xf28a1e : 0xf5a02c, 0.34), x * 0.352, top + y * 0.39, z * 0.352); for (let j = 0; j < 3; j++) k.add(leaf(0.11, 0.055, 0.6, { seg: 2, two: false }), [mt(0x3f8a45, 0.5), mt(0x5a9a42, 0.5), mt(0x2f7a3a, 0.5)][j], x * 0.29 + (r() - 0.5) * 0.09, top + y * 0.33 + (r() - 0.5) * 0.09, z * 0.29 + (r() - 0.5) * 0.09, { ry: a + (r() - 0.5) * 1.8, rx: -e * 1.1 - 0.35 * r() }); }
  return k;
}
export function hangingPlant(pot = mt(0xe9e2d2, 0.5)) {   // 吊著的黃金葛：原點在天花板的鉤子
  const k = new Kit(), r = seeded(59), y = -0.86, rope = mt(0xcdb98e, 0.95, { d: WEAVE });
  k.add(ball(0.018, 8, 6), P.brass, 0, -0.01, 0); for (let i = 0; i < 4; i++) { const a = i * HP + 0.4; k.add(tube([[0, -0.02, 0], [Math.sin(a) * 0.03, -0.3, Math.cos(a) * 0.03], [Math.sin(a) * 0.145, y + 0.17, Math.cos(a) * 0.145], [Math.sin(a) * 0.1, y - 0.02, Math.cos(a) * 0.1], [0, y - 0.05, 0]], 0.0065, 5, { curve: true, steps: 12 }), rope); } k.add(lathe([[0.004, -0.2], [0.02, -0.17], [0.012, -0.05], [0, -0.04]], 8), rope, 0, y, 0);
  k.add(lathe([[0, 0], [0.09, 0], [0.125, 0.05], [0.135, 0.15], [0.128, 0.165], [0.115, 0.15], [0, 0.145]], 18), pot, 0, y, 0);
  for (let v = 0; v < 11; v++) { const a = v * 2.4, l = 0.2 + (v * 37 % 10) / 10 * 0.6, sx = Math.sin(a), cz = Math.cos(a), pts = [[sx * 0.05, y + 0.16, cz * 0.05], [sx * 0.13, y + 0.21, cz * 0.13], [sx * 0.19, y + 0.1, cz * 0.19], [sx * 0.2, y + 0.1 - l * 0.6, cz * 0.2], [sx * 0.18, y + 0.1 - l, cz * 0.18]]; k.add(tube(pts, 0.004, 4, { curve: true, steps: 10, caps: false }), mt(0x5f8a3c, 0.6));
    const n = 3 + Math.round(l * 9); for (let i = 0; i < n; i++) { const t = i / (n - 1), yy = t < 0.2 ? y + 0.2 : y + 0.13 - l * (t - 0.2) / 0.8, o = t < 0.2 ? 0.1 + t * 0.4 : 0.19; k.add(leaf(0.095, 0.08, 0.7, { seg: 2, fold: 0.1, tip: 0.42 }), i % 3 ? mt(0x5a9a42, 0.45) : mt(0x9cc35a, 0.5), sx * o, yy, cz * o, { ry: a + (i % 2 ? 0.75 : -0.75), rx: 0.35 + r() * 0.5, s: 0.85 + r() * 0.4 }); } }
  return k;
}
export function plantSteps(w = 1.4) {   // 三層花架
  const k = new Kit(), m = P.honey; for (let i = 0; i < 3; i++) { const z = 0.22 - i * 0.22, y = 0.16 + i * 0.24; for (const q of [-0.05, 0.05]) k.on(w, 0.024, 0.09, m, 0, y, z + q); for (const s of [-1, 1]) k.on(0.035, y, 0.035, m, s * (w / 2 - 0.08), 0, z, { grain: 1 }); }
  for (const s of [-1, 1]) k.add(tube([[s * (w / 2 - 0.08), 0.12, 0.24], [s * (w / 2 - 0.08), 0.6, -0.24]], 0.014, 6), m);
  [[-0.48, 0, () => bloomPot(0xf2b632), 0.62], [0, 0, () => fern(P.celadon), 0.52], [0.46, 0, () => bloomPot(0xe0507a), 0.6], [-0.3, 1, () => snakePlant(), 0.55], [0.24, 1, () => bloomPot(0xf5f0e8, P.blueGlaze), 0.62], [-0.44, 2, () => fern(), 0.55], [0.08, 2, () => bloomPot(0xb56ad0), 0.62], [0.5, 2, () => snakePlant(P.clay), 0.5]].forEach(([x, i, f, s]) => k.put(f(), x, 0.184 + i * 0.24, 0.22 - i * 0.22, x * 5, s));
  return k;
}
const shirt = (k, x, y, c, s = 1) => { k.add(tube([[x - 0.15 * s, y - 0.09 * s, 0], [x, y - 0.045 * s, 0], [x + 0.15 * s, y - 0.09 * s, 0]], 0.006, 5), P.metal); k.add(tube([[x, y - 0.045 * s, 0], [x, y, 0]], 0.004, 5), P.metal); k.add(slab([[-0.17, -0.55], [0.17, -0.55], [0.165, -0.2], [0.27, -0.3], [0.32, -0.22], [0.19, -0.06], [0.06, 0], [0.03, -0.035], [-0.03, -0.035], [-0.06, 0], [-0.19, -0.06], [-0.32, -0.22], [-0.27, -0.3], [-0.165, -0.2]], 0.035, 0.015), mt(c, 0.95, { d: CLOTH }), x, y - 0.075 * s, 0, { s }); };
export function laundryPole(l = 2.9, y = -0.72) {   // 吊在天花板下的曬衣竹竿，沿 X；原點在天花板
  const k = new Kit(), b = mt(0xc9b27a, 0.45, { d: WOOD }); k.add(tube([[-l / 2, y, 0], [l / 2, y, 0]], 0.02, 8), b); for (let i = 0; i < 9; i++) k.add(lathe([[0.02, 0], [0.024, 0.006], [0.02, 0.012]], 9), tone(b, 0.8), -l / 2 + 0.15 + i * (l - 0.3) / 8, y, 0, { rz: -HP });
  for (const s of [-1, 1]) { k.add(tube([[s * (l / 2 - 0.25), 0, 0], [s * (l / 2 - 0.25), y - 0.02, 0]], 0.006, 5), P.iron); k.add(ball(0.02, 8, 5), P.iron, s * (l / 2 - 0.25), -0.005, 0); }
  shirt(k, -1.05, y, 0xf3efe4, 1); shirt(k, 0.42, y, 0xd9694f, 0.9); const peg = (x, z = 0) => k.on(0.012, 0.045, 0.02, P.redWood, x, y + 0.004, z);
  for (const [x, w, h, c] of [[-0.42, 0.36, 0.52, 0x7fb09a], [1.08, 0.4, 0.6, 0x8fb3d0]]) { k.add(drape(w, h, 3, 0.012), mt(c, 0.95, { d: CLOTH }), x, y - h / 2 + 0.02, 0.012); for (const s of [-1, 1]) peg(x + s * w * 0.38, 0.012); }
  for (let i = 0; i < 4; i++) { const x = -0.13 + i * 0.075 + (i > 1 ? 0.05 : 0); k.add(slab([[-0.028, 0], [0.028, 0], [0.028, -0.13], [0.075, -0.17], [0.06, -0.21], [-0.005, -0.19], [-0.028, -0.15]], 0.018, 0.006), mt(i < 2 ? 0xe9e2d0 : 0x5a6b7c, 0.95, { d: CLOTH }), x, y - 0.005, 0); peg(x); }
  return k;
}
export function laundrySink(w = 1.4, d = 0.58, h = 0.8) {   // 磚腳、磁磚的洗衣台：左邊是洗衣板、右邊是水槽
  const k = new Kit(), t = mt(0xa9cbd2, 0.2, { d: TILE }), g = mt(0xb9b6ac, 0.85, { d: SPECK }), u = { uv: [0, 0], r: 0.012 };
  for (const s of [-1, 1]) k.on(0.16, h - 0.3, d - 0.08, mt(0xa8543a, 0.9, { d: BRICK }), s * (w / 2 - 0.12), 0, 0, u);
  for (const s of [-1, 1]) { k.on(w, 0.3, 0.07, t, 0, h - 0.3, s * (d / 2 - 0.035), u); k.on(0.07, 0.3, d - 0.13, t, s * (w / 2 - 0.035), h - 0.3, 0, u); } k.on(w - 0.1, 0.05, d - 0.1, g, 0, h - 0.3, 0); k.on(0.05, 0.27, d - 0.13, g, 0.02, h - 0.3, 0);
  k.box(0.64, 0.03, d - 0.15, g, -0.325, h - 0.1, 0, { rz: 0.13 }); for (let i = 0; i < 11; i++) { const x = -0.6 + i * 0.054; k.box(0.018, 0.016, d - 0.17, tone(g, 0.86), x, h - 0.082 + (x + 0.325) * 0.13, 0, { r: 0.007 }); }
  k.on(w / 2 - 0.12, 0.008, d - 0.15, mt(0x9fd3dd, 0.04), 0.35, h - 0.13, 0); k.add(tube([[0.35, h - 0.06, -d / 2 + 0.03], [0.35, h + 0.26, -d / 2 + 0.03], [0.35, h + 0.28, -d / 2 + 0.12], [0.35, h + 0.21, -d / 2 + 0.16]], 0.013, 8, { curve: true, steps: 12 }), P.brass); k.box(0.07, 0.014, 0.014, P.brass, 0.35, h + 0.31, -d / 2 + 0.07);
  k.add(soft(0.1, 0.034, 0.06, 0.015, 3), mt(0xe6d27a, 0.5), -0.6, h + 0.018, d / 2 - 0.04); k.box(0.15, 0.022, 0.05, P.honey, -0.36, h + 0.03, d / 2 - 0.035, { ry: 0.2 }); k.box(0.14, 0.02, 0.04, P.ivory, -0.36, h + 0.01, d / 2 - 0.035, { ry: 0.2 }); k.put(bucket(0x3f7fb0), 0.12, 0, 0.02, 0.6, 1.15);
  return k;
}
export function oldTV() {   // 木殼老電視：四隻斜腳、兩根天線
  const k = new Kit(), m = P.honey, y = 0.36; for (const x of [-1, 1]) for (const z of [-1, 1]) { k.add(tube([[x * 0.3, y + 0.02, z * 0.11], [x * 0.37, 0, z * 0.18]], t => 0.021 - t * 0.008, 8), P.darkWood); k.add(cyl(0.015, 0.015, 0.02, 8), P.brass, x * 0.37, 0, z * 0.18); }
  k.add(soft(0.9, 0.56, 0.42, 0.035, 3), m, 0, y + 0.28, 0); k.box(0.84, 0.5, 0.02, mt(0xe6dabd, 0.5), 0, y + 0.28, 0.205, { r: 0.008 }); k.add(slab(rrect(0.58, 0.46, 0.08, 5), 0.03, 0.01, true), P.dark, -0.115, y + 0.28, 0.212); k.add(soft(0.52, 0.4, 0.07, 0.034, 4, 0.012), mt(0x33423d, 0.07), -0.115, y + 0.28, 0.21);
  for (const [i, q] of [0.42, 0.29].entries()) { k.add(cyl(0.045, 0.042, 0.03, 18), P.dark, 0.3, y + q, 0.215, { rx: HP }); k.box(0.012, 0.07, 0.014, P.brass, 0.3, y + q, 0.25, { rz: i ? 0.7 : -0.5 }); } for (let i = 0; i < 7; i++) k.box(0.15, 0.007, 0.008, P.darkWood, 0.3, y + 0.075 + i * 0.02, 0.217); k.add(ball(0.007, 6, 5), P.redGlow, 0.3, y + 0.225, 0.217);
  k.add(cyl(0.055, 0.04, 0.03, 16), P.dark, 0.08, y + 0.555, -0.06); for (const s of [-1, 1]) { k.add(tube([[0.08 + s * 0.02, y + 0.58, -0.06], [0.08 + s * 0.27, y + 0.98, -0.1]], 0.0035, 5), P.metal); k.add(ball(0.007, 6, 5), P.metal, 0.08 + s * 0.27, y + 0.98, -0.1); }
  k.add(lathe([[0.152, 0], [0.15, 0.001], [0.13, 0.004], [0, 0.004]], 20), mt(0xf3ecd8, 0.95, { d: WEAVE }), -0.24, y + 0.56, 0.02); return k;
}
export function inkSet(rect) {   // 寫毛筆字：墊布、宣紙、硯台、筆架。原點在桌面
  const k = new Kit(), y = 0.005; k.on(0.78, y, 0.36, mt(0x44604f, 0.95, { d: CLOTH }), 0.04, 0, 0, { r: 0.001 }); k.on(0.46, 0.002, 0.322, P.paper, 0.02, y, 0, { r: 0.0005 }); k.pic(0.456, 0.319, rect, 0.02, y + 0.0032, 0, 0, { rx: -HP }); for (const s of [-1, 1]) k.on(0.02, 0.014, 0.3, P.brass, 0.02 + s * 0.2, y + 0.002, 0);
  k.add(slab(rrect(0.11, 0.16, 0.025, 4), 0.026, 0.005, true), P.black, 0.36, y + 0.013, 0.02, { rx: -HP }); k.add(slab(rrect(0.075, 0.1, 0.02, 4), 0.004, 0.001, true), mt(0x0b0b10, 0.04), 0.36, y + 0.0275, 0.005, { rx: -HP }); k.box(0.018, 0.014, 0.07, P.black, 0.36, y + 0.036, 0.075);
  for (const s of [-1, 1]) { k.on(0.05, 0.016, 0.1, P.darkWood, -0.45 + s * 0.13, 0, 0); k.on(0.014, 0.3, 0.014, P.darkWood, -0.45 + s * 0.13, 0.01, 0, { grain: 1 }); } k.box(0.32, 0.016, 0.018, P.darkWood, -0.45, 0.31, 0);
  for (let i = 0; i < 4; i++) { const x = -0.54 + i * 0.06, l = 0.14 + (i % 2) * 0.02; k.add(tube([[x, 0.295, 0], [x, 0.295 - l, 0]], 0.0045, 6), i % 2 ? P.redWood : P.lightWood); k.add(lathe([[0, 0], [0.006, 0.02], [0.0075, 0.045], [0.005, 0.055], [0, 0.056]], 8), i % 2 ? P.black : P.ivory, x, 0.295 - l - 0.054, 0); }
  k.add(tube([[0.27, 0.03, -0.12], [0.5, 0.012, -0.1]], 0.0045, 6), P.lightWood); k.add(lathe([[0, 0], [0.03, 0], [0.042, 0.03], [0.02, 0.052], [0.022, 0.06], [0, 0.058]], 14), P.celadon, 0.47, 0, 0.1); return k;
}
export function andon() {   // 和室的紙燈
  const k = new Kit(), m = P.darkWood; k.on(0.32, 0.03, 0.32, m, 0, 0.03, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) { k.on(0.024, 0.64, 0.024, m, x * 0.125, 0, z * 0.125, { grain: 1 }); }
  k.on(0.235, 0.5, 0.235, mt(0xffe0a8, 0.9, { e: 0.62, lamp: 1 }), 0, 0.1, 0, { r: 0.004 }); for (const y of [0.1, 0.27, 0.44, 0.6]) for (const s of [-1, 1]) { k.on(0.25, 0.012, 0.012, m, 0, y, s * 0.122); k.on(0.012, 0.012, 0.25, m, s * 0.122, y, 0); } k.add(tube([[-0.125, 0.64, 0], [-0.1, 0.74, 0], [0.1, 0.74, 0], [0.125, 0.64, 0]], 0.008, 6, { curve: true }), m); return k;
}
export function hibachi() {   // 和室的火缽和鐵壺
  const k = new Kit(), m = mt(0x3f6a8a, 0.2); k.add(lathe([[0, 0], [0.16, 0], [0.165, 0.02], [0.21, 0.06], [0.24, 0.16], [0.225, 0.27], [0.235, 0.29], [0.215, 0.295], [0.2, 0.24], [0, 0.235]], 26), m); for (const y of [0.09, 0.225]) k.add(tube(Array.from({ length: 27 }, (_, i) => [Math.cos(i / 26 * PI * 2) * (y < 0.1 ? 0.222 : 0.232), y, Math.sin(i / 26 * PI * 2) * (y < 0.1 ? 0.222 : 0.232)]), 0.006, 5, { caps: false }), P.ivory);
  k.add(lathe([[0, 0], [0.19, 0], [0.1, 0.02], [0, 0.03]], 18), mt(0xcfc9bd, 1, { d: SPECK }), 0, 0.236, 0); for (let i = 0; i < 5; i++) k.add(cyl(0.022, 0.02, 0.05, 8), i % 2 ? mt(0xd8461c, 0.8, { e: 0.7 }) : P.dark, Math.sin(i * 1.3) * 0.05, 0.255, Math.cos(i * 1.3) * 0.05, { rz: 1.2, ry: i }); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; k.add(tube([[Math.sin(a) * 0.12, 0.24, Math.cos(a) * 0.12], [Math.sin(a) * 0.09, 0.335, Math.cos(a) * 0.09]], 0.006, 5), P.iron); }
  teapot(k, 0, 0.335, 0, 1.35, P.iron); return k;
}
export function roundWindow(r = 0.5) {   // 和室的圓窗：木框、紙面、竹影。背面 z=0
  const k = new Kit(), m = P.darkWood, bar = (x, y, l, up) => k.box(up ? 0.014 : l, up ? l : 0.014, 0.014, m, x, y, 0.03, { r: 0.003 }); k.add(lathe([[r, 0], [r, 0.012], [0, 0.012]], 40), mt(0xf4e8c8, 0.95, { e: 0.14 }), 0, 0, 0.002, { rx: HP }); k.add(tube(ring(r, 0, 0.03, 45), 0.034, 8, { caps: false }), m);
  for (const x of [-0.22, 0, 0.22]) bar(x * r * 2, 0, 2 * r * Math.sqrt(1 - (x * 2) ** 2), true); for (const y of [-0.3, 0, 0.3]) bar(0, y * r * 2, 2 * r * Math.sqrt(1 - (y * 2) ** 2), false);
  const g = mt(0xa9ad86, 0.95), s = seeded(8); for (const [x, t] of [[-0.24, 0.05], [0.12, -0.04], [0.27, 0.03]]) { const h = Math.sqrt(r * r - x * x) * 0.94; k.add(tube([[x, -h, 0.016], [x + t, h, 0.016]], 0.009, 4, { caps: false, flat: 0.3 }), g); for (let i = 0; i < 7; i++) { const y = -h * 0.5 + i / 6 * h * 1.35, a = (i % 2 ? 1 : -1) * (0.9 + s() * 0.5), q = x + t * (y / h + 1) / 2; if (Math.hypot(q, y) < r * 0.78) k.add(slab([[0, 0.012], [0.07, 0.016], [0.15, 0], [0.07, -0.012]], 0.002, 0.0005), g, q, y, 0.016, { rz: (i % 2 ? 0 : PI) - a * 0.4 }); } }
  return k;
}
const ISLE = [[121.54, 25.3], [121.8, 25.15], [122, 25.01], [121.83, 24.87], [121.82, 24.7], [121.87, 24.59], [121.77, 24.42], [121.66, 24.2], [121.62, 23.98], [121.53, 23.6], [121.38, 23.1], [121.16, 22.75], [120.9, 22.35], [120.86, 21.9], [120.74, 21.92], [120.7, 22.08], [120.59, 22.37], [120.44, 22.46], [120.26, 22.62], [120.05, 23.1], [120.13, 23.38], [120.18, 23.75], [120.4, 24.07], [120.51, 24.27], [120.77, 24.64], [120.9, 24.84], [121.1, 25.05], [121.38, 25.17]];
export function islandMap(h = 0.92) {   // 書房牆上的台灣地圖：一層一層疊起來的山
  const k = new Kit(), w = h * 0.68, q = h * 0.235, at = (s, dx = 0, dy = 0) => ISLE.map(([a, b]) => [((a - 121.02) * 0.916 * s + dx) * q, ((b - 23.6) * s + dy) * q]); k.box(w, h, 0.012, mt(0xbfd6d8, 0.95), 0, 0, 0.01);
  for (const s of [-1, 1]) { k.box(0.045, h + 0.045, 0.034, P.darkWood, s * w / 2, 0, 0.018, { r: 0.008, grain: 1 }); k.box(w, 0.045, 0.034, P.darkWood, 0, s * h / 2, 0.018, { r: 0.008 }); } for (let i = 1; i < 5; i++) { k.box(w - 0.05, 0.0022, 0.002, P.white, 0, -h / 2 + h * i / 5, 0.017, { r: 0.0005 }); if (i < 4) k.box(0.0022, h - 0.05, 0.002, P.white, -w / 2 + w * i / 4, 0, 0.017, { r: 0.0005 }); }
  k.add(slab(at(1), 0.008, 0.002), mt(0x8fb06a, 0.9), 0, 0, 0.02); k.add(slab(at(0.72, 0.1, 0.03), 0.008, 0.003), mt(0x6f9650, 0.9), 0, 0, 0.026); k.add(slab(at(0.42, 0.14, 0.04), 0.008, 0.003), mt(0xa98a5a, 0.9), 0, 0, 0.032);
  for (const [a, b] of [[121.52, 25.03], [120.68, 24.15], [120.2, 23], [120.32, 22.65], [121.57, 23.97], [121.12, 22.76]]) k.add(ball(0.008, 8, 6), P.redGlow, (a - 121.02) * 0.916 * q, (b - 23.6) * q, 0.03); return k;
}
export function clayJars() {   // 三個醃菜、釀酒的陶甕，封口蓋紅布
  const k = new Kit(), one = (x, z, s, c) => { const m = mt(c, 0.3, { d: SPECK }); k.add(lathe([[0, 0], [0.13, 0], [0.16, 0.05], [0.235, 0.24], [0.235, 0.34], [0.17, 0.47], [0.12, 0.5], [0.13, 0.53], [0, 0.53]], 22), m, x, 0, z, { s }); k.add(lathe([[0.165, -0.06], [0.142, -0.02], [0.132, 0.008], [0, 0.022]], 20), mt(0xb3261e, 0.95, { d: CLOTH }), x, 0.53 * s, z, { s }); k.add(tube(Array.from({ length: 21 }, (_, i) => [Math.cos(i / 20 * PI * 2) * 0.139 * s, 0.508 * s, Math.sin(i / 20 * PI * 2) * 0.139 * s]), 0.007, 5, { caps: false }), P.straw, x, 0, z); k.box(0.12, 0.12, 0.004, mt(0xc81e1e, 0.8), x, 0.3 * s, z + 0.238 * s, { rz: PI / 4, r: 0.001, s }); };
  one(-0.27, -0.03, 1.12, 0x6a4028); one(0.24, -0.05, 0.92, 0x8a5a34); one(0.04, 0.3, 0.7, 0x54382a); return k;
}
export const thermos = (k, x, y, z, c = 0xc23b32) => { k.add(lathe([[0, 0], [0.058, 0], [0.06, 0.012], [0.06, 0.2], [0.045, 0.235], [0.032, 0.245]], 18), mt(c, 0.25), x, y, z); k.add(lathe([[0.034, 0], [0.036, 0.05], [0.03, 0.062], [0, 0.064]], 14), P.metal, x, y + 0.243, z); k.add(tube([[0.055, 0.19, 0], [0.105, 0.17, 0], [0.105, 0.07, 0], [0.058, 0.05, 0]], 0.006, 6, { curve: true }), P.metal, x, y, z); for (let i = 0; i < 5; i++) k.add(blossom(0.02), mt(0xf5e6c8, 0.7), x + Math.sin(i * 1.26) * 0.02, y + 0.12 + Math.cos(i * 1.26) * 0.02, z + 0.06, { rx: HP }); };
export function foodCupboard(w = 1.0, h = 1.62, d = 0.42) {   // 菜櫥：上半紗門、下半木門，四腳泡在小碗裡防螞蟻
  const k = new Kit(), m = P.wood, y0 = 0.16, mid = 0.78, net = mt(0x7f9a86, 0.95, { d: WEAVE }); for (const x of [-1, 1]) for (const z of [-1, 1]) { k.on(0.05, h - 0.02, 0.05, m, x * (w / 2 - 0.025), 0.02, z * (d / 2 - 0.025), { grain: 1 }); k.add(lathe([[0, 0], [0.045, 0], [0.062, 0.03], [0.055, 0.03], [0, 0.012]], 14), P.celadon, x * (w / 2 - 0.025), 0, z * (d / 2 - 0.025)); }
  k.on(w - 0.04, mid - y0, d - 0.04, m, 0, y0, 0); k.on(w - 0.04, h - mid - 0.04, d - 0.05, tone(net, 0.62), 0, mid, -0.005); for (const y of [y0, mid - 0.02, h - 0.05]) k.on(w, 0.045, d, m, 0, y, 0); k.on(w + 0.07, 0.035, d + 0.06, m, 0, h - 0.015, 0, { r: 0.01 });
  for (const s of [-1, 1]) { const x = s * (w / 4 - 0.012), cw = w / 2 - 0.06; panel(k, cw, 0.36, x, y0 + 0.24, d / 2 - 0.02, m); drawer(k, cw, 0.13, x, mid - 0.1, d / 2 - 0.02, m, { knob: 1 }); knob(k, s * 0.05, y0 + 0.24, d / 2, 0.012);
    for (const q of [-1, 1]) { k.on(0.04, h - mid - 0.09, 0.022, m, x + q * (cw / 2 - 0.02), mid + 0.03, d / 2 - 0.014, { grain: 1 }); k.on(cw, 0.04, 0.022, m, x, q < 0 ? mid + 0.03 : h - 0.1, d / 2 - 0.014); } k.on(cw, 0.022, 0.02, m, x, (mid + h) / 2 - 0.02, d / 2 - 0.014); knob(k, s * 0.05, (mid + h) / 2, d / 2, 0.012); }
  thermos(k, -w * 0.28, h + 0.02, 0); k.add(lathe([[0, 0], [0.12, 0], [0.16, 0.09], [0.165, 0.1], [0.15, 0.1], [0, 0.02]], 18), P.straw, w * 0.2, h + 0.02, 0); return k;
}
export function garlicBraid() {   // 掛在廚房牆上的蒜頭和辣椒。原點在釘子
  const k = new Kit(); k.add(cyl(0.008, 0.008, 0.05, 8), P.iron, 0, 0, 0, { rx: HP }); k.add(cyl(0.008, 0.008, 0.05, 8), P.iron, 0.24, 0, 0, { rx: HP }); k.add(tube([[0, 0, 0.035], [0.006, -0.25, 0.03], [0, -0.52, 0.03]], 0.009, 5), P.straw);
  for (let i = 0; i < 11; i++) { const s = i % 2 ? 1 : -1; k.add(lathe([[0, 0], [0.022, 0.004], [0.034, 0.024], [0.026, 0.046], [0.007, 0.062], [0, 0.07]], 10), mt(0xf3ead6, 0.55), s * 0.03, -0.1 - i * 0.041, 0.05, { rz: s * 0.9, rx: 0.2 }); }
  k.add(tube([[0.24, 0, 0.035], [0.24, -0.34, 0.03]], 0.005, 5), P.straw); for (let i = 0; i < 20; i++) { const a = i * 2.4; k.add(tube([[0, 0, 0], [Math.sin(a) * 0.03, -0.035, Math.cos(a) * 0.02 + 0.015], [Math.sin(a) * 0.036, -0.085, Math.cos(a) * 0.02 + 0.02]], t => 0.008 - t * 0.006, 5, { curve: true, steps: 5 }), mt(i % 3 ? 0xc4261c : 0xa81c16, 0.3), 0.24, -0.05 - i * 0.015, 0.03); } return k;
}
export function willowVase() {   // 落地大花瓶插銀柳
  const k = new Kit(), r = seeded(63); k.add(lathe([[0, 0], [0.09, 0], [0.095, 0.015], [0.15, 0.2], [0.155, 0.32], [0.09, 0.5], [0.06, 0.56], [0.085, 0.62], [0.075, 0.62], [0.05, 0.56], [0, 0.55]], 24), P.blueGlaze); for (const y of [0.17, 0.4]) k.add(tube(Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * PI * 2) * (y < 0.2 ? 0.142 : 0.132), y, Math.sin(i / 24 * PI * 2) * (y < 0.2 ? 0.142 : 0.132)]), 0.005, 5, { caps: false }), P.gold);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, o = 0.1 + r() * 0.2, h = 1.15 + r() * 0.35, X = t => Math.sin(a) * o * t * t, Z = t => Math.cos(a) * o * t * t, Y = t => 0.56 + (h - 0.56) * t; k.add(tube([0, 0.35, 0.7, 1].map(t => [X(t), Y(t), Z(t)]), 0.0045, 5, { curve: true }), mt(0x8a3a2a, 0.6)); for (let j = 0; j < 9; j++) { const t = 0.25 + j / 9 * 0.75, b = j * 2.4; k.add(ball(0.013, 7, 5), j % 4 ? mt(0xe9e4dc, 0.95) : mt(0xd8475a, 0.8), X(t) + Math.sin(b) * 0.012, Y(t), Z(t) + Math.cos(b) * 0.012, { sy: 1.7 }); } } return k;
}
export function stoneTable() {   // 院子的石桌、石鼓凳，桌上一盤下到一半的象棋
  const k = new Kit(), m = mt(0xb3aea3, 0.8, { d: SPECK }), r = seeded(21); k.add(lathe([[0, 0], [0.24, 0], [0.25, 0.04], [0.13, 0.14], [0.12, 0.55], [0.26, 0.63], [0.5, 0.65], [0.52, 0.68], [0.5, 0.72], [0, 0.72]], 28), m);
  for (let i = 0; i < 4; i++) { const a = i * HP + 0.5, x = Math.sin(a) * 0.86, z = Math.cos(a) * 0.86; k.add(lathe([[0, 0], [0.145, 0], [0.155, 0.02], [0.19, 0.2], [0.155, 0.4], [0.145, 0.42], [0, 0.42]], 20), m, x, 0, z); for (const y of [0.07, 0.34]) k.add(tube(Array.from({ length: 21 }, (_, j) => [x + Math.cos(j / 20 * PI * 2) * 0.174, y, z + Math.sin(j / 20 * PI * 2) * 0.174]), 0.009, 5, { caps: false }), tone(m, 0.8)); }
  k.on(0.44, 0.02, 0.48, P.honey, 0, 0.72, 0, { ry: 0.12 }); for (let i = 0; i < 22; i++) { const x = (Math.floor(r() * 9) - 4) * 0.046, z = (Math.floor(r() * 10) - 4.5) * 0.046; k.add(cyl(0.019, 0.019, 0.013, 12, 0.003), i % 2 ? mt(0xe9d6a8, 0.5) : mt(0xb8432f, 0.5), x, 0.74, z); } return k;
}
