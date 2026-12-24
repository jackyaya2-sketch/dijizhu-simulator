// 強敵：正面打幾乎打不贏的鬼。各有弱點，選了夠多能力之後才有辦法硬碰硬。
//   紅衣厲鬼：壓床。引到神明桌旁會變弱
//   虎姑婆：專抓小孩（也就是你）。怕燙，拿茶壺丟她
//   魔神仔：打不到。半夜牽著主人往外走，要弄出大聲響把主人吵醒
import { state, player, SFX, rand, pick, dist2, lerpAngle, addHaunt, addIncense, addMerit, hooks, power } from './core.js';
import { POI, insideHouse, losClear, flickerRoom, sparks } from './world.js';
import { IDENT } from './people.js';
import { owner, say, hitPlayer, banish, stillHere, go, wait, act, follow, leave, q, resetTasks, FOREVER, reveal, judged, speak, removeVisitor, SCRIPTS, WEIGHTS, addQuest, finishQuest, spiritEnter, calm } from './visitors.js';
import { evilForm } from './acts.js';
import { tigerForm, moshinForm } from './forms.js';
import { toast, banner } from './ui.js';
import { bonusPower } from './powers.js';
import { T } from './i18n.js';
import { gaze } from './gaze.js';

IDENT.fierce.form = f => evilForm(f, { big: 1.45, rag: 0x7a0c12 });
IDENT.tiger.form = tigerForm;
IDENT.moshin.form = moshinForm;

// ---------- 什麼時候會來 ----------
const nightNo = () => Math.floor((state.dayCount * 1440 + state.minutes - 1080) / 1440);   // 傍晚到隔天早上算同一夜
const OPEN = {   // 照順序一種一種出現
  fierce: () => state.topRank >= 1 || state.dayCount >= 3,
  tiger: () => (state.foes.fierce || 0) + (state.foes.metfierce || 0) > 0 || state.dayCount >= 5,
  moshin: () => (state.foes.tiger || 0) + (state.foes.mettiger || 0) > 0 || state.dayCount >= 7,
};
hooks.foeOk = type => state.isNight && !state.movingOut && !state.lockIn && !hooks.storyNight() && !state.visitors.some(v => v.side === 'foe' || v.side === 'sister')
  && nightNo() - state.foeDay >= (state.dayCount < 8 ? 2 : 1) && OPEN[type]() && (type === 'tiger' || owner.lying);
Object.assign(WEIGHTS.asleep, { fierce: 5, tiger: 4, moshin: 4 });
Object.assign(WEIGHTS.awake, { tiger: 1.2 });

// 打贏越多次，下次來的越強
const wins = type => Math.min(6, state.foes[type] || 0);
function setup(v) {
  state.foeDay = nightNo();
  state.foes['met' + v.type] = 1;
  v.maxHp = v.hp = Math.round(v.def.hp * (1 + 0.25 * wins(v.type)));
  v.dmg = Math.round(v.def.fight.dmg * (1 + 0.1 * wins(v.type)));
  v.lost = 0; v.look = 0; v.rest = 0;
  v.idleBarks = v.def.barks.idle;
}
hooks.entered = v => {
  if (v.side !== 'foe') return;
  flickerRoom(null, 0.5);
  SFX.moan();
  toast('🥶 屋裡突然變得好冷，有很強的東西進來了');
  if (power('gate')) {
    v.hp -= Math.round(v.maxHp * 0.2 * power('gate'));
    toast('🏮 門神先打了他一棍');
  }
};

// ---------- 追你、打你 ----------
const near = (v, p, r) => dist2(v.mesh.position.x, v.mesh.position.z, p.x, p.z) < r && losClear(v.mesh.position.x, v.mesh.position.z, p.x, p.z);
const byShrine = v => near(v, POI.shrineFront, 4.8);
export function chase(v, dt, dP) {
  const pos = v.mesh.position, f = v.def.fight, slow = v.type === 'fierce' && byShrine(v);
  const lost = state.hiding || dP > 14 || (v.type === 'tiger' && !insideHouse(player.x, player.z));
  v.lost = lost ? v.lost + dt : 0;
  if (v.lost > 3.5) { v.lost = 0; v.rest = 12; calm(v); toast(T`💨 ${v.def.name}找不到你了`); return; }
  if (state.hiding) return;
  if (dP > 1.25) {
    const s = Math.min(dP, f.sp * (slow ? 0.4 : 1) * dt);
    pos.x += (player.x - pos.x) / dP * s; pos.z += (player.z - pos.z) / dP * s;
    v.moving = true;
  }
  v.pose = 'reach';
  v.mesh.rotation.y = lerpAngle(v.mesh.rotation.y, Math.atan2(player.x - pos.x, player.z - pos.z), Math.min(1, dt * 10));
  if (dP < 1.8 && v.atkCd <= 0) { v.atkCd = f.cd * (slow ? 1.6 : 1); v.slashT = 1; v.flagSwing = 1; hitPlayer(v.dmg); }
}
const rage = (v, line) => gaze([v], () => {
  if (!stillHere(v)) return;
  if (!v.revealed) { reveal(v, v.def.shout, 'bad', v.def.advice); judged(v, false); }
  if (line) say(v, line);
  v.aggro = 999; v.lost = 0; v.atkCd = 1.1; v.chase = chase;
  SFX.roar();
});
const down = v => gaze([v], () => {
  if (v.gone) return;
  const first = !state.foes[v.type], p = v.mesh.position;
  state.foes[v.type] = (state.foes[v.type] || 0) + 1;
  addMerit(17); addIncense(8);
  SFX.shriek(); SFX.good();
  sparks.burst(p.x, 1.2, p.z, { n: 80, r: 2.6, up: 1, color: 0xff5a3a, size: 0.24, dur: 1.3 });
  banner(T`打贏${v.def.name}了！`, 'good', first ? '第一次打贏，送你一個新能力　功德 +17　香火 +8' : '功德 +17　香火 +8');
  removeVisitor(v);
  if (first) bonusPower(3);
  hooks.moved();
}, { lead: 0.22, last: true });   // 等最後那一拳飛到
// 還沒識破就先打中＝先手，算看對
function firstHit(v) {
  if (v.revealed) return;
  reveal(v, v.def.shout, 'bad', v.def.advice); judged(v, true);
}
let hintCd = 0;
const tip = msg => { if (hintCd <= 0) { hintCd = 6; toast(msg); } };

// ---------- 紅衣厲鬼 ----------
SCRIPTS.fierce = v => {
  setup(v); spiritEnter(v);
  const press = x => {
    if (!owner.lying) { q(x, owner.visible ? follow(() => (owner.visible ? owner.mesh.position : null), { dur: 9, dist: 1.8 }) : wait(6), act(press)); return; }
    q(x, go({ x: POI.bedSide.x + 0.5, z: POI.bedSide.z - 0.9 }), wait(8, { face: POI.bedLie, pose: 'reach' }), act(y => {
      if (!owner.lying || y.expelled) return;
      y.n = (y.n || 0) + 1;
      addIncense(-1); addHaunt(3);   // 睡著了也會被壓，所以不看他醒著沒有
      say(owner, pick(['嗯…喘不過氣…', '走開…', '不要壓我…']));
      if (y.n === 1) toast('🛏️ 主人被鬼壓床了（每 8 秒 鬧鬼+3　香火-1）');
      if (y.n >= 9) { toast('🌫️ 她壓了一整夜，自己走了'); q(y, leave()); }
    }), act(z => { if (!z.expelled && (z.n || 0) < 9) press(z); }));
  };
  press(v);
  v.each = (x, dt, dP) => {   // 你站得太近，她會慢慢轉過頭來
    x.rest = Math.max(0, x.rest - dt);
    if (x.aggro > 0 || x.rest > 0 || state.hiding || state.weakTimer > 0) return;
    x.look = dP < 3 && losClear(x.mesh.position.x, x.mesh.position.z, player.x, player.z) ? x.look + dt : Math.max(0, x.look - dt);
    if (x.look > 3.2) rage(x, '你…看什麼？');
  };
  v.onHit = (x, dmg, src) => {
    firstHit(x);
    const hot = byShrine(x);
    if (hot) { dmg *= 3; tip('🔥 神明桌的紅光燙著她，傷害三倍！'); sparks.burst(x.mesh.position.x, 1.2, x.mesh.position.z, { n: 22, r: 1.1, up: 0.6, color: 0xff3a14, size: 0.18, dur: 0.6 }); }
    else if (src !== 'blast') tip('🧊 像打在冰塊上。把她引到客廳的神明桌旁邊');
    x.hp -= dmg;
    if (x.hp <= 0) { down(x); return; }
    if (x.aggro <= 0) rage(x, '……！');
  };
  v.onTalk = v.onBow = x => rage(x, '把命…還來…');
  v.onWin = x => { toast('🩸 她轉身，又走回主臥室去了'); x.rest = 25; };
};

// ---------- 虎姑婆 ----------
SCRIPTS.tiger = v => {
  setup(v);
  const pounce = x => { if (x.aggro <= 0) rage(x, '手指頭，喀滋喀滋的，最好吃了！'); };
  q(v, go(POI.entryIn), wait(1.5, { bark: '有人在家嗎？阿婆來看你囉' }), follow(() => player, { dur: 17, dist: 2.2, barks: v.def.barks.chat }), act(pounce), wait(FOREVER));
  v.each = (x, dt) => {
    x.rest = Math.max(0, x.rest - dt);
    if (x.revealed && x.aggro <= 0 && x.rest <= 0 && !x.lineQ && !x.expelled && state.weakTimer <= 0 && !state.hiding) pounce(x);
  };
  v.onHit = (x, dmg, src) => {
    firstHit(x);
    if (src && /茶壺|茶具/.test(String(src.label))) {
      dmg += 170; x.stun = 2.6; say(x, '燙燙燙！！');
      tip('🫖 滾燙的茶潑中她了，她最怕燙！');
      sparks.burst(x.mesh.position.x, 1.2, x.mesh.position.z, { n: 30, r: 1.2, up: 0.8, color: 0xdff4ff, size: 0.22, dur: 0.8 });
    } else if (src !== 'blast') tip('🐯 皮太厚了。她怕燙，拿茶壺或茶具丟她');
    x.hp -= dmg;
    if (x.hp <= 0) { down(x); return; }
    if (x.aggro <= 0) pounce(x);
  };
  v.onTalk = v.onBow = x => speak(x, ['好乖喔，叫阿婆。', '手伸出來，讓阿婆看看。'], pounce);
  v.onWin = x => { addIncense(-6); say(x, '嗝…今天先吃這樣。'); toast('🐯 虎姑婆把你的供品當點心吃掉了（香火-6）'); state.worshipReady = false; banish(x); };
};

// ---------- 魔神仔 ----------
SCRIPTS.moshin = v => {
  setup(v); spiritEnter(v);
  q(v, go({ x: POI.bedSide.x + 0.7, z: POI.bedSide.z }), act(x => {
    if (!owner.lying) { q(x, leave()); return; }
    x.leading = true;
    owner.led = () => {
      reveal(x, '主人被魔神仔牽走了！', 'bad', T`在巷口醒來，一身泥巴　鬧鬼 +${addHaunt(18)}　香火 -10`);
      addIncense(-10); judged(x, false); finishQuest(x); x.leading = false;
      say(owner, '我…怎麼會在這裡？'); say(x, '嘻嘻，好好玩');
      resetTasks(x, leave());
    };
    say(owner, '好…我跟你走…');
    toast('🚪 主人閉著眼睛下床，自己往外走了');
    addQuest(x, '🔔 主人夢遊了！弄出大聲響把他吵醒');
    q(x, follow(() => owner.mesh.position, { dist: 1.3, pose: 'beckon', barks: x.def.barks.lead }), leave());
  }));
  v.onHit = (x, dmg, src) => {
    if (src === 'blast') { scareOff(x, '好亮！好亮！'); return; }
    firstHit(x);
    tip('👐 拳頭穿過去了，他根本不怕打。他怕吵：電視、鋼琴、麻將、馬桶都行');
    SFX.giggle(); say(x, '嘻嘻，打不到');
    const p = x.mesh.position, a = rand(0, 6.28);
    sparks.burst(p.x, 0.8, p.z, { n: 14, r: 0.8, up: 0.4, color: 0x9be36a, size: 0.14, dur: 0.5 });
    if (!x.leading) { p.x += Math.sin(a) * 1.8; p.z += Math.cos(a) * 1.8; }
  };
  v.onTalk = v.onBow = x => { SFX.giggle(); say(x, ['噓…別吵醒他', '一起來玩嘛']); };
};
function scareOff(x, line) {
  const led = x.leading;
  x.leading = false; owner.led = null;
  finishQuest(x);
  state.foes.moshin = (state.foes.moshin || 0) + 1;
  const first = state.foes.moshin === 1;
  reveal(x, '把魔神仔嚇跑了！', 'good', first ? '第一次打贏，送你一個新能力　功德 +12　香火 +5' : '主人醒了　功德 +12　香火 +5');
  addMerit(12); addIncense(5); judged(x, true);
  if (led) say(owner, '嗯？我怎麼站在這裡…');
  banish(x, line);
  if (first) bonusPower(3);
  hooks.moved();
}
const leading = () => state.visitors.find(x => x.type === 'moshin' && x.leading && stillHere(x));
const inEarshot = pos => dist2(owner.mesh.position.x, owner.mesh.position.z, pos.x, pos.z) < 16;
hooks.bothered = pos => (leading() && inEarshot(pos) ? [leading()] : []);
hooks.loud = pos => {
  const v = leading();
  if (!v) return;
  if (inEarshot(pos)) scareOff(v, '吵死了！吵死了！');
  else toast('🔔 太遠了，主人沒聽到。靠近他一點再弄');
};
const oldBar = hooks.bar;
hooks.bar = () => (state.visitors.some(v => v.leading) ? ['🍄 主人夢遊中！弄出大聲響吵醒他', 'danger'] : oldBar());

export function foesTick(dt) {
  if (hintCd > 0) hintCd -= dt;
  if (owner.led && !state.visitors.some(v => v.leading && !v.expelled)) owner.led = null;   // 牽他的人不見了
}
// 天亮了，還沒走的強敵自己退下
export function foesDawn() {
  for (const v of [...state.visitors]) if (v.side === 'foe') {
    if (v.leading) { v.leading = false; owner.led = null; finishQuest(v); }
    banish(v, '天…亮了…');
  }
}
