// 新手指路：主線要去的地方，地上鋪一條會往前流動的箭頭、目的地立一道光、上面那行字寫還有幾公尺，
// 換到新的目的地時，鏡頭會先自己轉過去。要去哪裡由 hooks.goal() 說（story.js），有寫 to 的才指路。
import { THREE, state, player, hooks, lerpAngle } from './core.js';
import { scene } from './world.js';
import { findPath } from './nav.js';
import { dialog } from './ui.js';
import { gazing } from './gaze.js';
import { T } from './i18n.js';

const MAX = 30, GAP = 1.15, NEAR = 2.4;
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
// 箭頭：金黃色加深色邊，亮的地板、暗的地板都看得清楚
const arrow = canvasTex(128, 128, x => {
  const v = () => { x.beginPath(); x.moveTo(20, 84); x.lineTo(64, 38); x.lineTo(108, 84); };
  x.lineCap = x.lineJoin = 'round';
  v(); x.strokeStyle = 'rgba(92,38,6,0.9)'; x.lineWidth = 38; x.stroke();
  v(); x.strokeStyle = '#ffcf3a'; x.lineWidth = 24; x.stroke();
});
const flat = o => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...o });
const trail = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2), flat({ map: arrow }), MAX);
trail.frustumCulled = false; trail.visible = false; trail.renderOrder = 3;
// 目的地的光柱：隔著牆也看得到，走近時變淡，不擋住東西
const beam = new THREE.Group(), beamMat = flat({
  side: THREE.DoubleSide, depthTest: false, map: canvasTex(64, 256, x => {
    for (let i = 0; i < 64; i++) {
      const side = Math.sin((i + 0.5) / 64 * Math.PI) ** 1.6, g = x.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, 'rgba(255,170,20,0)'); g.addColorStop(0.45, `rgba(255,166,16,${0.8 * side})`); g.addColorStop(1, `rgba(255,214,70,${side})`);
      x.fillStyle = g; x.fillRect(i, 0, 1, 256);
    }
  }),
});
for (const a of [0, Math.PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 2.8).translate(0, 1.4, 0).rotateY(a), beamMat); m.renderOrder = 4; beam.add(m); }
beam.visible = false;
scene.add(trail, beam);

let path = [], total = 0, planT = 0, flow = 0, key = '', turnT = 0, at = null;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), K = new THREE.Vector3();
function plan(g) {
  const pts = findPath(player.x, player.z, g.x, g.z);
  path = [{ x: player.x, z: player.z }, ...(pts.length ? pts : [{ x: g.x, z: g.z }])];
  total = 0;
  for (let i = 1; i < path.length; i++) total += path[i].d = Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
}
function along(s) {   // 路上第 s 公尺的位置和方向
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (s <= b.d || i === path.length - 1) { const k = b.d ? Math.min(1, s / b.d) : 1; return [a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, Math.atan2(-(b.x - a.x), -(b.z - a.z))]; }
    s -= b.d;
  }
  return [path[0].x, path[0].z, 0];
}
export const guiding = () => at;
export const guideNear = () => !!at && total < NEAR + 0.4 && Math.hypot(at.x - player.x, at.z - player.z) < NEAR;   // 看走過去的距離，隔著一道牆不算到了
export function guideBar() {
  if (!at || state.visitors.some(v => v.aggro > 0)) return null;
  if (guideNear() && state.heldName) return ['✋ 先按「放下」，把手上的東西放下來', 'guide'];
  return [guideNear() ? T`✨ 到了！按右下角發亮的「${at.act}」` : T`👉 跟著地上的箭頭走：${at.to}（${Math.max(1, Math.round(total))} 公尺）`, 'guide'];
}
export function guideTick(dt, looking) {
  const g = state.toAltar || state.downT > 0 || state.gameOver ? null : hooks.goal();
  at = g?.to ? g : null;
  document.body.classList.toggle('guide-near', guideNear()); document.body.classList.toggle('guiding', !!at);
  trail.visible = beam.visible = !!at;
  if (!at) { key = ''; return; }
  const k = `${at.to}`;
  if (k !== key) { key = k; planT = 0; turnT = 1.1; }
  if ((planT -= dt) <= 0) { planT = 0.35; plan(at); }
  // 換目的地時，鏡頭先轉過去看那條路；玩家自己在轉視角就不搶
  if (turnT > 0 && !dialog.active && !gazing()) {
    turnT = looking ? 0 : turnT - dt;
    const [x, z] = along(Math.min(total, 3)), dx = x - player.x, dz = z - player.z;
    if (Math.hypot(dx, dz) > 0.6) player.yaw = lerpAngle(player.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 5));
  }
  flow = (flow + dt * 1.5) % GAP;
  let n = 0;
  for (let s = 0.9 + flow; s < total - 0.4 && n < MAX; s += GAP) {
    const [x, z, a] = along(s), edge = Math.min(1, (s - 0.8) / 0.7, (total - 0.3 - s) / 0.7, (MAX - n) / 6);
    M.compose(V.set(x, 0.07, z), Q.setFromAxisAngle(UP, a), K.setScalar(Math.max(0.05, edge)));
    trail.setMatrixAt(n++, M);
  }
  trail.count = n; trail.instanceMatrix.needsUpdate = true;
  const d = Math.hypot(at.x - player.x, at.z - player.z), pulse = 0.85 + 0.15 * Math.sin(performance.now() / 260);
  beam.position.set(at.x, 0, at.z);
  beamMat.opacity = pulse * (d < 2 ? 0.38 : d < 9 ? 0.95 : 0.75);
}
