// 幻燈片：全螢幕一張一張播圖，下面出字，慢慢推近，配雨聲、敲門聲、閃電。點一下看下一張，右上角可以跳過。
// 圖放在 assets/，檔名照 DREAM 裡寫的。圖載不到的時候，主人的夢改用玩的（story.js 的 enterDream）。
import { state, SFX, stormSound, audio } from './core.js';
import { show } from './i18n.js';

// rain：雨聲多大（0 沒有）　move：鏡頭怎麼動　knock：敲幾下　flash：閃電
const DREAM = [
  { pic: 'dream-1.webp', sec: 5.5, rain: 0.9, move: 'in', flash: 1.2, text: ['很久以前，有一個颱風夜。', '雨好大，什麼都看不見。'] },
  { pic: 'dream-2.webp', sec: 6, rain: 0.7, move: 'left', text: ['「你在這裡等。」', '「雨停了，阿姊就來接你。」'] },
  { pic: 'dream-3.webp', sec: 5.5, rain: 0.9, move: 'out', text: ['等了好久，雨都沒有停。', '前面那間房子，有燈。'] },
  { pic: 'dream-4.webp', sec: 6.5, rain: 0.8, move: 'in', knock: 3, text: ['「誰啊？這種天氣…」', '「別開！颱風夜敲門的，不是人！」'] },
  { pic: 'dream-5.webp', sec: 5.5, rain: 0.5, move: 'in', flash: 0.3, text: ['「窗、窗外有張臉！」', '「窗簾拉起來，快點！」'] },
  { pic: 'dream-6.webp', sec: 6.5, rain: 0.35, move: 'right', text: ['「求求你，去別家好不好…」', '「……對不起。」'] },
  { pic: 'dream-7.webp', sec: 6.5, rain: 0.8, move: 'in', text: ['先把鞋子脫下來，排好。', '等一下人家開門，才不會弄髒地板。'] },
  { pic: 'dream-8.webp', sec: 7, rain: 0.6, move: 'out', text: ['坐一下就好。阿姊說，雨停了就來接我。', '……好睏。'] },
  { pic: 'dream-9.webp', sec: 7, rain: 0, move: 'in', text: ['天亮了，雨停了。', '門口，只剩下一雙小小的草鞋。'] },
];
const DIR = './assets/';
const local = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search);
const dir = (local && local.get('slides')) || DIR;   // 在自己電腦上可以用 ?slides=/資料夾/ 先試還沒放進來的圖

const cache = new Map();
const pic = s => { let i = cache.get(s.pic); if (!i) { i = new Image(); i.decoding = 'async'; i.draggable = false; i.src = dir + s.pic; cache.set(s.pic, i); } return i; };
export const preloadDream = () => DREAM.forEach(pic);
export const dreamReady = () => DREAM.every(s => { const i = pic(s); return !i.complete || i.naturalWidth > 0; });   // 還在下載也算有圖
export const dreamText = () => DREAM.flatMap(s => s.text);
export const playDream = done => play(DREAM, done);

function play(list, done) {
  const root = document.createElement('div'), cap = document.createElement('div'), skip = document.createElement('button'), bolt = document.createElement('div');
  root.id = 'slides'; cap.className = 'sl-cap'; skip.className = 'sl-skip'; bolt.className = 'sl-flash';
  show(skip, '跳過 ⏭'); root.append(bolt, cap, skip); document.body.append(root);
  state.paused = true;
  let n = -1, t = 0, last = performance.now(), over = false, prev = null;
  const timers = [], later = (s, f) => timers.push({ at: s, f });
  const next = () => {
    if (++n >= list.length) { end(); return; }
    const s = list[n], img = pic(s), box = document.createElement('div');
    t = 0; timers.length = 0;
    box.className = `sl-pic ${s.move}`; box.style.setProperty('--sec', `${s.sec + 2}s`);
    if (!img.naturalWidth && img.complete) box.classList.add('none');   // 圖壞掉也照樣把字播完
    box.append(img); root.insertBefore(box, bolt);
    if (prev) { const old = prev; old.classList.add('off'); setTimeout(() => old.remove(), 1200); }
    prev = box;
    cap.textContent = '';
    s.text.forEach((line, i) => { const p = document.createElement('p'); p.style.animationDelay = `${0.7 + i * 1.7}s`; show(p, line); cap.append(p); });
    if (s.knock) later(0.5, () => SFX.knock(s.knock));
    if (s.flash) later(s.flash, () => { bolt.classList.remove('on'); void bolt.offsetWidth; bolt.classList.add('on'); SFX.thunder?.(); });
    if (list[n + 1]) pic(list[n + 1]);
  };
  const end = () => {
    if (over) return;
    over = true; stormSound(0); root.classList.add('bye');
    setTimeout(() => root.remove(), 900);
    state.paused = false; done();
  };
  const frame = now => {
    if (over) return;
    const dt = Math.min(0.1, (now - last) / 1000), s = list[n], img = pic(s); last = now;
    // 圖還在下載就先等，最多等 6 秒
    if (img.complete || (s.wait = (s.wait || 0) + dt) > 6) t += dt;
    stormSound(audio.on ? s.rain : 0);
    for (let i = timers.length - 1; i >= 0; i--) if (t >= timers[i].at) timers.splice(i, 1)[0].f();
    if (t >= s.sec) next();
    requestAnimationFrame(frame);
  };
  root.onclick = e => { e.stopPropagation(); if (t > 0.7) next(); };   // 剛換張時不算，免得連點一次跳好幾張
  skip.onclick = e => { e.stopPropagation(); end(); };
  next(); requestAnimationFrame(frame);
}
window.__slides = { DREAM, play };
