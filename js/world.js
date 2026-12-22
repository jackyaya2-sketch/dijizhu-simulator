// 世界：場景、資料驅動的房屋格局、門、家具、可互動物件。
// 要改隔間只需調整下方 ROOMS 與 WALLS 兩張表，牆、門、碰撞與尋路都會自動重建。
import { THREE, state, player, SFX, clamp, blobShadow, pick, disposeTree } from './core.js';
import { T } from './i18n.js';
import { buildGrid } from './nav.js';

// ====================================================================
// 格局資料（單位：公尺；北 = -Z，大門在北側）
// ====================================================================
export const HOUSE = { x0: -33.5, x1: 13.25, z0: -9, z1: 16.5, h: 3.3, t: 0.24 };

// 客廳、餐廳廚房、玄關連成一個沒有牆的大空間，只靠地板、矮櫃和家具分區；有門的房間在西側和東側。
// more：同一區另外包含的範圍（客廳還包含浴室、後陽台門外那一塊）。
export const ROOMS = [
  { id: 'guest',   name: '客房',     rect: [-33.5, -20.75, -9, 1.6],    floor: 'wood',  sw: [-25.9, 1.44],  tint: 0xffe8c7 },
  { id: 'study',   name: '書房',     rect: [-20.75, -10.75, -9, 1.6],   floor: 'wood',  sw: [-15.4, 1.44],  tint: 0xffe4b8 },
  { id: 'living',  name: '客廳',     rect: [-10.75, 4.75, -9, 5.15], more: [[4.75, 13.25, 1.6, 5.15]], floor: 'wood', sw: [3.9, -8.84], tint: 0xffe8c7 },
  { id: 'entry',   name: '玄關',     rect: [4.75, 13.25, -9, -3.25],    floor: 'tile',  sw: [6.6, -3.41],   tint: 0xffe6c2 },
  { id: 'bath',    name: '浴室',     rect: [4.75, 13.25, -3.25, 1.6],   floor: 'bath',  sw: [10.3, 1.44],   tint: 0xe0f2fe },
  { id: 'hall',    name: '走廊',     rect: [-33.5, -10.75, 1.6, 5.15],  floor: 'wood',  sw: [-12, 4.99],    tint: 0xffe4b8 },
  { id: 'storage', name: '儲藏室',   rect: [-33.5, -27.75, 5.15, 16.5], floor: 'stone', sw: [-29.5, 5.31],  tint: 0xe7e5e4 },
  { id: 'tea',     name: '和室',     rect: [-27.75, -20.75, 5.15, 16.5], floor: 'tatami', sw: [-23.1, 5.31], tint: 0xfff1c9 },
  { id: 'bedroom', name: '主臥室',   rect: [-20.75, -9.25, 5.15, 16.5], floor: 'wood',  sw: [-13.8, 5.31],  tint: 0xffd7b8 },
  { id: 'kitchen', name: '餐廳廚房', rect: [-9.25, 4.75, 5.15, 16.5],   floor: 'tile',  sw: [2.0, 16.34],    tint: 0xffe6c2 },
  { id: 'balcony', name: '後陽台',   rect: [4.75, 13.25, 5.15, 16.5],   floor: 'stone', sw: [10.3, 5.31],   tint: 0xdbeafe },
];

// a:'z' = 牆在固定 Z、沿 X 延伸；a:'x' = 牆在固定 X、沿 Z 延伸。
// gaps：c=開口中心、w=寬度、door=有門扇（人要等門開了才過得去；靈體不管牆還是門都直接穿過）。
const WALLS = [
  { a: 'z', at: -9, from: -33.5, to: 13.25, ext: true, gaps: [{ c: 9, w: 1.6, door: 'front' }], windows: [-27.8, -18.3, -6] },
  { a: 'z', at: 16.5, from: -33.5, to: 13.25, ext: true, gaps: [{ c: 9, w: 1.4, door: 'back' }], windows: [-24.2, -17.9, -4] },
  { a: 'x', at: -33.5, from: -9, to: 16.5, ext: true, windows: [-3, { c: 10.8, w: 0.9, h: 0.55, y: 2.6 }] },
  { a: 'x', at: 13.25, from: -9, to: 16.5, ext: true, windows: [-6.2, 3.4, 10.8, { c: -0.9, w: 0.9, h: 0.55, y: 2.15 }] },
  // 西側：客房、書房在北，儲藏室、和室、主臥室在南，中間一條走廊通到客廳
  { a: 'x', at: -20.75, from: -9, to: 1.6 },
  { a: 'x', at: -20.75, from: 5.15, to: 16.5 },
  { a: 'x', at: -27.75, from: 5.15, to: 16.5 },
  { a: 'x', at: -10.75, from: -9, to: 1.6, gaps: [{ c: -0.8, w: 1.2, door: 'wood' }] },
  { a: 'z', at: 1.6, from: -33.5, to: -10.63, gaps: [{ c: -27, w: 1.2, door: 'wood' }, { c: -16.5, w: 1.2, door: 'wood' }] },
  { a: 'z', at: 5.15, from: -33.5, to: -9.13, gaps: [{ c: -30.6, w: 1.2, door: 'wood' }, { c: -24.2, w: 1.2, door: 'wood' }, { c: -15, w: 1.2, door: 'wood' }] },
  { a: 'x', at: -9.25, from: 5.15, to: 16.5 },
  // 東側：浴室和後陽台。玄關朝客廳那一面沒有牆
  { a: 'z', at: -3.25, from: 4.63, to: 13.25 },
  { a: 'x', at: 4.75, from: -3.25, to: 1.6 },
  { a: 'z', at: 1.6, from: 4.63, to: 13.25, gaps: [{ c: 9, w: 1.1, door: 'wood' }] },
  { a: 'z', at: 5.15, from: 4.63, to: 13.25, gaps: [{ c: 9, w: 1.2, door: 'wood' }] },
  { a: 'x', at: 4.75, from: 5.15, to: 16.5, gaps: [{ c: 10.8, w: 1.2, door: 'wood' }] },
];

export const STREET = { x: 9, z: -20.6 };
export const POI = {
  gateIn: { x: 9, z: -15 },
  entryIn: { x: 9, z: -6.6 },
  entryDrop: { x: 10.6, z: -7.8 },
  livingPeek: { x: 1.8, z: -0.9 },
  sofaSeat: { x: -1.6, z: -4.28 },
  sofaSide: { x: -2.6, z: -4.28 },     // 主人常站在 sofaSeat，其他人和靈體用這一格
  sofaLie: { x: -2.2, z: -3.24 },      // 醉漢躺在沙發上
  tv: { x: -1.6, z: -9 },
  shrineFront: { x: -8.45, z: -6.6 },
  shrineSide: { x: -8.65, z: -5.7 },
  shrineSeat: { x: -9.35, z: -6.6 },   // 神桌前的蒲團
  altar: { x: 4.15, z: 13.6 },
  altarFront: { x: 3.05, z: 13.5 },    // 主人站的位置
  altarSide: { x: 3.15, z: 12.6 },     // 訪客站的位置，不會和主人疊在一起
  dining: { x: -1.4, z: 9.8 },
  kitchenWork: { x: -6.4, z: 15.1 },
  bathWork: { x: 8.0, z: -1.0 },
  bathPts: [{ x: 8, z: -1 }, { x: 9.4, z: 0.4 }, { x: 11.2, z: -2.4 }, { x: 6.6, z: 0.2 }],   // 水鬼在浴室裡遊走
  bathOut: { x: 9, z: -0.9 },          // 水鬼冒出來的地方
  tubSide: { x: 11.65, z: -0.9 },
  bedSide: { x: -17.85, z: 11.2 },
  bedLie: { x: -18.7, z: 11.2 },
  valuables: [
    { x: -10.5, z: 9.1, face: [-9.65, 9.1], room: '主臥室' },
    { x: -19.35, z: -0.6, face: [-20.25, -0.6], room: '書房' },
  ],
  roam: [
    { x: -15.7, z: -3.3 }, { x: -4.9, z: -0.6 }, { x: 2.4, z: -7.2 }, { x: 7.6, z: -5.4 }, { x: 9, z: -0.9 },
    { x: -6.6, z: 3.3 }, { x: 4.8, z: 3.3 }, { x: -13.6, z: 8.5 }, { x: -14.2, z: 13.6 },
    { x: -7.0, z: 7.4 }, { x: 1.4, z: 8.5 }, { x: 9, z: 9.4 }, { x: 8.4, z: 14.2 },
    { x: -27.1, z: -3.3 }, { x: -26.4, z: 3.4 }, { x: -24.2, z: 8.2 }, { x: -30.6, z: 10.1 },
  ],
  // 道士巡視：每個房間一個點，照順序走
  patrol: [
    { x: 9, z: -6.3, room: 'entry' }, { x: 1.8, z: -0.9, room: 'living' }, { x: -15.7, z: -3.3, room: 'study' },
    { x: -27.1, z: -3.3, room: 'guest' }, { x: -30.6, z: 10.1, room: 'storage' }, { x: -24.2, z: 8.2, room: 'tea' },
    { x: -13.6, z: 8.5, room: 'bedroom' }, { x: 1.4, z: 8.5, room: 'kitchen' }, { x: 9, z: 9.4, room: 'balcony' }, { x: 9, z: -0.9, room: 'bath' },
  ],
  lostSpots: [
    { x: -12.1, z: -7.9 }, { x: -10.1, z: 15.4 }, { x: 12.45, z: 15.0 }, { x: 6.3, z: -8.1 }, { x: -19.6, z: 3.3 }, { x: 12.5, z: 1.0 }, { x: -32.7, z: -0.2 }, { x: -27.1, z: 6.1 }, { x: -29.3, z: 6.0 },
  ],
  // 靈體不一定從大門來：也會從屋子四周的院子直接穿牆進來
  wallEntries: [{ x: -38.5, z: -4 }, { x: 17.75, z: 9.5 }, { x: -38.5, z: 8.5 }, { x: -6, z: -14.5 }],
  catSpot: { x: -4.1, z: -4.3 },
  mahjong: { x: -6.0, z: 1.6 },
  mahjongSeat: { x: -6.0, z: 2.8 },
  desk: { x: -20.15, z: -4.8 },
  deskSeat: { x: -18.95, z: -5.2 },
  deskSide: { x: -18.95, z: -4.0 },
  dirtSpots: [
    { x: -8.0, z: 3.2 }, { x: 3.3, z: 3.8 }, { x: 2.8, z: -4.0 }, { x: -7.2, z: 11.0 }, { x: 2.2, z: 11.3 },
    { x: -13.9, z: 9.4 }, { x: -15.0, z: -1.4 }, { x: 7.6, z: -5.3 }, { x: 8.4, z: 12.2 }, { x: 9.3, z: -1.5 },
    { x: -18.4, z: 3.4 }, { x: -3.4, z: 0.0 }, { x: -26.4, z: -1.4 }, { x: -25.8, z: 7.3 }, { x: -29.5, z: 3.3 },
  ],
};

// ====================================================================
// 場景與燈光
// ====================================================================
const wrap = document.getElementById('canvas-wrap');
export const scene = new THREE.Scene();
const SKY_DAY = 0x9ec5e6, SKY_NIGHT = 0x10172b;
scene.background = new THREE.Color(SKY_DAY);
scene.fog = new THREE.FogExp2(SKY_DAY, 0.011);

// 用容器尺寸而不是 window.innerWidth：iPhone 頁面被放大時 innerWidth 會變小
export const view = { w: wrap.clientWidth || window.innerWidth, h: wrap.clientHeight || window.innerHeight };
export const camera = new THREE.PerspectiveCamera(68, view.w / view.h, 0.1, 160);
export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(view.w, view.h);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
wrap.appendChild(renderer.domElement);
new ResizeObserver(() => {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  if (!w || !h || (w === view.w && h === view.h)) return;
  view.w = w; view.h = h;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}).observe(wrap);

const hemiLight = new THREE.HemisphereLight(0xfff5e4, 0x5c6e4f, 1.05);
const sunLight = new THREE.DirectionalLight(0xfff1d6, 0.9);
sunLight.position.set(12, 20, -14);
scene.add(hemiLight, sunLight);

export const roomLights = {};
let outdoorLamp = null;
export function setDayNight(isNight) {
  hemiLight.intensity = isNight ? 0.34 : 1.05;
  sunLight.intensity = isNight ? 0.1 : 0.9;
  if (outdoorLamp) outdoorLamp.intensity = isNight ? 2.4 : 0.5;
  for (const id in roomLights) {
    const r = roomLights[id];
    r.base = isNight ? r.night : r.day;
    for (const l of r.lights) l.intensity = r.on ? r.base : 0;
  }
  const hex = isNight ? SKY_NIGHT : SKY_DAY;
  scene.fog.color.setHex(hex);
  scene.background.setHex(hex);
}

// ====================================================================
// 碰撞與空間查詢
// ====================================================================
export const solid = [];        // 牆 + 家具（開啟穿牆時可通過）
export const wallBoxes = [];    // 只有牆（視線、鏡頭用）
export const outerBoxes = [];   // 院子圍牆（永遠擋住）
export const interactables = [];
export const doors = [];
// 藏身處：道士來的時候可以躲進去
export const hideSpots = [];
function hideSpot(mesh, name) {
  const entry = { kind: 'hide', obj: mesh, name, r: 2.3 };
  interactables.push(entry);
  hideSpots.push({ x: mesh.position.x, z: mesh.position.z, name, entry });
  return mesh;
}
// 可以坐或躺的地方：放一個看不見的方塊，點得到、走近也對得準。
// yaw＝坐下後面向哪裡，y＝椅面高度；lie 躺、zen 盤腿、rock 會搖、say 坐下時的自言自語
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
function seat(name, x, z, yaw, y, o = {}) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(o.w || 0.8, 0.6, o.d || 0.8), hitMat);
  box.position.set(x, y + 0.25, z);
  scene.add(box);
  const entry = { kind: 'seat', obj: box, name, r: 1.7, seat: { x, z, yaw, y, ...o } };
  interactables.push(entry);
  return entry;
}
// 會擋住鏡頭的東西（牆、門、窗、高家具）：夾在鏡頭與地基主之間時自動淡出
const occluders = [];
const addOccluder = obj => { occluders.push({ obj, k: 1, hit: false, parts: null }); };
const FADED = 0.1;
const occRay = new THREE.Raycaster();
const occDir = new THREE.Vector3();
export function fadeOccluders(from, targets, dt) {
  for (const o of occluders) o.hit = false;
  for (const p of targets) {
    occDir.subVectors(p, from);
    const len = occDir.length();
    if (len < 0.05) continue;
    occRay.set(from, occDir.divideScalar(len));
    occRay.far = len;
    for (const o of occluders) if (!o.hit && occRay.intersectObject(o.obj, true).length) o.hit = true;
  }
  for (const o of occluders) {
    if (!o.hit && o.k >= 1) continue;
    if (!o.parts) {   // 第一次淡出時才複製材質，不影響共用同材質的其他物件
      o.parts = [];
      o.obj.traverse(m => {
        if (!m.isMesh) return;
        const ghost = m.material.clone();
        ghost.transparent = true; ghost.depthWrite = false;
        o.parts.push({ m, orig: m.material, ghost, base: m.material.opacity });
      });
    }
    o.k = clamp(o.k + (o.hit ? -8 : 5) * dt, FADED, 1);
    for (const q of o.parts) {
      q.m.material = o.k >= 1 ? q.orig : q.ghost;
      q.ghost.opacity = q.base * o.k;
    }
  }
}
export const doorWalkers = [];  // 每幀由 visitors.js、taoist.js 填入所有人的位置，門會為他們打開

const mkBox = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
function addSolid(x, z, w, d) { const b = mkBox(x, z, w, d); solid.push(b); return b; }
const hits = (x, z, r, b) => x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ;

export function canStand(x, z, phasing = false, r = 0.36) {
  if (x < -40.1 || x > 19.85 || z < -21.6 || z > 23.1) return false;
  for (const b of outerBoxes) if (hits(x, z, r, b)) return false;
  if (!phasing) for (const b of solid) if (hits(x, z, r, b)) return false;
  return true;
}
// 從 (x,z) 往外一圈一圈找，最近一個站得下的位置（停在牆或家具裡時用）
export function standSpot(x, z, ok = canStand) {
  for (let r = 0; r < 5; r += 0.1) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (ok(px, pz)) return { x: px, z: pz };
      if (!r) break;
    }
  }
  return { x, z };
}
export function wallAt(x, z, r = 0.12) {
  for (const b of wallBoxes) if (hits(x, z, r, b)) return true;
  return false;
}
export function losClear(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(2, Math.ceil(d / 0.25));
  for (let i = 1; i < steps; i++) {
    const k = i / steps, x = ax + (bx - ax) * k, z = az + (bz - az) * k;
    for (const b of wallBoxes) if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) return false;
  }
  return true;
}
const inRect = (x, z, [x0, x1, z0, z1]) => x >= x0 && x < x1 && z >= z0 && z < z1;
export function roomAt(x, z) {
  for (const r of ROOMS) if (inRect(x, z, r.rect) || r.more?.some(m => inRect(x, z, m))) return r;
  return null;
}
export const insideHouse = (x, z) => x > HOUSE.x0 && x < HOUSE.x1 && z > HOUSE.z0 && z < HOUSE.z1;
export const roomName = (x, z) => roomAt(x, z)?.name || '戶外庭院';

// ====================================================================
// 程序化貼圖與材質（零外部圖片）
// ====================================================================
const maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
function tex(size, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(4, maxAniso);
  return t;
}
const drawWood = (ctx, s) => {
  ctx.fillStyle = '#cfa97e'; ctx.fillRect(0, 0, s, s);
  const rows = 4, rh = s / rows, shades = ['#c89f72', '#d4b187', '#c4996a', '#dab88f'];
  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = shades[r % 4]; ctx.fillRect(0, r * rh, s, rh - 2);
    ctx.strokeStyle = 'rgba(110,72,38,0.16)'; ctx.lineWidth = 1;
    for (let k = 0; k < 6; k++) {
      const gy = r * rh + 6 + k * (rh - 10) / 6;
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(s, gy + (k % 2 ? 2 : -2)); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(90,58,30,0.45)';
    ctx.fillRect(r % 2 === 0 ? s * 0.5 : s * 0.25, r * rh, 2, rh);
    ctx.fillRect(0, r * rh + rh - 2, s, 2);
  }
};
const drawTerrazzo = (ctx, s) => {
  ctx.fillStyle = '#cbc1b1'; ctx.fillRect(0, 0, s, s);
  const colors = ['#57534e', '#a8a29e', '#fef3c7', '#78716c', '#b45309'];
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = colors[i % 5];
    const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * s;
    const y = (Math.sin(i * 78.233) * 43758.5453 % 1 + 1) % 1 * s;
    ctx.beginPath(); ctx.arc(x, y, 1.2 + (i % 4) * 0.7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(85,78,70,0.35)'; ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, s - 3, s - 3);
};
const drawBathTile = (ctx, s) => {
  ctx.fillStyle = '#dbe7ee'; ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(100,116,139,0.5)'; ctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath(); ctx.moveTo(i * s / 4, 0); ctx.lineTo(i * s / 4, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * s / 4); ctx.lineTo(s, i * s / 4); ctx.stroke();
  }
};
const drawPlaster = (ctx, s) => {
  ctx.fillStyle = '#f2e8d8'; ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 360; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(180,160,130,0.08)' : 'rgba(255,252,245,0.14)';
    ctx.fillRect((i * 53) % s, (i * 97) % s, 4 + (i % 6), 3 + (i % 5));
  }
};
const drawRoof = (ctx, s) => {
  ctx.fillStyle = '#8b4536'; ctx.fillRect(0, 0, s, s);
  const cw = s / 8;
  for (let x = 0; x < 8; x++) {
    ctx.fillStyle = x % 2 ? '#7c3a2d' : '#964b3b'; ctx.fillRect(x * cw, 0, cw - 2, s);
    ctx.fillStyle = 'rgba(40,15,10,0.28)'; ctx.fillRect(x * cw + cw - 3, 0, 3, s);
  }
  for (let y = 0; y < s; y += 32) { ctx.fillStyle = 'rgba(40,15,10,0.22)'; ctx.fillRect(0, y, s, 3); }
};
const drawGrass = (ctx, s) => {
  ctx.fillStyle = '#5f874a'; ctx.fillRect(0, 0, s, s);
  const greens = ['#4e733c', '#6e9756', '#7aa360', '#486b38'];
  for (let i = 0; i < 520; i++) { ctx.fillStyle = greens[i % 4]; ctx.fillRect((i * 73) % s, (i * 41) % s, 3, 6 + (i % 5)); }
};
const drawStone = (ctx, s) => {
  ctx.fillStyle = '#a39d94'; ctx.fillRect(0, 0, s, s);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#b1aba2' : '#9c968d';
    ctx.fillRect(c * 128 + 3, r * 128 + 3, 122, 122);
  }
};
const drawTatami = (ctx, s) => {
  ctx.fillStyle = '#b9b27a'; ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(90,96,50,0.22)';
  for (let y = 0; y < s; y += 5) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke(); }
  ctx.strokeStyle = '#3f4a2a'; ctx.lineWidth = 8; ctx.strokeRect(0, 0, s, s);
};
const drawRedWood = (ctx, s) => {
  ctx.fillStyle = '#8b2323'; ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(45,8,8,0.28)';
  for (let y = 0; y < s; y += 8) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y + 3); ctx.stroke(); }
};

const std = (o) => new THREE.MeshStandardMaterial(o);
const M = {
  wall: std({ map: tex(256, drawPlaster, 3, 1.5), roughness: 0.92 }),
  extWall: std({ map: tex(256, drawPlaster, 3, 1.5), color: 0xefe5d4, roughness: 0.94 }),
  ceil: std({ color: 0xede4d5, roughness: 0.95 }),
  roof: std({ map: tex(256, drawRoof, 6, 5), roughness: 0.85 }),
  grass: std({ map: tex(256, drawGrass, 16, 16), roughness: 0.96 }),
  stone: std({ map: tex(256, drawStone, 1, 4), roughness: 0.84 }),
  road: std({ color: 0x3f4347, roughness: 0.95 }),
  wood: std({ color: 0x85522c, roughness: 0.72 }),
  darkWood: std({ color: 0x4a2f1d, roughness: 0.68 }),
  lightWood: std({ color: 0xc2956b, roughness: 0.72 }),
  redWood: std({ map: tex(128, drawRedWood, 2, 1), roughness: 0.55, metalness: 0.08 }),
  cream: std({ color: 0xf5f0e6, roughness: 0.5 }),
  white: std({ color: 0xf8fafc, roughness: 0.3 }),
  metal: std({ color: 0x94a3b8, metalness: 0.65, roughness: 0.35 }),
  brass: std({ color: 0xd9a441, metalness: 0.8, roughness: 0.25 }),
  cloth: std({ color: 0x5b7a8c, roughness: 0.95 }),
  clothWarm: std({ color: 0xb45309, roughness: 0.95 }),
  dark: std({ color: 0x1f2937, roughness: 0.6 }),
  glass: std({ color: 0xbae6fd, transparent: true, opacity: 0.42, roughness: 0.15, metalness: 0.2 }),
  leaf: std({ color: 0x3f7042, roughness: 0.85 }),
  trunk: std({ color: 0x5c3d2e, roughness: 0.9 }),
  fence: std({ map: tex(256, drawPlaster, 6, 1), color: 0xd9d2c5, roughness: 0.92 }),
};
const col = (c, extra = {}) => std({ color: c, roughness: 0.6, ...extra });

function addShadow(parent, x, z, sx, sz) {
  const s = blobShadow(sx, sz, 0.014);
  s.position.x = x; s.position.z = z;
  parent.add(s);
}

// ====================================================================
// 戶外庭院
// ====================================================================
function plane(w, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
  scene.add(m);
  return m;
}
plane(140, 120, M.grass, -10, -0.03, 0);
plane(90, 6.4, M.road, -10, -0.02, -20.6);
plane(3.2, 8.2, M.stone, 9, -0.015, -13.1);   // 大門到院門的步道
plane(5, 4, M.stone, 9, -0.015, 18.7);        // 後門小平台

function addFence(x, z, w, d) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), M.fence);
  m.position.set(x, 0.7, z);
  scene.add(m);
  outerBoxes.push(mkBox(x, z, w, d));
}
addFence(-16.6, -17, 48.2, 0.4);   // 北側（院門開口 X 7.5~10.5）
addFence(15.45, -17, 9.9, 0.4);
addFence(-10.15, 23.5, 61, 0.4);
addFence(-40.5, 3.25, 0.4, 40.9);
addFence(20.25, 3.25, 0.4, 40.9);
for (const gx of [7.35, 10.65]) {
  const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.0, 0.5), M.extWall);
  p.position.set(gx, 1.0, -17);
  scene.add(p);
}

function addTree(x, z, s = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.28 * s, 2.2 * s, 8), M.trunk);
  trunk.position.y = 1.1 * s;
  const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.3 * s, 10, 10), M.leaf);
  c1.position.y = 2.7 * s;
  const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.95 * s, 10, 10), M.leaf);
  c2.position.set(0.6 * s, 2.3 * s, 0.35 * s);
  g.add(trunk, c1, c2);
  addShadow(g, 0, 0, 3 * s, 3 * s);
  scene.add(g);
  addSolid(x, z, 0.6 * s, 0.6 * s);
}
addTree(-20, -13, 1.25); addTree(16.8, -12, 1.1); addTree(-22, 19.8, 1.3); addTree(16.5, 19.8, 1.1); addTree(-3, -14, 1.0); addTree(-37, -12.5, 1.2); addTree(-37, 19.5, 1.1); addTree(-6, 20.2, 1.2);

// 路燈、機車、長椅
{
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.8, 8), col(0x334155, { metalness: 0.5 }));
  pole.position.set(6.2, 1.9, -15.6);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffe4a0 }));
  bulb.position.set(6.2, 3.85, -15.6);
  outdoorLamp = new THREE.PointLight(0xffd992, 0.5, 26, 1.1);
  outdoorLamp.position.set(6.2, 3.7, -15.6);
  scene.add(pole, bulb, outdoorLamp);
  addSolid(6.2, -15.6, 0.4, 0.4);

  const sc = new THREE.Group();
  sc.position.set(12.6, 0, -12.2); sc.rotation.y = -0.35;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.66, 1.5), col(0x3b82f6, { roughness: 0.45 }));
  body.position.y = 0.52;
  const wf = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.13, 12), M.dark);
  wf.rotation.z = Math.PI / 2; wf.position.set(0, 0.22, 0.56);
  const wb = wf.clone(); wb.position.z = -0.56;
  const hb = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.09, 0.11), M.dark);
  hb.position.set(0, 0.98, 0.5);
  sc.add(body, wf, wb, hb);
  addShadow(sc, 0, 0, 1.3, 2.0);
  scene.add(sc);
  addSolid(12.6, -12.2, 0.9, 1.6);

  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.44, 0.5), M.wood);
  bench.position.set(2.5, 0.22, -10.2);
  scene.add(bench);
  addShadow(scene, 2.5, -10.2, 2.2, 0.9);
  addSolid(2.5, -10.2, 1.8, 0.5);
}

// ====================================================================
// 房屋：地板、天花板、屋頂、牆、門、窗
// ====================================================================
const HW = HOUSE.x1 - HOUSE.x0, HD = HOUSE.z1 - HOUSE.z0, HCX = (HOUSE.x0 + HOUSE.x1) / 2, HCZ = (HOUSE.z0 + HOUSE.z1) / 2;
plane(HW, HD, std({ map: tex(256, drawWood, 27, 15.5), roughness: 0.78, metalness: 0.04 }), HCX, 0, HCZ);
const floorMats = {
  tile: (w, d) => std({ map: tex(256, drawTerrazzo, w / 2.4, d / 2.4), roughness: 0.62, metalness: 0.06 }),
  bath: (w, d) => std({ map: tex(256, drawBathTile, w / 1.6, d / 1.6), roughness: 0.4 }),
  stone: (w, d) => std({ map: tex(256, drawStone, w / 2, d / 2), roughness: 0.84 }),
  tatami: (w, d) => std({ map: tex(256, drawTatami, w / 1.8, d / 1.8), roughness: 0.9 }),
};
{
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HW, HD), M.ceil);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(HCX, HOUSE.h, HCZ);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(HW + 1.8, 0.4, HD + 1.8), M.roof);
  roof.position.set(HCX, HOUSE.h + 0.22, HCZ);
  scene.add(ceil, roof);
}

for (const r of ROOMS) {
  const lights = [], bulbs = [];
  for (const [x0, x1, z0, z1] of [r.rect, ...(r.more || [])]) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (floorMats[r.floor]) plane(w, d, floorMats[r.floor](w, d), cx, 0.006, cz);
    // 每一塊一盞吸頂燈，同一區的燈一起開關
    const light = new THREE.PointLight(r.tint, 1.5, Math.max(w, d) * 1.5 + 4, 1.15);
    light.position.set(cx, HOUSE.h - 0.4, cz);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfff3d1 }));
    bulb.position.set(cx, HOUSE.h - 0.14, cz);
    scene.add(light, bulb);
    lights.push(light); bulbs.push(bulb);
  }
  roomLights[r.id] = { lights, bulbs, base: 1.5, day: 1.5, night: 1.3, on: true };
  // 電燈開關
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.05), std({ color: 0xfefce8, roughness: 0.4 }));
  plate.position.set(r.sw[0], 1.3, r.sw[1]);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  dot.position.set(0, 0.06, 0);
  dot.scale.set(1, 1, 2.2);
  const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.07), std({ color: 0xe5e7eb }));
  rocker.position.y = -0.04;
  plate.add(dot, rocker);
  scene.add(plate);
  interactables.push({ kind: 'switch', obj: plate, room: r.id, name: T`${r.name}電燈`, r: 2.2 });
  Object.assign(roomLights[r.id], { rocker, dot });
  rocker.rotation.x = 0.2;
}

const matDoor = {
  wood: std({ color: 0xb98a5e, roughness: 0.6 }),
  front: std({ color: 0x8b1e1e, roughness: 0.45, metalness: 0.1 }),
  back: std({ color: 0x475569, roughness: 0.5, metalness: 0.4 }),
};
function buildDoor(w, g) {
  const along = w.a === 'z';
  const pivot = new THREE.Group();
  const start = g.c - g.w / 2;
  pivot.position.set(along ? start : w.at, 0, along ? w.at : start);
  const base = along ? 0 : -Math.PI / 2;
  pivot.rotation.y = base;
  const lw = g.w - 0.08;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(lw, 2.16, 0.06), matDoor[g.door]);
  leaf.position.set(g.w / 2, 1.09, 0);
  pivot.add(leaf);
  for (const s of [-1, 1]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), M.brass);
    knob.position.set(g.w - 0.18, 1.02, s * 0.07);
    pivot.add(knob);
  }
  if (g.door === 'front') {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(lw * 0.72, 1.6, 0.075), std({ color: 0x6b1414, roughness: 0.55 }));
    trim.position.set(g.w / 2, 1.1, 0);
    pivot.add(trim);
  } else if (g.door === 'back') {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(lw * 0.7, 0.9, 0.07), M.glass);
    pane.position.set(g.w / 2, 1.5, 0);
    pivot.add(pane);
  }
  scene.add(pivot);
  addOccluder(pivot);
  // 門框
  for (const e of [start, start + g.w]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(along ? 0.08 : HOUSE.t + 0.06, 2.25, along ? HOUSE.t + 0.06 : 0.08), M.darkWood);
    jamb.position.set(along ? e : w.at, 1.125, along ? w.at : e);
    scene.add(jamb);
    addOccluder(jamb);
  }
  doors.push({ x: along ? g.c : w.at, z: along ? w.at : g.c, along, half: g.w / 2, pivot, base, open: 0, wasOpen: false });
}

// 窗戶可以只給中心位置，或給 { c, w, h, y } 指定大小與高度（例如浴室的小氣窗）
function addWindow(w, spec) {
  const along = w.a === 'z';
  const { c, w: ww = 1.7, h: wh = 1.1, y = 1.65 } = typeof spec === 'number' ? { c: spec } : spec;
  const g = new THREE.Group();
  g.position.set(along ? c : w.at, y, along ? w.at : c);
  g.rotation.y = along ? 0 : Math.PI / 2;
  const frameMat = col(0x475569);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, HOUSE.t + 0.04), M.glass);
  const top = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.16, 0.1, HOUSE.t + 0.1), frameMat);
  top.position.y = wh / 2 + 0.05;
  const bot = top.clone(); bot.position.y = -wh / 2 - 0.05;
  const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, wh + 0.2, HOUSE.t + 0.1), frameMat);
  l.position.x = -ww / 2 - 0.03;
  const r = l.clone(); r.position.x = ww / 2 + 0.03;
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.05, wh, HOUSE.t + 0.08), frameMat);
  g.add(glass, top, bot, l, r, mid);
  scene.add(g);
  addOccluder(g);
}

for (const w of WALLS) {
  const along = w.a === 'z';
  const mat = w.ext ? M.extWall : M.wall;
  const T = HOUSE.t, H = HOUSE.h;
  const ext = w.ext ? T / 2 : 0;
  const seg = (a, b, y0, y1, collide) => {
    if (b - a < 0.03) return;
    const len = b - a, mid = (a + b) / 2;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(along ? len : T, y1 - y0, along ? T : len), mat);
    mesh.position.set(along ? mid : w.at, (y0 + y1) / 2, along ? w.at : mid);
    scene.add(mesh);
    addOccluder(mesh);
    if (collide) {
      const b2 = along ? mkBox(mid, w.at, len, T) : mkBox(w.at, mid, T, len);
      solid.push(b2); wallBoxes.push(b2);
    }
  };
  let cur = w.from - ext;
  for (const g of (w.gaps || []).slice().sort((p, q) => p.c - q.c)) {
    seg(cur, g.c - g.w / 2, 0, H, true);
    seg(g.c - g.w / 2, g.c + g.w / 2, g.w > 2.5 ? 2.75 : 2.25, H, false);  // 門楣
    if (g.door) buildDoor(w, g);
    cur = g.c + g.w / 2;
  }
  seg(cur, w.to + ext, 0, H, true);
  for (const c of w.windows || []) addWindow(w, c);
}

// 大門裝飾：遮雨棚、門燈（春聯只有過年才貼，見 lore.js）
{
  const awning = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 1.5), M.roof);
  awning.position.set(9, 2.85, -9.85); awning.rotation.x = 0.14;
  const porch = new THREE.PointLight(0xffd27f, 1.0, 9, 1.4);
  porch.position.set(9, 2.5, -9.8);
  scene.add(awning, porch);
}

// 從 a 走到 b 會不會撞上還沒打開的門。人要等門開了才能過，靈體不用
export function doorShut(ax, az, bx, bz) {
  return doors.some(d => {
    if (d.open > 0.6) return false;
    const from = d.along ? az - d.z : ax - d.x, to = d.along ? bz - d.z : bx - d.x;
    if (Math.abs(d.along ? bx - d.x : bz - d.z) > d.half + 0.2) return false;
    return from * to <= 0 || (Math.abs(to) < 0.25 && Math.abs(to) < Math.abs(from));
  });
}
export function updateDoors(dt) {
  for (const d of doors) {
    let want = false;
    for (const p of doorWalkers) {
      if (Math.hypot(p.x - d.x, p.z - d.z) < 1.45) { want = true; break; }
    }
    if (want && !d.wasOpen) SFX.door();
    d.wasOpen = want;
    d.open = clamp(d.open + (want ? 1 : -1) * dt * 3.4, 0, 1);
    const e = d.open * d.open * (3 - 2 * d.open);
    d.pivot.rotation.y = d.base + e * 1.5;
  }
}

// ====================================================================
// 家具（fb = 放在地板上的方塊，預設有碰撞與陰影）
// ====================================================================
function fb(x, z, w, h, d, mat, o = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, (o.y || 0) + h / 2, z);
  scene.add(m);
  if ((o.y || 0) + h > 1.2) addOccluder(m);
  if (o.col !== false) addSolid(x, z, w, d);
  if (o.shadow !== false && !o.y) addShadow(scene, x, z, w + 0.5, d + 0.5);
  return m;
}
function deco(geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  scene.add(m);
  return m;
}
function plant(x, z, s = 1, pot = 0xb45309) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.15 * s, 0.34 * s, 10), col(pot));
  p.position.y = 0.17 * s;
  g.add(p);
  for (const [dx, dy, dz, r] of [[0, 0.62, 0, 0.3], [0.14, 0.82, 0.08, 0.22], [-0.12, 0.78, -0.1, 0.2]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(r * s, 8, 8), M.leaf);
    l.position.set(dx * s, dy * s, dz * s);
    g.add(l);
  }
  addShadow(g, 0, 0, 0.9 * s, 0.9 * s);
  scene.add(g);
  addSolid(x, z, 0.36 * s, 0.36 * s);
}
function frame(x, y, z, w, h, rotY, art) {
  const g = new THREE.Group();
  g.position.set(x, y, z); g.rotation.y = rotY;
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.04), M.darkWood));
  const a = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: art }));
  a.position.z = 0.025;
  g.add(a);
  scene.add(g);
  addOccluder(g);
}
function rug(x, z, w, d, c) { plane(w, d, std({ color: c, roughness: 0.96 }), x, 0.009, z); }
function vase(x, y, z, c = 0x3b82f6, fc = 0xf43f5e, s = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * s, 0.09 * s, 0.26 * s, 10), col(c, { roughness: 0.35 }));
  b.position.y = 0.13 * s;
  g.add(b);
  for (const [dx, dz] of [[0, 0], [0.05, 0.03], [-0.04, -0.03]]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 8, 8), col(fc));
    f.position.set(dx * s, 0.36 * s, dz * s);
    g.add(f);
  }
  scene.add(g);
  return g;
}

// ---------- 可拿取／丟出的物品 ----------
export const grabbables = [];
export function registerProp(mesh, label, groundY = 0.06, tag = null) {
  const prop = {
    mesh, label, groundY, tag,
    homePos: mesh.position.clone(), homeRot: mesh.rotation.clone(),
    state: 'home', vel: new THREE.Vector3(), spin: new THREE.Vector3(),
    landTimer: 0, hitChecked: false, infused: false,
  };
  const entry = { kind: 'prop', obj: mesh, prop, name: label, r: 2.2 };
  prop.entry = entry;
  interactables.push(entry);
  grabbables.push(prop);
  return prop;
}
export function removeProp(prop) {
  prop.state = 'gone';
  scene.remove(prop.mesh);
  disposeTree(prop.mesh);
  const i = interactables.indexOf(prop.entry);
  if (i >= 0) interactables.splice(i, 1);
  const j = grabbables.indexOf(prop);
  if (j >= 0) grabbables.splice(j, 1);
}

// ---------- 客廳 ----------
export const tv = { screen: null, mat: null };
export const mahjong = { tiles: [], t: 0 };
export const fishTank = { fish: [], t: 0 };
export const pc = { mat: null };
{
  fb(-1.6, -8.6, 3.0, 0.5, 0.5, M.darkWood);
  tv.mat = std({ color: 0x0f172a, emissive: 0x60a5fa, emissiveIntensity: state.tvOn ? 1.2 : 0, roughness: 0.3 });
  tv.screen = deco(new THREE.BoxGeometry(3.4, 1.9, 0.07), tv.mat, -1.6, 1.58, -8.72);
  deco(new THREE.BoxGeometry(0.6, 0.16, 0.12), M.dark, -1.6, 0.57, -8.7);
  interactables.push({ kind: 'tv', obj: tv.screen, name: '電視', r: 2.6, y: 0 });
  // 賽錢箱（電視旁邊，投了錢轉頭就看得到留言）
  const offer = new THREE.Group();
  offer.position.set(0.4, 0, -8.58);
  const part = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    offer.add(m);
    return m;
  };
  part(0.76, 0.5, 0.44, M.redWood, 0, 0.31, 0);
  part(0.84, 0.06, 0.52, M.darkWood, 0, 0.03, 0);
  for (const s of [-1, 1]) {
    part(0.84, 0.08, 0.05, M.darkWood, 0, 0.6, s * 0.235);
    part(0.05, 0.08, 0.52, M.darkWood, s * 0.395, 0.6, 0);
  }
  for (let i = -3; i <= 3; i++) part(0.05, 0.04, 0.44, M.brass, i * 0.1, 0.59, 0);
  const sign = document.createElement('canvas');
  sign.width = 256; sign.height = 128;
  const sg = sign.getContext('2d');
  sg.fillStyle = '#fde68a'; sg.fillRect(0, 0, 256, 128);
  sg.fillStyle = '#7f1d1d'; sg.font = '900 96px "Songti TC", "Noto Serif TC", serif';
  sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('賽錢', 128, 68);
  const signTex = new THREE.CanvasTexture(sign);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), std({ map: signTex, roughness: 0.6 }));
  face.position.set(0, 0.32, 0.222);
  offer.add(face);
  scene.add(offer);
  addSolid(0.4, -8.58, 0.84, 0.52);
  addShadow(scene, 0.4, -8.58, 1.3, 1.0);
  interactables.push({ kind: 'offer', obj: offer, name: '🪙 賽錢箱', r: 2.0 });
  // 留言板：立在賽錢箱右邊、靠著牆，按了會說明賽錢箱的留言怎麼上電視
  const board = new THREE.Group();
  board.position.set(1.34, 0, -8.79);
  const plank = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    board.add(m);
  };
  for (const s of [-1, 1]) plank(0.06, 1.62, 0.06, M.darkWood, s * 0.46, 0.81, 0);
  plank(0.98, 0.76, 0.05, M.darkWood, 0, 1.17, 0);
  plank(1.12, 0.05, 0.16, M.redWood, 0, 1.63, 0.02);
  const notes = document.createElement('canvas');
  notes.width = 384; notes.height = 288;
  const ng = notes.getContext('2d');
  ng.fillStyle = '#b98a55'; ng.fillRect(0, 0, 384, 288);
  ng.fillStyle = 'rgba(90,55,25,0.22)';
  for (let i = 0; i < 260; i++) ng.fillRect((i * 97) % 384, (i * 61) % 288, 3, 2);
  ng.fillStyle = '#7f1d1d'; ng.fillRect(0, 0, 384, 84);
  ng.fillStyle = '#fde68a'; ng.font = '900 62px "Songti TC", "Noto Serif TC", serif';
  ng.textAlign = 'center'; ng.textBaseline = 'middle'; ng.fillText('留言板', 192, 45);
  for (const [x, y, turn, paper] of [[72, 150, -0.07, '#fff7d6'], [192, 146, 0.05, '#fecaca'], [312, 152, -0.04, '#fde68a'], [126, 236, 0.05, '#fde68a'], [262, 238, -0.06, '#fff7d6']]) {
    ng.save();
    ng.translate(x, y); ng.rotate(turn);
    ng.fillStyle = 'rgba(0,0,0,0.25)'; ng.fillRect(-45, -30, 94, 68);
    ng.fillStyle = paper; ng.fillRect(-48, -34, 94, 68);
    ng.fillStyle = 'rgba(67,20,10,0.55)';
    for (const [k, w] of [[-12, 66], [2, 74], [16, 46]]) ng.fillRect(-38, k, w, 5);
    ng.fillStyle = '#dc2626'; ng.beginPath(); ng.arc(0, -27, 6, 0, 7); ng.fill();
    ng.restore();
  }
  const notesTex = new THREE.CanvasTexture(notes);
  notesTex.colorSpace = THREE.SRGBColorSpace;
  notesTex.anisotropy = 4;
  const cork = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.66), std({ map: notesTex, roughness: 0.8 }));
  cork.position.set(0, 1.17, 0.027);
  board.add(cork);
  scene.add(board);
  addShadow(scene, 1.34, -8.75, 1.2, 0.5);
  interactables.push({ kind: 'board', obj: board, name: '📋 留言板', r: 2.0 });
  // 沙發（面向北邊的電視）
  fb(-1.6, -3.15, 2.6, 0.45, 0.95, M.cloth);
  fb(-1.6, -2.75, 2.6, 0.5, 0.22, M.cloth, { y: 0.45, col: false, shadow: false });
  for (const dx of [-1.2, 1.2]) fb(-1.6 + dx, -3.15, 0.2, 0.25, 0.95, M.cloth, { y: 0.45, col: false, shadow: false });
  fb(-1.6, -5.2, 1.2, 0.4, 0.7, M.lightWood);
  rug(-1.6, -4.6, 5.6, 4.0, 0xb99d7c);
  const teapot = deco(new THREE.SphereGeometry(0.085, 10, 10), col(0x7c2d12, { roughness: 0.45 }), -1.85, 0.48, -5.2);
  teapot.scale.y = 0.85;
  registerProp(teapot, '🫖 茶壺', 0.08);
  registerProp(deco(new THREE.CylinderGeometry(0.035, 0.028, 0.055, 8), col(0xfef3c7), -1.4, 0.43, -5.1), '🍵 茶杯', 0.04);
  registerProp(vase(-0.3, 0.5, -8.6, 0x0d9488, 0xfde047, 0.9), '🏺 花瓶', 0.02);
  // 神明廳（西牆，面向東）
  interactables.push({ kind: 'shrine', obj: fb(-10.25, -6.6, 0.75, 1.05, 1.9, M.redWood), name: '神明桌', r: 2.3 });
  const idol = deco(new THREE.CylinderGeometry(0.1, 0.16, 0.42, 10), col(0xfbbf24, { metalness: 0.6, roughness: 0.3 }), -10.35, 1.26, -6.6);
  idol.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), col(0xfde68a, { metalness: 0.5 })).translateY(0.3));
  deco(new THREE.CylinderGeometry(0.11, 0.08, 0.12, 10), M.brass, -10.05, 1.11, -6.6);
  for (const dz of [-0.65, 0.65]) {
    const lamp = deco(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff5a36 }), -10.25, 1.2, -6.6 + dz);
    lamp.scale.y = 1.4;
  }
  const shrineGlow = new THREE.PointLight(0xff7043, 0.5, 4.5, 1.6);
  shrineGlow.position.set(-9.75, 1.5, -6.6);
  scene.add(shrineGlow);
  frame(-10.61, 2.25, -6.6, 1.2, 0.5, Math.PI / 2, 0xb91c1c);
  deco(new THREE.CylinderGeometry(0.33, 0.36, 0.1, 18), col(0xb45309, { roughness: 0.95 }), POI.shrineSeat.x, 0.05, POI.shrineSeat.z);   // 蒲團
  plant(4.15, 1, 1.1);
  // 落地燈
  deco(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), M.dark, 0.25, 0.75, -2.95);
  deco(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 10), std({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 0.5 }), 0.25, 1.6, -2.95);
  addSolid(0.25, -2.95, 0.3, 0.3);
  frame(2.4, 2.0, -8.86, 0.7, 0.9, 0, 0xd97706);
  // 單人沙發，面向茶几
  fb(1.1, -5.0, 0.9, 0.45, 1.0, M.clothWarm);
  fb(1.45, -5.0, 0.2, 0.5, 1.0, M.clothWarm, { y: 0.45, col: false, shadow: false });
  // 東牆邊櫃
  fb(4.35, -1.9, 0.5, 0.85, 2.4, M.wood);
  for (const dz of [-0.6, 0.6]) deco(new THREE.BoxGeometry(0.03, 0.04, 0.3), M.brass, 4.09, 0.6, -1.9 + dz);
  frame(4.61, 2.0, -1.9, 1.5, 0.8, -Math.PI / 2, 0x0f766e);
  // 沙發背後的長几：沒有牆，就靠它把客廳和走道分開
  fb(-1.6, -2.25, 2.4, 0.72, 0.36, M.darkWood);
  vase(-1.45, 0.72, -2.25, 0xfef3c7, 0xdc2626, 0.9);
  // 直立式鋼琴（西牆），琴鍵朝東
  {
    const x = -10.33, z = -3.6, black = col(0x1c1917, { roughness: 0.35 });
    const body = fb(x, z, 0.6, 1.25, 1.5, black);
    fb(x + 0.42, z, 0.28, 0.08, 1.4, black, { y: 0.68, col: false, shadow: false });
    deco(new THREE.BoxGeometry(0.2, 0.03, 1.3), M.white, x + 0.44, 0.775, z);
    for (let i = 0; i < 9; i++) if (i % 7 !== 2 && i % 7 !== 6) deco(new THREE.BoxGeometry(0.12, 0.03, 0.06), M.dark, x + 0.4, 0.795, z - 0.58 + i * 0.145);
    fb(x + 1.0, z, 0.4, 0.45, 0.7, col(0x44403c, { roughness: 0.6 }), { col: false });
    interactables.push({ kind: 'piano', obj: body, name: '🎹 鋼琴', r: 2.2 });
  }
  // 魚缸（擺在長几上）
  {
    const tank = new THREE.Group();
    tank.position.set(-2.3, 0.72, -2.25);
    tank.add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 0.3), M.dark).translateY(0.02));
    tank.add(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.36, 0.27), std({ color: 0x7dd3fc, transparent: true, opacity: 0.38, roughness: 0.1 })).translateY(0.22));
    tank.add(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.24), col(0xd6c7a1, { roughness: 1 })).translateY(0.06));
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), col(i % 2 ? 0xf97316 : 0xfbbf24, { roughness: 0.4 }));
      f.scale.set(1.7, 1, 0.6);
      tank.add(f);
      fishTank.fish.push({ mesh: f, ph: i * 1.7, y: 0.16 + i * 0.05, sp: 0.5 + i * 0.13 });
    }
    scene.add(tank);
    interactables.push({ kind: 'fish', obj: tank, name: '🐟 魚缸', r: 2.0 });
  }
  // 麻將角（客廳南半邊，四張圓凳）
  rug(POI.mahjong.x, POI.mahjong.z, 3.6, 3.6, 0x55624f);
  const mj = new THREE.Group();
  mj.position.set(POI.mahjong.x, 0, POI.mahjong.z);
  const mjTop = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.07, 0.98), M.wood);
  mjTop.position.y = 0.72;
  const felt = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.02, 0.84), col(0x15803d, { roughness: 0.95 }));
  felt.position.y = 0.765;
  mj.add(mjTop, felt);
  for (const [dx, dz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.06), M.darkWood);
    leg.position.set(dx, 0.35, dz);
    mj.add(leg);
  }
  for (const [dx, dz] of [[0, -0.78], [0, 0.78], [-0.78, 0], [0.78, 0]]) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.44, 12), col(0xb91c1c, { roughness: 0.7 }));
    stool.position.set(dx, 0.22, dz);
    mj.add(stool);
  }
  const tileMat = col(0xfefce8, { roughness: 0.35 }), tileBack = col(0x059669, { roughness: 0.4 });
  for (let side = 0; side < 4; side++) for (let i = 0; i < 7; i++) {
    const tile = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.035), i % 3 ? tileMat : tileBack);
    const a = side * Math.PI / 2, off = (i - 3) * 0.058;
    const hx = Math.sin(a) * 0.3 + Math.cos(a) * off, hz = Math.cos(a) * 0.3 - Math.sin(a) * off;
    tile.position.set(hx, 0.81, hz);
    tile.rotation.y = a;
    mj.add(tile);
    mahjong.tiles.push({ mesh: tile, hx, hz, ry: a });
  }
  addShadow(mj, 0, 0, 2.2, 2.2);
  scene.add(mj);
  addSolid(POI.mahjong.x, POI.mahjong.z, 1.5, 1.5);
  interactables.push({ kind: 'mahjong', obj: mj, name: '🀄 麻將桌', r: 2.3 });
}

// ---------- 玄關 ----------
{
  // 玄關和客廳之間沒有牆，只隔一排矮櫃
  fb(5.0, -7.5, 0.45, 1.0, 2.8, M.wood);
  fb(5.0, -7.5, 0.55, 0.05, 2.9, M.darkWood, { y: 1.0, col: false, shadow: false });
  vase(5.0, 1.05, -8.3, 0x1d4ed8, 0xfde047, 0.9);
  vase(5.0, 1.05, -6.7, 0xb45309, 0x84cc16, 1.0);
  // 鞋櫃靠南牆（不擋東窗），旁邊一面全身鏡
  hideSpot(fb(11.2, -3.67, 1.7, 1.0, 0.5, M.wood), '鞋櫃後面');
  registerProp(deco(new THREE.CylinderGeometry(0.13, 0.11, 0.035, 12), M.brass, 11.6, 1.02, -3.67), '🔑 鑰匙盤', 0.03);
  vase(10.7, 1.0, -3.67, 0x2563eb, 0xffffff, 0.85);
  const mirror = new THREE.Group();
  mirror.position.set(8.7, 1.2, -3.39); mirror.rotation.y = Math.PI;
  mirror.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.7, 0.04), M.wood));
  const mg = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.58), std({ color: 0xe0f2fe, metalness: 0.85, roughness: 0.15 }));
  mg.position.z = 0.025;
  mirror.add(mg);
  scene.add(mirror);
  interactables.push({ kind: 'mirror', obj: mirror, name: '🪞 全身鏡', r: 2.4 });
  plant(5.3, -3.75, 1.0);
  fb(12.8, -7.9, 0.5, 0.45, 0.8, M.lightWood);   // 穿鞋椅
  rug(9, -7.7, 2.2, 1.4, 0x7f1d1d);
}

// ---------- 浴室 ----------
{
  hideSpot(fb(12.6, -0.9, 0.95, 0.58, 2.3, M.white), '浴缸裡');
  interactables.push({ kind: 'toilet', obj: fb(5.35, -2.55, 0.55, 0.42, 0.7, M.white), name: '🚽 馬桶', r: 1.9 });
  fb(5.35, -2.97, 0.5, 0.5, 0.18, M.white, { y: 0.42, col: false, shadow: false });
  fb(5.3, 0.4, 0.5, 0.85, 0.75, M.white);
  const bathMirror = deco(new THREE.BoxGeometry(0.04, 0.7, 0.6), std({ color: 0xe0f2fe, metalness: 0.85, roughness: 0.15 }), 4.9, 1.6, 0.4);
  interactables.push({ kind: 'mirror', obj: bathMirror, name: '🪞 浴室的鏡子', r: 2.0 });
}

// ---------- 書房 ----------
{
  fb(-20.15, -4.8, 0.9, 0.76, 2.0, M.wood);
  fb(-19.2, -4.8, 0.5, 0.48, 0.5, col(0x334155), { col: false });
  // 書櫃
  hideSpot(fb(-12.9, -8.65, 2.4, 2.2, 0.45, M.darkWood), '書櫃縫隙');
  const bookCols = [0x1d4ed8, 0xb91c1c, 0x15803d, 0xca8a04, 0x7c3aed];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
    deco(new THREE.BoxGeometry(0.16, 0.42, 0.06), col(bookCols[(i + row) % 5], { roughness: 0.8 }), -13.9 + i * 0.25, 0.5 + row * 0.62, -8.4);
  }
  // 抽屜櫃（貴重物品）
  fb(-20.3, -0.6, 0.6, 1.0, 1.2, M.lightWood);
  for (const dy of [0.3, 0.62]) deco(new THREE.BoxGeometry(0.03, 0.04, 0.3), M.brass, -19.99, dy, -0.6);
  rug(-15.7, -3.8, 4.2, 3.2, 0x64748b);
  // 看書的單人沙發，面向書桌
  fb(-12.0, -5.0, 0.9, 0.45, 1.0, col(0x7c2d12, { roughness: 0.8 }));
  fb(-11.65, -5.0, 0.2, 0.5, 1.0, col(0x7c2d12, { roughness: 0.8 }), { y: 0.45, col: false, shadow: false });
  registerProp(deco(new THREE.BoxGeometry(0.26, 0.05, 0.19), col(0xb91c1c, { roughness: 0.8 }), -20.25, 1.03, -0.35), '📕 精裝書', 0.03);
  const lampShade = deco(new THREE.CylinderGeometry(0.09, 0.14, 0.16, 10), std({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 0.4 }), -20.3, 0.98, -3.95);
  lampShade.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.2, 6), M.dark).translateY(-0.16));
  frame(-20.61, 2.0, -0.6, 0.8, 0.6, Math.PI / 2, 0x10b981);
  plant(-20.2, -8.45, 1.0);
  // 桌上的電腦（面向東邊的椅子）
  pc.mat = std({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0, roughness: 0.3 });
  const monitor = deco(new THREE.BoxGeometry(0.05, 0.4, 0.66), M.dark, -20.35, 1.1, -5.3);
  const pcScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.34), pc.mat);
  pcScreen.rotation.y = Math.PI / 2; pcScreen.position.x = 0.03;
  monitor.add(pcScreen);
  deco(new THREE.BoxGeometry(0.06, 0.14, 0.08), M.dark, -20.37, 0.83, -5.3);
  deco(new THREE.BoxGeometry(0.2, 0.02, 0.26), M.dark, -20.35, 0.77, -5.3);
  deco(new THREE.BoxGeometry(0.16, 0.02, 0.46), col(0x334155), -19.95, 0.77, -5.3);
  deco(new THREE.BoxGeometry(0.1, 0.03, 0.06), col(0x334155), -19.95, 0.775, -4.9);
  interactables.push({ kind: 'pc', obj: monitor, name: '🖥️ 電腦', r: 2.0 });
  // 攤開的書
  const openBook = new THREE.Group();
  openBook.position.set(-20, 0.775, -4.35);
  for (const sz of [-1, 1]) {
    const page = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.21), M.white);
    page.position.z = sz * 0.108; page.rotation.x = sz * 0.1;
    openBook.add(page);
  }
  openBook.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.012, 0.46), col(0x1e3a8a, { roughness: 0.8 })).translateY(-0.012));
  scene.add(openBook);
  interactables.push({ kind: 'book', obj: openBook, name: '📖 書桌上的書', r: 1.9 });
}

// ---------- 主臥室 ----------
{
  fb(-19.65, 11.2, 2.1, 0.42, 1.7, M.cream);
  fb(-19.65, 11.2, 2.0, 0.1, 1.6, col(0x93c5fd, { roughness: 0.9 }), { y: 0.42, col: false, shadow: false });
  fb(-20.6, 11.2, 0.14, 0.95, 1.8, M.wood, { col: false, shadow: false });
  deco(new THREE.BoxGeometry(0.45, 0.12, 1.1), M.white, -20.15, 0.58, 11.2);
  fb(-20.35, 9.95, 0.5, 0.5, 0.5, M.wood);
  fb(-20.35, 12.45, 0.5, 0.5, 0.5, M.wood);
  registerProp(deco(new THREE.BoxGeometry(0.14, 0.1, 0.08), col(0xef4444), -20.35, 0.55, 9.95), '⏰ 鬧鐘', 0.05);
  deco(new THREE.CylinderGeometry(0.1, 0.14, 0.16, 10), std({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 0.4 }), -20.35, 0.68, 12.45);
  hideSpot(fb(-11.45, 16.1, 2.4, 2.2, 0.6, M.darkWood), '主臥衣櫃');               // 衣櫃（避開南窗）
  fb(-9.67, 9.1, 0.5, 0.9, 1.4, M.lightWood);               // 梳妝櫃（貴重物品）
  for (const dz of [-0.35, 0.35]) deco(new THREE.BoxGeometry(0.03, 0.04, 0.3), M.brass, -9.93, 0.55, 9.1 + dz);
  registerProp(deco(new THREE.BoxGeometry(0.2, 0.12, 0.14), col(0x7c2d12, { roughness: 0.5 }), -9.67, 0.96, 9.1), '💍 珠寶盒', 0.06);
  rug(-16.6, 11.2, 3.0, 3.6, 0x94a3b8);
  frame(-18.5, 2.0, 5.29, 1.0, 0.7, 0, 0xf472b6);
  plant(-20.15, 5.75, 1.0);
}

// ---------- 餐廳廚房（含地基主矮桌） ----------
export const altarGroup = new THREE.Group();
export const smoke = [];
{
  // 餐桌與四張椅子
  fb(-3.2, 9.8, 1.8, 0.06, 1.0, M.wood, { y: 0.72, col: false, shadow: false });
  for (const [dx, dz] of [[-0.8, -0.4], [0.8, -0.4], [-0.8, 0.4], [0.8, 0.4]]) {
    deco(new THREE.BoxGeometry(0.07, 0.72, 0.07), M.darkWood, -3.2 + dx, 0.36, 9.8 + dz);
  }
  for (const [dx, dz] of [[-0.45, -0.78], [0.45, -0.78], [-0.45, 0.78], [0.45, 0.78]]) {
    fb(-3.2 + dx, 9.8 + dz, 0.4, 0.45, 0.4, M.lightWood, { col: false, shadow: false });
  }
  addSolid(-3.2, 9.8, 1.8, 1.96);
  addShadow(scene, -3.2, 9.8, 2.6, 2.6);
  // 一碗白飯（孤魂野鬼的心願道具）
  const bowl = new THREE.Group();
  bowl.position.set(-3.7, 0.78, 9.7);
  bowl.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.08, 12), col(0x1d4ed8, { roughness: 0.4 })).translateY(0.04));
  const riceTop = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), M.white);
  riceTop.position.y = 0.08; riceTop.scale.y = 0.6;
  bowl.add(riceTop);
  scene.add(bowl);
  registerProp(bowl, '🍚 白飯', 0.02, 'rice');
  const fruit = new THREE.Group();
  fruit.position.set(-2.8, 0.78, 9.9);
  fruit.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.11, 0.08, 12), col(0xfff7ed)).translateY(0.04));
  for (const [fx, fz, fc] of [[-0.06, 0.02, 0xf97316], [0.06, 0.01, 0xef4444], [0, -0.05, 0x84cc16]]) {
    const fr = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), col(fc));
    fr.position.set(fx, 0.1, fz);
    fruit.add(fr);
  }
  scene.add(fruit);
  registerProp(fruit, '🍊 水果盤', 0.02);
  // 流理台、瓦斯爐、水槽、電鍋、冰箱
  fb(-5.4, 16.1, 6.0, 0.9, 0.65, M.cream);
  fb(-5.4, 16.1, 6.05, 0.05, 0.7, col(0x44403c, { roughness: 0.4 }), { y: 0.9, col: false, shadow: false });
  deco(new THREE.BoxGeometry(0.8, 0.05, 0.5), M.dark, -7.1, 0.975, 16.1);
  deco(new THREE.BoxGeometry(0.7, 0.04, 0.45), M.metal, -4, 0.97, 16.1);
  const cooker = deco(new THREE.CylinderGeometry(0.17, 0.18, 0.2, 12), col(0x16a34a, { roughness: 0.35 }), -5.5, 1.06, 16.1);
  cooker.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.metal).translateY(0.09));
  hideSpot(fb(-1.7, 16, 0.8, 1.9, 0.8, col(0xe2e8f0, { roughness: 0.35, metalness: 0.2 })), '冰箱旁邊');
  // 上方吊櫃
  fb(-6.9, 16.22, 2.8, 0.7, 0.4, M.cream, { y: 1.9, col: false, shadow: false });
  frame(-9.11, 2.0, 9.8, 0.8, 0.6, Math.PI / 2, 0xf59e0b);
  // 西牆餐櫃
  fb(-8.85, 9.8, 0.5, 0.9, 2.4, M.lightWood);
  for (const dz of [-0.6, 0.6]) deco(new THREE.BoxGeometry(0.03, 0.04, 0.3), M.brass, -8.59, 0.62, 9.8 + dz);
  // 地基主矮桌：靠東牆、面向屋內（西）
  altarGroup.position.set(POI.altar.x, 0, POI.altar.z);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 1.1), M.redWood);
  top.position.y = 0.44;
  altarGroup.add(top);
  for (const [dx, dz] of [[-0.28, -0.48], [0.28, -0.48], [-0.28, 0.48], [0.28, 0.48]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.07), M.redWood);
    leg.position.set(dx, 0.21, dz);
    altarGroup.add(leg);
  }
  const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.07, 0.11, 10), M.brass);
  burner.position.set(0.1, 0.535, 0);
  altarGroup.add(burner);
  for (const dx of [-0.02, 0.02, 0]) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4), col(0x7c2d12));
    stick.position.set(0.1 + dx, 0.73, dx * 2);
    altarGroup.add(stick);
  }
  // 雞腿便當與三杯茶
  const bento = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.2), M.cream);
  bento.position.set(-0.14, 0.51, 0.3);
  const drum = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), col(0xb45309));
  drum.position.set(-0.14, 0.57, 0.3); drum.scale.set(1.5, 0.8, 1);
  altarGroup.add(bento, drum);
  for (const dz of [-0.36, -0.26, -0.16]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.045, 8), col(0xfef3c7));
    cup.position.set(-0.16, 0.5, dz);
    altarGroup.add(cup);
  }
  // 兩盞小紅燈
  for (const dz of [-0.46, 0.46]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff5a36 }));
    lamp.position.set(0.24, 0.56, dz);
    altarGroup.add(lamp);
  }
  const glow = new THREE.PointLight(0xffa24a, 0.7, 4.5, 1.5);
  glow.position.set(-0.3, 1.0, 0);
  altarGroup.add(glow);
  scene.add(altarGroup);
  addSolid(POI.altar.x, POI.altar.z, 0.7, 1.1);
  addShadow(scene, POI.altar.x, POI.altar.z, 1.2, 1.6);
  interactables.push({ kind: 'altar', obj: altarGroup, name: '地基主矮桌', r: 2.4 });
  // 香煙粒子（地基主桌 + 神明廳）
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0xe5e7eb, transparent: true, opacity: 0.28, depthWrite: false });
  for (const [sx, sy, sz] of [[POI.altar.x + 0.1, 0.9, POI.altar.z], [-10.05, 1.2, -6.6]]) {
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.035 + i * 0.008, 6, 6), smokeMat);
      p.position.set(sx, sy + i * 0.28, sz);
      scene.add(p);
      smoke.push({ mesh: p, x: sx, y0: sy, speed: 0.22 + i * 0.02 });
    }
  }
}

// ---------- 後陽台 ----------
{
  hideSpot(fb(12.7, 6.25, 0.75, 0.95, 0.75, M.white), '洗衣機後面');
  deco(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 16), M.dark, 12.3, 0.55, 6.25).rotation.z = Math.PI / 2;
  // 吸塵器（打掃必備，放在洗衣機旁；原點在地面，吸頭朝 -Z）
  const vac = new THREE.Group();
  vac.position.set(12.65, 0, 7.35); vac.rotation.y = Math.PI / 2;
  const vacRed = col(0xdc2626, { roughness: 0.4 });
  const vacPart = (geo, mat, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.x = rx;
    vac.add(m);
  };
  vacPart(new THREE.BoxGeometry(0.34, 0.07, 0.2), M.dark, 0, 0.04, -0.34);
  vacPart(new THREE.CylinderGeometry(0.022, 0.022, 0.95, 8), M.metal, 0, 0.45, -0.12, 0.5);
  vacPart(new THREE.CylinderGeometry(0.085, 0.085, 0.34, 12), vacRed, 0, 0.5, 0.0, 0.5);
  vacPart(new THREE.BoxGeometry(0.05, 0.06, 0.2), vacRed, 0, 0.88, 0.14);
  scene.add(vac);
  registerProp(vac, '🌀 吸塵器', 0, 'vacuum');
  // 曬衣架
  const rack = new THREE.Group();
  rack.position.set(12.45, 0, 12.4); rack.rotation.y = Math.PI / 2;
  for (const dx of [-0.9, 0.9]) rack.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.55, 6), M.metal).translateX(dx).translateY(0.775));
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.85, 6), M.metal);
  bar.rotation.z = Math.PI / 2; bar.position.y = 1.48;
  rack.add(bar);
  for (const [hx, hc] of [[-0.4, 0x38bdf8], [0.35, 0xfef08a]]) {
    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.08), col(hc, { roughness: 0.9 }));
    shirt.position.set(hx, 1.12, 0);
    rack.add(shirt);
  }
  addShadow(rack, 0, 0, 2.2, 0.7);
  scene.add(rack);
  addSolid(12.45, 12.4, 0.3, 1.9);
  plant(5.35, 15.8, 1.0, 0x7c2d12);
  plant(12.65, 15.9, 0.9);
}
// ---------- 客房 ----------
{
  fb(-32.4, -6.4, 1.3, 0.42, 2.1, M.cream);
  fb(-32.4, -6.4, 1.2, 0.1, 2.0, col(0xa7f3d0, { roughness: 0.9 }), { y: 0.42, col: false, shadow: false });
  deco(new THREE.BoxGeometry(0.9, 0.12, 0.45), M.white, -32.4, 0.58, -7.15);
  fb(-33, -4.9, 0.5, 0.5, 0.5, M.wood);
  hideSpot(fb(-22.35, -8.6, 2.0, 2.2, 0.6, M.darkWood), '客房衣櫃');
  fb(-21.25, -3.2, 0.6, 0.76, 1.6, M.lightWood);
  registerProp(deco(new THREE.BoxGeometry(0.22, 0.05, 0.16), col(0x15803d, { roughness: 0.8 }), -21.25, 0.79, -3.2), '📗 舊相簿', 0.03);
  rug(-27.1, -4.0, 4.0, 3.0, 0x9a8c6c);
  frame(-20.89, 2.0, -6.6, 0.8, 0.6, -Math.PI / 2, 0x38bdf8);
  plant(-32.9, 1, 1.0);
}

// ---------- 和室 ----------
{
  fb(-24.2, 10.8, 1.3, 0.34, 0.8, M.wood);
  for (const [dx, dz] of [[-1.0, 0], [1.0, 0], [0, -0.75], [0, 0.75]]) {
    fb(-24.2 + dx, 10.8 + dz, 0.5, 0.08, 0.5, col(0x7c2d12, { roughness: 0.95 }), { col: false, shadow: false });
  }
  const pot = deco(new THREE.SphereGeometry(0.09, 10, 10), col(0x1f2937, { roughness: 0.4 }), -24.2, 0.42, 10.8);
  pot.scale.y = 0.8;
  registerProp(pot, '🍶 茶具', 0.08);
  hideSpot(fb(-21.2, 12.1, 0.6, 2.0, 2.2, M.lightWood), '和室壁櫥');
  frame(-27.61, 1.9, 10.8, 0.6, 1.1, Math.PI / 2, 0xf5f0e6);
  plant(-27.25, 15.9, 1.0, 0x1f2937);
}

// ---------- 儲藏室 ----------
{
  fb(-33.05, 10.8, 0.6, 1.9, 4.6, M.wood);
  for (const [z, c] of [[9.2, 0xb45309], [10.4, 0x475569], [11.6, 0xc8a06a], [12.6, 0x7c2d12]]) {
    deco(new THREE.BoxGeometry(0.5, 0.36, 0.7), col(c, { roughness: 0.9 }), -33, 2.08, z);
  }
  hideSpot(fb(-28.5, 15.6, 1.0, 0.9, 1.2, col(0xc8a06a, { roughness: 0.9 })), '紙箱堆後面');
  fb(-28.45, 14.3, 0.7, 0.5, 0.7, col(0xb8905a, { roughness: 0.9 }));
  fb(-28.2, 6.35, 0.4, 1.3, 0.5, M.metal);
}

// ---------- 其他擺設 ----------
{
  // 沙發：dir 是椅背朝哪一邊（-1 靠西、1 靠東）
  const couch = (x, z, d, mat, dir) => {
    fb(x, z, 0.9, 0.45, d, mat);
    fb(x + dir * 0.36, z, 0.2, 0.5, d, mat, { y: 0.45, col: false, shadow: false });
  };
  plant(-10.2, -8.45, 1.1);
  // 書房：第二座書櫃
  interactables.push({ kind: 'books', obj: fb(-15.9, -8.65, 2.4, 2.2, 0.45, M.darkWood), name: '📚 書櫃', r: 2.0 });
  const spines = [0x7c3aed, 0xca8a04, 0x1d4ed8, 0x15803d, 0xb91c1c].map(c => col(c, { roughness: 0.8 }));
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
    deco(new THREE.BoxGeometry(0.16, 0.42, 0.06), spines[(i * 2 + row) % 5], -16.9 + i * 0.25, 0.5 + row * 0.62, -8.4);
  }
  // 客房：靠窗的沙發和茶几
  couch(-32.9, -2.0, 2.0, M.clothWarm, -1);
  fb(-31.7, -2.0, 0.6, 0.38, 1.0, M.lightWood);
  // 主臥室：書桌、床尾沙發
  fb(-11.4, 5.7, 1.8, 0.76, 0.6, M.wood);
  fb(-11.4, 6.4, 0.45, 0.46, 0.45, M.lightWood, { col: false });
  frame(-11.4, 2.0, 5.29, 1.0, 0.7, 0, 0x60a5fa);
  couch(-9.9, 12.8, 2.0, M.cloth, 1);
  plant(-20.2, 15.9, 1.0);
  // 廚房：中島和兩張高腳椅
  fb(-5.4, 13.1, 3.0, 0.9, 0.9, M.cream);
  fb(-5.4, 13.1, 3.1, 0.05, 1.0, col(0x44403c, { roughness: 0.4 }), { y: 0.9, col: false, shadow: false });
  for (const dx of [-0.7, 0.7]) deco(new THREE.CylinderGeometry(0.18, 0.15, 0.62, 12), M.wood, -5.4 + dx, 0.31, 12.3);
  plant(-8.75, 5.65, 1.1);
  // 走廊：玄關桌和掛畫
  fb(-12.2, 1.93, 1.5, 0.8, 0.38, M.darkWood);
  vase(-12.2, 0.8, 1.93, 0xb91c1c, 0xfde68a, 0.9);
  frame(-12.2, 1.95, 1.74, 1.1, 0.7, 0, 0x16a34a);
  frame(-19.8, 1.95, 5.01, 1.1, 0.7, Math.PI, 0xea580c);
  plant(12.8, 2.1, 1.0); plant(-33.0, 2.1, 1.0);
  // 聊天角（客廳東南）：兩張單人沙發對坐，中間一張小圓几
  rug(1.7, 2.6, 4.2, 2.8, 0x8a6f5a);
  couch(0.5, 2.6, 1.0, M.cloth, -1);
  couch(2.9, 2.6, 1.0, M.cloth, 1);
  fb(1.7, 2.6, 0.55, 0.42, 0.55, M.lightWood);
  vase(1.7, 0.42, 2.6, 0xf5f5f4, 0xfb7185, 0.8);
  // 餐廳東牆邊的單人沙發和小几
  couch(4.0, 7.2, 1.0, M.clothWarm, 1);
  fb(4.2, 8.3, 0.5, 0.5, 0.5, M.lightWood);
  // 後陽台：長椅和一排盆栽
  fb(5.25, 13.4, 0.5, 0.44, 1.8, M.wood);
  for (const z of [8.3, 9.2, 14.2]) plant(12.8, z, 0.85);
  // 儲藏室：多幾個紙箱
  for (const [x, z, h] of [[-32.9, 14.4, 0.7], [-32.8, 15.6, 0.95], [-31.8, 15.9, 0.5]]) fb(x, z, 0.8, h, 0.8, col(0xb8905a, { roughness: 0.9 }));
}
// ---------- 搖椅（浴室門外靠窗的角落） ----------
export const rocker = { tilt: new THREE.Group(), amp: 0 };
{
  const g = new THREE.Group();
  g.position.set(12.2, 0, 3.4); g.rotation.y = Math.PI / 2;   // 面向西邊的客廳
  const part = (w, h, d, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.wood);
    m.position.set(x, y, z); m.rotation.x = rx;
    rocker.tilt.add(m);
  };
  part(0.6, 0.06, 0.55, 0, 0.42, 0);
  part(0.6, 0.75, 0.06, 0, 0.82, 0.3, 0.18);
  for (const sx of [-1, 1]) {
    for (const dz of [-0.22, 0.22]) part(0.05, 0.38, 0.05, sx * 0.27, 0.22, dz);
    part(0.05, 0.05, 0.5, sx * 0.3, 0.64, 0);
    part(0.05, 0.05, 0.95, sx * 0.27, 0.03, 0);
  }
  g.add(rocker.tilt);
  scene.add(g);
  addShadow(scene, 12.2, 3.4, 1.2, 1.2);
  addSolid(12.2, 3.4, 0.6, 0.6);
  rug(11.6, 3.4, 2.6, 2.4, 0x7c6f64);
  fb(12.75, 4.55, 0.45, 0.5, 0.45, M.lightWood);
}

// ---------- 可以坐、躺的地方 ----------
{
  const N = 0, S = Math.PI, W = Math.PI / 2, E = -Math.PI / 2;   // 坐下後面向北、南、西、東
  const soft = ['這沙發比矮桌軟多了。', '坐一下，不會有人發現。'], chair = ['歇一下腿。', '當神也是會累的。'];
  const bed = ['躺一下就好，一下就好。', '這床比矮桌舒服多了。'], zen = ['心靜，神力自然來。', '眼觀鼻，鼻觀心。'];
  seat('🛋️ 沙發', -0.75, -3.2, N, 0.45, { w: 1.6, say: soft });
  seat('🛋️ 單人沙發', 1.05, -5.0, W, 0.45, { say: soft });
  seat('🛋️ 書房的沙發', -12.05, -5.0, W, 0.45, { say: soft });
  seat('🪑 書桌椅', -19.2, -4.8, W, 0.48, { w: 0.6, d: 0.6, say: chair });
  seat('🛋️ 客房的沙發', -32.85, -2.0, E, 0.45, { d: 1.6, say: soft });
  seat('🛏️ 客房的床', -32.4, -6.6, N, 0.52, { lie: true, w: 1.2, d: 1.8, say: bed });
  seat('🛏️ 主臥的床', -19.7, 11.75, W, 0.52, { lie: true, w: 1.8, d: 0.8, say: bed });
  seat('🛋️ 床尾的沙發', -9.95, 12.8, W, 0.45, { d: 1.6, say: soft });
  seat('🛋️ 餐廳的沙發', 3.95, 7.2, W, 0.45, { say: soft });
  seat('🛋️ 聊天角的沙發', 0.55, 2.6, E, 0.45, { say: soft });
  seat('🛋️ 聊天角的沙發', 2.85, 2.6, W, 0.45, { say: soft });
  seat('🪑 餐椅', -2.75, 9.02, S, 0.45, { w: 0.5, d: 0.5, say: chair });
  seat('🪑 吧台椅', -4.7, 12.3, S, 0.62, { w: 0.5, d: 0.5, say: chair });
  seat('🪑 麻將凳', POI.mahjong.x + 0.78, POI.mahjong.z, W, 0.44, { w: 0.5, d: 0.5, say: ['三缺一啊。', '摸一把？'] });
  seat('🧘 蒲團', POI.shrineSeat.x, POI.shrineSeat.z, W, 0.1, { zen: true, say: zen });
  seat('🧘 和室的坐墊', -23.2, 10.8, W, 0.06, { zen: true, w: 0.6, d: 0.6, say: zen });
  seat('🪑 穿鞋椅', 12.8, -7.9, W, 0.45, { w: 0.6, say: chair });
  seat('🪑 陽台的長椅', 5.25, 13.4, E, 0.44, { d: 1.6, say: chair });
  seat('🪑 院子的長椅', 2.5, -10.2, N, 0.44, { w: 1.6, say: ['看看街上的人來人往。', '今天天氣不錯。'] });
  seat('🪑 搖椅', 12.2, 3.4, W, 0.45, { rock: true, say: ['搖啊搖，搖到外婆橋。', '這張椅子最懂我。'] });
}

plant(7.4, -9.9, 1.0); plant(10.6, -9.9, 1.0);   // 大門兩側迎賓盆栽

// ====================================================================
// 心願道具：遺失的懷錶
// ====================================================================
export function spawnLostItem(avoidX, avoidZ) {
  const spots = POI.lostSpots.filter(s => Math.hypot(s.x - avoidX, s.z - avoidZ) > 5);
  const s = pick(spots.length ? spots : POI.lostSpots);
  const g = new THREE.Group();
  g.position.set(s.x, 0.06, s.z);
  const mat = std({ color: 0xfbbf24, metalness: 0.8, roughness: 0.25, emissive: 0xb45309, emissiveIntensity: 0.5 });
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 16), mat);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.012, 6, 12), mat);
  ring.position.set(0, 0, -0.12); ring.rotation.x = Math.PI / 2;
  g.add(face, ring);
  scene.add(g);
  const prop = registerProp(g, '🕰️ 舊懷錶', 0.06, 'watch');
  return { prop, roomName: roomName(s.x, s.z) };
}

// ====================================================================
// 髒亂：打掃可以添香火，也是愛乾淨的孤魂的心願
// ====================================================================
export const dirts = [];
export function spawnDirt(n = 1) {
  for (let k = 0; k < n; k++) {
    const free = POI.dirtSpots.filter(s => !dirts.some(d => d.spot === s));
    if (!free.length) return;
    const spot = pick(free);
    const g = new THREE.Group();
    g.position.set(spot.x, 0.02, spot.z);
    const dust = std({ color: 0x78716c, roughness: 1, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.07 + Math.random() * 0.07, 7, 6), dust);
      b.position.set((Math.random() - 0.5) * 0.6, 0.02, (Math.random() - 0.5) * 0.6);
      b.scale.y = 0.35;
      g.add(b);
    }
    for (let i = 0; i < 3; i++) {
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.09), M.white);
      paper.position.set((Math.random() - 0.5) * 0.7, 0.03, (Math.random() - 0.5) * 0.7);
      paper.rotation.set(Math.random(), Math.random() * 3, Math.random());
      g.add(paper);
    }
    scene.add(g);
    const entry = { kind: 'dirt', obj: g, name: '🧹 髒亂', r: 1.8 };
    const d = { spot, mesh: g, entry };
    entry.dirt = d;
    interactables.push(entry);
    dirts.push(d);
  }
}
export function cleanDirt(d) {
  scene.remove(d.mesh);
  disposeTree(d.mesh, false);   // 紙屑的材質和別的東西共用
  const i = interactables.indexOf(d.entry);
  if (i >= 0) interactables.splice(i, 1);
  const j = dirts.indexOf(d);
  if (j >= 0) dirts.splice(j, 1);
}
spawnDirt(3);

// ====================================================================
// 特效：閃燈、電視、香火光球
// ====================================================================
const flickers = [];
const EXPOSURE = renderer.toneMappingExposure;
// 燈滅時燈泡變黑；人在那間房裡時整個畫面一起暗下來，再亮回來
// 每秒約 2.5 次，刻意不閃太快，避免刺眼
function applyFlicker() {
  const here = roomAt(player.x, player.z)?.id;
  let level = 1;
  for (const id in roomLights) {
    const r = roomLights[id];
    const blink = flickers.some(f => (!f.id || f.id === id) && Math.floor(f.t * 5) % 2 === 0);
    const off = blink || !r.on;
    for (const l of r.lights) l.intensity = off ? 0 : r.base;
    for (const b of r.bulbs) b.material.color.setHex(off ? 0x2b2a26 : 0xfff3d1);
    // 關著燈時要還看得到路，所以比閃燈那一瞬間亮一些；晚上本來就暗，壓少一點
    if (off && id === here) level = r.on ? 0.2 : state.isNight ? 0.4 : 0.28;
  }
  renderer.toneMappingExposure = EXPOSURE * level;
}
// 對話或視窗打開時世界會暫停，先把燈恢復，免得停在全暗
export function endFlicker() {
  if (!flickers.length) return;
  flickers.length = 0;
  applyFlicker();
}
// 開關電燈：關掉就一直暗著，直到再按一次。回傳現在是否亮著
export const lightOn = id => roomLights[id].on;
export function toggleLight(id) {
  const r = roomLights[id];
  r.on = !r.on;
  r.rocker.rotation.x = r.on ? 0.2 : -0.2;
  r.dot.material.color.setHex(r.on ? 0xf97316 : 0x4ade80);   // 關燈時亮綠點，暗中找得到開關
  applyFlicker();
  return r.on;
}
export function allLightsOn() { for (const id in roomLights) if (!roomLights[id].on) toggleLight(id); }

// 淨宅煙霧：畫面變得灰濛濛
let haze = 0;
export function setHaze(k) {
  haze = k;
  scene.fog.density = 0.011 + k * 0.2;
  const base = new THREE.Color(state.isNight ? SKY_NIGHT : SKY_DAY);
  scene.fog.color.copy(base.lerp(new THREE.Color(0xd8d3c4), k));
}
// 封門符：貼在前後門內側，貼著的時候地基主出不了屋子
const seals = [];
for (const z of [HOUSE.z0 + 0.16, HOUSE.z1 - 0.16]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.8, 0.02), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
  m.position.set(9, 1.55, z);
  const ink = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.03), new THREE.MeshBasicMaterial({ color: 0xb91c1c }));
  m.add(ink);
  m.visible = false;
  scene.add(m);
  seals.push(m);
}
export function setSeal(on) { for (const m of seals) m.visible = on; }

// 符紙：道士進門後，每個空間靠戶外的牆內側都貼上幾張。只是看得到，擋人的是上面的封門符
export let papers = null;
function buildPapers() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 320;
  const g = c.getContext('2d');
  g.fillStyle = '#f5c842'; g.fillRect(0, 0, 128, 320);
  g.strokeStyle = g.fillStyle = '#b91c1c'; g.lineWidth = 5; g.lineCap = 'round';
  g.strokeRect(9, 9, 110, 302);
  g.font = '900 58px "Songti TC", "Noto Serif TC", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('敕', 64, 54); g.fillText('令', 64, 116);
  g.beginPath(); g.moveTo(64, 152);
  for (let i = 0; i < 5; i++) g.quadraticCurveTo(i % 2 ? 18 : 110, 164 + i * 26, 64, 176 + i * 26);
  g.stroke();
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;

  // 已經有東西的地方（窗、門、畫、電視、高家具）不貼
  scene.updateMatrixWorld(true);
  const taken = [];
  scene.traverse(o => { if (o.isMesh && o.visible) taken.push(new THREE.Box3().setFromObject(o)); });
  const spots = [], area = new THREE.Box3(), at = new THREE.Vector3(), size = new THREE.Vector3();
  const free = (x, y, z, nx, nz) => {
    at.set(x + nx * 0.104, y, z + nz * 0.104);   // 從牆面往內 0.14 起算，連窗玻璃也碰得到
    size.set(nx ? 0.2 : 0.4, 0.74, nz ? 0.2 : 0.4);
    area.setFromCenterAndSize(at, size);
    return !taken.some(b => b.intersectsBox(area));
  };
  const off = HOUSE.t / 2 + 0.012;
  for (const r of ROOMS) for (const [x0, x1, z0, z1] of [r.rect, ...(r.more || [])]) {
    const sides = [
      z0 === HOUSE.z0 && [x0, x1, z0 + off, 0, 1], z1 === HOUSE.z1 && [x0, x1, z1 - off, 0, -1],
      x0 === HOUSE.x0 && [z0, z1, x0 + off, 1, 0], x1 === HOUSE.x1 && [z0, z1, x1 - off, -1, 0],
    ];
    for (const side of sides) {
      if (!side) continue;
      const [from, to, wall, nx, nz] = side, n = Math.max(3, Math.round((to - from) / 1.7));
      for (let i = 0; i < n; i++) {
        const want = from + (to - from) * (i + 0.5) / n;
        // 先貼在眼睛高度，被擋住就往旁邊挪，再不行才貼高一點
        search: for (const y of [1.75, 2.75]) for (const d of [0, 0.35, -0.35, 0.6, -0.6]) {
          const a = want + d, x = nx ? wall : a, z = nx ? a : wall;
          if (a < from + 0.4 || a > to - 0.4 || !free(x, y, z, nx, nz)) continue;
          if (spots.some(s => s.nx === nx && s.nz === nz && Math.hypot(s.x - x, s.z - z) < 0.6)) continue;
          spots.push({ x, y, z, nx, nz });
          break search;
        }
      }
    }
  }
  papers = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.26, 0.62), new THREE.MeshBasicMaterial({ map }), spots.length);
  const o = new THREE.Object3D();
  spots.forEach((s, i) => {
    o.position.set(s.x, s.y + Math.sin(i * 7) * 0.05, s.z);
    o.rotation.set(0, Math.atan2(s.nx, s.nz), Math.sin(i * 13) * 0.09);   // 手貼的，有點歪
    o.updateMatrix();
    papers.setMatrixAt(i, o.matrix);
  });
  papers.userData.spots = spots;
  papers.visible = false;
  scene.add(papers);
}
buildPapers();
export function setPapers(on) { papers.visible = on; }

export function flickerRoom(id = null, dur = 0.6) { flickers.push({ id, t: dur }); }

export function setTV(on) {
  state.tvOn = on;
  tv.mat.emissiveIntensity = on ? 1.4 : 0;
  SFX.tv();
}

export function setPC(on) {
  state.pcOn = on;
  pc.mat.emissiveIntensity = on ? 1.3 : 0;
  SFX.tv();
}
export function shuffleMahjong() { mahjong.t = 1.6; }

const orbs = [];
export function absorbBurst(count, strong, target) {
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(strong ? 0.07 : 0.045, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9, depthWrite: false })
    );
    scene.add(m);
    orbs.push({
      mesh: m, t: -i * 0.05, dur: 0.7 + Math.random() * 0.35, target,
      sx: POI.altar.x + 0.1, sy: 0.9, sz: POI.altar.z,
      side: (Math.random() - 0.5) * 1.2, arc: 0.4 + Math.random() * 0.6,
    });
  }
}

export function updateWorld(dt, t) {
  updateDoors(dt);
  // 閃燈
  for (let i = flickers.length - 1; i >= 0; i--) {
    const f = flickers[i];
    f.t -= dt;
    if (f.t <= 0) flickers.splice(i, 1);
  }
  applyFlicker();
  // 魚缸：平常慢慢游，被敲的時候亂竄
  fishTank.t = Math.max(0, fishTank.t - dt);
  for (const f of fishTank.fish) {
    const k = fishTank.t > 0 ? 7 : 1;
    f.ph += dt * f.sp * k;
    f.mesh.position.set(Math.sin(f.ph) * 0.38, f.y + Math.sin(f.ph * 2.3) * 0.03 * k, Math.cos(f.ph * 1.7) * 0.07);
    f.mesh.rotation.y = Math.cos(f.ph) > 0 ? 0 : Math.PI;
  }
  rocker.amp += ((state.sitting?.seat.rock ? 1 : 0) - rocker.amp) * Math.min(1, dt * 1.5);
  rocker.tilt.rotation.x = Math.sin(t * 2.6) * 0.13 * rocker.amp;
  if (state.tvOn) tv.mat.emissiveIntensity = 1.2 + Math.sin(t * 17) * 0.25 + Math.sin(t * 5.3) * 0.2;
  if (state.pcOn) pc.mat.emissiveIntensity = 1.2 + Math.sin(t * 9) * 0.15;
  if (mahjong.t > 0) {
    mahjong.t = Math.max(0, mahjong.t - dt);
    const k = Math.min(1, mahjong.t / 0.5);
    for (let i = 0; i < mahjong.tiles.length; i++) {
      const m = mahjong.tiles[i];
      m.mesh.position.x = m.hx * (1 - k * 0.5) + Math.sin(t * 23 + i * 1.7) * 0.07 * k;
      m.mesh.position.z = m.hz * (1 - k * 0.5) + Math.cos(t * 19 + i * 2.3) * 0.07 * k;
      m.mesh.rotation.y = m.ry + Math.sin(t * 15 + i) * 1.2 * k;
    }
  }
  for (const p of smoke) {
    p.mesh.position.y += p.speed * dt;
    p.mesh.position.x = p.x + Math.sin(t * 2 + p.mesh.position.y * 3) * 0.04;
    if (p.mesh.position.y > p.y0 + 1.5) p.mesh.position.y = p.y0;
  }
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i];
    o.t += dt / o.dur;
    o.mesh.visible = o.t >= 0;
    if (o.t < 0) continue;
    if (o.t >= 1) { scene.remove(o.mesh); o.mesh.material.dispose(); o.mesh.geometry.dispose(); orbs.splice(i, 1); continue; }
    const s = o.t * o.t * (3 - 2 * o.t);
    const k = Math.sin(o.t * Math.PI);
    o.mesh.position.set(
      o.sx + (o.target.x - o.sx) * s + k * o.side,
      o.sy + (o.target.y - 0.1 - o.sy) * s + k * o.arc,
      o.sz + (o.target.z - o.sz) * s
    );
    o.mesh.material.opacity = Math.max(0, (1 - o.t * 0.85) * 0.92);
  }
}

// 所有碰撞盒建好之後，烘出尋路格網（門洞自然就是通路）
buildGrid([...solid, ...outerBoxes], [...wallBoxes, ...outerBoxes]);
