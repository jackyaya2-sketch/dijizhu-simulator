// 關掉手機瀏覽器的頁面縮放。iPhone 會忽略 user-scalable=no，所以要自己擋。
const vv = window.visualViewport;
const opt = { passive: false, capture: true };
const stop = e => { if (e.cancelable) e.preventDefault(); };

// 雙指縮放
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, stop, opt);
document.addEventListener('touchmove', e => {
  if (e.touches.length > 1 || !e.target.closest?.('#modal-body')) stop(e);   // 手札仍可單指捲動
}, opt);
// 連點兩下放大
document.addEventListener('dblclick', stop, opt);
// 電腦觸控板的捏合
window.addEventListener('wheel', e => { if (e.ctrlKey) stop(e); }, opt);

// iPhone 重新整理後會記住先前的放大倍率，網頁沒辦法改回來。
// 所以放大多少就把整個遊戲反向縮小多少，並對齊看得到的範圍，畫面永遠剛好填滿。
function fit() {
  const s = vv.scale, st = document.body.style;
  if (Math.abs(s - 1) < 0.01) { st.transform = ''; return; }
  st.transformOrigin = '0 0';
  st.transform = `translate(${vv.offsetLeft}px, ${vv.offsetTop}px) scale(${1 / s})`;
}
if (vv) {
  for (const type of ['resize', 'scroll']) vv.addEventListener(type, fit);
  for (const type of ['orientationchange', 'pageshow', 'load']) window.addEventListener(type, () => { fit(); setTimeout(fit, 400); });
  fit();
}
