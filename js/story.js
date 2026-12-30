// 主線五章：地基主是誰、拿黑令旗的女人又是誰。
// 進度記在 state.story：ch＝第幾章（6＝演完了）、step＝這一章的第幾步、day＝這一章從第幾天開始、owner＝這一夜主人要睡還是要醒（core.js 的作息會看）。
// 每一段戲（scene）演到一半不存檔，時間也停住；演完才往下一步，所以不會卡住。失敗只是獎勵變少。
import { THREE, state, player, SFX, dist2, addHaunt, addIncense, addMerit, gainMana, hooks, ownerSees, ownerGuardsEmber, RANKS } from './core.js';
import { scene as world, POI, interactables, insideHouse, losClear, sightClear, canStand, standSpot, doorWalkers, setBedtime, setDayNight, setPower, setStorm, setTV, flickerRoom, sparks } from './world.js';
import { MEMORIES } from './people.js';
import { buildFlag } from './figures.js';
import { roomFor, guestsGo, owner, say, ownerGoTo, ownerAt, ownerPos, spawnVisitor, banish, stillHere, hitPlayer, removeVisitor, damageSpirit, go, wait, act, follow, leave, resetTasks, FOREVER, reveal, speak, addQuest, finishQuest, dropQuest, SCRIPTS, rummaging, warnThief, canPet } from './visitors.js';
import { toast, banner, dialog, choose, openModal } from './ui.js';
import { lastPage, endingIds, answerSister } from './last-page.js';
import { bonusPower } from './powers.js';
import { chase } from './foes.js';
import { noGaze, gaze, lookThen, seen, spotOf } from './gaze.js';
import { stormOn, stormOff, lightning } from './storm.js';
import { placeMemento, takeMemento, newOwner, nextProfile } from './lore.js';
import { saveNow } from './save.js';
import { openOffer } from './donate.js';
import { dreamReady, preloadDream, playDream, dreamText } from './slides.js';
import { T, tr, show } from './i18n.js';
import { doorLine } from './home-book.js';
import { readParcel, packed, stops, errand, packChoice, porchPage, porchPrompt, returnKnock, stormReply } from './porch.js';
import { doorstepGift } from './porch-props.js';
import { liveDouble } from './shade.js';

const $ = id => document.getElementById(id);
const S = state.story;
// 主線的對話：用舊紙樣式，和平常的對話分得出來。at＝說話的人：鏡頭先轉過去、停一下，他才開口（gaze.js）
const tell = (who, lines, fn = null, at = null) => lookThen(at, () => { keep(who, lines); dialog.open(who, lines, fn, 'story'); });
// 主線說過的每句話都記下來，手札的「主線」分頁可以重看。c＝第幾章、w＝誰說的、l＝說了什麼
function keep(who, lines) {
  const log = S.log ||= [], c = Math.max(1, S.ch);
  if (!log.some(e => e.c === c && e.w === who && e.l[0] === lines[0])) log.push({ c, w: who, l: [...lines] });
}
const cry = (a, line) => gaze([a], () => say(a, line));   // 主線裡有人喊一句：看得到他的話，也是先轉過去

// ---------- 土地公現身 ----------
// 站在你看得到的地方：先找你面前，再往兩旁、背後找
function besideYou() {
  const free = (x, z) => canStand(x, z) && sightClear(player.x, player.z, x, z) && !state.visitors.some(v => !v.gone && dist2(v.mesh.position.x, v.mesh.position.z, x, z) < 0.8)
    && !(owner.visible && dist2(owner.mesh.position.x, owner.mesh.position.z, x, z) < 0.8);
  for (const d of [2.6, 2.1, 3.2, 1.6]) for (const a of [0.3, -0.3, 0, 0.6, -0.6, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7, Math.PI]) {
    const x = player.x - Math.sin(player.yaw + a) * d, z = player.z - Math.cos(player.yaw + a) * d;
    if (free(x, z)) return { x, z };
  }
  return standSpot(player.x - Math.sin(player.yaw) * 1.4, player.z - Math.cos(player.yaw) * 1.4);
}
const glitter = (p, n) => sparks.burst(p.x, 0.8, p.z, { n, r: 1, up: 0.9, color: 0xffd977, size: 0.15, dur: 1.1 });
// 她要對你說話，可是隔著牆、或離得太遠：直接飄到你面前再說
function come(v, far = 9) {
  const p = v.mesh.position;
  if (seen(v) && dist2(p.x, p.z, player.x, player.z) < far) return v;
  const to = besideYou();
  p.set(to.x, 0, to.z); v.path = null;
  v.mesh.rotation.y = Math.atan2(player.x - to.x, player.z - to.z);
  sparks.burst(to.x, 0.9, to.z, { n: 30, r: 1, up: 0.5, color: 0x9fd2ff, size: 0.14, dur: 0.9 });
  return v;
}
// who：已經在屋裡的土地公。沒有、或隔著牆看不到，就在你面前現身，說完化成金光離開
function elder(lines, fn = null, { name = '土地公', style = 'story', who = null, bye = null } = {}) {
  let v = who && stillHere(who) && seen(who) ? who : null;
  const come = !v;
  if (come) {
    if (who && !who.gone) removeVisitor(who);
    for (const x of state.visitors) if (x.type === 'deity' && stillHere(x)) resetTasks(x, leave({ speed: 2 }));   // 微服來作客的那位先走，才不會有兩個土地公
    const p = besideYou();
    v = spawnVisitor('deity', { story: true, extra: true });
    v.entered = v.revealed = true; v.mesh.position.set(p.x, 0, p.z);
    resetTasks(v, wait(FOREVER));
    interactables.splice(interactables.indexOf(v.entry), 1);   // 他是來說話的，不用試探，身上不要冒出「？」
    glitter(p, 40); SFX.holy();
  }
  v.mesh.rotation.y = Math.atan2(player.x - v.mesh.position.x, player.z - v.mesh.position.z);
  lookThen(v, () => { if (style || name !== '土地公') keep(name, lines); dialog.open(name, lines, () => {
    if (come) { if (bye) say(v, bye); glitter(v.mesh.position, 26); v.ascend = 1.6; }
    fn?.(v, come);
  }, style); });
  return v;
}
hooks.elder = elder;
export { elder };
const MAIN = { main: true };   // 主線那一條任務說明的主人
export const CHAPTERS = [
  { name: '敲門聲', gist: '一個拿黑令旗的女人來討命。神明說，這種事天地都不能攔。' },
  { name: '舊東西', gist: '很久以前的颱風夜，有個孩子來敲門。這家人沒有開。' },
  { name: '主人的夢', gist: '那個敲門的孩子，就是你。' },
  { name: '颱風夜', gist: '拿令旗的女人叫阿蘭，是你的姊姊。她找了你一百年。' },
  { name: '開不開門', gist: '門要不要開，由你決定。' },
];
export const ENDINGS = {
  open: { name: '門開了', gist: '你開了門。阿蘭留下來，和你一起顧這個家。' },
  justice: { name: '討回公道', gist: '那家人認了錯，搬走了。阿蘭放下令旗，去投胎了。' },
  hold: { name: '硬擋到底', gist: '你擋住了自己的姊姊。每隔幾天，她還會再來。' },
};
// 看過哪些結局：重新開始也留著
const SEEN = 'dijizhu-endings';
const seenEndings = () => { try { return endingIds(JSON.parse(localStorage.getItem(SEEN))); } catch { return []; } };
const seeEnding = id => { try { localStorage.setItem(SEEN, JSON.stringify([...new Set([...seenEndings(), id])])); } catch { /* 有些瀏覽器不給存 */ } };

// ---------- 章名字卡、黑幕 ----------
const NUM = ['一', '二', '三', '四', '五'];
function card(top, name) {
  const el = $('chapter');
  show($('chapter-no'), top); show($('chapter-name'), name);
  el.className = ''; void el.offsetWidth; el.className = 'show';
  SFX.chapter();
}
const chapterCard = n => card(T`第${NUM[n - 1]}章`, CHAPTERS[n - 1].name);
const fade = on => { $('fade').className = on ? 'on' : ''; };

// ---------- 目前要做的事 ----------
// 主線一次只來一段，演完至少有半天是玩家自己的時間（一天約 12 分鐘）：
//   第一天、第一晚　先熟悉這個家，主線還沒開始
//   第二晚　第一章，她來敲門　　第三天白天　第二章，找舊東西　　第三晚　第三章，主人的夢
//   第四天白天　練功升階　　第四晚　第四、五章，颱風夜 → 開不開門 → 結局
// 全部放著慢慢等大約 47 分鐘；想快的人按 ⏭️，直接跳到下一段開始的時候。
// 手札的「主線」分頁可以把主線停下來（S.hold），想繼續再打開。
// 第二晚和第四晚沒演完，天不會亮（main.js 會把時鐘停在凌晨四點）；第三章錯過了，隔天晚上再來。
const evening = () => state.minutes >= 1110 || state.minutes < 330;
const knocks = () => S.ch === 1 && (state.dayCount > S.day + 1 || (state.dayCount > S.day && state.minutes >= 330));   // 第一夜過了，她才會來（半夜十二點就換日，所以看清晨）
const tonight = () => !S.hold && evening() && (knocks() || S.ch === 3 || (S.ch === 4 && S.night > 1) || S.ch === 5);
hooks.storyNight = tonight;   // 今晚有主線：道士先不來攪局
hooks.storyStay = () => tonight() && S.ch !== 3;
hooks.storyOn = () => !S.hold && S.ch > 0 && S.ch < 6 && evening();   // 主線結束前的晚上：強敵、水鬼先不來
const training = () => S.ch === 4 && !S.step && !evening() && !S.hold;   // 第四天白天：練功的時間
hooks.skipTo = () => {
  if (S.ch === 5 && S.replaying && S.step === 2 && !sc && !evening() && !S.hold) return 1112;
  if (S.hold || sc || S.step || hooks.storyStay()) return 0;
  const early = evening() || state.minutes < 480;
  if ((S.ch === 2 || (S.ch === 4 && !S.brief)) && early) return 480;
  if (S.ch === 3 && state.minutes >= 330 && state.minutes < 1200) return 1200;
  return training() ? 1112 : 0;
};
hooks.weight = (old => ty => old(ty) * (ty === 'evil' && training() ? 4 : 1))(hooks.weight);   // 讓你有惡靈可以打
function trainText() {
  const r = RANKS[state.rank + 1];
  return r ? T`📜 再攢 ${Math.max(1, Math.ceil(r.at - state.merit))} 功德升階，或按 ⏭ 迎戰` : '📜 她今晚會再來。準備好就按 ⏭️ 到天黑';
}
const REST = ['', '📜 天黑以後，會有人來敲門', '📜 她走了。明天早上再查線索', '📜 今晚等主人睡著，去看他的夢', '📜 她會認得那雙鞋嗎？天亮去問土地公', '📜 天亮以前，她會再來敲一次門'];
const STEPS = {
  2: ['📜 找舊東西 1／2：儲藏室的老照片', '📜 找舊東西 2／2：和室的日記', '📜 帶著這兩樣東西，去廚房問灶神'],
  3: ['📜 主人在做惡夢。到他床邊，走進他的夢', '📜 大門口多了一樣東西，去看看'],
  4: ['📜 守住 60 秒，或靠近她揮拳打落令旗'],
  5: ['📜 土地公在神明桌前等你', '📜 她要來敲門了。想好要不要開'],
};
function objective() {
  if (S.ch > 5 || S.hold) return null;
  if (S.ch === 5 && S.replaying && !evening()) return '📜 回到門前。按 ⏭ 到天黑，重選結局';
  if (!S.step && S.ch === 2 && hooks.skipTo() === 480) return '📜 早上八點，去儲藏室找老照片。按 ⏭ 到早上';
  if (!S.step && S.ch === 3 && hooks.skipTo() === 1200) return '📜 誰在門外？晚上八點去床邊入夢。按 ⏭ 到晚上';
  // 天黑時可能還在搜屋。等搜完再請玩家離開藏身處，避免指回已過的早上。
  if (S.ch === 4 && S.night >= 2 && evening() && !sc) {
    if (state.tao.pending || state.tao.active) return '🫥 先躲好，等道士走了再迎戰';
    if (state.hiding) return '🌀 道士不在，按「出來」繼續等她';
    if (!S.step) return '🌀 風大了，她今晚就會來';
  }
  if (!S.step && S.ch === 4) {
    const note = porchPrompt(S, hooks.skipTo());
    if (note) return note;
  }
  if (!S.step && S.ch === 4 && hooks.skipTo() === 480) {
    if (state.relitChapter === 4 && state.incense <= 20) return '🕯️ 香火又低了，按上方 ⏭ 到早上找土地公';
    return '📜 她認得那雙鞋嗎？早上八點問土地公。按 ⏭ 到早上';
  }
  if (training()) return trainText();
  if (S.ch > 2 && !evening() && !(S.ch === 3 && S.step !== 1)) return '📜 等天黑，故事才會繼續';
  if (S.ch === 1 && !knocks()) {
    if (state.nightStart === 'child') return '📜 聽！有人邊走邊笑。';
    if (state.nightStart === 'visitor') return '📜 門外有人在喊孫子的名字。';
    if (state.nightGift === 'guard') return '🕯️ 護香符在身。天亮前可救一次。';
    if (state.nightGift === 'wall') return '👻 試試穿牆！天亮前不耗神力。';
    return '📜 先認識這個家，分清楚誰是人、誰是鬼';
  }
  if (S.ch === 1 && knocks() && !evening()) return '📜 今晚七點，去客廳守著主人。';
  return S.step ? STEPS[S.ch]?.[S.step - 1] || null : REST[S.ch];
}
// 現在該去哪裡。寫了 to（地點）和 act（到了要按的鈕）的，地上會鋪箭頭帶路（guide.js）
const spotAt = (ic, x, z, y = 0.9, to = '', act = '') => ({ ic, x, y, z, to, act });
// 帶路和按鍵使用同一件物品、同一個互動距離，避免到達床邊卻點到隔壁的人。
function storyTarget(entry, fallback) {
  if (entry) {
    fallback.entry = entry;
    fallback.x = entry.obj.position.x;
    fallback.z = entry.obj.position.z;
  }
  return fallback;
}
function goal() {
  if (state.lockIn) return knockSpot && spotAt('✊', knockSpot.obj.position.x, knockSpot.obj.position.z, 1.4);
  // 危機標記只指出方位，不接管鏡頭或觸發互動。
  if (rescuing()) {
    if (needsLight()) {
      if (state.mana < 5) return spotAt('🍗', POI.altar.x, POI.altar.z);
      return spotAt('💡', sc.lamp.x, sc.lamp.z, 1.8);
    }
    const p = ownerPos();
    return p && spotAt('⚡', p.x, p.z, 2);
  }
  if (sc) {
    if (sc.name === 'ch4' && sc.step === 4) {
      const flag = interactables.find(e => e.kind === 'memento' && e.mem === 3);
      if (flag) return { ...storyTarget(flag, spotAt('🏴', ...sc.at, 0.9, '地上的令旗', '查看')), storyWalk: true };
    }
    if (sc.name === 'ch5' && sc.step === 1) return { ...storyTarget(doorSpot, spotAt('🚪', 9, -7.7, 1.4, '大門口', '做決定')), storyWalk: true };
    return null;
  }
  if (S.hold) return null;
  const m = (i, to) => storyTarget(interactables.find(e => e.kind === 'memento' && e.mem === i), spotAt('✨', ...MEMORIES[i].at, 0.9, to, '查看'));
  if (S.ch === 2) return [null, m(0, '儲藏室的老照片'), m(1, '和室的日記'), storyTarget(interactables.find(e => e.kind === 'stove'), spotAt('🍳', -7.1, 16.2, 1.5, '廚房的灶神', '請教'))][S.step] || null;
  if (S.ch === 3) return S.step === 1 && owner.visible && evening() ? storyTarget(interactables.find(e => e.kind === 'owner'), spotAt('🌙', ownerPos().x, ownerPos().z, 1.3, '主人的床邊', '托夢')) : S.step === 2 ? m(2, '大門口') : null;
  if (S.ch === 4 && porchSpot && porchSpot.n === currentStop()) {
    const e = porchSpot;
    return { ...storyTarget(e, spotAt(e.ic, 0, 0, 1, e.name, e.tx)), farText:e.route, nearText:e.near, optional:true };
  }
  if (S.ch === 5 && S.step === 1 && god) return storyTarget(god.entry, spotAt('🏮', god.mesh.position.x, god.mesh.position.z, 1.6, '土地公', '互動'));
  return null;
}
hooks.goal = (old => () => old() || goal())(hooks.goal);
let shown = null;
function refresh(text = objective()) {
  const key = text && String(text);
  if (key === shown) return;
  shown = key;
  if (text) addQuest(MAIN, text); else dropQuest(MAIN);
}
const done = () => { shown = null; finishQuest(MAIN); };

// ---------- 開演、收場 ----------
let sc = null;   // { name, t, step, tick, … }
function begin(name, o) {
  saveNow(); guestsGo();
  S.scene = name; sc = { name, t: 0, step: 0, ...o };
}
function end() { S.scene = null; sc = null; owner.run = false; state.spawnT = Math.max(state.spawnT, 12); saveNow(); }
// 讓屋裡的人先離開，不算你的功過
function clearHouse() {
  for (const v of [...state.visitors]) {
    if (v.resident || !stillHere(v)) continue;
    if (v.cls === 'human') { v.loot = false; if (!v.fleeing) resetTasks(v, leave({ speed: 3 })); } else banish(v);
  }
}
// 手上有別的任務時先等，等超過一下子就不等了
let patience = 0;
const busy = () => state.quests.some(q => q.v && !q.v.main && !q.v.tale);
const quiet = () => !sc && !state.tao.active && !state.movingOut && !state.lore.oracle && !state.lockIn && !state.weakTimer && !state.hiding && !owner.poss && (!busy() || patience > 8)
  && !state.visitors.some(v => v.aggro > 0 || v.lineQ || v.side === 'foe' || v.side === 'sister');
// 第一晚的兩段空檔都讓玩家自己決定要不要等。翻書不會自動快轉。
const calmNight = () => S.ch === 1 && !S.step && !S.hold &&
  !state.gameOver && !state.downT && !state.tao.pending && !state.heldName && !state.lore.going &&
  !state.storm && !state.typhoon && !busy() && quiet() && !rummaging() &&
  !state.visitors.some(v => stillHere(v) && ['evil','flag','imp','water','bad'].includes(v.side));
// 主人睡著以後：托過夢、說了「算了」或今晚的夢已經用掉，都能直接等到清晨。
hooks.canWaitMorning = () => (!!state.book.firstDream || state.book.declined === true || state.lore.dreamUsed) && owner.lying &&
  ((state.dayCount === 1 && state.minutes >= 1380) || (state.dayCount === 2 && state.minutes < 360)) && calmNight();
// 主人還沒睡：守完香、留了畫、問過灶神、橘子也蓋了章，剩下只是等，就能直接等到他上床。
hooks.canWaitBed = () => state.dayCount === 1 && state.minutes < 1380 && state.book.lanterns === 3 && !!state.book.draw &&
  !state.firstWatch && !state.nightStart && !owner.lying && state.owner.status !== 'asleep' &&
  (state.book.askedStove || !state.lore.stoveLeft) && (state.book.paw || !canPet()) && calmNight();
// 清晨結算的選項。一般主線等八秒後會讓其他任務退場，主動跳過白天則不套用這個寬限。
export function canSkipAfternoon() {
  return state.dayCount === 2 && state.minutes >= 360 && state.minutes < 1050 && knocks() && !S.hold && !S.step
    && !state.gameOver && !state.intro && !state.downT && !state.tao.pending && !state.heldName && !state.lore.going
    && !state.storm && !state.typhoon && !busy() && quiet();
}
let gap = 0;   // 兩章之間喘口氣的秒數
function finishChapter(n, sub) {
  S.ch = n + 1; S.step = 0; S.day = state.dayCount; gap = 8;
  SFX.holy(); banner(T`第${NUM[n - 1]}章　完`, 'holy', sub);
  bonusPower(3);
  refresh();
}

// ---------- 阿蘭 ----------
function sister(x, z) {
  const v = spawnVisitor('sister');
  v.mesh.position.set(x, 0, z);
  v.flagMesh = buildFlag(); v.fig.body.add(v.flagMesh);
  v.resident = false; v.dmg = v.def.fight.dmg;
  return v;
}
SCRIPTS.sister = v => { v.idleBarks = v.def.barks.idle; };
function drawFlag(v) {
  if (v.flagMesh.visible) return;
  v.flagMesh.visible = true; v.flagDraw = 0.01;
  SFX.clang(); SFX.drum();
}
// 令旗在手：打不動，還會被打回來
function untouchable(v) {
  v.onHit = x => {
    reveal(x); drawFlag(x); x.flagSwing = 1;
    say(x, ['這是閻王准的，誰都不能攔。', '讓開。']);
    toast('🏴 拳頭完全沒有用，她手上有黑令旗');
    hitPlayer(14);
  };
  v.onTalk = v.onBow = x => say(x, ['這家人，欠我一條命。', '不關你的事，讓開。']);
}
const nearOwner = (v, r) => owner.visible && dist2(v.mesh.position.x, v.mesh.position.z, owner.mesh.position.x, owner.mesh.position.z) < r;
function hideOwnerAtShrine() {
  owner.run = true; owner.goal = null;   // 不管原本在做什麼，馬上改跑過去
  ownerGoTo('shrine', FOREVER);
}

// ====================================================================
// 第一章：敲門聲
// ====================================================================
const rescuing = () => sc?.name === 'ch1' && sc.step === 2 && !owner.run;
const needsLight = () => !state.manifestTimer && state.mana < 30 && sc.lamp && !state.blackout;
function rescueHint() {
  if (state.hiding) return '🚪 快出來救主人！';
  if (state.manifestTimer > 0) return '👀 留在主人眼前 1 秒';
  if (state.sprinting) return '🏃 放開疾行，救主人！';
  if (!needsLight()) return '⚡ 靠近主人，按「顯靈」';
  if (state.mana < 5) return '🍗 神力不足，靠矮桌補到 5';
  return state.heldName ? '✋ 先按「放下」，把手上的東西放下來' : '💡 靠近開關，點它切換電燈（神力 5）';
}
function ch1() {
  begin('ch1', { tick: ch1Tick });
  window.track?.milestone?.('night');
  clearHouse(); chapterCard(1);
  ownerGoTo('sofa', FOREVER);
  hooks.weaken();
}
function ch1Tick(dt) {
  const v = sc.v;
  if (sc.step === 0 && sc.t > 3.4) { sc.step = 1; SFX.knock(4); flickerRoom(null, 1.4); cry(owner, '這麼晚了，誰啊？'); }
  else if (sc.step === 1 && sc.t > 5.4) {
    sc.step = 2; sc.v = sister(9, -13.5); untouchable(sc.v);
    // 主人聽得到各房間的開關，選離玩家最近的一個，移動中不反覆換目標。
    const away = p => dist2(player.x, player.z, p.x, p.z);
    for (const e of interactables) if (e.kind === 'switch' && (!sc.lamp || away(e.obj.position) < away(sc.lamp))) sc.lamp = e.obj.position;
    // 先直直穿過大門，再走向主人
    resetTasks(sc.v, go({ x: 9, z: -7.4 }, { speed: 0.62 }), follow(() => ownerPos(), { dist: 0.8, speed: 0.62 }));
    SFX.moan();
    toast('🥶 有人直接穿過大門走進來了，走得很慢');
    refresh('📜 弄出怪事，把主人嚇到神明桌去');
  } else if (sc.step === 2) {
    if (!owner.run && nearOwner(v, 1.5)) {
      sc.touched = true;
      toast(T`🥶 她碰到主人了（鬧鬼+${addHaunt(10)}　香火-5）`); addIncense(-5);
      say(owner, '好冷…誰、誰抓我！'); hideOwnerAtShrine();
    }
    if (owner.run && ownerAt('shrine')) {
      sc.step = 3; sc.t = 0;
      cry(owner, '神明保佑、神明保佑…');
      resetTasks(v, go({ x: -5.2, z: -6.1 }, { speed: 1.6 }), wait(FOREVER, { face: POI.shrineFront }));
      refresh(null);
    }
  } else if (sc.step === 3) {
    const p = v.mesh.position;
    if (dist2(p.x, p.z, -5.2, -6.1) < 0.4 || sc.t > 14) {
      sc.step = 4; sc.t = 0; reveal(v); drawFlag(v);
      sparks.burst(-7.4, 1.2, -6.3, { n: 60, r: 1.6, up: 0.6, color: 0xff3a14, size: 0.2, dur: 1.2 });
      say(v, '……');
    }
  } else if (sc.step === 4 && sc.t > 1.8) {
    sc.step = 5;
    tell('拿黑旗的女人', ['閻王給我的令旗，天地都不能攔。', '現在有神明擋著，我先走。', '……等等。', '小鬼，別躲。讓我蹲下來看清楚。', '你……也怕打雷嗎？'], () => {
      banish(v, '……我還會再來。'); sc.t = 0; sc.step = 6;
    }, come(v));
  } else if (sc.step === 6 && sc.t > 3) {
    sc.step = 7; owner.run = false;
    state.book.door = sc.touched ? 'late' : 'safe';
    say(owner, doorLine());
    elder(['那面黑令旗，是冤死的人向閻王請來討命的。', '有令旗在，神明也不能插手。', '可這家主人沒做過壞事。', '還有，她怎麼會知道你怕打雷？', '……別這樣看我。', '天亮去儲藏室翻翻。舊東西會說話。', '這個你拿著，下次才打得過。'], () => {
      owner.awakeSpot = null; owner.wanderT = 1;
      addIncense(sc.touched ? 4 : 10); addMerit(sc.touched ? 4 : 7);
      // end() 會存檔，等章節與贈送能力一起更新後再存，避免重開重複領獎。
      finishChapter(1, sc_sub(sc.touched)); end();
    });
  }
}
const sc_sub = touched => (touched ? '主人自己逃到神明桌　功德 +4　香火 +4' : '你及時示警，救了主人　功德 +7　香火 +10');

// ====================================================================
// 第二章：舊東西
// ====================================================================
// 照片 → 日記 → 問灶神。三個地方都有箭頭，走一圈大約一分鐘
const STOVE = spotOf(-7.1, 16.2);   // 灶神的畫像，貼在瓦斯爐上方
hooks.stove = () => {
  if (S.ch !== 2 || S.step !== 3) return null;
  tell('灶神', ['你把照片翻過來。看見門檻了嗎？', '那年颱風夜，有個孩子來敲門。', '這家人沒開。隔天，誰都不肯提。', '你守的這個人，每晚都夢見那陣敲門聲。', '今晚等他睡著，走進他的夢裡看看。'], () => {
    done(); addMerit(5); finishChapter(2, '原來那晚，有個孩子來敲過門　功德 +7'); saveNow();
  }, STOVE);
  return true;
};
// 撿到舊東西的時候，門外的她會小聲說話
const whisper = line => { keep('門外的聲音', [line]); SFX.knock(2); toast(T`🚪 門外有人小聲說：「${line}」`, 5200); };

// ====================================================================
// 第三章：主人的夢。你變回那個孩子，在颱風夜裡敲門
// ====================================================================
const KNOCKS = [
  { x: 9, z: -10.1, look: [9, -9], name: '大門', q: '📜 好冷…去敲大門', lines: ['「誰啊？這種天氣…」', '「別開！」', '「颱風夜敲門的，不是人！」'] },
  { x: -6, z: -10.1, look: [-6, -9], name: '客廳的窗戶', q: '📜 窗戶裡有燈。沿著牆往右走，敲敲看', lines: ['「窗、窗外有張臉！」', '「窗簾拉起來，快點！」', '「不要看，不要跟它說話。」'] },
  { x: 14.4, z: -6.2, look: [13.2, -6.2], name: '側邊的窗戶', q: '📜 繞到另一邊，還有一扇窗', lines: ['「求求你，去別家好不好。」', '「我們家還有小孩…」', '「……對不起。」'] },
  { x: 9, z: -10.1, name: '大門', q: '📜 走不動了…回到大門口', tx: '坐下來', lines: null },
];
let knockSpot = null;
function dropSpot() {
  if (!knockSpot) return;
  world.remove(knockSpot.obj);
  const i = interactables.indexOf(knockSpot);
  if (i >= 0) interactables.splice(i, 1);
  knockSpot = null;
}
const halo = (() => {   // 要敲的地方，地上一圈淡淡的光
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,240,200,0.75)'); g.addColorStop(0.6, 'rgba(255,225,150,0.28)'); g.addColorStop(1, 'rgba(255,220,140,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
})();
const haloGeo = new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2);
// 三個實地互動點只在第四章備戰時存在。切換步驟、擱置、遇到危險時都收起來。
let porchSpot, doorstep;
function showDoorstep() {
  if (!doorstep) {
    doorstep = new THREE.Mesh(doorstepGift(S.parcel), liveDouble);
    doorstep.position.set(10.52, .008, -7.57);
    world.add(doorstep);
  }
  return doorstep.position;
}
const porchNodes = [], porchButton = $('porch-jump'), signalButton = $('porch-signal');
function knockCode() {
  SFX.knock(2); setTimeout(() => SFX.knock(1), 1280);
}
function freeForParcel() {
  return !state.heldName && !state.sitting && !state.tao.pending && !state.downT && !state.gameOver &&
    !state.powerBonus && !dialog.active && quiet();
}
function currentStop() {
  if (S.ch !== 4 || !freeForParcel()) return -1;
  return errand(S, hooks.skipTo());
}
function placeParcel(n) {
  if ((porchSpot?.n ?? -1) === n) return;
  if (porchSpot) {
    const i = interactables.indexOf(porchSpot);
    if (i >= 0) interactables.splice(i, 1);
    world.remove(porchSpot.obj); porchSpot = null;
  }
  if (n < 0) return;
  if (!porchNodes[n]) {
    const pt = [POI.kitchenWork, {x:-17.85,z:-3.85}, POI.entryIn][n];
    const pos = standSpot(pt.x, pt.z), obj = new THREE.Group();
    obj.position.set(pos.x, .04, pos.z);
    obj.add(new THREE.Mesh(haloGeo, halo));
    porchNodes[n] = { ...stops[n], kind:'spot', tx:'查看', n, obj, r:2.1, fn:openParcel };
  }
  porchSpot = porchNodes[n];
  interactables.push(porchSpot); world.add(porchSpot.obj);
}
function openParcel(entry) {
  if (state.paused || entry !== porchSpot || entry.n !== currentStop()) return;
  const n = entry.n;
  let index;
  openModal(porchPage(n, S.parcel, state.book, state.wardLeft), () => {
    if (index == null || entry !== porchSpot || n !== currentStop()) return;
    const effect = packChoice(S, hooks.skipTo(), n, index);
    if (!effect) return;
    if (effect.retry) {
      SFX.knock(1); saveNow();
      tell('門裡的小孩', ['咦？沒人回我。', '再看一次紙條……前兩下要靠在一起！']);
      return;
    }
    placeParcel(-1);
    if (effect.event) window.track?.milestone?.(effect.event);
    const refill = effect.refill && state.wardLeft < 3;
    if (refill) state.wardLeft++;
    if (effect.mana) gainMana(effect.mana);
    if (effect.incense) addIncense(effect.incense);
    if (effect.haunt) addHaunt(effect.haunt);
    refresh(); saveNow();
    if (n === 0) {
      SFX.pickup();
      toast(refill ? '🍚 飯盒備好了。灶神借你一次鎮煞！' : '🍚 飯盒備好了。還有那張紙條……');
    } else if (n === 1) {
      SFX.good(); toast('✉️ 兩下，停一下，再一下。暗號記在守家簿裡了。');
    } else {
      knockCode();
      const at = showDoorstep();
      tell('門外的聲音', ['叩、叩……叩。', returnKnock(S.parcel), '天黑以後，我會再來敲門。'], null, spotOf(at.x, at.z));
    }
  });
  $('modal').classList.add('story', 'book', 'porch');
  $('modal-body').scrollTop = 0;
  const pane = $('parcel'), close = pane.querySelector('[data-close]');
  for (const b of pane.querySelectorAll('[data-i]')) b.onclick = () => {
    if (!state.paused || !pane.isConnected || !$('modal').classList.contains('porch') || index != null) return;
    index = +b.dataset.i; close.click();
  };
}
// 略過按鈕永遠保留。讀完紙條或完成約定後，另外標明可以直接等到哪一刻。
function waitTarget(jump) {
  if (S.ch !== 4 || !jump || !freeForParcel()) return 0;
  return (jump === 480 && packed(S.parcel) === 2) || (jump === 1112 && S.parcel.ready) ? jump : 0;
}
function canWarn() {
  return S.ch === 4 && hooks.skipTo() && S.parcel.gift && !S.parcel.warned && freeForParcel() && rummaging();
}
signalButton.onclick = () => {
  const v = canWarn();
  if (!v || state.paused || signalButton.hidden) return;
  signalButton.hidden = true; S.parcel.warned = true;
  knockCode(); warnThief(v);
  keep('門裡的小孩', ['我一敲暗號，翻櫃子的人嚇得把東西全放下了！']);
  saveNow();
};
function porchTick(jump) {
  placeParcel(currentStop());
  signalButton.hidden = !canWarn();
  const to = waitTarget(jump);
  if (!to) { porchButton.hidden = true; return; }
  porchButton.hidden = false;
  porchButton.dataset.to = to;
  show(porchButton, to === 480 ? '⏭ 帶著暗號等天亮　08:00' : '⏭ 準備好了，等她敲門　18:32');
}
porchButton.onclick = () => {
  const to = waitTarget(hooks.skipTo());
  if (to && to === +porchButton.dataset.to && !state.paused) $('btn-skip').click();
};
function nextKnock() {
  dropSpot();
  const k = KNOCKS[sc.n], g = new THREE.Group();
  g.add(new THREE.Mesh(haloGeo, halo)); g.position.set(k.x, 0.04, k.z); world.add(g);
  knockSpot = { kind: 'spot', obj: g, name: k.name, r: 2, ic: k.tx ? '🧎' : '✊', tx: k.tx || '敲門', hint: k.tx ? '阿姊說，雨停了就來接你' : '也許這次會有人開', fn: useKnock };
  interactables.push(knockSpot);
  refresh(k.q);
}
function useKnock() {
  const k = KNOCKS[sc.n];
  if (sc.wait > 0) return;
  if (!k.lines) { lastSleep(); return; }
  SFX.knock(3); lightning(0.7); sc.wait = 1.9; sc.say = k.lines;
}
function enterDream() {
  begin('dream', { tick: dreamTick, n: 0, wait: 0, cold: 0, back: [player.x, player.z, player.yaw] });
  hooks.weaken();
  for (const v of [...state.visitors]) removeVisitor(v);
  fade(true); SFX.ascend();
  setTimeout(() => {
    state.lockIn = 'out'; state.chill = 0;
    [player.x, player.z, player.yaw] = [9, -15.5, Math.PI];
    setDayNight(true, true); setBedtime(false, true); stormOn(true);   // 夢裡一定是夜晚，屋裡亮著燈
    sc.step = 1; chapterCardSoft();
    tell('主人的夢', ['雨好大。', '你的手，好小。', '你的鞋子濕透了。', '前面那間房子，有燈。'], () => nextKnock());
    fade(false);
  }, 900);
}
const chapterCardSoft = () => card('很久以前', '颱風夜');
function dreamTick(dt) {
  if (sc.step !== 1) return;
  sc.cold += dt; state.chill = Math.min(1, sc.cold / 60);
  const left = Math.max(0, Math.round((1 - state.chill) * 100));
  sc.bar = [T`🥶 越來越冷了…體溫 ${left}%`, left < 35 ? 'danger' : ''];
  if (sc.wait > 0 && (sc.wait -= dt) <= 0) tell('屋裡的聲音', sc.say, () => { sc.n++; nextKnock(); }, spotOf(...KNOCKS[sc.n].look));
  if (state.chill >= 1 && !dialog.active && !(sc.wait > 0)) lastSleep();   // 走不動了，一樣會走到這裡
}
// 主人的夢，幻燈片版（slides.js）。圖載不到才用上面玩的那一版
function slideDream() {
  begin('dream', { tick() {} });
  keep('主人的夢', dreamText());
  hooks.weaken(); fade(true); SFX.ascend();
  setTimeout(() => { playDream(wake); fade(false); }, 900);
}
function wake() {
  say(owner, '對不起…對不起…');
  S.step = 2; end(); refresh();
  tell('主人的夢', ['你回到了主人的床邊。', '他睡著，一直在流眼淚。', '「對不起…我們應該開門的…」', '大門口，好像多了什麼東西。'], null, owner);
}
function lastSleep() {
  sc.step = 2; sc.bar = null; dropSpot(); refresh(null);
  tell('你', ['腳沒有力氣了。', '坐一下就好。', '阿姊說，雨停了就來接我。', '先把鞋子脫下來，排好。', '等一下人家開門，才不會弄髒地板。', '……好睏。'], () => {
    fade(true);
    setTimeout(() => {
      state.lockIn = null; state.chill = 0; [player.x, player.z, player.yaw] = sc.back;
      stormOff(); setStorm(false, true); setDayNight(state.isNight, true);
      if (state.bedtime) { setBedtime(true, true); setTV(false); }
      fade(false); wake();
    }, 1100);
  });
}
hooks.dream = () => {
  if (S.ch !== 3 || S.step !== 1) return false;
  if (!owner.lying) { toast('🌙 等他睡著，才能走進他的夢裡'); return true; }
  if (!quiet()) { toast('🌙 屋裡還有事，先處理完'); return true; }
  if (dreamReady()) slideDream(); else enterDream();
  return true;
};

// ====================================================================
// 第四章、第五章的對決：阿蘭
// ====================================================================
// 打她：她會追你。不理她，她就往主人走，一直耗香火
function duel(v, hp) {
  v.maxHp = v.hp = hp; v.lost = 0; v.look = 0; v.rest = 0; v.gnaw = 0;
  drawFlag(v); reveal(v);
  const toOwner = () => resetTasks(v, follow(() => ownerPos(), { dist: 2.6, speed: 1.5 }));
  toOwner();
  const rage = () => { if (v.aggro <= 0) { v.aggro = 999; v.lost = 0; v.atkCd = 0.9; v.chase = chase; SFX.clang(); } };
  v.each = (x, dt, dP) => {
    x.rest = Math.max(0, x.rest - dt);
    if (x.aggro > 0) return;
    if (x.rest <= 0 && dP < 3.4 && !state.hiding && state.weakTimer <= 0 && losClear(x.mesh.position.x, x.mesh.position.z, player.x, player.z)) { rage(); return; }
    if (!nearOwner(x, 4) || (x.gnaw += dt) <= 8) return;
    x.gnaw = 0; addHaunt(1);
    if (ownerGuardsEmber()) {
      if (sc.covered) return;
      sc.covered = true;
      const line = state.book.blocks || state.book.door === 'safe'
        ? '你替我守過夜。這次換我護著這炷香。' : '還剩一點火。我來顧，你去找她。';
      keep('主人', [line]); say(owner, line);
      toast('🕯️ 主人護住最後一點香火，寒氣仍會增加鬧鬼。');
      return;
    }
    addIncense(-1); say(owner, ['好冷…', '不要過來…']); toast('🥶 她在主人身邊，寒氣一直滲進來（香火-1）');
  };
  v.onHit = (x, dmg) => {
    x.hp -= dmg;
    if (x.hp <= 0) { x.beaten = true; x.hp = 1; x.aggro = 0; x.stun = 9; return; }
    rage();
  };
  v.onTalk = v.onBow = x => say(x, ['讓開…我不想傷你。', '你不懂。']);
  v.onWin = x => { x.rest = 9; toOwner(); toast('🏴 她沒有再出手，轉身往主人走去'); };
}
// 她下不了手：第一次被打倒，她停手轉身，你緩一口氣再上；第二次這場就結束。不扣功德，也不用爬回矮桌
hooks.fallen = () => {
  if (!sc || !(sc.left > 0) || sc.name === 'round') return false;
  sc.falls = (sc.falls || 0) + 1;
  gainMana(Math.max(0, 45 - state.mana));
  if (sc.v) say(sc.v, sc.falls > 1 ? '……我打不下去。' : '……快走開，不要逼我。');
  return true;
};
function duelBar(v, left, name) {
  const hp = Math.max(1, Math.round(v.hp / v.maxHp * 100));
  if (sc.name === 'round') return [T`🏴 ${name}　剩 ${hp}%　再撐 ${Math.ceil(left)} 秒`, 'danger'];
  const hint = state.hiding ? '躲好，留意香火' : state.mana < 3 ? '神力不足，退開' :
    dist2(v.mesh.position.x, v.mesh.position.z, player.x, player.z) < 2.4 ? '靠近揮拳' : '閃躲或靠近揮拳';
  return [T`🏴 ${name} ${hp}%・${hint}・再守 ${Math.ceil(left)} 秒`, 'danger duel'];
}

function ch4() {
  begin('ch4', { tick: ch4Tick, left: 60 });
  window.track?.milestone?.('storm');
  clearHouse(); refresh(STEPS[4][0]); chapterCard(4);
  stormOn(); setPower(false);
  hideOwnerAtShrine();
}
function ch4Tick(dt) {
  const v = sc.v;
  if (sc.step === 0 && sc.t > 3.6) { sc.step = 1; SFX.knock(4); lightning(1); cry(owner, '又、又有人敲門…'); }
  else if (sc.step === 1 && sc.t > 6) {
    sc.step = 2; sc.v = sister(9, -14.5); duel(sc.v, 420);   // 體力不跟著位階變：先練功升階的人才打得掉令旗
    banner('她來了', 'bad', '靠近揮拳打落令旗，或閃躲撐過 60 秒');
    refresh('📜 守住主人：打掉她的令旗，或撐到風停');
  } else if (sc.step === 2) {
    sc.left -= dt; sc.bar = duelBar(v, sc.left, '令旗');
    if (v.beaten || sc.falls > 1 || sc.left <= 0) {
      sc.won = !!v.beaten; sc.bar = null; sc.step = 3; sc.t = 0;
      lightning(1); state.shakeTime = 0.6;
      v.aggro = 0; v.stun = 0; v.each = null; v.chase = null; v.flagMesh.visible = false;
      const p = v.mesh.position, x = Math.max(-9.6, Math.min(12, p.x)), z = Math.max(-8, Math.min(4, p.z));
      resetTasks(v, wait(FOREVER, { pose: 'cower' }));
      const at = standSpot(x + 0.9, z + 0.4);
      sc.at = insideHouse(p.x, p.z) && insideHouse(at.x, at.z) && canStand(at.x, at.z) &&
        losClear(at.x, at.z, POI.livingPeek.x, POI.livingPeek.z) ? [at.x, at.z] : MEMORIES[3].at;
      v.onHit = v.onTalk = v.onBow = y => say(y, '……');
      toast(sc.won ? '🏴 令旗被你打掉了！' : '⚡ 一道閃電打在令旗上，旗子掉了！');
    }
  } else if (sc.step === 3 && sc.t > 1.4) {
    sc.step = 4; placeMemento(3, sc.at); refresh('📜 令旗背面繡著名字。撿起來看看');
  }
}
function flagRead() {
  const v = sc?.v, won = sc?.won;
  if (v && stillHere(v)) come(v);
  tell('阿蘭', ['別碰那面旗！那是我弟弟的——', '……你手上，怎麼有那塊青斑。', '阿福？', '你是阿福？', ...stormReply(S.parcel), '阿姊去借傘，橋被水沖斷了。', '等我繞回來，你已經不在了。', '我找了你一百年。'], () => {
    tell('阿蘭', ['是他們不開門。', '你怎麼可以，在這裡替他們看家？'], () => {
      tell('阿福', [answerSister(state.book)], () => tell('阿蘭',
        ['……', '天亮以前，我會再敲一次門。', '這一次，開不開，你來決定。'], finish, v));
    }, v);
  }, v);
  function finish() {
    if (v && stillHere(v)) { SFX.ascend(); v.ascend = 1.6; }
    setPower(true); owner.awakeSpot = null; owner.wanderT = 1;
    S.flagResult = won ? 'hit' : sc.falls > 1 ? 'mercy' : 'time';
    addMerit(won ? 20 : 7);
    finishChapter(4, won ? '打掉了令旗　功德 +20' : sc.falls > 1 ? '她收手了，你認出了阿姊　功德 +7' : '撐過了颱風夜　功德 +7');
    end();
  }
}

// ====================================================================
// 第五章：開不開門
// ====================================================================
let godT = 0, god = null, prep = 0;   // prep：她出現之前，留給你準備的秒數
const CONFESS = ['我騙了你。', '那年你在門外斷了氣，是我把你留下來的。', '我想，給你一個家顧，你就不會怨了。', '所以我沒告訴你，你顧的是誰的家。', '這家主人的阿祖，就是那個不敢開門的人。', '她等一下就會來。', '開不開門，你說了算。誰都不會怪你。'];
function confess(v) {
  // 他走向出口時仍可能被按到。只接受這次等你問話的土地公。
  if (S.ch !== 5 || S.step !== 1 || (v && v !== god)) return;
  elder(CONFESS, (g, come) => {
    S.step = 2; prep = 14; done(); refresh(); saveNow();
    if (!come) resetTasks(g, wait(2, { bark: '對不起啊，孩子。' }), leave());
    god = null;
  }, { who: v, bye: '對不起啊，孩子。' });
}
function ch5Night() {
  begin('ch5', { tick: ch5Tick });
  S.replaying = false;
  clearHouse(); chapterCard(5);
  owner.run = false; owner.goal = null; ownerGoTo('sofa', FOREVER);
}
const doorSpot = { kind: 'spot', obj: new THREE.Group(), name: '大門', r: 2.6, ic: '🚪', tx: '做決定', hint: '門外是你姊姊', fn: () => askDoor() };
doorSpot.obj.position.set(9, 0.04, -7.7); doorSpot.obj.add(new THREE.Mesh(haloGeo, halo));
function setDoorSpot(on) {
  const i = interactables.indexOf(doorSpot);
  if (on && i < 0) { interactables.push(doorSpot); world.add(doorSpot.obj); }
  if (!on && i >= 0) { interactables.splice(i, 1); world.remove(doorSpot.obj); }
}
function askDoor() {
  if (sc?.name !== 'ch5' || sc.step !== 1 || state.paused || state.gameOver) return;
  const option = (id, ic, label, sub, fn) => ({ ic, label, sub, fn, tag: S.ends?.includes(id) ? '已看過' : '' });
  choose('阿福，這次由你決定', '門外是阿姊。屋裡是那家人的後代。看完結局可以回來重選。', [
    option('open', '🚪', '請阿姊進來坐', '留下來，姊弟一起守家。', endOpen),
    option('justice', '⚖️', '讓主人聽阿姊說完', '主人搬走，阿姊也會離開。', endJustice),
    option('hold', '👊', '站到主人前面', '再守 60 秒。阿姊以後還會來。', endHold),
  ], 'story');
  $('modal').classList.add('threshold');
  window.track?.milestone?.('door');
}
function ch5Tick(dt) {
  const v = sc.v;
  if (sc.step === 0 && sc.t > 3.6) {
    sc.step = 1; SFX.knock(3); cry(owner, '…有人敲門？');
    sc.v = sister(9, -10.5); resetTasks(sc.v, wait(FOREVER, { face: { x: 9, z: -8 }, barks: ['阿福，開門。', '是阿姊。'] }));
    sc.v.onHit = sc.v.onTalk = sc.v.onBow = x => say(x, '阿福，你決定好了嗎？');
    setDoorSpot(true); refresh('📜 她在大門外。走到門口，做決定');
  } else if (sc.step === 1) {
    if ((sc.knock = (sc.knock || 0) + dt) > 14) { sc.knock = 0; SFX.knock(2); }
  } else if (sc.step === 10) {   // 開門：姊姊走進來，主人倒了一杯熱茶
    if (sc.t < 9) doorWalkers.push({ x: 9, z: -9 });   // 大門自己打開
    if (sc.t > 7.5 && !sc.tea) { sc.tea = true; cry(owner, '外面好像有個女孩子…雨這麼大，進來坐吧。'); }
    if (sc.t > 12) { sc.step = 11; endOpenTalk(); }
  } else if (sc.step === 20) {
    if (sc.t < 6) doorWalkers.push({ x: 9, z: -9 });
    if (sc.t > 8 && (seen(owner) || sc.t > 16)) { sc.step = 21; endJusticeTalk(); }   // 主人走到看得見的地方再說
  } else if (sc.step === 30) {
    sc.left -= dt; sc.bar = duelBar(v, sc.left, '阿蘭');
    if (v.beaten || sc.falls > 1 || sc.left <= 0) { sc.won = !!v.beaten; sc.bar = null; sc.step = 31; v.aggro = 0; v.stun = 0; v.each = null; v.chase = null; resetTasks(v, wait(FOREVER)); endHoldTalk(); }
  }
}
// 音樂：阿蘭來的時候用颱風那首；夢裡、門開了、讓她說完話，還有結局後的一分鐘，用溫柔的那首
let glow = 0;
hooks.storyMood = () => {
  if (state.lockIn || S.scene === 'dream' || performance.now() < glow) return 'dream';
  if (S.scene === 'ch5' && sc && [10, 11, 20, 21, 31].includes(sc.step)) return 'dream';
  return S.scene ? 'storm' : '';
};
function closeEnding(id, first) {
  S.ending = id; seeEnding(id);
  S.ch = 6; S.step = 0; S.day = state.dayCount; S.back = state.dayCount;
  owner.awakeSpot = null; owner.wanderT = 1;
  // 同一次存檔包含新屋主、已領獎勵與待看的尾聲。
  if (id === 'justice') {
    state.lore.moved = (state.lore.moved || 0) + 1;
    newOwner(nextProfile());
  }
  if (first) bonusPower(9);
  S.coda = 'talk';
  S.after = 6.5;   // 字卡看完，再說最後幾句話
  end(); refresh(null);
  window.track?.milestone?.('ending');
  card('結局', ENDINGS[id].name);
  glow = performance.now() + 67e3;
}
const isNew = id => !(S.ends ||= []).includes(id) && !!S.ends.push(id);
function endOpen() {
  setDoorSpot(false); sc.step = 10; sc.t = 0; done();
  SFX.door(); cry(sc.v, '……門，開了。');
  resetTasks(sc.v, wait(2.4), go({ x: 7.4, z: -5.6 }, { speed: 1 }), wait(FOREVER, { face: { x: 0, z: -4 } }));
  resetTasksOwner();
}
function resetTasksOwner() { owner.awakeSpot = 'door'; owner.wanderT = FOREVER; owner.goal = null; }
function endOpenTalk() {
  tell('阿蘭', ['他說…進來坐。', '一百年前，只要這一句就好了。', '阿福，門開了。', '你看，門開了。', '……令旗，我用不到了。', '阿姊可以留下來嗎？我幫你看門。'], () => {
    const v = sc.v, first = isNew('open');
    if (first) { addHaunt(-30); addIncense(20); addMerit(30); }
    removeVisitor(v); closeEnding('open', first); moveIn();
  }, come(sc.v));
}
function endJustice() {
  setDoorSpot(false); sc.step = 20; sc.t = 0; done();
  say(sc.v, '好。'); SFX.door(); flickerRoom(null, 1.6);
  resetTasks(sc.v, go({ x: 5.2, z: -4.9 }, { speed: 1.7 }), act(x => drawFlag(x)), wait(FOREVER, { face: POI.sofaSeat }));
}
function endJusticeTalk() {
  tell('阿蘭', ['一百年前的颱風夜，有個孩子來敲門。', '你們說，他不是人。', '他叫阿福。他只是冷。'], () => {
    tell('主人', ['……阿祖臨走前，一直在說這件事。', '他說他每天晚上，都聽得到敲門聲。', '阿福，對不起。', '這間房子，我們沒有臉再住下去了。'], () => {
      tell('阿蘭', ['我不要他們的命。', '我只要他們，一輩子記得那扇門。', '阿福，阿姊累了，要先走了。', '這個給你。以後，換你照顧自己。'], () => {
        const v = sc.v, first = isNew('justice');
        if (first) { addMerit(10); bonusPower(9); }
        SFX.ascend(); v.ascend = 1.6;
        closeEnding('justice', first);
      }, sc.v);
    }, owner);
  }, sc.v);
}
function endHold() {
  setDoorSpot(false); done();
  sc.step = 30; sc.left = 60; sc.t = 0;
  tell('阿蘭', ['……你選了他們。', '好。那就別怪阿姊。'], () => {
    hideOwnerAtShrine(); duel(sc.v, 480);
    flickerRoom(null, 1.4); SFX.fury();
    refresh('📜 擋住她：打到她收手，或撐到最後');
  }, spotOf(sc.v.mesh.position.x, sc.v.mesh.position.z));   // 她還在門外，看向大門
}
function endHoldTalk() {
  const v = sc.v, won = sc.won, fought = v.hurtAt != null || sc.falls > 0 || state.hitsTaken > 0;   // 沒打到她、也沒挨打，就不說「再打下去」
  tell('阿蘭', won ? ['……你長大了。', '以前打雷，你都躲在我背後。', '今天，我就先回去。', '可是我不會放棄。過幾天，我再來。'] : [...(fought ? ['……夠了。', '再打下去，你會散掉的。'] : ['……你連手都不肯抬。', '還是跟小時候一樣倔。']), '我找了你一百年，不是要看你消失。', '過幾天，我再來。'], () => {
    const first = isNew('hold');
    if (first) { addMerit(won ? 30 : 15); addIncense(10); }
    SFX.ascend(); v.ascend = 1.6;
    closeEnding('hold', first);
  }, come(v));
}

// ---------- 結局之後 ----------
const LAST = {
  open: ['阿蘭', ['你從小就愛顧東顧西。', '現在有阿姊一起了。', '謝謝你，讓我們重逢。']],
  justice: ['土地公', ['她走得很安心。', '這間房子，會有新的人住進來。', '他們的故事，就交給你了。']],
  hold: ['土地公', ['你擋得住她一次，擋不住一輩子。', '不過，她每次來，都會先看看你好不好。', '這大概，就是姊姊吧。']],
};
function epilogue() {
  if (S.coda === 'page') { endingPage(); return; }
  const [who, lines] = LAST[S.ending], speech = (l, fn) => (S.ending === 'open' ? tell(who, l, () => { fn(); helper?.home?.(); }, helper && !helper.gone ? come(helper) : null) : elder(l, fn));
  speech(lines, () => { S.coda = 'page'; saveNow(); endingPage(); });
}
function endingPage() {
  let next;
  openModal(lastPage(S, state.book, ENDINGS), () => {
    S.coda = null;
    if (next === 'again') { again(); return; }
    const show = next === 'offer' || !S.offered;
    if (show) S.offered = true;
    saveNow();
    if (show) openOffer(ENDINGS[S.ending].name);
  });
  $('modal').classList.add('story', 'book', 'last');
  $('modal-body').scrollTop = 0;
  const close = $('ending-card').querySelector('[data-close]');
  $('ending-again').onclick = () => { next = 'again'; close.click(); };
  $('ending-offer').onclick = () => { next = 'offer'; close.click(); };
}
// 主線演完的隔天晚上：七爺八爺來看你一趟
let judges = null;
function reapersCome() {
  const a = spawnVisitor('reaper', { target: null }), b = spawnVisitor('reaper', { mate: a });
  judges = { a, b };
  refresh('📜 七爺八爺會經過客廳，向他們行禮');
  resetTasks(a, go({ x: 4.6, z: -5.6 }), wait(FOREVER, { face: { x: 9, z: -5.6 }, barks: ['公務在身。', '雨要來了。'] }));
  const bow = () => {
    a.onBow = b.onBow = a.onTalk = b.onTalk = null; judges.told = true;
    reveal(a); reveal(b);
    tell('七爺八爺', ['難得，還有家神記得行禮。', '我們兄弟，也是死在大雨裡的。', '說好在橋下等。我回去拿傘，他就真的一直等。', '水來了，他也不走。', '等人的那一個，最苦。', '很久以前，也有個孩子在這扇門外等。', '你那晚怎麼選，都沒有人會怪你。'], () => {
      addMerit(5); toast('⛓️ 七爺八爺記得你的禮數（功德+5）');
      resetTasks(a, wait(1.5), leave()); resetTasks(b, follow(() => (a.gone ? null : a.mesh.position), { dist: 1.3 }), leave());
      judges = null; S.judged = true; done(); saveNow();
    }, a);
  };
  for (const v of [a, b]) { v.onBow = bow; v.onTalk = x => say(x, '有事，先行禮。'); v.onHit = x => { say(x, '放肆！'); hitPlayer(20); }; }
}
// 結局「門開了」：阿蘭住下來，站在玄關幫忙看門，也會幫你打鬼
let helper = null;
function moveIn() {
  if (helper && !helper.gone) return;
  const v = helper = sister(7.4, -5.6);
  v.resident = true; v.side = 'kin'; v.entered = true; v.atk = 0;
  v.idleBarks = ['有我看門，你去休息。', '阿福，吃飽了沒？', '外面雨停了呢。', '這個家，比我想的溫暖。'];
  reveal(v);
  const home = () => resetTasks(v, go({ x: 7.4, z: -5.6 }), wait(FOREVER, { face: { x: 9, z: -8 } }));
  v.home = home; home();
  v.onHit = x => say(x, ['會痛耶！', '小時候你就愛鬧我。']);
  v.onBow = x => say(x, '自己人，行什麼禮。');
  v.onTalk = x => {
    if (S.gift === state.dayCount) { say(x, ['今天的已經給你囉。', '去忙吧，門口有我。']); return; }
    S.gift = state.dayCount; gainMana(25); SFX.good();
    say(x, ['來，阿姊幫你留了一碗飯。', '手又這麼冰。過來，烤一下火。']);
    toast('🍚 阿蘭幫你留了一份飯（神力+25，一天一次）');
  };
  v.each = (x, dt) => {   // 有惡鬼在追你，她就過去幫忙
    const p = x.mesh.position, foe = state.visitors.find(o => o.aggro > 0 && o !== x && stillHere(o) && insideHouse(o.mesh.position.x, o.mesh.position.z));
    if (foe && !x.helping) { x.helping = true; say(x, '誰敢欺負我弟弟！'); resetTasks(x, follow(() => (stillHere(foe) && foe.aggro > 0 ? foe.mesh.position : null), { dist: 1.2, speed: 3.6 }), act(y => { y.helping = false; home(); })); }
    x.atk -= dt;
    if (foe && x.atk <= 0 && dist2(p.x, p.z, foe.mesh.position.x, foe.mesh.position.z) < 2.2) { x.atk = 1.4; x.flagSwing = 1; SFX.punch(); noGaze(() => damageSpirit(foe, 22, 'blast')); }
  };
}
// 結局「硬擋到底」：每隔四天，她晚上再來一次
function comeBack() {
  S.back = state.dayCount; S.rounds = (S.rounds || 0) + 1;
  begin('round', { tick: roundTick, left: 100 });
  clearHouse(); SFX.knock(3);
  hideOwnerAtShrine();
  banner('🏴 阿蘭來了', 'bad', '打到她收手，或撐過 100 秒');
}
function roundTick(dt) {
  if (sc.step === 0 && sc.t > 3) { sc.step = 1; sc.v = sister(9, -14); duel(sc.v, 520 + S.rounds * 60); }
  if (sc.step !== 1) return;
  const v = sc.v;
  sc.left -= dt; sc.bar = duelBar(v, sc.left, '阿蘭');
  if (!v.beaten && sc.left > 0) return;
  const won = !!v.beaten;
  sc.step = 2; sc.bar = null; v.each = null; v.aggro = 0; v.stun = 0; v.chase = null;
  if (won) { addMerit(17); addIncense(8); banner('擋下來了！', 'good', '功德 +17　香火 +8'); say(v, '……下次，我不會手軟。'); }
  else { addMerit(5); banner('她收手了', 'neutral', '功德 +5'); say(v, '有沒有好好吃飯啊你。'); }
  SFX.ascend(); v.ascend = 1.6;
  owner.awakeSpot = null; owner.wanderT = 1;
  end();
}

// ====================================================================
// 每幀：看時間到了沒、該演哪一段
// ====================================================================
let teach = 0;
const setStep = n => { S.step = n; refresh(); saveNow(); };
let gale = false;
// 這一夜主人在做什麼：第一章醒著等人敲門；第三章七點半就去睡，睡到天亮；颱風來了又嚇醒，一直到最後。其他晚上照他平常的作息
const lateBed = () => state.minutes >= 1170 || state.minutes < 330;
const ownerMode = () => (S.hold || !evening() ? null : knocks() || S.ch === 5 || (S.ch === 4 && S.step) ? 'up'
  : (S.ch === 3 && (S.step || lateBed())) || (S.ch === 4 && S.night < 2) ? 'bed' : null);
const ownerReady = () => ownerSees() && owner.goal !== 'bath' && quiet();
export function storyTick(dt) {
  S.owner = ownerMode();
  // 讀完草鞋到天亮也能主動快轉。清晨結算和夜裡的消耗依舊照算。
  const jump = (S.ch === 4 || (S.ch === 5 && S.replaying)) && hooks.skipTo();
  if (doorstep && S.ch !== 4) {
    world.remove(doorstep); doorstep.geometry.dispose(); doorstep = null;
  }
  if (S.ch === 4 || porchSpot || !porchButton.hidden || !signalButton.hidden) porchTick(jump);
  document.body.classList.toggle('training', !!jump);
  const skip = $('btn-skip');
  const tip = jump === 480 ? '快轉到早上，問土地公' : jump === 1112 ? '快轉到天黑' : '快轉 2 小時';
  if (skip.tip !== tip) { skip.tip = tip; skip.title = tr(tip); }
  if (sc) { sc.t += dt; sc.tick(dt); return; }
  if (S.after > 0 && (S.after -= dt) <= 0) { S.after = 0; epilogue(); return; }
  if (S.hold && S.ch < 6) { gap = 2; refresh(); return; }   // 玩家把主線停下來了
  const m = state.minutes, dark = evening();
  patience = busy() ? patience + dt : 0;
  gap = Math.max(0, gap - dt); prep = Math.max(0, prep - dt);
  // 風雨從第四章一路下到故事結束
  const blow = dark && ((S.ch === 4 && S.step === 1) || S.ch === 5);
  if (blow !== gale) { gale = blow; if (blow) { stormOn(); toast('🌀 風雨來了，門窗都在抖'); } else if (state.storm && !state.typhoon) stormOff(); }
  const next = !gap && !state.powerBonus && quiet();   // 上一章送的能力選好了，屋裡也沒別的事
  if (S.ch === 1) {
    if (!knocks()) { refresh(); return; }
    if (!dark && m >= 1050 && !S.warned && quiet()) { S.warned = true; elder(['今晚的風不太對。', '天黑以後，顧好大門。']); }
    if (dark && (m >= 1140 || m < 330) && ownerReady()) ch1();
  } else if (S.ch === 2) {
    if (S.step === 0 && next && !dark && m >= 480) { chapterCard(2); setStep(1); window.track?.milestone?.('clue'); }
    if (S.step === 1 && !S.taught && (teach += dt) > 3.8 && quiet()) {   // 章名看完，教他怎麼找
      S.taught = true; refresh();
      elder(['舊東西會發光，屋裡有兩樣。', '跟著地上的金色箭頭走。', '走到光柱那裡，按右下角發亮的按鈕。']);
    }
    if (S.step === 1) placeMemento(0);
    if (S.step === 2) placeMemento(1);
  } else if (S.ch === 3) {
    if (S.step === 0 && (m >= 1200 || m < 330) && next && (owner.lying || m >= 1230 || m < 330)) { chapterCard(3); setStep(1); preloadDream(); say(owner, '不要敲了…不要再敲了…'); }
    if (S.step === 2) placeMemento(2);
  } else if (S.ch === 4) {
    if (S.step === 0 && S.night < 2) { if (!dark) S.night = 2; refresh(); return; }
    if (training() && !S.brief && m >= 480 && quiet()) {
      S.brief = true;
      elder(['你問她認不認得那雙鞋？', '她連你怎麼擺鞋子都記得。', '今晚她會跟著颱風來。留意黑令旗背面的字。', '多幫訪客、打惡靈，升階後拳頭更重。', '準備好了，按上面的 ⏭️ 直接到天黑。']);
    }
    if (S.step === 0 && dark && next) {
      elder(['聽到了嗎？今晚的風，跟那年一樣。', '趁她靠近時揮拳，打落令旗。', '打不過就閃開，守滿六十秒也行。', '這點神力，你先拿去用。'], () => {
        gainMana(50); prep = 18; setStep(1);
        banner('🌀 颱風警報', 'bad', '颱風登陸，會停電。她隨時會來');
      });
    }
    if (S.step === 1 && dark && !prep && ownerReady()) ch4();
  } else if (S.ch === 5) {
    if (S.step === 0 && dark && next) { prep = 30; setStep(1); }
    if (S.step === 1 && dark) {
      if (!god && (godT -= dt) <= 0 && quiet() && roomFor()) {
        godT = 30; god = spawnVisitor('deity', { story: true }); state.codex.deity = true;
        god.entered = god.revealed = true; god.mesh.position.set(-5.4, 0, -4.6);   // 他本來就在屋裡，不用從門口慢慢走進來
        resetTasks(god, go(POI.shrineSide, { speed: 2.2 }), wait(FOREVER, { face: { x: -4, z: -4 }, barks: ['孩子，過來。', '有件事，我瞞了你很久。'] }));
        god.onTalk = god.onBow = confess; god.onHit = x => { say(x, '打吧，是我不對。'); };
      }
      if (god && (god.gone || !stillHere(god))) god = null;
      if (!prep && !god?.lineQ && quiet()) confess(god);   // 你沒去找他，他自己開口
    }
    if (S.step === 2 && dark && !prep && !state.powerBonus && ownerReady()) ch5Night();
  } else if (S.ch === 6) {
    if (S.ending === 'open' && (!helper || helper.gone) && !state.movingOut && quiet()) moveIn();
    if (S.ending === 'hold' && state.dayCount - S.back >= 4 && (m >= 1170 || m < 300) && ownerReady()) comeBack();
    if (!sc && !S.judged && !judges && state.dayCount > S.day && m >= 1140 && quiet() && roomFor(2)) reapersCome();
    if (judges && !judges.told && (judges.a.gone || !stillHere(judges.a))) { if (!judges.b.gone) banish(judges.b); judges = null; dropQuest(MAIN); }
  }
  if (sc || judges) return;
  refresh();
}
hooks.memento = (i, lines = MEMORIES[i].lines) => {
  keep(MEMORIES[i].name, lines);
  addMerit(2);
  if (i === 0) { setStep(2); whisper('我弟弟最怕打雷。'); }
  else if (i === 1) { setStep(3); whisper('他的鞋子，都會自己排好。'); }
  else if (i === 2) { done(); addMerit(60); finishChapter(3, '你想起自己是誰了　功德 +62'); window.track?.milestone?.('shoes'); saveNow(); }
  else flagRead();
};
hooks.startle = () => {
  if (S.scene !== 'ch1' || sc.step !== 2 || owner.run) return !!S.scene && S.scene !== 'dream';   // 演戲的時候嚇到主人都不算鬧鬼
  say(owner, '有、有鬼！神明救我！');
  toast('🏃 主人嚇到了，往神明桌跑過去！');
  hideOwnerAtShrine();
  return true;
};
hooks.bar = (old => () => {
  if (sc?.name === 'ch4' && sc.step === 4 && state.hiding) return ['🏴 令旗掉了，按「出來」去看旗子'];
  return sc?.bar || (rescuing() ? [rescueHint(), 'danger'] : old());
})(hooks.bar);
// 剛開始：第一章。讀取進度時也從這裡接著走
export function startStory() {
  S.parcel = readParcel(S.parcel);
  if (S.ch === 4 && S.parcel.ready) showDoorstep();
  if (!S.ch) { S.ch = 1; S.step = 0; S.day = state.dayCount; }
  S.ends = endingIds(S.ends);
  if (S.ch === 6 && endingIds([S.ending]).length) {
    if (!S.ends.includes(S.ending)) S.ends.push(S.ending);
    if (S.coda === 'talk' || S.coda === 'page') S.after = 0.8;
    else S.coda = null;
  } else { S.coda = null; S.after = 0; }
  if (S.ch === 4 && S.step === 1) prep = 18;
  if (!S.v && S.ch === 2 && S.step > 2) S.step = 2;   // 舊存檔：第二章原本要等七爺八爺，改成接著去拿日記
  if (!S.v && S.ch > 2) S.judged = true;   // 以前在第二章就見過七爺八爺了
  if ((S.v || 0) < 3) { S.night = S.ch > 3 ? 2 : 1; S.brief = S.ch > 3; }   // 主線改成兩個晚上之前的存檔
  S.v = 3; gap = 4; teach = 0;
  shown = null; refresh();
}
export function storyDawn() { if (judges && !judges.told) { banish(judges.a); banish(judges.b); judges = null; dropQuest(MAIN); } }

// ---------- 手札 ----------
// 手札的「主線」分頁：現在要做什麼、每一章說過的話、找到的線索、看過的結局
const canHold = () => S.ch > 0 && S.ch < 5 && !sc && !(S.ch === 4 && S.step);   // 颱風夜開始就一路演到結局，不能停
const talk = e => `<p><b>${tr(e.w)}</b>${e.l.map(x => tr(x)).join('<br>')}</p>`;
hooks.storyPage = () => {
  const log = S.log || [], seen = endingIds([...seenEndings(), ...S.ends]), now = S.ch === 6 && !sc && !S.coda && !S.after;
  let html = `<div class="m-now">${S.hold && S.ch < 6 ? tr('⏸️ 主線停下來了。想繼續時，按下面的按鈕') : now ? tr('🏮 主線演完了') : tr(objective() || '📜 主線正在進行')}</div>`;
  html += `<div class="m-sec">${tr('線索')}</div><ul class="m-list">${MEMORIES.map((m, i) => `<li>${state.lore.memories.includes(i) ? T`<b>${m.name}</b>　${m.gist}` : tr('？？？（跟著主線找到）')}</li>`).join('')}</ul>`;
  html += `<div class="m-sec">${tr('發生過的事（點開可以重看對話）')}</div>`;
  CHAPTERS.forEach((c, i) => {
    const n = i + 1, over = S.ch > n, said = log.filter(e => e.c === n);
    if (!over && S.ch !== n) { html += `<div class="st off">${T`第${NUM[i]}章　？？？`}</div>`; return; }
    if (!over && !said.length && !S.step) { html += `<div class="st off">${T`第${NUM[i]}章　還沒開始`}</div>`; return; }
    html += `<details class="st"${over ? '' : ' open'}><summary>${T`第${NUM[i]}章　${c.name}`}</summary>${over ? `<p class="gist">${tr(c.gist)}</p>` : ''}${said.map(talk).join('')}</details>`;
  });
  const after = log.filter(e => e.c === 6);
  if (after.length) html += `<details class="st"><summary>${tr('後來')}</summary>${after.map(talk).join('')}</details>`;
  if (S.ending || seen.length) html += `<div class="m-sec">${tr('結局')}</div><ul class="m-list">${Object.keys(ENDINGS).map(id => `<li>${seen.includes(id) ? T`<b>結局・${ENDINGS[id].name}</b>：${ENDINGS[id].gist}` : tr('結局・？？？')}</li>`).join('')}</ul>`;
  const btn = now ? { text: '回到開門那一夜，選別的路', fn: again }
    : S.hold ? { text: '▶️ 繼續主線', stay: true, fn() { S.hold = false; gap = 4; refresh(); saveNow(); } }
      : canHold() ? { text: '⏸️ 先停下主線，慢慢玩', stay: true, fn() { S.hold = true; refresh(); saveNow(); } } : null;
  return { html, btn };
};
function again() {
  if (helper && !helper.gone) removeVisitor(helper);
  helper = null; S.ch = 5; S.step = 2; S.ending = null; S.after = 0;
  S.replaying = true;
  window.track?.milestone?.('again');
  prep = 6; gap = 0;
  toast(evening() ? '🚪 你回到了那一夜。她要來敲門了' : '🚪 今天晚上，她會再來敲一次門'); refresh(); saveNow();
}
window.__story = { get sc() { return sc; }, S, ch1, ch4, ch5Night, enterDream, endOpen, endJustice, endHold, reapersCome, comeBack, moveIn, epilogue };
