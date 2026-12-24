// 進度代碼：把存檔壓成一串字，貼到別的手機或瀏覽器接著玩。不經過任何伺服器。
// 代碼＝JT1 + Z（有壓縮）或 P（沒壓縮）+ 4 碼長度 + 6 碼檢查碼 + 內容。長度和檢查碼用來發現漏貼、貼壞
import { state, SFX, hooks } from './core.js';
import { openModal, carry } from './ui.js';
import { T, tr } from './i18n.js';
import EN from './en.js';
import { latest, swapIn, swapBack, prevDay, savedDay, readable } from './save.js';

const $ = id => document.getElementById(id);
const hash = (s, seed = 0) => {   // 53 位元的雜湊，只用來認句子、檢查有沒有貼壞
  let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed;
  for (const x of typeof s === 'string' ? [...s].map(c => c.codePointAt(0)) : s) { a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
};
const short = (n, len) => n.toString(36).padStart(len, '0').slice(-len);
// 說過的話很長，但每一句遊戲裡本來就有：代碼裡只放編號，讀的時候再換回來
const idOf = s => `~${short(hash(s), 6)}`;
let lines = null;
const lineOf = id => { lines ||= new Map(Object.keys(EN).map(s => [idOf(s), s])); return lines.get(id); };
const swapLog = (s, fn) => { for (const e of s.story?.log || []) { e.w = fn(e.w); e.l = e.l.map(fn); } return s; };

const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const b64 = u => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

export async function makeCode() {
  const s = swapLog(JSON.parse(latest()), x => (EN[x] !== undefined && lineOf(idOf(x)) === x ? idOf(x) : x));
  let u = new TextEncoder().encode(JSON.stringify(s)), kind = 'P';
  try { u = await through(u, new CompressionStream('deflate-raw')); kind = 'Z'; } catch { /* 舊手機不會壓縮：代碼長一點而已 */ }
  const body = b64(u);
  return `JT1${kind}${short(body.length, 4)}${short(hash(body, 7), 6)}${body}`;
}

// 代碼可能是別人給的，不能相信內容：只收數字、是非和不含網頁語法的短字
function clean(o, deep = 0, n = { left: 6000 }) {
  if (deep > 8 || --n.left < 0) return false;
  if (o === null || typeof o === 'boolean') return true;
  if (typeof o === 'number') return Number.isFinite(o);
  if (typeof o === 'string') return o.length <= 300 && !/[<>&"`]/.test(o);
  return Object.entries(o).every(([k, v]) => !/^(__proto__|constructor|prototype)$/.test(k) && !/[<>&"`]/.test(k) && clean(v, deep + 1, n));
}
const BAD = { none: '這不是進度代碼，請整串複製再貼一次。', cut: '代碼不完整，可能漏貼了一段。請整串複製再貼一次。', old: '這支手機的瀏覽器太舊，讀不了這個代碼。請更新瀏覽器再試。' };
export async function readCode(text) {   // 前後多貼了別的字、中間斷行都沒關係
  const t = String(text).slice(0, 60000).replace(/\s+/g, ''), at = t.search(/JT1[ZP][0-9a-z]{10}/);
  if (at < 0) return { bad: BAD.none };
  const len = parseInt(t.substr(at + 4, 4), 36), body = t.substr(at + 14, len);
  if (body.length !== len || short(hash(body, 7), 6) !== t.substr(at + 8, 6)) return { bad: BAD.cut };
  if (t[at + 3] === 'Z' && typeof DecompressionStream === 'undefined') return { bad: BAD.old };
  try {
    let u = unb64(body);
    if (t[at + 3] === 'Z') u = await through(u, new DecompressionStream('deflate-raw'));
    if (u.length > 200000) return { bad: BAD.none };
    const s = JSON.parse(new TextDecoder().decode(u));
    if (!clean(s)) return { bad: BAD.none };
    swapLog(s, x => (x[0] === '~' ? lineOf(x) || '……' : x));
    return readable(s) ? { day: s.top.dayCount, save: s } : { bad: BAD.none };
  } catch { return { bad: BAD.none }; }
}

async function showCode() {
  const code = await makeCode();
  openModal(`<div class="m-title">${tr('📤 進度代碼')}</div><div class="m-note">${T`這是第 ${JSON.parse(latest()).top.dayCount} 天的進度。複製後傳給自己，在另一支手機的標題畫面按「進度代碼」貼上，就能接著玩。`}</div>` +
    `<textarea class="m-code" id="code-box" rows="4" readonly>${code}</textarea>` +
    `<button class="m-btn" id="code-copy">${tr('📋 複製代碼')}</button><div class="m-note" id="code-note">${tr('代碼只記得現在的進度。之後又玩了，要重新複製一次。')}</div>` +
    `<button class="m-btn alt" data-close>${tr('關閉')}</button>`);
  $('code-copy').onclick = async () => {
    const box = $('code-box');
    let ok = false;
    try { await navigator.clipboard.writeText(code); ok = true; } catch {
      box.focus(); box.select(); box.setSelectionRange(0, code.length);
      try { ok = document.execCommand('copy'); } catch { /* 不給複製 */ }
    }
    $('code-note').textContent = tr(ok ? '✅ 複製好了，去貼給自己吧' : '這個瀏覽器不讓我複製。請長按上面的代碼，選「全選」再「拷貝」。');
    if (ok) SFX.good();
  };
}

function enterCode(onBack) {   // onBack：從標題畫面來的，關掉要回標題
  openModal(`<div class="m-title">${tr('📥 輸入進度代碼')}</div><div class="m-note">${tr('把另一支手機複製的代碼整串貼在這裡。')}</div>` +
    `<textarea class="m-code" id="code-box" rows="4" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="JT1…" aria-label="${tr('進度代碼')}"></textarea>` +
    `<div class="m-note" id="code-note"></div><button class="m-btn" id="code-go">${tr('讀取代碼')}</button><button class="m-btn alt" data-close>${tr('關閉')}</button>`, onBack);
  let got = null;
  const box = $('code-box'), go = $('code-go'), note = $('code-note');
  box.oninput = () => { got = null; go.textContent = tr('讀取代碼'); note.textContent = ''; };
  go.onclick = async () => {
    if (got) {
      if (swapIn(got.save)) { go.disabled = true; location.reload(); } else note.textContent = tr('這個瀏覽器不讓遊戲存檔，沒辦法接著玩。請關掉無痕模式再試。');
      return;
    }
    const r = await readCode(box.value);
    if (r.bad) { SFX.bad(); note.textContent = tr(r.bad); return; }
    got = r; SFX.good();
    const mine = savedDay();
    note.textContent = String(mine ? T`代碼是第 ${r.day} 天的進度，會換掉這裡第 ${mine} 天的進度。` : T`代碼是第 ${r.day} 天的進度。`);
    go.textContent = tr('換成這份進度，開始玩');
  };
}

carry.enter = enterCode;
carry.html = () => {
  const old = prevDay();
  return `<div class="m-sec">${tr('進度')}</div><ul class="m-list"><li>${tr('遊戲會自動存在這支手機的這個瀏覽器裡。要換手機或換瀏覽器，用進度代碼帶過去。')}</li></ul>` +
    `<div class="m-tabs"><button class="m-tab" id="carry-out">${tr('📤 複製代碼')}</button><button class="m-tab" id="carry-in">${tr('📥 輸入代碼')}</button></div>` +
    (old ? `<button class="m-btn alt" id="carry-back">${T`↩️ 換回輸入代碼前，第 ${old} 天的進度`}</button>` : '');
};
carry.wire = () => {
  $('carry-out').onclick = showCode;
  $('carry-in').onclick = () => enterCode();
  const b = $('carry-back');
  if (b) b.onclick = () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = tr('再按一次就換回去，現在的進度會被換掉'); return; } swapBack(); location.reload(); };
};
window.__carry = { makeCode, readCode };
