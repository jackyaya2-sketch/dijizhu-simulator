// 道士：鬧鬼值到 20 / 50 / 80，主人會打電話請道士。道士看得見地基主，而且會把他當成鬼。
//   第一級：一個人巡視全屋，要躲好
//   第二級：在玄關放淨宅煙霧，要到屋外等煙散
//   第三級：師父帶兩個徒弟分區搜索，藏身處也會被打開檢查
import { THREE, state, player, SFX, rand, pick, dist2, lerpAngle, blobShadow, disposeTree, addHaunt, addIncense, addMerit, ownerSees, hooks } from './core.js';
import { scene, POI, STREET, HOUSE, doorWalkers, roomAt, insideHouse, losClear, lightOn, allLightsOn, setHaze, setSeal, setPapers, hideSpots } from './world.js';
import { buildFigure, randomLook, animateFigure, makeLabel, setLabel } from './people.js';
import { toast, banner, flash, Bubble, setStatusBar } from './ui.js';
import { owner, setDest, stepAgent, faceTo, say, extraBubbles, hitPlayer, banish, stillHere } from './visitors.js';
import { T } from './i18n.js';
import { Puffs } from './fx.js';

const TH = { 1: 20, 2: 50, 3: 80 };
const TIER_NAME = { 1: '巡視', 2: '淨宅煙霧', 3: '三人搜索' };
const CALL_DELAY = 30, CHANT = 10, SMOKE = 40, SEARCH_TIME = 90;
const ZONES = [['entry', 'bath', 'balcony', 'kitchen'], ['living', 'study', 'bedroom'], ['guest', 'storage', 'tea']];
const tao = state.tao;
const taoists = [];
let ev = null;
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
    last: null, foe: null, phase: Math.random() * 6, gone: false, pose: 'idle',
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
  ev = { tier, t: 0, spotted: false, failed: false, ended: false, entered: false };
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
    addHaunt(-25); addMerit(10); banner('道士：查無異狀', 'good', '三個人都沒找到你　鬧鬼 -25　功德 +10');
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
  if (state.hiding || state.weakTimer > 0) return false;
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
    say(t, '退！');
    hitPlayer(10);
    toast('🧂 被鹽米灑到了（神力-10）');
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

// 巡視途中遇到靈體：反應各不相同，也是辨識的線索
function reactSpirits(t) {
  const p = t.mesh.position;
  for (const v of state.visitors) {
    if (v.cls !== 'spirit' || v.taoSeen || !stillHere(v)) continue;
    const q = v.mesh.position;
    if (!insideHouse(q.x, q.z) || dist2(p.x, p.z, q.x, q.z) > 5 || !losClear(p.x, p.z, q.x, q.z)) continue;
    v.taoSeen = true;
    faceTo(t, q);
    if (v.side === 'deity' || v.side === 'ancestor' || v.side === 'reaper') {
      t.mode = 'bow'; t.holdT = 1.8;
      say(t, v.side === 'deity' ? '弟子拜見福德正神。' : v.side === 'ancestor' ? '府上祖先，打擾了。' : '差爺辛苦。');
    } else if (v.side === 'flag') {
      t.mode = 'bow'; t.holdT = 0.1;
      say(t, '冤有頭債有主，這我管不了。');
    } else if (v.side === 'peer') {
      say(t, '咦，隔壁的？這裡不是你家，請回。');
      banish(v, '好啦好啦。');
    } else if (v.side === 'wander' || v.side === 'hungry') {
      say(t, '塵歸塵，土歸土，去！');
      banish(v, '我走、我走…');
      if (v.side === 'wander') toast('🧂 道士把孤魂趕走了，他的心願來不及完成');
    } else {
      t.mode = 'fight'; t.holdT = 4; t.foe = v;
      say(t, '孽障，看劍！');
    }
    return;
  }
}

// ---------- 每幀 ----------
function updateOne(t, dt, time) {
  const p = t.mesh.position;
  t.moving = false; t.pose = 'idle';
  t.atkCd -= dt;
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
      say(t, ['著！', '急急如律令！']);
      hitPlayer(20);
      if (state.weakTimer > 0) {   // 被打散：道士以為收掉了
        if (ev.tier === 3) { addIncense(-10); toast('💫 被道士打散了（香火-10）'); }
        for (const o of taoists) if (o.mode === 'chase') backToPatrol(o);
        return;
      }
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
  } else if (t.mode === 'bow' || t.mode === 'fight') {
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
          say(t, '躲在這裡！');
          SFX.drum();
          toast(T`🚪 ${r.spot.name}被打開了！`);
          ev.spotted = true;
          hitPlayer(20);
          if (state.weakTimer > 0) { if (ev.tier === 3) { addIncense(-10); toast('💫 被道士打散了（香火-10）'); } }
          else taoists.forEach(chase);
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
        if (d < 4 && !state.hiding && state.weakTimer <= 0) {
          t.mode = 'look'; t.waitT = 3;
          setDest(t, player.x, player.z);
          say(t, '鈴響了…這附近有東西。');
          toast('🔔 鈴聲讓他察覺你在附近，快走開');
        }
      }
    }
    if (t.mode === 'patrol') reactSpirits(t);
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
      state.weakTimer = 10;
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
  if (!tao.active && !tao.pending && ownerSees() && !state.movingOut) {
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
hooks.noise = pos => {
  for (const t of taoists) {
    if (t.mode !== 'patrol') continue;
    const p = t.mesh.position;
    if (dist2(p.x, p.z, pos.x, pos.z) > 14) continue;
    t.mode = 'look'; t.waitT = 3.5;
    setDest(t, pos.x, pos.z);
    say(t, '什麼聲音？');
  }
};

// 測試用：__tao(2) 立刻叫第二級道士上門
window.__tao = tier => { if (!tao.active) startEvent(tier); };
window.__taoists = taoists;
