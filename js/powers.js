// 能力：功德每到一個門檻，就從三個裡面挑一個。各能力的效果寫在用到的地方（用 core.js 的 power(id) 查等級）。
import { state, SFX, hooks, pick, power, nextPower, gainMana, addMerit } from './core.js';
import { choose, dialog, toast, codexParts } from './ui.js';
import { T } from './i18n.js';
import { staring } from './gaze.js';

// fight：打架用得到的。每次至少會出現一個，才有辦法把打不贏的鬼變成打得贏
export const POWERS = {
  fist:   { ic: '👊', name: '重拳', max: 3, fight: true, note: '揮拳傷害多三成' },
  double: { ic: '🥊', name: '連環拳', max: 2, fight: true, note: '揮拳的速度變快三成' },
  stun:   { ic: '✋', name: '定身拳', max: 1, fight: true, note: '打中靈體，他會定住半秒' },
  throw:  { ic: '🏺', name: '神投手', max: 2, fight: true, note: '丟東西傷害 +25，神力只要 5' },
  burn:   { ic: '💡', name: '開燈驅邪', max: 2, fight: true, note: '開燈的那一刻，同一間房的惡鬼會被燙傷' },
  zap:    { ic: '⚡', name: '顯靈雷', max: 2, fight: true, note: '顯靈時劈傷身邊 6 公尺內的惡鬼' },
  gate:   { ic: '🏮', name: '門神站崗', max: 2, fight: true, note: '強敵一進屋，體力先少兩成' },
  drain:  { ic: '🍗', name: '越打越旺', max: 1, fight: true, note: '每打中惡鬼一下，神力 +4' },
  doll:   { ic: '🧍', name: '替身紙人', max: 1, note: '每天有一次，被打倒時由紙人代替' },
  step:   { ic: '💨', name: '神行', max: 2, note: '疾行再快兩成' },
  wall:   { ic: '👻', name: '穿牆術', max: 1, note: '穿牆每秒只要神力 1' },
  rich:   { ic: '🕯️', name: '香火旺', max: 2, note: '每 4 秒多回 1 點神力' },
  calm:   { ic: '🍵', name: '安家', max: 2, note: '鬧鬼漲得比較慢，少兩成' },
  eye:    { ic: '❗', name: '辨煞', max: 1, note: '屋裡有強敵時，他身上的「？」會變成紅色' },
  luck:   { ic: '🧧', name: '積德', max: 3, note: '每天清晨自動得到功德 2' },
  mana:   { ic: '🔋', name: '神力上限', max: 99, note: '神力上限 +30，並且補滿' },
};

let due = false, delay = 0;
hooks.powerUp = () => { if (!due) { due = true; delay = 2.8; } };
// 主線或打贏強敵送的：不佔功德的門檻
export function bonusPower(wait = 1.6) { state.powerBonus++; delay = Math.max(delay, wait); }

function draw() {
  const open = Object.keys(POWERS).filter(id => id !== 'mana' && power(id) < POWERS[id].max), out = [];
  const take = list => { const id = pick(list.filter(x => !out.includes(x))); if (id) out.push(id); };
  take(open.filter(id => POWERS[id].fight));
  for (let i = 0; i < 3 && out.length < 3; i++) take(open);
  while (out.length < 3 && !out.includes('mana')) out.push('mana');
  return out.sort(() => Math.random() - 0.5);
}
export function learn(id) {
  state.powers[id] = power(id) + 1;
  if (id === 'mana') { state.maxMana += 30; gainMana(999); }
  SFX.holy(); hooks.flash('rgba(253,224,71,0.35)');
  toast(T`${POWERS[id].ic} 學會了「${POWERS[id].name}」`);
  hooks.hud(); hooks.moved();
}
function offer() {
  const bonus = state.powerBonus > 0;
  const done = id => {
    if (bonus) state.powerBonus--; else state.powerNo++;
    due = state.merit >= nextPower(); delay = 1.2;
    learn(id);
  };
  choose('選一個新能力', '打不贏的鬼，靠這些慢慢變得打得贏。', draw().map(id => {
    const p = POWERS[id], n = power(id);
    return { ic: p.ic, label: p.name, sub: p.note, tag: n ? T`升到第 ${n + 1} 級` : '', fn: () => done(id) };
  }), 'cards');
}
export function powersTick(dt) {
  if (state.story.coda) return;   // 尾聲和最後一頁讀完，再選首通能力。
  if ((!due && !state.powerBonus) || staring()) return;   // 先看完眼前那個人的反應，再換裝、選能力
  if ((delay -= dt) > 0 || dialog.active || state.paused || state.gameOver || state.lore.oracle || state.lockIn || state.downT > 0) return;
  if (state.visitors.some(v => v.aggro > 0) && delay > -20) return;   // 打到一半不打斷
  offer();
}
export function powersDawn() {
  state.doll = true;
  if (power('luck')) { addMerit(2 * power('luck')); toast(T`🧧 積德：功德 +${2 * power('luck')}`); }
}
codexParts.push(() => {
  const got = Object.keys(POWERS).filter(id => power(id));
  return { name: '能力', items: [...got.map(id => T`${POWERS[id].ic} <b>${POWERS[id].name}</b> ${power(id)} 級：${POWERS[id].note}`), T`功德到 ${nextPower()} 可以再選一個`] };
});
window.__powers = { learn, offer, POWERS };
