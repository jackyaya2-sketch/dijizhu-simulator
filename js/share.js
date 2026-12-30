// 用 LINE 邀請好友：主人快請道士時的一次性求救（鬧鬼歸零），還有信箱、電話、電腦的分享。
// LINE 不會告訴網頁有沒有真的傳出去，所以按下按鈕就算數。
import { state, SFX, hooks } from './core.js';
import { openModal, dialog } from './ui.js';
import { T, tr, getLang } from './i18n.js';
import { saveNow } from './save.js';
import { settled } from './gaze.js';

const LINK = 'https://jackyaya2-sketch.github.io/dijizhu-simulator/';
const NEAR = 27;   // 鬧鬼到這裡就來問：道士在 30 會來

// 傳給好友的訊息，後面會自動接上遊戲名稱和網址
const LETTER = {
  sos: () => '救命！主人正要打電話請道士來抓我 😱 我是住在他家、沒人看得見的地基主。快來作客，幫我把屋裡的陰氣沖掉！',
  mail: () => '📮 你有一封地基主寄來的信：「我家缺一位幫手，要分得出進門的是人還是鬼。膽子夠大就來。」',
  phone: () => '☎️ 喂？我是你家的地基主。雞腿便當還沒拜，先來陪我玩一場吧！',
  pc: () => T`🖥️ 我當地基主守這個家，已經第 ${state.dayCount} 天了。進門的到底是人還是鬼？換你來猜猜看！`,
};
const ASK = {
  sos: ['📞 主人正要打電話請道士！', '傳訊息邀請好友來作客，屋裡有了人氣，<b>鬧鬼值馬上歸零</b>。整場遊戲只能用一次。'],
  mail: ['📮 信箱', '信箱裡有一張還沒寄出去的明信片。要用 LINE 分享遊戲給好友嗎？'],
  phone: ['☎️ 電話', '話筒裡嘟嘟響，等你撥號。要用 LINE 分享遊戲給好友嗎？'],
  pc: ['🖥️ 電腦', '螢幕亮了，LINE 剛好開著。要分享遊戲給好友嗎？'],
};

const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
// 手機直接打開 LINE 選好友；電腦版的 LINE 不吃這種連結，改開 LINE 的網頁分享頁
const lineUrl = text => (phone ? `https://line.me/R/share?text=${encodeURIComponent(`${text}\n${LINK}`)}`
  : `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(LINK)}&text=${encodeURIComponent(text)}`);
const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

function ask(kind, onSent) {
  const text = `${tr(LETTER[kind]())}\n${tr('▶ 我愛雞腿：地基主模擬器（免費，手機打開就能玩）')}`;
  const [title, note] = ASK[kind];
  const system = getLang() === 'en' && !!navigator.share;   // 國外的玩家多半沒有 LINE，用手機自己的分享選單
  openModal(`<div class="m-title">${tr(title)}</div><div class="m-note">${tr(note)}</div>` +
    `<div class="m-letter"><small>${tr('好友會收到')}</small>${esc(text).replace(/\n/g, '<br>')}</div>` +
    `<a class="m-btn m-line" id="share-go" target="_blank" rel="noopener" href="${esc(lineUrl(text))}">${tr(system ? '傳給好友' : '用 LINE 傳給好友')}</a>` +
    `<button class="m-btn alt" data-close>${tr('不用了')}</button>`);
  const close = document.querySelector('#modal-body [data-close]');
  document.getElementById('share-go').onclick = async e => {
    if (system) {
      e.preventDefault();
      try { await navigator.share({ text, url: LINK }); } catch { return; }   // 自己取消的，視窗留著
    }
    if (onSent) onSent();
    else setTimeout(() => close.click(), 300);
  };
}

function saved() {   // 先歸零、存檔，再跳去 LINE：手機可能會趁切換時把網頁關掉
  const was = Math.round(state.haunt);
  state.inviteUsed = true;
  state.haunt = 0;
  hooks.hud(); saveNow(); SFX.holy();
  setTimeout(() => openModal(`<div class="m-title">${tr('🎉 鬧鬼值歸零！')}</div><div class="m-grade">👻 ${was} → 0</div>` +
    `<div class="m-note">${tr('好友的人氣把陰氣沖散了。主人放下電話：「大概是我想太多。」')}</div><button class="m-btn" data-close>${tr('繼續守護')}</button>`), 300);
}
// 道士快被請來時問一次。用過就沒有了；說不用的，隔天再遇到才會再問。回傳有沒有跳出視窗
export function inviteSOS() {
  if (state.inviteUsed || state.inviteDay === state.dayCount || state.haunt < NEAR || state.gameOver) return false;
  state.inviteDay = state.dayCount;
  SFX.bell();
  ask('sos', saved);
  return true;
}

export function askShare(kind) { if (kind !== 'pc') SFX[kind === 'phone' ? 'bell' : 'creak'](); ask(kind); }
// 電腦打開後才問，一天問一次，不然每次拿它嚇人都會跳出來
export function sharePC() {
  const later = () => {
    if (state.visitors.some(v => v.questOn && v.wish === 'pc')) return;
    if (state.pcAskDay === state.dayCount || !state.pcOn || state.paused || state.gameOver || state.movingOut || dialog.active || state.story.scene || state.lockIn) return;
    if (!settled()) { setTimeout(later, 400); return; }   // 有人被電腦嚇到：先看完他的反應
    state.pcAskDay = state.dayCount;
    ask('pc');
  };
  setTimeout(later, 1500);
}
