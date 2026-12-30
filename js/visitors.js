// 訪客、主人與家貓：行為腳本、線索表現、試探結果、心願任務、黑令旗、出場導演。
import {
  THREE, state, player, SFX, clamp, rand, pick, dist2, lerpAngle, blobShadow, disposeTree,
  addHaunt, addIncense, addMerit, secondDay, homeDay, WARD_RECOVERY, gainMana, hauntIfSeen, ownerSees, ownerSchedule, punchDamage, guardMax, punchesFor, EVIL_HIT, RANKS, hooks, power,
} from './core.js';
import {
  scene, camera, POI, STREET, interactables, doorWalkers, doorShut, roomAt, insideHouse, losClear, canStand, standSpot,
  flickerRoom, spawnLostItem, removeProp, spawnDirt, dirts, view, setBedtime, setTV, setPC, roomName, sparks,
} from './world.js';
import { findPath } from './nav.js';
import { IDENT, WISHES, buildFigure, animateFigure, randomLook, makeLabel, setLabel, setFigureOpacity, restyle, buildCat } from './people.js';
import { parcel, suitcase as suitcaseKit, buildFlag, footprint, jossSticks, JOSS_AT } from './figures.js';
import { live } from './shade.js';
import { evilForm, bathFoam, catRunner, clawMarks } from './acts.js';
import { hungryForm } from './forms.js';
import { Puffs } from './fx.js';
import { gaze, clock } from './gaze.js';
import { toast, banner, flash, dialog, Bubble, renderQuests } from './ui.js';
import { T, onLang } from './i18n.js';
import { triesToSteal } from './first-watch.js';

const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

// ====================================================================
// 共用移動。靈體：直線穿過牆壁、門和家具。
// 人（訪客、主人、道士）：照尋路結果走，門開了才過得去，絕對不能穿牆。
// ====================================================================
export function setDest(a, x, z) {
  const p = a.mesh.position;
  a.dest = { x, z };
  a.path = a.cls === 'spirit' ? [{ x, z }] : findPath(p.x, p.z, x, z);
  a.pi = 0;
}
export function stepAgent(a, dt, speed) {
  if (!a.path || a.pi >= a.path.length) return true;
  const p = a.path[a.pi], pos = a.mesh.position;
  const dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz);
  if (d < (a.cls === 'spirit' ? 0.01 : 0.12)) { a.pi++; return a.pi >= a.path.length; }   // 靈體要走到剛好，才不會貼在牆上
  const s = Math.min(d, speed * dt);
  const nx = pos.x + (dx / d) * s, nz = pos.z + (dz / d) * s;
  a.mesh.rotation.y = lerpAngle(a.mesh.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 10));
  if (a.cls !== 'spirit' && doorShut(pos.x, pos.z, nx, nz)) return false;   // 等門打開
  pos.x = nx; pos.z = nz;
  a.moving = true;
  return false;
}
// 那裡有沒有人了（別的訪客、主人；還在走的看他要走去哪）
function taken(v, x, z, r = 0.7) {
  const near = (o, off) => { const p = o.moving && o.dest ? o.dest : o.mesh.position; return dist2(p.x + (off ? off.x : 0), p.z + (off ? off.z : 0), x, z) < r; };
  if (owner.visible && owner !== v && near(owner, owner.off)) return true;
  return state.visitors.some(o => o !== v && !o.gone && !o.resident && o.ascend <= 0 && near(o));
}
// 跟著人時站的位置：離對方 dist 遠、中間沒隔牆、不卡在家具裡、沒有別人站著，而且離自己最近
function besideSpot(tg, dist, pos, v = null) {
  const a0 = Math.atan2(pos.x - tg.x, pos.z - tg.z);
  let spare = null;
  for (let i = 0; i < 12; i++) {
    const a = a0 + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI / 6;
    const x = tg.x + Math.sin(a) * dist, z = tg.z + Math.cos(a) * dist;
    if (!canStand(x, z) || !losClear(tg.x, tg.z, x, z)) continue;
    if (!v || !taken(v, x, z)) return { x, z };
    spare ||= { x, z };
  }
  return spare || tg;
}
// 要去的位置已經有人：站到旁邊最近的空位
function freeSpot(v, x, z) {
  if (!taken(v, x, z)) return { x, z };
  for (const r of [0.85, 1.25, 1.7]) {
    for (let i = 0, a = v.phase; i < 10; i++, a += Math.PI / 5) {
      const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (canStand(px, pz) && losClear(x, z, px, pz) && !taken(v, px, pz)) return { x: px, z: pz };
    }
  }
  return { x, z };
}
export function faceTo(a, p) {
  const pos = a.mesh.position;
  a.mesh.rotation.y = Math.atan2(p.x - pos.x, p.z - pos.z);
}
export function say(a, text) { a.bubble.say(Array.isArray(text) ? pick(text) : text); }
// 依序說完幾句話（頭頂泡泡），說完再執行 then
function speak(a, lines, then = null) { a.lineQ = [...lines]; a.lineThen = then; a.bubble.hold = 0; }
function tickLines(a) {
  if (!a.lineQ || a.bubble.busy) return;
  if (a.lineQ.length) { a.bubble.say(a.lineQ.shift(), null); return; }
  const fn = a.lineThen;
  a.lineQ = null; a.lineThen = null;
  if (fn) fn(a);
}

// ====================================================================
// 主人：照作息在屋內走動，頭上固定顯示「主人」
// ====================================================================
const ownerFig = buildFigure({ cast: 'owner', profile: 'office', shirt: 0x5f7fa8, shirtName: '藍衣', pants: 0xb09a76, skin: 0xf4cfa8, hair: 0x26221f, scale: 1.04 });
export const owner = {
  mesh: new THREE.Group(), fig: ownerFig, path: null, pi: 0, moving: false,
  visible: true, lying: false, goal: null, arrived: true, awakeSpot: null, wanderT: 30, bathT: rand(40, 70),
  bubble: new Bubble(), seeT: 0, stepT: 0, barkT: 12,
  poss: null, possT: 0, frozen: 0,   // poss：附在他身上的水鬼（drowned.js）；frozen：站著不能動的秒數
};
{
  owner.shadow = blobShadow(1.05, 1.05);
  owner.mesh.add(ownerFig.group, owner.shadow);
  owner.label = makeLabel('主人', '#fde047');
  owner.mesh.add(owner.label);
  const suitcase = new THREE.Mesh(suitcaseKit().geometry(), live);
  suitcase.position.set(0.084, -0.43, 0.036); suitcase.visible = false;
  ownerFig.armR.add(suitcase);
  owner.suitcase = suitcase;
  owner.joss = new THREE.Mesh(jossSticks().geometry(), live);   // 拜拜時手上的香
  owner.joss.position.set(...JOSS_AT); owner.joss.visible = false;
  ownerFig.body.add(owner.joss);
  owner.mesh.position.set(POI.dining.x, 0, POI.dining.z);
  scene.add(owner.mesh);
  interactables.push({ kind: 'owner', obj: owner.mesh, name: '主人', r: 2.4 });
}
const ownerPos = () => (owner.visible ? owner.mesh.position : null);
const OWNER_GOALS = {
  bed: POI.bedSide, sofa: POI.sofaSeat, dining: POI.dining, shrine: POI.shrineFront, desk: POI.deskSeat, altar: POI.altarFront,
  bath: POI.tubSide, poss: { ...POI.entryIn }, away: STREET, moveout: STREET, led: { x: 9, z: -19.4 }, door: { x: 9, z: -7.5 },
};
const OWNER_FACE = { sofa: Math.PI, dining: -Math.PI / 2, shrine: -Math.PI / 2, desk: -Math.PI / 2, altar: Math.PI / 2, bath: Math.PI / 2, door: Math.PI };
// 坐下來只是樣子：規則用的位置（owner.mesh）還是站著的那一格，只把身體、影子、名牌移到椅子上
const OWNER_SEAT = {
  bath: { x: 12.6, z: -0.86, ry: Math.PI, hop: 0.62 },   // 坐進浴缸，面向水龍頭；hop＝跨過浴缸邊要抬多高
  sofa: { x: -1.75, z: -3.2, ry: Math.PI }, dining: { x: -2.75, z: 10.5, ry: Math.PI }, desk: { x: -19.12, z: -4.8, ry: -Math.PI / 2 },
};
let sitK = 0, sitAt = null;
function seatOwner(dt) {
  const want = owner.arrived && owner.visible && !owner.lying && !state.movingOut && !(owner.goal === 'sofa' && state.visitors.some(v => v.asleep)) ? OWNER_SEAT[owner.goal] : null;
  if (want) sitAt = want;
  sitK = clamp(sitK + (want ? dt : -dt) * 2.6, 0, 1);
  const g = ownerFig.group, m = owner.mesh, k = sitK * sitK * (3 - 2 * sitK), on = sitK > 0 && !owner.lying;
  const dx = on ? (sitAt.x - m.position.x) * k : 0, dz = on ? (sitAt.z - m.position.z) * k : 0, c = Math.cos(m.rotation.y), s = Math.sin(m.rotation.y);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  g.position.set(lx, on ? Math.sin(k * Math.PI) * (sitAt.hop || 0.12) : 0, lz);
  g.rotation.y = on ? wrap(sitAt.ry - m.rotation.y) * k : 0;
  owner.shadow.position.x = lx; owner.shadow.position.z = lz; owner.label.position.x = lx; owner.label.position.z = lz;
  owner.off = on ? { x: dx, z: dz } : null;
  return on && k > 0.5;
}
// 泡澡：身體都在水和泡泡底下，只看得到頭和手。頭上一團洗髮精，旁邊冒熱氣、飄泡泡
const tub = { on: false, foam: null, cap: null, arms: null, steam: null, bub: 0, peek: 0, sang: 3, seen: false };
function bathTime(dt, t, on) {
  if (on && !tub.foam) {
    Object.assign(tub, bathFoam(ownerFig.look));
    tub.foam.position.set(12.6, 0.545, -0.9); scene.add(tub.foam);
    ownerFig.head.add(tub.cap); ownerFig.armL.add(tub.arms[0]); ownerFig.armR.add(tub.arms[1]);
    tub.steam = new Puffs(16, 0xf4f7fb); scene.add(tub.steam.mesh);
  }
  if (!tub.foam) return;
  if (on !== tub.on) {
    tub.on = on;
    for (const m of [tub.foam, tub.cap, ...tub.arms, tub.steam.mesh]) m.visible = on;
    for (const m of [ownerFig.torso, ownerFig.legL, ownerFig.legR, ownerFig.armL.children[0], ownerFig.armR.children[0], owner.shadow]) m.visible = !on;
    splash(on ? 26 : 12);
    ownerFig.mat.uniforms.uTint.value.setScalar(on ? 1.75 : 1); tub.foam.material.uniforms.uTint.value.setScalar(1.5);   // 浴缸裡的光線資料偏暗，補回來
    if (on) { tub.sang = 2.5; tub.peek = 0; tub.seen = false; say(owner, '啊～舒服'); }
  }
  if (!on) return;
  tub.foam.position.y = 0.545 + Math.sin(t * 1.6) * 0.008; tub.foam.rotation.y = Math.sin(t * 0.7) * 0.02;
  for (let i = 0; i < 16; i++) { const k = (t * 0.16 + i / 16) % 1, a = i * 2.4; tub.steam.set(i, 12.6 + Math.sin(a) * 0.36 + Math.sin(t * 0.6 + i) * 0.12 * k, 0.75 + k * 1.5, -0.9 + Math.cos(a) * 0.8, 0.35 + k * 0.75, Math.sin(k * Math.PI) * 0.34, a + t * 0.1); }
  tub.steam.flush();
  if ((tub.bub -= dt) <= 0) {   // 飄起來的泡泡
    tub.bub = rand(0.22, 0.5);
    const x = 12.6 + rand(-0.35, 0.3), z = -0.9 + rand(-0.8, 0.5), w = rand(0.05, 0.2), p = Math.random() * 6;
    sparks.emit({ dur: rand(1.6, 2.8), size: rand(0.05, 0.12), color: pick([0xbfe6ff, 0xffd6f2, 0xffffff]), k: 0.8, at: (k, q) => q.set(x + Math.sin(k * 7 + p) * w, 0.8 + k * 1.3, z + Math.cos(k * 5 + p) * w) });
  }
  if ((tub.sang -= dt) <= 0) { tub.sang = rand(4.5, 7.5); if (!owner.bubble.busy) say(owner, ['啦～啦啦～♪', '洗香香～', '水溫剛剛好', '搓搓搓…', '今天流好多汗', '明天會更好～♪']); }
  // 你站在旁邊偷看：他會覺得背後毛毛的（一次洗澡只會發現一次，不扣分）
  const near = dist2(player.x, player.z, 12.6, -0.9) < 3.6 && losClear(player.x, player.z, 11.9, -0.9) && !state.hiding;
  tub.peek = near ? tub.peek + dt : 0;
  if (tub.peek > 3.2 && !tub.seen) {
    tub.seen = true; splash(16);
    say(owner, ['誰、誰在偷看！？', '怎麼覺得有人在看我…', '背後毛毛的，洗快一點']);
    mutter(['非禮勿視、非禮勿視…', '咳，我只是路過。', '我是來巡浴室的！']);
  }
}
function splash(n) {
  if (dist2(player.x, player.z, 12.6, -0.9) < 11) SFX.splash();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, r = rand(0.3, 1.0), h = rand(0.5, 1.2), x = 12.6 + rand(-0.3, 0.3), z = -0.9 + rand(-0.6, 0.4);
    sparks.emit({ dur: rand(0.45, 0.8), size: rand(0.05, 0.1), color: 0x9fdcff, at: (k, q) => q.set(x + Math.sin(a) * r * k, 0.6 + h * 4 * k * (1 - k) - 0.45 * k * k, z + Math.cos(a) * r * k) });
  }
}
const drawOwnerLabel = () => setLabel(owner.label, state.movingOut ? '主人・搬家中' : owner.poss ? '主人・被附身' : owner.lying || owner.led ? '主人 💤' : '主人', '#fde047');
onLang(drawOwnerLabel);
// 叫醒著的主人走到某個地方待一下（上香、擲筊、補拜、洗澡用）
export function ownerGoTo(spot, secs = 14) {
  if (state.owner.status !== 'awake' || state.movingOut) return false;
  owner.awakeSpot = spot; owner.wanderT = secs;
  return true;
}
export const ownerAt = spot => owner.goal === spot && owner.arrived;
// 正要上香或擲筊時先不去，回傳有沒有動身
function ownerBath() {
  if (owner.awakeSpot === 'bath' || state.lore.going || state.lore.oracle || !ownerGoTo('bath', 22)) return false;
  say(owner, '來去洗個澡');
  return true;
}
// 換一任屋主：舊主人消失，新主人換件衣服從街上走進來
export function resetOwner(look) {
  if (owner.poss) banish(owner.poss);   // 附在他身上的跟著走
  owner.visible = false; owner.mesh.visible = false;
  owner.lying = false; ownerFig.group.rotation.x = 0;
  owner.goal = null; owner.arrived = true; owner.awakeSpot = null; owner.wanderT = 30;
  restyle(ownerFig, look);
}

// 主人一睡著就全屋關燈、關電視，只剩神明桌的紅光；睡醒再全部打開
let nightNoiseT = 9;
const POSSESSED = ['我手怎麼自己動了…', '怎麼不受控制…', '腳…停不下來…', '誰在動我的身體？', '救、救命…', '好冷…水好冷…', '我…恨…'];
function bedtime(dt) {
  const asleep = state.owner.status === 'asleep';
  if (asleep !== state.bedtime) {
    state.bedtime = asleep;
    setBedtime(asleep);
    if (state.tvOn === asleep && !state.blackout) setTV(!asleep);
    if (asleep) toast('🌙 主人睡了，全屋關燈，只剩神明桌的紅光');
    nightNoiseT = 6;
  }
  if (!asleep || (nightNoiseT -= dt) > 0) return;
  nightNoiseT = rand(11, 24);
  if (insideHouse(player.x, player.z)) SFX[pick(['creak', 'moan', 'drip'])]();
}

function updateOwner(dt, t) {
  const sch = ownerSchedule();
  // 鬧鬼滿了：主人提行李往外走，走出院門前降下來就會取消。剛從外面回來的話，先進門坐定才開始收行李
  if (state.haunt >= 100 && !state.movingOut && !state.story.scene && owner.visible && owner.arrived) {
    state.movingOut = true;
    banner('主人受不了了！', 'bad', '在他走出院門前，把鬧鬼降下來');
  } else if (state.movingOut && state.haunt < 100) {
    state.movingOut = false;
    toast('😮‍💨 主人放下了行李');
  }
  if (sch.status === 'awake' && !state.movingOut) {
    owner.wanderT -= owner.arrived ? dt : dt * 0.25;   // 走到了才開始算；路上只算一點，免得卡住時永遠不換地方
    // 晚上在家待一陣子就去洗澡，一天一次
    // 第一章正在逃往神明桌，洗澡排程不能改掉主人的目的地，否則救援會一直等。
    if (!owner.run && state.story.scene !== 'ch5' && state.isNight && state.owner.home && owner.bathT > 0 && (owner.bathT -= dt) <= 0 && !ownerBath()) owner.bathT = 5;
    if (owner.wanderT <= 0) { owner.wanderT = rand(35, 60); owner.awakeSpot = pick(['sofa', 'dining', 'shrine', 'sofa', 'desk']); }
  } else {
    owner.awakeSpot = null;
  }
  if (owner.frozen > 0) owner.frozen -= dt;
  // 被附身：整間屋子亂走，走到一個地方停一下又去下一個
  if (owner.poss && owner.goal === 'poss' && owner.arrived && (owner.possT -= dt) <= 0) {
    const p = owner.mesh.position; owner.possT = rand(0.8, 2); owner.goal = null;
    OWNER_GOALS.poss = pick(POI.roam.filter(r => { const d = dist2(r.x, r.z, p.x, p.z); return d > 4 && d < 20; }));
  }
  const goal = owner.led ? 'led' : state.movingOut ? 'moveout' : owner.poss ? 'poss' : sch.status === 'away' ? 'away' : sch.status === 'asleep' ? 'bed' : (owner.awakeSpot || sch.spot);
  if (goal !== owner.goal) {
    owner.goal = goal;
    if (owner.lying) {
      owner.lying = false;
      ownerFig.group.rotation.x = 0;
      owner.mesh.position.set(POI.bedSide.x, 0, POI.bedSide.z);
    }
    if (!owner.visible) {
      owner.visible = true; owner.mesh.visible = true;
      owner.mesh.position.set(STREET.x, 0, STREET.z);
    }
    setDest(owner, OWNER_GOALS[goal].x, OWNER_GOALS[goal].z);
    owner.arrived = false;
  }
  owner.suitcase.visible = state.movingOut;
  owner.moving = false;
  if (!owner.arrived && owner.frozen <= 0 && stepAgent(owner, dt, goal === 'poss' ? 1.05 : goal === 'led' ? 0.85 : goal === 'moveout' ? 1.15 : owner.run ? 3.4 : state.lore.oracle?.who || (goal === 'door' && state.typhoon) ? 2.8 : 1.75)) {
    owner.arrived = true;
    if (goal === 'led') { const f = owner.led; owner.led = null; f(); }
    if (goal === 'away') {
      owner.visible = false; owner.mesh.visible = false;
    } else if (goal === 'moveout') {
      if (state.haunt >= 100) hooks.moveOut();
    } else if (goal === 'bed') {
      owner.lying = true;
      ownerFig.group.rotation.x = -Math.PI / 2;
      owner.mesh.rotation.y = Math.PI / 2;
      owner.mesh.position.set(POI.bedLie.x, 0.8, POI.bedLie.z);
    } else if (OWNER_FACE[goal] !== undefined) {
      owner.mesh.rotation.y = OWNER_FACE[goal];
    }
  }
  state.owner.status = !owner.visible ? 'away' : owner.lying || owner.led || (owner.poss && sch.status === 'asleep') ? 'asleep' : owner.poss ? 'possessed' : 'awake';   // 被魔神仔牽著走的時候，其實還在睡；半夜被附身，屋裡一樣是暗的
  state.owner.home = owner.visible && insideHouse(owner.mesh.position.x, owner.mesh.position.z);
  bedtime(dt);
  drawOwnerLabel();

  // 主人看到東西浮在空中（每拿起一次只算一次）
  if (state.heldName && ownerSees() && owner.heldSeen !== state.heldId && canSee(owner.mesh.position, player, 6)) {
    owner.heldT = (owner.heldT || 0) + dt;
    if (owner.heldT >= 0.7) {
      owner.heldSeen = state.heldId;
      const name = state.heldName, cry = state.heldCry || T`怎麼會有${name}在天上飛！`;
      gaze([owner], () => { say(owner, cry); toast(T`😨 主人看到${name}自己在動（鬧鬼+${addHaunt(8)}）`); }, { gap: 10 });
    }
  } else {
    owner.heldT = 0;
  }

  // 主人親眼看到顯靈
  if (state.manifestTimer > 0 && ownerSees() && !state.manifestSeenByOwner) {
    const p = owner.mesh.position;
    if (dist2(p.x, p.z, player.x, player.z) < 12 && losClear(p.x, p.z, player.x, player.z)) {
      owner.seeT += dt;
      if (owner.seeT >= 1) {
        state.manifestSeenByOwner = true;
        gaze([owner], () => {
          say(owner, '那、那是什麼！');
          if (!hooks.startle()) toast(T`😱 主人親眼看到你了（鬧鬼+${addHaunt(20)}）`);
        }, { gap: 10 });
      }
    }
  } else {
    owner.seeT = 0;
  }
  if (owner.visible && owner.moving) footstep(owner, dt, 1);
  if (owner.visible && !owner.lying) {
    owner.barkT -= dt;
    if (owner.barkT <= 0) {
      owner.barkT = owner.poss ? rand(3.5, 6) : rand(14, 24);
      if (owner.poss) { if (!owner.bubble.busy) say(owner, POSSESSED); } else
      if (!tub.on && !owner.bubble.busy && state.owner.home) say(owner, ['晚餐吃什麼好', '來泡個茶', '今天好累', '記得拜拜']);
    }
  }
  const seated = seatOwner(dt), bathing = seated && sitAt === OWNER_SEAT.bath, pray = owner.arrived && !owner.lying && (owner.goal === 'altar' || owner.goal === 'shrine');
  bathTime(dt, t, bathing);
  owner.pose = bathing ? 'bath' : seated ? 'chair' : pray ? (owner.run ? 'cower' : 'pray') : owner.poss ? 'puppet' : owner.led ? 'zombie' : owner.run && owner.moving ? 'panic' : 'idle';
  animateFigure(ownerFig, t, owner.moving, owner.pose, 1.3);
  owner.joss.visible = pray && !seated && !owner.run;
  if (owner.lying) ownerFig.body.position.y = 0;
}

function footstep(a, dt, loud) {
  a.stepT -= dt;
  if (a.stepT > 0) return;
  a.stepT = loud < 0.5 ? 0.6 : 0.36;
  const p = a.mesh.position, d = dist2(p.x, p.z, player.x, player.z);
  if (d < 10) SFX.step(0.055 * (1 - d / 10) * loud);
}

// ====================================================================
// 家貓橘子：看得見靈體，是最可靠的線索
// ====================================================================
export const cat = buildCat();
cat.bubble = new Bubble();
cat.sayT = 3;
cat.mesh = cat.group;
cat.group.position.set(POI.catSpot.x, 0.13, POI.catSpot.z);   // 坐在墊子上
const catShadow = blobShadow(0.52, 0.52);
cat.group.add(catShadow);
scene.add(cat.group);
interactables.push({ kind: 'cat', obj: cat.group, name: '橘子', r: 2.2 });

// ---- 橘子討厭醉漢：躡手躡腳靠近 → 飛撲 → 狂抓 → 掛在頭上 → 一路追到玄關 → 走回來坐好 ----
const run = catRunner(cat), claw = clawMarks();
scene.add(claw);
let paw = null;   // 正在進行的攻擊
export const canPet = () => !paw && !catPrey() && state.catLeft > 0;
export const catPrey = () => (paw ? null : state.visitors.find(v => v.type === 'drunk' && v.asleep && !v.gone) || null);
// sent＝是你派牠去的（功德比較多）
export function catAttack(v, sent) {
  if (paw || !v || !v.asleep) return false;
  paw = { v, sent, step: 'creep', t: 0, n: 0 };
  run.stand(true); catShadow.scale.set(1, 1.7, 1);
  setCatPath(CHEST.x, CHEST.z - 1.08, true);
  say(cat, '嗚～～～'); if (dist2(player.x, player.z, CHEST.x, CHEST.z) < 12) SFX.growl();
  return true;
}
const CHEST = { x: POI.sofaLie.x + 0.95, y: 0.86, z: POI.sofaLie.z };   // 醉漢躺著時胸口的位置
function setCatPath(x, z, straight = false) { const p = cat.group.position; cat.path = straight ? [{ x, z }] : findPath(p.x, p.z, x, z); cat.pi = 0; }
function catWalk(dt, speed) {
  const p = cat.group.position, to = cat.path?.[cat.pi]; p.y = 0;
  if (!to) return true;
  const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), s = Math.min(d, speed * dt);
  if (d < 0.08) { cat.pi++; return cat.pi >= cat.path.length; }
  p.x += dx / d * s; p.z += dz / d * s; cat.group.rotation.y = lerpAngle(cat.group.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 12));
  return false;
}
const pawTo = step => { paw.step = step; paw.t = 0; };
const fur = (p, y, c) => sparks.burst(p.x, y, p.z, { n: 5, r: 0.6, up: 0.25, color: c, size: 0.09, dur: 0.5 });
function updateCatFight(dt, t) {
  const v = paw.v, cp = cat.group.position, near = dist2(cp.x, cp.z, player.x, player.z) < 12;
  paw.t += dt; cat.tail.rotation.y = 0;
  const biting = paw.step === 'scratch' || paw.step === 'cling';
  run.angry.visible = paw.step !== 'home';
  if (v.gone && !['chase', 'arch', 'home'].includes(paw.step)) { catHome(); return; }
  if ((paw.step === 'creep' || paw.step === 'crouch') && (!v.asleep || v.fleeing)) { catHome(); return; }   // 有人先把他吵醒了
  if (biting && (paw.n -= dt) <= 0) {   // 一爪一爪抓下去
    paw.n = 0.17; const h = v.mesh.position, c = paw.step === 'cling' ? { x: h.x, y: 1.5, z: h.z } : CHEST;
    claw.visible = true; claw.position.set(c.x + rand(-0.25, 0.25), c.y + rand(0.05, 0.35), c.z + rand(-0.2, 0.1)); claw.material.rotation = rand(-0.7, 0.7) + (Math.random() < 0.5 ? 0 : 1.6); claw.scale.setScalar(rand(0.55, 0.85)); fur(c, c.y + 0.1, pick([0xffd9a0, 0xffffff, 0xff9a4a]));
    if (near) SFX.scratch();
  }
  claw.material.opacity = biting ? clamp(paw.n / 0.12, 0, 1) : 0; if (!biting) claw.visible = false;
  if (paw.step === 'creep') {
    run.pose('creep', t);
    if (catWalk(dt, 1.15)) { cat.group.rotation.y = 0; pawTo('crouch'); }
  } else if (paw.step === 'crouch') {
    run.pose('crouch', t); cat.group.rotation.y = lerpAngle(cat.group.rotation.y, 0, Math.min(1, dt * 10));
    if (paw.t > 0.75) { paw.from = cp.clone(); pawTo('leap'); say(cat, '喵嗷——！'); if (near) SFX.hiss(); }
  } else if (paw.step === 'leap') {
    const k = Math.min(1, paw.t / 0.42); run.pose('leap', t);
    cp.set(paw.from.x + (CHEST.x - paw.from.x) * k, CHEST.y * k + Math.sin(k * Math.PI) * 0.75, paw.from.z + (CHEST.z - paw.from.z) * k);
    if (k >= 1) { pawTo('scratch'); v.mauled = 'flail'; say(v, '唉唷！什麼東西！'); cat.group.rotation.y = 1.9; state.shakeTime = Math.max(state.shakeTime, near ? 0.15 : 0); }
  } else if (paw.step === 'scratch') {
    run.pose('scratch', t); cp.set(CHEST.x + Math.sin(t * 21) * 0.05, CHEST.y + Math.abs(Math.sin(t * 13)) * 0.05, CHEST.z);
    if (v.fleeing || !v.asleep) { v.mauled = null; catHome(); return; }
    if (paw.t > 2.1) {   // 醉漢彈起來，貓掛在他頭上
      wakeUp(v); v.scared = true; v.mauled = 'panic'; say(v, '貓！有貓咬我！'); if (near) SFX.scare(); pawTo('cling');
      if (ownerSees()) say(owner, '橘子！你在幹嘛！');
    }
  } else if (paw.step === 'cling') {
    const h = v.mesh.position; v.mesh.rotation.y += dt * 8.5;
    h.x = POI.sofaSide.x + Math.sin(t * 5) * 0.28; h.z = POI.sofaSide.z - 0.35 + Math.cos(t * 5) * 0.28;
    run.pose('cling', t); { const a = v.mesh.rotation.y, q = v.fig.look.scale; cp.set(h.x - Math.sin(a) * 0.19 * q, 1.02 * q, h.z - Math.cos(a) * 0.19 * q); cat.group.rotation.y = a; }   // 巴在後腦勺上
    if (paw.t > 2.2) {
      v.mauled = null; paw.from = cp.clone(); pawTo('drop');
      h.x = POI.sofaSide.x; h.z = POI.sofaSide.z;
      const m = paw.sent ? 4 : 1; addMerit(m); if (paw.sent) judged(v, true);
      reveal(v, '是走錯門的醉漢', 'good', paw.sent ? T`你派橘子把他抓跑了　功德 +${m}` : T`橘子自己把他抓跑了　功德 +${m}`);
      v.fleeing = true; say(v, '救命啊！我不敢了！'); resetTasks(v, leave({ speed: 4.4, pose: 'panic' }));
    }
  } else if (paw.step === 'drop') {
    const k = Math.min(1, paw.t / 0.38); run.pose('leap', t); cp.y = paw.from.y * (1 - k * k); cp.z = paw.from.z - k * 0.5;
    if (k >= 1) { cp.y = 0; pawTo('chase'); setCatPath(POI.entryIn.x - 1.2, POI.entryIn.z); }
  } else if (paw.step === 'chase') {
    run.pose('run', t);
    if (catWalk(dt, 4.1) || paw.t > 8) { pawTo('arch'); say(cat, '哈——！'); if (near) SFX.hiss(); cat.group.rotation.y = Math.atan2(9 - cp.x, -9 - cp.z); }
  } else if (paw.step === 'arch') {
    run.pose('arch', t);
    if (paw.t > 1.7) { say(cat, '哼。'); catHome(); }
  } else if (paw.step === 'home') {
    run.pose(paw.t < 0.01 ? 'arch' : 'creep', t); run.body.position.y = 0; run.body.scale.y = 1; cat.head.position.set(0, 0.42, 0.28);
    if (catWalk(dt, 1.5)) { cp.set(POI.catSpot.x, 0.13, POI.catSpot.z); run.stand(false); run.angry.visible = false; catShadow.scale.set(1, 1, 1); paw = null; }
  }
  if (paw) catShadow.visible = cp.y < 0.3;
}
function catHome() { claw.visible = false; paw.v.mauled = null; cat.group.position.y = 0; pawTo('home'); setCatPath(POI.catSpot.x, POI.catSpot.z); }

let catBest = null;
function updateCat(dt, t) {
  if (paw) { updateCatFight(dt, t); return; }
  const prey = catPrey();   // 醉漢睡了一陣子，牠自己會看不下去
  if (prey && (prey.catT = (prey.catT ?? rand(17, 25)) - dt) <= 0) { catAttack(prey, false); return; }
  cat.tail.rotation.y = Math.sin(t * (catBest ? 7 : 2.4)) * (catBest ? 0.32 : 0.2);
  const cp = cat.group.position;
  let best = null, bd = 17;   // 貓的第六感隔著牆也有用；房子大，範圍要夠到玄關和整間浴室
  for (const v of state.visitors) {
    if (v.cls !== 'spirit' || v.gone) continue;
    const d = dist2(cp.x, cp.z, v.mesh.position.x, v.mesh.position.z);
    if (d < bd) { bd = d; best = v; }
  }
  catBest = best;
  let squash = 1, look = null;
  if (best) {
    look = best.mesh.position;
    cat.sayT -= dt;
    if (best.side === 'deity') squash = 0.62;
    if (cat.sayT <= 0) {
      cat.sayT = rand(4, 7);
      if (['evil', 'imp', 'water', 'fake', 'foe', 'sister'].includes(best.side)) { say(cat, '嘶——！'); if (dist2(cp.x, cp.z, player.x, player.z) < 9) SFX.hiss(); }
      else if (best.side === 'deity') say(cat, '呼嚕嚕…');
      else say(cat, '喵？');
    }
  } else if (dist2(cp.x, cp.z, player.x, player.z) < 4) {
    look = player;
  }
  cat.body.scale.y += (squash - cat.body.scale.y) * Math.min(1, dt * 5);
  cat.head.position.y += ((best && best.side === 'deity' ? 0.29 : 0.42) - cat.head.position.y) * Math.min(1, dt * 5);
  if (look) {
    const want = Math.atan2(look.x - cp.x, look.z - cp.z);
    cat.group.rotation.y = lerpAngle(cat.group.rotation.y, want, Math.min(1, dt * 4));
  }
}

// ====================================================================
// 訪客：任務佇列
// ====================================================================
const go = (to, o = {}) => ({ t: 'go', to, ...o });
const wait = (dur, o = {}) => ({ t: 'wait', dur, ...o });
const act = fn => ({ t: 'do', fn });
const follow = (target, o = {}) => ({ t: 'follow', target, dist: 1.7, ...o });
const leave = (o = {}) => ({ t: 'leave', ...o });
const q = (v, ...tasks) => { v.tasks.push(...tasks); };
const FOREVER = 1e9;

function startTask(v, k) {
  v.pose = k.pose || 'idle';
  if (k.bark) say(v, k.bark);
  if (k.t === 'go') {
    const at = k.exact || v.resident || state.story.scene || !insideHouse(k.to.x, k.to.z) ? k.to : freeSpot(v, k.to.x, k.to.z);
    setDest(v, at.x, at.z);
  } else if (k.t === 'wait') {
    if (k.left === undefined) k.left = k.dur;
    k.out = null;
    if (k.face) faceTo(v, k.face);
  } else if (k.t === 'follow') {
    if (k.left === undefined) k.left = k.dur ?? FOREVER;
    k.re = 0; k.walk = false; k.gap = rand(0.6, 1.4);
  } else if (k.t === 'leave') {
    setDest(v, STREET.x + rand(-0.5, 0.5), STREET.z);
  }
}
function tickTask(v, k, dt) {
  const pos = v.mesh.position;
  switch (k.t) {
    case 'go': return stepAgent(v, dt, k.speed || v.def.speed);
    case 'wait':
      // 靈體穿得過牆，但停下來要站在房間裡，不會卡在牆壁或家具中間
      if (v.cls === 'spirit' && !canStand(pos.x, pos.z)) {
        if (!k.out) { k.out = standSpot(pos.x, pos.z); setDest(v, k.out.x, k.out.z); }
        if (!stepAgent(v, dt, v.def.speed)) return false;
      }
      k.left -= dt;
      if (k.tick) k.tick(v, dt);
      return k.left <= 0 || (k.until && k.until(v));
    case 'follow': {
      const tg = k.target(v);
      if (!tg) return true;
      const d = dist2(pos.x, pos.z, tg.x, tg.z);
      const ghost = v.cls === 'spirit';   // 靈體會穿牆，所以要走到同一邊才停，不能隔著牆或卡在牆裡
      k.re -= dt;
      const far = d > k.dist + 0.4 || (ghost && !(canStand(pos.x, pos.z) && losClear(pos.x, pos.z, tg.x, tg.z)));
      if (!far && !k.walk && (k.gap -= dt) <= 0) {   // 已經站好了，但跟別人擠在一起：挪一步
        k.gap = rand(0.8, 1.6);
        if (taken(v, pos.x, pos.z, 0.5)) { const p = besideSpot(tg, k.dist, pos, v); if (dist2(p.x, p.z, pos.x, pos.z) > 0.3) { setDest(v, p.x, p.z); k.walk = true; k.re = 0.45; } }
      }
      if (far || k.walk) {
        if (far && k.re <= 0) { k.re = 0.45; const p = besideSpot(tg, k.dist, pos, v); setDest(v, p.x, p.z); }
        if (stepAgent(v, dt, (k.speed || v.def.speed) * (d > 4.5 ? 1.7 : 1.1))) k.walk = false;
      } else {
        v.mesh.rotation.y = lerpAngle(v.mesh.rotation.y, Math.atan2(tg.x - pos.x, tg.z - pos.z), Math.min(1, dt * 6));
      }
      if (k.tick) k.tick(v, dt);
      k.left -= dt;
      return k.left <= 0 || (k.until && k.until(v));
    }
    case 'do': k.fn(v); return true;
    case 'leave':
      if (stepAgent(v, dt, k.speed || v.def.speed)) removeVisitor(v, true);
      return false;
  }
  return true;
}
function runTasks(v, dt) {
  for (let guard = 0; guard < 5 && !v.gone; guard++) {
    if (!v.task) {
      v.task = v.tasks.shift();
      if (!v.task) return;
      startTask(v, v.task);
    }
    if (!tickTask(v, v.task, dt)) return;
    v.task = null;
  }
}
function resetTasks(v, ...tasks) { v.tasks = tasks; v.task = null; }

// ====================================================================
// 識破：名牌、大字、手札
// ====================================================================
function markKnown(v, kind) {
  if (v.revealed || v.known) return false;
  v.known = kind;
  return true;
}
// 訪客頭上不顯示任何名字，身分只能從行為和話語判斷
function refreshLabel() {}
function reveal(v, text = null, tone = 'neutral', sub = '') {
  const first = !v.revealed;
  if (!v.revealed) {
    v.revealed = true;
    v.known = v.cls === 'human' ? 'human' : 'spirit';
    state.codex[v.type] = true;
    refreshLabel(v);
    if (v.party) for (const x of v.party) reveal(x);   // 一起來的，知道一個就知道全部
    if (v.cls === 'spirit') setFigureOpacity(v.fig, 0.62, v.side === 'deity' ? 0xffc765 : 0x9fd2ff);   // 識破後，才看得出他是半透明的
    if (v.side === 'evil' || v.side === 'fake' || v.def.form) showTrueForm(v);
  }
  if (text) banner(text, tone, sub, first && v.form ? 1100 : 0);   // 現形時先讓你看清楚那張臉，字晚一點才出來
}
// 惡靈、冒牌神明被識破：電燈亂閃、畫面邊緣一片血紅，露出真面目
function showTrueForm(v) { takeForm(v, v.def.form || evilForm); v.bubH += 0.42; dreadAt(v.mesh.position); }
function takeForm(v, make, smoke = 0x0b0410) {
  v.form = make(v.fig); v.formK = 0;
  v.fig.mat.uniforms.uGlow.value.set(v.def.glow ?? 0xff2412); v.fig.mat.uniforms.uSolid.value = 0.93;
  const m = new Puffs(20, smoke); scene.add(m.mesh);
  v.form.smoke = { puffs: m, list: Array.from({ length: 20 }, (_, i) => ({ k: i / 20, a: i * 2.4, x: 0, z: 0, live: false })) };
}
// 可怕的東西現身：全屋電燈亂閃、低沉的轟鳴、畫面震一下、邊緣變色。look＝畫面邊緣的顏色（'' 血紅、'violet' 紫、'deep' 深藍）
export function dreadAt(p, color = 0xff2a14, look = '') {
  flickerRoom(null, state.bedtime ? 0.3 : 1.1); SFX.dread(); state.shakeTime = Math.max(state.shakeTime, 0.45);
  sparks.burst(p.x, 1.1, p.z, { n: 34, r: 1.5, up: 0.7, color, size: 0.16, dur: 0.9 });
  const el = document.getElementById('dread'); el.className = ''; void el.offsetWidth; el.className = `on ${look}`;
}
function haunting(v, dt, t) {
  const f = v.form, p = v.mesh.position;
  v.formK = Math.min(1, v.formK + dt / 0.75); v.slashT = Math.max(0, (v.slashT || 0) - dt * 2.6);
  f.pose(t + v.phase, dt, v.formK, Math.sin(v.slashT * Math.PI));
  for (const s of f.smoke.list) {   // 身上一直冒黑煙，走過的地方留下一道
    s.k += dt * 0.55;
    if (s.k >= 1 || !s.live) { if (s.k >= 1) s.k -= 1; s.live = true; s.x = p.x + Math.sin(s.a) * 0.24; s.z = p.z + Math.cos(s.a) * 0.24; s.a += 1.7; }
    f.smoke.puffs.set(f.smoke.list.indexOf(s), s.x + Math.sin(t + s.a) * 0.1, 0.1 + s.k * (f.low ? 0.7 : 1.7), s.z, 0.35 + s.k * 0.65, Math.sin(s.k * Math.PI) * 0.62 * v.formK, s.a + t * 0.4);
  }
  f.smoke.puffs.flush();
}
function dropForm(v) {
  if (!v.form) return;
  const m = v.form.smoke.puffs.mesh; scene.remove(m); m.geometry.dispose(); m.material.dispose(); v.form = null;
}
function judged(v, ok) {
  if (v.judged) return;
  v.judged = true;
  if (ok) state.daily.right++; else state.daily.wrong++;
  // 連續沒看走眼：第 3 次起每次多一點獎勵，看錯一次就歸零
  state.streak = ok ? state.streak + 1 : 0;
  if (ok && state.streak >= 3) {
    addMerit(1); addIncense(1);
    toast(T`🔥 連續 ${state.streak} 次沒看走眼（功德+1　香火+1）`);
  }
}
const shirtOf = v => v.fig.look.shirtName;

// ====================================================================
// 行為腳本
// ====================================================================
const parcels = [];
function dropParcel(v) {
  if (v.party && v.party[0] === v) for (const x of v.party) if (x !== v && x.type === v.type) dropParcel(x);   // 一起來的也放下
  if (!v.fig.carry?.visible) return;
  v.fig.carry.visible = false;
  const gift = v.fig.look.carry === 'gift';
  const m = new THREE.Mesh(parcel(gift).geometry(), live);
  m.rotation.y = rand(-0.5, 0.5);
  m.position.set(POI.entryDrop.x + rand(-0.3, 0.3), gift ? 0.11 : 0.14, POI.entryDrop.z + rand(-0.2, 0.2));
  scene.add(m);
  parcels.push(m);
}
// 沒被打擾、自己辦完事離開
const CALM_MAX = 6;
function peacefulDone(v) {
  if (v.fleeing) return;
  const untouched = !v.revealed && !v.scared;
  reveal(v);
  if (untouched && (state.daily.calm = (state.daily.calm || 0) + 1) <= CALM_MAX) {   // 一天只有前幾組有功德，客人再多也不會升太快
    addMerit(1); judged(v, true);
    toast(T`${v.def.icon} 只是${v.def.name}，沒打擾他是對的（功德+1）`);
  }
}
const ownerGone = () => !ownerSees();
const TOUR = [POI.livingPeek, { x: 2.4, z: -7.2 }, { x: -4.9, z: -0.6 }, { x: 1.4, z: 8.5 }, { x: 4.8, z: 3.3 }];   // 客人聊完會去看看的地方
function socialVisit(v) {
  const b = v.def.barks;
  q(v, go(POI.entryIn), act(x => { SFX.bell(); say(x, b.enter); }), wait(2.4), act(x => {
    if (ownerSees()) {
      q(x, follow(ownerPos, { dur: x.extra ? rand(24, 36) : 18, dist: 1.6, pose: 'talk', barks: b.chat, until: ownerGone }), act(y => {
        if (y.fleeing || ownerGone()) return;   // 主人聊到一半出門或睡了，不算
        if (y.extra) { q(y, go(pick(TOUR)), wait(rand(6, 9), { barks: b.chat }), act(peacefulDone), leave()); return; }   // 純作客：聊完再參觀一下
        addIncense(4);
        if (!y.revealed) banner('啊，他是好人！', 'good', '親友來訪，家裡熱鬧　香火 +4');
        else toast('🍊 家裡熱鬧了一下（香火+4）');
      }), act(peacefulDone), leave());
    } else {
      q(x, wait(3.2, { bark: b.alone }), act(dropParcel), act(peacefulDone), leave());
    }
  }));
}
// 靈體一半從大街過來，一半從院子裡冒出來。不管從哪來都不走門，直接穿牆進屋
function spiritEnter(v) {
  if (Math.random() < 0.5) return;
  const e = pick(POI.wallEntries);
  v.mesh.position.set(e.x, 0, e.z);
}
const wanderLoop = v => q(v, go(pick(POI.roam)), wait(rand(3, 6)), act(wanderLoop));
const evilLoop = v => {
  if (state.owner.home) q(v, follow(ownerPos, { dur: rand(7, 11), dist: 1.5 }), act(evilLoop));
  else q(v, go(pick([POI.bedSide, ...POI.roam])), wait(rand(4, 7)), act(evilLoop));
};
const flagOwnerLoop = v => {
  if (owner.visible) q(v, follow(ownerPos, { dur: 6, dist: 1.8, tick: flagOwnerTick }), act(flagOwnerLoop));
  else q(v, go(POI.entryIn), wait(4), act(flagOwnerLoop));
};
function flagOwnerTick(v, dt) {
  if (!ownerSees()) return;
  v.chillT -= dt;
  if (v.chillT > 0) return;
  v.chillT = rand(7, 10);
  addHaunt(1);
  say(owner, ['背後涼涼的…', '誰在看我？', '怎麼毛毛的']);
}
// 跟在人後面的靈體：外表和動作都一樣，被跟的人也都只覺得背後涼涼的。是討債的、惡靈還是普通孤魂，要自己試探
const CHILLY = ['背後涼涼的…', '誰在後面？'];
const tailed = v => () => (v.target.gone ? null : v.target.mesh.position);
const onHisWay = tg => tg.gone || tg.fleeing || tg.task?.t === 'leave';
function tailTick(v, dt) {   // 回傳：這一刻是不是正貼在他背後
  const tg = v.target;
  if (onHisWay(tg) || v.aggro > 0) return false;
  const a = v.mesh.position, b = tg.mesh.position;
  if (!insideHouse(a.x, a.z) || dist2(a.x, a.z, b.x, b.z) > 4) return false;
  v.chillT -= dt;
  if (v.chillT <= 0) { v.chillT = rand(8, 12); say(tg, CHILLY); }
  return true;
}
const DRAIN = 17;   // 惡靈吸一個客人的陽氣要幾秒
function evilTailTick(v, dt) {
  if (!tailTick(v, dt) || (v.debtT += dt) < DRAIN) return;
  const tg = v.target;
  addIncense(-3);
  toast(T`🥶 穿${shirtOf(tg)}的客人臉色發白，提早走了。他背後好像跟著什麼…（香火-3）`);
  resetTasks(tg, leave({ bark: ['頭好暈…我先走了', '好冷…我不舒服，先回去了'] }));
}
// 孤魂跟著主人：只是貪他身上的人氣，不會害他
const wanderOwnerLoop = v => {
  if (ownerSees()) q(v, follow(ownerPos, { dur: rand(7, 11), dist: 1.6, until: ownerGone, tick(x, dt) { if ((x.chillT -= dt) <= 0) { x.chillT = rand(8, 12); say(owner, CHILLY); } } }), act(wanderOwnerLoop));
  else q(v, go(pick(POI.roam)), wait(rand(3, 6)), act(wanderOwnerLoop));
};
function flagHumanTick(v, dt) {
  const tg = v.target;
  if (!tailTick(v, dt)) return;
  v.debtT += dt;
  if (v.debtT > 40) { say(tg, '背、背後有東西！'); flee(tg, { byGhost: true }); }   // 冤魂自己討到了
}

// 還在、沒被趕走、也還沒了結的訪客。完成心願正在道謝的不算，誰都不能再把他趕走
export const stillHere = v => !v.gone && v.ascend <= 0 && !v.expelled && !v.saved;
function reaperTake(x) {
  const tg = x.prey;
  if (!stillHere(tg)) {
    say(x, '已經了結？甚好。');
    if (tg.saved || tg.touched) {   // 是你完成心願或親手趕走的才算；自己走掉、被道士收走的不算
      addMerit(1);
      toast('⛓️ 你趕在鬼差之前把事情了結了（功德+1）');
    }
  } else if (tg.side === 'wander') {
    banish(tg, '我還沒……');
    toast('⛓️ 鬼差把孤魂帶走了，心願來不及完成');
  } else {
    banish(tg, '不、不要！');
    addMerit(2);
    toast('⛓️ 鬼差把髒東西押走了（功德+2）');
  }
  state.codex.reaper = true;
  q(x, wait(1.5), leave());
}
// 主人醒著在家才會被怪事嚇到；顯示的是這一任屋主實際加了多少。cry＝他脫口而出的那句話
function spookOwner(n, text, cry = null) {
  if (ownerSees() && hooks.startle()) return 0;   // 主線：主人被嚇得往神明桌跑，這時不算鬧鬼
  const h = hauntIfSeen(n);
  if (h) toast(T`${text}（鬧鬼+${h}）`);
  if (h && cry) say(owner, cry);
  return h;
}
// 小鬼：到處跑、推倒東西，弄出的聲響都算在鬧鬼值上
function impLoop(v) {
  const far = POI.roam.filter(p => dist2(p.x, p.z, player.x, player.z) > 7);
  q(v, go(pick(far.length ? far : POI.roam), { speed: 3.4 }), wait(rand(2, 3.5)), act(x => {
    if (!insideHouse(x.mesh.position.x, x.mesh.position.z)) return;
    SFX.clatter();
    say(x, ['嘻嘻', '嘿嘿嘿']);
    x.pranks = (x.pranks || 0) + 1;
    if (spookOwner(4, '👶 有東西被推倒了')) say(owner, '什麼聲音！');
    if (dirts.length < 6) spawnDirt(1);
  }), act(x => { if (x.pranks >= 7) q(x, leave()); else impLoop(x); }));
}
// 把靈體趕出屋子，不給任何獎勵（道士、鬼差用）。回傳有沒有真的趕走
export function banish(v, line) {
  if (!stillHere(v)) return false;
  sendOff(v);
  if (line) say(v, line);
  return true;
}
// 轉身離開：之後不能再互動，話說到一半、心願做到一半都算了
function sendOff(v) {
  v.onOff?.(v);
  v.expelled = true;
  v.aggro = 0; v.questOn = false;
  v.lineQ = null; v.lineThen = null;
  dropQuest(v);
  resetTasks(v, leave({ speed: 4.6 }));
}

// 上門推銷：纏著主人講話。主人夠信你的話，講到一半會擲筊問你的意見
function pitch(v, lose) {
  const b = v.def.barks;
  q(v, go(POI.entryIn), act(x => { SFX.bell(); say(x, b.enter); }), wait(2.2), act(x => {
    if (!ownerSees()) { q(x, wait(2.5, { bark: b.alone }), leave()); return; }
    q(x, follow(ownerPos, { dur: 9, dist: 1.6, pose: 'talk', barks: b.chat, until: ownerGone }),
    follow(ownerPos, { dur: 120, dist: 1.6, pose: 'talk', until: () => ownerGone() || !state.lore.oracle }), act(y => {   // 主人正在擲筊問別的事，先等他問完
      if (y.fleeing || ownerGone() || state.incense < 30 || Math.random() > 0.7) return;
      hooks.oracle({
        q: '主人問：這個人說的，可以答應嗎？', ask: '我問一下地基主…', who: y,
        yes: () => { y.answered = true; say(owner, '地基主說可以。'); lose(y, true); resetTasks(y, wait(1.5), leave()); },
        no: () => {
          y.answered = true;
          say(owner, '地基主說不行，請回吧。');
          if (y.side === 'bad') {
            reveal(y, '擋下來了！', 'good', T`${y.def.name}被主人請出門　功德 +5`);
            addMerit(5); judged(y, true);
          } else {
            reveal(y);
            toast(T`${y.def.icon} 他只是${y.def.name}，被請走了`);
          }
          resetTasks(y, wait(1.2), leave());
        },
        // 主人以為你不在，自己決定，而且猜錯：壞人就相信他，好人反而趕走
        wrong: () => {
          y.answered = true;
          if (y.side === 'bad') { say(owner, '好吧，我相信你。'); lose(y, false); }
          else {
            say(owner, '一定是詐騙！出去出去！');
            addIncense(-3);
            reveal(y, T`他只是${y.def.name}`, 'bad', '主人自己亂猜，把好人趕走了　香火 -3');
          }
          resetTasks(y, wait(1.5), leave());
        },
      });
    }), follow(ownerPos, { dur: 120, dist: 1.6, pose: 'talk', until: x => ownerGone() || state.lore.oracle?.who !== x }),   // 主人去擲筊，他跟在旁邊等
    follow(ownerPos, { dur: 13, dist: 1.6, pose: 'talk', barks: b.chat, until: ownerGone }), act(y => {
      if (y.fleeing) return;
      if (ownerGone()) say(y, b.alone);   // 主人出門或睡了，沒談成
      else lose(y, false);
    }), leave({ bark: b.leave }));
  }));
}
const prints = [];
function wetPrint(pos, yaw = 0, left = false) {
  let p = prints.find(x => x.life <= 0);
  if (!p) {
    if (prints.length >= 18) return;
    p = { m: footprint(), life: 0 };
    scene.add(p.m);
    prints.push(p);
  }
  p.life = 14;
  p.m.visible = true;
  const s = left ? 0.11 : -0.11;   // 左腳右腳輪流
  p.m.position.set(pos.x + Math.cos(yaw) * s, 0.02, pos.z - Math.sin(yaw) * s);
  p.m.rotation.z = yaw + Math.PI; p.m.scale.x = left ? -1 : 1;
}

// 醉漢從沙發上爬起來
function wakeUp(v) {
  if (v.asleep) v.mesh.position.set(POI.sofaSide.x, 0, POI.sofaSide.z);
  v.asleep = false; v.woke = true;
}

const SCRIPTS = {
  delivery(v) {
    q(v, go(POI.entryDrop, { pose: 'carry' }), wait(2.2, { pose: 'carry', bark: v.def.barks.enter }),
      act(dropParcel), wait(0.8), act(peacefulDone), leave({ bark: v.def.barks.leave }));
  },
  repair(v) {
    const b = v.def.barks;
    // 有時是來動工的：主人忘了先拜地基主，要你提醒
    const reno = ownerSees() && !state.lore.remind && Math.random() < 0.45;
    q(v, go(pick([POI.bathWork, POI.kitchenWork])), wait(1.5, { bark: reno ? '今天要敲牆喔' : b.enter }), act(x => { if (reno) hooks.reno(x); }),
      wait(reno ? 20 : 11, { pose: 'rummage', barks: b.work }), act(x => { if (reno) hooks.renoEnd(x); }), act(peacefulDone), leave({ bark: b.leave }));
  },
  neighbor(v) {
    const b = v.def.barks;
    q(v, go(POI.entryIn), wait(2, { bark: b.enter }), go(POI.livingPeek), wait(7, { barks: b.work }),
      act(peacefulDone), leave({ bark: b.leave }));
  },
  friend: socialVisit,
  charlatan(v) {
    pitch(v, (y, blessed) => {
      addIncense(-10); judged(y, false);
      if (blessed) addMerit(-5);
      reveal(y, '他是神棍！', 'bad', blessed ? '你給了聖筊，主人放心買了假符　香火 -10　功德 -5' : '主人花大錢買了假符　香火 -10');
    });
  },
  insurance(v) {
    pitch(v, (y, blessed) => {
      if (!blessed) { peacefulDone(y); return; }
      addIncense(3); judged(y, true);
      reveal(y, '他是保險業務', 'good', '主人買了份保障，安心多了　香火 +3');
    });
  },
  drunk(v) {
    const b = v.def.barks;
    q(v, go(POI.entryIn, { pose: 'drunk', bark: b.enter }), go(POI.sofaSide, { pose: 'drunk' }),
      act(x => { x.asleep = true; x.mesh.position.set(POI.sofaLie.x, 0, POI.sofaLie.z); x.mesh.rotation.y = -Math.PI / 2; }),
      wait(45, { pose: 'sleep', barks: b.sleep }), act(x => {
        wakeUp(x);
        reveal(x);
        if (ownerSees()) {
          say(owner, '你誰啊！？');
          judged(x, false);
          banner('沙發上躺著陌生人！', 'bad', T`主人被走錯門的醉漢嚇到　鬧鬼 +${addHaunt(10)}`);
        } else toast('🍺 醉漢睡醒，自己走了');
      }), leave({ pose: 'drunk' }));
  },
  hexer(v) {
    const b = v.def.barks;
    v.idleBarks = b.enter;
    q(v, go(POI.entryIn, { pose: 'sneak' }), go(POI.bedSide, { pose: 'sneak' }),
      wait(9, { pose: 'rummage', barks: b.work }),
      act(x => { x.placed = true; hooks.charm(x.mesh.position); }), leave({ speed: 2.4, bark: b.leave }));
    v.onLeft = x => {
      if (!x.placed) return;
      state.codex.hexer = true; judged(x, false);
      banner('剛才那個人…在床底塞了東西', 'bad', '把符包拿到屋外丟掉，否則惡靈會一直來');
    };
  },
  hungry(v) {
    v.idleBarks = v.def.barks.idle;
    spiritEnter(v);
    q(v, go(POI.altarSide), wait(18, { face: POI.altar }), act(x => {
      x.ate = true;
      reveal(x, '供品被餓鬼吃了！', 'bad', state.worshipReady ? '今天的供品沒了　香火 -5' : '香火被吸走一口　香火 -5');
      state.worshipReady = false; addIncense(-5); judged(x, false);
      say(x, '嗝。');
    }), leave());
  },
  peer(v) {
    v.idleBarks = v.def.barks.idle;
    q(v, go(POI.entryIn), follow(() => player, { dur: 6, dist: 2.4, pose: 'wave' }), go(POI.altarSide), wait(6, { face: POI.altar }),
      go(pick(POI.roam)), wait(5),
      act(x => { if (!x.revealed) toast('🍃 剛才那個矮矮的…好像是隔壁的地基主？'); }), leave());
  },
  fake(v) {
    v.idleBarks = v.def.barks.idle;
    q(v, go(POI.altarSide), wait(6, { face: POI.altar }), follow(() => player, { dur: 10, dist: 2.2 }), go(POI.shrineSide), wait(5),
      act(x => { if (!x.revealed) { addIncense(-4); toast('🍃 那個老人家走後，香爐的香短了一截…（香火-4）'); } }), leave());
  },
  streamer(v) {
    const b = v.def.barks;
    const stop = () => wait(rand(5, 7), { pose: 'talk', barks: b.work });
    q(v, go(POI.entryIn), wait(2, { bark: b.enter }), go(POI.livingPeek), stop(), go(pick(POI.roam)), stop(), go(pick(POI.roam)), stop(), act(x => {
      reveal(x);
      if (x.caught) { judged(x, false); banner('影片被上傳了…', 'bad', T`靈異直播主拍到 ${x.caught} 次怪事`); }
      else { addHaunt(-5); addMerit(2); judged(x, true); banner('他是靈異直播主', 'good', '什麼都沒拍到，掃興地走了　鬧鬼 -5　功德 +2'); }
      q(x, leave({ bark: x.caught ? b.caught : b.leave }));
    }));
  },
  kid(v, opts) {
    v.firstChild = !!opts.firstChild;
    const b = v.def.barks;
    q(v, go(POI.entryIn), wait(1.5, { bark: b.enter }), follow(() => player, { dur: v.firstChild ? 44 : 18, dist: 1.8, barks: b.chat }),
      act(peacefulDone), leave({ bark: b.leave }));
  },
  ancestor(v) {
    v.idleBarks = v.def.barks.idle;
    spiritEnter(v);
    // 坐在神桌前的蒲團上，背對神桌、看著家裡
    q(v, go(POI.shrineSeat, { exact: true }), wait(22, { pose: 'sit', face: POI.sofaSeat }),
      act(x => { if (!x.revealed) toast('🍃 剛才坐在神桌前的…好像是這家的祖先？'); }), leave());
  },
  reaper(v, opts) {
    v.idleBarks = v.def.barks.idle;
    if (opts.mate) {   // 矮的那位只是跟著高的走
      const lead = opts.mate;
      v.mate = lead; lead.mate = v;
      v.mesh.position.x += 1.2;
      q(v, follow(() => (lead.gone ? null : lead.mesh.position), { dist: 1.3 }), leave());
      return;
    }
    const tg = opts.target;
    v.prey = tg;
    q(v, follow(() => (stillHere(tg) ? tg.mesh.position : null), {
      dist: 1.6, until: x => {
        const a = x.mesh.position, b = tg.mesh.position;
        return dist2(a.x, a.z, b.x, b.z) < 2.3 && losClear(a.x, a.z, b.x, b.z);
      },
    }), act(x => {
      if (!stillHere(tg)) { reaperTake(x); return; }
      say(x, '時辰到了，跟我們走。');
      if (tg.questOn) toast('⛓️ 鬼差要帶走他！對鬼差行禮，可以求寬限');
      q(x, wait(5, { until: y => y.grace > 0 || !stillHere(tg) }), act(y => {
        if (y.grace > 0 && stillHere(tg)) q(y, wait(60, { until: () => !stillHere(tg) }), act(reaperTake));
        else reaperTake(y);
      }));
    }));
  },
  imp(v) {
    v.idleBarks = v.def.barks.idle;
    spiritEnter(v);
    q(v, act(impLoop));
  },
  medium: socialVisit,
  thief(v) {
    const b = v.def.barks, tgt = pick(POI.valuables);
    v.idleBarks = b.enter;
    q(v, go(POI.entryIn, { pose: 'sneak' }), go(tgt, { pose: 'sneak' }),
      act(x => faceTo(x, { x: tgt.face[0], z: tgt.face[1] })),
      wait(11, { pose: 'rummage', barks: b.work }),
      act(x => { x.loot = true; }), leave({ speed: 2.5, bark: b.leave }));
    v.onLeft = x => {
      if (!x.loot) return;
      addIncense(-12); state.codex.thief = true; judged(x, false);
      banner('剛才那個人…是小偷！', 'bad', T`${tgt.room}被翻過了　香火 -12`);
    };
  },
  scammer(v) {
    pitch(v, (y, blessed) => {
      addIncense(-10); judged(y, false);
      if (blessed) addMerit(-5);
      reveal(y, '他是詐騙！', 'bad', blessed ? '你給了聖筊，主人放心簽了　香火 -10　功德 -5' : '主人被話術騙了　香火 -10');
    });
  },
  deity(v) {
    const b = v.def.barks.idle;
    v.idleBarks = b;
    q(v, go(POI.altarSide), wait(5, { face: POI.altar }), go(POI.shrineSide), wait(6),
      go(pick(POI.roam)), wait(4), go(pick(POI.roam)), wait(4),
      act(x => { if (!x.revealed) toast('🍃 剛才那位老人家…好像是土地公？'); }), leave());
  },
  wander(v, opts) {
    v.wish = opts.study ? 'pc' : pick(Object.keys(WISHES));
    v.idleBarks = WISHES[v.wish].hints;
    if (opts.target) {   // 跟著人進來，或一直跟著主人
      v.target = opts.target;
      v.idleBarks = [...v.idleBarks, '他身上有家的味道…', '跟著他，就不冷了'];
      if (v.target === 'owner') { spiritEnter(v); q(v, act(wanderOwnerLoop)); return; }
      v.mesh.position.z -= 1.5;
      // 你一跟他說話，他就留下來把心願講完；沒人理他，就跟著那個人回去
      q(v, follow(tailed(v), { dist: 1.7, tick: tailTick, until: x => !!x.lineQ }), act(x => { if (x.lineQ) wanderLoop(x); else q(x, leave()); }));
      return;
    }
    if (opts.study) {
      q(v, go(POI.entryIn), wait(16, {bark:'我想再看他一眼。'}), act(wanderLoop));
      return;
    }
    spiritEnter(v);
    q(v, act(wanderLoop));
  },
  evil(v, opts) {
    v.idleBarks = v.def.barks.idle;
    if (opts.target) {   // 跟著人混進來：那個人走了，他留下來纏主人
      v.target = opts.target;
      v.mesh.position.z -= 1.5;
      q(v, follow(tailed(v), { dist: 1.7, tick: evilTailTick, until: () => onHisWay(v.target) }), act(evilLoop));
      return;
    }
    spiritEnter(v);
    q(v, act(evilLoop));
  },
  flag(v, opts) {
    v.idleBarks = v.def.barks.idle;
    v.target = opts.target;
    if (v.target === 'owner') {
      q(v, act(flagOwnerLoop));
    } else {
      const tg = v.target;
      v.mesh.position.z -= 1.5;
      q(v, follow(() => (tg.gone ? null : tg.mesh.position), { dist: 1.7, tick: flagHumanTick }), act(x => {
        if (x.attacked) return;
        addMerit(7); judged(x, true); state.codex.flag = true;
        toast('🏴 冤有頭債有主，他跟著仇人走了（功德+7）');
      }), leave());
    }
  },
};

// 結伴來的人（v.pal）：跟著帶頭的一起來、一起走；他停下來，就站在旁邊聊天、東看西看
const others = v => v.party.filter(x => x !== v && stillHere(x));
function shooed(x) { reveal(x, '原來是孤魂野鬼…', 'bad', '他沒有惡意，不用打他'); banish(x, '別打！我走就是了…'); }   // 沒有心願的靈體：打一下就走，沒有功德
function tagAlong(v, lead) {
  const P = lead.def.pals, i = v.party.indexOf(v);
  v.idleBarks = P.say; v.barkT = rand(6, 14);
  v.mesh.position.x = lead.gone ? STREET.x : lead.mesh.position.z < -18 ? lead.mesh.position.x + (i % 2 ? 0.9 : -0.9) : STREET.x + rand(-0.8, 0.8);
  if (v.cls === 'spirit') {
    if (lead.born) v.mesh.position.set(lead.born.x + rand(-0.9, 0.9), 0, lead.born.z + rand(-0.9, 0.9));
    if (v.side === 'wander') {
      v.onTalk = x => { markKnown(x, 'spirit'); speak(x, ['我陪他來的。', '他的事你問他，我等他。']); };
      v.onBow = x => { markKnown(x, 'spirit'); x.bowT = 1.4; say(x, '…你也辛苦了。'); };
      v.onHit = shooed;
    } else v.onBow = x => { markKnown(x, 'spirit'); say(x, '乖。'); };
  }
  const beside = follow(() => (lead.gone || lead.expelled ? null : lead.mesh.position), { dist: 1.2, tick: x => {
    x.pose = lead.pose === 'sneak' ? 'sneak' : lead.pose === 'talk' && i % 2 ? 'talk' : 'idle';
    if (lead.ascend > 0 && x.ascend <= 0) x.ascend = lead.ascend;   // 帶頭的安心升天，陪他的也一起走
  } });
  if (v.type === 'kid' && lead.type !== 'kid') q(v, go(POI.entryIn), wait(1.2, { bark: v.def.barks.enter }), follow(() => player, { dur: rand(12, 20), dist: 1.9, barks: v.def.barks.chat }), beside, leave());
  else q(v, beside, leave());
}
// 決定要不要帶人來。後面的人一秒進來一位，不會一次全部冒出來
const lineup = [];
function bringPals(lead) {
  const P = lead.def.pals;
  if (!P || Math.random() > P.p) return;
  const n = Math.min(HOUSE_MAX - census().total, 1 + Math.floor(Math.random() * P.max));
  if (n < 1) return;
  lead.party = [lead];
  for (let i = 0; i < n; i++) lineup.push({ lead, type: pick(P.who) });
}
function nextPal() {
  const k = lineup.shift();
  if (k && stillHere(k.lead) && !k.lead.fleeing && !state.story.scene) spawnVisitor(k.type, { lead: k.lead });
}

export function spawnVisitor(type, opts = {}) {
  const def = IDENT[type];
  const worn = state.visitors.map(v => v.fig.look.shirtName);
  const fig = buildFigure(randomLook({ worn, ...(def.look ? def.look(opts) : {}) }));
  const mesh = fig.group;
  const label = null;
  if (def.cls === 'human') mesh.add(blobShadow(1.0, 1.0));   // 只有活人有影子
  const v = {
    id: state.nextVid++, type, def, cls: def.cls, side: def.side, fig, mesh, label,
    bubble: new Bubble(), tasks: [], task: null, pose: 'idle', path: null, pi: 0, moving: false,
    known: null, revealed: false, touched: false, judged: false, scared: false, fleeing: false, gone: false,
    nerve: def.nerve || 0, hp: def.hp || 0, maxHp: def.hp || 0,
    aggro: 0, atkCd: 0, shiverT: 0, bowT: 0, bowCd: 0, cowerT: 0, seeT: 0, ascend: 0,
    barkT: rand(2.5, 5), stepT: 0, hauntT: rand(3, 5), chillT: rand(4, 7), debtT: 0,
    phase: Math.random() * 6, idleBarks: null, bubH: 0.3 + 1.82 * fig.look.scale,
  };
  mesh.position.set(STREET.x + rand(-0.6, 0.6), 0, STREET.z);
  if (type === 'flag') { v.flagMesh = buildFlag(); fig.body.add(v.flagMesh); }
  scene.add(mesh);
  v.entry = { kind: 'visitor', obj: mesh, visitor: v, r: 2.8 };
  interactables.push(v.entry);
  state.visitors.push(v);
  if (opts.lead) { v.pal = opts.lead; v.party = opts.lead.party; v.party.push(v); v.extra = opts.lead.extra; tagAlong(v, v.pal); return v; }
  v.extra = !!opts.extra;
  SCRIPTS[type](v, opts);
  v.born = { x: mesh.position.x, z: mesh.position.z };   // 從哪裡來的：同行的靈體從同一個地方冒出來
  return v;
}

function removeVisitor(v, left = false) {
  if (v.gone) return;
  v.onOff?.(v);
  v.gone = true;
  dropForm(v);
  scene.remove(v.mesh);
  disposeTree(v.mesh);
  v.bubble.dispose();
  const i = interactables.indexOf(v.entry);
  if (i >= 0) interactables.splice(i, 1);
  state.visitors = state.visitors.filter(x => x !== v);
  dropQuest(v);
  if (left && v.onLeft) v.onLeft(v);
}

// ====================================================================
// 嚇人：只對活人有效
// ====================================================================
export function scare(v, amount, cry, seen = false) {
  if (v.cls !== 'human' || v.fleeing || v.gone) return;
  if (v.type === 'drunk') {
    if (v.woke) return;
    wakeUp(v); v.scared = true;
    if (seen) {   // 親眼看到顯靈
      say(v, '鬼、鬼啊啊啊——！');
      reveal(v, '他只是走錯門的醉漢…', 'bad', T`尖叫聲整條街都聽見了　鬧鬼 +${addHaunt(15)}　功德 -5`);
      addMerit(-5); judged(v, false);
      SFX.scare();
      v.fleeing = true;
      resetTasks(v, leave({ speed: 4.2 }));
    } else {
      say(v, '蛤…這不是我家？歹勢歹勢…');
      reveal(v, '是走錯門的醉漢', 'good', '把他吵醒送走了　功德 +3');
      addMerit(3); judged(v, true);
      resetTasks(v, wait(1.5), leave({ pose: 'drunk' }));
    }
    return;
  }
  if (v.type === 'streamer') {   // 直播主不會被嚇跑，只會拍下來
    if ((v.catchCd || 0) > 0) return;
    v.catchCd = 3; v.scared = true;
    v.caught = (v.caught || 0) + 1;
    say(v, ['拍到了拍到了！！', '各位！真的有鬼！', '這段一定爆紅']);
    toast(T`📱 被直播主拍到了（鬧鬼+${addHaunt(12)}）`);
    SFX.bad();
    return;
  }
  v.scared = true;
  state.giggleT = 2;   // 地基主在背後偷笑
  v.nerve -= amount;
  markKnown(v, 'human');
  if (v.nerve <= 0) { flee(v, { cry }); return; }
  v.shiverT = 1.3;
  say(v, cry || ['怎、怎麼回事？', '誰？', '怪怪的…', '怎麼突然好冷']);
}
// 看到怪事會有反應的活人：看不見你、還沒在逃（被叫醒的醉漢、剛拍過的直播主不算）
const jumpy = v => v.cls === 'human' && !v.fleeing && !v.gone && !v.def.seesYou && !v.woke && !(v.catchCd > 0);
const host = () => (ownerSees() ? [owner] : []);   // 醒著在家的主人
// 活人看不見地基主，只看得見「東西自己在動」。
// 好人、路人當場嚇跑（鬧鬼上升）；壞人照原本的膽量規則，膽子用完才跑。
// 陰陽眼朋友看得見是你在拿，不會被嚇到。
function seeWeird(v, cry) {
  if (v.cls !== 'human' || v.fleeing || v.gone || v.def.seesYou) return false;
  scare(v, v.side === 'bad' ? 60 : 999, cry);
  return true;
}
const canSee = (p, pos, range = 7) => {
  const r = roomAt(p.x, p.z), clear = losClear(p.x, p.z, pos.x, pos.z);
  // 同一區 10 公尺內就看得到；客廳是轉了彎的大空間，中間隔著浴室的牆時不算
  const d = dist2(p.x, p.z, pos.x, pos.z);
  return (r && r === roomAt(pos.x, pos.z) && d < 10 && (!r.more || clear)) || (d < range && clear);
};
// 在 pos 發生了怪事：看得到的活人都會有反應；主人看到則加鬧鬼
const eyesOn = pos => state.visitors.filter(v => jumpy(v) && canSee(v.mesh.position, pos));
const hostEyes = pos => host().filter(o => canSee(o.mesh.position, pos));
function witness(pos, cry, ownerHaunt) {
  for (const v of eyesOn(pos)) seeWeird(v, cry);
  if (hostEyes(pos).length) {
    say(owner, cry);
    toast(T`😨 主人看到了（鬧鬼+${addHaunt(ownerHaunt)}）`);
  }
}
// 只在翻櫃子或正帶著贓物離開時，暗號才有用。沿用活人被嚇跑時放下贓物的流程。
export function rummaging() {
  return state.visitors.find(v => v.type === 'thief' && stillHere(v) && !v.fleeing && (v.pose === 'rummage' || v.loot));
}
export function warnThief(v) {
  if (v && v === rummaging()) flee(v, {cry:'有人回來了！快跑！'});
}
// 結伴來的人：一個嚇跑，整夥一起跑，功過只算一次。同一件事接連嚇到好幾組人，第二組開始扣得比較少
let fledAt = -99;
function flee(v, o = {}) {
  if (v.fleeing || v.gone) return;
  const crew = v.party, paid = o.along || crew?.paid;
  if (crew) crew.paid = true;
  v.fleeing = true; v.shiverT = 0;
  v.loot = false;   // 嚇得把贓物丟下
  resetTasks(v, leave({ speed: 4.6 }));
  if (!o.byGhost && !o.quiet) say(v, o.cry || ['有鬼啊！', '救命！', '媽呀！']);
  if (!o.along) SFX.scare();
  if (crew && !o.along) others(v).filter(x => x.cls === 'human' && !x.fleeing && x.type !== 'medium').forEach((x, i) => flee(x, { along: true, quiet: i > 0, cry: ['等等我！', '快跑啊！', '哇啊啊！'] }));
  if (paid) { reveal(v); return; }
  if (o.byGhost) {
    reveal(v);
    toast(T`😱 ${v.def.name}被冤魂嚇跑了，你沒有出手`);
    return;
  }
  if (v.side === 'bad') {
    reveal(v, T`果然是${v.def.name}！`, 'good', '趕出去了　功德 +6');
    addMerit(6); judged(v, true);
  } else {
    const more = clock() - fledAt < 4, inc = more ? 3 : 8, mer = more ? 2 : 5;
    fledAt = clock();
    const hd = addHaunt((v.type === 'neighbor' ? 22 : 10) * (more ? 0.4 : 1));   // 他會到處去講，主人在不在家都算
    reveal(v, T`糟了…他是${v.side === 'good' ? '好人' : '路人'}！`, 'bad', T`${v.def.name}被嚇跑　香火 -${inc}　功德 -${mer}　鬧鬼 +${hd}`);
    addIncense(-inc); addMerit(-mer); judged(v, false);
  }
}
// 動工沒先拜：這次的燈或電視，主人會當成地基主在提醒他，不算鬧鬼
const reminded = () => ownerSees() && hooks.remind();
export function onLight(roomId, on) {
  const what = on ? '燈怎麼自己亮了！' : '燈怎麼自己關了！';
  if (on && power('burn')) blast(v => roomAt(v.mesh.position.x, v.mesh.position.z)?.id === roomId, 45 * power('burn'), 1);
  gaze([...inRoom(roomId), ...host()], () => {
    spookRoom(roomId, what);
    if (reminded()) return;
    spookOwner(4, on ? '💡 主人發現燈自己亮了' : '💡 主人發現燈自己關了', what);
  });
}
// 屋裡的東西自己動起來：嚇同一間房的活人。
// 客廳、餐廳廚房、玄關之間沒有牆：給了位置 pos 時，這三區裡 9 公尺內、中間沒隔牆的人也算
const OPEN = new Set(['living', 'kitchen', 'entry']);
const inRoom = (roomId, pos = null) => state.visitors.filter(v => {
  const p = v.mesh.position, id = roomAt(p.x, p.z)?.id;
  const across = pos && OPEN.has(roomId) && OPEN.has(id) && dist2(p.x, p.z, pos.x, pos.z) < 9 && losClear(p.x, p.z, pos.x, pos.z);
  return jumpy(v) && (id === roomId || across);
});
function spookRoom(roomId, cry, pos) { for (const v of inRoom(roomId, pos)) seeWeird(v, cry); }
// 下面每一件事都先用 gaze 列出會有反應的人：鏡頭轉過去、停半秒，他們才真的有反應
export function onTV() {
  gaze([...inRoom('living', POI.tv), ...hooks.bothered(POI.tv), ...host()], () => {
    hooks.loud(POI.tv);
    spookRoom('living', '電視怎麼自己開了！', POI.tv);
    if (reminded()) return;
    spookOwner(6, '📺 主人發現電視自己開了', '電視怎麼自己開了！');
  });
}
const wishGhost = (wish, at, range) => state.visitors.find(v =>
  v.questOn && v.wish === wish && !v.gone && (!at || dist2(v.mesh.position.x, v.mesh.position.z, at.x, at.z) < range));

// 麻將桌：有想打牌的孤魂在桌邊就陪他打，否則只是洗牌聲
export function onMahjong() {
  const near = wishGhost('mahjong', POI.mahjong, 2.6);
  if (!near && wishGhost('mahjong')) toast('🀄 他還沒走到桌邊，等他坐好');
  gaze([near, ...inRoom('living', POI.mahjong), ...hooks.bothered(POI.mahjong), ...(near ? [] : host())], () => {
    hooks.loud(POI.mahjong);
    spookRoom('living', '麻將怎麼自己在洗！', POI.mahjong);
    if (near) completeWish(near);
    else spookOwner(5, '🀄 主人聽到麻將自己在洗牌', '麻將怎麼自己在洗！');
  });
}
// 書桌：唸書給孤魂聽，或自己靜心看書
export function onRead() {
  const near = wishGhost('read', POI.desk, 3.6);
  if (!near && wishGhost('read')) { toast('📖 他還沒走到書桌旁'); return; }
  if (!near && state.readLeft <= 0) { toast('📖 今天看夠了，明天再讀'); return; }
  gaze([near, ...eyesOn(POI.desk), ...hostEyes(POI.desk)], () => {
    witness(POI.desk, '書怎麼自己在翻！', 4);
    if (near) completeWish(near);
  });
  if (near) return;
  state.readLeft--;
  addMerit(1); gainMana(5);
  SFX.good();
  toast(T`📖 靜心讀了一章（功德+1　神力+5，今日剩 ${state.readLeft} 次）`);
}
// 打掃：添一點香火，也可能是在幫愛乾淨的孤魂
export function onClean(pos) {
  addIncense(2);
  toast('🧹 掃乾淨了（香火+2）');
  const happy = state.visitors.filter(x => x.questOn && x.wish === 'clean' && !x.gone && --x.cleanLeft <= 0);
  for (const v of state.visitors) if (v.questOn && v.wish === 'clean' && v.cleanLeft > 0) addQuest(v, WISHES.clean.task(v.cleanLeft));
  gaze([...happy, ...eyesOn(pos), ...hostEyes(pos)], () => {
    witness(pos, '吸塵器怎麼自己在動！', 3);
    for (const v of happy) completeWish(v);
  });
  // 最後一單完成就收好，不影響自由打掃和其他未完成的清潔委託。
  return happy.length > 0 && !state.visitors.some(v => v.wish === 'clean' && v.questOn && !v.gone && v.cleanLeft > 0);
}
// 馬桶自己沖水、鋼琴自己響、搖椅自己搖：嚇得到人，聲音也會把巡視的道士引過來
export function onFlush(pos) {
  gaze([...inRoom('bath'), ...hooks.bothered(pos), ...host(), ...hooks.heard(pos)], () => {
    spookRoom('bath', '馬桶怎麼自己沖水！');
    hooks.loud(pos);
    hooks.noise(pos);
    spookOwner(4, '🚽 主人聽到馬桶自己沖水', '馬桶怎麼自己沖水！');
  });
}
export function onPiano(pos) {
  gaze([...inRoom('living', pos), ...hooks.bothered(pos), ...host(), ...hooks.heard(pos)], () => {
    spookRoom('living', '鋼琴怎麼自己響了！', pos);
    hooks.loud(pos);
    hooks.noise(pos);
    if (reminded()) return;
    spookOwner(6, '🎹 主人聽到鋼琴自己響', '鋼琴怎麼自己響了！');
  });
}
export function onRock(pos) { gaze([...eyesOn(pos), ...hostEyes(pos)], () => witness(pos, '搖椅怎麼自己在搖！', 4), { gap: 30 }); }   // 一直搖，不用每次都停
// 鏡子只照得出活人。站在鏡子附近的有幾位、鏡子裡有幾個人影，一比就知道有沒有靈體
const mirrorAt = new THREE.Vector3();
export function lookMirror(obj) {
  obj.getWorldPosition(mirrorAt);
  const near = a => { const p = a.mesh.position; return dist2(p.x, p.z, mirrorAt.x, mirrorAt.z) < 7 && losClear(p.x, p.z, mirrorAt.x, mirrorAt.z); };
  const seen = state.visitors.filter(v => stillHere(v) && near(v));
  const living = seen.filter(v => v.cls === 'human').length + extraBubbles.filter(near).length + (owner.visible && near(owner) ? 1 : 0);
  const all = living + seen.filter(v => v.cls === 'spirit').length;
  if (!all) { mutter(['鏡子裡什麼都沒有，連你自己也沒有。', '你整了整帽子，雖然照不出來。']); return; }
  SFX.pickup();
  toast(T`🪞 附近站著 ${all} 位，鏡子裡照出 ${living} 個人影`);
}
// 坐在醒著的主人旁邊一會兒：他看不見你，但會覺得家裡很安心。一天一次
let companyT = 0;
export function sitStart() { companyT = 0; }
export function sitTick(dt) {
  const p = owner.mesh.position;
  const beside = state.companyLeft > 0 && ownerSees() && owner.arrived && !state.movingOut && dist2(p.x, p.z, player.x, player.z) < 3.5;
  companyT = beside ? companyT + dt : 0;
  if (companyT < 8) return;
  companyT = 0;
  state.companyLeft--;
  addIncense(3); addMerit(1);
  SFX.good();
  toast('☕ 你靜靜陪主人坐了一會兒（香火+3　功德+1）');
  gaze([owner], () => say(owner, '今天家裡感覺特別安心'));
}
export function onPC() {
  gaze([...inRoom('study'), ...host()], () => {
    spookRoom('study', '電腦怎麼自己開了！');
    spookOwner(6, '🖥️ 主人發現電腦自己開了', '電腦怎麼自己開了！');
  });
}
export function propLanded(pos, infused, prop = null) {
  if (prop && prop.tag === 'charm' && !insideHouse(pos.x, pos.z)) { hooks.charmOut(prop); return; }
  const far = v => dist2(v.mesh.position.x, v.mesh.position.z, pos.x, pos.z);
  const hit = state.visitors.filter(v => v.cls === 'spirit' && stillHere(v) && far(v) < 1.5);
  const seen = state.visitors.filter(v => jumpy(v) && far(v) < 4 && losClear(v.mesh.position.x, v.mesh.position.z, pos.x, pos.z));
  hit.forEach(smack);
  gaze([...hit, ...seen, ...hooks.bothered(pos), ...host(), ...hooks.heard(pos)], () => {
    for (const v of seen) seeWeird(v, '東西怎麼自己飛過來！');
    for (const v of hit) hurt(v, (infused ? 75 : 15) + power('throw') * 25 + (prop?.holy && DARK(v) ? 60 : 0), prop);   // 聖物打惡鬼特別痛
    hooks.noise(pos); hooks.loud(pos);
    spookOwner(6, '💥 主人聽到東西摔落', '什麼聲音！');
  });
}

// ====================================================================
// 戰鬥
// ====================================================================
export const DOWN_MERIT = 20, DOWN_MANA = 30;
// priest：道士打的。靈體不打爬行中的地基主，道士照打，而且一下就再倒一次
export function hitPlayer(dmg, priest = false) {
  if (state.weakTimer > 0) {
    for (const v of state.visitors) if (v.aggro > 0) calm(v);
    if (!priest || state.downT > 0) return;
    state.hitsTaken = guardMax();
  }
  if (state.lockIn) return;
  state.mana = Math.max(0, state.mana - dmg);
  state.hitsTaken += dmg;
  state.shakeTime = 0.28;
  SFX.hit();
  flash('rgba(220,38,38,0.42)');
  const beaten = state.hitsTaken >= guardMax();   // 位階越高越耐打
  if (beaten && state.doll && power('doll')) {   // 替身紙人擋一次
    state.doll = false; state.hitsTaken = 0;
    toast('🧍 替身紙人替你倒下了（今天用完了）'); SFX.ward();
    for (const v of state.visitors) if (v.aggro > 0) v.stun = 1.5;
    hooks.hud();
    return;
  }
  if (beaten && hooks.fallen()) {
    state.hitsTaken = 0;
    for (const v of state.visitors.filter(x => x.aggro > 0)) { calm(v); v.onWin?.(v); }
    hooks.hud();
    return;
  }
  if (beaten) {
    // 被打散：倒在地上慢慢消失，再從家裡隨便一處地板冒出來，只能用爬的，爬到矮桌才恢復（動畫在 player.js）
    state.hitsTaken = 0;
    state.weakTimer = 1; state.toAltar = true;
    const by = state.visitors.filter(v => v.aggro > 0);
    for (const v of by) calm(v);
    hooks.scatter();
    for (const v of by) v.onWin?.(v);
    me.bubble.say('我快魂飛魄散了');
    state.mana = Math.max(0, state.mana - DOWN_MANA);
    addMerit(-DOWN_MERIT);
    toast(T`💀 被打倒了（功德-${DOWN_MERIT}　神力-${DOWN_MANA}）`);
    if (state.rank < 2 && by.some(v => v.side === 'evil')) toast(T`💡 位階太低，硬打會輸。再 ${RANKS[state.rank + 1].at - state.merit} 功德升到「${RANKS[state.rank + 1].title}」就輕鬆多了`, 6500);
  }
  hooks.hud();
}
function calm(v) {
  v.aggro = 0;
  if (v.task) startTask(v, v.task);
}

// 驅逐：用拳頭或丟東西把靈體打出家門。走得掉，但功德很低
const EXPEL_MERIT = 1;
const SIN = 40;   // 對神明、祖先、鬼差動手：一次就扣這麼多
const FIST = { lead: 0.22 }, LAST = { ...FIST, last: true };   // 拳頭飛過去要的時間（acts.js）；最後一下
const expel = v => gaze([v], () => {
  sendOff(v); v.cowerT = 0;
  if (v.side === 'hungry') crawlOff(v);
  else say(v, v.side === 'deity' ? '哼，老夫走就是了。' : v.side === 'flag' ? '這筆債，我記下了。' : '我走、我走…');
  SFX.phase();
  if (v.side === 'deity') { addMerit(-20); toast('💢 你把神明趕出去了（功德-20）'); return; }
  addMerit(EXPEL_MERIT);   // 沒看懂他就動手，不算看對
  toast(T`💨 把${v.def.name}趕出去了（功德+${EXPEL_MERIT}，用打的功德很低）`);
}, LAST);
// 餓鬼被打跑：面向你現出原形嘶吼一聲，再四肢著地飛快爬出家門
const CRAWL = 5.4;
function crawlOff(v) {
  const p = v.mesh.position;
  takeForm(v, hungryForm, 0x3a2a1c); v.bubH = 1.45;
  v.mesh.rotation.y = Math.atan2(player.x - p.x, player.z - p.z);
  v.stun = 1.15;   // 這段時間在變身，還沒開始爬
  document.getElementById('banner').className = '';   // 大字先收起來，才看得到他變身
  resetTasks(v, leave({ speed: CRAWL }));
  say(v, ['嘶——！好餓啊！', '嘶——！我只是想吃一口！']);
  SFX.shriek(); state.shakeTime = Math.max(state.shakeTime, 0.3);
  sparks.burst(p.x, 0.7, p.z, { n: 26, r: 1.1, up: 0.6, color: 0xff9a3a, size: 0.14, dur: 0.8 });
}
const DARK = v => v.side === 'evil' || v.side === 'foe' || v.side === 'sister';
// 一次打到好幾個：開燈驅邪、顯靈雷
function blast(hits, dmg, stun) {
  for (const v of [...state.visitors]) {
    if (!DARK(v) || !stillHere(v) || !hits(v)) continue;
    const p = v.mesh.position;
    sparks.burst(p.x, 1.1, p.z, { n: 24, r: 1.2, up: 0.5, color: 0xfff0a0, size: 0.16, dur: 0.6 });
    v.stun = Math.max(v.stun || 0, stun);
    damageSpirit(v, dmg, 'blast');
  }
}
export function zap() {
  if (power('zap')) blast(v => dist2(v.mesh.position.x, v.mesh.position.z, player.x, player.z) < 6, 60 * power('zap'), 1.5);
}
// 打中的那一下：往後彈、整個人閃一下
export function smack(v) { if (v.side !== 'reaper') v.hitT = 1; SFX.hit(); }
// src：null＝拳頭（飛到了才算打中，見 player.js 的 onLand）、'blast'＝光或雷、其他＝丟中他的東西
// 第一下先轉過去看他，停半秒他才有反應；連著打的時候不停，不然會一頓一頓的
export function damageSpirit(v, dmg, src = null) {
  if (v.cls !== 'spirit' || !stillHere(v)) return;
  if (src !== 'blast') window.track?.visit?.(v);
  if (src !== null) smack(v);
  if (clock() - (v.hurtAt ?? -99) < 2.5) hurt(v, dmg, src);
  else gaze([v], () => hurt(v, dmg, src), src === null ? FIST : {});
}
// 被打中以後的反應
function hurt(v, dmg, src) {
  if (!stillHere(v)) return;
  v.hurtAt = clock();
  if (DARK(v)) {
    if (power('stun') && src === null) v.stun = Math.max(v.stun || 0, 0.5);
    if (power('drain')) gainMana(4);
  }
  const first = !v.touched;
  v.touched = true;
  if (v.onHit) { v.onHit(v, dmg, src); return; }   // 強敵和主線人物各有自己的反應
  if (v.side === 'reaper') {
    if (v.atkCd > 0) return;
    v.atkCd = 2;
    reveal(v, v.sin ? null : '你竟敢攔鬼差！', 'bad', '妨礙公務　功德 -40');
    if (v.mate) reveal(v.mate);
    say(v, '放肆！');
    if (!v.sin) { v.sin = true; if (v.mate) v.mate.sin = true; addMerit(-SIN); }
    judged(v, false); hitPlayer(20);
    return;
  }
  if (v.side === 'ancestor') {
    reveal(v, '你打了這家的祖先！', 'bad', '香火 -10　功德 -40');
    addIncense(-10); addMerit(-SIN); judged(v, false);
    banish(v, '不肖的家神…');
    return;
  }
  if (v.side === 'imp') {
    if (first) { reveal(v, '是小鬼在搗蛋！', 'good', '把他打跑'); judged(v, true); }
    v.hp -= dmg;
    flash('rgba(251,191,36,0.28)');
    if (v.hp <= 0) gaze([v], () => {
      addMerit(4); addIncense(2);
      SFX.good();
      toast('👶 把小鬼趕跑了（功德+4　香火+2）');
      removeVisitor(v);
    }, LAST);
    else {
      say(v, '好痛！');
      resetTasks(v); impLoop(v);
    }
    return;
  }
  if (v.side === 'peer') {
    reveal(v, '你打了隔壁的地基主！', 'bad', '土地公來訓話　功德 -8');
    addMerit(-8); judged(v, false);
    banish(v, '你這人怎麼這樣！');
    hooks.elder(['自己人也打？', '厝邊要互相照應。', '下次看清楚再出手。'], null, { style: '' });
    return;
  }
  if (v.side === 'fake') {
    reveal(v, '識破！是冒牌神明', 'good', '假借神名騙香火的邪祟　功德 +7');
    addMerit(7); judged(v, true);
    flash('rgba(251,191,36,0.28)');
    banish(v, '可惡…被看穿了！');
    return;
  }
  if (v.side === 'deity') {
    if (!v.sin) {
      v.sin = true;
      reveal(v, '啊…他是神明！', 'bad', '對神明動手，大不敬　功德 -40');
      addMerit(-SIN); judged(v, false);
    }
    v.hp -= dmg;
    flash('rgba(253,224,71,0.5)');
    if (v.hp <= 0) expel(v); else say(v, '沒大沒小！');
    return;
  }
  if (v.side === 'flag') {
    // 黑令旗平常藏著，被打才亮出來，而且會反擊
    if (!v.attacked) {
      v.attacked = true;
      reveal(v, '他…怎麼會有黑令旗！？', 'bad', '持令冤魂被激怒了');
      v.flagMesh.visible = true; v.flagDraw = 0.01;
      SFX.drum();
    }
    v.hp -= dmg;
    if (v.hp > 0 && v.aggro <= 0) say(v, '跑不掉的');
    v.aggro = 10;
    if (v.hp <= 0) expel(v);
    return;
  }
  if (v.side === 'wander' || v.side === 'hungry') {
    reveal(v, first && !(v.side === 'hungry' && v.hp <= dmg) ? (v.side === 'hungry' ? '原來是餓鬼…' : '原來是孤魂野鬼…') : null, 'bad', v.side === 'hungry' ? '他只是餓，分他一口功德更高' : '他沒有惡意，打走他功德很低');
    v.cowerT = 2.5; v.hp -= dmg;
    if (v.hp <= 0) expel(v); else say(v, '別、別打我…');
    return;
  }
  // 惡靈：還沒識破就先動手＝先手，傷害加倍
  let d = dmg;
  if (!v.revealed) {
    d *= 2;
    reveal(v, '識破！是惡靈！', 'good', '先手一擊，傷害加倍　功德 +2');
    addMerit(2); judged(v, true); sizeUp();
  }
  v.hp -= d;
  if (v.hp > 0 && v.aggro <= 0) say(v, '滾！');
  v.aggro = 999;
  flash('rgba(251,191,36,0.28)');
  refreshLabel(v);
  if (v.hp <= 0) gaze([v], () => {
    const gain = EVIL_MERIT[state.rank] ?? 9;
    addMerit(gain); addIncense(5); gainMana(10);
    SFX.good();
    toast(T`💥 擊退惡靈（功德+${gain}　香火+5）`);
    sparks.burst(v.mesh.position.x, 1.1, v.mesh.position.z, { n: 60, r: 2.1, up: 0.9, color: 0xa050ff, size: 0.2, dur: 1.1 }); SFX.shriek();
    removeVisitor(v);
  }, LAST);
}
const EVIL_MERIT = [15, 12];   // 位階低卻打贏了，功德比較多；資深以上 +9
// 一認出是惡靈，就說打不打得過
function sizeUp() {
  toast(['⚠️ 他比你強很多！他舉手就退開，或拿聖物、灌注過的東西丟他', '⚔️ 他跟你差不多強，別讓他連打你', '💪 你的位階比他高，放手打！'][Math.min(2, state.rank)], 5200);
}
function ambush(v, sub) {
  if (!v.revealed) { reveal(v, '是惡靈！', 'bad', sub); judged(v, false); sizeUp(); }
  say(v, '滾！');
  v.aggro = 999; v.atkCd = 1.0; v.slashT = 1;
  hitPlayer(15);
}
export function punchTarget(v) { damageSpirit(v, punchDamage()); }

// ====================================================================
// 搭話與行禮
// ====================================================================
function mediumHint(self) {
  const sp = state.visitors.filter(x => x.cls === 'spirit' && x !== self && stillHere(x));
  const find = side => sp.find(x => x.side === side);
  let s;
  if ((s = find('foe'))) return T`穿${shirtOf(s)}的那個，你現在惹不起。`;
  if ((s = find('evil'))) return T`小心，穿${shirtOf(s)}的那個很兇。`;
  if (owner.poss) return '主人被水鬼附身了！快拿聖物丟他。';
  if (find('water')) return '一直說「我恨」的那個是水鬼，千萬別打他。';
  if ((s = find('fake'))) return '那個老人家怪怪的，別亂拜。';
  if (state.lore.charm) return '主臥床底有不乾淨的東西。';
  if (find('imp')) return '有個小鬼在屋裡搗蛋。';
  if (find('hungry')) return '有個餓鬼盯著你的供品。';
  if (find('reaper')) return '有官差在辦事，別擋路。';
  if (find('ancestor')) return '這家的祖先回來了，記得行禮。';
  if ((s = find('flag'))) return T`穿${shirtOf(s)}的那位，身上帶著令旗。`;
  if (find('deity')) return '今天有貴客，記得行禮。';
  if ((s = find('wander'))) return T`穿${shirtOf(s)}的那位不是人，但沒惡意。`;
  if (find('peer')) return '隔壁的地基主來串門子了。';
  return '今天屋裡很乾淨。';
}

// 看得見你的：靈體、陰陽眼朋友、小孩。你一互動，鏡頭就轉過去，停半秒他才開口
const sensesYou = v => !v.numb && v.aggro <= 0 && (v.cls === 'spirit' || v.def.seesYou || v.type === 'kid');
export function talkTo(v) {
  if (!stillHere(v)) return;
  if (v.lineQ) return;   // 等他把話說完，不然說到一半的結果會不見
  window.track?.visit?.(v);
  if (sensesYou(v)) gaze([v], () => answerTalk(v)); else answerTalk(v);
}
function answerTalk(v) {
  if (!stillHere(v)) return;
  if (v.onTalk && v.aggro <= 0) { v.touched = true; if (!v.numb) faceTo(v, player); v.onTalk(v); return; }
  if (v.cls === 'human') {
    if (v.type === 'kid') {
      faceTo(v, player);
      markKnown(v, 'human');
      speak(v, ['小小的地基主！', '你的帽子好好笑。']);
      return;
    }
    if (v.def.seesYou) {
      faceTo(v, player);
      if (!v.revealed) {
        speak(v, ['咦？你在叫我？', '我看得見你喔，地基主。', mediumHint()], () => {
          reveal(v, '啊，她是好人！', 'good', '陰陽眼朋友　神力 +15');
          gainMana(15); judged(v, true);
        });
      } else {
        speak(v, [mediumHint()]);
      }
      return;
    }
    // 一般活人看不見也聽不見你：什麼反應都沒有
    markKnown(v, 'human');
    toast('…他完全沒有反應');
    return;
  }
  v.touched = true;
  if (v.aggro > 0) { toast('他正在氣頭上！'); return; }
  faceTo(v, player);
  if (v.side === 'evil') { ambush(v, '一開口就被攻擊'); return; }
  if (v.side === 'imp') { markKnown(v, 'spirit'); say(v, '略略略～'); return; }
  if (v.side === 'hungry') { markKnown(v, 'spirit'); speak(v, ['好餓…', '桌上那個…分我一口好嗎？']); return; }
  if (v.side === 'fake') { markKnown(v, 'spirit'); speak(v, ['大膽！見了本神還不行禮？', '把香火獻上來。']); return; }
  if (v.side === 'peer') {
    speak(v, v.revealed ? [mediumHint(v)] : ['我是隔壁那戶的地基主。', '順路來看看。', mediumHint(v)], () => {
      if (v.revealed) return;
      reveal(v, '是隔壁的地基主', 'good', '同行來串門子　功德 +2');
      addMerit(2); judged(v, true);
    });
    return;
  }
  if (v.side === 'reaper') { markKnown(v, 'spirit'); speak(v, ['公務在身。', '閒雜神等，退開。']); return; }
  if (v.side === 'ancestor') { markKnown(v, 'spirit'); speak(v, ['我回來看看子孫。', '你把家顧得不錯。']); return; }
  if (v.side === 'deity') {
    markKnown(v, 'spirit');
    speak(v, v.revealed ? ['好好守著這個家。'] : ['呵呵，路過看看而已。', '你忙你的。']);
    return;
  }
  if (v.side === 'wander') {
    const W = WISHES[v.wish];
    if (v.questOn) { speak(v, W.remind); return; }
    speak(v, v.study ? ['能幫我開電腦，看一眼孫子嗎？'] :
      v.target === 'owner' ? ['我沒有要害他，只是想靠近一點。', ...W.ask] : v.target ? ['我是跟著他進來的。', ...W.ask] : W.ask, () => {
      reveal(v, '原來是孤魂野鬼', 'neutral', '幫他完成心願，他才會離開');
      startWish(v);
    });
    return;
  }
  // 黑令旗
  const toOwner = v.target === 'owner';
  if (v.talked || v.revealed) {
    speak(v, toOwner ? ['他欠我一個道歉。'] : ['別擋路。']);
    return;
  }
  const who = toOwner ? '我找這家的主人。' : T`我找的是那個穿${shirtOf(v.target)}的。`;
  // 只說來討債，令旗不會亮出來
  speak(v, ['……', '我奉令而來，討一筆債。', who], () => {
    v.talked = true;
    if (toOwner) addQuest(v, '🌙 討債支線・等主人睡著，去床邊替他說情');
  });
}

export function bowTo(v) {
  if (stillHere(v)) window.track?.visit?.(v);
  if (!stillHere(v)) return;
  state.bowAnimT = 1;
  if (sensesYou(v)) gaze([v], () => answerBow(v)); else answerBow(v);
}
function answerBow(v) {
  if (!stillHere(v)) return;
  if (v.cls === 'human') {
    if (v.type === 'kid') {
      if (v.revealed) { say(v, '嘻嘻'); return; }
      if (v.pal || v.extra) { reveal(v, '是親戚的小孩', 'good', '小孩子看得見你　香火 +1'); addIncense(1); }
      else { reveal(v, '是親戚的小孩', 'good', '小孩子看得見你　香火 +3　功德 +1'); addIncense(3); addMerit(1); judged(v, true); }
      say(v, '嘻嘻，地基主好！');
      if (v.firstChild) hooks.kidBowed(v);
      return;
    }
    if (v.def.seesYou) { say(v, '不用多禮啦'); return; }
    markKnown(v, 'human');
    toast('…他完全沒有反應');
    return;
  }
  if (v.aggro > 0) { toast('他正在氣頭上！'); return; }
  const first = !v.touched;
  v.touched = true;
  if (v.onBow) { if (!v.numb) faceTo(v, player); v.onBow(v); return; }
  if (v.side === 'evil') { ambush(v, '行禮時被偷襲'); return; }
  if (v.side === 'ancestor') {
    if (v.revealed) { say(v, '乖。'); return; }
    reveal(v, '是這家的祖先！', 'holy', '公媽回來看子孫　功德 +5　香火 +5');
    addMerit(5); addIncense(5); judged(v, true);
    SFX.holy();
    speak(v, ['乖，這個家多虧你。', '辛苦了。']);
    return;
  }
  if (v.side === 'hungry') {
    if (v.fed) return;
    if (v.ate) { say(v, '嗝。'); return; }   // 供品已經被他吃光了
    v.fed = true;
    reveal(v, '是餓鬼', 'neutral', '分他一口，他道謝離開　功德 +5　神力 -10');
    state.mana = Math.max(0, state.mana - 10); addMerit(5); judged(v, true);
    resetTasks(v, wait(FOREVER, { pose: 'bow' }));
    speak(v, ['…謝謝。', '好久沒吃到熱的了。'], () => { SFX.ascend(); v.ascend = 1.6; });
    return;
  }
  if (v.side === 'fake') {
    reveal(v, '上當了！他是冒牌神明', 'bad', '香火被吸走　香火 -10　功德 -30');
    addIncense(-10); addMerit(-30); judged(v, false);
    banish(v, '哈哈哈，多謝款待。');
    return;
  }
  if (v.side === 'peer') {
    markKnown(v, 'spirit');
    if (v.bowed) { say(v, '嗯嗯。'); return; }
    v.bowed = true; v.bowT = 1.4;
    faceTo(v, player);
    gainMana(10);
    say(v, '彼此彼此。');
    toast('🙇 同行回禮（神力+10）');
    return;
  }
  if (v.side === 'reaper') {
    const lead = v.prey ? v : v.mate;
    if (!v.revealed) {
      reveal(v, '是鬼差！', 'neutral', '七爺八爺辦公事，別擋路　功德 +2');
      if (v.mate) reveal(v.mate);
      addMerit(2); judged(v, true);
    }
    if (lead && lead.prey && stillHere(lead.prey) && lead.prey.questOn && !lead.graceUsed) {
      lead.graceUsed = true; lead.grace = 60;
      say(lead, '…也罷，給你一炷香的時間。');
      toast('⏳ 鬼差寬限 60 秒，快完成他的心願');
    } else say(v, '嗯。');
    return;
  }
  if (v.side !== 'deity') { markKnown(v, 'spirit'); say(v, '…？'); return; }
  if (v.revealed) { say(v, '嗯。'); return; }
  const gain = first ? 8 : 6;
  reveal(v, '啊！他是神明！', 'holy', T`${first ? '一眼認出　' : ''}功德 +${gain}　神力全滿`);
  addMerit(gain); judged(v, true);
  state.mana = state.maxMana;
  SFX.holy(); flash('rgba(253,224,71,0.4)');
  const lines = ['嗯，有禮貌。', '這個家，就交給你了。'];
  const evil = state.visitors.find(x => x.side === 'evil' && stillHere(x));
  const debt = state.visitors.find(x => x.side === 'flag' && x.target === 'owner' && stillHere(x));
  let after;
  if (evil) {
    lines.push('屋裡那個髒東西，老夫順手帶走。');
    after = () => gaze([evil], () => { if (!stillHere(evil)) return; reveal(evil); evil.aggro = 0; resetTasks(evil, wait(FOREVER, { pose: 'cower' })); evil.ascend = 1.6; SFX.ascend(); }, { last: true });
  } else if (debt) {
    lines.push('那樁舊債，老夫替你們調解。');
    after = () => { if (stillHere(debt)) settleDebt(debt); };
  } else {
    lines.push('香火，替你添一點。');
    after = () => addIncense(6);
  }
  speak(v, lines, after);
}

// ====================================================================
// 心願任務（完成才有功德）與黑令旗托夢
// ====================================================================
function addQuest(v, text) {
  state.quests = state.quests.filter(x => x.v !== v);
  state.quests.push({ v, text });
  renderQuests();
}
function dropQuest(v) {
  if (v.lostProp) { hooks.release(v.lostProp); removeProp(v.lostProp); v.lostProp = null; }   // 還拿在手上的話先放掉
  const n = state.quests.length;
  state.quests = state.quests.filter(x => x.v !== v);
  if (n !== state.quests.length) renderQuests();
}
// 任務完成：說明框變成綠色打勾，留在畫面上兩秒再收掉
const DONE_MS = 2000;
function finishQuest(v) {
  const done = state.quests.find(x => x.v === v);
  if (!done) return;
  done.v = null; done.done = true;
  renderQuests();
  setTimeout(() => { state.quests = state.quests.filter(x => x !== done); renderQuests(); }, DONE_MS);
}
// 新手白飯另有教學存檔。一般心願只存任務資料，不存模型、同伴或含函式的行動佇列。
const pendingWish = v => v.type === 'wander' && !v.firstGuest && !v.gone && !v.expelled &&
  ((v.questOn && stillHere(v)) || (v.saved && !v.judged && v.ascend <= 0));
export function saveWishes() {
  return state.visitors.filter(pendingWish).map(v => {
    const { x, z } = v.mesh.position;
    const w = { id: v.id, wish: v.wish, x, z };
    if (v.saved) w.thanks = true;   // 正在道謝，說完才會給功德
    else if (v.wish === 'lost') w.spot = POI.lostSpots.findIndex(p => p.x === v.lostProp?.homePos.x && p.z === v.lostProp?.homePos.z);
    else if (v.wish === 'clean') w.left = v.cleanLeft;
    else if (v.wish === 'tv') w.seconds = v.watchT || 0;
    else if (v.wish === 'pc') {
      w.on = state.pcOn || !!v.going;
      if (v.study) { w.study = true; w.photoSeen = !!v.photoSeen; }
    }
    return w;
  });
}
export function restoreWishes(rows) {
  if (!Array.isArray(rows) || state.visitors.some(pendingWish)) return;
  const seen = new Set();
  for (const w of rows.slice(0, MAIN_MAX)) {
    if (!Number.isSafeInteger(w?.id) || w.id < 1 || seen.has(w.id) ||
        typeof w.wish !== 'string' || !Object.prototype.hasOwnProperty.call(WISHES, w.wish) ||
        !Number.isFinite(w.x) || w.x < -43 || w.x > 22 || !Number.isFinite(w.z) || w.z < -22 || w.z > 25) continue;
    seen.add(w.id);
    const v = spawnVisitor('wander');
    v.mesh.position.set(w.x, 0, w.z);
    v.entered = v.touched = true;
    v.wish = w.wish; v.idleBarks = WISHES[v.wish].hints;
    if (w.wish === 'pc' && w.study === true) { v.study = true; v.photoSeen = w.photoSeen === true; }
    reveal(v);
    if (w.thanks === true) { v.questOn = true; completeWish(v); continue; }
    startWish(v, w);
    if (v.wish === 'pc' && w.on === true && !state.blackout && !state.pcOn) setPC(true);
  }
}
function startWish(v, resume = {}) {
  const W = WISHES[v.wish], pos = v.mesh.position;
  v.questOn = true;
  if (v.wish === 'lost') {
    const lost = spawnLostItem(pos.x, pos.z);
    // 手上物品重讀後會回原處，懷錶仍要放回原本提示的房間。
    const spot = Number.isInteger(resume.spot) && POI.lostSpots[resume.spot];
    if (spot) {
      lost.prop.homePos.set(spot.x, lost.prop.groundY, spot.z);
      lost.prop.mesh.position.copy(lost.prop.homePos);
      lost.roomName = roomName(spot.x, spot.z);
    }
    v.lostProp = lost.prop; v.needTag = 'watch';
    addQuest(v, W.task(lost.roomName));
    resetTasks(v, wait(FOREVER));
  } else if (v.wish === 'rice') {
    v.needTag = 'rice';
    addQuest(v, W.task());
    resetTasks(v, wait(FOREVER));
  } else if (v.wish === 'home') {
    addQuest(v, W.task());
    resetTasks(v, follow(() => player, { dist: 1.9 }));
  } else if (v.wish === 'mahjong') {
    addQuest(v, W.task());
    resetTasks(v, go(POI.mahjongSeat), wait(FOREVER, { face: POI.mahjong }));
  } else if (v.wish === 'tv') {
    v.watchT = Number.isFinite(resume.seconds) && resume.seconds >= 0 && resume.seconds < 12 ? resume.seconds : 0;
    addQuest(v, W.task());
    resetTasks(v, go(POI.sofaSide), wait(FOREVER, { face: POI.tv }));
  } else if (v.wish === 'pc' && v.study) {
    // 這位孤魂知道書房在哪。一起出發，等玩家開機、自己走到桌邊才看照片。
    addQuest(v, W.task());
    resetTasks(v, go(POI.deskSide, {speed:3.45}),
      wait(FOREVER, {face:POI.desk, until:() => state.pcOn}),
      act(x => { x.going = true; say(x, '原來你已經長這麼高了。'); }),
      wait(3, {face:POI.desk}), act(completeWish));
  } else if (v.wish === 'read') {
    addQuest(v, W.task());
    resetTasks(v, go(POI.deskSide), wait(FOREVER, { face: POI.desk }));
  } else if (v.wish === 'clean') {
    v.cleanLeft = [1, 2, 3].includes(resume.left) ? resume.left : 3;
    if (dirts.length < 3) spawnDirt(3 - dirts.length);
    addQuest(v, W.task(v.cleanLeft));
    resetTasks(v, wait(FOREVER));
  } else {
    addQuest(v, W.task());
    resetTasks(v, wait(FOREVER));
  }
}
function completeWish(v) {
  if (!v.questOn) return;
  v.questOn = false; v.saved = true;
  finishQuest(v);
  gaze([v], () => {
    resetTasks(v, wait(FOREVER, { pose: 'bow' }));
    const photos = v.wish === 'pc' && state.book.wishes < 2;
    const reply = v.firstGuest ? ['有人肯開門，真好。', '小心，有東西想偷你家的香。'] :
      photos ? [...(v.study ? [] : ['長這麼大了啊。']), '鞋子還是亂踢。咦，你怎麼也盯著他的鞋？'] : WISHES[v.wish].done;
    speak(v, reply, () => {
      addMerit(11); addIncense(3);
      window.track?.wish?.();
      state.daily.wishes++; v.judged = true;   // 灶神記成一件心願，不再另外算「看對了」
      state.book.wishes = Math.min(2, state.book.wishes + 1);
      toast('🙏 心願已了，他安心離開了（功德+11　香火+3）', DONE_MS);
      SFX.ascend(); flash('rgba(253,224,71,0.3)');
      dropQuest(v);
      v.ascend = 1.6;
      if (v.firstGuest) hooks.firstDone();
    });
  });
}
// 手上拿著東西對孤魂按互動
export function wantsItem(v, prop) { return !!(v.questOn && v.needTag && prop && prop.tag === v.needTag); }
export function giveItem(v, prop) {
  if (!wantsItem(v, prop)) return false;
  window.track?.visit?.(v);
  if (v.firstGuest) hooks.firstThanks();
  if (prop === v.lostProp) v.lostProp = null;
  completeWish(v);
  return true;
}

function settleDebt(v) {
  finishQuest(v);
  gaze([v], () => {
    if (!stillHere(v)) return;
    addMerit(15); addIncense(5); judged(v, true);
    toast('🏴 舊債已了，冤魂收起令旗離開（功德+15　香火+5）', DONE_MS);
    SFX.ascend(); flash('rgba(129,140,248,0.4)');
    dropQuest(v);
    resetTasks(v, wait(FOREVER, { pose: 'bow' }));
    v.aggro = 0;
    v.ascend = 1.6;
  });
}
export function dreamTarget() {
  return state.visitors.find(x => x.side === 'flag' && x.target === 'owner' && (x.talked || x.revealed) && !x.gone && !x.expelled && x.aggro <= 0 && x.ascend <= 0) || null;
}
export function doDream() {
  const v = dreamTarget();
  if (!v) return false;
  if (!owner.lying) { toast('主人還醒著，等他睡著才能托夢'); return true; }
  dialog.open('🌙 托夢', ['你走進了主人的夢裡。', '他夢見多年前虧欠的那個人。', '醒來後，他到神桌前上香道歉。'], () => settleDebt(v));
  return true;
}

export function petCat() {
  if (paw) { toast('橘子正在忙'); return; }
  const prey = catPrey();
  if (prey) { toast('🐾 你指了指沙發：橘子，上！'); gaze([prey], () => catAttack(prey, true)); return; }
  if (state.catLeft <= 0) { toast('橘子被摸夠了，在打盹'); return; }
  state.catLeft--;
  gainMana(4);
  SFX.good();
  const pawPrint = homeDay() === 1 && state.book.lanterns === 3 && state.book.askedStove && !state.book.paw;
  if (pawPrint) {
    state.book.paw = true;
    hooks.saveBook();
  }
  gaze([cat], () => say(cat, pawPrint ? '喵！' : '呼嚕…'));
  if (pawPrint) toast('🐾 橘子在守家簿上踩了一個腳印！');
  toast(T`🐈 摸摸橘子（神力+4，今天還能摸 ${state.catLeft} 次）`);
  hooks.hud();
}

// ====================================================================
// 每幀更新
// ====================================================================
function aggroUpdate(v, dt, dP) {
  if (v.chase) { v.chase(v, dt, dP); return; }
  const pos = v.mesh.position;
  const sp = v.side === 'flag' ? 4.4 : 2.7;
  if (v.wind > 0) {   // 惡靈先舉手，過一下才打下來：這時候退開就打不到
    v.wind -= dt; v.pose = 'reach';
    if (v.wind <= 0) { v.atkCd = 1.1; v.slashT = 1; if (dP < 2.3) hitPlayer(EVIL_HIT); else say(v, '可惡…別跑！'); }
    return;
  }
  if (dP > 1.3) {
    const s = Math.min(dP, sp * dt);
    pos.x += ((player.x - pos.x) / dP) * s;   // 追擊時直接穿牆
    pos.z += ((player.z - pos.z) / dP) * s;
    v.moving = true;
  }
  v.mesh.rotation.y = lerpAngle(v.mesh.rotation.y, Math.atan2(player.x - pos.x, player.z - pos.z), Math.min(1, dt * 10));
  if (dP < 1.9 && v.atkCd <= 0) {
    if (v.side === 'flag') { v.atkCd = 0.9; v.flagSwing = 1; hitPlayer(14); }
    else { v.wind = 0.7; SFX.growl(); }
  }
  if (v.side === 'flag') {
    v.aggro -= dt * (insideHouse(player.x, player.z) ? 1 : 2.5);   // 逃到屋外冷靜得更快
    if (v.aggro <= 0) { calm(v); toast('🏴 他收起了怒氣'); }
  }
}

function passive(v, dt, dP) {
  const pos = v.mesh.position;
  if (v.side === 'imp' && dP < 2.6 && (v.runCd = (v.runCd || 0) - dt) <= 0 && !v.expelled && !(v.pranks >= 7)) {
    v.runCd = 2.5;   // 你一靠近他就跑
    say(v, '來抓我呀');
    resetTasks(v); impLoop(v);
  }
  if (v.side === 'water' && v.moving && (v.printT = (v.printT || 0) - dt) <= 0) { v.printT = 0.3; v.printL = !v.printL; wetPrint(pos, v.mesh.rotation.y, v.printL); }
  if (v.cls === 'human') {
    if (v.catchCd > 0) v.catchCd -= dt;
    // 顯靈：看得到你、看滿 1 秒才會嚇到
    // 看到地基主手上的東西浮在空中
    if (!state.intro && state.heldName && !v.fleeing && !v.def.seesYou && (v.seeCd || 0) <= 0 && canSee(pos, player, 6)) {
      v.heldT = (v.heldT || 0) + dt;
      if (v.heldT >= 0.7) {   // 旁邊也看到了的人一起嚇到，鏡頭不用一個一個輪流轉
        const all = state.visitors.filter(x => jumpy(x) && (x === v || x.heldT > 0.2)), cry = state.heldCry || T`怎麼會有${state.heldName}在天上飛！`;
        for (const x of [v, ...all]) { x.heldT = 0; x.seeCd = 3; }
        gaze(all, () => all.forEach(x => seeWeird(x, cry)), { gap: 10 });
      }
    } else {
      v.heldT = 0;
      if (v.seeCd > 0) v.seeCd -= dt;
    }
    if (state.manifestTimer > 0 && !v.fleeing && !v.def.seesYou && dP < 12 && losClear(pos.x, pos.z, player.x, player.z)) {
      v.seeT += dt;
      if (v.seeT >= 1) { v.seeT = 0; if (jumpy(v)) gaze([v], () => scare(v, 100, null, true), { gap: 10 }); }
    } else {
      v.seeT = Math.max(0, v.seeT - dt);
    }
    return;
  }
  const deity = state.visitors.find(x => x.side === 'deity' && !x.gone && x !== v);
  const dDeity = deity ? dist2(pos.x, pos.z, deity.mesh.position.x, deity.mesh.position.z) : 99;
  if (v.side === 'evil') {
    if (!stillHere(v)) return;  // 已被送走的惡靈在離場路上不能繼續偷香。
    // 玩家主動躲好、道士也在場時，普通惡靈先停手。這段停手不算鎮煞成功。
    if (state.hiding && state.tao.active && !v.stranger && !v.story) return;
    if (v.firstWatch && !v.atAltar) return;
    // 作祟：所在房間的燈會閃；靠近主人時侵蝕香火
    v.hauntT -= dt;
    if (v.hauntT <= 0 && v.aggro <= 0) {
      // 第三天恢復偷香速度，玩家仍可主動鎮煞。
      const learning = secondDay();
      if (v.firstWatch) {
        const guarded = state.wardSeconds > 0;
        v.hauntT = guarded ? 2.6 : 1;
        if (!triesToSteal(state.firstWatch, guarded, state.incense)) return;
      } else v.hauntT = rand(4.5, 6) * (learning ? 2 : 1);
      const room = roomAt(pos.x, pos.z);
      if (room && !(v.firstWatch && state.wardSeconds)) flickerRoom(room.id, 0.32);
      const op = ownerPos();
      const nearOwner = op && state.owner.home && dist2(pos.x, pos.z, op.x, op.z) < 6;
      if (v.firstWatch || nearOwner || (room && Math.random() < 0.5)) {
        // 同一次偷香只算一次。鎮煞期間真的遇到扣點才算守住，持續時間本身不發獎。
        if (state.wardSeconds > 0) {
          state.wardBlocks++;
          state.book.blocks++;
          if (homeDay() >= 2) window.track?.milestone?.('block');
          // 一次鎮煞最多送走一隻普通惡靈，保留主線、風災訪客與戰鬥的原有處理。
          const regular = v.type === 'evil' && !v.stranger && !v.story && !v.extra && !v.pal;
          if (regular && state.wardHits < 3 && ++state.wardHits === 3) {
            state.book.sent++;
            banish(v, '哼，這家偷不到了。');
            SFX.holy();
            if (v.firstWatch) hooks.firstBlock(v, true);
            else toast('🛡️ 連擋三次！惡靈溜走了。');
            hooks.hud();
            return;
          }
          if (v.firstWatch) hooks.firstBlock(v, false);
          else if (state.wardBlocks === 1) {
            SFX.ward();
            toast('🛡️ 擋住了！剛才那一點香火還在。');
          }
          hooks.hud();
        } else {
          if (state.wardLeft > 0) {
            state.stolenSmoke = Math.min(WARD_RECOVERY, state.stolenSmoke + 1);
            if (state.stolenSmoke === (learning ? 1 : 2) && homeDay() >= 2) state.wardPrompt = 22;
          }
          addIncense(-1);
        }
      }
      if (!v.firstWatch && nearOwner && ownerSees()) { addHaunt(2); say(owner, ['怎麼突然好冷…', '頭好痛…']); }
    }
    // 見到神明會閃避
    if (dDeity < 4.5 && v.aggro <= 0) {
      const dp = deity.mesh.position;
      pos.x = clamp(pos.x + ((pos.x - dp.x) / Math.max(0.1, dDeity)) * 2.4 * dt, -40, 19.8);   // 再怎麼躲也不會跑出院子
      pos.z = clamp(pos.z + ((pos.z - dp.z) / Math.max(0.1, dDeity)) * 2.4 * dt, -21.5, 23);
      v.cowerT = 0.3;
    }
  } else if (v.side === 'wander' || v.side === 'flag') {
    // 見到神明會鞠躬
    v.bowCd -= dt;
    if (dDeity < 3.2 && v.bowCd <= 0 && v.aggro <= 0 && canStand(pos.x, pos.z)) {
      v.bowCd = 25; v.bowT = 1.6;
      faceTo(v, deity.mesh.position);
      say(v, '…！');
    }
  }
  // 你一踏出院門，跟在後面的他就認得路了
  if (v.questOn && v.wish === 'home' && !v.going && player.z < -17 && dP < 5) {
    v.going = true;
    resetTasks(v, go({ x: 9, z: -18 }), act(completeWish));
  }
  // 陪他看電視：他坐到沙發旁、電視開著、你在旁邊才算時間。走開或電視關了只會暫停，不用重來
  if (v.questOn && v.wish === 'tv' && state.tvOn && dP < 3 && dist2(pos.x, pos.z, POI.sofaSide.x, POI.sofaSide.z) < 1.2) {
    v.watchT = (v.watchT || 0) + dt;
    state.tvWatch = { left: Math.max(1, Math.ceil(12 - v.watchT)), t: 0.3 };
    if (v.watchT >= 12) completeWish(v);
  }
  if (v.questOn && v.study && state.pcOn && !v.photoSeen) {
    v.photoSeen = true;
    window.track?.milestone?.('photo');
  }
  if (v.questOn && v.wish === 'pc' && state.pcOn && !v.going && !v.study) {
    v.going = true;
    resetTasks(v, go(POI.deskSide), wait(5, { face: POI.desk }), act(completeWish));
  }
  if (v.flagMesh && v.flagMesh.visible) {
    if (v.flagSwing > 0) {
      v.flagSwing = Math.max(0, v.flagSwing - dt * 3.2);
      const s = Math.sin((1 - v.flagSwing) * Math.PI);
      v.flagMesh.rotation.x = s * 1.6; v.flagMesh.rotation.z = -s * 0.9;
    } else {
      v.flagDraw = Math.min(1, (v.flagDraw || 1) + dt * 2.4);
      v.flagMesh.scale.setScalar(0.3 + 0.7 * v.flagDraw);
      v.flagMesh.rotation.x = 0; v.flagMesh.rotation.z = 0;
    }
  }
}

// 安心離開：往上飄、淡出
function rise(v, dt, t) {
  v.ascend -= dt;
  v.mesh.position.y += dt * 0.8;
  setFigureOpacity(v.fig, clamp(v.ascend / 1.6, 0, 1) * 0.62);
  animateFigure(v.fig, t, false, v.pose, v.phase);
  if (v.ascend <= 0) removeVisitor(v);
}
// 被打中：往後彈、整個人閃一下
function recoil(v, dt, dP) {
  if (!(v.hitT > 0)) return;
  const pos = v.mesh.position;
  v.hitT = Math.max(0, v.hitT - dt * 2.7);
  const s = 2.6 * v.hitT * dt / Math.max(0.3, dP); pos.x = clamp(pos.x + (pos.x - player.x) * s, -40, 19.8); pos.z = clamp(pos.z + (pos.z - player.z) * s, -21.5, 23);
  if (!v.hitTint) v.hitTint = v.fig.mat.uniforms.uTint.value.clone();
  v.fig.mat.uniforms.uTint.value.copy(v.form ? DEAD : v.hitTint).multiplyScalar(1 + v.hitT * 2.2);
}
// 他現在的樣子：頭看哪裡、什麼姿勢、惡靈的黑煙、被打中往後仰
function pose(v, dt, t, dP) {
  const pos = v.mesh.position;
  // 視線：靈體（和陰陽眼）會轉頭看你，活人不會
  let want = 0;
  if ((v.cls === 'spirit' || v.def.seesYou) && !v.numb && dP < 7.5) {
    want = clamp(wrap(Math.atan2(player.x - pos.x, player.z - pos.z) - v.mesh.rotation.y), -1.35, 1.35);
  } else if (v.type === 'thief' && !v.fleeing) {
    want = Math.sin(t * 2.2 + v.phase) * 0.9;
  } else if (v.type === 'neighbor' && !v.fleeing) {
    want = Math.sin(t * 1.4 + v.phase) * 0.7;
  }
  v.fig.head.rotation.y += (want - v.fig.head.rotation.y) * Math.min(1, dt * 6);
  animateFigure(v.fig, t, v.moving, v.mauled || (v.shiverT > 0 ? 'shiver' : v.bowT > 0 ? 'bow' : v.cowerT > 0 ? 'cower' : v.pose), v.phase);
  if (v.form) haunting(v, dt, t);
  if (v.hitT > 0) {
    const k = Math.sin(v.hitT * Math.PI * 0.5), f = v.fig;
    f.body.rotation.x -= 0.62 * k; f.body.position.y += 0.16 * Math.sin(v.hitT * Math.PI); f.head.rotation.x -= 0.4 * k;
    f.armL.rotation.set(-1.0 * k, 0, -1.1 * k); f.armR.rotation.set(-1.0 * k, 0, 1.1 * k);
  }
}
// 鏡頭正轉過去看某個人：大家站著不動，只剩呼吸；剛被打中的照樣往後彈
export function holdStill(dt, t) {
  for (const v of [...state.visitors]) {
    if (v.ascend > 0) { rise(v, dt, t); continue; }
    const p = v.mesh.position, dP = dist2(p.x, p.z, player.x, player.z);
    v.moving = false;
    recoil(v, dt, dP);
    pose(v, dt, t, dP);
  }
  if (owner.visible && !owner.lying) animateFigure(ownerFig, t, false, owner.pose, 1.3);
  for (const a of extraBubbles) animateFigure(a.fig, t, false, a.pose, a.phase);   // 道士
}

export function updateVisitors(dt, t) {
  doorWalkers.length = 0;
  updateOwner(dt, t);
  if (owner.visible) doorWalkers.push(owner.mesh.position);
  updateCat(dt, t);
  for (const p of prints) {
    if (p.life <= 0) continue;
    p.life -= dt;
    p.m.material.opacity = Math.min(0.5, p.life * 0.12);
    if (p.life <= 0) p.m.visible = false;
  }

  for (const v of [...state.visitors]) {
    if (v.gone) continue;
    const pos = v.mesh.position;
    if (v.cls === 'human') doorWalkers.push(pos);
    tickLines(v);
    if (v.ascend > 0) { rise(v, dt, t); continue; }
    const dP = dist2(pos.x, pos.z, player.x, player.z);
    v.moving = false;
    v.atkCd -= dt;
    if (v.shiverT > 0) v.shiverT -= dt;
    if (v.bowT > 0) v.bowT -= dt;
    if (v.cowerT > 0) v.cowerT -= dt;

    recoil(v, dt, dP);
    if (v.stun > 0) v.stun -= dt;   // 被定住：不能動也不能打
    else if (v.mauled) v.moving = true;   // 正被貓抓
    else if (v.aggro > 0) aggroUpdate(v, dt, dP);
    else if (v.shiverT <= 0 && v.bowT <= 0 && v.cowerT <= 0) runTasks(v, dt);
    if (v.gone) continue;
    passive(v, dt, dP);
    if (v.gone) continue;
    if (v.each && !v.expelled) { v.each(v, dt, dP); if (v.gone) continue; }
    // 第一次踏進屋裡時響風鈴。人和靈體同一個聲音，是誰要自己去試探
    if (!v.entered && insideHouse(pos.x, pos.z)) { v.entered = true; if (!v.pal) SFX.arrive(); hooks.entered(v); }

    // 偷聽：頭頂短句
    v.barkT -= dt;
    if (v.barkT <= 0) {
      v.barkT = rand(5.5, 10) * (v.pal ? 2 : 1);
      const list = (v.task && v.task.barks) || v.idleBarks;
      if (list && dP < 12 && !v.bubble.busy && v.aggro <= 0) {
        if (state.visitors.filter(o => o.bubble.busy && dist2(o.mesh.position.x, o.mesh.position.z, player.x, player.z) < 12).length < 2) say(v, list);
        else v.barkT = rand(1, 2.5);   // 人多時輪流講，才看得完
      }
    }
    // 腳步聲：只有活人有
    if (v.cls === 'human' && v.moving) footstep(v, dt, v.pose === 'sneak' ? 0.3 : 1);
    if (v.form?.low && v.moving && (v.tapT = (v.tapT || 0) - dt) <= 0) { v.tapT = 0.085; if (dP < 11) SFX.step(0.07 * (1 - dP / 11)); }   // 餓鬼手腳並用，噠噠噠地爬
    pose(v, dt, t, dP);
  }
}
const DEAD = new THREE.Color(0.34, 0.36, 0.46);   // 惡靈現形後的死灰色（和 acts.js 一致）

// 把頭頂泡泡投影到螢幕上。先全部記下來，再一個一個錯開
const tmp = new THREE.Vector3(), talk = [];
function placeBubble(a, dt, height) {
  if (!a.bubble.busy) { a.bubble.update(dt, 0, 0, false); return; }
  const p = a.mesh.position, o = a.off;   // off：坐在椅子上時，身體離原本位置多遠
  tmp.set(p.x + (o ? o.x : 0), p.y + height, p.z + (o ? o.z : 0)).project(camera);
  const vis = tmp.z > -1 && tmp.z < 1 && dist2(p.x, p.z, player.x, player.z) < 12 && a.mesh.visible !== false;
  if (vis) talk.push({ b: a.bubble, x: (tmp.x * 0.5 + 0.5) * view.w, y: (-tmp.y * 0.5 + 0.5) * view.h, d: dist2(p.x, p.z, player.x, player.z) });
  else { a.bubble.lift = 0; a.bubble.update(dt, 0, 0, false); }
}
// 人多的時候泡泡會疊在一起：離你近的先放，遠的往上挪到不擋別人為止
function spreadBubbles(dt) {
  talk.sort((a, b) => a.d - b.d);
  const put = [];
  for (const s of talk) {
    const [w, h] = s.b.size();
    let y = s.y;
    for (let i = 0; i < put.length; i++) {
      const o = put[i];
      if (Math.abs(s.x - o.x) < (w + o.w) / 2 + 4 && y > o.y - o.h - 6 && y - h < o.y + 6) { y = o.y - o.h - 7; i = -1; }   // 挪開後從頭再比一次
    }
    put.push({ x: s.x, y, w, h });
    s.b.lift += (s.y - y - s.b.lift) * Math.min(1, dt * 14);
    s.b.update(dt, s.x, s.y - s.b.lift, true);
  }
  talk.length = 0;
}
// 地基主揮拳時的喊話，不會連續喊同一句
export const extraBubbles = [];   // 道士等不在訪客名單裡的角色
const PUNCH_LINES = ['超度你！', '超派鐵拳！', '吃我一拳！', '給我出去！', '這裡我罩的！', '香火之力！', '送你上路！', '地基主正拳！'];
const me = { mesh: { position: { x: 0, y: 0, z: 0 } }, bubble: new Bubble(), last: '' };
export function mutter(lines) { me.bubble.say(pick(lines)); }   // 地基主的自言自語
// 爬行時一路喊餓：講完一句，隔一下再講下一句，不會連續講同一句
const CRAWL_LINES = ['我好餓', '我要雞腿', '我快魂飛魄散了', '我....', '啊.....啊.....', '我的查克拉沒了....'];
let moanT = 0;
export function moan(dt) {
  if (dialog.active || state.hiding || me.bubble.busy) { moanT = 0.6; return; }
  if ((moanT -= dt) > 0) return;
  me.last = pick(CRAWL_LINES.filter(l => l !== me.last));
  me.bubble.say(me.last, 1.5);
}
export function hush() { if (CRAWL_LINES.includes(me.bubble.msg)) me.bubble.hold = Math.min(me.bubble.hold, 0.3); }   // 恢復了就不喊了
export function punchShout() {
  me.last = pick(PUNCH_LINES.filter(l => l !== me.last));
  me.bubble.shout(me.last, 1.1);
}
export function updateBubbles(dt) {
  me.mesh.position.x = player.x; me.mesh.position.z = player.z;
  placeBubble(me, dt, state.downT > 0 ? 0.95 : state.weakTimer > 0 ? 0.75 : 1.15);
  for (const v of state.visitors) placeBubble(v, dt, v.bubH);
  for (const a of extraBubbles) placeBubble(a, dt, 2.2);
  placeBubble(owner, dt, owner.lying ? 0.9 : 2.14);
  placeBubble(cat, dt, 0.78);
  spreadBubbles(dt);
  updateSense();
}

// 家裡感應：這是你的家，屋裡每位訪客在哪裡你都感覺得到，但不知道他是誰。
// 「？」貼在那個人的胸口，隔著牆也看得到，越遠越小；他不在畫面裡時，記號才退到畫面邊緣，用箭頭指方向（上＝前方、下＝背後）。
const senseBox = document.getElementById('sense'), senseDots = [], chest = new THREE.Vector3();
// 把某個人身上的一點換算成螢幕位置；up＝離地多高。回傳 null 表示不在畫面裡
export function onScreen(a, up, pad = 0.96) {
  const p = a.mesh.position, o = a.off;
  chest.set(p.x + (o ? o.x : 0), p.y + up, p.z + (o ? o.z : 0)).project(camera);
  if (chest.z >= 1 || chest.z <= -1 || Math.abs(chest.x) > pad || Math.abs(chest.y) > pad) return null;
  return { x: (chest.x * 0.5 + 0.5) * view.w, y: (-chest.y * 0.5 + 0.5) * view.h };
}
export const chestOf = v => (v.asleep ? 0.86 : 0.88 * (v.fig?.look.scale || 1));
function updateSense() {
  let n = 0;
  const cx = view.w / 2, cy = view.h * 0.5, rx = view.w / 2 - 30, ry = Math.max(60, view.h * 0.3);
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  const mark = (v, tao) => {
    const p = v.mesh.position, dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
    if (!insideHouse(p.x, p.z) || v.resident) return;
    const at = onScreen(v, chestOf(v));
    if (at && v.revealed && losClear(player.x, player.z, p.x, p.z)) return;   // 已經知道是誰，又看得到本人，就不用問號了
    if (!at && (d < 3 || (v.pal && stillHere(v.pal)))) return;   // 結伴來的，畫面外只標帶頭的那一位
    let el = senseDots[n];
    if (!el) { el = document.createElement('div'); senseBox.appendChild(el); senseDots.push(el); }
    n++;
    const red = tao || (v.side === 'foe' && power('eye'));   // 學會「辨煞」就看得出強敵
    const cls = `sense${red ? ' tao' : ''}${at ? ' on' : ''}`, text = tao ? '！' : '？';
    if (el.className !== cls) { el.className = cls; el.textContent = text; }
    el.style.display = 'block';
    if (at) {   // 大小跟著身體走：大約是胸口那麼寬
      const k = clamp(view.h * 0.2 / Math.max(1.2, Math.hypot(p.x - camera.position.x, p.z - camera.position.z)) / 24, 0.62, 1.5);
      el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) scale(${k.toFixed(2)})`;
      el.style.opacity = '1';
      return;
    }
    const a = Math.atan2(dx * cos - dz * sin, -dx * sin - dz * cos);
    el.style.transform = `translate(${(cx + Math.sin(a) * rx).toFixed(1)}px, ${(cy - Math.cos(a) * ry).toFixed(1)}px)`;
    el.style.setProperty('--a', `${a.toFixed(3)}rad`);
    el.style.opacity = clamp(1.2 - d / 36, 0.5, 1).toFixed(2);
  };
  if (!state.gameOver) {
    for (const v of state.visitors) if (stillHere(v)) mark(v, false);
    for (const t of extraBubbles) mark(t, true);
  }
  for (let i = n; i < senseDots.length; i++) senseDots[i].style.display = 'none';
}

// ====================================================================
// 出場導演：依主人狀態決定誰會上門
// ====================================================================
const WEIGHTS = {
  away:   { thief: 3, delivery: 2, repair: 1.5, neighbor: 1.2, friend: 0.8, wander: 2, evil: 1, deity: 0.6, streamer: 1.2, imp: 0.8, ancestor: 0.5, reaper: 1.2,
            drunk: 0.8, water: 0.6, hungry: 0.8, peer: 0.7, fake: 0.5 },
  awake:  { friend: 2, medium: 1.2, scammer: 2.2, delivery: 1.6, repair: 1.2, neighbor: 1, wander: 1.6, evil: 0.9, deity: 0.8, flagOwner: 0.8,
            charlatan: 1.2, kid: 1.0, streamer: 1.4, imp: 0.9, ancestor: 0.7, reaper: 1.2,
            insurance: 1.5, drunk: 0.6, water: 0.8, hungry: 0.9, peer: 0.8, fake: 0.6 },
  asleep: { thief: 2.4, wander: 2.6, evil: 2.2, deity: 0.9, flagOwner: 1, imp: 1.2, ancestor: 0.6, reaper: 1.2,
            hexer: 1.4, drunk: 0.8, water: 0.6, hungry: 0.9, fake: 0.5 },
};
// 孤魂、惡靈、黑令旗（和說故事的客人）不處理就會一直待著：合起來只算 1 個名額，新訪客才進得來
// 結伴來的（pal）和純作客的（extra，見 guestTick）不佔這些名額，所以家裡再熱鬧，該來的還是會來
const LINGER = new Set(['wander', 'evil', 'flag', 'guest']), MAIN_MAX = 5, HOUSE_MAX = 9;
function census() {
  const here = state.visitors.filter(v => !v.resident), all = here.filter(v => !v.pal && !v.extra), stay = all.filter(v => LINGER.has(v.type)).length;
  return { total: here.length + lineup.length, all: all.length, stay, slots: all.length - stay + Math.min(1, stay) };
}
// 還容得下 k 位嗎：名額沒滿，屋裡總共也不超過 5 位（不算結伴和作客的）
export function roomFor(k = 1, max = 3) { const c = census(); return c.slots < max && c.all + k <= MAIN_MAX; }
// 第一天的開場：一個接一個來，玩家一開始就有事做。[誰, 選項, 幾秒後換下一個]；extra＝作客的，不佔名額
const OPENING = [['delivery', {}, 7], ['wander', {}, 8], ['neighbor', { extra: true }, 9], ['friend', { extra: true }, 10], ['kid', { extra: true }, 14]];
export function directorTick() {
  if (hooks.nightVisit?.()) return;
  nextPal();
  guestTick();
  state.spawnT -= 1;
  if (state.spawnT > 0) return;
  if (state.tao.active || state.story.scene || state.lockIn) { state.spawnT = 6; return; }   // 道士在場、主線正在演時不會有新訪客
  if (hooks.storyNight() && state.story.ch > 2) { state.spawnT = 6; return; }   // 主線後半夜，不讓別人來打斷
  const { all, stay, slots: n } = census(), big = state.lore.maxV > 3;
  if (!roomFor(1, state.lore.maxV)) { state.spawnT = 6; return; }
  const packed = stay >= (big ? 3 : 2);   // 賴著不走的已經夠多，先別再來這幾種
  state.spawnT = (rand(15, 24) + n * 5) * state.lore.spawnK;
  state.spawnCount++;
  const first = state.dayCount === 1 && !state.isNight && OPENING[state.spawnCount - 1];
  if (first) { state.spawnT = first[2]; bringPals(spawnVisitor(first[0], first[1])); return; }
  const mode = !state.owner.home ? 'away' : state.owner.status === 'asleep' ? 'asleep' : 'awake';
  const hasFlag = state.visitors.some(v => v.side === 'flag');
  const prey = state.visitors.find(v => (v.side === 'wander' || v.side === 'evil') && stillHere(v) && v.aggro <= 0 && !v.pal && !v.extra);
  // 前四章香火告急時，讓下一批新客留點喘息空間。屋裡原來的危險照常處理。
  const fragile = state.story.ch >= 1 && state.story.ch <= 4 && state.incense <= 25;
  const pool = Object.entries(WEIGHTS[mode]).filter(([type]) => {
    if (fragile && !['friend', 'deity', 'wander', 'delivery', 'kid', 'neighbor', 'ancestor'].includes(type)) return false;
    if (packed && (type === 'flagOwner' || LINGER.has(type))) return false;
    if (type === 'flagOwner') return !hasFlag && state.story.ch > 1;
    if (IDENT[type]?.side === 'foe') return hooks.foeOk(type);
    if (type === 'water' && hooks.storyOn()) return false;   // 他會附身，主線會演不下去
    if (type === 'streamer' && state.haunt < 40) return false;
    if (type === 'reaper' && (!prey || all > 2)) return false;   // 屋裡有還沒被收走的鬼、又還有空位才來
    if (type === 'hexer' && state.lore.charm) return false;
    const cap = big && (type === 'wander' || type === 'hungry') ? 2 : 1;   // 中元：好兄弟一批一批來
    return state.visitors.filter(v => v.type === type && !v.pal && !v.extra).length < cap;
  });
  if (!pool.length) return;
  // 節日、春聯、符包、托夢都會改變誰比較常來
  const wt = pool.map(([ty, w]) => [ty, w * hooks.weight(ty)]).filter(([, w]) => w > 0);
  if (!wt.length) return;
  let r = Math.random() * wt.reduce((s, [, w]) => s + w, 0);
  let type = wt[0][0];
  for (const [ty, w] of wt) { r -= w; if (r <= 0) { type = ty; break; } }
  if (type === 'flagOwner') { spawnVisitor('flag', { target: 'owner' }); return; }
  if (type === 'reaper') { spawnReapers(prey); return; }
  const v = spawnVisitor(type, !fragile && type === 'wander' && state.owner.home && Math.random() < 0.35 ? { target: 'owner' } : {});
  if (fragile) return;
  bringPals(v);
  // 客人身後，有時跟著東西。討債的只找壞人，惡靈和孤魂誰都跟
  if (v.cls !== 'human' || v.def.seesYou || v.type === 'kid' || v.side === 'foe' || packed || n > 1 || all >= MAIN_MAX - 1) return;
  if (Math.random() < (v.side === 'bad' ? 0.45 : 0.25)) spawnTail(v);
}

const TAILS = { flag: 4, evil: 3, wander: 3 };
function spawnTail(tg) {
  const list = Object.entries(TAILS).filter(([ty]) => (ty !== 'flag' || tg.side === 'bad') && !state.visitors.some(x => x.type === ty && !x.pal && !x.extra));
  let r = Math.random() * list.reduce((s, [, w]) => s + w, 0);
  for (const [ty, w] of list) if ((r -= w) <= 0) return spawnVisitor(ty, { target: tg });
  return null;
}

// 純作客、辦事、路過的人：另外算時間，不影響上面那些事件多久來一次。白天和晚上是親友鄰居，深夜是路過的好兄弟
const GUESTS = {
  away: { neighbor: 2, delivery: 2, repair: 1.2, friend: 1, passer: 1 },
  awake: { friend: 3.2, neighbor: 2, kid: 1.4, delivery: 1, repair: 1, insurance: 0.7, medium: 0.5, passer: 0.6 },
  asleep: { passer: 1 },   // 行禮有功德的（土地公、祖先）不在這裡，才不會升太快
};
let guestT = 45;
function guestTick() {
  if ((guestT -= 1) > 0) return;
  guestT = 5;
  if (state.spawnCount < 2 || state.tao.active || state.tao.pending || state.story.scene || state.lockIn || state.storm || state.movingOut || (hooks.storyNight() && state.story.ch > 2)) return;
  if (census().total > HOUSE_MAX - 2) return;
  const m = state.minutes, day = m >= 480 && m < 1290, awake = state.owner.home && state.owner.status !== 'asleep';
  const list = Object.entries(GUESTS[!day ? 'asleep' : awake ? 'awake' : 'away'])
    .map(([ty, w]) => [ty, w * hooks.weight(ty === 'passer' ? 'wander' : ty)]).filter(([ty]) => !state.visitors.some(v => v.extra && (ty === 'passer' ? v.passer : v.type === ty)));
  if (!list.length) return;
  guestT = rand(26, 44) * (hooks.weight('friend') > 1 || state.lore.maxV > 3 ? 0.65 : 1);   // 中秋、除夕、中元、親戚要來：更熱鬧
  let r = Math.random() * list.reduce((s, [, w]) => s + w, 0), type = list[0][0];
  for (const [ty, w] of list) { r -= w; if (r <= 0) { type = ty; break; } }
  if (type === 'passer') passBy(); else bringPals(spawnVisitor(type, { extra: true }));
}
// 路過的好兄弟：穿牆進來歇歇腳，看一看就走，沒有心願要你幫忙
function passBy() {
  const v = spawnVisitor('wander', { extra: true });
  v.passer = true; v.wish = null; v.idleBarks = ['借過…', '這戶人家的燈好亮', '歇一下就走', '你也是出來走走的？'];
  const spots = [...TOUR, { x: 9, z: -6.2 }, { x: 9, z: 9.4 }, { x: -6.6, z: 3.3 }].sort(() => Math.random() - 0.5);
  resetTasks(v, go(spots[0]), wait(rand(6, 10)), go(spots[1]), wait(rand(6, 10)), go(spots[2]), wait(rand(4, 8)), leave());
  v.onTalk = x => speak(x, ['我們只是路過，進來歇歇腳。', '不會打擾你們家的。'], () => { if (!x.revealed) reveal(x, '是路過的好兄弟', 'neutral', '歇夠了自己會走，不用理他們'); });
  v.onBow = x => { markKnown(x, 'spirit'); x.bowT = 1.4; say(x, '打擾了，馬上就走。'); };
  v.onHit = shooed;
  bringPals(v);
}
// 主線要開演了：作客的人先回家
export function guestsGo() {
  lineup.length = 0;
  for (const v of [...state.visitors]) if ((v.extra || v.type === 'water') && stillHere(v) && !v.fleeing) { if (v.cls === 'spirit') sendOff(v); else resetTasks(v, leave({ speed: 2.8 })); }
}

function spawnReapers(prey) {
  const lead = spawnVisitor('reaper', { target: prey });
  spawnVisitor('reaper', { mate: lead });
  return lead;
}

// 其他檔案（強敵、主線、颱風、隨機故事）用同一套走路、說話、任務的功能
export {
  go, wait, act, follow, leave, q, resetTasks, FOREVER, reveal, judged, speak, removeVisitor, startWish, dropParcel, SCRIPTS, WEIGHTS, addQuest, finishQuest, dropQuest,
  ownerPos, spiritEnter, wetPrint, spookOwner, calm, sendOff,
};

export function onDawn() {
  for (const m of parcels) { scene.remove(m); disposeTree(m); }
  parcels.length = 0;
  owner.bathT = rand(40, 70);
  if (dirts.length < 3) spawnDirt(3 - dirts.length);   // 過了一天，家裡又髒了
}

// 測試用：在瀏覽器主控台呼叫 __spawn('evil')
window.__clear = () => { for (const v of [...state.visitors]) removeVisitor(v); };
window.__spawn = (type, opts) => {
  if (type === 'flagOwner') return spawnVisitor('flag', { target: 'owner' });
  if (type === 'reaper') return spawnReapers(state.visitors.find(v => v.side === 'wander' || v.side === 'evil'));
  return spawnVisitor(type, opts);
};
