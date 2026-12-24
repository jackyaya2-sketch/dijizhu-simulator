// 存檔：每 20 秒、每天清晨、離開畫面時，自動存在這支手機（瀏覽器）裡。不需要帳號，也不會傳到別的地方。
// 另外留一份「今天清晨」，遊戲結束時可以回到那個早上。
import { state, player, hooks, clamp, RANKS, DEMOTE } from './core.js';
import { setDayNight } from './world.js';
import { FESTS, wearProfile, restoreCharm } from './lore.js';

const KEY = 'dijizhu-save-v1', DAWN = 'dijizhu-dawn-v1';
const TOP = ['mana', 'maxMana', 'incense', 'haunt', 'merit', 'rank', 'topRank', 'dayIdx', 'minutes', 'dayCount', 'worshipReady', 'catLeft', 'readLeft', 'streak',
  'companyLeft', 'shrineLeft', 'wardLeft', 'spawnCount', 'codex', 'daily', 'powers', 'powerNo', 'powerBonus', 'doll', 'foes', 'foeDay', 'typhoon', 'lastStorm',
  'inviteUsed', 'inviteDay', 'pcAskDay'];
const LORE = ['couplets', 'dreamUsed', 'guard', 'memories', 'ownerNo', 'moved', 'profile', 'offering', 'askedMeal', 'stoveLeft', 'maxV', 'spawnK', 'offerSure', 'offered', 'incenseDue', 'mealAsk', 'mealT', 'outward'];
const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 有些瀏覽器不給存，照樣能玩 */ } };
const del = k => { try { localStorage.removeItem(k); } catch { /* 同上 */ } };
const take = (from, keys) => Object.fromEntries(keys.filter(k => from[k] !== undefined).map(k => [k, from[k]]));

let on = false, t = 0;
function pack() {
  const L = state.lore;
  return JSON.stringify({
    v: 1, mk: 2, at: Date.now(), top: take(state, TOP), lore: { ...take(L, LORE), festival: L.festival?.name || null, charm: !!L.charm },
    tao: state.tao.done, taoLast: state.tao.last, story: { ...state.story, scene: null }, tales: state.tales, me: [player.x, player.z, player.yaw],
  });
}
// 主線演到一半不存：讀回來時從那一段的開頭再演一次
const busy = () => !on || state.gameOver || state.story.scene || state.lockIn || state.movingOut;
export function saveNow(dawn = false) {
  if (busy()) return;
  const s = pack();
  put(KEY, s); t = 0;
  if (dawn) put(DAWN, s);
}
export function saveTick(dt) { if ((t += dt) >= 20) { t = 0; saveNow(); } }
export const startSaving = () => { on = true; };
export function clearSave() { del(KEY); del(DAWN); }
const ok = s => s && s.v === 1 && s.top && s.lore && s.story && s.tales && Number.isFinite(s.top.dayCount) && Number.isFinite(s.top.minutes) ? s : null;
export const savedDay = (dawn = false) => ok(get(dawn ? DAWN : KEY))?.top.dayCount || 0;
export function backToDawn() { const s = get(DAWN); if (ok(s)) put(KEY, JSON.stringify(s)); }

export function loadSave() {
  const s = ok(get(KEY));
  if (!s) return false;
  const L = state.lore;
  Object.assign(state, take(s.top, TOP));
  // 功德門檻後來加高五成：舊存檔的功德照比例換算，位階才不會一打開就掉
  if (!s.mk) state.merit = Math.max(Math.round(state.merit * 1.5), RANKS[state.rank].at - (state.rank ? DEMOTE : 0));
  Object.assign(L, take(s.lore, LORE));
  L.festival = FESTS.find(f => f.name === s.lore.festival) || null;
  state.tao.done = s.tao || {}; state.tao.last = s.taoLast || null;
  Object.assign(state.story, s.story, { scene: null });
  Object.assign(state.tales, s.tales);
  if (state.typhoon) { state.typhoon.on = false; state.typhoon.dark = false; }   // 風雨會照時間再開始
  if (Array.isArray(s.me)) [player.x, player.z, player.yaw] = s.me;
  state.haunt = clamp(state.haunt, 0, 99); state.incense = clamp(state.incense, 1, 100);
  state.isNight = state.minutes >= 1110 || state.minutes < 360;
  setDayNight(state.isNight, true);
  if (L.ownerNo > 1 || L.profile !== 'office') wearProfile();
  if (s.lore.charm) restoreCharm();
  hooks.hud();
  return true;
}
addEventListener('pagehide', () => saveNow());
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
// 遊戲結束：目前的進度收掉，只留清晨那一份
hooks.gameOver = (old => kind => { del(KEY); on = false; old(kind); })(hooks.gameOver);
window.__save = { saveNow, loadSave, clearSave, startSaving };
