// 主人平常會擲筊問你的事。答案大多在家裡看得到線索，不是亂猜；
// 你說不在、或一直沒反應，主人就自己決定，一定猜錯（wrong）。流程和按鈕在 lore.js 的 hooks.oracle
import { THREE, state, SFX, pick, addHaunt, addIncense, addMerit, hooks, ownerSees } from './core.js';
import { POI, registerProp, removeProp, roomName, insideHouse, liveMesh, scene } from './world.js';
import { toast } from './ui.js';
import { owner, say } from './visitors.js';
import { Kit, mt, cyl, tube } from './kit.js';
import { T } from './i18n.js';

const L = state.lore;
const PER_DAY = 2, GAP = 45;   // 一天最多幾題（收供品、推銷、颱風夜另外算）、兩題隔幾秒
let wait = 60, last = [], key = null;

const ghosts = () => state.visitors.filter(v => v.cls === 'spirit' && !v.gone && insideHouse(v.mesh.position.x, v.mesh.position.z)).length;   // 和灶神算的一樣
const right = (line, msg) => { say(owner, line); SFX.good(); toast(msg); };
const bad = (line, msg) => { say(owner, line); SFX.bad(); toast(msg); };

// ---------- 掉在地上的鑰匙 ----------
function keyKit() {
  const k = new Kit(), G = mt(0xf2c230, 0.3, { m: 0.5 }), ring = Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI * 2; return [Math.cos(a) * 0.06, 0.02, Math.sin(a) * 0.06]; });
  k.add(tube(ring, () => 0.012, 7), G); k.box(0.2, 0.02, 0.024, G, 0.155, 0.012, 0);
  k.box(0.02, 0.02, 0.05, G, 0.2, 0.012, 0.035); k.box(0.02, 0.02, 0.05, G, 0.24, 0.012, 0.035);
  k.add(cyl(0.04, 0.04, 0.016, 16, 0.004), mt(0xc22f27, 0.6), -0.1, 0.012, 0.02);
  return k;
}
function dropKey() {
  const at = pick(POI.lostSpots), m = liveMesh(keyKit(), at.x, 0.03, at.z, at.x);
  m.scale.setScalar(1.6);   // 大一點，手機上才看得到
  if (!m.parent) scene.add(m);
  key = registerProp(m, '🔑 主人的鑰匙', 0.03, 'key');
  return roomName(at.x, at.z);
}
function takeKey() {
  if (!key) return;
  hooks.release(key); removeProp(key); key = null;
}

// ---------- 題目 ----------
// ok：現在適不適合問；ask：回傳 hooks.oracle 要的東西
const ASKS = {
  ghost: {
    ok: () => true,
    ask() {
      const yes = n => right('果然有…我拜一下，請祂好好待著。', T`🧂 答對了：屋裡有 ${n} 位不是人，主人有了準備（鬧鬼${addHaunt(-5)}　功德+3）`);
      const miss = () => bad('可是我明明覺得怪怪的…', T`😰 答錯了，主人越想越毛（鬧鬼+${addHaunt(6)}）`);
      return {
        t: 30, yn: ['有', '沒有'], q: '主人問：現在家裡，有不是人的東西嗎？', ask: '家裡現在…有「那個」嗎？', tip: '👀 答案看得出來：影子、鏡子、橘子，或去廚房問灶神',
        yes() { const n = ghosts(); if (n) { yes(n); addMerit(3); } else miss(); },
        no() {
          if (ghosts()) { miss(); return; }
          right('那就好，是我想太多了。', T`😌 答對了：屋裡都是活人，主人安心了（鬧鬼${addHaunt(-4)}　功德+2）`); addMerit(2);
        },
        wrong() { bad(ghosts() ? '一定是我想太多，什麼都沒有。' : '一定有！我今晚不敢關燈了…', T`😰 主人猜錯了，越想越毛（鬧鬼+${addHaunt(6)}）`); },
      };
    },
  },
  key: {
    ok: () => !key,
    ask() {
      const real = dropKey(), others = [...new Set(POI.lostSpots.map(s => roomName(s.x, s.z)))].filter(r => r !== real);
      const said = Math.random() < 0.5 || !others.length ? real : pick(others), here = said === real;
      const found = () => { right('找到了！地基主真靈！', '🔑 答對了，主人很快就找到鑰匙（香火+4　功德+2）'); addIncense(4); addMerit(2); };
      const lost = () => { bad('怎麼找都沒有…', T`🔑 鑰匙其實在${real}，主人翻箱倒櫃找了好久（香火-3）`); addIncense(-3); };
      return {
        t: 45, yn: ['是', '不是'], q: T`主人問：我的鑰匙，是不是掉在${said}？`, ask: '我的鑰匙又不見了…', tip: T`🔑 去${said}看看，地上有沒有一把金色的鑰匙`,
        yes: () => (here ? found() : lost()), no: () => (here ? lost() : found()), wrong: lost, end: takeKey,
      };
    },
  },
  noise: {
    ok: () => state.haunt >= 15 && state.haunt < 40,
    ask: () => ({
      yn: ['是我', '不是我'], q: '主人問：最近家裡的怪聲音，是地基主弄的嗎？', ask: '半夜那些聲音…是您嗎？',
      yes: () => right('原來是地基主，那我就不怕了。', T`😌 主人知道是你，安心多了（鬧鬼${addHaunt(-6)}）`),
      no: () => bad('不是您？那…那是誰！？', T`😱 主人嚇得把棉被蓋到頭上（鬧鬼+${addHaunt(5)}）`),
      wrong: () => bad('一定是鬧鬼了！', T`😱 主人自己亂猜，嚇得不敢關燈（鬧鬼+${addHaunt(5)}）`),
    }),
  },
  stay: {
    ok: () => state.haunt >= 40,
    ask: () => ({
      yn: ['可以住', '快搬走'], q: '主人問：這間房子，我還能繼續住下去嗎？', ask: '地基主，我是不是該搬走…',
      yes: () => right('好，有您在，我再住住看。', T`🏠 主人決定留下來（鬧鬼${addHaunt(-8)}）`),
      no: () => bad('果然…我開始找房子好了。', T`📦 主人上網找起了新房子（鬧鬼+${addHaunt(8)}）`),
      wrong: () => bad('連地基主都不在了，還是搬走吧…', T`📦 主人上網找起了新房子（鬧鬼+${addHaunt(8)}）`),
    }),
  },
  food: {
    ok: () => !L.offerSure && !L.offerPlain,
    ask() {
      const plain = () => { L.offerPlain = true; };
      return {
        yn: ['好', '不要'], q: '主人問：明天拜雞腿便當，好嗎？', ask: '明天要拜什麼好呢…雞腿便當？',
        yes() { L.offerSure = true; right('好，明天就買雞腿！', '🍗 太好了，明天一定有雞腿便當！'); },
        no() { plain(); say(owner, '您想吃清淡一點啊？那就青菜。'); toast('🥬 你…你說不要雞腿？明天只有白飯配青菜'); },
        wrong() { plain(); bad('地基主應該想吃清淡一點吧？', '🥬 主人猜錯了：明天只有白飯配青菜…'); },
      };
    },
  },
  lotto: {
    ok: () => true,
    ask() {
      const buy = () => { bad('一張都沒中…', '🎫 主人買了一疊彩券，全部槓龜（香火-3）'); addIncense(-3); };
      return {
        yn: ['會中', '不會中'], q: '主人問：我今天去買彩券，會中嗎？', ask: '地基主，報個明牌好不好？',
        yes() {
          if (Math.random() < 0.15) { right('中了！真的中了！！', '🎉 主人中了小獎，買了好多供品謝你（香火+12）'); addIncense(12); } else buy();
        },
        no() { right('好吧，那我把錢省下來。', '🪙 主人把錢省下來，多買了一束香（香火+2）'); addIncense(2); },
        wrong: buy,
      };
    },
  },
};

const PITCH = ['scammer', 'charlatan', 'insurance'];   // 他們等一下自己會讓主人擲筊
const quiet = () => ownerSees() && !L.oracle && !L.going && !L.incenseDue && !state.tao.active && !state.tao.pending && !state.movingOut && !state.story.scene && !state.lockIn
  && !state.typhoon?.on && !owner.poss && !['door', 'bath'].includes(owner.goal) && state.weakTimer <= 0 && !state.intro && !state.nightStart && !['soon', 'table'].includes(state.firstWatch?.phase)
  && !state.visitors.some(v => !v.gone && (v.aggro > 0 || v.leading || PITCH.includes(v.type)));
function start(name) {
  const o = ASKS[name].ask();
  if (hooks.oracle(o)) return true;
  o.end?.();
  return false;
}
export function asksDawn() { L.askN = 0; wait = 40; }
export function asksSecond() {
  if (key && !L.oracle) takeKey();   // 問到一半主人出門或睡了
  if ((L.askN || 0) >= PER_DAY || !quiet() || --wait > 0) return;
  const can = Object.keys(ASKS).filter(k => !last.includes(k) && ASKS[k].ok());
  if (!can.length) { wait = 20; return; }
  const name = can.includes('stay') ? 'stay' : pick(can);
  if (!start(name)) { wait = 15; return; }
  last = [name, ...last].slice(0, 3); L.askN = (L.askN || 0) + 1; wait = GAP;
}
window.__asks = { start, ghosts, key: () => key };   // 測試用
