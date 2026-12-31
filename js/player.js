// 玩家（地基主）：操作、鏡頭、拿取與丟擲、互動按鈕。
import { askShare, sharePC } from './share.js';
import { THREE, state, player, SFX, clamp, dist2, blobShadow, gainMana, spendMana, canRelight, homeDay, WARD_TIME, addIncense, PUNCH_MANA, addHaunt, addMerit, ownerSees, hooks, power, guardMax, punchesFor, EVIL_HIT } from './core.js';
import { takeUp, putHome, pieceReach, pieceHits, nearPiece } from './lift.js';
import {
  scene, camera, view, canStand, wallBoxes, standSpot, wallAt, losClear, interactables, roomName, toggleLight, lightOn, setTV, absorbBurst,
  removeProp, POI, HOUSE, insideHouse, setPC, shuffleMahjong, fadeOccluders, scatterBurst, ROOMS, cleanDirt, rocker, fishTank, sparks,
} from './world.js';
import { buildGuardian } from './guardian.js';
import { buildFist } from './acts.js';
import { firstWaypoint, guideNear, guideTick, guideBar, guiding, currentGoal, altarDistance } from './guide.js';
import { toast, flash, dialog, setRoom, setStatusBar, updateHUD } from './ui.js';
import {
  talkTo, bowTo, punchTarget, propLanded, onLight, dreamTarget, doDream, giveItem, wantsItem, petCat, catPrey, owner, ownerAt,
  smack, punchShout, zap, onScreen, chestOf, onMahjong, onRead, onClean, onPC, onTV, stillHere, onFlush, onPiano, onRock, lookMirror, sitTick, sitStart, mutter, moan, hush,
} from './visitors.js';
import { openDream, readMemento, askStove } from './lore.js';
import { nudge, gazing, staring } from './gaze.js';
import * as donate from './donate.js';   // 整包拿：剛更新時手機可能還留著舊的 donate.js，指名要新功能會讓整個遊戲打不開
import { T, show } from './i18n.js';

const $ = id => document.getElementById(id);
const avatar = buildGuardian();
scene.add(avatar.group);
const fist = buildFist();   // 揮拳時轟出去的金色大拳頭
scene.add(fist.group);
fist.onLand = (p, hit) => {
  sparks.burst(p.x, p.y, p.z, { n: hit ? 34 : 12, r: hit ? 1.5 : 0.8, up: 0.35, color: hit ? 0xffc23a : 0xffe2a0, size: hit ? 0.17 : 0.1, dur: 0.55 });
  if (hit) { SFX.smash(); state.shakeTime = Math.max(state.shakeTime, 0.26); smack(hit); }   // 拳頭飛到了，他才往後彈
};

// ---------- 輸入 ----------
const moveVec = { x: 0, y: 0 };
const keys = {};
const joyZone = $('joystick-zone'), joyKnob = $('joystick-knob');
const touchUI = matchMedia('(pointer: coarse)').matches;
let joyId = null, joyX = 0, joyY = 0;   // joyX、joyY：從哪一點開始算推了多遠
function joyFrom(x, y) { joyX = x; joyY = y; }
function updateJoy(cx, cy) {
  const maxR = joyZone.getBoundingClientRect().width * 0.35;
  let dx = cx - joyX, dy = cy - joyY;
  const d = Math.hypot(dx, dy);
  // 手指滑得太遠時，中心點跟著走：想往回走時，馬上就能轉向，不用先滑回原點
  if (d > maxR * 1.5) { const k = (d - maxR * 1.5) / d; joyX += dx * k; joyY += dy * k; }
  if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  // 中間一小點不算（手指輕輕晃不會亂走），推到七成五就是全速
  const m = Math.min(d, maxR) / maxR, k = m > 0 ? clamp((m - 0.12) / 0.63, 0, 1) / m : 0;
  moveVec.x = dx / maxR * k; moveVec.y = dy / maxR * k;
}
function resetJoy() { joyId = null; joyKnob.style.transform = 'translate(0,0)'; moveVec.x = 0; moveVec.y = 0; }
joyZone.addEventListener('pointerdown', e => { joyId = e.pointerId; joyZone.setPointerCapture(e.pointerId); const r = joyZone.getBoundingClientRect(); joyFrom(r.left + r.width / 2, r.top + r.height / 2); updateJoy(e.clientX, e.clientY); });
joyZone.addEventListener('pointermove', e => { if (e.pointerId === joyId) updateJoy(e.clientX, e.clientY); });
joyZone.addEventListener('pointerup', e => { if (e.pointerId === joyId) resetJoy(); });
joyZone.addEventListener('pointercancel', resetJoy);

// 手機：搖桿外面那一小圈按下去也能推，搖桿跳到手指底下；沒有拖動的短按照樣算點選。再外面都是轉視角（大小在 3d.html 的 #move-pad）
const pad = $('move-pad');
let padId = null, padX = 0, padY = 0, padT = 0, padMoved = false;
function padEnd(e, tapOk) {
  if (e.pointerId !== padId) return;
  padId = null;
  resetJoy();
  joyZone.style.left = ''; joyZone.style.top = ''; joyZone.style.bottom = '';
  if (tapOk && !padMoved && performance.now() - padT < 400) tapPick(e.clientX, e.clientY);
}
pad.addEventListener('pointerdown', e => {
  if (dialog.active) { dialog.advance(); return; }
  if (padId !== null) return;
  padId = e.pointerId;
  try { pad.setPointerCapture(e.pointerId); } catch { /* 有些瀏覽器不給抓，手指沒離開這一塊照樣能推 */ }
  padX = e.clientX; padY = e.clientY; padT = performance.now(); padMoved = false; joyFrom(padX, padY);
  // 頁面被放大時整個遊戲會反向縮小，所以先換算成版面座標
  const b = document.body.getBoundingClientRect(), k = b.width / document.body.offsetWidth || 1;
  const w = joyZone.offsetWidth, h = joyZone.offsetHeight;
  const x = clamp((e.clientX - b.left) / k, w / 2 + 6, document.body.offsetWidth - w / 2 - 6);
  const y = clamp((e.clientY - b.top) / k, h / 2 + 6, document.body.offsetHeight - h / 2 - 6);
  joyZone.style.left = `${x - w / 2}px`; joyZone.style.top = `${y - h / 2}px`; joyZone.style.bottom = 'auto';
});
pad.addEventListener('pointermove', e => {
  if (e.pointerId !== padId) return;
  if (Math.hypot(e.clientX - padX, e.clientY - padY) > 10) padMoved = true;
  updateJoy(e.clientX, e.clientY);
});
pad.addEventListener('pointerup', e => padEnd(e, true));
pad.addEventListener('pointercancel', e => padEnd(e, false));

const wrapEl = $('canvas-wrap');
// 誤差內仍是輕觸。一旦拖過門檻，即使拉回起點也不能算點擊。
const TAP_SLOP = 10;
let turned = false;
let lookId = null, lastX = 0, lastY = 0, downX = 0, downY = 0, downT = 0;
wrapEl.addEventListener('pointerdown', e => {
  if (dialog.active) { dialog.advance(); return; }
  // 已經有一根手指在轉頭，就不讓第二根搶走。但手機偶爾漏掉「放開」：畫面上只剩這一根時換它，不然鏡頭會一直卡住。
  if (lookId !== null && lookId !== e.pointerId && !e.isPrimary) return;
  turned = false;
  lookId = e.pointerId; lastX = downX = e.clientX; lastY = downY = e.clientY; downT = performance.now();
});
wrapEl.addEventListener('pointermove', e => {
  if (e.pointerId !== lookId) return;
  if (state.intro === 'look') return;
  if (!turned) {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) >= TAP_SLOP) {
      turned = true;
      steerByHand();
    } else if (touchUI || e.pointerType === 'touch') return;
  }
  state.walkTo = false;
  nudge(Math.hypot(e.clientX - lastX, e.clientY - lastY));
  player.yaw -= (e.clientX - lastX) * 0.0055;
  player.pitch = clamp(player.pitch - (e.clientY - lastY) * 0.0045, -0.85, 0.75);
  lastX = e.clientX; lastY = e.clientY;
});
wrapEl.addEventListener('pointerup', e => {
  if (e.pointerId !== lookId) return;
  lookId = null;
  // 沒有拖曳的短按＝點選：直接和點到的東西互動
  if (!turned && Math.hypot(e.clientX - downX, e.clientY - downY) < TAP_SLOP && performance.now() - downT < 400) tapPick(e.clientX, e.clientY);
});
wrapEl.addEventListener('pointercancel', e => { if (lookId === e.pointerId) lookId = null; });
// 滑鼠拖到按鈕上才放開：放開的訊號不會到畫面這裡，一樣要停
window.addEventListener('pointerup', e => { if (lookId === e.pointerId && !wrapEl.contains(e.target)) lookId = null; }, true);

window.addEventListener('keydown', e => {
  if (/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return;   // 正在打留言或金額
  if (e.code === 'Space' && !state.paused && !state.gameOver) e.preventDefault();   // 空白鍵只用來互動，不去觸發剛按過的按鈕
  if (e.repeat) return;
  keys[e.code] = true;
  if (dialog.active) {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') dialog.advance();
    return;
  }
  if (state.paused || state.gameOver) return;
  if (state.intro) {
    if (state.intro === 'look') {
      if (e.code === 'Digit1' || e.code === 'Digit2') $('first-pair').children[e.code === 'Digit1' ? 0 : 1].click();
    } else if (e.code === 'KeyE' || e.code === 'Space') primary();
    return;
  }
  if (e.code === 'KeyE' || e.code === 'Space') pressPrimary();
  else if (e.code === 'KeyF') punch();
  else if (e.code === 'KeyR') second();
  else if (e.code === 'KeyQ') manifest();
  else if (e.code === 'KeyG') dropHeld(false);
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

// ---------- 拿取與丟擲 ----------
let held = null;
const thrown = [];
const btnPrimary = $('btn-primary'), btnSecond = $('btn-second'), btnInfuse = $('btn-infuse'), btnDrop = $('btn-drop');

const isVac = p => !!p && p.tag === 'vacuum';
function setHeld(p) {
  held = p;
  if (p) { takeUp(p); p.state = 'held'; p.infused = false; }
  // 活人看不見地基主，只會看到這樣東西浮在空中
  state.heldName = p ? p.label.replace(/^\S+\s/, '') : null;
  state.heldCry = isVac(p) ? '吸塵器怎麼自己在動！' : null;
  state.heldHoly = !!p?.holy;
  state.heldId = (state.heldId || 0) + 1;
  btnDrop.classList.toggle('show', !!p);
  btnInfuse.classList.toggle('show', !!p && !isVac(p));
  btnInfuse.classList.remove('on');
  show($('i-tx'), '灌注 20');
}
export function resumeBowl(bowl) { setHeld(bowl); }
const sendHome = putHome;
function dropHeld(silent) {
  if (!held) return;
  const p = held;
  setHeld(null);
  sendHome(p);
  if (!silent) { SFX.clatter(); toast(T`把${p.label}放回原位`); }
}
const THROW_V = 10.5, GRAV = 14.5, THROW_FAR = 10;
// 主人被附身時：在前方、丟得到的距離內，就自動瞄準他
function possAim() {
  if (!owner.poss) return null;
  const p = owner.mesh.position, dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
  return d < THROW_FAR && (d < 1.5 || (-dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw)) / d > 0.82) && losClear(player.x, player.z, p.x, p.z) ? owner.poss : null;
}
// 平常丟向畫面中央；點了某個人（aim）就算好拋物線丟向他，他在走動也打得到
function throwHeld(aim = null) {
  if (!spendMana(power('throw') ? 5 : 10)) return;
  const p = held;
  const infused = p.infused;
  setHeld(null);
  p.infused = infused;
  p.state = 'flying'; p.hitChecked = false; p.landTimer = 0;
  p.aim = aim;
  if (aim) {
    const to = aim.mesh.position, from = p.mesh.position;
    p.eta = Math.max(0.6, dist2(to.x, to.z, from.x, from.z)) / THROW_V;   // 幾秒後飛到
    p.vel.set(0, (0.8 - from.y) / p.eta + GRAV * p.eta / 2, 0);           // 水平方向在 updateThrown 裡跟著他修正
  } else {
    p.vel.set(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(THROW_V);
    p.vel.y += 2.6;
  }
  p.spin.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
  if (p.big) p.spin.multiplyScalar(0.3);   // 大件的轉得慢
  if (!thrown.includes(p)) thrown.push(p);
  SFX.throw();
}
function resolveLanding(p) {
  if (p.hitChecked) return;
  p.hitChecked = true;
  SFX.clatter();
  propLanded(p.mesh.position, p.infused, p);
  p.infused = false;
}
function updateThrown(dt) {
  for (let i = thrown.length - 1; i >= 0; i--) {
    const p = thrown[i];
    if (p.state === 'flying') {
      p.vel.y -= GRAV * dt;
      if (p.aim && !p.hitChecked && p.eta > 0) {
        const to = p.aim.mesh.position, t = Math.max(dt, p.eta);
        p.vel.x = (to.x - p.mesh.position.x) / t; p.vel.z = (to.z - p.mesh.position.z) / t;
        p.eta -= dt;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      if (!p.hitChecked) {
        for (const v of state.visitors) {
          const vp = v.mesh.position;
          if (dist2(vp.x, vp.z, p.mesh.position.x, p.mesh.position.z) < 0.7 && p.mesh.position.y < 1.7) {
            resolveLanding(p);
            p.vel.multiplyScalar(-0.3); p.vel.y = 2;
            break;
          }
        }
      }
      if (wallAt(p.mesh.position.x, p.mesh.position.z, 0.05)) { p.aim = null; p.vel.x *= -0.4; p.vel.z *= -0.4; p.mesh.position.addScaledVector(p.vel, dt * 2); }
      if (p.mesh.position.y <= p.groundY) {
        p.mesh.position.y = p.groundY;
        if (Math.abs(p.vel.y) > 2.2) {
          p.vel.y = -p.vel.y * 0.35; p.vel.x *= 0.5; p.vel.z *= 0.5;
          resolveLanding(p);
        } else {
          p.state = 'landed'; p.landTimer = 15;
          if (p.piece) p.mesh.rotation.x = p.mesh.rotation.z = 0;   // 椅子、桌子落地後站好
          resolveLanding(p);
        }
      }
    } else if (p.state === 'landed') {
      p.landTimer -= dt;
      if (p.landTimer <= 0) { sendHome(p); thrown.splice(i, 1); }
    } else {
      thrown.splice(i, 1);
    }
  }
}

// ---------- 坐下、躺下 ----------
// 坐著不能走，推搖桿或再按一次就起身，回到坐下前站的地方
let sitFrom = null, sitT = 0, rockT = 0;
function sitDown(e) {
  const s = e.seat;
  const taken = a => dist2(a.mesh.position.x, a.mesh.position.z, s.x, s.z) < 0.6;
  if ((owner.visible && taken(owner)) || state.visitors.some(v => stillHere(v) && taken(v))) { toast('這個位子有人了'); return; }
  sitFrom = { x: player.x, z: player.z };
  state.sitting = e; state.phasing = false;
  player.x = s.x; player.z = s.z;
  // 鏡頭平常在背後；椅子背後就是牆的話，改從正面看自己
  const bx = Math.sin(s.yaw), bz = Math.cos(s.yaw);
  let room = 0.4;
  while (room < 2.6 && !wallAt(s.x + bx * room, s.z + bz * room, 0.2)) room += 0.2;
  player.yaw = room >= 2.6 ? s.yaw : s.yaw + Math.PI;
  sitT = 0; rockT = 0;
  sitStart();
  SFX.pickup();
  if (s.say) mutter(s.say);
  if (s.rock) onRock(s);
  updateHUD();
  lastKey = '';
}
function standUp(back = true) {
  if (!state.sitting) return;
  state.sitting = null;
  if (back) { player.x = sitFrom.x; player.z = sitFrom.z; }
  lastKey = '';
}
const BOOKS = ['《陽宅風水入門》…寫得不太對。', '《如何與看不見的室友相處》', '一本泛黃的族譜。', '《麻將必勝法》，難怪主人老是輸。', '食譜：三杯雞。看餓了。'];

// ---------- 互動目標 ----------
let target = null;
const tmp = new THREE.Vector3();
// 這個東西現在能不能互動：能的話回傳距離，否則 -1（-2＝只是太遠）
function reach(e, extra = 0) {
  if (e.kind === 'prop' && (e.prop === held || e.prop.state === 'flying')) return -1;
  if (e.prop?.piece) return held ? -1 : pieceReach(e.prop, extra);
  if (e.kind === 'visitor' && (!stillHere(e.visitor) || e.visitor.inside)) return -1;   // 附在主人身上的，只碰得到主人
  if (e.kind === 'owner' && !owner.visible) return -1;
  // 手上有東西時只鎖定訪客，拿吸塵器時只鎖定髒亂；道士要來或在場時，藏身處照樣能躲
  const canHide = e.kind === 'hide' && (state.tao.active || state.tao.pending || state.visitors.some(v => v.side === 'foe' && v.aggro > 0));
  if (held && !canHide && !(e.kind === 'owner' && owner.poss && !isVac(held)) && e.kind !== (isVac(held) ? 'dirt' : 'visitor')) return -1;
  e.obj.getWorldPosition(tmp);
  const d = Math.hypot(tmp.x - player.x, tmp.z - player.z);
  if (d > e.r + extra) return -2;
  if (e.kind !== 'visitor' && e.kind !== 'owner' && e.kind !== 'cat' && !losClear(player.x, player.z, tmp.x, tmp.z)) return -1;
  return d;
}

// 點畫面上的東西：在範圍內就直接互動，不用先對準
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function tapPick(cx, cy) {
  if (dialog.active || state.paused || state.gameOver || gazing()) return;
  if (state.intro && state.intro !== 'look') {
    // 點中途的擺設不會拿錯東西，拿著任務飯也不能誤丟。
    const e = hooks.firstTarget();
    if (!e || reach(e, 1) < 0) return;
    const r = wrapEl.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const mark = goalEl.getBoundingClientRect();
    const onIcon = cx >= mark.left && cx <= mark.right && cy >= mark.top && cy <= mark.bottom;
    if (onIcon || ray.intersectObject(e.obj, true).length) primary(e);
    return;
  }
  const objs = interactables.map(e => e.obj).filter(o => o.visible !== false);
  const r = wrapEl.getBoundingClientRect();   // 頁面被放大時整個遊戲會反向縮小，所以用實際位置換算
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (state.intro === 'look') {
    const visitors = state.visitors.filter(v => !v.gone);
    const hit = ray.intersectObjects(visitors.map(v => v.mesh), true)[0];
    for (let o = hit?.object; o; o = o.parent) {
      const who = visitors.find(v => v.mesh === o);
      if (who) { hooks.firstPick(who); break; }
    }
    return;
  }
  const hits = ray.intersectObjects(objs, true), isWho = h => { for (let o = h.object; o; o = o.parent) if (interactables.some(e => e.obj === o && ['visitor', 'owner', 'cat'].includes(e.kind) && reach(e, 1) >= 0)) return true; return false; };
  // 沒用途的擺設：擋在人前面也不搶，其他就看誰比較前面
  let soft = null;
  if (!held && !state.lockIn && !hits.some(isWho)) { const h = pieceHits(ray); hits.push(...h.out); soft = h.soft; }
  const grab = () => { if (soft && !sprintBlock()) { target = soft; primary(); } return !!soft; };
  hits.sort((a, b) => a.distance - b.distance);
  for (const hit of hits) {
    let o = hit.object, e = hit.entry || null;
    while (!e && o && !(e = interactables.find(x => x.obj === o))) o = o.parent;
    if (!e) continue;
    const d = reach(e, 1);   // 用點的可以比對準再遠一公尺
    if (d === -1 || (d === -2 && e.kind === 'seat')) continue;   // 椅子太遠就當沒點到，免得擋住後面的東西
    // 手上有東西時點人＝丟向他，離遠一點也丟得到；他要的東西還是得走近遞給他
    const toss = held && (e.kind === 'owner' || (e.kind === 'visitor' && !wantsItem(e.visitor, held)));
    if (toss && !losClear(player.x, player.z, tmp.x, tmp.z)) continue;   // 隔著牆丟不到
    if (toss ? dist2(tmp.x, tmp.z, player.x, player.z) > THROW_FAR : d === -2) { if (!grab()) toast('太遠了，走近一點'); return; }
    if (sprintBlock()) return;
    if (toss && e.visitor?.firstChild && !e.visitor.revealed) { toast('✋ 先按「放下」，把手上的東西放下來'); return; }
    if (toss) { throwHeld(e.visitor || owner.poss); return; }
    if (held && e.kind === 'hide') { toggleHide(e); return; }
    target = e;
    primary();
    return;
  }
  grab();
}
// 躲進藏身處：不能動，道士看不到；他正看著你的時候躲不了
function toggleHide(e) {
  if (state.hiding) { state.hiding = null; SFX.door(); lastKey = ''; return; }
  if (state.tao.watched) { SFX.bad(); toast('他正看著你，現在躲不了'); return; }
  if (e.name === '浴缸裡' && ownerAt('bath')) { SFX.bad(); toast('🛁 主人正在裡面洗澡！'); return; }
  if (held) dropHeld(true);
  state.phasing = false;
  state.hiding = e;
  SFX.door();
  toast(T`🫥 躲進${e.name}，再按一次出來`);
  updateHUD();
  lastKey = '';
}
// 道士來了又剛好拿著東西：身邊有藏身處就用第二顆按鈕躲（東西會自動放回原位）
const hideNear = () => (held ? interactables.find(e => e.kind === 'hide' && reach(e) >= 0) : null);
function sprintBlock() {
  if (!state.sprinting) return false;
  if (sprintLock && sprintPtr === null && !keys.ShiftLeft && !keys.ShiftRight) { sprintLock = false; state.sprinting = false; updateHUD(); return false; }   // 點一下的疾行：要互動就自己停下來
  toast('💨 疾行中不能互動，放開疾行');
  return true;
}

const MUST = new Set(['visitor', 'owner', 'cat', 'dirt', 'altar', 'stove', 'memento', 'spot']);
const urgent = e => MUST.has(e.kind) || (e.kind === 'hide' && (state.tao.active || state.tao.pending)) || (e.kind === 'shrine' && state.shrineLeft > 0);
function firstTarget() {
  const e = hooks.firstTarget();
  return e && reach(e) >= 0 ? e : null;
}
hooks.firstNear = () => !!firstTarget();
function findTarget() {
  if (state.intro) return firstTarget();
  if (state.downT > 0) return null;
  if (state.hiding) return state.hiding;
  if (state.sitting) return state.sitting;
  const requested = guiding()?.entry;
  if (requested && !(held && requested.kind === 'hide') && guideNear() && reach(requested) >= 0) return requested;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  let best = null, bestScore = 99;
  const want = { 請教: 'stove', 摸貓: 'cat', 托夢: 'owner', 享用供品: 'altar' }[guiding()?.act];   // 主線正要找的人：旁邊站了別人也不會被搶走
  for (const e of interactables) {
    if (held && e.kind === 'hide') continue;   // 主按鈕留給丟東西
    const d = reach(e);
    if (d < 0) continue;
    const dx = tmp.x - player.x, dz = tmp.z - player.z;
    const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
    // 任務中的電腦和書只差一公尺。先讓互動鍵選中此刻需要的那個。
    const needed = e.kind === 'prop' ? state.visitors.some(v => wantsItem(v, e.prop)) :
      !held && state.visitors.some(v => v.questOn && (
        (v.wish === 'pc' && !v.going && !state.pcOn && e.kind === 'pc') ||
        (v.wish === 'read' && e.kind === 'book') ||
        (v.wish === 'mahjong' && e.kind === 'mahjong') ||
        (v.wish === 'tv' && !state.tvOn && e.kind === 'tv')));
    const owed = held && e.kind === 'visitor' && wantsItem(e.visitor, held);
    const score = d - (needed || owed ? 4 : 0) - dot * 0.6 - (e.kind === 'visitor' ? 0.3 : 0) + (e.kind === 'seat' ? 0.45 : 0)   // 椅子到處都是，別的東西稍微優先
      - (e.kind === 'memento' || e.kind === 'spot' ? 1.2 : e.kind === want ? 2.4 : 0)   // 劇情的東西最優先，不會被旁邊的髒亂、椅子搶走
      - (e.kind === 'prop' && e.prop.holy && state.visitors.some(v => v.type === 'water' && v.turned) ? 3 : 0)   // 水鬼纏上來時，聖物比什麼都優先
      - (e.kind === 'shrine' && state.shrineLeft > 0 ? 0.6 : 0);   // 還沒請安時，神明桌比前面的蒲團優先
    if (score < bestScore) { bestScore = score; best = e; }
  }
  // 沒用途的擺設：人、貓、髒亂、供桌這些要緊的事都不在旁邊時才輪到
  if (held || state.weakTimer > 0 || state.lockIn || (best && urgent(best))) return best;
  return nearPiece(fx, fz, bestScore) || best;
}

// 爬行中還做得到的事
const CRAWL_OK = new Set(['spot', 'altar', 'cat', 'hide', 'offer', 'board', 'memento', 'stove', 'shrine']);
function tooWeak() {
  if (state.weakTimer <= 0) return false;
  if (state.downT <= 0) { SFX.bad(); toast(state.toAltar ? '🐌 還沒恢復，先爬到地基主的矮桌' : '🐌 還沒恢復，只能用爬的'); }
  return true;
}
// 只借用新手任務中「遠處」的主鍵。主動轉向或推桿就還給附近物件，
// 直接點物件、按上方帶路、手持、受襲和救援仍走各自的操作。
let manualTrip = null, steering = false;
function steerByHand() {
  manualTrip = guiding()?.thumb || null;
}
function thumbRoute() {
  const g = guiding();
  if (!g?.thumb || !touchUI || view.h <= view.w || held || state.intro || state.hiding || state.sitting ||
      state.weakTimer > 0 || state.stunT > 0 || state.lockIn || state.tao.active || state.tao.pending ||
      state.story.scene || state.movingOut || owner.poss || (state.sprinting && !sprintLock) ||
      !$('status-bar').classList.contains('route') || guideNear()) return null;
  // 偷香期間照樣能走、停下或直接點家具，但不能因為正在推搖桿就把守香鍵換成椅子。
  if (g.thumb !== 'watch' && manualTrip === g.thumb && !state.walkTo && target) return null;
  return g.thumb;
}
let lastKey = '';
function renderButtons() {
  if (manualTrip && (manualTrip !== guiding()?.thumb || state.walkTo)) manualTrip = null;
  const route = thumbRoute();
  document.body.classList.toggle('thumb-route', !!route);
  const t = target;
  let ic = '✋', tx = '靠近互動', cls = '', sIc = null, sTx = '', name = '', hint = '';
  if (route) {
    ic = state.walkTo ? '✋' : route === 'watch' ? '🛡️' : '👣';
    tx = state.walkTo ? '停下' : route === 'watch' ? '帶我去守香' : '帶路';
    cls = 'ready route';
  } else if (state.hiding) {
    ic = '🚪'; tx = '出來'; cls = 'ready'; name = T`躲在${state.hiding.name}`; hint = '躲著不會被看到，但不能動';
  } else if (state.sitting) {
    ic = '🧍'; tx = '起身'; cls = 'ready';   // 說明放在上方狀態列，免得擋住自己
  } else if (held) {
    cls = 'hold';
    name = T`手持 ${held.label}`;
    if (t && t.kind === 'visitor' && wantsItem(t.visitor, held)) { ic = '🤲'; tx = '遞給他'; hint = '這是他要的東西'; }
    else if (isVac(held)) {
      ic = '🌀'; tx = t?.kind === 'dirt' ? '吸乾淨' : '找髒亂'; hint = t?.kind === 'dirt' ? '香火 +2' : '靠近髒亂就能打掃，小心被活人看到';
    }
    else if (owner.poss) { ic = '📤'; tx = power('throw') ? '丟出 5' : '丟出 10'; hint = held.holy ? (possAim() ? '是聖物！現在就丟過去' : '是聖物！走到主人附近，對著他丟') : '這不是聖物，丟了沒用'; }
    else { ic = '📤'; tx = power('throw') ? '丟出 5' : '丟出 10'; hint = held.infused ? '已灌注神力，直擊靈體傷害大增' : '點誰就丟向誰，按鈕丟向正前方'; }
    if (hideNear()) { sIc = '🫥'; sTx = '躲進去'; }
  } else if (t) {
    name = t.name; cls = 'ready';
    if (t.kind === 'prop') { ic = '✋'; tx = '拿起'; hint = t.prop.holy ? '聖物：趕得走附在主人身上的水鬼' : '活人會看到它浮在空中'; }
    else if (t.kind === 'switch') { ic = '💡'; tx = lightOn(t.room) ? '關燈 5' : '開燈 5'; hint = '燈自己開關，會嚇到房間裡的活人'; }
    else if (t.kind === 'tv') { ic = '📺'; tx = state.tvOn ? (state.bedtime ? '關電視' : '關掉一下下') : '開電視'; hint = state.bedtime ? '主人睡了，電視不會自己打開' : '花 5 神力，5 秒後會自己打開嚇人'; }
    else if (t.kind === 'offer') { ic = '🪙'; tx = '投錢'; hint = '贊助開發者，想說的話會在電視播出'; }
    else if (t.kind === 'board') { ic = '📋'; tx = '看說明'; hint = '賽錢箱的留言怎麼上電視'; }
    else if (t.kind === 'spot') { ic = t.ic; tx = t.tx; hint = t.hint || ''; }
    else if (t.kind === 'seat') {
      ic = t.seat.lie ? '🛏️' : t.seat.zen ? '🧘' : '🪑'; tx = t.seat.lie ? '躺下' : t.seat.zen ? '打坐' : '坐下';
      hint = t.seat.rock ? '坐上去椅子會自己搖：活人看到會嚇跑，主人看到算鬧鬼' : '休息時神力回得比較快；坐在醒著的主人旁邊，他會覺得安心';
    }
    else if (t.kind === 'toilet') { ic = '🚽'; tx = '沖水 5'; hint = '浴室裡的活人會嚇到，道士聽到聲音會過來看'; }
    else if (t.kind === 'piano') { ic = '🎹'; tx = '彈琴 5'; hint = '客廳裡的活人會嚇到，道士聽到聲音會過來看'; }
    else if (t.kind === 'mirror') { ic = '🪞'; tx = '照鏡子'; hint = '活人照得出人影，靈體照不出來'; }
    else if (t.kind === 'shrine' && canRelight()) {
      ic = '🕯️'; tx = '續香'; hint = '香火 +20，本章限一次。';
    }
    else if (t.kind === 'shrine') {
      ic = '🙏'; tx = state.shrineLeft > 0 ? '請安' : '請過安了'; cls = state.shrineLeft > 0 ? 'ready' : '';
      hint = '向家裡供的神明請安，一天一次（神力 +10　功德 +1）';
    }
    else if (t.kind === 'books') { ic = '📚'; tx = '翻一翻'; hint = '隨手抽一本書看看'; }
    else if (t.kind === 'fish') { ic = '🐟'; tx = '敲一敲'; hint = '魚好像看得見你'; }
    else if (t.kind === 'pc') { ic = '🖥️'; tx = state.pcOn ? '關電腦' : '開電腦 5'; hint = '螢幕自己亮起來，會嚇到書房裡的活人'; }
    else if (t.kind === 'mail') { ic = '📮'; tx = '看信箱'; hint = '寄封信，邀好友一起來玩'; }
    else if (t.kind === 'phone') { ic = '☎️'; tx = '打電話'; hint = '撥給好友，邀他一起來玩'; }
    else if (t.kind === 'mahjong') { ic = '🀄'; tx = '洗牌 5'; hint = '嘩啦啦的洗牌聲，會嚇到客廳裡的活人'; }
    else if (t.kind === 'book') { ic = '📖'; tx = T`看書 ${state.readLeft}`; hint = '功德 +1、神力 +5；有活人在會看到書自己翻'; }
    else if (t.kind === 'dirt') { ic = '🧹'; tx = '要吸塵器'; cls = ''; hint = '先到後陽台拿吸塵器'; }
    else if (t.kind === 'hide') { ic = '🫥'; tx = '躲進去'; hint = '道士來的時候、被強敵追的時候可以躲在這裡'; }
    else if (t.kind === 'memento') { ic = '✨'; tx = '查看'; hint = '很久以前的舊物'; }
    else if (t.kind === 'stove') { ic = '🔥'; tx = T`請教 ${state.lore.stoveLeft}`; hint = '今天的功過，還有屋裡有幾位不是人'; }
    else if (t.kind === 'cat' && catPrey()) { ic = '🐾'; tx = '派橘子上'; hint = '沙發上睡著醉漢，牠早就看不順眼了'; }
    else if (t.kind === 'cat') { ic = '🐾'; tx = T`摸貓 ${state.catLeft}`; hint = '牠盯著誰看，誰就不是活人'; }
    else if (t.kind === 'altar') {
      if (state.worshipReady) { ic = '🍗'; tx = '享用供品'; }
      else { ic = '💨'; tx = '吸收中'; cls = ''; }
      hint = state.wardSeconds > 0 ? T`🛡️ 防偷香還有 ${state.wardSeconds} 秒` : T`${state.worshipReady ? T`今日供品：${state.lore.offering.name}　` : ''}站在旁邊每秒神力 +${1 + Math.floor(state.incense / 40)}`;
      sIc = '🛡️'; sTx = '鎮煞 30';
    } else if (t.kind === 'owner') {
      const dv = dreamTarget();
      if (owner.poss) { name = '主人（被附身）'; ic = '💧'; tx = '拿聖物'; cls = ''; hint = '拳頭會打到他的靈魂，拿聖物丟他'; }
      else if (dv) { ic = '🌙'; tx = '托夢'; hint = owner.lying ? '走進他的夢裡化解舊債' : '要等主人睡著'; }
      else if (owner.lying) { ic = '🌙'; tx = '托夢 15'; cls = state.lore.dreamUsed ? '' : 'ready'; hint = state.lore.dreamUsed ? '今天已經托過夢了' : '走進他的夢裡說一句話，一天一次'; }
      else { ic = '👀'; tx = '主人'; cls = ''; hint = '他看不見你'; }
    } else if (t.kind === 'visitor') {
      const v = t.visitor;
      // 不顯示身分，只看得到對方的反應
      name = '？？？';
      cls = 'talk'; ic = '✋'; tx = '互動';
      hint = ['evil', 'flag', 'foe', 'sister'].includes(v.side) && v.revealed && v.hp < v.maxHp
        ? T`剩 ${Math.max(0, Math.round(v.hp / v.maxHp * 100))}%，大約還要 ${punchesFor(v.hp)} 拳` : '互動、行禮、揮拳都是試探';
      sIc = '🙏'; sTx = '行禮';
      if (v.firstWatch && v.revealed) {
        name = '偷香的貪吃鬼';
        hint = state.wardSeconds ? '鎮煞生效了！看看上面的燈。' : '快去矮桌按「鎮煞」！';
      }
      if (v.firstChild && !v.revealed) {
        ic = '🙏'; tx = '行禮'; sIc = null; hint = '他怎麼看得見我？';
      }
    }
  }
  if (state.weakTimer > 0) {   // 爬行中：只剩矮桌、藏身處這些不費力的事能做
    if (!t || !CRAWL_OK.has(t.kind)) { ic = '🐌'; tx = state.downT > 0 ? '……' : '爬行中'; cls = ''; sIc = null; name = ''; hint = ''; }
    if (t?.kind === 'altar') sIc = null;
  }
  if (!state.intro && state.sprinting && !sprintLock) { ic = '💨'; tx = '疾行中'; cls = ''; sIc = null; hint = '放開疾行才能互動，揮拳照樣可以'; }
  if (state.intro && !t) {
    ic = state.walkTo ? '✋' : '👣'; tx = state.walkTo ? '停下' : '帶路'; cls = 'ready';
  }
  const key = `${ic}|${tx}|${cls}|${sIc}|${sTx}|${name}|${hint}`;
  if (key === lastKey) return;
  lastKey = key;
  $('p-ic').textContent = ic; show($('p-tx'), tx);
  btnPrimary.className = `act ${cls}`;
  btnSecond.classList.toggle('show', !!sIc);
  if (sIc) { $('s-ic').textContent = sIc; show($('s-tx'), sTx); }
  $('aim-pill').classList.toggle('show', !!name);
  show($('aim-name'), name);
  show($('aim-hint'), hint);
  $('crosshair').classList.toggle('locked', !!t && !route);
}

// ---------- 行動 ----------
function primary(tapped = null) {
  if (dialog.active) { dialog.advance(); return; }
  if (gazing()) return;   // 鏡頭正轉過去看人，等他反應完再動手
  if (state.hiding) { toggleHide(); return; }
  if (state.sitting) { standUp(); return; }
  if (!state.intro) state.walkTo = false;
  if (sprintBlock()) return;
  if (state.weakTimer > 0 && !(target && CRAWL_OK.has(target.kind)) && tooWeak()) return;
  const t = target;
  if (state.intro) {
    const goal = hooks.firstTarget();
    if (!goal) return;
    if (tapped !== goal && !firstTarget()) { state.walkTo = !state.walkTo; return; }
    state.walkTo = false; turnT = 0;
    if (state.intro === 'rice') { setHeld(goal.prop); SFX.pickup(); hooks.firstCarry(); }
    else if (wantsItem(goal.visitor, held)) {
      const p = held; dropHeld(true); SFX.good(); giveItem(goal.visitor, p);
    }
    return;
  }
  if (held) {
    if (t && t.kind === 'visitor' && wantsItem(t.visitor, held)) {
      const p = held;
      setHeld(null);
      if (p.tag === 'watch') removeProp(p); else sendHome(p);
      SFX.good();
      giveItem(t.visitor, p);
      return;
    }
    if (isVac(held)) {
      if (t?.kind !== 'dirt') { toast('靠近髒亂再吸'); return; }
      const dp = t.dirt.spot;
      cleanDirt(t.dirt);
      target = null;
      SFX.vacuum();
      if (onClean(dp)) dropHeld(true);
      return;
    }
    throwHeld(possAim());
    return;
  }
  if (!t) { toast('靠近人、物品或開關再互動'); return; }
  if (state.blackout && ['switch', 'tv', 'pc'].includes(t.kind)) { SFX.light(false); toast('🕯️ 停電了，怎麼按都沒反應'); return; }
  if (t.kind === 'prop') {
    setHeld(t.prop);
    const i = thrown.indexOf(t.prop);
    if (i >= 0) thrown.splice(i, 1);
    SFX.pickup();
  } else if (t.kind === 'switch') {
    if (!spendMana(5)) return;
    const on = toggleLight(t.room);
    SFX.light(on);
    onLight(t.room, on);
  } else if (t.kind === 'tv') {
    if (state.tvOn && !state.bedtime && !spendMana(5)) return;   // 關掉要神力，因為等一下它自己打開會嚇到人
    setTV(!state.tvOn);
    if (state.tvOn) onTV(); else state.tvBackT = 5;
  } else if (t.kind === 'offer') {
    donate.openOffer();
  } else if (t.kind === 'board') {
    donate.openBoard?.();
  } else if (t.kind === 'spot') {
    t.fn(t);
  } else if (t.kind === 'seat') {
    sitDown(t);
  } else if (t.kind === 'toilet') {
    if (!spendMana(5)) return;
    SFX.flush();
    onFlush(t.obj.position);
  } else if (t.kind === 'piano') {
    if (!spendMana(5)) return;
    SFX.piano();
    onPiano(t.obj.position);
  } else if (t.kind === 'mirror') {
    lookMirror(t.obj);
  } else if (t.kind === 'shrine') {
    if (canRelight()) {
      state.relitChapter = state.story.ch; state.bowAnimT = 1; addIncense(20); SFX.incense();
      toast('🕯️ 香火續上了！香火 +20。'); return;
    }
    if (state.shrineLeft <= 0) { toast('🙏 今天請過安了，明天再來'); return; }
    state.shrineLeft--;
    state.bowAnimT = 1;
    gainMana(10); addMerit(1);
    SFX.incense();
    toast('🙏 向神明請安（神力+10　功德+1）');
    updateHUD();
  } else if (t.kind === 'books') {
    mutter(BOOKS);
  } else if (t.kind === 'fish') {
    fishTank.t = 2.2;
    SFX.pickup();
    mutter(['魚嚇得亂竄。看來牠們看得見你。', '咕嚕咕嚕。', '牠們吐了個泡泡回禮。']);
  } else if (t.kind === 'pc') {
    if (!state.pcOn && !spendMana(5)) return;
    setPC(!state.pcOn);
    if (state.pcOn) {
      const helping = state.visitors.some(v => v.questOn && v.wish === 'pc');
      onPC();
      if (!helping) sharePC();
    }
  } else if (t.kind === 'mail' || t.kind === 'phone') {
    askShare(t.kind);
  } else if (t.kind === 'mahjong') {
    if (!spendMana(5)) return;
    shuffleMahjong();
    SFX.clatter(); setTimeout(SFX.clatter, 180); setTimeout(SFX.clatter, 420);
    onMahjong();
  } else if (t.kind === 'book') {
    onRead();
  } else if (t.kind === 'dirt') {
    toast('🌀 要拿吸塵器才能打掃，它在後陽台');
  } else if (t.kind === 'hide') {
    toggleHide(t);
  } else if (t.kind === 'memento') {
    readMemento(t);
    target = null;
  } else if (t.kind === 'stove') {
    askStove();
  } else if (t.kind === 'cat') {
    petCat();
  } else if (t.kind === 'altar') {
    if (state.worshipReady) {
      const of = state.lore.offering;
      const gain = Math.round((20 + state.incense * 0.5) * of.k);
      state.worshipReady = false;
      gainMana(gain);
      SFX.incense(); flash('rgba(251,191,36,0.35)');
      absorbBurst(14, true, player);
      toast(T`🍗 享用${of.name}（神力+${gain}）${of.note || ''}`);
    } else {
      toast('💨 站在矮桌旁就會自動吸香火');
    }
    updateHUD();
  } else if (t.kind === 'owner') {
    if (owner.poss) toast('💧 主人被水鬼附身了！跟著箭頭去拿聖物，回來丟他');
    else if (!hooks.dream() && !doDream() && !openDream()) toast('主人看不見你，也聽不見你');
  } else if (t.kind === 'visitor') {
    if (t.visitor.firstChild && !t.visitor.revealed) bowTo(t.visitor);
    else talkTo(t.visitor);
  }
  lastKey = '';
}
function second() {
  if (dialog.active || gazing() || state.hiding || tooWeak()) return;
  if (sprintBlock()) return;
  const spot = hideNear();
  if (spot) { toggleHide(spot); return; }
  const t = target;
  if (!t) return;
  if (t.kind === 'visitor') bowTo(t.visitor);
  else if (t.kind === 'altar') {
    if (state.wardLeft <= 0) { toast('🛡️ 鎮煞次數用完了，清晨再來'); return; }
    if (state.wardSeconds > WARD_TIME - 2 || (state.wardSeconds && state.firstWatch?.phase === 'table')) return;
    if (!spendMana(30)) return;
    state.wardLeft--;
    const saved = Math.min(state.stolenSmoke, 100 - state.incense);
    if (!state.wardSeconds) state.wardHits = 0;   // 還在生效時再按一次，已經擋下的次數照算
    state.wardSeconds = WARD_TIME;
    state.stolenSmoke = state.wardPrompt = 0;
    state.wardRecovered += saved;
    if (saved) addIncense(saved);
    if (homeDay() >= 2) window.track?.milestone?.('ward');
    if (homeDay() >= 3) window.track?.milestone?.('reuse');
    addHaunt(-10);
    hooks.firstSeal?.();
    SFX.ward(); flash('rgba(52,211,153,0.4)');
    if (state.firstWatch?.phase !== 'table') {
      toast(saved ? T`🛡️ 搶回 ${saved} 點香火！接下來 60 秒擋偷香。` : '🛡️ 鎮煞生效，惡靈 60 秒內偷不到香火。');
      toast(T`🛡️ 鎮煞淨宅（鬧鬼-10，今天還能用 ${state.wardLeft} 次）`);
    }
  }
}
// 手機揮拳不用先轉視角：面前沒人時，自動轉向身邊最近的那位（不分活人靈體，不會洩漏身分）；正在追你的優先
let turnTo = null, turnT = 0;
function punchYaw() {
  if (!touchUI) return player.yaw;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  let near = null, bd = 99, front = false;
  for (const v of state.visitors) {
    if (!stillHere(v)) continue;
    const dx = v.mesh.position.x - player.x, dz = v.mesh.position.z - player.z, d = Math.hypot(dx, dz);
    if (d > 2.7 || !losClear(player.x, player.z, v.mesh.position.x, v.mesh.position.z)) continue;
    const mad = v.aggro > 0;
    if ((dx * fx + dz * fz) / Math.max(0.01, d) > 0.3) { if (mad) return player.yaw; front = true; }
    if (d - (mad ? 9 : 0) < bd) { bd = d - (mad ? 9 : 0); near = v; }
  }
  if (!near || (front && !(near.aggro > 0))) return player.yaw;
  turnTo = Math.atan2(player.x - near.mesh.position.x, player.z - near.mesh.position.z); turnT = 0.3;
  return turnTo;
}
function punch() {
  if (dialog.active || gazing() || state.punchCd > 0 || state.hiding || tooWeak()) return;
  if (state.lockIn) { mutter(['手好冷，沒有力氣…']); return; }
  if (!spendMana(PUNCH_MANA)) { state.punchCd = 0.6; return; }   // 連按時不要一直跳提示
  state.punchCd = 0.45 * 0.7 ** power('double'); state.punchAnimT = 1; state.shakeTime = Math.max(state.shakeTime, 0.08);
  SFX.punch();
  punchShout();
  const yaw = punchYaw(), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  let best = null, bd = 2.7;
  for (const v of state.visitors) {
    if (!stillHere(v) || v.cls === 'human') continue;   // 拳頭直接穿過活人，打得到他身後的靈體
    const dx = v.mesh.position.x - player.x, dz = v.mesh.position.z - player.z, d = Math.hypot(dx, dz);
    if (d < bd && (dx * fx + dz * fz) / Math.max(0.01, d) > 0.3) { bd = d; best = v; }
  }
  const tx = best ? best.mesh.position.x : player.x + fx * 2.3, tz = best ? best.mesh.position.z : player.z + fz * 2.3;
  fist.fire(player.x + fx * 0.25, 0.62, player.z + fz * 0.25, yaw, tx, best ? 1.0 : 0.95, tz, best);
  if (best) punchTarget(best);
}
function manifest() {
  if (dialog.active || gazing() || state.manifestTimer > 0 || state.hiding || tooWeak()) return;
  if (sprintBlock() || state.lockIn) return;
  if (!spendMana(30)) return;
  state.manifestTimer = 5;
  state.manifestSeenByOwner = false;
  SFX.manifest();
  toast('⚡ 顯靈 5 秒：看到你滿 1 秒的活人會嚇到');
  zap();
}
function infuse() {
  if (!held || held.infused) return;
  if (sprintBlock()) return;
  if (!spendMana(20)) return;
  held.infused = true;
  btnInfuse.classList.add('on');
  show($('i-tx'), '已灌注');
  SFX.infuse(); flash('rgba(253,224,71,0.4)');
  lastKey = '';
}

const tap = (el, fn) => el.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); fn(); });
function pressPrimary() {
  // 畫面上寫「帶路」的那一按絕不拿起道具。與上方按鈕共用路線和中止條件。
  if (!dialog.active && btnPrimary.classList.contains('route')) {
    if (thumbRoute() && !sprintBlock()) $('status-bar').click();
    return;
  }
  primary();
}
tap(btnPrimary, pressPrimary);
tap(btnSecond, second);
// 揮拳：按一下打一拳，按住就連續揮
const btnPunch = $('btn-punch');
let punchPtr = null, punchHold = 0;
btnPunch.addEventListener('pointerdown', e => {
  e.stopPropagation(); e.preventDefault();
  punchPtr = e.pointerId; punchHold = 0;
  try { btnPunch.setPointerCapture(e.pointerId); } catch {}
  punch();
});
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) btnPunch.addEventListener(n, e => { if (e.pointerId === punchPtr) punchPtr = null; });
tap($('btn-manifest'), manifest);
tap(btnInfuse, infuse);
tap(btnDrop, () => dropHeld(false));
// 疾行：按住會加速，放開就恢復；點一下就一直跑，停下來、再點一次或要互動時自動結束
const btnSprint = $('btn-sprint');
let sprintPtr = null, sprintLock = false, sprintAt = 0, sprintIdle = 0;
btnSprint.addEventListener('pointerdown', e => {
  e.stopPropagation(); e.preventDefault();
  sprintPtr = e.pointerId; sprintAt = sprintLock ? -1e9 : performance.now(); sprintLock = false; sprintIdle = 0;
  try { btnSprint.setPointerCapture(e.pointerId); } catch {}
});
const sprintUp = e => {
  if (e.pointerId !== sprintPtr) return;
  sprintPtr = null;
  if (e.type === 'pointerup' && performance.now() - sprintAt < 300) sprintLock = true;
};
btnSprint.addEventListener('pointerup', sprintUp);
btnSprint.addEventListener('pointercancel', sprintUp);
btnSprint.addEventListener('lostpointercapture', sprintUp);
window.addEventListener('blur', () => { lookId = null; sprintPtr = punchPtr = null; sprintLock = false; for (const k in keys) keys[k] = false; });
tap($('btn-phase'), () => {
  if (state.hiding || state.lockIn || tooWeak()) return;
  if (!state.phasing && state.nightGift !== 'wall' && state.mana < 5) { SFX.bad(); toast('神力不足，無法穿牆'); return; }
  state.phasing = !state.phasing;
  if (state.phasing) SFX.phase();
  updateHUD();
});

// ---------- 被打散 ----------
// 倒下說話 → 化成光點消失 → 從家裡隨便一處地板冒出來 → 只能爬
const DOWN = { lie: 3.2, fade: 2, gone: 0.5, back: 0.9 }, DOWN_T = DOWN.lie + DOWN.fade + DOWN.gone + DOWN.back;
let downStage = 0, crawlK = 0;
function weaken() {   // 手上的東西放回去，椅子、藏身處、穿牆、顯靈都中斷
  if (held) dropHeld(true);
  if (state.sitting) standUp(true);
  state.hiding = null; state.phasing = false; state.sprinting = sprintLock = false; state.manifestTimer = 0; state.stunT = 0;
  lastKey = '';
}
hooks.weaken = weaken;
hooks.scatter = () => { weaken(); state.downT = DOWN_T; downStage = 0; };
const ALTAR_RANGE = 2.6;
const byAltar = () => dist2(player.x, player.z, POI.altar.x, POI.altar.z) < ALTAR_RANGE && losClear(player.x, player.z, POI.altar.x, POI.altar.z);
const altarLeft = () => altarDistance(ALTAR_RANGE);
// 爬行時指出矮桌、主人被附身時指出聖物在哪裡：看得到就停在它上方，不在畫面裡就退到邊緣用箭頭指方向
const goalEl = document.createElement('div'), goalAt = new THREE.Vector3();
goalEl.className = 'sense'; goalEl.textContent = '🍗'; $('sense').appendChild(goalEl);
function placeGoal() {
  const at = currentGoal(), on = !!at;
  goalEl.style.display = on ? 'block' : 'none';
  if (!on) return;
  if (goalEl.textContent !== at.ic) goalEl.textContent = at.ic;
  camera.updateMatrixWorld();
  goalAt.set(at.x, at.y, at.z).project(camera);
  const { w, h } = view;
  let x = (goalAt.x * 0.5 + 0.5) * w, y = (-goalAt.y * 0.5 + 0.5) * h, a = Math.PI;   // 看得到：箭頭朝下指著它
  if (goalAt.z <= -1 || goalAt.z >= 1 || Math.abs(goalAt.x) > (w > h ? 0.48 : 0.9) || Math.abs(goalAt.y) > 0.9) {
    const dx = at.x - player.x, dz = at.z - player.z, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    a = Math.atan2(dx * cos - dz * sin, -dx * sin - dz * cos);
    x = w / 2 + Math.sin(a) * w * (w > h ? 0.24 : 0.36); y = h / 2 - Math.cos(a) * Math.max(60, h * 0.2);   // 不要壓到右邊的按鈕
  }
  goalEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${guiding() ? 1.8 : 1.25})`;
  goalEl.style.setProperty('--a', `${a.toFixed(3)}rad`);
}
function randomFloor() {   // 離現在的位置 9 公尺以上、離矮桌 8 公尺以上、道士不在附近、沒有家具的地板
  let best = null;
  for (let i = 0; i < 200; i++) {
    const [x0, x1, z0, z1] = ROOMS[Math.floor(Math.random() * ROOMS.length)].rect;
    const x = x0 + Math.random() * (x1 - x0), z = z0 + Math.random() * (z1 - z0);
    if (!insideHouse(x, z) || !canStand(x, z, undefined, 0.5)) continue;
    best = { x, z };
    if (dist2(x, z, player.x, player.z) > 9 && dist2(x, z, POI.altar.x, POI.altar.z) > 8 && !hooks.priestNear(x, z)) break;
  }
  return best || POI.roam[0];
}
// 回傳 [倒下程度 0~1, 看得見的程度 0~1]
function updateDown(dt) {
  if (state.downT <= 0) return [0, 1];
  state.downT = Math.max(0, state.downT - dt);
  const t = DOWN_T - state.downT, outAt = DOWN.lie + DOWN.fade, inAt = outAt + DOWN.gone;
  if (downStage === 0 && t >= DOWN.lie - 0.4) { downStage = 1; scatterBurst(player.x, player.z); SFX.phase(); }
  if (downStage === 1 && t >= outAt) { downStage = 2; Object.assign(player, randomFloor()); faceK = 0; }
  if (downStage === 2 && t >= inAt - 0.3) { downStage = 3; scatterBurst(player.x, player.z, true); }
  if (state.downT <= 0) { mutter(['只剩一口氣了…先爬回矮桌。', '還、還在…矮桌在哪裡？']); lastKey = ''; }
  return [t < inAt ? Math.min(1, t / 0.55) ** 2 : 0, t < DOWN.lie ? 1 : t < outAt ? 1 - (t - DOWN.lie) / DOWN.fade : t < inAt ? 0 : (t - inAt) / DOWN.back];
}

// ---------- 每幀 ----------
export function updatePlayer(dt, t) {
  if (sprintLock && (sprintIdle = state.moving ? 0 : sprintIdle + dt) > 1.5) sprintLock = false;
  if (punchPtr !== null && (punchHold += dt) > 0.4 && state.punchCd <= 0) { if (state.mana >= PUNCH_MANA) punch(); else punchPtr = null; }
  const sprint = !state.intro && (sprintPtr !== null || sprintLock || !!keys.ShiftLeft || !!keys.ShiftRight) && state.weakTimer <= 0;
  if (sprint !== state.sprinting) { state.sprinting = sprint; lastKey = ''; updateHUD(); }
  let ix = moveVec.x, iy = moveVec.y;
  if (keys.KeyW || keys.ArrowUp) iy -= 1;
  if (keys.KeyS || keys.ArrowDown) iy += 1;
  if (keys.KeyA) ix -= 1;
  if (keys.KeyD) ix += 1;
  if (state.intro !== 'look' && (keys.ArrowLeft || keys.ArrowRight)) {
    state.walkTo = false; nudge(99);
    if (keys.ArrowLeft) player.yaw += 2 * dt;
    if (keys.ArrowRight) player.yaw -= 2 * dt;
  }
  const wait = gazing(), live = wait ? 0 : dt;   // 鏡頭轉過去看人的時候先站住，倒數也先停
  if (wait) { ix = 0; iy = 0; }
  if (state.stunT > 0) state.stunT = Math.max(0, state.stunT - live);
  if (state.sitting) {
    const s = state.sitting.seat;
    sitT += dt;
    if (Math.hypot(player.x - s.x, player.z - s.z) > 0.05) standUp(false);            // 被道士逼走了
    else if (state.phasing || (Math.hypot(ix, iy) > 0.4 && sitT > 0.5)) standUp();   // 推搖桿或開穿牆就起身
    else if (owner.visible && dist2(owner.mesh.position.x, owner.mesh.position.z, s.x, s.z) < 0.7) {
      standUp(); mutter(['哎呀，讓座讓座。', '主人要坐，你趕緊讓開。']);   // 主人一屁股坐下來
    } else {
      sitTick(live);
      if (s.rock && (rockT += live) > 6) { rockT = 0; onRock(s); }
    }
    ix = 0; iy = 0;
  }
  if (turnT > 0) {   // 揮拳時轉向對方
    turnT -= dt;
    if (wait || lookId !== null) turnT = 0;
    else { const d = turnTo - player.yaw; player.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 14); }
  }
  if (state.hiding || state.stunT > 0 || state.downT > 0) { ix = 0; iy = 0; }   // 躲著或被符定住時不能動
  if (state.intro === 'look' || state.intro === 'thanks') { ix = iy = 0; }
  if (!steering && (ix || iy)) steerByHand();
  steering = !!(ix || iy);
  if (state.walkTo && (ix || iy || state.hiding || state.sitting || state.stunT > 0 || state.downT > 0)) state.walkTo = false;
  if (state.walkTo && (state.intro ? firstTarget() : guideNear())) {
    const p = state.intro ? hooks.firstTarget().obj.position : guiding();
    turnTo = Math.atan2(player.x - p.x, player.z - p.z);
    turnT = 0.4;
    state.walkTo = false;
  }
  let remaining = Infinity;
  if (state.walkTo && !wait) {
    const next = firstWaypoint();
    if (next) {
      remaining = Math.hypot(player.x - next.x, player.z - next.z);
      const yaw = Math.atan2(player.x - next.x, player.z - next.z);
      player.yaw += Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw)) * Math.min(1, dt * 12);
      ix = Math.sin(player.yaw - yaw); iy = -Math.cos(player.yaw - yaw);
    }
  }
  const mag = Math.hypot(ix, iy);
  state.moving = mag > 0.05;
  // 封門符貼著的時候，走門或穿牆都出不了屋子
  const sealed = state.tao.sealed && insideHouse(player.x, player.z);
  const wide = state.weakTimer > 0 ? 0.24 : 0.36;   // 爬行時身體窄一點，過門不會卡在門框
  const ok = (x, z) => canStand(x, z, state.phasing ? null : wallBoxes, wide) && !(sealed && !insideHouse(x, z)) && !(state.lockIn && insideHouse(x, z));
  // 手機直拿：往旁邊推，視角自己慢慢轉過去，一根拇指就能轉彎；另一手正在轉視角時不插手
  if (mag > 0.05 && touchUI && view.h > view.w && lookId === null && turnT <= 0) {
    const side = Math.max(0, Math.abs(moveVec.x) - 0.2) / 0.8, back = clamp(1 - Math.max(0, moveVec.y) * 1.7, 0, 1);
    player.yaw -= Math.sign(moveVec.x) * side * back * 1.7 * dt;
  }
  if (mag > 0.05) {
    const nx = ix / Math.max(1, mag), ny = iy / Math.max(1, mag);
    const fast = state.sprinting;
    const speed = state.weakTimer > 0 ? 1.35 : state.phasing ? 5.6 : (fast ? 6.2 * (1 + 0.2 * power('step')) : 3.7) * (1 - 0.5 * state.chill);
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    const stride = Math.min(speed * dt, remaining);
    const vx = (sin * ny + cos * nx) * stride;
    const vz = (cos * ny - sin * nx) * stride;
    let blocked = false;
    if (ok(player.x + vx, player.z)) player.x += vx; else blocked = true;
    if (ok(player.x, player.z + vz)) player.z += vz; else blocked = true;
    if (blocked) {
      const now = performance.now();
      if (now - state.lastBumpAt > 420) { state.lastBumpAt = now; SFX.bump(); }
    }
  }

  // 穿牆結束時如果還在牆壁裡，移到最近站得下的地方
  if (!state.phasing && !state.sitting && !canStand(player.x, player.z, wallBoxes, wide)) Object.assign(player, standSpot(player.x, player.z, ok));

  const [fall, seen] = updateDown(dt);
  if (weakOn !== state.weakTimer > 0) document.body.classList.toggle('weak', weakOn = state.weakTimer > 0);   // 不能用的按鈕變暗
  if (state.weakTimer > 0 && state.downT <= 0) {
    moan(dt);
    if (!state.toAltar) state.weakTimer = Math.max(0, state.weakTimer - dt);
    else if (byAltar()) {
      state.toAltar = false; state.weakTimer = 0; state.walkTo = false; lastKey = '';
      SFX.holy(); flash('rgba(251,191,36,0.35)'); absorbBurst(14, true, player);
      toast('✨ 靠著香火，恢復正常了');
    }
    if (state.weakTimer <= 0) hush();
  }
  if (state.manifestTimer > 0) state.manifestTimer = Math.max(0, state.manifestTimer - live);
  if (state.punchCd > 0) state.punchCd -= dt;
  if (state.punchAnimT > 0) state.punchAnimT = Math.max(0, state.punchAnimT - dt * 1.9);
  fist.update(dt);
  if (state.bowAnimT > 0) state.bowAnimT = Math.max(0, state.bowAnimT - dt * 1.4);

  // 靈騷：電視關掉 5 秒後自己打開
  state.tvOddT = Math.max(0, state.tvOddT - live);
  if (!wait && !state.tvOn && !state.bedtime && !state.blackout && (state.tvBackT -= dt) <= 0) { state.tvOddT = 4; setTV(true); onTV(); }

  guideTick(dt, lookId !== null && turned);
  const chasing = state.visitors.find(v => v.aggro > 0), guide = guideBar();
  // 倒地後仍由玩家決定是否跟著路走。使用原爬行速度，真正靠近矮桌才恢復。
  const crawlRoute = state.toAltar && state.weakTimer > 0 && !state.downT && !state.stunT &&
    !state.tao.active && !state.lockIn && !state.story.scene && !state.hiding && !state.sitting && !chasing;
  if (!state.intro && state.walkTo && !guide && !crawlRoute) state.walkTo = false;
  if (wait) { /* 停住的時候，上面那行字先不換 */ }
  else if (state.downT > 0) setStatusBar('💀 魂飛魄散中…', 'danger');
  else if (crawlRoute) setStatusBar(T`🍗 爬回矮桌恢復・${altarLeft()} 公尺`, 'guide route');
  else if (state.weakTimer > 0 && state.toAltar) setStatusBar(T`🐌 爬到矮桌才會恢復（還有 ${altarLeft()} 公尺）`);
  else if (state.weakTimer > 0) setStatusBar(T`🐌 只能用爬的（剩 ${Math.ceil(state.weakTimer)} 秒）`);
  else if (hooks.bar()) setStatusBar(...hooks.bar());
  else if (chasing?.wind > 0) setStatusBar('⚠️ 他舉手了，快退開！', 'danger');
  else if (chasing) setStatusBar(chasing.def.chaseText || (chasing.side === 'flag' ? '🏴 黑令旗追擊中！逃到屋外等他冷靜'
    : T`👹 惡靈還要 ${punchesFor(chasing.hp)} 拳　你再挨 ${Math.max(1, Math.ceil((guardMax() - state.hitsTaken) / EVIL_HIT))} 下就倒`), 'danger');
  else if (state.stunT > 0) setStatusBar('📜 被符咒定住了！', 'danger');
  else if (state.manifestTimer > 0) setStatusBar(T`⚡ 顯靈中 ${Math.ceil(state.manifestTimer)} 秒`);
  else if (state.tvOddT > 0) setStatusBar('📺 奇異靈騷現象自己開電視');
  else if (state.tvWatch && (state.tvWatch.t -= dt) > 0) setStatusBar(T`📺 陪他看電視（剩 ${state.tvWatch.left} 秒）`);
  else if (state.hiding) setStatusBar(state.tao.active || state.tao.pending ? '🫥 躲藏中' : '🫥 四周靜了，按「出來」繼續守家');
  else if (guide) setStatusBar(...guide);
  else if (state.sitting) setStatusBar(state.sitting.seat.lie || state.sitting.seat.zen ? '😌 休息中：每秒神力 +1，推搖桿起身' : '😌 休息中：每 2 秒神力 +1，推搖桿起身');
  else setStatusBar('');

  // 地基主本人：平時半透明，顯靈時變實體；位階變了就換一身打扮，虛弱時皮膚變回烏青
  const solidNow = state.manifestTimer > 0, weak = state.weakTimer > 0, st = state.sitting?.seat, lv = state.lockIn ? 0 : state.rank, alive = !!state.lockIn;
  if (wasIn !== state.lockIn) { wasIn = state.lockIn; avatar.dress(lv, weak, !!wasIn); rankT = 0; if (!lifeShadow) avatar.group.add(lifeShadow = blobShadow(1.5, 1.5)); lifeShadow.visible = !!wasIn; }   // 夢裡是當年那個孩子，還活著：身體是實的、有影子
  if (rankT > 0) rankT = Math.max(0, rankT - dt);
  if (lv > avatar.level) {      // 升級：鏡頭先轉到正面，轉一圈的時候換裝
    if (rankT) { if (rankT < 1.7) avatar.dress(lv, weak); } else if (!staring()) rankT = 3.4;   // 先讓你看完眼前那個人的反應
  } else if (lv < avatar.level) avatar.dress(lv, weak, alive);
  if (avatar.weak !== weak && avatar.level === lv) avatar.dress(lv, weak, alive);
  const au = avatar.mat.uniforms, flashK = rankT > 0 ? Math.max(0, 1 - Math.abs(rankT - 1.7) / 0.7) : 0;
  if (alive) au.uGhost.value = 0; else au.uGhost.value += ((solidNow ? 0.35 : 1) - au.uGhost.value) * Math.min(1, dt * 5);
  au.uSolid.value = alive || solidNow || rankT > 0 ? 1 : 0.88;
  avatar.halo.material.opacity += ((solidNow || rankT > 0 ? 0.9 : 0.34) - avatar.halo.material.opacity) * Math.min(1, dt * 5);
  // 背影也看得出心情：賺到功德蹦蹦跳、嚇到人偷笑抖肩膀、香火快沒了垂頭駝背
  if (state.merit > lastMerit) merryT = 6; else if (state.merit < lastMerit) merryT = 0;
  lastMerit = state.merit; merryT = Math.max(0, merryT - dt); state.giggleT = Math.max(0, (state.giggleT || 0) - dt);
  const walk = mag > 0.05, merry = merryT > 0 && !weak, droop = weak || (state.incense < 25 && !merry) ? 1 : 0, giggle = state.giggleT > 0 && !walk && !st;
  slump += (droop - slump) * Math.min(1, dt * 3);
  const step = Math.sin(t * 9.5), bob = walk ? Math.abs(step) * (merry ? 0.17 : 0.07 - slump * 0.04) : Math.sin(t * 2.6) * 0.03 + (giggle ? Math.abs(Math.sin(t * 17)) * 0.025 : 0);
  avatar.group.visible = !state.hiding;
  // 坐著：身體縮短一點、落在椅面上；躺著：整個人放平
  const bow = Math.sin(state.bowAnimT * Math.PI), swing = walk ? step * (merry ? 0.62 : 0.42) : 0, br = Math.sin(t * 2.6);
  avatar.group.position.y = st ? (st.lie ? st.y + 0.16 : Math.max(0, st.y - 0.1)) : bob;
  avatar.body.scale.y = st && !st.lie ? (st.zen ? 0.8 : 0.9) : 1;
  avatar.body.rotation.x = st?.lie ? -Math.PI / 2 : st?.rock ? -rocker.tilt.rotation.x : bow * 0.42 + slump * 0.16;   // 模型面向前方：正值是往前彎
  avatar.spin.rotation.y = (st?.lie ? 0 : Math.PI) + (rankT > 0 && rankT < 2.4 ? (1 - Math.cos(Math.min(1, (2.4 - rankT) / 1.4) * Math.PI)) * Math.PI : 0);   // 躺著時臉朝上、頭朝床頭
  avatar.body.rotation.z = weak ? Math.sin(t * 4.5) * 0.14 : giggle ? Math.sin(t * 34) * 0.025 : walk ? step * 0.045 : 0;
  avatar.halo.visible = !st && !weak && !alive; avatar.item.visible = !st && !held && !weak && !alive;
  // 右手拿碗或雞腿，舉在身體旁邊，從背後也看得到；左手出拳
  const R = avatar.armR.rotation, L = avatar.armL.rotation, cheer = rankT > 0 && rankT < 1.7 ? Math.min(1, (1.7 - rankT) * 4, rankT * 4) : 0;
  const reachUp = held?.big ? -2.9 : -1.3;   // 大件舉過頭頂
  R.set(held ? reachUp : st ? -0.9 : -0.8 + slump * 0.35 + swing * 0.25 - bow * 0.3, 0, held || st ? 0.12 : -0.95 + slump * 0.45); R.x -= cheer * 1.5;
  L.set(held ? reachUp : st ? -0.9 : giggle ? -1.5 : -swing, 0, held || st ? -0.12 : giggle ? -0.5 : 0.16 - slump * 0.1); L.z += cheer * 2.3;
  // 揮拳：先往後扭身蓄力，再整個人往前撲出去，手臂變大
  const pt = state.punchAnimT > 0 ? 1 - state.punchAnimT : 1, ramp = (a, b) => { const k = clamp((pt - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const wind = pt < 1 ? ramp(0, 0.12) * (1 - ramp(0.12, 0.24)) : 0, jab = pt < 1 ? ramp(0.13, 0.25) * (1 - ramp(0.55, 1)) : 0;
  avatar.body.rotation.y = wind * 0.85 - jab * 0.75; lunge = st ? 0 : jab * 0.42 - wind * 0.2; avatar.armL.scale.setScalar(1 + jab * 1.1);
  if (pt < 1) {
    L.set(wind * 1.5 - jab * 1.75, 0, 0.16 + wind * 0.9 + jab * 0.25); R.x += jab * 1.3; R.z -= jab * 0.35;
    if (!st) { avatar.body.rotation.x += jab * 0.42 - wind * 0.3; avatar.group.position.y += jab * 0.16 - wind * 0.04; }
    swingLeg = jab * 0.9;
  } else swingLeg = 0;
  avatar.item.quaternion.copy(avatar.armR.quaternion).invert();
  const fold = st && !st.lie ? -1.35 : 0; avatar.footL.rotation.x = fold - swing * 1.35 + swingLeg * 0.7; avatar.footR.rotation.x = fold + swing * 1.35 - swingLeg;
  avatar.torso.scale.y = 1 + br * 0.008; avatar.head.position.y = avatar.base.head + br * 0.008 - slump * 0.02; avatar.head.rotation.z = walk ? step * 0.05 : Math.sin(t * 0.9) * 0.04;
  avatar.head.rotation.x = st?.lie ? 0 : clamp(-player.pitch * 0.35, -0.2, 0.2) + bow * 0.45 + slump * 0.3 + (giggle ? 0.16 : 0);
  avatar.head.scale.setScalar(1.42 * (1 + flashK * 0.06)); au.uTint.value.setScalar(1 + flashK * 1.6);
  if (avatar.level === 4) { avatar.aura.rotation.z = t * 0.12; avatar.ribL.rotation.set(-swing * 0.2, 0, Math.sin(t * 1.9) * 0.09 + (walk ? 0.12 : 0)); avatar.ribR.rotation.set(-swing * 0.2, 0, -Math.sin(t * 1.9 + 0.6) * 0.09 - (walk ? 0.12 : 0)); }

  // 倒地：往後躺平、手腳攤開；爬行：趴在地上，手輪流往前扒、腳往後蹬
  crawlK += ((weak && !fall ? 1 : 0) - crawlK) * (fall ? 1 : Math.min(1, dt * 6));
  fadeK = seen;
  if (fall > 0) {
    avatar.group.position.y = 0.12 * fall;
    avatar.body.rotation.set(-Math.PI / 2 * fall, 0, 0); avatar.head.rotation.set(0.12 * fall, 0, Math.sin(t * 2.2) * 0.12);
    R.set(-0.25, 0, -1.25 * fall); L.set(-0.25, 0, 1.25 * fall); avatar.footL.rotation.set(0, 0, 0.3 * fall); avatar.footR.rotation.set(0, 0, -0.3 * fall);
  } else if (crawlK > 0.01) {
    const c = Math.sin(t * 4.4) * (walk ? 1 : 0.06), k = crawlK;
    avatar.group.position.y = 0.1 * k + Math.abs(c) * 0.012;
    avatar.body.rotation.set(1.36 * k, 0, c * 0.1 * k); avatar.head.rotation.set(-0.95 * k + (walk ? 0 : 0.28), c * 0.12, 0);
    R.set(-2.75 * k + c * 0.42, 0, -0.32 * k); L.set(-2.75 * k - c * 0.42, 0, 0.32 * k);
    avatar.footL.rotation.set(c * 0.3, 0, 0.2 * k); avatar.footR.rotation.set(-c * 0.3, 0, -0.2 * k);
  } else { avatar.footL.rotation.z = avatar.footR.rotation.z = avatar.head.rotation.y = 0; }

  if (held) {
    const off = (held.big ? new THREE.Vector3(0, 1.28 + Math.sin(t * 4.5) * 0.03, -0.1) : new THREE.Vector3(0.3, 0.62 + Math.sin(t * 4.5) * 0.03, -0.55)).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
    held.mesh.position.set(player.x + off.x, off.y, player.z + off.z);
    if (isVac(held)) {   // 吸塵器貼著地面推，吸頭朝前
      held.mesh.position.y = 0;
      held.mesh.rotation.y = player.yaw;
    } else held.mesh.rotation.y += dt * 1.4;
  }
  updateThrown(dt);

  state.nearAltar = byAltar();   // 隔著牆吸不到
  if (state.nearAltar && Math.random() < dt * 2.2) absorbBurst(1, false, player);

  target = findTarget();
  renderButtons();
  setRoom(roomName(player.x, player.z));
}

let lifeShadow = null, wasIn = null, lunge = 0, swingLeg = 0;   // 揮拳時往前撲多遠、腿跨多開
let fadeK = 1, weakOn = false, lieK = 0, rankT = 0, merryT = 0, slump = 0, lastMerit = state.merit, faceK = 0;
let camDistNow = 2.9, camLast = performance.now();
const sight = Array.from({ length: 5 }, () => new THREE.Vector3());
// 對準某個人的時候，「？？？」說明框貼在他身上（胸口的問號底下）；對準東西時回到畫面中央
const pill = $('aim-pill');
let pillOn = false, pillKey = '', pillHalf = 90, fab = null;   // 說明框一半有多寬、右邊按鈕在哪裡：字或畫面大小變了才重量
function placePill() {
  document.body.classList.toggle('staring', staring());   // 正在看某個人的反應：準心和說明牌先收起來，不要擋到他
  const v = target?.kind === 'visitor' && !held && !state.hiding && !state.sitting ? target.visitor : null;
  camera.updateMatrixWorld();
  const at = v && onScreen(v, chestOf(v), 0.98);
  if (at) {
    const key = `${view.w}x${view.h}${pill.textContent}`, f = $('fabs');
    if (key !== pillKey) { pillKey = key; pillHalf = pill.offsetWidth / 2; fab = f.offsetWidth ? { x: f.offsetLeft, y0: f.offsetTop - 52, y1: f.offsetTop + f.offsetHeight + 6 } : null; }
    const y = at.y + 24, side = fab && y > fab.y0 && y < fab.y1 ? fab.x - 8 - pillHalf : view.w - 90;   // 不要壓到疾行、穿牆按鈕
    pill.style.left = `${clamp(at.x, 90, side).toFixed(1)}px`; pill.style.top = `${clamp(at.y + 24, 60, view.h - 90).toFixed(1)}px`; pill.style.bottom = 'auto';
    pillOn = true;
  } else if (pillOn) { pill.style.left = pill.style.top = pill.style.bottom = ''; pillOn = false; }
}
export function updateCamera() {
  const now = performance.now(), dt = Math.min(0.1, (now - camLast) / 1000);
  camLast = now;
  // 升級、行禮的時候鏡頭繞到正面，看得到臉；走動就馬上轉回背後
  const lying = state.downT > 0 && downStage < 2;   // 倒地時也繞到正面、拉近，對準他
  lieK = lying ? Math.min(1, lieK + dt * 2.5) : 0;
  const wantFace = lying || (!state.moving && !staring() && (rankT > 0.35 || state.bowAnimT > 0.25)) ? 1 : 0;   // 對著人行禮時要看他的反應，不看自己
  faceK += clamp(wantFace - faceK, -dt * 2.6, dt * 2.2);
  const look = player.yaw + faceK * faceK * (3 - 2 * faceK) * (Math.PI - 0.5), bx = Math.sin(look), bz = Math.cos(look);
  let camDist = 2.9;
  if (lying) camDist = 2.9 - lieK * 1.1;
  for (let d = 0.4; d <= camDist; d += 0.25) {
    if (wallAt(player.x + bx * d, player.z + bz * d, 0.2)) { camDist = Math.max(0.35, d - 0.3); break; }
  }
  // 靠牆時立刻拉近，離開牆後再慢慢退回，畫面不會跳
  camDistNow = camDist < camDistNow ? camDist : Math.min(camDist, camDistNow + 4 * dt);
  camDist = camDistNow;
  let sx = 0, sy = 0;
  if (state.shakeTime > 0) { sx = (Math.random() - 0.5) * 0.12; sy = (Math.random() - 0.5) * 0.12; }
  const maxH = insideHouse(player.x, player.z) ? HOUSE.h - 0.3 : 4.2;
  const camH = clamp(player.y + 1.25 - player.pitch * 1.3, 0.7, maxH);
  // 坐著時身體朝椅子的方向，鏡頭照樣可以轉；躺著時腳在床尾
  const st = state.sitting?.seat, off = st?.lie ? 0.5 : 0;
  // 趴著或躺著時身體長在腳的前面或後面，往回移一點，讓身體中間落在站的位置
  const mid = st ? 0 : crawlK * 0.3 - (state.downT > DOWN.back && downStage < 2 ? 0.3 : 0);
  avatar.group.position.x = player.x + (st ? Math.sin(st.yaw) * off : bx * mid - Math.sin(player.yaw) * lunge);
  avatar.group.position.z = player.z + (st ? Math.cos(st.yaw) * off : bz * mid - Math.cos(player.yaw) * lunge);
  if (fadeK <= 0.01) avatar.group.visible = false;
  avatar.group.rotation.y = st ? st.yaw : player.yaw;
  avatar.mat.uniforms.uAlpha.value = clamp((camDist - 0.45) / 0.75, 0.1, 1) * fadeK;   // 鏡頭貼近時自己變淡，不擋視線
  camera.position.set(player.x + bx * camDist + sx, camH + sy, player.z + bz * camDist);
  const ahead = 4.5 - lieK * 4.2;
  camera.lookAt(player.x - bx * ahead, Math.max(0.3, player.y + 0.15 + player.pitch * 3) * (1 - lieK) + 0.42 * lieK, player.z - bz * ahead);
  // 直式手機貼牆時，兩雙腳也要完整入鏡，才看得到影子。
  const zoom = state.intro === 'look' ? Math.min(1, camera.aspect * 1.3) : 1;
  if (camera.zoom !== zoom) { camera.zoom = zoom; camera.updateProjectionMatrix(); }
  // 鏡頭與地基主之間的東西淡出：看頭、腳、左右肩，以及鏡頭高度的正前方
  sight[0].set(player.x, 0.8, player.z);
  sight[1].set(player.x, 0.15, player.z);
  sight[2].set(player.x + bz * 0.4, 0.7, player.z - bx * 0.4);
  sight[3].set(player.x - bz * 0.4, 0.7, player.z + bx * 0.4);
  sight[4].set(player.x, camH, player.z);
  fadeOccluders(camera.position, sight, dt);
  placeGoal();
  placePill();
}

hooks.release = p => { if (held === p) dropHeld(true); };
