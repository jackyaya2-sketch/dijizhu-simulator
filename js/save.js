// 存檔：每 20 秒、每天清晨、離開畫面時，自動存在這支手機（瀏覽器）裡。不需要帳號，也不會傳到別的地方。
// 另外留一份「今天清晨」，遊戲結束時可以回到那個早上。
import { state, player, hooks, clamp, secondDay, homeDay, WARD_RECOVERY, WARD_TIME, RANKS, DEMOTE } from './core.js';
import { setDayNight } from './world.js';
import { FESTS, wearProfile, restoreCharm } from './lore.js';
import { saveWishes, restoreWishes } from './visitors.js';
import { restoreBook } from './home-book.js';
import { readWatch } from './first-watch.js';

const KEY = 'dijizhu-save-v1', DAWN = 'dijizhu-dawn-v1', PREV = 'dijizhu-prev-v1';   // PREV：輸入進度代碼前，原本的那一份
const TOP = ['mana', 'maxMana', 'incense', 'haunt', 'merit', 'rank', 'topRank', 'dayIdx', 'minutes', 'dayCount', 'worshipReady', 'catLeft', 'readLeft', 'streak',
  'companyLeft', 'shrineLeft', 'wardLeft', 'spawnCount', 'codex', 'daily', 'powers', 'powerNo', 'powerBonus', 'doll', 'foes', 'foeDay', 'typhoon', 'lastStorm',
  'inviteUsed', 'inviteDay', 'pcAskDay', 'intro', 'leftGhost', 'nightStart', 'nightGift', 'firstWatch', 'relitChapter', 'thankIncense', 'wardSeconds', 'stolenSmoke', 'wardBlocks', 'wardRecovered', 'wardHits'];
const LORE = ['couplets', 'dreamUsed', 'guard', 'memories', 'ownerNo', 'moved', 'profile', 'offering', 'askedMeal', 'stoveLeft', 'maxV', 'spawnK', 'offerSure', 'offerPlain', 'askN', 'offered', 'incenseDue', 'mealAsk', 'mealT', 'outward'];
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
    wishes: saveWishes(), book: state.book,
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
// 只把已知的任務類型交給標題畫面，不顯示存檔內的任意文字。
export function pendingStart() {
  const s = ok(get(KEY));
  if (s?.top.intro === 'look') return 'look';
  if (['rice', 'carry', 'thanks'].includes(s?.top.intro)) return 'rice';
  if (s?.wishes?.[0]?.wish === 'pc') return 'pc';
  return s?.wishes?.length ? 'wish' : '';
}
// 進度代碼（carry.js）用的：最新的一份、換成代碼裡的那份、換回原本的
export const readable = s => !!ok(s) && Number.isInteger(s.top.rank) && !!RANKS[s.top.rank] && s.top.dayCount >= 1;
export function latest() { saveNow(); const s = get(KEY); return ok(s) ? JSON.stringify(s) : pack(); }
export const prevDay = () => ok(get(PREV))?.top.dayCount || 0;
export function swapIn(s) {
  const now = JSON.stringify(s), old = get(KEY);
  on = false;   // 接下來會重新整理，別讓離開畫面時的存檔又蓋回去
  if (ok(old)) put(PREV, JSON.stringify(old));
  put(KEY, now); put(DAWN, now);
  return ok(get(KEY))?.at === s.at;
}
export function swapBack() { const s = get(PREV); if (ok(s)) { on = false; put(KEY, JSON.stringify(s)); put(DAWN, JSON.stringify(s)); del(PREV); } }
// 存檔讀到一半壞掉：有原本的那份就換回去，沒有才清掉
export function rescue() { if (prevDay()) swapBack(); else clearSave(); }
export function backToDawn() { const s = get(DAWN); if (ok(s)) put(KEY, JSON.stringify(s)); }

export function loadSave() {
  const s = ok(get(KEY));
  if (!s) return false;
  const L = state.lore;
  Object.assign(state, take(s.top, TOP));
  if (state.dayCount !== 1 || state.minutes !== 950 || !['look','rice','carry','thanks'].includes(state.intro)) state.intro = null;
  state.thankIncense = secondDay() && s.top.thankIncense === true;
  const count = (key, max) => !state.intro && Number.isInteger(s.top[key]) ? clamp(s.top[key], 0, max) : 0;
  state.wardSeconds = count('wardSeconds', WARD_TIME);
  state.stolenSmoke = state.wardSeconds ? 0 : count('stolenSmoke', WARD_RECOVERY);
  state.wardBlocks = count('wardBlocks', 9999);
  state.wardHits = state.wardSeconds ? count('wardHits', 3) : 0;
  state.wardPrompt = 0;
  state.wardRecovered = count('wardRecovered', WARD_RECOVERY * 3);
  const firstNight = !state.intro && homeDay() === 1;
  state.firstWatch = firstNight ? readWatch(s.top.firstWatch) : null;
  if (!firstNight || !['child','choose','visitor'].includes(state.nightStart)) state.nightStart = null;
  if (!firstNight || !['guard','wall'].includes(state.nightGift)) state.nightGift = null;
  // 功德門檻後來加高五成：舊存檔的功德照比例換算，位階才不會一打開就掉
  if (!s.mk) state.merit = Math.max(Math.round(state.merit * 1.5), RANKS[state.rank].at - (state.rank ? DEMOTE : 0));
  Object.assign(L, take(s.lore, LORE));
  L.festival = FESTS.find(f => f.name === s.lore.festival) || null;
  state.tao.done = s.tao || {}; state.tao.last = s.taoLast || null;
  Object.assign(state.story, s.story, { scene: null });
  restoreBook(s.book);
  Object.assign(state.tales, s.tales);
  if (state.typhoon) { state.typhoon.on = false; state.typhoon.dark = false; }   // 風雨會照時間再開始
  if (Array.isArray(s.me)) [player.x, player.z, player.yaw] = s.me;
  state.haunt = clamp(state.haunt, 0, 99); state.incense = clamp(state.incense, 1, 100);
  state.isNight = state.minutes >= 1110 || state.minutes < 360;
  setDayNight(state.isNight, true);
  if (L.ownerNo > 1 || L.profile !== 'office') wearProfile();
  if (s.lore.charm) restoreCharm();
  if (!state.intro) restoreWishes(s.wishes);
  // 尚未接下照片委託就關頁，回來時請這位訪客再敲一次門。已接的由 restoreWishes 接手。
  if (state.firstWatch?.phase === 'photo' && state.firstWatch.left > 45 && !state.nightStart &&
      state.book.wishes < 2 && !state.visitors.some(v => v.wish === 'pc')) {
    state.nightStart = 'visitor';
    state.spawnT = 2;
  }
  hooks.hud();
  return true;
}
addEventListener('pagehide', () => saveNow());
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
// 遊戲結束：目前的進度收掉，只留清晨那一份
hooks.gameOver = (old => kind => { del(KEY); on = false; old(kind); })(hooks.gameOver);
window.__save = { saveNow, loadSave, clearSave, startSaving };
