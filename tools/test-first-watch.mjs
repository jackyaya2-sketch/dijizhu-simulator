import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startWatch, waitForWatch, atTable, triesToSteal, readWatch } from '../js/first-watch.js';

const tick = (w, done=false, busy=false) => waitForWatch(w, done, busy);
test('先等照片心願結束，再留五秒讓訪客道別', () => {
  const w = startWatch();
  for (let i=0; i<65; i++) assert.equal(tick(w, i>57, true), 'wait');
  assert.equal(w.phase, 'photo');
  assert.equal(tick(w, true), 'wait');
  assert.deepEqual(w, {phase:'soon', left:5});
  for (let i=0; i<4; i++) assert.equal(tick(w), 'wait');
  assert.equal(tick(w), 'visit');
  assert.equal(w.left, 60);
  assert.ok(!atTable(w));
  assert.equal(triesToSteal(w, true, 80), false);
});
test('不接照片也能守家。玩家忙碌太久先讓出下一波，有空時照樣遇到', () => {
  const w = startWatch();
  for (let i=0; i<44; i++) tick(w);
  assert.equal(w.phase, 'photo');
  tick(w);
  assert.equal(w.phase, 'soon');
  for (let i=0; i<4; i++) tick(w);
  assert.equal(tick(w, false, true), 'later');
  assert.equal(tick(w, false, true), 'later');
  assert.deepEqual(readWatch(w), {phase:'soon', left:1});
  assert.equal(tick(w), 'visit');
  const busy = startWatch();
  for (let i=0; i<89; i++) assert.equal(tick(busy, false, true), 'wait');
  for (let i=0; i<200; i++) assert.equal(tick(busy, false, true), 'later');
  assert.deepEqual(readWatch(busy), {phase:'photo', left:1});
  assert.equal(tick(busy, true), 'wait');
  assert.deepEqual(busy, {phase:'soon', left:5});
});
test('無人防守時最多偷三點，存檔後不會立即多扣一次，低香火時停止', () => {
  let w = readWatch({phase:'table', left:58, shown:true});
  assert.ok(atTable(w));
  assert.equal(triesToSteal(w, false, 25), false);
  assert.equal(triesToSteal(w, false, 80), true);
  w = readWatch(w);
  const again = [];
  for (; w.left>0; w.left--) if (triesToSteal(w,false,70)) again.push(w.left);
  assert.deepEqual(again,[36,15]);
  assert.equal(w.loss,3);
});
test('預先按鎮煞仍然可以擋，不會憑空增加被偷的香火', () => {
  const w = readWatch({phase:'table', left:59, shown:true});
  for (let i=0; i<3; i++) assert.ok(triesToSteal(w,true,60));
  assert.equal(w.loss,0);
  w.saved=true;
  assert.deepEqual(readWatch(w),w);
});
test('舊檔不補做教學，續玩保留已擋下的記號，不重播謝詞', () => {
  for (const v of [undefined,null,{}, {phase:'soon',left:6},{phase:'photo',left:91},
      ...[0,61,-1,1.5,'1'].map(left=>({phase:'table',left})), {phase:'thanks',left:8}]) {
    assert.equal(readWatch(v),null);
  }
  const saved = {phase:'table',left:42,shown:true,loss:1,saved:true,sealed:true};
  assert.deepEqual(readWatch(saved),saved);
  assert.deepEqual(readWatch({...saved,shown:false}),{...saved,shown:false,loss:0,saved:false,sealed:false});
  assert.equal(readWatch({...saved,loss:100}).loss,0);
});
