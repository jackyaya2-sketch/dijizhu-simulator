// 介面：數值列、提示、揭曉大字、對話框（逐字）、頭頂泡泡、圖鑑與結算視窗。
import { state, RANKS, SFX, hooks, clockText, audio, PROFILES } from './core.js';
import { IDENT, GUIDE, STAT_GUIDE, TAO_GUIDE, LORE_GUIDE, MEMORIES } from './people.js';

const $ = id => document.getElementById(id);

// ---------- 提示與閃光 ----------
export function toast(msg) {
  const box = $('toast-box');
  while (box.children.length >= 3) box.firstChild.remove();
  const d = document.createElement('div');
  d.className = 'toast'; d.textContent = msg;
  box.appendChild(d);
  setTimeout(() => d.remove(), 3200);
}
export function flash(color = 'rgba(255,230,150,0.45)') {
  const f = $('flash');
  f.style.background = color;
  setTimeout(() => { f.style.background = 'transparent'; }, 180);
}

// ---------- 揭曉大字：「啊！他是活人！」 ----------
const bannerQueue = [];
let bannerBusy = false;
export function banner(text, tone = 'neutral', sub = '') {
  bannerQueue.push({ text, tone, sub });
  if (!bannerBusy) nextBanner();
}
function nextBanner() {
  const b = bannerQueue.shift();
  const el = $('banner');
  if (!b) { bannerBusy = false; return; }
  bannerBusy = true;
  $('banner-main').textContent = b.text;
  $('banner-sub').textContent = b.sub;
  el.className = `show ${b.tone}`;
  if (b.tone === 'bad') SFX.drum(); else SFX.reveal();
  setTimeout(() => { el.className = ''; setTimeout(nextBanner, 260); }, 2100);
}

// ---------- 數值列 ----------
const OWNER_TEXT = {
  asleep: ['💤 主人睡著了', '#86efac'],
  awake: ['👀 主人醒著', '#fca5a5'],
  away: ['🚪 主人不在家', '#93c5fd'],
  moving: ['📦 主人要搬家了！', '#f87171'],
};
function setBar(id, v, max, text) {
  $(id + '-fill').style.width = `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  $(id + '-num').innerHTML = text;
}
export function updateHUD() {
  setBar('bar-mana', state.mana, state.maxMana, `${Math.round(state.mana)}<i>/${state.maxMana}</i>`);   // <i> 的部分手機上不顯示
  setBar('bar-incense', state.incense, 100, `${Math.round(state.incense)}`);
  setBar('bar-haunt', state.haunt, 100, `${Math.round(state.haunt)}%`);
  $('bar-haunt').classList.toggle('danger', state.haunt >= 75);
  $('bar-incense').classList.toggle('danger', state.incense <= 20);
  $('clock-now').textContent = clockText();
  const key = state.movingOut ? 'moving' : (!state.owner.home ? 'away' : state.owner.status);
  const [txt, colr] = OWNER_TEXT[key] || OWNER_TEXT.away;
  const os = $('owner-status');
  os.textContent = txt + (state.lore.festival ? ` 🏮${state.lore.festival.name}` : ''); os.style.color = colr;
  const cur = RANKS[state.rank], next = RANKS[state.rank + 1];
  $('rank-title').textContent = cur.title;
  if (next) {
    $('rank-fill').style.width = `${Math.min(100, ((state.merit - cur.at) / (next.at - cur.at)) * 100)}%`;
    $('rank-num').innerHTML = `<i>功德 </i><span class="mini">📿</span>${Math.round(state.merit)}/${next.at}`;
  } else {
    $('rank-fill').style.width = '100%';
    $('rank-num').innerHTML = `<i>功德 </i><span class="mini">📿</span>${Math.round(state.merit)}`;
  }
  $('btn-sfx').textContent = audio.on ? '🔊' : '🔇';
  $('vignette').classList.toggle('phasing', state.phasing);
  const pb = $('btn-phase');
  pb.classList.toggle('on', state.phasing);
  pb.textContent = state.phasing ? '👻 穿牆中' : '👻 穿牆 3/秒';
  const sb = $('btn-sprint');
  sb.classList.toggle('on', state.sprinting);
}
// 數值列多高會隨螢幕變（手機上會換行），底下的提示都跟著它排
{
  const hud = $('hud');
  const sync = () => document.documentElement.style.setProperty('--hud-b', `${hud.offsetTop + hud.offsetHeight}px`);
  new ResizeObserver(sync).observe(hud);
  window.addEventListener('resize', sync);
  sync();
}
export function setRoom(name) { $('room-now').textContent = name; }

export function setStatusBar(text, tone = '') {
  const el = $('status-bar');
  if (!text) { el.className = ''; return; }
  el.textContent = text;
  el.className = `show ${tone}`;
}

export function renderQuests() {
  const el = $('quests');
  el.innerHTML = '';
  for (const q of state.quests) {
    const d = document.createElement('div');
    d.className = 'quest';
    d.textContent = q.text;
    el.appendChild(d);
  }
}

// ---------- 對話框：逐字打出、點一下才換句、每句很短 ----------
const CPS = 20;   // 每秒字數
export const dialog = {
  active: false, lines: [], idx: 0, shown: 0, acc: 0, onDone: null, tick: 0,
  open(speaker, lines, onDone = null) {
    this.active = true;
    this.lines = lines; this.idx = 0; this.shown = 0; this.acc = 0;
    this.onDone = onDone;
    $('dlg-name').textContent = speaker;
    $('dlg-text').textContent = '';
    $('dlg-page').textContent = lines.length > 1 ? `1/${lines.length}` : '';
    $('dialog').className = 'show';
  },
  update(dt) {
    if (!this.active) return;
    const line = this.lines[this.idx];
    if (this.shown < line.length) {
      this.acc += dt * CPS;
      const n = Math.min(line.length, Math.floor(this.acc));
      if (n !== this.shown) {
        this.shown = n;
        $('dlg-text').textContent = line.slice(0, n);
        if (++this.tick % 2 === 0) SFX.type();
      }
      $('dialog').classList.toggle('done', this.shown >= line.length);
    }
  },
  advance() {
    if (!this.active) return;
    const line = this.lines[this.idx];
    if (this.shown < line.length) {          // 還在打字：先整句顯示
      this.shown = line.length; this.acc = line.length;
      $('dlg-text').textContent = line;
      $('dialog').classList.add('done');
      return;
    }
    this.idx++;
    if (this.idx >= this.lines.length) {
      this.active = false;
      $('dialog').className = '';
      const cb = this.onDone; this.onDone = null;
      if (cb) cb();
      return;
    }
    this.shown = 0; this.acc = 0;
    $('dlg-text').textContent = '';
    $('dialog').classList.remove('done');
    $('dlg-page').textContent = `${this.idx + 1}/${this.lines.length}`;
  },
};
$('dialog').addEventListener('pointerdown', e => { e.stopPropagation(); dialog.advance(); });

// ---------- 頭頂泡泡：路過偷聽到的短句 ----------
export class Bubble {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'bubble';
    $('bubbles').appendChild(this.el);
    this.text = ''; this.shown = 0; this.acc = 0; this.hold = 0;
  }
  say(text, hold = null) {
    this.text = text; this.shown = 0; this.acc = 0;
    this.hold = hold ?? (1.6 + text.length * 0.16);
    this.el.textContent = '';
  }
  // 整句直接出現，不逐字打
  shout(text, hold) {
    this.say(text, hold);
    this.shown = text.length; this.el.textContent = text;
  }
  get busy() { return this.hold > 0; }
  // sx, sy：螢幕座標；visible：是否在鏡頭前且夠近
  update(dt, sx, sy, visible) {
    if (this.hold <= 0) { this.el.style.display = 'none'; return; }
    if (this.shown < this.text.length) {
      this.acc += dt * 14;
      const n = Math.min(this.text.length, Math.floor(this.acc));
      if (n !== this.shown) { this.shown = n; this.el.textContent = this.text.slice(0, n); }
    } else {
      this.hold -= dt;
    }
    if (!visible) { this.el.style.display = 'none'; return; }
    this.el.style.display = 'block';
    this.el.style.left = `${sx}px`;
    this.el.style.top = `${sy}px`;
    this.el.style.opacity = this.hold < 0.4 ? String(Math.max(0, this.hold / 0.4)) : '1';
  }
  dispose() { this.el.remove(); }
}

// ---------- 視窗：圖鑑、每日結算、遊戲結束 ----------
function openModal(html, onClose = null) {
  const m = $('modal');
  $('modal-body').innerHTML = html;
  m.className = 'show';
  state.paused = true;
  const btn = $('modal-body').querySelector('[data-close]');
  if (btn) btn.onclick = () => { m.className = ''; state.paused = false; if (onClose) onClose(); };
}

// 幾個選項挑一個（托夢用）。選完才繼續遊戲
export function choose(title, note, options) {
  let html = `<div class="m-title">${title}</div><div class="m-note">${note}</div>`;
  options.forEach((o, i) => { html += `<button class="m-btn m-opt" data-i="${i}">${o.label}${o.sub ? `<small>${o.sub}</small>` : ''}</button>`; });
  $('modal-body').innerHTML = html;
  $('modal').className = 'show';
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
  water: '靈・惡靈', hungry: '靈・餓鬼', peer: '靈・同行', fake: '靈・邪祟' };
export function openCodex() {
  let html = '<div class="m-title">📖 地基主手札</div><div class="m-sec">怎麼分辨</div><ul class="m-list">';
  for (const g of GUIDE) html += `<li>${g}</li>`;
  html += '</ul><div class="m-sec">數值</div><ul class="m-list">';
  for (const [k, v] of STAT_GUIDE) html += `<li><b>${k}</b>：${v}</li>`;
  html += '</ul><div class="m-sec">道士</div><ul class="m-list">';
  for (const g of TAO_GUIDE) html += `<li>${g}</li>`;
  html += '</ul><div class="m-sec">民俗</div><ul class="m-list">';
  for (const g of LORE_GUIDE) html += `<li>${g}</li>`;
  const pf = PROFILES[state.lore.profile];
  html += `</ul><div class="m-sec">屋主</div><ul class="m-list"><li>第 ${state.lore.ownerNo} 任・<b>${pf.name}</b>：${pf.note}</li></ul>`;
  html += '<div class="m-sec">身世</div><ul class="m-list">';
  MEMORIES.forEach((m, i) => { html += `<li>${state.lore.memories.includes(i) ? `<b>${m.name}</b>　${m.gist}` : `？？？（升到「${RANKS[i + 1].title}」後出現）`}</li>`; });
  html += '</ul><div class="m-sec">位階</div><ul class="m-list">';
  RANKS.forEach((r, i) => {
    html += `<li>${i === state.rank ? '<b>▶ ' : ''}${r.title}${i === state.rank ? '</b>' : ''}　功德 ${r.at}${i ? `　神力上限 ${100 + i * 20}、揮拳 ${25 + i * 5}` : ''}</li>`;
  });
  html += '</ul><div class="m-sec">見過的訪客</div><div class="codex">';
  for (const id in IDENT) {
    const d = IDENT[id], seen = !!state.codex[id];
    html += `<div class="cx ${seen ? '' : 'unk'}"><div class="cx-n">${seen ? `${d.icon} ${d.name}` : '？？？'}</div>` +
      `<div class="cx-s">${seen ? SIDE_TEXT[d.side] : '尚未識破'}</div>` +
      `<div class="cx-t">${seen ? d.tells : '——'}</div></div>`;
  }
  html += '</div><button class="m-btn" data-close>闔上手札</button>';
  openModal(html);
}

export function showSummary(onClose) {
  const d = state.daily;
  const grade = d.wrong === 0 && d.right + d.wishes >= 3 ? '明察秋毫' : (d.right + d.wishes > d.wrong ? '盡忠職守' : '有待加強');
  const word = { 明察秋毫: '這一筆，我會往上呈報。', 盡忠職守: '功比過多，記你一筆好的。', 有待加強: '看清楚再出手，我都記著。' }[grade];
  const lo = state.lore;
  openModal(
    `<div class="m-title">📜 灶神的功過簿・第 ${state.dayCount - 1} 天</div>` +
    `<div class="m-grade">${grade}</div>` +
    `<div class="m-grid">` +
    `<div><b>${d.right}</b><span>看對了</span></div>` +
    `<div><b>${d.wrong}</b><span>看走眼</span></div>` +
    `<div><b>${d.wishes}</b><span>完成心願</span></div>` +
    `<div><b>${d.merit >= 0 ? '+' : ''}${Math.round(d.merit)}</b><span>功德</span></div>` +
    `</div><div class="m-note">灶神：「${word}」<br>${lo.offered ? `今日供品：${lo.offering.name}` : '今天沒有供品'}　香火 ${Math.round(state.incense)}</div>` +
    `<button class="m-btn" data-close>新的一天</button>`, onClose);
}

export function showGameOver(kind) {
  state.gameOver = true;
  const text = kind === 'incense'
    ? ['🕯️', '香火斷絕', '主人不再相信家裡有地基主，矮桌被收進了儲藏室。']
    : ['🏚️', '這裡成了凶宅', '三任屋主都被嚇走，再也沒有人敢住進來。'];
  $('modal-body').innerHTML =
    `<div class="m-emoji">${text[0]}</div><div class="m-title bad">${text[1]}</div>` +
    `<div class="m-note">${text[2]}</div>` +
    `<div class="m-grid"><div><b>${state.dayCount}</b><span>守護天數</span></div>` +
    `<div><b>${RANKS[state.rank].title}</b><span>位階</span></div>` +
    `<div><b>${state.lore.ownerNo}</b><span>歷任屋主</span></div>` +
    `<div><b>${Math.round(state.merit)}</b><span>功德</span></div></div>` +
    `<button class="m-btn bad" onclick="location.reload()">重新開始</button>`;
  $('modal').className = 'show';
}

hooks.toast = toast;
hooks.banner = banner;
hooks.hud = updateHUD;
hooks.flash = flash;
hooks.gameOver = showGameOver;
