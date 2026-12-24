// 主線五章：地基主是誰、拿黑令旗的女人又是誰。
// 進度記在 state.story：ch＝第幾章（6＝演完了）、step＝這一章的第幾步、day＝這一章從第幾天開始。
// 每一段戲（scene）演到一半不存檔，時間也停住；演完才往下一步，所以不會卡住。失敗只是獎勵變少。
import { THREE, state, player, SFX, dist2, addHaunt, addIncense, addMerit, gainMana, hooks, ownerSees } from './core.js';
import { scene as world, POI, interactables, insideHouse, losClear, doorWalkers, setBedtime, setDayNight, setPower, setStorm, setTV, flickerRoom, sparks } from './world.js';
import { MEMORIES } from './people.js';
import { buildFlag } from './figures.js';
import { roomFor, guestsGo, owner, say, ownerGoTo, ownerAt, ownerPos, spawnVisitor, banish, stillHere, hitPlayer, removeVisitor, damageSpirit, go, wait, act, follow, leave, resetTasks, FOREVER, reveal, speak, addQuest, finishQuest, dropQuest, SCRIPTS } from './visitors.js';
import { toast, banner, dialog, choose, codexParts } from './ui.js';
import { bonusPower } from './powers.js';
import { chase } from './foes.js';
import { noGaze } from './gaze.js';
import { stormOn, stormOff, lightning } from './storm.js';
import { placeMemento, takeMemento, newOwner, nextProfile } from './lore.js';
import { saveNow } from './save.js';
import { openOffer } from './donate.js';
import { T, show } from './i18n.js';

const $ = id => document.getElementById(id);
const S = state.story;
const tell = (who, lines, fn = null) => dialog.open(who, lines, fn, 'story');   // 主線的對話：用舊紙樣式，和平常的對話分得出來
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
const seenEndings = () => { try { return JSON.parse(localStorage.getItem(SEEN)) || []; } catch { return []; } };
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
const evening = () => state.minutes >= 1110 || state.minutes < 330;
function objective() {
  if (S.ch === 2) return ['', '📜 儲藏室有東西在發光，去看看', '📜 照片是颱風過後拍的。去廚房問灶神', evening() ? '📜 七爺八爺會經過客廳，向他們行禮' : '📜 等天黑。七爺八爺會經過，向他們行禮', evening() ? '📜 到和室，找榻榻米上的東西' : '📜 那東西夜裡才看得見。天黑後到和室'][S.step] || null;
  if (S.ch === 3) return ['', '📜 主人一直做同一個夢。等他睡著，走進去看看', '📜 大門口有東西在發光，去看看'][S.step] || null;
  if (S.ch === 4) return S.step === 1 ? '📜 今晚颱風登陸，她一定會來。先養足神力' : null;
  if (S.ch === 5) return ['', '📜 土地公在神明桌前等你', '📜 今晚她會再來敲門。想好要不要開'][S.step] || null;
  return null;
}
let shown = null;
function refresh(text = objective()) {
  if (text === shown) return;
  shown = text;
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
// 手上有別的任務時先等，等超過半分鐘就不等了
let patience = 0;
const busy = () => state.quests.some(q => q.v && !q.v.main && !q.v.tale);
const quiet = () => !sc && !state.tao.active && !state.movingOut && !state.lore.oracle && !state.lockIn && !state.weakTimer && !state.hiding && !owner.poss && (!busy() || patience > 30)
  && !state.visitors.some(v => v.aggro > 0 || v.lineQ || v.side === 'foe' || v.side === 'sister');
function finishChapter(n, sub) {
  S.ch = n + 1; S.step = 0; S.day = state.dayCount;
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
function ch1() {
  begin('ch1', { tick: ch1Tick });
  clearHouse(); chapterCard(1);
  ownerGoTo('sofa', FOREVER);
  hooks.weaken();
}
function ch1Tick(dt) {
  const v = sc.v;
  if (sc.step === 0 && sc.t > 3.4) { sc.step = 1; SFX.knock(4); say(owner, '這麼晚了，誰啊？'); flickerRoom(null, 1.4); }
  else if (sc.step === 1 && sc.t > 5.4) {
    sc.step = 2; sc.v = sister(9, -15.5); untouchable(sc.v);
    resetTasks(sc.v, follow(() => ownerPos(), { dist: 0.8, speed: 0.62 }));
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
      say(owner, '神明保佑、神明保佑…');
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
    tell('拿黑旗的女人', ['閻王給我的令旗，天地都不能攔。', '今晚有神明擋著，我先走。', '……等等。', '你身上的味道，好熟。', '你…是誰？'], () => {
      banish(v, '……我會再來。'); sc.t = 0; sc.step = 6;
    });
  } else if (sc.step === 6 && sc.t > 3) {
    sc.step = 7; owner.run = false;
    say(owner, '走、走了嗎…');
    tell('土地公', ['看到那面黑旗了嗎？那叫黑令旗。', '生前冤死的人，向閻王請來討命的。', '有令旗在，神明也不能插手。', '奇怪，這家主人又沒做過壞事。', '去查查這間老房子吧。東西會說話。', '這個你拿著，下次才打得過。'], () => {
      owner.awakeSpot = null; owner.wanderT = 1;
      addIncense(sc.touched ? 4 : 10); addMerit(sc.touched ? 4 : 7);
      end(); finishChapter(1, sc_sub(sc_touch));
    });
    sc_touch = sc.touched;
  }
}
let sc_touch = false;
const sc_sub = touched => (touched ? '主人沒事　功德 +4　香火 +4' : '主人平安　功德 +7　香火 +10');

// ====================================================================
// 第二章：舊東西
// ====================================================================
let judges = null;
function reapersCome() {
  const a = spawnVisitor('reaper', { target: null }), b = spawnVisitor('reaper', { mate: a });
  judges = { a, b, t: 0 };
  resetTasks(a, go({ x: 4.6, z: -5.6 }), wait(FOREVER, { face: { x: 9, z: -5.6 }, barks: ['公務在身。', '雨要來了。'] }));
  const bow = () => {
    a.onBow = b.onBow = a.onTalk = b.onTalk = null; judges.told = true;
    reveal(a); reveal(b);
    tell('七爺八爺', ['難得，還有家神記得行禮。', '我們兄弟，也是死在大雨裡的。', '說好在橋下等。我回去拿傘，他就真的一直等。', '水來了，他也不走。', '等人的那一個，最苦。', '很久以前，也有個孩子在這扇門外等。', '夜裡，去和室看看榻榻米。'], () => {
      addMerit(5); toast('⛓️ 七爺八爺記得你的禮數（功德+5）');
      resetTasks(a, wait(1.5), leave()); resetTasks(b, follow(() => (a.gone ? null : a.mesh.position), { dist: 1.3 }), leave());
      judges = null; S.step = 4; done(); refresh(); saveNow();
    });
  };
  for (const v of [a, b]) { v.onBow = bow; v.onTalk = x => say(x, '有事，先行禮。'); v.onHit = x => { say(x, '放肆！'); hitPlayer(20); }; }
}
hooks.stove = () => {
  if (S.ch !== 2 || S.step !== 2) return null;
  tell('灶神', ['這張照片…我記得。', '那年的颱風夜，有人來敲過門。', '這家人沒開。隔天，誰都不肯提。', '我只管廚房，門外的事，我不清楚。', '去問官差吧。七爺八爺晚上會經過。', '記得，先行禮。'], () => { S.step = 3; done(); refresh(); saveNow(); });
  return true;
};

// ====================================================================
// 第三章：主人的夢。你變回那個孩子，在颱風夜裡敲門
// ====================================================================
const KNOCKS = [
  { x: 9, z: -10.1, name: '大門', q: '📜 好冷…去敲大門', lines: ['「誰啊？這種天氣…」', '「別開！」', '「颱風夜敲門的，不是人！」'] },
  { x: -6, z: -10.1, name: '客廳的窗戶', q: '📜 窗戶裡有燈。沿著牆往右走，敲敲看', lines: ['「窗、窗外有張臉！」', '「窗簾拉起來，快點！」', '「不要看，不要跟它說話。」'] },
  { x: 14.4, z: -6.2, name: '側邊的窗戶', q: '📜 繞到另一邊，還有一扇窗', lines: ['「求求你，去別家好不好。」', '「我們家還有小孩…」', '「……對不起。」'] },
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
  sc.cold += dt; state.chill = Math.min(1, sc.cold / 75);
  const left = Math.max(0, Math.round((1 - state.chill) * 100));
  sc.bar = [T`🥶 越來越冷了…體溫 ${left}%`, left < 35 ? 'danger' : ''];
  if (sc.wait > 0 && (sc.wait -= dt) <= 0) tell('屋裡的聲音', sc.say, () => { sc.n++; nextKnock(); });
  if (state.chill >= 1 && !dialog.active && !(sc.wait > 0)) lastSleep();   // 走不動了，一樣會走到這裡
}
function lastSleep() {
  sc.step = 2; sc.bar = null; dropSpot(); refresh(null);
  tell('你', ['腳沒有力氣了。', '坐一下就好。', '阿姊說，雨停了就來接我。', '先把鞋子脫下來，排好。', '等一下人家開門，才不會弄髒地板。', '……好睏。'], () => {
    fade(true);
    setTimeout(() => {
      state.lockIn = null; state.chill = 0; [player.x, player.z, player.yaw] = sc.back;
      stormOff(); setStorm(false, true); setDayNight(state.isNight, true);
      if (state.bedtime) { setBedtime(true, true); setTV(false); }
      fade(false); say(owner, '對不起…對不起…');
      S.step = 2; end(); refresh();
      tell('主人的夢', ['你回到了主人的床邊。', '他睡著，一直在流眼淚。', '「對不起…我們應該開門的…」', '大門口，好像多了什麼東西。']);
    }, 1100);
  });
}
hooks.dream = () => {
  if (S.ch !== 3 || S.step !== 1) return false;
  if (!owner.lying) { toast('🌙 等他睡著，才能走進他的夢裡'); return true; }
  if (!quiet()) { toast('🌙 屋裡還有事，先處理完'); return true; }
  enterDream();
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
    if (nearOwner(x, 4) && (x.gnaw += dt) > 8) { x.gnaw = 0; addIncense(-1); addHaunt(1); say(owner, ['好冷…', '不要過來…']); toast('🥶 她在主人身邊，寒氣一直滲進來（香火-1）'); }
  };
  v.onHit = (x, dmg) => {
    x.hp -= dmg;
    if (x.hp <= 0) { x.beaten = true; x.hp = 1; x.aggro = 0; x.stun = 9; return; }
    rage();
  };
  v.onTalk = v.onBow = x => say(x, ['讓開…我不想傷你。', '你不懂。']);
  v.onWin = x => { x.rest = 14; toOwner(); toast('🏴 她沒有再出手，轉身往主人走去'); };
}
const duelBar = (v, left, name) => [T`🏴 ${name}　剩 ${Math.max(1, Math.round(v.hp / v.maxHp * 100))}%　再撐 ${Math.ceil(left)} 秒`, 'danger'];

function ch4() {
  begin('ch4', { tick: ch4Tick, left: 150 });
  clearHouse(); chapterCard(4);
  stormOn(); setPower(false);
  hideOwnerAtShrine();
}
function ch4Tick(dt) {
  const v = sc.v;
  if (sc.step === 0 && sc.t > 3.6) { sc.step = 1; SFX.knock(4); lightning(1); say(owner, '又、又有人敲門…'); }
  else if (sc.step === 1 && sc.t > 6) {
    sc.step = 2; sc.v = sister(9, -14.5); duel(sc.v, 640 + state.rank * 90);
    banner('她來了', 'bad', '打掉她手上的令旗，或撐過這一陣風');
    refresh('📜 守住主人：打掉她的令旗，或撐到風停');
  } else if (sc.step === 2) {
    sc.left -= dt; sc.bar = duelBar(v, sc.left, '令旗');
    if (v.beaten || sc.left <= 0) {
      sc.won = !!v.beaten; sc.bar = null; sc.step = 3; sc.t = 0;
      lightning(1); state.shakeTime = 0.6;
      v.aggro = 0; v.stun = 0; v.each = null; v.chase = null; v.flagMesh.visible = false;
      const p = v.mesh.position, x = Math.max(-9.6, Math.min(12, p.x)), z = Math.max(-8, Math.min(4, p.z));
      resetTasks(v, wait(FOREVER, { pose: 'cower' }));
      sc.at = insideHouse(p.x, p.z) && losClear(x, z, POI.livingPeek.x, POI.livingPeek.z) ? [x + 0.9, z + 0.4] : MEMORIES[3].at;
      v.onHit = v.onTalk = v.onBow = y => say(y, '……');
      toast(sc.won ? '🏴 令旗被你打掉了！' : '⚡ 一道閃電打在令旗上，旗子掉了！');
    }
  } else if (sc.step === 3 && sc.t > 1.4) {
    sc.step = 4; placeMemento(3, sc.at); refresh('📜 令旗掉在地上了，去看看');
  }
}
function flagRead() {
  const v = sc?.v, won = sc?.won;
  tell('阿蘭', ['別碰那面旗！那是我弟弟的——', '……你手上，怎麼有那塊青斑。', '阿福？', '你是阿福？', '阿姊去借傘，橋被水沖斷了。', '等我繞回來，你已經不在了。', '我找了你一百年。'], () => {
    tell('阿蘭', ['是他們不開門。', '你怎麼可以，在這裡替他們看家？', '……', '明天晚上，我會再來敲一次門。', '這一次，開不開，你來決定。'], () => {
      if (v && stillHere(v)) { SFX.ascend(); v.ascend = 1.6; }
      stormOff(); owner.awakeSpot = null; owner.wanderT = 1;
      addMerit(won ? 20 : 7);
      end(); finishChapter(4, won ? '打掉了令旗　功德 +20' : '撐過了颱風夜　功德 +7');
    });
  });
}

// ====================================================================
// 第五章：開不開門
// ====================================================================
let godT = 0, god = null;
const CONFESS = ['我騙了你。', '那年你在門外斷了氣，是我把你留下來的。', '我想，給你一個家顧，你就不會怨了。', '所以我沒告訴你，你顧的是誰的家。', '這家主人的阿祖，就是那個不敢開門的人。', '今晚她會來。', '開不開門，你說了算。誰都不會怪你。'];
function confess(v) {
  tell('土地公', CONFESS, () => {
    S.step = 2; done(); refresh(); saveNow();
    if (v && stillHere(v)) resetTasks(v, wait(2, { bark: '對不起啊，孩子。' }), leave());
    god = null;
  });
}
function ch5Night() {
  begin('ch5', { tick: ch5Tick });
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
  choose('門外是你的姊姊', '屋裡，是當年沒開門那家人的後代。', [
    { ic: '🚪', label: '開門，讓她進來', sub: '一百年了，這扇門該開了', fn: () => endOpen() },
    { ic: '⚖️', label: '讓她討回公道', sub: '那家人該知道，自己欠了什麼', fn: () => endJustice() },
    { ic: '👊', label: '誰都不能動這個家', sub: '就算是姊姊，也不行', fn: () => endHold() },
  ], 'story');
}
function ch5Tick(dt) {
  const v = sc.v;
  if (sc.step === 0 && sc.t > 3.6) {
    sc.step = 1; SFX.knock(3); say(owner, '…有人敲門？');
    sc.v = sister(9, -10.5); resetTasks(sc.v, wait(FOREVER, { face: { x: 9, z: -8 }, barks: ['阿福，開門。', '是阿姊。'] }));
    sc.v.onHit = sc.v.onTalk = sc.v.onBow = x => say(x, '阿福，你決定好了嗎？');
    setDoorSpot(true); refresh('📜 她在大門外。走到門口，做決定');
  } else if (sc.step === 1) {
    if ((sc.knock = (sc.knock || 0) + dt) > 14) { sc.knock = 0; SFX.knock(2); }
  } else if (sc.step === 10) {   // 開門：姊姊走進來，主人倒了一杯熱茶
    if (sc.t < 9) doorWalkers.push({ x: 9, z: -9 });   // 大門自己打開
    if (sc.t > 7.5 && !sc.tea) { sc.tea = true; say(owner, '外面好像有個女孩子…雨這麼大，進來坐吧。'); }
    if (sc.t > 12) { sc.step = 11; endOpenTalk(); }
  } else if (sc.step === 20) {
    if (sc.t < 6) doorWalkers.push({ x: 9, z: -9 });
    if (sc.t > 8) { sc.step = 21; endJusticeTalk(); }
  } else if (sc.step === 30) {
    sc.left -= dt; sc.bar = duelBar(v, sc.left, '阿蘭');
    if (v.beaten || sc.left <= 0) { sc.won = !!v.beaten; sc.bar = null; sc.step = 31; v.aggro = 0; v.stun = 0; v.each = null; v.chase = null; resetTasks(v, wait(FOREVER)); endHoldTalk(); }
  }
}
function closeEnding(id, first) {
  S.ending = id; seeEnding(id);
  S.ch = 6; S.step = 0; S.day = state.dayCount; S.back = state.dayCount;
  owner.awakeSpot = null; owner.wanderT = 1;
  end(); refresh(null);
  card('結局', ENDINGS[id].name);
  if (first) bonusPower(9);
  S.after = 6.5;   // 字卡看完，再說最後幾句話
}
const isNew = id => !(S.ends ||= []).includes(id) && !!S.ends.push(id);
function endOpen() {
  setDoorSpot(false); sc.step = 10; sc.t = 0; done();
  SFX.door(); say(sc.v, '……門，開了。');
  resetTasks(sc.v, wait(2.4), go({ x: 7.4, z: -5.6 }, { speed: 1 }), wait(FOREVER, { face: { x: 0, z: -4 } }));
  resetTasksOwner();
}
function resetTasksOwner() { owner.awakeSpot = 'door'; owner.wanderT = FOREVER; owner.goal = null; }
function endOpenTalk() {
  tell('阿蘭', ['他說…進來坐。', '一百年前，只要這一句就好了。', '阿福，門開了。', '你看，門開了。', '……令旗，我用不到了。', '阿姊可以留下來嗎？我幫你看門。'], () => {
    const v = sc.v, first = isNew('open');
    if (first) { addHaunt(-30); addIncense(20); addMerit(30); }
    removeVisitor(v); closeEnding('open', first); moveIn();
  });
}
function endJustice() {
  setDoorSpot(false); sc.step = 20; sc.t = 0; done();
  say(sc.v, '好。'); SFX.door(); flickerRoom(null, 1.6);
  resetTasks(sc.v, go({ x: 5.2, z: -4.9 }, { speed: 1.7 }), act(x => drawFlag(x)), wait(FOREVER, { face: POI.sofaSeat }));
}
function endJusticeTalk() {
  tell('阿蘭', ['一百年前的颱風夜，有個孩子來敲門。', '你們說，他不是人。', '他叫阿福。他只是冷。'], () => {
    tell('主人', ['……阿祖臨走前，一直在說這件事。', '他說他每天晚上，都聽得到敲門聲。', '對不起。', '這間房子，我們沒有臉再住下去了。'], () => {
      tell('阿蘭', ['我不要他們的命。', '我只要他們，一輩子記得那扇門。', '阿福，阿姊累了，要先走了。', '這個給你。以後，換你照顧自己。'], () => {
        const v = sc.v, first = isNew('justice');
        if (first) { addMerit(10); bonusPower(9); }
        SFX.ascend(); v.ascend = 1.6;
        closeEnding('justice', first);
        state.lore.moved = (state.lore.moved || 0) + 1;   // 不是被你嚇走的，不算進「嚇走三任」
        newOwner(nextProfile());
        S.day = state.dayCount;
      });
    });
  });
}
function endHold() {
  setDoorSpot(false); done();
  sc.step = 30; sc.left = 130; sc.t = 0;
  tell('阿蘭', ['……你選了他們。', '好。那就別怪阿姊。'], () => {
    hideOwnerAtShrine(); duel(sc.v, 820 + state.rank * 110);
    flickerRoom(null, 1.4); SFX.roar();
    refresh('📜 擋住她：打到她收手，或撐到最後');
  });
}
function endHoldTalk() {
  const v = sc.v, won = sc.won;
  tell('阿蘭', won ? ['……你長大了。', '以前打雷，你都躲在我背後。', '今天，我就先回去。', '可是我不會放棄。過幾天，我再來。'] : ['……夠了。', '再打下去，你會散掉的。', '我找了你一百年，不是要看你消失。', '過幾天，我再來。'], () => {
    const first = isNew('hold');
    if (first) { addMerit(won ? 30 : 15); addIncense(10); }
    SFX.ascend(); v.ascend = 1.6;
    closeEnding('hold', first);
  });
}

// ---------- 結局之後 ----------
const LAST = {
  open: ['阿蘭', ['你從小就愛顧東顧西。', '現在有阿姊一起了。', '謝謝你，讓我們重逢。']],
  justice: ['土地公', ['她走得很安心。', '這間房子，會有新的人住進來。', '他們的故事，就交給你了。']],
  hold: ['土地公', ['你擋得住她一次，擋不住一輩子。', '不過，她每次來，都會先看看你好不好。', '這大概，就是姊姊吧。']],
};
function epilogue() {
  const [who, lines] = LAST[S.ending];
  tell(who, [...lines, '主線到這裡結束了。之後每天，還會有新的故事上門。'], () => {
    if (S.offered) return;
    S.offered = true; saveNow();
    choose('🏮 謝謝你陪我們到最後', '喜歡這個故事的話，可以往客廳的賽錢箱投一點錢，支持我們繼續做下去。', [
      { label: '看看賽錢箱', fn: () => openOffer() },
      { label: '先不用，繼續守這個家', fn: null },
    ]);
  });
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
  home();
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
  if (sc.step === 0 && sc.t > 3) { sc.step = 1; sc.v = sister(9, -14); duel(sc.v, 560 + state.rank * 90 + S.rounds * 60); }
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
// 夜裡的敲門：第二、三章之間，她會站在門外，不進來
// ====================================================================
const WHISPER = [
  ['這扇門，我敲過好多次了。', '從來沒有人開。'],
  ['我弟弟最怕打雷。', '那天晚上，雷打得好大聲。'],
  ['你的手，也是青青的。', '……跟他一樣。'],
  ['他的鞋子，都會自己排好。', '他很乖的。'],
];
let visit = null, visitT = 40;
function nightVisit(dt) {
  if (visit) {
    visit.t += dt;
    const v = visit.v, p = v.mesh.position;
    if (!stillHere(v)) { visit = null; return; }
    if (!visit.said && dist2(p.x, p.z, player.x, player.z) < 3.6) {
      visit.said = true;
      speak(v, WHISPER[(S.whisper = (S.whisper || 0) + 1) % WHISPER.length], x => { SFX.ascend(); x.ascend = 1.6; addMerit(1); toast('🏴 你聽完了她說的話（功德+1）'); });
    }
    if (visit.t > 45 && !v.lineQ) { v.ascend = 1.6; visit = null; }
    return;
  }
  const m = state.minutes, night = m < 180 ? state.dayCount : state.dayCount + 1;   // 過了半夜還算同一夜
  if (!(m >= 1290 || m < 180) || S.night === night || (visitT -= dt) > 0 || !quiet() || !roomFor()) return;
  S.night = night; visitT = 40;
  const v = sister(9, -11);
  resetTasks(v, wait(FOREVER, { face: { x: 9, z: -8 } }));
  untouchable(v);
  v.onTalk = v.onBow = x => say(x, '……');
  visit = { v, t: 0 };
  SFX.knock(3); toast('🚪 叩、叩、叩。門外站著一個女人，她沒有進來');
}

// ====================================================================
// 每幀：看時間到了沒、該演哪一段
// ====================================================================
const NEED = [0, 0, 1, 2, 3, 0];   // 第幾章要升到第幾階才開始；等滿三天也會自己開始
const ready = () => (state.topRank >= NEED[S.ch] && state.dayCount > S.day) || state.dayCount - S.day >= 3;
const setStep = n => { S.step = n; refresh(); saveNow(); };
let gale = false;
export function storyTick(dt) {
  if (sc) { sc.t += dt; sc.tick(dt); return; }
  if (S.after > 0 && (S.after -= dt) <= 0) { S.after = 0; epilogue(); return; }
  const m = state.minutes, day = m >= 480 && m < 1080;
  patience = busy() ? patience + dt : 0;
  // 第四章那天的風雨
  const blow = S.ch === 4 && S.step === 1 && (m >= 1080 || m < 330);
  if (blow !== gale) { gale = blow; if (blow) { stormOn(); toast('🌀 風雨來了，門窗都在抖'); } else if (state.storm && !state.typhoon) stormOff(); }
  if (S.ch === 1) {
    if (m >= 1170 && ownerSees() && owner.goal !== 'bath' && quiet()) ch1();
  } else if (S.ch === 2) {
    if (S.step === 0 && day && ready() && quiet()) { chapterCard(2); setStep(1); }
    if (S.step === 1) placeMemento(0);
    if (S.step === 3 && !judges && m >= 1140 && quiet() && roomFor(2)) reapersCome();
    if (judges && !judges.told && (judges.a.gone || !stillHere(judges.a))) { if (!judges.b.gone) banish(judges.b); judges = null; }
    if (S.step === 4) { if (evening()) placeMemento(1); else takeMemento(1); }
  } else if (S.ch === 3) {
    if (S.step === 0 && day && ready() && quiet()) { chapterCard(3); setStep(1); if (ownerSees()) say(owner, '又夢到那個敲門聲了…'); }
    if (S.step === 2) placeMemento(2);
  } else if (S.ch === 4) {
    if (S.step === 0 && m >= 480 && m < 960 && ready() && quiet()) {
      setStep(1);
      tell('土地公', ['今晚的風，跟那年一樣。', '她一定會來。', '打不過，就躲。撐到風停也行。', '……有些事，我也該告訴你了。'], () => banner('🌀 颱風警報', 'bad', '今晚颱風登陸，會停電'));
    }
    if (S.step === 1 && (m >= 1170 || m < 300) && ownerSees() && owner.goal !== 'bath' && quiet()) ch4();
  } else if (S.ch === 5) {
    if (S.step === 0 && day && state.dayCount > S.day && quiet()) setStep(1);
    if (S.step === 1) {
      if (!god && (godT -= dt) <= 0 && day && quiet() && roomFor()) {
        godT = 30; god = spawnVisitor('deity', { story: true }); state.codex.deity = true;
        resetTasks(god, go(POI.shrineSide, { speed: 2.2 }), wait(FOREVER, { face: { x: -4, z: -4 }, barks: ['孩子，過來。', '有件事，我瞞了你很久。'] }));
        god.onTalk = god.onBow = confess; god.onHit = x => { say(x, '打吧，是我不對。'); };
      }
      if (god && (god.gone || !stillHere(god))) god = null;
      if (m >= 1170 && !god?.lineQ && quiet()) confess(god);   // 你沒去找他，他自己開口
    }
    if (S.step === 2 && (m >= 1190 || m < 300) && ownerSees() && owner.goal !== 'bath' && quiet()) ch5Night();
  } else if (S.ch === 6) {
    if (S.ending === 'open' && (!helper || helper.gone) && !state.movingOut && quiet()) moveIn();
    if (S.ending === 'hold' && state.dayCount - S.back >= 4 && (m >= 1170 || m < 300) && ownerSees() && owner.goal !== 'bath' && quiet()) comeBack();
  }
  if (sc) return;
  if (S.ch === 2 || S.ch === 3) nightVisit(dt);
  refresh();
}
hooks.memento = i => {
  addMerit(2);
  if (i === 0) setStep(2);
  else if (i === 1) { done(); addMerit(5); finishChapter(2, '原來那晚，有個孩子來敲過門　功德 +7'); saveNow(); }
  else if (i === 2) { done(); addMerit(7); finishChapter(3, '你想起自己是誰了　功德 +9'); saveNow(); }
  else flagRead();
};
hooks.startle = () => {
  if (S.scene !== 'ch1' || sc.step !== 2 || owner.run) return !!S.scene && S.scene !== 'dream';   // 演戲的時候嚇到主人都不算鬧鬼
  say(owner, '有、有鬼！神明救我！');
  toast('🏃 主人嚇到了，往神明桌跑過去！');
  hideOwnerAtShrine();
  return true;
};
hooks.bar = (old => () => sc?.bar || (sc?.name === 'ch1' && sc.step === 2 && !owner.run ? ['🏴 她正走向主人！', 'danger'] : old()))(hooks.bar);
// 剛開始：第一章。讀取進度時也從這裡接著走
export function startStory() {
  if (!S.ch) { S.ch = 1; S.step = 0; S.day = state.dayCount; }
  shown = null; refresh();
}
export function storyDawn() { if (judges && !judges.told) { banish(judges.a); banish(judges.b); judges = null; } }

// ---------- 手札 ----------
codexParts.push(() => {
  const items = CHAPTERS.map((c, i) => (S.ch > i + 1 ? T`<b>第${NUM[i]}章　${c.name}</b>：${c.gist}` : S.ch === i + 1 && (S.step > 0 || S.scene) ? T`<b>▶ 第${NUM[i]}章　${c.name}</b>` : T`第${NUM[i]}章　？？？`));
  const seen = seenEndings();
  if (S.ending || seen.length) for (const id in ENDINGS) items.push(seen.includes(id) ? T`<b>結局・${ENDINGS[id].name}</b>：${ENDINGS[id].gist}` : '結局・？？？');
  return { name: '主線', items, btn: S.ch === 6 && !sc ? { text: '回到開門那一夜，選別的路', fn: again } : null };
});
function again() {
  if (helper && !helper.gone) removeVisitor(helper);
  helper = null; S.ch = 5; S.step = 2; S.ending = null; S.after = 0;
  toast('🚪 今天晚上，她會再來敲一次門'); refresh(); saveNow();
}
window.__story = { get sc() { return sc; }, S, ch1, ch4, ch5Night, enterDream, endOpen, endJustice, endHold, reapersCome, comeBack, moveIn, epilogue };
