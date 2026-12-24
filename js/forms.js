// 現出真面目的造型：虎姑婆、魔神仔、水鬼、餓鬼。介面和 acts.js 的 evilForm 一樣（pose 每幀呼叫）
import { THREE } from './core.js';
import { Kit, mt, tube, surf, ball, CLOTH } from './kit.js';
import { material } from './shade.js';
import { onHead, addPrepass } from './figures.js';

const PI = Math.PI, TAU = PI * 2, lerp = (a, b, t) => a + (b - a) * t;
const own = m => { m.userData.own = true; return m; };
function disc(size, color, opacity) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); s.material.userData = { own: true }; return s;
}
// 現形時整個人先縮再脹大，頭會一抽一抽地歪；各造型只要給自己的手勢
function stage(fig, { big, aura, eyes, extra }) {
  let tilt = 0, twitch = 0, next = 0;
  return {
    aura, t: 0,
    pose(t, dt, k, slash) {
      this.t += dt;
      const f = fig, pop = 1 + 0.45 * Math.sin(Math.min(1, k) * PI) * (1 - k * 0.4);
      f.body.scale.setScalar((f.look.scale || 1) * lerp(1, big, k) * pop);
      f.body.rotation.x += 0.18 * k + slash * 0.35;
      if ((next -= dt) <= 0) { next = 0.5 + Math.random() * 1.6; tilt = (Math.random() - 0.5) * 0.8; }
      twitch += (tilt - twitch) * Math.min(1, dt * 18);
      f.head.rotation.z = twitch * k;
      aura.material.opacity = (0.18 + 0.06 * Math.sin(t * 5)) * k + 0.45 * Math.sin(Math.min(1, k) * PI);
      for (const e of eyes) e.material.opacity = (0.6 + 0.25 * Math.sin(t * 7)) * k;
      extra?.(t, dt, k, slash);
    },
  };
}
function eyeGlow(fig, az, po, color, size = 0.2) {
  return [-1, 1].map(s => { const e = disc(size, color, 0.9); e.position.set(...onHead(s * az, po, 1.1)); e.renderOrder = 6; fig.head.add(e); return e; });
}

// 虎姑婆：老太太的衣服裡長出虎頭、條紋和尾巴
export function tigerForm(fig) {
  const mat = own(material('live', { skin: true })), mesh = k => new THREE.Mesh(k.geometry(), mat);
  const FUR = mt(0xe8912c, 0.85, { e: 0.12 }), CREAM = mt(0xf6e7c6, 0.9), BLACK = mt(0x1c120c, 0.8), PINK = mt(0xc8655a, 0.5), GOLD = mt(0xffd23a, 0.3, { e: 1.3 }), TOOTH = mt(0xfff6de, 0.3, { e: 0.15 }), DARK = mt(0x3a0a0a, 0.6);
  const h = new Kit();
  h.add(surf(26, 18, (u, v) => onHead(u * TAU, Math.max(0.0005, v) * PI, 1.07)), FUR);
  for (const s of [-1, 1]) {   // 圓耳朵、臉頰的白毛、金眼睛
    h.add(ball(0.082, 14, 10), FUR, ...onHead(s * 0.95, 0.52, 1.12), { sz: 0.55 }); h.add(ball(0.048, 12, 8), PINK, ...onHead(s * 0.86, 0.56, 1.2), { sz: 0.4 });
    h.add(ball(0.085, 14, 10), CREAM, ...onHead(s * 0.3, 1.98, 1.02), { sy: 0.8 });
    h.add(ball(0.05, 14, 10), GOLD, ...onHead(s * 0.42, 1.5, 1.05), { sy: 0.78, sz: 0.5 });
    h.add(ball(0.017, 8, 8), BLACK, ...onHead(s * 0.41, 1.5, 1.14), { sx: 0.5, sy: 1.7 });
    h.add(tube([onHead(s * 0.17, 1.33, 1.1), onHead(s * 0.44, 1.26, 1.11), onHead(s * 0.72, 1.36, 1.1)], t => 0.018 * Math.sin(PI * (0.12 + t * 0.8)), 6), BLACK);   // 怒眉
    for (let i = 0; i < 3; i++) h.add(tube([onHead(s * 0.42, 1.92 + i * 0.09, 1.1), onHead(s * 0.95, 1.84 + i * 0.13, 1.34)], t => 0.0042 * (1 - t * 0.7), 4), CREAM);   // 鬍鬚
    for (let i = 0; i < 4; i++) h.add(tube([onHead(s * (0.95 + i * 0.05), 1.05 + i * 0.27, 1.085), onHead(s * (1.45 + i * 0.03), 1.1 + i * 0.25, 1.09)], t => 0.021 * Math.sin(PI * Math.min(1, 0.1 + t * 0.9)), 6), BLACK);
    h.add(tube([onHead(s * 0.17, 2.13, 1.14), onHead(s * 0.16, 2.33, 1.16)], t => 0.017 * (1 - t) + 0.002, 7), TOOTH);
  }
  for (const [a, b] of [[0.42, 1.0], [0.62, 1.12], [0.22, 0.86]]) h.add(tube([onHead(-0.12, a, 1.09), onHead(0, a + 0.08, 1.1), onHead(0.12, a, 1.09)], () => 0.014, 5), BLACK);
  h.add(tube([onHead(0, 0.7, 1.09), onHead(0, 1.22, 1.1)], t => 0.016 * (1 - t * 0.5), 6), BLACK);   // 額頭的「王」
  h.add(ball(0.03, 12, 8), PINK, ...onHead(0, 1.8, 1.16), { sy: 0.7 });
  h.add(surf(14, 5, (u, v) => { const x = u * 2 - 1; return onHead(x * 0.36, 2.1 + 0.02 * x * x + v * 0.2 * (1 - x * x), 1.09); }), DARK);
  fig.head.add(mesh(h));
  for (const [arm, s] of [[fig.armL, -1], [fig.armR, 1]]) {   // 毛茸茸的虎掌
    const k = new Kit(); k.add(ball(0.078, 14, 10), FUR, s * 0.084, -0.42, 0.02, { sy: 0.9 });
    for (let i = 0; i < 4; i++) { const x = s * 0.084 + (i - 1.5) * 0.034; k.add(tube([[x, -0.46, 0.06], [x, -0.54, 0.1], [x, -0.57, 0.075]], t => 0.011 * (1 - t) + 0.0015, 6), TOOTH); }
    for (const y of [-0.2, -0.28, -0.36]) k.add(tube(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * TAU; return [s * 0.06 + Math.sin(a) * 0.056, y, Math.cos(a) * 0.056]; }), () => 0.011, 5), BLACK);
    arm.add(mesh(k));
  }
  const tail = new THREE.Group(), tk = new Kit(), N = 9, at = i => [0.16 * Math.sin(i / N * 2.4), 0.1 * i / N + 0.42 * (i / N) ** 2, -0.1 - 0.42 * Math.sin(i / N * 1.5)];
  tk.add(tube(Array.from({ length: N + 1 }, (_, i) => at(i)), t => 0.034 - t * 0.008, 10), FUR); for (const i of [2, 4, 6, 8]) tk.add(ball(0.037, 10, 8), BLACK, ...at(i), { sy: 0.45 });
  tail.add(mesh(tk)); tail.position.set(0, 0.6, -0.12); fig.body.add(tail);
  if (fig.carry) fig.carry.visible = false;
  const aura = disc(2.8, 0xff9a1e, 0.3); aura.position.set(0, 0.95, -0.12); aura.renderOrder = 2; fig.group.add(aura);
  return stage(fig, { big: 1.32, aura, eyes: eyeGlow(fig, 0.42, 1.5, 0xffb020), extra(t, dt, k, slash) { tail.rotation.z = Math.sin(t * 3.1) * 0.4; tail.rotation.y = Math.sin(t * 2.3) * 0.3; if (slash > 0) fig.armR.rotation.x = -2.6 + slash * 1.7; } });
}

// 魔神仔：矮小、一頭紅亂髮、綠皮膚、大眼睛、咧嘴笑
export function moshinForm(fig) {
  const mat = own(material('live', { skin: true })), mesh = k => new THREE.Mesh(k.geometry(), mat);
  const HAIR = mt(0xc8321c, 0.8, { e: 0.12 }), SKIN = mt(0x86b35a, 0.6, { e: 0.14 }), EYE = mt(0xfff08a, 0.3, { e: 1.2 }), BLACK = mt(0x14180c, 0.7), TOOTH = mt(0xf4edc8, 0.4), LEAF = mt(0x4f8a35, 0.9, { d: CLOTH });
  const h = new Kit();
  h.add(surf(24, 16, (u, v) => onHead(u * TAU, Math.max(0.0005, v) * PI, 1.05)), SKIN);
  for (let i = 0; i < 30; i++) {   // 往上亂翹的紅頭髮
    const az = i * 2.4, po = 0.12 + (i % 6) * 0.19, a = onHead(az, po, 1.03), l = 0.12 + 0.07 * ((i * 7) % 3), d = [a[0], a[1] + 0.12, a[2]], n = Math.hypot(...d) || 1;
    if (Math.cos(az) > 0.45 && po > 0.75) continue;
    h.add(tube([a, [a[0] + d[0] / n * l * 0.6, a[1] + d[1] / n * l * 0.8 + 0.02, a[2] + d[2] / n * l * 0.6], [a[0] + d[0] / n * l * 1.1 + Math.sin(i) * 0.03, a[1] + d[1] / n * l + 0.05, a[2] + d[2] / n * l * 1.1]], t => 0.026 * (1 - t) + 0.002, 6), HAIR);
  }
  for (const s of [-1, 1]) {
    h.add(ball(0.062, 16, 12), EYE, ...onHead(s * 0.4, 1.55, 1.0), { sz: 0.6 }); h.add(ball(0.02, 10, 8), BLACK, ...onHead(s * 0.37, 1.57, 1.2));
    h.add(tube([onHead(s * 1.5, 1.6, 1.0), onHead(s * 1.55, 1.42, 1.42)], t => 0.036 * (1 - t) + 0.003, 8), SKIN);   // 尖耳朵
  }
  h.add(surf(16, 5, (u, v) => { const x = u * 2 - 1; return onHead(x * 0.6, 1.98 - 0.12 * x * x + v * 0.24 * (1 - x * x) ** 0.6, 1.06); }), BLACK);
  for (let i = 0; i < 6; i++) { const x = (i - 2.5) / 3.2, a = onHead(x * 0.52, 2.0 - 0.1 * x * x, 1.075); h.add(ball(0.014, 8, 6), TOOTH, a[0], a[1], a[2], { sy: 1.3 }); }
  fig.head.add(mesh(h));
  const lk = new Kit();   // 一圈葉子圍在腰上
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, r = 0.235; lk.add(tube([[Math.sin(a) * r, 0.62, Math.cos(a) * r * 0.85], [Math.sin(a) * r * 1.2, 0.5, Math.cos(a) * r * 1.05], [Math.sin(a) * r * 1.26, 0.38, Math.cos(a) * r * 1.1]], t => 0.034 * Math.sin(PI * (0.15 + t * 0.8)), 6), LEAF); }
  fig.body.add(mesh(lk));
  if (fig.carry) fig.carry.visible = false;
  const aura = disc(1.9, 0x7dff5a, 0.3); aura.position.set(0, 0.6, -0.1); aura.renderOrder = 2; fig.group.add(aura);
  return stage(fig, { big: 1.12, aura, eyes: eyeGlow(fig, 0.4, 1.55, 0xd8ff5a, 0.17), extra(t) { fig.body.position.y += Math.abs(Math.sin(t * 5)) * 0.05; } });
}

// 水鬼：泡得發青的皮膚，濕透的長黑髮蓋住臉，只露出一隻眼睛；手指很長，身上纏著水草
export function drownedForm(fig) {
  const mat = own(material('live', { skin: true, ghost: true, glow: 0x8fe6ff })), mesh = k => new THREE.Mesh(k.geometry(), mat);
  const SKIN = mt(0x7fb0ae, 0.28, { e: 0.1 }), DARK = mt(0x0c1518, 0.4), HAIR = mt(0x0b1013, 0.22), HAIR2 = mt(0x17242a, 0.2), EYE = mt(0xd8fbff, 0.3, { e: 1.3 }), WEED = mt(0x3f6a3a, 0.5, { e: 0.05 });
  const h = new Kit();
  h.add(surf(26, 18, (u, v) => onHead(u * TAU, Math.max(0.0005, v) * PI, 1.045)), SKIN);
  for (const s of [-1, 1]) { h.add(ball(0.064, 16, 12), DARK, ...onHead(s * 0.4, 1.58, 1.02), { sy: 1.15, sz: 0.5 }); h.add(ball(0.021, 10, 8), EYE, ...onHead(s * 0.39, 1.6, 1.13)); }
  h.add(surf(16, 6, (u, v) => { const x = u * 2 - 1; return onHead(x * 0.24, 1.98 - 0.03 * x * x + v * 0.42 * Math.sqrt(1 - x * x), 1.055); }), DARK);   // 張得很大的嘴
  h.add(surf(28, 12, (u, v) => onHead(u * TAU, Math.max(0.001, v * (Math.cos(u * TAU) > 0.4 ? 0.95 : 2.1)), 1.185)), HAIR);
  for (let i = 0; i < 26; i++) {   // 一條一條貼在臉上、垂到胸口的濕頭髮；右眼前面留一道縫
    const az = -1.55 + i * 0.124; if (az > 0.22 && az < 0.6) continue;
    const l = 0.42 + 0.13 * ((i * 7) % 5) / 4, a = onHead(az, 0.5, 1.18), b = onHead(az, 1.35, 1.2), c = onHead(az * 0.94, 2.0, 1.19), wob = 0.014 * Math.sin(i * 2.3);
    h.add(tube([a, b, c, [c[0] * 1.05 + wob, -l * 0.72, c[2] * 1.02 + 0.01], [c[0] * 0.98 - wob, -l, c[2] * 0.96]], t => 0.026 * Math.sin(PI * (0.22 + 0.76 * t)) ** 0.7 + 0.002, 7, { curve: true, steps: 14, flat: 1.5 }), i % 3 ? HAIR : HAIR2);
  }
  for (let i = 0; i < 15; i++) { const az = PI + (i / 14 * 2 - 1) * 1.6, a = onHead(az, 0.7, 1.17), b = onHead(az, 1.6, 1.19); h.add(tube([a, b, [b[0] * 1.08, -0.4, b[2] * 1.05], [b[0] * 0.95, -0.66 - 0.05 * (i % 3), b[2] * 0.95]], t => 0.036 * Math.sin(PI * (0.25 + 0.72 * t)) ** 0.7 + 0.002, 7, { curve: true, steps: 12, flat: 1.4 }), i % 2 ? HAIR : HAIR2); }
  fig.head.add(mesh(h));
  for (const [arm, s] of [[fig.armL, -1], [fig.armR, 1]]) {   // 泡皺的長手指
    const k = new Kit(); k.add(ball(0.066, 14, 10), SKIN, s * 0.084, -0.42, 0.03, { sy: 1.1 });
    for (let i = 0; i < 4; i++) { const x = s * 0.084 + (i - 1.5) * 0.03; k.add(tube([[x, -0.45, 0.05], [x * 1.04, -0.55, 0.075], [x * 1.06, -0.64, 0.05]], t => 0.0125 * (1 - t * 0.75), 7), SKIN); }
    for (const [y, a0] of [[-0.18, 0], [-0.3, 2]]) k.add(tube(Array.from({ length: 13 }, (_, i) => { const a = a0 + i / 12 * TAU * 1.4; return [s * 0.07 + Math.sin(a) * 0.066, y - i * 0.006, Math.cos(a) * 0.066]; }), t => 0.011 * Math.sin(PI * (0.15 + 0.8 * t)), 5), WEED);
    arm.add(mesh(k));
  }
  const wk = new Kit();   // 纏在身上的水草
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.3, r = 0.245; wk.add(tube([[Math.sin(a) * r, 0.86 - 0.05 * (i % 3), Math.cos(a) * r * 0.86], [Math.sin(a + 0.35) * r * 1.05, 0.62, Math.cos(a + 0.35) * r * 0.9], [Math.sin(a + 0.2) * r * 1.16, 0.34 - 0.06 * (i % 2), Math.cos(a + 0.2) * r]], t => 0.021 * Math.sin(PI * (0.12 + t * 0.84)), 6, { curve: true, steps: 10, flat: 1.6 }), WEED); }
  fig.body.add(mesh(wk));
  if (fig.carry) fig.carry.visible = false;
  const aura = disc(2.3, 0x38c8ff, 0.3); aura.position.set(0, 0.85, -0.12); aura.renderOrder = 2; fig.group.add(aura);
  mat.uniforms.uGhost.value = 0;
  const form = stage(fig, { big: 1.14, aura, eyes: [eyeGlow(fig, 0.39, 1.6, 0x9af4ff, 0.2)[1]], extra(t) { fig.body.rotation.z += Math.sin(t * 2.1) * 0.05; } });
  // 附在主人身上時變成半透明，主人的臉才看得見
  let pre = null;
  form.fade = on => {
    mat.uniforms.uGhost.value = on ? 1 : 0; mat.uniforms.uAlpha.value = on ? 0.6 : 1; mat.uniforms.uSolid.value = 0.55; mat.transparent = on; mat.depthWrite = !on;
    if (on) pre ||= addPrepass(fig.group, mat);
    if (pre) for (const p of pre) p.visible = on;
  };
  return form;
}

// 餓鬼：圓鼓鼓的大肚子、細得像針的脖子、竹竿手腳。先直起身子嘶吼一聲，再四肢著地爬走
const REAR = 1.0;   // 直起身子多久（秒）
export function hungryForm(fig) {
  const mat = own(material('live', { skin: true })), mesh = k => new THREE.Mesh(k.geometry(), mat), sm = (a, b, x) => { const q = Math.min(1, Math.max(0, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
  const SKIN = mt(0xa98c6c, 0.75, { e: 0.08 }), BONE = mt(0xc9b08c, 0.7, { e: 0.08 }), DARK = mt(0x2a1712, 0.6), BELLY = mt(0xc2a07a, 0.5, { e: 0.1 }), VEIN = mt(0x7a4a4a, 0.6), HAIR = mt(0x2b211c, 0.8), EYE = mt(0xffb52e, 0.3, { e: 1.4 }), TOOTH = mt(0xf1e4bd, 0.4, { e: 0.1 }), TONGUE = mt(0xb8433f, 0.4), RAG = mt(0x6b5a4e, 0.95, { d: CLOTH });
  const root = new THREE.Group(), up = new THREE.Group(), head = new THREE.Group(), HIP = [0, 0.44, -0.26];
  // 以下座標都從屁股算起：往前是 +Z
  const b = new Kit();
  b.add(ball(0.13, 16, 12), SKIN, 0, 0, 0, { sy: 0.85 });
  b.add(tube([[0, 0.02, -0.04], [0, 0.1, 0.16], [0, 0.1, 0.34], [0, 0.07, 0.48]], t => 0.105 + 0.03 * Math.sin(t * PI), 14), SKIN);
  b.add(ball(0.27, 24, 18), BELLY, 0, -0.1, 0.2, { sy: 0.92, sz: 1.02 });   // 大肚子，快要拖到地上
  b.add(ball(0.022, 10, 8), VEIN, 0, -0.33, 0.28, { sy: 0.5 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = 0.55 + i * 0.5; b.add(tube([0, 1, 2, 3].map(j => { const e = a + 0.16 * Math.sin(j * 2 + i), o = -0.5 + j * 0.36; return [s * Math.sin(e) * Math.cos(o) * 0.272, -0.1 - Math.cos(e) * Math.cos(o) * 0.25, 0.2 + Math.sin(o) * 0.277]; }), t => 0.0065 * (1 - t * 0.6), 5), VEIN); }
  for (let i = 0; i < 8; i++) { const t = i / 7; b.add(ball(0.03, 10, 8), BONE, 0, 0.13 + 0.09 * Math.sin(t * PI), -0.02 + t * 0.5, { sx: 0.65, sy: 1.15, sz: 0.75 }); }   // 一節一節突出來的背脊
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = 0.24 + i * 0.065; b.add(tube([[0, 0.2, z - 0.02], [s * 0.1, 0.15, z], [s * 0.145, 0.05, z + 0.02], [s * 0.13, -0.03, z + 0.03]], () => 0.0125, 6), BONE); }   // 肋骨
  b.add(surf(40, 7, (u, v) => {   // 腰間圍一塊破布，下襬撕得一條一條的
    const a = u * TAU, tear = 0.72 + 0.28 * Math.abs(Math.sin(a * 5.5 + Math.sin(a * 2))), q = v * tear, r = (0.152 + 0.035 * q) * (1 + 0.05 * Math.sin(a * 9) * v);
    return [Math.sin(a) * r, Math.cos(a) * r * 0.95 - 0.05 * q, 0.05 - 0.27 * q];
  }), RAG);
  b.add(tube(Array.from({ length: 21 }, (_, i) => { const a = i / 20 * TAU; return [Math.sin(a) * 0.156, Math.cos(a) * 0.15, 0.05]; }), () => 0.013, 6), VEIN);
  b.add(tube([[0, 0.1, 0.46], [0, 0.17, 0.6], [0, 0.3, 0.68], [0, 0.4, 0.72]], t => 0.036 - 0.017 * Math.sin(t * PI), 8, { curve: true, steps: 12 }), SKIN);   // 針一樣細的脖子
  up.add(mesh(b)); up.position.set(...HIP);
  const h = new Kit();
  h.add(surf(26, 18, (u, v) => { const az = u * TAU, po = Math.max(0.0005, v) * PI, side = Math.abs(Math.sin(az)) * Math.sin(po); return onHead(az, po, 1.03 - 0.13 * side * sm(1.5, 2.1, po)); }), SKIN);   // 兩頰凹進去
  for (const s of [-1, 1]) {
    h.add(ball(0.082, 16, 12), DARK, ...onHead(s * 0.42, 1.5, 0.97), { sy: 1.05, sz: 0.5 }); h.add(ball(0.034, 12, 10), EYE, ...onHead(s * 0.4, 1.53, 1.08));
    h.add(tube([onHead(s * 0.14, 1.36, 1.05), onHead(s * 0.42, 1.18, 1.08), onHead(s * 0.72, 1.32, 1.05)], t => 0.02 * Math.sin(PI * (0.15 + t * 0.75)), 6), BONE);
    h.add(tube([onHead(s * 1.5, 1.6, 0.98), onHead(s * 1.6, 1.5, 1.25)], t => 0.04 * (1 - t) + 0.004, 8), SKIN);
  }
  h.add(surf(18, 6, (u, v) => { const x = u * 2 - 1; return onHead(x * 0.5, 1.93 - 0.05 * x * x + v * 0.5 * Math.sqrt(Math.max(0, 1 - x * x)), 1.045); }), DARK);   // 張得很開的嘴
  for (let i = 0; i < 5; i++) { const x = (i - 2) / 2.6; h.add(tube([onHead(x * 0.5, 1.94 - 0.05 * x * x, 1.06), onHead(x * 0.48, 2.07 + 0.03 * (i % 2), 1.075)], t => 0.017 * (1 - t) + 0.003, 6), TOOTH); }
  for (const x of [-0.42, 0.4]) h.add(tube([onHead(x * 0.5, 2.36, 1.06), onHead(x * 0.5, 2.22, 1.07)], t => 0.016 * (1 - t) + 0.003, 6), TOOTH);
  { const a = onHead(0.05, 2.22, 1.0), c = onHead(0.08, 2.36, 1.14); h.add(tube([a, c, [c[0] + 0.01, c[1] - 0.09, c[2] + 0.03], [c[0] + 0.02, c[1] - 0.18, c[2] + 0.005]], t => 0.034 - t * 0.014, 8, { curve: true, steps: 10, flat: 0.6 }), TONGUE); }   // 垂下來的舌頭
  for (let i = 0; i < 22; i++) { const az = PI + (i / 21 * 2 - 1) * 2.5, po = 0.16 + (i % 4) * 0.2, a = onHead(az, po, 1.02), c = onHead(az, po + 0.55, 1.2 + 0.05 * (i % 3)), e = onHead(az + 0.12 * Math.sin(i * 3), po + 1.0 + 0.2 * (i % 3), 1.2); h.add(tube([a, c, e], t => 0.015 * (1 - t) + 0.0015, 5, { curve: true, steps: 8 }), HAIR); }   // 稀稀疏疏的亂髮
  head.add(mesh(h)); head.position.set(0, 0.52, 0.76); head.scale.setScalar(0.86); up.add(head);
  // 四隻手腳：關節往外、往上拱，像蜘蛛
  const limb = (s, front) => {
    const k = new Kit(), g = new THREE.Group(), y = front ? -0.5 : -0.41, ex = front ? 0.27 : 0.3, ez = front ? 0.04 : -0.02, fx = front ? 0.4 : 0.42, fz = front ? 0.12 : 0.05, r = front ? 0.03 : 0.036;
    k.add(tube([[0, 0, 0], [s * ex, 0.13, ez]], t => r * (1 - 0.25 * t), 9), SKIN); k.add(ball(r * 1.35, 12, 10), BONE, s * ex, 0.13, ez);
    k.add(tube([[s * ex, 0.13, ez], [s * fx, y + 0.04, fz]], t => r * (0.85 - 0.25 * t), 9), SKIN); k.add(ball(0.04, 12, 8), SKIN, s * fx, y + 0.028, fz + 0.015, { sy: 0.55 });
    for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.42 + s * 0.12, d = [Math.sin(a), Math.cos(a)]; k.add(tube([[s * fx, y + 0.03, fz], [s * fx + d[0] * 0.07, y + 0.045, fz + d[1] * 0.07], [s * fx + d[0] * 0.13, y + 0.006, fz + d[1] * 0.13]], t => 0.0125 * (1 - t * 0.7), 6), i % 2 ? SKIN : BONE); }
    g.add(mesh(k)); return g;
  };
  const arms = [-1, 1].map(s => { const g = limb(s, true); g.position.set(s * 0.1, 0.06, 0.44); up.add(g); return g; });
  const legs = [-1, 1].map(s => { const g = limb(s, false); g.position.set(HIP[0] + s * 0.09, HIP[1] - 0.03, HIP[2]); root.add(g); return g; });
  root.add(up); root.visible = false; fig.group.add(root);
  const aura = disc(1.7, 0xff8a2a, 0.3); aura.position.set(0, 0.5, -0.1); aura.renderOrder = 2; fig.group.add(aura);
  const eyes = [-1, 1].map(s => { const e = disc(0.2, 0xffa030, 0.9); e.position.set(...onHead(s * 0.4, 1.53, 1.12)); e.renderOrder = 6; head.add(e); return e; });
  const last = fig.group.position.clone(); let go = 0, w = 0;
  return {
    aura, t: 0, low: true,
    pose(t, dt, k) {
      this.t += dt;
      const p = fig.group.position, moved = Math.hypot(p.x - last.x, p.z - last.z), S = fig.look.scale || 1; last.copy(p);
      const out = this.t < 0.3;   // 前 0.3 秒還是人形：縮成一團、發抖，肚子一鼓就變了
      fig.body.visible = out; root.visible = !out;
      if (out) { const q = this.t / 0.3; fig.body.scale.set(S * (1 + 0.35 * q), S * (1 - 0.45 * q), S * (1 + 0.35 * q)); fig.body.rotation.z += Math.sin(this.t * 90) * 0.08; }
      const rear = 1 - sm(REAR - 0.22, REAR + 0.04, this.t), born = sm(0.3, 0.52, this.t);
      go += ((moved > 0.004 ? 1 : 0) - go) * Math.min(1, dt * 14); w += dt * 27 * go;
      root.scale.setScalar(S * (0.55 + 0.45 * born + 0.22 * Math.sin(born * PI)));
      root.position.y = Math.abs(Math.sin(w)) * 0.035 * go; root.rotation.z = Math.sin(w) * 0.07 * go;
      up.rotation.x = -1.0 * rear + Math.sin(w * 2) * 0.05 * go; up.position.y = HIP[1] + 0.05 * rear;
      const shake = rear * born;
      head.rotation.set(0.95 * rear - 0.12 * (1 - rear), Math.sin(w * 0.5) * 0.3 * go, Math.sin(this.t * 38) * 0.13 * shake + Math.sin(w + 1) * 0.16 * go);
      const step = (g, s, a, lift) => { g.rotation.y = -s * Math.sin(a) * 0.72 * go; g.rotation.z = s * Math.max(0, Math.cos(a)) * 0.5 * go + lift; };
      arms.forEach((g, i) => { const s = i ? 1 : -1; step(g, s, w + (i ? PI : 0), s * (1.15 + 0.2 * Math.sin(this.t * 30 + i)) * rear); });
      legs.forEach((g, i) => { const s = i ? 1 : -1; step(g, s, w + (i ? 0 : PI), 0); });
      aura.material.opacity = 0.16 * k + 0.5 * Math.sin(Math.min(1, k) * PI);
      for (const e of eyes) e.material.opacity = 0.65 + 0.25 * Math.sin(t * 9);
    },
  };
}
