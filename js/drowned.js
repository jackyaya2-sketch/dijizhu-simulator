// 水鬼：從浴室的水裡冒出來，在屋裡走來走去，只會說「我恨」，跟他互動、行禮都沒反應。
//   沒惹他：走累了自己回水裡
//   被打到：現出原形，穿牆衝去附在主人身上
//   附身後：鬧鬼一直漲，主人像木偶一樣走路。拳頭會打到主人的靈魂；拿聖物丟他，或等道士來，才趕得走
import { state, player, SFX, rand, pick, dist2, lerpAngle, addHaunt, addIncense, addMerit, hooks } from './core.js';
import { POI, insideHouse, flickerRoom, sparks } from './world.js';
import { IDENT, setFigureOpacity } from './people.js';
import { owner, say, banish, stillHere, go, wait, act, q, resetTasks, reveal, judged, removeVisitor, SCRIPTS, addQuest, finishQuest, dropQuest, wetPrint, dreadAt } from './visitors.js';
import { drownedForm } from './forms.js';
import { HOLY, markHoly, tickHoly, nearestHoly } from './holy.js';
import { toast, banner } from './ui.js';
import { T } from './i18n.js';

IDENT.water.form = drownedForm;
const HATE = IDENT.water.barks.idle;
const SPEED = 4.3, HAUNT_EVERY = 4, HAUNT = 2;
const LIST = '💧 拿聖物丟主人：📿客廳神明桌　🪞玄關矮櫃　🗡️書房　🔖主臥　🧂餐桌';
const HUNT = '💧 拿聖物丟水鬼：📿客廳神明桌　🪞玄關矮櫃　🗡️書房　🔖主臥　🧂餐桌';
let tipT = 0;
const tip = msg => { if (tipT <= 0) { tipT = 5; toast(msg); } };

SCRIPTS.water = v => {
  v.numb = true;   // 眼神渙散：不看你、不轉身
  v.idleBarks = HATE;
  v.mesh.position.set(POI.bathOut.x, 0, POI.bathOut.z);
  const wander = x => q(x, go(pick(x.loops % 2 ? POI.bathPts : POI.roam)), wait(rand(3, 5)), act(y => {
    if ((y.loops += 1) < 9) { wander(y); return; }
    q(y, go(POI.bathOut), act(sink));
  }));
  v.loops = 0; wander(v);
  v.onTalk = v.onBow = x => { say(x, HATE); toast('…他好像聽不到你，只是一直說「我恨」'); };
  v.onHit = hit;
  v.each = each;
  v.onOff = letGo;   // 被道士收走、被請走：先從主人身上出來
};
// 沒人惹他，自己回水裡
function sink(x) {
  SFX.splash();
  sparks.burst(x.mesh.position.x, 0.5, x.mesh.position.z, { n: 26, r: 1, up: 0.8, color: 0x7fd8ff, size: 0.15, dur: 0.7 });
  if (!x.judged) { judged(x, true); addMerit(1); toast('💧 他一直說「我恨」，走累了就回水裡去了。沒打他是對的（功德+1）'); }
  state.codex.water = true;
  removeVisitor(x);
}

function hit(x, dmg, src) {
  if (src?.holy) { exorcise(x); return; }
  if (x.inside) {
    if (src === null) {   // 拳頭：第一次只是警告
      x.soul = (x.soul || 0) + 1;
      say(owner, ['好痛…我的魂要散了…', '不要打…是我啊…']);
      if (x.soul === 1) toast('✋ 不能用拳頭！會打到主人的靈魂。拿聖物丟他');
      else { addIncense(-3); toast('💔 打到主人的靈魂了（香火-3）。拳頭沒用，拿聖物丟他'); }
    } else if (src !== 'blast') tip('🙅 這不是聖物，水鬼不怕。跟著箭頭去拿聖物');
    return;
  }
  if (x.turned) { say(x, HATE); if (src !== 'blast') tip('💧 打不動他！只有聖物趕得走'); return; }
  // 第一下：現出原形
  x.turned = true; x.rushT = 1.3;
  resetTasks(x);
  reveal(x, '水鬼被激怒了！', 'bad', '他要去附在主人身上　拳頭沒用，拿聖物丟他');
  judged(x, false);
  say(x, '我恨！！！'); SFX.shriek('scream');
  addQuest(x, HUNT); markHoly(true);
}

function each(x, dt) {
  const p = x.mesh.position, o = owner.mesh.position;
  if (x.form && Math.random() < dt * 3) sparks.burst(p.x, rand(0.4, 1.2), p.z, { n: 3, r: 0.35, up: -0.2, color: 0x7fd8ff, size: 0.07, dur: 0.5 });   // 一直滴水
  if (x.inside) { ride(x, dt); return; }
  if (!x.turned) return;
  if ((x.rushT -= dt) > 0) return;
  const reach = owner.visible && insideHouse(o.x, o.z) && !owner.led && !state.story.scene && !state.lockIn;
  if (!reach) {   // 主人不在家：在玄關等他回來
    if (!x.lurk) { x.lurk = true; resetTasks(x); toast('💧 主人不在家，水鬼在玄關等他。趁現在去拿聖物'); }
    if (!x.task && !x.tasks.length) q(x, go({ x: POI.entryIn.x + rand(-1.4, 1.4), z: POI.entryIn.z + rand(-0.8, 0.8) }), wait(rand(3, 5)));
    return;
  }
  if (x.lurk) { x.lurk = false; resetTasks(x); }
  const d = dist2(p.x, p.z, o.x, o.z);
  if (d < 0.6) { possess(x); return; }
  const s = Math.min(d, SPEED * dt); p.x += (o.x - p.x) / d * s; p.z += (o.z - p.z) / d * s;
  x.mesh.rotation.y = lerpAngle(x.mesh.rotation.y, Math.atan2(o.x - p.x, o.z - p.z), Math.min(1, dt * 10));
  x.moving = true; x.pose = 'reach';
}

// ---------- 附身 ----------
function possess(x) {
  x.inside = true; x.hauntT = HAUNT_EVERY; x.pose = 'reach';
  owner.poss = x; owner.possT = 0; owner.frozen = 1.2;
  setFigureOpacity(x.fig, 0.36, 0x8fe6ff); x.form?.fade(true);
  dreadAt(o2(), 0x4fd0ff, 'deep'); SFX.splash();
  say(owner, '啊——！');
  banner('主人被附身了！', 'bad', '鬧鬼會一直漲　拳頭會打到主人的靈魂，拿聖物丟他');
  addQuest(x, LIST); markHoly(true);
}
const o2 = () => owner.mesh.position;
// 貼在主人背後、從頭頂上罩下來，跟著他走
function ride(x, dt) {
  const p = x.mesh.position, o = o2(), r = owner.mesh.rotation.y;
  p.set(o.x - Math.sin(r) * 0.55, 0.24, o.z - Math.cos(r) * 0.55); x.mesh.rotation.y = r;
  if (owner.moving && (x.printT = (x.printT || 0) - dt) <= 0) { x.printT = 0.45; x.printL = !x.printL; wetPrint(o, r, x.printL); }
  if (state.story.scene || state.lockIn) return;
  if ((x.hauntT -= dt) <= 0) { x.hauntT = HAUNT_EVERY; addHaunt(HAUNT); if (Math.random() < 0.35) flickerRoom(null, 0.12); }
}
function letGo(x) {
  if (x.turned) markHoly(false);
  if (!x.inside) return;
  x.inside = false; owner.poss = null; owner.frozen = 1.6;
  setFigureOpacity(x.fig, 0.62, 0x9fd2ff); x.form?.fade(false); x.mesh.position.y = 0;
  say(owner, '呼…我、我可以動了！');
}
function exorcise(x) {
  const was = x.inside, p = x.mesh.position;
  sparks.burst(p.x, 1.1, p.z, { n: 70, r: 2.2, up: 1, color: 0xffd76a, size: 0.2, dur: 1.1 });
  SFX.holy(); SFX.shriek('scream');
  finishQuest(x); letGo(x); x.turned = true; markHoly(false);
  addMerit(6); addIncense(3);
  if (was) reveal(x, '聖物把水鬼逼出來了！', 'good', T`主人恢復正常　鬧鬼 ${addHaunt(-12)}　功德 +6　香火 +3`);
  else reveal(x, '聖物把水鬼趕跑了！', 'good', '功德 +6　香火 +3');
  judged(x, true);
  banish(x, '我恨……！');
}

const oldBar = hooks.bar;
hooks.bar = () => (owner.poss ? [state.heldHoly ? '💧 手上就是聖物！走近一點，丟向主人' : '💧 主人被附身，鬧鬼一直漲！去拿聖物', 'danger'] : oldBar());
// 畫面上的箭頭：先指最近的聖物，拿到手以後改指主人（或還沒附身的水鬼）
const oldGoal = hooks.goal;
hooks.goal = () => {
  const x = state.visitors.find(v => v.type === 'water' && v.turned && stillHere(v));
  if (!x) return oldGoal();
  if (state.heldHoly) return { ic: '💧', x: x.mesh.position.x, y: 1.9, z: x.mesh.position.z };
  const h = nearestHoly(); return h && { ic: h.label.split(' ')[0], x: h.mesh.position.x, y: h.mesh.position.y + 0.25, z: h.mesh.position.z };
};
export function drownedTick(dt) {
  if (tipT > 0) tipT -= dt;
  tickHoly();
}
// 天一亮，水鬼就待不住了
export function drownedDawn() {
  for (const v of [...state.visitors]) if (v.type === 'water') {
    const was = v.inside; dropQuest(v); banish(v, HATE);
    if (was) toast('🌅 天亮了，水鬼從主人身上退了出來');
  }
}
export { HOLY };
