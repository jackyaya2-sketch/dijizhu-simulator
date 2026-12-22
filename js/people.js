// 角色：共用的人形外觀（活人與靈體長得一樣）、身分資料、台詞、心願。
// 重點：外觀從共用池隨機抽，身分另外指定，所以不能靠衣服認人，只能看行為。
import { THREE, pick } from './core.js';
import { T, tr } from './i18n.js';

// ====================================================================
// 外觀
// ====================================================================
const SHIRTS = [
  [0xe11d48, '紅衣'], [0x2563eb, '藍衣'], [0x16a34a, '綠衣'], [0xf59e0b, '黃衣'], [0x7c3aed, '紫衣'],
  [0xf8fafc, '白衣'], [0x475569, '灰衣'], [0xf97316, '橘衣'], [0xdb2777, '粉紅衣'], [0x1f2937, '黑衣'],
];
const PANTS = [0x1e293b, 0x334155, 0x1e3a8a, 0x78716c, 0x111827, 0x57534e];
const SKINS = [0xf6d5b0, 0xeec39a, 0xdfae82];
const HAIRS = [0x1f2937, 0x3f2a1d, 0x111111, 0x5b4636];
const HAIR_STYLES = ['short', 'short', 'long', 'bun'];
const CAPS = [0x1e3a8a, 0xb91c1c, 0x166534, 0x1f2937];

export function randomLook(t = {}) {
  const shirt = t.shirt ? SHIRTS.find(s => s[1] === t.shirt) : pick(SHIRTS);
  const old = t.old ?? Math.random() < 0.18;
  return {
    shirt: shirt[0], shirtName: shirt[1],
    pants: pick(PANTS), skin: pick(SKINS),
    hair: old ? pick([0x9ca3af, 0xd1d5db]) : pick(HAIRS),
    hairStyle: t.hairStyle || (old ? pick(['short', 'bun', 'thin']) : pick(HAIR_STYLES)),
    hat: t.hat || null, hatColor: t.hatColor ?? pick(CAPS),
    carry: t.carry || null,
    scale: t.scale || 0.94 + Math.random() * 0.12,
    old,
  };
}

const toon = c => new THREE.MeshToonMaterial({ color: c });

export function buildFigure(look) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const mats = [];
  const mk = c => { const m = toon(c); mats.push(m); return m; };
  const mShirt = mk(look.shirt), mPants = mk(look.pants), mSkin = mk(look.skin), mHair = mk(look.hair), mDark = mk(0x1f2937);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.54, 12), mShirt);
  torso.position.y = 0.77;
  body.add(torso);

  const mkLeg = sx => {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.11, 0.5, 0);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.46, 8), mPants);
    l.position.y = -0.23;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), mDark);
    shoe.position.set(0, -0.46, 0.04);
    leg.add(l, shoe);
    body.add(leg);
    return leg;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  const mkArm = sx => {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.27, 0.97, 0);
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.4, 8), mShirt);
    a.position.y = -0.2;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), mSkin);
    hand.position.y = -0.43;
    arm.add(a, hand);
    body.add(arm);
    return arm;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  // 頭：獨立群組，才能「身體往前走、頭轉過來看你」
  const head = new THREE.Group();
  head.position.y = 1.29;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), mSkin);
  head.add(skull);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), mDark);
    eye.position.set(sx * 0.095, 0.02, 0.236);
    eye.scale.set(1, 1.25, 0.6);
    head.add(eye);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.016, 0.02), mDark);
  mouth.position.set(0, -0.1, 0.245);
  head.add(mouth);
  if (look.hairStyle !== 'bald') {
    const capLen = look.hairStyle === 'thin' ? 0.34 : 0.52;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.275, 16, 10, 0, Math.PI * 2, 0, Math.PI * capLen), mHair);
    cap.rotation.x = -0.18;
    head.add(cap);
    if (look.hairStyle === 'long') {
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.36, 0.16), mHair);
      back.position.set(0, -0.12, -0.17);
      head.add(back);
    } else if (look.hairStyle === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), mHair);
      bun.position.set(0, 0.27, -0.08);
      head.add(bun);
    }
  }
  if (look.hat === 'cap') {
    const mHat = mk(look.hatColor);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.285, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), mHat);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.2), mHat);
    brim.position.set(0, 0.1, 0.31);
    head.add(crown, brim);
  } else if (look.hat === 'helmet') {
    const mHat = mk(0xf8fafc);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mHat);
    head.add(shell);
  } else if (look.hat === 'tao') {
    // 道冠：黑色方帽加一顆髮髻
    const mHat = mk(0x111827);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.36), mHat);
    crown.position.y = 0.27;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), mk(0xfacc15));
    knot.position.y = 0.41;
    head.add(crown, knot);
  } else if (look.hat === 'tall') {
    const mHat = mk(look.hatColor);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.62, 10), mHat);
    crown.position.y = 0.48;
    head.add(crown);
  }
  body.add(head);

  // 手上或背上的東西：只是「傾向」，壞人也會拿工具箱偽裝
  let carry = null;
  if (look.carry === 'toolbox') {
    carry = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.34), mk(0xdc2626));
    carry.position.y = -0.56;
    armR.add(carry);
  } else if (look.carry === 'box') {
    carry = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.3), mk(0xc8a06a));
    carry.position.set(0, 0.78, 0.36);
    body.add(carry);
  } else if (look.carry === 'bag') {
    carry = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.15), mk(0x292524));
    carry.position.set(0, 0.84, -0.27);
    body.add(carry);
  } else if (look.carry === 'gift') {
    carry = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), mk(0xdc2626));
    carry.position.y = -0.56;
    armL.add(carry);
  } else if (look.carry === 'case') {
    carry = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.38), mk(0x44403c));
    carry.position.y = -0.58;
    armR.add(carry);
  } else if (look.carry === 'sword') {
    carry = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.02), mk(0x92400e));
    carry.position.set(0, -0.42, 0.42); carry.rotation.x = Math.PI / 2;
    armR.add(carry);
  } else if (look.carry === 'bell') {
    carry = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.09, 0.16, 10), mk(0xd9a441));
    carry.position.y = -0.56;
    armR.add(carry);
  } else if (look.carry === 'mirror') {
    carry = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 8), mk(0xfde68a));
    carry.position.set(0, -0.5, 0.1); carry.rotation.x = Math.PI / 2;
    armR.add(carry);
  } else if (look.carry === 'phone') {
    carry = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.17, 0.02), mk(0x0f172a));
    carry.position.set(0, -0.5, 0.06);
    armR.add(carry);
  }
  body.scale.setScalar(look.scale || 1);
  return { group: g, body, head, armL, armR, legL, legR, mats, carry, look, torso };
}

export function setFigureOpacity(fig, o) {
  for (const m of fig.mats) { m.transparent = o < 1; m.opacity = o; m.depthWrite = o >= 1; }
}

// pose：idle / carry / bow / rummage / cower / talk / sneak / shiver / drunk / sleep / sit / wave
export function animateFigure(f, t, moving, pose = 'idle', phase = 0) {
  const w = t * (pose === 'sneak' ? 5.5 : 8.5) + phase;
  const sw = moving ? Math.sin(w) * 0.55 : 0;
  f.legL.rotation.x = sw; f.legR.rotation.x = -sw;
  f.legL.rotation.z = 0; f.legR.rotation.z = 0;
  f.armL.rotation.x = -sw * 0.8; f.armR.rotation.x = sw * 0.8;
  f.armL.rotation.z = 0; f.armR.rotation.z = 0;
  f.body.position.y = moving ? Math.abs(Math.sin(w)) * 0.04 : Math.sin(t * 2 + phase) * 0.012;
  f.body.rotation.x = 0; f.body.rotation.z = 0;
  if (pose === 'carry' && f.look.carry === 'box') {
    f.armL.rotation.x = -1.15; f.armR.rotation.x = -1.15;
  } else if (pose === 'bow') {
    f.body.rotation.x = 0.6;
    f.armL.rotation.x = -0.5; f.armR.rotation.x = -0.5;
  } else if (pose === 'rummage') {
    f.body.rotation.x = 0.38;
    f.armL.rotation.x = -1.3 + Math.sin(t * 9 + phase) * 0.4;
    f.armR.rotation.x = -1.3 + Math.cos(t * 9 + phase) * 0.4;
  } else if (pose === 'cower') {
    f.body.rotation.x = 0.32;
    f.armL.rotation.x = -2.7; f.armR.rotation.x = -2.7;
    f.body.rotation.z = Math.sin(t * 30) * 0.02;
  } else if (pose === 'talk') {
    f.armR.rotation.x = -0.7 + Math.sin(t * 5 + phase) * 0.35;
  } else if (pose === 'sneak') {
    f.body.rotation.x = 0.26;
  } else if (pose === 'drunk') {
    f.body.rotation.z = Math.sin(t * 2.6 + phase) * 0.2;
    f.body.rotation.x = 0.12;
  } else if (pose === 'sleep') {
    f.body.rotation.x = -1.5;   // 躺在沙發上
    f.body.position.y = 0.7 + Math.sin(t * 1.5) * 0.01;
    f.armL.rotation.x = 0; f.armR.rotation.x = 0;
  } else if (pose === 'sit') {   // 盤腿坐在蒲團上
    f.body.position.y = -0.3 + Math.sin(t * 1.5) * 0.008;
    f.legL.rotation.x = -1.42; f.legR.rotation.x = -1.42;
    f.legL.rotation.z = 0.5; f.legR.rotation.z = -0.5;
    f.armL.rotation.x = -0.75; f.armR.rotation.x = -0.75;
  } else if (pose === 'wave') {
    f.armR.rotation.x = -2.7; f.armR.rotation.z = Math.sin(t * 9) * 0.35;
  } else if (pose === 'shiver') {
    f.body.rotation.z = Math.sin(t * 42) * 0.035;
    f.armL.rotation.x = -1.0; f.armR.rotation.x = -1.0;
    f.armL.rotation.z = -0.5; f.armR.rotation.z = 0.5;
  }
}

// ---------- 頭上的名牌 ----------
function drawLabel(canvas, text, color) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '900 44px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = Math.min(canvas.width - 8, ctx.measureText(text).width + 36);
  const x = (canvas.width - w) / 2;
  ctx.fillStyle = 'rgba(20,14,10,0.82)';
  ctx.beginPath();
  ctx.roundRect(x, 6, w, 60, 14);
  ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width / 2, 38);
}
export function makeLabel(text, color = '#e5e7eb') {
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 72;
  drawLabel(canvas, tr(text), color);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(1.5, 0.34, 1);
  sprite.position.y = 1.86;
  sprite.userData = { canvas, texture, text };
  return sprite;
}
export function setLabel(sprite, text, color = '#e5e7eb') {
  text = tr(text);
  if (sprite.userData.text === text + color) return;
  sprite.userData.text = text + color;
  drawLabel(sprite.userData.canvas, text, color);
  sprite.userData.texture.needsUpdate = true;
}

// ---------- 地基主本人（紅袍員外帽，平時半透明） ----------
export function buildPlayerAvatar() {
  const g = new THREE.Group();
  const mk = (c, o, extra = {}) => new THREE.MeshToonMaterial({ color: c, transparent: true, opacity: o, ...extra });
  const robe = mk(0x991b1b, 0.22), trim = mk(0xfbbf24, 0.28), skin = mk(0xf5d0a9, 0.22), hat = mk(0x1f2937, 0.22);
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.56, 24),
    new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
  );
  halo.rotation.x = -Math.PI / 2; halo.position.y = 0.03;
  const body = new THREE.Group();
  const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; body.add(m); return m; };
  add(new THREE.CylinderGeometry(0.24, 0.38, 1.05, 12), robe, 0.54);
  add(new THREE.CylinderGeometry(0.31, 0.32, 0.1, 12), trim, 0.62);
  add(new THREE.SphereGeometry(0.25, 14, 12), skin, 1.28);
  add(new THREE.CylinderGeometry(0.27, 0.29, 0.07, 14), hat, 1.45);
  add(new THREE.CylinderGeometry(0.21, 0.24, 0.14, 14), hat, 1.55);
  add(new THREE.SphereGeometry(0.045, 8, 8), trim, 1.63);
  const mkArm = sx => {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.32, 0.98, 0);
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.52, 8), robe);
    a.position.y = -0.22;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), skin);
    h.position.y = -0.48;
    arm.add(a, h);
    body.add(arm);
    return arm;
  };
  const armL = mkArm(-1), armR = mkArm(1);
  g.add(halo, body);
  return { group: g, body, armL, armR, halo, mats: [robe, trim, skin, hat], base: [0.22, 0.28, 0.22, 0.22] };
}

// ---------- 家貓「橘子」：牠看得見靈體 ----------
export function buildCat() {
  const g = new THREE.Group();
  const fur = toon(0xfb923c), dark = toon(0x1f2937), white = toon(0xfff7ed);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), fur);
  body.scale.set(0.85, 0.8, 1.35); body.position.y = 0.2;
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), white);
  chest.position.set(0, 0.17, 0.17);
  const head = new THREE.Group();
  head.position.set(0, 0.36, 0.22);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), fur));
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 4), fur);
    ear.position.set(sx * 0.08, 0.13, 0);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), dark);
    eye.position.set(sx * 0.05, 0.02, 0.125);
    head.add(ear, eye);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.22, -0.24);
  const tm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.34, 6), fur);
  tm.position.y = 0.15;
  tail.add(tm);
  tail.rotation.x = -0.7;
  g.add(body, chest, head, tail);
  return { group: g, head, tail, body };
}

// ====================================================================
// 身分資料
//   cls：human / spirit    side：good / pass / bad / deity / wander / evil / flag
//   look：外觀傾向（不是保證）  barks：頭頂泡泡短句（偷聽線索）
// ====================================================================
export const IDENT = {
  friend: {
    cls: 'human', side: 'good', name: '來訪親友', icon: '🍊', speed: 1.9, nerve: 50,
    look: () => pick([{ carry: 'gift' }, { carry: 'gift', old: true }, {}]),
    tells: '會按門鈴、喊人；主人在家就坐下聊天，不在就放下伴手禮離開。',
    barks: { enter: ['有人在家嗎？', '我帶了水果來'], chat: ['最近身體好嗎', '孩子都大了吧', '有空來我家坐'], alone: ['不在啊…', '東西放門口好了'] },
  },
  medium: {
    cls: 'human', side: 'good', name: '陰陽眼朋友', icon: '🔮', speed: 1.8, nerve: 90, seesYou: true,
    look: () => pick([{ shirt: '紫衣' }, {}, { hairStyle: 'long' }]),
    tells: '是活人，卻會轉頭看你。對她互動，她會告訴你屋裡誰不是人。',
    barks: { enter: ['打擾了～', '這屋子…有人守著'], chat: ['你家氣場不錯', '神桌要常擦喔'], alone: ['…你好啊', '辛苦了'] },
  },
  delivery: {
    cls: 'human', side: 'pass', name: '外送員', icon: '🛵', speed: 2.3, nerve: 60,
    look: () => pick([{ hat: 'helmet', carry: 'box' }, { hat: 'helmet', carry: 'box' }, { hat: 'cap', carry: 'box' }]),
    tells: '快步走到玄關，放下東西就走，不會往屋裡去。',
    barks: { enter: ['外送喔！', '餐點放門口囉'], leave: ['趕下一單', '謝謝～'] },
  },
  repair: {
    cls: 'human', side: 'pass', name: '水電師傅', icon: '🔧', speed: 1.9, nerve: 70,
    look: () => pick([{ carry: 'toolbox', hat: 'cap' }, { carry: 'toolbox' }]),
    tells: '直接走去浴室或廚房修東西，修完就離開。',
    barks: { enter: ['屋主叫我來修的', '水管在哪邊？'], work: ['這條有點漏', '鎖緊就好了', '墊片老化了'], leave: ['修好了喔'] },
  },
  neighbor: {
    cls: 'human', side: 'pass', name: '鄰居阿姨', icon: '🧐', speed: 1.6, nerve: 35,
    look: () => pick([{ hairStyle: 'bun', old: true }, { hairStyle: 'bun' }, { hairStyle: 'long' }]),
    tells: '探頭探腦但不碰東西，看一圈就走。嚇到她會四處去講。',
    barks: { enter: ['門怎麼沒關？', '有人在嗎～'], work: ['這沙發新買的？', '神桌擦得真亮', '聽說這家怪怪的'], leave: ['改天再來'] },
  },
  thief: {
    cls: 'human', side: 'bad', name: '小偷', icon: '🥷', speed: 1.25, nerve: 60,
    look: () => pick([{}, { carry: 'toolbox', hat: 'cap' }, { carry: 'bag' }, { hat: 'cap' }, { hat: 'helmet', carry: 'box' }]),
    tells: '只挑主人不在或睡著時來。不按門鈴、放輕腳步、東張西望，直奔臥室或書房的櫃子。',
    barks: { enter: ['…沒人吧', '（躡手躡腳）'], work: ['值錢的在哪…', '快、快', '這抽屜鎖著'], leave: ['得手了'] },
  },
  scammer: {
    cls: 'human', side: 'bad', name: '詐騙推銷', icon: '💼', speed: 1.9, nerve: 100,
    look: () => pick([{ carry: 'case', shirt: '白衣' }, { carry: 'case' }, { carry: 'bag' }]),
    tells: '挑主人在家時上門，纏著主人講話。靠近偷聽，滿口保證獲利、今天簽約。',
    barks: { enter: ['您好，打擾一下', '有個好消息'], chat: ['保證獲利', '今天簽有優惠', '只剩最後名額', '先匯訂金就好'], alone: ['沒人在？', '嘖'] },
  },
  charlatan: {
    cls: 'human', side: 'bad', name: '神棍', icon: '🪬', speed: 1.8, nerve: 60,
    look: () => ({ shirt: '黃衣', hat: 'tao', carry: 'sword' }),
    tells: '穿著道袍，卻不是主人打電話請來的。他看不見你，腳下也沒有視野範圍；纏著主人說印堂發黑、要花錢改運。',
    barks: { enter: ['施主，貧道路過', '這屋子煞氣很重啊'], chat: ['你印堂發黑', '改運只要三萬六', '符水先喝一口', '不處理會出大事'], alone: ['沒人？', '嘖，白跑一趟'] },
  },
  streamer: {
    cls: 'human', side: 'pass', name: '靈異直播主', icon: '📱', speed: 1.7, nerve: 999,
    look: () => ({ carry: 'phone', hat: pick(['cap', null]) }),
    tells: '鬧鬼值 40 以上才會來。舉著手機到處拍，對空氣喊話。他在場時什麼怪事都別做，被拍到一次鬧鬼 +12；什麼都沒拍到他就掃興離開。',
    barks: { enter: ['各位觀眾，這就是傳說中的鬼屋', '有人在嗎～'], work: ['出來打聲招呼嘛', '按讚訂閱開啟小鈴鐺', '聊天室說這裡很陰', '給點反應啊'], leave: ['什麼都沒有，下播'], caught: ['拍到了，這支會紅！', '快回去剪片！'] },
  },
  kid: {
    cls: 'human', side: 'good', name: '親戚的小孩', icon: '🧒', speed: 2.2, nerve: 90, seesYou: true,
    look: () => ({ scale: 0.62, hairStyle: pick(['short', 'bun']) }),
    tells: '小孩子看得見你，會跟著你跑、指著你說話。對他行禮逗他笑。',
    barks: { enter: ['阿伯好～', '我來玩了'], chat: ['那裡有矮矮的爺爺', '爺爺等我', '你的帽子好好笑', '嘻嘻'], leave: ['爺爺掰掰'] },
  },
  insurance: {
    cls: 'human', side: 'pass', name: '保險業務', icon: '📋', speed: 1.9, nerve: 100,
    look: () => pick([{ carry: 'case', shirt: '白衣' }, { carry: 'case' }, { carry: 'bag' }]),
    tells: '外表和詐騙推銷一模一樣，但他說的是「不勉強」「您參考看看」，主人不要他就走。別嚇他；主人擲筊問你時，聖筊陰筊都不會出事。',
    barks: { enter: ['您好，打擾一下', '耽誤您兩分鐘'], chat: ['不勉強的', '您參考看看', '資料留給您', '有需要再聯絡'], alone: ['不在家啊', '改天再來'], leave: ['謝謝，打擾了'] },
  },
  drunk: {
    cls: 'human', side: 'pass', name: '走錯門的醉漢', icon: '🍺', speed: 1.0, nerve: 999,
    look: () => ({ carry: 'bag' }),
    tells: '走路搖搖晃晃，進門就倒在沙發上睡。關掉電視等它自己打開、開關客廳的燈、丟東西都能吵醒他，他會自己道歉離開。千萬別顯靈，他會尖叫到整條街都聽見。',
    barks: { enter: ['嗝…我回來了', '老婆…開門…'], sleep: ['Zzz…', '再來一杯…', '呼嚕…'] },
  },
  hexer: {
    cls: 'human', side: 'bad', name: '下符的仇家', icon: '🧧', speed: 1.7, nerve: 60,
    look: () => pick([{ carry: 'bag' }, { carry: 'bag', hat: 'cap' }]),
    tells: '趁主人睡著時溜進來，卻不翻值錢的東西，直接走到主臥床邊蹲下。他在床底塞符包；沒嚇走他，就要把符包拿到屋外丟掉，否則惡靈會一直來。',
    barks: { enter: ['…就是這間', '噓…'], work: ['看你還睡不睡得著', '塞深一點', '七七四十九天…'], leave: ['成了。'] },
  },
  deity: {
    cls: 'spirit', side: 'deity', name: '土地公', icon: '🧓', speed: 1.3, hp: 75,
    look: () => ({ old: true, hairStyle: pick(['thin', 'short']) }),
    tells: '微服出巡，看起來像普通老人。貓會趴下呼嚕，孤魂會鞠躬，惡靈會閃避。對他行禮。',
    barks: { idle: ['嗯…', '香火還行', '這家不錯', '呵呵'] },
  },
  wander: {
    cls: 'spirit', side: 'wander', name: '孤魂野鬼', icon: '🕯️', speed: 1.4, hp: 50,
    look: () => pick([{}, {}, { old: true }, { hat: 'helmet', carry: 'box' }, { carry: 'bag' }, { carry: 'toolbox' }]),
    tells: '無害，只是有心願未了。對他互動，聽他說心願，幫他完成，他才會安心離開。',
    barks: { idle: ['……', '唉…'] },
  },
  evil: {
    cls: 'spirit', side: 'evil', name: '惡靈', icon: '👹', speed: 1.6, hp: 100,
    look: () => pick([{}, {}, { old: true }, { carry: 'bag' }, { hairStyle: 'long' }]),
    tells: '他待的房間電燈會閃，貓會哈氣。會往主人身邊靠，一互動就會被攻擊。先下手為強。',
    barks: { idle: ['……', '嘻…', '…好香的陽氣'] },
  },
  water: {
    cls: 'spirit', side: 'water', name: '水鬼', icon: '💧', speed: 1.2, hp: 70,
    look: () => ({ hairStyle: 'long', shirt: '白衣' }),
    tells: '只待在浴室，走過的地方留下濕腳印，貓會哈氣。主人晚上會去洗澡，拖太久就會在浴室被他纏上。別跟他說話，直接揮拳。',
    barks: { idle: ['滴…答…', '好冷…', '下來…陪我…'] },
  },
  hungry: {
    cls: 'spirit', side: 'hungry', name: '搶供品的餓鬼', icon: '🥢', speed: 1.5, hp: 50,
    look: () => ({ scale: 0.9, hairStyle: 'thin' }),
    tells: '穿過牆就直奔你的矮桌，盯著供品流口水。對他行禮＝分他一口，他會道謝離開；不理他，供品和香火會被吃掉。',
    barks: { idle: ['好餓…', '聞到雞腿了…', '分我一口…'] },
  },
  peer: {
    cls: 'spirit', side: 'peer', name: '隔壁的地基主', icon: '🏠', speed: 1.4, hp: 60,
    look: () => ({ scale: 0.6, old: true, hat: 'cap' }),
    tells: '跟你一樣矮，進門會對你揮手。跟他互動，他會告訴你屋裡誰不是人；打他，土地公會來訓話。',
    barks: { idle: ['厝邊，來串門子', '你們家香火不錯', '最近不太平靜啊'] },
  },
  fake: {
    cls: 'spirit', side: 'fake', name: '冒牌神明', icon: '🎭', speed: 1.3, hp: 80,
    look: () => ({ old: true, hairStyle: pick(['thin', 'short']) }),
    tells: '外表和土地公一樣是老人家，卻主動叫你跪拜、開口要香火。貓對他哈氣而不是呼嚕，孤魂不會對他鞠躬。對他行禮香火會被吸走，揮拳揭穿他。',
    barks: { idle: ['見了本神還不跪？', '香火拿來', '本神餓了'] },
  },
  flag: {
    cls: 'spirit', side: 'flag', name: '黑令旗', icon: '🏴', speed: 1.7, hp: 100,
    look: () => pick([{}, {}, { old: true }, { hairStyle: 'long' }, { carry: 'bag' }]),
    tells: '外表像孤魂，卻緊跟著某個人不放。令旗平常藏著，被打才會亮出來，而且會反擊。查出他跟的是誰再處理。',
    barks: { idle: ['……', '…欠我的', '跑不掉的'] },
  },
  ancestor: {
    cls: 'spirit', side: 'ancestor', name: '祖先（公媽）', icon: '🪦', speed: 1.3, hp: 60,
    look: () => ({ old: true, hairStyle: pick(['bun', 'thin', 'short']) }),
    tells: '這家的祖先回來看子孫。穿過牆直接走到客廳神桌前，坐在蒲團上看著家裡。對他行禮；打他會大扣香火。',
    barks: { idle: ['都長這麼大了', '神桌擦得很乾淨', '好、好', '家裡平安就好'] },
  },
  reaper: {
    cls: 'spirit', side: 'reaper', name: '鬼差（七爺八爺）', icon: '⛓️', speed: 1.5, hp: 999,
    look: o => (o.mate ? { shirt: '黑衣', hat: 'tall', hatColor: 0x111111, scale: 0.8 } : { shirt: '白衣', hat: 'tall', hatColor: 0xf8fafc, scale: 1.2 }),
    tells: '一高一矮一起來，隔著牆也筆直走向屋裡的孤魂或惡靈，要把他帶走。對他行禮；孤魂的心願還沒完成時，行禮可以求寬限 60 秒。對他揮拳或拿東西砸他會被重罰。',
    barks: { idle: ['公務在身', '時辰快到了', '……'] },
  },
  imp: {
    cls: 'spirit', side: 'imp', name: '小鬼', icon: '👶', speed: 3.2, hp: 40,
    look: () => ({ scale: 0.55, hairStyle: 'short' }),
    tells: '跟你一樣矮，嘻嘻笑著到處推倒東西。他弄出的聲響，主人都算在鬧鬼值上。跑得很快，用疾行追上去揮拳。',
    barks: { idle: ['嘻嘻', '嘿嘿嘿', '來抓我呀'] },
  },
};

export const GUIDE = [
  '所有訪客外表都像普通人，<b>衣服不代表身分</b>，要看行為。',
  '<b>活人</b>有影子、有腳步聲，而且看不見你。他們一定走門，<b>絕對穿不過牆</b>。',
  '活人看不見你，卻<b>看得見東西自己動</b>：拿著東西、開電器、翻書、推吸塵器被看到，好人和路人會當場嚇跑，壞人要嚇到膽子用完才跑。',
  '<b>靈體</b>沒有影子、沒有聲音，還會轉頭看你。所有靈體都能<b>直接穿過牆壁和關著的門</b>。',
  '家貓橘子看得見靈體：盯著看是有東西，<b>哈氣</b>是惡靈，<b>呼嚕</b>是神明。',
  '訪客頭上<b>沒有名字</b>，只能看他做什麼、聽他說什麼。互動、行禮、揮拳都是試探，試錯了有代價。',
  '揮拳和丟東西打得到靈體；<b>拳頭會直接穿過活人</b>，完全沒有作用。惡靈、小鬼、水鬼、冒牌神明<b>該打</b>；孤魂、餓鬼、土地公、黑令旗打走只有功德 +1，好好化解才多；打到祖先或隔壁的地基主會<b>倒扣</b>；鬼差打不走，還會還手。',
  '活人聽不見也看不見你，對他互動<b>不會有任何反應</b>。',
  '家裡的怪事，要主人醒著又在家才會讓<b>鬧鬼</b>上升。但是把人嚇跑、被直播主拍到，會傳出去，他不在也算。',
];

// ====================================================================
// 孤魂野鬼的心願（完成才有功德）
// ====================================================================
export const WISHES = {
  rice: {
    hints: ['好餓…', '…飯香'],
    ask: ['我……餓了好久。', '能給我一口飯嗎？'],
    remind: ['一口飯就好……'],
    task: () => '🍚 把餐桌上的白飯拿給他',
    done: ['好香……謝謝你。', '我可以走了。'],
  },
  lost: {
    hints: ['在哪裡…', '我的錶…'],
    ask: ['我的懷錶掉在這屋裡。', '找不到它，我走不了。'],
    remind: ['我的懷錶……'],
    task: room => T`🕰️ 到${room}找懷錶拿給他`,
    done: ['就是它。', '多謝，後會無期。'],
  },
  home: {
    hints: ['門在哪…', '走不出去…'],
    ask: ['我迷路很久了。', '能帶我走到大門外嗎？'],
    remind: ['帶我出去吧……'],
    task: () => '🚪 帶他走到院子大門外',
    done: ['原來路在這裡。', '多謝你帶路。'],
  },
  tv: {
    hints: ['一個人看好無聊…', '以前全家一起看'],
    ask: ['以前，我最愛看電視。', '能坐下來陪我看一會兒嗎？'],
    remind: ['陪我看電視……'],
    task: () => '📺 到客廳沙發陪他看 12 秒電視',
    done: ['有人陪，就是比較好看。', '心願已了。'],
  },
  mahjong: {
    hints: ['三缺一…', '好想摸一圈'],
    ask: ['以前每晚都要摸八圈。', '陪我打最後一圈吧？'],
    remind: ['我在麻將桌等你……'],
    task: () => '🀄 到客廳麻將桌陪他打一圈',
    done: ['自摸！哈哈哈。', '痛快，我走了。'],
  },
  read: {
    hints: ['字好小…', '看不清楚…'],
    ask: ['那本書，我只差最後一章。', '眼睛花了，唸給我聽好嗎？'],
    remind: ['書在書房桌上……'],
    task: () => '📖 到書房書桌唸書給他聽',
    done: ['原來結局是這樣。', '沒有遺憾了。'],
  },
  clean: {
    hints: ['好髒…', '怎麼沒人掃'],
    ask: ['我以前天天打掃這裡。', '看到這麼亂，我走不開。'],
    remind: ['還沒掃乾淨……'],
    task: n => T`🧹 拿後陽台的吸塵器掃乾淨（剩 ${n} 處）`,
    done: ['這樣才像個家。', '交給你了。'],
  },
  pc: {
    hints: ['孫子都在電腦裡…', '那個怎麼開'],
    ask: ['孫子的照片都在電腦裡。', '幫我打開，讓我再看一眼。'],
    remind: ['書房的電腦……'],
    task: () => '🖥️ 打開書房的電腦',
    done: ['長這麼大了啊。', '看到就安心了。'],
  },
};

// 身世：每升一階在屋裡找到一件舊物。at＝[x, z]
export const MEMORIES = [
  { name: '📜 泛黃的地契', at: [-29.3, 6.0], gist: '這塊地最早住著拜清水的人家。',
    lines: ['一張泛黃的地契，夾在儲藏室的舊箱子裡。', '這塊地最早的名字，不是現在的門牌。', '很久以前，這裡住著另一群人，他們拜的是壺裡的清水。', '你覺得那個壺，好像見過。'] },
  { name: '🖼️ 褪色的照片', at: [-27.1, 6.1], gist: '蓋這間屋子的，是個沒有成家的矮個子老人。',
    lines: ['照片裡，一個矮個子老人站在剛蓋好的屋子前。', '他一輩子沒有成家。', '積蓄全花在這間屋子上。', '照片背面寫著：「總算有個家了。」'] },
  { name: '✉️ 沒寄出的信', at: [-32.7, -0.2], gist: '「誰住進來，誰就是我的家人。」',
    lines: ['一封沒有寄出的信，收信人那欄是空的。', '「我沒有後代。」', '「以後誰住進這間屋子，誰就是我的家人。」', '信尾的筆跡，你認得。'] },
  { name: '🧧 土地公的派令', at: [2.4, -7.2], gist: '你就是那位老人，奉派留守自己的家。',
    lines: ['一張蓋著福德正神大印的派令。', '「此宅原主無嗣，心繫此屋。」', '「准其留守，是為地基主。」', '原來你守的，一直是自己的家。'] },
];

// 手札裡的民俗說明
export const LORE_GUIDE = [
  '<b>擲筊</b>：主人拿不定主意時會擲筊問你，10 秒內回答。聖筊＝可以，陰筊＝不行，不答＝笑筊（主人自己決定）。推銷的人上門時給陰筊，不加鬧鬼就能擋掉詐騙和神棍；香火低於 30 主人就不問你了。',
  '<b>吃飽了嗎</b>：主人會到矮桌前問你能不能收供品。吃過了給聖筊，香火 +3；還沒吃就給聖筊，供品會被收走。陰筊兩次，供品擺太久會引來餓鬼。',
  '<b>供品</b>：雞腿便當最補；白飯青菜和切塊的雞腿只有一半左右，節日的三牲大供品多六成。',
  '<b>托夢</b>：主人睡著時點他，選一句話：降鬧鬼、加香火，或讓明天壞人少一半。一天一次，神力 15。',
  '<b>節日</b>：每三天一個，依序是清明（祖先多）、端午（邪祟少）、中元（好兄弟和餓鬼大批上門）、中秋（親友多、香火 +5）、除夕（貼春聯，三天內邪祟減半）。',
  '<b>朝門外拜</b>：拜地基主要朝屋內。主人偶爾拜錯方向，那天孤魂和餓鬼特別多。',
  '<b>動工要先拜</b>：工人來敲牆而主人忘了拜時，開關<b>別間房</b>的電燈，或關掉電視等它自己打開來提醒他，那一次不算鬧鬼，主人補拜香火 +12。',
  '<b>符包</b>：被仇家塞在主臥床邊。拿起來走到屋外丟出去才算清掉；留著的話惡靈變三倍，每天鬧鬼 +5、香火 −2。',
  '<b>灶神</b>：貼在瓦斯爐上方。問祂可以知道今天的功過，和屋裡現在有幾位不是人，一天三次。每天的結算就是祂的功過簿。',
  '<b>換屋主</b>：主人搬走後會有新住戶入厝，作息和膽量都不同。第三任屋主也搬走，這裡就成了凶宅。',
];

// 手札裡的家裡說明
export const HOME_GUIDE = [
  '<b>格局</b>：客廳、餐廳廚房、玄關是連在一起的大空間，中間沒有牆，站在哪裡都容易被看到。有門的房間在兩側。',
  '<b>感應</b>：這是你的家。屋裡每位訪客在哪個方向，畫面邊緣的「？」會指給你看，但不會告訴你他是誰；道士是紅色的「！」。人還在院子裡時感應不到。',
  '<b>坐下休息</b>：沙發、椅子、床、蒲團都能坐或躺。坐著每 2 秒神力 +1，躺著或打坐每秒 +1。推搖桿就起身。',
  '<b>陪主人</b>：坐在醒著的主人旁邊 8 秒，他會覺得家裡很安心，香火 +3、功德 +2，一天一次。',
  '<b>鏡子</b>：玄關和浴室的鏡子只照得出活人。比一比附近站著幾位、鏡子裡有幾個人影，就知道有沒有靈體。',
  '<b>神明桌</b>：每天可以請安一次，神力 +10、功德 +1。',
  '<b>連續沒看走眼</b>：趕對壞人、送對靈體，連續第 3 次起每次多得功德 +2、香火 +1；嚇錯好人就從頭算。',
  '<b>馬桶、鋼琴、搖椅</b>：自己沖水、自己響、自己搖都會嚇到活人，主人醒著在家也會算鬧鬼。沖水聲和琴聲還能把巡視的道士引過去。',
  '<b>電視</b>：平常一直開著。關掉要神力 5，過 5 秒會發生靈騷，它自己又打開，嚇到客廳裡的活人；主人醒著在家鬧鬼 +6。',
];

// 手札裡的道士說明
export const TAO_GUIDE = [
  '鬧鬼值到 <b>20、50、80</b>，主人會打電話請道士，約 30 秒後上門。同一級一天最多來一次。他一進門，每個空間靠戶外的牆上都會貼滿<b>符紙</b>，離開時才撤掉。',
  '道士<b>看得見你</b>，會把你當成鬼。地上的扇形是他的視野，牆會擋住；關燈的房間裡他只看得到一半遠。',
  '被他看到約 1 秒就會被追，被桃木劍打到神力 −20。<b>離開他的視線 4 秒</b>才甩得掉。你打不到他，顯靈也嚇不走他。',
  '<b>藏身處</b>：衣櫃、鞋櫃、浴缸、冰箱、洗衣機、書櫃、壁櫥、紙箱堆。點一下躲進去，再點一下出來；手上的東西會自動放回原位。他正看著你時躲不了。',
  '丟東西的聲音會把他引過去；在他附近疾行會被聽到。',
  '<b>20 巡視</b>：一個道士走遍每個房間，門上貼封門符，你出不了屋子。全程沒被發現鬧鬼 −10，被發現 +8。',
  '<b>50 淨宅煙霧</b>：他在玄關唸咒 10 秒後放煙，持續 40 秒。從後門或穿牆到屋外等；待在煙裡每秒神力 −8，歸零會被逼出屋外、香火 −5。屋裡的孤魂、惡靈、小鬼也會被燻走。順利避開鬧鬼 −20。',
  '<b>80 三人搜索</b>：師父帶兩個徒弟搜 90 秒，還會打開藏身處。師父會丟符定身，持鈴的搖鈴時 4 公尺內隔牆也會察覺，持鏡的看得遠但視野窄。全程沒被發現鬧鬼 −25、功德 +10。',
  '道士對土地公、祖先、鬼差會<b>行禮</b>，對黑令旗會說「這我管不了」，遇到孤魂和惡靈會直接趕走。',
  '陰陽眼朋友在場時會替你說話；升到護宅正神後，第一級的道士會認得你。',
];

// 手札裡的數值說明
export const STAT_GUIDE = [
  ['⚡ 神力', '所有法術的消耗。自然回復，站在矮桌旁會自動吸香火（隔著牆吸不到），享用供品也能一次補一大口；<b>香火越旺回得越多</b>。'],
  ['🕯️ 香火', '這個家對你的信仰，歸零就沒人拜你。<b>增加</b>：親友來訪 +4、完成心願 +3、化解黑令旗 +5、打倒惡靈 +5、土地公加持 +6、用吸塵器打掃 +2（吸塵器在後陽台）、主人起床後到矮桌上香 +5（租屋學生只有 +2；鬧鬼低於 40 才有，快轉跳過的清晨不算）。<b>減少</b>：嚇跑好人或路人 −8、小偷得手 −12、詐騙或神棍得逞 −10、餓鬼吃掉供品 −5、拜到冒牌神明 −10、惡靈留在屋裡持續流失。'],
  ['👻 鬧鬼', '主人的恐懼和街坊的傳聞，滿 100 他就搬走。<b>主人醒著又在家才會漲</b>：看到你顯靈 +20、看到東西浮在空中 +8、電燈自己開或關 +4、東西摔落 +6、電視或電腦自己開 +6、麻將自己洗牌 +5、書自己翻 +4、吸塵器自己動 +3、小鬼搗蛋 +4、醉漢被發現 +10、水鬼纏上他 +15、惡靈或黑令旗跟著他。<b>他不在也會漲</b>：嚇跑好人或路人 +10、嚇跑鄰居 +22、被直播主拍到 +12、顯靈嚇到醉漢 +15、符包留在床底每天 +5。<b>降低</b>：矮桌鎮煞 −10（一天三次），平靜時每 30 秒 −1，躲過道士 −10 到 −25。到 20、50、80 主人會請道士。小家庭膽子小漲得快，租屋學生漲得慢。'],
  ['📿 功德', '累積升位階。完成心願 +22、化解黑令旗 +30、趕走壞人 +12、打倒惡靈 +18、向神明行禮 +12、看書 +1、把孤魂、餓鬼、土地公、黑令旗打出家門只有 +1；看走眼會倒扣，被打到虛弱也會 −5。'],
];
