// 大師兄的雷法：掌心的紫色光球、地上的落點圈、一道會跳動的閃電
import { THREE } from './core.js';
import { scene, camera, sparks } from './world.js';

const own = m => { m.userData.own = true; return m; };
const TAU = Math.PI * 2;
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const soft = canvasTex(64, 64, x => { const g = x.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const ringTex = canvasTex(128, 128, x => {
  const g = x.createRadialGradient(64, 64, 8, 64, 64, 63); g.addColorStop(0, 'rgba(255,255,255,0.1)'); g.addColorStop(0.8, 'rgba(255,255,255,0.28)'); g.addColorStop(0.88, 'rgba(255,255,255,1)'); g.addColorStop(0.96, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(64, 64, 63, 0, TAU); x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 3; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; x.beginPath(); x.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40); x.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52); x.stroke(); }
});
// 閃電的橫切面：中間白、兩邊紫
const beamTex = canvasTex(4, 64, x => { const g = x.createLinearGradient(0, 0, 0, 64); for (const [t, c] of [[0, 'rgba(90,30,255,0)'], [0.28, 'rgba(140,70,255,0.5)'], [0.42, 'rgba(214,170,255,1)'], [0.5, 'rgba(255,255,255,1)'], [0.58, 'rgba(214,170,255,1)'], [0.72, 'rgba(140,70,255,0.5)'], [1, 'rgba(90,30,255,0)']]) g.addColorStop(t, c); x.fillStyle = g; x.fillRect(0, 0, 4, 64); });
const add = (map, color, opacity) => own(new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
const glowBall = (size, color) => { const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: soft, color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }))); s.scale.setScalar(size); s.material.userData.keepMap = true; s.renderOrder = 9; return s; };

// 掌心雷：set(0) 看不見，set(1) 是蓄滿了
export function palmOrb() {
  const g = new THREE.Group(), halo = glowBall(0.9, 0x9a4bff), mid = glowBall(0.42, 0xd9a8ff), core = glowBall(0.2, 0xffffff);
  g.add(halo, mid, core); g.visible = false;
  return {
    g,
    set(k, t) {
      g.visible = k > 0.01; if (!g.visible) return;
      const f = 1 + 0.16 * Math.sin(t * 31) + 0.1 * Math.sin(t * 47);
      halo.scale.setScalar((0.35 + 0.85 * k) * f); mid.scale.setScalar((0.18 + 0.32 * k) * f); core.scale.setScalar(0.1 + 0.15 * k);
      halo.material.opacity = 0.45 + 0.4 * k;
    },
  };
}
// 地上的落點圈：k＝蓄到幾成，locked＝位置已經定住，要快跑
export function boltRing() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), add(ringTex, 0xb06bff, 0.8));
  m.material.userData.keepMap = true; m.rotation.x = -Math.PI / 2; m.position.y = 0.055; m.renderOrder = 4; m.visible = false; scene.add(m);
  return {
    show(x, z, k, locked, t) { m.visible = true; m.position.x = x; m.position.z = z; m.rotation.z = t * (locked ? 6 : 1.6); m.scale.setScalar(1.5 - 0.5 * k); m.material.color.setHex(locked ? 0xff5a7a : 0xb06bff); m.material.opacity = locked ? 0.75 + 0.25 * Math.sin(t * 40) : 0.45 + 0.35 * k; },
    hide() { m.visible = false; },
    dispose() { scene.remove(m); m.geometry.dispose(); m.material.dispose(); },
  };
}

// ---------- 閃電：一條永遠面向鏡頭的帶子，每 0.045 秒換一次走向 ----------
const live = [], A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Vector3(), LIFE = 0.46;
function jag(a, b, n, amp) {
  const pts = [a.clone()]; D.subVectors(b, a); S.set(-D.z, 0, D.x).normalize(); E.set(0, 1, 0);
  for (let i = 1; i < n; i++) { const t = i / n, w = amp * Math.sin(t * Math.PI) ** 0.5; pts.push(new THREE.Vector3().copy(a).addScaledVector(D, t).addScaledVector(S, (Math.random() - 0.5) * 2 * w).addScaledVector(E, (Math.random() - 0.5) * 1.5 * w)); }
  pts.push(b.clone()); return pts;
}
function strip(pos, uv, idx, pts, w0, w1) {
  const b = pos.length / 3;
  pts.forEach((p, i) => {
    A.copy(pts[Math.min(i + 1, pts.length - 1)]).sub(pts[Math.max(i - 1, 0)]); B.copy(camera.position).sub(p); A.cross(B).normalize().multiplyScalar(w0 + (w1 - w0) * i / (pts.length - 1));
    pos.push(p.x + A.x, p.y + A.y, p.z + A.z, p.x - A.x, p.y - A.y, p.z - A.z); uv.push(i, 0, i, 1);
    if (i) { const q = b + i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); }
  });
}
function redraw(l) {
  const pos = [], uv = [], idx = [], len = l.a.distanceTo(l.b), n = Math.max(6, Math.round(len * 1.7)), main = jag(l.a, l.b, n, Math.min(0.42, len * 0.07));
  strip(pos, uv, idx, main, 0.13, 0.19);
  for (let i = 0; i < 3; i++) {   // 岔出去的小電光
    const p = main[1 + Math.floor(Math.random() * (n - 2))]; A.set(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).normalize().multiplyScalar(0.7 + Math.random() * 0.9);
    strip(pos, uv, idx, jag(p, A.clone().add(p), 5, 0.14), 0.07, 0.012);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  l.mesh.geometry.dispose(); l.mesh.geometry = g;
}
export function fireBolt(from, to) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), add(beamTex, 0xffffff, 1)); mesh.material.userData.keepMap = true;
  mesh.frustumCulled = false; mesh.renderOrder = 9; scene.add(mesh);
  const l = { a: from.clone(), b: to.clone(), mesh, t: 0, next: 0, hit: glowBall(2.6, 0xb57bff) };
  l.hit.position.copy(to); scene.add(l.hit); redraw(l); live.push(l);
  sparks.burst(to.x, Math.max(0.3, to.y), to.z, { n: 46, r: 1.7, up: 0.9, color: 0xc49bff, size: 0.17, dur: 0.8 });
}
export function updateBolts(dt) {
  for (let i = live.length - 1; i >= 0; i--) {
    const l = live[i]; l.t += dt;
    if (l.t >= LIFE) { scene.remove(l.mesh, l.hit); l.mesh.geometry.dispose(); l.mesh.material.dispose(); l.hit.material.dispose(); live.splice(i, 1); continue; }
    if ((l.next -= dt) <= 0) { l.next = 0.045; redraw(l); }
    const k = 1 - l.t / LIFE; l.mesh.material.opacity = Math.min(1, k * 1.8); l.hit.material.opacity = k * 0.9; l.hit.scale.setScalar(1.2 + 2.2 * (1 - k));
  }
}
