// 房子本體：光線貼圖的分配、牆、窗、門、樑、屋頂，以及植物和院子裡的東西。
// 牆和地板的光存在一張大貼圖裡，每一片牆分到其中一塊（chart）；順序固定，烘焙檔才對得起來。
import { THREE } from './core.js';
import { Kit, P, mt, tone, rb, board, soft, lathe, cyl, ball, tube, slab, rrect, leaf, blossom, sheet, seeded, WOOD, CLOTH, SPECK, WEAVE, TILE, JADE, BOARD, BRICK, ROOF, PAVER, PIC, BREEZE } from './kit.js';

const PI = Math.PI, HP = PI / 2;

// ====================================================================
// 光線貼圖
// ====================================================================
export const LM = { charts: [], todo: [], W: 2048, H: 4 };
// 一塊受光面：左下角 o、兩個方向 u v（單位長）、大小 w x h 公尺、dens＝一格幾公尺
export function chart(o, u, v, w, h, dens, room, kind = '') {
  const c = { o, u, v, w, h, nx: Math.max(3, Math.ceil(w / dens)), ny: Math.max(3, Math.ceil(h / dens)), room, kind, x: 0, y: 0 };
  LM.charts.push(c);
  return c;
}
export function packCharts() {
  const list = LM.charts.map((c, i) => ({ c, i })).sort((a, b) => b.c.ny - a.c.ny || a.i - b.i), pad = 2, W = LM.W;
  const shelves = [];
  let H = 0;
  for (const { c } of list) {
    const w = c.nx + pad * 2, h = c.ny + pad * 2;
    let s = shelves.find(q => q.h >= h && q.x + w <= W && h > q.h * 0.55) || shelves.find(q => q.h >= h && q.x + w <= W && q.h - h < 60);
    if (!s) { s = { y: H, h, x: 0 }; shelves.push(s); H += h; }
    c.x = s.x + pad; c.y = s.y + pad;
    s.x += w;
  }
  LM.H = Math.ceil(H / 8) * 8;
  for (const { g, ch } of LM.todo) {
    const p = g.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const c = ch[i], x = p.getX(i) - c.o[0], y = p.getY(i) - c.o[1], z = p.getZ(i) - c.o[2];
      const s = Math.min(1, Math.max(0, (x * c.u[0] + y * c.u[1] + z * c.u[2]) / c.w)), t = Math.min(1, Math.max(0, (x * c.v[0] + y * c.v[1] + z * c.v[2]) / c.h));
      a[i * 3] = (c.x + s * c.nx) / W; a[i * 3 + 1] = (c.y + t * c.ny) / LM.H; a[i * 3 + 2] = c.room;
    }
    g.setAttribute('aLm', new THREE.BufferAttribute(a, 3));
  }
}
// 吃光線貼圖的零件組：先 use(chart) 再加零件
export class LKit extends Kit {
  constructor() { super(); this.ch = []; this.cur = null; }
  use(c) { this.cur = c; return this; }
  add(...a) { super.add(...a); while (this.ch.length < this.p.length / 3) this.ch.push(this.cur); return this; }
  // 一塊長方形：左下角 o、方向 U V、法線 N
  quad(o, U, V, w, h, N, mat, u0 = 0, v0 = 0, us = 1) {
    const b = this.p.length / 3, c = new THREE.Color(mat.c).convertLinearToSRGB();
    for (let i = 0; i < 4; i++) {
      const s = (i % 2) * w, t = (i > 1 ? 1 : 0) * h;
      this.p.push(o[0] + U[0] * s + V[0] * t, o[1] + U[1] * s + V[1] * t, o[2] + U[2] * s + V[2] * t);
      this.n.push(...N); this.u.push((u0 + s) * us, (v0 + t) * us); this.c.push(c.r, c.g, c.b, 1); this.m.push(mat.r, mat.m, mat.d / 32, mat.e / 2); this.ch.push(this.cur);
    }
    const flip = (U[1] * V[2] - U[2] * V[1]) * N[0] + (U[2] * V[0] - U[0] * V[2]) * N[1] + (U[0] * V[1] - U[1] * V[0]) * N[2] < 0;
    if (flip) this.i.push(b, b + 3, b + 1, b, b + 2, b + 3); else this.i.push(b, b + 1, b + 3, b, b + 3, b + 2);
    return this;
  }
  geometry() { const g = super.geometry(); LM.todo.push({ g, ch: this.ch }); return g; }
}

// ====================================================================
// 牆
// ====================================================================
const upper = mt(0xf1e4ca, 0.92, { d: PIC }), green = mt(0xa9c39d, 0.8, { d: PIC }), teaWall = mt(0xe9dcbc, 0.95, { d: PIC }), grey = mt(0xd9d3c6, 0.95, { d: PIC });
const tileW = mt(0xefeee6, 0.16, { d: TILE }), tileG = mt(0x8fbfa4, 0.16, { d: TILE }), tileB = mt(0xd7dfd6, 0.2, { d: TILE });
const outTop = mt(0xe6d8bc, 0.95, { d: SPECK }), outBrick = mt(0xa8543a, 0.9, { d: BRICK });
const wood = tone(P.darkWood, 1.18);
// 每個房間牆面的樣子：bands＝由下往上的顏色，trims＝[高度, 厚(高), 凸出, 材料]
const STYLE = {
  room: { bands: [[0, 0.95, green], [0.95, 9, upper]], trims: [[0, 0.13, 0.022, wood], [0.94, 0.055, 0.026, wood], [3.18, 0.12, 0.03, wood]] },
  bath: { bands: [[0, 1.05, tileG], [1.05, 9, tileW]], trims: [[0, 0.1, 0.014, mt(0x5f9580, 0.2)], [1.05, 0.02, 0.014, mt(0xe9ece2, 0.2)], [1.07, 0.07, 0.01, mt(0x7fae97, 0.2, { d: 10 })], [1.14, 0.02, 0.014, mt(0xe9ece2, 0.2)], [3.18, 0.12, 0.03, wood]] },
  tea: { bands: [[0, 9, teaWall]], trims: [[0, 0.1, 0.02, wood], [2.12, 0.1, 0.03, wood], [3.18, 0.12, 0.03, wood]], posts: 1.75 },
  plain: { bands: [[0, 9, grey]], trims: [[0, 0.1, 0.014, wood], [3.18, 0.12, 0.03, wood]] },
  balcony: { bands: [[0, 1.2, tileB], [1.2, 9, upper]], trims: [[0, 0.1, 0.014, mt(0x5b7f76, 0.3)], [1.2, 0.045, 0.02, wood], [3.18, 0.12, 0.03, wood]] },
  out: { bands: [[0, 0.85, outBrick], [0.85, 9, outTop]], trims: [[0, 0.12, 0.05, mt(0x8d867a, 0.95, { d: SPECK })], [0.84, 0.07, 0.05, mt(0xcabfa6, 0.9, { d: SPECK })]] },
};
const styleName = id => ({ bath: 'bath', tea: 'tea', storage: 'plain', balcony: 'balcony' }[id] || (id ? 'room' : 'out'));
const WALL_UV = 1 / 2.4;   // 灰泥貼圖一張蓋 2.4 公尺
// 一段牆：沿 X（along）或沿 Z，位置 at，高 y0~y1，中間有窗洞 holes [{a,b,y0,y1}]。
// range＝{'-1': [a,b], '1': [a,b]}：兩面各自看得到的範圍（被別面牆擋住的部分不畫）
// roomOf(x,z) 回傳 [房間編號, 房間代號]；ends＝兩頭要不要封起來
export function wallPiece({ along, at, range, y0, y1, T, holes = [], roomOf, ends = [0, 0], dens = 0.05 }) {
  const k = new LKit(), U = along ? [1, 0, 0] : [0, 0, 1], V = [0, 1, 0];
  const pos = (s, y, off) => (along ? [s, y, at + off] : [at + off, y, s]);
  for (const side of [-1, 1]) {
    const N = along ? [0, 0, side] : [side, 0, 0], off = side * T / 2, [a, b] = range[side];
    if (b - a < 0.02) continue;
    const mid = (a + b) / 2, [room, id] = roomOf(...(along ? [mid, at + side * (T / 2 + 0.06)] : [at + side * (T / 2 + 0.06), mid]));
    const st = STYLE[styleName(id)], c = chart(pos(a, y0, off), U, V, b - a, y1 - y0, id ? dens : 0.11, room, 'wall');
    c.n = N;
    k.use(c);
    const hs = holes.filter(h => h.b > a && h.a < b), sx = [...new Set([a, b, ...hs.flatMap(h => [h.a, h.b])])].filter(v => v >= a && v <= b).sort((m, n) => m - n);
    for (const [b0, b1, mat] of st.bands) {
      const lo = Math.max(b0, y0), hi = Math.min(b1, y1);
      if (hi - lo < 0.005) continue;
      const sy = [...new Set([lo, hi, ...hs.flatMap(h => [h.y0, h.y1])])].filter(v => v >= lo && v <= hi).sort((m, n) => m - n);
      for (let j = 0; j < sy.length - 1; j++) {
        let run = null;   // 橫向相連的格子合成一片
        const flush = e => { if (run !== null) k.quad(pos(run, sy[j], off), U, V, e - run, sy[j + 1] - sy[j], N, mat, run, sy[j], mat.d === PIC ? WALL_UV : 1); run = null; };
        for (let i = 0; i < sx.length - 1; i++) {
          const mx = (sx[i] + sx[i + 1]) / 2, my = (sy[j] + sy[j + 1]) / 2, hole = hs.some(h => mx > h.a && mx < h.b && my > h.y0 && my < h.y1);
          if (hole) flush(sx[i]); else if (run === null) run = sx[i];
        }
        flush(b);
      }
    }
    // 踢腳板、腰線、天花線。窗洞的地方要斷開
    const bar = (y, h, d, mat, s0, s1) => {
      let cur = s0;
      const put = (p, q) => { if (q - p > 0.03) { const e = pos((p + q) / 2, y + h / 2, off + side * d / 2); k.add(along ? rb(q - p, h, d, 0.006, 0) : rb(d, h, q - p, 0.006, 2), mat, ...e); } };
      for (const q of hs.filter(q => y + h > q.y0 - 0.12 && y < q.y1 + 0.12).sort((m, n) => m.a - n.a)) { put(cur, q.a - 0.09); cur = q.b + 0.09; }
      put(cur, s1);
    };
    for (const [y, h, d, mat] of st.trims) if (y >= y0 - 0.01 && y + h <= y1 + 0.01) bar(y, h, d, mat, a, b);
    if (st.posts && y0 < 0.1) { const n = Math.max(1, Math.round((b - a) / st.posts)); for (let i = 0; i <= n; i++) { const s = Math.min(b - 0.06, Math.max(a + 0.06, a + (b - a) * i / n)); if (!hs.some(h => s > h.a - 0.16 && s < h.b + 0.16)) { const e = pos(s, (y0 + y1) / 2, off + side * 0.011); k.add(along ? rb(0.1, y1 - y0, 0.022, 0.006, 1) : rb(0.022, y1 - y0, 0.1, 0.006, 1), wood, ...e); } } }
  }
  // 沒有接到別面牆的那一頭要封起來
  [-1, 1].forEach((dir, e) => {
    if (!ends[e]) return;
    const s = range.full[e], o = along ? [s, y0, at - T / 2] : [at - T / 2, y0, s], u = along ? [0, 0, 1] : [1, 0, 0], N = along ? [dir, 0, 0] : [0, 0, dir];
    const [room, id] = roomOf(...(along ? [s + dir * 0.1, at] : [at, s + dir * 0.1])), c = chart(o, u, V, T, y1 - y0, 0.06, room, 'wall');
    c.n = N;
    k.use(c);
    const st = STYLE[styleName(id)];
    for (const [b0, b1, mat] of st.bands) { const lo = Math.max(b0, y0), hi = Math.min(b1, y1); if (hi > lo) k.quad([o[0], lo, o[2]], u, V, T, hi - lo, N, mat, 0, lo, mat.d === PIC ? WALL_UV : 1); }
    for (const [y, h, d, mat] of st.trims) if (y >= y0 - 0.01 && y + h <= y1 + 0.01) k.add(along ? rb(d, h, T + d * 2, 0.006, 2) : rb(T + d * 2, h, d, 0.006, 0), mat, along ? s + dir * d / 2 : at, y + h / 2, along ? at : s + dir * d / 2);
  });
  return k;
}
export const floorMat = { wood: mt(0xffffff, 0.46, { d: PIC }), tile: mt(0xffffff, 0.3, { d: PIC }), tatami: mt(0xffffff, 0.92, { d: PIC }), bath: mt(0xe7ebe4, 0.3, { d: 10 }), stone: mt(0xb7afa1, 0.8, { d: PAVER }) };
export const floorScale = { wood: 1 / 1.28, tile: 1 / 1.2, tatami: 1 / 1.8, bath: 1, stone: 1 };

// ====================================================================
// 窗：深色木框、兩三格窗扇、外側老式鐵窗花。原點在窗洞中心，屋內朝 +Z
// ====================================================================
const grille = mt(0x4f7f6b, 0.5, { m: 0.3 });
const curl = (k, x, y, z, s, fx, fy) => k.add(tube([[0, -0.11, 0], [0.012, 0.0, 0], [0.05, 0.075, 0], [0.095, 0.06, 0], [0.09, 0.022, 0], [0.06, 0.03, 0]], 0.006, 5, { curve: true, steps: 11 }), grille, x, y, z, { sx: s * fx, sy: s * fy, sz: s });
export function windowKit(w, h, T = 0.24) {
  const k = new Kit(), m = P.darkWood, d = T + 0.07, f = 0.085, in1 = T / 2 + 0.035;
  for (const s of [-1, 1]) { k.box(f, h + f * 2, d, m, s * (w + f) / 2, 0, 0, { r: 0.01, grain: 1 }); }
  k.box(w + 0.02, f, d, m, 0, (h + f) / 2, 0, { r: 0.01 }); k.box(w + 0.3, 0.05, 0.15, m, 0, -h / 2 - 0.03, in1 + 0.02, { r: 0.012 }); k.box(w + 0.02, f, d, m, 0, -(h + f) / 2, 0, { r: 0.01 });
  k.box(w + 0.26, 0.05, 0.12, mt(0xcabfa6, 0.9, { d: SPECK }), 0, -h / 2 - 0.05, -T / 2 - 0.05);
  const n = Math.max(1, Math.round(w / 0.82)), cw = w / n, small = h < 0.8, ty = small ? 0 : h / 2 - Math.min(0.34, h * 0.27);
  for (let i = 1; i < n; i++) k.box(0.055, h, 0.09, m, -w / 2 + cw * i, 0, 0.02, { r: 0.008, grain: 1 });
  if (!small) k.box(w, 0.05, 0.085, m, 0, ty, 0.02, { r: 0.008 });
  for (let i = 0; i < n; i++) {   // 窗扇
    const x = -w / 2 + cw * (i + 0.5), lo = -h / 2, hi = small ? h / 2 : ty, mid = (lo + hi) / 2, ww = cw - 0.05;
    for (const s of [-1, 1]) { k.box(0.034, hi - lo, 0.04, tone(m, 1.15), x + s * (ww / 2 - 0.012), mid, 0.03, { r: 0.006, grain: 1 }); k.box(ww, 0.036, 0.04, tone(m, 1.15), x, s > 0 ? hi - 0.03 : lo + 0.018, 0.03, { r: 0.006 }); }
    if (!small) { k.box(ww, 0.02, 0.026, tone(m, 1.15), x, mid, 0.03, { r: 0.004 }); k.box(0.02, h / 2 - ty - 0.02, 0.026, tone(m, 1.15), x, (ty + h / 2) / 2, 0.03, { r: 0.004, grain: 1 }); }
    // 鐵窗花
    const z = -T / 2 - 0.012, bars = Math.max(2, Math.round(cw / 0.15));
    for (let j = 0; j <= bars; j++) k.add(tube([[x - cw / 2 + cw * j / bars, -h / 2, z], [x - cw / 2 + cw * j / bars, h / 2, z]], 0.0055, 4, { caps: false }), grille);
    if (!small) {
      for (const y of [lo + 0.08, hi - 0.06]) k.add(tube([[x - cw / 2, y, z], [x + cw / 2, y, z]], 0.007, 4, { caps: false }), grille);
      const s = Math.min(1.25, (hi - lo) / 0.62), my = mid;
      for (const fx of [-1, 1]) for (const fy of [-1, 1]) curl(k, x + fx * 0.012, my + fy * 0.13 * s, z + 0.008, s, fx, fy);
      k.add(tube(Array.from({ length: 13 }, (_, q) => [x + Math.cos(q / 12 * PI * 2) * 0.05, (ty + h / 2) / 2 + Math.sin(q / 12 * PI * 2) * 0.05, z + 0.008]), 0.0055, 4, { caps: false }), grille);
    }
  }
  return k;
}
export function curtains(w, h, c = 0xe9dcc0, tie = true) {   // 左右兩片窗簾＋木桿，原點同窗戶
  const k = new Kit(), m = mt(c, 0.95, { d: CLOTH }), top = h / 2 + 0.22, H = h + 0.52, z = 0.235;
  k.add(tube([[-w / 2 - 0.28, top, z], [w / 2 + 0.28, top, z]], 0.018, 8), P.darkWood); for (const s of [-1, 1]) { k.add(ball(0.035, 10, 7), P.darkWood, s * (w / 2 + 0.29), top, z); k.add(tube([[s * (w / 2 + 0.16), top, 0.12], [s * (w / 2 + 0.16), top, z]], 0.01, 6), P.brass); }
  const pw = Math.min(0.52, w * 0.3); for (const s of [-1, 1]) { const x = s * (w / 2 + 0.12 - pw / 2 + 0.06); k.add(drape(pw, H, 5, 0.028, tie ? 0.62 : 1), m, x, top - H / 2, z); if (tie) k.add(tube([[x - pw * 0.31, top - H * 0.68, z], [x, top - H * 0.69, z + 0.06], [x + pw * 0.31, top - H * 0.67, z]], 0.016, 6, { curve: true, flat: 0.5 }), tone(m, 0.75)); }
  return k;
}
export function drape(w, h, n = 6, depth = 0.04, gather = 1, at = 0.32) {   // 有皺摺的布，前後兩面都有
  const g = { p: [], n: [], u: [], i: [] }, X = n * 5, Y = 8;
  for (const f of [1, -1]) {
    const base = g.p.length / 3;
    for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) {
      const u = i / X, v = j / Y, q = Math.exp(-(((v - at) / 0.16) ** 2)), pinch = gather === 1 ? 1 : 1 - (1 - gather) * q - (v < at ? (1 - gather) * 0.35 * (1 - q) : 0);
      const a = u * n * PI * 2, x = (u - 0.5) * w * pinch, z = Math.sin(a) * depth, dz = Math.cos(a) * depth * n * PI * 2 / (w * pinch), l = Math.hypot(dz, 1);
      g.p.push(x, (v - 0.5) * h, z - (f < 0 ? 0.003 : 0)); g.n.push(-dz / l * f, 0, f / l); g.u.push(u * w, v * h);
    }
    for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const a = base + j * (X + 1) + i, b = a + X + 1; if (f > 0) g.i.push(a, a + 1, b + 1, a, b + 1, b); else g.i.push(a, b + 1, a + 1, a, b, b + 1); }
  }
  return g;
}

// ====================================================================
// 門：原點在門軸的地面，門片往 +X 延伸
// ====================================================================
export function doorLeaf(kind, w, h = 2.19) {
  const k = new Kit(), cx = w / 2, lw = w - 0.092, t = 0.045;
  const m = kind === 'front' ? mt(0x8c1f1a, 0.3, { d: WOOD }) : kind === 'back' ? mt(0x4f7a6c, 0.42) : P.honey, dk = tone(m, 0.72);
  if (kind === 'back') {   // 後門：上半玻璃、下半百葉
    for (const s of [-1, 1]) k.on(0.1, h, t, m, cx + s * (lw / 2 - 0.05), 0.01, 0, { r: 0.008, grain: 1 });
    for (const [y, hh] of [[0.01, 0.2], [0.98, 0.12], [h - 0.13, 0.13]]) k.on(lw - 0.18, hh, t, m, cx, y, 0, { r: 0.008 });
    for (let i = 0; i < 9; i++) k.box(lw - 0.2, 0.085, 0.012, dk, cx, 0.27 + i * 0.079, 0, { rx: 0.6, r: 0.003 });
    for (let i = 1; i < 3; i++) k.on(0.022, h - 1.23, 0.03, m, cx - lw / 2 + 0.1 + (lw - 0.2) * i / 3, 1.1, 0); k.on(lw - 0.2, 0.022, 0.03, m, cx, 1.58, 0);
  } else {
    k.on(lw, h, t - 0.012, tone(m, 0.86), cx, 0.01, 0, { r: 0.006, grain: 1 });
    const cols = kind === 'front' ? 2 : 2, rows = kind === 'front' ? [[0.16, 0.62], [0.86, 0.34], [1.28, 0.74]] : [[0.16, 0.7], [0.98, 0.22], [1.3, 0.72]];
    for (const f of [-1, 1]) {
      for (const s of [-1, 0, 1]) k.on(s ? 0.11 : 0.09, h, 0.014, m, cx + s * (lw / 2 - 0.055), 0.01, f * t / 2, { r: 0.004, grain: 1 });
      for (const [y, hh] of [[0.01, 0.15], ...rows.slice(0, -1).map(([ry, rh], i) => [ry + rh, rows[i + 1][0] - ry - rh]), [rows[2][0] + rows[2][1], h - rows[2][0] - rows[2][1]]]) k.on(lw - 0.2, hh, 0.014, m, cx, y, f * t / 2, { r: 0.004 });
      for (let c = 0; c < cols; c++) for (const [y, hh] of rows) k.on(lw / 2 - 0.19, hh - 0.09, 0.012, tone(m, 0.95), cx + (c ? 1 : -1) * (lw / 4 - 0.005), y + 0.045, f * (t / 2 - 0.004), { r: 0.006, grain: 1 });
    }
  }
  for (const f of [-1, 1]) {   // 門把
    const x = w - 0.12, z = f * (t / 2 + 0.006);
    k.add(slab(rrect(0.045, 0.2, 0.02, 3), 0.008, 0.002, true), P.brass, x, 1.02, z);
    if (kind === 'wood') k.add(lathe([[0.012, 0], [0.012, 0.03], [0.03, 0.042], [0.032, 0.06], [0.02, 0.072], [0, 0.075]], 12), P.brass, x, 1.04, z, { rx: f * HP });
    else k.add(tube([[x, 1.05, z], [x, 1.05, z + f * 0.05], [x - 0.11, 1.05, z + f * 0.05]], 0.011, 7), P.brass);
  }
  if (kind === 'front') for (const f of [-1, 1]) { k.add(tube(Array.from({ length: 15 }, (_, i) => [cx + Math.sin(i / 14 * PI * 2) * 0.055, 1.52 - Math.cos(i / 14 * PI * 2) * 0.055, f * (t / 2 + 0.03)]), 0.007, 6, { caps: false }), P.brass); k.add(ball(0.032, 10, 7), P.brass, cx, 1.57, f * (t / 2 + 0.012), { sz: 0.6 }); }
  return k;
}
export function doorFrame(w, T = 0.24, H = 2.25) {   // 原點在門洞中央地面，沿 X
  const k = new Kit(), m = P.darkWood, d = T + 0.07;
  for (const s of [-1, 1]) { k.on(0.05, H, d, m, s * (w / 2 - 0.018), 0, 0, { r: 0.008, grain: 1 }); for (const f of [-1, 1]) k.on(0.1, H + 0.04, 0.028, m, s * (w / 2 + 0.035), 0, f * (T / 2 + 0.014), { r: 0.008, grain: 1 }); }
  k.box(w, 0.05, d, m, 0, H - 0.018, 0, { r: 0.008 }); for (const f of [-1, 1]) { k.box(w + 0.24, 0.11, 0.034, m, 0, H + 0.06, f * (T / 2 + 0.017), { r: 0.01 }); k.box(w + 0.3, 0.03, 0.055, m, 0, H + 0.125, f * (T / 2 + 0.026), { r: 0.01 }); }
  k.add(board(w - 0.086, 0.014, d - 0.02), tone(m, 1.5), 0, 0.007, 0);   // 門檻：剛好卡在兩根門框中間
  return k;
}

// ====================================================================
// 天花板的樑：一格一格，沿短邊跨過去。每 1.2 公尺切一段，光線才有變化
// ====================================================================
function beam(k, x0, z0, x1, z1, w, h, top) {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(L / 1.2)), m = P.darkWood, g = { p: [], n: [], u: [], i: [] };
  const faces = [[[0, -h, -w / 2], [0, -h, w / 2], [0, -1, 0]], [[0, 0, -w / 2], [0, -h, -w / 2], [0, 0, -1]], [[0, -h, w / 2], [0, 0, w / 2], [0, 0, 1]]];
  for (const [a, b, N] of faces) for (let i = 0; i <= n; i++) for (const q of [a, b]) {
    const s = L * i / n, v = alongX ? [x0 + s, top + q[1], z0 + q[2]] : [x0 + q[2], top + q[1], z0 + s];
    g.p.push(...v); g.n.push(...(alongX ? N : [N[2], N[1], N[0]])); g.u.push(s, q[1] + q[2]);
  }
  for (let f = 0; f < 3; f++) for (let i = 0; i < n; i++) {
    const a = f * (n + 1) * 2 + i * 2, t = (p, q, r) => {
      const A = p * 3, B = q * 3, C = r * 3, P0 = g.p, ux = P0[B] - P0[A], uy = P0[B + 1] - P0[A + 1], uz = P0[B + 2] - P0[A + 2], vx = P0[C] - P0[A], vy = P0[C + 1] - P0[A + 1], vz = P0[C + 2] - P0[A + 2];
      const d = (uy * vz - uz * vy) * g.n[A] + (uz * vx - ux * vz) * g.n[A + 1] + (ux * vy - uy * vx) * g.n[A + 2]; g.i.push(...(d >= 0 ? [p, q, r] : [p, r, q]));
    };
    t(a, a + 1, a + 3); t(a, a + 3, a + 2);
  }
  k.add(g, m);
}
export function beams([x0, x1, z0, z1], top, open = []) {
  const k = new Kit(), w = x1 - x0, d = z1 - z0, acrossZ = w >= d, L = acrossZ ? w : d, n = Math.max(2, Math.round(L / 1.55));
  for (let i = 1; i < n; i++) { const s = L * i / n; if (acrossZ) beam(k, x0 + s, z0, x0 + s, z1, 0.13, 0.13, top); else beam(k, x0, z0 + s, x1, z0 + s, 0.13, 0.13, top); }
  // 中間一根粗的主樑
  if (Math.min(w, d) > 7) { const m = Math.max(1, Math.round(Math.min(w, d) / 5.5) - 1); for (let i = 1; i <= m; i++) { if (acrossZ) beam(k, x0, z0 + d * i / (m + 1), x1, z0 + d * i / (m + 1), 0.2, 0.19, top); else beam(k, x0 + w * i / (m + 1), z0, x0 + w * i / (m + 1), z1, 0.2, 0.19, top); } }
  for (const [a, b, c, e] of open) beam(k, a, b, c, e, 0.22, 0.2, top);   // 沒有牆的交界也有一道樑
  return k;
}

// ====================================================================
// 屋頂：四面斜的瓦頂＋屋簷
// ====================================================================
export function roofKit(x0, x1, z0, z1, y, over = 0.95, slope = 0.3) {
  const k = new Kit(), X0 = x0 - over, X1 = x1 + over, Z0 = z0 - over, Z1 = z1 + over, D = (Z1 - Z0) / 2, H = D * slope, cz = (Z0 + Z1) / 2, tile = mt(0x8c5243, 0.85, { d: ROOF }), L = Math.hypot(D, H);
  const tri = (pts, N, uv) => { const g = { p: pts.flat(), n: pts.flatMap(() => N), u: uv.flat(), i: pts.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2] }; const [a, b, c] = pts, u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]); if ((u[1] * v[2] - u[2] * v[1]) * N[0] + (u[2] * v[0] - u[0] * v[2]) * N[1] + (u[0] * v[1] - u[1] * v[0]) * N[2] < 0) g.i.reverse(); k.add(g, tile, 0, 0, 0, { uv: [0, 0] }); };
  const c = D / L, s = H / L;
  const side = (a0, a1, tip0, tip1, N, at, nx) => {   // 一面屋頂：a 沿屋簷，t 由簷到稜；at(a, t) 給座標
    const g = { p: [], n: [], u: [], i: [] }, T = [0, 0.14, 1.2, 2.6, 4.2, 5.8, 7.4, 9, 10.6, L - 0.2, L].filter((v, i, q) => !i || v > q[i - 1] + 0.05).map(v => Math.min(1, v / L));
    for (const t of T) { const l = a0 + (tip0 - a0) * t, r = a1 + (tip1 - a1) * t, e = Math.min(0.28, (r - l) / 4); for (let i = 0; i <= nx; i++) { const a = i === 0 ? l : i === nx ? r : l + e + (r - l - e * 2) * (i - 1) / (nx - 2); g.p.push(...at(a, t)); g.n.push(...N); g.u.push(a, t * L); } }
    const w = nx + 1, up = (N[1] * 1) > 0; for (let j = 0; j < T.length - 1; j++) for (let i = 0; i < nx; i++) { const A = j * w + i, B = A + w, q = [[A, A + 1, B + 1], [A, B + 1, B]]; for (const [m, n, o] of q) { const P0 = g.p, ux = P0[n * 3] - P0[m * 3], uz = P0[n * 3 + 2] - P0[m * 3 + 2], vx = P0[o * 3] - P0[m * 3], vz = P0[o * 3 + 2] - P0[m * 3 + 2]; if ((uz * vx - ux * vz > 0) === up) g.i.push(m, n, o); else g.i.push(m, o, n); } }
    k.add(g, tile, 0, 0, 0, { uv: [0, 0] });
  };
  side(X0, X1, X0 + D, X1 - D, [0, c, -s], (a, t) => [a, y + H * t, Z0 + D * t], 22); side(X0, X1, X0 + D, X1 - D, [0, c, s], (a, t) => [a, y + H * t, Z1 - D * t], 22);
  side(Z0, Z1, cz, cz, [-s, c, 0], (a, t) => [X0 + D * t, y + H * t, a], 14); side(Z0, Z1, cz, cz, [s, c, 0], (a, t) => [X1 - D * t, y + H * t, a], 14);
  const m = tone(tile, 0.8), plain = { ...m, d: SPECK };
  for (const [a, b] of [[[X0, y, Z0], [X0 + D, y + H, cz]], [[X0, y, Z1], [X0 + D, y + H, cz]], [[X1, y, Z0], [X1 - D, y + H, cz]], [[X1, y, Z1], [X1 - D, y + H, cz]], [[X0 + D, y + H, cz], [X1 - D, y + H, cz]]]) k.add(tube([a, b], 0.11, 7), plain);
  // 封簷板、屋簷底、簷口一排瓦當
  const fw = P.darkWood, W = X1 - X0, DD = Z1 - Z0, cx = (X0 + X1) / 2;
  for (const [z, f] of [[Z0, -1], [Z1, 1]]) { k.box(W, 0.16, 0.04, fw, cx, y - 0.06, z, { r: 0.008 }); k.add(tube([[X0, y - 0.03, z + f * 0.05], [X1, y - 0.03, z + f * 0.05]], 0.05, 7), mt(0x7c8a86, 0.5, { m: 0.4 })); }
  for (const x of [X0, X1]) k.box(0.04, 0.16, DD, fw, x, y - 0.06, cz, { r: 0.008, grain: 2 });
  const sof = mt(0xe2d3b4, 0.95, { d: BOARD }); for (const z of [(Z0 + z0) / 2, (Z1 + z1) / 2]) k.add(sheet(W, over, 30, 1), sof, cx, y - 0.1, z, { rx: HP, uv: [0, 0] }); for (const x of [(X0 + x0) / 2, (X1 + x1) / 2]) k.add(sheet(over, DD, 1, 18), sof, x, y - 0.1, cz, { rx: HP, uv: [0, 0] });
  return k;
}

// ====================================================================
// 植物：葉子由下往上變亮，內側暗一點
// ====================================================================
export const potKit = (k, r = 0.19, h = 0.32, mat = P.clay, y = 0) => { k.add(lathe([[0, 0], [r * 0.72, 0], [r * 0.76, 0.012], [r * 0.98, h - 0.055], [r * 1.02, h - 0.05], [r * 1.08, h - 0.04], [r * 1.08, h - 0.005], [r * 1.02, h], [r * 0.92, h], [r * 0.9, h - 0.04], [0, h - 0.045]], 18), mat, 0, y, 0); k.add(cyl(r * 0.9, r * 0.9, 0.01, 16, 0), P.soil, 0, y + h - 0.05, 0); k.add(lathe([[0, 0], [r * 1.05, 0], [r * 1.18, 0.022], [r * 1.12, 0.026], [0, 0.012]], 18), tone(mat, 0.8), 0, y, 0); };
export function monstera(pot = P.clay) {
  const k = new Kit(), r = seeded(17); potKit(k, 0.2, 0.33, pot);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + r() * 0.4, up = 0.5 + r() * 0.62, out = 0.14 + r() * 0.24, x = Math.sin(a) * out, z = Math.cos(a) * out, y = 0.3 + up, s = 0.8 + r() * 0.45;
    k.add(tube([[Math.sin(a) * 0.03, 0.28, Math.cos(a) * 0.03], [x * 0.45, 0.3 + up * 0.6, z * 0.45], [x, y, z]], t => 0.011 - t * 0.005, 5, { curve: true, caps: false }), P.leafLight);
    k.add(leaf(0.34, 0.33, 0.95, { cut: 0.42, seg: 7, tip: 0.42, fold: 0.1 }), i % 4 ? mt(0x2f7a3f, 0.36) : mt(0x4f9a4a, 0.4), x, y, z, { ry: a, rx: 0.1 + r() * 0.35, s, ao: 0.72 + 0.28 * Math.min(1, up) });
  }
  return k;
}
export function rubberPlant(pot = mt(0xe9e2d2, 0.35)) {
  const k = new Kit(), r = seeded(23); potKit(k, 0.19, 0.34, pot);
  for (let s = 0; s < 3; s++) {
    const a = s * 2.1 + 0.4, h = 0.95 + s * 0.16, tx = Math.sin(a) * 0.13, tz = Math.cos(a) * 0.13; k.add(tube([[Math.sin(a) * 0.04, 0.3, Math.cos(a) * 0.04], [tx * 0.6, h * 0.6, tz * 0.6], [tx, h, tz]], t => 0.014 - t * 0.006, 6, { curve: true }), P.trunk);
    for (let i = 0; i < 8; i++) { const t = 0.36 + i / 8 * 0.66, b = i * 2.39 + s, q = Math.min(1, t); k.add(leaf(0.25, 0.115, 0.55, { fold: 0.16, seg: 4, tip: 0.65 }), i > 6 ? mt(0x7a4a3a, 0.25) : i % 3 ? mt(0x23603a, 0.2) : mt(0x357a45, 0.22), tx * q, 0.3 + (h - 0.3) * t, tz * q, { ry: b, rx: -0.55 + (1 - t) * 0.7 - (i === 7 ? 0.7 : 0), s: 0.8 + r() * 0.35, ao: 0.7 + 0.3 * t }); }
  }
  return k;
}
export function fern(pot = P.clay) { const k = new Kit(), r = seeded(29); potKit(k, 0.18, 0.28, pot); for (let i = 0; i < 26; i++) { const a = i * 2.4, l = 0.34 + r() * 0.24, up = -1.25 + (i % 5) * 0.2; k.add(leaf(l, 0.075, 1.5, { seg: 5, fold: 0.05 }), i % 3 ? mt(0x5a9a42, 0.6) : mt(0x7fb552, 0.6), Math.sin(a) * 0.05, 0.26, Math.cos(a) * 0.05, { ry: a, rx: up, ao: 0.8 }); } return k; }
export function snakePlant(pot = mt(0x44525a, 0.4)) { const k = new Kit(), r = seeded(37); potKit(k, 0.17, 0.27, pot); for (let i = 0; i < 12; i++) { const a = i * 2.4, o = 0.02 + r() * 0.07, h = 0.45 + r() * 0.42; k.add(leaf(h, 0.075, 0.12, { seg: 4, fold: 0.22, tip: 0.45 }), i % 2 ? mt(0x5b8a4c, 0.45, { d: SPECK }) : mt(0x3c6b45, 0.45, { d: SPECK }), Math.sin(a) * o, 0.24, Math.cos(a) * o, { ry: a, rx: -HP + 0.1 + o * 1.2, ao: 0.9 }); } return k; }
export function bambooPlant(pot = mt(0xa9784f, 0.55)) {
  const k = new Kit(), r = seeded(41); potKit(k, 0.21, 0.36, pot);
  for (let s = 0; s < 6; s++) { const a = s * 1.05, o = 0.05 + (s % 2) * 0.05, h = 1.15 + r() * 0.6, x = Math.sin(a) * o, z = Math.cos(a) * o, lx = x * 2.2, lz = z * 2.2; k.add(tube([[x, 0.3, z], [lx, h, lz]], 0.011, 6), mt(0x7ba04a, 0.35)); for (let n = 1; n < 7; n++) { const t = n / 7; k.add(lathe([[0.011, 0], [0.0145, 0.006], [0.011, 0.012]], 7), mt(0x5f8038, 0.4), x + (lx - x) * t, 0.3 + (h - 0.3) * t, z + (lz - z) * t); }
    for (let n = 0; n < 9; n++) { const t = 0.42 + n / 9 * 0.62, b = n * 2.4 + s; k.add(leaf(0.2, 0.026, 0.7, { seg: 3, fold: 0.1 }), n % 2 ? P.leafLight : mt(0x5f9a45, 0.5), x + (lx - x) * t, 0.3 + (h - 0.3) * t, z + (lz - z) * t, { ry: b, rx: -0.35 + r() * 0.5, s: 0.8 + r() * 0.5 }); } }
  return k;
}
export function bloomPot(c = 0xe0507a, pot = P.clay) { const k = new Kit(), r = seeded(c & 1023); potKit(k, 0.17, 0.26, pot); for (let i = 0; i < 30; i++) { const a = i * 2.4, o = 0.03 + r() * 0.17, h = 0.36 + r() * 0.2 - o * 0.35; k.add(leaf(0.12, 0.062, 0.6, { seg: 2, two: false }), i % 3 ? P.leaf : P.leafLight, Math.sin(a) * o * 0.8, h - 0.08, Math.cos(a) * o * 0.8, { ry: a + 0.6, rx: -0.3 }); if (i % 2) { k.add(blossom(0.046), i % 4 === 1 ? mt(c, 0.8) : tone(mt(c, 0.8), 1.18), Math.sin(a) * o, h + 0.014, Math.cos(a) * o, { ry: a, rx: o * 2.2, order: 'YXZ' }); k.add(blossom(0.013, 3), mt(0xf4d35e, 0.7), Math.sin(a) * o, h + 0.022, Math.cos(a) * o); } } return k; }

// 樹：一團一團的樹冠，外面撒一層葉子
export function tree(seed = 1, crown = 0x4d8a3f) {   // 樹幹、樹冠兩個模型
  const k = new Kit(), top = new Kit(), r = seeded(seed), bark = P.trunk; k.add(tube([[0, -0.05, 0], [0.04, 0.7, 0.02], [-0.03, 1.5, 0.04], [0.02, 2.3, 0]], t => 0.23 - t * 0.12, 9, { curve: true, steps: 9 }), bark); for (let i = 0; i < 5; i++) { const a = i * 1.26; k.add(tube([[Math.sin(a) * 0.12, 0.12, Math.cos(a) * 0.12], [Math.sin(a) * 0.4, -0.03, Math.cos(a) * 0.4]], t => 0.1 - t * 0.07, 6), bark); }
  const blobs = []; for (let i = 0; i < 9; i++) { const a = i * 2.4 + r(), o = i ? 0.55 + r() * 0.55 : 0, y = 2.5 + (i ? (r() - 0.35) * 0.95 : 0.75); blobs.push([Math.sin(a) * o, y, Math.cos(a) * o, 0.62 + r() * 0.34]); if (i) k.add(tube([[0, 1.5 + r() * 0.5, 0], [Math.sin(a) * o * 0.7, y - 0.25, Math.cos(a) * o * 0.7]], t => 0.07 - t * 0.04, 6), bark); }
  const C = mt(crown, 0.95, { d: SPECK });
  for (const [x, y, z, R] of blobs) { const g = ball(R, 11, 8); for (let i = 0; i < g.p.length; i += 3) { const q = 1 + 0.1 * Math.sin(g.p[i] * 9 + x * 5) * Math.sin(g.p[i + 1] * 8 + y) * Math.sin(g.p[i + 2] * 9 + z * 3); g.p[i] *= q; g.p[i + 1] *= q * 0.86; g.p[i + 2] *= q; } g.leafy = 1; top.add(g, tone(C, 0.86), x, y, z, { grad: [new THREE.Color(crown).multiplyScalar(1.25).getHex(), -R * 0.5, R * 0.9] });
    for (let i = 0; i < 26; i++) { const u = r() * 2 - 0.75, a = r() * PI * 2, s = Math.sqrt(Math.max(0, 1 - Math.min(1, u) ** 2)), nx = Math.sin(a) * s, nz = Math.cos(a) * s; top.add(leaf(0.24 + r() * 0.12, 0.12, 0.6, { seg: 2, two: false }), mt([crown, 0x6ba04a, 0x3d7436, 0x86b557][(r() * 4) | 0], 0.6), x + nx * R * 0.93, y + Math.min(1, u) * R * 0.8, z + nz * R * 0.93, { ry: a + (r() - 0.5), rx: -Math.min(1, u) * 1.1 - 0.1 + (r() - 0.5) * 0.7 }); } }
  return [k, top];
}
export function bush(seed = 1, c = 0x4a8240) { const k = new Kit(), r = seeded(seed), C = mt(c, 0.95, { d: SPECK }); for (let i = 0; i < 4; i++) { const a = i * 1.7, o = i ? 0.28 : 0, R = 0.3 + r() * 0.12; const g = ball(R, 9, 6); g.leafy = 1; k.add(g, tone(C, 0.86), Math.sin(a) * o, 0.24 + r() * 0.08, Math.cos(a) * o, { sy: 0.85, grad: [new THREE.Color(c).multiplyScalar(1.3).getHex(), -R * 0.5, R] }); for (let j = 0; j < 10; j++) { const u = r(), b = r() * PI * 2, s = Math.sqrt(1 - u * u); k.add(leaf(0.15, 0.08, 0.5, { seg: 2, two: false }), mt([c, 0x6ba04a, 0x7fb552][(r() * 3) | 0], 0.6), Math.sin(a) * o + Math.sin(b) * s * R * 0.95, 0.26 + u * R * 0.8, Math.cos(a) * o + Math.cos(b) * s * R * 0.95, { ry: b, rx: -u - 0.1 }); } } return k; }

// ====================================================================
// 院子和街上
// ====================================================================
export function streetLamp() { const k = new Kit(), m = mt(0x3d5a52, 0.4, { m: 0.5 }); k.add(lathe([[0, 0], [0.16, 0], [0.16, 0.12], [0.1, 0.2], [0.075, 0.5], [0.055, 0.6], [0.045, 3.4], [0.07, 3.45], [0.07, 3.55], [0, 3.55]], 12), m); k.add(lathe([[0.1, 3.55], [0.17, 3.95], [0.165, 3.95]], 6), mt(0xffefc4, 0.4, { e: 1.6, lamp: 1 })); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; k.add(tube([[Math.sin(a) * 0.1, 3.55, Math.cos(a) * 0.1], [Math.sin(a) * 0.17, 3.96, Math.cos(a) * 0.17]], 0.009, 4), m); } k.add(lathe([[0.2, 3.95], [0.2, 3.97], [0.06, 4.12], [0.03, 4.18], [0, 4.22]], 6), m); return k; }
export function scooter(c = 0x3f8f9a) {   // 老偉士牌那種圓圓的機車，車頭朝 +Z
  const k = new Kit(), m = mt(c, 0.18), t = P.rubber; for (const z of [-0.56, 0.58]) { k.add(tube(Array.from({ length: 21 }, (_, i) => [0, 0.22 + Math.cos(i / 20 * PI * 2) * 0.165, z + Math.sin(i / 20 * PI * 2) * 0.165]), 0.055, 8, { caps: false }), t); k.add(cyl(0.12, 0.12, 0.07, 16), P.metal, -0.035, 0.22, z, { rz: -HP }); }
  k.add(soft(0.36, 0.36, 0.78, 0.15, 4), m, 0, 0.5, -0.42); for (const s of [-1, 1]) k.add(soft(0.15, 0.27, 0.46, 0.07, 3), tone(m, 1.1), s * 0.18, 0.43, -0.48); k.add(soft(0.36, 0.07, 0.62, 0.03, 2), m, 0, 0.27, 0.16); k.on(0.3, 0.012, 0.5, P.rubber, 0, 0.305, 0.14);
  k.add(slab([[-0.2, 0], [0.2, 0], [0.24, 0.25], [0.18, 0.62], [0.07, 0.72], [-0.07, 0.72], [-0.18, 0.62], [-0.24, 0.25]], 0.05, 0.02, true), m, 0, 0.28, 0.42, { rx: -0.2 }); k.add(tube([[0, 0.3, 0.52], [0, 1.0, 0.33]], 0.035, 8), m); k.add(tube([[-0.3, 1.0, 0.27], [-0.12, 1.04, 0.33], [0.12, 1.04, 0.33], [0.3, 1.0, 0.27]], 0.016, 7, { curve: true }), P.metal); for (const s of [-1, 1]) { k.add(tube([[s * 0.28, 1.0, 0.275], [s * 0.36, 0.985, 0.24]], 0.022, 8), P.rubber); k.add(tube([[s * 0.2, 1.03, 0.31], [s * 0.26, 1.2, 0.3]], 0.005, 5), P.metal); k.add(ball(0.055, 10, 8), P.metal, s * 0.27, 1.23, 0.3, { sz: 0.4 }); }
  k.add(soft(0.16, 0.13, 0.14, 0.05, 3), m, 0, 1.03, 0.36); k.add(cyl(0.062, 0.056, 0.03, 16), mt(0xfdf3cf, 0.1, { e: 0.4 }), 0, 1.03, 0.425, { rx: HP }); k.add(soft(0.26, 0.09, 0.34, 0.04, 3, 0.01), P.brownHide, 0, 0.72, -0.24); k.add(soft(0.24, 0.08, 0.26, 0.035, 3, 0.01), P.brownHide, 0, 0.73, -0.57); k.on(0.14, 0.08, 0.03, mt(0xd03a2c, 0.2, { e: 0.2 }), 0, 0.5, -0.82, { r: 0.012 }); k.on(0.17, 0.1, 0.01, P.white, 0, 0.36, -0.83); k.add(tube([[0.12, 0.24, -0.3], [0.17, 0.22, -0.75]], 0.032, 8), P.metal); return k;
}
export function gardenBench() { const k = new Kit(), m = P.honey, i = mt(0x35544b, 0.45, { m: 0.5 }); for (let j = 0; j < 4; j++) k.box(1.8, 0.03, 0.095, m, 0, 0.43, -0.16 + j * 0.112, { r: 0.008 }); for (let j = 0; j < 3; j++) k.box(1.8, 0.085, 0.026, m, 0, 0.58 + j * 0.115, -0.25 - j * 0.028, { rx: -0.22, r: 0.008 }); for (const s of [-1, 1]) { k.add(tube([[s * 0.78, 0, 0.22], [s * 0.78, 0.22, 0.17], [s * 0.78, 0.41, 0.2]], 0.02, 7, { curve: true }), i); k.add(tube([[s * 0.78, 0, -0.26], [s * 0.78, 0.4, -0.2], [s * 0.78, 0.9, -0.33]], 0.02, 7, { curve: true }), i); k.add(tube([[s * 0.78, 0.4, 0.2], [s * 0.78, 0.62, 0.2], [s * 0.78, 0.66, 0.05], [s * 0.78, 0.62, -0.24]], 0.016, 7, { curve: true }), i); k.add(tube([[s * 0.78, 0.4, 0.2], [s * 0.78, 0.4, -0.22]], 0.014, 6), i); } return k; }
// 圍牆一段：長 L 沿 X，磚柱、灰泥、鏤空花磚、琉璃瓦壓頂
export function fence(L, h = 1.4) {   // 柱子之間一段一段蓋：每段的端點都露在外面，光線才算得準。每三段一個模型，擋到鏡頭時只有那一截變透明
  const ks = [], of = i => (ks[Math.floor(i / 3)] ||= new Kit()), base = mt(0xe3d6ba, 0.95, { d: SPECK }), br = mt(0xa8543a, 0.9, { d: BRICK }), cap = mt(0x3f8a72, 0.3), ridge = tone(cap, 0.85), n = Math.max(1, Math.round(L / 3.2)), pw = L / n, post = i => Math.min(L / 2 - 0.19, Math.max(-L / 2 + 0.19, -L / 2 + i * pw));
  for (let i = 0; i < n; i++) {
    const k = of(i), x0 = post(i) + 0.2, x1 = post(i + 1) - 0.2, w = x1 - x0, c = (x0 + x1) / 2, m = Math.max(1, Math.floor((w - 0.1) / 0.25));
    for (const [hh, d, mat, y] of [[0.5, 0.34, br, 0], [0.42, 0.24, base, 0.5], [0.12, 0.3, base, 1.18]]) k.add(rb(w, hh, d, 0.004), mat, c, y + hh / 2, 0, { uv: [c, y] });
    for (const f of [-1, 1]) {
      k.add(sheet(m * 0.25, 0.25), mt(0x5cb39a, 0.3, { d: BREEZE }), c, 1.05, f * 0.075, { ry: f > 0 ? 0 : PI, uv: [0, 0] });
      k.box(w, 0.035, 0.24, cap, c, h - 0.055, f * 0.1, { rx: f * 0.45, r: 0.01 });
    }
    k.add(tube([[x0, h - 0.005, 0], [c, h - 0.005, 0], [x1, h - 0.005, 0]], 0.04, 7), ridge);
  }
  for (let i = 0; i <= n; i++) { const k = of(Math.min(i, n - 1)); k.add(rb(0.38, h + 0.12, 0.42, 0.01), br, post(i), (h + 0.12) / 2, 0, { uv: [0, 0] }); k.add(lathe([[0.3, 0], [0.31, 0.03], [0.05, 0.17], [0, 0.18]], 4, PI * 2, PI / 4), cap, post(i), h + 0.12, 0); }
  return ks;
}
export function gate(w = 3.3) {   // 院門（左、右、瓦頂三個模型）：兩根柱子、上面一片瓦頂、兩扇往內開的鐵門
  const ks = [new Kit(), new Kit(), new Kit()], br = mt(0xa8543a, 0.9, { d: BRICK }), cap = mt(0x3f8a72, 0.3), iron = mt(0x2f5a4d, 0.4, { m: 0.4 }); for (const s of [-1, 1]) { const k = ks[s < 0 ? 0 : 1], x = s * w / 2; k.add(rb(0.52, 2.5, 0.52, 0.012), br, x, 1.25, 0, { uv: [0, 0] }); k.box(0.62, 0.07, 0.62, mt(0xd8cbb0, 0.9, { d: SPECK }), x, 0.06, 0); k.box(0.6, 0.06, 0.6, mt(0xd8cbb0, 0.9, { d: SPECK }), x, 2.3, 0); for (const f of [-1, 1]) k.on(0.2, 0.34, 0.02, mt(0x6d1713, 0.5), x, 1.35, f * 0.265); }
  const k = ks[2]; k.box(w + 0.9, 0.16, 0.3, P.redWood, 0, 2.6, 0, { r: 0.02 }); k.add(slab([[-w / 2 - 0.85, 0.12], [-w / 2 - 0.5, 0], [w / 2 + 0.5, 0], [w / 2 + 0.85, 0.12], [w / 2 + 0.7, 0.2], [w / 2 + 0.3, 0.13], [-w / 2 - 0.3, 0.13], [-w / 2 - 0.7, 0.2]], 0.34, 0.012), tone(cap, 0.8), 0, 2.68, 0); for (const f of [-1, 1]) for (let i = 0; i < 9; i++) k.box((w + 1.1) / 9 - 0.01, 0.04, 0.42, cap, -(w + 1.1) / 2 + (i + 0.5) * (w + 1.1) / 9, 2.9, f * 0.19, { rx: f * 0.5, r: 0.012 }); k.add(tube([[-w / 2 - 0.62, 3.02, 0], [w / 2 + 0.62, 3.02, 0]], 0.06, 8), tone(cap, 0.75)); for (const s of [-1, 1]) k.add(ball(0.085, 10, 8), cap, s * (w / 2 + 0.64), 3.04, 0);
  for (const s of [-1, 1]) { const k = ks[s < 0 ? 0 : 1], hx = s * (w / 2 - 0.3), bar = (z0, z1, y, r = 0.012) => k.add(tube([[hx, y, z0], [hx, y, z1]], r, 6), iron); for (const y of [0.12, 0.95, 1.72]) bar(0.2, 1.42, y, 0.02); for (let i = 0; i <= 9; i++) k.add(tube([[hx, 0.12, 0.2 + i * 0.1355], [hx, 1.72 + 0.16 * Math.sin(i / 9 * PI), 0.2 + i * 0.1355]], 0.01, 5), iron); for (let i = 0; i < 4; i++) k.add(tube(Array.from({ length: 11 }, (_, q) => [hx + 0.004, 1.34 + Math.cos(q / 10 * PI * 2) * 0.12, 0.42 + i * 0.27 + Math.sin(q / 10 * PI * 2) * 0.12]), 0.008, 5, { caps: false }), P.brass); }
  return ks;
}
export function awning(w = 3.2) { const k = new Kit(), t = mt(0x96553f, 0.85, { d: ROOF }), m = P.darkWood; const L = 1.6; k.add(sheet(w + 0.3, L, 1, 1), t, 0, 3.0, 0.05, { rx: -HP + 0.32, uv: [0, 0], order: 'YXZ' }); k.add(sheet(w + 0.3, L), mt(0xd8c6a0, 0.9, { d: BOARD }), 0, 2.965, 0.05, { rx: HP + 0.32, uv: [0, 0] }); k.box(w + 0.34, 0.12, 0.05, m, 0, 2.72, 0.82, { r: 0.01 }); for (const s of [-1, 1]) { k.box(0.05, 0.12, L, m, s * (w / 2 + 0.15), 2.98, 0.05, { rx: 0.32, r: 0.01, grain: 2 }); k.add(tube([[s * (w / 2 - 0.05), 2.1, -0.7], [s * (w / 2 - 0.05), 2.35, -0.1], [s * (w / 2 - 0.05), 2.78, 0.6]], 0.045, 7, { curve: true }), m); k.box(0.1, 0.9, 0.08, m, s * (w / 2 - 0.05), 2.35, -0.7, { r: 0.012 }); } return k; }
export function redLantern(s = 1) { const k = new Kit(), m = mt(0xd42a1e, 0.55, { e: 0.55, lamp: 1 }); k.add(ball(0.17, 16, 10, 0.1, 0.9, 0.14), m, 0, 0, 0, { s }); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; k.add(tube(Array.from({ length: 6 }, (_, j) => { const t = (0.12 + 0.76 * j / 5) * PI; return [Math.sin(t) * 0.173, Math.cos(t) * 0.143, 0]; }), 0.003, 4, { caps: false }), P.gold, 0, 0, 0, { ry: a, s }); } for (const q of [-1, 1]) k.add(cyl(0.06, 0.06, 0.03, 14), P.gold, 0, (q > 0 ? 0.128 : -0.158) * s, 0, { s }); k.add(tube([[0, 0.155, 0], [0, 0.34, 0]], 0.004, 4), P.gold, 0, 0, 0, { s }); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; k.add(tube([[Math.sin(a) * 0.012, -0.15, Math.cos(a) * 0.012], [Math.sin(a) * 0.024, -0.34, Math.cos(a) * 0.024]], 0.004, 4), P.redWood, 0, 0, 0, { s }); } return k; }
export function utilityPole(h = 7) { const k = new Kit(), c = mt(0x9b9689, 0.95, { d: SPECK }); k.add(lathe([[0, 0], [0.17, 0], [0.11, h], [0, h]], 10), c); for (const y of [h - 0.5, h - 1.1]) { k.box(1.7, 0.09, 0.09, P.trunk, 0, y, 0.12); for (const s of [-0.7, -0.25, 0.25, 0.7]) k.add(lathe([[0.03, 0], [0.045, 0.03], [0.025, 0.06], [0.04, 0.09], [0, 0.12]], 8), P.white, s, y + 0.045, 0.12); } k.add(cyl(0.2, 0.2, 0.55, 12), mt(0x7d8a86, 0.5, { m: 0.4 }), 0.32, h - 2.1, 0); for (let i = 0; i < 8; i++) k.on(0.345, 0.12, 0.345, i % 2 ? mt(0xe5b52c, 0.6) : P.dark, 0, 0.4 + i * 0.12, 0, { r: 0.15 }); return k; }
export function farHouse(w, d, h, c, seed = 1, roof = 0xa4553a) {   // 對街的房子（遠看用）
  const k = new Kit(), r = seeded(seed), m = mt(c, 0.95, { d: SPECK }), n = Math.max(2, Math.round(w / 2.6)), fl = Math.round(h / 3); k.on(w, h, d, m, 0, 0, 0, { r: 0.02 }); k.on(w + 0.05, 0.8, d + 0.05, mt(0x9c4f37, 0.9, { d: BRICK }), 0, 0, 0, { uv: [0, 0] });
  k.add(lathe([[Math.SQRT1_2 + 0.03, 0], [0.12, 1]], 4, PI * 2, PI / 4), mt(roof, 0.9), 0, h, 0, { sx: w + 0.8, sz: d + 0.8, sy: 1.5 }); for (let f = 0; f < fl; f++) for (let i = 0; i < n; i++) { const x = -w / 2 + w * (i + 0.5) / n, y = f * 3 + 1.0, door = !f && i === (seed % n); k.on(door ? 1.0 : 1.35, door ? 2.05 : 1.25, 0.06, P.darkWood, x, door ? 0.05 : y, d / 2 + 0.01); if (door) k.on(0.84, 1.95, 0.05, mt([0x8c1f1a, 0x3f6f62, 0x4d5f78][seed % 3], 0.5), x, 0.08, d / 2 + 0.03); else { k.on(1.19, 1.09, 0.03, mt(0x9fc3cf, 0.1, { e: 0.12, lamp: 1 }), x, y + 0.08, d / 2 + 0.03); k.on(0.05, 1.1, 0.05, P.darkWood, x, y + 0.08, d / 2 + 0.03); if (r() < 0.5) k.on(1.5, 0.05, 0.5, mt(0x7a9a8c, 0.7), x, y + 1.4, d / 2 + 0.25, { rx: 0.3 }); } } return k;
}

// ====================================================================
// 牆上的小東西（都不到 30 公分深，不用碰撞）。背面 z=0，朝 +Z
// ====================================================================
export function picture(w, h, rect, { frame = P.darkWood, mat = 0xf5efdf, f = 0.045 } = {}) {   // 畫框＋裱邊＋畫
  const k = new Kit(), W = w + f * 2, H = h + f * 2; for (const s of [-1, 1]) { k.box(f, H, 0.032, frame, s * (w + f) / 2, 0, 0.018, { r: 0.008, grain: 1 }); k.box(w, f, 0.032, frame, 0, s * (h + f) / 2, 0.018, { r: 0.008, grain: 0 }); } k.box(w, h, 0.01, mt(mat, 0.95), 0, 0, 0.008); const b = Math.min(w, h) * 0.09; k.pic(w - b * 2, h - b * 2, rect, 0, 0, 0.0145); return k;
}
export function scroll(w, h, rect) { const k = new Kit(), m = mt(0x6f8a72, 0.95, { d: CLOTH }); k.box(w, h, 0.006, m, 0, 0, 0.012); k.box(w * 0.9, h * 0.66, 0.004, mt(0xe9dcbf, 0.95), 0, -0.01, 0.016); k.pic(w * 0.8, h * 0.6, rect, 0, -0.01, 0.0195); for (const s of [-1, 1]) { k.add(tube([[-w / 2 - 0.045, s * h / 2, 0.02], [w / 2 + 0.045, s * h / 2, 0.02]], s < 0 ? 0.02 : 0.013, 8), P.darkWood); } k.add(tube([[-w / 2 + 0.03, h / 2, 0.018], [0, h / 2 + 0.13, 0.008], [w / 2 - 0.03, h / 2, 0.018]], 0.0035, 4), P.redWood); return k; }
export function wallClock() { const k = new Kit(); k.add(slab([[-0.15, -0.34], [0.15, -0.34], [0.17, -0.3], [0.17, 0.12], [0.2, 0.16], [0.12, 0.27], [0, 0.34], [-0.12, 0.27], [-0.2, 0.16], [-0.17, 0.12], [-0.17, -0.3]], 0.1, 0.012), P.wood, 0, 0, 0.05); k.add(lathe([[0.135, 0], [0.13, 0.006], [0.115, 0.012], [0, 0.012]], 26), P.ivory, 0, 0.08, 0.1, { rx: HP }); k.add(tube(Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * PI * 2) * 0.13, 0.08 + Math.sin(i / 24 * PI * 2) * 0.13, 0.106]), 0.009, 6, { caps: false }), P.brass); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; k.box(0.008, i % 3 ? 0.016 : 0.028, 0.004, P.dark, Math.sin(a) * 0.098, 0.08 + Math.cos(a) * 0.098, 0.114, { rz: -a, r: 0.001 }); } k.box(0.01, 0.065, 0.004, P.dark, 0.02, 0.105, 0.116, { rz: -0.9, r: 0.001 }); k.box(0.007, 0.092, 0.004, P.dark, -0.014, 0.122, 0.118, { rz: 0.32, r: 0.001 }); k.box(0.2, 0.2, 0.006, P.dark, 0, -0.19, 0.1); k.box(0.012, 0.13, 0.004, P.brass, 0.02, -0.17, 0.106, { rz: 0.15 }); k.add(cyl(0.035, 0.035, 0.008, 16), P.brass, 0.032, -0.245, 0.104, { rx: HP }); return k; }
export function coatHooks() { const k = new Kit(); k.box(1.0, 0.12, 0.025, P.wood, 0, 0, 0.014); for (let i = 0; i < 5; i++) k.add(tube([[-0.4 + i * 0.2, 0, 0.025], [-0.4 + i * 0.2, -0.01, 0.08], [-0.4 + i * 0.2, 0.03, 0.1]], 0.008, 6, { curve: true }), P.brass); k.add(lathe([[0.16, 0], [0.165, 0.006], [0.09, 0.02], [0.085, 0.09], [0.06, 0.105], [0, 0.108]], 18), P.straw, -0.4, -0.02, 0.1, { rx: 1.35 }); k.add(drape(0.34, 0.82, 4, 0.025), mt(0x5a6b52, 0.95, { d: CLOTH }), 0.2, -0.44, 0.075); k.add(soft(0.2, 0.25, 0.08, 0.03, 2), P.brownHide, 0.42, -0.3, 0.07); k.add(tube([[0.36, -0.19, 0.07], [0.4, 0.0, 0.09], [0.48, -0.19, 0.07]], 0.007, 5, { curve: true }), P.brownHide); return k; }
export function calendar(rect) { const k = new Kit(); k.box(0.34, 0.5, 0.012, P.paper, 0, 0, 0.007); k.pic(0.32, 0.48, rect, 0, 0, 0.0135); k.box(0.35, 0.03, 0.02, P.redWood, 0, 0.25, 0.01); return k; }
export function wallShelf(w = 0.9, seed = 1) { const k = new Kit(), r = seeded(seed); k.box(w, 0.026, 0.2, P.wood, 0, 0, 0.1); for (const s of [-1, 1]) k.add(slab([[0, 0], [0.16, 0], [0.15, -0.02], [0.05, -0.06], [0.025, -0.15], [0, -0.16]], 0.022, 0.005), P.wood, s * w * 0.36, -0.013, 0, { ry: -HP }); let x = -w / 2 + 0.08; while (x < w / 2 - 0.1) { const t = r(); if (t < 0.4) { for (let i = 0; i < 4; i++) k.on(0.026, 0.17 + r() * 0.05, 0.13, mt([0x9c2f2a, 0x24507e, 0x2f6b46, 0xc98a2b, 0xe3d6bb][(r() * 5) | 0], 0.6), x + i * 0.029, 0.013, 0.09, { r: 0.003 }); x += 0.18; } else if (t < 0.7) { k.add(lathe([[0, 0], [0.035, 0], [0.055, 0.06], [0.035, 0.12], [0.02, 0.14], [0.026, 0.16], [0, 0.16]], 14), r() < 0.5 ? P.celadon : P.blueGlaze, x + 0.04, 0.013, 0.1); x += 0.17; } else { k.on(0.12, 0.16, 0.015, P.wood, x + 0.05, 0.013, 0.09, { rx: -0.15 }); k.on(0.095, 0.135, 0.004, P.paper, x + 0.05, 0.026, 0.1, { rx: -0.15 }); x += 0.18; } } return k; }
export const umbrellaStand = () => { const k = new Kit(); k.add(lathe([[0, 0], [0.12, 0], [0.125, 0.02], [0.11, 0.25], [0.125, 0.46], [0.13, 0.48], [0.115, 0.48], [0.1, 0.02], [0, 0.015]], 18), P.blueGlaze); [[0.04, 0.02, 0.12, 0xb02a26], [-0.05, -0.02, -0.16, 0x2b3f5c]].forEach(([x, z, t, c]) => { k.add(tube([[x, 0.05, z], [x + t * 0.55, 0.62, z]], q => 0.018 + q * 0.014, 7), mt(c, 0.7, { d: CLOTH })); k.add(tube([[x + t * 0.55, 0.62, z], [x + t * 0.78, 0.84, z], [x + t * 0.78 + 0.03, 0.9, z], [x + t * 0.78 + 0.07, 0.86, z]], 0.01, 6, { curve: true }), P.wood); }); return k; };
export const shoes = (c = 0x3a2a20, slip = false) => { const k = new Kit(), m = mt(c, 0.4); for (const s of [-1, 1]) { k.add(soft(0.085, 0.022, 0.25, 0.01, 2), P.rubber, s * 0.06, 0.012, 0); k.add(soft(0.08, slip ? 0.045 : 0.06, slip ? 0.13 : 0.15, 0.026, 3), m, s * 0.06, 0.045, 0.05); if (!slip) { k.add(soft(0.075, 0.08, 0.11, 0.03, 3), m, s * 0.06, 0.055, -0.065); k.add(ball(0.024, 8, 5), P.dark, s * 0.06, 0.092, -0.06, { sy: 0.3 }); } } return k; };
export function radio() { const k = new Kit(); k.add(soft(0.34, 0.2, 0.13, 0.03, 3), P.wood, 0, 0.11, 0); k.box(0.15, 0.13, 0.006, mt(0xd7c39a, 0.95, { d: WEAVE }), -0.07, 0.115, 0.066); k.box(0.11, 0.05, 0.006, mt(0xfff0c8, 0.4, { e: 0.5 }), 0.09, 0.14, 0.066); for (const s of [0, 1]) k.add(cyl(0.017, 0.015, 0.014, 12), P.brass, 0.06 + s * 0.06, 0.07, 0.066, { rx: HP }); k.add(tube([[0.14, 0.2, -0.03], [0.24, 0.48, -0.03]], 0.003, 4), P.metal); return k; }
export function telephone(c = 0xb3261e) { const k = new Kit(), m = mt(c, 0.18); k.add(slab([[-0.09, 0], [0.1, 0], [0.09, 0.05], [0.02, 0.1], [-0.07, 0.11], [-0.09, 0.06]], 0.19, 0.012), m, 0, 0, 0, { ry: -HP }); k.add(lathe([[0.062, 0], [0.055, 0.008], [0, 0.008]], 20), P.ivory, 0, 0.068, 0.045, { rx: 0.72 }); for (let i = 0; i < 10; i++) { const a = 0.6 + i * 0.5; k.add(cyl(0.008, 0.008, 0.002, 8, 0), P.dark, Math.sin(a) * 0.042, 0.075 + Math.cos(a) * 0.042 * 0.75, 0.052 - Math.cos(a) * 0.042 * 0.62, { rx: 0.72 }); } k.add(tube([[-0.11, 0.125, -0.05], [-0.09, 0.155, -0.05], [0.09, 0.155, -0.05], [0.11, 0.125, -0.05]], 0.016, 8, { curve: true }), m); for (const s of [-1, 1]) k.add(ball(0.03, 10, 7), m, s * 0.11, 0.128, -0.05, { sy: 0.75 }); return k; }
export function photoStand(c = P.brass, rect = null) { const k = new Kit(); k.box(0.14, 0.18, 0.012, c, 0, 0.092, 0, { rx: -0.2 }); if (rect) k.pic(0.115, 0.155, rect, 0, 0.0935, 0.0068, 0, { rx: -0.2 }); else k.box(0.115, 0.155, 0.004, P.paper, 0, 0.093, 0.006, { rx: -0.2 }); return k; }
export function vaseKit(c = 0x3b6fb0, fc = 0xe0507a, s = 1, kind = 0) {   // 插了花的花瓶，原點在瓶底
  const k = new Kit(), r = seeded((c ^ fc) & 1023), body = mt(c, 0.16); k.add(lathe(kind ? [[0, 0], [0.05, 0], [0.085, 0.07], [0.08, 0.13], [0.035, 0.19], [0.03, 0.22], [0.045, 0.245], [0.035, 0.243], [0.022, 0.2], [0, 0.18]] : [[0, 0], [0.045, 0], [0.05, 0.01], [0.075, 0.14], [0.062, 0.2], [0.032, 0.23], [0.042, 0.26], [0.032, 0.258], [0.022, 0.23], [0, 0.2]], 18), body, 0, 0, 0, { s }); for (const y of [0.03, 0.17]) k.add(lathe([[0.05 + (y > 0.1 ? 0.0215 : 0.0045), y], [0.05 + (y > 0.1 ? 0.0235 : 0.0085), y + 0.005], [0.05 + (y > 0.1 ? 0.0205 : 0.0075), y + 0.01]], 18), kind ? body : P.white, 0, 0, 0, { s });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, o = 0.03 + r() * 0.09, h = 0.4 + r() * 0.14 - o * 0.5, x = Math.sin(a) * o, z = Math.cos(a) * o; k.add(tube([[0, 0.22, 0], [x * 0.5, h * 0.8, z * 0.5], [x, h, z]], 0.0035, 4, { curve: true, steps: 4 }), P.leafDeep, 0, 0, 0, { s }); if (i % 3 === 2) { k.add(leaf(0.15, 0.045, 0.7, { seg: 3 }), P.leaf, x * s * 0.6, h * 0.82 * s, z * s * 0.6, { ry: a, rx: -0.7, s }); continue; } const f = mt(i % 4 === 1 ? tone(mt(fc), 1.35).c : fc, 0.85); k.add(blossom(0.05, 6), f, x * s, h * s, z * s, { s, ry: a, rx: o * 5 }); k.add(blossom(0.016, 3), mt(0xf4d35e, 0.8), x * s, (h + 0.009) * s, z * s, { s, ry: a, rx: o * 5 }); } return k;
}
// 一根草（兩面都看得到），以及遠處的樹（很省的一團樹冠）
export const grassBlade = () => ({ p: [-0.011, 0, 0, 0.011, 0, 0, 0, 0.19, 0.05, 0.011, 0, 0, -0.011, 0, 0, 0, 0.19, 0.05], n: [0, 0.8, 0.5, 0, 0.8, 0.5, 0, 0.9, 0.4, 0, 0.8, -0.3, 0, 0.8, -0.3, 0, 0.9, -0.2], u: Array(12).fill(0), i: [0, 1, 2, 3, 4, 5] });
export function farTree() { const k = new Kit(), r = seeded(12); k.add(tube([[0, 0, 0], [0.05, 1.2, 0]], t => 0.16 - t * 0.06, 5), P.trunk); for (const [x, y, z, R] of [[0, 1.9, 0, 0.95], [0.6, 1.6, 0.2, 0.68], [-0.55, 1.65, -0.2, 0.7], [0.1, 2.5, 0.1, 0.66], [-0.1, 1.55, 0.6, 0.6]]) { const g = ball(R, 9, 6); for (let i = 0; i < g.p.length; i += 3) { const q = 0.92 + 0.16 * Math.sin(g.p[i] * 7 + x * 9) * Math.sin(g.p[i + 1] * 7) * Math.sin(g.p[i + 2] * 7 + z * 5); g.p[i] *= q; g.p[i + 1] *= q * 0.9; g.p[i + 2] *= q; } g.leafy = 1; k.add(g, mt(0xb0b0b0, 0.95, { d: SPECK }), x, y, z, { grad: [0xffffff, -R * 0.4, R] }); } return k; }
