// 發生了事情、影響到某個人或靈體：鏡頭先轉過去看他，停半秒，他才開口、才有反應。
// 等的時候大家都站著不動（main.js），所以反應開始時，看到的就是事情發生當下的樣子。
import { state, player, clamp, dist2, hooks } from './core.js';
import { sightClear } from './world.js';
import { lagText, dialog } from './ui.js';

const PAUSE = 0.5;   // 鏡頭轉到以後，停多久
const STAY = 1.6;    // 反應開始以後，再看著他多久
const LAG = 1.5;     // 反應開始以後，過多久判定和加減分的字才出來：先看他說話、逃跑
const FAR = 15;      // 太遠就看不清楚，不轉過去
let level = null;                // 說話時鏡頭往下壓，說完要轉回原本的高低角度
let now = 0, cue = null, stay = null, firing = false, lastAt = -99;   // cue：正在等的那一拍；stay：反應開始後還在看的人
const seenAt = new WeakMap();   // 上次停下來看某個人是什麼時候
const texts = [];               // 晚一點才出來的字：{ at 第幾秒, fn }

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const place = a => { const p = a.mesh.position, o = a.off; return { x: p.x + (o ? o.x : 0), z: p.z + (o ? o.z : 0) }; };   // off：坐在椅子上時身體的位置
const yawTo = a => { const p = place(a); return Math.atan2(player.x - p.x, player.z - p.z); };
const away = a => { const p = place(a); return dist2(p.x, p.z, player.x, player.z); };
// 看得到他：沒有隔著牆或關著的門，也不會太遠
function inView(a) {
  if (a.gone || a.mesh.visible === false || away(a) > FAR) return false;
  const p = place(a);
  return sightClear(player.x, player.z, p.x, p.z);
}
// 正在被追、打到一半、倒在地上爬：鏡頭留給玩家，反應照舊馬上發生。last＝這是打倒他的最後一下，那就停
const busy = (who, last) => state.downT > 0 || state.weakTimer > 0 || hooks.chased()
  || state.visitors.some(v => v.aggro > 0 && !v.gone && !(last && who.includes(v)));

// who：會有反應的人；react：他們的反應。一個都看不到的話就不等，馬上反應
// lead：出手到打中要幾秒，打中了才開始算停頓；gap：這麼多秒內才停下來看過他，就不再停一次
export function gaze(who, react, { lead = 0, gap = 0, last = false } = {}) {
  const list = who.filter(a => a && !a.gone);
  const again = gap && (now - lastAt < 1.2 || list.every(a => now - (seenAt.get(a) ?? -99) < gap));
  if (firing || (!cue && (again || busy(list, last) || !list.some(inView)))) { react(); return; }
  cue ||= { who: [], fns: [], lead: 0, t: 0, drag: 0, at: null, free: false, on: false };
  cue.who.push(...list); cue.fns.push(react); cue.lead = Math.max(cue.lead, lead);
}
// 有人要對你說話（對話框）：不管多遠、有沒有別的事，鏡頭一定先轉向他、停一下，他才開口。看不到他（隔著牆）就直接說
// at：說話的人；也可以是一個地點 { mesh: { position }, point: true }，例如牆上的灶神、敲過的那扇門
export const spotOf = (x, z) => ({ point: true, mesh: { position: { x, y: 0, z } } });
export const seen = a => !!a && !a.gone && a.mesh.visible !== false && (a.point || sightClear(player.x, player.z, place(a).x, place(a).z));
export function lookThen(at, fn) {
  if (cue) { cue.fns.push(() => lookThen(at, fn)); return; }   // 鏡頭正轉去看別人：等那邊演完再輪到他，兩段對話才不會蓋掉彼此
  const can = state.downT <= 0 && seen(at);
  if (!can && !dialog.active) { fn(); return; }
  cue = { who: can ? [at] : [], fns: [fn], lead: 0, t: 0, drag: 0, at: null, free: false, on: false, talk: can ? at : null };
}
// 不是你做的事（主線的姊姊幫忙打）：不動鏡頭，馬上反應
export function noGaze(fn) {
  const was = firing; firing = true;
  try { fn(); } finally { firing = was; }
}
// 好幾個人同時受影響：先看被打中的、心願完成的，再來是訪客和道士，最後才是主人；一樣的話看最近的
const rank = a => (a.hitT > 0 || a.questOn ? -50 : a.cls || a.role ? 0 : 100) + away(a);
function aim(c) {
  c.on = true;
  c.at = c.talk || c.who.filter(inView).sort((a, b) => rank(a) - rank(b))[0] || null;
  c.from = player.yaw;
  if (c.talk && !c.talk.point) { level ??= player.pitch; c.tilt = [player.pitch, innerWidth > innerHeight ? -0.3 : -0.16]; }   // 人往上移，才不會被對話框擋住
  c.by = c.at && away(c.at) > 0.3 ? wrap(yawTo(c.at) - player.yaw) : 0;
  if (Math.abs(c.by) < 0.05) c.by = 0;
  c.spin = c.by ? 0.18 + 0.42 * Math.abs(c.by) / Math.PI : 0;   // 轉得越多花越久，最久 0.6 秒
  c.end = Math.max(c.spin, c.lead) + PAUSE;
  if (!c.talk) for (const a of c.who) a.bubble?.cut();   // 話講到一半就停住
}
// 每一格呼叫一次
export function gazeTick(dt) {
  now += dt;
  if (level !== null && !cue) {   // 說完了：轉回去
    player.pitch += (level - player.pitch) * Math.min(1, dt * 6);
    if (Math.abs(level - player.pitch) < 0.01) level = null;
  }
  while (texts.length && texts[0].at <= now) texts.shift().fn();
  if (!cue) { if (stay) follow(dt); return; }
  const c = cue;
  if (!c.on) aim(c);
  c.t += dt;
  if (c.by && !c.free) { const k = Math.min(1, c.t / c.spin); player.yaw = c.from + c.by * k * k * (3 - 2 * k); }
  if (c.tilt && !c.free) { const k = Math.min(1, c.t / 0.45); player.pitch = c.tilt[0] + (c.tilt[1] - c.tilt[0]) * k * k * (3 - 2 * k); }
  if (c.t < c.end) return;
  cue = null; lastAt = now;
  stay = c.at && !c.free && !c.talk ? { a: c.at, t: STAY, drag: 0 } : null;
  for (const a of c.who) seenAt.set(a, now);
  lagText(() => noGaze(() => { for (const f of c.fns) f(); }), fn => texts.push({ at: now + LAG, fn }));
}
// 他跑開的時候鏡頭跟著看一下；你一走動、或自己轉視角就停
function follow(dt) {
  const a = stay.a;
  if ((stay.t -= dt) <= 0 || state.moving || state.downT > 0 || away(a) < 1 || !inView(a)) { stay = null; return; }
  player.yaw += clamp(wrap(yawTo(a) - player.yaw) * Math.min(1, dt * 7), -2.6 * dt, 2.6 * dt);
}
// 玩家自己在轉視角（手指移動了幾點）：動得夠明顯，就把鏡頭還給他
export function nudge(px) {
  if (!cue) level = null;
  if (cue && (cue.drag += px) > 30) cue.free = true;
  if (stay && (stay.drag += px) > 8) stay = null;
}
export const clock = () => now;                  // 遊戲進行了幾秒（暫停時不走）
export const gazing = () => !!cue;               // 大家正停著等
export const staring = () => !!cue || !!stay;    // 鏡頭正看著某個人
export const settled = () => !cue && now - lastAt > 3.6;   // 剛才的反應演完、判定也出來了，可以跳出別的視窗
