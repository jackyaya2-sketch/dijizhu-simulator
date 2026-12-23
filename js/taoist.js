// 道士：鬧鬼值到 20 / 50 / 80，主人會打電話請道士。道士看得見地基主，而且會把他當成鬼。
//   第一級：一個人巡視全屋，要躲好
//   第二級：在玄關放淨宅煙霧，要到屋外等煙散
//   第三級：師父帶兩個徒弟分區搜索，藏身處也會被打開檢查
import { inviteSOS } from './share.js';
import { settled } from './gaze.js';
import { THREE, state, player, SFX, rand, pick, dist2, lerpAngle, blobShadow, disposeTree, addHaunt, addIncense, addMerit, ownerSees, hooks } from './core.js';
import { scene, POI, STREET, HOUSE, doorWalkers, roomAt, insideHouse, losClear, lightOn, allLightsOn, setHaze, setSeal, setPapers, hideSpots } from './world.js';
import { IDENT, buildFigure, randomLook, animateFigure, makeLabel, setLabel } from './people.js';
import { toast, banner, flash, Bubble, setStatusBar } from './ui.js';
import { owner, cat, setDest, stepAgent, faceTo, say, extraBubbles, hitPlayer, banish, stillHere } from './visitors.js';
import { T } from './i18n.js';
import { Puffs } from './fx.js';

const TH = { 1: 20, 2: 50, 3: 80 };
const TIER_NAME = { 1: '巡視', 2: '淨宅煙霧', 3: '三人搜索' };
const CALL_DELAY = 30, CHANT = 10, SMOKE = 40, SEARCH_TIME = 90;
const ZONES = [['entry', 'bath', 'balcony', 'kitchen'], ['living', 'study', 'bedroom'], ['guest', 'storage', 'tea']];
const tao = state.tao;
const taoists = [];
let ev = null, safeT = 0;   // safeT：剛從地板冒出來時，道士還沒看到你的時間
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

// ---------- 煙霧粒子 ----------
const SMOKES = 260, smoke = new Puffs(SMOKES, 0xe9e5dc), puffs = [];
smoke.mesh.visible = false;
scene.add(smoke.mesh);
for (let i = 0; i < SMOKES; i++) {   // 四成低低地貼著地面，其餘飄在半空
  const x = rand(HOUSE.x0, HOUSE.x1), z = rand(HOUSE.z0, HOUSE.z1), low = i % 5 < 2;
  puffs.push({ x, z, y: low ? rand(0.15, 0.6) : rand(0.7, 2.6), size: rand(2.2, 3.6), k: low ? 0.34 : 0.24, d: dist2(x, z, POI.entryIn.x, POI.entryIn.z), ph: Math.random() * 6, turn: rand(-0.12, 0.12) });
}
// 地上的視野扇形：邊緣一條清楚的線，裡面淡淡的
const coneMap = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [t, a] of [[0, 0.85], [0.25, 0.5], [0.8, 0.42], [0.955, 0.55], [0.965, 1], [1, 1]]) g.addColorStop(t, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
})();

// ---------- 建立一個道士 ----------
function makeTaoist(role, i) {
  const fig = buildFigure(randomLook({ shirt: '黃衣', hat: 'tao', carry: role === 'master' ? 'sword' : role, old: role === 'master', scale: role === 'master' ? 1.04 : 0.96 }));
  const mesh = fig.group;
  mesh.add(blobShadow(1.0, 1.0));
  const range = role === 'mirror' ? 10 : 7, half = (role === 'mirror' ? 25 : 55) * Math.PI / 180;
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
  taoists.push(t);
  extraBubbles.push(t);
  return t;
}
function removeTaoist(t) {
  t.gone = true;
  scene.remove(t.mesh);
  disposeTree(t.mesh);
  t.bubble.dispose();
  const i = extraBubbles.indexOf(t);
  if (i >= 0) extraBubbles.splice(i, 1);
  taoists.splice(taoists.indexOf(t), 1);
}
const goNext = t => { const r = t.route[t.ri]; if (r) setDest(t, r.x, r.z); };
function backToPatrol(t) {
  // 淨宅的道士要先走到玄關才開始唸咒；半路被打斷就接著走，不然咒永遠唸不完
  const arrived = t.ri >= t.route.length;
  t.mode = ev && ev.tier === 2 && arrived ? (tao.smokeT > 0 ? 'smoke' : 'chant') : 'patrol';
  t.meter = 0; t.lostT = 0; t.waitT = 0;
  if (t.mode === 'patrol') goNext(t);
}

// ---------- 事件開始與結束 ----------
function patrolPoints(rooms) { return POI.patrol.filter(p => rooms.includes(p.room)).map(p => ({ x: p.x, z: p.z, wait: 2.5 })); }
function startEvent(tier) {
  tao.pending = null;
  tao.active = tier;
  ev = { tier, met: new Set(), t: 0, spotted: false, failed: false, ended: false, entered: false };
  SFX.bell();
  if (tier === 1) {
    const t = makeTaoist('master', 1);
    t.route = POI.patrol.map(p => ({ x: p.x, z: p.z, wait: 2.5 }));
    goNext(t);
    banner('道士上門巡視', 'bad', '他看得見你，會把你當成鬼　快躲起來');
  } else if (tier === 2) {
    const t = makeTaoist('master', 1);
    t.route = [{ x: POI.entryIn.x, z: POI.entryIn.z, wait: 0 }];
    goNext(t);
    banner('道士來淨宅了', 'bad', '煙霧放出來之前，從後門或穿牆到屋外');
  } else {
    ['master', 'bell', 'mirror'].forEach((role, i) => {
      const t = makeTaoist(role, i);
      for (let k = 0; k < 3; k++) {
        const zone = ZONES[(i + k) % 3];
        t.route.push(...patrolPoints(zone));
        const spots = hideSpots.filter(s => zone.includes(roomAt(s.x, s.z)?.id));
        if (spots.length) { const s = pick(spots); t.route.push({ x: s.x, z: s.z, wait: 2.2, spot: s }); }
      }
      goNext(t);
    });
    banner('三個道士來搜屋', 'bad', '藏身處也會被打開檢查　撐過 90 秒');
  }
}
function endEvent(kind) {
  if (!ev || ev.ended) return;
  ev.ended = true;
  const { tier, spotted, failed } = ev;
  if (kind === 'vouch') {
    addHaunt(-15);
    banner('道士收工了', 'good', '陰陽眼朋友替你說話　鬧鬼 -15');
  } else if (kind === 'respect') {
    addHaunt(-10);
    banner('道士向你行禮', 'holy', '護宅正神，道士認得　鬧鬼 -10');
  } else if (tier === 1) {
    if (spotted) banner('道士：這屋子果然有東西', 'bad', T`主人更害怕了　鬧鬼 +${addHaunt(8)}`);
    else { addHaunt(-10); banner('道士：沒什麼異狀', 'good', '主人安心了　鬧鬼 -10'); }
  } else if (tier === 2) {
    if (failed) { addHaunt(-10); banner('淨宅完成', 'neutral', '你被煙燻到了　鬧鬼 -10'); }
    else { addHaunt(-20); banner('淨宅完成', 'good', '你全身而退，主人也安心了　鬧鬼 -20'); }
  } else if (spotted) {
    banner('道士：此宅不乾淨', 'bad', T`主人嚇壞了　鬧鬼 +${addHaunt(10)}`);
  } else {
    addHaunt(-25); addMerit(5); banner('道士：查無異狀', 'good', '三個人都沒找到你　鬧鬼 -25　功德 +5');
  }
  tao.sealed = false; setSeal(false); setPapers(false);
  tao.smokeT = 0; tao.smokeR = 0; tao.watched = false;
  smoke.mesh.visible = false;
  setHaze(0);
  for (const t of taoists) {
    finishFoe(t);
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
  t.swingT = 0.5;
  hitPlayer(dmg, true);
  if (state.downT <= 0) return false;
  if (ev.tier === 3 && !crawling) { addIncense(-10); toast('💫 被道士打散了（香火-10）'); }   // 爬行中再被打，香火不重複扣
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
  if (ev.tier === 2) {   // 淨宅時他不追人，只會朝你灑鹽米
    t.meter = 0.2;
    if (t.atkCd > 0) return;
    t.atkCd = 3;
    if (!strike(t, 10, ['孽畜，退！', '哪裡走！'])) toast('🧂 被鹽米灑到了（神力-10）');
    return;
  }
  say(t, ['何方妖孽！', '哪裡跑！', '孽障，現形了！']);
  SFX.drum();
  toast('❗ 被道士發現了！離開他的視線 4 秒才甩得掉');
  ev.last = { x: player.x, z: player.z };
  for (const o of taoists) if (o === t || ['patrol', 'search', 'look'].includes(o.mode)) chase(o);
}
// 改去追你。手上正在收的靈體先收完，不會放他走
function chase(t) {
  finishFoe(t);
  t.mode = 'chase'; t.lostT = 0; t.reT = 0;
}
function finishFoe(t) {
  if (t.foe && banish(t.foe, '啊啊啊——')) toast('⚔️ 道士把屋裡的髒東西收掉了');
  t.foe = null;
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
  water: ['fight', '水裡的東西，也敢上岸害人！', '下來…陪我…'],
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
  const standing = t.mode !== 'patrol';   // 唸咒、放煙時站著不動，只動口
  for (const v of state.visitors) {
    if (t.met.has(v) || v.fleeing || !stillHere(v) || !near(t, v.mesh.position, 5)) continue;
    const [how, line, answer] = MEET[ID.get(v.def)] || [];
    if (!how || (how === 'fight' && (standing || taoists.some(o => o.foe === v)))) continue;
    if (how !== 'banish' && v.party?.some(x => t.met.has(x))) { t.met.add(v); continue; }   // 結伴來的，打一次招呼就好
    meet(t, v, how, line, how === 'banish' ? null : answer);
    if (how === 'banish') {
      banish(v, answer);
      if (v.side === 'wander' && v.wish && !v.pal) toast('🧂 道士把孤魂趕走了，他的心願來不及完成');
    } else if (how === 'fight') t.foe = v;
    return;
  }
  if (!t.met.has(owner) && owner.visible && near(t, owner.mesh.position, 4)) {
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
  if (t.mode === 'leave') {
    if (stepAgent(t, dt, 2.1)) removeTaoist(t);
    else animateFigure(t.fig, time, t.moving, 'idle', t.phase);
    return;
  }
  if (!ev.entered && insideHouse(p.x, p.z)) {
    ev.entered = true;
    SFX.arrive();
    setPapers(true);
    if (ev.tier !== 2) {
      tao.sealed = true; setSeal(true);
      toast('📜 道士貼上封門符，你出不了屋子');
      if (!insideHouse(player.x, player.z)) {
        player.x = POI.altarFront.x; player.z = POI.altarFront.z;
        SFX.phase(); flash('rgba(250,204,21,0.45)');
        toast('📜 封門符把你拉回了矮桌旁');
      }
    }
  }
  const vis = sees(t);
  const d = dist2(p.x, p.z, player.x, player.z);
  if (vis) { ev.last = { x: player.x, z: player.z }; tao.watched = true; }

  if (t.mode === 'chase') {
    t.reT -= dt;
    const goal = vis || !ev.last ? player : ev.last;
    if (t.reT <= 0) { t.reT = 0.4; setDest(t, goal.x, goal.z); }
    if (d > 1.2) stepAgent(t, dt, 3.6); else faceTo(t, player);
    t.lostT = vis ? 0 : t.lostT + dt;
    if (vis && d < 1.6 && t.atkCd <= 0) {
      t.atkCd = 1.3;
      if (strike(t, 20)) return;
    }
    // 師父會丟符把你定住
    if (t.role === 'master' && ev.tier === 3) {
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
  } else if (t.mode === 'chant') {
    t.mesh.rotation.y = lerpAngle(t.mesh.rotation.y, 0, Math.min(1, dt * 4));   // 面向屋內
    t.pose = 'talk';
    headWant = Math.sin(time * 1.1 + t.phase) * 0.7;
    ev.chantT -= dt;
    if (ev.chantT <= 0) {
      t.mode = 'smoke';
      tao.smokeT = SMOKE; tao.smokeR = 0.5;
      SFX.manifest();
      banner('淨宅煙霧！', 'bad', '到院子等煙散，待在屋裡會一直掉神力');
    }
  } else if (t.mode === 'smoke') {
    t.pose = 'talk';
    headWant = Math.sin(time * 1.1 + t.phase) * 0.7;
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
        if (ev.tier === 2 && t.ri >= t.route.length) {
          t.mode = 'chant'; ev.chantT = CHANT;
          allLightsOn();
          say(t, '天清地靈，穢氣消散…');
          return;
        }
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
        if (d < 14) SFX.bell();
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
  if (t.swingT > 0) {   // 舉劍往下劈
    t.swingT -= dt;
    const k = Math.max(0, t.swingT / 0.5);
    t.fig.armR.rotation.set(-2.6 * k - 0.4, 0, 0); t.fig.body.rotation.x += 0.3 * Math.sin(k * Math.PI);
  }
}

function updateSmoke(dt, time) {
  tao.smokeT -= dt;
  tao.smokeR = Math.min(60, tao.smokeR + 3.9 * dt);
  const fade = Math.min(1, tao.smokeT / 4);
  smoke.mesh.visible = true;
  puffs.forEach((p, i) => {   // 從玄關往外漫開：剛飄到的地方先淡後濃
    const come = Math.max(0, Math.min(1, (tao.smokeR - p.d) / 5));
    smoke.set(i, p.x + Math.sin(time * 0.35 + p.ph) * 0.5, p.y + Math.sin(time * 0.6 + p.ph * 2) * 0.16, p.z + Math.cos(time * 0.3 + p.ph) * 0.4, p.size * (0.55 + 0.45 * come), p.k * come * fade, p.ph + time * p.turn);
  });
  smoke.flush();
  const e = POI.entryIn;
  const inSmoke = insideHouse(player.x, player.z) && dist2(player.x, player.z, e.x, e.z) < tao.smokeR;
  setHaze(inSmoke ? fade : 0);
  if (inSmoke && state.weakTimer <= 0) {
    state.mana = Math.max(0, state.mana - 8 * dt);
    hooks.hud();
    if (state.mana <= 0) {
      ev.failed = true;
      state.hiding = null; state.phasing = false;
      state.weakTimer = 10; hooks.weaken();   // 逼出屋外後一樣只能爬
      player.x = 9; player.z = -12.5;
      addIncense(-5);
      SFX.phase(); flash('rgba(168,85,247,0.55)');
      toast('😵 被煙燻昏，逼出屋外（香火-5）');
    }
  }
  // 屋裡的孤魂、惡靈、小鬼都會被燻走
  for (const v of state.visitors) {
    if (!['wander', 'evil', 'imp', 'water', 'hungry', 'fake'].includes(v.side) || !stillHere(v)) continue;
    const q = v.mesh.position;
    if (insideHouse(q.x, q.z) && dist2(q.x, q.z, e.x, e.z) < tao.smokeR) banish(v, '咳、咳…');
  }
  if (tao.smokeT <= 0) endEvent('done');
  else setStatusBar(inSmoke ? '🌫️ 你在煙裡！神力一直掉，快到屋外' : T`🌫️ 煙霧還剩 ${Math.ceil(tao.smokeT)} 秒，在屋外等`, inSmoke ? 'danger' : '');
}

export function updateTaoists(dt, time) {
  // 主人打電話請道士
  if (state.story.scene || state.lockIn) return;   // 主線正在演，道士晚點再來
  if (!tao.active && !tao.pending && ownerSees() && !state.movingOut && settled()) {   // 有人剛被嚇到：等他反應完再說
    if (inviteSOS()) return;   // 快要請道士了：先問要不要邀請好友，讓鬧鬼歸零
    for (const k of [3, 2, 1]) {
      if (state.haunt < TH[k] || tao.done[k]) continue;
      for (let j = 1; j <= k; j++) tao.done[j] = true;
      tao.pending = { tier: k, t: CALL_DELAY };
      say(owner, '喂，師父嗎？我家怪怪的…');
      SFX.bell();
      toast(T`☎️ 主人打電話請道士了（${TIER_NAME[k]}），約 ${CALL_DELAY} 秒後到`);
      break;
    }
  }
  if (tao.pending) {
    tao.pending.t -= dt;
    if (tao.pending.t <= 0) startEvent(tao.pending.tier);
    else if (tao.pending.t < 12) setStatusBar(T`☎️ 道士 ${Math.ceil(tao.pending.t)} 秒後到（${TIER_NAME[tao.pending.tier]}）`);
  }
  safeT = state.downT > 0 ? 3 : Math.max(0, safeT - dt);
  if (!tao.active) return;
  tao.watched = false;
  if (!ev.ended) {
    ev.t += dt;
    if (ev.tier === 3 && ev.t >= SEARCH_TIME) endEvent('done');
  }
  for (const t of [...taoists]) if (!t.gone && ev) updateOne(t, dt, time);
  if (!ev.ended) {
    if (tao.smokeT > 0) updateSmoke(dt, time);
    else if (ev.tier === 2 && ev.chantT > 0) setStatusBar(T`🌫️ 道士唸咒中，${Math.ceil(ev.chantT)} 秒後放煙，快到屋外`, 'danger');
    else if (taoists.some(t => t.mode === 'chase')) setStatusBar('❗ 道士在追你！離開他的視線', 'danger');
    else if (state.hiding) {
      const near = taoists.some(t => { const r = t.route[t.ri]; return t.mode === 'patrol' && r && r.spot && r.spot.entry === state.hiding && dist2(t.mesh.position.x, t.mesh.position.z, r.x, r.z) < 5; });
      setStatusBar(near ? '👣 腳步聲朝你的藏身處來了！' : '🫥 躲藏中', near ? 'danger' : '');
    } else if (ev.tier === 3) setStatusBar(T`🔦 道士搜屋中，還要 ${Math.max(0, Math.ceil(SEARCH_TIME - ev.t))} 秒`);
    else if (ev.tier === 1) setStatusBar('🔦 道士巡視中，別被他看到');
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

// 測試用：__tao(2) 立刻叫第二級道士上門
window.__tao = tier => { if (!tao.active) startEvent(tier); };
window.__taoists = taoists;
