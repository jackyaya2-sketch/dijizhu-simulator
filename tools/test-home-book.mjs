// 執行 node --test tools/test-home-book.mjs。直接使用遊戲邏輯，不需要 WebGL 或網路。
import test from 'node:test';
import assert from 'node:assert/strict';

const events = [];
globalThis.window = {track: {milestone: key => events.push(key)}};
globalThis.localStorage = {getItem: key => key === 'lang' ? 'zh' : null};
const {state: s, canRelight, ownerGuardsEmber} = await import('../js/core.js');
const {answerSister, endingIds, lastWords, lastPage} = await import('../js/last-page.js');
const {restoreBook, readBook, bookNotice, bookHTML, hasReply, addDrawing, shoeLine} = await import('../js/home-book.js');

test.beforeEach(() => {
  events.length = 0;
  Object.assign(s, {dayCount: 1, minutes: 1110, wardBlocks: 0, wardHits: 0, thankIncense: false, daily: {wishes: 0}, relitChapter: 0, incense: 60});
  Object.assign(s.story, {ch: 1, step: 0, hold: false, scene: null, ending:null, ends:[]});
  restoreBook();
});

test('兩願才可畫一張，換日不算天亮。重讀回信只統計一次', () => {
  s.book.wishes = 1;
  assert.equal(addDrawing('leg'), false);
  s.book.wishes = 2;
  assert.equal(addDrawing('house'), true);
  assert.equal(addDrawing('leg'), false);
  s.dayCount = 2; s.minutes = 359;
  restoreBook(JSON.parse(JSON.stringify(s.book)));
  assert.equal(hasReply(), false);
  s.minutes++;
  assert.equal(hasReply(), true);
  assert.match(bookHTML(), /小板凳/);
  readBook(); restoreBook(s.book); readBook();
  assert.deepEqual(events, ['drawing','reply']);
  assert.equal(bookNotice(), '');
});

test('跳過教學仍能留圖，雞腿收到不同回信', () => {
  s.daily.wishes = 2;
  restoreBook();
  assert(addDrawing('leg'));
  s.dayCount = 2; s.minutes = 360;
  assert.match(bookHTML(), /翅膀/);
  assert.doesNotMatch(bookHTML(), /小板凳/);
});

test('舊檔以仍有效的平安香和鎮煞命中為證，不把累積攔截除以三發印', () => {
  Object.assign(s, {dayCount: 2, wardBlocks: 7, wardHits: 2, thankIncense: true, daily: {wishes: 1}});
  restoreBook();
  assert.equal(s.book.wishes, 2);
  assert.equal(s.book.sent, 0);
  s.wardHits = 3;
  restoreBook();
  assert.equal(s.book.sent, 1);
  s.wardBlocks = s.wardHits = 0;
  restoreBook(s.book);
  assert.equal(s.book.sent, 1);
  assert.equal(s.book.blocks, 7);
});

test('不把舊檔未知值當成留畫或救人，不顯示未發生的劇情', () => {
  restoreBook({draw: '<img>', day: 1, wishes: 2, rain: 'lamp', door: 'safe', blocks: -5, sent: 5});
  assert.equal(s.book.sent, 0);
  assert.doesNotMatch(bookHTML(), /<img>|草鞋|令旗|那盞燈/);
  assert.equal(addDrawing('lamp'), false);
});

test('同一扇門，及時示警和主人自救的回應不同', () => {
  s.story.ch = 2;
  restoreBook({door: 'safe'});
  assert.match(bookHTML(), /叫我快跑/);
  restoreBook({door: 'late'});
  assert.match(bookHTML(), /好冰/);
  assert.doesNotMatch(bookHTML(), /還好有你/);
  s.story.hold = true;
  assert.equal(bookNotice(), '');
});

test('第四章只在危險且未開戰時續一次香，重選第五章不能再領', () => {
  s.story.ch = 4;
  s.incense = 26;
  assert(!canRelight());
  s.incense = 25;
  s.relitChapter = 3;
  assert(canRelight());
  s.story.scene = 'ch4';
  assert(!canRelight());
  s.story.scene = null;
  s.relitChapter = 4;
  assert(!canRelight());
  s.story.ch = 5;
  assert(!canRelight());
});

test('主人只在主線兩場對決護最後一炷香，通關後的再戰照常消耗', () => {
  for (const scene of [null, 'ch1', 'ch4', 'ch5', 'round']) {
    s.story.scene = scene;
    for (const n of [0, 1, 2]) {
      s.incense = n;
      assert.equal(ownerGuardsEmber(), n === 1 && (scene === 'ch4' || scene === 'ch5'));
    }
  }
});

test('認親時只引用第一章確實發生的事', () => {
  assert.match(answerSister({door:'safe'}), /叫他快跑/);
  assert.match(answerSister({door:'late'}), /發抖/);
  assert.doesNotMatch(answerSister({}), /快跑|發抖/);
});

test('結局只按存檔中三種有效的選擇計算，略過壞值和重複值', () => {
  assert.deepEqual(endingIds('open'), []);
  assert.deepEqual(endingIds(['justice', 'open', 'open', 'xxx', '<img>']), ['open','justice']);
  s.story.ch = 6; s.story.ends = ['open','open']; s.story.ending = 'open';
  const page = lastPage(s.story, {}, {open:{name:'門開了'}});
  assert.match(page, /結局 1／3/);
  assert.doesNotMatch(page, /硬擋到底|討回公道/);
  assert.match(page, /回到門前/);
});

for (const ending of ['open','justice','hold']) test('結局的最後一頁記得燈、傘，也容許未留畫 ' + ending, () => {
  s.story.ch = 6; s.story.ending = ending; s.story.ends = [ending];
  const responses = new Set();
  for (const rain of ['lamp','umbrella',null]) {
    restoreBook({rain});
    const text = lastWords(ending, s.book);
    assert(text && bookHTML().includes(text));
    if (rain) assert.match(text, rain === 'lamp' ? /燈/ : /傘/);
    responses.add(text);
  }
  assert.equal(responses.size, 3);
});

for (const id of ['lamp','umbrella']) test('孩子的畫留到草鞋才回收，不能事後重選 ' + id, () => {
  s.story.ch = 3;
  assert(addDrawing(id));
  assert(!addDrawing('lamp'));
  assert.doesNotMatch(bookHTML(), /是留給自己的|阿姊也要/);
  restoreBook(s.book);
  s.story.ch = 4;
  assert(bookHTML().includes(shoeLine()));
  assert.match(shoeLine(), id === 'lamp' ? /留給自己的/ : /阿姊/);
  s.story.ch = 3; s.story.step = 2; restoreBook();
  assert(!addDrawing(id));
});

test('第一晚的畫可以稍後再畫，橘子的腳印不會重複通知', () => {
  restoreBook({lit:true, lanterns:3, wishes:2, sent:1, blocks:3});
  readBook();
  assert.match(bookNotice(),/留張畫/);
  s.book.askedStove=true;
  s.book.paw=true;
  restoreBook(s.book);
  assert.match(bookNotice(),/橘子的腳印/);
  readBook();
  assert.match(bookNotice(),/留張畫/);
  assert(addDrawing('house'));
  assert.equal(bookNotice(),'');
  assert.match(bookHTML(),/橘子也要顧家/);
});
test('三種托夢回話只在清晨出現，讀檔不會重領或多報留畫', () => {
  for (const [firstDream,answer] of [['safe',/留盞燈/],['food',/雞腿也沒忘/],['door',/回頭檢查/]]) {
    s.dayCount=2; s.minutes=359;
    restoreBook({lit:true, lanterns:3, blocks:3, sent:1, firstDream});
    assert.match(bookNotice(),/聽見/);
    assert.doesNotMatch(bookHTML(),answer);
    readBook();
    s.minutes=360;
    restoreBook(s.book);
    assert.match(bookNotice(),/昨晚的夢/);
    assert.match(bookHTML(),answer);
    readBook(); restoreBook(s.book);
    assert.equal(bookNotice(),'');
    assert.equal(hasReply(),false);
  }
  assert.deepEqual(events,[]);
});
test('沒有完成三盞燈的舊檔與異常資料不補出托夢或腳印', () => {
  for(const input of [{blocks:2,lanterns:3,lit:true,firstDream:'safe',askedStove:true,paw:true},
      {blocks:3,lanterns:3,lit:true,firstDream:'<script>',paw:true},{},null]){
    restoreBook(input);
    assert.equal(s.book.firstDream,undefined);
    assert.equal(s.book.paw,undefined);
    assert.doesNotMatch(bookHTML(),/橘子也要顧家|昨晚有人|<script>/);
  }
});
