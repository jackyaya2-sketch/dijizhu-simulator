// 舞台：把模型擺進場景，管理看不看得到、擋到鏡頭時淡出，並載入事先算好的光線。
//   place 放在地上的家具（同一區合成一個網格，高的另外一個）；hang 掛在牆上的東西（跟著那面牆一起淡出）
//   所有網格的建立順序固定，光線檔（assets/light-*）就是照這個順序存的；改了家具或格局要重新執行 tools/bake
import { THREE } from './core.js';
import { Kit } from './kit.js';
import { LM, LKit, packCharts } from './build.js';
import { G, material, fadeCopy, setAlpha } from './shade.js';

const HP = Math.PI / 2;
export const OUT = 12;                       // 「戶外」的房間編號
export const statics = [];                   // 要讀光線檔的網格，照順序
export const taken = [];                     // 靜態東西佔住的空間（貼符紙時避開）
let scene, roomIdx = () => OUT, roomClass = () => 'out';
const zones = new Map(), talls = [], segs = [], fades = [], blocks = [];
export const baseUrl = new URL('../assets/', import.meta.url).href, ver = new URL(import.meta.url).search;   // ver：網頁給程式的版本號（?v=…），圖檔跟著用，更新後不會讀到手機裡的舊檔

// ---------- 材質 ----------
const loader = new THREE.TextureLoader();
export const pending = [];                   // 圖檔載入中的承諾，拍照和測試時用
const dot = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
// 先用平均色頂著，圖載好了再換上去，畫面不會閃黑
export function texMat(mode, file, avg, o = {}) {
  const m = material(mode, { map: dot(...avg), ...o });
  pending.push(new Promise(ok => loader.load(baseUrl + file + ver, t => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    m.uniforms.map.value = t; m.userData.o.map = t; ok();
  }, undefined, ok)));
  return m;
}
export const floorMats = {
  wood: texMat('map', 'oak.jpg', [216, 178, 128]), tile: texMat('map', 'tiles.jpg', [242, 237, 226], { tint: 0xe9e4da }), tatami: texMat('map', 'tatami.jpg', [190, 178, 118]),
  grass: texMat('map', 'grass.jpg', [104, 142, 66]),
};
export const plaster = texMat('map', 'plaster.jpg', [250, 249, 246], { tint: 0xffffff });
plaster.uniforms.uTint.value.setRGB(1.1, 1.09, 1.06);   // 白牆照不到直射的燈，提亮一點才像白牆
export const ceilMat = texMat('map', 'plaster.jpg', [240, 238, 232], { tint: 0xffffff });
ceilMat.uniforms.uTint.value.setRGB(1.24, 1.23, 1.2);   // 天花板只吃得到反彈的光，稍微提亮才不會灰灰的
floorMats.bath = floorMats.stone = plaster;
// 畫、招牌、月曆、地毯都在同一張圖上（art.js 畫好交給這裡）
export const artMap = { value: dot(236, 226, 205) };
const withArt = m => { m.uniforms.map = artMap; return m; };
export const still = withArt(material('bake', { map: true })), rugMat = withArt(material('map', { map: true })), liveArt = withArt(material('live', { map: true }));

export function initStage(o) { scene = o.scene; roomIdx = o.roomIdx; roomClass = o.roomClass; }
const group = {};                            // 區域（客廳那一大片算同一個 open）→ 一起顯示或隱藏
export const zoneGroup = cls => group[cls] || (scene.add(group[cls] = new THREE.Group()), group[cls]);

// ---------- 擺放 ----------
// 每一件擺設在合併後的大網格裡佔哪一段（lift.js 靠這個把單獨一件拿起來）
export const pieces = [];
export function piece(k, label, box, more, add) {
  const v0 = k.p.length / 3, i0 = k.i.length;
  add();
  pieces.push({ k, label, box, v0, i0, v1: k.p.length / 3, i1: k.i.length, ...more });
}
const boxOf = (kit, x, y, z, ry) => {
  const c = Math.cos(ry), n = Math.sin(ry), b = new THREE.Box3();
  b.min.set(1e9, 1e9, 1e9); b.max.set(-1e9, -1e9, -1e9);
  for (let i = 0; i < kit.p.length; i += 3) {
    const X = kit.p[i] * c + kit.p[i + 2] * n + x, Y = kit.p[i + 1] + y, Z = kit.p[i + 2] * c - kit.p[i] * n + z;
    if (X < b.min.x) b.min.x = X; if (X > b.max.x) b.max.x = X;
    if (Y < b.min.y) b.min.y = Y; if (Y > b.max.y) b.max.y = Y;
    if (Z < b.min.z) b.min.z = Z; if (Z > b.max.z) b.max.z = Z;
  }
  return b;
};
const fillRoom = (k, r) => { (k.rm ||= []); while (k.rm.length < k.p.length / 3) k.rm.push(r); };
const zone = key => zones.get(key) || (zones.set(key, new Kit()), zones.get(key));
// 放一件家具：(x, z) 是模型原點、ry 是朝向。tall＝自己一個網格（會擋鏡頭的高家具預設如此）
// free＝不佔牆面（天花板的樑），符紙可以貼在它旁邊；fade＝戶外的東西也要能淡出（圍牆、院門、樹）
export function place(kit, x, z, ry = 0, { y = 0, tall, zoneKey, room, free = false, fade = false } = {}) {
  const b = boxOf(kit, x, y, z, ry), r = room ?? roomIdx(x, z), key = zoneKey || (r === OUT ? 'out' : 'r' + r);
  if (!free) taken.push(b);
  if (fade || (tall ?? (r !== OUT && b.max.y > 1.35 && b.min.y < 2.3))) {
    const k = new Kit();
    piece(k, kit.tag, b, {}, () => k.put(kit, x, y, z, ry));
    fillRoom(k, r);
    talls.push({ k, box: b, cls: roomClass(r), fade });
  } else { const k = zone(key); piece(k, kit.tag, b, {}, () => k.put(kit, x, y, z, ry)); fillRoom(k, r); k.cls = roomClass(r); }
  return b;
}
// 掛在牆上：(x, y, z) 是牆面上的位置，ry 是朝哪一邊
export function hang(kit, x, y, z, ry = 0) {
  const nx = Math.sin(ry), nz = Math.cos(ry), px = x - nx * 0.12, pz = z - nz * 0.12;
  const s = segs.find(q => px > q.box.min.x - 0.02 && px < q.box.max.x + 0.02 && pz > q.box.min.z - 0.02 && pz < q.box.max.z + 0.02 && y > q.box.min.y && y < q.box.max.y + 0.1);
  if (!s) return place(kit, x, z, ry, { y, tall: false });
  const b = boxOf(kit, x, y, z, ry);
  taken.push(b);
  piece(s.decor, kit.tag, b, { wall: true }, () => s.decor.put(kit, x, y, z, ry));
  fillRoom(s.decor, roomIdx(x + nx * 0.2, z + nz * 0.2));
  return s;
}
// 一段牆（外加掛在上面的東西、窗玻璃）
export function addWall(k, box, sides) { const s = { k, box, sides, decor: new Kit(), extra: [] }; segs.push(s); return s; }
export const flats = [];                     // 地板、天花板、地毯：{ k, mat, cls }
export const addFlat = (k, mat, cls, kind = 'floor') => { flats.push({ k, mat, cls, kind }); return k; };   // kind：floor、ceil、rug（烘焙時用）

// ---------- 建成網格 ----------
function bakedMesh(k) {
  const g = k.geometry(), n = g.attributes.position.count, a = new Uint8Array(n * 4), b = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 4] = 128; b[i * 4] = 80; b[i * 4 + 1] = 190; b[i * 4 + 3] = k.rm[i]; }
  g.setAttribute('aL0', new THREE.BufferAttribute(a, 4, true)); g.setAttribute('aL1', new THREE.BufferAttribute(b, 4, true));
  const m = new THREE.Mesh(g, still);
  m.matrixAutoUpdate = false;
  k.mesh = m;
  statics.push({ mesh: m, rooms: k.rm });
  // 已轉成獨立的 typed arrays。拿起家具靠 mesh 與 pieces 的範圍，光照保留 rm。
  for (const key of ['p','n','c','m','u','i']) k[key] = [];
  return m;
}
export function buildStage() {
  for (const f of flats) { const m = new THREE.Mesh(f.k.geometry(), f.mat); m.matrixAutoUpdate = false; m.userData.flat = f.kind; zoneGroup(f.cls).add(m); f.mesh = f.k.mesh = m; }
  for (const s of segs) {
    const g = new THREE.Group(), w = new THREE.Mesh(s.k.geometry(), plaster);
    w.matrixAutoUpdate = false; w.userData.flat = 'wall';
    g.add(w);
    if (s.decor.p.length) g.add(bakedMesh(s.decor));
    for (const e of s.extra) g.add(e);
    scene.add(g);
    blocks.push({ g, sides: s.sides });
    addFade(g, s.box);
    s.g = g; s.wall = w;
  }
  for (const k of zones.values()) zoneGroup(k.cls).add(bakedMesh(k));
  for (const t of talls) { const m = bakedMesh(t.k); zoneGroup(t.cls).add(m); if (t.cls !== 'out' || t.fade) addFade(m, t.box); }
  packCharts();
}

// ---------- 擋到鏡頭就淡出 ----------
// box：世界座標的範圍；會動的（門）給 node，範圍用它自己的座標
export function addFade(obj, box, node = null) { fades.push({ obj, box, node, k: 1, hit: false, parts: null }); }
const A = new THREE.Vector3(), B = new THREE.Vector3(), inv = new THREE.Matrix4();
function crosses(a, b, box) {
  let t0 = 0, t1 = 1;
  for (const k of ['x', 'y', 'z']) {
    const d = b[k] - a[k];
    if (Math.abs(d) < 1e-6) { if (a[k] < box.min[k] || a[k] > box.max[k]) return false; continue; }
    let p = (box.min[k] - a[k]) / d, q = (box.max[k] - a[k]) / d;
    if (p > q) [p, q] = [q, p];
    if (p > t0) t0 = p; if (q < t1) t1 = q;
    if (t0 > t1) return false;
  }
  return true;
}
const FADED = 0.1;
export function fadeOccluders(from, targets, dt) {
  for (const o of fades) {
    o.hit = false;
    if (o.node) { inv.copy(o.node.matrixWorld).invert(); A.copy(from).applyMatrix4(inv); } else A.copy(from);
    for (const p of targets) {
      B.copy(p);
      if (o.node) B.applyMatrix4(inv);
      if (crosses(A, B, o.box)) { o.hit = true; break; }
    }
    if (!o.hit && o.k >= 1) continue;
    if (!o.parts) {   // 第一次淡出時才複製材質，不影響共用同材質的其他東西
      o.parts = [];
      o.obj.traverse(m => { if (m.isMesh && m.visible) o.parts.push({ m, orig: m.material, ghost: fadeCopy(m.material), base: m.material.uniforms?.uAlpha?.value ?? m.material.opacity ?? 1 }); });
    }
    o.k = Math.min(1, Math.max(FADED, o.k + (o.hit ? -8 : 5) * dt));
    for (const q of o.parts) { q.m.material = o.k >= 1 ? q.orig : q.ghost; setAlpha(q.ghost, q.base * o.k); }
  }
  showRooms(from, targets[0]);
}
// ---------- 關著門的房間不用畫 ----------
let doorList = [];
export const linkDoors = list => { doorList = list; };
export const seen = new Set();
export function showRooms(cam, eye) {
  seen.clear();
  for (let i = 0; i <= 6; i++) seen.add(roomClass(roomIdx(cam.x + (eye.x - cam.x) * i / 6, cam.z + (eye.z - cam.z) * i / 6)));
  for (let pass = 0; pass < 2; pass++) for (const d of doorList) if (d.open > 0.002 && (seen.has(d.cls[0]) || seen.has(d.cls[1]))) { seen.add(d.cls[0]); seen.add(d.cls[1]); }
  for (const c in group) group[c].visible = seen.has(c);
  for (const b of blocks) b.g.visible = seen.has(b.sides[0]) || seen.has(b.sides[1]);
}
export const showAll = () => { for (const c in group) group[c].visible = true; for (const b of blocks) b.g.visible = true; };

// ---------- 光線檔 ----------
// 頂點光（light-v.png）：前 2 個像素是檢查碼，接著每個頂點 1 個像素（主燈、天光、環境光），在大空間裡的多 1 個像素（玄關、廚房、走廊的燈）
export const OPEN_ROOMS = new Set();         // 沒有牆的大空間有哪幾個房間編號
export const hasMore = s => s.rooms.some(r => OPEN_ROOMS.has(r));
// 檢查碼：頂點數，加上抽樣座標的加權總和。各家瀏覽器的 sin、cos 尾數會差一點點，所以比對時留一點誤差
const SUM = 16777216;
export function checksum() {
  let h = 0, n = 0, k = 1;
  const add = v => { k = k * 16807 % 2147483647; h += v * k / 2147483647; };
  for (const s of statics) { const p = s.mesh.geometry.attributes.position.array; n += p.length / 3; for (let i = 0; i < p.length; i += 37) add(p[i]); }
  for (const c of LM.charts) { add(c.x); add(c.y); add(c.nx); add(c.ny); }
  return [n, ((Math.round(h * 100) % SUM) + SUM) % SUM];
}
const near = (a, b) => { const d = Math.abs(a - b); return Math.min(d, SUM - d) <= 3; };
const image = file => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = baseUrl + file + ver; });
// 直接解開 PNG 裡的數字，不經過畫布：無痕模式的瀏覽器會在畫布裡加雜訊，光線就不準了。太舊的瀏覽器才走畫布
async function readPng(file) {
  if (typeof DecompressionStream === 'undefined') { const i = await image(file); return { w: i.width, h: i.height, d: pixels(i) }; }
  const r = await fetch(baseUrl + file + ver); if (!r.ok) throw new Error(`${file} ${r.status}`);
  const f = new Uint8Array(await r.arrayBuffer()), dv = new DataView(f.buffer), parts = [];
  for (let at = 33; at < f.length; at += dv.getUint32(at) + 12) if (dv.getUint32(at + 4) === 0x49444154) parts.push(f.subarray(at + 8, at + 8 + dv.getUint32(at)));   // IDAT
  const w = dv.getUint32(16), h = dv.getUint32(20), ch = f[25] === 6 ? 4 : 3, row = w * ch, d = new Uint8Array(w * h * 4).fill(255);
  const q = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  for (let y = 0, o = 0; y < h; y++) {   // 每一列前面有一個數字，說明這列是和左邊、上面還是平均相減存的
    const t = q[y * (row + 1)], s = y * (row + 1) + 1, up = s - row - 1;
    for (let x = 0; x < row; x++) {
      const a = x < ch ? 0 : q[s + x - ch], b = y ? q[up + x] : 0;
      if (t === 1) q[s + x] += a; else if (t === 2) q[s + x] += b; else if (t === 3) q[s + x] += (a + b) >> 1;
      else if (t === 4) { const c = y && x >= ch ? q[up + x - ch] : 0, pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - c - c); q[s + x] += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
    }
    for (let x = 0; x < w; x++, o += 4) { const k = s + x * ch; d[o] = q[k]; d[o + 1] = q[k + 1]; d[o + 2] = q[k + 2]; }
  }
  return { w, h, d };
}
function pixels(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, img.width, img.height).data;
}
const plainTex = (img, linear = true) => { const t = new THREE.Texture(img); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true; return t; };
// 建屋時先下載，等靜態網格完成後再核對頂點並套用光照。
export function requestLight() {
  return Promise.all([readPng('light-v.png'), image('light-a.jpg'), image('light-b.jpg'), readPng('light-p.png')]);
}
export async function loadLight(files = requestLight()) {
  try {
    const [v, a, b, p] = await files;
    const d = v.d, want = checksum(), got = [d[0] * 65536 + d[1] * 256 + d[2], d[4] * 65536 + d[5] * 256 + d[6]];
    if (want[0] !== got[0] || !near(want[1], got[1])) { console.warn('光線檔和模型對不起來，請重新執行 tools/bake', want, got); return false; }
    let q = 8;
    for (const s of statics) {
      const g = s.mesh.geometry, L0 = g.attributes.aL0, L1 = g.attributes.aL1, more = hasMore(s), n = L0.count;
      for (let i = 0; i < n; i++) {
        L0.array[i * 4] = d[q]; L1.array[i * 4] = d[q + 1]; L1.array[i * 4 + 1] = d[q + 2]; q += 4;
        if (more) { L0.array[i * 4 + 1] = d[q]; L0.array[i * 4 + 2] = d[q + 1]; L0.array[i * 4 + 3] = d[q + 2]; q += 4; }
      }
      L0.needsUpdate = L1.needsUpdate = true;
    }
    G.uLmA.value = plainTex(a); G.uLmB.value = plainTex(b);
    // 會動的東西用的亮度圖：上半（主燈、玄關、廚房），下半（走廊、天光、環境光）
    const e = p.d, W = p.w, H = p.h / 2, A2 = new Uint8Array(W * H * 4), B2 = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) { const j = (i + W * H) * 4; A2[i * 4] = e[i * 4]; A2[i * 4 + 1] = e[i * 4 + 1]; A2[i * 4 + 2] = e[i * 4 + 2]; A2[i * 4 + 3] = e[j]; B2[i * 4] = e[j + 1]; B2[i * 4 + 1] = e[j + 2]; B2[i * 4 + 3] = 255; }
    for (const [u, arr] of [['uPrA', A2], ['uPrB', B2]]) { const t = new THREE.DataTexture(arr, W, H); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; G[u].value = t; }
    return true;
  } catch (err) { console.warn('光線檔載入失敗，先用平均亮度', err?.message || err); return false; }
}
