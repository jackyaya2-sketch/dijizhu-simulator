// 賽錢箱：贊助開發者、留一句話，收到錢之後在客廳電視播出。
//
// 有兩條付款的路，哪條開了就顯示哪條，都沒開遊戲會說「還沒開放」：
//   國內：藍新金流（LINE Pay、Apple Pay、信用卡…），走 SERVER 那台收款伺服器（程式在 donate-server 資料夾）。
//         開了沒是伺服器說了算：金鑰還沒填 = 沒開；測試站 = 只有網址加上 ?paytest 的人看得到；正式收款 = 所有人都看得到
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
import { openModal, toast } from './ui.js';
import { T, tr, onLang, getLang } from './i18n.js';
import { W, H, LIMIT, TIERS, tierOf, units, cut, paint, rays, dust } from './tvstyles.js';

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
const clean = s => String(s).replace(/\s+/g, ' ').trim();
const $ = id => document.getElementById(id);
const TOP = TIERS.length - 1;   // 最高級：神明賜福，自填金額都是這一級
// 國內這條路開了沒：live 正式收款、test 藍新測試站、空的是還沒開。測試站只給自己人試，一般玩家看不到
let mode = '';
let kofiTv = false;   // Ko-fi 的留言會不會上電視：伺服器填了 Ko-fi 驗證碼才會，沒填就不要跟玩家說會播
const tryTest = local || new URLSearchParams(location.search).has('paytest');
const canPay = () => demo || mode === 'live' || (mode === 'test' && tryTest);
async function ask() {
  try {
    const s = await call('/');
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
let draft = '', amount = AMOUNTS[1];
let byHand = false, custom = '';   // 是不是選了自填，和自己填的金額
let way = '';   // 玩家自己換過付款的路，就照他選的
const SWAP = 'border:0;background:none;color:#fde68a;font:inherit;font-size:13px;text-decoration:underline;cursor:pointer';
// 兩條路都有開，才在視窗最下面放一行可以換的字
const swap = (text, inline) => (canPay() && KOFI
  ? `<button id="offer-swap" style="${SWAP};${inline ? 'display:inline;padding:0 6px' : 'display:block;margin:8px auto 0;padding:4px 6px'}">${tr(text)}</button>` : '');
function onSwap(to) {
  const b = $('offer-swap');
  if (b) b.onclick = () => { way = to; openOffer(); };
}

export function openOffer() {
  if (API && !canPay()) ask();   // 也許剛開放，問一下，下次按就有了
  if (!canPay() && !KOFI) {
    openModal(`<div class="m-emoji">🪙</div><div class="m-title">${tr('賽錢箱')}</div>` +
      `<div class="m-note">${tr('贊助還沒開放，謝謝你的心意。')}</div><button class="m-btn" data-close>${tr('回到遊戲')}</button>`);
    return;
  }
  const kofi = KOFI && (!canPay() || (way || (getLang() === 'en' ? 'kofi' : 'tw')) === 'kofi');
  if (kofi) openKofi(); else openPay();
}

// 國外：打開 Ko-fi 的頁面，金額和留言都在那邊填。這裡沒辦法知道他付了沒，所以不會跳感謝視窗
function openKofi() {
  openModal(
    `<div class="m-title">${tr('🪙 賽錢箱')}</div>` +
    `<div class="m-note">${tr('這是贊助遊戲開發者的真實付款，不會換到遊戲裡的好處。')}</div>` +
    `<div class="m-note">${tr(kofiTv
      ? 'Ko-fi 會開在新分頁，可以用 PayPal 或信用卡付款。想說的話請寫在 Ko-fi 上並選公開，過幾分鐘會在客廳電視輪流播 24 小時，金額高的先播。最多 40 字（英文字母兩個算一個字），超過會截斷。'
      : 'Ko-fi 會開在新分頁，可以用 PayPal 或信用卡付款。')}</div>` +
    `<a class="m-btn" id="offer-kofi" target="_blank" rel="noopener" href="${KOFI}">${tr('打開 Ko-fi')}</a>` +
    `<button class="m-btn alt" data-close>${tr('回到遊戲')}</button>` + swap('人在台灣？改用新台幣付款'));
  $('offer-kofi').onclick = () => { fast = Date.now() + 15 * 60000; };   // 接下來十五分鐘勤一點去拿新留言
  onSwap('tw');
}

function openPay() {
  const short = innerHeight < 460;   // 手機橫著拿時視窗很矮，換付款方式那行字接在說明後面，才不會被擠出畫面
  openModal(
    `<div class="m-title">${tr('🪙 賽錢箱')}</div>` +
    `<div class="m-note">${tr(mode === 'test' ? '測試模式：不會真的付款。' : '這是贊助遊戲開發者的真實付款，不會換到遊戲裡的好處。')}</div>` +
    `<div class="m-offer"><div><canvas id="offer-look" width="${W}" height="${H}"></canvas><div class="m-note" id="offer-air"></div></div><div>` +
    `<div class="m-amts">${AMOUNTS.map(n => `<button class="m-amt" data-n="${n}">NT$${n}</button>`).join('')}<button class="m-amt" data-n="0">${tr('自填')}</button></div>` +
    `<input id="offer-num" type="text" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="NT$ ${CUSTOM[0]} – ${CUSTOM[1]}" aria-label="${tr('自填金額')}">` +
    `<label class="m-sec" for="offer-msg">${tr('想說的話（不想留言就空著）')}<span id="offer-count"></span></label>` +
    `<textarea id="offer-msg" rows="${short ? 2 : 3}" maxlength="${LIMIT * 2}"></textarea></div></div>` +
    `<div class="m-note"><span id="offer-note">${tr('付款成功後，留言會在所有玩家的客廳電視輪流播 24 小時，金額高的先播。')}</span>${short ? ` ${swap('人在國外？改用 PayPal 贊助', true)}` : ''}</div>` +
    `<div class="m-foot"><div class="m-row"><button class="m-btn alt" data-close>${tr('先不要')}</button><button class="m-btn" id="offer-go">${tr('去付款')}</button></div>` +
    `${short ? '' : swap('人在國外？改用 PayPal 贊助')}</div>`);
  onSwap('kofi');
  const box = $('offer-msg'), go = $('offer-go'), num = $('offer-num'), look = $('offer-look').getContext('2d');
  const amts = [...document.querySelectorAll('.m-amt')];
  const price = () => (byHand ? Number(custom) : amount);
  const okPrice = () => !byHand || (price() >= CUSTOM[0] && price() <= CUSTOM[1]);
  let wait = 0, busy = false;
  const show = () => {
    amts.forEach(b => {
      const on = byHand ? b.dataset.n === '0' : +b.dataset.n === amount;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
    num.style.display = byHand ? '' : 'none';
    num.classList.toggle('bad', custom !== '' && !okPrice());
    const tier = byHand ? TOP : tierOf(amount);
    $('offer-air').textContent = T`${TIERS[tier].name}：每次播 ${TIERS[tier].sec} 秒`;
    $('offer-count').textContent = `${units(clean(draft))}/${LIMIT}`;
    go.disabled = busy || !okPrice();
    cancelAnimationFrame(wait);
    wait = requestAnimationFrame(() => paint(look, tier, cut(clean(draft)) || tr('你的留言'), tr('玩家留言'), true));
  };
  // 用注音、拼音選字的途中不能去動輸入框，等字選好了才檢查有沒有超過
  const typed = e => {
    if (!e.isComposing) {
      const s = cut(box.value);
      if (s !== box.value) box.value = s;
    }
    draft = box.value;
    show();
  };
  box.value = draft;
  box.oninput = typed;
  box.addEventListener('compositionend', typed);
  num.value = custom;
  num.oninput = () => {
    // 只認第一段數字：打「1,500」是 1500，打「1500.5」也是 1500，不能變成 15005
    const s = (num.value.normalize('NFKC').replace(/[,\s]/g, '').match(/\d+/)?.[0] || '').replace(/^0+/, '').slice(0, 6);
    if (s !== num.value) num.value = s;
    custom = s;
    show();
  };
  box.onblur = num.onblur = () => window.scrollTo(0, 0);   // iPhone 收起鍵盤後，畫面有時會停在被推上去的位置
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
    const message = cut(clean(draft)), sum = price();
    busy = true; go.disabled = true;
    try {
      const o = demo ? { id: 'demo' } : await call('/orders', { amount: sum, message, lang: getLang() });
      if (!demo && origin(o.url) !== origin(API)) throw new Error('付款網址不對');   // 付款頁一定要在收款伺服器上
      if (go.isConnected && state.paused) waitPay(o, message, sum);   // 等的時候已經關掉視窗，就當作不付了
    } catch (e) {
      console.warn('建立訂單失敗：', e);
      if (go.isConnected) $('offer-note').textContent = tr(
        e.code === 'message_blocked' ? '留言裡有不能播出的字或網址，請改一下再試。沒有扣款。'
        : e.code === 'too_many' ? '按太多次了，請過幾分鐘再試。沒有扣款。'
        : '現在連不上付款服務，沒有扣款，請稍後再試。');
    }
    busy = false;
    if (go.isConnected) go.disabled = !okPrice();
  };
}

// 付款頁開在新分頁，遊戲進度才不會不見。這裡一直問伺服器收到錢了沒
let timer = 0;
function waitPay(order, message, sum) {
  clearInterval(timer);
  openModal(
    `<div class="m-title">${tr('🪙 賽錢箱')}</div><div class="m-grade">NT$${sum}</div>` +
    `<div class="m-note">${tr(demo ? '測試模式：不會真的付款。' : '付款頁會開在新分頁，付完回到這裡就好。')}</div>` +
    `<a class="m-btn" id="offer-pay" target="_blank" rel="noopener">${tr(demo ? '假裝付款成功' : '打開付款頁')}</a>` +
    `<button class="m-btn alt" data-close>${tr('回到遊戲')}</button>`);
  const pay = $('offer-pay');
  if (demo) { pay.onclick = () => received(message, sum, pay); return; }
  pay.href = order.url;
  const until = Date.now() + 30 * 60000;
  let asking = false;
  timer = setInterval(async () => {
    if (Date.now() > until) { clearInterval(timer); return; }
    if (asking) return;
    asking = true;
    try {
      const { paid } = await call(`/orders/${encodeURIComponent(order.id)}`);
      if (paid === true) { clearInterval(timer); received(message, sum, pay); }
    } catch { /* 一時連不上，下次再問 */ }
    asking = false;
  }, 3000);
}

function received(message, sum, pay) {
  draft = ''; custom = ''; byHand = false;
  SFX.good();
  if (message) {
    const mine = { text: message, tier: tierOf(sum) };
    list = [mine, ...list.filter(m => m.text !== message)];
    own = 30;
    turn(0);
  }
  const text = message ? '📺 收到了，謝謝你！你的留言正在電視上播' : '🪙 收到了，謝謝你的贊助！';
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
  paint(g, list[at].tier, list[at].text, tr('玩家留言'));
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

async function load() {
  try {
    const { messages } = await call('/messages');
    const got = messages.filter(m => m && typeof m.text === 'string' && TIERS[m.tier])
      .map(m => ({ text: cut(clean(m.text)), tier: m.tier })).filter(m => m.text).slice(0, 200);
    if (own > 0) return;   // 自己的留言正在播，下次再換
    // 接著現在播的這一則往下播。每次更新都從頭來的話，排在後面的永遠輪不到
    const now = list[at];
    const same = now ? got.findIndex(m => m.text === now.text && m.tier === now.tier) : -1;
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
