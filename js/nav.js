// 尋路：把所有碰撞盒烘成格網，用 A* 找路。
// 房屋格局改動後只要重新 buildGrid，人就會自動走門、繞家具。
// 訪客和玩家帶路用不同格網。活人永遠繞過牆和家具。
const CELL = 0.4;
const X0 = -43.4, Z0 = -22.4, X1 = 22.6, Z1 = 25.2;
const W = Math.round((X1 - X0) / CELL), H = Math.round((Z1 - Z0) / CELL);
const N = W * H;
const normalGrid = new Uint8Array(N), guideGrid = new Uint8Array(N), wallGrid = new Uint8Array(N);
const crawlGrid = new Uint8Array(N);
const g = new Float32Array(N), f = new Float32Array(N);
const came = new Int32Array(N), mark = new Uint32Array(N);
let stamp = 0;
let walls = [];
const AGENT_R = 0.3;

// 浴室門寬 1.1，中心 x=9。原格點落在 8.8 和 9.2，半徑 0.36 的角色兩邊都過不去。
// 玩家用的格網橫移半格，讓落腳點通過門中央。訪客沿用原本的座標。
const originX = grid => grid === normalGrid ? X0 : X0 + CELL / 2;
const cx = (x, grid) => Math.floor((x - originX(grid)) / CELL);
const cz = z => Math.floor((z - Z0) / CELL);
const wx = (i, grid) => originX(grid) + (i + 0.5) * CELL;
const wz = j => Z0 + (j + 0.5) * CELL;
const inb = (i, j) => i >= 0 && j >= 0 && i < W && j < H;

export function buildGrid(boxes, wallBoxes) {
  walls = wallBoxes;
  normalGrid.fill(0);
  markBoxes(normalGrid, boxes, AGENT_R);
  // 訪客半徑 0.30，地基主正常走路時半徑 0.36。窄門的格點也必須容得下他。
  guideGrid.fill(0);
  markBoxes(guideGrid, boxes, AGENT_R);
  markBoxes(guideGrid, wallBoxes, 0.36);
  wallGrid.fill(0);
  markBoxes(wallGrid, wallBoxes, 0.36);
  // 爬回矮桌時和 player.js 一樣只避牆。若沿用訪客格網，床邊每次重算都可能先退回上一格。
  crawlGrid.fill(0);
  markBoxes(crawlGrid, wallBoxes, 0.24);
}
function markBoxes(blocked, boxes, radius) {
  for (const b of boxes) {
    const i0 = Math.max(0, cx(b.minX - radius, blocked)), i1 = Math.min(W - 1, cx(b.maxX + radius, blocked));
    const j0 = Math.max(0, cz(b.minZ - radius)), j1 = Math.min(H - 1, cz(b.maxZ + radius));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const x = wx(i, blocked), z = wz(j);
        if (x > b.minX - radius && x < b.maxX + radius && z > b.minZ - radius && z < b.maxZ + radius) {
          blocked[j * W + i] = 1;
        }
      }
    }
  }
}

export function isBlocked(x, z, blocked = normalGrid) {
  const i = cx(x, blocked), j = cz(z);
  return !inb(i, j) || blocked[j * W + i] === 1;
}

// 兩點之間有沒有隔著牆
function wallBetween(ax, az, bx, bz, pad = 0) {
  const dx = bx - ax, dz = bz - az;
  return walls.some(b => {
    let t0 = 0, t1 = 1;
    for (const [p, d, lo, hi] of [[ax, dx, b.minX - pad, b.maxX + pad], [az, dz, b.minZ - pad, b.maxZ + pad]]) {
      if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
      const a = (lo - p) / d, c = (hi - p) / d;
      t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
      if (t0 > t1) return false;
    }
    return true;
  });
}

// (x,z) 站不下人時，找最近的空格；優先找牆的同一側，免得路線從牆的另一邊開始
function nearestFree(x, z, blocked) {
  const i = cx(x, blocked), j = cz(z);
  if (inb(i, j) && !blocked[j * W + i]) return [i, j];
  let any = null;
  for (let r = 1; r < 14; r++) {
    let best = null, bd = Infinity;
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const a = i + di, b = j + dj;
        if (!inb(a, b) || blocked[b * W + a]) continue;
        any = any || [a, b];
        const d = Math.hypot(wx(a, blocked) - x, wz(b) - z);
        if (d < bd && !wallBetween(x, z, wx(a, blocked), wz(b))) { bd = d; best = [a, b]; }
      }
    }
    if (best) return best;
  }
  return any;
}

// 兩點之間是否可以直線行走（沿線取樣）
function walkable(ax, az, bx, bz, pad, blocked) {
  // 地基主比訪客略寬。拉直帶路的線段之前，確認整段都能過門框。
  if (pad && wallBetween(ax, az, bx, bz, pad)) return false;
  const d = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(1, Math.ceil(d / 0.18));
  for (let s = 0; s <= steps; s++) {
    const k = s / steps;
    if (isBlocked(ax + (bx - ax) * k, az + (bz - az) * k, blocked)) return false;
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

// 回傳 [{x,z}, ...]（不含起點）。到不了目的地時，走到離它最近的地方為止。
export function findPath(ax, az, bx, bz, pad = 0) {
  if (pad === 0.24) return route(ax, az, bx, bz, pad, crawlGrid);
  return route(ax, az, bx, bz, pad, pad > AGENT_R ? guideGrid : normalGrid);
}

function route(ax, az, bx, bz, pad, blocked) {
  const s = nearestFree(ax, az, blocked), e = nearestFree(bx, bz, blocked);
  if (!s || !e) return [];
  const start = s[1] * W + s[0], goal = e[1] * W + e[0];
  const est = (i, j) => { const hx = Math.abs(i - e[0]), hz = Math.abs(j - e[1]); return Math.max(hx, hz) + 0.414 * Math.min(hx, hz); };
  let best = start, bh = est(s[0], s[1]);
  stamp++;
  heap.length = 0;
  g[start] = 0; f[start] = 0; came[start] = -1; mark[start] = stamp;
  push(start);
  while (heap.length) {
    const cur = pop();
    if (cur === goal) { best = goal; break; }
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
      const h = est(ni, nj);
      if (h < bh) { bh = h; best = n; }
      f[n] = ng + h;
      push(n);
    }
  }
  // 有些家具會把浴室的走道切斷。地基主可以穿過家具，退一步只避開牆和院子的圍欄。
  if (blocked === guideGrid && (best !== goal || Math.hypot(wx(e[0], blocked) - bx, wz(e[1]) - bz) > 1)) {
    return route(ax, az, bx, bz, pad, wallGrid);
  }
  const raw = [];
  for (let n = best; n !== -1; n = came[n]) raw.push({ x: wx(n % W, blocked), z: wz((n / W) | 0) });
  raw.reverse();
  // 目的地若可站立就用精確座標
  if (best === goal && !isBlocked(bx, bz, blocked) && (!pad || !wallBetween(bx, bz, bx, bz, pad))) raw[raw.length - 1] = { x: bx, z: bz };
  // 拉直路徑：能直走就略過中間點
  const out = [];
  let px = ax, pz = az, i = 0;
  if (isBlocked(ax, az, blocked)) { out.push(raw[0]); px = raw[0].x; pz = raw[0].z; i = 1; }
  while (i < raw.length) {
    let j = raw.length - 1;
    while (j > i && !walkable(px, pz, raw[j].x, raw[j].z, pad, blocked)) j--;
    out.push(raw[j]);
    px = raw[j].x; pz = raw[j].z;
    i = j + 1;
  }
  return out;
}
