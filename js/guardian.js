// 地基主本人：同一個小孩，五個位階五套打扮，身高永遠一樣。從背後看，靠背上的雲就認得出是第幾級。
//   0 見習：全身烏青、破大衣、空碗、光腳    1 地基主：淡青色、沖天炮、補丁外套、一碗白飯    2 資深：員外帽、一朵大金雲、雞腿
//   3 鎮宅：金邊帽、三朵金雲的披風          4 正神：光環、金冠、神袍、飄帶、金雞腿（還是穿藍白拖）
import { THREE } from './core.js';
import { Kit, P, mt, tone, soft, lathe, cyl, ball, tube, slab, rrect, surf, CLOTH } from './kit.js';
import { material } from './shade.js';
import { onHead, face, hairCap, lock, softShade, addPrepass, paint } from './figures.js';

const PI = Math.PI, HP = PI / 2, TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const arc = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n * 2 - 1));
const HY = 1.0, HS = 1.42, AY = 0.655, AX = 0.168, LX = 0.092, LY = 0.27, SZ = 0.86;   // 頭、肩膀、腿的位置
const BLUE = 0x626c9c;                     // 烏青

const LV = [
  { skin: 0x838fc0, cloth: 0x857c70, trim: 0x6a6258, pants: 0x5f574e, glow: 0x7fc0ff, hem: 0.2, item: 'empty' },
  { skin: 0xa6cfd8, cloth: 0xdf7a4c, trim: 0xb95c38, pants: 0xcdb58a, glow: 0xa8e2ff, hem: 0.3, item: 'rice', shoes: true },
  { skin: 0xf6cda8, cloth: 0xd9302a, trim: 0xf2b63c, pants: 0xdcc79c, glow: 0xffc765, hem: 0.3, item: 'leg', shoes: true, numb: 0.5 },
  { skin: 0xf6cda8, cloth: 0xd9302a, trim: 0xf2b63c, pants: 0xdcc79c, glow: 0xffc765, hem: 0.24, item: 'leg', shoes: true, numb: 0.22 },
  { skin: 0xf8d2ae, cloth: 0xdc2f28, trim: 0xf5bd42, pants: 0xb3231f, glow: 0xffd070, hem: 0.17, item: 'gold', shoes: true },
];
// 主人的夢裡：他還活著的那一晚。同一個小孩，正常的膚色、紅紅的臉頰、腳上一雙草鞋，兩手空空
const ALIVE = { skin: 0xf1c49c, cheek: 0xe98c78, cloth: 0x9a7350, trim: 0x6f4f36, pants: 0x5d6b80, straw: true };
const GOLD = mt(0xf2b63c, 0.42, { m: 0.3, e: 0.16 }), GOLD2 = mt(0xb8781e, 0.5, { m: 0.2 }), BLACK = mt(0x2b2a30, 0.7, { d: CLOTH }), RED = mt(0xe0352c, 0.35), HAIR = mt(0x2a2524, 0.55), BEIGE = mt(0xefdcb4, 0.9, { d: CLOTH });

// ---------- 身體的形狀：上窄下寬的小圓筒，a＝角度（0 正前方、PI 背後） ----------
const bodyR = y => (y > 0.6 ? lerp(0.178, 0.082, sm(0.6, 0.76, y)) : lerp(0.225, 0.178, sm(0.15, 0.6, y)));
const on = (a, y, k = 1) => { const r = bodyR(y) * k; return [Math.sin(a) * r, y, Math.cos(a) * r * SZ]; };
// 貼在表面上的一塊：low(x)、high(x) 是上下邊，x 是離中心的距離（公尺）
const decal = (k, m, at, a0, y0, w, low, high, q = 1.02, nu = 22) => k.add(surf(nu, 4, (u, v) => { const x = (u * 2 - 1) * w, r = bodyR(y0); return at(a0 + x / r, y0 + lerp(low(x), high(x), v), q); }, { axis: true }), m);
// 祥雲：下面平、上面三個圓頭，再描兩個捲捲
const PUFF = [[-0.062, 0.0, 0.036], [-0.012, 0.022, 0.05], [0.052, 0.004, 0.04]];
const cloudOn = (k, at, a0, y0, s = 1, m = GOLD, line = GOLD2, q = 1.02) => {
  const top = x => Math.max(-0.022, ...PUFF.map(([c, y, r]) => (Math.abs(x - c) < r ? y + Math.sqrt(r * r - (x - c) ** 2) : -9))), low = x => { const e = clamp(1 - Math.abs(x) / 0.098); return -0.022 - 0.016 * Math.sqrt(e) * (1 - e * 0.3); };
  decal(k, m, at, a0, y0, 0.098 * s, x => low(x / s) * s, x => top(x / s) * s, q, 34);
  if (!line) return;
  for (const [c, y, r, d] of [[-0.012, 0.024, 0.03, 1], [0.052, 0.004, 0.022, -1], [-0.062, 0.0, 0.02, 1]]) k.add(tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12, g = t * 7.4 * d + (d > 0 ? 0 : PI), R = r * (1 - t * 0.78) * s; return at(a0 + (c * s + Math.cos(g) * R) / bodyR(y0), y0 + y * s + Math.sin(g) * R, q + 0.012); }), 0.0052 * s ** 0.5, 5, { flat: 0.6 }), line);
};
const patch = (k, at, a, y, w, h, m, thread = mt(0x4a3a30, 0.9), q = 1.022) => {   // 補丁＋縫線
  decal(k, m, at, a, y, w / 2, x => -h / 2 + x * 0.12, x => h / 2 + x * 0.12, q, 5);
  for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) {
    const r = bodyR(y); k.add(tube([at(a + (i * w * 0.3) / r, y + s * (h / 2 - 0.009), q + 0.01), at(a + (i * w * 0.3) / r, y + s * (h / 2 + 0.008), q + 0.01)], 0.003, 4), thread);
    k.add(tube([at(a + s * (w / 2 - 0.009) / r, y + i * h * 0.28, q + 0.01), at(a + s * (w / 2 + 0.008) / r, y + i * h * 0.28, q + 0.01)], 0.003, 4), thread);
  }
};

function bodyOf(lv) {
  const c = LV[lv], k = new Kit(), S = mt(c.cloth, 0.85, { d: CLOTH }), T = lv >= 2 ? GOLD : mt(c.trim, 0.85, { d: CLOTH }), pants = mt(c.pants, 0.88, { d: CLOTH }), skin = mt(c.skin, 0.55), hem = c.hem;
  const tatter = a => (lv === 0 ? 0.04 * Math.abs(((a * 3.02 + 0.3) % 1) - 0.5) * 2 + 0.018 * Math.sin(a * 5) : lv === 1 ? 0.007 * Math.sin(a * 9) : 0);   // 破破爛爛的下襬
  k.add(cyl(0.075, 0.072, 0.1, 12, 0), skin, 0, 0.7, 0);
  k.add(surf(20, 5, (u, v) => { const a = u * TAU, r = lerp(0.155, 0.172, v); return [Math.sin(a) * r, lerp(0.24, 0.44, v), Math.cos(a) * r * SZ]; }, { axis: true }), pants);   // 褲頭
  k.add(surf(36, 14, (u, v) => { const a = u * TAU, y = lerp(hem + tatter(a) * (1 - v), 0.755, v); return on(a, y, 1 + 0.02 * Math.sin(a * 6 + 0.5) * (1 - v) ** 2); }, { axis: true }), S);
  k.add(surf(24, 1, (u, v) => { const a = u * TAU, q = on(a, hem + 0.045, 0.99); return [q[0] * v, q[1], q[2] * v]; }, { flip: true }), tone(S, 0.4));
  if (lv === 0) {
    k.add(tube(arc(20, t => { const q = on(t * PI, 0.735, 1.05); return q; }), 0.022, 6, { caps: false }), T);
    k.add(surf(2, 6, (u, v) => on(lerp(-0.06, 0.06, u), lerp(0.24, 0.72, v), 1.012), { axis: true }), T);
    patch(k, on, PI - 0.32, 0.5, 0.105, 0.1, mt(0xc8443a, 0.88, { d: CLOTH })); patch(k, on, 0.62, 0.42, 0.07, 0.07, mt(0x6f86a8, 0.88, { d: CLOTH }));
    for (const [a, y, r] of [[PI + 0.5, 0.4, 0.5], [PI - 0.6, 0.3, -0.5], [PI + 0.35, 0.58, -0.3]]) k.add(tube([on(a - 0.09, y - r * 0.035, 1.012), on(a, y, 1.02), on(a + 0.09, y + r * 0.035, 1.012)], t => 0.012 * Math.sin(Math.max(0.05, t * PI)), 6, { flat: 0.5 }), mt(0x35333f, 0.9));
  } else {
    const back = lv === 3 ? null : on;
    k.add(tube(arc(24, t => on(t * PI, 0.735, 1.08)), lv >= 2 ? 0.02 : 0.018, 7, { caps: false }), T);
    k.add(tube([on(0.0, 0.735, 1.05), on(0, 0.6, 1.02), on(0, 0.45, 1.02), on(0, hem + 0.02, 1.02)], 0.009, 5, { flat: 0.7 }), T);
    for (const y of lv === 4 ? [] : [0.65, 0.55, 0.45]) { k.add(tube([on(-0.22, y, 1.025), on(0.22, y, 1.025)], 0.0075, 5), T); k.add(ball(0.015, 8, 6), T, ...on(0, y, 1.05)); }
    if (lv >= 2) { k.add(surf(30, 1, (u, v) => on(u * TAU, lerp(hem, hem + 0.036, v), 1.02), { axis: true }), T); k.add(tube(arc(30, t => on(t * PI, hem + 0.003, 1.012)), 0.01, 5, { caps: false }), T); }
    if (lv === 1) { cloudOn(k, on, PI + 0.38, 0.6, 0.62, BEIGE, null); patch(k, on, PI - 0.45, 0.42, 0.085, 0.08, BEIGE); patch(k, on, 0.6, 0.42, 0.07, 0.065, mt(0x7fa8b0, 0.88, { d: CLOTH })); }
    if (lv === 2) { cloudOn(back && k, on, PI, 0.525, 1.35); }
  }
  if (lv === 3) {   // 披風：從肩膀一路蓋到膝蓋，三朵金雲
    const A = 1.62, cape = (a, y, q = 1) => { const t = sm(0.74, 0.14, y), r = lerp(0.115, 0.31, t ** 0.62) * q + 0.013 * Math.sin((a - PI) * 7) * t; return [Math.sin(a) * r, y, Math.cos(a) * r * lerp(0.95, 0.92, t)]; }, L = [PI - A, PI + A];
    k.add(surf(34, 12, (u, v) => cape(lerp(...L, u), lerp(0.13, 0.75, v)), { axis: true }), S); k.add(surf(34, 12, (u, v) => cape(lerp(...L, u), lerp(0.132, 0.75, v), 0.972), { axis: true, flip: true }), mt(0xe9a63a, 0.85, { d: CLOTH }));
    k.add(tube(Array.from({ length: 35 }, (_, i) => cape(lerp(...L, i / 34), 0.132)), 0.013, 6), GOLD); for (const a of L) k.add(tube(Array.from({ length: 11 }, (_, i) => cape(a, lerp(0.132, 0.745, i / 10))), 0.013, 6), GOLD);
    k.add(tube(arc(24, t => { const q = on(t * PI, 0.75, 1.3); return q; }), 0.026, 7, { caps: false }), GOLD); k.add(ball(0.03, 12, 9), RED, 0, 0.735, 0.135);
    const f = (a, y, q) => cape(PI + (a - PI) * 0.8, y, q); cloudOn(k, f, PI, 0.52, 1.35, GOLD, GOLD2, 1.025); for (const s of [-1, 1]) cloudOn(k, f, PI + s * 0.86, 0.28, 1.0, GOLD, GOLD2, 1.025);
  }
  if (lv === 4) {   // 神袍：護肩、腰帶、金甲片、團花
    k.add(surf(30, 2, (u, v) => on(u * TAU, lerp(0.375, 0.425, v), 1.045), { axis: true }), BLACK); for (const y of [0.372, 0.428]) k.add(tube(arc(28, t => on(t * PI, y, 1.05)), 0.0075, 5, { caps: false }), GOLD);
    for (const a0 of [0, PI]) {
      const w = x => 0.024 * (Math.abs(x) / 0.07); decal(k, GOLD, on, a0, 0.36, 0.076, x => -0.185 + w(x) * 1.3, () => 0, 1.05, 8); decal(k, mt(0xc02822, 0.85, { d: CLOTH }), on, a0, 0.355, 0.058, x => -0.155 + w(x), () => 0, 1.07, 8); cloudOn(k, on, a0, 0.28, 0.52, GOLD, null, 1.09);
      if (a0) { k.add(tube(arc(24, t => on(PI + Math.cos(t * PI) * 0.4, 0.55 + Math.sin(t * PI) * 0.072, 1.03)), 0.0085, 5, { caps: false }), GOLD); cloudOn(k, on, PI, 0.54, 0.72, GOLD, GOLD2, 1.03); } else { k.add(ball(0.045, 14, 10), GOLD, ...on(0, 0.55, 1.0), { sz: 0.4 }); k.add(ball(0.026, 12, 9), mt(0x35b07a, 0.12), ...on(0, 0.55, 1.08), { sz: 0.5 }); }
      for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) k.add(ball(0.029, 9, 6), i % 2 ? GOLD : tone(GOLD, 0.86), ...on(a0 + s * (0.58 + i * 0.27), 0.335 - r * 0.042, 1.03), { ry: a0 + s * (0.58 + i * 0.27), sz: 0.34, sy: 1.15 });
    }
    for (const s of [-1, 1]) for (const [y, x, r] of [[0.7, 0.155, 0.074], [0.675, 0.19, 0.082]]) { k.add(ball(r, 16, 7, 0, 0.5, r * 0.8), y > 0.69 ? GOLD : tone(GOLD, 0.85), s * x, y - 0.03, -0.005, { rz: -s * 0.55, sz: 1.12 }); }
  }
  return softShade(k, 0, 0, 0, [0], [[0, HY, 0, 0.36], [0, 0.12, 0, 0.1]]);
}

function headOf(lv) {
  const c = LV[lv], k = new Kit(), skin = mt(c.skin, 0.55);
  k.add(surf(28, 20, (u, v) => onHead(u * TAU, Math.max(0.0005, v) * PI)), skin);
  const a = k.p.length / 3; face(k, { eyes: 'dot', scale: lv ? 0.5 : 1, prop: 0, worry: lv === 0, tilt: [-0.055, -0.02, -0.02, -0.004, 0.004][lv], cheek: lv === 0 ? c.cheek || 0x8a6fae : lv === 1 ? 0xe59aa0 : 0xf08470, brow: 0.015, ear: 1.22, nose: 0.021, eye: lv === 0 ? 0.043 : 0.039 }, skin, HAIR);
  if (c.numb) paint(k, a, 0x7f9cc8, x => sm(0.258, 0.29, Math.abs(x)) * c.numb);   // 耳朵尖還有一點烏青
  if (lv === 0) {   // 亂髮：一撮一撮翹起來
    k.add(hairCap(0.95, 1.62, 2.2, 1.09), HAIR); let i = 0;
    for (const [po, n, o] of [[0.1, 4, 0.4], [0.62, 7, 0], [1.05, 9, 0.35], [1.5, 7, 0], [1.95, 6, 0.2]]) for (let j = 0; j < n; j++) {
      const az = po > 1.3 ? lerp(1.5, TAU - 1.5, (j + 0.5) / n) : j / n * TAU + o; if (po > 1 && po < 1.3 && Math.cos(az) > 0.6) continue;
      const w = i++ % 3, q = onHead(az, po, 1.02), e = onHead(az + (w - 1) * 0.22, po + 0.4, 1.17 + w * 0.06), m = onHead(az + (w - 1) * 0.08, po + 0.16, 1.15);
      k.add(tube([q, m, e], t => 0.05 * (1 - t) ** 0.75 + 0.002, 7, { curve: true, steps: 5, caps: false }), w === 1 ? tone(HAIR, 1.25) : HAIR);
    }
    for (const [x, y] of [[-0.42, 1.18], [-0.05, 1.28], [0.34, 1.16]]) k.add(lock(x * 0.5, 0.35, x, y, 0.062, 0.018, 0.05, 1.07), HAIR);
  } else {
    k.add(hairCap(lv === 1 ? 0.98 : 1.0, 1.52, 2.12, 1.08), HAIR); for (const s of [-1, 1]) k.add(lock(s * 1.48, 1.0, s * 1.34, 1.74, 0.045, 0.015, 0.01, 1.045), HAIR);
    if (lv === 1) {   // 沖天炮，綁紅繩
      for (const [x, y, w] of [[-0.62, 1.22, 0.07], [-0.22, 1.27, 0.075], [0.2, 1.27, 0.075], [0.6, 1.22, 0.07]]) k.add(lock(x * 0.4, 0.3, x, y, w, 0.02, 0.03), HAIR);
      k.add(ball(0.05, 12, 8), HAIR, 0, 0.262, -0.02); k.add(tube(arc(14, t => [Math.sin(t * PI) * 0.036, 0.305, Math.cos(t * PI) * 0.036 - 0.02]), 0.014, 6, { caps: false }), RED); for (const s of [-1, 1]) k.add(ball(0.026, 9, 7), RED, s * 0.052, 0.308, -0.02, { sy: 0.75 });
      for (let i = 0; i < 7; i++) { const g = i / 7 * TAU, r = i ? 0.075 : 0; k.add(tube([[0, 0.3, -0.02], [Math.sin(g) * r * 0.55, 0.375, Math.cos(g) * r * 0.55 - 0.02], [Math.sin(g) * r * 1.25, 0.415, Math.cos(g) * r * 1.25 - 0.02]], t => 0.03 * (1 - t) ** 0.6 + 0.003, 7, { curve: true, steps: 5 }), i % 2 ? HAIR : tone(HAIR, 1.2)); }
    } else if (lv < 4) {   // 員外帽：六片瓜皮＋紅珠
      k.add(surf(36, 9, (u, v) => { const az = u * TAU; return onHead(az, Math.max(0.001, v * 1.16), 1.14 + 0.012 * Math.abs(Math.cos(az * 3))); }), BLACK);
      const band = lv === 3 ? GOLD : tone(BLACK, 0.8); k.add(surf(32, 4, (u, v) => { const q = onHead(u * TAU, 1.13, 1.16 + 0.05 * Math.sin(v * PI)); return [q[0], q[1] - 0.035 + v * 0.075, q[2]]; }, { axis: true }), band);
      for (let i = 0; i < 6; i++) { const az = (i + 0.5) / 6 * TAU; k.add(tube(Array.from({ length: 8 }, (_, j) => onHead(az, 0.08 + j / 7 * 0.98, 1.148)), 0.0055, 4), lv === 3 ? GOLD : tone(BLACK, 0.55)); }
      const top = lv === 3 ? 0.325 : 0.31; if (lv === 3) { k.add(lathe([[0, 0], [0.062, 0], [0.066, 0.012], [0.03, 0.03], [0.02, 0.05], [0, 0.05]], 16), GOLD, 0, 0.285, 0); }
      k.add(ball(0.043, 14, 10), RED, 0, top + 0.022, 0);
      if (lv === 3) {   // 往上翻的寬帽沿，後面開一個口，鑲金邊
        const brim = (u, v, q = 1) => { const az = lerp(0.3, TAU - 0.3, u) + PI, e = Math.sin(clamp(u, 0.001, 0.999) * PI) ** 0.35, p = onHead(az, 1.13, 1.245 * q); return [p[0] * (1 + 0.13 * v), p[1] + 0.02 + v * (0.055 + 0.08 * e), p[2] * (1 + 0.13 * v)]; };
        k.add(surf(34, 3, (u, v) => brim(u, v), { axis: true }), BLACK); k.add(surf(34, 3, (u, v) => brim(u, v, 0.975), { axis: true, flip: true }), tone(BLACK, 0.7)); k.add(tube(Array.from({ length: 35 }, (_, i) => brim(i / 34, 1, 0.988)), 0.012, 6), GOLD); for (const u of [0, 1]) k.add(tube([brim(u, 0, 0.99), brim(u, 1, 0.99)], 0.012, 6), GOLD);
        for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9; k.add(tube(Array.from({ length: 9 }, (_, j) => { const g = j / 8 * 6.4, r = 0.026 * (1 - j / 11), p = brim(u + Math.cos(g) * r * 0.62, 0.5 + Math.sin(g) * r * 7, 1.012); return p; }), 0.005, 4), GOLD); }
      } else k.add(ball(0.03, 12, 8), mt(0x35b07a, 0.12), ...onHead(0, 1.12, 1.22), { sz: 0.5 });
    } else {   // 金冠：紅帽、一圈金瓣、五顆紅絨球
      k.add(surf(32, 8, (u, v) => onHead(u * TAU, Math.max(0.001, v * 1.14), 1.17)), mt(0xc62a24, 0.7, { d: CLOTH }));
      const crown = (az, v, q = 1) => { const p = onHead(az, 1.1, 1.19 * q); return [p[0] * (1 + 0.07 * v), p[1] - 0.045 + v, p[2] * (1 + 0.07 * v)]; }, peak = az => 0.1 + 0.075 * Math.abs(Math.cos(az * 3)) ** 1.6 + 0.035 * Math.max(0, Math.cos(az * 2)) ** 6;
      k.add(surf(60, 4, (u, v) => { const az = u * TAU; return crown(az, v * peak(az)); }, { axis: true }), GOLD); k.add(surf(60, 2, (u, v) => { const az = u * TAU; return crown(az, 0.02 + v * (peak(az) - 0.02), 0.98); }, { axis: true, flip: true }), tone(GOLD, 0.6));
      for (const v of [0.012, 0.062]) k.add(tube(arc(40, t => crown(t * PI, v, 1.015)), 0.0105, 6, { caps: false }), tone(GOLD, 0.9)); for (let i = 0; i < 12; i++) k.add(ball(0.015, 8, 6), i % 2 ? mt(0x35b07a, 0.12) : RED, ...crown(i / 12 * TAU, 0.037, 1.02));
      for (let i = 0; i < 6; i++) { const az = i / 6 * TAU; k.add(ball(0.019, 9, 7), GOLD, ...crown(az, peak(az) + 0.008)); }
      for (let i = 0; i < 5; i++) { const g = (i - 2) * 0.62, r = i === 2 ? 0.056 : 0.042; k.add(tube([[Math.sin(g) * 0.2, 0.12 + Math.cos(g) * 0.12, -0.03], [Math.sin(g) * 0.315, 0.12 + Math.cos(g) * 0.29, -0.03]], 0.008, 5), GOLD); k.add(ball(r, 12, 9), mt(0xe23b32, 0.95, { d: CLOTH }), Math.sin(g) * 0.33, 0.12 + Math.cos(g) * 0.305, -0.03); }
      k.add(ball(0.016, 10, 8), mt(0xf0402e, 0.3, { e: 0.5 }), ...onHead(0, 1.3, 1.015), { sy: 1.5, sz: 0.4 });   // 眉心一點
    }
  }
  return softShade(k, 0, HY, 0, [], [[0, 0.56, 0, 0.17]], false, HS);
}

function armOf(lv, s) {
  const c = LV[lv], k = new Kit(), S = mt(c.cloth, 0.85, { d: CLOTH }), skin = mt(c.skin, 0.55), T = lv >= 2 ? GOLD : mt(c.trim, 0.85, { d: CLOTH }), wide = lv === 4 ? 0.028 : lv === 3 ? 0.01 : 0;
  k.add(ball(0.064, 12, 8), S, -s * 0.006, -0.004, 0); k.add(tube([[0, 0, 0], [s * 0.05, -0.08, 0], [s * 0.088, -0.185, 0.012]], t => lerp(0.062, 0.06 + wide, t), 13, { curve: true, steps: 6 }), S);
  const e = [s * 0.085, -0.178, 0.011]; k.add(tube(arc(16, t => [e[0] + Math.sin(t * PI) * (0.061 + wide), e[1] + s * Math.sin(t * PI) * 0.016, e[2] + Math.cos(t * PI) * (0.061 + wide)]), lv >= 2 ? 0.017 : 0.011, 6, { caps: false }), T);
  if (lv === 0 && s > 0) k.add(ball(0.03, 9, 6), mt(0xc8443a, 0.88, { d: CLOTH }), s * 0.1, -0.1, -0.045, { sz: 0.5, sx: 0.8 });
  const b = k.p.length / 3; k.add(ball(0.05, 12, 9), skin, s * 0.1, -0.235, 0.018, { sy: 1.08 }); k.add(ball(0.021, 8, 6), skin, s * 0.066, -0.228, 0.05, { sy: 1.3 });
  if (c.numb) paint(k, b, 0x7f9cc8, (x, y) => sm(-0.21, -0.28, y) * c.numb * 1.3);
  return softShade(k, s * AX, AY, 0, [], [[0, HY, 0, 0.34], [0, 0.45, 0, 0.17]]);
}
function legOf(lv) {
  const c = LV[lv], k = new Kit(), skin = mt(c.skin, 0.55), pants = mt(c.pants, 0.88, { d: CLOTH });
  k.add(lathe([[0.03, -0.255], [0.043, -0.24], [0.047, -0.17], [0.052, -0.08], [0, -0.05]], 12), skin);
  const rag = a => (lv === 0 ? 0.03 * Math.abs(((a * 1.6) % 1) - 0.5) * 2 : 0), lo = lv === 0 ? -0.17 : -0.135;
  k.add(surf(20, 4, (u, v) => { const a = u * TAU, y = lerp(lo + rag(a), 0.05, v), r = lerp(0.086, 0.08, v); return [Math.sin(a) * r, y, Math.cos(a) * r]; }, { axis: true }), pants); k.add(surf(14, 1, (u, v) => [Math.sin(u * TAU) * 0.082 * v, lo + 0.03, Math.cos(u * TAU) * 0.082 * v], { flip: true }), tone(pants, 0.45));
  if (lv) k.add(tube(arc(14, t => [Math.sin(t * PI) * 0.086, lo + 0.004, Math.cos(t * PI) * 0.086]), 0.0075, 5, { caps: false }), tone(pants, 0.82));
  if (lv === 1) k.add(soft(0.05, 0.05, 0.012, 0.004, 1), mt(0x8a9a9a, 0.9, { d: CLOTH }), 0.02, -0.07, -0.085);
  if (c.shoes) {   // 藍白拖
    k.add(slab(rrect(0.112, 0.212, 0.052, 4), 0.03, 0.007), P.white, 0, -LY + 0.016, 0.03, { rx: -HP }); k.add(slab(rrect(0.116, 0.216, 0.054, 4), 0.01, 0.002), mt(0x2f76cc, 0.5), 0, -LY + 0.006, 0.03, { rx: -HP });
    k.add(soft(0.084, 0.05, 0.165, 0.024, 2, 0.006), skin, 0, -LY + 0.052, 0.026);
    for (const [z0, z1, q] of [[0.028, 0.094, 1]]) k.add(surf(14, 3, (u, v) => { const a = lerp(-HP, HP, u); return [Math.sin(a) * 0.057 * q, -LY + 0.024 + Math.cos(a) ** 0.7 * 0.066, lerp(z0, z1, v)]; }, { axis: false }), mt(0x2f76cc, 0.5));
  }
  if (c.straw) {   // 草鞋：編的鞋底，腳背交叉兩條草繩
    const st = mt(0xc9a05a, 0.95, { d: CLOTH }), rope = mt(0xa87f3e, 0.95, { d: CLOTH });
    k.add(slab(rrect(0.118, 0.216, 0.054, 4), 0.026, 0.006), st, 0, -LY + 0.013, 0.03, { rx: -HP });
    for (const s of [-1, 1]) k.add(tube([[s * 0.054, -LY + 0.028, 0.0], [s * 0.03, -LY + 0.078, 0.045], [-s * 0.02, -LY + 0.066, 0.098]], 0.009, 6, { curve: true, steps: 8 }), rope);
    k.add(tube(arc(16, t => [Math.sin(t * PI) * 0.05, -LY + 0.085, Math.cos(t * PI) * 0.05 - 0.004]), 0.0085, 6, { caps: false }), rope);
  }
  if (!c.shoes) { k.add(soft(0.1, 0.055, 0.17, 0.026, 3, 0.006), skin, 0, -LY + 0.03, 0.03); for (let i = 0; i < 4; i++) k.add(ball(0.0155, 7, 5), skin, -0.033 + i * 0.022, -LY + 0.022, 0.115 - Math.abs(i - 1.2) * 0.004); }
  return softShade(k, 0, LY, 0, [], [[0, 0.42, 0, 0.17]]);
}
function itemOf(kind) {   // 手上拿的：空碗、白飯、雞腿、金雞腿。握把在原點、往上長
  const k = new Kit();
  if (kind === 'empty' || kind === 'rice') {
    const m = mt(kind === 'rice' ? 0xf4f1e6 : 0xb9b2a2, 0.25), blue = mt(0x3f74b8, 0.25);
    k.add(lathe([[0.034, 0], [0.036, 0.014], [0.072, 0.034], [0.094, 0.08], [0.098, 0.1], [0.092, 0.1], [0.086, 0.078], [0.05, 0.036], [0, 0.03]], 22), m, 0, 0.012, 0.03); k.add(tube(arc(22, t => [Math.sin(t * PI) * 0.0945, 0.09, Math.cos(t * PI) * 0.0945 + 0.03]), 0.0058, 5, { caps: false }), blue);
    if (kind === 'rice') { k.add(ball(0.086, 16, 8, 0, 0.5, 0.082), mt(0xfffdf6, 0.85, { d: 3 }), 0, 0.096, 0.03); for (const s of [-1, 1]) k.add(tube([[s * 0.012, 0.13, 0.03], [s * 0.03, 0.34, 0.0]], 0.0065, 5), mt(0xb0352c, 0.4)); }
  } else {
    const gold = kind === 'gold', M = gold ? mt(0xffc63d, 0.22, { m: 0.75, e: 0.35 }) : mt(0xc26a26, 0.32), bone = gold ? mt(0xffe08a, 0.3, { m: 0.5, e: 0.3 }) : mt(0xf6ead0, 0.5);
    k.add(tube([[0, -0.05, 0.02], [0, 0.09, 0.02]], 0.019, 8), bone); for (const s of [-1, 1]) k.add(ball(0.025, 9, 7), bone, s * 0.018, -0.058, 0.02);
    k.add(surf(20, 11, (u, v) => { const a = u * TAU, r = 0.102 * Math.sin(Math.max(0.015, v ** 0.62 * PI)) ** 0.8 * lerp(0.62, 1, sm(0, 0.6, v)); return [Math.sin(a) * r * 1.02 + 0.018 * v, 0.05 + v * 0.25, Math.cos(a) * r * 0.86 + 0.02]; }, { axis: true, wu: 0.8 }), M, 0, 0, 0, gold ? {} : { grad: [0xe08a34, 0.06, 0.3] });
    if (!gold) { k.add(ball(0.036, 10, 7), mt(0xf4d6a6, 0.8), 0.08, 0.235, 0.05, { sx: 0.45 }); }
  }
  return k;
}
const ribbonOf = s => {   // 飄帶：從肩膀後面繞出來往下飄
  const k = new Kit(), pts = [[s * 0.05, 0.13, -0.1], [s * 0.2, 0.2, -0.13], [s * 0.34, 0.1, -0.1], [s * 0.35, -0.1, -0.06], [s * 0.3, -0.26, -0.1], [s * 0.37, -0.42, -0.08], [s * 0.33, -0.5, -0.12]];
  k.add(tube(pts, t => 0.03 * (0.55 + 0.45 * Math.sin(t * PI)), 8, { curve: true, steps: 30, flat: 0.22 }), mt(0xf7c95a, 0.6, { e: 0.14 })); return k;
};

// ---------- 組起來 ----------
export function buildGuardian() {
  const mat = material('live', { skin: true, ghost: true, solid: 0.88, glow: 0x7fc0ff, transparent: true });
  const g = new THREE.Group(), spin = new THREE.Group(), body = new THREE.Group();
  const empty = () => new THREE.Mesh(new THREE.BufferGeometry(), mat), part = (x, y, z) => { const q = new THREE.Group(); q.position.set(x, y, z); q.add(empty()); body.add(q); return q; };
  spin.rotation.y = PI; spin.add(body); g.add(spin);   // 模型朝 +Z，地基主往前走是 -Z
  const torso = empty(); body.add(torso);
  const head = part(0, HY, 0), armR = part(-AX, AY, 0), armL = part(AX, AY, 0), footL = part(LX, LY, 0), footR = part(-LX, LY, 0), ribL = part(0.08, 0.7, 0), ribR = part(-0.08, 0.7, 0); head.scale.setScalar(HS);
  const item = new THREE.Group(); item.add(empty()); item.position.set(-0.1, -0.235, 0.018); armR.add(item);
  const meshes = { torso, head: head.children[0], armL: armL.children[0], armR: armR.children[0], footL: footL.children[0], footR: footR.children[0], item: item.children[0], ribL: ribL.children[0], ribR: ribR.children[0] };
  // 腳下一圈光
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 6, 64, 64, 63); gr.addColorStop(0, 'rgba(255,255,255,0.7)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.36)'); gr.addColorStop(0.72, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.82, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const add = (map, w) => new THREE.Mesh(new THREE.PlaneGeometry(w, w), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const halo = add(new THREE.CanvasTexture(c), 1.5); halo.rotation.x = -HP; halo.position.y = 0.03; g.add(halo);
  // 正神腦後的光環
  const d = document.createElement('canvas'); d.width = d.height = 256; const y = d.getContext('2d'); y.translate(128, 128);
  y.shadowColor = '#ffcf60'; y.shadowBlur = 9; y.strokeStyle = '#ffe9a8'; y.lineWidth = 4; y.beginPath(); y.arc(0, 0, 88, 0, TAU); y.stroke(); y.lineWidth = 2; y.beginPath(); y.arc(0, 0, 76, 0, TAU); y.stroke(); y.lineCap = 'round'; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = i % 2 ? 107 : 119; y.lineWidth = i % 2 ? 2 : 4; y.beginPath(); y.moveTo(Math.sin(a) * 97, Math.cos(a) * 97); y.lineTo(Math.sin(a) * r, Math.cos(a) * r); y.stroke(); }
  const ringTex = new THREE.CanvasTexture(d); ringTex.colorSpace = THREE.SRGBColorSpace; const aura = add(ringTex, 1.62); aura.position.set(0, HY + 0.13, -0.2); aura.material.opacity = 0.8; aura.renderOrder = 2.5; body.add(aura);
  g.scale.setScalar(0.58);
  const pre = addPrepass(g, mat), cache = {};
  // 站進家具裡或被擋住時，透出淡淡的藍色身影，才找得到自己
  const veil = new THREE.MeshBasicMaterial({ color: 0x8fc4ff, transparent: true, opacity: 0.34, depthFunc: THREE.GreaterDepth, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  for (const m of Object.values(meshes)) { const q = new THREE.Mesh(m.geometry, veil); q.renderOrder = 0.5; q.raycast = () => {}; m.add(q); }
  const bake = (lv, weak, alive) => {   // 每一級第一次用到才做；虛弱＝同一套衣服，皮膚變回烏青；alive＝夢裡還活著的樣子
    const key = lv + (alive ? 'a' : weak ? 'w' : ''); if (cache[key]) return cache[key];
    const was = LV[lv]; if (alive) LV[lv] = { ...was, ...ALIVE }; else if (weak) LV[lv] = { ...was, skin: BLUE };
    const k = { torso: bodyOf(lv), head: headOf(lv), armL: armOf(lv, 1), armR: armOf(lv, -1), footL: legOf(lv), item: itemOf(LV[lv].item), ...(lv === 4 ? { ribL: ribbonOf(1), ribR: ribbonOf(-1) } : {}) }; LV[lv] = was;
    const geo = Object.fromEntries(Object.entries(k).map(([n, q]) => [n, q.geometry()])); geo.footR = geo.footL; return (cache[key] = geo);
  };
  const none = new THREE.BufferGeometry();
  const me = {
    group: g, spin, body, head, armL, armR, footL, footR, torso, item, halo, aura, ribL, ribR, mat, pre, level: -1, weak: false, alive: false, base: { head: HY },
    dress(lv, weak = false, alive = false) {
      if (me.level === lv && me.weak === weak && me.alive === alive) return; me.level = lv; me.weak = weak; me.alive = alive; veil.visible = !alive;
      const geo = bake(lv, weak, alive); for (const n in meshes) { const m = meshes[n]; m.geometry = geo[n] || none; m.visible = !!geo[n]; for (const p of m.children) if (p.isMesh) p.geometry = m.geometry; }
      const col = weak ? 0x6fa8ff : LV[lv].glow; mat.uniforms.uGlow.value.set(col); halo.material.color.set(col); aura.visible = lv === 4;
    },
  };
  me.dress(0);
  return me;
}
