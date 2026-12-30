// 民俗內容：擲筊、托夢、供品規矩、節日、動工補拜、身世、灶神與春聯、換屋主。
// 其他模組透過 core.js 的 hooks 呼叫這裡，避免互相 import。
import { THREE, state, SFX, pick, addHaunt, addIncense, addMerit, spendMana, hooks, homeDay, ownerSees, PROFILES } from './core.js';
import { scene, POI, interactables, registerProp, removeProp, roomName, insideHouse } from './world.js';
import { toast, banner, dialog, flash, choose, updateHUD } from './ui.js';
import { owner, say, ownerGoTo, ownerAt, resetOwner, spawnVisitor, banish, stillHere } from './visitors.js';
import { MEMORIES } from './people.js';
import { shoeLine } from './home-book.js';
import { T, show } from './i18n.js';
import { Kit } from './kit.js';
import { SIGN } from './art.js';
import { stoveArt } from './cast.js';
import { liveArt } from './stage.js';
import { live } from './shade.js';
import { charmPacket, memento } from './figures.js';
import { gaze, lookThen, spotOf } from './gaze.js';

const $ = id => document.getElementById(id);
const L = state.lore;

// ====================================================================
// 擲筊：主人先走到地基主的矮桌前，問「地基主，你在嗎？」，你說在，他才問正題。
// 你說不在、或擲了 CALLS 次都沒反應，他就自己決定，而且一定猜錯（o.wrong）
// 正題：聖筊＝可以，陰筊＝不行，10 秒不答＝笑筊。step：walk 走過去、call 問在不在、heard 你說在、ask 問正題
// ====================================================================
const CALLS = 6, CALL_T = 5;   // 最多問幾次「你在嗎」、每次等幾秒
function closeOracle() { L.oracle?.end?.(); L.oracle = null; $('oracle').className = ''; }
hooks.oracle = o => {
  if (L.oracle || !ownerSees() || state.tao.active || state.story.scene || !ownerGoTo('altar', 60)) return false;
  L.oracle = { ...o, step: 'walk', t: 32, secs: o.t || 10, n: 0 };
  if (!ownerAt('altar')) say(owner, '我去矮桌前問問地基主…');
  return true;
};
function cast(o, step, secs, q, line, yes, no) {
  o.step = step; o.t = o.max = secs;
  show($('oracle-q'), q); show($('oracle-tip'), '');
  show($('oracle-yes').lastElementChild, yes); show($('oracle-no').lastElementChild, no);
  $('oracle').className = 'show';
  SFX.clatter(); setTimeout(SFX.clatter, 220);
  say(owner, line);
}
function callOut(o) {
  o.n++;
  cast(o, 'call', CALL_T, T`第 ${o.n}／${CALLS} 次擲筊：地基主，你在嗎？`,
    o.n === 1 ? '地基主，你在嗎？' : pick(['沒反應…地基主，你在嗎？', '再擲一次…你在嗎？', '地基主，拜託，在的話給個聖筊…']), '我在', '不在');
}
function askIt(o) {
  cast(o, 'ask', o.secs, o.q, o.ask || '地基主啊，請給我一個筊…', o.yn?.[0] || '可以', o.yn?.[1] || '不行');   // yn：按鈕底下的小字
  show($('oracle-tip'), o.tip || '');
}
function giveUp(o, said) {
  o.told = true; $('oracle').className = '';
  SFX.clatter(); SFX.bad();
  toast(said ? '🌑 陰筊：主人以為你不在，只好自己決定' : '🤷 問了好幾次都沒反應，主人只好自己決定');
  gaze([o.who, owner], () => {
    L.oracle = null; owner.wanderT = 5;
    say(owner, '地基主好像不在…算了，我自己決定。');
    o.wrong?.(); o.end?.();
  });
}
function answer(kind) {
  const o = L.oracle;
  if (!o || o.told || (o.step !== 'call' && o.step !== 'ask')) return;
  if (o.step === 'call') {
    if (kind === 'no') { giveUp(o, true); return; }
    // 先收起按鈕，停一下再問正題，免得連點兩下就把正題也答了
    o.step = 'heard'; o.t = 1.6; $('oracle').className = '';
    SFX.clatter(); toast('🌗 聖筊：地基主在！');
    say(owner, '地基主在！那我要問了…');
    return;
  }
  o.told = true; $('oracle').className = '';
  SFX.clatter();
  toast(kind === 'yes' ? '🌗 聖筊：一正一反' : kind === 'no' ? '🌑 陰筊：兩面都蓋著' : '😄 笑筊：兩面朝上，主人看不懂');
  gaze(o[kind] ? [o.who, owner] : [], () => { L.oracle = null; owner.wanderT = 6; if (o[kind]) o[kind](); else if (!o.who) say(owner, '笑筊…算了，下次再問。'); o.end?.(); });   // 看著他們聽到答案以後的反應
}
const tap = (el, fn) => el.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); fn(); });
tap($('oracle-yes'), () => answer('yes'));
tap($('oracle-no'), () => answer('no'));

// 供品規矩「不能拜太久」：主人會到矮桌前問你吃飽沒
function askMeal() {
  const ok = hooks.oracle({
    q: '主人問：地基主，吃飽了嗎？可以收供品了嗎？', ask: '地基主，吃飽了嗎？',
    yes() {
      L.askedMeal = true;
      if (state.worshipReady) {
        state.worshipReady = false;
        toast('🍱 供品被收走了，你今天還沒吃到…');
      } else {
        addIncense(3);
        toast('🍱 主人收了供品，拜得剛剛好（香火+3）');
      }
      say(owner, '好，那我收了。');
    },
    no() {
      say(owner, '還沒啊？那我晚點再問。');
      if (++L.mealAsk >= 2) {
        L.askedMeal = true;
        toast('🥢 供品擺太久，味道引來了餓鬼');
        if (!state.visitors.some(v => v.type === 'hungry')) spawnVisitor('hungry');
      } else L.mealT = 20;
    },
    none() { say(owner, '笑筊…等一下再擲。'); L.mealT = 30; },
    wrong() {
      L.askedMeal = true;
      if (state.worshipReady) {
        state.worshipReady = false;
        say(owner, '應該吃飽了吧？收一收。');
        toast('🍱 主人猜錯了：你還沒吃，供品就被收走了');
      } else {
        say(owner, '應該還沒吃吧？再擺一下好了。');
        toast('🥢 主人猜錯了：供品擺太久，味道引來了餓鬼');
        if (!state.visitors.some(v => v.type === 'hungry')) spawnVisitor('hungry');
      }
    },
  });
  if (!ok) L.mealT = 40;
}

// ====================================================================
// 托夢：主人睡著時說一句話，一晚一次
// ====================================================================
const firstBedtime = () => homeDay() === 1 && state.book.lanterns === 3;
function dream(id, msg, fn) {
  if (!spendMana(15)) return;
  L.dreamUsed = true;
  fn();
  if (firstBedtime()) {
    state.book.firstDream = id;
    window.track?.milestone?.('bedside');
    hooks.saveBook();
  }
  SFX.ascend(); flash('rgba(129,140,248,0.4)');
  toast(T`🌙 ${msg}`);
}
export function openDream() {
  if (!owner.lying) return false;
  if (L.dreamUsed || (firstBedtime() && state.book.firstDream)) { toast('🌙 今天已經托過夢了'); return true; }
  choose('🌙 托夢', '走進主人的夢裡，說一句話。一天一次，耗神力 15。', [
    { label: '「別怕，是我在顧家。」', sub: '鬧鬼 −8', fn: () => dream('safe', '主人夢見矮矮的身影替他關門，安心多了（鬧鬼-8）', () => addHaunt(-8)) },
    { label: '「記得拜拜。」', sub: '香火 +6，明天一定有雞腿便當', fn: () => dream('food', '主人夢見有人敲他的碗（香火+6）', () => { addIncense(6); L.offerSure = true; L.offerPlain = false; }) },
    { label: '「小心門戶。」', sub: '明天一整天，小偷、詐騙、仇家少一半', fn: () => dream('door', '主人夢見大門沒鎖，嚇出一身汗', () => { L.guard = 2; }) },
    { label: '算了', fn: () => { if (firstBedtime()) state.book.declined = true; } },
  ]);
  return true;
}

// ====================================================================
// 節日：每三天一個，改變誰會上門
// ====================================================================
export const FESTS = [
  { name: '清明', sub: '祖先回家看子孫，記得行禮', w: { ancestor: 6 }, big: true },
  { name: '端午', sub: '門口掛了艾草，邪祟不敢靠近', w: { evil: 0.2, imp: 0.2, water: 0.2, fake: 0.3 }, big: true },
  { name: '中元', sub: '鬼門開，好兄弟一批一批來，大供品也引來餓鬼', w: { wander: 3, hungry: 4, evil: 1.5, water: 1.5, reaper: 2 }, maxV: 5, spawnK: 0.6, big: true },
  { name: '中秋', sub: '親友來烤肉，家裡熱鬧　香火 +5', w: { friend: 3, kid: 3, medium: 2 }, big: true, incense: 5 },
  { name: '除夕', sub: '主人貼了春聯，三天內邪祟少一半；親友來圍爐', w: { friend: 3, kid: 2 }, big: true, couplets: 3 },
];
const SPOOKS = ['evil', 'imp', 'fake', 'water'], CROOKS = ['thief', 'scammer', 'charlatan', 'hexer'];
hooks.weight = type => {
  let k = 1;
  const f = L.festival;
  if (f && f.w[type]) k *= f.w[type];
  if (L.outward && (type === 'wander' || type === 'hungry')) k *= 2.5;
  if (L.couplets > 0 && SPOOKS.includes(type)) k *= 0.5;
  if (L.charm && type === 'evil') k *= 3;
  if (L.guard > 0 && CROOKS.includes(type)) k *= 0.5;
  if (L.profile === 'family' && (type === 'friend' || type === 'kid')) k *= 2;
  return k;
};
// 春聯：除夕才貼在大門外（左右兩條加橫批）
const couplets = new THREE.Group();
couplets.position.set(9, 0, -9.15);
couplets.visible = false;
scene.add(couplets);
{
  const k = new Kit(), o = { rx: 0, r: 0.6 };   // 面向院子（-Z）：站在門外看，上聯在右手邊
  k.pic(0.3, 1.5, SIGN.coupletR, -1.06, 1.55, -0.012, Math.PI, o); k.pic(0.3, 1.5, SIGN.coupletL, 1.06, 1.55, -0.012, Math.PI, o); k.pic(1.35, 0.27, SIGN.coupletT, 0, 2.52, -0.012, Math.PI, o);
  couplets.add(new THREE.Mesh(k.geometry(), liveArt));
}

// 每天清晨（結算視窗跳出來之前）更新當天的狀態
let morning = [];
export function loreDawn(skipped = false) {
  morning = [];
  L.incenseDue = !skipped;   // 主人起床後才上香；快轉跳過的清晨不算，免得一直按就能刷香火
  if (skipped) morning.push(() => toast('⏭️ 快轉跨過了清晨，今天少一炷香'));
  L.askedMeal = false; L.mealAsk = 0; L.mealT = 45; L.stoveLeft = 3;
  if (L.guard > 0) L.guard--;
  if (L.couplets > 0) L.couplets--;
  const f = state.dayCount % 3 === 0 ? FESTS[(state.dayCount / 3 - 1) % FESTS.length] : null;
  L.festival = f;
  L.maxV = f?.maxV || 3;
  L.spawnK = f?.spawnK || 1;
  if (f) {
    if (f.incense) addIncense(f.incense);
    if (f.couplets) L.couplets = f.couplets;
    morning.push(() => banner(T`今天是${f.name}`, 'holy', f.sub));
  }
  couplets.visible = L.couplets > 0;
  // 供品：節日是大供品；平常多半是雞腿便當，偶爾主人偷懶
  const student = L.profile === 'student';
  L.offered = L.offerSure || !!f || !student || Math.random() < 0.4;
  if (f?.big) L.offering = { name: '三牲大供品', k: 1.6 };
  else if (L.offerPlain) L.offering = { name: '白飯配青菜', k: 0.6 };
  else if (L.offerSure || Math.random() < 0.65) L.offering = { name: '雞腿便當', k: 1 };
  else L.offering = pick([{ name: '白飯配青菜', k: 0.6 }, { name: '切塊的雞腿', k: 0.5, note: '雞腿不能切塊啊…' }]);
  L.offerSure = L.offerPlain = false;
  state.worshipReady = L.offered;
  if (!L.offered) morning.push(() => toast('🍱 這位屋主今天沒準備供品'));
  // 朝門外拜：把外頭的孤魂都請進來了
  L.outward = !f && L.offered && Math.random() < 0.2;
  if (L.outward) morning.push(() => toast('🚪 主人今天朝門外拜，外頭的孤魂都被請來了'));
  if (L.charm) {
    const h = addHaunt(5);
    addIncense(-2);
    morning.push(() => toast(T`🧧 床底的符包還在，主人整晚沒睡好（鬧鬼+${h}　香火-2）`));
  }
}
// 結算視窗關掉之後才跳出當天的提示
export function loreMorning() { for (const fn of morning) fn(); morning = []; }

// ====================================================================
// 符包：下符的仇家塞在床底，要拿到屋外丟掉
// ====================================================================
hooks.charm = pos => {
  if (L.charm) return;
  const g = new THREE.Group();
  g.position.set(pos.x + 0.35, 0.07, pos.z + 0.3);
  g.add(new THREE.Mesh(charmPacket().geometry(), live));
  scene.add(g);
  L.charm = registerProp(g, '🧧 符包', 0.07, 'charm');
};
hooks.charmOut = prop => {
  removeProp(prop);
  L.charm = null;
  addMerit(4);
  SFX.ward(); flash('rgba(52,211,153,0.4)');
  toast('🧧 符包丟出屋外，化成一縷黑煙（功德+4）');
};

// ====================================================================
// 動工沒先拜：用電燈或電視提醒主人
// ====================================================================
hooks.reno = v => {
  L.remind = { v, done: false };
  banner('動工沒先拜地基主', 'neutral', '開關別間房的電燈或電視提醒主人，別嚇到工人');
};
hooks.remind = () => {
  const r = L.remind;
  if (!r || r.done) return false;
  r.done = true;
  say(owner, '啊！動工忘了先拜地基主！');
  ownerGoTo('altar', 14);
  addIncense(12); addMerit(2);
  SFX.good();
  toast('🙏 主人趕緊到矮桌前補拜（香火+12　功德+2）');
  return true;
};
hooks.renoEnd = () => {
  if (L.remind && !L.remind.done) { addIncense(-4); toast('🔨 沒打招呼就動工完了（香火-4）'); }
  L.remind = null;
};

// ====================================================================
// 身世：四件舊物，跟著主線一件一件出現
// ====================================================================
const mems = [];
const memGlow = (() => {   // 一團柔和的金光
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,226,140,0.95)'); g.addColorStop(0.3, 'rgba(255,205,100,0.42)'); g.addColorStop(1, 'rgba(255,190,80,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
})();
const memPool = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), memFlat = new THREE.MeshBasicMaterial({ map: memGlow.map, color: 0xb08a50, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
export function placeMemento(i, at = MEMORIES[i].at) {
  const m = MEMORIES[i];
  if (mems[i]) return;
  const g = new THREE.Group();
  g.position.set(at[0], 0.1, at[1]);
  g.add(new THREE.Mesh(memento(i).geometry(), live));
  const pool = new THREE.Mesh(memPool, memFlat), glow = new THREE.Sprite(memGlow);   // 地上一圈光，加上面一小團
  pool.position.y = -0.085; glow.position.y = 0.2; glow.scale.setScalar(0.62);
  g.add(pool, glow);
  scene.add(g);
  const entry = { kind: 'memento', obj: g, name: m.name, r: 2.2, mem: i };
  interactables.push(entry);
  mems[i] = { g, glow, entry };
}
export function takeMemento(i) {   // 收起來（時間不對就看不見，或已經讀完）
  if (!mems[i]) return;
  scene.remove(mems[i].g);
  const k = interactables.indexOf(mems[i].entry);
  if (k >= 0) interactables.splice(k, 1);
  mems[i] = null;
}
export function readMemento(e) {
  const i = e.mem, m = MEMORIES[i];
  const echo = i === 2 && shoeLine();
  const lines = echo ? [...m.lines, echo] : m.lines;
  dialog.open(m.name, lines, () => {
    takeMemento(i);
    if (!L.memories.includes(i)) L.memories.push(i);
    hooks.memento(i, lines);
  }, 'story');
}

// ====================================================================
// 灶神：貼在瓦斯爐上方，記一家功過，也看得到屋裡有幾位不是人
// ====================================================================
{
  const art = stoveArt(), paper = new THREE.Mesh(new Kit().box(0.36, 0.47, 0.02, { c: 0x6d4a2c, r: 0.6, m: 0, d: 1, e: 0 }, 0, 0, 0.008).pic(0.32, 0.43, art.rect, 0, 0, -0.0045, Math.PI, { r: 0.5, e: 0.14 }).geometry(), art.mat); art.mat.uniforms.uTint.value.setScalar(2.1);   // 抽油煙機底下暗，補亮一點
  paper.position.set(-7.1, 1.5, 16.35);
  scene.add(paper);
  interactables.push({ kind: 'stove', obj: paper, name: '灶神', r: 2.6 });
}
const STOVE = spotOf(-7.1, 16.2);
export function askStove() {
  if (hooks.stove()) return;   // 主線要問的事
  if (L.stoveLeft <= 0) { toast('灶神：今天問夠了，自己看。'); return; }
  L.stoveLeft--;
  const d = state.daily;
  const n = state.visitors.filter(v => v.cls === 'spirit' && !v.gone && insideHouse(v.mesh.position.x, v.mesh.position.z)).length;
  const secret = firstBedtime() && !state.book.askedStove && !state.book.firstDream;
  if (secret) { state.book.askedStove = true; hooks.saveBook(); }
  lookThen(STOVE, () => dialog.open('灶神', [
    ...(secret ? ['你問，他聽不聽得見你？', '等他睡著，去床邊托個夢。說不定他明早還記得。'] : []),
    T`今日功 ${d.right + d.wishes}、過 ${d.wrong}，我都記著。`,
    n ? T`屋裡現在有 ${n} 位不是人。是誰，你自己看。` : '屋裡現在沒有別的靈體。',
    L.charm ? '主臥床底有髒東西，快拿到屋外丟掉。' : T`今天還能問我 ${L.stoveLeft} 次。`,
  ]));
}

// ====================================================================
// 換屋主：主人搬走後換新住戶，第三任再搬走才結束
// ====================================================================
const NEXT = { 2: () => pick(['night', 'family']), 3: () => 'student' };
const LOOK = {   // 每一任屋主的長相（衣服、髮型在 cast.js）
  office: { shirt: 0x5f7fa8, shirtName: '藍衣', pants: 0xb09a76, hair: 0x26221f, skin: 0xf4cfa8, girth: 1 },
  night: { shirt: 0x6b5490, shirtName: '紫衣', pants: 0x56575c, hair: 0x1f1d21, skin: 0xf6dfcb, girth: 1 },
  family: { shirt: 0x4f7d5e, shirtName: '綠衣', pants: 0x3c4a68, hair: 0x5a4030, skin: 0xeec49a, girth: 1.06 },
  student: { shirt: 0xd0763f, shirtName: '橘衣', pants: 0x5a7ba3, hair: 0x26221f, skin: 0xf4cfa8, girth: 0.95 },
};
for (const [k, v] of Object.entries(LOOK)) Object.assign(v, { cast: 'owner', profile: k });
hooks.moveOut = () => {
  if (L.ownerNo >= 3) { hooks.gameOver('haunt'); return; }
  L.ownerNo++;
  newOwner(NEXT[L.ownerNo]());
  const pf = PROFILES[L.profile];
  dialog.open('換屋主', [
    '前屋主搬走了。',
    '街坊開始說這間屋子不太乾淨。',
    T`新住戶是${pf.name}。${pf.note}`,
    '房子沒有賣掉，還是同一個家族的人接著住。',
    L.ownerNo === 3 ? T`這是第 ${L.ownerNo + (L.moved || 0)} 任。他再搬走，這裡就成了凶宅。` : '入厝那天，他拜了地基主。',
  ], () => banner(T`第 ${L.ownerNo + (L.moved || 0)} 任屋主・${pf.name}`, 'neutral', '鬧鬼 20　香火 50　重新開始'));
};
// 換一個人住進來（主線的結局也會用，那時不算趕走一任）
export function newOwner(profile) {
  L.profile = profile;
  state.movingOut = false;
  state.haunt = 20;
  state.incense = 50;   // 入厝有拜地基主
  state.tao.pending = null; state.tao.done = {}; state.tao.last = null;
  L.remind = null; L.askedMeal = true; L.incenseDue = false; L.going = false;
  state.companyLeft = 1;
  if (L.oracle) closeOracle();
  for (const v of [...state.visitors]) if (v.side === 'flag' && v.target === 'owner') banish(v);   // 舊屋主欠的債，跟著他走
  resetOwner(LOOK[L.profile]);
  updateHUD();
}
export const nextProfile = () => pick(['office', 'night', 'family'].filter(p => p !== L.profile));
// 讀取進度時：把屋主換成當時那一位
export function wearProfile() { if (LOOK[L.profile]) resetOwner(LOOK[L.profile]); }
// 進度裡有符包，放回床底
export function restoreCharm() { hooks.charm(POI.bedSide); }

// ====================================================================
// 每幀與每秒
// ====================================================================
hooks.bar = (old => () => old() || (L.oracle?.step === 'walk' ? ['🥢 主人要到你的矮桌前擲筊，準備回答他', ''] : null))(hooks.bar);
export function loreTick(dt) {
  const o = L.oracle;
  if (o && !o.told) {
    o.t -= dt;
    if (owner.awakeSpot !== 'altar') ownerGoTo('altar', 60);
    owner.wanderT = 60;   // 問完以前都站在矮桌前
    $('oracle-fill').style.width = `${Math.max(0, o.t / o.max * 100)}%`;
    if (o.who && (!stillHere(o.who) || o.who.fleeing)) closeOracle();   // 他被趕走了，不用再問
    else if (!ownerSees()) closeOracle();
    else if (o.step === 'walk') { if (ownerAt('altar')) callOut(o); else if (o.t <= 0) closeOracle(); }
    else if (o.t > 0) { /* 還在等你 */ }
    else if (o.step === 'call') { if (o.n < CALLS) callOut(o); else giveUp(o, false); }
    else if (o.step === 'heard') askIt(o);
    else answer('none');
  }
  for (const m of mems) if (m && m.g.parent) m.glow.scale.setScalar(0.66 + Math.sin(performance.now() / 300) * 0.1);
}
export function loreSecond() {
  if (L.remind && L.remind.v.gone) L.remind = null;
  if (state.owner.status === 'away') L.incenseDue = false;   // 沒空上香就出門了
  if (state.owner.status !== 'asleep') L.dreamUsed = false;   // 托夢一晚一次，他起床後才能再托
  if (L.oracle || state.tao.active || state.movingOut || state.story.scene || owner.goal === 'door' || owner.goal === 'bath' || !ownerSees()) return;
  // 主人要到矮桌前做的事：起床先上香，醒著一陣子後再擲筊問你吃飽沒
  const job = L.incenseDue ? burnIncense : !L.askedMeal && L.offered ? askMeal : null;
  if (!job) { L.going = false; return; }
  if (job === askMeal && L.mealT > 0) { L.mealT--; return; }
  if (job === burnIncense && state.haunt >= 40) {
    L.incenseDue = false;
    toast('🌫️ 主人心神不寧，今天沒上香');
    return;
  }
  if (!L.going) { L.going = ownerGoTo('altar', 22); L.goWait = 18; return; }
  if (ownerAt('altar')) { L.going = false; job(); }
  else if (--L.goWait <= 0) {   // 沒走到（被別的事打斷），等一下再試
    L.going = false;
    if (job === askMeal) L.mealT = 20;
  }
}
// 不太拜拜的學生只是點個頭，香火少一點
function burnIncense() {
  L.incenseDue = false;
  const n = L.profile === 'student' ? 2 : 5;
  addIncense(n);
  SFX.incense();
  say(owner, '地基主，今天也請多保佑。');
  toast(state.minutes < 720 ? T`🌅 主人起床後上了香（香火+${n}）` : T`🪔 主人補上了今天的香（香火+${n}）`);
}
L.offered = true; L.mealT = 60; L.mealAsk = 0;

// 測試用
window.__lore = { dawn: loreDawn, morning: loreMorning, place: placeMemento, FESTS, askMeal };
