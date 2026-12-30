// 進入點：把各模組接起來，跑主迴圈與每秒結算。
import './nozoom.js';
import { THREE, state, player, SFX, audio, setAudio, gainMana, addHaunt, power, hooks } from './core.js';
import { scene, camera, renderer, updateWorld, setDayNight, endFlicker, easeLoad } from './world.js';
import { updateHUD, dialog, toast, banner, openCodex, showSummary, showStart, back } from './ui.js';
import { getLang, setLang } from './i18n.js';
import { updateVisitors, holdStill, updateBubbles, directorTick, onDawn } from './visitors.js';
import { gazeTick, gazing } from './gaze.js';
import { updatePlayer, updateCamera } from './player.js';
import { updateTaoists, taoDawn } from './taoist.js';
import { updateWall } from './donate.js';
import { loreTick, loreSecond, loreDawn, loreMorning } from './lore.js';
import { asksDawn, asksSecond } from './asks.js';
import { powersTick, powersDawn } from './powers.js';
import { foesTick, foesDawn } from './foes.js';
import { drownedTick, drownedDawn } from './drowned.js';
import { stormTick, stormDawn } from './storm.js';
import { prepare } from './figures.js';
import { storyTick, storyDawn, startStory, canSkipAfternoon } from './story.js';
import { talesTick, talesDawn } from './tales.js';
import { saveNow, saveTick, startSaving, loadSave, savedDay, pendingStart, backToDawn, clearSave, rescue } from './save.js';
import { nightDawn, nightTick } from './first-night.js';
import { startLesson, lessonTick } from './lesson.js';
import './carry.js';
import { T } from './i18n.js';
import { musicTick } from './music.js';

const $ = id => document.getElementById(id);

function newDay(skipped) {
  nightDawn();
  state.worshipReady = true;
  state.catLeft = 3;
  state.readLeft = 3;
  state.companyLeft = 1;
  state.shrineLeft = 1;
  state.wardLeft = 3;
  foesDawn();
  drownedDawn();
  onDawn();
  powersDawn();
  taoDawn();
  loreDawn(skipped);
  asksDawn();
  if (state.gameOver) return;   // 香火剛好在清晨歸零：留在遊戲結束畫面，不要被結算蓋掉
  storyDawn();
  const gale = stormDawn(), tale = talesDawn();
  showSummary(fast => {
    if (fast && canSkipAfternoon()) {
      state.lore.incenseDue = false;
      hooks.jumpTo(1050); SFX.phase(); updateHUD();
    }
    loreMorning(); gale?.(); tale();
    if (fast) saveNow();
  }, canSkipAfternoon() && !gale);
  state.daily = { right: 0, wrong: 0, wishes: 0, merit: 0 };
  saveNow(true);
}

function advanceMinutes(n, skipped = false) {
  const prev = state.minutes;
  state.minutes += n;
  let dawn = prev < 360 && state.minutes >= 360;
  if (state.minutes >= 1440) {
    state.minutes -= 1440;
    state.dayIdx = (state.dayIdx + 1) % 7;
    state.dayCount++;
    if (state.minutes >= 360) dawn = true;
  }
  const night = state.minutes >= 18 * 60 + 30 || state.minutes < 6 * 60;
  if (night !== state.isNight) { state.isNight = night; setDayNight(night); }
  if (dawn) newDay(skipped);
}

let tick = 0;
function secondTick() {
  tick++;
  if (state.wardSeconds > 0 && --state.wardSeconds === 0) state.wardHits = 0;
  if (state.wardPrompt > 0) state.wardPrompt--;
  const held = hooks.storyStay() && state.minutes >= 240 && state.minutes < 330;   // 主線今晚的份還沒演完，天不會亮
  if (!state.story.scene && !state.lockIn && !held) advanceMinutes(2);   // 現實 1 秒 = 遊戲 2 分鐘，一天約 12 分鐘
  // 神力回復：香火越旺回得越快
  if (tick % 4 === 0) gainMana((state.incense >= 70 ? 2 : 1) + power('rich'));
  if (state.nearAltar) gainMana(1 + Math.floor(state.incense / 40));
  // 坐著休息：椅子每 2 秒 +1，躺著或打坐每秒 +1
  if (state.sitting && (state.sitting.seat.lie || state.sitting.seat.zen || tick % 2 === 0)) gainMana(1);
  if (state.phasing && state.nightGift !== 'wall') {
    state.mana -= power('wall') ? 1 : 3;
    if (state.mana <= 0) { state.mana = 0; state.phasing = false; SFX.bad(); toast('神力耗盡，穿牆結束'); }
  }
  if (tick % 30 === 0 && state.haunt > 0 && !state.movingOut) addHaunt(-1);   // 風平浪靜時，傳聞會慢慢淡去
  if (state.hitsTaken > 0) state.hitsTaken = Math.max(0, state.hitsTaken - 1);
  directorTick();
  loreSecond();
  asksSecond();
  // 統計玩到哪一步，數字的意思寫在 3d.html
  window.track?.step(state.story.scene ? 8 : state.dayCount > 1 ? 7 : state.isNight ? 6 : 0);
  updateHUD();
}

// 按過的按鈕不留焦點，不然之後按空白鍵互動時會再觸發它一次
for (const b of document.querySelectorAll('button')) b.addEventListener('click', () => b.blur());
$('btn-codex').onclick = openCodex;
hooks.saveBook = () => saveNow();
// 按一下換一種：都開 → 只有音效 → 全部靜音。想只聽音樂，手札最下面可以分開調
$('btn-sfx').onclick = () => {
  const next = audio.music && audio.on ? { music: false, on: true } : audio.on || audio.music ? { music: false, on: false } : { music: true, on: true };
  setAudio(next); updateHUD();
  toast(next.music ? '🔊 音樂和音效都開' : next.on ? '🔉 只有音效' : '🔇 全部靜音');
};
$('btn-lang').onclick = () => setLang(getLang() === 'en' ? 'zh' : 'en');   // 進度不受影響
// 全螢幕並鎖定橫向；iPhone 的 Safari 不支援，就不顯示這顆按鈕
if (document.fullscreenEnabled) $('btn-full').classList.add('can');
$('btn-full').onclick = async () => {
  if (document.fullscreenElement) { document.exitFullscreen(); return; }
  try {
    await document.documentElement.requestFullscreen();
    await screen.orientation.lock('landscape');
  } catch { /* 有些瀏覽器不能鎖方向，全螢幕就好 */ }
};
hooks.jumpTo = to => advanceMinutes((to - state.minutes + 1440) % 1440);
let skipAt = -1e9;
$('btn-skip').onclick = () => {
  if (state.paused || state.gameOver || dialog.active) return;
  if (state.intro) return;
  if (state.story.scene || state.lockIn) { toast('⏭️ 現在不能快轉'); return; }
  if (hooks.storyStay()) { toast('⏭️ 天亮以前，先把今晚的事做完'); return; }
  const to = hooks.skipTo();
  if (to && state.story.ch === 4) {
    // 連續點兩次也要先經過清晨結算，第二個落點才是颱風夜。
    if (to === 1112) state.story.night = 2;
    window.track?.milestone?.('jump');
    state.walkTo = false;
  }
  if (to) { hooks.jumpTo(to); SFX.phase(); toast(to === 480 ? '⏭️ 直接到早上' : '⏭️ 直接到天黑'); updateHUD(); return; }   // 在等下一段主線：直接跳到那個時候
  // 連按可以一分鐘內跳過一整天、把每天的次數刷回來，所以每次要隔 8 秒
  if (performance.now() - skipAt < 8000) { toast('⏭️ 才剛快轉過，等一下再按'); return; }
  skipAt = performance.now();
  advanceMinutes(120, true);
  SFX.phase();
  toast('⏭️ 快轉 2 小時');
  updateHUD();
};

const clock = new THREE.Clock();
let simT = 0, acc = 0;
function modes(dt) { loreTick(dt); foesTick(dt); drownedTick(dt); stormTick(dt, simT); storyTick(dt); talesTick(); powersTick(dt); nightTick(dt); saveTick(dt); }
// 世界往前走一格。有人受到影響、鏡頭正轉過去看他的時候，大家都站著不動，時間也不走
function advance(dt) {
  simT += dt;
  if (state.shakeTime > 0) state.shakeTime -= dt;
  gazeTick(dt);
  if (dialog.active) return;   // 鏡頭轉到了、對話剛打開：這一格起就停住，不然主線會以為還沒說，再叫他說一次
  updatePlayer(dt, simT);
  if (state.intro) {
    // 讓第一次分辨與送飯有充裕的時間，不插入訪客、擲筊或換日。
    lessonTick(hooks.firstNear());
    updateVisitors(dt, simT);
    updateWorld(dt, simT);
    saveTick(dt);
    return;
  }
  const wait = gazing();
  if (wait) holdStill(dt, simT);
  else { updateVisitors(dt, simT); updateTaoists(dt, simT); modes(dt); }
  updateWorld(dt, simT);
  updateWall(dt);
  if (wait) return;
  acc += dt;
  while (acc >= 1) { acc -= 1; secondTick(); }
}
// 主線人物做工細，第一次要花一點時間準備：趁標題或視窗開著、畫面不動的時候先做好，出場才不會頓一下
const AHEAD = ['earth', 'alan', 'seven', 'eight'];   // 土地公一開場就會出現
let still = 0, titleFrames = 0;
function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta(), dt = Math.min(raw, 0.08);
  // 選語言的整張封面遮住場景。先讓按鈕畫出來，再預熱一次 3D，等玩家按開始。
  if (state.paused && $('modal').classList.contains('start')) {
    if (++titleFrames === 4) { updateCamera(); renderer.render(scene, camera); }
    return;
  }
  window.track?.frame(raw, !state.paused && !state.gameOver);
  dialog.update(dt);
  // 對話、視窗開著時整個世界暫停，可以慢慢讀
  const frozen = dialog.active || state.paused || state.gameOver;
  if (!frozen && !document.hidden) easeLoad(raw * 1000);
  if (!frozen) advance(dt); else { endFlicker(); if (AHEAD.length && ++still % 80 === 0) prepare({ cast: AHEAD.shift() }); }
  updateCamera();
  updateBubbles(frozen ? 0 : dt);
  musicTick();
  renderer.render(scene, camera);
}

setDayNight(false);
setLang(getLang());
back.day = () => savedDay(true); back.fn = backToDawn; back.clear = clearSave;
showStart(() => {
  window.track?.step(3);
  let again = false;
  try { again = loadSave(); } catch (e) { console.warn('進度讀不回來，重新開始：', e); rescue(); location.reload(); return; }
  window.track?.begin?.(again);
  startStory(); startSaving();
  if (!again || state.intro) {
    startLesson(again);
    window.track?.step(4);
  } else banner(T`第 ${state.dayCount} 天`, 'holy', '歡迎回來，接著守這個家');
}, savedDay(), clearSave, pendingStart());
window.track?.step(2);
window.__state = state;
window.__player = player;
window.__skip = advanceMinutes;
// 測試用：不靠畫面更新，直接推進模擬 n 步
window.__step = (n = 60, dt = 1 / 30) => {
  for (let i = 0; i < n; i++) {
    if (dialog.active) { dialog.update(dt); continue; }
    if (state.paused || state.gameOver) break;
    advance(dt);
  }
};
frame();
