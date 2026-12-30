import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGrid, findPath } from '../js/nav.js';
Object.defineProperty(globalThis, 'localStorage', { value:{ getItem:() => 'zh' }, configurable:true });
const { tr } = await import('../js/i18n.js');
const { readParcel, errand, packChoice, returnKnock, stormReply, porchPage, parcelNote } = await import('../js/porch.js');
const fresh = () => ({ ch:4, step:0, parcel:{} });

test('舊檔與異常記錄只恢復連續的步驟', () => {
  for (const value of [null, undefined, {meal:'x'}, {gift:'lamp',ready:true}]) assert.deepEqual(readParcel(value), {});
  assert.deepEqual(readParcel({meal:'soup', gift:'x', ready:true}), {meal:'soup'});
  const v = {meal:'leg',gift:'umbrella'};
  assert.deepEqual(readParcel({...v,ready:1,hint:'1',warned:'true'}), v);
  assert.deepEqual(readParcel({...v,ready:true,hint:true,warned:true,x:1}), {...v,ready:true,warned:true});
});

test('主線暫停、場景進行、尚未讀草鞋或已登陸時不接受操作', () => {
  for (const patch of [{ch:3},{ch:5},{step:1},{scene:'ch4'},{hold:true}]) {
    const s = {...fresh(), ...patch};
    assert.equal(errand(s,480), -1);
    assert.equal(packChoice(s,1112,0,0), null);
    assert.deepEqual(s.parcel, {});
  }
  assert.equal(errand(fresh(),0), -1);
  assert.deepEqual(stormReply({}), []);
});

test('天亮以後也能從頭做，讀檔和連點都不重複補給', () => {
  const s = fresh();
  assert.equal(packChoice(s,1112,1,0), null);
  assert.equal(packChoice(s,1112,0,2), null);
  assert.deepEqual(packChoice(s,1112,0,0), {incense:12,mana:0,refill:true,event:'porch'});
  s.parcel = readParcel(s.parcel);
  assert.equal(packChoice(s,1112,0,1), null);
  assert.match(tr(parcelNote(s)), /書房/);
  assert.deepEqual(packChoice(s,1112,1,0), {haunt:-10});
  assert.equal(errand(s,1112), 2);
  assert.match(tr(parcelNote(s)), /兩下/);
  assert.deepEqual(stormReply(s.parcel), []);
});

test('敲錯可看提示重試，保留警示紀錄，主線步驟不變', () => {
  const s = fresh();
  assert.deepEqual(packChoice(s,480,0,1), {incense:6,mana:30,refill:true,event:'porch'});
  assert.deepEqual(packChoice(s,480,1,1), {incense:8});
  assert.equal(packChoice(s,480,2,0), null);
  s.parcel.warned = true;
  assert.deepEqual(packChoice(s,1112,2,1), {retry:true});
  s.parcel = readParcel(s.parcel);
  assert.match(porchPage(2,s.parcel,{},3), /再試一次/);
  assert.deepEqual(packChoice(s,1112,2,0), {event:'ready'});
  assert.deepEqual(s, {ch:4,step:0,parcel:{meal:'soup',gift:'umbrella',warned:true,ready:true}});
  assert.equal(packChoice(s,1112,2,0), null);
  assert.equal(errand(s,1112), -1);
  assert.match(tr(parcelNote(s)), /門外/);
});

test('四種搭配都對應到門外回音與阿姊的兩句話', () => {
  for (const meal of ['soup','leg']) for (const gift of ['umbrella','lamp']) {
    const p = {meal,gift,ready:true}, lines = stormReply(p);
    assert.equal(lines.length,2);
    assert.match(lines[0], meal === 'leg' ? /雞腿/ : /薑/);
    assert.match(returnKnock(p), gift === 'lamp' ? /光/ : /傘/);
    assert.match(lines[1], gift === 'lamp' ? /燈/ : /傘/);
  }
  assert.match(porchPage(0,{}, {draw:'leg'},0), /捨得分/);
  const html = porchPage(1,{meal:'leg'},{rain:'lamp'},3);
  assert.match(html, /<svg/);
  assert.equal(html.match(/畫過/g).length,1);
});

test('倒地的地基主爬過床邊仍避牆，訪客仍繞家具', () => {
  const box = {minX:-.6,maxX:.6,minZ:-1,maxZ:1};
  const path = radius => findPath(-3,0,3,0,radius);
  buildGrid([box],[]);
  assert.deepEqual(path(.24), [{x:3,z:0}]);
  assert.ok(path(.3).some(pt => Math.abs(pt.z)>1));
  buildGrid([box],[box]);
  for (const r of [.24,.3,.36]) assert.ok(path(r).some(pt => Math.abs(pt.z)>1));
});
