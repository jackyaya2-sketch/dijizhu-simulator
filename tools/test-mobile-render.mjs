import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mobileProfile, mobileScale } from '../js/mobile-render.js';

const phone = ua => mobileProfile({ userAgent: ua }, true);
const ios = phone('iPhone OS Mobile Safari');
const threads = phone('iPhone OS Mobile Barcelona/350');
const slow = mobileProfile({ userAgent: 'Android', hardwareConcurrency: 4 }, true);
function run(scale, ms, n) {
  let ratio;
  for (let i = 0; i < n; i++) ratio = scale.sample(ms);
  return ratio;
}

test('桌機維持原來的設定。未回報硬體的手機不當成低階機', () => {
  assert.equal(mobileProfile({ userAgent:'Macintosh', maxTouchPoints:0, deviceMemory:4 }, false), null);
  assert.equal(mobileProfile({ userAgent:'Macintosh', maxTouchPoints:5 }, true).start, 2);
  assert.deepEqual(ios, {start:2, antialias:true, skyWidth:2048, cap:2});
  assert.deepEqual(phone('Android Mobile Chrome'), ios);
  assert.deepEqual(threads, {start:1.5, antialias:true, skyWidth:2048, cap:1.5});
  assert.deepEqual(phone('Android 13; wv) Chrome Mobile'), threads);
  assert.deepEqual(phone('Android Threads'), threads);
});

test('低階手機減少首幀像素、天空預算和反鋸齒負荷，旋轉畫面時保持原倍率', () => {
  assert.deepEqual(mobileProfile({userAgent:'Android Threads', deviceMemory:4, hardwareConcurrency:8}, true), slow);
  assert.deepEqual(slow, {start:1.25, antialias:false, skyWidth:1024, cap:1.5});
  for (const [profile, w, h] of [[slow,487,1055],[threads,585,1266],[ios,780,1688]]) {
    const scale = mobileScale(profile), ratio = scale.resize(390,844,3);
    assert.deepEqual([Math.floor(390*ratio),Math.floor(844*ratio)], [w,h]);
    assert.equal(scale.resize(844,390,3),ratio);
    assert.equal(scale.resize(320,568,1),1);
    assert.equal(run(scale,16,800),1);
  }
});

test('固定 30 fps 時不反覆調整。之後變慢仍可重新降載，順暢一段時間才升回', () => {
  const s = mobileScale(threads);
  assert.equal(s.resize(390,844,3),1.5);
  assert.equal(run(s,1000/30,37),1.25);
  assert.equal(run(s,1000/30,37),1.5);
  assert.equal(run(s,1000/30,370),1.5);
  assert.equal(run(s,50,25),1.25);
  assert.equal(run(s,22,60),1.25);
  assert.equal(run(s,16,300),1.25);
  assert.equal(run(s,16,2000),1.25);
  assert.equal(run(s,16,12000),1.5);
});

test('降下來有變順就記住三分鐘，不來回切換。社群內建瀏覽器最高 1.5 倍', () => {
  const s = mobileScale(ios);
  assert.equal(s.resize(390,844,3),2);
  assert.equal(run(s,50,25),1.5);
  assert.equal(run(s,22,60),1.5);
  assert.equal(run(s,16,2000),1.75);   // 只試比剛才跑不動的 2 倍低一級
  assert.equal(run(s,16,12000),2);
  // 1.5 倍順、1.75 倍卡的手機：試一次就停在 1.5，不每二十幾秒來回切
  const flip = mobileScale(ios);
  flip.resize(390,844,3);
  run(flip,50,25); run(flip,16,60);
  let changes = 0, last = 1.5;
  for (let i = 0; i < 6000; i++) { const r = flip.sample(last > 1.5 ? 29 : 16); if (r !== last) { changes++; last = r; } }
  assert.ok(changes <= 2, `一百多秒內換了 ${changes} 次`);
  const t = mobileScale(threads);
  assert.equal(t.resize(390,844,3),1.5);
  assert.equal(run(t,16,3000),1.5);
});

test('降到最低倍率後，四十幾格也能慢慢升回來', () => {
  const s = mobileScale(slow);
  assert.equal(s.resize(390,844,3),1.25);
  assert.equal(run(s,50,25),1);
  assert.equal(run(s,22,60),1);
  assert.equal(run(s,22,9000),1.25);
});

test('背景、暫停與單次載入停頓不會降低解析度，連續順暢才增加', () => {
  const s = mobileScale(threads);
  s.resize(390,844,3);
  for (const gap of [0, 550, 3000]) {
    assert.equal(run(s,40,29),1.5);
    assert.equal(s.sample(gap),1.5);
  }
  assert.equal(run(s,16,299),1.5);
  assert.equal(s.sample(16),1.5);
  const i = mobileScale(phone('Android Mobile Chrome'));
  i.resize(390,844,3);
  assert.equal(run(i,50,25),1.5);
  assert.equal(run(i,16,14000),2);
});
