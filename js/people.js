// 角色：共用的人形外觀（活人與靈體長得一樣）、身分資料、台詞、心願。
// 重點：外觀從共用池隨機抽，身分另外指定，所以不能靠衣服認人，只能看行為。
import { THREE, pick } from './core.js';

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
    hat: t.hat || null, hatColor: pick(CAPS),
    carry: t.carry || null,
    scale: 0.94 + Math.random() * 0.12,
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
  }
  body.scale.setScalar(look.scale || 1);
  return { group: g, body, head, armL, armR, legL, legR, mats, carry, look, torso };
}

export function setFigureOpacity(fig, o) {
  for (const m of fig.mats) { m.transparent = o < 1; m.opacity = o; m.depthWrite = o >= 1; }
}

// pose：idle / carry / bow / rummage / cower / talk / sneak / shiver
export function animateFigure(f, t, moving, pose = 'idle', phase = 0) {
  const w = t * (pose === 'sneak' ? 5.5 : 8.5) + phase;
  const sw = moving ? Math.sin(w) * 0.55 : 0;
  f.legL.rotation.x = sw; f.legR.rotation.x = -sw;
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
  drawLabel(canvas, text, color);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(1.5, 0.34, 1);
  sprite.position.y = 1.86;
  sprite.userData = { canvas, texture, text };
  return sprite;
}
export function setLabel(sprite, text, color = '#e5e7eb') {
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
  flag: {
    cls: 'spirit', side: 'flag', name: '黑令旗', icon: '🏴', speed: 1.7, hp: 100,
    look: () => pick([{}, {}, { old: true }, { hairStyle: 'long' }, { carry: 'bag' }]),
    tells: '外表像孤魂，卻緊跟著某個人不放。令旗平常藏著，被打才會亮出來，而且會反擊。查出他跟的是誰再處理。',
    barks: { idle: ['……', '…欠我的', '跑不掉的'] },
  },
};

export const GUIDE = [
  '所有訪客外表都像普通人，<b>衣服不代表身分</b>，要看行為。',
  '<b>活人</b>有影子、有腳步聲、門會為他打開，而且看不見你。',
  '活人看不見你，卻<b>看得見東西自己動</b>：拿著東西、開電器、翻書、推吸塵器被看到，好人和路人會當場嚇跑，壞人要嚇到膽子用完才跑。',
  '<b>靈體</b>沒有影子、沒有聲音、直接穿過關著的門，還會轉頭看你。',
  '家貓橘子看得見靈體：盯著看是有東西，<b>哈氣</b>是惡靈，<b>呼嚕</b>是神明。',
  '訪客頭上<b>沒有名字</b>，只能看他做什麼、聽他說什麼。互動、行禮、揮拳都是試探，試錯了有代價。',
  '任何靈體都能用揮拳或丟東西<b>打出家門</b>，但用打的功德很低（+1），好好化解才有大功德。',
  '活人聽不見也看不見你，對他互動<b>不會有任何反應</b>。',
  '主人醒著又在家時，靈異現象才會讓<b>鬧鬼</b>上升。',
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
    task: room => `🕰️ 到${room}找懷錶拿給他`,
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
    hints: ['好安靜…', '以前都開著電視'],
    ask: ['以前，我最愛看電視。', '能再讓我看一眼嗎？'],
    remind: ['電視……'],
    task: () => '📺 打開客廳的電視',
    done: ['還是這麼好看。', '心願已了。'],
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
    task: n => `🧹 拿後陽台的吸塵器掃乾淨（剩 ${n} 處）`,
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

// 手札裡的數值說明
export const STAT_GUIDE = [
  ['⚡ 神力', '所有法術的消耗。自然回復，站在矮桌旁會自動吸香火，享用供品也能一次補一大口；<b>香火越旺回得越多</b>。'],
  ['🕯️ 香火', '這個家對你的信仰，歸零就沒人拜你。<b>增加</b>：親友來訪 +4、完成心願 +3、化解黑令旗 +5、打倒惡靈 +5、土地公加持 +6、用吸塵器打掃 +2（吸塵器在後陽台）、主人清晨上香 +5（鬧鬼低於 40 才有）。<b>減少</b>：嚇跑好人或路人 −8、小偷得手 −12、詐騙得逞 −10、惡靈留在屋裡持續流失。'],
  ['👻 鬧鬼', '主人的恐懼，滿 100 他就搬走。只有<b>主人醒著又在家</b>才會漲：看到你顯靈 +20、看到東西浮在空中 +8、電燈自己開或關 +4、東西摔落 +6、電視或電腦自己開 +6、麻將自己洗牌 +5、書自己翻 +4、惡靈或黑令旗纏著他、嚇跑好人或路人 +10、嚇跑鄰居 +22。<b>降低</b>：矮桌鎮煞 −10，平靜時每 30 秒 −1。'],
  ['📿 功德', '累積升位階。完成心願 +22、化解黑令旗 +30、趕走壞人 +12、打倒惡靈 +18、向神明行禮 +12、看書 +1、把靈體打出家門只有 +1；看走眼會倒扣。'],
];
