// 聖物：五件放在不同房間的法器。平常和別的東西一樣可以拿、可以丟；只有它們趕得走附在主人身上的水鬼
import { THREE, player, dist2 } from './core.js';
import { Kit, P, mt, soft, lathe, cyl, ball, tube, slab, rrect, CLOTH } from './kit.js';
import { registerProp, liveMesh, scene } from './world.js';
import { bagua, carryKit } from './figures.js';
import { makeLabel, setLabel } from './people.js';
import { onLang } from './i18n.js';

const HP = Math.PI / 2, TAU = Math.PI * 2, RED = mt(0xc22f27, 0.6);
function beads() {   // 佛珠：盤成一圈，十八顆木珠、一顆大珠、紅流蘇
  const k = new Kit(), W = mt(0x8a4a22, 0.28), n = 18;
  for (let i = 0; i < n; i++) { const a = i / n * TAU; k.add(ball(0.0175, 10, 8), W, Math.sin(a) * 0.094, 0.017, Math.cos(a) * 0.094); }
  k.add(ball(0.025, 12, 9), mt(0xe2b04a, 0.3, { m: 0.4 }), 0, 0.024, 0.122); k.add(tube([[0, 0.02, 0.14], [0.006, 0.014, 0.19], [0, 0.012, 0.225]], t => 0.007 + 0.011 * t, 7), RED);
  return k;
}
function mirrorStand() {   // 八卦鏡：立在木座上
  const k = new Kit(), f = new Kit(); bagua(f, 0, 0, 0, 0.13); f.add(cyl(0.05, 0.05, 0.006, 18, 0.002), mt(0xeef4f6, 0.06, { m: 0.9 }), 0, 0, 0.014, { rx: HP });
  k.put(f, 0, 0.158, 0); k.add(soft(0.19, 0.026, 0.085, 0.01, 2, 0.003), P.redWood, 0, 0.013, 0);
  return k;
}
function sword() { const k = new Kit(); k.put(carryKit('sword', {})[0], 0, 0, 0); return k; }   // 桃木劍（和道士手上那把一樣）
function amulet() {   // 平安符：紅布香火袋，金繩、黃符紙
  const k = new Kit(), G = mt(0xe8b93c, 0.35, { m: 0.35 });
  k.add(soft(0.1, 0.13, 0.026, 0.012, 3, 0.004), mt(0xc22f27, 0.8, { d: CLOTH }), 0, 0.068, 0); k.add(slab(rrect(0.05, 0.078, 0.006, 2), 0.004, 0.001), mt(0xf5d776, 0.8), 0, 0.064, 0.0145);
  for (const y of [0.082, 0.064, 0.046]) k.box(0.028, 0.005, 0.002, RED, 0, y, 0.0175, { r: 0.0005 }); k.box(0.005, 0.056, 0.002, RED, 0, 0.064, 0.018, { r: 0.0005 });
  k.add(tube(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI; return [Math.cos(a) * 0.036, 0.128 + Math.sin(a) * 0.05, 0]; }), 0.0042, 5), G); k.add(ball(0.011, 9, 7), G, 0, 0.13, 0.006);
  return k;
}
function salt() {   // 鹽米：一只粗陶碗，白鹽和米堆得尖尖的，貼一張紅紙
  const k = new Kit();
  k.add(lathe([[0, 0], [0.036, 0], [0.04, 0.01], [0.068, 0.045], [0.074, 0.062], [0.067, 0.062], [0.05, 0.036], [0, 0.03]], 22), mt(0x8a5a3a, 0.5)); k.add(lathe([[0.066, 0.052], [0.045, 0.076], [0.02, 0.096], [0, 0.1]], 20), mt(0xfbf9f2, 0.85, { e: 0.08 }));
  k.add(slab([[-0.02, 0.02], [0, 0.04], [0.02, 0.02], [0, 0]], 0.003, 0.0006), RED, 0, 0.014, 0.0615, { rx: 0.52 });
  return k;
}
const make = (kit, name, x, y, z, ground, rot = {}) => {
  const m = liveMesh(kit, x, y, z); m.rotation.set(rot.x || 0, rot.y || 0, rot.z || 0, 'YXZ');
  const p = registerProp(m, name, ground); p.holy = true; return p;
};
export const HOLY = [
  make(beads(), '📿 佛珠', -9.98, 1.05, -7.28, 0.01, { y: 0.5 }),
  make(mirrorStand(), '🪞 八卦鏡', 5.0, 1.04, -6.4, 0.02, { y: HP }),
  make(sword(), '🗡️ 桃木劍', -20.2, 1.016, -1.12, 0.02, { x: HP, y: 0.06 }),
  make(amulet(), '🔖 平安符', -9.68, 0.9, 9.5, 0.02, { y: -HP }),
  make(salt(), '🧂 鹽米', -3.1, 0.78, 9.42, 0.01),
];
// 聖物現在在哪裡：可能正躺在被舉起來的桌子上，所以要問它在整個世界裡的位置
export const holyAt = p => p.mesh.getWorldPosition(new THREE.Vector3());
// 水鬼纏上主人時：五件都浮出名牌，隔著牆也看得到
const tags = [];
let on = false;
export function markHoly(show) {
  on = show;
  if (show && !tags.length) for (const p of HOLY) { const s = makeLabel(p.label, '#fde047'); s.material.depthTest = false; s.renderOrder = 30; scene.add(s); tags.push(s); }
  for (const s of tags) s.visible = show;
}
onLang(() => tags.forEach((s, i) => setLabel(s, HOLY[i].label, '#fde047')));
export function tickHoly() {
  if (!on) return;
  tags.forEach((s, i) => {
    const p = HOLY[i], q = holyAt(p), d = dist2(q.x, q.z, player.x, player.z), k = Math.min(2.6, Math.max(0.42, d * 0.085));
    s.visible = p.state !== 'held'; s.position.set(q.x, q.y + 0.3 + k * 0.16, q.z); s.scale.set(1.5 * k, 0.34 * k, 1);
  });
}
// 離你最近、沒拿在手上的那一件
export const nearestHoly = () => HOLY.filter(p => p.state !== 'held').map(p => ({ p, q: holyAt(p) })).sort((a, b) => dist2(a.q.x, a.q.z, player.x, player.z) - dist2(b.q.x, b.q.z, player.x, player.z))[0]?.p;
