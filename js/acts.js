// 動作戲用的造型：惡靈現形、主人泡澡的泡泡、會跑會抓的橘子、地基主的金拳頭。
import { THREE } from './core.js';
import { Kit, P, mt, tone, soft, cyl, ball, tube, surf, lathe, CLOTH, SPECK } from './kit.js';
import { material } from './shade.js';
import { onHead, paint, softShade } from './figures.js';
import { tr } from './i18n.js';

const PI = Math.PI, HP = PI / 2, TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const arc = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n * 2 - 1));
const own = m => { m.userData.own = true; return m; };
// 一團柔柔的光（圓形漸層），color 可以是任何顏色
let softTex = null;
function glowDisc(size, color, opacity) {
  if (!softTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 2, 64, 64, 63);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    softTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); s.material.userData = { own: true, keepMap: true }; return s;
}

// ====================================================================
// 惡靈現形：眼窩全黑、紅眼發光、裂到耳邊的嘴、黑髮蓋臉、長爪、下半身化成黑煙
// ====================================================================
// o：強敵用的變化。big 放大幾倍、rag 裙襬的顏色
export function evilForm(fig, o = {}) {
  const mat = own(material('live', { skin: true })), mesh = k => new THREE.Mesh(k.geometry(), mat), old = fig.look.scale < 0.95;
  const BLACK = mt(0x07040a, 0.95), HAIR = mt(0x0d0911, 0.5), NAIL = mt(0x1a0d12, 0.25), RED = mt(0xff1204, 0.4, { e: 1.5 }), GUM = mt(0x3a0508, 0.6), TOOTH = mt(0xd8cda6, 0.35, { e: 0.12 }), BLOOD = mt(0x5a0606, 0.3);
  const h = new Kit();
  for (const s of [-1, 1]) {
    // 眼窩：往下垂的黑洞，裡面一點紅光，流下兩道黑血
    h.add(surf(16, 5, (u, v) => { const a = u * TAU, e = Math.cos(a) > 0 ? 1 : 1.45; return onHead(s * 0.38 + Math.sin(a) * 0.235 * v, 1.57 - Math.cos(a) * 0.2 * e * v - s * Math.sin(a) * 0.05 * v, 1.022 + 0.004 * (1 - v)); }), BLACK);
    h.add(ball(0.027, 12, 9), RED, ...onHead(s * 0.37, 1.57, 1.035));
    for (const [o, l, w] of [[-0.05, 0.5, 0.0085], [0.09, 0.3, 0.006]]) h.add(tube(Array.from({ length: 6 }, (_, i) => onHead(s * 0.38 + o + Math.sin(i * 1.7) * 0.012, 1.74 + i / 5 * l, 1.024)), t => w * (1 - t * 0.5), 5), BLOOD);
  }
  // 嘴：從臉頰裂到臉頰
  const lip = x => 1.93 - 0.1 * x * x, deep = x => (1 - x * x) ** 0.6 * 0.5;
  h.add(surf(22, 6, (u, v) => { const x = u * 2 - 1; return onHead(x * 0.62, lip(x) + deep(x) * v, 1.02 + 0.003 * Math.sin(v * PI)); }), BLACK);
  h.add(surf(14, 2, (u, v) => { const x = (u * 2 - 1) * 0.6; return onHead(x * 0.62, lip(x) + deep(x) * lerp(0.62, 0.95, v), 1.026); }), GUM);
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) / 4.7, up = onHead(x * 0.6, lip(x) + 0.01, 1.03), lo = onHead(x * 0.58 + 0.03, lip(x) + deep(x) * 0.97, 1.03), l = 0.05 + 0.02 * ((i * 7) % 3);
    h.add(tube([up, [up[0], up[1] - l, up[2] - 0.004]], t => 0.0135 * (1 - t) + 0.001, 5), TOOTH);
    if (i % 2 === 0) h.add(tube([lo, [lo[0], lo[1] + l * 0.8, lo[2] + 0.004]], t => 0.0125 * (1 - t) + 0.001, 5), TOOTH);
  }
  // 頭髮：濕濕的一條一條，從頭頂蓋到胸口，中間露出臉
  for (let i = 0; i < 22; i++) {
    const az = i < 8 ? (i % 2 ? 1 : -1) * (0.7 + (i >> 1) * 0.16) : lerp(1.15, TAU - 1.15, (i - 8) / 13), len = 0.42 + 0.2 * Math.abs(Math.sin(i * 2.3)) + (i >= 8 ? 0.22 : 0), a = onHead(az, 0.12, 1.19), b = onHead(az, 0.95, 1.22), c = onHead(az, 1.65, 1.17);
    h.add(tube([a, b, c, [c[0] * 1.02, c[1] - len * 0.55, c[2] * 1.02], [c[0] * 0.92 + Math.sin(i) * 0.03, c[1] - len, c[2] * 0.96]], t => 0.036 * Math.max(0.08, Math.sin(PI * Math.min(1, t * 0.72 + 0.26)) ** 0.6), 7, { curve: true, steps: 12, flat: 1.5 }), i % 3 ? HAIR : tone(HAIR, 1.7));
  }
  h.add(surf(22, 7, (u, v) => { const az = u * TAU; return onHead(az, Math.max(0.001, v * (Math.cos(az) > 0.75 ? 0.95 : 1.45)), 1.2); }), HAIR);
  const mask = mesh(h); fig.head.add(mask);
  // 爪子：四根又長又尖
  const claws = [];
  for (const [arm, s] of [[fig.armL, -1], [fig.armR, 1]]) {
    const k = new Kit(); for (let i = 0; i < 4; i++) { const x = s * 0.084 + (i - 1.5) * 0.027; k.add(tube([[x, -0.43, 0.05], [x + (i - 1.5) * 0.006, -0.52, 0.085], [x + (i - 1.5) * 0.01, -0.62, 0.07]], t => 0.0125 * (1 - t) + 0.0012, 6, { curve: true, steps: 5 }), NAIL); }
    const m = mesh(k); arm.add(m); arm.scale.set(1, 1.22, 1); claws.push(m);
  }
  // 下半身：破破爛爛的黑布收成一縷煙，沒有腳
  const tk = new Kit(), RAG = mt(o.rag ?? 0x120c18, 0.95, { d: CLOTH });
  tk.add(surf(30, 12, (u, v) => { const a = u * TAU, r = lerp(0.245, 0.05, v ** 1.25) * (1 + 0.12 * Math.sin(a * 5 + v * 4) * v), y = lerp(0.62, -0.02, v) + 0.07 * Math.sin(a * 7) * v; return [Math.sin(a) * r + Math.sin(v * 5) * 0.05 * v, y, Math.cos(a) * r * 0.85 - 0.34 * v * v]; }, { axis: true }), RAG);
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.3, r = 0.235; tk.add(tube([[Math.sin(a) * r, 0.56, Math.cos(a) * r * 0.85], [Math.sin(a) * r * 1.12, 0.36, Math.cos(a) * r * 0.95 - 0.05], [Math.sin(a) * r * 0.9, 0.12 + 0.05 * (i % 3), Math.cos(a) * r * 0.7 - 0.2]], t => 0.05 * (1 - t) + 0.003, 6, { curve: true, steps: 8, flat: 0.4 }), tone(RAG, 1.3)); }
  const tail = mesh(tk); fig.body.add(tail);
  fig.legL.visible = fig.legR.visible = false;
  if (fig.carry) fig.carry.visible = false;
  const aura = glowDisc(2.7, 0xff1a08, 0.34); aura.position.set(0, 0.95, -0.12); aura.renderOrder = 2; fig.group.add(aura);
  const eyes = [-1, 1].map(s => { const e = glowDisc(0.2, 0xff2208, 0.9); e.position.set(...onHead(s * 0.37, 1.57, 1.09)); e.renderOrder = 6; fig.head.add(e); return e; });
  // 整個人變成死灰色
  fig.mat.uniforms.uTint.value.setRGB(0.34, 0.36, 0.46);
  let twitch = 0, tilt = 0, next = 0;
  return {
    aura, tail, t: 0,
    // k＝0~1 現形到一半沒有；slash＝正在揮爪
    pose(t, dt, k, slash) {
      this.t += dt;
      const f = fig, pop = 1 + 0.55 * Math.sin(Math.min(1, k) * PI) * (1 - k * 0.4), big = lerp(1, o.big || 1.16, k);
      f.body.scale.setScalar((f.look.scale || 1) * big * pop);
      f.body.position.y = 0.1 * k + Math.sin(t * 1.7) * 0.05; f.body.position.z = 0;
      f.body.rotation.x = 0.2 * k - 0.35 * Math.sin(Math.min(1, k) * PI) + slash * 0.35; f.body.rotation.z = Math.sin(t * 1.1) * 0.05;
      // 頭會突然「喀」一聲歪掉
      if ((next -= dt) <= 0) { next = 0.35 + Math.random() * 1.3; tilt = (Math.random() - 0.5) * 1.15; }
      twitch += (tilt - twitch) * Math.min(1, dt * 26);
      f.head.rotation.z = twitch * k; f.head.rotation.x = -0.16 * k;
      // 雙手往前伸，一前一後慢慢抓
      const g = Math.sin(t * 2.6) * 0.22, up = 1.42 + slash * 1.1;
      f.armL.rotation.set(-(up + g) * k, 0, 0.16 * k); f.armR.rotation.set(-(up - g) * k, 0, -0.16 * k);
      tail.rotation.x = 0.12 + Math.sin(t * 2.1) * 0.09; tail.rotation.y = Math.sin(t * 1.3) * 0.16;
      aura.material.opacity = (0.2 + 0.06 * Math.sin(t * 6.3)) * k + 0.5 * Math.sin(Math.min(1, k) * PI);
      for (const e of eyes) e.material.opacity = (0.72 + 0.25 * Math.sin(t * 9)) * k;
    },
  };
}

// ====================================================================
// 主人泡澡：頭上一團洗髮精泡泡、浴缸裡滿滿的泡沫。身體都在水和泡泡底下
// ====================================================================
export function bathFoam(look, HEAD_Y = 0) {
  const mat = own(material('live', { skin: true })), W = mt(0xfbfdff, 0.55, { e: 0.05 }), B = mt(0xdff0fb, 0.45, { e: 0.05 });
  let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const tub = new Kit();   // 原點＝浴缸中心的水面
  for (let i = 0; i < 118; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()), x = Math.sin(a) * q * 0.335, z = Math.cos(a) * q * 0.96, near = Math.exp(-((z - 0.06) ** 2 + x * x) / 0.1), r = 0.045 + rnd() * 0.045 + near * 0.05; tub.add(ball(r, 9, 7), rnd() < 0.3 ? B : W, x, r * 0.25 + near * 0.15, z); }
  for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, y = 0.16 + 0.07 * Math.sin(i * 2.7), r = 0.085 + 0.02 * Math.sin(i * 1.9); tub.add(ball(r, 10, 8), i % 4 ? W : B, Math.sin(a) * 0.225, y, 0.05 + Math.cos(a) * 0.2); }   // 圍在肩膀旁邊的一圈
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; tub.add(ball(0.09, 10, 8), W, Math.sin(a) * 0.12, 0.2, 0.05 + Math.cos(a) * 0.11); }
  const head = new Kit();
  for (let i = 0; i < 30; i++) { const po = 0.08 + (i % 5) * 0.23, az = i * 2.4, q = onHead(az, po, 1.12); head.add(ball(0.066 + 0.022 * Math.sin(i * 2.1), 10, 8), i % 5 ? W : B, q[0], q[1] + 0.015, q[2]); }
  head.add(ball(0.075, 10, 8), W, 0.02, 0.36, -0.02); head.add(ball(0.05, 10, 8), W, 0.045, 0.44, -0.01);   // 頭頂尖尖的一撮
  const foam = new THREE.Mesh(tub.geometry(), mat), cap = new THREE.Mesh(head.geometry(), mat);
  // 光溜溜的手臂，換掉袖子
  const skin = mt(look.skin, 0.5), arms = [-1, 1].map(s => {
    const k = new Kit(); k.add(ball(0.062, 12, 8), skin, -s * 0.004, -0.006, 0); k.add(tube([[-s * 0.01, -0.004, 0], [s * 0.04, -0.09, 0], [s * 0.074, -0.23, 0.012], [s * 0.084, -0.37, 0.032]], t => lerp(0.058, 0.044, t), 11, { curve: true, steps: 7 }), skin);
    k.add(ball(0.056, 11, 8), skin, s * 0.084, -0.41, 0.036, { sx: 0.86, sy: 1.06 }); k.add(ball(0.024, 8, 6), skin, s * 0.048, -0.398, 0.07, { sy: 1.35 });
    for (const [y, r] of [[-0.3, 0.03], [-0.35, 0.026], [-0.2, 0.022]]) k.add(ball(r, 8, 6), W, s * 0.1, y, -0.035);   // 手臂上沾到的泡泡
    return new THREE.Mesh(k.geometry(), mat);
  });
  return { foam, cap, arms };
}

// ====================================================================
// 橘子站起來跑、跳、抓人的樣子（平常坐著的模型在 figures.js）
// ====================================================================
export function catRunner(sit) {
  const FUR = 0xe8a35c, DARK = 0xb8652c, CREAM = 0xf8efe0, O = mt(FUR, 0.85, { d: SPECK }), W = mt(CREAM, 0.85, { d: SPECK }), DK = mt(0x1b1614, 0.1), mat = material('live', { skin: true });
  const band = (x, w) => sm(1 - w, 1 - w * 0.45, Math.cos(x)), mesh = k => new THREE.Mesh(k.geometry(), mat);
  const g = new THREE.Group(), body = new THREE.Group(), legs = [];
  const b = new Kit(), R = z => 0.118 * Math.sqrt(Math.max(0.002, 1 - (Math.abs(z) / 0.262) ** 3.2)) * (1 + 0.08 * Math.cos(z * 9));
  b.add(surf(30, 26, (u, v) => { const a = u * TAU, z = lerp(-0.26, 0.26, v), r = R(z), y = 0.265 + 0.05 * Math.cos(z * 5.2); return [Math.sin(a) * r * 0.9, y + Math.cos(a) * r, z]; }), O);
  paint(b, 0, DARK, (x, y, z) => 0.85 * band(z * TAU / 0.088, 0.6) * sm(0.2, 0.28, y)); paint(b, 0, CREAM, (x, y) => sm(0.215, 0.175, y));
  // 炸毛：背上一排豎起來的毛
  for (let i = 0; i < 11; i++) { const z = lerp(-0.2, 0.19, i / 10), y = 0.265 + 0.05 * Math.cos(z * 5.2) + R(z) - 0.012; b.add(tube([[0, y, z], [Math.sin(i * 2) * 0.018, y + 0.062, z - 0.018]], t => 0.021 * (1 - t) + 0.001, 6), i % 2 ? O : mt(DARK, 0.85, { d: SPECK })); }
  body.add(mesh(softShade(b, 0, 0, 0, [], [[0, 0.02, 0, 0.12]])));
  for (const [x, z, back] of [[-0.062, 0.17, 0], [0.062, 0.17, 0], [-0.066, -0.17, 1], [0.066, -0.17, 1]]) {
    const k = new Kit(); if (back) k.add(ball(0.066, 12, 9), O, 0, -0.03, -0.005, { sx: 0.62, sy: 1.1 });
    k.add(tube([[0, 0, 0], [0, -0.1, back ? -0.026 : 0.004], [0, -0.215, 0]], t => lerp(0.044, 0.028, t), 9, { curve: true, steps: 5 }), O); paint(k, 0, DARK, (qx, y) => 0.75 * band(y * TAU / 0.062, 0.5)); k.add(ball(0.036, 10, 8), W, 0, -0.226, 0.016, { sy: 0.68, sz: 1.25 });
    if (!back) for (const s of [-1, 0, 1]) k.add(tube([[s * 0.016, -0.232, 0.05], [s * 0.019, -0.246, 0.082]], t => 0.0052 * (1 - t) + 0.0006, 4), P.white);   // 伸出來的爪子
    const p = new THREE.Group(); p.position.set(x, 0.245, z); p.add(mesh(k)); body.add(p); legs.push(p);
  }
  const tk = new Kit(); tk.add(tube([[0, 0, 0], [0, 0.07, -0.09], [0, 0.2, -0.115], [0, 0.32, -0.07]], t => 0.046 * Math.sin(PI * Math.min(1, t * 0.8 + 0.16)) ** 0.5 + 0.004, 11, { curve: true, steps: 18 }), O); paint(tk, 0, DARK, (x, y) => 0.9 * band(y * TAU / 0.075, 0.6));
  const tail = new THREE.Group(); tail.position.set(0, 0.3, -0.24); tail.add(mesh(tk)); body.add(tail);
  g.add(body); g.visible = false;
  // 生氣的臉：倒八字眉、哈氣的嘴、兩顆尖牙，平常藏起來
  const f = new Kit(), at = (x, y, z) => [x, y, z];
  for (const s of [-1, 1]) f.add(tube([at(s * 0.03, 0.026, 0.14), at(s * 0.068, 0.043, 0.13), at(s * 0.108, 0.062, 0.104)], 0.0085, 6, { curve: true }), DK);
  f.add(ball(0.036, 14, 10), mt(0x6a1a1c, 0.5), 0, -0.06, 0.122, { sy: 1.0, sx: 1.1, sz: 0.55 }); f.add(ball(0.02, 10, 7), mt(0xe8788a, 0.4), 0, -0.076, 0.136, { sz: 0.5, sy: 0.6 });
  for (const s of [-1, 1]) f.add(tube([[s * 0.02, -0.036, 0.139], [s * 0.019, -0.063, 0.143]], t => 0.0062 * (1 - t) + 0.0008, 5), P.white);
  const angry = mesh(f); angry.visible = false; sit.head.add(angry);
  sit.group.add(g);
  const home = sit.head.position.clone();
  return {
    group: g, body, legs, tail, angry,
    // 坐著 ↔ 站起來：頭共用同一顆，只是換位置
    stand(on) { g.visible = on; sit.body.visible = sit.tail.visible = !on; if (on) sit.head.position.set(0, 0.43, 0.27); else { sit.head.position.copy(home); sit.head.rotation.set(0, 0, 0); } },
    // 姿勢：creep 躡手躡腳、run 跑、leap 飛撲、scratch 狂抓、cling 掛在頭上、arch 拱背哈氣
    pose(kind, t) {
      const [fl, fr, bl, br] = legs, w = t * (kind === 'run' ? 19 : 8), a = kind === 'run' ? 0.95 : 0.4;
      body.rotation.set(0, 0, 0); body.position.set(0, 0, 0); body.scale.set(1, 1, 1); for (const l of legs) { l.rotation.set(0, 0, 0); }
      let hy = 0.43, hz = 0.27, hx = 0;
      if (kind === 'creep' || kind === 'run') {
        if (kind === 'run') { fl.rotation.x = fr.rotation.x = Math.sin(w) * a; bl.rotation.x = br.rotation.x = -Math.sin(w) * a; body.position.y = Math.abs(Math.sin(w)) * 0.05; body.rotation.x = Math.sin(w) * 0.14; hy += body.position.y - Math.sin(w) * 0.03; }
        else { fl.rotation.x = br.rotation.x = Math.sin(w) * a; fr.rotation.x = bl.rotation.x = -Math.sin(w) * a; body.position.y = -0.055; body.scale.y = 0.86; hy = 0.31; hz = 0.3; }
      } else if (kind === 'crouch') { body.position.y = -0.09; body.scale.y = 0.8; body.rotation.y = Math.sin(t * 22) * 0.13; for (const l of legs) l.rotation.x = 0.5; hy = 0.25; hz = 0.3; }
      else if (kind === 'leap') { fl.rotation.x = fr.rotation.x = -1.25; bl.rotation.x = br.rotation.x = 1.1; body.rotation.x = -0.25; hy = 0.5; hz = 0.27; }
      else if (kind === 'scratch' || kind === 'cling') {
        const cl = kind === 'cling'; body.rotation.x = cl ? -1.12 : -0.62; body.position.y = 0.03; const v = t * 30; fl.rotation.x = -1.3 + Math.sin(v) * 0.85; fr.rotation.x = -1.3 - Math.sin(v) * 0.85; bl.rotation.x = br.rotation.x = 0.55;
        hy = (cl ? 0.62 : 0.55) + Math.sin(v) * 0.012; hz = cl ? 0.05 : 0.12; hx = 0.12;
      } else { body.rotation.x = 0; body.position.y = 0.03; body.scale.y = 1.14; fl.rotation.x = 0.16; fr.rotation.x = 0.16; bl.rotation.x = br.rotation.x = -0.14; hy = 0.44; hz = 0.28; }
      sit.head.position.set(0, hy, hz); sit.head.rotation.set(hx, 0, 0);
      tail.rotation.set(kind === 'creep' || kind === 'crouch' ? -0.9 : 0.1 + Math.sin(t * 11) * 0.12, 0, Math.sin(t * (kind === 'creep' ? 3 : 9)) * 0.3);
    },
  };
}
// 爪痕：三道白光一閃而過
export function clawMarks() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.lineCap = 'round';
  for (const [o, w] of [[-34, 9], [0, 12], [34, 9]]) { const g = x.createLinearGradient(20, 10, 108, 118); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,240,200,0)'); x.strokeStyle = g; x.lineWidth = w; x.beginPath(); x.moveTo(30 + o * 0.8, 14 + Math.abs(o) * 0.2); x.quadraticCurveTo(72 + o * 0.7, 52, 94 + o * 0.8, 114 - Math.abs(o) * 0.2); x.stroke(); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false })); s.renderOrder = 9; s.visible = false; return s;
}

// ====================================================================
// 地基主的「超派鐵拳」：一顆比自己還大的金色拳頭往前轟出去，打中時爆出「砰！」
// ====================================================================
function fistKit() {   // 左拳：手背朝 +y、掌心朝 -y、往 +z 打出去，寬約 0.5。大拇指橫扣在四根手指外面
  const k = new Kit(), G = mt(0xf8bb30, 0.4, { m: 0.1, e: 0.2 }), D = mt(0x8a4a08, 0.7), RED = mt(0xd9302a, 0.7, { d: CLOTH, e: 0.15 }), Y = mt(0xffd45a, 0.25, { m: 0.6, e: 0.35 });
  k.add(soft(0.46, 0.32, 0.36, 0.13, 4, 0.02), tone(G, 0.86), 0, 0.0, -0.04);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.124, q = 1 - Math.abs(i - 1.3) * 0.06;
    k.add(tube([[x * 0.85, 0.12, -0.12], [x, 0.17 * q, 0.06], [x, 0.15 * q, 0.24], [x, 0.02, 0.36 * q], [x, -0.12, 0.335 * q], [x, -0.19, 0.2], [x, -0.165, 0.04]], t => 0.054 + 0.012 * Math.sin(t * PI), 13, { curve: true, steps: 24 }), i % 2 ? G : tone(G, 1.06));
    if (i < 3) k.add(tube([[x + 0.062, 0.165, 0.05], [x + 0.062, 0.15, 0.25], [x + 0.062, 0.02, 0.362], [x + 0.062, -0.13, 0.337], [x + 0.062, -0.212, 0.2], [x + 0.062, -0.19, 0.04]], 0.019, 6, { curve: true, steps: 18 }), D);   // 指縫
  }
  k.add(tube([[-0.13, -0.05, -0.22], [-0.25, -0.1, -0.13], [-0.26, -0.2, -0.03], [-0.17, -0.262, 0.04], [-0.05, -0.275, 0.07], [0.02, -0.268, 0.08]], t => 0.074 - 0.014 * t, 13, { curve: true, steps: 20 }), tone(G, 1.12));
  k.add(tube([[-0.245, -0.2, 0.045], [-0.15, -0.25, 0.112], [-0.04, -0.262, 0.142], [0.05, -0.255, 0.138], [0.092, -0.25, 0.08]], 0.016, 6, { curve: true, steps: 14 }), D);   // 大拇指的邊線
  k.add(ball(0.03, 10, 7), mt(0xffeebb, 0.3, { e: 0.35 }), 0.03, -0.322, 0.08, { sy: 0.35, sx: 1.25 });
  k.add(tube([[0, -0.01, -0.12], [0, -0.01, -0.34]], t => lerp(0.16, 0.15, t), 18), G);
  k.add(tube(arc(24, t => [Math.sin(t * PI) * 0.18, Math.cos(t * PI) * 0.18 - 0.01, -0.25]), 0.034, 9, { caps: false }), RED); k.add(tube(arc(24, t => [Math.sin(t * PI) * 0.172, Math.cos(t * PI) * 0.172 - 0.01, -0.32]), 0.022, 8, { caps: false }), Y);
  return k;
}
const pow = document.createElement('canvas'); pow.width = pow.height = 256;
let powTex = null, powFor = null;
function drawPow() {   // 漫畫爆炸框
  const word = tr('砰！'); if (powFor === word) return powTex;
  const x = pow.getContext('2d'); x.clearRect(0, 0, 256, 256); x.save(); x.translate(128, 128); x.rotate(-0.12);
  const star = (r0, r1, c) => { x.beginPath(); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, r = i % 2 ? r1 : r0 * (0.86 + 0.14 * Math.sin(i * 2.7)); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fillStyle = c; x.fill(); };
  star(126, 84, '#e0341f'); star(112, 74, '#ffd23c'); star(90, 62, '#fffbe6');
  x.font = `900 ${word.length > 2 ? 58 : 74}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 12; x.lineJoin = 'round'; x.strokeStyle = '#7a1208'; x.strokeText(word, 0, 4); x.fillStyle = '#ff4a26'; x.fillText(word, 0, 4); x.restore();
  if (!powTex) { powTex = new THREE.CanvasTexture(pow); powTex.colorSpace = THREE.SRGBColorSpace; } powTex.needsUpdate = true; powFor = word; return powTex;
}
export function buildFist() {
  const g = new THREE.Group(), mat = material('live', { skin: true, ghost: true, solid: 0.95, glow: 0xffb638, transparent: true, depthWrite: true });
  const fist = new THREE.Mesh(fistKit().geometry(), mat), glow = glowDisc(1.9, 0xffa320, 0.7), sprite = (map, o = {}) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, ...o })); s.visible = false; return s; };
  fist.renderOrder = 4; glow.renderOrder = 3.5;
  // 拳頭後面的殘影
  const trail = [1, 2, 3].map(i => { const m = material('live', { skin: true, ghost: true, solid: 0.5, glow: 0xff9a20, transparent: true, alpha: 0.34 - i * 0.08 }); const q = new THREE.Mesh(fist.geometry, m); q.renderOrder = 3.6; return q; });
  // 繞過身體兩側的金色刀光，從背後也看得到
  const arcMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uP: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; uniform float uP; void main() { float h = uP * 1.7, d = h - vU.x; float a = smoothstep(0.0, 0.05, d) * smoothstep(0.75, 0.0, d) * pow(vU.y, 1.8) * smoothstep(1.0, 0.86, vU.y); gl_FragColor = vec4(mix(vec3(1.0, 0.45, 0.06), vec3(1.0, 0.93, 0.6), vU.y) * a * 1.5, 1.0); }' });
  const ag = new THREE.PlaneGeometry(1, 1, 44, 1), ap = ag.attributes.position, au = ag.attributes.uv;
  for (let i = 0; i < ap.count; i++) { const a = lerp(-2.15, 1.5, au.getX(i)), r = lerp(0.5, 1.25, au.getY(i)); ap.setXYZ(i, -Math.sin(a) * r, 0.2 * au.getX(i), Math.cos(a) * r); }
  const swing = new THREE.Mesh(ag, arcMat); swing.renderOrder = 7; swing.frustumCulled = false; swing.visible = false;
  const boom = sprite(null), ringC = document.createElement('canvas'); ringC.width = ringC.height = 128; { const x = ringC.getContext('2d'); x.strokeStyle = 'rgba(255,214,110,1)'; x.lineWidth = 9; x.shadowColor = '#ffb020'; x.shadowBlur = 9; x.beginPath(); x.arc(64, 64, 48, 0, TAU); x.stroke(); }
  const ring = sprite(new THREE.CanvasTexture(ringC), { blending: THREE.AdditiveBlending }); ring.renderOrder = 8; boom.renderOrder = 10;
  g.add(fist, glow, ...trail, swing, ring, boom); g.visible = false;
  let t = 9, hit = null, popped = false;
  const from = new THREE.Vector3(), mid = new THREE.Vector3(), to = new THREE.Vector3(), xv = new THREE.Vector3(), yv = new THREE.Vector3(), zv = new THREE.Vector3(), M = new THREE.Matrix4(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
  const at = new THREE.Vector3(), OUT = 0.15, DUR = 0.52;
  const me = {
    group: g, onLand: null,
    // 左勾拳：從左後方繞一個弧打到目標，掌心和大拇指對著鏡頭，一看就是拳頭
    fire(x, y, z, yaw, tx, ty, tz, target) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx;   // 前方、右方
      from.set(x - rx * 0.95 + fx * 0.1, y + 0.1, z - rz * 0.95 + fz * 0.1); to.set(tx, ty, tz); mid.set((from.x + tx) / 2 - rx * 0.75, y + 0.35, (from.z + tz) / 2 - rz * 0.75);
      hit = target; t = 0; popped = false; g.visible = true; swing.position.set(x, y - 0.12, z); swing.rotation.set(0.1, yaw + PI, 0);
      const aim = (q, a, b) => { zv.set(rx * a + fx * b, 0.12, rz * a + fz * b).normalize(); yv.set(fx * a - rx * b, 0.3, fz * a - rz * b); xv.crossVectors(yv, zv).normalize(); yv.crossVectors(zv, xv); q.setFromRotationMatrix(M.makeBasis(xv, yv, zv)); };
      aim(q0, 0.2, 1); aim(q1, 0.93, 0.36);
    },
    update(dt) {
      if (t >= DUR) { g.visible = false; return; }
      t += dt;
      const wait = 0.07, p = clamp((t - wait) / OUT), e = 1 - (1 - p) ** 2, fade = 1 - sm(0.3, DUR, t);
      const spot = (q, o) => { at.copy(from).multiplyScalar((1 - q) ** 2).addScaledVector(mid, 2 * q * (1 - q)).addScaledVector(to, q * q); o.position.copy(at); if (o !== glow) o.quaternion.slerpQuaternions(q0, q1, q); };
      fist.visible = glow.visible = t > wait; spot(e, fist); glow.position.copy(fist.position);
      const s = lerp(0.35, 1.75, e) * (1 + 0.16 * Math.sin(clamp((t - wait - OUT) / 0.12) * PI)); fist.scale.setScalar(s); glow.scale.setScalar(1.25 * s);
      mat.uniforms.uAlpha.value = fade; glow.material.opacity = 0.62 * fade;
      trail.forEach((q, i) => { const k = clamp(e - (i + 1) * 0.17); q.visible = t > wait && p < 1 && k > 0.02; spot(k, q); q.scale.setScalar(lerp(0.35, 1.75, k)); });
      swing.visible = t < 0.4; arcMat.uniforms.uP.value = clamp(t / 0.36);
      if (p >= 1 && !popped) { popped = true; if (hit) { boom.material.map = drawPow(); boom.material.needsUpdate = true; } me.onLand?.(to, !!hit); }
      const q = clamp((t - wait - OUT) / 0.34); ring.visible = popped && q < 1; ring.position.copy(to); ring.scale.setScalar(0.7 + 3.0 * q); ring.material.opacity = (1 - q) * (hit ? 1 : 0.45);
      boom.visible = popped && !!hit && q < 1; if (boom.visible) { boom.position.set(to.x, to.y + 0.75, to.z); boom.scale.setScalar(1.1 * (1 + 0.5 * Math.sin(Math.min(1, q * 3) * PI) * 0.6)); boom.material.opacity = 1 - sm(0.72, 1, q); }
    },
  };
  return me;
}
