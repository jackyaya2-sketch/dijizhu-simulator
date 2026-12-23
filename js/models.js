// 家具與擺設的造型。每個函式回傳一個 Kit（零件都合在一起），原點在地面正中央，正面朝 +Z。
// 尺寸照 world.js 的碰撞盒做，改大小要兩邊一起改，改完要重新烘焙光線（見 tools/bake/README.md）。
import { Kit, P, mt, tone, dye, rb, soft, lathe, cyl, ball, tube, slab, rrect, leaf, blossom, sheet, seeded, WOOD, CLOTH, SPECK, WEAVE } from './kit.js';

const PI = Math.PI, HP = PI / 2;
const each = (list, fn) => list.forEach(fn);
const quad = (w, d, fn) => { for (const x of [-w, w]) for (const z of [-d, d]) fn(x, z); };
// 由粗到細的桌腳、椅腳：從 (x0,z0) 斜到 (x1,z1)
const leg = (k, mat, x0, z0, x1, z1, h, r0 = 0.024, r1 = 0.016, seg = 8) => k.add(tube([[x0, h, z0], [x1, 0, z1]], t => r0 + (r1 - r0) * t, seg), mat);
const post = (k, mat, x, z, w, h, y = 0, top = 1) => k.on(w, h, w, mat, x, y, z, { r: w * 0.16, grain: 1 });
// 弓形把手、圓鈕
export const pull = (k, x, y, z, w = 0.1, mat = P.metal, up = false) => {
  const a = up ? [[0, -w / 2, 0], [0, -w / 2 * 0.8, 0.022], [0, w / 2 * 0.8, 0.022], [0, w / 2, 0]] : [[-w / 2, 0, 0], [-w / 2 * 0.8, -0.004, 0.022], [w / 2 * 0.8, -0.004, 0.022], [w / 2, 0, 0]];
  k.add(tube(a, 0.0055, 5, { curve: true, steps: 8 }), mat, x, y, z);
  for (const s of [-1, 1]) k.add(cyl(0.011, 0.011, 0.004, 8, 0.001), mat, x + (up ? 0 : s * w / 2), y + (up ? s * w / 2 : 0), z, { rx: HP });
};
export const knob = (k, x, y, z, r = 0.014, mat = P.metal) => k.add(lathe([[r * 0.5, 0], [r * 0.45, r * 0.8], [r, r * 1.3], [r * 0.9, r * 1.9], [0, r * 2.2]], 8), mat, x, y, z, { rx: HP });
// 有框的門板、抽屜面：貼在 z 平面上往前凸
export const panel = (k, w, h, x, y, z, mat, o = {}) => {
  const f = o.f ?? Math.min(0.055, w * 0.2, h * 0.25), t = o.t ?? 0.018, inner = o.inner ?? tone(mat, 0.86);
  k.box(w - f * 1.6, h - f * 1.6, t * 0.5, inner, x, y, z + t * 0.25, { r: 0.002, grain: h > w ? 1 : 0 });
  for (const s of [-1, 1]) { k.box(f, h, t, mat, x + s * (w - f) / 2, y, z + t / 2, { r: 0.004, grain: 1 }); k.box(w - f * 2, f, t, mat, x, y + s * (h - f) / 2, z + t / 2, { r: 0.004, grain: 0 }); }
  if (o.raise !== false && w > 0.18 && h > 0.18) k.box(w - f * 3, h - f * 3, t * 0.55, mat, x, y, z + t * 0.55, { r: 0.007, grain: h > w ? 1 : 0 });
};
export const drawer = (k, w, h, x, y, z, mat, o = {}) => { k.box(w, h, 0.018, mat, x, y, z + 0.009, { r: 0.006, grain: 0 }); if (o.knob) knob(k, x, y, z + 0.018, 0.013, o.brass); else pull(k, x, y, z + 0.018, Math.min(0.12, w * 0.4), o.brass); };

// ====================================================================
// 沙發、椅、桌
// ====================================================================
export function sofa(w = 2.6, d = 0.95, { cloth = P.rust, seats = 2, pillows = [mt(0xf7c648, 0.95, { d: CLOTH }), P.teal], arm = 0.2 } = {}) {
  const k = new Kit(), iw = w - arm * 2, c2 = tone(cloth, 1.07), c3 = tone(cloth, 0.88);
  quad(w / 2 - 0.1, d / 2 - 0.1, (x, z) => k.add(cyl(0.022, 0.034, 0.09, 8), P.darkWood, x, 0, z));
  k.add(soft(w - 0.04, 0.24, d - 0.06, 0.035, 2), c3, 0, 0.2, 0);
  k.add(soft(iw + 0.06, 0.56, 0.24, 0.08, 3, 0.01), cloth, 0, 0.6, -d / 2 + 0.13, { rx: -0.1 });
  k.add(soft(iw + 0.03, 0.58, 0.05, 0.022, 2), c3, 0, 0.4, -d / 2 + 0.006);   // 背板：蓋住背墊和底座的接縫
  for (const s of [-1, 1]) {
    k.add(soft(arm - 0.02, 0.44, d - 0.03, 0.05, 2), cloth, s * (w / 2 - arm / 2), 0.33, 0.005);
    k.add(soft(arm + 0.05, 0.17, d, 0.08, 3), c2, s * (w / 2 - arm / 2 - 0.005), 0.58, 0.005);
  }
  const sw = iw / seats;
  for (let i = 0; i < seats; i++) {
    const x = -iw / 2 + sw * (i + 0.5);
    k.add(soft(sw - 0.012, 0.17, d - 0.24, 0.055, 3, 0.018), c2, x, 0.375, 0.1);
    k.add(soft(sw - 0.03, 0.42, 0.17, 0.075, 3, 0.022), c2, x, 0.66, -d / 2 + 0.28, { rx: -0.16 });
  }
  pillows.forEach((m, i) => {
    const s = i % 2 ? -1 : 1;
    k.add(soft(0.4, 0.38, 0.13, 0.06, 2, 0.03), m, s * (iw / 2 - 0.2 - (i > 1 ? 0.3 : 0)), 0.62, -d / 2 + 0.44, { rx: -0.32, ry: -s * 0.35, rz: s * 0.2 });
  });
  return k;
}
export const armchair = (o = {}) => sofa(1.0, 0.9, { cloth: P.sand, seats: 1, pillows: [mt(0xf7c648, 0.95, { d: CLOTH })], arm: 0.17, ...o });
// 老式皮製單人椅：一格一格的扣子
export function clubChair(cloth = P.brownHide) {
  const k = sofa(1.0, 0.9, { seats: 1, cloth, pillows: [], arm: 0.19 });
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4 - r; i++) k.add(ball(0.011, 6, 4), tone(cloth, 0.6), (i - (3 - r) / 2) * 0.14, 0.76 - r * 0.13, -0.07 + r * 0.02);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) k.add(ball(0.007, 6, 4), P.brass, s * 0.4, 0.2 + i * 0.045, 0.447);
  return k;
}
export function table(w, d, h, { mat = P.wood, t = 0.045, legw = 0.065, shelf = 0, corner = 0.05, apron = 0.07, inset = 0.05 } = {}) {
  const k = new Kit();
  k.add(slab(rrect(w, d, corner, 4), t, 0.008, true), mat, 0, h - t / 2, 0, { rx: -HP });
  if (apron) { for (const s of [-1, 1]) { k.box(w - inset * 2 - legw, apron, 0.02, tone(mat, 0.9), 0, h - t - apron / 2, s * (d / 2 - inset - legw / 2)); k.box(0.02, apron, d - inset * 2 - legw, tone(mat, 0.9), s * (w / 2 - inset - legw / 2), h - t - apron / 2, 0); } }
  quad(w / 2 - inset - legw / 2, d / 2 - inset - legw / 2, (x, z) => k.add(lathe([[legw * 0.36, 0], [legw * 0.42, 0.02], [legw * 0.5, h - t]], 4, PI * 2, PI / 4), tone(mat, 0.95), x, 0, z, { sx: 1.3, sz: 1.3 }));
  if (shelf) k.box(w - inset * 2 - legw, 0.022, d - inset * 2 - legw, tone(mat, 0.92), 0, shelf, 0);
  return k;
}
const booksFlat = (k, x, y, z, cols, r) => cols.forEach((c, i) => k.box(0.2 + r() * 0.05, 0.022 + r() * 0.012, 0.15, mt(c, 0.7), x + (r() - 0.5) * 0.02, y + 0.015 + i * 0.03, z, { ry: (r() - 0.5) * 0.4, r: 0.004 }));
export function coffeeTable() {
  const k = table(1.2, 0.7, 0.4, { mat: P.honey, shelf: 0.13, corner: 0.06 }), r = seeded(3);
  booksFlat(k, 0.28, 0.142, 0.05, [0x7b8fa6, 0xd8b26a, 0xb0533c], r);
  k.box(0.34, 0.012, 0.24, mt(0xe9e4d8, 0.9), -0.24, 0.147, 0.02, { ry: 0.2 });
  // 桌上：炸雞盒、珍奶、遙控器、手機（茶壺和茶杯是可以拿的，另外放）
  chickenBox(k, 0.3, 0.4, -0.08, -0.3); boba(k, 0.06, 0.4, -0.2); boba(k, 0.5, 0.4, 0.16, 0x9fdc8f); k.box(0.14, 0.018, 0.045, P.dark, 0.16, 0.41, 0.2, { ry: 0.5, r: 0.006 }); k.box(0.08, 0.009, 0.16, P.black, -0.02, 0.405, 0.12, { ry: -0.4, r: 0.004 });
  return k;
}
export const boba = (k, x, y, z, c = 0xd9a46c) => {   // 珍珠奶茶
  k.add(lathe([[0, 0], [0.03, 0], [0.042, 0.13], [0, 0.13]], 14), mt(c, 0.2), x, y, z, { grad: [0x4a3026, 0.045, 0.02] }); k.add(lathe([[0.043, 0.128], [0.047, 0.132], [0.045, 0.142], [0, 0.144]], 14), P.white, x, y, z); k.add(tube([[0, 0.12, 0], [0.018, 0.22, 0.004]], 0.0065, 6), mt(0xf0705a, 0.4), x, y, z);
};
export const chickenBox = (k, x, y, z, ry = 0) => {   // 打開的炸雞盒
  const q = new Kit(), r = mt(0xfdf6e6, 0.8), s = mt(0xf0705a, 0.7); q.on(0.26, 0.012, 0.2, r); for (const e of [-1, 1]) { q.on(0.26, 0.06, 0.006, s, 0, 0, e * 0.1); q.on(0.006, 0.06, 0.2, s, e * 0.13, 0, 0); } q.box(0.26, 0.2, 0.006, s, 0, 0.15, -0.135, { rx: -0.35 }); q.box(0.22, 0.16, 0.004, r, 0, 0.15, -0.13, { rx: -0.35 });
  for (let i = 0; i < 5; i++) { const a = i * 1.3, X = Math.sin(a) * 0.065, Z = Math.cos(a) * 0.045, Y = 0.05 + (i > 2 ? 0.03 : 0); q.add(ball(0.042, 10, 7), mt([0xc9762e, 0xd98a3c, 0xb8641f][i % 3], 0.6, { d: SPECK }), X, Y, Z, { sx: 1.15, sy: 0.8 }); if (i % 2) q.add(tube([[X, Y, Z], [X + 0.06, Y + 0.05, Z + 0.02]], 0.009, 6), P.paper); }
  k.put(q, x, y, z, ry);
};
export const cup = (k, x, y, z, mat = P.celadon, s = 1) => k.add(lathe([[0, 0], [0.02, 0], [0.022, 0.004], [0.032, 0.03], [0.035, 0.05], [0.031, 0.05], [0.026, 0.02], [0, 0.014]], 10), mat, x, y, z, { s });
export function chair({ mat = P.wood, h = 0.45, back = 0.9, w = 0.42, seat = null, spindles = 4 } = {}) {   // 溫莎椅：背後一排細直條
  const k = new Kit(), d = w;
  k.add(slab(rrect(w, d, 0.07, 4), 0.032, 0.008, true), mat, 0, h - 0.016, 0, { rx: -HP });
  if (seat) k.add(soft(w - 0.05, 0.045, d - 0.05, 0.02, 2, 0.012), seat, 0, h + 0.012, 0.005);
  quad(w / 2 - 0.06, d / 2 - 0.06, (x, z) => leg(k, tone(mat, 0.94), x, z, x * 1.24, z * 1.24, h - 0.02, 0.021, 0.013));
  for (const s of [-1, 1]) k.add(tube([[s * (w / 2 - 0.045), 0.17, -d / 2 + 0.05], [s * (w / 2 - 0.045), 0.17, d / 2 - 0.05]], 0.01, 6), tone(mat, 0.9));
  k.add(tube([[-w / 2 + 0.05, 0.17, 0], [w / 2 - 0.05, 0.17, 0]], 0.01, 6), tone(mat, 0.9));
  const by = back - h;
  for (const s of [-1, 1]) k.add(tube([[s * (w / 2 - 0.035), h - 0.01, -d / 2 + 0.045], [s * (w / 2 - 0.02), h + by * 0.96, -d / 2 - 0.045]], 0.0145, 6), mat);
  for (let i = 0; i < spindles; i++) { const x = (i - (spindles - 1) / 2) * (w - 0.12) / (spindles - 0.4); k.add(tube([[x, h - 0.01, -d / 2 + 0.045], [x * 1.05, h + by * 0.93, -d / 2 - 0.042]], 0.0085, 6), tone(mat, 0.92)); }
  k.add(slab([[-w / 2 - 0.005, 0], [w / 2 + 0.005, 0], [w / 2 - 0.004, 0.07], [w * 0.25, 0.092], [0, 0.098], [-w * 0.25, 0.092], [-w / 2 + 0.004, 0.07]], 0.022, 0.006, false), mat, 0, h + by - 0.09, -d / 2 - 0.044, { rx: -0.12 });
  return k;
}
export function stool(h = 0.44, r = 0.165, mat = P.lightWood) {
  const k = new Kit();
  k.add(lathe([[0, h - 0.045], [r * 0.86, h - 0.045], [r * 0.98, h - 0.03], [r, h - 0.014], [r * 0.94, h - 0.002], [r * 0.5, h - 0.006], [0, h - 0.007]], 18), mat);
  const n = 4;
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + PI / 4, x = Math.sin(a), z = Math.cos(a); leg(k, tone(mat, 0.92), x * r * 0.62, z * r * 0.62, x * r * 1.02, z * r * 1.02, h - 0.04, 0.017, 0.012); }
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + PI / 4, b = a + HP, f = r * 0.86, y = h * (i % 2 ? 0.34 : 0.42); k.add(tube([[Math.sin(a) * f, y, Math.cos(a) * f], [Math.sin(b) * f, y, Math.cos(b) * f]], 0.008, 6), tone(mat, 0.85)); }
  return k;
}
export function bench(w, h, d, mat = P.wood, cushion = null) {
  const k = new Kit(), n = 4;
  for (let i = 0; i < n; i++) k.box(w, 0.034, d / n - 0.012, tone(mat, 0.95 + (i % 2) * 0.09), 0, h - 0.017, -d / 2 + (i + 0.5) * d / n, { r: 0.008 });
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.16);
    for (const z of [-1, 1]) post(k, tone(mat, 0.85), x, z * (d / 2 - 0.05), 0.055, h - 0.034);
    k.box(0.045, 0.06, d - 0.06, tone(mat, 0.85), x, h - 0.066, 0); k.box(0.035, 0.035, d - 0.12, tone(mat, 0.8), x, 0.12, 0);
  }
  k.box(w - 0.34, 0.03, 0.03, tone(mat, 0.8), 0, 0.12, 0);
  if (cushion) k.add(soft(w - 0.04, 0.06, d - 0.03, 0.028, 2, 0.012), cushion, 0, h + 0.03, 0);
  return k;
}

// ====================================================================
// 櫃子
// ====================================================================
// 通用櫃體：cols＝幾扇門，drawers＝上排抽屜，腳高 foot
export function cabinet(w, h, d, { mat = P.wood, cols = 2, drawers = true, foot = 0.07, top = 0.03, over = 0.02, brass = P.metal, inner } = {}) {
  const k = new Kit(), bh = h - foot - top, dk = tone(mat, 0.82), dh = drawers ? Math.min(0.17, bh * 0.28) : 0;
  k.on(w - 0.03, bh, d - 0.03, dk, 0, foot, -0.006, { r: 0.006 });
  k.on(w + over, top, d + 0.012, mat, 0, h - top, 0.002, { r: 0.009 });
  k.on(w - 0.05, foot * 0.7, d - 0.07, tone(mat, 0.62), 0, foot * 0.3, -0.01);
  quad(w / 2 - 0.045, d / 2 - 0.05, (x, z) => k.on(0.06, foot, 0.06, tone(mat, 0.75), x, 0, z, { r: 0.012 }));
  const cw = (w - 0.05) / cols, fz = d / 2 - 0.021;
  for (let i = 0; i < cols; i++) {
    const x = -w / 2 + 0.025 + cw * (i + 0.5);
    if (dh) drawer(k, cw - 0.014, dh - 0.012, x, h - top - dh / 2 - 0.004, fz, mat, { brass });
    const ph = bh - dh - 0.012;
    panel(k, cw - 0.014, ph, x, foot + ph / 2 + 0.004, fz, mat, { inner });
    knob(k, x + (i % 2 ? -1 : 1) * (cw / 2 - 0.05), foot + ph * 0.62, fz + 0.018, 0.012, brass);
  }
  return k;
}
export function drawers(w, h, d, { mat = P.lightWood, rows = 3, cols = 1, foot = 0.06 } = {}) {
  const k = new Kit(), top = 0.028, bh = h - foot - top, rh = bh / rows, cw = (w - 0.05) / cols;
  k.on(w - 0.03, bh, d - 0.03, tone(mat, 0.78), 0, foot, -0.006, { r: 0.006 });
  k.on(w + 0.02, top, d + 0.012, mat, 0, h - top, 0.002, { r: 0.009 });
  quad(w / 2 - 0.045, d / 2 - 0.05, (x, z) => k.on(0.055, foot, 0.055, tone(mat, 0.75), x, 0, z, { r: 0.01 }));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = -w / 2 + 0.025 + cw * (c + 0.5), y = foot + rh * (r + 0.5), fz = d / 2 - 0.021;
    k.box(cw - 0.014, rh - 0.014, 0.02, mat, x, y, fz + 0.01, { r: 0.007, grain: 0 });
    k.box(cw - 0.07, rh - 0.07, 0.008, tone(mat, 1.05), x, y, fz + 0.021, { r: 0.003, grain: 0 });
    for (const s of cw > 0.6 ? [-1, 1] : [0]) pull(k, x + s * cw * 0.26, y, fz + 0.024, 0.1);
  }
  return k;
}
export function tvCabinet() {
  const k = new Kit(), w = 3.0, h = 0.5, d = 0.5, m = P.lightWood, fz = d / 2 - 0.02;
  k.on(w - 0.04, 0.355, 0.03, tone(m, 0.55), 0, 0.11, -d / 2 + 0.03);
  k.on(w + 0.02, 0.032, d + 0.01, m, 0, h - 0.032, 0, { r: 0.01 }); k.on(w - 0.04, 0.026, d - 0.03, tone(m, 0.85), 0, 0.1, 0);
  for (const x of [-1.47, -0.72, 0.72, 1.47]) k.on(0.028, 0.35, d - 0.03, tone(m, 0.88), x, 0.12, 0, { grain: 1 });
  k.on(1.42, 0.02, d - 0.05, tone(m, 0.85), 0, 0.27, 0);
  for (const s of [-1, 1]) for (const q of [-1, 1]) {
    panel(k, 0.355, 0.335, s * 1.095 + q * 0.18, 0.295, fz, m);
    knob(k, s * 1.095 + q * 0.035, 0.3, fz + 0.018, 0.011);
  }
  for (const s of [-1, 1]) drawer(k, 0.7, 0.135, s * 0.355, 0.195, fz, m);
  k.on(0.42, 0.055, 0.26, P.black, -0.42, 0.29, 0.02); k.box(0.05, 0.006, 0.004, mt(0x4ade80, 0.4, { e: 1 }), -0.3, 0.31, 0.152);
  k.on(0.3, 0.04, 0.22, P.dark, 0.02, 0.29, 0.03);
  for (let i = 0; i < 7; i++) k.on(0.022, 0.13 + (i % 3) * 0.012, 0.13, mt([0xb0533c, 0x3f6d8c, 0xd8b26a, 0x4d7a52, 0x8c4a6b, 0xe5dcc8, 0x2f4858][i], 0.6), 0.38 + i * 0.027, 0.29, 0.05, { r: 0.003 });
  quad(w / 2 - 0.12, d / 2 - 0.07, (x, z) => k.add(cyl(0.02, 0.03, 0.1, 8), tone(m, 0.75), x, 0, z));
  k.add(cyl(0.025, 0.03, 0.1, 8), tone(m, 0.75), 0, 0, 0.1);
  return k;
}
// 電視外框和底座（螢幕另外做，留言牆要貼在上面）；原點在螢幕中心
export function tvFrame(w = 3.4, h = 1.9) {
  const k = new Kit(), b = 0.035;
  for (const s of [-1, 1]) { k.box(b, h + b * 2, 0.085, P.black, s * (w + b) / 2, 0, 0, { r: 0.012 }); k.box(w, b, 0.085, P.black, 0, s * (h + b) / 2, 0, { r: 0.012 }); }
  k.add(soft(w * 0.72, h * 0.62, 0.12, 0.05, 2), P.dark, 0, -0.06, -0.06);
  k.box(0.34, 0.2, 0.05, P.black, 0, -h / 2 - 0.08, -0.02, { r: 0.015 });
  k.add(slab(rrect(1.1, 0.36, 0.08, 4), 0.022, 0.006, true), P.black, 0, -h / 2 - 0.12, 0, { rx: -HP });
  k.box(0.045, 0.01, 0.006, mt(0xff5030, 0.4, { e: 1.2 }), w / 2 - 0.1, -h / 2 - b / 2, 0.044);
  return k;
}
const BOOKC = [0x9c2f2a, 0x24507e, 0x2f6b46, 0xc98a2b, 0x5b3a6e, 0xe3d6bb, 0x1f3344, 0xb5562f, 0x6f8a93, 0x7a1f34, 0x3c3a38, 0xd9b45c];
export function bookcase(w = 2.4, h = 2.2, d = 0.45, seed = 1, mat = P.darkWood) {
  const k = new Kit(), r = seeded(seed), rows = 5, y0 = 0.12, rh = (h - y0 - 0.09) / rows, cols = 3, cw = (w - 0.09) / cols;
  k.on(w - 0.02, h - 0.06, 0.02, tone(mat, 0.6), 0, 0.03, -d / 2 + 0.02);
  for (let c = 0; c <= cols; c++) k.on(0.03, h - 0.09, d - 0.03, mat, -w / 2 + 0.03 + c * cw + (c === cols ? 0 : 0), 0.05, 0, { grain: 1 });
  k.on(w, 0.12, d, tone(mat, 0.85), 0, 0, 0, { r: 0.01 });
  k.on(w + 0.05, 0.03, d + 0.04, mat, 0, h - 0.03, 0.01, { r: 0.01 }); k.on(w + 0.02, 0.045, d + 0.015, tone(mat, 0.9), 0, h - 0.075, 0.004, { r: 0.012 });
  for (let y = 1; y < rows; y++) k.on(w - 0.06, 0.024, d - 0.04, mat, 0, y0 + y * rh - 0.012, 0);
  for (let y = 0; y < rows; y++) for (let c = 0; c < cols; c++) {
    const x0 = -w / 2 + 0.05 + c * cw, x1 = x0 + cw - 0.04, yb = y0 + y * rh + 0.012, max = rh - 0.05;
    let x = x0 + 0.012;
    const gap = r() < 0.35 ? x0 + cw * (0.45 + r() * 0.2) : 9;
    while (x < x1 - 0.03) {
      if (x > gap && x < gap + 0.02) {
        const kind = r();
        if (kind < 0.4) { booksFlat(k, x + 0.13, yb, 0.03, [BOOKC[(r() * 12) | 0], BOOKC[(r() * 12) | 0], BOOKC[(r() * 12) | 0]], r); }
        else if (kind < 0.7) k.add(lathe([[0, 0], [0.04, 0], [0.065, 0.06], [0.05, 0.13], [0.022, 0.16], [0.03, 0.19], [0, 0.19]], 12), kind < 0.55 ? P.celadon : P.blueGlaze, x + 0.12, yb, 0.04);
        else { k.add(cyl(0.045, 0.045, 0.012, 12), P.brass, x + 0.12, yb, 0.05); k.add(ball(0.06, 14, 10), mt(0x4f86a8, 0.35), x + 0.12, yb + 0.1, 0.05); k.add(tube(Array.from({ length: 9 }, (_, i) => [Math.sin(i / 8 * PI) * 0.07, -Math.cos(i / 8 * PI) * 0.07, 0]), 0.004, 5), P.brass, x + 0.12, yb + 0.1, 0.05); }
        x += 0.27; continue;
      }
      const bw = 0.02 + r() * 0.028, bh = max * (0.66 + r() * 0.32), lean = r() < 0.06 ? 0.16 : 0;
      const col = mt(BOOKC[(r() * 12) | 0], 0.62);
      k.on(bw, bh, 0.19 + r() * 0.05, col, x + bw / 2, yb, 0.06, { r: 0.004, rz: lean });
      if (r() < 0.55) k.on(bw * 1.03, 0.012, 0.003, mt(0xe9c46a, 0.5), x + bw / 2, yb + bh * 0.76, 0.17, { r: 0.0005 });
      x += bw + 0.002 + lean * 0.09;
    }
  }
  return k;
}
export function wardrobe(w = 2.4, h = 2.2, d = 0.6, mat = P.wood, doors = 4) {
  const k = new Kit(), foot = 0.09, top = 0.1, bh = h - foot - top;
  k.on(w - 0.03, bh, d - 0.04, tone(mat, 0.8), 0, foot, -0.01, { r: 0.008, grain: 1 });
  k.on(w + 0.06, 0.035, d + 0.05, mat, 0, h - 0.035, 0.01, { r: 0.012 }); k.on(w + 0.02, 0.05, d + 0.015, tone(mat, 0.9), 0, h - 0.085, 0.003, { r: 0.016 });
  k.on(w - 0.01, foot, d - 0.03, tone(mat, 0.7), 0, 0, -0.005, { r: 0.012 });
  const dh = 0.22, cw = (w - 0.05) / doors, fz = d / 2 - 0.03;
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + 0.025 + cw * (i + 0.5), ph = bh - dh - 0.02, y = foot + dh + ph / 2 + 0.01;
    panel(k, cw - 0.012, ph, x, y, fz, mat, { f: 0.06, t: 0.022, raise: false });
    k.add(slab([[-cw / 2 + 0.09, -ph / 2 + 0.09], [cw / 2 - 0.09, -ph / 2 + 0.09], [cw / 2 - 0.09, ph / 2 - 0.2], [cw * 0.2, ph / 2 - 0.12], [0, ph / 2 - 0.095], [-cw * 0.2, ph / 2 - 0.12], [-cw / 2 + 0.09, ph / 2 - 0.2]], 0.018, 0.007), mat, x, y, fz + 0.012);
    pull(k, x + (i % 2 ? -1 : 1) * (cw / 2 - 0.045), y - 0.05, fz + 0.022, 0.15, P.brass, true);
  }
  for (let i = 0, n = Math.ceil(doors / 2); i < n; i++) { const dw = (w - 0.05) / n; drawer(k, dw - 0.012, dh - 0.012, -w / 2 + 0.025 + dw * (i + 0.5), foot + dh / 2, fz, mat); }
  return k;
}
export function nightstand(mat = P.wood) {
  const k = new Kit(), w = 0.5, h = 0.5;
  k.on(w + 0.015, 0.026, w + 0.01, mat, 0, h - 0.026, 0, { r: 0.008 });
  for (const s of [-1, 1]) k.on(0.022, 0.4, w - 0.03, tone(mat, 0.88), s * 0.228, 0.075, -0.004, { grain: 1 });
  k.on(0.45, 0.4, 0.016, tone(mat, 0.6), 0, 0.075, -0.225); k.on(0.45, 0.02, 0.46, tone(mat, 0.86), 0, 0.075, 0); k.on(0.45, 0.02, 0.46, tone(mat, 0.86), 0, 0.29, 0);
  drawer(k, 0.44, 0.15, 0, 0.392, 0.222, mat);
  quad(0.21, 0.2, (x, z) => k.add(cyl(0.014, 0.022, 0.08, 8), tone(mat, 0.75), x, 0, z));
  booksFlat(k, -0.03, 0.095, 0.05, [0x44607a, 0xb98645], seeded(5));
  return k;
}
export function shoeCabinet(w = 1.7, h = 1.0, d = 0.5) {   // 百葉門鞋櫃
  const k = cabinet(w, h, d, { mat: P.wood, cols: 3, drawers: false }), cw = (w - 0.05) / 3;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) k.box(cw - 0.13, 0.05, 0.01, tone(P.wood, 1.08), -w / 2 + 0.025 + cw * (i + 0.5), 0.2 + j * 0.077, d / 2 - 0.004, { rx: -0.42, r: 0.003 });
  return k;
}

// ====================================================================
// 神明桌、鋼琴、魚缸、麻將、燈
// ====================================================================
export const candleLamp = (k, x, y, z, s = 1) => {   // 紅蓮花燭燈
  k.add(lathe([[0, 0], [0.045, 0], [0.045, 0.008], [0.014, 0.022], [0.012, 0.07], [0.03, 0.086], [0.034, 0.096], [0, 0.096]], 12), P.brass, x, y, z, { s });
  k.add(lathe([[0, 0], [0.026, 0.006], [0.036, 0.035], [0.028, 0.075], [0.008, 0.112], [0, 0.118]], 10), P.redGlow, x, y + 0.094 * s, z, { s, grad: [0xffb070, 0.03, 0.11] });
};
export const burner = (k, x, y, z, s = 1, sticks = 3) => {   // 香爐：三隻腳、兩個耳朵、滿滿的香灰
  k.add(lathe([[0, 0.024], [0.05, 0.026], [0.085, 0.05], [0.092, 0.08], [0.076, 0.1], [0.088, 0.114], [0.09, 0.122], [0.076, 0.122], [0.07, 0.108], [0, 0.108]], 18), P.brass, x, y, z, { s });
  k.add(cyl(0.071, 0.071, 0.004, 14, 0), mt(0xb7ada0, 1, { d: SPECK }), x, y + 0.108 * s, z, { s });
  for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; k.add(cyl(0.01, 0.017, 0.032, 7), P.brass, x + Math.sin(a) * 0.055 * s, y, z + Math.cos(a) * 0.055 * s, { s }); }
  for (const q of [-1, 1]) k.add(tube([[0.08, 0.09, 0], [0.115, 0.1, 0], [0.115, 0.135, 0], [0.088, 0.13, 0]], 0.007, 6, { curve: true }), P.brass, x, y, z, { s, ry: q > 0 ? HP : -HP });
  for (let i = 0; i < sticks; i++) {
    const q = i - (sticks - 1) / 2, h = 0.25 - Math.abs(q) * 0.02;
    k.add(tube([[q * 0.012, 0.1, 0], [q * 0.05, 0.1 + h, q * 0.012]], 0.0032, 4), mt(0xa8432e, 0.9), x, y, z, { s });
    k.add(ball(0.0055, 6, 4), mt(0xff7a30, 0.5, { e: 2 }), x + q * 0.05 * s, y + (0.1 + h) * s, z + q * 0.012 * s, { s });
  }
};
export const fruitPlate = (k, x, y, z, s = 1, cols = [0xf08a24, 0xf08a24, 0xf08a24, 0xf49a33]) => {
  k.add(lathe([[0, 0], [0.05, 0], [0.035, 0.012], [0.03, 0.035], [0.085, 0.055], [0.1, 0.066], [0.082, 0.062], [0, 0.05]], 16), P.white, x, y, z, { s });
  cols.forEach((c, i) => {
    const top = i === 3, a = i / 3 * PI * 2, q = top ? 0 : 0.036;
    k.add(ball(0.037, 10, 8), mt(c, 0.45, { d: SPECK }), x + Math.sin(a) * q * s, y + (top ? 0.146 : 0.094) * s, z + Math.cos(a) * q * s, { s });
    k.add(cyl(0.004, 0.003, 0.008, 5, 0), P.leafDeep, x + Math.sin(a) * q * s, y + (top ? 0.181 : 0.129) * s, z + Math.cos(a) * q * s, { s });
  });
};
// 金身：蓮花座上端坐的神像
export function deity(k, x, y, z, s = 1) {
  const g = P.gold, g2 = tone(P.gold, 0.82);
  k.add(lathe([[0, 0], [0.15, 0], [0.155, 0.02], [0.12, 0.034], [0.112, 0.05], [0.14, 0.07], [0.15, 0.085], [0, 0.085]], 18), P.redWood, x, y, z, { s });
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; k.add(soft(0.062, 0.07, 0.03, 0.014, 1), g, x + Math.sin(a) * 0.137 * s, y + 0.075 * s, z + Math.cos(a) * 0.137 * s, { s, ry: a, rx: 0.5 }); }
  k.add(lathe([[0, 0.08], [0.15, 0.085], [0.165, 0.12], [0.14, 0.17], [0.1, 0.23], [0.092, 0.3], [0.1, 0.345], [0.075, 0.385], [0.035, 0.4], [0, 0.4]], 16), g, x, y, z, { s, sz: s * 0.8 });
  for (const q of [-1, 1]) {
    k.add(soft(0.15, 0.07, 0.13, 0.033, 2), g, x + q * 0.085 * s, y + 0.125 * s, z + 0.075 * s, { s, ry: q * 0.5 });
    k.add(tube([[q * 0.095, 0.35, 0], [q * 0.142, 0.27, 0.03], [q * 0.105, 0.205, 0.1], [q * 0.025, 0.2, 0.13]], t => 0.036 - t * 0.012, 8, { curve: true }), g2, x, y, z, { s });
  }
  k.add(ball(0.024, 8, 6), mt(0xf4d9a8, 0.4), x, y + 0.205 * s, z + 0.135 * s, { s });
  k.add(ball(0.066, 14, 10, 0, 1, 0.075), mt(0xf6d27a, 0.32, { m: 0.6, e: 0.08 }), x, y + 0.455 * s, z, { s });
  // 臉上只有眼睛，不做鬍子和嘴巴：遠看會像長鼻子
  for (const q of [-1, 1]) k.add(ball(0.0065, 6, 4), P.black, x + q * 0.024 * s, y + 0.462 * s, z + 0.061 * s, { s });
  // 冠帽
  k.add(lathe([[0.066, 0.485], [0.074, 0.5], [0.07, 0.53], [0.05, 0.56], [0.018, 0.575], [0, 0.6]], 14), g, x, y, z, { s });
  k.box(0.018, 0.024, 0.012, mt(0xe04030, 0.2, { e: 0.3 }), x, y + 0.52 * s, z + 0.07 * s, { s });
  for (const q of [-1, 1]) k.add(slab([[0, 0], [0.1, 0.018], [0.12, 0.034], [0.09, 0.042], [0, 0.022]], 0.008, 0.002), g2, x, y + 0.51 * s, z - 0.03 * s, { s, sx: q * s });
}
export function shrine() {
  const k = new Kit(), w = 1.9, h = 1.05, d = 0.75, m = P.redWood, dp = P.redDeep, au = P.gold;
  // 下桌：翹頭案
  k.on(w - 0.16, 0.78, d - 0.12, dp, 0, 0.16, -0.02, { r: 0.01 });
  k.on(w - 0.02, 0.045, d, m, 0, h - 0.045, 0, { r: 0.012 }); k.on(w - 0.1, 0.05, d - 0.05, dp, 0, h - 0.095, 0, { r: 0.016 });
  for (const s of [-1, 1]) k.add(slab([[0, 0], [0.09, 0.012], [0.12, 0.05], [0.105, 0.075], [0.07, 0.045], [0, 0.03]], d, 0.006, true), m, s * (w / 2 - 0.06), h - 0.032, 0, { sx: s });
  quad(w / 2 - 0.12, d / 2 - 0.1, (x, z) => {
    k.on(0.085, 0.8, 0.085, m, x, 0.14, z, { r: 0.014, grain: 1 });
    k.add(slab([[-0.05, 0], [0.075, 0], [0.085, 0.03], [0.05, 0.07], [0.045, 0.15], [-0.04, 0.15]], 0.085, 0.01, true), m, x, 0, z, { sx: Math.sign(x) });
  });
  const fz = d / 2 - 0.08;
  for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.5; drawer(k, 0.47, 0.13, x, 0.84, fz, m, { brass: au }); }
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.375; panel(k, 0.355, 0.52, x, 0.49, fz, m, { inner: dp, raise: false });
    k.add(lathe([[0.078, 0], [0.078, 0.006], [0.07, 0.012], [0, 0.012]], 16), au, x, 0.52, fz + 0.008, { rx: HP });
    for (let j = 0; j < 6; j++) { const a = j / 6 * PI * 2; k.add(ball(0.022, 6, 4), dp, x + Math.sin(a) * 0.04, 0.52 + Math.cos(a) * 0.04, fz + 0.018, { sz: 0.4 }); }
    k.add(ball(0.018, 8, 5), m, x, 0.52, fz + 0.02, { sz: 0.5 });
  }
  k.add(slab([[-0.78, 0.09], [0.78, 0.09], [0.78, 0.02], [0.6, 0.045], [0.45, 0.0], [0.25, 0.04], [0, 0.0], [-0.25, 0.04], [-0.45, 0.0], [-0.6, 0.045], [-0.78, 0.02]], 0.02, 0.005), m, 0, 0.15, fz + 0.01);
  // 上層神龕
  const y0 = h, nh = 1.28, nz = -0.17, nw = 1.36;
  k.on(nw, nh, 0.04, dp, 0, y0, -d / 2 + 0.04); k.on(nw + 0.06, 0.05, 0.42, m, 0, y0, nz, { r: 0.012 });
  k.add(slab(rrect(nw - 0.1, nh - 0.24, 0.02, 2), 0.012, 0.003), mt(0xd98a2c, 0.5, { e: 0.16 }), 0, y0 + 0.62, -d / 2 + 0.066);
  for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2; k.add(slab([[-0.012, 0.25], [0.012, 0.25], [0.022, 0.41], [0, 0.45], [-0.022, 0.41]], 0.006, 0.002), mt(0xffd980, 0.4, { m: 0.5, e: 0.5 }), 0, y0 + 0.6, -d / 2 + 0.078, { rz: a }); }
  k.add(lathe([[0.255, 0], [0.24, 0.008], [0, 0.008]], 28), mt(0xffe9b0, 0.5, { e: 0.75 }), 0, y0 + 0.6, -d / 2 + 0.08, { rx: HP });
  for (const s of [-1, 1]) {
    k.add(lathe([[0.045, 0.05], [0.05, 0.07], [0.034, 0.1], [0.032, nh - 0.2], [0.048, nh - 0.16], [0.045, nh - 0.12]], 12), m, s * (nw / 2 - 0.06), y0, nz + 0.17);
    for (const yy of [0.12, 0.62, nh - 0.22]) k.add(lathe([[0.034, 0], [0.043, 0.012], [0.034, 0.024]], 12), au, s * (nw / 2 - 0.06), y0 + yy, nz + 0.17);
    k.on(0.03, nh - 0.12, 0.34, tone(m, 0.85), s * (nw / 2 - 0.015), y0, nz - 0.01, { grain: 1 });
  }
  // 雕花門楣、翹脊的頂
  const lace = [[-0.62, 0.17], [0.62, 0.17]]; for (let i = 24; i >= 0; i--) { const x = -0.62 + i / 24 * 1.24; lace.push([x, 0.05 + 0.045 * Math.abs(Math.sin(i / 24 * PI * 6)) + 0.06 * (1 - Math.cos((i / 24 - 0.5) * PI * 2) * 0.5 - 0.5) * -1]); }
  k.add(slab(lace.map(([x, y]) => [x, Math.max(0, y)]), 0.018, 0.004), au, 0, y0 + nh - 0.3, nz + 0.18);
  k.on(nw + 0.1, 0.07, 0.46, m, 0, y0 + nh - 0.13, nz, { r: 0.014 });
  k.add(slab([[-0.86, 0.1], [-0.8, 0.045], [-0.55, 0.0], [0.55, 0.0], [0.8, 0.045], [0.86, 0.1], [0.74, 0.115], [0.5, 0.085], [-0.5, 0.085], [-0.74, 0.115]], 0.5, 0.01), dp, 0, y0 + nh - 0.06, nz + 0.005);
  for (const s of [-1, 1]) k.add(ball(0.022, 8, 6), au, s * 0.82, y0 + nh + 0.055, nz + 0.24);
  k.add(lathe([[0, 0], [0.03, 0.01], [0.04, 0.035], [0.02, 0.06], [0, 0.09]], 10), au, 0, y0 + nh + 0.02, nz);
  deity(k, 0, y0 + 0.05, nz - 0.02, 1.18);
  // 供桌上的東西
  burner(k, 0, h, 0.2, 1.15);
  for (const s of [-1, 1]) { candleLamp(k, s * 0.62, h, 0.12, 1.35); fruitPlate(k, s * 0.34, h, 0.16, 1.05, s > 0 ? undefined : [0xd94436, 0xd94436, 0xe0553f, 0xd94436]); flowers(k, s * 0.82, h, 0.02, s); }
  for (let i = -1; i <= 1; i++) cup(k, i * 0.085, h, 0.315, P.white, 0.72);
  return k;
}
export const flowers = (k, x, y, z, side = 1, vase = P.blueGlaze) => {
  k.add(lathe([[0, 0], [0.032, 0], [0.05, 0.05], [0.036, 0.11], [0.022, 0.13], [0.032, 0.15], [0.022, 0.148], [0, 0.12]], 12), vase, x, y, z);
  const r = seeded(9 + side);
  for (let i = 0; i < 5; i++) {
    const a = r() * PI * 2, o = 0.03 + r() * 0.055, h = 0.21 + r() * 0.12, px = x + Math.sin(a) * o, pz = z + Math.cos(a) * o;
    k.add(tube([[x, y + 0.13, z], [px, y + h, pz]], 0.003, 4), P.leafDeep);
    k.add(blossom(0.042, 6), mt([0xf4c53a, 0xe8486a, 0xf7f1e4][i % 3], 0.8), px, y + h, pz, { ry: a, rx: o * 5 });
  }
  for (let i = 0; i < 4; i++) k.add(leaf(0.13, 0.035, 0.7, { seg: 3 }), P.leaf, x, y + 0.14, z, { ry: i * 1.6 + side, rx: -0.9 });
};
export function piano() {
  const k = new Kit(), b = P.black, w = 1.5;   // 正面朝 +Z，深 0.6，琴鍵伸出來
  k.on(w, 1.2, 0.36, b, 0, 0.02, -0.12, { r: 0.012 }); k.on(w + 0.04, 0.03, 0.42, b, 0, 1.22, -0.11, { r: 0.01 });
  for (const s of [-1, 1]) {
    k.on(0.06, 1.2, 0.42, b, s * (w / 2 - 0.02), 0, -0.09, { r: 0.012 }); k.on(0.07, 0.17, 0.34, b, s * (w / 2 - 0.025), 0.62, 0.24, { r: 0.02 });
    k.add(lathe([[0.03, 0], [0.032, 0.04], [0.02, 0.07], [0.026, 0.3], [0.036, 0.52], [0.026, 0.58], [0.034, 0.62]], 10), b, s * (w / 2 - 0.05), 0, 0.33); k.on(0.09, 0.05, 0.5, b, s * (w / 2 - 0.05), 0, 0.12, { r: 0.012 });
  }
  k.on(w - 0.1, 0.055, 0.32, b, 0, 0.63, 0.23, { r: 0.01 }); k.on(w - 0.14, 0.34, 0.014, mt(0x26272b, 0.12), 0, 0.84, 0.07, { rx: -0.09 }); k.on(w - 0.2, 0.42, 0.014, mt(0x26272b, 0.12), 0, 0.12, 0.066);
  k.on(w - 0.14, 0.014, 0.05, mt(0x7d1c1c, 0.9), 0, 0.7, 0.115);
  const n = 36, kw = (w - 0.17) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.085 + kw * (i + 0.5);
    k.on(kw - 0.0018, 0.022, 0.155, P.white, x, 0.684, 0.225, { r: 0.002 });
    if (![2, 6].includes(i % 7) && i < n - 1) k.on(kw * 0.52, 0.018, 0.095, b, x + kw / 2, 0.704, 0.196, { r: 0.003 });
  }
  k.on(0.52, 0.012, 0.045, b, 0, 0.92, 0.1); k.add(sheet(0.23, 0.3), mt(0xf6f1e3, 0.9), -0.118, 1.07, 0.085, { rx: -0.16, ry: 0.06 }); k.add(sheet(0.23, 0.3), mt(0xf6f1e3, 0.9), 0.118, 1.07, 0.085, { rx: -0.16, ry: -0.06 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.add(sheet(0.17, 0.012), mt(0x6b6460, 0.9), s * 0.118, 0.96 + i * 0.042, 0.073 + i * 0.0066 * -1 + 0.034, { rx: -0.16 });
  for (let i = -1; i <= 1; i++) k.on(0.028, 0.012, 0.1, P.brass, i * 0.075, 0.05, 0.13, { r: 0.005 });
  booksFlat(k, -0.45, 1.25, -0.1, [0x2f6b46, 0xb0533c, 0xe3d6bb], seeded(8));
  // 節拍器
  k.add(lathe([[0.07, 0], [0.066, 0.02], [0.028, 0.2], [0, 0.215]], 4, PI * 2, PI / 4), P.wood, 0.5, 1.25, -0.1); k.on(0.006, 0.15, 0.004, P.brass, 0.5, 1.28, -0.045, { rx: -0.2 });
  return k;
}
export function pianoBench() { const k = table(0.7, 0.4, 0.42, { mat: dye(P.wood, 0x232326), t: 0.04, legw: 0.05, corner: 0.02 }); k.add(soft(0.66, 0.07, 0.36, 0.03, 2, 0.014), mt(0x3a3634, 0.5, { d: SPECK }), 0, 0.445, 0); return k; }
export function fishTankBody() {
  const k = new Kit(), w = 1.0, d = 0.3, r = seeded(21);
  k.on(w, 0.03, d, P.black, 0, 0, 0, { r: 0.006 }); k.on(w, 0.035, d, P.black, 0, 0.385, 0, { r: 0.006 });
  quad(w / 2 - 0.008, d / 2 - 0.008, (x, z) => k.on(0.012, 0.36, 0.012, P.black, x, 0.03, z, { r: 0.002 }));
  k.on(w - 0.03, 0.045, d - 0.03, mt(0xd9c79c, 1, { d: SPECK }), 0, 0.03, 0);
  k.on(w - 0.03, 0.33, 0.004, mt(0x2f7f9e, 0.6, { e: 0.22 }), 0, 0.05, -d / 2 + 0.02, { grad: [0x7fd0e6, -0.16, 0.16] });
  for (const [x, z, s] of [[-0.3, -0.04, 1], [0.12, 0.03, 0.7], [0.33, -0.03, 0.85]]) k.add(ball(0.055, 8, 6), mt(0x7d7468, 0.9, { d: SPECK }), x, 0.08, z, { sx: s * 1.3, sy: s * 0.8, sz: s });
  for (let i = 0; i < 9; i++) { const x = -0.44 + i * 0.105 + r() * 0.03, z = -0.07 + r() * 0.05, h = 0.12 + r() * 0.12; for (let j = 0; j < 4; j++) k.add(leaf(h, 0.024, 0.35 + r() * 0.3, { seg: 3 }), i % 2 ? P.leafLight : P.leaf, x, 0.07, z, { ry: r() * 6, rx: -1.3 }); }
  k.on(w - 0.1, 0.012, 0.05, mt(0xe8fbff, 0.4, { e: 1.4 }), 0, 0.37, 0);
  return k;
}
export function mahjongTable() {
  const k = new Kit(), s = 0.98, m = P.wood;
  k.on(s - 0.1, 0.02, s - 0.1, P.felt, 0, 0.752, 0);
  for (const q of [-1, 1]) { k.box(s, 0.06, 0.075, m, 0, 0.745, q * (s / 2 - 0.0375), { r: 0.012 }); k.box(0.075, 0.06, s - 0.15, m, q * (s / 2 - 0.0375), 0.745, 0, { r: 0.012 }); }
  k.on(s - 0.06, 0.1, s - 0.06, tone(m, 0.82), 0, 0.62, 0, { r: 0.008 });
  for (let i = 0; i < 4; i++) { const a = i * HP; k.box(0.3, 0.07, 0.012, tone(m, 1.05), Math.sin(a) * (s / 2 - 0.028), 0.67, Math.cos(a) * (s / 2 - 0.028), { ry: a }); k.add(ball(0.012, 8, 6), P.brass, Math.sin(a) * (s / 2 - 0.012), 0.67, Math.cos(a) * (s / 2 - 0.012)); }
  quad(0.42, 0.42, (x, z) => { k.add(lathe([[0.022, 0], [0.032, 0.03], [0.026, 0.06], [0.036, 0.55], [0.036, 0.64]], 4, PI * 2, PI / 4), tone(m, 0.9), x, 0, z, { s: 1.25, sy: 1 }); });
  k.add(ball(0.009, 6, 4), P.white, 0.04, 0.78, 0.05); k.add(ball(0.009, 6, 4), P.white, -0.02, 0.78, 0.02);
  return k;
}
export function floorLamp() {
  const k = new Kit();
  k.add(lathe([[0, 0], [0.15, 0], [0.155, 0.012], [0.13, 0.026], [0.03, 0.036], [0.014, 0.06], [0.012, 1.44], [0, 1.44]], 16), P.metal);
  k.add(lathe([[0.012, 0.7], [0.026, 0.72], [0.012, 0.74]], 10), P.brass);
  k.add(lathe([[0.238, 1.42], [0.242, 1.43], [0.17, 1.74], [0.166, 1.74]], 20), mt(0xffe3ad, 0.9, { d: CLOTH, e: 0.95, lamp: 1 }), 0, 0, 0, { grad: [0xfff0cc, 1.42, 1.6] });
  k.add(lathe([[0.17, 1.735], [0.23, 1.43]], 20), mt(0xffe9c0, 0.9, { e: 1.3, lamp: 1 }));
  k.add(tube([[0.05, 1.42, 0], [0.05, 1.3, 0]], 0.002, 4), P.brass); k.add(ball(0.008, 6, 4), P.brass, 0.05, 1.295, 0);
  return k;
}
export function tableLamp(h = 0.42, shade = 0xffe3ad) {
  const k = new Kit(), s = h / 0.42;
  k.add(lathe([[0, 0], [0.065, 0], [0.068, 0.01], [0.035, 0.03], [0.05, 0.09], [0.058, 0.13], [0.03, 0.19], [0.01, 0.21], [0.009, 0.27], [0, 0.27]], 14), P.celadon, 0, 0, 0, { s });
  k.add(lathe([[0.125, 0.235], [0.127, 0.24], [0.08, 0.415], [0.077, 0.415]], 18), mt(shade, 0.9, { d: CLOTH, e: 0.95, lamp: 1 }), 0, 0, 0, { s });
  k.add(lathe([[0.078, 0.41], [0.12, 0.24]], 18), mt(0xffe9c0, 0.9, { e: 1.3, lamp: 1 }), 0, 0, 0, { s });
  return k;
}
export function deskLamp() {
  const k = new Kit(), m = P.white;
  k.add(lathe([[0, 0], [0.085, 0], [0.085, 0.012], [0.03, 0.025], [0, 0.026]], 16), P.brass); k.add(tube([[0, 0.02, 0], [0, 0.26, -0.02], [0, 0.34, 0.05], [0, 0.345, 0.1]], 0.008, 7, { curve: true, steps: 12 }), P.brass);
  k.add(lathe([[0.03, 0.05], [0.045, 0.045], [0.105, -0.03], [0.1, -0.03], [0.04, 0.035]], 18), mt(0xf7c648, 0.25), 0, 0.325, 0.12, { rx: 0.35 }); k.add(ball(0.04, 10, 7), mt(0xfff0cc, 0.4, { e: 2, lamp: 1 }), 0, 0.305, 0.13);
  return k;
}
// 吸頂燈：薄薄的白色圓盤。原點在天花板
export function lantern() {
  const k = new Kit(); k.add(lathe([[0.3, -0.075], [0.34, -0.065], [0.345, -0.012], [0.32, 0]], 32), P.white); k.add(lathe([[0, -0.088], [0.2, -0.087], [0.29, -0.08], [0.305, -0.068]], 32), mt(0xfffaf0, 0.4, { e: 1.5, lamp: 1 })); return k;
}
export function pendant(drop = 0.9) {   // 中島上方的搪瓷吊燈
  const k = new Kit(), m = mt(0xf7c648, 0.3);
  k.add(cyl(0.05, 0.05, 0.03, 12), P.iron, 0, -0.03, 0); k.add(tube([[0, 0, 0], [0, -drop, 0]], 0.004, 5), P.iron);
  k.add(lathe([[0.17, -0.13], [0.176, -0.125], [0.12, -0.05], [0.05, -0.015], [0.03, 0.02], [0, 0.02]], 20), m, 0, -drop, 0); k.add(lathe([[0.03, -0.02], [0.11, -0.055], [0.168, -0.128]], 20), P.white, 0, -drop, 0);
  k.add(ball(0.045, 10, 8), mt(0xfff0cc, 0.4, { e: 2, lamp: 1 }), 0, -drop - 0.09, 0);
  return k;
}
export function wallLamp() {
  const k = new Kit();
  k.add(lathe([[0, 0], [0.055, 0], [0.055, 0.01], [0.02, 0.02], [0, 0.022]], 14), P.brass, 0, 0, 0, { rx: HP }); k.add(tube([[0, 0, 0.01], [0, -0.05, 0.06], [0, -0.02, 0.12], [0, 0.03, 0.125]], 0.008, 6, { curve: true }), P.brass);
  k.add(lathe([[0.03, 0.02], [0.06, 0.05], [0.085, 0.13], [0.09, 0.17], [0.084, 0.17], [0.05, 0.05]], 16), mt(0xffe9c0, 0.4, { e: 1.3, lamp: 1 }), 0, 0.02, 0.125);
  return k;
}

// ====================================================================
// 床、梳妝台、客房與主臥
// ====================================================================
export function bed(w = 1.7, l = 2.1, { mat = P.wood, quilt = 0xc23b32, flower = [0xf3e3c4, 0x3b63a8, 0xf2b84b], pillows = 2, head = 1.0 } = {}) {   // 床頭在 -Z
  const k = new Kit(), top = 0.42, z0 = -l / 2, r = seeded(quilt & 255), q = mt(quilt, 0.95, { d: CLOTH });
  k.on(w - 0.06, 0.2, l - 0.06, tone(mat, 0.85), 0, 0.12, 0, { r: 0.012 });
  k.add(soft(w - 0.08, 0.2, l - 0.1, 0.05, 2), P.linen, 0, 0.38, 0.01);
  // 床頭板：拱頂、直柱、圓球
  const hb = [[-w / 2 + 0.03, 0], [w / 2 - 0.03, 0], [w / 2 - 0.03, head - 0.22]];
  for (let i = 0; i <= 10; i++) { const t = i / 10, x = (w / 2 - 0.03) * (1 - 2 * t); hb.push([x, head - 0.2 + 0.17 * Math.sin(t * PI) ** 0.8]); }
  k.add(slab(hb, 0.05, 0.01), mat, 0, 0.06, z0 - 0.005);
  k.add(slab(hb.map(([x, y]) => [x * 0.86, y * 0.86]), 0.02, 0.006), tone(mat, 1.12), 0, 0.12, z0 + 0.022);
  for (const s of [-1, 1]) {
    k.add(lathe([[0.034, 0], [0.036, 0.1], [0.03, 0.14], [0.036, 0.2], [0.032, head - 0.08], [0.042, head - 0.05], [0.03, head - 0.01], [0.04, head + 0.03], [0.026, head + 0.07], [0, head + 0.085]], 12), mat, s * (w / 2 - 0.02), 0, z0);
    k.add(lathe([[0.03, 0], [0.034, 0.1], [0.028, 0.14], [0.034, 0.46], [0.04, 0.49], [0.028, 0.53], [0.036, 0.57], [0, 0.6]], 12), mat, s * (w / 2 - 0.02), 0, l / 2 - 0.01);
    k.add(tube([[s * 0.01, 0, 0], [s * 0.05, 0.03, 0], [s * 0.1, 0.0, 0], [s * 0.07, -0.03, 0], [s * 0.045, -0.005, 0]], 0.007, 5, { curve: true }), tone(mat, 0.7), 0, head * 0.78, z0 + 0.036);
  }
  k.on(w - 0.06, 0.24, 0.04, mat, 0, 0.16, l / 2 - 0.01, { r: 0.012 });
  // 被子：蓋住七成，兩側垂下來，反摺一道白邊，上面撒花
  const ql = l * 0.66, qz = l / 2 - ql / 2 - 0.05;
  k.add(soft(w + 0.02, 0.1, ql, 0.045, 3, 0.02), q, 0, top + 0.09, qz);
  for (const s of [-1, 1]) k.add(soft(0.045, 0.27, ql - 0.02, 0.02, 2), tone(q, 0.92), s * (w / 2 + 0.005), top - 0.03, qz);
  k.add(soft(w + 0.05, 0.085, 0.24, 0.04, 2, 0.01), P.white, 0, top + 0.105, qz - ql / 2 + 0.05); 
  for (let i = 0; i < 34; i++) {
    const x = (r() - 0.5) * (w - 0.12), z = qz + (r() - 0.45) * (ql - 0.4), s = 0.6 + r() * 0.6, c = flower[i % 3], y = top + 0.141 + 0.02 * (1 - (2 * x / w) ** 2) * (1 - (2 * (z - qz) / ql) ** 2);
    for (let j = 0; j < 5; j++) { const a = j / 5 * PI * 2; k.add(ball(0.026, 6, 3, 0, 0.5, 0.006), mt(c, 0.95), x + Math.sin(a) * 0.027 * s, y, z + Math.cos(a) * 0.027 * s, { s }); }
    k.add(ball(0.014, 6, 3, 0, 0.5, 0.008), mt(flower[(i + 1) % 3], 0.95), x, y + 0.002, z, { s });
  }
  const pw = Math.min(0.68, (w - 0.16) / pillows);
  for (let i = 0; i < pillows; i++) k.add(soft(pw - 0.03, 0.17, 0.42, 0.075, 3, 0.035), P.white, (i - (pillows - 1) / 2) * pw, top + 0.13, z0 + 0.3, { rx: 0.2, ry: (i - (pillows - 1) / 2) * 0.12 });
  return k;
}
export function dresser(w = 1.4, h = 0.9, d = 0.5) {   // 梳妝櫃＋橢圓鏡
  const k = drawers(w, h, d, { mat: P.wood, rows: 3, cols: 3 }), m = P.wood;
  for (const s of [-1, 1]) k.add(lathe([[0.03, 0], [0.022, 0.03], [0.018, 0.3], [0.026, 0.34], [0.016, 0.4], [0.022, 0.44], [0, 0.47]], 10), m, s * 0.34, h, -d / 2 + 0.09);
  k.add(slab(ellipse(0.3, 0.4, 26), 0.035, 0.012, true), m, 0, h + 0.45, -d / 2 + 0.09, { rx: -0.08 });
  k.add(slab(ellipse(0.255, 0.355, 26), 0.006, 0.002, true), GLASSY, 0, h + 0.45, -d / 2 + 0.112, { rx: -0.08 });
  k.on(0.16, 0.05, 0.1, P.linen, -0.45, h, 0.02); k.add(lathe([[0, 0], [0.022, 0], [0.026, 0.03], [0.012, 0.05], [0.008, 0.075], [0, 0.078]], 10), mt(0xe39ab0, 0.2), 0.42, h, 0.05); k.add(cyl(0.018, 0.018, 0.055, 10), P.gold, 0.5, h, 0.0);
  return k;
}
export const ellipse = (rx, ry, n = 24) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * PI * 2) * rx, Math.sin(i / n * PI * 2) * ry]);
export const GLASSY = mt(0xdfeaf0, 0.1, { d: 14 });   // 14＝鏡面（shade.js）
export function deskSet(w = 1.8, d = 0.6, h = 0.76, mat = P.wood) {   // 書桌：一邊三個抽屜，一邊桌腳
  const k = new Kit(), t = 0.035, bw = Math.min(0.42, w * 0.28), fz = d / 2 - 0.03;
  k.add(slab(rrect(w, d, 0.02, 3), t, 0.008, true), mat, 0, h - t / 2, 0, { rx: -HP });
  k.on(bw, h - t - 0.06, d - 0.06, tone(mat, 0.84), w / 2 - bw / 2 - 0.03, 0.06, 0, { r: 0.008, grain: 1 });
  for (let i = 0; i < 3; i++) drawer(k, bw - 0.03, 0.2, w / 2 - bw / 2 - 0.03, 0.175 + i * 0.215, fz, mat);
  k.on(w - bw - 0.1, 0.1, d - 0.08, tone(mat, 0.86), -bw / 2 - 0.0, h - t - 0.1, 0); drawer(k, w - bw - 0.24, 0.08, -bw / 2 - 0.0, h - t - 0.052, d / 2 - 0.042, mat);
  for (const z of [-1, 1]) k.on(0.055, h - t, 0.055, tone(mat, 0.92), -w / 2 + 0.06, 0, z * (d / 2 - 0.06), { r: 0.012, grain: 1 });
  k.on(0.03, 0.035, d - 0.14, tone(mat, 0.85), -w / 2 + 0.06, 0.14, 0);
  quad(bw / 2 - 0.05, d / 2 - 0.07, (x, z) => k.add(cyl(0.018, 0.024, 0.06, 8), tone(mat, 0.7), w / 2 - bw / 2 - 0.03 + x, 0, z));
  return k;
}
export const pencils = (k, x, y, z) => { k.add(lathe([[0, 0], [0.035, 0], [0.037, 0.09], [0.033, 0.09], [0.031, 0.008], [0, 0.008]], 12), P.lightWood, x, y, z); [0xd94436, 0x2f6fb0, 0xe0a52c, 0x3f8a45].forEach((c, i) => k.add(cyl(0.004, 0.004, 0.15, 5, 0), mt(c, 0.5), x + (i - 1.5) * 0.011, y + 0.01, z, { rz: (i - 1.5) * -0.1, rx: (i % 2 - 0.5) * 0.25 })); };

// ====================================================================
// 廚房與餐廳
// ====================================================================
export function counter(w = 6, d = 0.65, h = 0.9) {   // 流理台：正面 +Z；瓦斯爐在 x=+1.7、水槽 x=-1.4（放進場景時會轉 180 度）
  const k = new Kit(), n = 10, cw = (w - 0.04) / n, fz = d / 2 - 0.03, m = P.cream;
  k.on(w - 0.04, h - 0.1, d - 0.06, tone(m, 0.82), 0, 0.1, -0.01, { r: 0.006 }); k.on(w - 0.04, 0.1, d - 0.12, P.dark, 0, 0, -0.02);
  k.on(w + 0.04, 0.045, d + 0.04, P.stoneTop, 0, h, 0, { r: 0.012 }); k.on(w + 0.04, 0.1, 0.02, P.stoneTop, 0, h + 0.045, -d / 2 + 0.0);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.02 + cw * (i + 0.5), dr = i % 5 === 2;
    if (dr) for (let j = 0; j < 3; j++) { panel(k, cw - 0.014, 0.245, x, 0.235 + j * 0.262, fz, m, { f: 0.035, t: 0.014, inner: tone(m, 0.95) }); pull(k, x, 0.235 + j * 0.262, fz + 0.012, 0.12, P.metal); }
    else { panel(k, cw - 0.014, h - 0.13, x, 0.1 + (h - 0.12) / 2, fz, m, { f: 0.055, t: 0.016, inner: tone(m, 0.95) }); knob(k, x + (i % 2 ? -1 : 1) * (cw / 2 - 0.06), h - 0.17, fz + 0.014, 0.012); }
  }
  // 瓦斯爐
  const sx = 1.7, y = h + 0.045;
  k.on(0.76, 0.055, 0.46, P.metal, sx, y, 0.02, { r: 0.012 }); k.on(0.7, 0.008, 0.36, P.dark, sx, y + 0.055, -0.01);
  for (const s of [-1, 1]) {
    k.add(cyl(0.062, 0.05, 0.018, 16), P.iron, sx + s * 0.18, y + 0.062, -0.01); k.add(cyl(0.035, 0.035, 0.012, 14), P.brass, sx + s * 0.18, y + 0.078, -0.01);
    for (let i = 0; i < 4; i++) { const a = i * HP + PI / 4; k.box(0.012, 0.014, 0.09, P.iron, sx + s * 0.18 + Math.sin(a) * 0.075, y + 0.1, -0.01 + Math.cos(a) * 0.075, { ry: a }); }
    k.add(lathe([[0, 0], [0.024, 0], [0.024, 0.012], [0.018, 0.02], [0, 0.02]], 14), P.black, sx + s * 0.2, y + 0.026, 0.25, { rx: HP });
  }
  kettle(k, sx - 0.18, y + 0.108, -0.01); riceCooker(k, 2.55, y, -0.02);
  // 水槽、水龍頭
  const wx = -1.4; k.on(0.74, 0.012, 0.46, P.metal, wx, y - 0.004, 0.01, { r: 0.006 }); k.on(0.62, 0.006, 0.35, tone(P.steel, 0.42), wx, y + 0.008, 0.015);
  for (const s of [-1, 1]) k.on(0.02, 0.012, 0.35, P.metal, wx + s * 0.31, y + 0.008, 0.015); 
  k.add(tube([[wx, y, -0.21], [wx, y + 0.22, -0.21], [wx, y + 0.3, -0.14], [wx, y + 0.27, -0.06], [wx, y + 0.22, -0.055]], 0.012, 8, { curve: true, steps: 14 }), P.metal); k.add(tube([[wx + 0.03, y + 0.05, -0.2], [wx + 0.1, y + 0.08, -0.17]], 0.007, 6), P.metal); k.add(cyl(0.024, 0.02, 0.03, 12), P.metal, wx, y, -0.21);
  // 碗盤架、砧板、調味罐
  k.on(0.42, 0.014, 0.3, P.metal, -2.25, y, 0); for (let i = 0; i < 6; i++) k.add(lathe([[0, 0], [0.05, 0], [0.1, 0.016], [0.104, 0.02], [0, 0.008]], 16), i % 3 ? P.white : P.celadon, -2.4 + i * 0.055, y + 0.12, 0, { rz: -HP + 0.14 });
  k.add(slab(rrect(0.26, 0.38, 0.05, 4), 0.02, 0.005, true), P.lightWood, -0.75, y + 0.19, -0.23, { rx: -0.12 });
  for (let i = 0; i < 4; i++) { k.add(cyl(0.035, 0.035, 0.1, 12), [mt(0xe8dcc0, 0.3), mt(0xb5562f, 0.4), mt(0x6d4a2e, 0.3), mt(0xf0ead8, 0.3)][i], 0.75 + i * 0.085, y, -0.2); k.add(cyl(0.036, 0.033, 0.025, 12), P.redWood, 0.75 + i * 0.085, y + 0.1, -0.2); }
  k.add(lathe([[0, 0], [0.032, 0], [0.032, 0.13], [0.012, 0.17], [0.012, 0.21], [0, 0.21]], 12), mt(0x3a1d12, 0.12), 1.15, y, -0.18); k.add(cyl(0.014, 0.014, 0.02, 10), P.redGlow, 1.15, y + 0.21, -0.18);
  pencilsLike(k, 0.55, y, -0.15);
  return k;
}
const pencilsLike = (k, x, y, z) => { k.add(lathe([[0, 0], [0.055, 0], [0.06, 0.15], [0.054, 0.15], [0.05, 0.01], [0, 0.01]], 14), P.celadon, x, y, z); for (let i = 0; i < 4; i++) { const a = i * 1.7; k.add(tube([[0, 0.02, 0], [Math.sin(a) * 0.05, 0.27, Math.cos(a) * 0.05]], 0.006, 5), i % 2 ? P.lightWood : P.metal, x, y, z); k.add(ball(0.026, 8, 6), i % 2 ? P.lightWood : P.metal, x + Math.sin(a) * 0.053, y + 0.285, z + Math.cos(a) * 0.053, { sz: 0.4, sy: 1.3, ry: a }); } };
export const kettle = (k, x, y, z, s = 1) => {
  k.add(lathe([[0, 0], [0.085, 0], [0.098, 0.02], [0.095, 0.08], [0.06, 0.125], [0.03, 0.135], [0.012, 0.145], [0.014, 0.16], [0, 0.166]], 18), P.metal, x, y, z, { s });
  k.add(tube([[-0.08, 0.05, 0], [-0.14, 0.1, 0], [-0.165, 0.15, 0]], t => 0.018 - t * 0.008, 8, { curve: true }), P.metal, x, y, z, { s }); k.add(tube([[-0.055, 0.12, 0], [-0.045, 0.21, 0], [0.045, 0.21, 0], [0.055, 0.12, 0]], 0.008, 6, { curve: true }), P.black, x, y, z, { s });
};
export function riceCooker(k, x, y, z) {   // 綠色的電鍋
  const g = mt(0x2f8f4e, 0.24);
  k.add(lathe([[0, 0], [0.15, 0], [0.155, 0.012], [0.168, 0.04], [0.172, 0.16], [0.166, 0.175], [0, 0.175]], 24), g, x, y, z); k.add(lathe([[0.17, 0.17], [0.176, 0.178], [0.168, 0.19], [0.12, 0.222], [0.03, 0.236], [0, 0.236]], 24), P.metal, x, y, z);
  k.add(lathe([[0.012, 0.234], [0.012, 0.25], [0.024, 0.258], [0.02, 0.27], [0, 0.272]], 12), P.black, x, y, z); for (const s of [-1, 1]) k.box(0.04, 0.022, 0.07, P.black, x + s * 0.18, y + 0.135, z, { r: 0.008 });
  k.on(0.055, 0.06, 0.02, P.metal, x, y + 0.03, z + 0.165, { r: 0.004 }); k.on(0.02, 0.024, 0.014, P.redGlow, x, y + 0.045, z + 0.177, { r: 0.003 });
}
export function hoodShelf() {   // 吊櫃 2.8 寬＋抽油煙機；原點在櫃底中央
  const k = new Kit(), m = P.cream, w = 2.8, n = 4, cw = w / n;
  k.on(w, 0.7, 0.34, tone(m, 0.85), 0, 0, -0.03, { r: 0.006 }); k.on(w + 0.04, 0.03, 0.4, m, 0, 0.7, 0, { r: 0.01 });
  for (let i = 0; i < n; i++) { const x = -w / 2 + cw * (i + 0.5); panel(k, cw - 0.012, 0.68, x, 0.35, 0.14, m, { f: 0.055, t: 0.016, inner: tone(m, 0.95) }); knob(k, x + (i % 2 ? -1 : 1) * (cw / 2 - 0.05), 0.12, 0.154, 0.012); }
  k.add(slab([[-0.19, 0], [0.24, 0], [0.24, 0.045], [0.1, 0.14], [-0.19, 0.14]], 0.8, 0.008), P.metal, 0.2, -0.14, 0, { ry: -HP }); k.on(0.7, 0.01, 0.3, P.dark, 0.2, -0.146, 0.02);
  for (let i = 0; i < 3; i++) k.add(cyl(0.012, 0.012, 0.01, 10), i ? P.white : P.redGlow, 0.08 + i * 0.06, -0.118, 0.242, { rx: HP });
  return k;
}
export function fridge() {   // 白色冰箱，貼著磁鐵和便條，正面 +Z
  const k = new Kit(), m = mt(0xe9eef0, 0.22), w = 0.78, d = 0.7;
  k.add(soft(w, 1.86, d, 0.09, 4), m, 0, 0.97, -0.04); k.on(w - 0.1, 0.06, d - 0.1, P.dark, 0, 0, -0.04);
  k.add(soft(w - 0.02, 0.52, 0.09, 0.044, 3), tone(m, 1.05), 0, 1.6, d / 2 - 0.045); k.add(soft(w - 0.02, 1.2, 0.09, 0.044, 3), tone(m, 1.05), 0, 0.71, d / 2 - 0.045);
  for (const [y, l] of [[1.52, 0.2], [1.13, 0.26]]) { k.add(tube([[-w / 2 + 0.1, y - l / 2, d / 2], [-w / 2 + 0.1, y - l / 2, d / 2 + 0.045], [-w / 2 + 0.1, y + l / 2, d / 2 + 0.045], [-w / 2 + 0.1, y + l / 2, d / 2]], 0.011, 7), P.metal); }
  k.add(slab(rrect(0.2, 0.05, 0.02, 3), 0.008, 0.002, true), P.metal, 0.17, 1.72, d / 2 + 0.003); k.on(w * 0.94, 0.012, 0.012, P.metal, 0, 1.32, d / 2 - 0.0);
  for (const [x, y, c] of [[0.12, 1.02, 0xe0553f], [0.2, 0.93, 0xf4c53a], [0.05, 0.9, 0x3f6d8c]]) k.add(cyl(0.018, 0.016, 0.01, 10), mt(c, 0.4), x, y, d / 2, { rx: HP });
  k.add(sheet(0.14, 0.18), P.paper, 0.13, 0.94, d / 2 + 0.003);
  // 冰箱頂上的籃子
  k.add(lathe([[0, 0], [0.14, 0], [0.17, 0.11], [0.176, 0.115], [0.165, 0.115], [0.135, 0.01], [0, 0.01]], 18), P.straw, 0.05, 1.9, -0.05); for (let i = 0; i < 5; i++) k.add(ball(0.045, 9, 7), mt([0xf08a24, 0xd94436, 0xf08a24, 0x8cb84a, 0xf4a13a][i], 0.45), 0.05 + Math.sin(i * 1.3) * 0.075, 1.95 + (i === 4 ? 0.045 : 0), -0.05 + Math.cos(i * 1.3) * 0.075);
  return k;
}
export function island(w = 3, d = 0.9, h = 0.9) {
  const k = new Kit(), m = P.cream, n = 5, cw = (w - 0.06) / n;
  k.on(w - 0.04, h - 0.1, d - 0.24, tone(m, 0.85), 0, 0.1, 0.08, { r: 0.006 }); k.on(w - 0.1, 0.1, d - 0.3, P.dark, 0, 0, 0.08); k.on(w + 0.1, 0.05, d + 0.1, P.stoneTop, 0, h, 0, { r: 0.014 });
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.03 + cw * (i + 0.5); panel(k, cw - 0.014, h - 0.13, x, 0.1 + (h - 0.12) / 2, d / 2 - 0.05, m, { f: 0.05, t: 0.016, inner: tone(m, 0.95) }); knob(k, x + (i % 2 ? -1 : 1) * (cw / 2 - 0.06), h - 0.17, d / 2 - 0.036, 0.012);
    panel(k, cw - 0.014, h - 0.13, x, 0.1 + (h - 0.12) / 2, 0, m, { f: 0.05, t: 0.001, raise: false }); k.box(cw - 0.014, h - 0.13, 0.016, m, x, 0.1 + (h - 0.12) / 2, -d / 2 + 0.2); for (const q of [-1, 0, 1]) k.on(0.012, h - 0.16, 0.004, tone(m, 0.8), x + q * cw * 0.26, 0.115, -d / 2 + 0.191); }
  // 台面：水果籃、砧板和青蔥、盆栽、擀麵棍
  const y = h + 0.05;
  k.add(slab(rrect(0.42, 0.27, 0.03, 3), 0.022, 0.005, true), P.lightWood, 0.75, y + 0.011, 0.02, { rx: -HP }); for (let i = 0; i < 5; i++) k.add(tube([[0.6, y + 0.03, -0.03 + i * 0.018], [0.86, y + 0.03, -0.02 + i * 0.022]], t => 0.007 - t * 0.003, 5), i % 2 ? P.leafLight : P.leaf); k.on(0.15, 0.006, 0.035, P.metal, 0.72, y + 0.024, 0.09, { ry: 0.3 }); k.on(0.09, 0.018, 0.022, P.black, 0.84, y + 0.024, 0.055, { ry: 0.3 });
  k.add(lathe([[0, 0], [0.07, 0], [0.15, 0.07], [0.158, 0.085], [0.145, 0.082], [0.065, 0.014], [0, 0.012]], 20), P.celadon, -0.6, y, 0.05); for (let i = 0; i < 4; i++) k.add(ball(0.05, 10, 8), mt([0xd94436, 0x9dbd4a, 0xd94436, 0xf0a030][i], 0.4), -0.6 + Math.sin(i * 1.6) * 0.06, y + 0.075 + (i === 3 ? 0.05 : 0), 0.05 + Math.cos(i * 1.6) * 0.06);
  smallPot(k, 1.3, y, 0.05); return k;
}
export const smallPot = (k, x, y, z, s = 1, mat = P.leafLight) => { k.add(lathe([[0, 0], [0.045, 0], [0.06, 0.08], [0.066, 0.082], [0.066, 0.098], [0.055, 0.098], [0.05, 0.085], [0, 0.085]], 14), P.clay, x, y, z, { s }); for (let i = 0; i < 9; i++) k.add(leaf(0.12, 0.06, 0.9, { seg: 3 }), i % 3 ? mat : P.leaf, x, y + 0.085 * s, z, { s, ry: i * 2.4, rx: -1.25 + (i % 3) * 0.38 }); };
export function dishCabinet(w = 2.4, h = 0.9, d = 0.5) {   // 餐櫃
  const k = cabinet(w, h, d, { mat: P.honey, cols: 4 });
  k.add(lathe([[0, 0], [0.05, 0], [0.075, 0.07], [0.055, 0.17], [0.03, 0.2], [0.036, 0.22], [0, 0.22]], 16), P.blueGlaze, -0.85, h, 0); k.add(lathe([[0, 0], [0.06, 0], [0.08, 0.05], [0.07, 0.12], [0.04, 0.14], [0, 0.145]], 16), P.celadon, -0.62, h, 0.03);
  k.add(slab(rrect(0.4, 0.28, 0.03, 3), 0.014, 0.004, true), P.darkWood, 0.1, h + 0.008, 0, { rx: -HP }); teapot(k, 0.04, h + 0.015, 0, 0.9, P.white); for (const s of [0, 1, 2]) cup(k, 0.18 + (s % 2) * 0.08, h + 0.015, -0.07 + s * 0.07, P.white);
  for (let i = 0; i < 3; i++) { k.add(lathe([[0, 0], [0.055, 0], [0.058, 0.13], [0.05, 0.15], [0, 0.15]], 14), mt([0xc98a4b, 0x8a5a33, 0xe0c48a][i], 0.14), 0.62 + i * 0.14, h, -0.02); k.add(cyl(0.052, 0.05, 0.025, 14), P.brass, 0.62 + i * 0.14, h + 0.148, -0.02); }
  return k;
}
export const teapot = (k, x, y, z, s = 1, mat = P.purpleClay) => {
  k.add(lathe([[0, 0], [0.045, 0], [0.05, 0.006], [0.078, 0.045], [0.074, 0.08], [0.04, 0.1], [0.036, 0.104], [0.03, 0.112], [0.008, 0.118], [0.013, 0.13], [0, 0.138]], 18), mat, x, y, z, { s });
  k.add(tube([[0.065, 0.045, 0], [0.105, 0.065, 0], [0.13, 0.1, 0]], t => 0.015 - t * 0.007, 8, { curve: true }), mat, x, y, z, { s }); k.add(tube([[-0.066, 0.08, 0], [-0.115, 0.085, 0], [-0.112, 0.035, 0], [-0.07, 0.03, 0]], 0.0075, 6, { curve: true }), mat, x, y, z, { s });
};
export function diningTable() {   // 餐桌 1.8 x 1.0、桌面高 0.78
  const k = table(1.8, 1.0, 0.78, { mat: P.wood, t: 0.045, legw: 0.075, corner: 0.09, apron: 0.08 }), y = 0.78;
  teapot(k, 0.42, y, -0.18, 1); cup(k, 0.62, y, -0.05); cup(k, 0.55, y, 0.14); k.add(slab(rrect(0.3, 0.03, 0.01, 2), 0.004, 0.001), P.straw, 0, y, 0, { rx: -HP });
  k.add(lathe([[0, 0], [0.028, 0], [0.028, 0.08], [0.012, 0.11], [0.012, 0.13], [0, 0.132]], 12), mt(0x31160e, 0.12), 0.05, y, -0.3); k.add(cyl(0.013, 0.013, 0.015, 10), P.redWood, 0.05, y + 0.13, -0.3);
  for (const s of [-1, 1]) k.box(0.2, 0.006, 0.007, P.redWood, -0.3, y + 0.004, 0.02 + s * 0.009 - 0.1, { ry: 0.15 });
  return k;
}
export function altarTable() {   // 地基主矮桌：0.7 x 1.1、桌面 0.475，正面朝 -X（屋內）；原點地面中央
  const k = new Kit(), m = P.redWood, dp = P.redDeep, y = 0.475;
  k.add(slab(rrect(0.74, 1.14, 0.03, 3), 0.045, 0.012, true), m, 0, y - 0.0225, 0, { rx: -HP }); k.on(0.62, 0.075, 1.02, dp, 0, 0.355, 0, { r: 0.012 });
  for (const s of [-1, 1]) { k.on(0.56, 0.016, 0.03, P.gold, 0, 0.39, s * 0.512, { r: 0.004 }); k.on(0.03, 0.016, 0.96, P.gold, s * 0.312, 0.39, 0, { r: 0.004 }); }
  quad(0.29, 0.49, (x, z) => { k.add(slab([[-0.035, 0], [0.055, 0], [0.066, 0.02], [0.05, 0.05], [0.028, 0.09], [0.034, 0.36], [-0.035, 0.36]], 0.075, 0.012, true), m, x, 0, z, { ry: x > 0 ? 0 : PI }); });
  for (const s of [-1, 1]) { k.on(0.03, 0.03, 0.84, tone(m, 0.85), s * 0.29, 0.1, 0); const sc = [[-0.4, 0.06], [0.4, 0.06], [0.4, 0.0], [0.28, 0.03], [0.14, 0.0], [0, 0.035], [-0.14, 0], [-0.28, 0.03], [-0.4, 0]]; k.add(slab(sc, 0.014, 0.004), m, s * 0.305, 0.3, 0, { ry: HP }); }
  burner(k, 0.08, y, 0, 1.0); for (const s of [-1, 1]) candleLamp(k, 0.24, y, s * 0.42, 1.0);
  for (let i = -1; i <= 1; i++) { cup(k, -0.2, y, -0.28 + i * 0.085, P.white, 0.8); k.add(cyl(0.022, 0.022, 0.002, 10, 0), mt(0xb87a2c, 0.1), -0.2, y + 0.032, -0.28 + i * 0.085); }
  // 雞腿便當
  const c = mt(0xf6efdc, 0.7); k.on(0.24, 0.012, 0.3, c, -0.14, y, 0.25); for (const s of [-1, 1]) { k.on(0.24, 0.055, 0.01, c, -0.14, y, 0.25 + s * 0.15); k.on(0.01, 0.055, 0.3, c, -0.14 + s * 0.12, y, 0.25); } k.on(0.24, 0.3, 0.01, c, 0.005, y + 0.03, 0.25, { ry: HP, rx: 0, rz: 0 });
  k.on(0.1, 0.035, 0.27, P.white, -0.195, y + 0.012, 0.25, { r: 0.014 }); k.on(0.1, 0.03, 0.09, P.leaf, -0.085, y + 0.012, 0.35, { r: 0.012 }); k.on(0.1, 0.03, 0.07, mt(0xf4c53a, 0.7), -0.085, y + 0.012, 0.16, { r: 0.012 });
  k.add(soft(0.1, 0.06, 0.13, 0.028, 2, 0.01), mt(0xb0622a, 0.35, { d: SPECK }), -0.13, y + 0.065, 0.25, { ry: 0.3 }); k.add(tube([[-0.11, y + 0.065, 0.31], [-0.085, y + 0.07, 0.385]], t => 0.022 - t * 0.011, 8), mt(0xb0622a, 0.35, { d: SPECK })); k.add(ball(0.014, 8, 6), P.ivory, -0.082, y + 0.07, 0.392);
  fruitPlate(k, 0.12, y, 0.22, 0.85);
  return k;
}

// ====================================================================
// 浴室
// ====================================================================
export function bathtub(w = 0.95, l = 2.3, h = 0.58) {   // 長邊沿 Z
  const k = new Kit(), m = P.white, iw = w - 0.2, il = l - 0.26;
  k.add(slab(rrect(w, l, 0.12, 5), h - 0.06, 0.012, true), m, 0, (h - 0.06) / 2, 0, { rx: -HP });
  // 圈圈邊緣＋裡面一池水
  const o = rrect(w + 0.02, l + 0.02, 0.14, 6), ring = tube([...o.map(([x, z]) => [x * 0.955, h - 0.025, z * 0.98]), [o[0][0] * 0.955, h - 0.025, o[0][1] * 0.98]], 0.036, 8, { caps: false }); k.add(ring, m);
  k.add(slab(rrect(w - 0.08, l - 0.08, 0.12, 6), 0.01, 0.002, true), m, 0, h - 0.045, 0, { rx: -HP }); k.add(slab(rrect(iw, il, 0.16, 6), 0.006, 0.002, true), mt(0x8fd0dc, 0.06), 0, h - 0.036, 0, { rx: -HP });
  k.add(tube([[0, h - 0.02, -l / 2 + 0.06], [0, h + 0.14, -l / 2 + 0.06], [0, h + 0.17, -l / 2 + 0.13], [0, h + 0.12, -l / 2 + 0.17]], 0.016, 8, { curve: true }), P.metal); for (const s of [-1, 1]) { k.add(cyl(0.018, 0.014, 0.05, 8), P.metal, s * 0.1, h - 0.02, -l / 2 + 0.06); k.add(tube([[s * 0.1 - 0.03, h + 0.04, -l / 2 + 0.06], [s * 0.1 + 0.03, h + 0.04, -l / 2 + 0.06]], 0.007, 6), P.metal); }
  k.add(ball(0.035, 10, 8), mt(0xf4c53a, 0.4), 0.12, h - 0.005, 0.35); k.add(ball(0.022, 10, 8), mt(0xf4c53a, 0.4), 0.12, h + 0.035, 0.375); k.add(cyl(0.01, 0.004, 0.018, 6, 0), mt(0xef7a2c, 0.5), 0.12, h + 0.033, 0.393, { rx: HP });
  return k;
}
export function showerCurtain(l = 2.3, h = 1.95, c = 0xd8ebe2) {   // 收在一端的浴簾＋橫桿，沿 Z
  const k = new Kit(); k.add(tube([[0, h, -l / 2], [0, h, l / 2]], 0.012, 8), P.metal);
  k.add(curtainShape(0.62, h - 0.42, 7, 0.035), mt(c, 0.6, { d: CLOTH }), 0, 0.36 + (h - 0.42) / 2, l / 2 - 0.34, { ry: HP }); for (let i = 0; i < 8; i++) k.add(tube([[0, h + 0.012, 0], [0, h - 0.03, 0]], 0.004, 4), P.metal, 0, 0, l / 2 - 0.62 + i * 0.08); return k;
}
// 有皺摺的布：寬 w、高 h、n 道摺，中心在原點、朝 +z。gather＝往下收束的比例
export function curtainShape(w, h, n = 6, depth = 0.04, gather = 1, at = 0.32) {
  const g = { p: [], n: [], u: [], i: [] }, X = n * 6, Y = 10;
  for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) {
    const u = i / X, v = j / Y, y = (v - 0.5) * h, pinch = gather === 1 ? 1 : 1 - (1 - gather) * Math.exp(-(((v - at) / 0.13) ** 2)) - (v < at ? (1 - gather) * 0.45 * (1 - Math.exp(-(((v - at) / 0.13) ** 2))) : 0);
    const a = u * n * PI * 2, d = depth * (0.75 + 0.25 * (1 - v)), x = (u - 0.5) * w * pinch;
    const z = Math.sin(a) * d + Math.sin(a * 0.5 + 1) * d * 0.4, dz = Math.cos(a) * d * n * PI * 2 / (w * pinch), l = Math.hypot(dz, 1);
    g.p.push(x, y, z); g.n.push(-dz / l, 0, 1 / l); g.u.push(u * w, y);
  }
  for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const a = j * (X + 1) + i, b = a + X + 1; g.i.push(a, a + 1, b + 1, a, b + 1, b); }
  const n0 = g.p.length / 3, m0 = g.i.length;   // 背面
  for (let i = 0; i < n0; i++) { g.p.push(g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2] - 0.004); g.n.push(-g.n[i * 3], -g.n[i * 3 + 1], -g.n[i * 3 + 2]); g.u.push(g.u[i * 2], g.u[i * 2 + 1]); }
  for (let i = 0; i < m0; i += 3) g.i.push(g.i[i] + n0, g.i[i + 2] + n0, g.i[i + 1] + n0);
  return g;
}
export function toilet() {   // 正面 +Z，水箱在後（z=-0.42）
  const k = new Kit(), m = P.white, egg = (a, b, n = 20) => Array.from({ length: n }, (_, i) => { const t = i / n * PI * 2; return [Math.cos(t) * a, Math.sin(t) * b + (Math.sin(t) < 0 ? 0 : 0.03)]; });
  k.add(lathe([[0, 0], [0.13, 0], [0.135, 0.02], [0.105, 0.1], [0.12, 0.2], [0.18, 0.33], [0.195, 0.38], [0, 0.38]], 20), m, 0, 0, 0.02, { sz: 1.35 }); k.add(slab(egg(0.2, 0.26), 0.028, 0.01, true), m, 0, 0.396, 0.03, { rx: -HP, sy: -1 }); k.add(slab(egg(0.195, 0.25), 0.02, 0.008, true), tone(m, 0.97), 0, 0.422, 0.03, { rx: -HP, sy: -1 });
  k.add(soft(0.46, 0.42, 0.18, 0.035, 3), m, 0, 0.66, -0.42); k.add(soft(0.49, 0.045, 0.21, 0.018, 2), m, 0, 0.885, -0.415); k.add(cyl(0.022, 0.022, 0.012, 12), P.metal, 0, 0.905, -0.415); k.on(0.3, 0.42, 0.22, m, 0, 0, -0.32, { r: 0.03 });
  return k;
}
export function vanity(w = 0.75, d = 0.5, h = 0.85) {   // 洗手台，正面 +Z
  const k = cabinet(w, h - 0.06, d, { mat: P.wood, cols: 2, drawers: false, foot: 0.08, top: 0.02 });
  k.add(slab(rrect(w + 0.03, d + 0.02, 0.03, 3), 0.06, 0.012, true), P.white, 0, h - 0.03, 0, { rx: -HP }); k.add(slab(ellipse(0.23, 0.15, 24), 0.006, 0.002, true), mt(0xd3dfe2, 0.1), 0, h + 0.002, 0.03, { rx: -HP }); k.add(tube(Array.from({ length: 21 }, (_, i) => [Math.cos(i / 20 * PI * 2) * 0.235, 0, Math.sin(i / 20 * PI * 2) * 0.155]), 0.01, 6, { caps: false }), P.white, 0, h + 0.003, 0.03);
  k.add(tube([[0, h, -0.17], [0, h + 0.13, -0.17], [0, h + 0.17, -0.1], [0, h + 0.13, -0.04]], 0.013, 8, { curve: true }), P.metal); for (const s of [-1, 1]) { k.add(cyl(0.015, 0.013, 0.035, 8), P.metal, s * 0.1, h, -0.17); k.box(0.05, 0.01, 0.012, P.metal, s * 0.1, h + 0.04, -0.17); }
  k.add(soft(0.08, 0.03, 0.055, 0.012, 2), mt(0xf2c7a8, 0.35), 0.28, h + 0.02, 0.1); for (const [x, c] of [[-0.29, 0x5aa0a8], [-0.24, 0xe08a7a]]) { k.add(lathe([[0, 0], [0.028, 0], [0.03, 0.08], [0.026, 0.08], [0.024, 0.006], [0, 0.006]], 12), mt(c, 0.25), x, h, -0.12 + (x + 0.29) * 1.2); k.add(tube([[x, h + 0.01, -0.12], [x + 0.014, h + 0.16, -0.12]], 0.004, 4), P.white); }
  return k;
}
export function roundMirror(w = 0.6, h = 0.7) {   // 貼牆（背面在 z=0），原點在鏡子中心
  const k = new Kit(); k.add(slab(ellipse(w / 2 + 0.035, h / 2 + 0.035, 30), 0.035, 0.012, true), P.wood, 0, 0, 0.018); k.add(slab(ellipse(w / 2 - 0.01, h / 2 - 0.01, 30), 0.006, 0.002, true), GLASSY, 0, 0, 0.037);
  k.box(w * 0.9, 0.014, 0.1, mt(0xcfe3e6, 0.08), 0, -h / 2 - 0.12, 0.05); for (const s of [-1, 1]) k.box(0.014, 0.03, 0.09, P.metal, s * w * 0.38, -h / 2 - 0.135, 0.045); return k;
}
export function standMirror(w = 0.72, h = 1.62) {   // 全身鏡（靠牆），原點在鏡子中心
  const k = new Kit(), arch = (a, b) => { const o = [[-a, -b], [a, -b], [a, b - a * 0.55]]; for (let i = 1; i < 12; i++) o.push([a * Math.cos(i / 12 * PI), b - a * 0.55 + a * 0.55 * Math.sin(i / 12 * PI)]); o.push([-a, b - a * 0.55]); return o; };
  k.add(slab(arch(w / 2 + 0.055, h / 2 + 0.055), 0.045, 0.014), P.wood, 0, 0, 0.022); k.add(slab(arch(w / 2, h / 2), 0.008, 0.003), GLASSY, 0, 0, 0.046); k.add(slab(arch(w / 2 + 0.012, h / 2 + 0.012), 0.006, 0.002), P.brass, 0, 0, 0.044); k.add(ball(0.03, 10, 7), P.wood, 0, h / 2 + 0.07, 0.022, { sz: 0.6 }); return k;
}
export function towelRack(cols = [0xf2efe4, 0x7fb09a]) {   // 貼牆
  const k = new Kit(), w = 0.6; k.add(tube([[-w / 2, 0, 0.07], [w / 2, 0, 0.07]], 0.009, 7), P.metal); for (const s of [-1, 1]) k.add(tube([[s * w / 2, 0, 0], [s * w / 2, 0, 0.07]], 0.009, 7), P.metal);
  cols.forEach((c, i) => { const m = mt(c, 0.95, { d: CLOTH }), x = (i - (cols.length - 1) / 2) * 0.28; k.add(soft(0.24, 0.42, 0.018, 0.008, 1), m, x, -0.2, 0.084); k.add(soft(0.24, 0.34, 0.016, 0.007, 1), tone(m, 0.9), x, -0.16, 0.055); k.box(0.245, 0.03, 0.02, tone(m, 0.8), x, -0.35, 0.085); }); return k;
}
export function basket(h = 0.5, r = 0.2, lid = true) { const k = new Kit(); k.add(lathe([[0, 0], [r * 0.85, 0], [r, h * 0.55], [r * 0.95, h], [r * 0.88, h], [r * 0.9, h * 0.55], [0, 0.02]], 18), P.straw); for (const y of [0.1, 0.5, 0.96]) k.add(lathe([[r * (0.87 + (y < 0.6 ? y * 0.24 : 0.1)), h * y - 0.012], [r * (0.9 + (y < 0.6 ? y * 0.24 : 0.1)), h * y], [r * (0.87 + (y < 0.6 ? y * 0.24 : 0.1)), h * y + 0.012]], 18), tone(P.straw, 0.75)); if (lid) { k.add(lathe([[r * 0.98, h], [r * 0.9, h + 0.03], [0, h + 0.05]], 18), P.straw); k.add(ball(0.02, 8, 6), tone(P.straw, 0.7), 0, h + 0.055, 0); } else k.add(soft(r * 1.5, 0.12, r * 1.5, 0.05, 2, 0.03), P.linen, 0, h * 0.95, 0, { ry: 0.4 }); return k; }
export function bucket(c = 0xc8322a, s = 1) { const k = new Kit(); k.add(lathe([[0, 0], [0.11, 0], [0.145, 0.24], [0.155, 0.245], [0.155, 0.26], [0.138, 0.26], [0.105, 0.012], [0, 0.012]], 18), mt(c, 0.35), 0, 0, 0, { s }); k.add(tube([[-0.15, 0.24, 0], [-0.13, 0.12, 0.13], [0, 0.07, 0.17], [0.13, 0.12, 0.13], [0.15, 0.24, 0]], 0.004, 5, { curve: true }), P.metal, 0, 0, 0, { s }); return k; }
export function paperHolder() { const k = new Kit(); k.add(cyl(0.055, 0.055, 0.11, 14), P.white, -0.055, 0, 0.07, { rz: -HP }); k.box(0.15, 0.02, 0.12, P.metal, 0, 0.065, 0.06); k.add(sheet(0.105, 0.12), P.white, 0, -0.075, 0.126); return k; }

// ====================================================================
// 書房、和室、儲藏室、後陽台
// ====================================================================
export function crt() {   // 電腦：薄螢幕、鍵盤、滑鼠，正面 +Z。原點在桌面；螢幕面另外做
  const k = new Kit(), m = mt(0xf1f3f4, 0.35), dk = mt(0x9aa3aa, 0.5);
  k.add(slab(rrect(0.24, 0.18, 0.04, 4), 0.012, 0.004, true), m, 0, 0.007, 0.1, { rx: -HP }); k.on(0.05, 0.24, 0.02, m, 0, 0.01, 0.1); k.box(0.42, 0.34, 0.028, P.black, 0, 0.345, 0.163, { r: 0.01 }); k.box(0.42, 0.03, 0.03, m, 0, 0.168, 0.163, { r: 0.006 });
  k.on(0.44, 0.016, 0.15, m, 0, 0, 0.36, { r: 0.006 }); for (let r = 0; r < 4; r++) for (let i = 0; i < 13; i++) k.box(0.026, 0.006, 0.028, i % 12 ? P.white : dk, -0.192 + i * 0.032, 0.019, 0.31 + r * 0.034, { r: 0.002 });
  k.add(soft(0.06, 0.032, 0.095, 0.015, 2), m, 0.32, 0.016, 0.38); k.on(0.22, 0.004, 0.2, P.teal, 0.32, 0, 0.36); return k;
}
export function openBook() { const k = new Kit(); k.on(0.44, 0.012, 0.3, mt(0x27437a, 0.6), 0, 0, 0, { r: 0.004 }); for (const s of [-1, 1]) { k.add(soft(0.21, 0.028, 0.28, 0.012, 2, 0.006), P.paper, s * 0.106, 0.024, 0, { rz: -s * 0.06 }); for (let i = 0; i < 8; i++) k.add(sheet(0.15 - (i % 3) * 0.02, 0.007), mt(0x6b625a, 0.9), s * 0.106, 0.0455, -0.1 + i * 0.027, { rx: -HP, rz: 0 }); } k.on(0.012, 0.003, 0.36, P.redWood, 0.0, 0.04, 0.02); return k; }
export function hardback(c = 0xb02a26) { const k = new Kit(); k.box(0.26, 0.045, 0.19, P.paper, 0.004, 0.026, 0, { r: 0.004 }); for (const y of [0.004, 0.05]) k.box(0.275, 0.007, 0.205, mt(c, 0.5), 0, y, 0, { r: 0.002 }); k.box(0.008, 0.05, 0.205, mt(c, 0.5), -0.135, 0.027, 0); k.box(0.1, 0.002, 0.07, P.gold, 0.02, 0.0545, 0); return k; }
export function teaTable() {   // 和室矮桌 1.3 x 0.8、高 0.34
  const k = table(1.3, 0.8, 0.34, { mat: P.honey, t: 0.045, legw: 0.085, corner: 0.03, apron: 0.05 }), y = 0.34;
  k.on(0.5, 0.012, 0.3, P.darkWood, 0, y, 0, { r: 0.004 }); for (const s of [-1, 1]) { k.on(0.5, 0.03, 0.012, P.lightWood, 0, y, s * 0.15); k.on(0.012, 0.03, 0.3, P.lightWood, s * 0.25, y, 0); }
  for (const [x, z] of [[0.14, -0.06], [0.17, 0.05], [-0.16, 0.08], [0.45, -0.2], [-0.45, 0.18]]) { cup(k, x, y + (Math.abs(x) < 0.3 ? 0.012 : 0.004), z, Math.abs(x) < 0.3 ? P.celadon : P.white, 0.95); }
  k.add(lathe([[0, 0], [0.045, 0], [0.06, 0.05], [0.045, 0.1], [0.03, 0.11], [0, 0.118]], 14), P.blueGlaze, -0.42, y, -0.18); k.add(lathe([[0, 0], [0.03, 0], [0.032, 0.11], [0.028, 0.11], [0.026, 0.006], [0, 0.006]], 12), P.lightWood, 0.42, y, 0.16); for (let i = 0; i < 4; i++) k.add(tube([[0.42, y + 0.01, 0.16], [0.42 + Math.sin(i * 1.7) * 0.03, y + 0.2, 0.16 + Math.cos(i * 1.7) * 0.03]], 0.004, 5), P.lightWood); return k;
}
export function zabuton(c = 0x9b8f7c, w = 0.52, h = 0.08) { const k = new Kit(), m = mt(c, 0.95, { d: CLOTH }); k.add(soft(w, h, w, 0.034, 2, 0.022), m, 0, h / 2, 0); k.add(ball(0.013, 8, 5), tone(m, 0.6), 0, h + 0.018, 0); quad(w / 2 - 0.012, w / 2 - 0.012, (x, z) => k.add(ball(0.013, 6, 5), tone(m, 0.65), x, h / 2, z)); return k; }
export function zafu() { const k = new Kit(), m = mt(0xb5652c, 0.95, { d: WEAVE }); k.add(lathe([[0, 0], [0.32, 0], [0.355, 0.03], [0.355, 0.065], [0.32, 0.095], [0.15, 0.108], [0, 0.104]], 26), m); for (const y of [0.028, 0.068]) k.add(lathe([[0.35, y - 0.007], [0.363, y], [0.35, y + 0.007]], 26), tone(m, 0.62)); k.add(cyl(0.05, 0.045, 0.006, 16), P.redWood, 0, 0.104, 0); return k; }
export function fusuma(w = 2.2, h = 2.0, d = 0.6) {   // 和室壁櫥：四片拉門，下半山水
  const k = new Kit(), m = P.wood, n = 4, cw = (w - 0.08) / n; k.on(w - 0.02, h - 0.02, d - 0.08, tone(m, 0.7), 0, 0, -0.04); k.on(w, 0.06, d, m, 0, h - 0.06, 0, { r: 0.01 }); k.on(w, 0.05, d, m, 0, 0, 0, { r: 0.01 }); for (const s of [-1, 1]) k.on(0.05, h, d, m, s * (w / 2 - 0.025), 0, 0, { r: 0.01, grain: 1 });
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.04 + cw * (i + 0.5), z = d / 2 - (i % 2 ? 0.05 : 0.03), y = h / 2; k.box(cw - 0.03, h - 0.15, 0.012, mt(0xf3ead2, 0.95), x, y, z); for (const s of [-1, 1]) { k.box(0.02, h - 0.12, 0.022, P.black, x + s * (cw / 2 - 0.01), y, z); k.box(cw, 0.02, 0.022, P.black, x, y + s * (h / 2 - 0.065), z); }
    k.add(lathe([[0, 0], [0.026, 0], [0.026, 0.004], [0.02, 0.004], [0.018, 0.001], [0, 0.001]], 14), P.brass, x + (i % 2 ? -1 : 1) * (cw / 2 - 0.06), y - 0.05, z + 0.006, { rx: HP });
    const hill = [[-cw / 2 + 0.02, 0]]; for (let j = 0; j <= 10; j++) { const u = (i + j / 10) * 1.9; hill.push([-cw / 2 + 0.02 + (cw - 0.04) * j / 10, 0.2 + 0.11 * Math.sin(u) + 0.06 * Math.sin(u * 2.7 + 1)]); } hill.push([cw / 2 - 0.02, 0]); k.add(slab(hill, 0.003, 0.0005), mt(0xa9b89a, 0.95), x, 0.085, z + 0.008); k.add(slab(hill.map(([a, b]) => [a, b * 0.62]), 0.003, 0.0005), mt(0x7d9682, 0.95), x, 0.085, z + 0.01); }
  return k;
}
export function shojiScreen(w = 2.5, h = 2.05, n = 4) {   // 透光紙窗：貼在窗前，原點在底部中央、背面 z=0
  const k = new Kit(), m = P.wood, cw = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + cw * (i + 0.5), z = 0.03 + (i % 2) * 0.03; k.on(cw - 0.02, 0.4, 0.014, tone(m, 1.05), x, 0.03, z); for (const s of [-1, 1]) { k.on(0.035, h, 0.028, m, x + s * (cw / 2 - 0.017), 0, z, { grain: 1 }); k.on(cw, 0.04, 0.028, m, x, s > 0 ? h - 0.04 : 0, z); } k.on(cw, 0.035, 0.028, m, x, 0.43, z);
    for (let j = 1; j < 3; j++) k.on(0.011, h - 0.5, 0.016, m, x - cw / 2 + cw * j / 3, 0.46, z); for (let j = 1; j < 6; j++) k.on(cw - 0.04, 0.011, 0.016, m, x, 0.46 + (h - 0.5) * j / 6, z); }
  return k;
}
export function gramophone() {
  const k = cabinet(0.55, 0.72, 0.45, { mat: P.wood, cols: 2, drawers: true }), y = 0.72; k.on(0.36, 0.13, 0.34, P.darkWood, 0, y, 0, { r: 0.012 }); k.on(0.4, 0.02, 0.38, P.wood, 0, y + 0.13, 0, { r: 0.008 }); k.add(cyl(0.13, 0.13, 0.008, 28), P.black, -0.01, y + 0.156, 0.03); k.add(cyl(0.04, 0.04, 0.003, 18), P.redWood, -0.01, y + 0.164, 0.03);
  k.add(tube([[0.12, y + 0.15, -0.12], [0.13, y + 0.26, -0.14], [0.08, y + 0.33, -0.1], [0.02, y + 0.36, -0.04]], 0.014, 8, { curve: true }), P.brass); k.add(lathe([[0.016, 0], [0.028, 0.08], [0.06, 0.19], [0.13, 0.28], [0.23, 0.32], [0.225, 0.324], [0.12, 0.29], [0.05, 0.2], [0.012, 0.02]], 22), P.brass, 0.02, y + 0.35, -0.05, { rx: 0.95, ry: -0.5, order: 'YXZ' }); k.add(tube([[0.2, y + 0.07, 0.05], [0.26, y + 0.07, 0.05], [0.26, y + 0.13, 0.05]], 0.006, 6), P.metal); return k;
}
export function carton(w = 0.8, h = 0.7, d = 0.8, seed = 1) { const k = new Kit(), r = seeded(seed), m = tone(P.card, 0.9 + r() * 0.2); k.on(w, h - 0.01, d, m, 0, 0, 0, { r: 0.008 }); k.on(0.06, 0.004, d + 0.004, mt(0xd8b98a, 0.3), 0, h - 0.012, 0); k.on(0.06, h * 0.22, 0.004, mt(0xd8b98a, 0.3), 0, h * 0.78, d / 2 + 0.001); k.on(0.06, h * 0.22, 0.004, mt(0xd8b98a, 0.3), 0, h * 0.78, -d / 2 - 0.001); for (const s of [-1, 1]) k.on(w / 2 - 0.006, 0.006, d - 0.01, tone(m, 1.08), s * w / 4, h - 0.01, 0, { rz: s * 0.012 }); k.box(w * 0.3, h * 0.2, 0.003, P.paper, -w * 0.22, h * 0.4, d / 2 + 0.001); k.box(w * 0.2, 0.012, 0.004, P.dark, -w * 0.22, h * 0.43, d / 2 + 0.002); k.box(w * 0.14, 0.01, 0.004, P.dark, -w * 0.25, h * 0.37, d / 2 + 0.002); return k; }
export function cartonPile() { const k = new Kit(); k.put(carton(0.55, 0.5, 0.62, 3), -0.2, 0, -0.27, 0.05); k.put(carton(0.48, 0.42, 0.5, 5), 0.22, 0, 0.3, -0.12); k.put(carton(0.4, 0.38, 0.45, 7), -0.22, 0, 0.32, 0.2); k.put(carton(0.5, 0.4, 0.48, 9), 0, 0.5, -0.1, 0.35); return k; }
export function storageShelf(l = 4.6, h = 1.9, d = 0.6) {   // 角鋼架，長邊沿 X，正面 +Z，放滿雜物
  const k = new Kit(), m = mt(0x6f7a80, 0.45, { m: 0.6 }), r = seeded(31), n = 3; for (let i = 0; i <= n; i++) for (const s of [-1, 1]) k.on(0.04, h, 0.04, m, -l / 2 + 0.02 + i * (l - 0.04) / n, 0, s * (d / 2 - 0.02), { r: 0.004 }); const ys = [0.12, 0.62, 1.12, 1.62]; for (const y of ys) { k.on(l, 0.03, d, tone(P.lightWood, 0.9), 0, y, 0, { r: 0.004 }); k.on(l, 0.04, 0.012, m, 0, y - 0.01, d / 2); }
  const bay = (l - 0.04) / n; ys.forEach((y, a) => { for (let b = 0; b < n; b++) { let x = -l / 2 + 0.08 + b * bay, end = x + bay - 0.1; while (x < end - 0.16) { const t = r(), room = (a < 3 ? 0.42 : 0.5); if (t < 0.5) { const w = Math.min(end - x, 0.3 + r() * 0.28), hh = room * (0.55 + r() * 0.4); k.on(w, hh, d - 0.1 - r() * 0.08, tone([P.card, P.card, mt(0x7a8f9c, 0.7), mt(0xb5562f, 0.7)][(r() * 4) | 0], 0.85 + r() * 0.3), x + w / 2, y + 0.03, 0.01, { r: 0.01, ry: (r() - 0.5) * 0.08 }); k.on(0.05, 0.004, d - 0.12, mt(0xe3cda0, 0.4), x + w / 2, y + 0.03 + hh, 0.01); k.on(w * 0.4, 0.07, 0.004, P.paper, x + w / 2, y + 0.03 + hh * 0.45, d / 2 - 0.05); x += w + 0.04; }
    else if (t < 0.7) { k.add(lathe([[0, 0], [0.09, 0], [0.115, 0.1], [0.1, 0.22], [0.06, 0.26], [0.07, 0.29], [0, 0.29]], 14), [P.clay, P.blueGlaze, P.celadon][(r() * 3) | 0], x + 0.12, y + 0.03, 0.04); x += 0.28; }
    else if (t < 0.85) { const c = [0xc8322a, 0x2f6fb0, 0x3f8a45, 0xe0a52c][(r() * 4) | 0]; for (let q = 0; q < 2; q++) k.add(cyl(0.075, 0.075, 0.15, 14), mt(c, 0.35, { m: 0.2 }), x + 0.09, y + 0.03 + q * 0.155, 0.06 - q * 0.01); x += 0.21; } else { booksFlat(k, x + 0.13, y + 0.035, 0.05, [0x7b8fa6, 0xd8b26a, 0xb0533c, 0x4d7a52, 0xe3d6bb], r); x += 0.3; } } } }); return k;
}
export function oldFan() { const k = new Kit(), m = mt(0xf4f6f6, 0.35); k.add(lathe([[0, 0], [0.18, 0], [0.185, 0.02], [0.05, 0.06], [0.02, 0.08], [0.018, 0.95], [0, 0.95]], 20), m); k.add(cyl(0.06, 0.05, 0.16, 14), m, 0, 1.05, -0.02, { rx: -HP }); const c = [0, 1.05, 0.1]; for (const z of [0.05, 0.17]) k.add(tube(Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * PI * 2) * 0.235, 1.05 + Math.sin(i / 24 * PI * 2) * 0.235, z]), 0.006, 5, { caps: false }), P.metal); for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; k.add(tube([[0, 1.05, 0.185], [Math.cos(a) * 0.15, 1.05 + Math.sin(a) * 0.15, 0.19], [Math.cos(a) * 0.235, 1.05 + Math.sin(a) * 0.235, 0.11], [Math.cos(a) * 0.15, 1.05 + Math.sin(a) * 0.15, 0.04]], 0.0022, 4, { caps: false }), P.metal); } for (let i = 0; i < 4; i++) k.add(slab([[0.03, -0.02], [0.13, -0.075], [0.2, -0.05], [0.205, 0.03], [0.12, 0.06], [0.03, 0.03]], 0.006, 0.002), mt(0x7fd0cc, 0.25), c[0], c[1], c[2] + 0.01, { rz: i * HP, ry: 0, rx: 0 }); k.add(cyl(0.035, 0.03, 0.02, 14), P.metal, 0, 1.05, 0.18, { rx: HP }); for (let i = 0; i < 4; i++) k.on(0.022, 0.014, 0.02, P.white, -0.05 + i * 0.033, 0.035, 0.13, { rx: 0.3 }); return k; }
export function ladder(h = 2.1) { const k = new Kit(), m = P.lightWood; for (const s of [-1, 1]) k.add(tube([[s * 0.22, 0, 0], [s * 0.17, h, 0]], 0.022, 6), m); for (let i = 1; i < 7; i++) { const y = i * h / 7, w = 0.22 - 0.05 * y / h; k.add(tube([[-w, y, 0], [w, y, 0]], 0.016, 6), tone(m, 0.9)); } return k; }
export function washer() {   // 直立式洗衣機，正面 +Z
  const k = new Kit(), m = P.white; k.add(soft(0.72, 0.86, 0.7, 0.035, 2), m, 0, 0.47, 0); k.on(0.66, 0.04, 0.64, P.dark, 0, 0, 0); k.add(slab([[-0.35, 0], [0.35, 0], [0.35, 0.05], [-0.2, 0.05], [-0.35, 0.13]], 0.72, 0.01), mt(0xdfe6ea, 0.3), 0, 0.89, 0, { ry: -HP, sx: 1 }); k.add(slab(rrect(0.56, 0.42, 0.04, 3), 0.012, 0.004, true), mt(0x9cc7d6, 0.1), 0, 0.948, 0.08, { rx: -HP }); k.on(0.2, 0.02, 0.03, m, 0, 0.95, 0.27); for (let i = 0; i < 5; i++) k.add(cyl(0.013, 0.013, 0.01, 10), i ? P.metal : P.redGlow, -0.2 + i * 0.07, 0.985, -0.24, { rx: 0.6 }); k.on(0.2, 0.06, 0.004, mt(0x2f6fb0, 0.4), 0.18, 0.7, 0.351); return k;
}
export function dryRack(l = 1.9, h = 1.5) {   // 曬衣架，長邊沿 X
  const k = new Kit(), m = P.metal; for (const s of [-1, 1]) { k.add(tube([[s * (l / 2 - 0.05), h, 0], [s * (l / 2 - 0.05), 0.02, 0.22]], 0.014, 7), m); k.add(tube([[s * (l / 2 - 0.05), h, 0], [s * (l / 2 - 0.05), 0.02, -0.22]], 0.014, 7), m); } k.add(tube([[-l / 2, h, 0], [l / 2, h, 0]], 0.016, 8), P.lightWood); k.add(tube([[-l / 2 + 0.05, 0.3, 0.18], [l / 2 - 0.05, 0.3, 0.18]], 0.009, 6), m);
  const shirt = (x, c, big = 1) => { const cl = mt(c, 0.95, { d: CLOTH }); k.add(tube([[x - 0.15, h - 0.09, 0], [x, h - 0.045, 0], [x + 0.15, h - 0.09, 0]], 0.006, 5), P.metal); k.add(tube([[x, h - 0.045, 0], [x, h - 0.0, 0]], 0.004, 5), P.metal); k.add(slab([[-0.17, -0.55], [0.17, -0.55], [0.165, -0.2], [0.27, -0.3], [0.32, -0.22], [0.19, -0.06], [0.06, 0], [0.03, -0.035], [-0.03, -0.035], [-0.06, 0], [-0.19, -0.06], [-0.32, -0.22], [-0.27, -0.3], [-0.165, -0.2]], 0.035, 0.015), cl, x, h - 0.075, 0, { s: big }); return cl; };
  shirt(-0.5, 0x6fa8c9); k.add(cyl(0.006, 0.006, 0.004, 6, 0), P.white, -0.5, h - 0.25, 0.018, { rx: HP }); shirt(0.12, 0xf0e2b4, 0.92); const p = mt(0x5a6b7c, 0.95, { d: CLOTH }); k.add(slab([[-0.16, 0], [0.16, 0], [0.17, -0.75], [0.04, -0.75], [0, -0.2], [-0.04, -0.75], [-0.17, -0.75]], 0.04, 0.012), p, 0.62, h - 0.03, 0); for (const s of [-1, 1]) k.on(0.02, 0.05, 0.03, P.redWood, 0.62 + s * 0.12, h - 0.03, 0); return k;
}
export function vacuum() {   // 吸塵器：原點在地面，吸頭朝 -Z
  const k = new Kit(), red = mt(0xc8322a, 0.22), grey = mt(0x4a4f55, 0.4); k.add(soft(0.34, 0.075, 0.2, 0.03, 2), grey, 0, 0.045, -0.34); k.on(0.32, 0.02, 0.02, red, 0, 0.03, -0.44); for (const s of [-1, 1]) k.add(cyl(0.028, 0.028, 0.02, 12), P.rubber, s * 0.13 - 0.01, 0.028, -0.26, { rz: -HP });
  k.add(tube([[0, 0.07, -0.33], [0, 0.95, 0.15]], 0.017, 8), P.metal); k.add(lathe([[0, 0], [0.06, 0.005], [0.082, 0.04], [0.085, 0.3], [0.07, 0.36], [0.03, 0.4], [0, 0.4]], 18), red, 0, 0.3, -0.16, { rx: 0.5 }); k.add(lathe([[0.0855, 0.1], [0.09, 0.115], [0.0855, 0.13]], 18), P.metal, 0, 0.3, -0.16, { rx: 0.5 }); k.add(lathe([[0.0855, 0.18], [0.088, 0.2], [0.088, 0.26], [0.0855, 0.28]], 18), mt(0xbfe3ea, 0.08), 0, 0.3, -0.16, { rx: 0.5 }); k.add(tube([[0, 0.92, 0.135], [0, 0.99, 0.17], [0, 1.0, 0.25], [0, 0.93, 0.26]], 0.02, 8, { curve: true }), grey); k.add(tube([[0.03, 0.62, -0.02], [0.1, 0.5, 0.05], [0.08, 0.25, -0.05], [0.02, 0.12, -0.3]], 0.012, 7, { curve: true, steps: 14 }), P.rubber); return k;
}
export function broom() { const k = new Kit(); k.add(tube([[0, 0.3, 0], [0, 1.35, 0]], 0.012, 7), P.lightWood); k.add(lathe([[0.02, 0], [0.035, 0.03], [0.02, 0.06]], 10), P.redWood, 0, 0.3, 0); k.add(slab([[-0.17, 0], [0.17, 0], [0.12, 0.17], [0.04, 0.32], [-0.04, 0.32], [-0.12, 0.17]], 0.045, 0.015), P.straw); for (const y of [0.17, 0.24]) k.on(0.24 - (y - 0.17) * 1.2, 0.012, 0.05, P.redWood, 0, y, 0); return k; }
export function gasTank(c = 0x9aa4a8) { const k = new Kit(), m = mt(c, 0.4, { m: 0.4 }); k.add(lathe([[0, 0.02], [0.13, 0.02], [0.15, 0.06], [0.155, 0.12], [0.155, 0.58], [0.13, 0.66], [0.05, 0.7], [0, 0.7]], 20), m); k.add(lathe([[0.12, 0], [0.13, 0], [0.13, 0.05], [0.12, 0.05]], 18), m); k.add(lathe([[0.09, 0.66], [0.095, 0.66], [0.095, 0.8], [0.09, 0.8]], 14, PI * 1.5), m); k.add(cyl(0.02, 0.018, 0.09, 10), P.brass, 0, 0.7, 0); return k; }
export function wateringCan() { const k = new Kit(), m = mt(0x3f8f8a, 0.3, { m: 0.2 }); k.add(lathe([[0, 0], [0.1, 0], [0.105, 0.01], [0.09, 0.2], [0.094, 0.205], [0.08, 0.205], [0, 0.18]], 18), m); k.add(tube([[0.09, 0.05, 0], [0.18, 0.13, 0], [0.27, 0.25, 0]], t => 0.018 - t * 0.006, 8), m); k.add(cyl(0.012, 0.036, 0.03, 12), m, 0.265, 0.24, 0, { rz: -0.8 }); k.add(tube([[-0.09, 0.05, 0], [-0.17, 0.12, 0], [-0.13, 0.24, 0], [0, 0.29, 0], [0.07, 0.2, 0]], 0.009, 7, { curve: true, steps: 14 }), m); return k; }
export function rockingChair() {   // 搖椅：原點在地面，椅背朝 +Z（跟原本一樣），會前後搖
  const k = new Kit(), m = P.honey; for (const s of [-1, 1]) { k.add(tube(Array.from({ length: 11 }, (_, i) => { const t = i / 10 * 2 - 1; return [s * 0.27, 0.02 + t * t * 0.1, t * 0.52]; }), 0.018, 7), m); for (const z of [-0.24, 0.2]) k.add(lathe([[0.016, 0], [0.022, 0.12], [0.015, 0.2], [0.02, 0.38]], 8), m, s * 0.27, 0.04, z); k.add(tube([[s * 0.28, 0.42, -0.2], [s * 0.3, 0.64, -0.24]], 0.014, 6), m); k.add(slab([[-0.26, 0], [0.27, 0], [0.27, 0.025], [-0.24, 0.03], [-0.28, 0.02]], 0.055, 0.01, true), m, s * 0.305, 0.635, 0.0, { ry: -HP }); k.add(tube([[s * 0.25, 0.42, 0.24], [s * 0.27, 1.18, 0.42]], 0.017, 7), m); }
  k.add(slab(rrect(0.58, 0.54, 0.08, 4), 0.035, 0.01, true), m, 0, 0.42, 0, { rx: -HP }); for (let i = 0; i < 6; i++) k.add(tube([[-0.18 + i * 0.072, 0.43, 0.24], [-0.19 + i * 0.076, 1.14, 0.41]], 0.0085, 6), tone(m, 0.92)); k.add(slab([[-0.3, 0], [0.3, 0], [0.29, 0.09], [0.15, 0.13], [0, 0.145], [-0.15, 0.13], [-0.29, 0.09]], 0.026, 0.008), m, 0, 1.1, 0.41, { rx: 0.2 }); k.add(soft(0.48, 0.06, 0.46, 0.028, 2, 0.015), P.rust, 0, 0.465, -0.01); k.add(soft(0.42, 0.36, 0.06, 0.028, 2, 0.015), P.rust, 0, 0.78, 0.29, { rx: 0.22 }); for (const z of [-0.24, 0.2]) k.add(tube([[-0.27, 0.2, z], [0.27, 0.2, z]], 0.01, 6), tone(m, 0.85)); return k;
}
export function sideTable(w = 0.55, h = 0.42, mat = P.wood) { const k = new Kit(), r = w / 2; k.add(lathe([[0, h - 0.035], [r - 0.02, h - 0.035], [r, h - 0.025], [r, h - 0.008], [r - 0.012, h], [0, h]], 26), mat); k.add(lathe([[0.05, 0.1], [0.028, 0.14], [0.034, 0.2], [0.022, h - 0.06], [0.06, h - 0.034]], 12), tone(mat, 0.92)); for (let i = 0; i < 3; i++) k.add(tube([[0, 0.13, 0], [Math.sin(i * PI * 2 / 3) * r * 0.45, 0.09, Math.cos(i * PI * 2 / 3) * r * 0.45], [Math.sin(i * PI * 2 / 3) * r * 0.82, 0.012, Math.cos(i * PI * 2 / 3) * r * 0.82]], 0.016, 6, { curve: true }), tone(mat, 0.9)); return k; }
export function squareTable(w = 0.5, h = 0.5, mat = P.honey) { return table(w, w, h, { mat, t: 0.03, legw: 0.045, shelf: 0.14, corner: 0.03, apron: 0.05, inset: 0.02 }); }
export function consoleTable(w = 2.4, h = 0.72, d = 0.36, mat = P.lightWood) { const k = table(w, d, h, { mat, t: 0.035, legw: 0.05, shelf: 0.16, corner: 0.02, apron: 0.09, inset: 0.02 }); const n = Math.max(2, Math.round(w / 0.7)); for (let i = 0; i < n; i++) drawer(k, w / n - 0.12, 0.07, -w / 2 + w / n * (i + 0.5), h - 0.08, d / 2 - 0.035, tone(mat, 1.1), { knob: true }); return k; }

// ====================================================================
// 可以拿起來的小東西和牆邊擺設（原點照舊版：拿在手上、丟出去時的中心）
// ====================================================================
export const cupProp = () => { const k = new Kit(); cup(k, 0, -0.027, 0, P.celadon, 1.1); return k; };
export const teapotProp = (mat = P.purpleClay) => { const k = new Kit(); teapot(k, 0, -0.08, 0, 1, mat); return k; };
export const keyTray = () => { const k = new Kit(); k.add(lathe([[0, -0.018], [0.09, -0.018], [0.125, 0.012], [0.135, 0.016], [0.128, 0.02], [0.088, -0.01], [0, -0.012]], 22), P.brass); k.add(tube(Array.from({ length: 13 }, (_, i) => [Math.cos(i / 6 * PI) * 0.024 + 0.02, -0.004, Math.sin(i / 6 * PI) * 0.024]), 0.003, 5, { caps: false }), P.metal); for (const [a, c] of [[0.5, P.steel], [1.3, P.brass], [2.4, P.steel]]) { const x = 0.02 + Math.cos(a) * 0.05, z = Math.sin(a) * 0.05; k.box(0.05, 0.004, 0.012, c, x, -0.003, z, { ry: -a, r: 0.001 }); k.add(cyl(0.013, 0.013, 0.004, 10, 0), c, x - Math.cos(a) * 0.022, -0.005, z - Math.sin(a) * 0.022); } k.box(0.03, 0.012, 0.022, P.redWood, -0.045, 0, 0.03, { r: 0.004 }); return k; };
export function telephone() {   // 紅色撥盤電話，正面 +Z，原點在底部
  const k = new Kit(), m = mt(0xd23b2e, 0.18);
  k.add(slab([[-0.1, 0], [0.1, 0], [0.1, 0.03], [-0.045, 0.1], [-0.1, 0.1]], 0.2, 0.008), m, 0, 0, 0, { ry: -HP });   // 前低後高的機身
  k.add(cyl(0.062, 0.062, 0.014, 24, 0.003), P.ivory, 0, 0.074, 0.03, { rx: 0.45 });
  k.add(cyl(0.024, 0.024, 0.02, 16, 0.003), m, 0, 0.078, 0.032, { rx: 0.45 });
  for (let i = 0; i < 10; i++) { const a = 0.9 + i * 0.5, r = 0.044; k.add(cyl(0.0085, 0.0085, 0.018, 10, 0), P.dark, Math.sin(a) * r, 0.0755 - Math.cos(a) * r * Math.sin(0.45), 0.031 + Math.cos(a) * r * Math.cos(0.45), { rx: 0.45 }); }
  for (const s of [-1, 1]) { k.box(0.022, 0.04, 0.03, m, s * 0.055, 0.115, -0.062, { r: 0.006 }); k.add(ball(0.034, 14, 8), P.dark, s * 0.105, 0.134, -0.058); }
  k.box(0.2, 0.026, 0.032, P.dark, 0, 0.152, -0.062, { r: 0.012 });   // 話筒
  return k;
}
export function mailbox() {   // 牆上的紅色信箱，背面貼牆 z=0，原點在中心
  const k = new Kit(), m = mt(0xc9302a, 0.32), d = tone(m, 0.75);
  k.box(0.36, 0.4, 0.15, m, 0, 0, 0.075, { r: 0.012 });
  k.box(0.4, 0.03, 0.2, d, 0, 0.212, 0.095, { r: 0.008, rx: 0.12 });   // 斜屋簷
  k.box(0.24, 0.022, 0.008, P.black, 0, 0.12, 0.151, { r: 0.002 }); k.box(0.27, 0.012, 0.018, P.brass, 0, 0.14, 0.156, { r: 0.003 });
  k.box(0.15, 0.09, 0.004, P.paper, 0.02, 0.155, 0.148, { rx: -0.18, rz: 0.1, r: 0.001 });   // 露出一截的明信片
  k.box(0.29, 0.2, 0.008, d, 0, -0.06, 0.151, { r: 0.006 }); k.add(cyl(0.013, 0.013, 0.014, 14, 0.002), P.brass, 0.11, -0.06, 0.15, { rx: HP });
  k.box(0.13, 0.085, 0.004, P.ivory, -0.03, -0.06, 0.156, { r: 0.002 }); for (const s of [-1, 1]) k.box(0.076, 0.006, 0.003, m, -0.03 + s * 0.029, -0.048, 0.1585, { rz: s * 0.62, r: 0.001 });   // 信封圖案
  return k;
}
export const alarmClock = () => { const k = new Kit(), m = mt(0xd23b2e, 0.2); k.add(cyl(0.062, 0.062, 0.05, 20, 0.008), m, 0, 0.018, -0.025, { rx: HP }); k.add(cyl(0.052, 0.052, 0.004, 20, 0), P.ivory, 0, 0.018, 0.0255, { rx: HP }); for (let i = 0; i < 12; i++) { const a = i / 6 * PI; k.box(0.003, 0.008, 0.002, P.dark, Math.sin(a) * 0.043, 0.018 + Math.cos(a) * 0.043, 0.0305, { rz: -a, r: 0.0005 }); } k.box(0.005, 0.03, 0.002, P.dark, 0.008, 0.028, 0.0315, { rz: -0.7, r: 0.0005 }); k.box(0.004, 0.038, 0.002, P.dark, -0.008, 0.034, 0.032, { rz: 0.4, r: 0.0005 }); for (const s of [-1, 1]) { k.add(ball(0.024, 10, 6, 0, 0.5), P.brass, s * 0.036, 0.074, 0, { rz: -s * 0.5 }); k.add(tube([[s * 0.03, -0.03, 0], [s * 0.042, -0.05, 0.008]], 0.006, 6), P.brass); } k.add(tube([[-0.03, 0.09, 0], [0, 0.115, 0], [0.03, 0.09, 0]], 0.004, 6, { curve: true }), P.brass); return k; };
export const riceBowl = () => { const k = new Kit(); k.add(lathe([[0, 0], [0.035, 0], [0.036, 0.012], [0.07, 0.035], [0.1, 0.078], [0.104, 0.084], [0.098, 0.084], [0.064, 0.04], [0, 0.03]], 22), P.blueGlaze); k.add(lathe([[0.0785, 0.047], [0.0885, 0.062], [0.0885, 0.066]], 22), P.white); const r = seeded(77); k.add(ball(0.09, 18, 7, 0, 0.5, 0.062), P.white, 0, 0.074, 0); for (let i = 0; i < 60; i++) { const a = r() * PI * 2, t = Math.sqrt(r()) * 0.9, x = Math.sin(a) * t * 0.086, z = Math.cos(a) * t * 0.086, y = 0.074 + Math.sqrt(Math.max(0, 1 - t * t)) * 0.061; k.add(ball(0.0055, 5, 3, 0, 1, 0.0045), P.white, x, y, z, { sx: 1.7, ry: r() * 3 }); } for (const s of [-1, 1]) k.add(tube([[0.13, 0.01, s * 0.008 - 0.11], [0.13, 0.01, s * 0.012 + 0.12]], 0.0045, 5), P.redWood); return k; };
export const fruitProp = () => { const k = new Kit(); fruitPlate(k, 0, 0, 0, 1.15, [0xf0862a, 0xd63a2c, 0x9cc044, 0xf2a53a]); return k; };
export const jewelBox = () => { const k = new Kit(), m = mt(0x7d1f26, 0.25); k.box(0.2, 0.08, 0.14, m, 0, -0.02, 0, { r: 0.01 }); k.add(slab([[-0.1, 0], [0.1, 0], [0.095, 0.03], [0.05, 0.046], [-0.05, 0.046], [-0.095, 0.03]], 0.14, 0.004), m, 0, 0.022, 0); for (const y of [-0.055, 0.02]) k.box(0.206, 0.008, 0.146, P.gold, 0, y, 0, { r: 0.002 }); k.box(0.028, 0.034, 0.008, P.gold, 0, 0.012, 0.073, { r: 0.003 }); for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(0.016, 0.076, 0.016, P.gold, s * 0.094, -0.02, t * 0.064, { r: 0.003 }); k.add(ball(0.012, 8, 6), P.redGlow, 0, 0.072, 0); return k; };
export const album = () => { const k = new Kit(), m = mt(0x2d6a45, 0.7, { d: CLOTH }); k.box(0.21, 0.03, 0.155, P.paper, 0.003, 0, 0, { r: 0.003 }); for (const s of [-1, 1]) k.box(0.22, 0.007, 0.165, m, 0, s * 0.019, 0, { r: 0.002 }); k.box(0.012, 0.045, 0.165, m, -0.107, 0, 0, { r: 0.004 }); k.box(0.1, 0.002, 0.07, P.gold, 0.005, 0.0235, 0, { r: 0.0005 }); k.box(0.086, 0.0025, 0.056, P.paper, 0.005, 0.0238, 0, { r: 0.0005 }); return k; };
export const pocketWatch = () => { const k = new Kit(), m = mt(0xf0b93c, 0.2, { m: 0.9, e: 0.35 }); k.add(lathe([[0, -0.016], [0.07, -0.014], [0.09, -0.004], [0.09, 0.006], [0.078, 0.014], [0.074, 0.01], [0, 0.01]], 24), m); k.add(cyl(0.074, 0.074, 0.003, 24, 0), P.ivory, 0, 0.0095, 0); for (let i = 0; i < 12; i++) { const a = i / 6 * PI; k.box(0.004, 0.002, 0.012, P.dark, Math.sin(a) * 0.06, 0.0135, Math.cos(a) * 0.06, { ry: a, r: 0.0005 }); } k.box(0.005, 0.002, 0.045, P.dark, 0.01, 0.0145, -0.016, { ry: -0.6, r: 0.0005 }); k.box(0.004, 0.002, 0.06, P.dark, -0.012, 0.015, -0.024, { ry: 0.45, r: 0.0005 }); k.add(tube(Array.from({ length: 13 }, (_, i) => [Math.cos(i / 6 * PI) * 0.024, 0, -0.115 + Math.sin(i / 6 * PI) * 0.024]), 0.006, 6, { caps: false }), m); k.add(cyl(0.012, 0.012, 0.016, 10), m, 0, 0, -0.098, { rx: HP }); for (let i = 0; i < 9; i++) k.add(tube(Array.from({ length: 7 }, (_, j) => [Math.cos(j / 3 * PI) * 0.009, 0, Math.sin(j / 3 * PI) * 0.013]), 0.0026, 4, { caps: false }), m, 0.02 + i * 0.018, -0.008, -0.14 - Math.sin(i * 0.8) * 0.02, { ry: HP + 0.3, rx: i % 2 ? HP : 0 }); return k; };
export function offerBox(sign) {   // 賽錢箱：上面一格一格的木條，投得進去、拿不出來
  const k = new Kit(), m = P.redWood, d = P.darkWood; k.on(0.84, 0.06, 0.52, d, 0, 0, 0, { r: 0.012 }); k.on(0.74, 0.5, 0.42, m, 0, 0.06, 0, { r: 0.012 }); for (const x of [-1, 1]) for (const z of [-1, 1]) k.on(0.07, 0.52, 0.07, d, x * 0.355, 0.05, z * 0.2, { r: 0.012 }); for (const z of [-1, 1]) k.box(0.86, 0.075, 0.055, d, 0, 0.6, z * 0.235, { r: 0.012 }); for (const x of [-1, 1]) k.box(0.055, 0.075, 0.53, d, x * 0.4, 0.6, 0, { r: 0.012 }); k.box(0.7, 0.01, 0.4, P.black, 0, 0.555, 0);
  for (let i = -4; i <= 4; i++) k.add(slab([[-0.034, 0], [0, 0.034], [0.034, 0], [0, -0.014]], 0.43, 0.003), P.brass, i * 0.078, 0.6, 0); k.box(0.56, 0.3, 0.012, d, 0, 0.32, 0.213); k.pic(0.5, 0.25, sign, 0, 0.32, 0.2205); for (const x of [-1, 1]) for (const y of [-1, 1]) k.add(ball(0.011, 8, 5), P.brass, x * 0.262, 0.32 + y * 0.132, 0.219); for (const x of [-1, 1]) k.add(tube([[x * 0.385, 0.36, -0.06], [x * 0.41, 0.31, 0], [x * 0.385, 0.36, 0.06]], 0.01, 6, { curve: true }), P.brass); return k;
}
export function noteBoard(art) {   // 立在牆邊的留言板，上面一片小屋簷
  const k = new Kit(), d = P.darkWood; for (const s of [-1, 1]) { k.on(0.06, 1.66, 0.06, d, s * 0.46, 0, 0, { r: 0.012, grain: 1 }); k.on(0.09, 0.05, 0.26, d, s * 0.46, 0, 0.01, { r: 0.012 }); } k.box(0.98, 0.76, 0.045, d, 0, 1.17, 0, { r: 0.01 }); k.pic(0.88, 0.66, art, 0, 1.17, 0.0245); for (const [w, h, x, y] of [[0.98, 0.05, 0, 1.53], [0.98, 0.05, 0, 0.81], [0.05, 0.76, -0.465, 1.17], [0.05, 0.76, 0.465, 1.17]]) k.box(w, h, 0.075, P.wood, x, y, 0.005, { r: 0.008 }); for (const f of [-1, 1]) k.box(1.16, 0.03, 0.17, P.redWood, 0, 1.66, f * 0.062 + 0.01, { rx: f * 0.55, r: 0.008 }); k.box(1.18, 0.035, 0.045, P.redDeep, 0, 1.705, 0.01, { r: 0.01 }); k.on(0.5, 0.02, 0.09, P.wood, 0, 0.72, 0.03); pencils(k, 0.16, 0.74, 0.035); return k;
}
export const switchPlate = () => { const k = new Kit(); k.box(0.17, 0.23, 0.022, P.ivory, 0, 0, 0.011, { r: 0.009 }); k.box(0.105, 0.155, 0.006, mt(0xded3bb, 0.4), 0, 0, 0.023, { r: 0.003 }); return k; };
export const switchRocker = () => { const k = new Kit(); k.box(0.085, 0.12, 0.024, P.white, 0, -0.012, 0, { r: 0.007 }); return k; };
export const dirtPile = () => {   // 灰塵、紙屑、糖果紙
  const k = new Kit(), R = Math.random, d = mt(0x8b8378, 1, { d: SPECK }); for (let i = 0; i < 9; i++) k.add(ball(0.05 + R() * 0.07, 8, 4, 0, 0.5, 0.02 + R() * 0.02), tone(d, 0.85 + R() * 0.35), (R() - 0.5) * 0.6, -0.018, (R() - 0.5) * 0.6, { ry: R() * 3, sx: 1.4 }); for (let i = 0; i < 4; i++) { const g = ball(0.045 + R() * 0.015, 7, 5); for (let q = 0; q < g.p.length; q++) g.p[q] *= 0.82 + 0.36 * R(); k.add(g, P.paper, (R() - 0.5) * 0.6, 0.02, (R() - 0.5) * 0.6, { ry: R() * 6 }); } for (const c of [0xd63a2c, 0x3b7fb8, 0xf2b84b]) k.box(0.05, 0.012, 0.025, mt(c, 0.3), (R() - 0.5) * 0.6, -0.008, (R() - 0.5) * 0.6, { ry: R() * 3, r: 0.004 }); for (let i = 0; i < 5; i++) k.add(leaf(0.09, 0.045, 0.8, { seg: 2 }), mt(0xa8743a, 0.8), (R() - 0.5) * 0.66, 0.012, (R() - 0.5) * 0.66, { ry: R() * 6 }); return k;
};
export const fish = c => { const k = new Kit(), m = mt(c, 0.25); k.add(ball(0.034, 10, 7), m, 0, 0, 0, { sx: 1.6, sy: 1.05, sz: 0.55 }); k.add(slab([[-0.045, 0], [-0.1, 0.034], [-0.088, 0], [-0.1, -0.034]], 0.004, 0.001), tone(m, 0.9), 0, 0, 0); k.add(slab([[0.02, 0.026], [-0.03, 0.056], [-0.035, 0.024]], 0.004, 0.001), tone(m, 0.9)); for (const s of [-1, 1]) k.add(ball(0.0055, 6, 4), P.dark, 0.035, 0.008, s * 0.014); return k; };
export const mahjongTile = () => { const k = new Kit(); k.box(0.046, 0.066, 0.018, P.ivory, 0, 0, 0.007, { r: 0.004 }); k.box(0.046, 0.066, 0.016, mt(0x1f8a5c, 0.25), 0, 0, -0.01, { r: 0.004 }); k.box(0.022, 0.03, 0.002, mt(0xc1272d, 0.5), 0, 0.004, 0.0163, { r: 0.0005 }); return k; };
export const memento = () => { const k = new Kit(); k.box(0.3, 0.035, 0.22, P.paper, 0, 0, 0, { r: 0.004 }); for (const s of [-1, 1]) k.box(0.31, 0.009, 0.23, mt(0x6b3f28, 0.6), 0, s * 0.022, 0, { r: 0.003 }); k.add(tube([[-0.155, 0.028, 0], [0.155, 0.028, 0]], 0.007, 5), P.redWood); k.add(tube([[0, 0.028, -0.115], [0, 0.028, 0.115]], 0.007, 5), P.redWood); k.add(ball(0.016, 8, 6), P.redWood, 0, 0.034, 0); return k; };
export const charmPacket = () => { const k = new Kit(); k.add(soft(0.2, 0.06, 0.14, 0.02, 2, 0.006), mt(0xb91c1c, 0.8, { d: CLOTH })); k.add(tube([[-0.1, 0.034, 0], [0.1, 0.034, 0]], 0.006, 5), P.gold); k.add(tube([[0, 0.034, -0.07], [0, 0.034, 0.07]], 0.006, 5), P.gold); for (const s of [-1, 1]) k.add(tube(Array.from({ length: 9 }, (_, i) => [s * (0.022 + Math.cos(i / 4 * PI) * 0.02), 0.046, Math.sin(i / 4 * PI) * 0.013]), 0.004, 5, { caps: false }), P.gold); return k; };
export const parcel = (gift = false) => { const k = new Kit(); if (gift) { k.box(0.22, 0.2, 0.22, mt(0xc8222a, 0.35), 0, 0, 0, { r: 0.008 }); k.box(0.228, 0.05, 0.228, mt(0xd63a34, 0.35), 0, 0.09, 0, { r: 0.008 }); k.box(0.036, 0.206, 0.232, P.gold, 0, 0.014, 0, { r: 0.003 }); k.box(0.232, 0.206, 0.036, P.gold, 0, 0.014, 0, { r: 0.003 }); for (const s of [-1, 1]) k.add(tube(Array.from({ length: 9 }, (_, i) => [s * (0.04 + Math.cos(i / 4 * PI) * 0.036), 0.14 + Math.sin(i / 4 * PI) * 0.018, 0]), 0.012, 6, { caps: false, flat: 1.6 }), P.gold); } else { k.box(0.36, 0.28, 0.3, P.card, 0, 0, 0, { r: 0.006 }); k.box(0.06, 0.284, 0.304, mt(0xe2cfa4, 0.3), 0, 0, 0, { r: 0.003 }); k.box(0.12, 0.08, 0.004, P.paper, 0.1, 0.03, 0.151, { r: 0.001 }); k.box(0.07, 0.008, 0.005, P.dark, 0.1, 0.045, 0.152, { r: 0.001 }); k.box(0.09, 0.008, 0.005, P.dark, 0.1, 0.025, 0.152, { r: 0.001 }); } return k; };
