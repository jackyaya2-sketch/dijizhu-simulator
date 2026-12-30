// 只調 3D 畫布。文字、搖桿、點選和遊戲時間仍以原本的畫面尺寸和時鐘為準。
export function mobileProfile({ userAgent: ua = '', maxTouchPoints, deviceMemory, hardwareConcurrency }, coarse) {
  const android = /Android/i.test(ua);
  if (!(android || /iPhone|iPod|iPad/i.test(ua) || (coarse && maxTouchPoints > 0))) return null;
  // 沒提供記憶體或核心數時不當成低階機。社群內開啟只影響起始預算。
  const small = (deviceMemory > 0 && deviceMemory <= 4) ||
    (android && hardwareConcurrency > 0 && hardwareConcurrency <= 4);
  const embedded = /Barcelona|Threads|Instagram|FBAN|FBAV|\bLine\/|; wv\b/i.test(ua);
  return {
    start: small ? 1.25 : embedded ? 1.5 : 2,
    antialias: !small,
    skyWidth: small ? 1024 : 2048,
    // Threads、IG、LINE 的內建瀏覽器同時還在跑別的東西，低階機本來就吃力：最高只到 1.5 倍，免得手機發燙。
    cap: small || embedded ? 1.5 : 2,
  };
}

// 連續採樣約 1.2 秒。降一級沒有改善就回復，避免固定在 30 fps 的裝置越調越糊。
// 若後來更卡（例如颱風、手機發熱）仍能重新測試，不會永久鎖住。
// 降下來真的有變順，就記住剛才跑不動的倍率，三分鐘內不再升回去，免得每二十幾秒來回切換。
export function mobileScale(profile) {
  let ratio, ceiling, trial, threshold = 26, sum = 0, frames = 0, smooth = 0, cooldown = 0, tooMuch = 9, hold = 0;
  function clear() { sum = frames = smooth = 0; }
  function resize(w, h, dpr) {
    clear();
    trial = null;
    threshold = 26;
    const budget = profile.antialias ? 4e6 : 1.4e6;
    ceiling = Math.min(dpr, profile.cap ?? 2, Math.max(1, Math.sqrt(budget / (w * h))));
    ratio = Math.min(ceiling, ratio ?? profile.start);
    return ratio;
  }
  function sample(ms) {
    if (!(ms > 0 && ms <= 250)) { clear(); return ratio; }
    sum += ms;
    frames++;
    if (sum < 1200) return ratio;
    const avg = sum / frames;
    cooldown = Math.max(0, cooldown - sum);
    hold = Math.max(0, hold - sum);
    // 已經降到最低倍率時放寬一點，40 多格的手機才有機會升回來。
    smooth = avg < (ratio <= 1 ? 24 : 20) && !cooldown ? smooth + sum : 0;
    sum = frames = 0;
    if (trial) {
      const { before, back } = trial;
      trial = null;
      if (avg > before * .93) {
        threshold = before * 1.2;
        return ratio = back;
      }
      tooMuch = back; hold = 180000;
    }
    if (avg > threshold && ratio > 1) {
      trial = { before: avg, back: ratio };
      ratio = ratio > 1.5 ? 1.5 : ratio > 1.25 ? 1.25 : 1;
      cooldown = 18000;
    } else if (smooth >= 4800) {
      smooth = 0;
      const up = Math.min(ceiling, ratio + .25);
      if (!hold || up < tooMuch) { threshold = 26; ratio = up; }
    }
    return ratio;
  }
  return { resize, sample };
}
