// 執行 node --test tools/test-look.mjs。拿 player.js 裡轉頭的那一段來跑，檢查手指和滑鼠的各種放開方式。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const code = readFileSync(new URL('../js/player.js', import.meta.url), 'utf8')
  .match(/const wrapEl = \$\('canvas-wrap'\);[\s\S]*?(?=window\.addEventListener\('keydown')/)[0];

function screen() {
  const wrap = {}, win = {}, canvas = {}, button = {}, taps = [], player = { yaw: 0, pitch: 0 }, state = { walkTo: true };
  const on = map => (t, fn) => { (map[t] ||= []).push(fn); };
  runInNewContext(code, {
    $: () => ({ addEventListener: on(wrap), contains: t => t === canvas }), window: { addEventListener: on(win) },
    dialog: { active: false }, state, player, touchUI: true, steerByHand() {}, nudge() {}, tapPick: () => taps.push(1),
    clamp: (v, a, b) => Math.min(b, Math.max(a, v)), performance: { now: () => 0 }, Math,
  });
  const fire = (type, id, x = 0, { target = canvas, isPrimary = true, pointerType = 'touch' } = {}) => {
    const e = { pointerId: id, clientX: x, clientY: 0, target, isPrimary, pointerType };
    for (const fn of win[type] || []) fn(e);
    if (target === canvas) for (const fn of wrap[type] || []) fn(e);
  };
  const turn = (id, o) => { const y = player.yaw; fire('pointerdown', id, 0, o); fire('pointermove', id, 60, o); fire('pointerup', id, 60, o); return player.yaw !== y; };
  return { fire, turn, taps, player, state, button };
}

test('輕點不轉頭也不打斷帶路，滑過 10 像素才算轉頭', () => {
  const s = screen();
  s.fire('pointerdown', 1); s.fire('pointermove', 1, 3); s.fire('pointerup', 1, 3);
  assert.deepEqual([s.taps.length, s.player.yaw, s.state.walkTo], [1, 0, true]);
  assert(s.turn(2));
  assert.deepEqual([s.taps.length, s.state.walkTo], [1, false]);
});
test('漏掉一次放開，下一根手指照樣能轉頭和點東西', () => {
  const s = screen();
  s.fire('pointerdown', 1);
  assert(s.turn(2));
  s.fire('pointerdown', 3);
  s.fire('pointerdown', 4); s.fire('pointerup', 4);
  assert.equal(s.taps.length, 1);
});
test('正在轉頭時，第二根手指搶不走', () => {
  const s = screen();
  s.fire('pointerdown', 1);
  assert(!s.turn(2, { isPrimary: false }));
  s.fire('pointermove', 1, 60);
  assert.notEqual(s.player.yaw, 0);
});
test('滑鼠拖到按鈕上放開就停，下一次點擊有效', () => {
  const s = screen(), mouse = { pointerType: 'mouse' };
  s.fire('pointerdown', 1, 0, mouse); s.fire('pointermove', 1, 60, mouse);
  s.fire('pointerup', 1, 90, { ...mouse, target: s.button });
  const y = s.player.yaw;
  s.fire('pointermove', 1, 200, mouse);
  assert.equal(s.player.yaw, y);
  s.fire('pointerdown', 1, 200, mouse); s.fire('pointerup', 1, 200, mouse);
  assert.equal(s.taps.length, 1);
});
