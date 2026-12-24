// 造型工具：把一件東西的所有零件（圓角方塊、車削、管子、葉片…）合成一個網格。
// 顏色、粗糙度、木紋布紋都記在頂點上，全屋共用同一套材質（見 shade.js），畫得細又省。
// 長度單位都是公尺；所有零件的頂點順序固定，光線烘焙檔（tools/bake）才對得起來。
import { THREE } from './core.js';

// ---------- 材料：顏色 c、粗糙度 r、金屬感 m、紋路 d、自發光 e、lamp＝燈具（跟著房間的開關亮） ----------
export const WOOD = 1, CLOTH = 2, SPECK = 3, WEAVE = 4, TILE = 5, JADE = 6, BOARD = 7, BRICK = 8, ROOF = 9, MOSAIC = 10, PAVER = 11, PIC = 12, BREEZE = 13, EMB = 15;   // PIC＝用貼圖（畫、招牌、地毯、木地板）、EMB＝布上的刺繡（圖上透明的地方露出布的顏色）
export const mt = (c, r = 0.6, o = {}) => ({ c, r, m: 0, d: 0, e: 0, ...o });
export const P = {
  wood: mt(0xe0bd8c, 0.5, { d: WOOD }), darkWood: mt(0xbd9264, 0.5, { d: WOOD }), lightWood: mt(0xf0d9b2, 0.5, { d: WOOD }),
  honey: mt(0xe9c894, 0.48, { d: WOOD }), redWood: mt(0xd42a20, 0.3, { d: WOOD }), redDeep: mt(0xa51a16, 0.34, { d: WOOD }),
  cream: mt(0xf7f5ef, 0.32), white: mt(0xf5f5f0, 0.22), ivory: mt(0xf7efda, 0.4), stoneTop: mt(0xe3e2de, 0.25, { d: SPECK }),
  metal: mt(0xc3c9cf, 0.28, { m: 0.9 }), steel: mt(0x8f979f, 0.36, { m: 0.85 }), brass: mt(0xd9a64a, 0.26, { m: 0.92 }), gold: mt(0xf0b93c, 0.24, { m: 0.9, e: 0.06 }),
  iron: mt(0x2c3136, 0.5, { m: 0.5 }), black: mt(0x191a1d, 0.16), dark: mt(0x25282d, 0.55), rubber: mt(0x1d1f22, 0.85),
  teal: mt(0x35b0a8, 0.95, { d: CLOTH }), rust: mt(0xf5826a, 0.95, { d: CLOTH }), sand: mt(0xc6ccd1, 0.95, { d: CLOTH }), linen: mt(0xf7f3ea, 0.95, { d: CLOTH }),
  brownHide: mt(0xf5bf45, 0.6, { d: CLOTH }), clay: mt(0xb8623a, 0.75, { d: SPECK }), purpleClay: mt(0x7e3a26, 0.5, { d: SPECK }), straw: mt(0xcfb374, 0.9, { d: WEAVE }),
  leaf: mt(0x46a352, 0.5), leafDeep: mt(0x2f8048, 0.45), leafLight: mt(0x8fcc5c, 0.55), soil: mt(0x4a3424, 1, { d: SPECK }), trunk: mt(0x6d4a33, 0.9, { d: WOOD }),
  paper: mt(0xfaf3df, 0.9), felt: mt(0x1f8a4c, 0.98, { d: CLOTH }), card: mt(0xc99c63, 0.92, { d: SPECK }), celadon: mt(0x9cc2a5, 0.2), blueGlaze: mt(0x2456a6, 0.18), redGlow: mt(0xf23a22, 0.35, { e: 0.8 }),
};
export const tone = (m, k) => ({ ...m, c: new THREE.Color(m.c).multiplyScalar(k).getHex() });
export const dye = (m, c) => ({ ...m, c });

// ---------- 基本形狀：回傳 { p 位置, n 法線, u 紋路座標, i 三角形 } ----------
const shape = () => ({ p: [], n: [], u: [], i: [] });
const push = (g, x, y, z, nx, ny, nz, u, v) => { g.p.push(x, y, z); g.n.push(nx, ny, nz); g.u.push(u, v); return g.p.length / 3 - 1; };
function face(g, a, b, c) {   // 自動翻成朝外（跟法線同邊）
  const { p, n } = g, A = a * 3, B = b * 3, C = c * 3;
  const ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2];
  const d = (uy * vz - uz * vy) * (n[A] + n[B] + n[C]) + (uz * vx - ux * vz) * (n[A + 1] + n[B + 1] + n[C + 1]) + (ux * vy - uy * vx) * (n[A + 2] + n[B + 2] + n[C + 2]);
  if (d >= 0) g.i.push(a, b, c); else g.i.push(a, c, b);
}
// 倒角方塊：只有 24 個頂點，倒角處法線漸變，看起來是圓的。grain＝木紋走向（0 x、1 y、2 z）
export function rb(w, h, d, r = 0.012, grain = null) {
  const g = shape(), H = [w / 2, h / 2, d / 2];
  r = Math.min(r, H[0] * 0.98, H[1] * 0.98, H[2] * 0.98);
  const ga = grain ?? (w >= h && w >= d ? 0 : h >= d ? 1 : 2);
  const id = {}, key = (a, s, b, t, c, q) => (b < c ? `${a}${s}${t}${q}` : `${a}${s}${q}${t}`);
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const [b, c] = [0, 1, 2].filter(k => k !== a);
    for (const t of [-1, 1]) for (const q of [-1, 1]) {
      const v = [0, 0, 0], nn = [0, 0, 0];
      v[a] = s * H[a]; v[b] = t * (H[b] - r); v[c] = q * (H[c] - r); nn[a] = s;
      const along = b === ga ? [v[b], v[c]] : c === ga ? [v[c], v[b]] : [v[b] * 0.3, v[c]];
      id[key(a, s, b, t, c, q)] = push(g, ...v, ...nn, ...along);
    }
    face(g, id[key(a, s, b, -1, c, -1)], id[key(a, s, b, 1, c, -1)], id[key(a, s, b, 1, c, 1)]);
    face(g, id[key(a, s, b, -1, c, -1)], id[key(a, s, b, 1, c, 1)], id[key(a, s, b, -1, c, 1)]);
  }
  for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
    const c = 3 - a - b;
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const A0 = id[key(a, s, b, t, c, -1)], A1 = id[key(a, s, b, t, c, 1)], B0 = id[key(b, t, a, s, c, -1)], B1 = id[key(b, t, a, s, c, 1)];
      face(g, A0, A1, B1); face(g, A0, B1, B0);
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face(g, id[key(0, x, 1, y, 2, z)], id[key(1, y, 0, x, 2, z)], id[key(2, z, 0, x, 1, y)]);
  return g;
}
// 長木板：沿長邊多切幾段，中間也受光（兩頭常常頂著別的東西，只看四個角會整條變黑）
export function board(w, h, d, n = 4) {
  const g = shape(), X = w / 2, Y = h / 2, Z = d / 2;
  for (const [y0, z0, y1, z1, ny, nz] of [[Y, -Z, Y, Z, 1, 0], [-Y, Z, Y, Z, 0, 1], [-Y, -Z, Y, -Z, 0, -1]]) {
    const id = [];
    for (let i = 0; i <= n; i++) { const x = -X + w * i / n; id.push(push(g, x, y0, z0, 0, ny, nz, x, z0), push(g, x, y1, z1, 0, ny, nz, x, z1)); }
    for (let i = 0; i < n; i++) { face(g, id[i * 2], id[i * 2 + 1], id[i * 2 + 3]); face(g, id[i * 2], id[i * 2 + 3], id[i * 2 + 2]); }
  }
  return g;
}
// 軟墊：真的圓角，puff＝面中央鼓起多少（公尺）
export function soft(w, h, d, r = 0.05, seg = 2, puff = 0, mid = puff ? 3 : 1) {
  const g = shape(), H = [w / 2, h / 2, d / 2];
  r = Math.min(r, H[0], H[1], H[2]);
  const line = a => {
    const inner = H[a] - r, out = [];
    for (let k = 0; k < seg; k++) out.push([-1, k / seg]);
    for (let k = 0; k <= mid; k++) out.push([0, -inner + 2 * inner * k / mid]);
    for (let k = 1; k <= seg; k++) out.push([1, k / seg]);
    return out;   // [-1,k]：左圓角（0 在最外側）、[0,x]：平面、[1,k]：右圓角
  };
  const L = [line(0), line(1), line(2)];
  const val = (a, [side, t]) => (side === 0 ? [t, 0] : side < 0 ? [-(H[a] - r), -Math.tan((1 - t) * Math.PI / 4)] : [H[a] - r, Math.tan(t * Math.PI / 4)]);
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const b = (a + 1) % 3, c = (a + 2) % 3, ids = [];
    for (const kb of L[b]) for (const kc of L[c]) {
      const [cb, eb] = val(b, kb), [cc, ec] = val(c, kc), dir = [0, 0, 0], v = [0, 0, 0];
      dir[a] = s; dir[b] = eb; dir[c] = ec;
      const len = Math.hypot(...dir); dir[0] /= len; dir[1] /= len; dir[2] /= len;
      v[a] = s * (H[a] - r); v[b] = cb; v[c] = cc;
      for (let k = 0; k < 3; k++) v[k] += dir[k] * r;
      if (puff) {
        const fb = 1 - (v[b] / H[b]) ** 2, fc = 1 - (v[c] / H[c]) ** 2, up = puff * fb * fc;
        v[a] += s * up;
        dir[b] += 2 * puff * fc * v[b] / H[b] ** 2 * 0.8; dir[c] += 2 * puff * fb * v[c] / H[c] ** 2 * 0.8;
        const m = Math.hypot(...dir); for (let k = 0; k < 3; k++) dir[k] /= m;
      }
      ids.push(push(g, ...v, ...dir, v[b], v[c]));
    }
    const n = L[c].length;
    for (let i = 0; i < L[b].length - 1; i++) for (let j = 0; j < n - 1; j++) {
      const q = ids[i * n + j], q1 = ids[i * n + j + 1], q2 = ids[(i + 1) * n + j], q3 = ids[(i + 1) * n + j + 1];
      face(g, q, q1, q3); face(g, q, q3, q2);
    }
  }
  return g;
}
// 車削：輪廓 [[半徑, 高度], …] 由下往上，轉一圈。轉折超過 40 度的地方是硬邊
export function lathe(pts, seg = 14, arc = Math.PI * 2, start = 0) {
  const g = shape(), N = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const dr = pts[k + 1][0] - pts[k][0], dy = pts[k + 1][1] - pts[k][1], l = Math.hypot(dr, dy) || 1;
    N.push([dy / l, -dr / l]);
  }
  let run = 0;
  const rings = [];
  for (let k = 0; k < pts.length; k++) {
    if (k) run += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    const a = N[k - 1], b = N[k], ns = [];
    if (a && b && a[0] * b[0] + a[1] * b[1] > 0.76) { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); ns.push([x / l, y / l], null); }
    else { if (a) ns.push(a); else ns.push(null); if (b) ns.push(b); else ns.push(null); }
    const ring = ns.map(nn => {
      if (!nn) return null;
      const out = [];
      for (let s = 0; s <= seg; s++) {
        const t = start + arc * s / seg, sn = Math.sin(t), cs = Math.cos(t);
        out.push(push(g, pts[k][0] * sn, pts[k][1], pts[k][0] * cs, nn[0] * sn, nn[1], nn[0] * cs, run, s / seg * arc * 0.12));
      }
      return out;
    });
    rings.push({ below: ring[0] || ring[1], above: ring[1] || ring[0] });
  }
  for (let k = 0; k < pts.length - 1; k++) {
    const A = rings[k].above, B = rings[k + 1].below;
    for (let s = 0; s < seg; s++) {
      if (pts[k][0] > 1e-6) face(g, A[s], A[s + 1], B[s]);
      if (pts[k + 1][0] > 1e-6) face(g, A[s + 1], B[s + 1], B[s]);
    }
  }
  return g;
}
// 圓柱（底部在 y=0），b＝上下邊緣倒角
export const cyl = (r0, r1, h, seg = 12, b = 0.006) => {
  b = Math.min(b, r0 * 0.5 || 0, r1 * 0.5 || 0, h * 0.4);
  return b > 0.0005 ? lathe([[0, 0], [r0 - b, 0], [r0, b], [r1, h - b], [r1 - b, h], [0, h]], seg) : lathe([[0, 0], [r0, 0], [r1, h], [0, h]], seg);
};
// 球：from／to 是從頂端算起的角度比例（0 頂、1 底），可以只做上半球
export function ball(r, ws = 12, hs = 8, from = 0, to = 1, ry = r) {
  const g = shape();
  for (let j = 0; j <= hs; j++) {
    const t = (from + (to - from) * j / hs) * Math.PI, sy = Math.cos(t), sr = Math.sin(t);
    for (let k = 0; k <= ws; k++) {
      const a = k / ws * Math.PI * 2, x = Math.sin(a) * sr, z = Math.cos(a) * sr;
      const l = Math.hypot(x / r, sy / ry, z / r) || 1;
      push(g, x * r, sy * ry, z * r, x / r / l, sy / ry / l, z / r / l, a * r, t * r);
    }
  }
  for (let j = 0; j < hs; j++) for (let k = 0; k < ws; k++) {
    const a = j * (ws + 1) + k, b = a + ws + 1;
    if (j > 0 || from > 0) face(g, a, b, a + 1);
    if (j < hs - 1 || to < 1) face(g, a + 1, b, b + 1);
  }
  return g;
}
// 沿著一串點的管子；r 可以是數字或 t→半徑；curve 時點之間走平滑曲線
export function tube(pts, r, seg = 6, { curve = false, steps = 0, flat = 1, caps = true } = {}) {
  const g = shape();
  let v = pts.map(q => new THREE.Vector3(...q));
  if (curve) v = new THREE.CatmullRomCurve3(v, false, 'centripetal').getPoints(steps || pts.length * 3);
  const rf = typeof r === 'function' ? r : () => r, n = v.length, rings = [];
  const T = v.map((_, k) => new THREE.Vector3().subVectors(v[Math.min(n - 1, k + 1)], v[Math.max(0, k - 1)]).normalize());
  let side = new THREE.Vector3(Math.abs(T[0].y) > 0.9 ? 1 : 0, Math.abs(T[0].y) > 0.9 ? 0 : 1, 0).cross(T[0]).normalize();
  let run = 0;
  for (let k = 0; k < n; k++) {
    side.addScaledVector(T[k], -side.dot(T[k])).normalize();
    const up = new THREE.Vector3().crossVectors(T[k], side), R = rf(k / (n - 1)), ring = [];
    if (k) run += v[k].distanceTo(v[k - 1]);
    for (let s = 0; s <= seg; s++) {
      const a = s / seg * Math.PI * 2, c = Math.cos(a), d = Math.sin(a) * flat;
      const nx = side.x * c + up.x * d, ny = side.y * c + up.y * d, nz = side.z * c + up.z * d;
      ring.push(push(g, v[k].x + nx * R, v[k].y + ny * R, v[k].z + nz * R, nx, ny, nz, run, a * R));
    }
    rings.push(ring);
  }
  for (let k = 0; k < n - 1; k++) for (let s = 0; s < seg; s++) {
    face(g, rings[k][s], rings[k][s + 1], rings[k + 1][s + 1]); face(g, rings[k][s], rings[k + 1][s + 1], rings[k + 1][s]);
  }
  if (caps) for (const [k, sg] of [[0, -1], [n - 1, 1]]) {
    if (rf(k ? 1 : 0) < 1e-4) continue;
    const t = T[k], c = push(g, v[k].x, v[k].y, v[k].z, t.x * sg, t.y * sg, t.z * sg, 0, 0), rim = [];
    for (let s = 0; s <= seg; s++) { const q = rings[k][s] * 3; rim.push(push(g, g.p[q], g.p[q + 1], g.p[q + 2], t.x * sg, t.y * sg, t.z * sg, g.p[q] * 0.3, g.p[q + 1])); }
    for (let s = 0; s < seg; s++) face(g, c, rim[s], rim[s + 1]);
  }
  return g;
}
// 板子：平面輪廓 [[x,y],…]（逆時針、可以凹）往 z 長出 d，邊緣倒角 b；round＝側面法線平滑
export function slab(pts, d, b = 0.004, round = false) {
  const g = shape(), n = pts.length;
  const area = pts.reduce((s, q, k) => { const w = pts[(k + 1) % n]; return s + q[0] * w[1] - w[0] * q[1]; }, 0);
  if (area < 0) pts = pts.slice().reverse();
  const E = pts.map((q, k) => { const w = pts[(k + 1) % n], x = w[1] - q[1], y = q[0] - w[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
  const V = pts.map((_, k) => { const a = E[(k + n - 1) % n], c = E[k], x = a[0] + c[0], y = a[1] + c[1], l = Math.hypot(x, y) || 1, m = 1 / Math.max(0.5, (x * c[0] + y * c[1]) / l); return [x / l, y / l, m]; });
  const inset = pts.map((q, k) => [q[0] - V[k][0] * b * V[k][2], q[1] - V[k][1] * b * V[k][2]]);
  const tri = THREE.ShapeUtils.triangulateShape(inset.map(q => new THREE.Vector2(...q)), []);
  for (const s of [-1, 1]) {
    const base = inset.map(q => push(g, q[0], q[1], s * d / 2, 0, 0, s, q[0], q[1]));
    for (const t of tri) face(g, base[t[0]], base[t[1]], base[t[2]]);
  }
  const caps = [0, n];   // 前後面第一個頂點
  let run = 0;
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n, q = pts[k], w = pts[k2], l = Math.hypot(w[0] - q[0], w[1] - q[1]);
    const na = round ? V[k] : E[k], nb = round ? V[k2] : E[k], z = d / 2 - b;
    const a0 = push(g, ...q, -z, na[0], na[1], 0, run, -z), a1 = push(g, ...q, z, na[0], na[1], 0, run, z);
    const b0 = push(g, ...w, -z, nb[0], nb[1], 0, run + l, -z), b1 = push(g, ...w, z, nb[0], nb[1], 0, run + l, z);
    face(g, a0, b0, b1); face(g, a0, b1, a1);
    face(g, caps[0] + k, caps[0] + k2, b0); face(g, caps[0] + k, b0, a0);
    face(g, caps[1] + k, caps[1] + k2, b1); face(g, caps[1] + k, b1, a1);
    run += l;
  }
  return g;
}
// 圓角矩形、圓形的輪廓，給 slab 用
export function rrect(w, h, r = 0.02, seg = 3) {
  const out = [], x = w / 2, y = h / 2;
  r = Math.min(r, x, y);
  for (const [cx, cy, a] of [[x - r, y - r, 0], [-x + r, y - r, 1], [-x + r, -y + r, 2], [x - r, -y + r, 3]])
    for (let k = 0; k <= seg; k++) { const t = (a + k / seg) * Math.PI / 2; out.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); }
  return out;
}
// 葉片：從原點往 +z 長，彎下去；w 是最寬處，fold 讓中脈凹下去，cut 是龜背芋那種缺口
export function leaf(len, w, bend = 0.5, { fold = 0.12, seg = 5, cut = 0, tip = 0.55, two = true } = {}) {
  const g = shape(), rows = [];
  for (let k = 0; k <= seg; k++) {
    const t = k / seg, a = bend * t, y = -Math.sin(a * 0.9) * len * t * 0.55, z = len * t * Math.cos(a * 0.55);
    let hw = w / 2 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, tip) * 0.97 + 0.03)), 0.8);
    if (cut && k % 2 && k < seg) hw *= 1 - cut;
    const ny = Math.cos(a), nz = Math.sin(a);
    rows.push([push(g, -hw, y + hw * fold * 2, z, -fold * 1.6, ny, nz, t * len, -hw), push(g, 0, y, z, 0, ny, nz, t * len, 0), push(g, hw, y + hw * fold * 2, z, fold * 1.6, ny, nz, t * len, hw)]);
  }
  for (let k = 0; k < seg; k++) for (let s = 0; s < 2; s++) {
    const a = rows[k], b = rows[k + 1];
    face(g, a[s], a[s + 1], b[s + 1]); face(g, a[s], b[s + 1], b[s]);
  }
  if (two) {   // 背面也要看得到：再鋪一層法線朝下的
    const n = g.p.length / 3, m = g.i.length;
    for (let k = 0; k < n * 3; k++) { g.p.push(g.p[k]); g.n.push(-g.n[k]); }
    for (let k = 0; k < n * 2; k++) g.u.push(g.u[k]);
    for (let k = 0; k < m; k += 3) g.i.push(g.i[k] + n, g.i[k + 2] + n, g.i[k + 1] + n);
  }
  g.leafy = two ? 1 : 2;   // 1＝透光、2＝透光而且不擋別人的光（樹上、灌木上密密的小葉子）
  return g;
}
// 一朵小花：花瓣高低起伏的小圓盤，近看遠看都像花，頂點很少
export function blossom(r = 0.03, petals = 5) {
  const g = { p: [], n: [], u: [], i: [] }, N = petals * 2, add = (x, y, z, nx, ny, nz) => { const l = Math.hypot(nx, ny, nz); g.p.push(x, y, z); g.n.push(nx / l, ny / l, nz / l); g.u.push(x, z); };
  add(0, 0, 0, 0, 1, 0); for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, q = i % 2 ? 0.56 : 1, x = Math.sin(a) * r * q, z = Math.cos(a) * r * q; add(x, r * (i % 2 ? 0.1 : 0.42), z, -x * 0.5, r, -z * 0.5); }
  add(0, -r * 0.35, 0, 0, -1, 0); for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, q = i % 2 ? 0.56 : 1, x = Math.sin(a) * r * q, z = Math.cos(a) * r * q; add(x, r * (i % 2 ? 0.1 : 0.42), z, x, -r * 0.6, z); }
  for (let i = 0; i < N; i++) { const a = 1 + i, b = 1 + (i + 1) % N; g.i.push(0, a, b, N + 1, N + 1 + b, N + 1 + a); }
  g.leafy = 2;
  return g;
}
// 自由曲面：fn(u, v) 回傳 [x, y, z]（u、v 從 0 到 1），法線自動算；axis＝朝離開中軸的方向，否則朝離開原點的方向
export function surf(nu, nv, fn, { axis = false, wu = 0.6, wv = 0.6, flip = false } = {}) {
  const g = shape(), e = 1e-3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = fn(u, v), q = Math.min(0.996, Math.max(0.004, v)), a = fn(u + e, q), b = fn(u - e, q), c = fn(u, q + e), d = fn(u, q - e);
    const x1 = a[0] - b[0], y1 = a[1] - b[1], z1 = a[2] - b[2], x2 = c[0] - d[0], y2 = c[1] - d[1], z2 = c[2] - d[2];
    let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; const l = Math.hypot(nx, ny, nz) || 1;
    const s = (nx * p[0] + (axis ? 0 : ny * p[1]) + nz * p[2] < 0) !== flip ? -1 / l : 1 / l;
    push(g, p[0], p[1], p[2], nx * s, ny * s, nz * s, u * wu, v * wv);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; face(g, a, a + 1, b + 1); face(g, a, b + 1, b); }
  return g;
}
// 一片平面（中心在原點、朝 +z），貼圖座標滿版
export function sheet(w, h, nx = 1, ny = 1) {
  const g = shape();
  for (let j = 0; j <= ny; j++) for (let k = 0; k <= nx; k++) push(g, (k / nx - 0.5) * w, (j / ny - 0.5) * h, 0, 0, 0, 1, k / nx * w, j / ny * h);
  for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) { const a = j * (nx + 1) + k, b = a + nx + 1; face(g, a, a + 1, b + 1); face(g, a, b + 1, b); }
  return g;
}

// ---------- 組合 ----------
const M4 = new THREE.Matrix4(), EU = new THREE.Euler(), QT = new THREE.Quaternion(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), N3 = new THREE.Matrix3(), CC = new THREE.Color();
export class Kit {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.m = []; this.i = []; this.parts = 0; }
  // o：rx ry rz 旋轉、s 或 sx sy sz 縮放、ao 整體壓暗、grad:[顏色, y0, y1] 往上漸變成另一色
  add(g, mat, x = 0, y = 0, z = 0, o = {}) {
    const s = o.s ?? 1;
    M4.compose(V3.set(x, y, z), QT.setFromEuler(EU.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'YXZ')), S3.set(o.sx ?? s, o.sy ?? s, o.sz ?? s));
    N3.getNormalMatrix(M4);
    const base = this.p.length / 3, flip = M4.determinant() < 0, n = g.p.length / 3;
    const k = this.parts++, ou = o.uv ? o.uv[0] : (k * 0.377) % 1, ov = o.uv ? o.uv[1] : (k * 0.619) % 1;   // 每個零件的木紋錯開；要對齊的磁磚自己給 uv
    CC.set(mat.c).convertLinearToSRGB();
    const c0 = [CC.r, CC.g, CC.b], gr = o.grad;
    let c1;
    if (gr) { CC.set(gr[0]).convertLinearToSRGB(); c1 = [CC.r, CC.g, CC.b]; }
    for (let q = 0; q < n; q++) {
      const a = q * 3;
      V3.set(g.p[a], g.p[a + 1], g.p[a + 2]);
      let t = gr ? (V3.y - gr[1]) / (gr[2] - gr[1]) : 0;
      V3.applyMatrix4(M4);
      this.p.push(V3.x, V3.y, V3.z);
      V3.set(g.n[a], g.n[a + 1], g.n[a + 2]).applyMatrix3(N3).normalize();
      this.n.push(V3.x, V3.y, V3.z);
      this.u.push(g.u[q * 2] + ou, g.u[q * 2 + 1] + ov);
      if (gr) { t = t < 0 ? 0 : t > 1 ? 1 : t; this.c.push(c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t, o.ao ?? 1); }
      else this.c.push(c0[0], c0[1], c0[2], o.ao ?? 1);
      this.m.push(mat.r, g.leafy ? g.leafy / 255 : mat.m, mat.d / 32 + (mat.lamp ? 0.5 : 0), Math.min(1, mat.e / 2));
    }
    for (let q = 0; q < g.i.length; q += 3) this.i.push(base + g.i[q], base + g.i[q + (flip ? 2 : 1)], base + g.i[q + (flip ? 1 : 2)]);
    return this;
  }
  box(w, h, d, mat, x = 0, y = 0, z = 0, o = {}) { return this.add(rb(w, h, d, o.r ?? Math.min(0.012, Math.min(w, h, d) * 0.25), o.grain), mat, x, y, z, o); }
  // 底面在 y 的方塊（放東西比較直覺）
  on(w, h, d, mat, x = 0, y = 0, z = 0, o = {}) { return this.box(w, h, d, mat, x, y + h / 2, z, o); }
  // 把另一組零件整個搬進來（轉 ry、放大 s）：同一區的家具合成一個網格，少很多繪製次數
  put(k, x = 0, y = 0, z = 0, ry = 0, s = 1, o = {}) {
    const base = this.p.length / 3, c = Math.cos(ry), n = Math.sin(ry), T = o.tint;
    this.tag ||= k.tag;   // 名字跟著走（花瓶放進新的零件組還是叫花瓶）
    for (let i = 0; i < k.p.length; i += 3) {
      this.p.push((k.p[i] * c + k.p[i + 2] * n) * s + x, k.p[i + 1] * s + y, (k.p[i + 2] * c - k.p[i] * n) * s + z);
      this.n.push(k.n[i] * c + k.n[i + 2] * n, k.n[i + 1], k.n[i + 2] * c - k.n[i] * n);
    }
    for (let i = 0; i < k.c.length; i += 4) this.c.push(k.c[i] * (T ? T[0] : 1), k.c[i + 1] * (T ? T[1] : 1), k.c[i + 2] * (T ? T[2] : 1), k.c[i + 3]);
    for (const v of k.u) this.u.push(v);
    for (const v of k.m) this.m.push(v);
    for (const v of k.i) this.i.push(base + v);
    this.parts += k.parts;
    return this;
  }
  // 一片貼圖（畫、招牌）：r＝圖集裡的 [左, 上, 寬, 高]（0~1），中心在 (x,y,z)、朝 +Z 再轉 ry
  pic(w, h, r, x, y, z, ry = 0, o = {}) {
    const g = sheet(w, h);
    for (let i = 0; i < 4; i++) { g.u[i * 2] = r[0] + (i % 2) * r[2]; g.u[i * 2 + 1] = r[1] + (i < 2 ? r[3] : 0); }
    return this.add(g, { c: o.c ?? 0xffffff, r: o.r ?? 0.7, m: 0, d: PIC, e: o.e ?? 0 }, x, y, z, { ry, rx: o.rx || 0, rz: o.rz || 0, uv: [0, 0] });
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3, nn = new Int8Array(n * 4), cc = new Uint8Array(n * 4), mm = new Uint8Array(n * 4);
    for (let k = 0; k < n; k++) {
      for (let a = 0; a < 3; a++) nn[k * 4 + a] = Math.round(this.n[k * 3 + a] * 127);
      for (let a = 0; a < 4; a++) { cc[k * 4 + a] = Math.round(Math.min(1, Math.max(0, this.c[k * 4 + a])) * 255); mm[k * 4 + a] = Math.round(this.m[k * 4 + a] * 255); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(cc, 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(mm, 4, true));
    g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(this.u), 2));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}
// 固定的假亂數：每次開遊戲長得一樣，烘焙好的光線才對得上
export function seeded(n) { let s = (n * 2654435761 + 12345) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
