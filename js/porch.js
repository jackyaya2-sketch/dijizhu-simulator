// 把第三晚和颱風前的白天串起來。三件事隨時可略過，不借用主線的 step。
import { T, tr } from './i18n.js';
import { porchArt, parcelArt } from './porch-art.js';

export function readParcel(value) {
  const p = {};
  if (value?.meal !== 'leg' && value?.meal !== 'soup') return p;
  p.meal = value.meal;
  if (value.gift !== 'lamp' && value.gift !== 'umbrella') return p;
  p.gift = value.gift;
  if (value.warned === true) p.warned = true;
  if (value.ready === true) p.ready = true;
  else if (value.hint === true) p.hint = true;
  return p;
}
export const packed = p => p?.ready ? 3 : p?.gift ? 2 : p?.meal ? 1 : 0;
export function errand(s, jump) {
  if (s.ch !== 4 || s.step !== 0 || s.scene || s.hold || !jump) return -1;
  const n = packed(s.parcel);
  if (n === 3 || (n === 2 && jump !== 1112)) return -1;
  return n;
}

export const stops = [
  { name:'灶腳的飯碗', ic:'🍚', hint:'多盛一碗，留給那個淋雨的人。', route:'① 灶腳傳來碗筷聲', near:'按「查看」，替門外的人留一碗。' },
  { name:'書房的舊紙條', ic:'✉️', hint:'我小時候的字，比現在還醜。', route:'② 書房有張舊紙條', near:'按「查看」，找出敲門的暗號。' },
  { name:'玄關的門檻', ic:'🚪', hint:'把東西放在這裡，她看得見嗎？', route:'③ 到玄關試試暗號', near:'按「查看」，放好東西再敲門。' },
];

export function porchPrompt(s, jump) {
  switch (errand(s, jump)) {
    case 0: return '🍚 要是那晚有人留飯呢？可按 ⏭ 略過';
    case 1: return '✉️ 她怎麼知道我怕雷？去書房翻翻';
    case 2: return '🚪 到玄關敲暗號，或按 ⏭ 直接迎戰';
  }
  if (jump === 480 && packed(s.parcel) === 2) return '☀️ 天亮去玄關試暗號。現在就能快轉';
  return '';
}

const sets = [
  { title:'多一雙筷子', text:'灶神說：「那晚，哪怕有人留一口熱的也好。」我踮起腳，把鍋蓋掀開。', opts:[
    ['leg','雞腿飯','香火 +12'], ['soup','熱薑湯','香火 +6、神力 +30'],
  ]},
  { title:'夾在書裡的暗號', text:'紙上是我小時候的字。「打雷聽不見，就敲兩下，停一下，再敲一下。我會知道是妳。」', opts:[
    ['lamp','提一盞燈','鬧鬼 −10'], ['umbrella','帶一把傘','香火 +8'],
  ]},
  { title:'換我在門裡等', opts:[
    ['two','敲兩下，再一下',''], ['one','敲一下，再兩下',''],
  ]},
];
const meals = {leg:'雞腿飯', soup:'熱薑湯'};
const gifts = {lamp:'一盞燈', umbrella:'一把傘'};
const beats = i => '<span class="beats" aria-hidden="true">' + (i === 0 ? '● ●　 ●' : '●　 ● ●') + '</span>';
function stageText(n, p, book) {
  if (n === 0 && book.draw === 'leg') return '灶神說：「連雞腿也捨得分啊？」哼，我畫那麼大一隻，就是給兩個人吃的。';
  if (n < 2) return sets[n].text;
  if (p.hint) return '翻開紙條。前面兩下靠在一起，最後一下隔得遠。再試一次。';
  return T`我放下${meals[p.meal]}和${gifts[p.gift]}。她還記得嗎？我照著紙條，輕輕敲門。`;
}
export function porchPage(n, p, book, wardLeft) {
  const card = sets[n], hint = n === 0 ? (wardLeft < 3 ? '灶神再借你一次鎮煞，清晨重算。' : '香火最多 100，神力不超過上限。')
    : n === 1 ? (book.rain ? '畫裡的那一樣，這次真的能帶去。' : '天亮以後，帶去玄關。')
    : '選節奏就好，不用搶快。';
  const opt = card.opts.map(([item,label,bonus],i) => {
    const marked = n === 1 && item === book.rain;
    return `<button class="parcel-opt" data-i="${i}">${n === 2 ? beats(i) : parcelArt(item)}<b>${tr(label)}</b>${bonus ? `<small>${tr(bonus)}</small>` : ''}${marked ? `<em>${tr('畫過')}</em>` : ''}</button>`;
  }).join('');
  return `<div id="parcel">
    <div class="parcel-tale"><div class="parcel-step">${tr('替門外的人留一份')}　·　${n+1} / 3</div>
    <h2 class="m-title">${tr(card.title)}</h2>${porchArt(n, p.meal, p.gift)}
    <p>${tr(stageText(n, p, book))}</p></div>
    <div class="parcel-do"><div class="parcel-options">${opt}</div>
    <p>${tr(hint)}</p><button data-close>${tr('先去守家')}</button></div></div>`;
}

// 選錯拍子保留食物，讓玩家重看提示。只有第一次完成每一步才結算。
export function packChoice(s, jump, n, index) {
  if (n < 0 || n !== errand(s, jump) || (index !== 0 && index !== 1)) return null;
  const p = s.parcel ||= {};
  const key = sets[n].opts[index][0];
  if (n === 0) {
    p.meal = key;
    return {incense: index ? 6 : 12, mana: index ? 30 : 0, refill:true, event:'porch'};
  }
  if (n === 1) {
    p.gift = key;
    return index ? {incense:8} : {haunt:-10};
  }
  if (index) { p.hint = true; return {retry:true}; }
  p.ready = true; delete p.hint;
  return {event:'ready'};
}

export function parcelNote(s) {
  const p = s.parcel;
  if (!p?.meal) return '';
  if (!p.gift) return T`我留了${meals[p.meal]}。記得書房裡有張紙條……`;
  if (!p.ready) return T`${meals[p.meal]}、${gifts[p.gift]}。暗號是兩下，停一下，再一下。`;
  return T`我在門口留了${meals[p.meal]}和${gifts[p.gift]}。門外真的有人敲回來了。`;
}
export function returnKnock(p) {
  return p.gift === 'lamp' ? '……我看見光了。別吹熄，好不好？' : '……傘別收。我還差一點點就到了。';
}
export function stormReply(p) {
  if (!p?.ready) return [];
  return [p.meal === 'leg' ? '那碗飯……你以前都把雞腿藏在最底下。' : '薑還是切得這麼厚。你以前最怕辣了。',
    p.gift === 'lamp' ? '燈還亮著。剛才敲門的人，真的是你。' : '傘底下的鞋子，是你排好的，對不對？'];
}
