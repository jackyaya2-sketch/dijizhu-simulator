// 新手教學：新開一局、土地公說完話以後，一次教一個操作，真的做到了才換下一個。
// 遊戲照常進行，不會停住；不想看可以按「跳過」。主線開演就自動結束。
import { state, hooks, SFX } from './core.js';
import { toast } from './ui.js';
import { show, T } from './i18n.js';

const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
// at＝要發光的按鈕（3d.html 的 .lesson-…）；did＝哪個動作算學會；need＝要做到多少；max＝最多等幾秒，沒做也換下一個
const STEPS = [
  { at: 'move', did: 'move', need: 2.2, text: touch ? '🕹️ 推左下角的圓圈，走走看' : '🕹️ 按 W A S D，走走看' },
  { at: '', did: 'look', need: 160, text: touch ? '👀 在畫面右半邊滑動，轉頭看看四周' : '👀 按住滑鼠拖曳，轉頭看看四周' },
  { at: 'act', did: 'act', need: 1, text: touch ? '✋ 走近人或東西，按右下角的大圓鈕' : '✋ 走近人或東西，按 E 互動' },
  { at: 'punch', did: 'punch', need: 1, text: touch ? '👊 按「揮拳」。只打得到鬼，打不到活人' : '👊 按 F 揮拳。只打得到鬼，打不到活人' },
  { at: 'fabs', did: 'fast', need: 1, max: 9, text: touch ? '💨 點一下「疾行」就一直跑，按「穿牆」能穿過牆壁' : '💨 按住 Shift 跑得快，按「穿牆」能穿過牆壁' },
];
let box = null, i = -1, got = {}, t = 0, rest = 0, x = 0, z = 0;

function put() {
  const s = STEPS[i];
  t = 0;
  show($('lesson-no'), T`${i + 1}／${STEPS.length}`); show($('lesson-tx'), s.text);
  box.className = 'show'; document.body.dataset.lesson = s.at || 'none';
}
function end() {
  i = -1; box?.remove(); box = null;
  delete document.body.dataset.lesson; document.body.style.removeProperty('--lesson');
}
export function startLesson(p) {
  end();
  box = document.createElement('div'); box.id = 'lesson';
  box.innerHTML = '<b id="lesson-no"></b><span id="lesson-tx"></span><button id="lesson-skip"></button>';
  document.body.append(box);
  show($('lesson-skip'), '跳過');
  $('lesson-skip').onclick = end;
  i = 0; got = {}; x = p.x; z = p.z; put();
}
hooks.did = (what, n = 1) => {
  if (i < 0) return;
  got[what] = (got[what] || 0) + n;   // 還沒教到就先做了也算，等一下直接跳過那一步
  if (rest > 0 || STEPS[i].did !== what || got[what] < STEPS[i].need) return;
  box.className = 'show ok'; SFX.good(); rest = 0.9;   // 打個勾，停一下再換下一個
};
export function lessonTick(dt, p) {
  if (i < 0) return;
  if (state.story.scene || state.gameOver) { end(); return; }
  const d = Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z;
  if (d < 1) hooks.did('move', d);   // 被傳到別處的不算
  if (state.sprinting || state.phasing) hooks.did('fast');
  // 和提示訊息排同一個位置，提示訊息往下讓
  const s = getComputedStyle($('toast-box'));
  box.style.top = s.top; box.style.left = s.left;
  document.body.style.setProperty('--lesson', `${box.offsetHeight + 6}px`);
  t += dt;
  if (rest > 0 ? (rest -= dt) > 0 : !(STEPS[i].max && t > STEPS[i].max)) return;
  rest = 0;
  do i++; while (i < STEPS.length && got[STEPS[i].did] >= STEPS[i].need);
  if (i < STEPS.length) { put(); return; }
  end();
  toast('✅ 基本操作都會了！更多說明在上面的 📖 手札');
}
