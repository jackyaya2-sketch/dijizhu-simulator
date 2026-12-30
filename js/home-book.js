// 守家簿跟著這份進度走。每日結算重設鎮煞次數，蓋過的印仍留在紙上。
import { state, homeDay } from './core.js';
import { T, tr } from './i18n.js';
import { lastWords } from './last-page.js';
import { parcelNote } from './porch.js';

const notes = {
  heard: '他記得昨晚的夢嗎？翻開守家簿',
  whisper: '我說的話，主人聽見了嗎？',
  paw: '橘子的腳印，快翻開看看',
  shoes: '翻開守家簿，看看那雙鞋',
  rain: '畫給門外那個孩子',
  door: '主人在神明桌旁說了什麼？',
  reply: '主人在你的畫上添了一筆',
  sent: '守家簿・第一次趕走惡靈',
  block: '守家簿・第一回擋下偷香',
  wish: '完成兩個心願，畫張圖給主人',
};
export function restoreBook(data) {
  const b = state.book = { seen: {} }, s = data || {};
  const number = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
  // 舊檔只沿用有記錄的成績。擋三次不一定是同一次鎮煞，也可能擋到特殊訪客。
  const promised = !data && state.thankIncense ? 1 : 0;
  b.wishes = Math.min(2, Math.max(number(s.wishes), number(state.daily.wishes) + promised));
  b.blocks = Math.max(number(s.blocks), state.wardBlocks);
  if (b.blocks && s.lit === true) {
    b.lit = true;
    b.lanterns = Math.min(3, b.blocks, number(s.lanterns));
    if (b.lanterns === 3) {
      if (s.askedStove === true) b.askedStove = true;
      if (b.askedStove && s.paw === true) b.paw = true;
      if (['safe','food','door'].includes(s.firstDream)) b.firstDream = s.firstDream;
      else if (s.declined === true) b.declined = true;
    }
  }
  b.sent = Math.min(Math.max(number(s.sent), state.wardHits === 3 ? 1 : 0), Math.floor(b.blocks / 3));
  if (b.wishes === 2 && ['leg','house'].includes(s.draw) && number(s.day) && s.day <= homeDay()) {
    b.draw = s.draw; b.day = s.day;
  }
  if (state.story.ch >= 2 && ['safe','late'].includes(s.door)) b.door = s.door;
  if (state.story.ch >= 3 && ['lamp','umbrella'].includes(s.rain)) b.rain = s.rain;
  for (const id of Object.keys(notes)) if (s.seen?.[id] === true) b.seen[id] = true;
}
export const hasReply = () => !!state.book.draw && homeDay() > state.book.day;
const canDraw = () => state.book.wishes >= 2 && !state.book.draw && state.story.ch < 4;
const canLeave = () => state.story.ch === 3 && state.story.step < 2 && !state.book.rain;
const history = () => !state.story.hold || state.story.ch >= 6;
export const hasBook = () => state.book.wishes >= 2 || state.book.blocks || state.story.ch >= 2;
function available() {
  const b = state.book, s = state.story;
  return {
    shoes: history() && s.ch === 4 && !s.step,
    rain: history() && canLeave(),
    door: history() && b.door && s.ch === 2,
    heard: b.firstDream && homeDay() > 1, whisper: b.firstDream && homeDay() === 1,
    paw: b.paw && homeDay() === 1, reply: hasReply(), sent: b.sent, block: b.blocks, wish: canDraw(),
  };
}
export function bookNotice() {
  if (!hasBook() || state.intro || state.gameOver || state.story.scene || state.lockIn || state.movingOut || state.story.ch >= 5) return '';
  const ready = available();
  const key = Object.keys(notes).find(k => ready[k] && !state.book.seen[k]);
  if (homeDay() === 1 && ready.wish && state.book.lanterns === 3 && !['whisper','paw'].includes(key)) return '留張畫給主人，天亮看回信';
  return notes[key] || '';
}
export function readBook() {
  const b = state.book;
  if (hasReply() && !b.seen.reply) window.track?.milestone?.('reply');
  for (const [k, ok] of Object.entries(available())) if (ok) b.seen[k] = true;
}
export function addDrawing(id) {
  const b = state.book;
  if (canDraw() && ['leg','house'].includes(id)) {
    b.draw = id; b.day = homeDay();
    window.track?.milestone?.('drawing');
  } else if (canLeave() && ['lamp','umbrella'].includes(id)) b.rain = id;
  else return false;
  return true;
}
export function shoeLine() {
  return state.book.rain === 'lamp' ? '原來……我畫的那盞燈，是留給自己的。'
    : state.book.rain === 'umbrella' ? '早知道是我，就把傘畫大一點。阿姊也要躲雨啊。' : '';
}
export function doorLine() {
  return state.book.door === 'safe' ? '剛剛是你叫我快跑的吧？還好有你。' : '好冰……還好我跑到神明桌前了。';
}

// 紙上只有固定的四種圖，不把存檔的字串放進 HTML。回信會在原來的圖上加一筆朱砂。
const drawings = {
  leg: ['畫一隻雞腿', '<path d="M26 27l-9 8c-7-4-12 5-5 7 1 7 10 5 9-3l11-8" fill="#fff8dd"/><path d="M22 26C20 13 44 1 53 13s-3 25-21 23Q24 35 22 26Z" fill="#e39b44"/><path d="M30 20q4-6 10-6" stroke="#ffdd91"/>',
    '<path d="M39 42q12 4 20-2M50 5l1-4m5 7 5-4m-2 9 4-1"/>'],
  house: ['畫一間小屋', '<path d="M12 22l1 22 37-1 1-22" fill="#f8d899"/><path d="M6 25L31 5l26 19-9 1-17-12-18 12Z" fill="#b34f33"/><path d="M23 43V29h10v14m7-18h6v7h-6Z"/>',
    '<path d="M2 36h9m-8-3v10m7-10v10M52 36h10m-9-3v10m8-10v10"/>'],
  lamp: ['畫一盞燈', '<path d="M32 2v7m-9 0h18v31H23ZM32 40v7m-5-6-1 5m10-5 1 5"/><path d="M23 11C4 17 16 37 23 37h18c12-4 16-20 0-26Z" fill="#e58938"/><path d="M29 12q-9 13 0 24m6-24q9 13 0 24" stroke="#ffd978"/>'],
  umbrella: ['畫一把傘', '<path d="M32 4l-1 37c-1 8-10 4-9-1"/><path d="M6 25Q31-12 58 25q-9-5-17 0-9-5-18 0-8-5-17 0Z" fill="#5f9888"/><path d="M23 25q1-13 9-18 9 8 9 18M8 9l-3 5m47-7-3 4M14 32l-3 5m45-6-4 6" />'],
};
function sketch(id, reply = false) {
  const [,ink,extra] = drawings[id];
  return `<svg viewBox="0 0 64 50" aria-hidden="true" fill="none" stroke="#5a341f" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${ink}${reply ? `<g stroke="#b6321b">${extra}</g>` : ''}</svg>`;
}
const choices = ids => `<div class="ink-pair">${ids.map(id => `<button data-ink="${id}">${sketch(id)}${tr(drawings[id][0])}</button>`).join('')}</div>`;
const note = (head, words, art = '') => `<div class="ink-line">${art}<div><b>${tr(head)}</b>${tr(words)}</div></div>`;
function letter() {
  const b = state.book;
  if (canDraw()) return note('矮桌上有一張白紙', '沾一點香灰，偷偷畫給主人。天亮再來偷看！') + choices(['leg','house']);
  if (!b.draw) return '';
  if (!hasReply()) return note('噓，畫好啦！', '清晨六點，來看看主人有沒有發現。', sketch(b.draw));
  return note('主人的紅筆字', b.draw === 'leg' ? '「畫這麼大隻，盤子都快裝不下了。好啦，腿給你，我吃翅膀。」' : '「我在門口加了兩張小板凳。一張給我，一張給你。」', sketch(b.draw, true));
}
const answer = {
  safe: '「昨晚有人說，別怕，他在顧家。是你吧？這次換我幫你留盞燈。」',
  food: '「半夜聽見有人敲碗。好啦，記得拜拜，雞腿也沒忘！」',
  door: '「你在夢裡叫我小心門戶。早上我真的又回頭檢查了一次。」',
};
function firstLetter() {
  const b = state.book;
  if (b.lanterns !== 3) return '';
  const print = b.paw ? '<svg aria-hidden="true" viewBox="0 0 60 50" fill="#ab392c" transform="rotate(-13)"><ellipse cx="10" cy="20" rx="5" ry="7"/><ellipse cx="22" cy="10" rx="6" ry="8"/><ellipse cx="37" cy="10" rx="6" ry="8"/><ellipse cx="49" cy="20" rx="5" ry="7"/><path d="M12 39 Q14 29 24 22 Q30 17 36 22 Q48 33 47 40 Q44 47 34 43 Q30 41 24 44 Q11 48 12 39Z"/></svg>' : '';
  if (b.firstDream && homeDay() > 1) return note('主人在頁角寫了字', answer[b.firstDream], print);
  if (b.firstDream) return note('剛才，他笑了一下', '他聽見了嗎？天亮再翻開這一頁。', print);
  if (b.paw) return note('橘子也要顧家', homeDay() === 1 ? '等主人睡著，到床邊托個夢吧。' : '這一掌，把我的名字蓋住啦。', print);
  return '';
}
function doorway() {
  const b = state.book, s = state.story;
  if (s.ch === 6 && lastWords(s.ending, b)) return note('阿福寫下的最後一頁', lastWords(s.ending, b), b.rain ? sketch(b.rain) : '');
  if (s.ch === 5) return note('令旗上的名字', '阿姊找了我一百年。輪到我決定，要不要開門了。');
  if (s.ch >= 4) return note('門口那雙草鞋', shoeLine() || '鞋子剛剛好。那年站在門外的孩子，現在卻站在門裡。', b.rain ? sketch(b.rain) : '');
  if (s.ch === 3) {
    if (canLeave()) return note('那個淋雨的孩子', '如果那晚我在家……想畫什麼留給他？') + choices(['lamp','umbrella']);
    if (b.rain) return note('夾在夢裡的畫', s.step === 2 ? '門口多了一樣東西。去看看。' : '今晚，帶著這張畫走進主人的夢。', sketch(b.rain));
  }
  if (s.ch === 2 && b.door) return note('主人在神明桌前小聲說', doorLine()) +
    note('我沒敢問土地公', '她拿著黑令旗來找主人。可她走之前，為什麼蹲下來看我？');
  return '';
}
export function bookHTML() {
  const b = state.book;
  const seal = (text,n) => `<span class="${n ? 'stamped' : ''}">${tr(text)}<small>${n ? '✓' : '·'}</small></span>`;
  const stamps = seal('圓願', b.wishes >= 2) + seal('護香', b.blocks) + seal('逐鬼', b.sent);
  const hint = b.wishes < 2 ? T`完成心願 ${b.wishes}／2` :
    !b.blocks ? '下一印・在矮桌鎮煞，擋下一次偷香。' :
    !b.sent ? '下一印・一次鎮煞擋下普通惡靈三次。' : '三印齊了。這家有我在！';
  const parcel = parcelNote(state.story);
  const first = b.lit ? note('第一晚，我守住了', '以前打雷，我都躲在桌子底下。今天，我站在桌子前面。') : '';
  const warn = state.story.parcel?.warned ? note('守住了', '我一敲暗號，翻櫃子的人嚇得把東西全放下了！') : '';
  return `<div class="m-title">${tr('小小守家簿')}</div>${doorway()}${parcel ? note('替門外的人留一份', parcel) : ''}${warn}${letter()}${firstLetter()}${first}
    <div class="ink-seals">${stamps}</div><div class="ink-count">${T`擋下 ${b.blocks} 次偷香　鎮煞趕走 ${b.sent} 隻`}<br>${tr(hint)}</div>`;
}
