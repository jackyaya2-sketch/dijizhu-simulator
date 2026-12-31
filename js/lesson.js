// 第一件心願。訪客、拿飯、交付與報酬都沿用原遊戲。完成或跳過後時鐘才開始走。
// 存檔只留階段和左右順序，絕不把 Three.js 物件放進存檔。
import { state, player, hooks, SFX, blobShadow } from './core.js';
import { interactables, POI } from './world.js';
import { spawnVisitor, owner, wait, resetTasks, FOREVER, reveal, say, sendOff, startWish, dropParcel, removeVisitor } from './visitors.js';
import { show } from './i18n.js';
import { updateHUD, toast } from './ui.js';
import { saveNow } from './save.js';
import { nightGoal, relightGoal, shelterGoal, wardGoal } from './first-night.js';
import { resumeBowl } from './player.js';
import { startWatch } from './first-watch.js';

const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
let mealUntil = 0;
let ghost, courier, bowl, box, pair, hint, asked = false;
const normalGoal = hooks.goal;
hooks.goal = () => {
  const e = hooks.firstTarget();
  if (!e) {
    const main = normalGoal();
    // 先保留救人和劇情標記。一般找線索遇到偷香只短暫讓路，玩家可自行決定要不要去。
    if (main && !main.to) return main;
    const other = shelterGoal() || relightGoal() || (state.wardPrompt > 0 && wardGoal()) ||
      (main?.optional && nightGoal()) || main || nightGoal();
    if (other || !mealUntil) return other;
    if (!state.worshipReady || state.minutes >= mealUntil || state.dayCount !== 1 || state.heldName || state.quests.some(q => !q.done && !q.v?.main)) {
      mealUntil = 0;
      return null;
    }
    const entry = interactables.find(t => t.kind === 'altar');
    return { x: POI.altar.x, z: POI.altar.z, y: 0.95, entry, thumb: 'meal', to: '餐廳的小矮桌', ic: '🍗', act: '享用供品' };
  }
  const { x, z } = e.obj.position;
  return e === bowl ? { x, z, y: 1, to: '餐桌上的白飯', ic: '🍚', act: '拿起' }
    : { x, z, y: 2, to: '玄關的訪客', ic: '🤲', act: '遞給他', allowHeld: true };
};
hooks.firstTarget = () => state.intro === 'rice' ? bowl : state.intro === 'carry' ? ghost.entry : null;

function prompt(text) {
  if (text === hint) return;
  hint = text; show($('lesson-tx'), text);
}
function stage(step) {
  state.intro = step;
  state.walkTo = false;
  document.body.dataset.first = step;
  pair.hidden = step !== 'look';
  $('lesson-no').textContent = ({look:'1 / 3', rice:'2 / 3', carry:'3 / 3', thanks:'✓'})[step];
  $('lesson-skip').hidden = step === 'thanks';
  if (step === 'look') prompt('換你守家！點沒影子的訪客。');
  if (step === 'rice') prompt('他餓了。去餐桌拿一碗白飯吧！');
  if (step === 'carry') prompt('把白飯送回玄關，親手交給他。');
  if (step === 'thanks') prompt('白飯給你，雞腿是我的喔！');
  saveNow();
}
function ask(v) {
  if (state.intro !== 'look' || state.paused) return;
  window.track?.visit?.(v);
  if (v === courier) {
    if (!asked) { say(v, '外送喔！'); asked = true; }
    prompt('他腳下有影子。再看看另一位。');
    return;
  }
  reveal(courier); dropParcel(courier); sendOff(courier);
  reveal(ghost); say(ghost, '能給我一口飯嗎？'); startWish(ghost);
  SFX.good();
  stage('rice');
}
hooks.firstPick = ask;
hooks.firstCarry = () => stage('carry');
hooks.firstThanks = () => stage('thanks');
hooks.firstDone = () => finish(true);

function finish(done) {
  if (!state.intro) return;
  if (!done) {
    hooks.release(bowl.prop);
    if (!ghost.gone) removeVisitor(ghost);
    if (courier && !courier.gone) removeVisitor(courier);
  }
  // 跳過時回到原有的開局。已看過外送員與孤魂的，不重播這兩位。
  if (state.intro !== 'look') state.spawnCount = 2;
  if (done) { state.nightStart = 'child'; state.spawnCount = 5; state.firstWatch = startWatch(); }
  state.spawnT = 6;
  state.intro = null; state.walkTo = false;
  delete document.body.dataset.first;
  box.remove(); pair.remove(); box = pair = ghost = courier = bowl = null;
  window.track?.lesson?.(done ? 'done' : 'skip');
  window.track?.step(5);
  saveNow();
  // 親手送完第一碗飯（或跳過）以後，土地公才現身交代。賽錢箱一定要在開場提到。
  hooks.elder([
    '進這扇門的，不一定是人。鬧鬼鬧大了，主人會請道士。',
    '電視旁的賽錢箱能支持開發者，留言會上電視。',
    done && state.worshipReady ? '換你吃雞腿囉！按「帶路」去餐廳的小矮桌。' : '今天先認識這個家，不用急。',
  ], () => {
    if (!done || !state.worshipReady) return;
    mealUntil = state.minutes + 80;
    if (!touch) toast('🍗 換你吃！按 WASD 走，拖曳滑鼠轉頭。');
  }, { name: '土地公的叮嚀', style: '' });
}
export function startLesson(resume) {
  const step = resume ? state.intro : 'look';
  bowl = interactables.find(e => e.prop?.tag === 'rice');
  if (!bowl) { state.intro = null; return; }
  if (!resume) state.leftGhost = Math.random() < 0.5;
  const side = state.leftGhost ? -1 : 1;
  // 上班族開局已在外面。別讓他從兩人當中穿過。
  owner.goal = 'away'; owner.arrived = true; owner.visible = owner.mesh.visible = false;
  state.owner.home = false; state.owner.status = 'away';
  function guest(type, sign) {
    const v = spawnVisitor(type);
    v.mesh.position.set(9 + sign * 0.86, 0, -6.82);
    if (type === 'delivery') {
      const shadow = blobShadow(1.45, 1.65);
      shadow.position.z = 0.22; v.mesh.add(shadow);
    }
    v.mesh.rotation.y = -sign * 0.14;
    v.entered = true; v.idleBarks = null;
    resetTasks(v, wait(FOREVER, {pose:type === 'delivery' ? 'carry' : 'idle'}));
    return v;
  }
  ghost = guest('wander', side); ghost.wish = 'rice'; ghost.firstGuest = true;
  box = document.createElement('div'); box.id = 'lesson'; box.setAttribute('aria-live','polite');
  box.innerHTML = '<b id="lesson-no"></b><span id="lesson-tx"></span><button id="lesson-skip"></button>';
  pair = document.createElement('div'); pair.id = 'first-pair';
  document.body.append(box, pair);
  show($('lesson-skip'), '跳過');
  $('lesson-skip').onclick = () => { if (!state.paused) finish(false); };
  if (step === 'look') {
    Object.assign(player, {x:9, z:-4.15, yaw:0, pitch:-0.13});
    courier = guest('delivery', -side);
    for (const sign of [-1, 1]) {
      const b = document.createElement('button');
      show(b, sign === -1 ? '問左邊' : '問右邊');
      b.onclick = () => ask(sign === side ? ghost : courier);
      pair.append(b);
    }
    SFX.arrive();
  } else {
    reveal(ghost); startWish(ghost);
    if (step === 'carry') resumeBowl(bowl.prop);
  }
  // 交飯後若在道謝途中關頁，重回遞飯前。完成獎勵和離開教學在同一次回呼中存檔。
  if (step === 'thanks') resumeBowl(bowl.prop);
  stage(step === 'thanks' ? 'carry' : step);
  updateHUD();
}
export function lessonTick(near) {
  if (!box || !hooks.firstTarget()) return;
  const rice = state.intro === 'rice';
  if (near) prompt(rice ? '到了！點白飯或按「拿起」。' : '到了！點他或按「遞給他」。');
  else if (state.walkTo) prompt(touch ? '跟著金色箭頭走。推搖桿可接手。' : '跟著金色箭頭走。按 WASD 可接手。');
  else prompt(rice ? '「能給我一口飯嗎？」跟著箭頭去餐桌，或按「帶路」。' : '送回玄關。跟著箭頭走，或按「帶路」。');
}
