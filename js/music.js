// 背景音樂：看現在是什麼場面，慢慢換成對的那一首。檔案在 assets/bgm-*.mp3，用到才下載。
import { state, hooks, audio, soundCtx } from './core.js';
import { dialog } from './ui.js';

// len：一圈幾秒（剛好 64 拍，頭尾接得起來）　vol：多大聲（要比音效小，不能蓋過說話和動靜）
// 每個檔前後各多接了 0.3 秒自己的頭尾，各家瀏覽器解壓縮後差一點點也接得順
const SONGS = {
  day: { len: 64 * 60 / 104, vol: 0.2 },      // 白天
  night: { len: 64 * 60 / 66, vol: 0.2 },     // 晚上
  priest: { len: 64 * 60 / 138, vol: 0.22 },  // 道士在家裡
  storm: { len: 64 * 60 / 88, vol: 0.26 },    // 颱風夜、阿蘭來敲門
  dream: { len: 0, vol: 0.34 },               // 主人的夢、結局：有頭有尾，整首放完才重來
};
const FADE = 1.6, IN = 0.27, LOOP = 0.2;
const ver = new URL(import.meta.url).search;

const song = () => {
  const mood = hooks.storyMood();
  if (mood) return mood;
  if (state.tao.active) return 'priest';
  if (state.storm) return 'storm';
  return state.isNight ? 'night' : 'day';
};

const files = new Map(), ready = new Map();   // files：下載回來的檔　ready：解開能播的，只留最近兩首，手機記憶體才夠
function fetchSong(id) {
  if (!files.has(id)) {
    const p = fetch(`./assets/bgm-${id}.mp3${ver}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
    files.set(id, p); p.catch(() => setTimeout(() => files.delete(id), 8000));   // 網路斷了：等一下再試
  }
  return files.get(id);
}
function decode(ctx, id) {
  if (!ready.has(id)) {
    const p = fetchSong(id).then(b => new Promise((ok, no) => ctx.decodeAudioData(b.slice(0), ok, no)));
    ready.set(id, p); p.catch(() => ready.delete(id));
  }
  return ready.get(id);
}

let now = null, want = '';   // now：正在播的 { id, src, g, at, from }
const left = {};             // 白天、晚上被打斷後，回來從停的地方接著播
function fadeOut(p, ctx) {
  const t = ctx.currentTime, L = SONGS[p.id].len;
  if (L) left[p.id] = (p.from + t - p.at) % L;
  p.g.gain.cancelScheduledValues(t); p.g.gain.setTargetAtTime(0, t, FADE / 3);
  p.src.stop(t + FADE * 2);
}
async function change(ctx, id) {
  want = id;
  let buf = null;
  if (id) { try { buf = await decode(ctx, id); } catch { if (want === id) want = ''; return; } }
  if (want !== id) return;   // 下載的時候場面又變了
  if (now) fadeOut(now, ctx);
  now = null;
  if (!id) return;
  for (const k of ready.keys()) if (k !== id && ready.size > 2) ready.delete(k);
  const src = ctx.createBufferSource(), g = ctx.createGain(), L = SONGS[id].len, from = L && (id === 'day' || id === 'night') ? left[id] || 0 : 0;
  src.buffer = buf; src.loop = true;
  if (L) { src.loopStart = LOOP; src.loopEnd = LOOP + L; }
  g.gain.value = 0; src.connect(g); g.connect(ctx.destination);
  src.start(0, L ? (from ? LOOP + from : IN) : 0);
  now = { id, src, g, at: ctx.currentTime, from, vol: -1 };
}

let tickAt = 0;
export function musicTick() {
  const t = performance.now();
  if (t - tickAt < 200) return;
  tickAt = t;
  const ctx = soundCtx(false);
  if (!ctx || ctx.state !== 'running') return;   // 還沒點過畫面，瀏覽器不准出聲
  const id = audio.music && !state.gameOver ? song() : '';
  if (id !== want) change(ctx, id);
  if (state.tao.pending && audio.music) fetchSong('priest').catch(() => {});   // 道士快到了，先下載好
  if (!now) return;
  // 有人說話時小聲一點，開著視窗時更小聲
  const slides = document.getElementById('slides'), vol = SONGS[now.id].vol * (slides ? 1 : dialog.active ? 0.6 : state.paused ? 0.45 : 1);
  if (vol !== now.vol) { now.g.gain.setTargetAtTime(vol, ctx.currentTime, now.vol < 0 ? FADE / 3 : 0.25); now.vol = vol; }
}

// 手機要點過畫面才准出聲；講完電話、切回來也要再叫醒一次
const wake = () => { const c = soundCtx(true); if (c && c.state !== 'running' && !document.hidden) c.resume().catch(() => {}); };
for (const e of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, wake, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => {   // 切出去就安靜
  const c = soundCtx(false);
  if (!c) return;
  if (document.hidden) c.suspend().catch(() => {}); else wake();
});

window.__music = () => ({ want, now: now?.id || '', vol: now ? +now.g.gain.value.toFixed(3) : 0, ready: [...ready.keys()], files: [...files.keys()] });   // 測試用
