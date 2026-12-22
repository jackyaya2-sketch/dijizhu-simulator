// 世界：場景、資料驅動的房屋格局、門、家具、可互動物件。
// 要改隔間只需調整下方 ROOMS 與 WALLS 兩張表，牆、門、碰撞與尋路都會自動重建。
import { THREE, state, player, SFX, clamp, blobShadow, pick, disposeTree } from './core.js';
import { T } from './i18n.js';
import { buildGrid } from './nav.js';

// ====================================================================
// 格局資料（單位：公尺；北 = -Z，大門在北側）
// ====================================================================
export const HOUSE = { x0: -21, x1: 12, z0: -9, z1: 9, h: 3.3, t: 0.24 };

export const ROOMS = [
  { id: 'guest',   name: '客房',     rect: [-21, -12, -9, -1.5], floor: 'wood', sw: [-15.4, -1.66], tint: 0xffe8c7 },
  { id: 'study',   name: '書房',     rect: [-12, -5, -9, -1.5], floor: 'wood',  sw: [-7.9, -1.66], tint: 0xffe4b8 },
  { id: 'living',  name: '客廳',     rect: [-5, 6, -9, -1.5],   floor: 'wood',  sw: [5.25, -1.66], tint: 0xffe8c7 },
  { id: 'entry',   name: '玄關',     rect: [6, 12, -9, -5],     floor: 'tile',  sw: [7.3, -5.16],  tint: 0xffe6c2 },
  { id: 'bath',    name: '浴室',     rect: [6, 12, -5, -1.5],   floor: 'bath',  sw: [10.3, -1.66], tint: 0xe0f2fe },
  { id: 'hall',    name: '走廊',     rect: [-21, 12, -1.5, 1],  floor: 'wood',  sw: [-5.6, 0.84],  tint: 0xffe4b8 },
  { id: 'storage', name: '儲藏室',   rect: [-21, -17, 1, 9],    floor: 'stone', sw: [-18.0, 1.16], tint: 0xe7e5e4 },
  { id: 'tea',     name: '和室',     rect: [-17, -12, 1, 9],    floor: 'tatami', sw: [-13.4, 1.16], tint: 0xfff1c9 },
  { id: 'bedroom', name: '主臥室',   rect: [-12, -4, 1, 9],     floor: 'wood',  sw: [-6.8, 1.16],  tint: 0xffd7b8 },
  { id: 'kitchen', name: '餐廳廚房', rect: [-4, 6, 1, 9],       floor: 'tile',  sw: [3.5, 1.16],   tint: 0xffe6c2 },
  { id: 'balcony', name: '後陽台',   rect: [6, 12, 1, 9],       floor: 'stone', sw: [10.3, 1.16],  tint: 0xdbeafe },
];

// a:'z' = 牆在固定 Z、沿 X 延伸；a:'x' = 牆在固定 X、沿 Z 延伸。
// gaps：c=開口中心、w=寬度、door=有門扇（人要等門開了才過得去；靈體不管牆還是門都直接穿過）。
const WALLS = [
  { a: 'z', at: -9, from: -21, to: 12, ext: true, gaps: [{ c: 9, w: 1.6, door: 'front' }], windows: [-17, -10.3, -1.5] },
  { a: 'z', at: 9,  from: -21, to: 12, ext: true, gaps: [{ c: 9, w: 1.4, door: 'back' }], windows: [-14.5, -10, 1] },
  { a: 'x', at: -21, from: -9, to: 9, ext: true, windows: [-5.2, { c: 5, w: 0.9, h: 0.55, y: 2.15 }] },
  { a: 'x', at: -12, from: -9, to: -1.5 },
  { a: 'x', at: -12, from: 1, to: 9 },
  { a: 'x', at: -17, from: 1, to: 9 },
  { a: 'x', at: 12,  from: -9, to: 9, ext: true, windows: [-7, 5, { c: -3.3, w: 0.9, h: 0.55, y: 2.15 }] },
  { a: 'x', at: -5, from: -9, to: -1.5, gaps: [{ c: -3.2, w: 1.2, door: 'wood' }] },
  { a: 'x', at: 6,  from: -9, to: -1.5, gaps: [{ c: -7, w: 2.0 }] },
  { a: 'z', at: -5, from: 6, to: 12 },
  { a: 'z', at: -1.5, from: -21, to: 12, gaps: [{ c: -16.5, w: 1.2, door: 'wood' }, { c: -9, w: 1.2, door: 'wood' }, { c: 0.5, w: 8 }, { c: 9, w: 1.1, door: 'wood' }] },
  { a: 'z', at: 1, from: -21, to: 12, gaps: [{ c: -19, w: 1.2, door: 'wood' }, { c: -14.5, w: 1.2, door: 'wood' }, { c: -8, w: 1.2, door: 'wood' }, { c: 1, w: 3.2 }, { c: 9, w: 1.2, door: 'wood' }] },
  { a: 'x', at: -4, from: 1, to: 9 },
  { a: 'x', at: 6,  from: 1, to: 9, gaps: [{ c: 5, w: 1.2, door: 'wood' }] },
];

export const STREET = { x: 9, z: -20.6 };
export const POI = {
  gateIn: { x: 9, z: -15 },
  entryIn: { x: 9, z: -7.2 },
  entryDrop: { x: 10.4, z: -8.0 },
  livingPeek: { x: 3.8, z: -3.2 },
  sofaSeat: { x: 1.5, z: -5.68 },
  sofaSide: { x: 0.5, z: -5.68 },      // 主人常站在 sofaSeat，其他人和靈體用這一格
  sofaLie: { x: 0.9, z: -4.64 },       // 醉漢躺在沙發上
  shrineFront: { x: -2.7, z: -7.3 },
  shrineSide: { x: -2.9, z: -6.4 },
  shrineSeat: { x: -3.6, z: -7.3 },    // 神桌前的蒲團
  altar: { x: 5.4, z: 7.6 },
  altarFront: { x: 4.3, z: 7.5 },      // 主人站的位置
  altarSide: { x: 4.4, z: 6.6 },       // 訪客站的位置，不會和主人疊在一起
  dining: { x: 2.0, z: 4.6 },
  kitchenWork: { x: -1.5, z: 7.6 },
  bathWork: { x: 8.0, z: -3.4 },
  tubSide: { x: 10.4, z: -3.3 },
  bedSide: { x: -9.1, z: 6.2 },
  bedLie: { x: -9.95, z: 6.2 },
  valuables: [
    { x: -5.25, z: 4.5, face: [-4.4, 4.5], room: '主臥室' },
    { x: -10.6, z: -3.0, face: [-11.5, -3.0], room: '書房' },
  ],
  roam: [
    { x: -8.5, z: -5 }, { x: -2.5, z: -3.4 }, { x: 4.0, z: -7.6 }, { x: 8, z: -6.4 }, { x: 9, z: -3.3 },
    { x: -2, z: -0.2 }, { x: 6, z: -0.2 }, { x: -7, z: 3.4 }, { x: -7.4, z: 7 },
    { x: -2.6, z: 3 }, { x: 3.6, z: 3.4 }, { x: 9, z: 4 }, { x: 8.6, z: 7.4 },
    { x: -16.5, z: -5 }, { x: -16, z: -0.2 }, { x: -14.5, z: 3.2 }, { x: -19, z: 4.5 },
  ],
  // 道士巡視：每個房間一個點，照順序走
  patrol: [
    { x: 9, z: -7, room: 'entry' }, { x: 3.8, z: -3.2, room: 'living' }, { x: -8.5, z: -5, room: 'study' },
    { x: -16.5, z: -5, room: 'guest' }, { x: -19, z: 4.5, room: 'storage' }, { x: -14.5, z: 3.2, room: 'tea' },
    { x: -7, z: 3.4, room: 'bedroom' }, { x: 3.6, z: 3.4, room: 'kitchen' }, { x: 9, z: 4, room: 'balcony' }, { x: 9, z: -3.3, room: 'bath' },
  ],
  lostSpots: [
    { x: -6.2, z: -7.9 }, { x: -4.9, z: 7.9 }, { x: 11.2, z: 7.8 }, { x: 6.7, z: -8.4 }, { x: -11.2, z: -0.25 }, { x: 11.3, z: -1.95 }, { x: -20.3, z: -2.2 }, { x: -16.4, z: 2.0 }, { x: -18.6, z: 1.8 },
  ],
  // 靈體不一定從大門來：也會從屋子四周的院子直接穿牆進來
  wallEntries: [{ x: -26, z: -5 }, { x: 16.5, z: 4 }, { x: -26, z: 3.4 }, { x: -2.5, z: -14.5 }],
  catSpot: { x: -0.9, z: -5.7 },
  mahjong: { x: -2.8, z: -5.0 },
  mahjongSeat: { x: -2.8, z: -3.8 },
  desk: { x: -11.4, z: -6.0 },
  deskSeat: { x: -10.2, z: -6.4 },
  deskSide: { x: -10.2, z: -5.2 },
  dirtSpots: [
    { x: -3.0, z: -0.3 }, { x: 5.0, z: 0.1 }, { x: 4.4, z: -5.6 }, { x: -2.6, z: 5.6 }, { x: 3.6, z: 6.2 },
    { x: -7.2, z: 4.0 }, { x: -8.0, z: -3.6 }, { x: 8.0, z: -6.4 }, { x: 8.6, z: 6.0 }, { x: 9.2, z: -3.7 },
    { x: -10.4, z: -0.2 }, { x: 0.2, z: -2.6 }, { x: -16, z: -3.6 }, { x: -15.6, z: 2.6 }, { x: -18.2, z: -0.3 },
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
    r.light.intensity = r.on ? r.base : 0;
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
  if (x < -27.6 || x > 18.6 || z < -21.6 || z > 15.6) return false;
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
export function roomAt(x, z) {
  for (const r of ROOMS) {
    const [x0, x1, z0, z1] = r.rect;
    if (x >= x0 && x < x1 && z >= z0 && z < z1) return r;
  }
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
plane(120, 120, M.grass, 0, -0.03, 0);
plane(60, 6.4, M.road, 0, -0.02, -20.6);
plane(3.2, 8.2, M.stone, 9, -0.015, -13.1);   // 大門到院門的步道
plane(5, 4, M.stone, 9, -0.015, 11.2);        // 後門小平台

function addFence(x, z, w, d) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), M.fence);
  m.position.set(x, 0.7, z);
  scene.add(m);
  outerBoxes.push(mkBox(x, z, w, d));
}
addFence(-10.25, -17, 35.5, 0.4);   // 北側（院門開口 X 7.5~10.5）
addFence(14.75, -17, 8.5, 0.4);
addFence(-4.5, 16, 47.4, 0.4);
addFence(-28, -0.5, 0.4, 33.4);
addFence(19, -0.5, 0.4, 33.4);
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
addTree(-15, -13, 1.25); addTree(15.5, -12, 1.1); addTree(-15.5, 12, 1.3); addTree(15, 12.5, 1.1); addTree(-3, -14, 1.0); addTree(-24.5, -12.5, 1.2); addTree(-24.5, 12, 1.1);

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
const HW = HOUSE.x1 - HOUSE.x0, HD = HOUSE.z1 - HOUSE.z0, HCX = (HOUSE.x0 + HOUSE.x1) / 2;
plane(HW, HD, std({ map: tex(256, drawWood, 19, 11), roughness: 0.78, metalness: 0.04 }), HCX, 0, 0);
const floorMats = {
  tile: (w, d) => std({ map: tex(256, drawTerrazzo, w / 2.4, d / 2.4), roughness: 0.62, metalness: 0.06 }),
  bath: (w, d) => std({ map: tex(256, drawBathTile, w / 1.6, d / 1.6), roughness: 0.4 }),
  stone: (w, d) => std({ map: tex(256, drawStone, w / 2, d / 2), roughness: 0.84 }),
  tatami: (w, d) => std({ map: tex(256, drawTatami, w / 1.8, d / 1.8), roughness: 0.9 }),
};
{
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HW, HD), M.ceil);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(HCX, HOUSE.h, 0);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(HW + 1.8, 0.4, HD + 1.8), M.roof);
  roof.position.set(HCX, HOUSE.h + 0.22, 0);
  scene.add(ceil, roof);
}

for (const r of ROOMS) {
  const [x0, x1, z0, z1] = r.rect;
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  if (floorMats[r.floor]) plane(w, d, floorMats[r.floor](w, d), cx, 0.006, cz);
  // 每間一盞吸頂燈
  const light = new THREE.PointLight(r.tint, 1.5, Math.max(w, d) * 1.5 + 4, 1.15);
  light.position.set(cx, HOUSE.h - 0.4, cz);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfff3d1 }));
  bulb.position.set(cx, HOUSE.h - 0.14, cz);
  scene.add(light, bulb);
  roomLights[r.id] = { light, bulb, base: 1.5, day: 1.5, night: 1.3, on: true };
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
export const pc = { mat: null };
{
  fb(1.5, -8.6, 2.4, 0.5, 0.5, M.darkWood);
  tv.mat = std({ color: 0x0f172a, emissive: 0x60a5fa, emissiveIntensity: 0, roughness: 0.3 });
  tv.screen = deco(new THREE.BoxGeometry(1.7, 0.95, 0.07), tv.mat, 1.5, 1.2, -8.72);
  deco(new THREE.BoxGeometry(0.3, 0.24, 0.12), M.dark, 1.5, 0.62, -8.7);
  interactables.push({ kind: 'tv', obj: tv.screen, name: '電視', r: 2.6, y: 0 });
  // 沙發（面向北邊的電視）
  fb(1.5, -4.55, 2.6, 0.45, 0.95, M.cloth);
  fb(1.5, -4.15, 2.6, 0.5, 0.22, M.cloth, { y: 0.45, col: false, shadow: false });
  for (const dx of [-1.2, 1.2]) fb(1.5 + dx, -4.55, 0.2, 0.25, 0.95, M.cloth, { y: 0.45, col: false, shadow: false });
  fb(1.5, -6.6, 1.2, 0.4, 0.7, M.lightWood);
  rug(1.5, -6.2, 4.0, 3.2, 0xb99d7c);
  const teapot = deco(new THREE.SphereGeometry(0.085, 10, 10), col(0x7c2d12, { roughness: 0.45 }), 1.25, 0.48, -6.6);
  teapot.scale.y = 0.85;
  registerProp(teapot, '🫖 茶壺', 0.08);
  registerProp(deco(new THREE.CylinderGeometry(0.035, 0.028, 0.055, 8), col(0xfef3c7), 1.7, 0.43, -6.5), '🍵 茶杯', 0.04);
  registerProp(vase(2.3, 0.5, -8.6, 0x0d9488, 0xfde047, 0.9), '🏺 花瓶', 0.02);
  // 神明廳（西牆，面向東）
  fb(-4.5, -7.3, 0.75, 1.05, 1.9, M.redWood);
  const idol = deco(new THREE.CylinderGeometry(0.1, 0.16, 0.42, 10), col(0xfbbf24, { metalness: 0.6, roughness: 0.3 }), -4.6, 1.26, -7.3);
  idol.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), col(0xfde68a, { metalness: 0.5 })).translateY(0.3));
  deco(new THREE.CylinderGeometry(0.11, 0.08, 0.12, 10), M.brass, -4.3, 1.11, -7.3);
  for (const dz of [-0.65, 0.65]) {
    const lamp = deco(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff5a36 }), -4.5, 1.2, -7.3 + dz);
    lamp.scale.y = 1.4;
  }
  const shrineGlow = new THREE.PointLight(0xff7043, 0.5, 4.5, 1.6);
  shrineGlow.position.set(-4.0, 1.5, -7.3);
  scene.add(shrineGlow);
  frame(-4.86, 2.25, -7.3, 1.2, 0.5, Math.PI / 2, 0xb91c1c);
  deco(new THREE.CylinderGeometry(0.33, 0.36, 0.1, 18), col(0xb45309, { roughness: 0.95 }), POI.shrineSeat.x, 0.05, POI.shrineSeat.z);   // 蒲團
  plant(5.4, -2.1, 1.1);
  // 落地燈
  deco(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), M.dark, 3.35, 0.75, -4.35);
  deco(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 10), std({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 0.5 }), 3.35, 1.6, -4.35);
  addSolid(3.35, -4.35, 0.3, 0.3);
  frame(4.2, 2.0, -8.86, 0.7, 0.9, 0, 0xd97706);
  // 麻將桌（客廳西側，四張圓凳）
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
  // 鞋櫃靠南牆（不擋東窗），上方掛鏡子
  hideSpot(fb(10.6, -5.42, 1.7, 1.0, 0.5, M.wood), '鞋櫃後面');
  registerProp(deco(new THREE.CylinderGeometry(0.13, 0.11, 0.035, 12), M.brass, 11.0, 1.02, -5.42), '🔑 鑰匙盤', 0.03);
  vase(10.1, 1.0, -5.42, 0x2563eb, 0xffffff, 0.85);
  const mirror = new THREE.Group();
  mirror.position.set(10.6, 1.9, -5.14); mirror.rotation.y = Math.PI;
  mirror.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, 0.04), M.wood));
  const mg = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.88), std({ color: 0xe0f2fe, metalness: 0.85, roughness: 0.15 }));
  mg.position.z = 0.025;
  mirror.add(mg);
  scene.add(mirror);
  plant(6.55, -5.5, 1.0);
  fb(11.55, -8.4, 0.5, 0.45, 0.8, M.lightWood);   // 穿鞋椅
  rug(9, -8.0, 1.6, 1.0, 0x7f1d1d);
}

// ---------- 浴室 ----------
{
  hideSpot(fb(11.35, -3.3, 0.95, 0.58, 2.3, M.white), '浴缸裡');
  fb(6.6, -4.3, 0.55, 0.42, 0.7, M.white);
  fb(6.6, -4.72, 0.5, 0.5, 0.18, M.white, { y: 0.42, col: false, shadow: false });
  fb(6.55, -2.3, 0.5, 0.85, 0.75, M.white);
  deco(new THREE.BoxGeometry(0.04, 0.7, 0.6), std({ color: 0xe0f2fe, metalness: 0.85, roughness: 0.15 }), 6.15, 1.6, -2.3);
}

// ---------- 書房 ----------
{
  fb(-11.4, -6.0, 0.9, 0.76, 2.0, M.wood);
  fb(-10.45, -6.0, 0.5, 0.48, 0.5, col(0x334155), { col: false });
  // 書櫃
  hideSpot(fb(-7.0, -8.65, 2.4, 2.2, 0.45, M.darkWood), '書櫃縫隙');
  const bookCols = [0x1d4ed8, 0xb91c1c, 0x15803d, 0xca8a04, 0x7c3aed];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
    deco(new THREE.BoxGeometry(0.16, 0.42, 0.06), col(bookCols[(i + row) % 5], { roughness: 0.8 }), -8.0 + i * 0.25, 0.5 + row * 0.62, -8.4);
  }
  // 抽屜櫃（貴重物品）
  fb(-11.55, -3.0, 0.6, 1.0, 1.2, M.lightWood);
  for (const dy of [0.3, 0.62]) deco(new THREE.BoxGeometry(0.03, 0.04, 0.3), M.brass, -11.24, dy, -3.0);
  rug(-8.6, -5.2, 3.0, 2.4, 0x64748b);
  registerProp(deco(new THREE.BoxGeometry(0.26, 0.05, 0.19), col(0xb91c1c, { roughness: 0.8 }), -11.5, 1.03, -2.75), '📕 精裝書', 0.03);
  const lampShade = deco(new THREE.CylinderGeometry(0.09, 0.14, 0.16, 10), std({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 0.4 }), -11.55, 0.98, -5.15);
  lampShade.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.2, 6), M.dark).translateY(-0.16));
  frame(-11.86, 2.0, -3.0, 0.8, 0.6, Math.PI / 2, 0x10b981);
  plant(-11.45, -8.45, 1.0);
  // 桌上的電腦（面向東邊的椅子）
  pc.mat = std({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0, roughness: 0.3 });
  const monitor = deco(new THREE.BoxGeometry(0.05, 0.4, 0.66), M.dark, -11.6, 1.1, -6.5);
  const pcScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.34), pc.mat);
  pcScreen.rotation.y = Math.PI / 2; pcScreen.position.x = 0.03;
  monitor.add(pcScreen);
  deco(new THREE.BoxGeometry(0.06, 0.14, 0.08), M.dark, -11.62, 0.83, -6.5);
  deco(new THREE.BoxGeometry(0.2, 0.02, 0.26), M.dark, -11.6, 0.77, -6.5);
  deco(new THREE.BoxGeometry(0.16, 0.02, 0.46), col(0x334155), -11.2, 0.77, -6.5);
  deco(new THREE.BoxGeometry(0.1, 0.03, 0.06), col(0x334155), -11.2, 0.775, -6.1);
  interactables.push({ kind: 'pc', obj: monitor, name: '🖥️ 電腦', r: 2.0 });
  // 攤開的書
  const openBook = new THREE.Group();
  openBook.position.set(-11.25, 0.775, -5.55);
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
  fb(-10.9, 6.2, 2.1, 0.42, 1.7, M.cream);
  fb(-10.9, 6.2, 2.0, 0.1, 1.6, col(0x93c5fd, { roughness: 0.9 }), { y: 0.42, col: false, shadow: false });
  fb(-11.85, 6.2, 0.14, 0.95, 1.8, M.wood, { col: false, shadow: false });
  deco(new THREE.BoxGeometry(0.45, 0.12, 1.1), M.white, -11.4, 0.58, 6.2);
  fb(-11.6, 4.95, 0.5, 0.5, 0.5, M.wood);
  fb(-11.6, 7.45, 0.5, 0.5, 0.5, M.wood);
  registerProp(deco(new THREE.BoxGeometry(0.14, 0.1, 0.08), col(0xef4444), -11.6, 0.55, 4.95), '⏰ 鬧鐘', 0.05);
  deco(new THREE.CylinderGeometry(0.1, 0.14, 0.16, 10), std({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 0.4 }), -11.6, 0.68, 7.45);
  hideSpot(fb(-6.2, 8.6, 2.4, 2.2, 0.6, M.darkWood), '主臥衣櫃');               // 衣櫃（避開南窗）
  fb(-4.42, 4.5, 0.5, 0.9, 1.4, M.lightWood);               // 梳妝櫃（貴重物品）
  for (const dz of [-0.35, 0.35]) deco(new THREE.BoxGeometry(0.03, 0.04, 0.3), M.brass, -4.68, 0.55, 4.5 + dz);
  registerProp(deco(new THREE.BoxGeometry(0.2, 0.12, 0.14), col(0x7c2d12, { roughness: 0.5 }), -4.42, 0.96, 4.5), '💍 珠寶盒', 0.06);
  rug(-8.6, 6.2, 2.0, 2.6, 0x94a3b8);
  frame(-10.5, 2.0, 1.14, 1.0, 0.7, 0, 0xf472b6);
  plant(-11.4, 1.6, 1.0);
}

// ---------- 餐廳廚房（含地基主矮桌） ----------
export const altarGroup = new THREE.Group();
export const smoke = [];
{
  // 餐桌與四張椅子
  fb(0.2, 4.6, 1.8, 0.06, 1.0, M.wood, { y: 0.72, col: false, shadow: false });
  for (const [dx, dz] of [[-0.8, -0.4], [0.8, -0.4], [-0.8, 0.4], [0.8, 0.4]]) {
    deco(new THREE.BoxGeometry(0.07, 0.72, 0.07), M.darkWood, 0.2 + dx, 0.36, 4.6 + dz);
  }
  for (const [dx, dz] of [[-0.45, -0.78], [0.45, -0.78], [-0.45, 0.78], [0.45, 0.78]]) {
    fb(0.2 + dx, 4.6 + dz, 0.4, 0.45, 0.4, M.lightWood, { col: false, shadow: false });
  }
  addSolid(0.2, 4.6, 1.8, 1.96);
  addShadow(scene, 0.2, 4.6, 2.6, 2.6);
  // 一碗白飯（孤魂野鬼的心願道具）
  const bowl = new THREE.Group();
  bowl.position.set(-0.3, 0.78, 4.5);
  bowl.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.08, 12), col(0x1d4ed8, { roughness: 0.4 })).translateY(0.04));
  const riceTop = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), M.white);
  riceTop.position.y = 0.08; riceTop.scale.y = 0.6;
  bowl.add(riceTop);
  scene.add(bowl);
  registerProp(bowl, '🍚 白飯', 0.02, 'rice');
  const fruit = new THREE.Group();
  fruit.position.set(0.6, 0.78, 4.7);
  fruit.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.11, 0.08, 12), col(0xfff7ed)).translateY(0.04));
  for (const [fx, fz, fc] of [[-0.06, 0.02, 0xf97316], [0.06, 0.01, 0xef4444], [0, -0.05, 0x84cc16]]) {
    const fr = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), col(fc));
    fr.position.set(fx, 0.1, fz);
    fruit.add(fr);
  }
  scene.add(fruit);
  registerProp(fruit, '🍊 水果盤', 0.02);
  // 流理台、瓦斯爐、水槽、電鍋、冰箱
  fb(-0.5, 8.6, 6.0, 0.9, 0.65, M.cream);
  fb(-0.5, 8.6, 6.05, 0.05, 0.7, col(0x44403c, { roughness: 0.4 }), { y: 0.9, col: false, shadow: false });
  deco(new THREE.BoxGeometry(0.8, 0.05, 0.5), M.dark, -2.2, 0.975, 8.6);
  deco(new THREE.BoxGeometry(0.7, 0.04, 0.45), M.metal, 0.9, 0.97, 8.6);
  const cooker = deco(new THREE.CylinderGeometry(0.17, 0.18, 0.2, 12), col(0x16a34a, { roughness: 0.35 }), -0.6, 1.06, 8.6);
  cooker.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.metal).translateY(0.09));
  hideSpot(fb(3.2, 8.5, 0.8, 1.9, 0.8, col(0xe2e8f0, { roughness: 0.35, metalness: 0.2 })), '冰箱旁邊');
  // 上方吊櫃
  fb(-2.0, 8.72, 2.8, 0.7, 0.4, M.cream, { y: 1.9, col: false, shadow: false });
  frame(-3.86, 2.0, 4.6, 0.8, 0.6, Math.PI / 2, 0xf59e0b);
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
  for (const [sx, sy, sz] of [[POI.altar.x + 0.1, 0.9, POI.altar.z], [-4.3, 1.2, -7.3]]) {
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
  hideSpot(fb(11.45, 2.1, 0.75, 0.95, 0.75, M.white), '洗衣機後面');
  deco(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 16), M.dark, 11.05, 0.55, 2.1).rotation.z = Math.PI / 2;
  // 吸塵器（打掃必備，放在洗衣機旁；原點在地面，吸頭朝 -Z）
  const vac = new THREE.Group();
  vac.position.set(11.4, 0, 3.2); vac.rotation.y = Math.PI / 2;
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
  rack.position.set(11.2, 0, 6.4); rack.rotation.y = Math.PI / 2;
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
  addSolid(11.2, 6.4, 0.3, 1.9);
  plant(6.6, 8.3, 1.0, 0x7c2d12);
  plant(11.4, 8.4, 0.9);
}
// ---------- 客房 ----------
{
  fb(-19.9, -6.4, 1.3, 0.42, 2.1, M.cream);
  fb(-19.9, -6.4, 1.2, 0.1, 2.0, col(0xa7f3d0, { roughness: 0.9 }), { y: 0.42, col: false, shadow: false });
  deco(new THREE.BoxGeometry(0.9, 0.12, 0.45), M.white, -19.9, 0.58, -7.15);
  fb(-20.5, -4.9, 0.5, 0.5, 0.5, M.wood);
  hideSpot(fb(-13.6, -8.6, 2.0, 2.2, 0.6, M.darkWood), '客房衣櫃');
  fb(-12.5, -4.2, 0.6, 0.76, 1.6, M.lightWood);
  registerProp(deco(new THREE.BoxGeometry(0.22, 0.05, 0.16), col(0x15803d, { roughness: 0.8 }), -12.5, 0.79, -4.2), '📗 舊相簿', 0.03);
  rug(-16.5, -5.4, 2.6, 2.0, 0x9a8c6c);
  frame(-12.14, 2.0, -6.6, 0.8, 0.6, -Math.PI / 2, 0x38bdf8);
  plant(-20.4, -2.1, 1.0);
}

// ---------- 和室 ----------
{
  fb(-14.5, 5.6, 1.3, 0.34, 0.8, M.wood);
  for (const [dx, dz] of [[-1.0, 0], [1.0, 0], [0, -0.75], [0, 0.75]]) {
    fb(-14.5 + dx, 5.6 + dz, 0.5, 0.08, 0.5, col(0x7c2d12, { roughness: 0.95 }), { col: false, shadow: false });
  }
  const pot = deco(new THREE.SphereGeometry(0.09, 10, 10), col(0x1f2937, { roughness: 0.4 }), -14.5, 0.42, 5.6);
  pot.scale.y = 0.8;
  registerProp(pot, '🍶 茶具', 0.08);
  hideSpot(fb(-12.45, 6.6, 0.6, 2.0, 2.2, M.lightWood), '和室壁櫥');
  frame(-16.86, 1.9, 5.2, 0.6, 1.1, Math.PI / 2, 0xf5f0e6);
  plant(-16.5, 8.4, 1.0, 0x1f2937);
}

// ---------- 儲藏室 ----------
{
  fb(-20.55, 5.2, 0.6, 1.9, 4.6, M.wood);
  for (const [z, c] of [[3.6, 0xb45309], [4.8, 0x475569], [6.0, 0xc8a06a], [7.0, 0x7c2d12]]) {
    deco(new THREE.BoxGeometry(0.5, 0.36, 0.7), col(c, { roughness: 0.9 }), -20.5, 2.08, z);
  }
  hideSpot(fb(-17.75, 8.1, 1.0, 0.9, 1.2, col(0xc8a06a, { roughness: 0.9 })), '紙箱堆後面');
  fb(-17.7, 6.8, 0.7, 0.5, 0.7, col(0xb8905a, { roughness: 0.9 }));
  fb(-17.45, 2.2, 0.4, 1.3, 0.5, M.metal);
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
    r.light.intensity = off ? 0 : r.base;
    r.bulb.material.color.setHex(off ? 0x2b2a26 : 0xfff3d1);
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
for (const z of [-8.84, 8.84]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.8, 0.02), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
  m.position.set(9, 1.55, z);
  const ink = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.03), new THREE.MeshBasicMaterial({ color: 0xb91c1c }));
  m.add(ink);
  m.visible = false;
  scene.add(m);
  seals.push(m);
}
export function setSeal(on) { for (const m of seals) m.visible = on; }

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
