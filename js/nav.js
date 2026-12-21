// 尋路：把所有碰撞盒烘成格網，用 A* 找路。
// 房屋格局改動後只要重新 buildGrid，活人就會自動走門、繞家具。
const CELL = 0.4;
const X0 = -31, Z0 = -22.4, X1 = 21, Z1 = 17.6;
const W = Math.round((X1 - X0) / CELL), H = Math.round((Z1 - Z0) / CELL);
const N = W * H;
const blocked = new Uint8Array(N);
const g = new Float32Array(N), f = new Float32Array(N);
const came = new Int32Array(N), mark = new Uint32Array(N);
let stamp = 0;
const AGENT_R = 0.3;

const cx = x => Math.floor((x - X0) / CELL);
const cz = z => Math.floor((z - Z0) / CELL);
const wx = i => X0 + (i + 0.5) * CELL;
const wz = j => Z0 + (j + 0.5) * CELL;
const inb = (i, j) => i >= 0 && j >= 0 && i < W && j < H;

export function buildGrid(boxes) {
  blocked.fill(0);
  for (const b of boxes) {
    const i0 = Math.max(0, cx(b.minX - AGENT_R)), i1 = Math.min(W - 1, cx(b.maxX + AGENT_R));
    const j0 = Math.max(0, cz(b.minZ - AGENT_R)), j1 = Math.min(H - 1, cz(b.maxZ + AGENT_R));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const x = wx(i), z = wz(j);
        if (x > b.minX - AGENT_R && x < b.maxX + AGENT_R && z > b.minZ - AGENT_R && z < b.maxZ + AGENT_R) {
          blocked[j * W + i] = 1;
        }
      }
    }
  }
}

export function isBlocked(x, z) {
  const i = cx(x), j = cz(z);
  return !inb(i, j) || blocked[j * W + i] === 1;
}

function nearestFree(i, j) {
  if (inb(i, j) && !blocked[j * W + i]) return [i, j];
  for (let r = 1; r < 14; r++) {
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const a = i + di, b = j + dj;
        if (inb(a, b) && !blocked[b * W + a]) return [a, b];
      }
    }
  }
  return null;
}

// 兩點之間是否可以直線行走（沿線取樣）
function walkable(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(1, Math.ceil(d / 0.18));
  for (let s = 0; s <= steps; s++) {
    const k = s / steps;
    if (isBlocked(ax + (bx - ax) * k, az + (bz - az) * k)) return false;
  }
  return true;
}

// 最小堆（以 f 值排序）
const heap = [];
function push(n) {
  heap.push(n);
  let i = heap.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (f[heap[p]] <= f[heap[i]]) break;
    [heap[p], heap[i]] = [heap[i], heap[p]]; i = p;
  }
}
function pop() {
  const top = heap[0], last = heap.pop();
  if (heap.length) {
    heap[0] = last;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1, r = l + 1;
      let m = i;
      if (l < heap.length && f[heap[l]] < f[heap[m]]) m = l;
      if (r < heap.length && f[heap[r]] < f[heap[m]]) m = r;
      if (m === i) break;
      [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
    }
  }
  return top;
}

const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

// 回傳 [{x,z}, ...]（不含起點）。找不到路時退回直線。
export function findPath(ax, az, bx, bz) {
  const s = nearestFree(cx(ax), cz(az)), e = nearestFree(cx(bx), cz(bz));
  if (!s || !e) return [{ x: bx, z: bz }];
  const start = s[1] * W + s[0], goal = e[1] * W + e[0];
  if (start === goal) return [{ x: bx, z: bz }];
  stamp++;
  heap.length = 0;
  g[start] = 0; f[start] = 0; came[start] = -1; mark[start] = stamp;
  push(start);
  let found = false;
  while (heap.length) {
    const cur = pop();
    if (cur === goal) { found = true; break; }
    const ci = cur % W, cj = (cur / W) | 0;
    for (const [di, dj, cost] of DIRS) {
      const ni = ci + di, nj = cj + dj;
      if (!inb(ni, nj)) continue;
      const n = nj * W + ni;
      if (blocked[n]) continue;
      // 斜走時不可切過牆角
      if (di && dj && (blocked[cj * W + ni] || blocked[nj * W + ci])) continue;
      // g 存在 Float32Array 裡，要先轉成同樣精度再比，否則同一格會被重複放進佇列，找不到路時永遠跑不完
      const ng = Math.fround(g[cur] + cost);
      if (mark[n] === stamp && ng >= g[n]) continue;
      mark[n] = stamp; g[n] = ng; came[n] = cur;
      const hx = Math.abs(ni - e[0]), hz = Math.abs(nj - e[1]);
      f[n] = ng + Math.max(hx, hz) + 0.414 * Math.min(hx, hz);
      push(n);
    }
  }
  if (!found) return [{ x: bx, z: bz }];
  const raw = [];
  for (let n = goal; n !== -1; n = came[n]) raw.push({ x: wx(n % W), z: wz((n / W) | 0) });
  raw.reverse();
  // 目的地若可站立就用精確座標
  if (!isBlocked(bx, bz)) raw[raw.length - 1] = { x: bx, z: bz };
  // 拉直路徑：能直走就略過中間點
  const out = [];
  let px = ax, pz = az, i = 0;
  if (isBlocked(ax, az)) { out.push(raw[0]); px = raw[0].x; pz = raw[0].z; i = 1; }
  while (i < raw.length) {
    let j = raw.length - 1;
    while (j > i && !walkable(px, pz, raw[j].x, raw[j].z)) j--;
    out.push(raw[j]);
    px = raw[j].x; pz = raw[j].z;
    i = j + 1;
  }
  return out;
}
