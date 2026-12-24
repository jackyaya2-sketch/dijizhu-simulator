// 自由探索：每天不一樣的事。
//   客人的故事：誰來 × 要什麼 × 說的是真是假 × 線索藏在哪兩個房間，隨機組合。找到兩個線索，再決定怎麼對他
//   老物件：每天屋裡藏一件，有些夜裡才看得見，收齊十二件有獎
//   今天的事：沒有節日的日子，偶爾有件小事，改變誰會上門
import { THREE, state, SFX, rand, pick, addHaunt, addIncense, addMerit, gainMana, hooks } from './core.js';
import { scene, interactables } from './world.js';
import { Kit, mt, ball, tube, CLOTH, WOOD } from './kit.js';
import { live } from './shade.js';
import { roomFor, say, spawnVisitor, banish, stillHere, go, wait, resetTasks, FOREVER, reveal, judged, addQuest, finishQuest, dropQuest, SCRIPTS } from './visitors.js';
import { toast, banner, dialog, choose, codexParts } from './ui.js';
import { lookThen } from './gaze.js';
import { bonusPower } from './powers.js';
import { T } from './i18n.js';

const G = state.tales, GUEST = { tale: true };

const WHO = [
  { name: '拄拐杖的老先生', look: { old: true, hairStyle: 'short' } },
  { name: '穿洋裝的小姐', look: { hairStyle: 'long', top: 'dress' } },
  { name: '背書包的少年', look: { hairStyle: 'short', scale: 0.86 } },
  { name: '提菜籃的阿姨', look: { old: true, hairStyle: 'perm' } },
  { name: '戴眼鏡的先生', look: { glasses: true, hairStyle: 'side' } },
];
// a、b＝兩個線索：[東西, 說的是真的, 他記錯了, 他在說謊]；end＝判斷對的時候的結尾
const CLAIMS = [
  { id: 'deed', say: ['這間房子，本來是我的。', '我的地契，還放在屋裡。', '你去找找，看我說的對不對。'],
    a: ['📜 泛黃的地契', '地契上的名字，和他說的一模一樣。', '地契上寫的，是隔壁那一間。', '地契上的名字，被人塗改過。'],
    b: ['🧾 一張收據', '收據寫著：「借住一年，屋主未歸。」', '收據上的門牌，差了一號。', '收據背面寫著：「假的，別讓人看見。」'],
    end: ['他摸了摸門框，笑著說：「顧得很好。」', '他愣了一下：「啊…我家是隔壁。」', '他臉一沉，手上的地契自己燒了起來。'] },
  { id: 'letter', say: ['我寫了一封信給女兒。', '還沒寄，我就出事了。', '信，應該還在這間屋裡。'],
    a: ['✉️ 一封信', '信上寫著：「阿爸下個月就回家。」信封沒有拆過。', '信已經拆過了，紙上有眼淚的痕跡。', '信紙是空白的，摸起來又濕又冷。'],
    b: ['🎀 一條紅髮帶', '髮帶上繡的名字，和信封上一樣。', '髮帶綁著一張紙條：「阿爸，信我收到了。」', '髮帶打了死結。那是用來綁魂的。'],
    end: ['他把信抱在胸口，慢慢走遠了。', '「她收到了？」他一直笑，一直擦眼淚。', '他撕了那張白紙，尖叫著衝出去。'] },
  { id: 'debt', say: ['這家人欠我一筆錢。', '借據還在屋裡，你去找。', '我只拿回我的，不多拿。'],
    a: ['🧾 一張借據', '借據是真的，手印還很清楚。', '借據上蓋了一個章：「已還清」。', '借據上的日期，是明年。'],
    b: ['📒 舊帳本', '最後一行寫著：「一直沒還，心裡過不去。」', '最後一行寫著：「還了。他忘了，又來問一次。」', '翻完整本，根本沒有這個人。'],
    end: ['主人夢見阿公道歉。他點點頭，走了。', '他拍了一下頭：「又忘了，歹勢歹勢。」', '他把假借據一扔，罵罵咧咧地走了。'] },
  { id: 'chess', say: ['我跟這家的阿公約好了。', '等我回來，把那盤棋下完。', '棋盤還在嗎？'],
    a: ['♟️ 一盤棋', '棋盤蓋著布，旁邊擺了兩個茶杯。', '棋已經下完了，紅的贏。', '棋盤上全是指甲刮過的痕跡。'],
    b: ['📷 兩個人的合照', '背面寫著：「等你回來，換你先下。」', '背面寫著：「最後一盤他贏了，笑得好開心。」', '照片裡的阿公，一臉害怕。'],
    end: ['他坐下來，自己跟自己把棋下完了。', '「我贏了啊？」他開心得像個孩子。', '他打翻棋盤，影子一樣溜走了。'] },
  { id: 'cat', say: ['我的貓跑進來了。', '牠叫麻糬，白白胖胖的。', '你有沒有看到？'],
    a: ['🔔 貓鈴鐺', '鈴鐺上刻著兩個字：「麻糬」。', '鈴鐺上刻著兩個字：「橘子」。', '鈴鐺裡面，塞著一張符。'],
    b: ['🥣 一個貓碗', '碗邊有一撮白毛，還是溫的。', '碗底寫著：「橘子專用」。', '碗裡裝的是香灰，貓才不吃。'],
    end: ['一隻白貓從牆裡走出來，跳進懷裡。', '「原來是你家的貓啊，長得好像。」', '他學了一聲貓叫，越跑越遠。'] },
  { id: 'bride', say: ['今天，是我出嫁的日子。', '可是我的梳子不見了。', '沒有它，我走不出這個門。'],
    a: ['💇 一把木梳', '梳子上刻著：「給出嫁的女兒」。', '梳子用紅布包得好好的，像是收起來做紀念。', '梳子冰冰的，是骨頭磨的。'],
    b: ['💌 一張喜帖', '喜帖上的日期，就是今天。', '背面寫著：「禮成。兩個人白頭到老。」', '新郎那一欄，寫的是主人的名字！'],
    end: ['梳好了頭，腳步聲輕輕地出了門。', '「我嫁過了啊…而且很幸福。」', '喜帖燒成黑灰，門外的嗩吶聲停了。'] },
  { id: 'medicine', say: ['我是來送藥的。', '這家有人發燒，很急。', '藥方我放在屋裡了。'],
    a: ['🌿 一包草藥', '藥包上寫著：「不收錢，救人要緊。」', '旁邊有張紙條：「孩子退燒了，謝謝醫生。」', '打開一聞，是香灰和指甲。'],
    b: ['📄 一張藥方', '字寫得很急，日期是昨天半夜。', '藥方上的那個孩子，今年八十歲了。', '把藥方倒過來看，是一張符。'],
    end: ['藥送到了，擦了擦汗，去下一家。', '「退燒了就好、退燒了就好。」', '藥包冒出黑煙，人也跟著不見了。'] },
  { id: 'money', say: ['我在這裡藏了一點錢。', '要給我孫子讀書用的。', '拿到，我就走。'],
    a: ['🏺 小陶甕', '裡面都是零錢，用手帕包了好幾層。', '甕是空的，只有一張單子：「學費已繳」。', '甕口貼著封條：「不可打開」。'],
    b: ['📝 一張字條', '字條寫著：「給阿孫註冊用。」', '字條寫著：「我畢業了，謝謝你。」', '字條寫著：「別相信來拿錢的人。」'],
    end: ['手帕打開又包好，彎著腰道謝。', '把那張單子看了又看，捨不得放下。', '陶甕自己滾回角落，他伸出的手縮了回去。'] },
];
const PLACES = [['客房', -27.1, -3.3], ['書房', -15.7, -3.3], ['走廊', -26.4, 3.4], ['儲藏室', -30.6, 10.1], ['和室', -24.2, 8.2], ['主臥室', -13.6, 8.5], ['廚房', -7.0, 7.4], ['後陽台', 9, 9.4], ['浴室', 9, -0.9]];

export const RELICS = [
  ['🪀 木陀螺', '底下刻著一個「福」字。'],
  ['🧧 舊紅包', '裡面的錢還在，紙都黃了。'],
  ['🔘 一顆鈕扣', '縫了三次，還是掉。'],
  ['🎫 兩張戲票', '連號的位子，只撕了一張。'],
  ['🥢 一支筷子', '另一支，不知道在誰家。'],
  ['📻 收音機旋鈕', '轉一下，好像還聽得到歌。'],
  ['🧶 沒織完的毛線', '看大小，是給小孩的。'],
  ['🔑 沒有鎖的鑰匙', '這間房子，以前還有一扇門。'],
  ['🪁 破掉的風箏', '上面寫著：「飛高一點」。'],
  ['🦷 一顆乳牙', '用紙包得好好的，忘了丟上屋頂。'],
  ['☂️ 斷掉的傘骨', '傘柄上，刻著一個「蘭」字。'],
  ['🍬 一顆糖', '糖紙上寫著：「等你回來再吃」。'],
];

const EVENTS = [
  { name: '今天停水', sub: '水鬼待不住，全跑出來了', w: { water: 6 } },
  { name: '親戚要來吃飯', sub: '親友和小孩特別多，別嚇到人', w: { friend: 4, kid: 4 } },
  { name: '巷口辦法會', sub: '路過的孤魂特別多', w: { wander: 3, hungry: 2 } },
  { name: '隔壁在裝潢', sub: '工人和鄰居進進出出', w: { repair: 4, neighbor: 3 } },
  { name: '靈異直播月', sub: '直播主到處找房子拍', w: { streamer: 6 }, open: true },
  { name: '詐騙集團出沒', sub: '推銷和詐騙一個接一個', w: { scammer: 3, insurance: 3, charlatan: 2.5 } },
  { name: '起大霧了', sub: '看不清楚的日子，邪祟最愛', w: { evil: 2.5, imp: 2.5, fake: 2.5 } },
  { name: '小偷盯上這條街', sub: '主人不在家時要特別小心', w: { thief: 4 } },
  { name: '月亮是紅色的', sub: '強敵特別容易找上門', w: { fierce: 3, tiger: 3, moshin: 3 } },
];
hooks.weight = (old => type => old(type) * (G.today && !state.lore.festival ? EVENTS[G.today - 1]?.w[type] || 1 : 1))(hooks.weight);

// ---------- 會發光的小東西：布包（線索）、木盒（老物件） ----------
const TAU = Math.PI * 2;
const bundle = () => {
  const k = new Kit(), c = mt(0x3f6f9a, 0.9, { d: CLOTH }), w = mt(0xf2e6c8, 0.9, { d: CLOTH });
  k.add(ball(0.15, 18, 12), c, 0, 0.1, 0, { sy: 0.72 }); k.add(ball(0.045, 10, 8), c, 0, 0.215, 0);
  for (const s of [-1, 1]) k.add(tube([[0, 0.21, 0], [s * 0.07, 0.27, 0.01], [s * 0.13, 0.235, 0.03]], t => 0.03 * Math.sin(Math.PI * (0.2 + t * 0.75)), 7), c);
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; k.add(ball(0.014, 6, 5), w, Math.sin(a) * 0.139, 0.12, Math.cos(a) * 0.139); }
  return k;
};
const box = () => {
  const k = new Kit(), w = mt(0x8a5a30, 0.6, { d: WOOD }), g = mt(0xd9a441, 0.35);
  k.box(0.24, 0.1, 0.17, w, 0, 0.0, 0, { r: 0.012 }); k.box(0.25, 0.045, 0.18, mt(0x9c6a3a, 0.6, { d: WOOD }), 0, 0.105, 0, { r: 0.012 }); k.box(0.035, 0.05, 0.012, g, 0, 0.078, 0.09, { r: 0.004 });
  return k;
};
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(255,255,255,0.32)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const glow = c => new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const GLOWS = { clue: glow(0x7cc8ff), relic: glow(0xffd36a) };
let GEO = null;
const spots = {};   // 名字 → 放在屋裡的東西
function put(id, kind, x, z, o) {
  if (spots[id]) return;
  GEO ||= { clue: bundle().geometry(), relic: box().geometry() };
  const g = new THREE.Group(), s = new THREE.Sprite(GLOWS[kind]);
  s.scale.setScalar(0.8); s.position.y = 0.2;
  g.add(new THREE.Mesh(GEO[kind], live), s); g.position.set(x, 0.04, z); g.rotation.y = rand(-0.6, 0.6);
  scene.add(g);
  spots[id] = { kind: 'spot', obj: g, r: 2, ...o };
  interactables.push(spots[id]);
}
function drop(id) {
  const e = spots[id];
  if (!e) return;
  scene.remove(e.obj);
  const i = interactables.indexOf(e);
  if (i >= 0) interactables.splice(i, 1);
  delete spots[id];
}

// ====================================================================
// 客人的故事
// ====================================================================
let guest = null;
const claimOf = c => CLAIMS.find(x => x.id === c.claim);
const story = state.story;
// 主線演完之後，才會有客人的故事
const free = () => !story.scene && !state.lockIn && story.ch === 6 && !story.after;
function newTale() {
  const all = CLAIMS.flatMap(c => [0, 1, 2].map(k => `${c.id}${k}`));
  if (G.used.length >= all.length) G.used.splice(0, all.length - 1);
  const left = all.filter(x => !G.used.includes(x)), fresh = left.filter(x => x.slice(0, -1) !== G.used.at(-1)?.slice(0, -1));   // 不連續兩次問同一件事
  const id = pick(fresh.length ? fresh : left);
  G.used.push(id);
  const p = [...PLACES.keys()].sort(() => Math.random() - 0.5);
  G.cur = { who: Math.floor(Math.random() * WHO.length), claim: id.slice(0, -1), truth: +id.slice(-1), at: [p[0], p[1]], night: Math.random() < 0.4, got: [], met: false, day: state.dayCount };
}
SCRIPTS.guest = v => {
  v.onTalk = v.onBow = meet;
  v.onHit = x => {
    x.hurt = (x.hurt || 0) + 1;
    if (x.hurt < 2) { say(x, '別、別打，我只是來問事情。'); return; }
    addMerit(-5); judged(x, false); toast('💨 你把客人打跑了，沒人知道他說的是真是假（功德-5）');
    close(x);
  };
};
function guestCome(there) {
  const c = G.cur, v = guest = spawnVisitor('guest', { look: WHO[c.who].look });
  v.idleBarks = ['有人在嗎？', '這裡的主人，看得見我嗎？'];
  if (there) { v.mesh.position.set(6.6, 0, -5.4); v.entered = true; }
  resetTasks(v, go({ x: 6.6, z: -5.4 }), wait(FOREVER, { face: { x: 0, z: -4 } }));
  if (!c.met && !there) toast('🍃 有位客人站在玄關，好像在等你');
  task();
}
const clueName = (c, i) => T`${PLACES[c.at[i]][0]}`;
function task() {
  const c = G.cur;
  if (!c) return;
  const left = [0, 1].filter(i => !c.got.includes(i));
  if (!c.met) addQuest(GUEST, '❓ 玄關有位客人在等你');
  else if (!left.length) addQuest(GUEST, '💬 線索齊了，回玄關告訴他答案');
  else if (left.length === 2) addQuest(GUEST, T`🔎 找線索 0/2：${clueName(c, 0)}、${clueName(c, 1)}${c.night ? '（夜裡）' : ''}`);
  else addQuest(GUEST, T`🔎 找線索 1/2：${clueName(c, left[0])}${left[0] === 1 && c.night ? '（夜裡）' : ''}`);
}
function meet(v) {
  const c = G.cur, cl = claimOf(c), name = WHO[c.who].name;
  if (!c.met) {
    lookThen(v, () => dialog.open(name, [...cl.say, T`去${clueName(c, 0)}和${clueName(c, 1)}看看吧。`], () => {
      c.met = true; reveal(v); finishQuest(GUEST); task();
      if (c.night) toast(T`🌙 ${clueName(c, 1)}的東西，夜裡才看得見`);
    }));
    return;
  }
  if (c.got.length < 2) { say(v, ['找到了嗎？', '不急，我等很久了。']); return; }
  choose('他說的，是真的嗎？', T`${cl.a[0]}：${cl.a[c.truth + 1]}<br>${cl.b[0]}：${cl.b[c.truth + 1]}`, [
    { label: '是真的，照他說的做', fn: () => decide(v, 0) },
    { label: '他記錯了，告訴他真相', fn: () => decide(v, 1) },
    { label: '他在說謊，趕出去', fn: () => decide(v, 2) },
  ]);
}
function readClue(i) {
  const c = G.cur, cl = claimOf(c)[i ? 'b' : 'a'];
  drop(`clue${i}`); SFX.reveal();
  dialog.open(cl[0], [cl[c.truth + 1]], () => { if (!c.got.includes(i)) c.got.push(i); addMerit(1); task(); });
}
function decide(v, k) {
  const c = G.cur, cl = claimOf(c), right = k === c.truth;
  finishQuest(GUEST); judged(v, right); G.done++;
  if (right) {
    addMerit(12); addIncense(4);
    lookThen(v, () => {   // 他說完才離開
      dialog.open(WHO[c.who].name, [cl.end[c.truth]], () => banner('你看得很清楚', 'good', '功德 +12　香火 +4'));
      close(v, c.truth < 2);
    });
    return;
  } else if (c.truth === 2 && k === 0) {
    addIncense(-6);
    banner('他騙了你！', 'bad', T`他一拿到東西就笑了　鬧鬼 +${addHaunt(12)}　香火 -6`);
  } else if (k === 2) {
    addMerit(-10); banner('你錯怪他了', 'bad', '他低著頭走出去　功德 -10');
  } else if (c.truth === 1) {
    addMerit(2); banner('他還是一臉迷糊', 'neutral', '拿了東西，卻想不起來為什麼　功德 +2');
  } else {
    addMerit(-3); banner(c.truth === 2 ? '他冷笑了一聲' : '他搖了搖頭', 'bad', c.truth === 2 ? '「記錯？隨你怎麼想。」　功德 -3' : '「我沒有記錯…」　功德 -3');
  }
  close(v, right && c.truth < 2);
}
function close(v, happy = false) {
  G.cur = null; drop('clue0'); drop('clue1'); dropQuest(GUEST);
  G.next = state.dayCount + (story.ch === 6 ? 1 : 2); G.at = 0;
  if (guest === v) guest = null;
  if (!stillHere(v)) return;
  if (happy) { SFX.ascend(); v.ascend = 1.6; } else banish(v);
}

// ====================================================================
// 每天、每幀
// ====================================================================
export function talesDawn() {
  const notes = [];
  // 今天的事
  G.today = 0;
  if (!state.lore.festival && !state.typhoon && !story.scene && story.step === 0 && state.dayCount > 2 && Math.random() < 0.6) {
    const open = EVENTS.map((e, i) => i + 1).filter(i => i !== G.last && !(EVENTS[i - 1].w.fierce && state.dayCount < 6));
    G.today = G.last = pick(open);
    const e = EVENTS[G.today - 1];
    notes.push(() => banner(T`🍃 ${e.name}`, 'neutral', e.sub));
  }
  // 客人等了兩天還沒有答案
  const c = G.cur;
  if (c && state.dayCount - c.day >= 2) { if (guest && stillHere(guest)) { say(guest, '…沒關係，我再去問別人。'); } toast('🍃 客人等不到答案，走了'); if (guest) close(guest); else { G.cur = null; dropQuest(GUEST); } }
  // 藏一件老物件：不會和前一天同一個地方
  drop('relic');
  const left = RELICS.map((r, i) => i).filter(i => !G.relics.includes(i));
  G.hide = left.length ? { id: pick(left), p: pick([...PLACES.keys()].filter(i => i !== G.hide?.p)), dx: rand(-0.7, 0.7), dz: rand(-0.7, 0.7), night: Math.random() < 0.33 } : null;
  if (G.hide && !G.told) { G.told = true; notes.push(() => toast('📦 屋裡好像藏了什麼舊東西，四處看看', 6000)); }
  return () => notes.forEach(f => f());
}
function takeRelic() {
  const i = G.hide.id, [name, line] = RELICS[i];
  drop('relic'); G.hide = null; G.relics.push(i);
  SFX.good();
  dialog.open(name, [line], () => {
    addMerit(3); gainMana(10);
    if (G.relics.length < RELICS.length) { toast(T`📦 老物件 ${G.relics.length}/${RELICS.length}（功德+3　神力+10）`); return; }
    addIncense(10); bonusPower(4);
    banner('十二件老物件，收齊了', 'holy', '這個家的事，你都記得了　香火 +10　送你一個新能力');
  });
}
const dark = () => state.minutes >= 1110 || state.minutes < 330;
export function talesTick() {
  if (state.lockIn) return;
  const c = G.cur, h = G.hide;
  if (h && !(h.night && !dark())) { const [, x, z] = PLACES[h.p]; put('relic', 'relic', x + h.dx, z + h.dz, { name: '木盒', ic: '📦', tx: '打開', hint: '有人把舊東西收在這裡', fn: takeRelic }); } else drop('relic');
  for (const id in spots) spots[id].obj.children[1].scale.setScalar(0.8 + Math.sin(performance.now() / 280) * 0.13);
  if (!c) {
    if (!G.next) G.next = state.dayCount + 1;
    if (!free() || state.dayCount < G.next || state.tao.active || state.movingOut || !roomFor()) return;
    G.at ||= Math.floor(rand(560, 1240));
    if (state.minutes >= G.at && state.minutes < 1320 && !state.visitors.some(v => v.side === 'foe' || v.side === 'sister')) { newTale(); guestCome(false); }
    return;
  }
  if (c.met) for (const i of [0, 1]) {
    if (c.got.includes(i) || (i === 1 && c.night && !dark())) { drop(`clue${i}`); continue; }
    const [, x, z] = PLACES[c.at[i]];
    put(`clue${i}`, 'clue', x, z + 0.9, { name: '小布包', ic: '🔎', tx: '打開看看', hint: '客人說的東西，好像就是這個', fn: () => readClue(i) });
  }
  // 讀取進度、或他被別的事趕走了：再站回玄關
  if ((!guest || guest.gone) && !story.scene && !state.tao.active) guestCome(true);
}

codexParts.push(() => ({
  name: '老物件', items: [T`收集到 ${G.relics.length}/${RELICS.length} 件。每天屋裡會藏一件，有些夜裡才看得見。`, ...G.relics.map(i => T`<b>${RELICS[i][0]}</b>　${RELICS[i][1]}`)],
}));
codexParts.push(() => ({
  name: '客人的故事', items: ['有些客人會請你評理。到他說的兩個房間找線索，看清楚他是說真的、記錯了，還是在騙你。', T`到現在聽過 ${G.done} 個故事。`],
}));
window.__tales = { G, CLAIMS, WHO, PLACES, EVENTS, RELICS, put, newTale: (claim, truth) => { newTale(); if (claim) Object.assign(G.cur, { claim, truth }); guestCome(false); }, get guest() { return guest; }, talesDawn };
