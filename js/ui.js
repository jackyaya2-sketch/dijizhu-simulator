// 介面：數值列、提示、揭曉大字、對話框（逐字）、頭頂泡泡、圖鑑與結算視窗。
import { state, RANKS, DEMOTE, SFX, hooks, clockText, audio, setAudio, PROFILES, power, nextPower, PUNCH, EVIL_HP, WARD_TIME } from './core.js';
import { IDENT, GUIDE, STAT_GUIDE, CALM_GUIDE, TAO_GUIDE, LORE_GUIDE, HOME_GUIDE } from './people.js';
import { LANGS, T, tr, show, getLang, setLang, onLang, pace, typed } from './i18n.js';
import { hasBook, bookNotice, readBook, addDrawing, bookHTML, hasReply } from './home-book.js';
import { atTable } from './first-watch.js';

const $ = id => document.getElementById(id);

// ---------- 提示與閃光 ----------
// 鏡頭正對著某個人、看他有什麼反應的時候，判定和加減分先交給 later，晚一點才出來，不要蓋住他（gaze.js）
let later = null;
export function lagText(fn, how) {
  later = how;
  try { fn(); } finally { later = null; }
}
export function toast(msg, stay = 0) {
  if (later) { later(() => toast(msg, stay)); return; }
  const box = $('toast-box');
  while (box.children.length >= 3) box.firstChild.remove();
  const d = document.createElement('div');
  d.className = 'toast'; show(d, msg);
  box.appendChild(d);
  const ms = stay || Math.max(3200, d.textContent.length * 55);   // 句子長（英文）就多留一點時間；stay＝指定停多久
  d.style.animationDuration = `${ms}ms`;
  setTimeout(() => d.remove(), ms);
}
export function flash(color = 'rgba(255,230,150,0.45)') {
  const f = $('flash');
  f.style.background = color;
  setTimeout(() => { f.style.background = 'transparent'; }, 180);
}

// ---------- 揭曉大字：「啊！他是活人！」 ----------
const bannerQueue = [];
let bannerBusy = false;
export function banner(text, tone = 'neutral', sub = '', wait = 0) {   // wait＝晚幾毫秒才出來，而且不要黑底
  if (later) { later(() => banner(text, tone, sub, wait && 1)); return; }
  bannerQueue.push({ text, tone, sub, wait });
  if (!bannerBusy) nextBanner();
}
function nextBanner() {
  const b = bannerQueue.shift();
  const el = $('banner');
  if (!b) { bannerBusy = false; return; }
  bannerBusy = true;
  if (b.wait) { setTimeout(() => showBanner(el, b), b.wait); return; }
  showBanner(el, b);
}
function showBanner(el, b) {
  show($('banner-main'), b.text);
  show($('banner-sub'), b.sub);
  el.className = `show ${b.tone}${b.wait ? ' clear' : ''}`;
  if (b.tone === 'bad') SFX.drum(); else SFX.reveal();
  const ms = Math.max(2100, el.textContent.length * 48);   // 英文字數多，停久一點才看得完
  setTimeout(() => { el.className = ''; setTimeout(nextBanner, 260); }, ms);
}

// ---------- 數值列 ----------
const OWNER_TEXT = {
  asleep: ['💤 主人睡著了', '#86efac'],
  awake: ['👀 主人醒著', '#fca5a5'],
  away: ['🚪 主人不在家', '#93c5fd'],
  possessed: ['💧 主人被附身了！', '#67e8f9'],
  moving: ['📦 主人要搬家了！', '#f87171'],
};
function setBar(id, v, max, text) {
  $(id + '-fill').style.width = `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  $(id + '-num').innerHTML = text;
}
// 三盞燈只對應這次鎮煞的實際攔截。顯示在原護香列的位置，讓出帶路鍵。
const lantern = `<svg viewBox="0 0 28 42" aria-hidden="true" stroke-width="1.5">
  <path d="M14 0v9m0 19v11m-3-7-1 6m7-6 1 6" stroke="currentColor" fill="none"/>
  <rect x="8" y="6" width="12" height="26" rx="2" fill="currentColor"/>
  <rect x="1" y="9" width="26" height="20" rx="9" fill="var(--red)" stroke="currentColor"/>
  <ellipse cx="14" cy="19" rx="8" ry="10" fill="var(--orange)"/>
  <ellipse cx="14" cy="19" rx="3.5" ry="10" fill="currentColor"/>
</svg>`;
$('watch-lights').innerHTML = lantern.repeat(3);
let displayed;
function watchHUD() {
  const w = state.firstWatch, end = w?.phase === 'thanks', el = $('first-watch');
  el.hidden = (!end && !atTable(w)) || state.paused || state.gameOver || state.downT > 0 ||
    !!state.tao.pending || !!state.tao.active || !!state.hiding || !!state.story.scene || !!state.lore.oracle;
  document.body.classList.toggle('on-watch', !el.hidden);
  if (el.hidden) return false;
  if (!end && displayed !== w) {
    displayed = w;
    window.track?.milestone?.('watch');
  }
  const hits = end ? 3 : state.wardHits;
  for (const [i,light] of Array.from($('watch-lights').children).entries()) light.classList.toggle('lit', i < hits);
  el.dataset.stage = end ? 'safe' : state.wardSeconds ? 'lit' : 'danger';
  const title = end ? '三盞燈亮了！惡靈跑了' : !state.wardSeconds ? '誰在偷吃我家的香？' :
    hits ? T`替主人擋下 ${hits} 次偷香` : '香火護住了，等牠再試！';
  const line = end ? (w.heard ? '主人「燈不閃了。謝謝你幫我顧家。」' : '噓，等他回來，我再跟他說。') :
    !state.wardSeconds ? '矮桌那炷香，快被吹熄了！' :
    hits ? '三盞全亮就能趕走牠。' : '鎮煞一次就好，擋一下亮一盞。';
  show($('watch-title'), title);
  show($('watch-voice'), line);
  return true;
}
function wardHUD() {
  const el = $('ward-info'), {wardSeconds, stolenSmoke, wardHits, wardLeft} = state;
  el.hidden = watchHUD() || (!wardSeconds && !stolenSmoke);
  if (el.hidden) return;
  el.classList.toggle('safe', wardSeconds > 0);
  el.style.setProperty('--remaining', wardSeconds / WARD_TIME * 100 + '%');
  show($('ward-title'), wardSeconds ? T`🛡️ 鎮煞中・${wardSeconds} 秒` : T`🕯️ 被偷的香火・可搶回 ${Math.min(stolenSmoke, 100 - state.incense)} 點`);
  show($('ward-note'), wardSeconds ? (wardHits === 3 ? '✓ 趕走一隻惡靈' : T`趕走惡靈・已擋 ${wardHits}／3 次`) : T`鎮煞剩 ${wardLeft} 次`);
}
export function updateHUD() {
  setBar('bar-mana', state.mana, state.maxMana, `${Math.round(state.mana)}<i>/${state.maxMana}</i>`);   // <i> 的部分手機上不顯示
  setBar('bar-incense', state.incense, 100, `${Math.round(state.incense)}`);
  setBar('bar-haunt', state.haunt, 100, `${Math.round(state.haunt)}%`);
  $('bar-haunt').classList.toggle('danger', state.haunt >= 75);
  const incense = $('bar-incense');
  incense.classList.toggle('danger', state.incense <= 20);
  incense.classList.toggle('guarded', state.thankIncense);
  incense.classList.toggle('warded', state.wardSeconds > 0);
  wardHUD();
  bookHUD();
  $('clock-now').textContent = clockText();
  const key = state.movingOut ? 'moving' : (!state.owner.home ? 'away' : state.owner.status);
  const [txt, colr] = OWNER_TEXT[key] || OWNER_TEXT.away;
  const os = $('owner-status'), fest = state.lore.festival;
  show(os, fest ? T`${txt} 🏮${fest.name}` : txt); os.style.color = colr;
  const cur = RANKS[state.rank], next = RANKS[state.rank + 1];
  show($('rank-title'), cur.title);
  const slip = state.rank > 0 && state.merit < cur.at;   // 低於門檻：改成紅色，剩多少就快降階
  $('rank-row').classList.toggle('slip', slip);
  if (slip) {
    $('rank-fill').style.width = `${Math.max(0, (1 - (cur.at - state.merit) / DEMOTE) * 100)}%`;
    $('rank-num').innerHTML = `<i>${tr('功德')} </i><span class="mini">⚠️</span>${Math.round(state.merit)}/${cur.at}`;
  } else if (next) {
    $('rank-fill').style.width = `${Math.max(0, Math.min(100, ((state.merit - cur.at) / (next.at - cur.at)) * 100))}%`;
    $('rank-num').innerHTML = `<i>${tr('功德')} </i><span class="mini">📿</span>${Math.round(state.merit)}/${next.at}`;
  } else {
    $('rank-fill').style.width = '100%';
    $('rank-num').innerHTML = `<i>${tr('功德')} </i><span class="mini">📿</span>${Math.round(state.merit)}`;
  }
  $('btn-sfx').textContent = audio.on && audio.music ? '🔊' : audio.on || audio.music ? '🔉' : '🔇';
  $('vignette').classList.toggle('phasing', state.phasing);
  const pb = $('btn-phase');
  pb.classList.toggle('on', state.phasing);
  pb.setAttribute('aria-pressed', String(state.phasing));
  show($('phase-name'), state.phasing ? '穿牆中' : '穿牆');
  show($('phase-cost'), state.nightGift === 'wall' ? '免費' : power('wall') ? '1/秒' : '3/秒');
  show($('phase-full'), state.phasing ? '👻 穿牆中' : state.nightGift === 'wall' ? '👻 穿牆 免費' : power('wall') ? '👻 穿牆 1/秒' : '👻 穿牆 3/秒');
  const sb = $('btn-sprint');
  sb.classList.toggle('on', state.sprinting);
  sb.setAttribute('aria-pressed', String(state.sprinting));
}
// 數值列多高會隨螢幕變（手機上會換行），底下的提示都跟著它排
{
  const hud = $('hud');
  const sync = () => { const s = document.documentElement.style; s.setProperty('--hud-b', `${hud.offsetTop + hud.offsetHeight}px`); s.setProperty('--hud-r', `${hud.offsetLeft + hud.offsetWidth}px`); };
  new ResizeObserver(sync).observe(hud);
  window.addEventListener('resize', sync);
  sync();
}
export function setRoom(name) { show($('room-now'), name); }

export function setStatusBar(text, tone = '') {
  const el = $('status-bar');
  const route = tone === 'guide route';
  if (el.disabled === route) el.disabled = !route;
  if (route) el.dataset.action = tr(state.walkTo ? '停下' : '帶路');
  if (!text) { el.className = ''; return; }
  show(el, text);
  el.className = `show ${tone}`;
}

export function renderQuests() {
  const el = $('quests');
  el.innerHTML = '';
  for (const q of state.quests) {
    const d = document.createElement('div');
    d.className = q.done ? 'quest done' : q.v?.main ? 'quest main' : 'quest';
    if (q.done) { const b = document.createElement('b'), t = document.createElement('span'); show(b, '✅ 任務完成！'); show(t, q.text); d.append(b, t); }
    else show(d, q.text);
    el.appendChild(d);
  }
}

// ---------- 對話框：逐字打出、點一下才換句、每句很短 ----------
const CPS = 20;   // 每秒字數（中文）
export const dialog = {
  active: false, lines: [], idx: 0, shown: 0, acc: 0, onDone: null, tick: 0,
  line() { return tr(this.lines[this.idx]); },
  draw() {
    const line = this.line(), el = $('dlg-text');
    el.textContent = line.slice(0, this.shown);
    el.dataset.rest = line.slice(this.shown);   // 還沒打出來的字先佔位置，框才不會打到一半突然變高
    $('dialog').classList.toggle('done', this.shown >= line.length);
  },
  finish() { this.shown = this.acc = this.line().length; this.draw(); },   // 直接顯示整句
  open(speaker, lines, onDone = null, style = '') {   // style='story'：主線專用的舊紙樣式，上下加黑邊
    this.active = true;
    this.lines = lines; this.idx = 0; this.shown = 0; this.acc = 0;
    this.onDone = onDone;
    show($('dlg-name'), speaker);
    $('dlg-page').textContent = lines.length > 1 ? `1/${lines.length}` : '';
    $('dialog').className = `show ${style}`;
    document.body.classList.toggle('story-talk', style === 'story'); document.body.classList.add('talking');
    this.draw();
  },
  update(dt) {
    if (!this.active) return;
    const len = this.line().length;
    if (this.shown >= len) return;
    this.acc += dt * CPS * pace();
    const n = Math.min(len, Math.floor(this.acc));
    if (n === this.shown) return;
    this.shown = n;
    this.draw();
    const beat = Math.floor(n / (2 * pace()));   // 打字聲：中文每兩個字一下，英文照比例
    if (beat !== this.tick) { this.tick = beat; SFX.type(); }
  },
  advance() {
    if (!this.active) return;
    if (this.shown < this.line().length) { this.finish(); return; }   // 還在打字：先整句顯示
    this.idx++;
    if (this.idx >= this.lines.length) {
      this.active = false;
      $('dialog').className = '';
      document.body.classList.remove('story-talk', 'talking');
      const cb = this.onDone; this.onDone = null;
      if (cb) cb();
      return;
    }
    this.shown = 0; this.acc = 0;
    this.draw();
    $('dlg-page').textContent = `${this.idx + 1}/${this.lines.length}`;
  },
};
for (const id of ['dialog', 'cine']) $(id).addEventListener('pointerdown', e => { e.stopPropagation(); dialog.advance(); });

// ---------- 頭頂泡泡：路過偷聽到的短句 ----------
export class Bubble {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'bubble';
    $('bubbles').appendChild(this.el);
    this.msg = ''; this.shown = 0; this.acc = 0; this.hold = 0; this.lift = 0; this.box = null; this.boxOf = '';
  }
  // 整句說完時有多寬多高：人多時用來把疊在一起的泡泡錯開。一句話只量一次
  size() {
    const text = tr(this.msg);
    if (this.boxOf !== text) {
      const s = this.el.style, was = this.el.textContent;
      s.display = 'block'; this.el.textContent = text;
      this.box = [this.el.offsetWidth, this.el.offsetHeight]; this.boxOf = text;
      this.el.textContent = was;
    }
    return this.box;
  }
  say(msg, hold = null) {
    this.msg = msg; this.shown = 0; this.acc = 0;
    this.hold = hold ?? (1.6 + tr(msg).length * 0.16 / pace());
    this.el.textContent = '';
  }
  // 整句直接出現，不逐字打
  shout(msg, hold) {
    this.say(msg, hold);
    this.shown = Infinity;
  }
  get busy() { return this.hold > 0; }
  cut() { this.shown = Infinity; this.hold = Math.min(this.hold, 0.2); }   // 話講到一半停住
  // sx, sy：螢幕座標；visible：是否在鏡頭前且夠近
  update(dt, sx, sy, visible) {
    if (this.hold <= 0) { this.el.style.display = 'none'; return; }
    const text = tr(this.msg);   // 每次都照目前的語言拿，切換後說到一半的話也會跟著換
    if (this.shown < text.length) {
      this.acc += dt * 14 * pace();
      this.shown = Math.min(text.length, Math.floor(this.acc));
    } else {
      this.hold -= dt;
    }
    const part = typed(text, this.shown);
    if (this.el.textContent !== part) this.el.textContent = part;
    if (!visible) { this.el.style.display = 'none'; return; }
    this.el.style.display = 'block';
    this.el.style.left = `${sx}px`;
    this.el.style.top = `${sy}px`;
    this.el.style.opacity = this.hold < 0.4 ? String(Math.max(0, this.hold / 0.4)) : '1';
  }
  dispose() { this.el.remove(); }
}

// ---------- 視窗：圖鑑、每日結算、遊戲結束 ----------
export function openModal(html, onClose = null) {
  if (state.gameOver) return;   // 遊戲結束的畫面不能被蓋掉
  const m = $('modal');
  $('modal-body').innerHTML = html;
  m.className = 'show';
  state.paused = true;
  const btn = $('modal-body').querySelector('[data-close]');
  if (btn) btn.onclick = () => { m.className = ''; state.paused = false; if (onClose) onClose(); };
}

// 幾個選項挑一個（托夢用）。選完才繼續遊戲
export function choose(title, note, options, cls = '') {   // cls='cards'：三張卡片並排（選能力用）；'story'：主線的舊紙樣式
  if (state.gameOver) return;
  let html = `<div class="m-title">${tr(title)}</div><div class="m-note">${tr(note)}</div>`;
  if (cls) html += `<div class="m-${cls}">`;
  options.forEach((o, i) => { html += `<button class="m-btn m-opt" data-i="${i}">${o.ic ? `<i>${o.ic}</i>` : ''}<span>${tr(o.label)}${o.sub ? `<small>${tr(o.sub)}</small>` : ''}${o.tag ? `<em>${tr(o.tag)}</em>` : ''}</span></button>`; });
  if (cls) html += '</div>';
  $('modal-body').innerHTML = html;
  $('modal').className = `show ${cls}`;
  state.paused = true;
  $('modal-body').querySelectorAll('[data-i]').forEach(b => {
    b.onclick = () => {
      $('modal').className = ''; state.paused = false;
      const fn = options[+b.dataset.i].fn;
      if (fn) fn();
    };
  });
}

const SIDE_TEXT = { good: '活人・好人', pass: '活人・路人', bad: '活人・壞人', deity: '靈・神明', wander: '靈・孤魂野鬼', evil: '靈・惡靈', flag: '靈・黑令旗', ancestor: '靈・祖先', reaper: '靈・官差', imp: '靈・惡靈',
  water: '靈・惡靈', hungry: '靈・餓鬼', peer: '靈・同行', fake: '靈・邪祟', foe: '靈・強敵', sister: '靈・故人', guest: '靈・客人' };
export const carry = { html: () => '', wire() {}, enter() {} };   // 進度代碼，carry.js 填入
export const codexParts = [];   // 老物件、能力…由各自的檔案放進來，每個回傳 { name, items, btn }
const section = (name, items) => `<div class="m-sec">${tr(name)}</div><ul class="m-list">${items.map(x => `<li>${tr(x)}</li>`).join('')}</ul>`;
// 有新頁才在數值列出現，讀完從手札重看。不在過場期間接受留畫。
function bookHUD() {
  // 沒有新頁、只剩等待時，也提醒可以翻簿子快轉，不讓玩家空等。
  const el = $('book-note'), note = bookNotice() || (!hasBook() || state.intro || state.gameOver ? '' :
    hooks.canWaitBed?.() ? '主人還沒睡。翻開守家簿可以等他' :
    hooks.canWaitMorning?.() && !state.book.firstDream ? '翻開守家簿，可以直接等到清晨' : '');
  el.hidden = !note || (atTable(state.firstWatch) && !$('first-watch').hidden);
  if (note) show(el, state.firstWatch?.phase === 'thanks' && state.book.wishes >= 2 && !state.book.draw ?
    '留張畫給主人，天亮看回信' : note);
}
function openBook(onClose = null) {
  if (state.gameOver || state.story.scene || state.lockIn || state.movingOut || dialog.active || !hasBook()) return;
  readBook();
  const wait = hooks.canWaitMorning?.() ?
    `<button id="wait-first-dawn" class="m-btn">${tr(state.book.draw || state.book.firstDream ? '⏭ 等到清晨六點，看看他寫了什麼' : '⏭ 等到清晨六點')}</button>` :
    hooks.canWaitBed?.() ? `<button id="wait-first-bed" class="m-btn">${tr('⏭ 等主人睡著（晚上 11 點）')}</button>` : '';
  openModal(bookHTML() + wait + `<button data-close class="m-btn">${tr('闔上守家簿')}</button>`, onClose);
  $('modal').classList.add('story','book');
  $('modal-body').scrollTop = 0;
  const next = $('wait-first-dawn'), bed = $('wait-first-bed');
  const jump = (el, ok, to) => { if (el) el.onclick = () => {
    if (!el.isConnected || !state.paused || !ok()) return;
    $('modal').className = ''; state.paused = false; state.walkTo = false;
    hooks.jumpTo(to); SFX.phase(); updateHUD();
  }; };
  jump(next, hooks.canWaitMorning, 360);
  jump(bed, hooks.canWaitBed, 1380);
  for (const btn of $('modal-body').querySelectorAll('[data-ink]')) btn.onclick = () => {
    if (btn.isConnected && addDrawing(btn.dataset.ink)) { SFX.good(); openBook(onClose); }
  };
  bookHUD(); hooks.saveBook();
}
$('book-note').onclick = () => { if (!state.paused) openBook(); };
const bookLink = () => hasBook() && !state.story.scene && !state.lockIn && !state.movingOut && !dialog.active ?
  `<button id="book-link" class="m-tab">${tr('✎ 翻開守家簿')}</button>` : '';
// 手札（玩法、屋主、見過的訪客）和主線（任務、線索、說過的話）
const TABS = [['guide', '📖 手札'], ['main', '📜 主線']];
const tabBar = on => `<div class="m-tabs">${TABS.map(([id, name]) => `<button class="m-tab${id === on ? ' on' : ''}" data-tab="${id}">${tr(name)}</button>`).join('')}</div>`;
const wireTabs = () => {
  for (const b of $('modal-body').querySelectorAll('[data-tab]')) b.onclick = () => (b.dataset.tab === 'main' ? openStory() : openCodex());
  if ($('book-link')) $('book-link').onclick = () => openBook();
  $('modal-body').scrollTop = 0;
};
export function openStory() {
  const p = hooks.storyPage();
  if (!p) return;
  openModal(`<div class="m-title">${tr('📖 地基主手札')}</div>${tabBar('main')}${p.html}` +
    (p.btn ? `<button class="m-btn alt" id="story-btn">${tr(p.btn.text)}</button>` : '') + `<button class="m-btn" data-close>${tr('闔上手札')}</button>`);
  wireTabs();
  if (p.btn) $('story-btn').onclick = () => { if (p.btn.stay) { p.btn.fn(); openStory(); return; } $('modal').className = ''; state.paused = false; p.btn.fn(); };
}
const SOUNDS = [['music', '🎵 音樂：開', '🎵 音樂：關'], ['on', '🔔 音效：開', '🔔 音效：關']];
export function openCodex() {
  const lo = state.lore, pf = PROFILES[lo.profile];
  const owner = [T`第 ${lo.ownerNo + (lo.moved || 0)} 任・<b>${pf.name}</b>：${pf.note}`];
  if (pf.hauntK > 1) owner.push(T`這位屋主的鬧鬼漲得比較快，是上面數字的 ${pf.hauntK} 倍。`);
  if (pf.hauntK < 1) owner.push(T`這位屋主的鬧鬼漲得比較慢，是上面數字的 ${pf.hauntK} 倍。`);
  const parts = codexParts.map(f => f()).filter(Boolean);
  let html = `<div class="m-title">${tr('📖 地基主手札')}</div>${tabBar('guide')}${bookLink()}` +
    parts.map((p, i) => section(p.name, p.items) + (p.btn ? `<button class="m-btn alt" data-part="${i}">${tr(p.btn.text)}</button>` : '')).join('') +
    section('怎麼降低鬧鬼', CALM_GUIDE) +
    section('怎麼分辨', GUIDE) +
    section('家裡', HOME_GUIDE) +
    section('數值', STAT_GUIDE.map(([k, v]) => T`<b>${k}</b>：${v}`)) +
    section('道士', TAO_GUIDE) +
    section('民俗', LORE_GUIDE) +
    section('屋主', owner) +
    section('位階', RANKS.map((r, i) => {
      const name = i === state.rank ? T`<b>▶ ${r.title}</b>` : r.title;
      return T`${name}　功德 ${r.at}　神力上限 ${100 + i * 20}、一拳 ${PUNCH[i]}、打惡靈約 ${Math.ceil(EVIL_HP / PUNCH[i])} 拳`;
    })) +
    `<div class="m-sec">${tr('見過的訪客')}</div><div class="codex">`;
  for (const id in IDENT) {
    const d = IDENT[id], seen = !!state.codex[id];
    html += `<div class="cx ${seen ? '' : 'unk'}"><div class="cx-n">${seen ? `${d.icon} ${tr(d.name)}` : tr('？？？')}</div>` +
      `<div class="cx-s">${tr(seen ? SIDE_TEXT[d.side] : '尚未識破')}</div>` +
      `<div class="cx-t">${seen ? tr(d.tells) : '——'}</div></div>`;
  }
  html += `</div><div class="m-sec">${tr('聲音')}</div><div class="m-tabs">${SOUNDS.map(([k]) => `<button class="m-tab" data-snd="${k}"></button>`).join('')}</div>`;
  html += carry.html() + `<button class="m-btn" data-close>${tr('闔上手札')}</button>`;
  openModal(html);
  wireTabs(); carry.wire();
  for (const b of $('modal-body').querySelectorAll('[data-snd]')) {
    const k = b.dataset.snd, [, on, off] = SOUNDS.find(s => s[0] === k), draw = () => { show(b, audio[k] ? on : off); b.classList.toggle('on', audio[k]); };
    draw(); b.onclick = () => { setAudio({ [k]: !audio[k] }); draw(); updateHUD(); };
  }
  for (const b of $('modal-body').querySelectorAll('[data-part]')) b.onclick = () => { $('modal').className = ''; state.paused = false; parts[+b.dataset.part].btn.fn(); };
}

const cell = (n, name) => `<div><b>${n}</b><span>${tr(name)}</span></div>`;   // 結算格子：一個數字配一個名稱

export function showSummary(onClose, skipDay = false, d = state.daily) {   // d：昨天的成績。結算後 state.daily 就換成新的一天
  if (state.gameOver) return;
  let fast = false;
  const good = d.right + d.wishes;
  const saved = d.blocks || d.recovered;
  const grade = saved ? '護香有功' : d.wrong === 0 && good >= 3 ? '明察秋毫' : good > d.wrong ? '盡忠職守' : good === 0 && d.wrong === 0 ? '平安無事' : '有待加強';
  const word = saved ? (d.wrong ? '香火顧得好。下次看清影子再出手。' : '這炷香沒白點，連我都放心了。') :
    { 明察秋毫: '這一筆，我會往上呈報。', 盡忠職守: '功比過多，記你一筆好的。', 平安無事: '家裡平平安安，就是好事。', 有待加強: '看清楚再出手，我都記著。' }[grade];
  const lo = state.lore;
  const feedback = d.blocks || d.recovered
    ? T`🛡️ 你擋下 ${d.blocks} 次偷香，搶回 ${d.recovered} 點香火`
    : '🛡️ 燈一閃，看看香火有沒有少';
  const wardNote = state.dayCount === 3 ? '今天起惡靈偷得更快。去矮桌按「鎮煞」，連擋三次就能趕走一隻。'
    : '今天又能鎮煞三次。去矮桌，花 30 神力就能守 60 秒。';
  // 沿用第一個清晨的安全判定。選巡屋或快轉不會把回信標成已讀。
  const unread = hasReply() && !state.book.seen.reply;
  const reply = skipDay && unread && !dialog.active;
  openModal(
    `<div class="dawn-details"><div class="m-title">${T`📜 灶神的功過簿・第 ${state.dayCount - 1} 天`}</div>` +
    `<div class="m-grade">${tr(grade)}</div>` +
    (saved ? `<div class="m-voice">${tr(d.blocks ? '主人「地基主，你在喔。那我敢關燈了。」' : '主人「這香又燒起來了……你回來啦。」')}</div>` : '') +
    (unread ? `<div class="m-voice">${tr('矮桌上的畫多了幾筆紅字，翻開守家簿看看。')}</div>` : '') +
    `<div class="m-grid dawn-grid">${cell(d.right, '看對了')}${cell(d.wrong, '看走眼')}${cell(d.wishes, '完成心願')}` +
    `${cell(`${d.merit >= 0 ? '+' : ''}${Math.round(d.merit)}`, '功德')}</div>` +
    `<div class="m-note">${T`灶神：「${word}」`}<br>` +
    `${T`${lo.offered ? T`今日供品：${lo.offering.name}` : '今天沒有供品'}　香火 ${Math.round(state.incense)}`}</div>` +
    (state.dayCount === 2 && d.wishes > 0 ? `<div class="m-thanks"><b>${tr('🕯️ 昨晚的訪客留了一炷平安香')}</b><br>${tr(state.thankIncense ? '香火剩 12 點或更少時，自動補 25 點。限一次，明早六點失效。' : '剛好趕上！平安香已替你補了 25 點香火。')}</div>` : '') +
    (state.dayCount === 3 || d.blocks || d.recovered ? `<div class="m-thanks m-ward"><b>${tr(feedback)}</b><br>${tr(wardNote)}</div>` : '') +
    (state.dayCount === 2 && state.story.ch === 1 && !state.story.hold ? `<div class="m-note">🏮 ${tr('今晚，留意門口的敲門聲。')}${state.merit < nextPower() ? `<br>${T`再積 ${Math.ceil(nextPower() - state.merit)} 功德，就能選新能力。`}` : ''}</div>` : '') +
    `</div><div class="dawn-actions">` +
    (reply ? `<button class="m-btn" id="dawn-reply">${tr('看主人回信')}</button>` : '') +
    `<button class="m-btn${reply ? ' alt' : ''}" data-close>${tr(skipDay ? '繼續巡屋' : '新的一天')}</button>` +
    (skipDay ? `<button class="m-btn alt" id="until-dusk">${tr('快轉到傍晚 5:30')}<small>${tr('跳過白天的訪客和早香')}</small></button>` : '') +
    '</div>', () => onClose(fast));
  $('modal').classList.add('dawn');
  // 看完信回到同一張結算，還是可以選巡屋或快轉。信已經讀過，不會再出現那顆按鈕。
  if (reply) $('dawn-reply').onclick = () => openBook(() => showSummary(onClose, skipDay, d));
  if (skipDay) {
    const patrol = $('modal-body').querySelector('[data-close]');
    $('until-dusk').onclick = () => { fast = true; patrol.click(); };
  }
}

export const back = { day: () => 0, fn: null, clear: null };   // main.js 填入：有沒有清晨的進度可以回去
export function showGameOver(kind) {
  state.gameOver = true;
  const day = back.day();
  const text = kind === 'incense'
    ? ['🕯️', '香火斷絕', '主人不再相信家裡有地基主，矮桌被收進了儲藏室。']
    : ['🏚️', '這裡成了凶宅', '三任屋主都被嚇走，再也沒有人敢住進來。'];
  $('modal-body').innerHTML =
    `<div class="m-emoji">${text[0]}</div><div class="m-title bad">${tr(text[1])}</div>` +
    `<div class="m-note">${tr(text[2])}</div>` +
    `<div class="m-grid">${cell(state.dayCount, '守護天數')}${cell(tr(RANKS[state.rank].title), '位階')}` +
    `${cell(state.lore.ownerNo + (state.lore.moved || 0), '歷任屋主')}${cell(Math.round(state.merit), '功德')}</div>` +
    (day ? `<button class="m-btn" id="over-back">${tr(T`回到第 ${day} 天的清晨`)}</button>` : '') +
    `<button class="m-btn bad" id="over-new">${tr('重新開始')}</button>`;
  $('modal').className = 'show';
  if (day) $('over-back').onclick = () => { back.fn(); location.reload(); };
  $('over-new').onclick = () => { back.clear?.(); location.reload(); };
}

// 開場：選好語言才開始。兩種語言同時列出來，上次選的那個比較亮。有存檔時，按下去就是接著玩
export function showStart(onPick, day = 0, wipe = null, pending = '') {
  const go = {
    look: { zh: '繼續・誰沒有影子？', en: 'Find the missing shadow' },
    rice: { zh: '繼續・送一碗白飯', en: 'Bring the rice' },
    pc: { zh: '繼續・書房的電腦', en: 'Back to the computer' },
    wish: { zh: '繼續・未了的心願', en: 'Resume the wish' },
  }[pending] || { zh: day ? `繼續・第 ${day} 天` : '開始・誰沒有影子？', en: day ? `Continue · Day ${day}` : 'Start · Who has no shadow?' };
  $('modal-body').innerHTML =
    '<div class="s-title">我愛雞腿</div><div class="s-sub"><b>地基主模擬器</b><br>I Love Drumsticks: House Guardian Simulator</div><div class="s-pick">' +
    Object.entries(LANGS).map(([id, [name]]) =>
      `<button class="m-btn m-lang ${id === getLang() ? '' : 'alt'}" lang="${id}" data-lang="${id}">${name}<small>${go[id]}</small></button>`).join('') +
    `<div class="s-more">${day ? '<button class="s-new" id="s-new">重新開始　New game</button>' : ''}<button class="s-new" id="s-code">進度代碼　Enter code</button></div></div>`;
  $('modal').className = 'show start';
  state.paused = true;
  $('modal-body').querySelectorAll('[data-lang]').forEach(b => {
    b.onclick = () => {
      $('modal').className = ''; state.paused = false;
      setLang(b.dataset.lang);
      SFX.incense();   // 第一下點擊就出聲，手機之後才會有聲音
      onPick();
    };
  });
  $('s-code').onclick = () => carry.enter(() => showStart(onPick, day, wipe, pending));
  if (day) $('s-new').onclick = e => {   // 按兩次才清掉，免得誤觸
    if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = `再按一次，清掉第 ${day} 天的進度　Tap again to erase`; return; }
    wipe();
    showStart(onPick);
  };
}

// 切換語言：有 data-t 的字已經自動換好，這裡處理其他的
onLang(() => { updateHUD(); if (dialog.active) dialog.finish(); });

hooks.toast = toast;
hooks.banner = banner;
hooks.hud = updateHUD;
hooks.flash = flash;
hooks.gameOver = showGameOver;
