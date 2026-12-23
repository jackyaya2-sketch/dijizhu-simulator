// 訪客、主人與家貓：行為腳本、線索表現、試探結果、心願任務、黑令旗、出場導演。
import {
  THREE, state, player, SFX, clamp, rand, pick, dist2, lerpAngle, blobShadow, disposeTree,
  addHaunt, addIncense, addMerit, gainMana, hauntIfSeen, ownerSees, ownerSchedule, punchDamage, hooks, power,
} from './core.js';
import {
  scene, camera, POI, STREET, interactables, doorWalkers, doorShut, roomAt, insideHouse, losClear, canStand, standSpot,
  flickerRoom, spawnLostItem, removeProp, spawnDirt, dirts, view, setBedtime, setTV, sparks,
} from './world.js';
import { findPath } from './nav.js';
import { IDENT, WISHES, buildFigure, animateFigure, randomLook, makeLabel, setLabel, setFigureOpacity, restyle, buildCat } from './people.js';
import { parcel, suitcase as suitcaseKit, buildFlag, footprint, jossSticks, JOSS_AT } from './figures.js';
import { live } from './shade.js';
import { evilForm, bathFoam, catRunner, clawMarks } from './acts.js';
import { Puffs } from './fx.js';
import { toast, banner, flash, dialog, Bubble, renderQuests } from './ui.js';
import { T, onLang } from './i18n.js';

const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

// ====================================================================
// 共用移動。靈體：直線穿過牆壁、門和家具。
// 人（訪客、主人、道士）：照尋路結果走，門開了才過得去，絕對不能穿牆。
// ====================================================================
export function setDest(a, x, z) {
  const p = a.mesh.position;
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
// 靈體跟著人時站的位置：離對方 dist 遠、中間沒隔牆、不卡在家具裡，而且離自己最近
function besideSpot(tg, dist, pos) {
  const a0 = Math.atan2(pos.x - tg.x, pos.z - tg.z);
  for (let i = 0; i < 12; i++) {
    const a = a0 + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI / 6;
    const x = tg.x + Math.sin(a) * dist, z = tg.z + Math.cos(a) * dist;
    if (canStand(x, z) && losClear(tg.x, tg.z, x, z)) return { x, z };
  }
  return tg;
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
const ownerFig = buildFigure({ shirt: 0x5179b0, shirtName: '藍衣', pants: 0xa08a68, skin: 0xf4cfa8, hair: 0x26221f, hairStyle: 'short', top: 'open', legs: 'long', shoes: 'slipper', eyes: 'dot', scale: 1.04 });
export const owner = {
  mesh: new THREE.Group(), fig: ownerFig, path: null, pi: 0, moving: false,
  visible: true, lying: false, goal: null, arrived: true, awakeSpot: null, wanderT: 30, bathT: rand(40, 70),
  bubble: new Bubble(), seeT: 0, stepT: 0, barkT: 12,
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
  bath: POI.tubSide, away: STREET, moveout: STREET, led: { x: 9, z: -19.4 }, door: { x: 9, z: -7.5 },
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
const drawOwnerLabel = () => setLabel(owner.label, state.movingOut ? '主人・搬家中' : owner.lying || owner.led ? '主人 💤' : '主人', '#fde047');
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
  owner.visible = false; owner.mesh.visible = false;
  owner.lying = false; ownerFig.group.rotation.x = 0;
  owner.goal = null; owner.arrived = true; owner.awakeSpot = null; owner.wanderT = 30;
  restyle(ownerFig, look);
}

// 主人一睡著就全屋關燈、關電視，只剩神明桌的紅光；睡醒再全部打開
let nightNoiseT = 9;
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
    if (state.isNight && state.owner.home && owner.bathT > 0 && (owner.bathT -= dt) <= 0 && !ownerBath()) owner.bathT = 5;
    if (owner.wanderT <= 0) { owner.wanderT = rand(35, 60); owner.awakeSpot = pick(['sofa', 'dining', 'shrine', 'sofa', 'desk']); }
  } else {
    owner.awakeSpot = null;
  }
  const goal = owner.led ? 'led' : state.movingOut ? 'moveout' : sch.status === 'away' ? 'away' : sch.status === 'asleep' ? 'bed' : (owner.awakeSpot || sch.spot);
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
  if (!owner.arrived && stepAgent(owner, dt, goal === 'led' ? 0.85 : goal === 'moveout' ? 1.15 : owner.run ? 3.4 : 1.75)) {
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
  state.owner.status = !owner.visible ? 'away' : owner.lying || owner.led ? 'asleep' : 'awake';   // 被魔神仔牽著走的時候，其實還在睡
  state.owner.home = owner.visible && insideHouse(owner.mesh.position.x, owner.mesh.position.z);
  bedtime(dt);
  drawOwnerLabel();

  // 主人看到東西浮在空中（每拿起一次只算一次）
  if (state.heldName && ownerSees() && owner.heldSeen !== state.heldId && canSee(owner.mesh.position, player, 6)) {
    owner.heldT = (owner.heldT || 0) + dt;
    if (owner.heldT >= 0.7) {
      owner.heldSeen = state.heldId;
      say(owner, state.heldCry || T`怎麼會有${state.heldName}在天上飛！`);
      toast(T`😨 主人看到${state.heldName}自己在動（鬧鬼+${addHaunt(8)}）`);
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
        say(owner, '那、那是什麼！');
        if (!hooks.startle()) toast(T`😱 主人親眼看到你了（鬧鬼+${addHaunt(20)}）`);
      }
    }
  } else {
    owner.seeT = 0;
  }
  if (owner.visible && owner.moving) footstep(owner, dt, 1);
  if (owner.visible && !owner.lying) {
    owner.barkT -= dt;
    if (owner.barkT <= 0) {
      owner.barkT = rand(14, 24);
      if (!tub.on && !owner.bubble.busy && state.owner.home) say(owner, ['晚餐吃什麼好', '來泡個茶', '今天好累', '記得拜拜']);
    }
  }
  const seated = seatOwner(dt), bathing = seated && sitAt === OWNER_SEAT.bath, pray = owner.arrived && !owner.lying && (owner.goal === 'altar' || owner.goal === 'shrine');
  bathTime(dt, t, bathing);
  animateFigure(ownerFig, t, owner.moving, bathing ? 'bath' : seated ? 'chair' : pray ? (owner.run ? 'cower' : 'pray') : owner.led ? 'zombie' : owner.run && owner.moving ? 'panic' : 'idle', 1.3);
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
    setDest(v, k.to.x, k.to.z);
  } else if (k.t === 'wait') {
    if (k.left === undefined) k.left = k.dur;
    k.out = null;
    if (k.face) faceTo(v, k.face);
  } else if (k.t === 'follow') {
    if (k.left === undefined) k.left = k.dur ?? FOREVER;
    k.re = 0;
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
      if (d > k.dist + 0.4 || (ghost && !(canStand(pos.x, pos.z) && losClear(pos.x, pos.z, tg.x, tg.z)))) {
        if (k.re <= 0) { k.re = 0.45; const p = ghost ? besideSpot(tg, k.dist, pos) : tg; setDest(v, p.x, p.z); }
        stepAgent(v, dt, (k.speed || v.def.speed) * (d > 4.5 ? 1.7 : 1.1));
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
    if (v.cls === 'spirit') setFigureOpacity(v.fig, 0.62, v.side === 'deity' ? 0xffc765 : 0x9fd2ff);   // 識破後，才看得出他是半透明的
    if (v.side === 'evil' || v.side === 'fake' || v.def.form) showTrueForm(v);
  }
  if (text) banner(text, tone, sub, first && v.form ? 1100 : 0);   // 現形時先讓你看清楚那張臉，字晚一點才出來
}
// 惡靈、冒牌神明被識破：電燈亂閃、畫面邊緣一片血紅，露出真面目
function showTrueForm(v) {
  v.form = (v.def.form || evilForm)(v.fig); v.formK = 0; v.bubH += 0.42;
  v.fig.mat.uniforms.uGlow.value.set(v.def.glow ?? 0xff2412); v.fig.mat.uniforms.uSolid.value = 0.93;
  const m = new Puffs(20, 0x0b0410); scene.add(m.mesh);
  v.form.smoke = { puffs: m, list: Array.from({ length: 20 }, (_, i) => ({ k: i / 20, a: i * 2.4, x: 0, z: 0, live: false })) };
  const p = v.mesh.position;
  flickerRoom(null, state.bedtime ? 0.3 : 1.1); SFX.dread(); state.shakeTime = Math.max(state.shakeTime, 0.45);
  sparks.burst(p.x, 1.1, p.z, { n: 34, r: 1.5, up: 0.7, color: 0xff2a14, size: 0.16, dur: 0.9 });
  const el = document.getElementById('dread'); el.className = ''; void el.offsetWidth; el.className = 'on';
}
function haunting(v, dt, t) {
  const f = v.form, p = v.mesh.position;
  v.formK = Math.min(1, v.formK + dt / 0.75); v.slashT = Math.max(0, (v.slashT || 0) - dt * 2.6);
  f.pose(t + v.phase, dt, v.formK, Math.sin(v.slashT * Math.PI));
  for (const s of f.smoke.list) {   // 身上一直冒黑煙，走過的地方留下一道
    s.k += dt * 0.55;
    if (s.k >= 1 || !s.live) { if (s.k >= 1) s.k -= 1; s.live = true; s.x = p.x + Math.sin(s.a) * 0.24; s.z = p.z + Math.cos(s.a) * 0.24; s.a += 1.7; }
    f.smoke.puffs.set(f.smoke.list.indexOf(s), s.x + Math.sin(t + s.a) * 0.1, 0.1 + s.k * 1.7, s.z, 0.35 + s.k * 0.65, Math.sin(s.k * Math.PI) * 0.62 * v.formK, s.a + t * 0.4);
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
  if (!v.fig.carry) return;
  v.fig.carry.visible = false;
  const gift = v.fig.look.carry === 'gift';
  const m = new THREE.Mesh(parcel(gift).geometry(), live);
  m.rotation.y = rand(-0.5, 0.5);
  m.position.set(POI.entryDrop.x + rand(-0.3, 0.3), gift ? 0.11 : 0.14, POI.entryDrop.z + rand(-0.2, 0.2));
  scene.add(m);
  parcels.push(m);
}
// 沒被打擾、自己辦完事離開
function peacefulDone(v) {
  if (v.fleeing) return;
  const untouched = !v.revealed && !v.scared;
  reveal(v);
  if (untouched) {
    addMerit(1); judged(v, true);
    toast(T`${v.def.icon} 只是${v.def.name}，沒打擾他是對的（功德+1）`);
  }
}
const ownerGone = () => !ownerSees();
function socialVisit(v) {
  const b = v.def.barks;
  q(v, go(POI.entryIn), act(x => { SFX.bell(); say(x, b.enter); }), wait(2.4), act(x => {
    if (ownerSees()) {
      q(x, follow(ownerPos, { dur: 18, dist: 1.6, pose: 'talk', barks: b.chat, until: ownerGone }), act(y => {
        if (y.fleeing || ownerGone()) return;   // 主人聊到一半出門或睡了，不算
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
function flagHumanTick(v, dt) {
  const tg = v.target;
  if (tg.gone || tg.fleeing || v.aggro > 0) return;
  const a = v.mesh.position, b = tg.mesh.position;
  if (!insideHouse(a.x, a.z) || dist2(a.x, a.z, b.x, b.z) > 4) return;
  v.chillT -= dt;
  if (v.chillT <= 0) { v.chillT = rand(8, 12); say(tg, ['背後涼涼的…', '誰在後面？']); }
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
// 主人醒著在家才會被怪事嚇到；顯示的是這一任屋主實際加了多少
function spookOwner(n, text) {
  if (ownerSees() && hooks.startle()) return 0;   // 主線：主人被嚇得往神明桌跑，這時不算鬧鬼
  const h = hauntIfSeen(n);
  if (h) toast(T`${text}（鬧鬼+${h}）`);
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
// 把靈體趕出屋子，不給任何獎勵（道士、鬼差、淨宅煙霧用）。回傳有沒有真的趕走
export function banish(v, line) {
  if (!stillHere(v)) return false;
  sendOff(v);
  if (line) say(v, line);
  return true;
}
// 轉身離開：之後不能再互動，話說到一半、心願做到一半都算了
function sendOff(v) {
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
    q(x, follow(ownerPos, { dur: 9, dist: 1.6, pose: 'talk', barks: b.chat, until: ownerGone }), act(y => {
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
      });
    }), follow(ownerPos, { dur: 13, dist: 1.6, pose: 'talk', barks: b.chat, until: ownerGone }), act(y => {
      if (y.fleeing) return;
      if (ownerGone()) say(y, b.alone);   // 主人出門或睡了，沒談成
      else lose(y, false);
    }), leave({ bark: b.leave }));
  }));
}
// 水鬼：只在浴室裡徘徊，等主人進來洗澡。待久了，主人總會進來
const BATH_PTS = POI.bathPts;
function waterLoop(v) {
  q(v, go(pick(BATH_PTS)), wait(rand(3, 5)), act(x => {
    x.loops = (x.loops || 0) + 1;
    const p = owner.mesh.position;
    if (ownerSees() && roomAt(p.x, p.z)?.id === 'bath') {
      reveal(x, '浴室裡有水鬼！', 'bad', T`主人洗澡時被纏上　鬧鬼 +${addHaunt(15)}　香火 -3`);
      addIncense(-3); judged(x, false);
      say(owner, '水、水裡有手！');
      banish(x);
      return;
    }
    if (x.loops >= 11) { banish(x); return; }   // 等不到人，自己退回去
    if (x.loops >= 5) ownerBath();
    waterLoop(x);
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
  water(v) {
    v.idleBarks = v.def.barks.idle;
    v.mesh.position.set(POI.bathOut.x, 0, POI.bathOut.z);   // 直接從浴室的水裡冒出來
    q(v, act(waterLoop));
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
  kid(v) {
    const b = v.def.barks;
    q(v, go(POI.entryIn), wait(1.5, { bark: b.enter }), follow(() => player, { dur: 18, dist: 1.8, barks: b.chat }),
      act(peacefulDone), leave({ bark: b.leave }));
  },
  ancestor(v) {
    v.idleBarks = v.def.barks.idle;
    spiritEnter(v);
    // 坐在神桌前的蒲團上，背對神桌、看著家裡
    q(v, go(POI.shrineSeat), wait(22, { pose: 'sit', face: POI.sofaSeat }),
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
  wander(v) {
    v.wish = pick(Object.keys(WISHES));
    v.idleBarks = WISHES[v.wish].hints;
    spiritEnter(v);
    q(v, act(wanderLoop));
  },
  evil(v) {
    v.idleBarks = v.def.barks.idle;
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

export function spawnVisitor(type, opts = {}) {
  const def = IDENT[type];
  const fig = buildFigure(randomLook(def.look ? def.look(opts) : {}));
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
  SCRIPTS[type](v, opts);
  return v;
}

function removeVisitor(v, left = false) {
  if (v.gone) return;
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
export function witness(pos, cry, ownerHaunt = 0) {
  for (const v of [...state.visitors]) {
    if (canSee(v.mesh.position, pos)) seeWeird(v, cry);
  }
  if (ownerHaunt && ownerSees() && canSee(owner.mesh.position, pos)) {
    say(owner, cry);
    toast(T`😨 主人看到了（鬧鬼+${addHaunt(ownerHaunt)}）`);
  }
}
function flee(v, o = {}) {
  if (v.fleeing || v.gone) return;
  v.fleeing = true; v.shiverT = 0;
  v.loot = false;   // 嚇得把贓物丟下
  resetTasks(v, leave({ speed: 4.6 }));
  if (!o.byGhost) say(v, o.cry || ['有鬼啊！', '救命！', '媽呀！']);
  SFX.scare();
  if (o.byGhost) {
    reveal(v);
    toast(T`😱 ${v.def.name}被冤魂嚇跑了，你沒有出手`);
    return;
  }
  if (v.side === 'bad') {
    reveal(v, T`果然是${v.def.name}！`, 'good', '趕出去了　功德 +6');
    addMerit(6); judged(v, true);
  } else {
    const hd = addHaunt(v.type === 'neighbor' ? 22 : 10);   // 他會到處去講，主人在不在家都算
    reveal(v, T`糟了…他是${v.side === 'good' ? '好人' : '路人'}！`, 'bad', T`${v.def.name}被嚇跑　香火 -8　功德 -5　鬧鬼 +${hd}`);
    addIncense(-8); addMerit(-5); judged(v, false);
  }
}
// 動工沒先拜：這次的燈或電視，主人會當成地基主在提醒他，不算鬧鬼
const reminded = () => ownerSees() && hooks.remind();
export function onLight(roomId, on) {
  const what = on ? '燈怎麼自己亮了！' : '燈怎麼自己關了！';
  if (on && power('burn')) blast(v => roomAt(v.mesh.position.x, v.mesh.position.z)?.id === roomId, 45 * power('burn'), 1);
  spookRoom(roomId, what);
  if (reminded()) return;
  spookOwner(4, on ? '💡 主人發現燈自己亮了' : '💡 主人發現燈自己關了');
}
// 屋裡的東西自己動起來：嚇同一間房的活人。
// 客廳、餐廳廚房、玄關之間沒有牆：給了位置 pos 時，這三區裡 9 公尺內、中間沒隔牆的人也算
const OPEN = new Set(['living', 'kitchen', 'entry']);
function spookRoom(roomId, cry, pos = null) {
  for (const v of [...state.visitors]) {
    const p = v.mesh.position, id = roomAt(p.x, p.z)?.id;
    const across = pos && OPEN.has(roomId) && OPEN.has(id) && dist2(p.x, p.z, pos.x, pos.z) < 9 && losClear(p.x, p.z, pos.x, pos.z);
    if (id === roomId || across) seeWeird(v, cry);
  }
}
export function onTV() {
  hooks.loud(POI.tv);
  spookRoom('living', '電視怎麼自己開了！', POI.tv);
  if (reminded()) return;
  spookOwner(6, '📺 主人發現電視自己開了');
}
const wishGhost = (wish, at, range) => state.visitors.find(v =>
  v.questOn && v.wish === wish && !v.gone && (!at || dist2(v.mesh.position.x, v.mesh.position.z, at.x, at.z) < range));

// 麻將桌：有想打牌的孤魂在桌邊就陪他打，否則只是洗牌聲
export function onMahjong() {
  const near = wishGhost('mahjong', POI.mahjong, 2.6);
  hooks.loud(POI.mahjong);
  spookRoom('living', '麻將怎麼自己在洗！', POI.mahjong);
  if (near) { completeWish(near); return; }
  if (wishGhost('mahjong')) toast('🀄 他還沒走到桌邊，等他坐好');
  spookOwner(5, '🀄 主人聽到麻將自己在洗牌');
}
// 書桌：唸書給孤魂聽，或自己靜心看書
export function onRead() {
  const near = wishGhost('read', POI.desk, 3.6);
  if (!near && wishGhost('read')) { toast('📖 他還沒走到書桌旁'); return; }
  if (!near && state.readLeft <= 0) { toast('📖 今天看夠了，明天再讀'); return; }
  witness(POI.desk, '書怎麼自己在翻！', 4);
  if (near) { completeWish(near); return; }
  state.readLeft--;
  addMerit(1); gainMana(5);
  SFX.good();
  toast(T`📖 靜心讀了一章（功德+1　神力+5，今日剩 ${state.readLeft} 次）`);
}
// 打掃：添一點香火，也可能是在幫愛乾淨的孤魂
export function onClean(pos) {
  witness(pos, '吸塵器怎麼自己在動！', 3);
  addIncense(2);
  toast('🧹 掃乾淨了（香火+2）');
  for (const v of state.visitors.filter(x => x.questOn && x.wish === 'clean' && !x.gone)) {
    v.cleanLeft--;
    if (v.cleanLeft <= 0) completeWish(v);
    else addQuest(v, WISHES.clean.task(v.cleanLeft));
  }
}
// 馬桶自己沖水、鋼琴自己響、搖椅自己搖：嚇得到人，聲音也會把巡視的道士引過來
export function onFlush(pos) {
  spookRoom('bath', '馬桶怎麼自己沖水！');
  hooks.loud(pos);
  hooks.noise(pos);
  spookOwner(4, '🚽 主人聽到馬桶自己沖水');
}
export function onPiano(pos) {
  spookRoom('living', '鋼琴怎麼自己響了！', pos);
  hooks.loud(pos);
  hooks.noise(pos);
  if (reminded()) return;
  spookOwner(6, '🎹 主人聽到鋼琴自己響');
}
export function onRock(pos) { witness(pos, '搖椅怎麼自己在搖！', 4); }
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
  say(owner, '今天家裡感覺特別安心');
  toast('☕ 你靜靜陪主人坐了一會兒（香火+3　功德+1）');
}
export function onPC() {
  spookRoom('study', '電腦怎麼自己開了！');
  spookOwner(6, '🖥️ 主人發現電腦自己開了');
}
export function propLanded(pos, infused, prop = null) {
  if (prop && prop.tag === 'charm' && !insideHouse(pos.x, pos.z)) { hooks.charmOut(prop); return; }
  for (const v of [...state.visitors]) {
    const p = v.mesh.position, d = dist2(p.x, p.z, pos.x, pos.z);
    if (v.cls === 'human' && d < 4 && losClear(p.x, p.z, pos.x, pos.z)) seeWeird(v, '東西怎麼自己飛過來！');
    else if (v.cls === 'spirit' && d < 1.5) damageSpirit(v, (infused ? 75 : 15) + power('throw') * 25, prop);
  }
  hooks.noise(pos); hooks.loud(pos);
  spookOwner(6, '💥 主人聽到東西摔落');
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
    state.hitsTaken = 30;
  }
  if (state.lockIn) return;
  state.mana = Math.max(0, state.mana - dmg);
  state.hitsTaken += dmg;
  state.shakeTime = 0.28;
  SFX.hit();
  flash('rgba(220,38,38,0.42)');
  if (state.hitsTaken >= 30 && state.doll && power('doll')) {   // 替身紙人擋一次
    state.doll = false; state.hitsTaken = 0;
    toast('🧍 替身紙人替你倒下了（今天用完了）'); SFX.ward();
    for (const v of state.visitors) if (v.aggro > 0) v.stun = 1.5;
    hooks.hud();
    return;
  }
  if (state.hitsTaken >= 30) {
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
  }
  hooks.hud();
}
function calm(v) {
  v.aggro = 0;
  if (v.task) startTask(v, v.task);
}

// 驅逐：用拳頭或丟東西把靈體打出家門。走得掉，但功德很低
const EXPEL_MERIT = 1;
function expel(v) {
  sendOff(v);
  say(v, v.side === 'deity' ? '哼，老夫走就是了。' : v.side === 'flag' ? '這筆債，我記下了。' : '我走、我走…');
  addMerit(EXPEL_MERIT);   // 沒看懂他就動手，不算看對
  SFX.phase();
  toast(T`💨 把${v.def.name}趕出去了（功德+${EXPEL_MERIT}，用打的功德很低）`);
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
export function damageSpirit(v, dmg, src = null) {
  if (v.cls !== 'spirit' || !stillHere(v)) return;
  if (DARK(v)) {
    if (power('stun') && src === null) v.stun = Math.max(v.stun || 0, 0.5);
    if (power('drain')) gainMana(4);
  }
  if (v.onHit) { v.hitT = 1; v.touched = true; v.onHit(v, dmg, src); return; }   // 強敵和主線人物各有自己的反應
  const first = !v.touched;
  if (v.side !== 'reaper') v.hitT = 1;   // 往後彈、整個人閃一下
  v.touched = true;
  if (v.side === 'reaper') {
    if (v.atkCd > 0) return;
    v.atkCd = 2;
    reveal(v, first ? '你竟敢攔鬼差！' : null, 'bad', '妨礙公務　功德 -10');
    if (v.mate) reveal(v.mate);
    say(v, '放肆！');
    addMerit(-10); judged(v, false);
    hitPlayer(20);
    return;
  }
  if (v.side === 'ancestor') {
    reveal(v, '你打了這家的祖先！', 'bad', '香火 -10　功德 -8');
    addIncense(-10); addMerit(-8); judged(v, false);
    SFX.hit();
    banish(v, '不肖的家神…');
    return;
  }
  if (v.side === 'imp') {
    if (first) { reveal(v, '是小鬼在搗蛋！', 'good', '把他打跑'); judged(v, true); }
    v.hp -= dmg;
    SFX.hit(); flash('rgba(251,191,36,0.28)');
    if (v.hp <= 0) {
      addMerit(4); addIncense(2);
      SFX.good();
      toast('👶 把小鬼趕跑了（功德+4　香火+2）');
      removeVisitor(v);
    } else {
      say(v, '好痛！');
      resetTasks(v); impLoop(v);
    }
    return;
  }
  if (v.side === 'water') {
    if (first) { reveal(v, '是水鬼！', 'good', '趁他纏上主人前打跑'); judged(v, true); }
    v.hp -= dmg;
    SFX.hit(); flash('rgba(56,189,248,0.3)');
    if (v.hp <= 0) {
      addMerit(6); addIncense(2);
      SFX.good();
      toast('💧 把水鬼打回水裡了（功德+6　香火+2）');
      removeVisitor(v);
    } else say(v, '咕嚕…');
    return;
  }
  if (v.side === 'peer') {
    reveal(v, '你打了隔壁的地基主！', 'bad', '土地公來訓話　功德 -8');
    addMerit(-8); judged(v, false);
    SFX.hit();
    banish(v, '你這人怎麼這樣！');
    dialog.open('土地公', ['自己人也打？', '厝邊要互相照應。', '下次看清楚再出手。']);
    return;
  }
  if (v.side === 'fake') {
    reveal(v, '識破！是冒牌神明', 'good', '假借神名騙香火的邪祟　功德 +7');
    addMerit(7); judged(v, true);
    SFX.hit(); flash('rgba(251,191,36,0.28)');
    banish(v, '可惡…被看穿了！');
    return;
  }
  if (v.side === 'deity') {
    if (!v.revealed) reveal(v, '啊…他是神明！', 'bad', '動手趕神明，得不到什麼功德');
    say(v, '沒大沒小！');
    v.hp -= dmg;
    flash('rgba(253,224,71,0.5)'); SFX.hit();
    if (v.hp <= 0) expel(v);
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
    v.aggro = 10; v.hp -= dmg;
    SFX.hit();
    if (v.hp <= 0) expel(v);
    return;
  }
  if (v.side === 'wander' || v.side === 'hungry') {
    reveal(v, first ? (v.side === 'hungry' ? '原來是餓鬼…' : '原來是孤魂野鬼…') : null, 'bad', v.side === 'hungry' ? '他只是餓，分他一口功德更高' : '他沒有惡意，打走他功德很低');
    v.cowerT = 2.5; v.hp -= dmg;
    say(v, '別、別打我…');
    SFX.hit();
    if (v.hp <= 0) expel(v);
    return;
  }
  // 惡靈：還沒識破就先動手＝先手，傷害加倍
  let d = dmg;
  if (!v.revealed) {
    d *= 2;
    reveal(v, '識破！是惡靈！', 'good', '先手一擊，傷害加倍　功德 +2');
    addMerit(2); judged(v, true);
  }
  v.hp -= d; v.aggro = 999;
  SFX.hit(); flash('rgba(251,191,36,0.28)');
  refreshLabel(v);
  if (v.hp <= 0) {
    addMerit(9); addIncense(5); gainMana(10);
    SFX.good();
    toast('💥 擊退惡靈（功德+9　香火+5）');
    sparks.burst(v.mesh.position.x, 1.1, v.mesh.position.z, { n: 60, r: 2.1, up: 0.9, color: 0xa050ff, size: 0.2, dur: 1.1 }); SFX.shriek();
    removeVisitor(v);
  }
}
function ambush(v, sub) {
  if (!v.revealed) { reveal(v, '是惡靈！', 'bad', sub); judged(v, false); }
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
  if (find('water')) return '浴室裡有東西，別讓主人進去。';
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

export function talkTo(v) {
  if (!stillHere(v)) return;
  if (v.lineQ) return;   // 等他把話說完，不然說到一半的結果會不見
  if (v.onTalk && v.aggro <= 0) { v.touched = true; faceTo(v, player); v.onTalk(v); return; }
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
  if (v.side === 'water') {
    markKnown(v, 'spirit');
    say(v, '下來…陪我…');
    state.mana = Math.max(0, state.mana - 8); hooks.hud();
    toast('💧 腳被冰冷的手拉了一下（神力-8）');
    return;
  }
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
    speak(v, W.ask, () => {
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
    if (toOwner) addQuest(v, '🌙 等主人睡著，到床邊托夢化解');
  });
}

export function bowTo(v) {
  if (!stillHere(v)) return;
  state.bowAnimT = 1;
  if (v.cls === 'human') {
    if (v.type === 'kid') {
      if (v.revealed) { say(v, '嘻嘻'); return; }
      reveal(v, '是親戚的小孩', 'good', '小孩子看得見你　香火 +3　功德 +1');
      addIncense(3); addMerit(1); judged(v, true);
      say(v, '嘻嘻，地基主好！');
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
  if (v.onBow) { faceTo(v, player); v.onBow(v); return; }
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
    reveal(v, '上當了！他是冒牌神明', 'bad', '香火被吸走　香火 -10');
    addIncense(-10); judged(v, false);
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
    after = () => { if (!stillHere(evil)) return; reveal(evil); evil.aggro = 0; resetTasks(evil, wait(FOREVER, { pose: 'cower' })); evil.ascend = 1.6; SFX.ascend(); };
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
function startWish(v) {
  const W = WISHES[v.wish], pos = v.mesh.position;
  v.questOn = true;
  if (v.wish === 'lost') {
    const lost = spawnLostItem(pos.x, pos.z);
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
    addQuest(v, W.task());
    resetTasks(v, go(POI.sofaSide), wait(FOREVER, { face: POI.tv }));
  } else if (v.wish === 'read') {
    addQuest(v, W.task());
    resetTasks(v, go(POI.deskSide), wait(FOREVER, { face: POI.desk }));
  } else if (v.wish === 'clean') {
    v.cleanLeft = 3;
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
  resetTasks(v, wait(FOREVER, { pose: 'bow' }));
  speak(v, WISHES[v.wish].done, () => {
    addMerit(11); addIncense(3);
    state.daily.wishes++; v.judged = true;   // 灶神記成一件心願，不再另外算「看對了」
    toast('🙏 心願已了，他安心離開了（功德+11　香火+3）', DONE_MS);
    SFX.ascend(); flash('rgba(253,224,71,0.3)');
    dropQuest(v);
    v.ascend = 1.6;
  });
}
// 手上拿著東西對孤魂按互動
export function wantsItem(v, prop) { return !!(v.questOn && v.needTag && prop && prop.tag === v.needTag); }
export function giveItem(v, prop) {
  if (!wantsItem(v, prop)) return false;
  if (prop === v.lostProp) v.lostProp = null;
  completeWish(v);
  return true;
}

function settleDebt(v) {
  addMerit(15); addIncense(5); judged(v, true);
  finishQuest(v);
  toast('🏴 舊債已了，冤魂收起令旗離開（功德+15　香火+5）', DONE_MS);
  SFX.ascend(); flash('rgba(129,140,248,0.4)');
  dropQuest(v);
  resetTasks(v, wait(FOREVER, { pose: 'bow' }));
  v.aggro = 0;
  v.ascend = 1.6;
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
  if (prey) { catAttack(prey, true); toast('🐾 你指了指沙發：橘子，上！'); return; }
  if (state.catLeft <= 0) { toast('橘子被摸夠了，在打盹'); return; }
  state.catLeft--;
  gainMana(4);
  SFX.good();
  say(cat, '呼嚕…');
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
  if (dP > 1.3) {
    const s = Math.min(dP, sp * dt);
    pos.x += ((player.x - pos.x) / dP) * s;   // 追擊時直接穿牆
    pos.z += ((player.z - pos.z) / dP) * s;
    v.moving = true;
  }
  v.mesh.rotation.y = lerpAngle(v.mesh.rotation.y, Math.atan2(player.x - pos.x, player.z - pos.z), Math.min(1, dt * 10));
  if (dP < 1.9 && v.atkCd <= 0) {
    if (v.side === 'flag') { v.atkCd = 0.9; v.flagSwing = 1; hitPlayer(14); }
    else { v.atkCd = 1.8; v.slashT = 1; hitPlayer(8); }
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
    if (state.heldName && !v.fleeing && !v.def.seesYou && (v.seeCd || 0) <= 0 && canSee(pos, player, 6)) {
      v.heldT = (v.heldT || 0) + dt;
      if (v.heldT >= 0.7) { v.heldT = 0; v.seeCd = 3; seeWeird(v, state.heldCry || T`怎麼會有${state.heldName}在天上飛！`); }
    } else {
      v.heldT = 0;
      if (v.seeCd > 0) v.seeCd -= dt;
    }
    if (state.manifestTimer > 0 && !v.fleeing && !v.def.seesYou && dP < 12 && losClear(pos.x, pos.z, player.x, player.z)) {
      v.seeT += dt;
      if (v.seeT >= 1) { v.seeT = 0; scare(v, 100, null, true); }
    } else {
      v.seeT = Math.max(0, v.seeT - dt);
    }
    return;
  }
  const deity = state.visitors.find(x => x.side === 'deity' && !x.gone && x !== v);
  const dDeity = deity ? dist2(pos.x, pos.z, deity.mesh.position.x, deity.mesh.position.z) : 99;
  if (v.side === 'evil') {
    // 作祟：所在房間的燈會閃；靠近主人時侵蝕香火
    v.hauntT -= dt;
    if (v.hauntT <= 0 && v.aggro <= 0) {
      v.hauntT = rand(4.5, 6);
      const room = roomAt(pos.x, pos.z);
      if (room) flickerRoom(room.id, 0.32);
      const op = ownerPos();
      if (op && state.owner.home && dist2(pos.x, pos.z, op.x, op.z) < 6) {
        addIncense(-1);
        if (ownerSees()) { addHaunt(2); say(owner, ['怎麼突然好冷…', '頭好痛…']); }
      } else if (room && Math.random() < 0.5) {
        addIncense(-1);
      }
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
  if (v.questOn && v.wish === 'pc' && state.pcOn && !v.going) {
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
    // 安心離開：往上飄、淡出
    if (v.ascend > 0) {
      v.ascend -= dt;
      pos.y += dt * 0.8;
      setFigureOpacity(v.fig, clamp(v.ascend / 1.6, 0, 1) * 0.62);
      animateFigure(v.fig, t, false, v.pose, v.phase);
      if (v.ascend <= 0) removeVisitor(v);
      continue;
    }
    const dP = dist2(pos.x, pos.z, player.x, player.z);
    v.moving = false;
    v.atkCd -= dt;
    if (v.shiverT > 0) v.shiverT -= dt;
    if (v.bowT > 0) v.bowT -= dt;
    if (v.cowerT > 0) v.cowerT -= dt;

    if (v.hitT > 0) {
      v.hitT = Math.max(0, v.hitT - dt * 2.7);
      const s = 2.6 * v.hitT * dt / Math.max(0.3, dP); pos.x = clamp(pos.x + (pos.x - player.x) * s, -40, 19.8); pos.z = clamp(pos.z + (pos.z - player.z) * s, -21.5, 23);
      if (!v.hitTint) v.hitTint = v.fig.mat.uniforms.uTint.value.clone();
      v.fig.mat.uniforms.uTint.value.copy(v.form ? DEAD : v.hitTint).multiplyScalar(1 + v.hitT * 2.2);
    }
    if (v.stun > 0) v.stun -= dt;   // 被定住：不能動也不能打
    else if (v.mauled) v.moving = true;   // 正被貓抓
    else if (v.aggro > 0) aggroUpdate(v, dt, dP);
    else if (v.shiverT <= 0 && v.bowT <= 0 && v.cowerT <= 0) runTasks(v, dt);
    if (v.gone) continue;
    passive(v, dt, dP);
    if (v.gone) continue;
    if (v.each && !v.expelled) { v.each(v, dt, dP); if (v.gone) continue; }
    // 第一次踏進屋裡時響風鈴。人和靈體同一個聲音，是誰要自己去試探
    if (!v.entered && insideHouse(pos.x, pos.z)) { v.entered = true; SFX.arrive(); hooks.entered(v); }

    // 偷聽：頭頂短句
    v.barkT -= dt;
    if (v.barkT <= 0) {
      v.barkT = rand(5.5, 10);
      const list = (v.task && v.task.barks) || v.idleBarks;
      if (list && dP < 12 && !v.bubble.busy && v.aggro <= 0) say(v, list);
    }
    // 腳步聲：只有活人有
    if (v.cls === 'human' && v.moving) footstep(v, dt, v.pose === 'sneak' ? 0.3 : 1);
    // 視線：靈體（和陰陽眼）會轉頭看你，活人不會
    let want = 0;
    if ((v.cls === 'spirit' || v.def.seesYou) && dP < 7.5) {
      want = clamp(wrap(Math.atan2(player.x - pos.x, player.z - pos.z) - v.mesh.rotation.y), -1.35, 1.35);
    } else if (v.type === 'thief' && !v.fleeing) {
      want = Math.sin(t * 2.2 + v.phase) * 0.9;
    } else if (v.type === 'neighbor' && !v.fleeing) {
      want = Math.sin(t * 1.4 + v.phase) * 0.7;
    }
    v.fig.head.rotation.y += (want - v.fig.head.rotation.y) * Math.min(1, dt * 6);

    const pose = v.shiverT > 0 ? 'shiver' : v.bowT > 0 ? 'bow' : v.cowerT > 0 ? 'cower' : v.pose;
    animateFigure(v.fig, t, v.moving, v.mauled || pose, v.phase);
    if (v.form) haunting(v, dt, t);
    if (v.hitT > 0) {
      const k = Math.sin(v.hitT * Math.PI * 0.5), f = v.fig;
      f.body.rotation.x -= 0.62 * k; f.body.position.y += 0.16 * Math.sin(v.hitT * Math.PI); f.head.rotation.x -= 0.4 * k;
      f.armL.rotation.set(-1.0 * k, 0, -1.1 * k); f.armR.rotation.set(-1.0 * k, 0, 1.1 * k);
    }
  }
}
const DEAD = new THREE.Color(0.34, 0.36, 0.46);   // 惡靈現形後的死灰色（和 acts.js 一致）

// 把頭頂泡泡投影到螢幕上
const tmp = new THREE.Vector3();
function placeBubble(a, dt, height) {
  if (!a.bubble.busy) { a.bubble.update(dt, 0, 0, false); return; }
  const p = a.mesh.position, o = a.off;   // off：坐在椅子上時，身體離原本位置多遠
  tmp.set(p.x + (o ? o.x : 0), p.y + height, p.z + (o ? o.z : 0)).project(camera);
  const vis = tmp.z > -1 && tmp.z < 1 && dist2(p.x, p.z, player.x, player.z) < 12 && a.mesh.visible !== false;
  a.bubble.update(dt, (tmp.x * 0.5 + 0.5) * view.w, (-tmp.y * 0.5 + 0.5) * view.h, vis);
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
    if (!at && d < 3) return;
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
const LINGER = new Set(['wander', 'evil', 'flag', 'guest']), HOUSE_MAX = 5;
function census() {
  const all = state.visitors.filter(v => !v.resident), stay = all.filter(v => LINGER.has(v.type)).length;
  return { all: all.length, stay, slots: all.length - stay + Math.min(1, stay) };
}
// 還容得下 k 位嗎：名額沒滿，屋裡總共也不超過 5 位
export function roomFor(k = 1, max = 3) { const c = census(); return c.slots < max && c.all + k <= HOUSE_MAX; }
export function directorTick() {
  state.spawnT -= 1;
  if (state.spawnT > 0) return;
  if (state.tao.active || state.story.scene || state.lockIn) { state.spawnT = 6; return; }   // 道士在場、主線正在演時不會有新訪客
  const { all, stay, slots: n } = census(), big = state.lore.maxV > 3;
  if (!roomFor(1, state.lore.maxV)) { state.spawnT = 6; return; }
  const packed = stay >= (big ? 3 : 2);   // 賴著不走的已經夠多，先別再來這幾種
  state.spawnT = (rand(15, 24) + n * 5) * state.lore.spawnK;
  state.spawnCount++;
  if (state.spawnCount === 1) { spawnVisitor('delivery'); return; }
  if (state.spawnCount === 2) { spawnVisitor('wander'); return; }
  const mode = !state.owner.home ? 'away' : state.owner.status === 'asleep' ? 'asleep' : 'awake';
  const hasFlag = state.visitors.some(v => v.side === 'flag');
  const prey = state.visitors.find(v => (v.side === 'wander' || v.side === 'evil') && stillHere(v) && v.aggro <= 0);
  const pool = Object.entries(WEIGHTS[mode]).filter(([type]) => {
    if (packed && (type === 'flagOwner' || LINGER.has(type))) return false;
    if (type === 'flagOwner') return !hasFlag && state.story.ch > 1;
    if (IDENT[type]?.side === 'foe') return hooks.foeOk(type);
    if (type === 'streamer' && state.haunt < 40) return false;
    if (type === 'reaper' && (!prey || all > 2)) return false;   // 屋裡有還沒被收走的鬼、又還有空位才來
    if (type === 'hexer' && state.lore.charm) return false;
    const cap = big && (type === 'wander' || type === 'hungry') ? 2 : 1;   // 中元：好兄弟一批一批來
    return state.visitors.filter(v => v.type === type).length < cap;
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
  const v = spawnVisitor(type);
  // 壞人身後，有時跟著來討債的
  if (v.side === 'bad' && !hasFlag && !packed && n <= 1 && all < HOUSE_MAX - 1 && Math.random() < 0.35) spawnVisitor('flag', { target: v });
}

function spawnReapers(prey) {
  const lead = spawnVisitor('reaper', { target: prey });
  spawnVisitor('reaper', { mate: lead });
  return lead;
}

// 其他檔案（強敵、主線、颱風、隨機故事）用同一套走路、說話、任務的功能
export {
  go, wait, act, follow, leave, q, resetTasks, FOREVER, reveal, judged, speak, removeVisitor, SCRIPTS, WEIGHTS, addQuest, finishQuest, dropQuest,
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
