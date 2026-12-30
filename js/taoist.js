// 道士：鬧鬼值到 30 / 50 / 80，主人會打電話請道士。道士看得見地基主，而且會把他當成鬼。
//   第一級：一個人巡視全屋，要躲好
//   第二級：三個道士分區搜屋，藏身處也會被打開檢查，待得比較久
//   第三級：大師兄帶一個道士來，大師兄會從遠處放閃電
import { inviteSOS } from './share.js';
import { gaze, settled } from './gaze.js';
import { THREE, state, player, SFX, rand, pick, dist2, lerpAngle, blobShadow, disposeTree, addHaunt, addIncense, addMerit, ownerSees, hooks, homeDay } from './core.js';
import { guiding } from './guide.js';
import { scene, POI, STREET, doorWalkers, roomAt, insideHouse, losClear, lightOn, setSeal, setPapers, hideSpots, flickerRoom } from './world.js';
import { IDENT, buildFigure, randomLook, animateFigure, makeLabel, setLabel } from './people.js';
import { toast, banner, flash, Bubble, setStatusBar } from './ui.js';
import { owner, cat, setDest, stepAgent, faceTo, say, extraBubbles, hitPlayer, banish, stillHere, dreadAt } from './visitors.js';
import { T } from './i18n.js';
import { Puffs } from './fx.js';
import { prepare } from './figures.js';
import { palmOrb, boltRing, fireBolt, updateBolts } from './bolt.js';

const TH = { 1: 30, 2: 50, 3: 80 }, REST = 60;   // REST：道士走後至少隔幾秒，主人才會再打電話
let restT = 0;
const TIER_NAME = { 1: '一人巡視', 2: '三人搜屋', 3: '大師兄出馬' };
const CALL_DELAY = 30, SEARCH_TIME = { 2: 180, 3: 150 };   // 搜屋的秒數從進門開始算；第一級走完一圈大約 2 分鐘
// 進門這一趟按同一個上限搜查，跨清晨或劇情進度改變時不會突然延長。
function trainingLimit() {
  const {ch, hold} = state.story;
  if (hold) return 0;
  if (homeDay() === 2 && ch === 1) return 50;
  return homeDay() === 3 && ch >= 1 && ch <= 3 ? 90 : 0;
}
const TEAM = { 1: ['master'], 2: ['master', 'bell', 'mirror'], 3: ['senior', 'master'] };
const RANGE = { mirror: [10, 25], senior: [12, 38] };   // 看多遠、視野一半的角度；其他人是 7 公尺、55 度
const ZONES = [['entry', 'bath', 'balcony', 'kitchen'], ['living', 'study', 'bedroom'], ['guest', 'storage', 'tea']];
const tao = state.tao;
const taoists = [];
let ev = null, safeT = 0;   // safeT：剛從地板冒出來時，道士還沒看到你的時間
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

// 地上的視野扇形：邊緣一條清楚的線，裡面淡淡的
const coneMap = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [t, a] of [[0, 0.85], [0.25, 0.5], [0.8, 0.42], [0.955, 0.55], [0.965, 1], [1, 1]]) g.addColorStop(t, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
})();

// ---------- 建立一個道士 ----------
function makeTaoist(role, i) {
  const senior = role === 'senior', fig = buildFigure(senior ? { ...SENIOR } : randomLook({ shirt: '黃衣', hat: 'tao', carry: role === 'master' ? 'sword' : role, old: role === 'master', scale: role === 'master' ? 1.04 : 0.96 }));
  const mesh = fig.group;
  mesh.add(blobShadow(1.0, 1.0));
  const [range, deg] = RANGE[role] || [7, 55], half = deg * Math.PI / 180;
  // 視野扇形：畫在地上，讓玩家看得懂他看得到哪裡
  const cone = new THREE.Mesh(
    new THREE.CircleGeometry(range, 28, -Math.PI / 2 - half, half * 2),
    new THREE.MeshBasicMaterial({ map: coneMap, color: 0xfde047, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide })
  );
  cone.material.userData.keepMap = true;
  cone.rotation.x = -Math.PI / 2;
  const coneG = new THREE.Group();
  coneG.position.y = 0.04;
  coneG.add(cone);
  mesh.add(coneG);
  const mark = makeLabel('？', '#fde047');
  mark.position.y = 2.4; mark.scale.set(0.9, 0.2, 1); mark.visible = false;
  mesh.add(mark);
  mesh.position.set(STREET.x + (i - 1) * 0.9, 0, STREET.z - i * 0.4);
  scene.add(mesh);
  const t = {
    role, fig, mesh, cone, coneG, mark, range, half, bubble: new Bubble(),
    path: null, pi: 0, moving: false, mode: 'patrol', meter: 0, lostT: 0, atkCd: 0,
    route: [], ri: 0, waitT: 0, holdT: 0, hearT: 0, bellT: rand(5, 9), talT: 3, reT: 0,
    last: null, foe: null, met: ev.met, reply: null, phase: Math.random() * 6, gone: false, pose: 'idle',
  };
  if (senior) {   // 掌心的光球、腳下的落點圈、身上飄著的紫黑色煙
    t.orb = palmOrb(); t.orb.g.position.set(0.106, -0.52, 0.06); fig.armR.add(t.orb.g);
    t.ring = boltRing(); t.cast = null; t.castCd = 1.2; t.gloomT = 6;
    t.fume = new Puffs(16, 0x1a0b2e); scene.add(t.fume.mesh);
    t.fumes = Array.from({ length: 16 }, (_, k) => ({ k: k / 16, a: k * 2.4, x: 0, z: 0, live: false }));
  }
  taoists.push(t);
  extraBubbles.push(t);
  return t;
}
function removeTaoist(t) {
  t.gone = true;
  scene.remove(t.mesh);
  disposeTree(t.mesh);
  t.bubble.dispose();
  if (t.ring) { t.ring.dispose(); scene.remove(t.fume.mesh); t.fume.mesh.geometry.dispose(); t.fume.mat.dispose(); }
  const i = extraBubbles.indexOf(t);
  if (i >= 0) extraBubbles.splice(i, 1);
  taoists.splice(taoists.indexOf(t), 1);
}
const SENIOR = { cast: 'senior', scale: 1.14 };
const goNext = t => { const r = t.route[t.ri]; if (r) setDest(t, r.x, r.z); };
function backToPatrol(t) {
  t.mode = 'patrol'; t.meter = 0; t.lostT = 0; t.waitT = 0;
  stopCast(t); goNext(t);
}

// ---------- 事件開始與結束 ----------
function patrolPoints(rooms) { return POI.patrol.filter(p => rooms.includes(p.room)).map(p => ({ x: p.x, z: p.z, wait: 2.5 })); }
function startEvent(tier) {
  tao.pending = null;
  tao.active = tier;
  ev = { tier, met: new Set(), t: 0, spotted: false, ended: false, entered: false, training: trainingLimit() };
  SFX.taobell();
  TEAM[tier].forEach((role, i) => {
    const t = makeTaoist(role, tier === 1 ? 1 : i);
    if (tier === 1) t.route = POI.patrol.map(p => ({ x: p.x, z: p.z, wait: 2.5 }));
    else for (let k = 0; k < 3; k++) {   // 每個人從不同的區域開始，一區一區搜，順便打開一個藏身處
      const zone = ZONES[(i + k) % 3];
      t.route.push(...patrolPoints(zone));
      const spots = hideSpots.filter(s => zone.includes(roomAt(s.x, s.z)?.id));
      if (spots.length) { const s = pick(spots); t.route.push({ x: s.x, z: s.z, wait: 2.2, spot: s }); }
    }
    goNext(t);
  });
  if (tier === 1) banner('道士上門巡視', 'bad', '他看得見你，會把你當成鬼　快躲起來');
  else if (tier === 2) banner('三個道士來搜屋', 'bad', ev.training
    ? T`藏身處也會被打開檢查　撐過 ${ev.training} 秒` : '藏身處也會被打開檢查　要撐 3 分鐘');
  else banner('天色突然暗了下來', 'bad', '道士把大師兄請來了');
}
function endEvent(kind) {
  if (!ev || ev.ended) return;
  ev.ended = true;
  const { tier, spotted } = ev;
  if (kind === 'vouch') {
    addHaunt(-15);
    banner('道士收工了', 'good', '陰陽眼朋友替你說話　鬧鬼 -15');
  } else if (kind === 'respect') {
    addHaunt(-10);
    banner('道士向你行禮', 'holy', '護宅正神，道士認得　鬧鬼 -10');
  } else if (tier === 1) {
    if (spotted) banner('道士：這屋子果然有東西', 'bad', T`主人更害怕了　鬧鬼 +${addHaunt(8)}`);
    else { addHaunt(-10); banner('道士：沒什麼異狀', 'good', '主人安心了　鬧鬼 -10'); }
  } else if (spotted) {
    banner(tier === 3 ? '大師兄：此宅妖氣太重' : '道士：此宅不乾淨', 'bad', T`主人嚇壞了　鬧鬼 +${addHaunt(10)}`);
  } else if (tier === 2) {
    addHaunt(-20); addMerit(3); banner('道士：查無異狀', 'good', '三個人都沒找到你　鬧鬼 -20　功德 +3');
  } else {
    addHaunt(-25); addMerit(5); banner('大師兄：看來是我多慮了', 'good', '你躲過了大師兄　鬧鬼 -25　功德 +5');
  }
  tao.sealed = false; setSeal(false); setPapers(false);
  tao.watched = false;
  for (const t of taoists) {
    finishFoe(t); stopCast(t);
    t.mode = 'leave'; t.meter = 0; t.mark.visible = false; t.coneG.visible = false;
    setDest(t, STREET.x + rand(-0.6, 0.6), STREET.z);
  }
}

// ---------- 視線 ----------
function sees(t) {
  if (state.hiding || safeT > 0) return false;   // 趴著爬也看得到
  const p = t.mesh.position, d = dist2(p.x, p.z, player.x, player.z);
  const room = roomAt(player.x, player.z);
  const k = room && !lightOn(room.id) ? 0.5 : 1;   // 關燈的房間，他只看得到一半遠
  t.cone.scale.setScalar(k);
  if (d > t.range * k) return false;
  if (d > 1.1) {
    const facing = t.mesh.rotation.y + t.fig.head.rotation.y;
    if (Math.abs(wrap(Math.atan2(player.x - p.x, player.z - p.z) - facing)) > t.half) return false;
  }
  return losClear(p.x, p.z, player.x, player.z);
}
// 打人時喊的話，不會連續喊同一句
const HIT_LINES = ['孽畜！', '哪裡走！', '著！', '急急如律令！', '看劍！'], CRAWL_HIT = ['孽畜！', '哪裡走！', '孽畜，還想爬！'];
// 道士動手。回傳 true：把你打倒了
function strike(t, dmg, lines = HIT_LINES) {
  const crawling = state.weakTimer > 0;
  const list = crawling ? CRAWL_HIT : lines;
  t.hitLine = pick(list.length > 1 ? list.filter(l => l !== t.hitLine) : list);
  t.bubble.shout(t.hitLine, 1.8);
  if (t.role !== 'senior') t.swingT = 0.5;
  hitPlayer(dmg, true);
  if (state.downT <= 0) return false;
  if (ev.tier >= 2 && !crawling) { addIncense(-10); toast('💫 被道士打散了（香火-10）'); }   // 爬行中再被打，香火不重複扣
  if (ev.training) {
    // 道士以為收掉了，按被發現結算，解除封門和施法，讓玩家爬回矮桌。
    ev.spotted = true;
    endEvent('done');
    return true;
  }
  for (const o of taoists) if (o.mode === 'chase') backToPatrol(o);   // 道士以為收掉了
  return true;
}
hooks.chased = () => taoists.some(t => t.mode === 'chase');
hooks.priestNear = (x, z) => taoists.some(t => dist2(t.mesh.position.x, t.mesh.position.z, x, z) < 10);
function spotted(t) {
  ev.spotted = true;
  const medium = state.visitors.find(v => v.type === 'medium' && !v.gone && insideHouse(v.mesh.position.x, v.mesh.position.z));
  if (medium) {
    say(medium, '師父，那是地基主啦！');
    say(t, '原來是宅神，失敬失敬。');
    ev.spotted = false;
    endEvent('vouch');
    return;
  }
  if (ev.tier === 1 && state.rank >= 4) {
    say(t, '原來是護宅正神，失敬。');
    ev.spotted = false;
    endEvent('respect');
    return;
  }
  say(t, t.role === 'senior' ? ['妖孽，找到你了！', '在我面前，你無所遁形！'] : ['何方妖孽！', '哪裡跑！', '孽障，現形了！']);
  SFX.drum();
  toast(ev.tier === 3 ? '❗ 被發現了！大師兄會放閃電，快躲到牆後面' : '❗ 被道士發現了！離開他的視線 4 秒才甩得掉');
  ev.last = { x: player.x, z: player.z };
  for (const o of taoists) if (o === t || ['patrol', 'search', 'look'].includes(o.mode)) chase(o);
}
// 改去追你。手上正在收的靈體先收完，不會放他走
function chase(t) {
  finishFoe(t);
  t.mode = 'chase'; t.lostT = 0; t.reT = 0;
}
function finishFoe(t) {
  const x = t.foe; t.foe = null;
  if (!x) return;
  if (t.role === 'senior' && stillHere(x)) shoot(t, x.mesh.position);
  const inside = x.inside;
  if (banish(x, inside ? '我恨……！' : '啊啊啊——')) toast(inside ? '⚔️ 道士把水鬼從主人身上趕出來了' : '⚔️ 道士把屋裡的髒東西收掉了');
}

// ---------- 大師兄 ----------
// 蓄力 1.25 秒：前 0.8 秒落點跟著你，最後 0.45 秒定住不動，這時跑開就打不到；牆擋得住
const CAST = { wind: 1.25, lock: 0.8, far: 13, r: 1.15, cd: 3.6, dmg: 20 };
const CAST_LINES = ['五雷正法！', '九天應元，雷聲普化！', '天雷，落！'], BOLT_LINES = ['孽畜，受死！', '看你往哪裡逃！', '魂飛魄散吧！'];
const palm = new THREE.Vector3(), spot = new THREE.Vector3();
function shoot(t, at) {
  t.fig.group.updateMatrixWorld(true); t.orb.g.getWorldPosition(palm);
  fireBolt(palm, spot.set(at.x, 0.5, at.z));
  SFX.bolt(); flash('rgba(190,150,255,0.42)');
  const room = roomAt(at.x, at.z); if (room) flickerRoom(room.id, 0.35);
}
function stopCast(t) {
  if (!t.cast) return;
  t.cast = null; t.castCd = 1.5; t.ring.hide();
}
function startCast(t) {
  t.cast = { t: 0, x: player.x, z: player.z };
  t.bubble.shout(pick(CAST_LINES), 1.4);
  SFX.charge();
}
function castTick(t, dt, vis, time) {
  const c = t.cast; c.t += dt;
  const locked = c.t >= CAST.lock;
  if (!locked && vis) { c.x = player.x; c.z = player.z; }
  t.mesh.rotation.y = lerpAngle(t.mesh.rotation.y, Math.atan2(c.x - t.mesh.position.x, c.z - t.mesh.position.z), Math.min(1, dt * 9));
  t.ring.show(c.x, c.z, Math.min(1, c.t / CAST.wind), locked, time);
  if (c.t < CAST.wind) return false;
  t.cast = null; t.castCd = CAST.cd; t.recoilT = 0.5; t.ring.hide();
  shoot(t, c);
  const p = t.mesh.position;
  if (dist2(player.x, player.z, c.x, c.z) < CAST.r && !state.hiding && state.downT <= 0 && safeT <= 0 && losClear(p.x, p.z, player.x, player.z)) {
    toast(T`⚡ 被閃電打中了（神力-${CAST.dmg}）`);
    return strike(t, CAST.dmg, BOLT_LINES);
  }
  state.shakeTime = Math.max(state.shakeTime, 0.18);
  return false;
}
// 一進門：和惡靈現形一樣，全屋的燈亂閃、低沉的轟鳴、畫面邊緣變色，再加一聲雷
function seniorArrives(t) {
  dreadAt(t.mesh.position, 0xa35bff, 'violet'); SFX.thunder();
  banner('大師兄來了！', 'bad', '他會從遠處放閃電　看到地上的紫圈就跑，躲到牆後面', 1100);
  gaze([t], () => say(t, '好重的妖氣…出來！'));
}
function seniorTick(t, dt, time) {
  const p = t.mesh.position;
  for (const s of t.fumes) {
    s.k += dt * 0.5;
    if (s.k >= 1 || !s.live) { if (s.k >= 1) s.k -= 1; s.live = true; s.x = p.x + Math.sin(s.a) * 0.3; s.z = p.z + Math.cos(s.a) * 0.3; s.a += 1.7; }
    t.fume.set(t.fumes.indexOf(s), s.x + Math.sin(time + s.a) * 0.1, 0.05 + s.k * 1.1, s.z, 0.3 + s.k * 0.6, Math.sin(s.k * Math.PI) * 0.42, s.a + time * 0.4);
  }
  t.fume.flush();
  const k = t.cast ? Math.min(1, t.cast.t / CAST.wind) : t.mode === 'fight' && t.foe ? Math.max(0.15, 1 - t.holdT / 3) : t.mode === 'chase' ? 0.18 : 0;
  t.orb.set(k, time);
  if (t.mode === 'leave' || !insideHouse(p.x, p.z)) return;
  if ((t.gloomT -= dt) <= 0) {   // 他在的房間燈會閃，遠處悶雷
    t.gloomT = rand(8, 13); const room = roomAt(p.x, p.z);
    if (room) flickerRoom(room.id, 0.4);
    if (Math.random() < 0.5) SFX.thunder(); else SFX.moan();
  }
}
// 擺姿勢：蓄力時右手舉到臉旁邊，打出去時往前推
function seniorPose(t, dt) {
  const f = t.fig;
  if (t.cast || (t.mode === 'fight' && t.foe)) { f.armR.rotation.set(-2.25, 0, 0.28); f.armL.rotation.set(-1.15, 0, 0.5); f.body.rotation.x -= 0.08; }
  else if (t.recoilT > 0) { t.recoilT -= dt; const k = Math.max(0, t.recoilT / 0.5); f.armR.rotation.set(-1.55 * k, 0, 0); f.body.rotation.x += 0.22 * k; }
}

// 巡視途中遇到屋裡的每一位都會開口，對方也會回話；說的話也是辨識的線索
// 三個人一起來時，同一位只由先遇到的那個人搭話
// how：greet 說兩句就走、bow 行禮、banish 請出去、fight 動手收掉。前一句是道士說的，後一句是對方回的
const MEET = {
  friend: ['greet', '施主別怕，我來看看風水。', '師父辛苦了，喝杯茶吧。'],
  medium: ['greet', '你也看得到，對吧？', '看得到，可是他不壞啊。'],
  delivery: ['greet', '走路小心，別踩到我的符。', '不好意思，外送借過！'],
  repair: ['greet', '水管通了，煞氣也會少一半。', '蛤？我只會修水管啦。'],
  neighbor: ['greet', '施主，做法事的時候別亂走。', '師父，這家真的有鬼喔？'],
  thief: ['greet', '施主…你的神色怎麼這麼慌？', '沒、沒有啊，我走錯間。'],
  scammer: ['greet', '貧道不投資，謝謝。', '師父，這個真的穩賺啦！'],
  charlatan: ['greet', '這位道友，師承何處？', '呃…我、我趕時間。'],
  streamer: ['greet', '別拍了，對神明不敬。', '各位，是真的道士耶！'],
  kid: ['greet', '小朋友，你在跟誰說話？', '祕密，嘻嘻。'],
  insurance: ['greet', '貧道命硬，不用保險。', '意外險也可以參考看看…'],
  drunk: ['greet', '滿身酒氣…施主，這是你家嗎？', '嗝…你的帽子好高…'],
  hexer: ['greet', '你身上怎麼有符灰的味道？', '你、你聞錯了。'],
  deity: ['bow', '弟子拜見福德正神。', '嗯，辛苦你了。'],
  ancestor: ['bow', '府上祖先，打擾了。', '有勞師父，顧好我的子孫。'],
  reaper: ['bow', '差爺辛苦。', '公務在身，借過。'],
  flag: ['bow', '冤有頭債有主，這我管不了。', '…知道就好，別插手。'],
  peer: ['banish', '咦，隔壁的？這裡不是你家，請回。', '好啦好啦。'],
  wander: ['banish', '塵歸塵，土歸土，去！', '我走、我走…'],
  hungry: ['banish', '餓了等普渡，別搶人家的供品！', '人家真的很餓嘛…'],
  evil: ['fight', '孽障，看劍！', '臭道士…少管閒事！'],
  water: ['fight', '水裡的東西，也敢上岸害人！', '我恨…'],
  imp: ['fight', '誰家養的小鬼，還不束手就擒！', '嘻嘻，抓不到我～'],
  fake: ['fight', '冒充神明，好大的膽子！', '放、放肆！本神…'],
  fierce: ['bow', '這、這個我惹不起，告辭。', '……'],
  tiger: ['greet', '老人家，這麼晚還在外面？', '我來看看小朋友呀。'],
  moshin: ['banish', '山裡的東西，別下來害人！', '嘻嘻，走囉。'],
  sister: ['bow', '黑令旗…恕我不能插手。', '你也走吧。'],
  guest: ['greet', '你找誰？', '我等這家的主人。'],
};
const ID = new Map(Object.entries(IDENT).map(([id, d]) => [d, id]));
function near(t, q, r) {
  const p = t.mesh.position;
  return insideHouse(q.x, q.z) && dist2(p.x, p.z, q.x, q.z) < r && losClear(p.x, p.z, q.x, q.z);
}
function meet(t, who, how, line, answer) {
  t.met.add(who);
  faceTo(t, who.mesh.position);
  say(t, line);
  t.reply = answer ? { who, line: answer, t: 1.7, late: 0 } : null;
  if (t.mode === 'patrol') { t.mode = how === 'fight' ? 'fight' : how === 'bow' ? 'bow' : 'greet'; t.holdT = how === 'fight' ? 4 : 3; }
}
// 對方等道士講完再回話；剛好正在講別的就稍等一下
function tickReply(t, dt) {
  const r = t.reply;
  if (!r || (r.t -= dt) > 0) return;
  if (r.who.lineQ && (r.late += dt) < 6) return;   // 正在跟別人談事情，講完再回
  t.reply = null;
  if (r.who.lineQ || (r.who.def && !stillHere(r.who))) return;
  r.who.barkT = Math.max(r.who.barkT || 0, 5);   // 回完話先別急著自言自語
  say(r.who, r.line);
}
function reactAll(t) {
  for (const v of state.visitors) {
    if (t.met.has(v) || v.fleeing || !stillHere(v) || !near(t, v.mesh.position, 5)) continue;
    const [how, line, answer] = MEET[ID.get(v.def)] || [];
    if (!how || (how === 'fight' && taoists.some(o => o.foe === v))) continue;
    if (how !== 'banish' && v.party?.some(x => t.met.has(x))) { t.met.add(v); continue; }   // 結伴來的，打一次招呼就好
    if (v.inside) { meet(t, v, 'fight', '妖孽，從施主身上出來！', '我恨…'); owner.frozen = 4.2; t.foe = v; return; }   // 附在主人身上的水鬼
    meet(t, v, how, line, how === 'banish' ? null : answer);
    if (how === 'banish') {
      banish(v, answer);
      if (v.side === 'wander' && v.wish && !v.pal) toast('🧂 道士把孤魂趕走了，他的心願來不及完成');
    } else if (how === 'fight') t.foe = v;
    return;
  }
  if (!t.met.has(owner) && owner.visible && !owner.poss && near(t, owner.mesh.position, 4)) {
    if (owner.lying) meet(t, owner, 'greet', '噓…屋主睡著了，小聲點。', null);
    else meet(t, owner, 'greet', '施主放心，我四處看看。', '拜託師父了，我最近都不敢關燈睡。');
  } else if (!t.met.has(cat) && near(t, cat.mesh.position, 3)) meet(t, cat, 'greet', '好貓。你看得到什麼，對吧？', '喵～');
}

// ---------- 每幀 ----------
function updateOne(t, dt, time) {
  const p = t.mesh.position;
  t.moving = false; t.pose = 'idle';
  t.atkCd -= dt;
  tickReply(t, dt);
  let headWant = 0;
  doorWalkers.push(p);   // 離開時也要走門
  if (t.role === 'senior') seniorTick(t, dt, time);
  if (t.mode === 'leave') {
    if (stepAgent(t, dt, 2.1)) removeTaoist(t);
    else animateFigure(t.fig, time, t.moving, 'idle', t.phase);
    return;
  }
  if (!ev.entered && insideHouse(p.x, p.z)) {
    ev.entered = true;
    SFX.arrive();
    setPapers(true);
    tao.sealed = true; setSeal(true);
    toast('📜 道士貼上封門符，你出不了屋子');
    if (!insideHouse(player.x, player.z)) {
      player.x = POI.altarFront.x; player.z = POI.altarFront.z;
      SFX.phase(); flash('rgba(250,204,21,0.45)');
      toast('📜 封門符把你拉回了矮桌旁');
    }
  }
  if (t.role === 'senior' && !t.arrived && insideHouse(p.x, p.z)) { t.arrived = true; seniorArrives(t); }
  const vis = sees(t);
  const d = dist2(p.x, p.z, player.x, player.z);
  if (vis) { ev.last = { x: player.x, z: player.z }; tao.watched = true; }

  if (t.mode === 'chase') {
    t.reT -= dt;
    const goal = vis || !ev.last ? player : ev.last;
    if (t.reT <= 0) { t.reT = 0.4; setDest(t, goal.x, goal.z); }
    t.lostT = vis ? 0 : t.lostT + dt;
    if (t.role === 'senior') {   // 大師兄：看得到你就站定放雷，看不到才走過去
      t.castCd -= dt;
      if (t.cast) { if (castTick(t, dt, vis, time)) return; }
      else if (vis && d < CAST.far && t.castCd <= 0 && state.downT <= 0) startCast(t);
      else if (vis && d < 6) faceTo(t, player);
      else stepAgent(t, dt, 2.6);
    } else if (d > 1.2) stepAgent(t, dt, 3.6); else faceTo(t, player);
    if (vis && d < 1.6 && t.atkCd <= 0 && !t.cast) {
      t.atkCd = 1.3;
      if (strike(t, 20)) return;
    }
    // 師父會丟符把你定住
    if (t.role === 'master' && ev.tier === 2) {   // 和大師兄同場時不定身，不然閃電躲不掉
      t.talT -= dt;
      if (vis && d > 2 && d < 6.5 && t.talT <= 0) {
        t.talT = 8;
        state.stunT = 2;
        say(t, '定！');
        SFX.ward(); flash('rgba(250,204,21,0.5)');
        toast('📜 被符咒定住 2 秒！');
      }
    }
    if (t.lostT > 4) {
      stopCast(t);
      t.mode = 'search'; t.waitT = 3;
      const l = ev.last || p;
      setDest(t, l.x, l.z);
      say(t, ['跑哪去了…', '氣息斷了']);
    }
  } else if (t.mode === 'search' || t.mode === 'look') {
    if (stepAgent(t, dt, 2.4)) {
      t.waitT -= dt;
      headWant = Math.sin(time * 2.4 + t.phase) * 1.1;
      if (t.waitT <= 0) backToPatrol(t);
    }
  } else if (t.mode === 'bow' || t.mode === 'fight' || t.mode === 'greet') {
    t.holdT -= dt;
    t.pose = t.mode === 'bow' ? 'bow' : 'talk';
    if (t.holdT <= 0) {
      finishFoe(t);
      backToPatrol(t);
    }
  } else if (owner.poss && t.role !== 'bell' && !t.met.has(owner.poss) && !taoists.some(o => o.foe === owner.poss) && t.waitT <= 0 && t.hearT <= 0) {   // 感應到主人被附身：直接過去
    if ((t.reT -= dt) <= 0) { t.reT = 0.5; setDest(t, owner.mesh.position.x, owner.mesh.position.z); }
    stepAgent(t, dt, 2.4);
    reactAll(t);
    if (!owner.poss) goNext(t);
  } else {   // patrol
    const r = t.route[t.ri];
    if (!r) {
      if (ev.tier === 1) endEvent('done');
      else { t.ri = 0; goNext(t); }
      return;
    }
    if (t.hearT > 0) {
      t.hearT -= dt;
      t.mesh.rotation.y = lerpAngle(t.mesh.rotation.y, Math.atan2(player.x - p.x, player.z - p.z), Math.min(1, dt * 7));
    } else if (t.waitT > 0) {
      t.waitT -= dt;
      headWant = Math.sin(time * 1.7 + t.phase) * 1.0;
      if (t.waitT <= 0) {
        if (r.spot && state.hiding === r.spot.entry) {   // 打開藏身處，抓個正著
          state.hiding = null;
          SFX.drum();
          toast(T`🚪 ${r.spot.name}被打開了！`);
          ev.spotted = true;
          if (!strike(t, 20, ['孽畜，躲在這裡！'])) taoists.forEach(chase);
          t.ri++;
          return;
        }
        t.ri++;
        goNext(t);
      }
    } else if (stepAgent(t, dt, 1.9)) {
      t.waitT = Math.max(0.05, r.wait);
    }
    // 疾行有風聲
    if (state.sprinting && state.moving && !state.hiding && d < 6 && t.hearT <= 0 && !vis) { t.hearT = 0.9; say(t, '…有風？'); }
    // 持鈴徒弟：搖鈴時，附近的靈體隔著牆也藏不住
    if (t.role === 'bell') {
      t.bellT -= dt;
      if (t.bellT <= 0) {
        t.bellT = 10;
        if (d < 14) SFX.taobell();
        if (d < 4 && !state.hiding && safeT <= 0) {
          t.mode = 'look'; t.waitT = 3;
          setDest(t, player.x, player.z);
          say(t, '鈴響了…這附近有東西。');
          toast('🔔 鈴聲讓他察覺你在附近，快走開');
        }
      }
    }
    if (t.mode === 'patrol') reactAll(t);
  }

  // 發現條：在視野裡越久越滿，越近越快
  if (t.mode !== 'chase') {
    t.meter = vis ? t.meter + dt * (d < 3 ? 2.5 : 1.1) : Math.max(0, t.meter - dt * 0.7);
    if (t.meter >= 1) spotted(t);
  }
  if (t.gone || t.mode === 'leave') return;
  const hot = t.mode === 'chase';
  t.mark.visible = hot || t.meter > 0.05;
  setLabel(t.mark, hot ? '！' : '？', hot ? '#f87171' : '#fde047');
  t.cone.material.color.setHex(hot ? 0xef4444 : t.meter > 0.05 ? 0xfb923c : 0xfde047);
  t.cone.material.opacity = hot ? 0.46 : 0.34;
  t.fig.head.rotation.y += (headWant - t.fig.head.rotation.y) * Math.min(1, dt * 5);
  t.coneG.rotation.y = t.fig.head.rotation.y;
  animateFigure(t.fig, time, t.moving, t.pose, t.phase);
  if (t.role === 'senior') seniorPose(t, dt);
  if (t.swingT > 0) {   // 舉劍往下劈
    t.swingT -= dt;
    const k = Math.max(0, t.swingT / 0.5);
    t.fig.armR.rotation.set(-2.6 * k - 0.4, 0, 0); t.fig.body.rotation.x += 0.3 * Math.sin(k * Math.PI);
  }
}

// 這兩天才請過道士，家裡又不安寧：這次請高一級的來。大師兄來過之後從頭算；隔三天都沒請，也從頭算
function stepUp() {
  const l = tao.last, gap = l ? state.dayCount - l.day : 99;
  return l && l.tier < 3 && gap >= 1 && gap <= 2 ? l.tier + 1 : 1;
}
export function updateTaoists(dt, time) {
  // 主人打電話請道士
  if (state.story.scene || state.lockIn) return;   // 主線正在演，道士晚點再來
  updateBolts(dt);
  if (tao.active) restT = REST;
  else if (!tao.pending) {
    restT -= dt;
    for (const k of [1, 2, 3]) if (state.haunt < TH[k]) tao.done[k] = false;   // 降下去了：同一天再升到，道士會再來
  }
  if (!tao.active && !tao.pending && restT <= 0 && (ownerSees() || owner.poss) && !state.movingOut && !hooks.storyNight() && settled()) {   // 有人剛被嚇到：等他反應完再說
    if (!owner.poss && inviteSOS()) return;   // 快要請道士了：先問要不要邀請好友，讓鬧鬼歸零
    for (const k of [3, 2, 1]) {
      if (state.haunt < TH[k] || tao.done[k]) continue;
      const tier = Math.max(k, stepUp());
      for (let j = 1; j <= k; j++) tao.done[j] = true;   // 過了哪道門檻：一直停在上面不會重複叫，隔天早上重新算
      if (tao.last?.day !== state.dayCount || tao.last.tier < tier) tao.last = { tier, day: state.dayCount };
      tao.pending = { tier, t: CALL_DELAY };
      say(owner, owner.poss ? '師、師父…救我…身體不聽我的…' : tier <= k ? '喂，師父嗎？我家怪怪的…' : tier === 2 ? '師父，上次看過還是怪怪的，多帶幾個人來…' : '師父，一直沒好，拜託請大師兄來一趟…');
      if (tier === 3) prepare(SENIOR);   // 先把造型算好，他出場時畫面才不會頓
      SFX.bell();
      toast(T`☎️ 主人打電話請道士了（${TIER_NAME[tier]}），約 ${CALL_DELAY} 秒後到`);
      break;
    }
  }
  if (tao.pending) {
    tao.pending.t -= dt;
    if (tao.pending.t <= 0) startEvent(tao.pending.tier);
    else if (tao.pending.t < 12 && !guiding()?.shelter) setStatusBar(T`☎️ 道士 ${Math.ceil(tao.pending.t)} 秒後到（${TIER_NAME[tao.pending.tier]}）`);
  }
  safeT = state.downT > 0 ? 3 : Math.max(0, safeT - dt);
  if (!tao.active || !ev) return;
  tao.watched = false;
  const limit = ev.training || SEARCH_TIME[ev.tier];
  if (!ev.ended && ev.entered) {
    ev.t += dt;
    if (limit != null && ev.t >= limit) endEvent('done');
  }
  for (const t of [...taoists]) if (!t.gone && ev) updateOne(t, dt, time);
  if (!ev.ended) {
    const left = Math.max(0, Math.ceil((limit || 0) - ev.t));
    if (taoists.some(t => t.cast)) setStatusBar('⚡ 閃電要打下來了！離開地上的紫圈', 'danger');
    else if (taoists.some(t => t.mode === 'chase')) setStatusBar(ev.tier === 3 ? '❗ 被追了！躲到牆後面，閃電打不到' : '❗ 道士在追你！離開他的視線', 'danger');
    else if (owner.poss) setStatusBar(...hooks.bar());
    else if (state.hiding) {
      const near = taoists.some(t => { const r = t.route[t.ri]; return t.mode === 'patrol' && r && r.spot && r.spot.entry === state.hiding && dist2(t.mesh.position.x, t.mesh.position.z, r.x, r.z) < 5; });
      if (near) setStatusBar('👣 腳步聲朝你的藏身處來了！', 'danger');
      else if (!ev.entered) setStatusBar('🫥 躲好了，等道士進門');
      else setStatusBar(limit ? T`🫥 躲好了，再撐 ${left} 秒` : '🫥 道士巡視中，先別出來');
    } else if (ev.tier === 3) setStatusBar(T`⚡ 大師兄搜屋中，還要 ${left} 秒`);
    else if (ev.tier === 2) setStatusBar(T`🔦 三個道士搜屋中，還要 ${left} 秒`);
    else if (ev.tier === 1) setStatusBar(limit && ev.entered ? T`🔦 避開道士的視線，再撐 ${left} 秒` : '🔦 道士巡視中，別被他看到');
  }
  if (!taoists.length) { tao.active = 0; ev = null; }
}

// 每天清晨重算：鬧鬼值還在門檻以上，主人當天會再請一次
export function taoDawn() { tao.done = {}; }

// 東西落地的聲音會把巡視中的道士引過去
hooks.heard = pos => taoists.filter(t => t.mode === 'patrol' && dist2(t.mesh.position.x, t.mesh.position.z, pos.x, pos.z) <= 14);
hooks.noise = pos => {
  for (const t of hooks.heard(pos)) {
    t.mode = 'look'; t.waitT = 3.5;
    setDest(t, pos.x, pos.z);
    say(t, '什麼聲音？');
  }
};

// 測試用：__tao(3) 立刻叫第三級（大師兄）上門
window.__tao = tier => { if (!tao.active) startEvent(tier); };
window.__taoists = taoists;
