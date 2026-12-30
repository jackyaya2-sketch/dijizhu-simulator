// 核心：共用狀態、數值規則、時鐘、音效。其他模組都從這裡取用。
import * as THREE from '../lib/three.module.js';
import { T, tr } from './i18n.js';
export { THREE };

// ---------- 小工具 ----------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export function lerpAngle(a, b, k) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

// ---------- 音效（大多是程式直接合成；敲門、開門、嘎吱、鑼、尖叫、吼聲、貓哈氣、道士搖鈴用真的錄音） ----------
let audioCtx = null;
// on＝音效、music＝背景音樂，各自可以關，下次打開還記得
export const audio = { on: true, music: true };
try { Object.assign(audio, JSON.parse(localStorage.getItem('sound'))); } catch { /* 有些瀏覽器不給存 */ }
export function setAudio(o) { Object.assign(audio, o); try { localStorage.setItem('sound', JSON.stringify(audio)); } catch { /* 同上 */ } }
export function soundCtx(make = true) {
  if (!audioCtx && make) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { audioCtx = new AC(); loadClips(); } }
  return audioCtx;
}
function beep(freq, dur = 0.12, type = 'sine', vol = 0.06, slide = null) {
  if (!audio.on) return;
  if (!soundCtx()) return;
  if (audioCtx.state === 'suspended' && !document.hidden) audioCtx.resume().catch(() => {});
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, now);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, now + dur);
  g.gain.setValueAtTime(0.001, now);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0012, vol), now + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(g); g.connect(audioCtx.destination);
  osc.start(now); osc.stop(now + dur + 0.02);
}
const later = (ms, fn) => setTimeout(fn, ms);
// 真的錄音：全部接在 assets/sfx.mp3 一個檔裡，[從第幾秒, 多長, 多大聲]。還沒下載好、或下載失敗，就先用合成的
const CLIPS = {
  knock: [0.2, 0.292, 0.228], door: [0.642, 0.563, 0.033], creak: [1.355, 3.034, 0.016], gong: [4.539, 1.777, 0.2],
  scream: [6.466, 1.02, 0.069], screech: [7.636, 1.173, 0.107], roar: [8.959, 0.596, 0.159], hiss: [9.705, 0.83, 0.036], taobell: [10.685, 2.400, 0.075],
};
const FIRST = 0.2156;   // 第一聲敲門的位置。各家瀏覽器解壓縮後會差一點點，用它對準
let clips = null, shift = 0;
function loadClips() {
  if (clips !== null || !audioCtx) return;
  clips = false;
  fetch(`./assets/sfx.mp3${new URL(import.meta.url).search}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then(b => new Promise((ok, no) => audioCtx.decodeAudioData(b, ok, no)))
    .then(b => { shift = b.getChannelData(0).findIndex(v => Math.abs(v) > 0.1) / b.sampleRate - FIRST; clips = b; })
    .catch(() => setTimeout(() => { clips = null; }, 8000));
}
function clip(name, rate = 1, wait = 0) {   // 有播（或關了音效）就回傳 true
  if (!audio.on) return true;
  if (!soundCtx() || !clips) { loadClips(); return false; }
  if (audioCtx.state === 'suspended' && !document.hidden) audioCtx.resume().catch(() => {});
  const [at, len, vol] = CLIPS[name], s = audioCtx.createBufferSource(), g = audioCtx.createGain();
  s.buffer = clips; s.playbackRate.value = rate; g.gain.value = vol;
  s.connect(g); g.connect(audioCtx.destination); s.start(audioCtx.currentTime + wait, Math.max(0, at + shift), len);
  return true;
}
const near = (k = 0.05) => 1 - k + Math.random() * k * 2;   // 每次高低差一點點，才不會每聲都一樣
// 沙沙的雜訊：打雷、風雨聲用。freq＝濾掉多少高音，to＝慢慢滑到多低
let hush = null, gale = null;
function noiseBuf() {
  if (hush) return hush;
  hush = audioCtx.createBuffer(1, audioCtx.sampleRate * 3, audioCtx.sampleRate);
  const d = hush.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return hush;
}
function noise(dur, freq, vol, to = freq) {
  if (!audio.on || !audioCtx) return;
  const now = audioCtx.currentTime, s = audioCtx.createBufferSource(), f = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
  s.buffer = noiseBuf(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq, now); f.frequency.exponentialRampToValueAtTime(to, now + dur);
  g.gain.setValueAtTime(0.001, now); g.gain.exponentialRampToValueAtTime(vol, now + 0.05); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
  s.connect(f); f.connect(g); g.connect(audioCtx.destination); s.start(now, Math.random()); s.stop(now + dur + 0.05);
}
// 颱風的風雨聲：一直響，k＝多大聲（0 停掉）。關靜音時跟著安靜
export function stormSound(k) {
  if (!audioCtx) return;
  if (!gale) {
    if (k <= 0) return;
    const mk = (type, freq, q) => { const s = audioCtx.createBufferSource(), f = audioCtx.createBiquadFilter(), g = audioCtx.createGain(); s.buffer = noiseBuf(); s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(audioCtx.destination); s.start(); return { s, f, g }; };
    gale = { rain: mk('highpass', 1900, 0.4), wind: mk('bandpass', 320, 1.4), t: 0 };
  }
  const now = audioCtx.currentTime, v = audio.on ? k : 0;
  gale.rain.g.gain.setTargetAtTime(v * 0.045, now, 0.4);
  gale.wind.g.gain.setTargetAtTime(v * (0.1 + 0.07 * Math.sin(now * 0.7) + 0.04 * Math.sin(now * 1.9)), now, 0.5);
  gale.wind.f.frequency.setTargetAtTime(300 + 170 * Math.sin(now * 0.43), now, 0.5);
}
const PHRASES = [[0, 1, 2, 4], [4, 2, 1, 0], [2, 4, 5, 4], [1, 2, 0, 0]];
let pianoAt = 0;
export const SFX = {
  incense: () => { beep(660, 0.15, 'sine', 0.06); later(80, () => beep(880, 0.2, 'sine', 0.05)); },
  phase: () => beep(320, 0.22, 'sine', 0.05, 540),
  scare: () => beep(170, 0.3, 'sawtooth', 0.07, 65),
  good: () => { beep(523, 0.1, 'triangle', 0.06); later(85, () => beep(784, 0.18, 'triangle', 0.06)); },
  bad: () => beep(190, 0.25, 'square', 0.05, 110),
  bump: () => beep(105, 0.07, 'triangle', 0.045, 70),
  pickup: () => beep(420, 0.11, 'sine', 0.055, 680),
  throw: () => beep(260, 0.18, 'triangle', 0.06, 520),
  clatter: () => { beep(180, 0.08, 'square', 0.045, 95); later(65, () => beep(140, 0.1, 'triangle', 0.035, 80)); },
  ward: () => { beep(520, 0.26, 'sine', 0.06, 780); later(110, () => beep(780, 0.32, 'triangle', 0.05, 1040)); },
  manifest: () => { beep(130, 0.36, 'sawtooth', 0.08, 48); later(80, () => beep(210, 0.24, 'square', 0.05, 90)); },
  punch: () => { beep(240, 0.16, 'sawtooth', 0.045, 760); later(90, () => beep(150, 0.12, 'triangle', 0.085, 52)); },
  hit: () => beep(115, 0.14, 'sawtooth', 0.08, 45),
  infuse: () => { beep(740, 0.16, 'sine', 0.06, 1180); later(90, () => beep(1180, 0.2, 'triangle', 0.05, 1480)); },
  drum: () => { beep(68, 0.42, 'sawtooth', 0.11, 32); later(180, () => beep(55, 0.45, 'square', 0.08, 28)); },
  bell: () => { beep(988, 0.32, 'sine', 0.07); later(260, () => beep(784, 0.5, 'sine', 0.07)); },
  // 道士搖的銅鈴（bell 是門鈴和電話）
  taobell: () => clip('taobell', near(0.02)) || SFX.bell(),
  // 風鈴：有訪客進到屋裡
  arrive: () => [1568, 2093, 1760, 2637].forEach((f, i) => later(i * 110, () => beep(f, 0.7, 'sine', 0.075))),
  light: on => beep(on ? 900 : 600, 0.05, 'square', 0.06, on ? 1300 : 300),
  door: () => clip('door', near()) || beep(240, 0.09, 'triangle', 0.035, 170),
  step: vol => beep(95 + Math.random() * 30, 0.045, 'triangle', vol, 60),
  type: () => beep(1250 + Math.random() * 250, 0.018, 'square', 0.012),
  reveal: () => { beep(196, 0.5, 'triangle', 0.09, 98); later(40, () => beep(392, 0.42, 'sine', 0.05)); },
  // 磬：電視播到最高級的留言時輕輕敲一聲
  blessing: () => { beep(1175, 1.6, 'sine', 0.035); later(30, () => beep(1762, 1.1, 'sine', 0.015)); },
  holy: () => { beep(523, 0.3, 'sine', 0.06); later(120, () => beep(659, 0.3, 'sine', 0.06)); later(240, () => beep(784, 0.5, 'sine', 0.07)); },
  ascend: () => { beep(440, 0.5, 'sine', 0.05, 880); later(200, () => beep(660, 0.6, 'sine', 0.04, 1320)); },
  hiss: () => clip('hiss', near(0.08)) || beep(2400, 0.22, 'sawtooth', 0.02, 1500),
  vacuum: () => { beep(110, 0.9, 'sawtooth', 0.05, 190); beep(330, 0.9, 'triangle', 0.03, 420); },
  tv: () => beep(900, 0.08, 'square', 0.03, 300),
  // 主人睡著後，黑暗中偶爾傳來的聲音：木頭嘎吱、遠處的低鳴、滴水
  splash: () => { beep(700, 0.16, 'sawtooth', 0.022, 240); later(70, () => beep(950, 0.22, 'triangle', 0.03, 300)); later(170, () => beep(420, 0.2, 'sine', 0.03, 900)); },
  scratch: () => beep(1900 + Math.random() * 900, 0.07, 'sawtooth', 0.022, 700),
  growl: () => { beep(150, 0.9, 'sawtooth', 0.03, 230); },
  // 惡靈現形：低沉的轟鳴，加上往上竄的尖叫
  dread: () => { beep(58, 1.8, 'sawtooth', 0.11, 34); beep(233, 1.1, 'sawtooth', 0.035, 247); beep(311, 1.1, 'square', 0.02, 294); later(120, () => beep(500, 0.9, 'sawtooth', 0.045, 1750)); later(560, () => beep(1700, 0.8, 'sawtooth', 0.03, 260)); },
  shriek: (who = 'screech') => { if (clip(who, near())) return; beep(1500, 0.9, 'sawtooth', 0.045, 160); later(60, () => beep(980, 0.9, 'square', 0.02, 90)); },
  // 大師兄的雷法：蓄力時越來越尖的嗡鳴、打下來的炸裂聲
  charge: () => { beep(120, 1.2, 'sawtooth', 0.045, 760); beep(240, 1.2, 'triangle', 0.05, 1500); },
  bolt: () => { noise(0.5, 5200, 0.34, 500); beep(1400, 0.22, 'square', 0.06, 90); later(70, () => { noise(1.5, 700, 0.24, 70); beep(60, 0.9, 'sawtooth', 0.1, 28); }); },
  smash: () => { beep(95, 0.24, 'square', 0.1, 36); beep(480, 0.09, 'sawtooth', 0.06, 90); },
  creak: () => { if (clip('creak', near(0.12))) return; beep(190, 0.5, 'sawtooth', 0.016, 128); later(420, () => beep(150, 0.7, 'sawtooth', 0.014, 230)); },
  moan: () => { beep(82, 2.6, 'sine', 0.05, 61); later(300, () => beep(123, 2.2, 'triangle', 0.018, 98)); },
  drip: () => { beep(1480, 0.07, 'sine', 0.035, 760); later(900, () => beep(1320, 0.07, 'sine', 0.025, 700)); },
  // 主線、強敵、颱風夜
  knock: (n = 3) => { for (let i = 0; i < n; i++) later(i * 420, () => { if (clip('knock', near(0.03))) return; beep(150, 0.1, 'square', 0.11, 78); beep(92, 0.13, 'triangle', 0.12, 58); }); },
  thunder: () => { noise(2.6, 900, 0.32, 70); later(90, () => beep(46, 1.9, 'sawtooth', 0.1, 26)); },
  // fury：阿蘭生氣，她是姊姊，不用怪物的吼聲
  roar: () => clip('roar', near()) || SFX.fury(),
  fury: () => { beep(120, 0.9, 'sawtooth', 0.12, 52); beep(170, 0.8, 'square', 0.05, 70); noise(0.8, 700, 0.12, 260); },
  giggle: () => [980, 1240, 1050, 1390].forEach((f, i) => later(i * 90, () => beep(f, 0.08, 'triangle', 0.05, f * 1.2))),
  clang: () => { if (clip('gong')) return; beep(620, 0.5, 'square', 0.05, 580); beep(933, 0.6, 'triangle', 0.06, 900); },
  power: () => { beep(130, 0.7, 'sawtooth', 0.06, 32); later(120, () => beep(90, 0.4, 'square', 0.04, 30)); },
  chapter: () => { beep(110, 2.4, 'sine', 0.09, 104); [392, 466, 440, 349].forEach((f, i) => later(300 + i * 380, () => beep(f, 1.1, 'sine', 0.05))); },
  flush: () => { beep(900, 0.9, 'sawtooth', 0.03, 180); later(250, () => beep(300, 1.1, 'triangle', 0.035, 90)); },
  // 鋼琴：每次彈下一小句，四句輪流
  piano: () => {
    const notes = [523, 587, 659, 784, 880, 1047], phrase = PHRASES[pianoAt++ % PHRASES.length];
    phrase.forEach((n, i) => later(i * 200, () => beep(notes[n], 0.5, 'triangle', 0.07)));
  },
};

// ---------- UI 掛鉤（由 ui.js 填入，避免循環相依） ----------
export const hooks = {
  toast() {}, banner() {}, hud() {}, flash() {}, gameOver() {}, noise() {},
  // 以下由 lore.js 填入：升階、補拜提醒、擲筊、主人搬走、出場權重
  rankUp() {}, remind() { return false; }, oracle() { return false; }, moveOut() { hooks.gameOver('haunt'); }, weight() { return 1; },
  charm() {}, charmOut() {}, reno() {}, renoEnd() {},
  scatter() {}, weaken() {},   // player.js 填入：被打散倒地、變虛弱
  priestNear() { return false; },   // taoist.js 填入：這個位置離道士太近
  chased() { return false; }, heard() { return []; }, bothered() { return []; },   // 道士正在追你；這個聲音會引來哪些道士、會吵到哪個魔神仔
  fallen() { return false; },   // story.js 填入：和阿蘭對打時被打倒，不用倒地爬回矮桌
  elder() {},   // story.js 填入：土地公現身說幾句話
  storyNight() { return false; }, storyStay() { return false; }, storyOn() { return false; },   // story.js 填入：今晚有主線要演；演完天才會亮；主線還沒結束的晚上
  storyMood() { return ''; },   // story.js 填入：主線現在該放哪一首音樂（'' 照平常）
  storyPage() { return null; },   // story.js 填入：手札的「主線」分頁
  skipTo() { return 0; }, jumpTo() {},   // story.js 填入：快轉鍵直接跳到幾點（0＝照平常）；main.js 填入：時間直接走到幾點
  goal() { return null; },   // drowned.js 填入：畫面上的箭頭要指到哪裡
  firstTarget() { return null; }, firstNear() { return false; },
  release() {},   // player.js 填入：手上拿著的東西要消失時先放開
  // 強敵、能力、主線、颱風、隨機故事（foes / powers / story / storm / tales 填入）
  foeHit() {}, loud() {}, powerUp() {}, moved() {}, stove() { return null; }, startle() { return false; },
  foeChase() {}, foeOk() { return false; }, entered() {}, bar() { return null; }, memento() {}, dream() { return false; },
};

// ---------- 位階：功德滿了升階，掉太多會降階 ----------
// 掉到門檻以下 DEMOTE 點才降，免得剛升上去、扣個幾點就上上下下
export const DEMOTE = 20;
export const RANKS = [
  { at: 0, title: '見習地基主' },
  { at: 150, title: '地基主' },
  { at: 420, title: '資深地基主' },
  { at: 840, title: '鎮宅地基主' },
  { at: 1500, title: '護宅正神' },
];

export const WEEKDAYS = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'];

export const state = {
  book: { wishes: 0, blocks: 0, sent: 0, seen: {} },
  intro: null, leftGhost: false, walkTo: false,
  nightStart: null, nightGift: null, firstWatch: null, relitChapter: 0,
  thankIncense: false, wardSeconds: 0, stolenSmoke: 0, wardBlocks: 0, wardRecovered: 0, wardPrompt: 0, wardHits: 0,
  // 四項數值
  mana: 70, maxMana: 100, // 神力：所有行動的資源
  incense: 60,            // 香火：主人的信仰。決定神力回復量，歸零＝香火斷絕
  haunt: 8,               // 鬧鬼：到 100 主人搬家
  merit: 0, rank: 0, topRank: 0,      // 功德：滿了升位階、掉太多降位階；topRank＝到過的最高位階

  dayIdx: 0, minutes: 15 * 60 + 50, dayCount: 1, isNight: false, bedtime: false,   // bedtime：主人睡著了，全屋關燈
  owner: { status: 'awake', home: true },

  phasing: false, sprinting: false,
  punchCd: 0, punchAnimT: 0, bowAnimT: 0,
  hitsTaken: 0, downT: 0, weakTimer: 0,   // downT：倒地到重新出現的動畫；weakTimer：大於 0 就只能用爬的
  toAltar: false,   // 被打倒的：不看時間，爬到矮桌才恢復
   manifestTimer: 0, manifestSeenByOwner: false,
  worshipReady: true, catLeft: 3, nearAltar: false,
  tvOn: true, tvBackT: 0, tvOddT: 0, tvWatch: null, pcOn: false, readLeft: 3,
  streak: 0,   // 連續幾次沒看走眼
  sitting: null, companyLeft: 1, shrineLeft: 1, wardLeft: 3,   // 坐著的那張椅子；今天還能陪主人、向神明請安幾次

  visitors: [], nextVid: 1, spawnT: 6, spawnCount: 0,
  quests: [],
  codex: {},
  daily: { right: 0, wrong: 0, wishes: 0, merit: 0 },

  // 道士：pending＝已經打電話、還沒到；active＝正在屋裡的是第幾級；done＝今天來過的級別
  tao: { pending: null, active: 0, done: {}, last: null,   // last：上次請道士是哪一級、第幾天
    sealed: false, watched: false },
  hiding: null, stunT: 0, moving: false,

  // 民俗內容：節日、春聯、符包、補拜提醒、托夢、身世、歷任屋主、供品、擲筊
  lore: {
    festival: null, couplets: 0, charm: null, remind: null, dreamUsed: false, guard: false,
    memories: [], ownerNo: 1, moved: 0, profile: 'office', offering: { name: '雞腿便當', k: 1 },
    oracle: null, askedMeal: false, stoveLeft: 3, maxV: 3, spawnK: 1,
  },

  powers: {}, powerNo: 0, powerBonus: 0,   // 選過的能力和各幾級；功德門檻選過幾次；額外送的還有幾次沒選
  doll: true,   // 替身紙人：今天還沒用掉
  foes: {}, foeDay: 0,      // 各種強敵打贏幾次；上一次有強敵來是第幾天
  blackout: false, storm: false,   // 停電、颱風
  story: { ch: 0, step: 0, day: 0, ending: null, offered: false, asked: {} },   // 主線：第幾章、第幾步、這一章從第幾天開始
  tales: { cur: null, done: 0, relics: [], today: null, used: [] },             // 隨機故事、收集到的老物件、今天的事
  lockIn: null,   // 主線的夢裡：'out' ＝ 進不了屋子
  chill: 0,       // 夢裡越來越冷，走得越來越慢（0~1）
  typhoon: null, lastStorm: 0,   // 平常的颱風夜（storm.js）

  inviteUsed: false, inviteDay: 0, pcAskDay: 0,   // 邀請好友讓鬧鬼歸零：用過沒、哪天問過；電腦的分享哪天問過

  shakeTime: 0, lastBumpAt: 0,
  movingOut: false, gameOver: false, paused: false,
};

export const player = { x: 2.15, z: 12.6, yaw: 0.7, pitch: -0.05, y: 0.75 };

// ---------- 數值規則 ----------
export const power = id => state.powers[id] || 0;
export const PUNCH_MANA = 3;   // 每揮一拳要的神力，沒打中也算
// 位階＝戰力。惡靈體力 240：見習要打 24 拳（還沒打完自己先倒），地基主 15 拳剛好拚得過，資深 10 拳，鎮宅 6 拳，正神 4 拳
export const PUNCH = [10, 16, 26, 40, 60];   // 每一拳的傷害
export const GUARD = [30, 36, 44, 54, 66];   // 挨多少傷害才會被打倒（每秒消退 1）
export const EVIL_HP = 240, EVIL_HIT = 10;
export function punchDamage() { return Math.round(PUNCH[state.rank] * (1 + 0.3 * power('fist'))); }
export const guardMax = () => GUARD[state.rank];
export const punchesFor = hp => Math.max(1, Math.ceil(hp / punchDamage()));
// 功德每到一個門檻就能選一個新能力；升階的那幾次剛好也在裡面
export const POWER_AT = [60, 150, 270, 420, 615, 840, 1140, 1500];
export const nextPower = () => POWER_AT[state.powerNo] ?? 1500 + (state.powerNo - POWER_AT.length + 1) * 375;

export function gainMana(n) {
  state.mana = clamp(state.mana + n, 0, state.maxMana);
}
export function spendMana(n) {
  if (state.mana < n) { SFX.bad(); hooks.toast(T`神力不足（需 ${n}）`); return false; }
  state.mana -= n;
  hooks.hud();
  return true;
}
// 各任屋主的作息與膽量
export const PROFILES = {
  office: { name: '上班族', hauntK: 1, note: '白天上班，晚上十一點睡。' },
  night: { name: '夜貓族', hauntK: 1, note: '白天睡覺，整夜醒著。半夜做什麼他都看得到。' },
  family: { name: '小家庭', hauntK: 1.25, note: '在家時間長、膽子小，親友和小孩常來。' },
  student: { name: '租屋學生', hauntK: 0.7, note: '不太信邪，但也不太拜拜，香火要自己想辦法。' },
};
// 增加時依這一任屋主的膽量調整，取整數；回傳實際加了多少，給畫面上的文字用
export function addHaunt(n) {
  if (n > 0) n = Math.max(1, Math.round(n * PROFILES[state.lore.profile].hauntK * (1 - 0.18 * power('calm'))));
  state.haunt = clamp(state.haunt + n, 0, 100);
  hooks.hud();
  return n;
}
// 主人換日是在午夜，香火的結算是早上六點。快轉到傍晚不算另一天。
export const homeDay = () => state.dayCount - (state.minutes < 360 ? 1 : 0);
export const secondDay = () => homeDay() === 2;
export const WARD_RECOVERY = 5;
export const WARD_TIME = 60;
// 讀完草鞋到颱風開戰前，還能自己到神明桌續一次香。重選結局不會重設。
export const canRelight = () => state.story.ch >= 1 && state.story.ch <= 4 && state.relitChapter < state.story.ch && !state.story.scene && !state.lockIn && !state.movingOut && state.incense > 0 && state.incense <= 25;
// 只在主線對決處理阿蘭的寒氣，不改一般的香火結算與通關後的再戰。
export const ownerGuardsEmber = () => state.incense === 1 && ['ch4', 'ch5'].includes(state.story.scene);
export function addIncense(n) {
  state.incense = clamp(state.incense + n, 0, 100);
  if (n < 0 && state.nightGift === 'guard' && state.incense <= 25) {
    state.nightGift = null;
    state.incense += 30;
    SFX.holy(); hooks.toast('🕯️ 護香符亮了！香火 +30。');
  }
  // 第一次清晨前完成過心願，受過幫忙的訪客就留下一炷香。先救急，再判斷結束。
  if (n <= 0 && state.thankIncense && secondDay() && !state.gameOver && state.incense <= 12) {
    state.thankIncense = false;
    state.incense += 25;
    window.track?.milestone?.('blessing');
    SFX.holy(); hooks.toast('🕯️「這次換我幫你！」平安香亮了，香火 +25。');
  }
  hooks.hud();
  if (state.incense <= 0 && !state.gameOver) {
    window.track?.milestone?.('empty');
    hooks.gameOver('incense');
  }
}
export function addMerit(n) {
  const before = state.merit;
  state.merit = Math.max(0, state.merit + n);
  state.daily.merit += state.merit - before;   // 功德不會低於 0，結算只記真的扣掉的
  while (state.rank < RANKS.length - 1 && state.merit >= RANKS[state.rank + 1].at) {
    const was = punchesFor(EVIL_HP);
    state.rank++;
    state.maxMana += 20;
    if (state.rank > state.topRank) { state.topRank = state.rank; state.mana = state.maxMana; }   // 降下來再升回去不重複補滿
    SFX.holy();
    hooks.banner(T`升階・${RANKS[state.rank].title}`, 'good', T`神力上限 +20　打惡靈從 ${was} 拳變成 ${punchesFor(EVIL_HP)} 拳`);
    hooks.rankUp(state.rank);
  }
  while (state.rank > 0 && state.merit < RANKS[state.rank].at - DEMOTE) {
    state.rank--;
    state.maxMana -= 20;
    state.mana = Math.min(state.mana, state.maxMana);
    hooks.banner(T`降階・${RANKS[state.rank].title}`, 'bad', '功德掉太多了　神力上限 -20　揮拳變弱');
  }
  if (state.merit >= nextPower()) hooks.powerUp();
  const floor = RANKS[state.rank].at;
  if (state.rank > 0 && n < 0 && before >= floor && state.merit < floor) hooks.toast(T`⚠️ 功德低於「${RANKS[state.rank].title}」的門檻，再掉就會降階`);
  hooks.hud();
}
export const ownerSees = () => state.owner.home && state.owner.status === 'awake';
// 只有主人在家且醒著，靈異現象才會被察覺而增加鬧鬼
export const hauntIfSeen = n => (ownerSees() ? addHaunt(n) : 0);

// ---------- 時鐘與主人作息 ----------
export function clockText() {
  const hh = String(Math.floor(state.minutes / 60)).padStart(2, '0');
  const mm = String(state.minutes % 60).padStart(2, '0');
  return `${tr(WEEKDAYS[state.dayIdx])} ${hh}:${mm}`;
}
export function ownerSchedule() {
  const m = state.minutes, pf = state.lore.profile, mode = state.story.owner;
  if (mode) return mode === 'bed' ? { status: 'asleep', spot: 'bed' } : { status: 'awake', spot: 'sofa' };   // 主線那一夜
  if (pf === 'night') {
    if (m < 5 * 60) return { status: 'awake', spot: 'desk' };
    if (m < 13 * 60) return { status: 'asleep', spot: 'bed' };
    if (m < 15 * 60) return { status: 'awake', spot: 'dining' };
    if (m < 21 * 60) return { status: 'away', spot: null };
    return { status: 'awake', spot: 'sofa' };
  }
  if (pf === 'family') {
    if (m < 7 * 60) return { status: 'asleep', spot: 'bed' };
    if (m < 9 * 60) return { status: 'awake', spot: 'dining' };
    if (m < 15 * 60) return { status: 'away', spot: null };
    if (m < 22 * 60) return { status: 'awake', spot: 'sofa' };
    return { status: 'asleep', spot: 'bed' };
  }
  if (pf === 'student') {
    if (m < 2 * 60) return { status: 'awake', spot: 'desk' };
    if (m < 10 * 60) return { status: 'asleep', spot: 'bed' };
    if (m < 12 * 60) return { status: 'awake', spot: 'dining' };
    if (m < 17 * 60) return { status: 'away', spot: null };
    return { status: 'awake', spot: 'desk' };
  }
  if (state.dayIdx < 5) {
    if (m < 7 * 60) return { status: 'asleep', spot: 'bed' };
    if (m < 8 * 60 + 30) return { status: 'awake', spot: 'dining' };
    if (m < 18 * 60) return { status: 'away', spot: null };
    if (m < 23 * 60) return { status: 'awake', spot: 'sofa' };
    return { status: 'asleep', spot: 'bed' };
  }
  if (m < 9 * 60) return { status: 'asleep', spot: 'bed' };
  if (m < 12 * 60) return { status: 'awake', spot: 'sofa' };
  if (m < 18 * 60) return { status: 'away', spot: null };
  if (m < 23 * 60 + 30) return { status: 'awake', spot: 'sofa' };
  return { status: 'asleep', spot: 'bed' };
}

// ---------- 共用的柔邊接觸陰影 ----------
let shadowMat = null;
export function blobShadow(sx = 1, sz = 1, y = 0.018) {
  if (!shadowMat) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
    g.addColorStop(0, 'rgba(18,12,8,0.46)');
    g.addColorStop(0.55, 'rgba(18,12,8,0.2)');
    g.addColorStop(1, 'rgba(18,12,8,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), shadowMat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}
// 東西從場景移除後，把它佔的顯示卡記憶體還回去（影子材質是大家共用的，不能動）
export function disposeTree(root, mats = true) {
  root.traverse(o => {
    if (o.isMesh && !o.geometry.userData.shared) o.geometry.dispose();
    if (!mats || !o.material || o.material === shadowMat || ((o.material.userData.mode || o.material.userData.shared) && !o.material.userData.own)) return;   // 全屋共用的材質不能丟，每個人自己的（own）才丟
    if (!o.material.userData.keepMap) (o.material.map || o.material.userData.o?.map)?.dispose();
    o.material.dispose();
  });
}
