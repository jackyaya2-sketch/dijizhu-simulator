// 颱風夜：風雨、閃電、停電，還有在門外敲門的人。
// 天氣的部分（stormOn / stormOff）主線也會用；敲門是平常的颱風夜才有。
import { THREE, state, player, SFX, stormSound, rand, pick, addHaunt, addIncense, addMerit, hooks, ownerSees } from './core.js';
import { scene, camera, HOUSE, insideHouse, setStorm, strike, stormLevel, setPower, flickerRoom } from './world.js';
import { owner, ownerGoTo, ownerAt, say, banish, spawnVisitor, stillHere, go, wait, follow, leave, resetTasks, FOREVER, reveal, judged, speak } from './visitors.js';
import { toast, banner } from './ui.js';
import { T } from './i18n.js';
import { IDENT } from './people.js';
import { gaze } from './gaze.js';

// ---------- 雨 ----------
const N = 900, rain = (() => {
  const g = new THREE.BufferGeometry(), a = new Float32Array(N * 2 * 4);
  for (let i = 0; i < N; i++) { const s = [Math.random(), Math.random(), Math.random()]; for (let j = 0; j < 2; j++) a.set([...s, j], (i * 2 + j) * 4); }
  g.setAttribute('position', new THREE.BufferAttribute(a, 4));
  const m = new THREE.RawShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uK: { value: 0 }, uB: { value: new THREE.Vector4(HOUSE.x0 - 0.3, HOUSE.x1 + 0.3, HOUSE.z0 - 0.3, HOUSE.z1 + 0.3) } },
    // 每一滴雨在鏡頭四周的方塊裡循環落下；落在屋子範圍內的藏起來，屋裡不會下雨
    vertexShader: `attribute vec4 position; uniform mat4 viewMatrix, projectionMatrix; uniform float uT, uK; uniform vec3 uC; uniform vec4 uB; varying float vA;
      void main() {
        vec3 box = vec3(22.0, 11.0, 22.0), v = vec3(7.0, -19.0, 2.5) * (0.85 + position.x * 0.3), p = position.xyz * box + v * uT;
        p = mod(p - uC + box * 0.5, box) + uC - box * 0.5; p.y = mod(p.y, box.y);
        float house = step(uB.x, p.x) * step(p.x, uB.y) * step(uB.z, p.z) * step(p.z, uB.w) * step(p.y, 5.2);
        vA = (position.w < 0.5 ? 0.5 : 0.0) * uK * step(position.z, uK);
        p += normalize(v) * position.w * -0.62;
        gl_Position = house > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: 'precision mediump float; varying float vA; void main() { gl_FragColor = vec4(0.72, 0.82, 0.95, vA); }',
  });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.visible = false; l.renderOrder = 7; scene.add(l);
  return l;
})();

// ---------- 天氣 ----------
let boltT = 6, thunderT = -1, rumble = 0, sound = 0;
export function stormOn(now = false) { state.storm = true; setStorm(true, now); boltT = rand(3, 6); }
export function stormOff() { state.storm = false; setStorm(false); setPower(true); }
export function lightning(k = 1) {
  strike(k); thunderT = 0.35; rumble = k;
  hooks.flash(insideHouse(player.x, player.z) ? 'rgba(200,215,255,0.16)' : 'rgba(215,228,255,0.34)');
}
function weather(dt, t) {
  const k = stormLevel();
  rain.visible = k > 0.02;
  if (rain.visible) { const u = rain.material.uniforms; u.uT.value = t % 600; u.uC.value.copy(camera.position); u.uK.value = k; }
  sound -= dt;
  if (sound <= 0) { sound = 0.25; stormSound(k * (insideHouse(player.x, player.z) ? 0.5 : 1)); }
  if (thunderT > 0 && (thunderT -= dt) <= 0) { SFX.thunder(); if (rumble > 0.8) state.shakeTime = Math.max(state.shakeTime, 0.2); }
  if (state.storm && (boltT -= dt) <= 0) { boltT = rand(7, 16); lightning(rand(0.6, 1)); }
}

// ====================================================================
// 有人敲門：看清楚他是誰，再回答主人能不能開
// ====================================================================
const GUESTS = {
  // 活人：有影子，看不見你
  human: { type: 'neighbor', barks: ['有人在嗎？雨好大！', '機車拋錨了…', '借我躲一下雨好嗎？'] },
  // 孤魂：沒有影子，會看你，說的是冷
  ghost: { type: 'wander', barks: ['有人在嗎…', '好冷…雨好大…', '讓我進去坐一下就好…'] },
  // 惡鬼：沒有影子，會看你，一直催你開門
  evil: { type: 'evil', barks: ['開門…快點開門…', '我知道你們在裡面…', '嘻…'] },
};
let knock = null;   // { v, kind, step, t }
const DOOR = { x: 9, z: -10.6 };

function newKnock() {
  const kind = pick(typhoon.left.length ? typhoon.left : ['human', 'ghost', 'evil']);
  typhoon.left = typhoon.left.filter(k => k !== kind);
  const g = GUESTS[kind], v = spawnVisitor(g.type);
  v.tasks = []; v.task = null; v.wish = v.wish || 'home';
  v.mesh.position.set(DOOR.x + rand(-0.3, 0.3), 0, DOOR.z);
  v.idleBarks = g.barks; v.stranger = kind;
  resetTasks(v, wait(FOREVER, { face: { x: 9, z: -8 } }));
  v.onTalk = v.onBow = x => (x.cls === 'spirit' ? say(x, g.barks) : null);
  v.onHit = x => { gone(kind === 'evil' ? 'no' : 'hit'); banish(x, kind === 'evil' ? '…算你狠。' : '為什麼…'); };
  knock = { v, kind, step: 'come', t: 0 };
  SFX.knock(3);
  toast('🚪 叩、叩、叩。這種天氣，有人在敲大門');
  say(owner, pick(['這種天氣…誰啊？', '有人敲門？']));
  ownerGoTo('door', 60);
}
function ask() {
  const { v, kind } = knock;
  const ok = hooks.oracle({
    t: 28, q: '主人問：外面有人敲門。地基主，門可以開嗎？', ask: '地基主…我該開門嗎？', who: v,
    yes: () => { say(owner, '好，我開門。'); knock.step = 'open'; knock.t = 0; ownerGoTo('door', 60); },
    no: () => { say(owner, '…對不起，我不敢開。'); gone('no'); },
    none: () => { const y = Math.random() < 0.5; say(owner, y ? '不管了，先讓人家進來再說。' : '還是不要好了…'); gone(y ? 'yes' : 'no'); },
    wrong: () => { const y = kind === 'evil'; say(owner, y ? '外面雨那麼大，先讓人家進來。' : '還是不要開好了，怪可怕的…'); gone(y ? 'yes' : 'no'); },   // 主人自己猜，一定猜錯
  });
  if (ok) { knock.step = 'ask'; toast('👀 穿過大門出去看看：他有沒有影子？會不會看你？'); }
  return ok;
}
function gone(how) {
  const { v, kind } = knock;
  knock = null; typhoon.n++; typhoon.t = rand(24, 34);
  v.onTalk = v.onBow = v.onHit = null;
  owner.awakeSpot = 'sofa'; owner.wanderT = 40;
  if (!stillHere(v)) return;
  if (how === 'hit') { addMerit(-3); toast('👋 他只是想躲雨…（功德-3）'); return; }
  gaze([v], () => settle(v, kind, how === 'yes'));
}
// 門外那個人聽到答案以後的反應
function settle(v, kind, open) {
  if (open) {
    if (kind === 'human') {
      reveal(v, '他只是來躲雨的人', 'good', '主人泡了熱茶給他　香火 +8　功德 +6');
      addIncense(8); addMerit(6); judged(v, true);
      resetTasks(v, go({ x: 9, z: -6.4 }), wait(1.5, { bark: '謝謝！真的得救了' }), go({ x: 2.4, z: -3.6 }), wait(16, { barks: ['雨下成這樣…', '這茶好暖', '你們家感覺好安心'] }), leave({ bark: '雨小一點了，謝謝你們' }));
    } else if (kind === 'ghost') {
      reveal(v, '他不是人，但他只是冷', 'holy', '有人替他開了門　功德 +9　香火 +3');
      addMerit(9); addIncense(3); judged(v, true);
      resetTasks(v, go({ x: 7.4, z: -5.4 }), wait(FOREVER, { pose: 'bow' }));
      speak(v, ['…門開了。', '走了好久，第一次有人開門。', '謝謝，我不冷了。'], () => { SFX.ascend(); v.ascend = 1.6; });
    } else {
      banner('主人放錯人進來了！', 'bad', T`那個東西一進門就笑了　鬧鬼 +${addHaunt(8)}　香火 -5`);
      addIncense(-5); judged(v, false);
      flickerRoom(null, 0.8);
      v.idleBarks = IDENT.evil.barks.idle; v.hp = v.maxHp = 300;
      resetTasks(v, follow(() => (owner.visible ? owner.mesh.position : null), { dist: 1.6 }));
    }
    return;
  }
  if (kind === 'evil') {
    reveal(v, '沒開門是對的！', 'good', '門外的東西抓了抓門板，走了　功德 +7');
    addMerit(7); judged(v, true); banish(v, '…嘖。');
  } else if (kind === 'human') {
    reveal(v, '他是真的來躲雨的…', 'bad', '他淋著雨走了　功德 -8　香火 -3');
    addMerit(-8); addIncense(-3); judged(v, false); banish(v); resetTasks(v, leave({ bark: '…沒人在嗎。' }));
  } else {
    reveal(v, '門外沒有聲音了', 'neutral', '早上，門口只剩一灘水　功德 -5');
    addMerit(-5); judged(v, false); banish(v, '……又是這樣。');
  }
}

// ---------- 平常的颱風夜 ----------
// state.typhoon：{ day 哪一天, on 風雨開始了, dark 停過電了 }；last＝上一次颱風是第幾天
const typhoon = { n: 0, t: 20, left: [] };
export function stormDawn() {
  if (state.typhoon) { state.typhoon = null; if (!state.story.scene) stormOff(); }
  const since = state.dayCount - (state.lastStorm || 1);
  if (state.dayCount < 4 || since < 5 || state.lore.festival || state.story.ch < 6) return null;   // 主線第四章自己有一場颱風
  if (since < 9 && Math.random() > 0.4) return null;
  state.typhoon = { day: state.dayCount, on: false, dark: false }; state.lastStorm = state.dayCount;
  return () => banner('🌀 颱風警報', 'bad', '今晚颱風登陸，會停電，也會有人來敲門');
}
export function stormTick(dt, t) {
  weather(dt, t);
  const p = state.typhoon, m = state.minutes;
  if (!p || state.lockIn || state.story.scene) return;
  const late = m >= 1080 || (m < 330 && state.dayCount > p.day);
  if (!p.on && late) { p.on = true; stormOn(); typhoon.n = 0; typhoon.t = 16; typhoon.left = ['human', 'ghost', 'evil']; toast('🌀 風雨來了，門窗都在抖'); }
  if (p.on && !p.dark && m >= 1170) { p.dark = true; setPower(false); toast('🕯️ 停電了，只剩神明桌上的蠟燭'); if (ownerSees()) say(owner, '停電了！？'); }
  if (p.on && !late) { state.typhoon = null; stormOff(); toast('🌤️ 風雨停了，電也來了'); return; }
  if (!p.dark) return;
  if (!knock) {
    if (typhoon.n < 3 && ownerSees() && !state.lore.oracle && !state.tao.active && owner.goal !== 'bath' && (typhoon.t -= dt) <= 0) newKnock();
    return;
  }
  knock.t += dt;
  if (!stillHere(knock.v)) { knock = null; typhoon.t = 20; return; }
  if (!ownerSees()) { banish(knock.v); knock = null; return; }   // 主人睡了，沒人應門
  if (knock.step === 'come' && (ownerAt('door') || knock.t > 14) && !ask()) knock.t = 6;
  if (knock.step === 'open') { if (ownerAt('door') || knock.t > 14) gone('yes'); return; }   // 走回大門才開
  if (knock.step === 'ask' && !state.lore.oracle) { banish(knock.v); knock = null; typhoon.t = 20; }
}
hooks.bar = (old => () => (knock?.step === 'ask' ? ['🚪 有人敲門：出去看清楚，再擲筊回答主人', ''] : old()))(hooks.bar);
window.__storm = { only: k => { typhoon.left = [k]; typhoon.n = 0; typhoon.t = 0; knock = null; }, on: stormOn, off: stormOff, lightning, knock: () => { state.typhoon = { day: state.dayCount, on: true, dark: true }; typhoon.t = 0; typhoon.n = 0; typhoon.left = ['human', 'ghost', 'evil']; stormOn(true); setPower(false); } };
