// 沒有用途的擺設都拿得起來：花瓶、椅子、畫、餐桌、腳踏車…
//   擺設平常和同一區的東西合成一個大網格（畫起來快，光也是事先算好的）。拿起來時把它從大網格裡藏掉，另外做一個單獨的；放回去再還原。
//   擺在上面的東西會跟著一起走。有用途的（坐、躲、彈、看…）不能拿，免得功能不見
import { THREE, player } from './core.js';
import { scene, interactables, grabbables, movers, wallBoxes, insideHouse, renderer, camera, lightReady } from './world.js';
import { pieces, artMap } from './stage.js';
import { material } from './shade.js';
import { dimGlows } from './fx.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), NEAR = 1.7, HOLD = 1.1;   // HOLD：拿在手上最大幾公尺，更大的會縮小
const mat = material('live', { map: true, double: true });
mat.uniforms.map = artMap;

// ---------- 哪些有用途 ----------
const fnBoxes = interactables.filter(e => !['prop', 'switch', 'dirt', 'stove'].includes(e.kind)).map(e => new THREE.Box3().setFromObject(e.obj).expandByScalar(0.03));
const vol = b => { b.getSize(V); return Math.max(V.x, 0.02) * Math.max(V.y, 0.02) * Math.max(V.z, 0.02); };
const useful = b => fnBoxes.some(f => f.intersectsBox(b) && vol(f.clone().intersect(b)) > 0.35 * Math.min(vol(f), vol(b)));
export const loose = [];
function make(o) {
  const b = o.box, size = b.getSize(new THREE.Vector3()), max = Math.max(size.x, size.y, size.z);
  const p = {
    ...o, piece: true, mesh: null, out: false, groundY: 0.02, tag: null, big: max > 0.75, fit: Math.min(1, HOLD / max), riders: [], base: null,
    homePos: new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2), homeRot: new THREE.Euler(),
    state: 'home', vel: new THREE.Vector3(), spin: new THREE.Vector3(), landTimer: 0, hitChecked: false, infused: false,
  };
  p.entry = { kind: 'prop', prop: p, name: p.label, r: NEAR, obj: null };
  return p;
}
for (const o of pieces) if (o.label && !useful(o.box)) loose.push(make(o));
for (const m of movers) { m.mesh.updateMatrixWorld(true); loose.push(make({ ...m, src: m.mesh, box: new THREE.Box3().setFromObject(m.mesh) })); }

// ---------- 誰放在誰上面 ----------
const under = (box, x, y, z) => x > box.min.x - 0.02 && x < box.max.x + 0.02 && z > box.min.z - 0.02 && z < box.max.z + 0.02 && y > box.min.y + 0.1 && y < box.max.y + 0.03;
function baseOf(pos, self) {
  let best = null;
  for (const s of loose) if (s !== self && !s.src && !s.wall && !s.rug && s.box.min.y < pos.y - 0.1 && under(s.box, pos.x, pos.y, pos.z) && (!best || s.box.min.y > best.box.min.y)) best = s;
  return best;
}
const link = p => { p.base = baseOf(p.homePos, p); p.base?.riders.push(p); };
for (const p of loose) if (!p.wall && !p.src && !p.rug && p.homePos.y > 0.12) link(p);
// 上面放著有用途的東西（電話、電腦、魚缸）：這張桌子就不能拿，不然它們會浮在空中
const holds = b => fnBoxes.some(f => { f.getCenter(V); return f.min.y > b.min.y + 0.3 && f.min.y < b.max.y + 0.06 && f.max.y > b.max.y && under(b, V.x, Math.min(f.min.y + 0.03, b.max.y), V.z); });
for (let i = loose.length - 1; i >= 0; i--) {
  const p = loose[i];
  if (p.wall || p.src || p.rug || !holds(p.box)) continue;
  for (const r of p.riders) r.base = null;
  if (p.base) p.base.riders.splice(p.base.riders.indexOf(p), 1);
  loose.splice(i, 1);
}

// ---------- 從大網格抽出來、放回去 ----------
function build(p) {
  if (p.src) return p.src.geometry;
  const g = p.k.mesh.geometry, out = new THREE.BufferGeometry(), o = p.homePos;
  for (const [name, n] of [['position', 3], ['normal', 4], ['aCol', 4], ['aMat', 4], ['aUv', 2]]) { const a = g.attributes[name]; out.setAttribute(name, new THREE.BufferAttribute(a.array.slice(p.v0 * n, p.v1 * n), n, a.normalized)); }
  const q = out.attributes.position.array;
  for (let i = 0; i < q.length; i += 3) { q[i] -= o.x; q[i + 1] -= o.y; q[i + 2] -= o.z; }
  out.setIndex([...(p.ix || g.index.array.slice(p.i0, p.i1))].map(i => i - p.v0));
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}
function hide(p, on) {
  if (p.src) p.src.visible = !on;
  else {
    const ix = p.k.mesh.geometry.index;
    p.ix ||= ix.array.slice(p.i0, p.i1);
    if (on) ix.array.fill(p.v0, p.i0, p.i1); else ix.array.set(p.ix, p.i0);
    ix.needsUpdate = true;
  }
  if (/燈/.test(p.label)) dimGlows(p.box, on);
}
function lift(p) {
  if (p.out) return;
  if (p.src) { p.homePos.copy(p.src.position); p.homeRot.copy(p.src.rotation); }   // 掃地機器人一直在走
  hide(p, true);
  p.mesh ||= new THREE.Mesh(build(p), mat);
  p.mesh.position.copy(p.homePos); p.mesh.rotation.copy(p.homeRot); p.mesh.scale.setScalar(1);
  p.entry.obj = p.mesh; p.out = true;
  scene.add(p.mesh);
  p.mesh.updateMatrixWorld(true);
  for (const g of grabbables) if (g.base === undefined) { g.base = null; if (g.homePos.y > 0.12) link(g); }   // 茶壺、聖物這些後來才放上去的，也認得底下是哪張桌子
  for (const r of p.riders) if (r.state === 'home') { if (r.piece) lift(r); p.mesh.attach(r.mesh); }
}
// 拿到手上（或從別的東西上面拿走）
export function takeUp(p) {
  if (p.piece) lift(p);
  if (p.mesh.parent !== scene) scene.attach(p.mesh);
  if (p.piece) { p.mesh.scale.setScalar(p.fit); p.mesh.rotation.set(0, p.homeRot.y, 0); }
}
// 回到原來的地方；底下的桌子正好被拿走的話，就待在那張桌子上
export function putHome(p) {
  p.state = 'home';
  const b = p.base;
  if (b?.out) {
    b.mesh.add(p.mesh);
    p.mesh.position.copy(p.homePos).sub(b.homePos); p.mesh.rotation.copy(p.homeRot); p.mesh.scale.setScalar(1);
  } else {
    if (p.mesh.parent !== scene) scene.add(p.mesh);
    p.mesh.position.copy(p.homePos); p.mesh.rotation.copy(p.homeRot);
    if (p.piece) p.mesh.scale.setScalar(1);
    if (p.piece) { scene.remove(p.mesh); hide(p, false); p.out = false; }
  }
  if (!p.out) for (const r of p.riders || []) if (r.mesh?.parent === p.mesh) putHome(r);
}

// ---------- 對準、點選 ----------
// 擺設用「最靠近的一邊」算距離：長桌站在哪一頭都拿得到
function spot(p, out) {
  if (p.out) return p.mesh.getWorldPosition(out);
  if (p.src) return p.src.getWorldPosition(out);
  if (p.rug) return out.copy(p.homePos);
  return out.set(Math.min(Math.max(player.x, p.box.min.x), p.box.max.x), p.homePos.y, Math.min(Math.max(player.z, p.box.min.z), p.box.max.z));
}
// 中間有沒有牆：整條線都算，貼著牆的流理台才不會從院子被拿走
function walled(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  for (const b of wallBoxes) {
    let t0 = 0, t1 = 1;
    for (const [a, d, lo, hi] of [[ax, dx, b.minX, b.maxX], [az, dz, b.minZ, b.maxZ]]) {
      if (Math.abs(d) < 1e-6) { if (a < lo || a > hi) t1 = -1; continue; }
      const p = (lo - a) / d, q = (hi - a) / d;
      t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    }
    if (t0 <= t1) return true;
  }
  return false;
}
export function pieceReach(p, extra = 0) {
  if (p.state === 'flying' || (!p.out && !p.src && insideHouse(player.x, player.z) !== insideHouse(p.homePos.x, p.homePos.z))) return -1;   // 屋裡的不能從門外拿
  spot(p, V);
  const dx = V.x - player.x, dz = V.z - player.z, d = Math.hypot(dx, dz);
  if (d > NEAR + extra) return -2;
  const k = d > 0.18 ? 1 - 0.15 / d : 0;   // 掛在牆上的：看到牆面前一點點就算看得到
  const ex = player.x + dx * k, ez = player.z + dz * k;
  if (walled(player.x, player.z, ex, ez)) return -1;
  // 葉子有時會穿到牆的另一面：最近的那一點和東西中間也不能隔著牆
  return !p.out && !p.src && walled(ex, ez, ex + (p.homePos.x - ex) * 0.85, ez + (p.homePos.z - ez) * 0.85) ? -1 : d;
}
// 走近時自動對準：分數和 player.js 的 findTarget 用同一把尺，擺設多扣一點，正對著它才輪到它
export function nearPiece(fx, fz, score) {
  let best = null;
  for (const p of loose) {
    if (Math.abs(p.homePos.x - player.x) > 6 && !p.out && !p.src) continue;
    const d = pieceReach(p);
    if (d < 0) continue;
    if (p.out) V2.copy(V); else p.box.getCenter(V2);
    if (p.src) spot(p, V2);
    const cx = V2.x - player.x, cz = V2.z - player.z, c = Math.hypot(cx, cz), dot = c > 0.3 ? (cx * fx + cz * fz) / c : 0.6;
    if (dot < 0.35) continue;
    const s = Math.min(d + 0.35, c) - dot * 0.9 + 0.7 + (p.rug ? 0.9 : 0);
    if (s < score) { score = s; best = p.entry; }
  }
  return best;
}
// 手指點到哪一件：先看方塊，再一片一片三角形比對，才不會點到旁邊的。soft＝只點到空隙（桌腳中間、花的縫），沒點到別的才算
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), H = new THREE.Vector3();
export function pieceHits(ray) {
  const out = [];
  let soft = null, size = 9;
  for (const p of loose) {
    if (pieceReach(p, 1) < 0) continue;
    if (p.out || p.src) { const h = ray.intersectObject(p.out ? p.mesh : p.src, false)[0]; if (h) out.push({ entry: p.entry, distance: h.distance }); continue; }
    if (!ray.ray.intersectsBox(p.box)) continue;
    const g = p.k.mesh.geometry, ix = g.index.array, at = g.attributes.position;
    let near = 1e9;
    for (let i = p.i0; i < p.i1; i += 3) {
      A.fromBufferAttribute(at, ix[i]); B.fromBufferAttribute(at, ix[i + 1]); C.fromBufferAttribute(at, ix[i + 2]);
      if (ray.ray.intersectTriangle(A, B, C, false, H)) near = Math.min(near, H.distanceTo(ray.ray.origin));
    }
    const v = vol(p.box);
    if (near < 1e9) out.push({ entry: p.entry, distance: near }); else if (v < size) { size = v; soft = p.entry; }
  }
  return { out, soft };
}
// 材質先準備好，第一次拿東西時畫面才不會頓一下
lightReady.then(() => renderer.compileAsync(new THREE.Mesh(build(loose.find(p => !p.src)), mat), camera, scene)).catch(() => {});
window.__loose = loose;
