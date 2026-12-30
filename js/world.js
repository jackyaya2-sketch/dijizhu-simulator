// 世界：場景、資料驅動的房屋格局、門、家具、可互動物件。
// 要改隔間只需調整下方 ROOMS 與 WALLS 兩張表，牆、門、碰撞與尋路都會自動重建；
// 光線是事先算好的，所以改了格局、窗戶、燈或家具之後，要重新執行 tools/bake（見那裡的說明）。
import { THREE, state, player, SFX, clamp, pick, disposeTree } from './core.js';
import { T } from './i18n.js';
import { mobileProfile, mobileScale } from './mobile-render.js';
import { buildGrid } from './nav.js';
import { Kit, P, mt, dye, tone, rb, soft, lathe, cyl, ball, tube, sheet, PIC, SPECK, CLOTH, WOOD } from './kit.js';
import * as F0 from './models.js';
import * as B0 from './build.js';
import * as D0 from './decor.js';
import { named, labelOf } from './names.js';
import { G, makeEnv, material, live, liveDouble } from './shade.js';
import {
  initStage, piece, place, hang, addWall, addFlat, buildStage, addFade, linkDoors, fadeOccluders, requestLight, loadLight, zoneGroup, taken, pending,
  floorMats, plaster, ceilMat, rugMat, liveArt, OPEN_ROOMS, OUT,
} from './stage.js';
import { SKY, makeSky, skyDome, paneMat, screenMat, shaftMat, glow, glowCtl, buildGlows, Puffs, Sparks } from './fx.js';
import { RUG, SIGN, paint } from './art.js';
export { fadeOccluders };
const F = named(F0), B = named(B0), D = named(D0);
// ====================================================================
// 格局資料（單位：公尺；北 = -Z，大門在北側）
// ====================================================================
export const HOUSE = { x0: -33.5, x1: 13.25, z0: -9, z1: 16.5, h: 3.3, t: 0.24 };

// 客廳、餐廳廚房、玄關連成一個沒有牆的大空間，只靠地板、矮櫃和家具分區；有門的房間在西側和東側。
// more：同一區另外包含的範圍（客廳還包含浴室、後陽台門外那一塊）。lamps：天花板燈籠的位置。
export const ROOMS = [
  { id: 'guest',   name: '客房',     rect: [-33.5, -20.75, -9, 1.6],    floor: 'wood',  sw: [-25.9, 1.44], lamps: [[-30.3, -5.8], [-24, -5.8], [-30.3, -1.2], [-24, -1.2]] },
  { id: 'study',   name: '書房',     rect: [-20.75, -10.75, -9, 1.6],   floor: 'wood',  sw: [-15.4, 1.44], lamps: [[-18.2, -6], [-13.3, -6], [-18.2, -1.3], [-13.3, -1.3]] },
  { id: 'living',  name: '客廳',     rect: [-10.75, 4.75, -9, 5.15], more: [[4.75, 13.25, 1.6, 5.15]], floor: 'tile', sw: [3.9, -8.84], lamps: [[-7, -5.6], [-1.6, -5.6], [2.9, -5.6], [-7, 1.9], [-1.6, 1.9], [2.9, 1.9], [9, 3.4]] },
  { id: 'entry',   name: '玄關',     rect: [4.75, 13.25, -9, -3.25],    floor: 'tile',  sw: [6.6, -3.41], lamps: [[7, -6.1], [11, -6.1]] },
  { id: 'bath',    name: '浴室',     rect: [4.75, 13.25, -3.25, 1.6],   floor: 'bath',  sw: [10.3, 1.44], lamps: [[7.2, -0.8], [10.9, -0.8]] },
  { id: 'hall',    name: '走廊',     rect: [-33.5, -10.75, 1.6, 5.15],  floor: 'tile',  sw: [-12, 4.99], lamps: [[-30.5, 3.4], [-25, 3.4], [-19.5, 3.4], [-14, 3.4]] },
  { id: 'storage', name: '儲藏室',   rect: [-33.5, -27.75, 5.15, 16.5], floor: 'stone', sw: [-29.5, 5.31], lamps: [[-30.6, 8], [-30.6, 13.4]] },
  { id: 'tea',     name: '和室',     rect: [-27.75, -20.75, 5.15, 16.5], floor: 'tatami', sw: [-23.1, 5.31], lamps: [[-24.2, 8], [-24.2, 13.4]] },
  { id: 'bedroom', name: '主臥室',   rect: [-20.75, -9.25, 5.15, 16.5], floor: 'wood',  sw: [-13.8, 5.31], lamps: [[-17.6, 8], [-12.4, 8], [-17.6, 13.6], [-12.4, 13.6]] },
  { id: 'kitchen', name: '餐廳廚房', rect: [-9.25, 4.75, 5.15, 16.5],   floor: 'tile',  sw: [2.0, 16.34], lamps: [[-6, 8.2], [1, 8.2], [1.2, 13.4]] },
  { id: 'balcony', name: '後陽台',   rect: [4.75, 13.25, 5.15, 16.5],   floor: 'stone', sw: [10.3, 5.31], lamps: [[9, 8], [9, 13.6]] },
];

// a:'z' = 牆在固定 Z、沿 X 延伸；a:'x' = 牆在固定 X、沿 Z 延伸。
// gaps：c=開口中心、w=寬度、door=有門扇（人要等門開了才過得去；靈體不管牆還是門都直接穿過）。
const WALLS = [
  { a: 'z', at: -9, from: -33.5, to: 13.25, ext: true, gaps: [{ c: 9, w: 1.6, door: 'front' }], windows: [{ c: -27.8, w: 2.2 }, { c: -18.6, w: 2.0 }, { c: -6, w: 2.6, h: 1.25 }] },
  { a: 'z', at: 16.5, from: -33.5, to: 13.25, ext: true, gaps: [{ c: 9, w: 1.4, door: 'back' }], windows: [{ c: -24.2, w: 2.4, h: 1.5, y: 1.5, shoji: true }, { c: -17.9, w: 1.9 }, { c: -14.7 }, { c: -4 }, { c: 0.3 }] },
  { a: 'x', at: -33.5, from: -9, to: 16.5, ext: true, windows: [{ c: -3, w: 1.9 }, { c: 3.4, w: 1.4 }, { c: 10.8, w: 0.9, h: 0.55, y: 2.6 }] },
  { a: 'x', at: 13.25, from: -9, to: 16.5, ext: true, windows: [{ c: -6.2 }, { c: 3.4, w: 2.0 }, { c: 10.8, w: 3.2, h: 1.4, y: 1.75 }, { c: -0.9, w: 0.9, h: 0.55, y: 2.45, frost: true }] },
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
const lightFiles = requestLight();
export const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xcfe3ee, 0.008);

// 用容器尺寸而不是 window.innerWidth：iPhone 頁面被放大時 innerWidth 會變小
export const view = { w: wrap.clientWidth || window.innerWidth, h: wrap.clientHeight || window.innerHeight };
export const camera = new THREE.PerspectiveCamera(68, view.w / view.h, 0.1, 160);
const phone = mobileProfile(navigator, matchMedia('(pointer: coarse)').matches);
const scale = phone && mobileScale(phone);
export const renderer = new THREE.WebGLRenderer({ antialias: phone?.antialias ?? true, powerPreference: 'high-performance' });
// 電腦螢幕通常一格就是一點：畫細一點再縮回來，線條更乾淨。總點數有上限，跑不動時 easeLoad 會調回來
const fine = window.devicePixelRatio < 1.5 && matchMedia('(pointer: fine)').matches;
function fitCanvas() {
  if (scale) {
    renderer.setDrawingBufferSize(view.w, view.h, scale.resize(view.w, view.h, window.devicePixelRatio));
  } else {
    renderer.setSize(view.w, view.h);
  }
}
if (!scale) renderer.setPixelRatio(fine ? clamp(Math.sqrt(5e6 / (view.w * view.h)), window.devicePixelRatio, 1.5) : Math.min(window.devicePixelRatio, 2));
fitCanvas();
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.17;
wrap.appendChild(renderer.domElement);
// 跑不動時自動降一點清晰度：兩秒平均不到 40 格（畫細的電腦是 52 格）就降一級；降了沒有變快（例如省電模式固定 30 格）就改回原本的清晰度
const ease = { on: true, sum: 0, n: 0, before: 0, back: 0 };
export function easeLoad(ms) {
  if (scale) {
    const ratio = scale.sample(document.hidden || state.paused || state.gameOver ? 0 : ms);
    if (ratio !== renderer.getPixelRatio()) renderer.setDrawingBufferSize(view.w, view.h, ratio);
    return;
  }
  if (!ease.on || ms > 250 || document.hidden || performance.now() < 5000) { ease.sum = ease.n = 0; return; }
  ease.sum += ms; ease.n++;
  if (ease.sum < 2000) return;
  const avg = ease.sum / ease.n, now = renderer.getPixelRatio();
  ease.sum = ease.n = 0;
  if (ease.before) {
    if (avg > ease.before * 0.93) { renderer.setPixelRatio(ease.back); ease.on = false; return; }
    ease.before = 0;
  }
  if (avg > (fine ? 19 : 25) && now > 1) { ease.before = avg; ease.back = now; renderer.setPixelRatio(Math.max(1, now * 0.7)); }
}
let resizing;
new ResizeObserver(() => {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  if (!w || !h || (w === view.w && h === view.h)) return;
  const toolbar = scale && w === view.w && (w > h) === (view.w > view.h);
  view.w = w; view.h = h;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // 內建瀏覽器伸縮工具列時，鏡頭立刻跟上，等尺寸穩定再分配畫布。轉向照常立即生效。
  clearTimeout(resizing);
  if (toolbar) resizing = setTimeout(fitCanvas, 140);
  else fitCanvas();
}).observe(wrap);
makeEnv(renderer);
makeSky(renderer, phone?.skyWidth);

// 每間房的燈。大空間（客廳、玄關、廚房、走廊）沒有牆，四組燈會互相照到，所以分開算
export const roomLights = {};
const OPEN = ['living', 'entry', 'kitchen', 'hall'];
const idxOf = {};
ROOMS.forEach((r, i) => {
  roomLights[r.id] = { i, on: true };
  idxOf[r.id] = i;
  if (OPEN.includes(r.id)) OPEN_ROOMS.add(i);
});
{
  let n = 0;
  ROOMS.forEach((r, i) => { for (const [x0, x1, z0, z1] of [r.rect, ...(r.more || [])]) { G.uRects.value[n].set(x0, x1, z0, z1); G.uRectRoom.value[n++] = i; } });
}
// 白天和晚上的光：day 天光、sun 陽光（月光）、amb 四周的微光、lamp 燈的亮度
const DAY = { day: [0.72, 0.73, 0.72], sun: [0.8, 0.72, 0.56], amb: [0.235, 0.232, 0.225], fog: [0.81, 0.9, 0.95], lamp: 0.3, out: 0.12 };
const NIGHT = { day: [0.1, 0.1, 0.32], sun: [0.2, 0.22, 0.6], amb: [0.08, 0.075, 0.17], fog: [0.09, 0.09, 0.24], lamp: 0.6, out: 1 };
const NAP = { day: [0.085, 0.03, 0.29], sun: [0.17, 0.08, 0.52], amb: [0.062, 0.025, 0.15], fog: [0.05, 0.018, 0.12] };   // 主人睡著、全屋關燈：整間屋子只剩紫色
const LAMP_DAY = [1, 0.95, 0.86], LAMP_NIGHT = [1, 0.85, 0.58];   // 燈光的顏色：白天淡、晚上暖
let nightK = 0, nightTo = 0, napK = 0, napTo = 0;
const mixTo = (c, a, b, k) => c.setRGB(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
function applySky() {
  const k = nightK, dusk = Math.sin(k * Math.PI) * 0.5;
  mixTo(G.uDayCol.value, DAY.day, NIGHT.day, k); mixTo(G.uSunCol.value, DAY.sun, NIGHT.sun, k); mixTo(G.uAmbCol.value, DAY.amb, NIGHT.amb, k); mixTo(G.uLampCol.value, LAMP_DAY, LAMP_NIGHT, k); mixTo(G.uFogCol.value, DAY.fog, NIGHT.fog, k);
  G.uDayCol.value.r *= 1 + dusk * 0.5; G.uDayCol.value.b *= 1 - dusk * 0.5; G.uSunCol.value.b *= 1 - dusk;   // 天黑前後有一點夕陽色
  // 屋裡的光：主人睡著時換成紫色。白天睡（夜貓族）等於拉上窗簾，還是透一點光
  const n = napK * napK * (3 - 2 * napK), nd = n * (0.86 + 0.14 * k);
  G.uInDay.value.copy(G.uDayCol.value).lerp(NAPC.day, nd); G.uInSun.value.copy(G.uSunCol.value).lerp(NAPC.sun, nd); G.uInAmb.value.copy(G.uAmbCol.value).lerp(NAPC.amb, nd); G.uFogCol.value.lerp(NAPC.fog, n * k);
  glowCtl.uNap.value = n; glowCtl.uShut.value = Math.max(k, n);
  if (stormK > 0) {   // 颱風：天色壓暗、遠處灰濛濛；bolt＝閃電那一瞬間
    const dim = 1 - 0.42 * stormK * (1 - k * 0.6);
    G.uDayCol.value.multiplyScalar(dim); G.uSunCol.value.multiplyScalar(dim * (1 - 0.35 * stormK)); G.uInDay.value.multiplyScalar(dim); G.uInSun.value.multiplyScalar(dim);
    G.uFogCol.value.lerp(k > 0.5 ? GALE_N : GALE, stormK * 0.75);
    if (bolt > 0) { const b = bolt * bolt; G.uDayCol.value.lerp(BOLT, b * 0.8); G.uInDay.value.lerp(BOLT, b * 0.75); G.uInSun.value.lerp(BOLT, b); G.uFogCol.value.lerp(BOLT, b * 0.5); }
  }
  G.uFogDen.value = 0.006 + stormK * 0.02;
  scene.fog.color.copy(G.uFogCol.value); scene.fog.density = G.uFogDen.value;
  SKY.uNight.value = k;
}
let stormK = 0, stormTo = 0, bolt = 0;
const GALE = new THREE.Color(0.42, 0.47, 0.52), GALE_N = new THREE.Color(0.07, 0.085, 0.15), BOLT = new THREE.Color(1.5, 1.7, 2.3);
// 颱風：on＝慢慢變天；strike＝打一道閃電
export function setStorm(on, now = false) { stormTo = on ? 1 : 0; if (now) { stormK = stormTo; applySky(); } }
export function strike(k = 1) { bolt = k; applySky(); }
export const stormLevel = () => stormK;
const NAPC = Object.fromEntries(Object.entries(NAP).map(([n, c]) => [n, new THREE.Color(...c)]));
// now：馬上切換；平常會花三秒慢慢變亮、變暗
export function setDayNight(isNight, now = false) {
  nightTo = isNight ? 1 : 0;
  if (now || !started) nightK = nightTo;
  applySky();
}
let started = false;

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
// 家具合成一個大網格之後，要能點、能互動的東西另外放一個看不見的方塊（點得到、走近也對得準）
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
function hit(x, y, z, w, h, d) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat);
  box.position.set(x, y, z);
  scene.add(box);
  return box;
}
function hideSpot(x, z, w, h, d, name) {
  const entry = { kind: 'hide', obj: hit(x, h / 2, z, w, h, d), name, r: 2.3 };
  interactables.push(entry);
  hideSpots.push({ x, z, name, entry });
}
// 可以坐或躺的地方。yaw＝坐下後面向哪裡，y＝椅面高度；lie 躺、zen 盤腿、rock 會搖、say 坐下時的自言自語
function seat(name, x, z, yaw, y, o = {}) {
  const entry = { kind: 'seat', obj: hit(x, y + 0.25, z, o.w || 0.8, 0.6, o.d || 0.8), name, r: 1.7, seat: { x, z, yaw, y, ...o } };
  interactables.push(entry);
  return entry;
}
export const doorWalkers = [];  // 每幀由 visitors.js、taoist.js 填入所有人的位置，門會為他們打開

const mkBox = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
function addSolid(x, z, w, d) { const b = mkBox(x, z, w, d); solid.push(b); return b; }
const hits = (x, z, r, b) => x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ;

// boxes：會擋住的東西。人和訪客用 solid（牆＋家具），地基主用 wallBoxes（家具直接穿過去），穿牆時傳 null
export function canStand(x, z, boxes = solid, r = 0.36) {
  if (x < -40.1 || x > 19.85 || z < -21.6 || z > 23.1) return false;
  for (const b of outerBoxes) if (hits(x, z, r, b)) return false;
  if (boxes) for (const b of boxes) if (hits(x, z, r, b)) return false;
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
const roomIdx = (x, z) => { const r = roomAt(x, z); return r ? idxOf[r.id] : OUT; };
const roomClass = i => (i === OUT ? 'out' : OPEN_ROOMS.has(i) ? 'open' : ROOMS[i].id);
initStage({ scene, roomIdx, roomClass });
const roomOf = (x, z) => { const i = roomIdx(x, z); return [i, i === OUT ? null : ROOMS[i].id]; };

// ====================================================================
// 牆、門、窗
// ====================================================================
const { h: H, t: T0 } = HOUSE;
export const PANES = [];                 // 每一扇窗（烘焙光線時天光從這裡進來）
const unit = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
// 陽光照進來的方向：每一面牆的窗戶各自取一個好看的斜角，屋外是另一個
export const SUNS = { n: unit(-0.35, -0.55, 0.76), e: unit(-0.76, -0.5, 0.4), s: unit(0.35, -0.5, -0.79), w: unit(0.8, -0.5, -0.3), out: unit(-0.44, -0.735, 0.515) };
const sided = material('live', { sided: true });
const wallBox = w => { const e = w.ext ? T0 / 2 : 0, along = w.a === 'z', a = w.from - e, b = w.to + e; return along ? { x0: a, x1: b, z0: w.at - T0 / 2, z1: w.at + T0 / 2 } : { x0: w.at - T0 / 2, x1: w.at + T0 / 2, z0: a, z1: b }; };
const WB = WALLS.map(wallBox), E9 = 1e-4;
const within = (b, x, z) => x > b.x0 + E9 && x < b.x1 - E9 && z > b.z0 + E9 && z < b.z1 - E9;
const curtainOf = { living: 0x8fd6d0, guest: 0xf7d67a, study: 0xb9c4cc, bedroom: 0xf9c2b2, hall: 0xf3efe6, entry: 0xf3efe6 };

function buildDoor(w, g) {
  const along = w.a === 'z', start = g.c - g.w / 2;
  const pivot = new THREE.Group();
  pivot.position.set(along ? start : w.at, 0, along ? w.at : start);
  const base = along ? 0 : -Math.PI / 2;
  pivot.rotation.y = base;
  const leaf = new THREE.Mesh(B.doorLeaf(g.door, g.w).geometry(), sided);
  pivot.add(leaf);
  if (g.door === 'back') {   // 後門上半截的玻璃
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(g.w - 0.28, 0.94), paneMat({ room: idxOf.balcony, frost: true }));
    pane.position.set(g.w / 2, 1.58, 0); pane.rotation.y = Math.PI;
    pivot.add(pane);
  }
  scene.add(pivot);
  pivot.updateMatrixWorld(true);
  addFade(pivot, new THREE.Box3(new THREE.Vector3(0, 0, -0.06), new THREE.Vector3(g.w, 2.2, 0.06)), pivot);
  const off = 0.4, a = along ? [g.c, w.at - off] : [w.at - off, g.c], b = along ? [g.c, w.at + off] : [w.at + off, g.c];
  doors.push({ x: along ? g.c : w.at, z: along ? w.at : g.c, along, half: g.w / 2, pivot, base, open: 0, wasOpen: false, cls: [roomClass(roomIdx(...a)), roomClass(roomIdx(...b))] });
}
WALLS.forEach((w, wi) => {
  const along = w.a === 'z', at = w.at, ext = w.ext ? T0 / 2 : 0;
  const pt = (s, off = 0) => (along ? [s, at + off] : [at + off, s]);
  const others = WALLS.map((o, j) => ({ o, j, b: WB[j] })).filter(q => q.j !== wi && q.o.a !== w.a);
  // 這一頭被哪面牆蓋住就從那面牆的表面開始畫；兩面牆互相蓋住（屋角）時由編號小的那面負責
  const covers = (q, s) => within(q.b, ...pt(s)) && !(within(WB[wi], ...(along ? [q.o.at, at] : [at, q.o.at])) && within(q.b, ...(along ? [q.o.at, at] : [at, q.o.at])) && wi < q.j);
  const cuts = others.filter(q => { const p = along ? [q.o.at, at] : [at, q.o.at]; return q.o.at > w.from + 0.2 && q.o.at < w.to - 0.2 && within({ x0: q.b.x0 - T0 / 2 - 0.02, x1: q.b.x1 + T0 / 2 + 0.02, z0: q.b.z0 - T0 / 2 - 0.02, z1: q.b.z1 + T0 / 2 + 0.02 }, ...p); }).map(q => q.o.at);
  const holes = (w.windows || []).map(({ c, w: ww = 1.7, h: wh = 1.1, y = 1.65, ...o }) => ({ a: c - ww / 2, b: c + ww / 2, y0: y - wh / 2, y1: y + wh / 2, c, ww, wh, y, ...o }));
  const piece = (a, b, y0, y1, door) => {
    const range = {};
    for (const s of [-1, 1]) {
      const r = [a, b], face = s * (T0 / 2 + 0.02);
      for (const q of others) {
        const lo = q.o.at - T0 / 2, hi = q.o.at + T0 / 2;
        if (covers(q, a + 0.003) || within(q.b, ...pt(a + 0.003, face))) r[0] = Math.max(r[0], hi);
        if (covers(q, b - 0.003) || within(q.b, ...pt(b - 0.003, face))) r[1] = Math.min(r[1], lo);
      }
      range[s] = r;
    }
    range.full = [a, b];
    const ends = door ? [0, 0] : [a, b].map((s, e) => { const p = pt(s + (e ? 0.02 : -0.02)); return (s === w.from - ext || s === w.to + ext) && !WB.some((q, j) => j !== wi && within(q, ...p)) ? 1 : 0; });
    const inHole = holes.filter(q => q.c > a && q.c < b && y0 < 0.1);
    const k = B.wallPiece({ along, at, range, y0, y1, T: T0, holes: inHole, roomOf, ends });
    const c = (a + b) / 2, sides = [-1, 1].map(s => roomClass(roomIdx(...pt(c, s * 0.4))));
    const p0 = pt(a, -T0 / 2), p1 = pt(b, T0 / 2);
    const seg = addWall(k, new THREE.Box3(new THREE.Vector3(p0[0], y0, p0[1]), new THREE.Vector3(p1[0], y1, p1[1])), sides);
    for (const q of inHole) {   // 窗框、窗花、窗簾、玻璃
      const ry = along ? (at < 0 ? 0 : Math.PI) : (at < 0 ? Math.PI / 2 : -Math.PI / 2), n = [Math.sin(ry), Math.cos(ry)], p = pt(q.c), room = roomIdx(p[0] + n[0] * 0.4, p[1] + n[1] * 0.4), id = ROOMS[room].id;
      hang(B.windowKit(q.ww, q.wh, T0), p[0], q.y, p[1], ry);
      if (q.shoji) hang(F.shojiScreen(q.ww + 0.3, 2.05), p[0] + n[0] * (T0 / 2 + 0.02), 0.1, p[1] + n[1] * (T0 / 2 + 0.02), ry);
      else if (curtainOf[id] && q.wh > 0.8) hang(B.curtains(q.ww, q.wh, curtainOf[id]), p[0], q.y, p[1], ry);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(q.ww, q.wh), paneMat({ room, frost: !!q.frost || !!q.shoji, ...(q.frost || q.shoji || q.wh < 0.8 ? {} : { w: q.ww, h: q.wh }) }));
      pane.position.set(p[0], q.y, p[1]); pane.rotation.y = ry; pane.updateMatrix(); pane.matrixAutoUpdate = false;
      seg.extra.push(pane);
      PANES.push({ x: p[0], y: q.y, z: p[1], ry, w: q.ww, h: q.wh, room, shoji: !!q.shoji });
      if (q.shoji) {   // 紙窗後面透著光
        const paper = new THREE.Mesh(new THREE.PlaneGeometry(q.ww + 0.24, 1.98), paneMat({ room, frost: true }));
        paper.position.set(p[0] + n[0] * (T0 / 2 + 0.03), 1.12, p[1] + n[1] * (T0 / 2 + 0.03)); paper.rotation.y = ry; paper.updateMatrix(); paper.matrixAutoUpdate = false;
        seg.extra.push(paper);
      }
    }
    if (door) { const p = pt(door.c); seg.decor.put(B.doorFrame(door.w, T0), p[0], 0, p[1], along ? 0 : Math.PI / 2); (seg.decor.rm ||= []); const v = seg.decor.p, front = i => (along ? v[i * 3 + 2] : v[i * 3]) - at; for (let i = seg.decor.rm.length; i < v.length / 3; i++) seg.decor.rm.push(roomIdx(...pt(door.c, front(i) < 0 ? -0.4 : 0.4))); taken.push(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(p[0], 1.2, p[1]), new THREE.Vector3(along ? door.w + 0.3 : 0.5, 2.5, along ? 0.5 : door.w + 0.3))); }
  };
  const span = (a, b) => {   // 兩個開口之間的牆：碰撞是一整塊，外觀在跟別的牆交界的地方分開
    if (b - a < 0.03) return;
    const b2 = along ? mkBox((a + b) / 2, at, b - a, T0) : mkBox(at, (a + b) / 2, T0, b - a);
    solid.push(b2); wallBoxes.push(b2);
    const s = [a, ...cuts.filter(c => c > a + 0.2 && c < b - 0.2).sort((p, q) => p - q), b];
    for (let i = 0; i < s.length - 1; i++) piece(s[i], s[i + 1], 0, H);
  };
  let cur = w.from - ext;
  for (const g of (w.gaps || []).slice().sort((p, q) => p.c - q.c)) {
    span(cur, g.c - g.w / 2);
    piece(g.c - g.w / 2, g.c + g.w / 2, 2.25, H, g);   // 門楣
    buildDoor(w, g);
    cur = g.c + g.w / 2;
  }
  span(cur, w.to + ext);
});
linkDoors(doors);

// 從 a 走到 b 會不會撞上還沒打開的門。人要等門開了才能過，靈體不用
export function doorShut(ax, az, bx, bz) {
  return doors.some(d => {
    if (d.open > 0.6) return false;
    const from = d.along ? az - d.z : ax - d.x, to = d.along ? bz - d.z : bx - d.x;
    if (Math.abs(d.along ? bx - d.x : bz - d.z) > d.half + 0.2) return false;
    return from * to <= 0 || (Math.abs(to) < 0.25 && Math.abs(to) < Math.abs(from));
  });
}
// 站在 a 看不看得到 b：牆和關著的門都會擋住
export function sightClear(ax, az, bx, bz) {
  return losClear(ax, az, bx, bz) && !doors.some(d => {
    if (d.open > 0.6) return false;
    const from = d.along ? az - d.z : ax - d.x, to = d.along ? bz - d.z : bx - d.x;
    if (from * to >= 0) return false;   // 兩個人在門的同一邊
    const k = from / (from - to), at = d.along ? ax + (bx - ax) * k - d.x : az + (bz - az) * k - d.z;
    return Math.abs(at) < d.half;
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
// 地板、地毯、天花板、樑、燈籠、開關
// ====================================================================
const UPV = [0, 0, 1], floorCharts = [];
export const LAMPS = [];                 // 每盞燈的位置和屬於哪一組（烘焙光線用）
const lanterns = [], pendants = [];
const beamGap = ([x0, x1, z0, z1]) => { const w = x1 - x0, d = z1 - z0, L = Math.max(w, d), n = Math.max(2, Math.round(L / 1.55)); return { alongX: w >= d, s0: w >= d ? x0 : z0, step: L / n }; };
ROOMS.forEach((r, i) => {
  const cls = roomClass(i), rects = [r.rect, ...(r.more || [])];
  const fk = new B.LKit(), ck = new B.LKit();
  for (const q of rects) {
    const [x0, x1, z0, z1] = q, w = x1 - x0, d = z1 - z0;
    const fc = B.chart([x0, 0, z0], [1, 0, 0], UPV, w, d, r.floor === 'stone' ? 0.045 : 0.034, i, 'floor'), us = B.floorScale[r.floor] ?? 1;
    fc.n = [0, 1, 0]; fc.rect = q;
    floorCharts.push(fc);
    fk.use(fc).quad([x0, 0, z0], [1, 0, 0], UPV, w, d, [0, 1, 0], B.floorMat[r.floor], x0, z0, us);
    const cc = B.chart([x0, H, z0], [1, 0, 0], UPV, w, d, 0.085, i, 'ceil');
    cc.n = [0, -1, 0];
    ck.use(cc).quad([x0, H, z0], [1, 0, 0], UPV, w, d, [0, -1, 0], r.id === 'tea' ? mt(0xb98d5c, 0.7, { d: 7 }) : mt(0xf8f6f0, 0.95, { d: PIC }), x0, z0, r.id === 'tea' ? 1 : 1 / 2.4);
  }
  addFlat(fk, floorMats[r.floor], cls); addFlat(ck, ceilMat, cls, 'ceil');
  // 燈籠：放在兩根樑中間
  for (const [lx, lz] of r.lamps) {
    const q = rects.find(p => inRect(lx, lz, p)), g = beamGap(q), s = g.alongX ? lx : lz, m = g.s0 + (Math.floor((s - g.s0) / g.step) + 0.5) * g.step;
    const x = g.alongX ? m : lx, z = g.alongX ? lz : m;
    lanterns.push([x, z]);
    LAMPS.push({ x, y: H - 0.21, z, r: 0.28, k: 1, room: i, group: OPEN.includes(r.id) ? r.id : 'main' });
    glow(x, H - 0.12, z, 1.3, 0xfff0d2, 0.2, { room: i });
  }
});
// 沒有牆的交界處，天花板上有一道粗樑
place(B.beams(H, [[4.75, -8.88, 4.75, -3.37], [-10.75, 1.72, -10.75, 5.03], [-9.13, 5.15, 4.63, 5.15], [4.75, 1.72, 4.75, 5.03]]), 0, 0, 0, { room: idxOf.living, zoneKey: 'beam-open', tall: false, free: true });
{
  for (const x of [-6.35, -4.45]) { pendants.push([x, 13.1]); LAMPS.push({ x, y: H - 1.02, z: 13.1, r: 0.1, k: 0.5, room: idxOf.kitchen, group: 'kitchen', down: true }); glow(x, H - 1.03, 13.1, 0.7, 0xffc27a, 0.22, { room: idxOf.kitchen }); }
  const make = (kit, list) => { const m = new THREE.InstancedMesh(kit.geometry(), live, list.length), o = new THREE.Object3D(); list.forEach(([x, z], i) => { o.position.set(x, H, z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; scene.add(m); return m; };
  make(F.lantern(0.08), lanterns); make(F.pendant(0.9), pendants);
}
// 地毯：貼在地板上，用地板的光。rug＝圖集裡的第幾張
const rugKits = {};
function rug(x, z, w, d, i, { turn = false, tint = 0xffffff } = {}) {
  const c = floorCharts.find(q => inRect(x, z, q.rect)), k = rugKits[c.room] ||= addFlat(new B.LKit(), rugMat, roomClass(c.room), 'rug');
  const [u, v, uw, vh] = RUG[i], b = k.p.length / 3, m = mt(tint, 0.97, { d: PIC });
  piece(k, labelOf('*rug'), new THREE.Box3(new THREE.Vector3(x - w / 2, 0.01, z - d / 2), new THREE.Vector3(x + w / 2, 0.02, z + d / 2)), { rug: true }, () => k.use(c).quad([x - w / 2, 0.012, z - d / 2], [1, 0, 0], UPV, w, d, [0, 1, 0], m));
  for (let q = 0; q < 4; q++) { const s = q % 2, t = q > 1 ? 1 : 0; k.u[(b + q) * 2] = u + (turn ? t : s) * uw; k.u[(b + q) * 2 + 1] = v + (turn ? s : t) * vh; }
}
// 電燈開關：白色面板，亮著時橘點、關著時綠點
const swRock = new THREE.InstancedMesh(F.switchRocker().geometry(), live, ROOMS.length), swDot = new THREE.InstancedMesh(new Kit().add(ball(0.014, 8, 6), mt(0xffffff, 0.4, { e: 1.1 })).geometry(), live, ROOMS.length);
function drawSwitch(r) {
  const o = new THREE.Object3D(), s = roomLights[r.id], c = new THREE.Color(s.on ? 0xf97316 : 0x4ade80);   // 關燈時亮綠點，暗中找得到開關
  o.position.set(r.sw[0], 1.3, s.wall + s.n * 0.036); o.rotation.set(s.on ? 0.16 : -0.16, s.n > 0 ? 0 : Math.PI, 0, 'YXZ'); o.updateMatrix();
  swRock.setMatrixAt(s.i, o.matrix); swRock.instanceMatrix.needsUpdate = true;
  o.position.set(r.sw[0], 1.395, s.wall + s.n * 0.028); o.updateMatrix();
  swDot.setMatrixAt(s.i, o.matrix); swDot.instanceMatrix.needsUpdate = true;
  swDot.setColorAt(s.i, c); swDot.instanceColor.needsUpdate = true;
}
for (const r of ROOMS) {
  const [x, z] = r.sw, n = roomIdx(x, z + 0.3) === idxOf[r.id] && !wallAt(x, z + 0.2, 0.01) ? 1 : -1, wall = z + (n > 0 ? -0.04 : 0.04);
  Object.assign(roomLights[r.id], { n, wall });
  hang(F.switchPlate(), x, 1.3, wall, n > 0 ? 0 : Math.PI);
  interactables.push({ kind: 'switch', obj: hit(x, 1.3, z, 0.34, 0.4, 0.16), room: r.id, name: T`${r.name}電燈`, r: 2.2 });
  drawSwitch(r);
}
swRock.frustumCulled = swDot.frustumCulled = false;
scene.add(swRock, swDot);

// ====================================================================
// 屋外：屋頂、院子、圍牆、街道
// ====================================================================
const { x0: X0, x1: X1, z0: Z0, z1: Z1 } = HOUSE;
{
  const out = { room: OUT, tall: false }, put = (kit, x, z, ry = 0, y = 0, key = 'out') => place(kit, x, z, ry, { ...out, y, zoneKey: key });
  put(B.roofKit(X0 - 0.12, X1 + 0.12, Z0 - 0.12, Z1 + 0.12, H + 0.12), 0, 0, 0, 0, 'roof');
  // 草地、步道、馬路
  const grass = new B.LKit(), hard = new B.LKit(), GM = mt(0xdccabf, 0.98, { d: PIC });
  const lay = (k, x0, x1, z0, z1, y, mat, dens, us = 1) => { const c = B.chart([x0, y, z0], [1, 0, 0], UPV, x1 - x0, z1 - z0, dens, OUT, 'ground'); c.n = [0, 1, 0]; k.use(c).quad([x0, y, z0], [1, 0, 0], UPV, x1 - x0, z1 - z0, [0, 1, 0], mat, x0, z0, us); return c; };
  lay(grass, -40.5, 20.25, -17, Z0 - 0.12, -0.03, GM, 0.1, 0.25); lay(grass, -40.5, 20.25, Z1 + 0.12, 23.5, -0.03, GM, 0.1, 0.25);
  lay(grass, -40.5, X0 - 0.12, Z0 - 0.12, Z1 + 0.12, -0.03, GM, 0.1, 0.25); lay(grass, X1 + 0.12, 20.25, Z0 - 0.12, Z1 + 0.12, -0.03, GM, 0.1, 0.25);
  lay(grass, -90, 70, -75, -24.4, -0.06, GM, 1.5, 0.25); lay(grass, -90, 70, 23.5, 70, -0.06, GM, 2, 0.25); lay(grass, -90, -40.5, -17, 23.5, -0.06, GM, 1.5, 0.25); lay(grass, 20.25, 70, -17, 23.5, -0.06, GM, 1.5, 0.25);
  const road = lay(hard, -90, 70, -23.8, -17.8, -0.05, mt(0x63666a, 0.95, { d: SPECK }), 0.4), walk = B.floorMat.stone, slab2 = mt(0xb9b3a6, 0.9, { d: 11 });
  lay(hard, -90, 70, -17.8, -17, 0.0, slab2, 0.2); lay(hard, -90, 70, -24.4, -23.8, 0.0, slab2, 0.5);
  hard.use(road); for (let x = -88; x < 70; x += 4) hard.quad([x, -0.044, -20.86], [1, 0, 0], UPV, 2, 0.13, [0, 1, 0], mt(0xe9e2cc, 0.8, { d: SPECK }));
  lay(hard, 7.4, 10.6, -17, Z0 - 0.12, -0.012, walk, 0.07); lay(hard, 6.5, 11.5, Z1 + 0.12, 20.7, -0.012, walk, 0.08);
  addFlat(grass, floorMats.grass, 'out'); addFlat(hard, plaster, 'out');
  for (const z of [-17.8, -23.8]) for (let x = -90; x < 70; x += 8) { const k = new Kit(); k.box(7.98, 0.1, 0.14, mt(0xa9a498, 0.9, { d: SPECK })); put(k, x + 4, z, 0, -0.03, 'street'); }
  // 圍牆和院門
  const addFence = (x, z, w, d) => { const L = Math.max(w, d); for (const k of B.fence(L)) place(k, x, z, w > d ? 0 : Math.PI / 2, { room: OUT, fade: true }); outerBoxes.push(mkBox(x, z, w, d)); };
  addFence(-16.6, -17, 48.2, 0.4);   // 北側（院門開口 X 7.5~10.5）
  addFence(15.45, -17, 9.9, 0.4); addFence(-10.15, 23.5, 61, 0.4); addFence(-40.5, 3.25, 0.4, 40.9); addFence(20.25, 3.25, 0.4, 40.9);
  for (const k of B.gate(3.3)) place(k, 9, -17, 0, { room: OUT, fade: true });
  // 樹
  for (const [x, z, s, seed, c] of [[-20, -13, 1.25, 1, 0x4f8a40], [16.8, -12, 1.1, 2, 0x5f9a45], [-22, 19.8, 1.3, 3, 0x4a8240], [16.5, 19.8, 1.1, 4, 0x5b9444], [-3, -14, 1.0, 5, 0x6aa04a], [-37, -12.5, 1.2, 6, 0x4f8a40], [-37, 19.5, 1.1, 7, 0x5f9a45], [-6, 20.2, 1.2, 8, 0x4a8240]]) {
    for (const k of B.tree(seed, c)) place(new Kit().put(k, 0, 0, 0, seed, s), x, z, 0, { room: OUT, fade: true });
    addSolid(x, z, 0.6 * s, 0.6 * s);
  }
  // 街燈、門燈、機車、長椅
  put(B.streetLamp(), 6.2, -15.6, 0, 0, 'yard-n'); addSolid(6.2, -15.6, 0.4, 0.4);
  LAMPS.push({ x: 6.2, y: 3.75, z: -15.6, r: 0.14, k: 1.7, room: OUT, group: 'main' }); glow(6.2, 3.76, -15.6, 2.4, 0xffc070, 0.55, { room: -3 }); glow(6.2, 3.76, -15.6, 0.9, 0xffe0a0, 0.6, { room: -3 });
  const sc = B.scooter(); put(sc, 12.6, -12.2, -0.35, 0, 'yard-n'); addSolid(12.6, -12.2, 0.9, 1.6);
  put(B.gardenBench(), 2.5, -10.2, Math.PI, 0, 'yard-n'); addSolid(2.5, -10.2, 1.8, 0.5);
  place(B.awning(3.2), 9, Z0 - 0.87, Math.PI, { room: OUT, fade: true });
  for (const [x, z, ry] of [[7.3, Z0 - 0.12, Math.PI], [7.7, Z1 + 0.12, 0]]) { hang(F.wallLamp(), x, 2.1, z, ry); const oz = Math.cos(ry) * 0.13; LAMPS.push({ x, y: 2.24, z: z + oz * 1.4, r: 0.08, k: 0.55, room: OUT, group: 'main' }); glow(x, 2.24, z + oz, 1.0, 0xffc070, 0.5, { room: -3 }); }
  for (const x of [7.75, 10.25]) { put(B.redLantern(1.1), x, Z0 - 1.45, 0, 2.32, 'yard-n'); LAMPS.push({ x, y: 2.3, z: Z0 - 1.45, r: 0.12, k: 0.4, room: OUT, group: 'main' }); glow(x, 2.3, Z0 - 1.45, 0.85, 0xff5a30, 0.45, { room: -3 }); }
  // 電視牆外面是關著的木窗板，院子裡停一台老鐵馬
  for (const [x, w] of [[-1.7, 2.2], [3.5, 2.0], [-12.2, 2.2]]) hang(D.shutters(w, 1.2), x, 1.62, Z0 - 0.12, Math.PI);
  put(D.bicycle(), -0.95, -9.62, 0.06, 0, 'yard-n'); addSolid(-0.95, -9.62, 1.75, 0.5);
  // 盆栽、灌木、草叢
  const pots = [[7.4, -9.9, B.rubberPlant, 1], [10.6, -9.9, B.monstera, 0.95]];
  for (const [x, z, f, s] of pots) { put(new Kit().put(f(), 0, 0, 0, x, s), x, z, 0, 0, 'yard-n'); addSolid(x, z, 0.36, 0.36); }
  const bloom = [0xe0507a, 0xf2b632, 0xf5f0e8, 0xd84a3a, 0xb56ad0];
  for (const [i, [x, z]] of [[0.9, -9.55], [4.05, -9.55], [4.6, -9.6], [5.2, -9.5], [11.35, -9.6], [11.95, -9.5], [12.6, -9.6], [-2.6, -9.5], [-3.3, -9.6], [-9.4, -9.55], [-10.1, -9.6], [-14.6, -9.55], [-24.2, -9.55], [-31.6, -9.6], [6.9, -16.3], [11.1, -16.3], [6.2, 17.1], [11.9, 17.1], [3.4, 17.1], [-9.6, 17.1], [-20.3, 17.1]].entries()) put(i % 4 === 3 ? new Kit().put(B.fern(), 0, 0, 0, i) : new Kit().put(B.bloomPot(bloom[i % 5], [P.clay, mt(0xe3dccb, 0.4), mt(0x4a7f8a, 0.3)][i % 3]), 0, 0, 0, i, 0.95 + (i % 3) * 0.12), x, z, 0, 0, z < 0 ? 'yard-n' : 'yard-s');
  const r = seededXZ();
  const hedge = new Map();
  for (let i = 0; i < 46; i++) {   // 沿著圍牆的灌木，每 10 公尺一叢（擋到鏡頭時一起變透明）
    const side = i % 4, t = r(), x = side < 2 ? -39 + t * 57 : side === 2 ? -39.6 : 19.35, z = side === 0 ? -16.2 : side === 1 ? 22.7 : -15.5 + t * 37;
    if (side === 0 && x > 4.6 && x < 13.6) continue;
    const cell = `${side}|${Math.floor((side < 2 ? x : z) / 10)}`;
    if (!hedge.has(cell)) hedge.set(cell, new Kit());
    hedge.get(cell).put(B.bush(i % 5, [0x4a8240, 0x5a9444, 0x3f7a45][i % 3]), x, -0.03, z, i, 0.9 + r() * 0.7);
  }
  for (const k of hedge.values()) place(k, 0, 0, 0, { room: OUT, fade: true });
  { // 草地上零星的草叢和小花
    const k = { n: new Kit(), s: new Kit() }, tuft = (g, x, z) => { const n = 4 + (r() * 3 | 0); for (let j = 0; j < n; j++) g.add(bladeShape, [B1, B2, B3][j % 3], x + (r() - 0.5) * 0.12, -0.03, z + (r() - 0.5) * 0.12, { ry: r() * 6.28, s: 0.7 + r() * 0.7, ao: 0.9 }); if (r() < 0.3) g.add(ball(0.022, 6, 4), mt(bloom[r() * 5 | 0], 0.8), x, 0.1 + r() * 0.05, z); };
    const B1 = mt(0x6f9a45, 0.8), B2 = mt(0x5a8a3c, 0.8), B3 = mt(0x86ad55, 0.8), bladeShape = B.grassBlade();
    for (let i = 0; i < 420; i++) { const n = i % 5 !== 4, x = -39.5 + r() * 59, z = n ? -16.4 + r() * 6.9 : 17.1 + r() * 5.9; if ((n && x > 7 && x < 11) || (!n && x > 6.2 && x < 11.8)) continue; tuft(n ? k.n : k.s, x, z); }
    put(k.n, 0, 0, 0, 0, 'yard-n'); put(k.s, 0, 0, 0, 0, 'yard-s');
  }
  // 對街的房子、電線桿、遠處的樹
  const HOUSES = [[-46, 9, 3.4, 0xe3d2b0], [-34, 8, 6.2, 0xcfd8c8], [-23, 10, 3.4, 0xead9b8], [-11, 8, 6.2, 0xe2c7ae], [0.5, 9, 3.4, 0xd5ddd4], [12, 9, 6.2, 0xe9dcc0], [24, 9, 3.4, 0xd9c6a8], [36, 9, 6.2, 0xdfe3d6]];
  HOUSES.forEach(([x, w, h, c], i) => put(B.farHouse(w, 7, h, c, i + 1, [0x5f7482, 0x7d8f98, 0x4f8f8a][i % 3]), x, -29.4 - (i % 3), 0, 0, 'street'));
  for (const x of [-31, -6, 19]) put(B.utilityPole(7.4), x, -24.9, 0, 0, 'street');
  { const k = new Kit(); for (const [a, b] of [[-31, -6], [-6, 19], [19, 44], [-56, -31]]) for (const s of [-0.7, -0.25, 0.25, 0.7]) k.add(tube([[a + s, 6.98, -24.78], [(a + b) / 2, 6.2, -24.78], [b + s, 6.98, -24.78]], 0.012, 3, { curve: true, steps: 8, caps: false }), P.dark); put(k, 0, 0, 0, 0, 'street'); }
  const far = []; for (let i = 0; i < 70; i++) { const a = i / 70 * Math.PI * 2 + r() * 0.05, R = 1 + r() * 0.35, x = -10 + Math.sin(a) * 47 * R, z = 2 + Math.cos(a) * 41 * R; if (z < -18 && z > -34) continue; far.push([x, z, 1.5 + r() * 1.1, r()]); }
  const ft = new THREE.InstancedMesh(B.farTree().geometry(), live, far.length), o = new THREE.Object3D(), fc = new THREE.Color();
  far.forEach(([x, z, s, q], i) => { o.position.set(x, -0.1, z); o.rotation.y = q * 6; o.scale.set(s, s * (0.85 + q * 0.3), s); o.updateMatrix(); ft.setMatrixAt(i, o.matrix); ft.setColorAt(i, fc.setHSL(0.24 + q * 0.07, 0.36, 0.42 + q * 0.12)); });
  ft.frustumCulled = false; zoneGroup('out').add(ft, skyDome());
}
function seededXZ() { let s = 90210; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ====================================================================
// 家具。模型在 models.js（正面朝 +Z），這裡決定放哪裡、朝哪邊、佔多大地方、能不能互動
// ====================================================================
const SO = 0, NO = Math.PI, EA = Math.PI / 2, WE = -Math.PI / 2;   // 正面朝南、北、東、西
// 放一件有碰撞的家具；w、d 是碰撞範圍（世界座標的 X、Z 長度）
const put = (kit, x, z, ry, w, d, o) => { place(kit, x, z, ry, o); if (w) addSolid(x, z, w, d); };
// 擺在桌上、櫃子上的小東西
const on = (kit, x, y, z, ry = 0) => place(kit, x, z, ry, { y, tall: false });
const plant = (f, x, z, s = 1, pot) => { place(new Kit().put(f(pot), 0, 0, 0, x * 1.7 + z, s), x, z, 0, { tall: false }); addSolid(x, z, 0.36 * s, 0.36 * s); };
const art = (i, w, h, x, y, z, ry, o) => hang(B.picture(w, h, paint(i, w, h), o), x, y, z, ry);
const vase = (x, y, z, c, fc, s = 1, kind = 0) => on(new Kit().put(B.vaseKit(c, fc, s, kind), 0, 0, 0, x + z), x, y, z);
const act = (kind, name, r, obj, more = {}) => interactables.push({ kind, obj, name, r, ...more });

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
// 會動的東西：自己一個網格，亮度跟著所在位置
export function liveMesh(kit, x = 0, y = 0, z = 0, ry = 0, mat = live) {
  const m = new THREE.Mesh(kit.geometry(), mat);
  m.position.set(x, y, z); m.rotation.y = ry;
  scene.add(m);
  return m;
}
const prop = (kit, label, x, y, z, groundY, tag, ry = 0) => registerProp(liveMesh(kit, x, y, z, ry), label, groundY, tag);

// ---------- 客廳 ----------
export const tv = { screen: null, mat: null };
export const mahjong = { tiles: [], t: 0 };
export const fishTank = { fish: [], t: 0 };
export const pc = { mat: null };
{
  put(F.tvCabinet(), -1.6, -8.6, SO, 3.0, 0.5);
  tv.mat = screenMat(0);
  tv.mat.emissiveIntensity = state.tvOn ? 1.2 : 0;
  place(D.slatWall(4.3, 2.75), -1.6, -8.875, SO, { tall: false, free: true });   // 電視牆的木格柵
  place(F.tvFrame(3.4, 1.9), -1.6, -8.72, SO, { y: 1.58, tall: false });
  const face = new THREE.PlaneGeometry(3.41, 1.91);   // 和外框切齊，四邊才不會露出後面的牆
  face.translate(0, 0, 0.036);
  tv.screen = new THREE.Mesh(face, tv.mat);
  tv.screen.position.set(-1.6, 1.58, -8.72);
  scene.add(tv.screen);
  act('tv', '電視', 2.6, tv.screen, { y: 0 });
  glow(-1.6, 1.58, -8.6, 6.2, 0x3f7fd8, 0.2, { room: -2, sy: 0.72 }); glow(-1.6, 0.02, -7.2, 4.6, 0x3f7fd8, 0.16, { room: -2, normal: [0, 1, 0], sy: 0.62 });
  // 賽錢箱（電視旁邊，投了錢轉頭就看得到留言）
  put(F.offerBox(SIGN.offer), 0.4, -8.58, SO, 0.84, 0.52);
  act('offer', '🪙 賽錢箱', 2.0, hit(0.4, 0.33, -8.58, 0.86, 0.66, 0.54));
  // 留言板：立在賽錢箱右邊、靠著牆，按了會說明賽錢箱的留言怎麼上電視
  place(F.noteBoard(SIGN.notes), 1.34, -8.79, SO, { tall: false });
  act('board', '📋 留言板', 2.0, hit(1.34, 0.95, -8.77, 1.1, 1.6, 0.2));
  // 沙發（面向北邊的電視）
  put(F.sofa(2.6, 0.95), -1.6, -3.15, NO, 2.6, 0.95);
  put(F.coffeeTable(), -1.6, -5.2, SO, 1.2, 0.7);
  rug(-1.6, -4.7, 4.6, 3.1, 0);
  prop(F.teapotProp(), '🫖 茶壺', -1.85, 0.48, -5.2, 0.08, null, 0.5);
  prop(F.cupProp(), '🍵 茶杯', -1.4, 0.43, -5.1, 0.04);
  prop(new Kit().put(B.vaseKit(0x1f8f86, 0xf5c84a, 0.85, 1)), '🏺 花瓶', -0.3, 0.5, -8.6, 0.02);
  // 神明廳（西牆，面向東）
  put(F.shrine(), -10.25, -6.6, EA, 0.75, 1.9);
  act('shrine', '神明桌', 2.3, hit(-10.25, 0.7, -6.6, 0.75, 1.4, 1.9));
  glow(-9.9, 1.45, -6.6, 2.4, 0xff5a2a, 0.34, { wave: 1 }); glow(-9.2, 0.02, -6.6, 2.6, 0xff5a2a, 0.16, { normal: [0, 1, 0], wave: 1 });
  glow(-9.8, 1.5, -6.6, 4.6, 0xff1408, 0.26, { room: -4, wave: 0.8 });   // 主人睡著後，整間屋子只剩這一團紅光
  place(F.zafu(), POI.shrineSeat.x, POI.shrineSeat.z, 0, { tall: false });
  plant(B.monstera, 4.15, 1, 1.15);
  put(F.floorLamp(), 0.25, -2.95, 0, 0.3, 0.3, { tall: false });
  glow(0.25, 1.55, -2.95, 1.5, 0xffcf90, 0.4, { room: idxOf.living }); LAMPS.push({ x: 0.25, y: 1.52, z: -2.95, r: 0.16, k: 0.4, room: idxOf.living, group: 'living' });
  art(2, 0.7, 0.9, 2.4, 2.0, -8.88, SO);
  put(F.armchair(), 1.1, -5.0, WE, 0.9, 1.0);   // 單人沙發，面向茶几
  put(F.cabinet(2.4, 0.85, 0.5, { cols: 4 }), 4.35, -1.9, WE, 0.5, 2.4);   // 東牆邊櫃
  on(B.photoStand(P.brass, paint(3, 0.115, 0.155)), 4.38, 0.85, -2.7, WE - 0.2); on(B.photoStand(P.wood, paint(6, 0.115, 0.155)), 4.4, 0.85, -2.46, WE + 0.15); on(B.radio(), 4.36, 0.85, -1.75, WE); vase(4.36, 0.85, -1.0, 0xf1ead9, 0xd84a4a, 1);
  art(4, 1.5, 0.8, 4.63, 2.0, -1.9, WE);
  put(F.consoleTable(2.4, 0.72, 0.36), -1.6, -2.25, SO, 2.4, 0.36);   // 沙發背後的長几：沒有牆，就靠它把客廳和走道分開
  vase(-1.35, 0.72, -2.25, 0xf4ead2, 0xd4332c, 0.9); on(B.router(), -0.7, 0.72, -2.24, SO + 0.15);
  put(F.piano(), -10.33, -3.6, EA, 0.6, 1.5);   // 直立式鋼琴（西牆），琴鍵朝東
  place(F.pianoBench(), -9.33, -3.6, EA, { tall: false });
  act('piano', '🎹 鋼琴', 2.2, hit(-10.2, 0.62, -3.6, 0.85, 1.25, 1.5));
  on(new Kit().put(B.vaseKit(0x2456a6, 0xf3e6c0, 0.75, 1)), -10.42, 1.26, -3.05); on(B.photoStand(P.gold, paint(0, 0.115, 0.155)), -10.42, 1.26, -4.1, EA + 0.2);
  hang(B.wallClock(), -10.63, 2.15, -3.6, EA); hang(B.wallShelf(0.9, 3), -10.63, 1.75, -8.0, EA);
  // 魚缸（擺在長几上）
  on(F.fishTankBody(), -2.3, 0.72, -2.25);
  const tank = new THREE.Group();
  tank.position.set(-2.3, 0.72, -2.25);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.42, 0.3).translate(0, 0.21, 0), hitMat);
  const water = new THREE.Mesh(new Kit().box(0.955, 0.33, 0.262, mt(0xa9dbe6, 0.05), 0, 0.215, 0, { r: 0.004 }).geometry(), material('live', { transparent: true, alpha: 0.3 }));
  water.renderOrder = 2;
  tank.add(box, water);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(F.fish(i % 2 ? 0xf0701f : 0xf5b32e).geometry(), live);
    tank.add(f);
    fishTank.fish.push({ mesh: f, ph: i * 1.7, y: 0.14 + i * 0.05, sp: 0.5 + i * 0.13 });
  }
  scene.add(tank);
  act('fish', '🐟 魚缸', 2.0, tank);
  // 麻將角（客廳南半邊，四張圓凳）
  const { x: mx, z: mz } = POI.mahjong;
  rug(mx, mz, 3.4, 3.4, 2);
  put(F.mahjongTable(), mx, mz, 0, 1.5, 1.5);
  for (const [dx, dz] of [[0, -0.78], [0, 0.78], [-0.78, 0], [0.78, 0]]) place(F.stool(), mx + dx, mz + dz, dx, { tall: false });
  mahjong.mesh = new THREE.InstancedMesh(F.mahjongTile().geometry(), live, 28);
  mahjong.mesh.position.set(mx, 0, mz);
  for (let side = 0; side < 4; side++) for (let i = 0; i < 7; i++) {
    const a = side * Math.PI / 2, off = (i - 3) * 0.05, o = new THREE.Object3D();
    const hx = Math.sin(a) * 0.3 + Math.cos(a) * off, hz = Math.cos(a) * 0.3 - Math.sin(a) * off;
    o.position.set(hx, 0.812, hz); o.rotation.y = a;
    mahjong.tiles.push({ mesh: o, hx, hz, ry: a });
  }
  scene.add(mahjong.mesh);
  act('mahjong', '🀄 麻將桌', 2.3, hit(mx, 0.45, mz, 1.6, 0.9, 1.6));
  // 聊天角（客廳東南）：兩張單人沙發對坐，中間一張小圓几
  rug(1.7, 2.6, 3.9, 2.6, 1);
  put(F.armchair({ cloth: P.teal }), 0.5, 2.6, EA, 0.9, 1.0); put(F.armchair({ cloth: P.teal }), 2.9, 2.6, WE, 0.9, 1.0);
  put(F.sideTable(0.55, 0.42), 1.7, 2.6, 0, 0.55, 0.55); vase(1.7, 0.42, 2.6, 0xf5f0e2, 0xf08a9a, 0.8);
  // 浴室門外靠窗的角落
  rug(11.6, 3.4, 2.5, 2.2, 3);
  put(F.sideTable(0.45, 0.5), 12.75, 4.55, 0, 0.45, 0.45, {}); on(F.hardback(0x2d6a45), 12.75, 0.5, 4.5, 0.4); on(new Kit().put(F.cupProp(), 0, 0.027), 12.68, 0.5, 4.68);
  plant(B.bambooPlant, 12.8, 2.1);
  // 貓咪的坐墊、電視旁的盆景、留言板右邊的矮櫃、沙發旁的小几
  place(D.catCushion(), POI.catSpot.x, POI.catSpot.z, 0.35, { tall: false });
  put(D.flowerStand(0.78), -3.65, -8.62, 0, 0.36, 0.36, { tall: false }); on(D.bonsai(1), -3.65, 0.78, -8.62, 0.4);
  put(F.drawers(1.3, 0.82, 0.42, { mat: P.wood, rows: 2, cols: 2 }), 2.75, -8.66, SO, 1.3, 0.42, { tall: false }); on(F.tableLamp(0.4), 3.16, 0.82, -8.68); glow(3.16, 1.12, -8.68, 0.95, 0xffcf90, 0.42, { room: idxOf.living }); on(B.photoStand(P.gold, paint(1, 0.115, 0.155)), 2.62, 0.82, -8.66, 0.15); vase(2.3, 0.82, -8.68, 0x9cc2a5, 0xf5c84a, 0.7, 1);
  put(F.sideTable(0.48, 0.5), -3.3, -3.1, 0, 0.48, 0.48, { tall: false }); on(F.hardback(0x9c2f2a), -3.34, 0.5, -3.05, 0.5); on(new Kit().put(F.cupProp(), 0, 0.027), -3.18, 0.5, -3.22);
  art(5, 0.55, 0.55, -10.63, 1.9, -2.15, EA);
  plant(B.fern, -10.2, -8.45, 1.15);
}

// ---------- 玄關 ----------
{
  // 玄關和客廳之間沒有牆，只隔一排矮櫃（兩面都看得到）
  const half = F.cabinet(2.8, 1.0, 0.225, { cols: 4 });
  put(new Kit().put(half, 0, 0, 0.1125).put(half, 0, 0, -0.1125, Math.PI).on(2.9, 0.04, 0.55, P.darkWood, 0, 1.0, 0, { r: 0.012 }), 5.0, -7.5, EA, 0.45, 2.8, { tall: false });
  vase(5.0, 1.04, -8.3, 0x2b5fb3, 0xf2c94c, 0.95); vase(5.0, 1.04, -6.7, 0xb5562c, 0xe9e2c8, 1.0, 1); on(new Kit().put(B.fern(P.celadon), 0, 0, 0, 0, 0.62), 5.0, 1.04, -7.72);
  on(F.telephone(), 5.0, 1.04, -7.08, EA);   // 主人就是用這台打給道士
  act('phone', '☎️ 電話', 2.0, hit(5.0, 1.14, -7.08, 0.34, 0.26, 0.36));
  hang(F.mailbox(), 11.8, 1.22, -8.88, SO);
  act('mail', '📮 信箱', 2.1, hit(11.8, 1.24, -8.78, 0.44, 0.52, 0.26));
  // 鞋櫃靠南牆（不擋東窗），旁邊一面全身鏡
  put(F.shoeCabinet(1.7, 1.0, 0.5), 11.2, -3.67, NO, 1.7, 0.5);
  hideSpot(11.2, -3.67, 1.7, 1.0, 0.5, '鞋櫃後面');
  prop(F.keyTray(), '🔑 鑰匙盤', 11.6, 1.02, -3.67, 0.03);
  vase(10.7, 1.0, -3.67, 0x2b5fb3, 0xf7f3ea, 0.85);
  hang(F.standMirror(), 8.7, 1.2, -3.37, NO);
  act('mirror', '🪞 全身鏡', 2.4, hit(8.7, 1.1, -3.42, 0.8, 1.7, 0.1));
  hang(B.coatHooks(), 7.4, 1.72, -3.37, NO); place(B.umbrellaStand(), 10.12, -3.62, 0, { tall: false });
  place(B.shoes(0x7a4a2c, true), 12.35, -4.12, 0.3, { tall: false }); place(B.shoes(0x2b3f5c), 11.5, -4.12, -0.15, { tall: false });
  plant(B.rubberPlant, 5.3, -3.75, 1.0);
  put(F.bench(0.8, 0.45, 0.5, P.wood, P.rust), 12.8, -7.9, WE, 0.5, 0.8);   // 穿鞋椅
  rug(9, -7.85, 2.1, 1.3, 0, { turn: true });
}

// ---------- 浴室 ----------
{
  put(F.bathtub(0.95, 2.3, 0.58), 12.6, -0.9, 0, 0.95, 2.3);
  place(F.showerCurtain(2.3), 12.6, -0.9, 0, { tall: false });
  hideSpot(12.6, -0.9, 0.95, 0.58, 2.3, '浴缸裡');
  put(F.toilet(), 5.35, -2.55, SO, 0.55, 0.7);
  act('toilet', '🚽 馬桶', 1.9, hit(5.35, 0.4, -2.6, 0.55, 0.8, 0.8));
  hang(F.paperHolder(), 4.87, 0.75, -2.2, EA);
  put(F.vanity(0.75, 0.5, 0.85), 5.3, 0.4, EA, 0.5, 0.75);
  hang(F.roundMirror(), 4.87, 1.6, 0.4, EA);
  act('mirror', '🪞 浴室的鏡子', 2.0, hit(4.95, 1.6, 0.4, 0.14, 0.7, 0.6));
  hang(F.towelRack(), 9.4, 1.45, -3.13, SO); hang(F.towelRack([0xf0c9a0, 0xe9e4d4]), 7.2, 1.45, 1.48, NO);
  put(D.bathShelf(), 7.95, -2.92, SO, 0.95, 0.38, { tall: false }); rug(11.6, -0.9, 0.72, 1.3, 1, { tint: 0x9fd0b6 });
  place(F.basket(), 7.1, -2.75, 0, { tall: false }); place(F.bucket(), 11.75, 1.15, 0, { tall: false }); place(F.stool(0.26, 0.15, mt(0x3f8f8a, 0.4)), 11.75, -2.7, 0, { tall: false });
  on(new Kit().put(B.fern(P.white), 0, 0, 0, 0, 0.5), 5.18, 0.85, 0.72);
}

// ---------- 書房 ----------
{
  put(F.deskSet(2.0, 0.9, 0.76), -20.15, -4.8, EA, 0.9, 2.0);
  place(F.chair({ seat: P.rust }), -19.2, -4.8, WE, { tall: false });
  // 書櫃
  put(F.bookcase(2.4, 2.2, 0.45, 1), -12.9, -8.65, SO, 2.4, 0.45); hideSpot(-12.9, -8.65, 2.4, 2.2, 0.45, '書櫃縫隙');
  put(F.bookcase(2.4, 2.2, 0.45, 4), -15.9, -8.65, SO, 2.4, 0.45); act('books', '📚 書櫃', 2.0, hit(-15.9, 1.1, -8.65, 2.4, 2.2, 0.45));
  put(F.drawers(1.2, 1.0, 0.6), -20.3, -0.6, EA, 0.6, 1.2);   // 抽屜櫃（貴重物品）
  rug(-15.7, -3.8, 4.2, 3.0, 3);
  put(F.clubChair(), -12.0, -5.0, WE, 0.9, 1.0);   // 看書的單人沙發，面向書桌
  place(F.sideTable(0.42, 0.5), -11.95, -6.0, 0, { tall: false }); on(F.hardback(0x24507e), -11.95, 0.5, -6.0, 0.7); on(F.hardback(0xc98a2b), -11.95, 0.55, -6.0, 0.35);
  prop(F.hardback(), '📕 精裝書', -20.25, 1.01, -0.35, 0.03, null, 0.3);
  on(F.deskLamp(), -20.3, 0.76, -3.95, EA); glow(-20.18, 1.12, -3.95, 0.8, 0xffcf90, 0.4, { room: idxOf.study });
  art(0, 0.8, 0.6, -20.63, 2.0, -0.6, EA); hang(B.wallShelf(1.1, 8), -20.63, 1.7, -4.8, EA); art(5, 0.6, 0.6, -10.87, 1.9, -4.6, WE);
  plant(B.monstera, -20.2, -8.45, 1.0);
  put(F.bookcase(1.6, 1.15, 0.36, 7, P.wood), -11.07, -7.6, WE, 0.36, 1.6, { tall: false }); on(D.globe(), -11.06, 1.15, -7.15, 0.8); on(D.bonsai(0.68), -11.06, 1.15, -8.05, EA);
  art(1, 0.6, 0.85, -12.9, 1.95, 1.48, NO); art(6, 0.9, 0.65, -19.0, 1.95, 1.48, NO);
  // 桌上的電腦（面向東邊的椅子）
  pc.mat = screenMat(1);
  on(F.crt(), -20.35, 0.76, -5.3, EA);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.29), pc.mat);
  face.position.set(-20.35 + 0.179, 0.76 + 0.345, -5.3); face.rotation.y = EA;
  scene.add(face);
  act('pc', '🖥️ 電腦', 2.0, hit(-20.3, 1.0, -5.3, 0.46, 0.5, 0.56));
  on(F.openBook(), -20, 0.76, -4.35, EA + 0.1);   // 攤開的書
  act('book', '📖 書桌上的書', 1.9, hit(-20, 0.8, -4.35, 0.36, 0.1, 0.5));
}

// ---------- 主臥室 ----------
{
  put(F.bed(1.7, 2.1), -19.52, 11.2, EA, 2.1, 1.7);
  put(F.nightstand(), -20.35, 9.95, EA, 0.5, 0.5); put(F.nightstand(), -20.35, 12.45, EA, 0.5, 0.5);
  prop(F.alarmClock(), '⏰ 鬧鐘', -20.35, 0.55, 9.95, 0.05, null, EA);
  on(F.tableLamp(), -20.38, 0.5, 12.45); glow(-20.38, 0.82, 12.45, 0.95, 0xffcf90, 0.42, { room: idxOf.bedroom });
  put(F.wardrobe(2.4, 2.2, 0.6), -11.45, 16.1, NO, 2.4, 0.6); hideSpot(-11.45, 16.1, 2.4, 2.2, 0.6, '主臥衣櫃');   // 衣櫃（避開南窗）
  put(F.dresser(1.4, 0.9, 0.5), -9.67, 9.1, WE, 0.5, 1.4, { tall: true });   // 梳妝櫃（貴重物品）
  prop(F.jewelBox(), '💍 珠寶盒', -9.72, 0.96, 8.85, 0.06, null, WE);
  rug(-16.6, 11.2, 3.0, 3.4, 1, { turn: true });
  art(7, 1.0, 0.7, -18.5, 2.0, 5.27, SO); art(2, 1.0, 0.7, -11.4, 2.0, 5.27, SO); art(4, 1.1, 0.5, -20.63, 1.95, 11.2, EA);
  plant(B.snakePlant, -20.15, 5.75, 1.05); plant(B.rubberPlant, -20.2, 15.9, 1.0);
  // 屏風把睡覺和休息的地方隔開；兩扇南窗中間是縫紉機
  { const [u, v, w, h] = paint(0, 2.0, 1.2); put(D.foldScreen([0, 1, 2, 3].map(i => [u + w * i / 4, v, w / 4, h])), -13.2, 11.7, EA, 0.4, 2.1); }
  put(D.sewingMachine(), -16.32, 16.06, NO, 1.1, 0.5, { tall: false }); place(F.stool(0.42, 0.16, P.wood), -16.32, 15.5, 0, { tall: false });
  put(F.table(1.0, 0.55, 0.38, { shelf: 0.12, legw: 0.05 }), -11.3, 12.8, EA, 0.55, 1.0); vase(-11.3, 0.38, 12.6, 0xf1ead9, 0xe88a9a, 0.7); on(F.openBook(), -11.28, 0.38, 13.0, WE + 0.2); rug(-11.2, 12.8, 2.5, 2.9, 3);
  put(D.coatStand(), -9.85, 5.85, 0.6, 0.4, 0.4);
  // 書桌、床尾沙發
  put(F.deskSet(1.8, 0.6, 0.76), -11.4, 5.7, SO, 1.8, 0.6); put(F.chair({ seat: P.sand }), -11.4, 6.4, NO, 0.45, 0.45, { tall: false });
  on(F.deskLamp(), -10.75, 0.76, 5.6, SO); on(F.hardback(0x9c2f2a), -11.9, 0.76, 5.68, 0.3); vase(-12.12, 0.76, 5.55, 0x9cc2a5, 0xe9e2f0, 0.75);
  put(F.sofa(2.0, 0.9, { cloth: mt(0x8a9a6a, 0.95, { d: CLOTH }), pillows: [P.linen, P.sand] }), -9.9, 12.8, WE, 0.9, 2.0);
}

// ---------- 餐廳廚房（含地基主矮桌） ----------
export const altarGroup = new THREE.Group();
export const smoke = [];
let incense;
{
  place(F.diningTable(), -3.2, 9.8, 0, { tall: false });   // 餐桌與四張椅子
  for (const [dx, dz] of [[-0.45, -0.78], [0.45, -0.78], [-0.45, 0.78], [0.45, 0.78]]) place(F.chair({ mat: P.honey }), -3.2 + dx, 9.8 + dz, dz < 0 ? SO : NO, { tall: false });
  addSolid(-3.2, 9.8, 1.8, 1.96);
  prop(F.riceBowl(), '🍚 白飯', -3.7, 0.78, 9.7, 0.02, 'rice');   // 一碗白飯（孤魂野鬼的心願道具）
  prop(F.fruitProp(), '🍊 水果盤', -2.8, 0.78, 9.9, 0.02);
  // 流理台、瓦斯爐、水槽、電鍋、冰箱、吊櫃
  put(F.counter(6, 0.65, 0.9), -5.4, 16.1, NO, 6.0, 0.65);
  put(F.fridge(), -1.7, 16, NO, 0.8, 0.8); hideSpot(-1.7, 16, 0.8, 1.9, 0.8, '冰箱旁邊');
  hang(F.hoodShelf(), -6.9, 1.9, 16.38, NO);
  art(3, 0.8, 0.6, -9.13, 2.0, 9.8, EA);
  put(F.dishCabinet(2.4, 0.9, 0.5), -8.85, 9.8, EA, 0.5, 2.4, { tall: false });   // 西牆餐櫃
  put(F.island(3.0, 0.9, 0.9), -5.4, 13.1, NO, 3.0, 0.9);   // 中島和兩張高腳椅
  for (const dx of [-0.7, 0.7]) place(F.stool(0.62, 0.17, P.wood), -5.4 + dx, 12.3, 0, { tall: false });
  plant(B.monstera, -8.75, 5.65, 1.1);
  put(F.armchair({ cloth: P.rust }), 4.0, 7.2, WE, 0.9, 1.0); put(F.squareTable(0.5, 0.5), 4.2, 8.3, 0, 0.5, 0.5); vase(4.2, 0.5, 8.3, 0x2456a6, 0xf5c84a, 0.75);
  hang(B.calendar(SIGN.calendar), 4.63, 1.75, 7.2, WE); hang(B.wallShelf(1.0, 12), -9.13, 1.75, 13.3, EA);
  place(F.gasTank(), -8.7, 15.55, 0, { tall: false }); place(F.broom(), -8.95, 14.9, EA, { tall: false });
  // 請客用的大圓桌和紅板凳、大水缸
  put(D.roundTable(), 0.7, 13.9, 0.2, 1.36, 1.36, { tall: false }); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.5; place(F.stool(), 0.7 + Math.sin(a) * 0.98, 13.9 + Math.cos(a) * 0.98, a, { tall: false }); }
  put(D.waterVat(), 3.95, 15.85, -0.6, 0.66, 0.66, { tall: false }); plant(B.fern, 4.25, 5.75, 1.1);
  // 地基主矮桌：靠東牆、面向屋內（西）
  const { x, z } = POI.altar;
  put(F.altarTable(), x, z, 0, 0.7, 1.1, { tall: false });
  altarGroup.position.set(x, 0, z);
  altarGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 1.15).translate(0, 0.475, 0), hitMat));
  scene.add(altarGroup);
  act('altar', '地基主矮桌', 2.4, altarGroup);
  glow(x - 0.05, 0.75, z, 1.7, 0xff8a3a, 0.4, { room: -5, wave: 1 }); glow(x - 0.75, 0.02, z, 2.2, 0xff8a3a, 0.2, { room: -5, normal: [0, 1, 0], wave: 1 });
  // 香煙（地基主桌 + 神明廳）
  incense = new Puffs(36, 0xf2efe8);
  scene.add(incense.mesh);
  [[x + 0.1, 0.84, z], [-10.05, 1.28, -6.6]].forEach(([sx, sy, sz], s) => { for (let i = 0; i < 18; i++) smoke.push({ x: sx, y0: sy, z: sz, k: i / 18, i: s * 18 + i, turn: i * 2.1 }); });
}

// ---------- 後陽台 ----------
{
  put(F.washer(), 12.7, 6.25, WE, 0.75, 0.75, { tall: false }); hideSpot(12.7, 6.25, 0.75, 0.95, 0.75, '洗衣機後面');
  prop(F.vacuum(), '🌀 吸塵器', 12.65, 0, 7.35, 0, 'vacuum', Math.PI / 2);   // 打掃必備，放在洗衣機旁；原點在地面，吸頭朝 -Z
  put(F.dryRack(), 12.45, 12.4, Math.PI / 2, 0.3, 1.9);   // 曬衣架
  plant(B.snakePlant, 5.35, 15.8, 1.0); plant(B.rubberPlant, 12.65, 15.9, 0.9);
  plant(() => B.bloomPot(0xe0507a), 12.8, 8.3, 1.05); plant(B.fern, 12.8, 9.2, 0.95); plant(() => B.bloomPot(0xf2b632), 12.8, 14.2, 1.05);
  put(F.bench(1.8, 0.44, 0.5, P.honey), 5.25, 13.4, EA, 0.5, 1.8);
  place(F.wateringCan(), 12.35, 15.35, 0.6, { tall: false }); place(F.basket(0.42, 0.2, false), 12.2, 13.75, 0, { tall: false }); place(F.bucket(0x3f7fb0), 5.2, 6.0, 0, { tall: false }); place(F.broom(), 5.0, 6.5, EA, { tall: false });
  hang(B.wallShelf(1.0, 21), 4.87, 1.7, 8.2, EA);
}
// ---------- 客房 ----------
{
  put(F.bed(1.3, 2.1, { quilt: 0x4f7f72, flower: [0xf3e3c4, 0xe2a24a, 0xd9694f], pillows: 1 }), -32.4, -6.4, SO, 1.3, 2.1);
  put(F.nightstand(P.honey), -33, -4.9, EA, 0.5, 0.5); on(F.tableLamp(), -33.02, 0.5, -4.9); glow(-33.02, 0.82, -4.9, 0.95, 0xffcf90, 0.42, { room: idxOf.guest });
  put(F.wardrobe(2.0, 2.2, 0.6, P.honey, 3), -22.35, -8.6, SO, 2.0, 0.6); hideSpot(-22.35, -8.6, 2.0, 2.2, 0.6, '客房衣櫃');
  put(F.deskSet(1.6, 0.6, 0.76, P.honey), -21.25, -3.2, WE, 0.6, 1.6);
  prop(F.album(), '📗 舊相簿', -21.25, 0.79, -3.2, 0.03, null, 0.25);
  on(F.deskLamp(), -21.15, 0.76, -2.65, WE); place(F.chair({ mat: P.honey }), -21.95, -3.3, EA + 0.25, { tall: false });
  rug(-27.1, -4.0, 4.0, 2.9, 2);
  art(6, 0.8, 0.6, -20.87, 2.0, -6.6, WE); art(1, 0.6, 0.8, -26.0, 1.95, -8.88, SO);
  plant(B.bambooPlant, -32.9, 1, 1.0);
  put(F.squareTable(0.8, 0.7), -28.0, -7.75, 0, 0.8, 0.8); vase(-28.0, 0.7, -7.8, 0x2456a6, 0xf5f0e2, 0.85); for (const [x, ry] of [[-28.72, EA], [-27.28, WE]]) place(F.chair({ mat: P.honey, seat: P.sand }), x, -7.75, ry, { tall: false });   // 窗邊喝茶的小桌
  put(D.suitcases(), -24.25, -8.62, SO, 0.76, 0.48, { tall: false }); put(D.coatStand(), -21.2, 0.95, 2.2, 0.4, 0.4);
  art(2, 0.6, 0.8, -29.6, 1.95, 1.48, NO); art(4, 1.1, 0.5, -23.0, 1.95, 1.48, NO);
  put(F.sofa(2.0, 0.9, { cloth: P.rust }), -32.9, -2.0, EA, 0.9, 2.0);   // 靠窗的沙發和茶几
  put(F.table(1.0, 0.6, 0.38, { shelf: 0.12, legw: 0.05 }), -31.7, -2.0, EA, 0.6, 1.0); on(F.openBook(), -31.7, 0.38, -2.15, EA + 0.3);
}

// ---------- 和室 ----------
{
  put(F.teaTable(), -24.2, 10.8, 0, 1.3, 0.8);
  for (const [dx, dz] of [[-1.0, 0], [1.0, 0], [0, -0.75], [0, 0.75]]) place(F.zabuton(dz ? 0x5d7a80 : 0xa8553c), -24.2 + dx, 10.8 + dz, 0, { tall: false });
  prop(F.teapotProp(P.dark), '🍶 茶具', -24.2, 0.42, 10.8, 0.08);
  put(F.fusuma(2.2, 2.0, 0.6), -21.2, 12.1, WE, 0.6, 2.2); hideSpot(-21.2, 12.1, 0.6, 2.0, 2.2, '和室壁櫥');
  hang(B.scroll(0.6, 1.1, paint(1, 0.48, 0.66)), -27.63, 1.52, 9.88, EA); hang(B.scroll(0.6, 1.1, paint(0, 0.48, 0.66)), -27.63, 1.52, 11.77, EA);   // 兩幅掛軸各在兩根柱子中間
  place(D.tokoBoard(3.6, 0.62), -27.32, 10.82, 0, { tall: false }); vase(-27.34, 0.097, 9.9, 0x3a4a44, 0xf3d9dd, 1.0, 1); on(D.bonsai(1.05), -27.32, 0.097, 11.75, EA);   // 床之間：高一階的木板，擺花和盆景
  put(D.teaShelf(2.4, 0.72, 0.4), -21.07, 8.0, WE, 0.4, 2.4, { tall: false });
  plant(B.bambooPlant, -27.25, 15.9, 1.0, mt(0x3a4348, 0.4));
  put(F.gramophone(), -21.3, 15.85, WE, 0.5, 0.5, { tall: false });
}

// ---------- 儲藏室 ----------
{
  put(F.storageShelf(4.6, 1.9, 0.6), -33.05, 10.8, EA, 0.6, 4.6);
  put(F.cartonPile(), -28.5, 15.6, 0, 1.0, 1.2, { tall: false }); hideSpot(-28.5, 15.6, 1.0, 0.9, 1.2, '紙箱堆後面');
  put(F.carton(0.7, 0.5, 0.7, 2), -28.45, 14.3, 0, 0.7, 0.7);
  put(F.oldFan(), -28.2, 6.35, WE, 0.4, 0.5, { tall: false });
  for (const [i, [x, z, h]] of [[-32.9, 14.4, 0.7], [-32.8, 15.6, 0.95], [-31.8, 15.9, 0.5]].entries()) put(F.carton(0.8, h, 0.8, 11 + i), x, z, 0, 0.8, 0.8);
  place(F.ladder(), -27.99, 8.2, WE, { tall: false });
}

// ---------- 走廊 ----------
{
  put(F.consoleTable(1.5, 0.8, 0.38), -12.2, 1.93, SO, 1.5, 0.38);   // 玄關桌和掛畫
  vase(-12.2, 0.8, 1.93, 0xb3261e, 0xf7e3a8, 0.95, 1); on(B.photoStand(P.brass, paint(4, 0.115, 0.155)), -11.75, 0.8, 1.93, 0.2);
  art(6, 1.1, 0.7, -12.2, 1.95, 1.72, SO); art(0, 1.1, 0.7, -19.8, 1.95, 5.03, NO); art(5, 0.7, 0.7, -22.4, 1.9, 1.72, SO); art(1, 0.55, 0.8, -31.9, 1.9, 1.72, SO); art(7, 0.9, 0.7, -27.4, 1.95, 5.03, NO);
  plant(B.snakePlant, -33.0, 2.1, 1.05); plant(B.fern, -11.3, 4.72, 1.1);
  put(F.consoleTable(1.2, 0.8, 0.32), -19.8, 4.86, NO, 1.2, 0.32); vase(-20.15, 0.8, 4.86, 0x9cc2a5, 0xe88a9a, 0.9); on(F.tableLamp(0.38), -19.4, 0.8, 4.87); glow(-19.4, 1.1, 4.87, 0.9, 0xffcf90, 0.4, { room: idxOf.hall });
  for (const x of [-29, -24.4, -19.8, -15.2]) rug(x, 3.38, 3.9, 1.25, 0);
}

// ---------- 生活感：把空著的牆面和角落補滿 ----------
const fans = [];
export const movers = [];   // 自己會動的擺設，也拿得起來
const vac = liveMesh(D.robotVac(), -3, 0, -0.75, 0);   // 掃地機器人，自己來回掃
{
  const hangUp = (kit, x, z, ry = 0) => place(kit, x, z, ry, { y: H }), low = { tall: false };   // 從天花板垂下來的
  // 吊扇：客廳兩台、餐桌上一台
  for (const [x, z, a] of [[-4.3, -1.85, 0], [0.65, -1.85, 0.7], [-3.2, 9.8, 0.3]]) {
    const m = liveMesh(D.ceilingFan(), x, H, z, a);
    zoneGroup('open').add(m);
    addFade(m, new THREE.Box3(new THREE.Vector3(x - 0.72, H - 0.65, z - 0.72), new THREE.Vector3(x + 0.72, H - 0.4, z + 0.72)));
    fans.push(m); movers.push({ mesh: m, label: labelOf('ceilingFan') });
  }
  zoneGroup('open').add(vac); movers.push({ mesh: vac, label: labelOf('robotVac') });
  // 客廳：開飲機、冷氣、立扇；玄關的紙箱；浴室門外的角落
  put(D.waterCooler(), -8.4, -8.68, SO, 0.42, 0.38);
  hang(D.splitAC(), -1.6, 2.9, -8.88, SO); hang(D.splitAC(0.9), 4.63, 2.85, 0.4, WE);
  put(D.catTree(), -7.25, -8.5, SO, 0.5, 0.45); put(D.beanBag(0xf7c648), -4.75, -4.7, 2.5, 0.8, 0.8, low); put(D.beanBag(0x35b0a8), -4.5, -5.9, 1.9, 0.8, 0.8, low); place(D.toys(), 0.5, -6.75, 0.3, low);
  put(D.parcels(), 6.1, -8.45, 0.15, 0.95, 0.5, low);
  put(F.oldFan(), -4.35, -6.85, 0.75, 0.36, 0.36, low);
  hangUp(D.hangingPlant(), 12.75, 2.2); hangUp(D.hangingPlant(P.celadon), 12.75, 4.62, 1.3);
  put(F.bookcase(1.6, 1.15, 0.36, 11, P.wood), 6.5, 4.84, NO, 1.6, 0.36, low); vase(6.95, 1.15, 4.84, 0xf1ead9, 0xe88a9a, 0.8); on(B.photoStand(P.brass, paint(7, 0.115, 0.155)), 6.1, 1.15, 4.84, NO + 0.2);
  art(3, 0.9, 0.62, 6.5, 2.0, 5.03, NO); art(2, 0.6, 0.8, 11.3, 1.95, 5.03, NO); art(0, 0.8, 0.58, 6.5, 1.95, 1.72, SO); art(5, 0.55, 0.55, 11.4, 1.95, 1.72, SO);
  // 玄關：門兩邊的桔子樹、福字、一整面小畫
  for (const x of [7.55, 10.45]) put(D.kumquat(), x, -8.55, x, 0.4, 0.4, low);
  hang(D.fu(SIGN.fu, 0.3), 9, 2.72, -8.88, SO);
  art(7, 0.9, 0.62, 5.95, 1.95, -8.88, SO); art(5, 0.4, 0.4, 6.85, 2.16, -8.88, SO); art(0, 0.4, 0.4, 6.85, 1.7, -8.88, SO); art(3, 0.46, 0.66, 11.45, 1.95, -8.88, SO); art(1, 0.46, 0.66, 12.15, 1.95, -8.88, SO);
  put(D.willowVase(), 12.88, -8.68, 0, 0.3, 0.3, low);
  // 浴室：長凳和毛巾、綠色植物、洗手台前的踏墊
  put(F.bench(1.2, 0.42, 0.36, P.honey), 6.9, 1.28, NO, 1.2, 0.36, low);
  { const k = new Kit(); [0xf0ead8, 0x8fbfa4, 0xe9b8a2].forEach((c, i) => k.add(soft(0.3, 0.065, 0.22, 0.028, 3), mt(c, 0.95, { d: CLOTH }), 0, 0.034 + i * 0.062, 0, { ry: i * 0.07 })); k.tag = labelOf('*towels'); on(k, 6.55, 0.42, 1.28); }
  plant(B.snakePlant, 10.5, -2.9, 1.0, P.white); hangUp(D.hangingPlant(P.white), 12.8, 1.1); rug(5.98, 0.4, 0.7, 1.1, 1, { tint: 0x9fd0b6 });
  // 書房：台灣地圖、寫毛筆字的桌子、門邊的矮櫃
  hang(D.islandMap(), -20.63, 1.8, -2.45, EA);
  put(F.consoleTable(1.5, 0.8, 0.45), -12.9, 1.23, NO, 1.5, 0.45, low); on(D.inkSet(SIGN.ink), -12.9, 0.8, 1.22, NO); place(F.stool(0.44, 0.17, P.wood), -12.9, 0.62, 0, low);
  put(F.cabinet(1.3, 0.8, 0.4, { cols: 3 }), -19.0, 1.26, NO, 1.3, 0.4, low); vase(-18.55, 0.8, 1.26, 0x9cc2a5, 0xf5f0e2, 0.85); on(F.hardback(0x2d6a45), -19.1, 0.8, 1.26, 0.2); on(F.hardback(0x9c2f2a), -19.1, 0.85, 1.26, -0.1); on(B.photoStand(P.wood, paint(4, 0.115, 0.155)), -19.45, 0.8, 1.26, NO - 0.2);
  // 客房：老電視；主臥室：矮櫃和收音機
  put(D.oldTV(), -26.0, -8.6, SO, 0.9, 0.44, low); put(D.willowVase(), -33.05, -8.55, 1, 0.3, 0.3, low);
  put(F.drawers(1.3, 0.82, 0.42, { mat: P.wood, rows: 2, cols: 2 }), -18.5, 5.5, SO, 1.3, 0.42, low); on(B.radio(), -18.8, 0.82, 5.48, 0.1); vase(-18.05, 0.82, 5.48, 0xf1ead9, 0xd84a4a, 0.8); hangUp(D.hangingPlant(), -19.45, 16.0, 0.6);
  // 廚房：菜櫥、陶甕、蒜頭辣椒；地基主矮桌這一角掛上福字
  put(D.foodCupboard(), 4.4, 9.35, WE, 0.42, 1.0); put(D.clayJars(), -8.75, 12.35, EA, 0.75, 1.0, low); hang(D.garlicBraid(), -9.13, 1.85, 11.6, EA); hangUp(D.hangingPlant(P.celadon), 1.55, 15.95, 2);
  hang(D.fu(SIGN.fu, 0.34), 4.63, 1.42, 13.6, WE);
  // 後陽台：洗衣台、竹竿上的衣服、花架
  put(D.laundrySink(), 5.18, 8.2, EA, 0.58, 1.4, low); hangUp(D.laundryPole(), 12.2, 9.3, EA); put(D.plantSteps(), 6.9, 15.95, NO, 1.4, 0.62, low);
  // 和室：紙燈、火缽、圓窗
  put(D.andon(), -27.15, 8.75, 0, 0.32, 0.32, low); glow(-27.15, 0.42, 8.75, 1.3, 0xffcf90, 0.42, { room: idxOf.tea }); LAMPS.push({ x: -27.15, y: 0.5, z: 8.75, r: 0.14, k: 0.35, room: idxOf.tea, group: 'main' });
  put(D.hibachi(), -25.9, 13.2, 0, 0.46, 0.46, low); hang(D.roundWindow(0.48), -27.63, 1.55, 13.66, EA);
  // 走廊盡頭、儲藏室、院子
  hangUp(D.hangingPlant(), -33.0, 4.6, 0.9);
  put(D.bicycle(0x7a3b2a), -28.2, 11.4, EA, 0.5, 1.85, low); put(D.clayJars(), -33.0, 6.2, EA, 0.75, 1.0, low);
  place(D.stoneTable(), 0.4, -13.1, 0, { room: OUT, zoneKey: 'yard-n', tall: false }); addSolid(0.4, -13.1, 1.9, 1.9);
}

// ---------- 搖椅（浴室門外靠窗的角落） ----------
export const rocker = { tilt: new THREE.Group(), amp: 0 };
{
  const g = new THREE.Group();
  g.position.set(12.2, 0, 3.4); g.rotation.y = Math.PI / 2;   // 面向西邊的客廳
  rocker.tilt.add(new THREE.Mesh(F.rockingChair().geometry(), live));
  g.add(rocker.tilt);
  scene.add(g);
  addSolid(12.2, 3.4, 0.6, 0.6);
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
taken.push(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(-7.1, 1.5, 16.35), new THREE.Vector3(0.4, 0.5, 0.2)));   // 灶神像（lore.js 貼的）

buildStage();
scene.add(buildGlows());
// 陽光（晚上是月光）從窗戶斜斜照進來的光束：每扇窗幾片很淡的光幕，沿著太陽的方向落到地上
{
  const p = [], uv = [], ak = [], ix = [];
  for (const q of PANES) {
    if (q.shoji || q.w < 1) continue;
    const n = [Math.sin(q.ry), Math.cos(q.ry)], d = SUNS[Math.abs(n[1]) > 0.5 ? (n[1] > 0 ? 'n' : 's') : (n[0] > 0 ? 'w' : 'e')], a = [n[1], -n[0]], y0 = q.y - q.h / 2, y1 = q.y + q.h / 2;
    const at = (u, y) => [q.x + a[0] * u + n[0] * 0.14, y, q.z + a[1] * u + n[1] * 0.14], fan = (A, B, k) => {   // A、B 兩點沿著陽光推到地面
      const i = p.length / 3, far = v => { const t = Math.min(6.5, (v[1] - 0.02) / -d[1]); return [v[0] + d[0] * t, v[1] + d[1] * t, v[2] + d[2] * t]; };
      p.push(...A, ...B, ...far(A), ...far(B)); uv.push(0, 0, 1, 0, 0, 1, 1, 1); ak.push(k, k, k, k); ix.push(i, i + 1, i + 3, i, i + 3, i + 2);
    };
    for (let i = 0; i < 5; i++) { const u = (i - 2) / 5 * q.w; fan(at(u, y0), at(u, y1), 0.55 + 0.25 * Math.sin(i * 2.3 + q.x)); }
    for (let i = 0; i < 4; i++) fan(at(-q.w / 2, y0 + q.h * (i + 0.5) / 4), at(q.w / 2, y0 + q.h * (i + 0.5) / 4), 0.5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(ak, 1)); g.setIndex(ix);
  const m = new THREE.Mesh(g, shaftMat()); m.renderOrder = 5; m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m);
}

// ====================================================================
// 心願道具：遺失的懷錶
// ====================================================================
export function spawnLostItem(avoidX, avoidZ) {
  const spots = POI.lostSpots.filter(s => Math.hypot(s.x - avoidX, s.z - avoidZ) > 5);
  const s = pick(spots.length ? spots : POI.lostSpots);
  return { prop: prop(F.pocketWatch(), '🕰️ 舊懷錶', s.x, 0.06, s.z, 0.06, 'watch', s.x), roomName: roomName(s.x, s.z) };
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
    const g = liveMesh(F.dirtPile(), spot.x, 0.02, spot.z, 0, liveDouble);
    const entry = { kind: 'dirt', obj: g, name: '🧹 髒亂', r: 1.8 };
    const d = { spot, mesh: g, entry };
    entry.dirt = d;
    interactables.push(entry);
    dirts.push(d);
  }
}
export function cleanDirt(d) {
  scene.remove(d.mesh);
  disposeTree(d.mesh);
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
// 把每盞燈現在亮不亮交給材質；人在那間房裡關燈時整個畫面再暗一截，看得出差別
// 閃燈每秒約 2.5 次，刻意不閃太快，避免刺眼
function applyFlicker() {
  const here = roomAt(player.x, player.z)?.id, k = DAY.lamp + (NIGHT.lamp - DAY.lamp) * nightK, on = {};
  let level = 1;
  for (const id in roomLights) {
    const r = roomLights[id];
    const blink = flickers.some(f => (!f.id || f.id === id) && Math.floor(f.t * 5) % 2 === 0);
    const off = blink ? r.on : !r.on;   // 已經關燈的房間反過來：黑暗中突然閃亮一下
    on[id] = off ? 0 : k;
    G.uSelf.value[r.i] = off ? 0 : 1;
    // 關著燈時要還看得到路，所以比閃燈那一瞬間亮一些；晚上本來就暗，壓少一點
    if (off && id === here) level = r.on ? 0.3 : state.isNight || napTo ? 0.8 + 0.12 * napK : 0.62;
  }
  const open = OPEN.map(id => on[id]);
  ROOMS.forEach((r, i) => { if (OPEN_ROOMS.has(i)) G.uRooms.value[i].set(...open); else G.uRooms.value[i].set(on[r.id], 0, 0, 0); });
  G.uRooms.value[OUT].set(DAY.out + (NIGHT.out - DAY.out) * nightK, 0, 0, 0);
  G.uSelf.value[OUT] = nightK;
  renderer.toneMappingExposure = EXPOSURE * level;
  G.uDim.value = 1 - (1 - level) * 0.8;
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
  if (state.blackout) return false;   // 停電：怎麼按都沒用
  r.on = !r.on;
  drawSwitch(ROOMS[r.i]);
  applyFlicker();
  return r.on;
}
// 主人上床睡覺：全屋的燈一盞接一盞關掉，連電視也關；睡醒再全部打開。玩家中途自己去開某一盞也可以
const lampQueue = [];
let lampT = 0, candle = 0;
export function setBedtime(asleep, quiet = false) {
  napTo = asleep ? 1 : 0;
  lampQueue.length = 0;
  for (const id of ['kitchen', 'balcony', 'living', 'entry', 'bath', 'hall', 'study', 'guest', 'tea', 'storage', 'bedroom']) if (roomLights[id] && roomLights[id].on === asleep) lampQueue.push(id);
  if (quiet) { while (lampQueue.length) toggleLight(lampQueue.shift()); napK = napTo; applySky(); }
}
// 停電／復電：on＝有電。復電時，主人醒著就全部打開
export function setPower(on) {
  if (on === !state.blackout) return;
  if (!on) {
    for (const r of ROOMS) if (roomLights[r.id].on) { roomLights[r.id].on = false; drawSwitch(r); }
    lampQueue.length = 0; state.blackout = true;
    setTV(false); if (state.pcOn) setPC(false);
  } else {
    state.blackout = false;
    if (!napTo) { allLightsOn(); setTV(true); }
  }
  SFX.power(); applyFlicker();
}
function updateBedtime(dt) {
  if (napK !== napTo) { napK = napTo > napK ? Math.min(napTo, napK + dt / 2.6) : Math.max(napTo, napK - dt / 1.6); applySky(); }
  candle += ((state.blackout ? 1 : 0) - candle) * Math.min(1, dt * 3);   // 停電時神明桌點著蠟燭
  G.uShrine.value.w = Math.max(napK, candle * 0.9) * (1.75 + 0.22 * Math.sin(G.uTime.value * 7.3) * Math.sin(G.uTime.value * 2.1) + 0.12 * Math.sin(G.uTime.value * 17));   // 燭光一樣微微地晃
  if (!lampQueue.length || (lampT -= dt) > 0) return;
  lampT = 0.2;
  const id = lampQueue.shift(), on = napTo === 0;
  if (roomLights[id].on !== on) { toggleLight(id); if (insideHouse(player.x, player.z)) SFX.light(on); }
}
export function allLightsOn() { for (const id in roomLights) if (!roomLights[id].on) toggleLight(id); }

// 封門符：貼在前後門內側，貼著的時候地基主出不了屋子
const seals = [];
for (const z of [HOUSE.z0, HOUSE.z1]) {
  const d = doors.find(q => q.x === 9 && q.z === z), s = z < 0 ? 1 : -1;
  const m = new THREE.Mesh(new Kit().pic(0.4, 0.6, SIGN.seal, d.half, 1.6, s * 0.075, s > 0 ? 0 : Math.PI, { e: 0.35 }).geometry(), liveArt);   // 貼在門扇上，跟著門一起動
  m.visible = false;
  d.pivot.add(m);
  seals.push(m);
}
export function setSeal(on) { for (const m of seals) m.visible = on; }

// 符紙：道士進門後，每個空間靠戶外的牆內側都貼上幾張。只是看得到，擋人的是上面的封門符
export let papers = null;
function buildPapers() {
  // 已經有東西的地方（窗、門、畫、電視、高家具）不貼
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
  papers = new THREE.InstancedMesh(new Kit().pic(0.26, 0.62, SIGN.talisman, 0, 0, 0, 0, { e: 0.15 }).geometry(), liveArt, spots.length);
  const o = new THREE.Object3D();
  spots.forEach((s, i) => {
    o.position.set(s.x, s.y + Math.sin(i * 7) * 0.05, s.z);
    o.rotation.set(0, Math.atan2(s.nx, s.nz), Math.sin(i * 13) * 0.09, 'YXZ');   // 手貼的，有點歪
    o.updateMatrix();
    papers.setMatrixAt(i, o.matrix);
  });
  papers.userData.spots = spots;
  papers.frustumCulled = false;
  papers.visible = false;
  scene.add(papers);
}
buildPapers();
export function setPapers(on) { papers.visible = on; }

export function flickerRoom(id = null, dur = 0.6) { flickers.push({ id, t: dur }); }

export function setTV(on) {
  state.tvOn = on;
  tv.mat.emissiveIntensity = on ? 1 : 0;
  SFX.tv();
}

export function setPC(on) {
  state.pcOn = on;
  pc.mat.emissiveIntensity = on ? 1 : 0;
  SFX.tv();
}
export function shuffleMahjong() { mahjong.t = 1.6; }
function layTiles() { mahjong.tiles.forEach((m, i) => { m.mesh.updateMatrix(); mahjong.mesh.setMatrixAt(i, m.mesh.matrix); }); mahjong.mesh.instanceMatrix.needsUpdate = true; }
layTiles();

// 金色光點：吸香火時從矮桌飛過來，也給其他法力效果用
export const sparks = new Sparks(220);
scene.add(sparks.mesh);
export function absorbBurst(count, strong, target) {
  const sx = POI.altar.x + 0.1, sy = 0.9, sz = POI.altar.z;
  for (let i = 0; i < count; i++) {
    const side = (Math.random() - 0.5) * 1.2, arc = 0.4 + Math.random() * 0.6, dur = 0.7 + Math.random() * 0.35;
    for (let j = 0; j < 4; j++) sparks.emit({   // 每顆後面拖三顆小的，像流星
      wait: i * 0.05 + j * 0.03, dur, size: (strong ? 0.26 : 0.17) * (1 - j * 0.22), k: 1 - j * 0.24,
      at: (t, v) => { const s = t * t * (3 - 2 * t), k = Math.sin(t * Math.PI); v.set(sx + (target.x - sx) * s + k * side, sy + (target.y - 0.1 - sy) * s + k * arc, sz + (target.z - sz) * s); },
    });
  }
}

// 魂飛魄散：身體化成光點往上飄走；back＝反過來聚攏回來
export function scatterBurst(x, z, back = false) {
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.42, up = 0.7 + Math.random() * 1.1, turn = (Math.random() - 0.5) * 2.4;
    sparks.emit({
      wait: Math.random() * (back ? 0.3 : 1.1), dur: back ? 0.8 : 1.3 + Math.random() * 0.8, size: 0.1 + Math.random() * 0.12, k: 0.9,
      at: (t, v) => { const s = back ? 1 - t : t, q = r + s * 0.5; v.set(x + Math.sin(a + turn * s) * q, 0.14 + up * s, z + Math.cos(a + turn * s) * q); },
    });
  }
}

// 第一晚親手護住的燈，留在自家矮桌上方。三盞共用一份動態網格，不改烘焙或碰撞。
let votiveLights;
function showLanterns(count) {
  if (!votiveLights) {
    const k = new Kit(), trim = mt(0xffcd62, .55, {e:.72});
    const silk = mt(0xfe4b1b,.5,{e:1.1});
    for (let i=0; i<3; i++) {
      const z = (i-1)*.6, y = i === 1 ? 2 : 2.14;
      k.add(tube([[.35,2.52,z],[0,2.52,z],[0,y+.15,z]], .013), P.darkWood);
      k.add(ball(.181,16,10,.08,.92,.16),silk,0,y,z);
      for (let j=0; j<8; j++) {
        k.add(tube([[.053,-.151,0],[.148,-.093,0],[.184,0,0],[.148,.093,0],[.053,.151,0]],.006,4),trim,0,y,z,{ry:j*Math.PI/4});
      }
      for (const sign of [-1,1]) k.add(cyl(.075,.075,.03,12),trim,0,y+sign*.15-.015,z);
      k.add(cyl(.021,.012,.13),P.redDeep,0,y-.3,z);
      k.add(ball(.03),trim,0,y-.19,z);
    }
    votiveLights = new THREE.Mesh(k.geometry(), live);
    votiveLights.position.set(4.3,0,POI.altar.z);
    scene.add(votiveLights);
  }
  const geo = votiveLights.geometry;
  geo.setDrawRange(0,geo.index.count / 3 * count);
}

export function updateWorld(dt, t) {
  if (state.book.lanterns && (!votiveLights || votiveLights.userData.count !== state.book.lanterns)) {
    showLanterns(state.book.lanterns);
    votiveLights.userData.count = state.book.lanterns;
  }
  G.uTime.value = t;
  started = true;
  if (nightK !== nightTo) { nightK = nightTo > nightK ? Math.min(nightTo, nightK + dt / 3) : Math.max(nightTo, nightK - dt / 3); applySky(); }
  if (stormK !== stormTo || bolt > 0) { stormK = stormTo > stormK ? Math.min(stormTo, stormK + dt / 4) : Math.max(stormTo, stormK - dt / 6); bolt = Math.max(0, bolt - dt * 2.4); applySky(); }
  updateBedtime(dt);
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
    f.mesh.rotation.y = Math.cos(f.ph) > 0 ? Math.sin(t * 9 * k + f.y * 40) * 0.16 : Math.PI + Math.sin(t * 9 * k + f.y * 40) * 0.16;
  }
  rocker.amp += ((state.sitting?.seat.rock ? 1 : 0) - rocker.amp) * Math.min(1, dt * 1.5);
  rocker.tilt.rotation.x = Math.sin(t * 2.6) * 0.13 * rocker.amp;
  for (const f of fans) f.rotation.y += dt * 2.4;
  // 掃地機器人：沿著客廳中間的走道來回，到底就慢慢轉身
  const lap = (t * 0.35) % 22, go = lap < 10 ? lap : lap < 11 ? 10 : lap < 21 ? 21 - lap : 0, turn = lap < 10 ? 0 : lap < 11 ? lap - 10 : lap < 21 ? 1 : 22 - lap;
  vac.position.x = -7.2 + go; vac.position.z = -0.75 + Math.sin(go * 1.9) * 0.16; vac.rotation.y = Math.PI / 2 + turn * Math.PI + Math.sin(t * 2.3) * 0.12;
  glowCtl.uTv.value += ((state.tvOn ? 1 : 0) - glowCtl.uTv.value) * Math.min(1, dt * 8);
  if (mahjong.t > 0) {
    mahjong.t = Math.max(0, mahjong.t - dt);
    const k = Math.min(1, mahjong.t / 0.5);
    for (let i = 0; i < mahjong.tiles.length; i++) {
      const m = mahjong.tiles[i];
      m.mesh.position.x = m.hx * (1 - k * 0.5) + Math.sin(t * 23 + i * 1.7) * 0.07 * k;
      m.mesh.position.z = m.hz * (1 - k * 0.5) + Math.cos(t * 19 + i * 2.3) * 0.07 * k;
      m.mesh.rotation.y = m.ry + Math.sin(t * 15 + i) * 1.2 * k;
    }
    layTiles();
  }
  // 香的煙：細細一縷往上飄，越高越散
  for (const p of smoke) {
    p.k = (p.k + dt * 0.24) % 1;
    const h = p.k * 1.5, w = 0.015 + p.k * 0.1;
    incense.set(p.i, p.x + Math.sin(t * 0.9 + h * 4.2 + p.i) * w, p.y0 + h, p.z + Math.cos(t * 0.7 + h * 3.4) * w, 0.05 + p.k * 0.24, Math.sin(Math.min(1, p.k * 5) * Math.PI / 2) * (1 - p.k) ** 1.4 * 0.4, p.turn + t * 0.25);
  }
  incense.flush();
  sparks.update(dt);
}
applySky();
applyFlicker();

// 所有碰撞盒建好之後，烘出尋路格網（門洞自然就是通路）
buildGrid([...solid, ...outerBoxes], [...wallBoxes, ...outerBoxes]);

// 事先算好的光線。沒有這個檔案（或家具改過還沒重算）時，全屋先用平均亮度
export const lightReady = loadLight(lightFiles);
