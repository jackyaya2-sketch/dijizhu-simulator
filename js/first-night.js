// 第一碗飯以後：讓有影子的小孩獨自走進來，再把選擇權還給玩家。
// 只記錄小孩、選符、照片及首次護香的進度，不儲存訪客模型。
import { state, player, hooks, SFX, canRelight, secondDay, homeDay, addIncense, ownerSees } from './core.js';
import { interactables, hideSpots, POI, sparks } from './world.js';
import { spawnVisitor, stillHere, resetTasks, leave, wait, act, go, FOREVER, banish, roomFor, reveal, say, owner, dreamTarget, canPet } from './visitors.js';
import { atTable, waitForWatch } from './first-watch.js';
import { choose, dialog, toast, updateHUD, codexParts } from './ui.js';
import { saveNow } from './save.js';
import { staring, lookThen } from './gaze.js';
import { T } from './i18n.js';
import { wishGoal } from './wishes-guide.js';

let child, caller, delay = 0, callTime = 0;
const smoke = '香火降到 25 以下時，立刻補 30 點。限一次。';
const wall = '穿牆不耗神力。按「穿牆」試著抄近路。';
const quiet = () => !state.story.scene && !state.lockIn && !state.hiding && !state.movingOut &&
  !state.tao.active && !state.tao.pending && !state.lore.oracle && !state.downT && !state.weakTimer &&
  !state.visitors.some(v => v.aggro > 0);
function nextVisitor() {
  state.nightStart = 'visitor';
  state.spawnT = 3;
}
function chooseGift(id) {
  if (state.nightStart !== 'choose') return;
  state.nightGift = id;
  nextVisitor();
  SFX.holy();
  toast(id === 'guard' ? '🕯️ 護香符會替你補一次香火。' : '👻 到清晨前，穿牆不耗神力！');
  window.track?.milestone?.('gift');
  updateHUD(); saveNow();
}
function offer() {
  state.walkTo = false;
  choose('他真的看得見我！', '「帽子借我戴，我就送你一張符！」選一張，用到明早六點。', [
    {ic:'🕯️', label:'護香符', sub:smoke, fn:() => chooseGift('guard')},
    {ic:'👻', label:'穿牆符', sub:wall, fn:() => chooseGift('wall')},
  ], 'cards');
}
codexParts.push(() => state.nightGift ? { name:'第一晚的符', items:[state.nightGift === 'guard' ? smoke : wall, '明早六點失效。'] } : null);

// 在原本的回禮獎勵入帳後呼叫。小孩自己離開或被嚇跑都不會送符。
hooks.kidBowed = v => {
  if (v !== child || state.nightStart !== 'child') return;
  state.nightStart = 'choose';
  state.walkTo = false;
  resetTasks(v, wait(3, { pose:'bow' }), leave());
  delay = 3.2;
  window.track?.milestone?.('kid');
  saveNow();
};

export function nightTick(dt) {
  // 只替劇本裡的照片客指路。其他孤魂要玩家自己看影子，箭頭不能先說破誰是鬼。
  if (callTime > 0) callTime -= dt;
  if (state.nightStart === 'choose' && (delay -= dt) <= 0 && quiet() && !staring() &&
      !state.paused && !dialog.active && !state.gameOver) offer();
}
const thanksText = '香火剩 12 點或更少時，自動補 25 點。限一次，明早六點失效。';
codexParts.push(() => {
  const items = ['燈閃、香火減少？去餐廳矮桌按「鎮煞」，花 30 神力，鬧鬼降 10。每天三次。',
    '每次最多搶回 5 點被偷的香火，再擋 60 秒偷香。清晨六點重算。擋不住攻擊或小偷。',
    '同一次鎮煞擋下三次普通惡靈偷香，就能趕走一隻。不必留在桌邊。'];
  items.push('道士在屋裡時，躲好就能讓普通惡靈暫停偷香。留意腳步，他們也會搜櫃子。');
  if (homeDay() === 3 && state.story.ch >= 1 && state.story.ch <= 3 && !state.story.hold) items.push('今天前三章遇到道士，搜屋最多 90 秒。被打倒一次，他們就會收隊。');
  if (state.thankIncense) items.unshift(thanksText);
  if (secondDay() && state.story.ch === 1 && !state.story.hold) items.push('第一章今天遇到道士，搜屋最多 50 秒。被打倒一次，他們就會收隊。');
  return {name:secondDay() ? '第二天守家' : '守住香火', items};
});

// 用下一次來客的空檔做第一回守家。只出現一位普通惡靈，沒有額外的教學房間。
let intruder;
function endWatch() {
  if (intruder && stillHere(intruder)) banish(intruder);
  intruder = null;
  state.firstWatch = null;
  state.spawnT = 7;
}
function watchVisit() {
  const w = state.firstWatch;
  if (!w) return false;
  if (w.phase === 'thanks') {
    if (--w.left <= 0) endWatch();
    return true;
  }
  const busy = !!state.heldName || !!state.sitting || !quiet() || state.visitors.some(v =>
    v.questOn || (v.saved && !v.judged) || (v.wish === 'pc' && v.lineQ));
  const step = waitForWatch(w, state.book.wishes >= 2, busy);
  if (step === 'wait') return true;
  if (step === 'later') return false;
  if (homeDay() !== 1 || state.incense <= 25 || (!state.wardLeft && !state.wardSeconds)) {
    endWatch();
    return true;
  }
  if (intruder) {
    if (!stillHere(intruder) || --w.left <= 0) {
      // 沒按鎮煞就讓牠吃完走了：說一聲發生了什麼，下次才知道怎麼辦。
      if (w.shown && w.loss && !w.saved) toast('香被偷吃了。下次燈一閃，就到矮桌按綠色「鎮煞」。');
      endWatch();
    }
    return true;
  }
  // 屋裡太擠或已有別的惡靈：晚一點再來，不取消。
  if (!roomFor() || state.visitors.some(v => v.side === 'evil' && stillHere(v))) {
    state.firstWatch = {phase:'soon', left:1};
    return false;
  }
  intruder = spawnVisitor('evil');
  intruder.firstWatch = true;
  // 第一位守香對手只顧偷吃。鎮煞後再點他，不會把已經擋住的他引來偷襲。
  intruder.onTalk = intruder.onBow = v => {
    reveal(v);
    say(v, state.wardSeconds ? '碰一下就燙！' : '好香……趁沒人偷吃一口。');
    if (!state.wardSeconds) toast('這隻貪吃鬼，去矮桌按「鎮煞」就能趕走。');
    else v.hauntT = Math.min(v.hauntT, .35);
  };
  intruder.mesh.position.set(7.3, 0, 12.6);
  resetTasks(intruder, go(POI.altarSide, {exact:true}), act(v => {
    if (state.firstWatch !== w) return;
    v.atAltar = true;
    v.hauntT = .1;
    w.shown = true;
    if (w.saved) reveal(v);
    if (!w.saved && !w.loss && ownerSees()) say(owner, '咦？剛點的香怎麼快熄了？');
    updateHUD();
    saveNow();
  }), wait(FOREVER, {face:POI.altar}));
  return true;
}

hooks.firstSeal = () => {
  const w = state.firstWatch;
  if (!atTable(w) || !intruder?.atAltar || !stillHere(intruder)) return;
  if (!w.sealed) window.track?.milestone?.('seal');
  w.sealed = true;
  w.left = Math.max(w.left, 12);
  intruder.hauntT = .85;
  lookThen(intruder, () => {});
  saveNow();
};

// 只在一般偷香判定已被擋下時點燈。重讀存檔不會重發第一次的紀錄。
hooks.firstBlock = (v, sent) => {
  const w = state.firstWatch;
  if (v !== intruder || !atTable(w)) return;
  if (!w.saved) {
    w.saved = true;
    state.book.lit = true;
    window.track?.milestone?.('saved');
    reveal(v);
    say(v, '燙、燙燙！');
  }
  state.book.lanterns = Math.max(state.book.lanterns || 0, state.wardHits);
  sparks.burst(POI.altar.x - .45, .8, POI.altar.z, {n:22, r:1, up:.7, color:0xffd566, size:.12, dur:.8});
  if (sent) {
    const heard = ownerSees() && !owner.poss;
    if (heard) say(owner, '燈不閃了。謝謝你幫我顧家。');
    state.firstWatch = {phase:'thanks',left:8,heard};
    state.spawnT = 7;
    intruder = null; // 已由一般鎮煞送走。謝詞不必在重讀時重播。
  } else SFX.ward();
  saveNow();
};

export function nightDawn() {
  if (state.firstWatch) endWatch();
  state.daily.blocks = state.wardBlocks;
  state.daily.recovered = state.wardRecovered;
  state.wardSeconds = state.stolenSmoke = state.wardBlocks = state.wardRecovered = state.wardPrompt = state.wardHits = 0;
  if (secondDay()) window.track?.milestone?.('dawn');
  if (homeDay() === 3) window.track?.milestone?.('third');
  state.thankIncense = secondDay() && state.daily.wishes > 0;
  if (state.thankIncense && state.incense <= 12) addIncense(0);
  if (state.nightGift === 'wall' && state.phasing) state.phasing = false;
  state.nightGift = state.nightStart = null;
  child = caller = null;
  callTime = delay = 0;
}
// directorTick 每秒呼叫。已跳過教學或舊存檔沿用原開場。
hooks.nightVisit = () => {
  if (!state.nightStart) return watchVisit();
  if (state.nightStart === 'choose') return true;
  if (state.dayCount !== 1 || state.minutes >= 1140) { state.nightStart = null; return false; }
  if (state.nightStart === 'child' && child) {
    if (stillHere(child) && !child.fleeing && !child.revealed) return true;
    nextVisitor();
  }
  if (--state.spawnT > 0) return true;
  if (!quiet()) { state.nightStart = null; return false; }
  if (state.nightStart === 'child') {
    child = spawnVisitor('kid', { firstChild:true });
  } else {
    // 第二件心願沿用正常對話和獎勵。可自由離開，沒有鎖住後續事件。
    caller = spawnVisitor('wander', { study:true });
    caller.study = true;
    callTime = 45;
    state.nightStart = null;
    state.spawnT = 32;
  }
  return true;
};

function visitorGoal(v, isKid) {
  const {x,z} = v.mesh.position;
  return {x,z,y:v.bubH, entry:v.entry, thumb:isKid ? 'child' : 'guest', ic:isKid ? '🙏' : '💬', to:isKid ? '跟著你的小孩' : '剛進門的訪客',
    act:isKid ? '行禮' : '互動',
    farText:isKid ? '他有影子，怎麼一直跟著我？' : '有人想再看一眼孫子。',
    nearText:isKid ? '他看得見我？按「行禮」試試。' : '按「互動」，聽聽他的心願。' };
}
// 主人剛打電話時才指一次方向，藏哪裡、要不要躲都讓玩家自己決定。
// 道士進門後恢復原本的追逐警示，不幫玩家追蹤道士或自動躲藏。
let call, shelter;
function findShelter(pending) {
  if (pending !== call) {
    call = pending;
    const d = p => Math.hypot(p.x - player.x, p.z - player.z);
    shelter = hideSpots.filter(p => p.name !== '浴缸裡').sort((a, b) => d(a) - d(b))[0];
  }
  if (!shelter) return null;
  const {x,z,entry,name} = shelter;
  return { x, z, y:1.05, entry, ic:'🫥', to:name, act:'躲進去', shelter:true,
    farText:T`道士 ${Math.ceil(pending.t)} 秒後到！躲到${name}`,
    nearText:'按「躲進去」。聽見腳步靠近要小心！' };
}
// 危機和劇情演出時不搶按鍵。找線索的路上可先續一次香，再接回原本的提示。
export function relightGoal() {
  if (state.intro || !canRelight() || !quiet() || (state.heldName && state.incense > 12)) return null;
  const entry = interactables.find(e => e.kind === 'shrine');
  const {x,z} = entry.obj.position;
  return {x,z,y:1.45, entry, ic:'🕯️', to:'客廳的神明桌', act:'續香', farText:'香火快斷了！去神明桌續香。', nearText:'按「續香」，香火 +20。'};
}
export function shelterGoal() {
  if (!state.intro && state.tao.pending && !state.story.scene && !state.hiding && !state.lockIn &&
      !state.downT && !state.weakTimer && !state.movingOut && !state.lore.oracle && !state.visitors.some(v => v.aggro > 0)) {
    return findShelter(state.tao.pending);
  }
  return null;
}
export function wardGoal() {
  if (state.intro || state.nightStart || state.heldName || state.wardSeconds > 0 || state.wardLeft <= 0 || !quiet()) return null;
  // 第一次被偷就教；翌日先讓玩家看香火列，第二次才指路。
  const theft = state.stolenSmoke >= (homeDay() <= 2 || state.incense <= 25 ? 1 : 2);
  if (!theft && !(state.story.ch === 1 && state.haunt >= 24 && state.wardLeft === 3)) return null;
  const entry = interactables.find(e => e.kind === 'altar');
  const {x,z} = entry.obj.position;
  return {x,z,y:0.95, entry, ic:'🛡️', to:'餐廳的小矮桌', act:'鎮煞', ward:true, thumb:atTable(state.firstWatch) ? 'watch' : null, noAction:state.mana < 30,
    farText:theft ? '香火被偷了！去矮桌鎮煞。' : '鬧鬼太高會請來道士！去矮桌鎮煞。',
    nearText:state.mana < 30 ? '在矮桌旁等神力回到 30。' : atTable(state.firstWatch) ? '按綠色「鎮煞」，搶回香火！' :
      theft ? '按「鎮煞」搶回香火，再守 60 秒。' : '按「鎮煞」花 30 神力，鬧鬼 −10。'};
}
// 第一晚守住後才提示。沒有獎勵倒數，委託、偷香和救人照常優先。
function afterWatch() {
  const b = state.book;
  if (homeDay() !== 1 || b.lanterns !== 3 || state.firstWatch || state.heldName ||
      state.sitting || owner.poss || state.story.hold || state.story.ch !== 1 || state.story.step ||
      state.visitors.some(v => v.lineQ || v.questOn) || dreamTarget()) return null;
  function point(kind, ic, to, act, farText, nearText) {
    const entry = interactables.find(e => e.kind === kind);
    if (!entry) return null;
    const {x,z} = entry.obj.position;
    return {entry, x, z, y:kind === 'cat' ? .85 : 1.45, ic, to, act, farText, nearText};
  }
  if (owner.lying && owner.visible && !owner.led && !state.lore.dreamUsed && !b.firstDream && !b.declined) {
    const g = point('owner','🌙','主人的床邊','托夢','他睡著了。去夢裡說句話吧！',
      state.mana < 15 ? '在床邊等神力回到 15。' : '按「托夢」，讓主人聽見你。');
    if (g) g.noAction = state.mana < 15;
    return g;
  }
  if (b.firstDream || state.owner.status === 'asleep') return null;
  if (!b.askedStove && state.lore.stoveLeft) return point('stove','🍳','廚房的灶神','請教',
    '主人聽得見我嗎？去問灶神。','按「請教」，問灶神一個祕密。');
  if (b.askedStove && !b.paw && canPet()) return point('cat','🐾','橘子','摸貓',
    '找橘子，借牠一隻小腳印。','按「摸貓」，讓橘子也蓋個章。');
  return null;
}

export function nightGoal() {
  if (state.intro) return null;
  if (!quiet()) return null;
  if (state.nightStart === 'child' && child?.entered && stillHere(child) && !child.fleeing && !child.revealed) return visitorGoal(child, true);
  const wish = wishGoal();
  if (wish) {
    if (state.firstWatch?.phase === 'photo' && wish.entry?.kind === 'pc') wish.thumb = 'photo';
    return wish;
  }
  const ward = wardGoal();
  if (ward) return ward;
  if (callTime > 0 && caller?.entered && stillHere(caller) && !caller.revealed && !caller.lineQ && !caller.questOn) {
    return visitorGoal(caller, false);
  }
  return afterWatch();
}
