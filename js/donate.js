// 賽錢箱：贊助開發者、留一句話，收到錢之後在客廳電視播出。
//
// 有幾條付款的路，哪條開了就顯示哪條，都沒開遊戲會說「還沒開放」：
//   國內：vocus 方格子（LINE Pay）。去 vocus 付款，SERVER 那台伺服器收到 vocus 的通知信後，這裡跳出格子讓他留言。
//         開了沒是伺服器說了算：伺服器填了 vocus 的贊助連結 = 開
//         藍新金流（LINE Pay、Apple Pay、信用卡…），vocus 沒開時才會用到，也是走 SERVER（程式在 donate-server 資料夾）。
//         金鑰還沒填 = 沒開；測試站 = 只有網址加上 ?paytest 的人看得到；正式收款 = 所有人都看得到
//   國外：Ko-fi（PayPal），把自己的 Ko-fi 頁面網址填進 KOFI_PAGE 就開了
// 中文玩家預設走國內，英文玩家預設走國外，視窗下面有一行字可以換。
// 網頁自己沒辦法確認有沒有收到錢，要靠收款伺服器。金流的金鑰只能放在那裡，絕對不要寫進這個檔案。
//
// 留言播 24 小時，金額高的先播（伺服器排好順序）；樣式和每次播幾秒看金額，在 tvstyles.js。
const SERVER = 'https://dijizhu-donate.jackyaya2.workers.dev';
const KOFI_PAGE = 'https://ko-fi.com/digizhu';
const AMOUNTS = [50, 100, 300, 1000];   // 新台幣，要和伺服器裡的一樣
const CUSTOM = [1001, 20000];            // 自填金額的最低和最高，要和伺服器裡的一樣

import { THREE, state, player, SFX, dist2 } from './core.js';
import { tv, POI, losClear } from './world.js';
import { openModal, toast, dialog } from './ui.js';
import { T, tr, onLang, getLang } from './i18n.js';
import { W, H, LIMIT, NAME, TIERS, tierOf, units, cut, paint, rays, dust } from './tvstyles.js';

// 在自己電腦上開遊戲時不會連上面那台正式的收款伺服器（它只認正式網站），賽錢箱會變成不收錢的試玩版。
// 要連本機的測試伺服器，在網址後面加 ?server=…&kofi=…
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const test = local ? new URLSearchParams(location.search) : null;
const origin = u => { try { return new URL(u).origin; } catch { return ''; } };
// 伺服器一定要是 https（只有在自己電腦上測試時可以連這台電腦）
const okServer = u => /^https:\/\/[^/]+$/.test(u) || (local && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u));
const API = [((local ? test.get('server') : SERVER) || '').replace(/\/+$/, '')].find(okServer) || '';
const KOFI = [test?.get('kofi') ?? KOFI_PAGE].find(u => /^https:\/\/ko-fi\.com\/[\w.-]+\/?$/i.test(u)) || '';
// 兩條路都還沒接時，只有在自己電腦上開才能試走一遍流程；正式網站會說還沒開放
const demo = !API && !KOFI && local;
const clean = s => String(s).replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim();
// 電視上的兩行字：留言和署名。只留名字的，就播一句感謝他的話
const lines = ({ text, name }) => (text ? [text, name ? tr(T`—— ${name} 敬贈`) : ''] : [tr(T`感謝 ${name} 贊助`), null]);
const put = (g, tier, m, flat) => { const [s, by] = lines(m); paint(g, tier, s, tr('玩家留言'), by, flat); };
const same = (a, b) => a.text === b.text && a.name === b.name;
const $ = id => document.getElementById(id);
const TOP = TIERS.length - 1;   // 最高級：神明賜福，自填金額都是這一級
// 國內這條路開了沒：live 正式收款、test 藍新測試站、空的是還沒開。測試站只給自己人試，一般玩家看不到
let mode = '';
let vocus = '';       // vocus 的贊助連結，空的是還沒開
let kofiTv = false;   // Ko-fi 的留言會不會上電視：伺服器填了 Ko-fi 驗證碼才會，沒填就不要跟玩家說會播
const tryTest = local || new URLSearchParams(location.search).has('paytest');
const canPay = () => demo || mode === 'live' || (mode === 'test' && tryTest);
const inTaiwan = () => !!vocus || canPay();
async function ask() {
  try {
    const s = await call('/');
    vocus = /^https:\/\/vocus\.cc\/pay\/donate\/[\w@.-]+(\?[\w=&]*)?$/.test(s.vocus) ? s.vocus : '';
    mode = s.newebpay || '';
    kofiTv = !!s.kofi;
  } catch (e) { console.warn('問不到收款伺服器：', e); }
}

async function call(path, body) {
  const r = await fetch(API + path, {
    signal: AbortSignal.timeout?.(15000),
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!r.ok) {
    const e = new Error(`HTTP ${r.status}`);
    e.code = (await r.json().catch(() => ({}))).error;   // 伺服器講的原因，例如 message_blocked
    throw e;
  }
  return r.json();
}

// ---------- 視窗 ----------
let draft = '', signer = '', amount = AMOUNTS[1];
let byHand = false, custom = '';   // 是不是選了自填，和自己填的金額
let way = '';   // 玩家自己換過付款的路，就照他選的
const SWAP = 'border:0;background:none;color:#fde68a;font:inherit;font-size:13px;text-decoration:underline;cursor:pointer';
// 兩條路都有開，才在視窗最下面放一行可以換的字
const swap = (text, inline) => (inTaiwan() && KOFI
  ? `<button id="offer-swap" style="${SWAP};${inline ? 'display:inline;padding:0 6px' : 'display:block;margin:8px auto 0;padding:4px 6px'}">${tr(text)}</button>` : '');
function onSwap(to) {
  const b = $('offer-swap');
  if (b) b.onclick = () => { way = to; showOffer(); };
}

// ending：主線剛演完時傳進結局的名字，視窗最上面會先謝謝他玩到最後
let thanks = '';
const head = () => (thanks ? `<div class="m-title">${tr(T`🏮 結局・${thanks}`)}</div><div class="m-note"><b>${tr('謝謝你玩到最後！')}</b><br>${tr('這個故事免費給大家玩。喜歡的話，可以請開發者吃一支雞腿 🍗，支持我們寫下一個故事。')}</div>`
  : `<div class="m-title">${tr('🪙 賽錢箱')}</div>`);
const back = () => tr(thanks ? '先不用，繼續守這個家' : '回到遊戲');
export function openOffer(ending = '') {
  thanks = ending;
  showOffer();
  if (!ending) return;
  const m = $('modal-body');   // 剛剛還在連點看對話，先擋一下，免得不小心點開付款頁
  m.style.pointerEvents = 'none'; setTimeout(() => { m.style.pointerEvents = ''; }, 700);
}
function showOffer() {
  // 還不知道國內的路開了沒（例如一開始網路不順）：再問一次。主線剛演完時問到了就馬上換過去，不然下次按就有了
  if (API && !inTaiwan()) ask().then(() => { if (thanks && inTaiwan() && !way && $('modal').classList.contains('show') && $('offer-kofi')) showOffer(); });
  if (!inTaiwan() && !KOFI) {
    openModal(`<div class="m-emoji">🪙</div><div class="m-title">${tr('賽錢箱')}</div>` +
      `<div class="m-note">${tr('贊助還沒開放，謝謝你的心意。')}</div><button class="m-btn" data-close>${tr('回到遊戲')}</button>`);
    return;
  }
  const kofi = KOFI && (!inTaiwan() || (way || (getLang() === 'en' ? 'kofi' : 'tw')) === 'kofi');
  if (kofi) openKofi(); else if (vocus) openTip(); else openPay();
}

// 賽錢箱旁邊的留言板：說明留言怎麼上電視。哪條付款的路有開，就照那條路實際的做法寫
export function openBoard() {
  // 進遊戲時沒問到伺服器（例如網路不順），再問一次，問到了就把說明補齊
  if (API && !inTaiwan()) ask().then(() => { if (inTaiwan() && $('board-offer')) openBoard(); });
  const how = ['走到旁邊的賽錢箱按「投錢」，會打開付款頁。這是真的付款，用來支持遊戲開發者。'];
  if (vocus) how.push('<b>在台灣</b>：用 LINE Pay 付款，NT$100 起。付完回到遊戲，會跳出格子讓你寫一句話和署名，送出後馬上上電視。');
  else if (canPay()) how.push('<b>在台灣</b>：先寫好想說的話再去付款，付款成功後馬上上電視。');
  if (KOFI) {
    how.push(kofiTv ? '<b>在國外</b>：用 PayPal 從 Ko-fi 贊助。把話寫在 Ko-fi 上並選公開，過幾分鐘會上電視。'
      : '<b>在國外</b>：可以用 PayPal 從 Ko-fi 贊助，但這條路的留言目前還不會上電視。');
  }
  how.push('不想留言也可以，只贊助就好。');
  const from = vocus && !kofiTv ? 1 : 0;   // vocus 最少 NT$100，拿不到的最低那一級就不列出來
  const price = i => {
    const { min } = TIERS[i], next = TIERS[i + 1]?.min;
    return !next ? T`超過 NT$${min - 1}` : next - min > 1 ? T`NT$${min} 起` : `NT$${min}`;
  };
  const looks = TIERS.map((t, i) => (i < from ? '' :
    `<div><canvas data-tier="${i}" width="${W * 0.4}" height="${H * 0.4}"></canvas><b>${price(i)}</b><span>${T`${t.name}：每次播 ${t.sec} 秒`}</span></div>`));
  const part = (name, lines) => `<div class="m-sec">${tr(name)}</div><ul class="m-list">${lines.map(s => `<li>${tr(s)}</li>`).join('')}</ul>`;
  openModal(
    `<div class="m-title">${tr('📋 留言板')}</div>` +
    part('怎麼留言', how) +
    part('怎麼播', [
      '留言會在所有玩家的客廳電視輪流播 24 小時。金額高的先播，同金額的話新的先播。',
      '留言最多 40 字，署名最多 10 字，英文字母兩個算一個字。有網址或難聽的字會請你改掉再送。',
      '可以只寫名字，電視會播「感謝某某贊助」。',
      '金額只決定電視上的樣式和每次播幾秒，不會換到遊戲裡的好處。',
    ]) +
    `<div class="m-sec">${tr('電視樣式')}</div><div class="m-tiers">${looks.join('')}</div>` +
    `<div class="m-foot"><div class="m-row"><button class="m-btn alt" data-close>${tr('知道了')}</button><button class="m-btn" id="board-offer">${tr('打開賽錢箱')}</button></div></div>`);
  $('modal-body').scrollTop = 0;
  for (const c of document.querySelectorAll('[data-tier]')) {
    const k = c.getContext('2d');
    k.scale(0.4, 0.4);
    put(k, +c.dataset.tier, { text: tr('你的留言'), name: tr('你的名字') }, true);
  }
  $('board-offer').onclick = () => openOffer();
}

// 國外：打開 Ko-fi 的頁面，金額和留言都在那邊填。這裡沒辦法知道他付了沒，所以不會跳感謝視窗
function openKofi() {
  openModal(
    head() +
    `<div class="m-note">${tr('這是贊助遊戲開發者的真實付款，不會換到遊戲裡的好處。')}</div>` +
    `<div class="m-note">${tr(kofiTv
      ? 'Ko-fi 會開在新分頁，可以用 PayPal 或信用卡付款。想說的話請寫在 Ko-fi 上並選公開，過幾分鐘會在客廳電視輪流播 24 小時，金額高的先播。最多 40 字（英文字母兩個算一個字），超過會截斷。'
      : 'Ko-fi 會開在新分頁，可以用 PayPal 或信用卡付款。')}</div>` +
    `<a class="m-btn" id="offer-kofi" target="_blank" rel="noopener" href="${KOFI}">${tr('打開 Ko-fi')}</a>` +
    `<button class="m-btn alt" data-close>${back()}</button>` + swap(vocus ? '人在台灣？改用 LINE Pay 贊助' : '人在台灣？改用新台幣付款'));
  $('offer-kofi').onclick = () => { fast = Date.now() + 15 * 60000; };   // 接下來十五分鐘勤一點去拿新留言
  onSwap('tw');
}

// 國內：到 vocus 用 LINE Pay 付款，付完回來在這裡留言
function openTip() {
  openModal(
    head() +
    `<div class="m-note">${tr('這是贊助遊戲開發者的真實付款，不會換到遊戲裡的好處。')}</div>` +
    `<div class="m-note" id="offer-note">${tr('用 LINE Pay 付款，NT$100 起，金額在贊助頁選。姓名和 Email 是開發票用的。')}<br><b>${tr('付完回到這裡，會跳出格子讓你留一句話，在客廳電視播 24 小時。')}</b></div>` +
    `<a class="m-btn" id="offer-tip" target="_blank" rel="noopener" href="${vocus}">${tr('打開贊助頁')}</a>` +
    `<button class="m-btn alt" data-close>${back()}</button>` + swap('人在國外？改用 PayPal 贊助'));
  $('offer-tip').onclick = () => {
    startTip();
    $('offer-note').textContent = tr('贊助頁開在新分頁了。付完款回到這裡，幾秒後就會跳出留言格。請不要關掉遊戲。');
  };
  onSwap('kofi');
}

// 編號在這裡隨機取，並且先存起來：有些手機打開付款頁時會把遊戲頁整個換掉，回來才接得上
const TIP_KEY = 'tip';
let tip = null, tipAsk = false, saying = false;
try { tip = JSON.parse(localStorage.getItem(TIP_KEY)); } catch { /* 有些瀏覽器不給存 */ }
if (!tip || !/^vc[0-9a-f]{18}$/.test(tip.id) || !(Date.now() - tip.at < 86400000)) tip = null;
function keepTip(t) {
  tip = t;
  try { if (t) localStorage.setItem(TIP_KEY, JSON.stringify({ id: t.id, at: t.at })); else localStorage.removeItem(TIP_KEY); } catch { /* 有些瀏覽器不給存 */ }
}
function startTip() {
  // 上一次按了還沒付款，就沿用同一個編號
  const id = tip && !tip.sum ? tip.id : `vc${[...crypto.getRandomValues(new Uint8Array(9))].map(b => b.toString(16).padStart(2, '0')).join('')}`;
  keepTip({ id, at: Date.now() });
  tellTip();
}
// keepalive：畫面馬上會切到付款頁，也要把這一筆送完
const tellTip = () => fetch(`${API}/tips`, { method: 'POST', keepalive: true, body: JSON.stringify({ id: tip.id, lang: getLang() }) })
  .catch(e => console.warn('贊助還沒登記到，等一下會再試：', e));

// 問伺服器收到錢了沒。按下贊助後一小時內一直問；更久以前按的，打開遊戲時問一次就好
async function checkTip() {
  if (!tip || tip.sum || tipAsk) return;
  tipAsk = true;
  const me = tip;
  try {
    const s = await call(`/tips/${me.id}`);
    if (tip !== me) { /* 問到一半又重新按了贊助 */ }
    else if (s.said) keepTip(null);
    else if (s.paid === true && s.amount > 0) me.sum = s.amount;
  } catch (e) {
    if (e.code === 'not_found' && tip === me && Date.now() - me.at < 3600000) tellTip();
  }
  tipAsk = false;
  offerSay();
}
// 收到錢了就跳出留言格。玩家正在看別的視窗或對話時不去蓋掉，等他看完
function offerSay() {
  if (!tip?.sum || saying || state.gameOver || dialog.active || (state.paused && !$('offer-tip')?.isConnected)) return;
  openSay();
}
if (API) {
  checkTip();
  setInterval(() => { if (tip?.sum) offerSay(); else if (tip && !document.hidden && Date.now() - tip.at < 3600000) checkTip(); }, 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkTip(); });
}

const LOOK = `<div><canvas id="offer-look" width="${W}" height="${H}"></canvas><div class="m-note" id="offer-air"></div></div>`;
const say = (label, rows) => `<label class="m-sec" for="offer-msg">${tr(label)}<span id="offer-count"></span></label><textarea id="offer-msg" rows="${rows}" maxlength="${LIMIT * 2}"></textarea>` +
  `<input id="offer-name" type="text" autocomplete="off" maxlength="${NAME * 2}" placeholder="${tr('署名（可以不填，最多 10 字）')}" aria-label="${tr('署名')}">`;
// 留言框：邊打邊檢查長度。changed 是每次改完要做的事
function wireMessage(changed) {
  const wire = (box, max, now, keep) => {
    // 用注音、拼音選字的途中不能去動輸入框，等字選好了才檢查有沒有超過
    const typed = e => {
      if (!e.isComposing) {
        const s = cut(box.value, max);
        if (s !== box.value) box.value = s;
      }
      keep(box.value);
      changed();
    };
    box.value = now;
    box.oninput = typed;
    box.addEventListener('compositionend', typed);
    box.onblur = () => window.scrollTo(0, 0);   // iPhone 收起鍵盤後，畫面有時會停在被推上去的位置
  };
  wire($('offer-msg'), LIMIT, draft, s => { draft = s; });
  wire($('offer-name'), NAME, signer, s => { signer = s; });
}
// 現在填好的內容。填到一半的字太長也先切好，送出去才不會被退
const filled = () => ({ text: cut(clean(draft)), name: cut(clean(signer), NAME) });
let wait = 0;
function preview(tier) {
  const look = $('offer-look').getContext('2d');
  $('offer-air').textContent = T`${TIERS[tier].name}：每次播 ${TIERS[tier].sec} 秒`;
  $('offer-count').textContent = `${units(clean(draft))}/${LIMIT}`;
  cancelAnimationFrame(wait);
  wait = requestAnimationFrame(() => { const m = filled(); put(look, tier, m.text || m.name ? m : { text: tr('你的留言'), name: '' }, true); });
}

const BAD = ['message_blocked', 'name_blocked'];
function openSay() {
  const { id, sum } = tip, tier = tierOf(sum);
  saying = true;
  draft = signer = '';
  SFX.good();
  openModal(
    `<div class="m-title">${tr('🙏 謝謝你的贊助')}</div><div class="m-note"><b>NT$${sum}</b>　${tr('想在電視上說什麼？')}</div>` +
    `<div class="m-offer">${LOOK}<div>${say('最多 40 字（英文字母兩個算一個字）', innerHeight < 460 ? 2 : 3)}</div></div>` +
    `<div class="m-note" id="offer-note">${tr('會在所有玩家的客廳電視輪流播 24 小時，金額高的先播。')}</div>` +
    `<div class="m-foot"><div class="m-row"><button class="m-btn alt" data-close>${tr('不留言')}</button><button class="m-btn" id="offer-go">${tr('送上電視')}</button></div></div>`,
    () => { saying = false; draft = signer = ''; keepTip(null); });
  const go = $('offer-go');
  let busy = false;
  const show = () => { preview(tier); const m = filled(); go.disabled = busy || !(m.text || m.name); };
  wireMessage(show);
  show();
  const done = text => {
    $('modal').className = ''; state.paused = false;
    saying = false; draft = signer = '';
    keepTip(null);
    toast(text);
  };
  go.onclick = async () => {
    const m = filled();
    if (busy || !(m.text || m.name)) return;
    busy = true; go.disabled = true;
    try {
      await call(`/tips/${id}`, { message: m.text, name: m.name });
      if (go.isConnected && saying) { airMine(m, tier); done('📺 收到了，謝謝你！你的留言正在電視上播'); }
    } catch (e) {
      console.warn('留言送不出去：', e);
      if (!go.isConnected || !saying) return;
      if (e.code === 'cannot_say') { done('這筆贊助已經留過言了，謝謝你！'); return; }
      $('offer-note').textContent = tr(BAD.includes(e.code) ? '留言或署名裡有不能播出的字或網址，請改一下再送。' : '現在送不出去，請再按一次「送上電視」。');
    }
    busy = false;
    if (go.isConnected) show();
  };
}

function openPay() {
  const short = innerHeight < 460;   // 手機橫著拿時視窗很矮，換付款方式那行字接在說明後面，才不會被擠出畫面
  openModal(
    `<div class="m-title">${tr('🪙 賽錢箱')}</div>` +
    `<div class="m-note">${tr(mode === 'test' ? '測試模式：不會真的付款。' : '這是贊助遊戲開發者的真實付款，不會換到遊戲裡的好處。')}</div>` +
    `<div class="m-offer">${LOOK}<div>` +
    `<div class="m-amts">${AMOUNTS.map(n => `<button class="m-amt" data-n="${n}">NT$${n}</button>`).join('')}<button class="m-amt" data-n="0">${tr('自填')}</button></div>` +
    `<input id="offer-num" type="text" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="NT$ ${CUSTOM[0]} – ${CUSTOM[1]}" aria-label="${tr('自填金額')}">` +
    `${say('想說的話（不想留言就空著）', short ? 2 : 3)}</div></div>` +
    `<div class="m-note"><span id="offer-note">${tr('付款成功後，留言會在所有玩家的客廳電視輪流播 24 小時，金額高的先播。')}</span>${short ? ` ${swap('人在國外？改用 PayPal 贊助', true)}` : ''}</div>` +
    `<div class="m-foot"><div class="m-row"><button class="m-btn alt" data-close>${tr('先不要')}</button><button class="m-btn" id="offer-go">${tr('去付款')}</button></div>` +
    `${short ? '' : swap('人在國外？改用 PayPal 贊助')}</div>`);
  onSwap('kofi');
  const go = $('offer-go'), num = $('offer-num');
  const amts = [...document.querySelectorAll('.m-amt')];
  const price = () => (byHand ? Number(custom) : amount);
  const okPrice = () => !byHand || (price() >= CUSTOM[0] && price() <= CUSTOM[1]);
  let busy = false;
  const show = () => {
    amts.forEach(b => {
      const on = byHand ? b.dataset.n === '0' : +b.dataset.n === amount;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
    num.style.display = byHand ? '' : 'none';
    num.classList.toggle('bad', custom !== '' && !okPrice());
    preview(byHand ? TOP : tierOf(amount));
    go.disabled = busy || !okPrice();
  };
  wireMessage(show);
  num.value = custom;
  num.oninput = () => {
    // 只認第一段數字：打「1,500」是 1500，打「1500.5」也是 1500，不能變成 15005
    const s = (num.value.normalize('NFKC').replace(/[,\s]/g, '').match(/\d+/)?.[0] || '').replace(/^0+/, '').slice(0, 6);
    if (s !== num.value) num.value = s;
    custom = s;
    show();
  };
  num.onblur = () => window.scrollTo(0, 0);
  amts.forEach(b => {
    b.onclick = () => {
      byHand = b.dataset.n === '0';
      if (!byHand) amount = +b.dataset.n;
      show();
      if (byHand) num.focus();
    };
  });
  show();
  go.onclick = async () => {
    if (busy || !okPrice()) return;
    const m = filled(), sum = price();
    busy = true; go.disabled = true;
    try {
      const o = demo ? { id: 'demo' } : await call('/orders', { amount: sum, message: m.text, name: m.name, lang: getLang() });
      if (!demo && origin(o.url) !== origin(API)) throw new Error('付款網址不對');   // 付款頁一定要在收款伺服器上
      if (go.isConnected && state.paused) waitPay(o, m, sum);   // 等的時候已經關掉視窗，就當作不付了
    } catch (e) {
      console.warn('建立訂單失敗：', e);
      if (go.isConnected) $('offer-note').textContent = tr(
        BAD.includes(e.code) ? '留言或署名裡有不能播出的字或網址，請改一下再試。沒有扣款。'
        : e.code === 'too_many' ? '按太多次了，請過幾分鐘再試。沒有扣款。'
        : '現在連不上付款服務，沒有扣款，請稍後再試。');
    }
    busy = false;
    if (go.isConnected) go.disabled = !okPrice();
  };
}

// 付款頁開在新分頁，遊戲進度才不會不見。這裡一直問伺服器收到錢了沒
let timer = 0;
function waitPay(order, m, sum) {
  clearInterval(timer);
  openModal(
    `<div class="m-title">${tr('🪙 賽錢箱')}</div><div class="m-grade">NT$${sum}</div>` +
    `<div class="m-note">${tr(demo ? '測試模式：不會真的付款。' : '付款頁會開在新分頁，付完回到這裡就好。')}</div>` +
    `<a class="m-btn" id="offer-pay" target="_blank" rel="noopener">${tr(demo ? '假裝付款成功' : '打開付款頁')}</a>` +
    `<button class="m-btn alt" data-close>${tr('回到遊戲')}</button>`);
  const pay = $('offer-pay');
  if (demo) { pay.onclick = () => received(m, sum, pay); return; }
  pay.href = order.url;
  const until = Date.now() + 30 * 60000;
  let asking = false;
  timer = setInterval(async () => {
    if (Date.now() > until) { clearInterval(timer); return; }
    if (asking) return;
    asking = true;
    try {
      const { paid } = await call(`/orders/${encodeURIComponent(order.id)}`);
      if (paid === true) { clearInterval(timer); received(m, sum, pay); }
    } catch { /* 一時連不上，下次再問 */ }
    asking = false;
  }, 3000);
}

// 自己的留言先播 30 秒
function airMine({ text, name }, tier) {
  const mine = { text, name, tier };
  list = [mine, ...list.filter(m => !same(m, mine))];
  own = 30;
  turn(0);
}
function received(m, sum, pay) {
  const said = m.text || m.name;
  draft = signer = ''; custom = ''; byHand = false;
  SFX.good();
  if (said) airMine(m, tierOf(sum));
  const text = said ? '📺 收到了，謝謝你！你的留言正在電視上播' : '🪙 收到了，謝謝你的贊助！';
  if (!pay.isConnected || !state.paused) { toast(text); return; }   // 已經回去玩了，不打斷他
  openModal(`<div class="m-emoji">🙏</div><div class="m-title">${tr('謝謝你的贊助')}</div>` +
    `<div class="m-note">${tr(text)}</div><button class="m-btn" data-close>${tr('回到遊戲')}</button>`);
}

// ---------- 電視留言牆 ----------
// 電視開著時輪流播；自己剛付款的那句，電視關著也會先播 30 秒（不算開電視，不會嚇到人）
let list = [], at = 0, hold = 0, own = 0, spin = 0;
const cv = document.createElement('canvas');
cv.width = W; cv.height = H;
const g = cv.getContext('2d');
const texture = c => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const plane = new THREE.PlaneGeometry(3.3, 1.8);
const layer = (z, map, more) => {
  const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map, toneMapped: false, transparent: true, depthWrite: false, ...more }));
  m.position.z = z;
  m.renderOrder = z;
  m.visible = false;
  tv.screen.add(m);
  return m;
};
const tex = texture(cv);
const wall = layer(0.05, tex);
// 神明賜福背後會動的兩層：慢慢轉的佛光、往上飄的金粉。只轉動貼圖，不用每一格重畫，舊手機也不會變慢
let light = null, gold = null;
function heaven() {
  if (light) return;
  const r = texture(rays()), d = texture(dust());
  r.matrixAutoUpdate = false;
  d.wrapS = d.wrapT = THREE.RepeatWrapping;
  light = layer(0.04, r, { transparent: false });
  gold = layer(0.045, d, { blending: THREE.AdditiveBlending });
}
function draw() {
  if (!list.length) return;
  if (list[at].tier === TOP) heaven();
  put(g, list[at].tier, list[at]);
  tex.needsUpdate = true;
}
onLang(draw);
// 換下一則。輪到神明賜福時輕輕敲一聲磬，在電視附近才聽得到
function turn(i) {
  at = i; hold = 0;
  draw();
  if (list[at].tier === TOP && dist2(player.x, player.z, POI.tv.x, POI.tv.z) < 7 && losClear(player.x, player.z, POI.tv.x, POI.tv.z + 0.4)) SFX.blessing();
}

export function updateWall(dt) {
  own = Math.max(0, own - dt);
  wall.visible = list.length > 0 && (state.tvOn || own > 0);
  const top = wall.visible && list[at].tier === TOP;
  if (light) light.visible = gold.visible = top;
  if (top) {
    spin += dt;
    // 繞著中心轉，並照電視的比例換算，光才不會被壓扁
    const c = Math.cos(spin * 0.12) * 0.479, s = Math.sin(spin * 0.12) * 0.479, k = W / H;
    light.material.map.matrix.set(c * k, -s, 0.5 - (c * k - s) / 2, s * k, c, 0.5 - (s * k + c) / 2, 0, 0, 1);
    gold.material.map.offset.y = -((spin * 0.05) % 1);
  }
  if (!wall.visible || own > 0 || list.length < 2) return;
  hold += dt;
  if (hold > TIERS[list[at].tier].sec) turn((at + 1) % list.length);
}

// 統計有幾個人在玩：拿留言時順便報到，不多連一次。只有一串隨機亂數，每天換一串，認不出是誰
const VISIT_KEY = 'djz-visit';
let visit = null;
function visitId() {
  const day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);   // 台灣的日期，和伺服器一樣
  if (visit?.day !== day) {
    try { visit = JSON.parse(localStorage.getItem(VISIT_KEY)); } catch { /* 有些瀏覽器不給存 */ }
    if (visit?.day !== day || !/^[0-9a-f]{16}$/.test(visit.id)) {
      visit = { day, id: Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('') };
      try { localStorage.setItem(VISIT_KEY, JSON.stringify(visit)); } catch { /* 同上 */ }
    }
  }
  return visit.id;
}

async function load() {
  try {
    const { messages } = await call(document.hidden ? '/messages' : `/messages?p=${visitId()}`);   // 切到別的分頁就不算在玩
    const got = messages.filter(m => m && typeof m.text === 'string' && TIERS[m.tier])
      .map(m => ({ text: cut(clean(m.text)), name: cut(clean(m.name ?? ''), NAME), tier: m.tier })).filter(m => m.text || m.name).slice(0, 200);
    if (own > 0) return;   // 自己的留言正在播，下次再換
    // 接著現在播的這一則往下播。每次更新都從頭來的話，排在後面的永遠輪不到
    const now = list[at];
    const same = now ? got.findIndex(m => same(m, now) && m.tier === now.tier) : -1;
    list = got;
    if (same >= 0) { at = same; return; }
    at = now && got.length ? at % got.length : 0;
    hold = 0;
    draw();
  } catch (e) { console.warn('讀不到留言：', e); }
}
// 平常五分鐘拿一次；剛去過 Ko-fi 的那十五分鐘改成半分鐘一次，他的留言才不用等太久
let fast = 0, tick = 0;
if (API) {
  ask(); load();
  setInterval(() => { if (Date.now() < fast || ++tick % 10 === 0) { ask(); load(); } }, 30000);
}
