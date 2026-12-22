// 事先算好全屋的光線。家具、格局、燈、窗戶有任何改動之後都要重跑一次：
//   node tools/bake/bake.mjs          正式品質（約一兩分鐘）
//   node tools/bake/bake.mjs --fast   快速預覽
// 流程：開一個看不見的 Chrome 載入遊戲 → 取得整間房子的形狀 → 用多個執行緒追蹤光線 → 存成 assets/light-*
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const RANGE = { lamp: 2.5, day: 5 };          // 要和 js/shade.js 的 RANGE 一致
const CH = 5;                                 // 四組燈 + 天光
const share = (T, n) => new T(new SharedArrayBuffer(n * T.BYTES_PER_ELEMENT));

// ====================================================================
// 光線追蹤（主程式和執行緒共用）
// ====================================================================
function tracer(S) {
  const { NF, NI, T } = S, stack = new Int32Array(96), out = { t: 0, tri: -1, u: 0, v: 0 };
  // any：有東西擋住就回傳 true；否則找最近的那一片
  function trace(ox, oy, oz, dx, dy, dz, tmax, any) {
    const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
    let sp = 0, best = tmax, hit = -1, bu = 0, bv = 0, node = 0;
    for (;;) {
      const q = node * 8, cnt = NI[q + 7];
      if (cnt > 0) {
        for (let k = NI[q + 3], e = k + cnt; k < e; k++) {
          const a = k * 9, e1x = T[a + 3], e1y = T[a + 4], e1z = T[a + 5], e2x = T[a + 6], e2y = T[a + 7], e2z = T[a + 8];
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
          if (det > -1e-10 && det < 1e-10) continue;
          const inv = 1 / det, tx = ox - T[a], ty = oy - T[a + 1], tz = oz - T[a + 2], u = (tx * px + ty * py + tz * pz) * inv;
          if (u < 0 || u > 1) continue;
          const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
          if (v < 0 || u + v > 1) continue;
          const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
          if (t > 1e-4 && t < best) { if (any) return true; best = t; hit = k; bu = u; bv = v; }
        }
        if (!sp) break;
        node = stack[--sp];
        continue;
      }
      const L = NI[q + 3], a = L * 8, b = a + 8;
      let t0 = (NF[a] - ox) * ix, t1 = (NF[a + 4] - ox) * ix, lo = t0 < t1 ? t0 : t1, hi = t0 < t1 ? t1 : t0;
      t0 = (NF[a + 1] - oy) * iy; t1 = (NF[a + 5] - oy) * iy; if (t0 > t1) { const s = t0; t0 = t1; t1 = s; } if (t0 > lo) lo = t0; if (t1 < hi) hi = t1;
      t0 = (NF[a + 2] - oz) * iz; t1 = (NF[a + 6] - oz) * iz; if (t0 > t1) { const s = t0; t0 = t1; t1 = s; } if (t0 > lo) lo = t0; if (t1 < hi) hi = t1;
      const da = hi >= lo && hi > 0 && lo < best ? lo : Infinity;
      t0 = (NF[b] - ox) * ix; t1 = (NF[b + 4] - ox) * ix; lo = t0 < t1 ? t0 : t1; hi = t0 < t1 ? t1 : t0;
      t0 = (NF[b + 1] - oy) * iy; t1 = (NF[b + 5] - oy) * iy; if (t0 > t1) { const s = t0; t0 = t1; t1 = s; } if (t0 > lo) lo = t0; if (t1 < hi) hi = t1;
      t0 = (NF[b + 2] - oz) * iz; t1 = (NF[b + 6] - oz) * iz; if (t0 > t1) { const s = t0; t0 = t1; t1 = s; } if (t0 > lo) lo = t0; if (t1 < hi) hi = t1;
      const db = hi >= lo && hi > 0 && lo < best ? lo : Infinity;
      if (da === Infinity && db === Infinity) { if (!sp) break; node = stack[--sp]; }
      else if (da <= db) { if (db !== Infinity) stack[sp++] = L + 1; node = L; }
      else { if (da !== Infinity) stack[sp++] = L; node = L + 1; }
    }
    if (any) return false;
    out.t = best; out.tri = hit; out.u = bu; out.v = bv;
    return hit >= 0;
  }
  return { trace, out };
}
// 節點 8 格：最小 xyz、第一個子節點（或第一片三角形）、最大 xyz、三角形數量（0 表示還有子節點）
function buildTree(tri, n) {
  const NF = share(Float32Array, (2 * n + 2) * 8), NI = new Int32Array(NF.buffer), order = new Uint32Array(n), c = new Float32Array(n * 3), bx = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    order[i] = i;
    for (let k = 0; k < 3; k++) { const a = tri[i * 9 + k], b = tri[i * 9 + 3 + k], d = tri[i * 9 + 6 + k]; bx[i * 6 + k] = Math.min(a, b, d); bx[i * 6 + 3 + k] = Math.max(a, b, d); c[i * 3 + k] = (bx[i * 6 + k] + bx[i * 6 + 3 + k]) / 2; }
  }
  let used = 1;
  const BINS = 12, todo = [[0, 0, n]];
  const cntB = new Int32Array(BINS), bb = new Float32Array(BINS * 6), area = b => { const x = Math.max(0, b[3] - b[0]), y = Math.max(0, b[4] - b[1]), z = Math.max(0, b[5] - b[2]); return x * y + y * z + z * x; };
  while (todo.length) {
    const [node, s, e] = todo.pop(), q = node * 8, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], cn = [1e9, 1e9, 1e9], cx = [-1e9, -1e9, -1e9];
    for (let i = s; i < e; i++) { const t = order[i]; for (let k = 0; k < 3; k++) { const a = bx[t * 6 + k], b = bx[t * 6 + 3 + k], m = c[t * 3 + k]; if (a < mn[k]) mn[k] = a; if (b > mx[k]) mx[k] = b; if (m < cn[k]) cn[k] = m; if (m > cx[k]) cx[k] = m; } }
    for (let k = 0; k < 3; k++) { NF[q + k] = mn[k] - 1e-5; NF[q + 4 + k] = mx[k] + 1e-5; }
    const cnt = e - s;
    let bestC = Infinity, ax = -1, at = 0;
    if (cnt > 3) for (let k = 0; k < 3; k++) {
      const w = cx[k] - cn[k];
      if (w < 1e-6) continue;
      cntB.fill(0); for (let i = 0; i < BINS * 6; i++) bb[i] = i % 6 < 3 ? 1e9 : -1e9;
      for (let i = s; i < e; i++) { const t = order[i], b = Math.min(BINS - 1, ((c[t * 3 + k] - cn[k]) / w * BINS) | 0), o = b * 6; cntB[b]++; for (let j = 0; j < 3; j++) { if (bx[t * 6 + j] < bb[o + j]) bb[o + j] = bx[t * 6 + j]; if (bx[t * 6 + 3 + j] > bb[o + 3 + j]) bb[o + 3 + j] = bx[t * 6 + 3 + j]; } }
      const R = new Float64Array(BINS), RN = new Int32Array(BINS); let r = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], rn = 0;
      for (let b = BINS - 1; b > 0; b--) { for (let j = 0; j < 3; j++) { r[j] = Math.min(r[j], bb[b * 6 + j]); r[j + 3] = Math.max(r[j + 3], bb[b * 6 + 3 + j]); } rn += cntB[b]; R[b] = area(r); RN[b] = rn; }
      let l = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], ln = 0;
      for (let b = 0; b < BINS - 1; b++) { for (let j = 0; j < 3; j++) { l[j] = Math.min(l[j], bb[b * 6 + j]); l[j + 3] = Math.max(l[j + 3], bb[b * 6 + 3 + j]); } ln += cntB[b]; if (ln && RN[b + 1]) { const cost = area(l) * ln + R[b + 1] * RN[b + 1]; if (cost < bestC) { bestC = cost; ax = k; at = cn[k] + w * (b + 1) / BINS; } } }
    }
    const full = area([...mn, ...mx]) * cnt;
    if (ax < 0 || (cnt <= 8 && bestC >= full)) { NI[q + 3] = s; NI[q + 7] = cnt; continue; }
    let i = s, j = e - 1;
    while (i <= j) { if (c[order[i] * 3 + ax] < at) i++; else { const t = order[i]; order[i] = order[j]; order[j] = t; j--; } }
    if (i === s || i === e) { if (cnt < 200) { NI[q + 3] = s; NI[q + 7] = cnt; continue; } i = (s + e) >> 1; }
    NI[q + 3] = used; NI[q + 7] = 0;
    todo.push([used, s, i], [used + 1, i, e]); used += 2;
  }
  return { NF, NI, order };
}

// ====================================================================
// 執行緒：直射光、反彈光、會動的東西用的亮度圖
// ====================================================================
if (!isMainThread) {
  const S = workerData, { head: H, VP, VN, VR, VL, VK, LF, TV, TA, TR, D, B, A, CB, VD, VB, VA, VS, PR, NEXT, opt } = S, { trace, out } = tracer(S), W = H.W, OUT = H.out;
  const isOpen = r => H.open.includes(r), GROUP = { main: 0, living: 0, entry: 1, kitchen: 2, hall: 3 };
  const lampsOf = r => H.lamps.filter(l => (l.room === r) || (isOpen(l.room) && isOpen(r))), panesOf = r => (r === OUT ? [] : H.panes.filter(p => p.room === r || (isOpen(p.room) && isOpen(r))));
  const LAMPS = Array.from({ length: 13 }, (_, r) => lampsOf(r).map(l => ({ ...l, ch: isOpen(r) ? GROUP[l.group] : 0 })));
  const PANES = Array.from({ length: 13 }, (_, r) => panesOf(r).map(p => { const n = [Math.sin(p.ry), 0, Math.cos(p.ry)], sun = H.suns[Math.abs(n[2]) > 0.5 ? (n[2] > 0 ? 'n' : 's') : (n[0] > 0 ? 'w' : 'e')]; return { ...p, n, a: [n[2], 0, -n[0]], sun }; }));
  const LAMP_I = 5.2, SKY = 18, SUN = 2.0, SUN_OUT = 1.0, SKY_OUT = 0.8;
  const fract = x => x - Math.floor(x), ign = (x, y) => fract(52.9829189 * fract(0.06711056 * x + 0.00583715 * y));
  const BALL = Array.from({ length: 16 }, (_, i) => { const y = 1 - (i + 0.5) / 8, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const R = new Float64Array(6);
  const outSun = H.suns.out;
  // 直射光：P 受光點、N 法線（可以給 null，表示各方向平均）、房間、亂數種子 → R（四組燈、天光、陽光）
  function direct(x, y, z, nx, ny, nz, avg, room, rnd, ns) {
    R.fill(0);
    for (const l of LAMPS[room]) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 170) continue;
      const d = Math.sqrt(d2), cs = avg ? 0.25 + 0.42 * Math.max(0, dy / d) : (dx * nx + dy * ny + dz * nz) / d;
      if (cs <= 0.0) continue;
      let e = LAMP_I * l.k * cs / (d2 + 0.35) * (dy < 0 ? 0.6 : 1);   // 往上的光被燈罩擋掉一些
      if (l.down) { const f = dy / d; if (f < 0.3) continue; e *= 1.5 * Math.min(1, (f - 0.3) * 3); }
      if (d2 > 90) e *= (170 - d2) / 80;
      if (e < 0.0015) continue;
      const rad = Math.max(0.16, l.r * 1.25);
      let v = 0, n = 0;
      for (let s = 0; s < ns; s++) {
        if (s === 3 && (v === 0 || v === 3)) break;
        const q = BALL[((s * 5 + rnd * 16) | 0) & 15], tx = dx + q[0] * rad, ty = dy + q[1] * rad * 0.7, tz = dz + q[2] * rad, tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
        n++;
        if (!trace(x, y, z, tx / tl, ty / tl, tz / tl, tl - 0.02, true)) v++;
      }
      R[l.ch] += e * v / n;
    }
    if (room === OUT) {   // 屋外的天光在 gather 裡算，這裡只有太陽
      const cs = avg ? 0.45 : -(outSun[0] * nx + outSun[1] * ny + outSun[2] * nz);
      if (cs > 0) { let v = 0, n = 0; for (let s = 0; s < ns; s++) { if (s === 3 && (v === 0 || v === 3)) break; const q = BALL[((s * 5 + rnd * 16) | 0) & 15], k = 0.014, tx = -outSun[0] + q[0] * k, ty = -outSun[1] + q[1] * k, tz = -outSun[2] + q[2] * k; n++; if (!trace(x, y, z, tx, ty, tz, 90, true)) v++; } R[5] += SUN_OUT * cs * v / n; }
      return;
    }
    for (const p of PANES[room]) {
      const px = p.x - x, pz = p.z - z, py = p.y - y, side = -(px * p.n[0] + pz * p.n[2]);   // 離窗戶多遠（往屋內為正）
      if (side < 0.02) continue;
      const d2 = px * px + py * py + pz * pz;
      if (d2 > 260) continue;
      const nu = p.w > 1.5 ? 3 : 2, nv = 2, n = nu * nv, area = p.w * p.h;
      let e = 0;
      for (let i = 0; i < n; i++) {
        const u = ((i % nu) + fract(rnd + i * 0.618)) / nu - 0.5, v = (((i / nu) | 0) + fract(rnd * 7.3 + i * 0.382)) / nv - 0.5;
        const tx = px + p.a[0] * u * p.w * 0.94 + p.n[0] * 0.13, ty = py + v * p.h * 0.94, tz = pz + p.a[2] * u * p.w * 0.94 + p.n[2] * 0.13, t2 = tx * tx + ty * ty + tz * tz, tl = Math.sqrt(t2);
        const c1 = avg ? 0.25 + 0.2 * Math.max(0, ty / tl) : (tx * nx + ty * ny + tz * nz) / tl, c2 = -(tx * p.n[0] + tz * p.n[2]) / tl;
        if (c1 <= 0 || c2 <= 0) continue;
        if (!trace(x, y, z, tx / tl, ty / tl, tz / tl, tl - 0.02, true)) e += c1 * c2 / (t2 + 0.06) * (ty > 0 ? 1.15 : 0.8);   // 從低處往上看到的是亮的天空
      }
      R[4] += e / n * area * SKY / Math.PI * (p.shoji ? 0.85 : 0.7);
      if (p.shoji || p.w < 1) continue;
      // 陽光穿過窗戶：沿著太陽方向倒推，看會不會落在窗洞裡
      const sn = p.sun, cs = avg ? 0.3 : -(sn[0] * nx + sn[1] * ny + sn[2] * nz);
      if (cs <= 0) continue;
      let v = 0, m = 0;
      for (let s = 0; s < ns; s++) {
        if (s === 3 && (v === 0 || v === 3)) break;
        const q = BALL[((s * 5 + rnd * 16) | 0) & 15], k = 0.016, tx = -sn[0] + q[0] * k, ty = -sn[1] + q[1] * k, tz = -sn[2] + q[2] * k, t = side / -(tx * p.n[0] + tz * p.n[2]);
        m++;
        const hu = (x + tx * t - p.x) * p.a[0] + (z + tz * t - p.z) * p.a[2], hv = y + ty * t - p.y;
        if (Math.abs(hu) > p.w / 2 || Math.abs(hv) > p.h / 2) continue;
        if (!trace(x, y, z, tx, ty, tz, t + 0.05, true)) v++;
      }
      R[5] += SUN * cs * v / m;
    }
  }
  // 反彈光：往半球各方向看，碰到的東西有多亮
  const dirs = n => Array.from({ length: n }, (_, i) => { const r = Math.sqrt((i + 0.5) / n), a = i * 2.399963; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });
  const HEMI = { t: dirs(opt.gt), v: dirs(opt.gv) }, SPH = Array.from({ length: 64 }, (_, i) => { const y = 1 - (i + 0.5) / 32, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const g = new Float64Array(7);
  function gather(x, y, z, nx, ny, nz, set, room, second) {
    g.fill(0);
    const sph = set === SPH, s = nz >= 0 ? 1 : -1, a = -1 / (s + nz), b = nx * ny * a, ux = 1 + s * nx * nx * a, uy = s * b, uz = -s * nx, vx = b, vy = s + ny * ny * a, vz = -ny;
    for (let i = 0; i < set.length; i++) {
      const q = set[i]; let dx, dy, dz;
      if (sph) { dx = q[0]; dy = q[1]; dz = q[2]; } else { dx = ux * q[0] + vx * q[1] + nx * q[2]; dy = uy * q[0] + vy * q[1] + ny * q[2]; dz = uz * q[0] + vz * q[1] + nz * q[2]; }
      const hit = trace(x, y, z, dx, dy, dz, 60, false);
      if (!hit) { g[5] += 1; if (room === OUT && dy > -0.05) g[4] += SKY_OUT * (0.75 + 0.5 * Math.max(0, dy)); continue; }
      const k = out.tri, t = out.t; g[5] += Math.min(1, t / 1.7);
      if (room !== OUT && TR[k] === OUT) continue;   // 穿過窗戶看到外面：天光已經直接算過
      const w = 1 - out.u - out.v, i0 = TV[k * 3], i1 = TV[k * 3 + 1], i2 = TV[k * 3 + 2], al = TA[k], kind = VK[i0];
      if (kind === 0) for (let c = 0; c < CH; c++) { const e = VD[i0 * CH + c] * w + VD[i1 * CH + c] * out.u + VD[i2 * CH + c] * out.v + (second ? VB[i0 * CH + c] * w + VB[i1 * CH + c] * out.u + VB[i2 * CH + c] * out.v : 0); g[c] += al * e; }
      else if (kind === 1) { const lx = Math.min(W - 1, (VL[i0 * 2] * w + VL[i1 * 2] * out.u + VL[i2 * 2] * out.v) | 0), ly = Math.min(H.H - 1, (VL[i0 * 2 + 1] * w + VL[i1 * 2 + 1] * out.u + VL[i2 * 2 + 1] * out.v) | 0), j = (ly * W + lx) * CH; for (let c = 0; c < CH; c++) g[c] += al * (D[j + c] + (second ? B[j + c] : 0)); }
      else g[0] += al * 0.5;
    }
    for (let c = 0; c < 6; c++) g[c] /= set.length;
  }
  const inWall = (x, z) => H.walls.some(b => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
  // 牆上的點如果埋在踢腳板、腰線這些木條裡，就改從木條的表面看出去，不然會整條全黑
  const lift = (c, x, y, z, nx, ny, nz, d) => (c.kind === 'wall' && trace(x + nx * 0.002, y, z + nz * 0.002, nx, ny, nz, 0.045, false) && VK[TV[out.tri * 3]] === 1 ? out.t + 0.002 + d : d);
  const jobs = {
    texel([ci, y0, y1]) {
      const c = H.charts[ci], [nx, ny, nz] = c.n, flat = Math.abs(ny) > 0.5 && c.room !== OUT;
      for (let j = y0; j < y1; j++) for (let i = 0; i < c.nx; i++) {
        const s = (i + 0.5) / c.nx * c.w, t = (j + 0.5) / c.ny * c.h, x = c.o[0] + c.u[0] * s + c.v[0] * t, y = c.o[1] + c.u[1] * s + c.v[1] * t, z = c.o[2] + c.u[2] * s + c.v[2] * t, k = (c.y + j) * W + c.x + i;
        if (flat && inWall(x, z)) { A[k] = -1; continue; }
        const o = lift(c, x, y, z, nx, ny, nz, 0.006);
        direct(x + nx * o, y + ny * o, z + nz * o, nx, ny, nz, false, c.room, ign(i, j), opt.ns);
        for (let q = 0; q < 4; q++) D[k * CH + q] = R[q];
        D[k * CH + 4] = R[4]; B[k * CH + 4] = R[5]; A[k] = 1;   // 陽光先放在 B，等天光磨平雜點之後再加回來
      }
    },
    vert([a, b]) {
      for (let i = a; i < b; i++) {
        if (VK[i] !== 0 || VS[i]) continue;
        const nx = VN[i * 3], ny = VN[i * 3 + 1], nz = VN[i * 3 + 2];
        direct(VP[i * 3] + nx * 0.012, VP[i * 3 + 1] + ny * 0.012, VP[i * 3 + 2] + nz * 0.012, nx, ny, nz, false, VR[i], 0.37, opt.ns);
        for (let q = 0; q < 4; q++) VD[i * CH + q] = R[q];
        VD[i * CH + 4] = R[4] + R[5];
        if (LF[i]) {   // 葉子會透光：自己朝向的光算一半，另一半用四面八方的平均
          direct(VP[i * 3] + nx * 0.05, VP[i * 3 + 1] + ny * 0.05 + 0.03, VP[i * 3 + 2] + nz * 0.05, 0, 1, 0, true, VR[i], 0.37, opt.ns);
          for (let q = 0; q < 5; q++) VD[i * CH + q] = VD[i * CH + q] * 0.5 + (q < 4 ? R[q] : R[4] + R[5]) * 0.8;
        }
      }
    },
    gatherT([ci, y0, y1, second]) {
      const c = H.charts[ci], [nx, ny, nz] = c.n, flat = Math.abs(ny) > 0.5 && c.room !== OUT;
      for (let j = y0; j < y1; j++) for (let i = 0; i < c.gx; i++) {
        const s = Math.min(c.w - 0.01, (i * c.st + 0.5) / c.nx * c.w), t = Math.min(c.h - 0.01, (j * c.st + 0.5) / c.ny * c.h), x = c.o[0] + c.u[0] * s + c.v[0] * t, y = c.o[1] + c.u[1] * s + c.v[1] * t, z = c.o[2] + c.u[2] * s + c.v[2] * t, k = (c.go + j * c.gx + i) * 6;
        if (flat && inWall(x, z)) { CB[k + 5] = -1; continue; }
        const o = lift(c, x, y, z, nx, ny, nz, 0.008);
        gather(x + nx * o, y + ny * o, z + nz * o, nx, ny, nz, HEMI.t, c.room, second);
        for (let q = 0; q < 6; q++) CB[k + q] = g[q];
      }
    },
    gatherV([a, b, second]) {
      const buf = second ? S.VB2 : VB;
      for (let i = a; i < b; i++) {
        if (VK[i] !== 0 || VS[i]) continue;
        const nx = VN[i * 3], ny = VN[i * 3 + 1], nz = VN[i * 3 + 2];
        gather(VP[i * 3] + nx * 0.012, VP[i * 3 + 1] + ny * 0.012, VP[i * 3 + 2] + nz * 0.012, nx, ny, nz, HEMI.v, VR[i], second);
        for (let q = 0; q < CH; q++) buf[i * CH + q] = g[q];
        VA[i] = g[5];
      }
    },
    probe([j]) {
      const P = opt.probe;
      for (let i = 0; i < P.w; i++) {
        const x = P.x + (i + 0.5) * P.s, z = P.z + (j + 0.5) * P.s, k = (j * P.w + i) * 7;
        const room = roomOf(x, z);
        PR[k + 6] = room;
        if (inWall(x, z)) { PR[k + 6] = 255; continue; }
        let n = 0;
        for (const y of [0.4, 1.0]) {
          direct(x, y, z, 0, 1, 0, true, room, 0.41, opt.ns); const r = [...R];
          gather(x, y, z, 0, 1, 0, SPH, room, true);
          for (let q = 0; q < 4; q++) PR[k + q] += r[q] + g[q];
          PR[k + 4] += r[4] + r[5] + g[4]; PR[k + 5] += g[5]; n++;
        }
        for (let q = 0; q < 6; q++) PR[k + q] /= n;
      }
    },
  };
  const roomOf = (x, z) => { for (let i = 0; i < H.rooms.length; i++) for (const [a, b, c, d] of H.rooms[i].rects) if (x >= a && x < b && z >= c && z < d) return i; return OUT; };
  parentPort.on('message', ({ job, list }) => {
    for (;;) { const i = Atomics.add(NEXT, 0, 1); if (i >= list.length) break; jobs[job](list[i]); }
    parentPort.postMessage('ok');
  });
} else await main();

// ====================================================================
// 主程式
// ====================================================================
async function main() {
  const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..'), fast = process.argv.includes('--fast'), T0 = Date.now();
  const say = s => console.log(((Date.now() - T0) / 1000).toFixed(1).padStart(6), 's ', s);
  const raw = await readScene(root);
  say(`取得形狀 ${(raw.length / 1e6).toFixed(1)} MB`);
  const hl = raw.readUInt32LE(0), H = JSON.parse(raw.subarray(4, 4 + hl).toString()), base = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
  let at = 4 + hl + (4 - hl % 4) % 4;
  const nv = H.parts.reduce((s, p) => s + p.n, 0);
  let nt = H.parts.reduce((s, p) => s + p.t, 0);
  const VP = share(Float32Array, nv * 3), VN = share(Float32Array, nv * 3), VR = share(Uint8Array, nv), VK = share(Uint8Array, nv), VL = share(Float32Array, nv * 2), LF = share(Uint8Array, nv), al = new Float32Array(nv), full = new Uint32Array(nt * 3);
  let idx = full;
  let v0 = 0, t0 = 0;
  for (const p of H.parts) {
    const take = (T, n) => { const a = new T(base, at, n); at += n * T.BYTES_PER_ELEMENT; return a; };
    VP.set(take(Float32Array, p.n * 3), v0 * 3); VN.set(take(Float32Array, p.n * 3), v0 * 3); al.set(take(Float32Array, p.n), v0);
    const ix = take(Uint32Array, p.t * 3); for (let i = 0; i < ix.length; i++) idx[t0 * 3 + i] = ix[i] + v0;
    const lm = take(Float32Array, p.lm); for (let i = 0; i < p.lm / 3; i++) { VL[(v0 + i) * 2] = lm[i * 3] * H.W; VL[(v0 + i) * 2 + 1] = lm[i * 3 + 1] * H.H; }
    VR.set(take(Uint8Array, p.n), v0); at += (4 - p.n % 4) % 4;
    VK.fill({ v: 0, m: 1, x: 2 }[p.kind], v0, v0 + p.n);
    p.v0 = v0; v0 += p.n; t0 += p.t;
  }
  for (let i = 0; i < nv; i++) if (al[i] < 0) { LF[i] = al[i] < -15 ? 2 : 1; al[i] = -al[i] - LF[i] * 10; }
  let tri = new Float32Array(nt * 9);
  for (let i = 0; i < nt * 3; i++) for (let k = 0; k < 3; k++) tri[i * 3 + k] = VP[idx[i] * 3 + k];
  // 頂點往自己那一片的中間挪一點點，免得剛好卡在別的東西裡變成全黑
  {
    const c = new Float32Array(nv * 3), n = new Uint16Array(nv);
    for (let t = 0; t < nt; t++) for (let j = 0; j < 3; j++) { const v = idx[t * 3 + j]; n[v]++; for (let k = 0; k < 3; k++) c[v * 3 + k] += (tri[t * 9 + k] + tri[t * 9 + 3 + k] + tri[t * 9 + 6 + k]) / 3; }
    for (let v = 0; v < nv; v++) if (n[v]) { let l = 0; const d = [0, 1, 2].map(k => { const q = c[v * 3 + k] / n[v] - VP[v * 3 + k]; l += q * q; return q; }); l = Math.sqrt(l); const s = l > 1e-6 ? Math.min(0.35, 0.02 / l) : 0; for (let k = 0; k < 3; k++) VP[v * 3 + k] += d[k] * s; }
  }
  {   // 樹上密密的小葉子只受光、不擋光
    let m = 0; const keep = new Uint32Array(nt * 3), t2 = new Float32Array(nt * 9);
    for (let t = 0; t < nt; t++) { if (LF[idx[t * 3]] === 2) continue; for (let j = 0; j < 3; j++) keep[m * 3 + j] = idx[t * 3 + j]; for (let j = 0; j < 9; j++) t2[m * 9 + j] = tri[t * 9 + j]; m++; }
    idx = keep; tri = t2; nt = m;
  }
  const { NF, NI, order } = buildTree(tri, nt);
  const T = share(Float32Array, nt * 9), TV = share(Uint32Array, nt * 3), TA = share(Float32Array, nt), TR = share(Uint8Array, nt);
  for (let i = 0; i < nt; i++) {
    const s = order[i] * 9, d = i * 9;
    for (let k = 0; k < 3; k++) { T[d + k] = tri[s + k]; T[d + 3 + k] = tri[s + 3 + k] - tri[s + k]; T[d + 6 + k] = tri[s + 6 + k] - tri[s + k]; TV[i * 3 + k] = idx[order[i] * 3 + k]; }
    TA[i] = (al[TV[i * 3]] + al[TV[i * 3 + 1]] + al[TV[i * 3 + 2]]) / 3; TR[i] = VR[TV[i * 3]];
  }
  say(`${nt} 片三角形、${nv} 個頂點、光線貼圖 ${H.W}x${H.H}，索引建好`);
  const N = H.W * H.H, D = share(Float32Array, N * CH), B = share(Float32Array, N * CH), A = share(Float32Array, N), VD = share(Float32Array, nv * CH), VB = share(Float32Array, nv * CH), VB2 = share(Float32Array, nv * CH), VA = share(Float32Array, nv), VS = share(Uint8Array, nv), NEXT = share(Int32Array, 1);
  const inside = c => c.room !== H.out;
  let go = 0;
  for (const c of H.charts) { c.st = fast ? 6 : c.kind === 'floor' ? 3 : c.kind === 'ceil' ? 2 : inside(c) ? 2 : 2; if (c.w / c.nx > 0.3) c.st = 1; c.gx = Math.ceil((c.nx - 1) / c.st) + 1; c.gy = Math.ceil((c.ny - 1) / c.st) + 1; c.go = go; go += c.gx * c.gy; }
  const CB = share(Float32Array, go * 6), probe = { x: -41, z: -22.4, w: 248, h: 186, s: 0.25 }, PR = share(Float32Array, probe.w * probe.h * 7);
  const opt = fast ? { ns: 3, gt: 32, gv: 16, probe } : { ns: 10, gt: 128, gv: 56, probe };
  const shared = { head: H, NF, NI, T, TV, TA, TR, VP, VN, VR, VK, VL, LF, D, B, A, CB, VD, VB, VB2, VA, VS, PR, NEXT, opt };
  const n = Math.max(2, Math.min(7, os.cpus().length - 2)), pool = Array.from({ length: n }, () => new Worker(fileURLToPath(import.meta.url), { workerData: shared }));
  for (const w of pool) w.on('error', e => { console.error(e); process.exit(1); });
  const run = async (job, list) => { NEXT[0] = 0; list = list.map(x => [x, Math.random()]).sort((a, b) => a[1] - b[1]).map(x => x[0]); await Promise.all(pool.map(w => new Promise(ok => { w.once('message', ok); w.postMessage({ job, list }); }))); };
  const rows = (step, h, more = []) => H.charts.flatMap((c, i) => { const l = []; for (let y = 0; y < h(c); y += step) l.push([i, y, Math.min(h(c), y + step), ...more]); return l; });
  const verts = (...more) => { const l = []; for (let i = 0; i < nv; i += 800) l.push([i, Math.min(nv, i + 800), ...more]); return l; };

  await run('texel', rows(6, c => c.ny)); say('直射光：牆和地板');
  await run('vert', verts()); say('直射光：家具');
  // 磨平雜點（只在同一塊牆面裡），牆壁底下看不到的地方用旁邊的亮度補滿
  for (const c of H.charts) {
    const w = c.nx, h = c.ny, tmp = new Float32Array(w * h);
    for (let q = 0; q < CH; q++) {
      const get = (x, y) => (c.y + y) * H.W + c.x + x;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, m = 0;
        if (A[get(x, y)] < 0) { tmp[y * w + x] = 0; continue; }
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = get(X, Y); if (A[k] < 0) continue; const f = (i ? 1 : 2) * (j ? 1 : 2); s += D[k * CH + q] * f; m += f; }
        tmp[y * w + x] = s / m;
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) D[get(x, y) * CH + q] = tmp[y * w + x];
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (c.y + y) * H.W + c.x + x; D[k * CH + 4] += B[k * CH + 4]; B[k * CH + 4] = 0; }
  }
  const AO = new Float32Array(N);
  const upsample = () => {
    for (const c of H.charts) {
      const G = new Float32Array(c.gx * c.gy * 6), ok = (x, y) => x >= 0 && y >= 0 && x < c.gx && y < c.gy && CB[(c.go + y * c.gx + x) * 6 + 5] >= 0;
      for (let y = 0; y < c.gy; y++) for (let x = 0; x < c.gx; x++) {
        const me = ok(x, y);
        for (let r = me ? 1 : 1, done = false; !done && r < 9; r++) {   // 牆裡的點往外找最近的有效點
          let m = 0; const s = [0, 0, 0, 0, 0, 0];
          for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (ok(x + i, y + j)) { const f = me ? (i ? 1 : 2) * (j ? 1 : 2) : 1 / (i * i + j * j); m += f; for (let q = 0; q < 6; q++) s[q] += CB[(c.go + (y + j) * c.gx + x + i) * 6 + q] * f; }
          if (m) { for (let q = 0; q < 6; q++) G[(y * c.gx + x) * 6 + q] = s[q] / m; done = true; }
        }
      }
      for (let y = 0; y < c.ny; y++) for (let x = 0; x < c.nx; x++) {
        const fx = Math.min(c.gx - 1, x / c.st), fy = Math.min(c.gy - 1, y / c.st), X = Math.min(c.gx - 2, fx | 0), Y = Math.min(c.gy - 2, fy | 0), a = Math.max(0, fx - Math.max(0, X)), b = Math.max(0, fy - Math.max(0, Y)), k = (c.y + y) * H.W + c.x + x, X0 = Math.max(0, X), Y0 = Math.max(0, Y), X1 = Math.min(c.gx - 1, X0 + 1), Y1 = Math.min(c.gy - 1, Y0 + 1);
        for (let q = 0; q < 6; q++) { const v = (G[(Y0 * c.gx + X0) * 6 + q] * (1 - a) + G[(Y0 * c.gx + X1) * 6 + q] * a) * (1 - b) + (G[(Y1 * c.gx + X0) * 6 + q] * (1 - a) + G[(Y1 * c.gx + X1) * 6 + q] * a) * b; if (q < 5) B[k * CH + q] = v; else AO[k] = v; }
      }
    }
  };
  await run('gatherT', rows(3, c => c.gy, [false])); await run('gatherV', verts(false)); upsample(); say('第一次反彈');
  await run('gatherT', rows(3, c => c.gy, [true])); await run('gatherV', verts(true)); upsample(); VB.set(VB2); say('第二次反彈');
  // 四個角都埋在別的零件裡的面（門檻、門框內側…）：從角落往面的中間找第一個露出來的位置，用那裡的光
  {
    const P0 = Float32Array.from(VP), C = new Float32Array(nv * 3), m = new Uint16Array(nv), nf = full.length / 3, dark = v => VK[v] === 0 && !LF[v] && VA[v] < 0.035;
    for (let t = 0; t < nf; t++) { const f = [full[t * 3], full[t * 3 + 1], full[t * 3 + 2]]; if (!f.every(dark)) continue; for (const v of f) { m[v]++; for (let k = 0; k < 3; k++) C[v * 3 + k] += (P0[f[0] * 3 + k] + P0[f[1] * 3 + k] + P0[f[2] * 3 + k]) / 3; } }
    let left = []; for (let v = 0; v < nv; v++) if (m[v]) left.push(v);
    const all = left.length, old = new Map(left.map(v => [v, [VA[v], VD.slice(v * CH, v * CH + CH)]]));
    for (const f of [0.12, 0.25, 0.45, 0.7, 1]) {
      if (!left.length) break;
      VS.fill(1); const blocks = new Set();
      for (const v of left) { VS[v] = 0; blocks.add(Math.floor(v / 200)); for (let k = 0; k < 3; k++) VP[v * 3 + k] = P0[v * 3 + k] + (C[v * 3 + k] / m[v] - P0[v * 3 + k]) * f; }
      const list = [...blocks].map(b => [b * 200, Math.min(nv, b * 200 + 200), true]);
      await run('vert', list); await run('gatherV', list);
      left = left.filter(v => { if (VA[v] < 0.12) return true; VB.set(VB2.subarray(v * CH, v * CH + CH), v * CH); return false; });
    }
    for (const v of left) { const [a, d] = old.get(v); VA[v] = a; VD.set(d, v * CH); }   // 真的藏在裡面的面照舊
    VP.set(P0); VS.fill(0);
    say(`四角都被埋住的面：${all} 個頂點，救回 ${all - left.length} 個`);
  }
  // 卡在別的零件裡面的頂點什麼光都收不到，會變成黑點：改用同一片三角形上其他頂點的光
  {
    const bad = new Uint8Array(nv); let count = 0;
    for (let i = 0; i < nv; i++) if (VK[i] === 0 && VA[i] < 0.035) { bad[i] = 1; count++; }
    const nf = full.length / 3;
    for (let pass = 0; pass < 4; pass++) {
      const acc = new Map();
      for (let t = 0; t < nf; t++) { const a = full[t * 3], b = full[t * 3 + 1], c = full[t * 3 + 2]; if (!(bad[a] || bad[b] || bad[c]) || (bad[a] && bad[b] && bad[c])) continue; for (const v of [a, b, c]) if (bad[v]) { const s = acc.get(v) || acc.set(v, new Float64Array(CH + 2)).get(v); for (const w of [a, b, c]) if (!bad[w]) { for (let q = 0; q < CH; q++) s[q] += VD[w * CH + q] + VB[w * CH + q]; s[CH] += VA[w]; s[CH + 1]++; } } }
      for (const [v, s] of acc) { for (let q = 0; q < CH; q++) { VD[v * CH + q] = s[q] / s[CH + 1]; VB[v * CH + q] = 0; } VA[v] = s[CH] / s[CH + 1]; bad[v] = 0; }
      if (!acc.size) break;
    }
    for (let i = 0; i < nv; i++) if (LF[i]) { VA[i] = Math.max(VA[i], 0.5); if (VR[i] === H.out) VB[i * CH + 4] += 0.18; }
    say(`補好 ${count} 個被夾住的頂點`);
  }
  await run('probe', Array.from({ length: probe.h }, (_, j) => [j])); say('會動的東西用的亮度圖');
  for (const w of pool) w.terminate();

  // ---------- 調整每一組的總亮度，讓每間房的地板平均亮度差不多 ----------
  const gain = Array.from({ length: 13 }, () => [1, 1, 1, 1, 1]), report = [];
  const groups = [...H.rooms.map((r, i) => ({ rooms: [i], ch: 0, name: r.id })).filter(g => !H.open.includes(g.rooms[0])), ...['living', 'entry', 'kitchen', 'hall'].map((id, ch) => ({ rooms: [H.rooms.findIndex(r => r.id === id)], ch, name: id, open: true }))];
  const floorMean = (rooms, ch) => { let s = 0, m = 0; for (const c of H.charts) if (c.kind === 'floor' && rooms.includes(c.room)) for (let y = 0; y < c.ny; y += 2) for (let x = 0; x < c.nx; x += 2) { const k = (c.y + y) * H.W + c.x + x; if (A[k] < 0) continue; s += D[k * CH + ch] + B[k * CH + ch]; m++; } return s / m; };
  for (const g of groups) {
    const e = floorMean(g.rooms, g.ch), d = floorMean(g.rooms, 4), kl = Math.min(1.8, Math.max(0.6, 0.86 / e)), kd = Math.min(1.8, Math.max(0.6, 0.42 / d));
    report.push(`${g.name} 燈 ${e.toFixed(2)}x${kl.toFixed(2)} 天光 ${d.toFixed(2)}x${kd.toFixed(2)}`);
    for (const r of g.open ? H.open : g.rooms) gain[r][g.ch] = kl;
    if (!g.open) gain[g.rooms[0]][4] = kd;
  }
  { const all = floorMean(H.open, 4), k = Math.min(1.8, Math.max(0.6, 0.42 / all)); for (const r of H.open) gain[r][4] = k; report.push(`大空間天光 ${all.toFixed(2)}x${k.toFixed(2)}`); }
  say(report.join('；'));
  // ---------- 存檔 ----------
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bake-')), byte = (e, r) => Math.max(0, Math.min(255, Math.round(Math.sqrt(Math.max(0, e) / r) * 255))), amb = a => Math.max(0, Math.min(255, Math.round(Math.pow(Math.min(1, a * 1.12), 1.1) * 255)));
  const La = new Uint8Array(N * 3), Lb = new Uint8Array(N * 3);
  for (const c of H.charts) {
    const w = c.nx, h = c.ny, get = (x, y) => (c.y + y) * H.W + c.x + x, G = gain[c.room], fill = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = get(x, y);
      if (A[k] < 0) { fill.push([x, y]); continue; }
      const E = q => (D[k * CH + q] + B[k * CH + q]) * G[q];
      La[k * 3] = byte(E(0), RANGE.lamp); La[k * 3 + 1] = byte(E(1), RANGE.lamp); La[k * 3 + 2] = byte(E(2), RANGE.lamp);
      Lb[k * 3] = byte(E(4), RANGE.day); Lb[k * 3 + 1] = amb(AO[k]); Lb[k * 3 + 2] = byte(E(3), RANGE.lamp);
    }
    for (const [x, y] of fill) search: for (let r = 1; r < 12; r++) {
      let m = 0; const s = [0, 0, 0, 0, 0, 0];
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = get(X, Y); if (A[k] < 0) continue; m++; for (let q = 0; q < 3; q++) { s[q] += La[k * 3 + q]; s[q + 3] += Lb[k * 3 + q]; } }
      if (m) { const k = get(x, y); for (let q = 0; q < 3; q++) { La[k * 3 + q] = s[q] / m; Lb[k * 3 + q] = s[q + 3] / m; } break search; }
    }
    // 四邊往外多畫兩格，貼圖放大時不會滲進隔壁
    for (let r = 0; r < 2; r++) for (const [xs, ys] of [[-1 - r, null], [w + r, null], [null, -1 - r], [null, h + r]]) for (let i = -2; i < (xs === null ? w : h) + 2; i++) {
      const x = xs ?? i, y = ys ?? i, k = get(x, y), q = get(Math.min(w - 1, Math.max(0, x)), Math.min(h - 1, Math.max(0, y)));
      if (k < 0 || k >= N) continue;
      for (let j = 0; j < 3; j++) { La[k * 3 + j] = La[q * 3 + j]; Lb[k * 3 + j] = Lb[q * 3 + j]; }
    }
  }
  // 頂點光：低位元對畫面沒有差別，去掉之後檔案小很多
  const q4 = v => Math.min(255, Math.round(v / 4) * 4), px = [];
  let sv = 0;
  const st = H.parts.filter(p => p.kind === 'v');
  st.forEach((p, i) => { for (let j = p.v0; j < p.v0 + p.n; j++) { const G = gain[VR[j]], E = q => (VD[j * CH + q] + VB[j * CH + q]) * G[q]; px.push(q4(byte(E(0), RANGE.lamp)), q4(byte(E(4), RANGE.day)), q4(amb(VA[j]))); if (H.more[i]) px.push(q4(byte(E(1), RANGE.lamp)), q4(byte(E(2), RANGE.lamp)), q4(byte(E(3), RANGE.lamp))); } sv += p.n; });
  const VW = 1024, VH = Math.ceil((px.length / 3 + 2) / VW), Vt = new Uint8Array(VW * VH * 3), [c0, c1] = H.check;
  Vt.set([c0 >> 16 & 255, c0 >> 8 & 255, c0 & 255, c1 >> 16 & 255, c1 >> 8 & 255, c1 & 255]); Vt.set(px, 6);
  // 會動的東西：牆裡的格子用旁邊補，屋內優先
  const PW = probe.w, PH = probe.h, Pt = new Uint8Array(PW * PH * 2 * 3);
  for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
    let k = (j * PW + i) * 7, s = Array.from(PR.subarray(k, k + 6)), room = PR[k + 6];
    if (room === 255) {
      let best = 1e9, m = 0; s = [0, 0, 0, 0, 0, 0];
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const X = i + x, Y = j + y; if (X < 0 || Y < 0 || X >= PW || Y >= PH) continue; const n = (Y * PW + X) * 7, r = PR[n + 6]; if (r === 255) continue; const d = x * x + y * y + (r === H.out ? 20 : 0); if (d < best) { best = d; m = 0; s.fill(0); room = r; } if (d === best) { m++; for (let q = 0; q < 6; q++) s[q] += PR[n + q]; } }
      if (m) s = s.map(v => v / m); else room = H.out;
    }
    const G = gain[room] || gain[12], e = q => s[q] * G[q], o = (j * PW + i) * 3, o2 = (PH * PW + j * PW + i) * 3;
    Pt[o] = byte(e(0), RANGE.lamp); Pt[o + 1] = byte(e(1), RANGE.lamp); Pt[o + 2] = byte(e(2), RANGE.lamp); Pt[o2] = byte(e(3), RANGE.lamp); Pt[o2 + 1] = byte(e(4), RANGE.day); Pt[o2 + 2] = amb(s[5]);
  }
  for (const [f, d] of [['a.raw', La], ['b.raw', Lb], ['v.raw', Vt], ['p.raw', Pt]]) fs.writeFileSync(path.join(tmp, f), d);
  fs.writeFileSync(path.join(tmp, 'meta.json'), JSON.stringify({ W: H.W, H: H.H, VW, VH, PW, PH, q: fast ? 80 : 88 }));
  console.log(execFileSync('python3', [path.join(here, 'pack.py'), tmp, path.join(root, 'assets')]).toString().trim());
  fs.rmSync(tmp, { recursive: true, force: true });
  say(`完成（${sv} 個家具頂點）`);
  process.exit(0);
}

// 開一個無視窗的 Chrome 載入遊戲，請它把形狀送回來
async function readScene(root) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.css': 'text/css' };
  let got; const wait = new Promise(ok => { got = ok; });
  const server = http.createServer((q, r) => {
    if (q.method === 'POST') { const b = []; q.on('data', d => b.push(d)); q.on('end', () => { r.end('ok'); got(Buffer.concat(b)); }); return; }
    const p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
    if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(p).pipe(r);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${server.address().port}`, dbg = 20000 + Math.floor(Math.random() * 20000), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'bake-chrome-'));
  const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${dbg}`, `--user-data-dir=${prof}`, '--no-first-run', '--mute-audio', '--enable-gpu', '--use-angle=metal', 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 80 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find(t => t.type === 'page'); } catch { /* 還沒開好 */ } if (!target) await new Promise(ok => setTimeout(ok, 150)); }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(ok => { ws.onopen = ok; });
  let id = 0; const calls = new Map(); ws.onmessage = m => { const d = JSON.parse(m.data); calls.get(d.id)?.(d); calls.delete(d.id); };
  const send = (method, params) => new Promise(ok => { const n = ++id; calls.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Page.enable', {}); await send('Page.navigate', { url: url + '/3d.html' });
  await new Promise(ok => setTimeout(ok, 1500));
  const r = await send('Runtime.evaluate', { expression: `import('/tools/bake/scene.js').then(m => m.send('/scene'))`, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) { console.error(r.result.exceptionDetails.exception?.description); process.exit(1); }
  const data = await wait;
  chrome.kill(); server.close(); server.closeAllConnections?.();
  setTimeout(() => fs.rmSync(prof, { recursive: true, force: true }), 400);
  return data;
}
