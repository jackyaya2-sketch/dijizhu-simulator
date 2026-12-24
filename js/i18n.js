// 語言切換。程式裡的字照樣寫中文，英文都放在 en.js，用中文原句對照。
//   固定的句子：直接寫中文就好，顯示時由 show / tr 換成目前的語言
//   有變數的句子：寫成 T`把${x}放回原位`，en.js 裡對應的是 '把{0}放回原位'
import EN from './en.js';

export const LANGS = { zh: ['繁體中文', '開始遊戲'], en: ['English', 'Start game'] };
let lang = null;
try { lang = localStorage.getItem('lang'); } catch { /* 有些瀏覽器不給存 */ }
if (!LANGS[lang]) lang = /^zh/i.test(navigator.language) ? 'zh' : 'en';   // 第一次玩，先猜他的手機用什麼語言
export const getLang = () => lang;

const missed = new Set();
function look(s) {
  if (lang !== 'en') return s;
  if (EN[s] !== undefined) return EN[s];
  if (/[\u3400-\u9fff]/.test(s) && !missed.has(s)) { missed.add(s); console.warn('en.js 還缺這句英文：', s); }
  return s;
}
// 有變數的句子先記著，要顯示時才組成文字，所以切換語言後也會跟著換
class Msg {
  constructor(parts, vals) {
    this.key = parts.reduce((s, p, i) => `${s}{${i - 1}}${p}`);
    this.vals = vals;
  }
  toString() { return look(this.key).replace(/\{(\d)\}/g, (_, i) => tr(this.vals[i])); }
}
export const T = (parts, ...vals) => new Msg(parts, vals);
export const tr = m => (typeof m === 'string' ? look(m) : String(m));

// 把文字放到畫面上並記住原句，切換語言時會自動重寫。HTML 裡寫死的字加上 data-t 也算
export function show(el, m) {
  el.msg = m;
  if (el.dataset.t === undefined) el.dataset.t = '';
  const s = tr(m);
  if (el.textContent !== s) el.textContent = s;
}

const watchers = [];
export const onLang = fn => watchers.push(fn);   // 切換語言後要另外重畫的東西
export function setLang(l) {
  lang = l;
  try { localStorage.setItem('lang', l); } catch { /* 有些瀏覽器不給存 */ }
  document.documentElement.lang = l === 'en' ? 'en' : 'zh-Hant';
  document.title = tr('我愛雞腿｜地基主模擬器');
  for (const el of document.querySelectorAll('[data-t]')) show(el, el.msg ?? el.textContent);
  for (const el of document.querySelectorAll('[title]')) { el.tip = el.tip || el.title; el.title = tr(el.tip); }
  for (const fn of watchers) fn();
}

// 同一句話，英文字母數大約是中文字數的三倍。打字和停留時間照這個調，兩種語言的節奏才會一樣
export const pace = () => (lang === 'en' ? 3 : 1);
// 泡泡逐字打到第 n 個字。英文一次出現一整個單字，才不會打到一半跳到下一行
export function typed(s, n) {
  if (n > 0 && n < s.length && lang === 'en') { const k = s.indexOf(' ', n); n = k < 0 ? s.length : k; }
  return s.slice(0, n);
}
