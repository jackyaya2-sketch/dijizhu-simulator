// 三條路線只對照固定文字和圖案。存檔與裝置看過的結局各自計數。
import { tr, T } from './i18n.js';

const paths = ['open', 'justice', 'hold'];
export const endingIds = ids => paths.filter(id => Array.isArray(ids) && ids.includes(id));
export function answerSister(book) {
  if (book.door === 'safe') return '我叫他快跑，他真的聽見我了。';
  if (book.door === 'late') return '我看他冷得直發抖，就想起那天晚上。';
  return '阿姊……我也想聽聽他們怎麼說。';
}
const letter = {
  open: {
    umbrella: '我把傘畫大了。這回，阿姊跟我都沒淋到雨。',
    lamp: '門口的燈亮著。阿姊說，今晚換她等我。',
    plain: '我把草鞋往旁邊挪了一點。阿姊的也要放。',
    next: '去玄關找阿姊領飯，每天能補 25 神力。遇到惡靈，她也會幫忙。',
  },
  justice: {
    umbrella: '送阿姊到門口，我把紙上的傘塞給她。這次不用去借了。',
    lamp: '我在紙上多畫了幾盞燈。想送阿姊走遠一點。',
    plain: '他們搬走前，站在門口叫了我的名字。這回我聽見了。',
    next: '阿姊放下令旗了。新屋主已入住，去手札看看新來的是誰。',
  },
  hold: {
    umbrella: '傘留在門外。阿姊下次來，至少有地方躲雨。',
    lamp: '門沒開。廊下那盞燈，我沒吹熄。',
    plain: '我沒開門。下次她來，我想先喊她一聲阿姊。',
    next: '屋主留下了。四天後的夜裡，留神阿姊的敲門聲。',
  },
};
export function lastWords(id, book) {
  const text = paths.includes(id) && letter[id];
  if (!text) return '';
  if (id === 'open' && !book.rain && book.draw === 'house') return '主人畫的兩張板凳不夠坐了。我再畫一張給阿姊。';
  if (id === 'open' && !book.rain && book.draw === 'leg') return '好啦，雞腿分阿姊一半。大塊的歸我。';
  return text[book.rain === 'umbrella' || book.rain === 'lamp' ? book.rain : 'plain'];
}

// 同一扇大門的三個夜晚。天光、門扇和門前的物件隨選擇改變。
function doorstep(id) {
  const closed = id === 'hold', dawn = id === 'justice';
  const sky = closed ? '#354463' : dawn ? '#497b79' : '#753637';
  const light = closed ? '#a1b7bf' : dawn ? '#ffd699' : '#ffbb57';
  const shoes = `<g stroke="#ffdf91" stroke-width="2" fill="#b77335"><path d="M-12 0q1-9 7-7t3 12h-11zM3 5Q0-6 6-7q6-1 6 12z"/><path d="m-12-3 9 4M3 1l8-4"/></g>`;
  const keepsake = dawn
    ? '<g fill="#f9e6b8"><path d="M145 72l22-4 25 4-12 8h-24z"/><path d="M159 70l10-14 9 14-9-3z"/></g><path d="M126 84h39m7 0h29m-61 4h37" stroke="#fad188"/>'
    : closed ? '<path d="M104 63q23-36 49 0l-12-2-12 3-12-3z" fill="#c34732" stroke="#f2a16b"/><path d="M128 44v34q-5 8-9 0" fill="none" stroke="#ffd985" stroke-width="2"/>'
    : `<g transform="translate(149 76) scale(.77)">${shoes}</g><g transform="translate(182 75)">${shoes}</g>`;
  return `<svg class="last-art" viewBox="0 0 320 96" aria-hidden="true">
    <defs><linearGradient id="twilight" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${light}"/></linearGradient></defs>
    <rect width="320" height="96" fill="url(#twilight)"/><circle cx="258" cy="31" r="19" fill="#ffecbd" opacity=".93"/>
    <path fill="#243838" opacity=".6" d="M0 41L23 30l21 12 34-18 49 25 103 1 43-12 13 4 34-23v65H0z"/>
    <path d="M0 52l35-10 39 9v-8l29 11 116-5 21 7 43-10 37 7v43H0" fill="${dawn?'#254746':'#382129'}"/>
    <path d="M63 69V20h194v49z" fill="#522723"/><path d="M102 69V17h116v52" fill="${closed?'#69322a':light}"/>
    <path d="M30 5q38 11 76-5h108q38 16 76 5l-19 20H49z" fill="#261b20"/>
    <path d="M44 18h232M59 26h202M76 29v39m168-39v39M50 69h220" stroke="#b9723c" stroke-width="2"/>
    ${closed?'<path d="M160 25v44" stroke="#311d1c"/><circle cx="153" cy="48" r="3" fill="#e7ad5e"/><circle cx="167" cy="48" r="3" fill="#e7ad5e"/>':'<path d="M102 24l24 8v37h-24zm116 0-24 8v37h24z" fill="#8e3722"/><path d="M127 69l-34 27h134l-34-27" fill="#e99040" opacity=".38"/>'}
    <g fill="#f16a31" stroke="#ffd07a"><path d="M90 23v29m140-29v29"/><ellipse cx="90" cy="37" rx="8" ry="10"/><ellipse cx="230" cy="37" rx="8" ry="10"/></g>
    ${keepsake}</svg>`;
}

export function lastPage(story, book, endings) {
  const id = story.ending, seen = endingIds(story.ends);
  const seals = paths.map(key => `<span class="${seen.includes(key) ? 'stamped' : ''}">${seen.includes(key) ? tr(endings[key].name) : '？'}</span>`).join('');
  return `<div id="ending-card">
    <div class="ink-count">${T`阿福的守家簿　結局 ${seen.length}／3`}</div>
    <h2 class="m-title">${tr(endings[id].name)}</h2>
    ${doorstep(id)}
    <div class="last-letter">${tr(lastWords(id, book))}</div>
    <div class="ink-seals">${seals}</div>
    <div class="ink-count">${tr(letter[id].next)}</div>
    <button class="m-btn" data-close>${tr('繼續守家')}</button>
    <button class="m-btn" id="ending-again">${tr('回到門前，換個選擇')}</button>
    <button id="ending-offer">${tr('請地基主吃雞腿')}</button>
  </div>`;
}
