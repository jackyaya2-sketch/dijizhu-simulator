// 關掉手機瀏覽器的頁面縮放。iPhone 會忽略 user-scalable=no，所以要自己擋。
const vv = window.visualViewport;
const zoomed = () => !!vv && vv.scale > 1.02;
const opt = { passive: false, capture: true };
const stop = e => { if (e.cancelable) e.preventDefault(); };

// 雙指縮放。萬一已經被放大（例如系統轉向造成），就先放行，讓玩家捏得回來
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, e => { if (!zoomed()) stop(e); }, opt);
document.addEventListener('touchmove', e => {
  if (zoomed()) return;
  if (e.touches.length > 1 || !e.target.closest?.('#modal-body')) stop(e);   // 手札仍可單指捲動
}, opt);
// 連點兩下放大
document.addEventListener('dblclick', stop, opt);
// 電腦觸控板的捏合
window.addEventListener('wheel', e => { if (e.ctrlKey) stop(e); }, opt);

// 還是被放大時，重設 viewport 讓畫面回到原本大小
const meta = document.querySelector('meta[name=viewport]');
const base = meta.content;
let timer = 0;
function check() {
  document.documentElement.classList.toggle('zoomed', zoomed());
  clearTimeout(timer);
  if (!zoomed()) return;
  timer = setTimeout(() => {
    if (!zoomed()) return;
    meta.content = base.replace('initial-scale=1.0', 'initial-scale=1.0001, minimum-scale=1.0');
    requestAnimationFrame(() => requestAnimationFrame(() => { meta.content = base; window.scrollTo(0, 0); }));
  }, 250);
}
vv?.addEventListener('resize', check);
window.addEventListener('orientationchange', () => setTimeout(check, 400));
window.addEventListener('pageshow', check);
check();
