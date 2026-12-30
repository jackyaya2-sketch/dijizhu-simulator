// 第一晚的矮桌。這裡只保留排程和這一次來訪的進度，鎮煞與記功仍走一般規則。
export const startWatch = () => ({phase:'photo', left:90});
export const atTable = w => w?.phase === 'table' && w.shown;

export function readWatch(raw) {
  const n = raw?.left;
  if (!Number.isInteger(n) || n < 1) return null;
  if (raw.phase === 'photo' && n <= 90) return {phase:'photo', left:n};
  if (raw.phase === 'soon' && n <= 5) return {phase:'soon', left:n};
  if (raw.phase !== 'table' || n > 60) return null;
  const shown = raw.shown === true;
  return {phase:'table', left:n, shown,
    loss:shown && [1,2,3].includes(raw.loss) ? raw.loss : 0,
    sealed:shown && raw.sealed === true, saved:shown && raw.saved === true};
}

// 一秒一次。先讓照片客把話說完；不接心願也能遇到這次守家。
// 玩家忙太久時回 'later'：這一輪先讓其他訪客進門，等他有空再來，不取消這次守家。
export function waitForWatch(w, finished, busy) {
  if (w.phase === 'photo') {
    if (w.left > 1) w.left--;
    else if (busy) return 'later';
    if (!busy && (finished || w.left <= 45)) Object.assign(w, {phase:'soon',left:5});
    return 'wait';
  }
  if (w.phase === 'soon') {
    if (w.left > 1) { w.left--; return 'wait'; }
    if (busy) return 'later';
    Object.assign(w, {phase:'table', left:60, loss:0, shown:false, sealed:false, saved:false});
  }
  return 'visit';
}

// 每次成功仍要有一次真正的偷香。沒理會最多損失三點，間隔夠慢才有時間找路。
export function triesToSteal(w, protectedNow, incense) {
  if (!atTable(w)) return false;
  if (protectedNow) return true;
  if (incense <= 25 || w.loss >= 3 || (w.loss === 1 && w.left > 36) || (w.loss === 2 && w.left > 15)) return false;
  w.loss++;
  return true;
}
