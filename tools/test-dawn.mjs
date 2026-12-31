// 執行 node --test tools/test-dawn.mjs。清晨結算、看回信和快轉的流程，不需要 WebGL 或網路。
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

registerHooks({ load(url, ctx, next) {
  if (url.endsWith('/js/people.js')) return { shortCircuit: true, format: 'module', source: 'export let IDENT,GUIDE,STAT_GUIDE,CALM_GUIDE,TAO_GUIDE,LORE_GUIDE,HOME_GUIDE;' };
  return next(url, ctx);
} });
const calls = [], logs = [], ids = {};
globalThis.window = { addEventListener() {}, track: { milestone: k => logs.push(k) } };
globalThis.localStorage = { getItem: k => k === 'lang' ? 'zh' : null };
globalThis.ResizeObserver = class { observe() {} };
const body = ids['modal-body'] = {
  set innerHTML(html) {
    this.html = html;
    for (const id of ['until-dusk', 'dawn-reply', 'wait-first-dawn', 'wait-first-bed']) ids[id] = html.includes(`id="${id}"`) ? { click() { this.onclick(); } } : null;
    this.exit = { click() { this.onclick(); } };
  },
  querySelector() { return this.exit; }, querySelectorAll: () => [],
};
globalThis.document = {
  getElementById: id => (id in ids ? ids[id] : (ids[id] = { addEventListener() {}, dataset: {}, classList: { add() {} } })),
  documentElement: { style: { setProperty() {} } },
};
const { state: s, hooks } = await import('../js/core.js');
const { showSummary } = await import('../js/ui.js');
const { restoreBook } = await import('../js/home-book.js');
hooks.saveBook = () => {};

// 和 main.js 一樣：畫面打開以後，當天的成績馬上歸零
function dawn(canSkip = true) {
  showSummary(f => calls.push(f), canSkip);
  s.daily = { right: 0, wrong: 0, wishes: 0, merit: 0 };
}
test.beforeEach(() => {
  calls.length = logs.length = 0;
  Object.assign(s, { dayCount: 2, minutes: 360, gameOver: false, paused: false, wardHits: 3, wardBlocks: 3, daily: { right: 5, wrong: 1, merit: 25, wishes: 2, blocks: 3, recovered: 1 } });
  Object.assign(s.story, { ch: 1, step: 0, scene: null, hold: false });
  restoreBook({ draw: 'leg', day: 1, wishes: 2, lanterns: 3, blocks: 3, sent: 1, lit: true, firstDream: 'safe' });
});

test('看完回信回到同一張結算，成績不變，仍可快轉', () => {
  dawn();
  const before = body.html;
  ids['dawn-reply'].click();
  assert.match(body.html, /翅膀/);
  assert.deepEqual(logs, ['reply']);
  assert.deepEqual(calls, []);
  body.exit.click();
  assert.equal(s.paused, true, '回到結算時遊戲還停著');
  assert(!ids['dawn-reply'], '讀過的信不再提示');
  const grid = h => h.match(/dawn-grid">(.*?)<div class="m-note"/)[1];
  assert.equal(grid(body.html), grid(before));
  ids['until-dusk'].click();
  assert.deepEqual(calls, [true]);
  assert.equal(s.paused, false);
});
test('看完回信也能繼續巡屋，後面的事只接一次', () => {
  dawn(); ids['dawn-reply'].click(); body.exit.click(); body.exit.click();
  assert.deepEqual(calls, [false]);
  assert.equal(s.paused, false);
});
test('不看信直接巡屋或快轉，信仍算未讀', () => {
  dawn(); body.exit.click();
  dawn(); ids['until-dusk'].click();
  assert.deepEqual(calls, [false, true]);
  assert(!s.book.seen.reply);
});
test('不能快轉的清晨只有一個按鈕', () => {
  dawn(false);
  assert(!ids['dawn-reply'] && !ids['until-dusk']);
  body.exit.click();
  assert.deepEqual(calls, [false]);
});
test('沒留畫就沒有回信。遊戲結束的畫面不被蓋掉', () => {
  restoreBook({ wishes: 2 });
  dawn();
  assert(!ids['dawn-reply'] && ids['until-dusk']);
  const html = body.html;
  s.gameOver = true; dawn();
  assert.equal(body.html, html);
});
