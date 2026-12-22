// 賽錢箱：贊助開發者、留一句話，收到錢之後在客廳電視播出。
//
// 網頁自己沒辦法確認有沒有收到錢，要靠一台收款伺服器。金流的金鑰只能放在那裡，絕對不要寫進這個檔案。
// 伺服器做好後把網址填進 API，它要提供：
//   POST {API}/orders      收到 { amount, message }，建立訂單，回 { id, url }，url 是金流的付款頁
//   GET  {API}/orders/{id} 回 { paid }，金流通知確實收到錢才是 true
//   GET  {API}/messages    回 { messages: ['…'] }，只放已付款、可以公開的留言，新的在前面
const API = '';
const AMOUNTS = [50, 100, 300, 1000];   // 新台幣
const MAX = 60;                          // 留言字數上限（伺服器也要再檢查一次）

import { THREE, state, SFX } from './core.js';
import { tv } from './world.js';
import { openModal, toast } from './ui.js';
import { T, tr, onLang } from './i18n.js';

// 還沒接伺服器時，只有在自己電腦上開才能試走一遍流程；正式網站會說還沒開放
const demo = !API && ['localhost', '127.0.0.1'].includes(location.hostname);
const clean = s => Array.from(String(s).replace(/\s+/g, ' ').trim()).slice(0, MAX).join('');
const $ = id => document.getElementById(id);

async function call(path, body) {
  const r = await fetch(API + path, {
    signal: AbortSignal.timeout?.(15000),
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

// ---------- 視窗 ----------
let draft = '', amount = AMOUNTS[1];
export function openOffer() {
  if (!API && !demo) {
    openModal(`<div class="m-emoji">🪙</div><div class="m-title">${tr('賽錢箱')}</div>` +
      `<div class="m-note">${tr('贊助還沒開放，謝謝你的心意。')}</div><button class="m-btn" data-close>${tr('回到遊戲')}</button>`);
    return;
  }
  openModal(
    `<div class="m-title">${tr('🪙 賽錢箱')}</div>` +
    `<div class="m-note">${tr('這是贊助遊戲開發者的真實付款，不會換到遊戲裡的好處。')}</div>` +
    `<div class="m-amts">${AMOUNTS.map(n => `<button class="m-amt" data-n="${n}">NT$${n}</button>`).join('')}</div>` +
    `<label class="m-sec" for="offer-msg">${tr('想說的話（不想留言就空著）')}</label>` +
    `<textarea id="offer-msg" rows="2" maxlength="${MAX}"></textarea>` +
    `<div class="m-note" id="offer-note">${tr('付款成功後，留言會在客廳電視播出，所有玩家都看得到。')}</div>` +
    `<div class="m-row"><button class="m-btn alt" data-close>${tr('先不要')}</button><button class="m-btn" id="offer-go">${tr('去付款')}</button></div>`);
  const box = $('offer-msg'), go = $('offer-go');
  box.value = draft;
  box.oninput = () => { draft = box.value; };
  box.onblur = () => window.scrollTo(0, 0);   // iPhone 收起鍵盤後，畫面有時會停在被推上去的位置
  const amts = [...document.querySelectorAll('.m-amt')];
  const mark = () => amts.forEach(b => {
    b.classList.toggle('on', +b.dataset.n === amount);
    b.setAttribute('aria-pressed', +b.dataset.n === amount);
  });
  amts.forEach(b => { b.onclick = () => { amount = +b.dataset.n; mark(); }; });
  mark();
  go.onclick = async () => {
    const message = clean(draft);
    go.disabled = true;
    try {
      const o = demo ? { id: 'demo' } : await call('/orders', { amount, message });
      if (!demo && !/^https:\/\//.test(o.url)) throw new Error('付款網址不對');
      if (go.isConnected && state.paused) waitPay(o, message);   // 等的時候已經關掉視窗，就當作不付了
    } catch (e) {
      console.warn('建立訂單失敗：', e);
      go.disabled = false;
      if (go.isConnected) $('offer-note').textContent = tr('現在連不上付款服務，沒有扣款，請稍後再試。');
    }
  };
}

// 付款頁開在新分頁，遊戲進度才不會不見。這裡一直問伺服器收到錢了沒
let timer = 0;
function waitPay(order, message) {
  clearInterval(timer);
  openModal(
    `<div class="m-title">${tr('🪙 賽錢箱')}</div><div class="m-grade">NT$${amount}</div>` +
    `<div class="m-note">${tr(demo ? '測試模式：不會真的付款。' : '付款頁會開在新分頁，付完回到這裡就好。')}</div>` +
    `<a class="m-btn" id="offer-pay" target="_blank" rel="noopener">${tr(demo ? '假裝付款成功' : '打開付款頁')}</a>` +
    `<button class="m-btn alt" data-close>${tr('回到遊戲')}</button>`);
  const pay = $('offer-pay');
  if (demo) { pay.onclick = () => received(message, pay); return; }
  pay.href = order.url;
  const until = Date.now() + 30 * 60000;
  let asking = false;
  timer = setInterval(async () => {
    if (Date.now() > until) { clearInterval(timer); return; }
    if (asking) return;
    asking = true;
    try {
      const { paid } = await call(`/orders/${encodeURIComponent(order.id)}`);
      if (paid === true) { clearInterval(timer); received(message, pay); }
    } catch { /* 一時連不上，下次再問 */ }
    asking = false;
  }, 3000);
}

function received(message, pay) {
  draft = '';
  SFX.good();
  if (message) {
    list = [message, ...list.filter(m => m !== message)];
    at = 0; hold = 0; own = 30;
    draw();
  }
  const text = message ? '📺 收到了，謝謝你！你的留言正在電視上播' : '🪙 收到了，謝謝你的贊助！';
  if (!pay.isConnected || !state.paused) { toast(text); return; }   // 已經回去玩了，不打斷他
  openModal(`<div class="m-emoji">🙏</div><div class="m-title">${tr('謝謝你的贊助')}</div>` +
    `<div class="m-note">${tr(text)}</div><button class="m-btn" data-close>${tr('回到遊戲')}</button>`);
}

// ---------- 電視留言牆 ----------
// 電視開著時輪流播；自己剛付款的那句，電視關著也會先播 30 秒（不算開電視，不會嚇到人）
let list = [], at = 0, hold = 0, own = 0;
const cv = document.createElement('canvas');
cv.width = 1024; cv.height = 560;   // 和電視同樣比例
const g = cv.getContext('2d');
const tex = new THREE.CanvasTexture(cv);
tex.colorSpace = THREE.SRGBColorSpace;
tex.anisotropy = 4;
const wall = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.8), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
wall.position.z = 0.04;
wall.visible = false;
tv.screen.add(wall);

const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';
// 英文整個單字一起換行，中文逐字換行；太長的單字才拆開
function wrap(s, width) {
  const lines = [];
  let line = '';
  for (const w of s.match(/[\x21-\x7e\u00c0-\u024f]+|\s|[^]/gu) || []) {
    if (g.measureText(line + w).width <= width) { line += w; continue; }
    if (line.trim()) lines.push(line.trim());
    line = '';
    for (const c of w.trim()) {
      if (line && g.measureText(line + c).width > width) { lines.push(line); line = ''; }
      line += c;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}
function draw() {
  if (!list.length) return;
  g.fillStyle = '#10213f'; g.fillRect(0, 0, 1024, 560);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fde68a'; g.font = `700 44px ${FONT}`;
  g.fillText(tr('玩家留言'), 512, 52);
  let size = 128, lines;
  do {
    size -= 8;
    g.font = `800 ${size}px ${FONT}`;
    lines = wrap(list[at], 920);
  } while (size > 40 && lines.length * size * 1.25 > 430);
  g.fillStyle = '#ffffff';
  lines.forEach((l, i) => g.fillText(l, 512, 320 + (i - (lines.length - 1) / 2) * size * 1.25));
  tex.needsUpdate = true;
}
onLang(draw);

export function updateWall(dt) {
  own = Math.max(0, own - dt);
  wall.visible = list.length > 0 && (state.tvOn || own > 0);
  if (!wall.visible || own > 0 || list.length < 2) return;
  hold += dt;
  if (hold > 7) { hold = 0; at = (at + 1) % list.length; draw(); }
}

async function load() {
  try {
    const { messages } = await call('/messages');
    const got = messages.filter(m => typeof m === 'string').map(clean).filter(Boolean).slice(0, 50);
    if (own > 0) return;   // 自己的留言正在播，下次再換
    list = got; at = 0; hold = 0;
    draw();
  } catch (e) { console.warn('讀不到留言：', e); }
}
if (API) { load(); setInterval(load, 5 * 60000); }
