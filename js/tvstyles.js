// 電視留言牆的五種樣式。贊助金額決定用哪一種、每次播幾秒；字數大家都一樣（電視就那麼大）。
// 全部用程式畫，不用圖檔。留言一律放在電視正中央。
export const W = 1024, H = 560;   // 和電視同樣比例
export const LIMIT = 40;          // 留言最多 40 字，英文字母兩個算一個字（伺服器會再檢查一次）
export const NAME = 10;           // 署名最多 10 字，算法一樣
export const TIERS = [
  { min: 50, sec: 10, name: '平安符' },
  { min: 100, sec: 12, name: '紅紙' },
  { min: 300, sec: 15, name: '光明燈' },
  { min: 1000, sec: 20, name: '金匾' },
  { min: 1001, sec: 30, name: '神明賜福' },
];
export const tierOf = amount => Math.max(0, TIERS.filter(t => amount >= t.min).length - 1);

const half = c => /[\x20-\x7e\u00a0-\u024f]/.test(c);
export const units = s => Math.ceil([...s].reduce((n, c) => n + (half(c) ? 0.5 : 1), 0));
export function cut(s, max = LIMIT) {
  let out = '', n = 0;
  for (const c of s) { n += half(c) ? 0.5 : 1; if (n > max) break; out += c; }
  return out;
}

const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';
const NOHEAD = '，。！？、；：」』）…,.!?;:)';
// 英文整個單字一起換行，中文逐字換行；標點不會跑到一行的開頭
function wrap(g, s, width) {
  const lines = []; let line = '';
  for (const w of s.match(/[\x21-\x7e\u00c0-\u024f]+|\s|[^]/gu) || []) {
    if (g.measureText(line + w).width <= width || NOHEAD.includes(w)) { line += w; continue; }
    if (line.trim()) lines.push(line.trim());
    line = '';
    for (const c of w.trim()) { if (line && g.measureText(line + c).width > width) { lines.push(line); line = ''; } line += c; }
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}
// 整塊字（連同署名）對準電視正中央（上下左右都置中）。w、h 是以正中央為準能用的寬高，by 是署名那一行（null = 只有名字的感謝詞，要排成一行，名字才不會被切開）
function text(g, s, by, w, h, paint, max = 120) {
  let size = max + 2, lines;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  // 署名的字是留言的一半大，太小會看不到、太大會搶戲
  let q = 0;
  const small = () => { q = by ? Math.max(32, Math.min(48, size * 0.5)) : 0; g.font = `700 ${q}px ${FONT}`; const k = by ? g.measureText(by).width : 0; if (k > w - 20) q *= (w - 20) / k; };
  do { size -= 2; small(); g.font = `800 ${size}px ${FONT}`; lines = wrap(g, s, w - size * 0.5); } while (size > 30 && (lines.length * size * 1.28 + q * 1.4 > h || (by === null && lines.length > 1)));
  // 行數不變，寬度能縮就縮，每行長短才平均
  let lo = w / 3, hi = w - size * 0.5;
  while (hi - lo > 4) { const m = (lo + hi) / 2; if (wrap(g, s, m).length > lines.length) lo = m; else hi = m; }
  lines = wrap(g, s, hi);
  // 用字真正有墨的範圍來算，標點旁邊的空白不會把整行推歪
  const m = lines.map(l => g.measureText(l)), gap = size * 1.28, n = lines.length - 1;
  const big = g.font;
  g.font = `700 ${q}px ${FONT}`;
  const b = by && g.measureText(by), drop = by ? n * gap + size * 0.22 + q * 1.25 : n * gap;
  const y0 = H / 2 - (drop + (b || m[n]).actualBoundingBoxDescent - m[0].actualBoundingBoxAscent) / 2;
  if (by) paint(by, W / 2 - (b.actualBoundingBoxRight - b.actualBoundingBoxLeft) / 2, y0 + drop, q);
  g.font = big;
  lines.forEach((l, i) => paint(l, W / 2 - (m[i].actualBoundingBoxRight - m[i].actualBoundingBoxLeft) / 2, y0 + i * gap, size));
  const wide = Math.max(...m.map(k => k.actualBoundingBoxRight + k.actualBoundingBoxLeft));
  return { size, lines: lines.length, wide: Math.round(wide) };
}
const head = (g, s, y, color, size = 36) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.font = `700 ${size}px ${FONT}`; g.fillText(s, W / 2, y); };
const grad = (g, x0, y0, x1, y1, stops) => { const k = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([a, c]) => k.addColorStop(a, c)); return k; };
const glow = (g, x, y, r, c0, c1) => { const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, c0); k.addColorStop(1, c1); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const box = (g, i, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.strokeRect(i, i, W - i * 2, H - i * 2); };

function lantern(g, x, y) {
  glow(g, x, y, 150, 'rgba(255,190,90,0.6)', 'rgba(255,150,50,0)');
  g.strokeStyle = '#d9a441'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y - 78); g.stroke();
  const k = g.createRadialGradient(x, y, 6, x, y, 66); k.addColorStop(0, '#fff1b8'); k.addColorStop(0.45, '#ff9a3c'); k.addColorStop(1, '#d3261b');
  g.fillStyle = k; g.beginPath(); g.ellipse(x, y, 58, 66, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(150,20,10,0.5)'; g.lineWidth = 3;
  for (const r of [18, 40]) { g.beginPath(); g.ellipse(x, y, r, 66, 0, 0, 7); g.stroke(); }
  g.fillStyle = '#f0b93a'; g.fillRect(x - 30, y - 78, 60, 15); g.fillRect(x - 30, y + 63, 60, 15);
  g.strokeStyle = '#f0b93a'; g.lineWidth = 4;
  for (const d of [-16, -5, 6, 17]) { g.beginPath(); g.moveTo(x + d, y + 78); g.lineTo(x + d, y + 122); g.stroke(); }
}
function cloud(g, x, y, s, flip = 1) {
  g.save(); g.translate(x, y); g.scale(s * flip, s);
  g.fillStyle = 'rgba(255,253,240,0.95)'; g.strokeStyle = '#c0392b'; g.lineWidth = 3.5;
  g.beginPath(); g.moveTo(-90, 30); g.bezierCurveTo(-125, 30, -120, -14, -84, -10); g.bezierCurveTo(-80, -50, -26, -56, -14, -24);
  g.bezierCurveTo(10, -52, 58, -34, 48, -2); g.bezierCurveTo(90, -8, 100, 30, 66, 30); g.closePath(); g.fill(); g.stroke();
  for (const [a, b, r] of [[-78, 10, 13], [-40, -12, 17], [22, -8, 16]]) { g.beginPath(); g.arc(a, b, r, 0.6, 5.2); g.stroke(); g.beginPath(); g.arc(a + 2, b + 2, r * 0.4, 1, 5.6); g.stroke(); }
  g.restore();
}
// ---------- 金匾：雙龍搶珠 ----------
function plaque(g) {
  g.fillStyle = grad(g, 0, 0, W, H, [[0, '#fff0a8'], [0.25, '#d8921a'], [0.5, '#ffe28a'], [0.75, '#c67c10'], [1, '#ffeb9c']]); g.fillRect(0, 0, W, H);
  const ring = (i, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.strokeRect(i + w / 2, i + w / 2, W - i * 2 - w, H - i * 2 - w); };
  ring(0, 5, '#6b3605'); ring(5, 4, '#fff6c8');
  g.fillStyle = '#5a0a08'; g.fillRect(20, 20, W - 40, H - 40); g.fillStyle = grad(g, 0, 20, 0, H - 20, [[0, '#b81d16'], [0.5, '#8d100c'], [1, '#b81d16']]); g.fillRect(24, 24, W - 48, H - 48);
  g.strokeStyle = '#ffce55'; g.lineWidth = 3.4; g.lineJoin = 'miter';   // 紅漆上的回紋
  const key = (x, y, r) => { g.save(); g.translate(x, y); g.rotate(r); g.beginPath(); [[-17, 13], [-17, -13], [13, -13], [13, 8], [-7, 8], [-7, -4], [4, -4]].forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.moveTo(-17, 13); g.lineTo(21, 13); g.stroke(); g.restore(); };
  for (let x = 48; x < W - 30; x += 38.6) { key(x, 44, 0); key(W - x, H - 44, Math.PI); }
  for (let y = 86; y < H - 60; y += 38.6) { key(44, H - y, -Math.PI / 2); key(W - 44, y, Math.PI / 2); }
  g.fillStyle = grad(g, 0, 64, 0, H - 64, [[0, '#8a4d08'], [0.5, '#ffe9a0'], [1, '#c9831a']]); g.fillRect(64, 64, W - 128, H - 128);
  g.fillStyle = '#fff3bd'; g.fillRect(64, 64, W - 128, 3);
  g.fillStyle = '#080403'; g.fillRect(76, 76, W - 152, H - 152);
  g.save(); g.beginPath(); g.rect(76, 76, W - 152, H - 152); g.clip();
  g.translate(W / 2, H / 2); g.scale(1.9, 1); glow(g, 0, 0, 250, 'rgba(170,30,12,0.75)', 'rgba(40,6,3,0)'); g.restore();
  g.strokeStyle = '#d99a24'; g.lineWidth = 2; g.strokeRect(84, 84, W - 168, H - 168);
}
const flame = (g, x, y, r, len, w, c) => { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = c; g.beginPath(); g.moveTo(0, -w); g.bezierCurveTo(len * 0.4, -w * 1.5, len * 0.55, w * 0.7, len, -w * 0.5); g.bezierCurveTo(len * 0.7, w * 1.3, len * 0.3, w * 1.3, 0, w); g.fill(); g.restore(); };
function pearl(g, x, y) {
  glow(g, x, y, 120, 'rgba(255,170,50,0.95)', 'rgba(255,110,20,0)');
  for (const [r, l, c, w] of [[3.0, 104, '#d3200f', 14], [0.14, 104, '#d3200f', 14], [-2.6, 80, '#d3200f', 13], [-0.54, 80, '#d3200f', 13], [-2.1, 56, '#d3200f', 12], [-1.04, 56, '#d3200f', 12], [3.0, 80, '#ff9d1e', 9], [0.14, 80, '#ff9d1e', 9], [-2.6, 62, '#ff9d1e', 9], [-0.54, 62, '#ff9d1e', 9], [-1.57, 46, '#ffcf3f', 12]]) flame(g, x + Math.cos(r) * 16, y + Math.sin(r) * 16, r, l, w, c);
  const k = g.createRadialGradient(x - 9, y - 11, 2, x, y, 33); k.addColorStop(0, '#ffffff'); k.addColorStop(0.35, '#ffe98c'); k.addColorStop(0.75, '#ff8a1c'); k.addColorStop(1, '#b81408');
  g.fillStyle = k; g.beginPath(); g.arc(x, y, 32, 0, 7); g.fill(); g.strokeStyle = '#fff0b0'; g.lineWidth = 3; g.stroke();
}
function spline(pts, n) {
  const out = [], p = i => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) {
    const u = k / n, [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    out.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u * u * u)));
  }
  return out;
}
const INK = '#3a1002';
const GOLDEN = { body: ['#d98a12', '#fff2a6', '#f0a820', '#8f4a05'], line: 'rgba(110,45,2,0.85)', fin: ['#ff6a14', '#e02b12'], tail: '#ff7a1a', mane: ['#e02b12', '#ffb02e'], horn: '#ffe08a', jaw: ['#ffd45c', '#c0720b'], face: ['#fff6bb', '#ffc93a', '#c97a0c'], beard: '#ffcf4a', brow: '#ff5a14', leg: ['#fff0a0', '#d18512'], toe: ['#f3b02c', '#ffd968'] };
const JADE = { body: ['#0d7a58', '#b6ffd9', '#22b583', '#053a2c'], line: 'rgba(2,48,36,0.9)', fin: ['#ffd23f', '#ff9a1c'], tail: '#ffd23f', mane: ['#ffb51f', '#fff3b0'], horn: '#fff0b0', jaw: ['#5fe0ae', '#0a6b4d'], face: ['#d4ffe8', '#36c793', '#0a6b4d'], beard: '#fff0b0', brow: '#ffd23f', leg: ['#b6ffd9', '#0d7a58'], toe: ['#1c9c72', '#8df0c4'] };
function claw(g, x, y, r, s, C) {
  g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s); g.lineJoin = 'round';
  const leg = () => { g.beginPath(); g.moveTo(-14, -13); g.quadraticCurveTo(20, -20, 34, -9); g.lineTo(34, 11); g.quadraticCurveTo(12, 14, -14, 15); g.closePath(); };
  for (const [a, l] of [[-0.95, 34], [-0.3, 40], [0.35, 40], [1.05, 32]]) {
    g.save(); g.translate(33, 1); g.rotate(a); g.beginPath(); g.moveTo(-4, -7); g.quadraticCurveTo(l * 0.6, -12, l, 6); g.quadraticCurveTo(l * 0.5, 2, -2, 8); g.closePath();
    g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.fillStyle = grad(g, 0, 0, l, 0, [[0, C.toe[0]], [0.55, C.toe[1]], [0.6, '#fffbe8'], [1, '#ffffff']]); g.fill(); g.restore();
  }
  leg(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.fillStyle = grad(g, 0, -16, 0, 16, [[0, C.leg[0]], [1, C.leg[1]]]); g.fill();
  g.restore();
}
function dragon(g, C) {   // 左邊這條，頭朝右。右邊的是鏡射
  const P = spline([[118, 546], [60, 538], [28, 500], [58, 452], [92, 410], [74, 358], [30, 322], [32, 268], [80, 232], [90, 186], [46, 150], [36, 104], [70, 62], [130, 60]], 26);
  const n = P.length, wide = i => { const t = i / n; return 4 + 25 * Math.min(1, t * 2.4) * (1 - 0.18 * Math.max(0, t - 0.75) * 4); };
  const dir = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  // 尾巴的火焰
  for (const [r, l] of [[-0.5, 46], [0.05, 60], [0.5, 40]]) { flame(g, 114, 544, r, l, 10, INK); flame(g, 116, 544, r, l - 8, 6, C.tail); }
  // 背鰭
  for (let i = 10; i < n - 8; i += 7) { const a = dir(i), w = wide(i); for (const [k, c] of [[1.25, INK], [1, C.fin[i % 14 ? 0 : 1]]]) flame(g, P[i][0] + Math.sin(a) * w * 0.7, P[i][1] - Math.cos(a) * w * 0.7, a - 2.1, w * 0.95 * k, 7 * k, c); }
  claw(g, 92, 408, 0.3, 1.05, C); claw(g, 90, 214, 0.15, 1.15, C);
  g.fillStyle = INK; for (let i = 0; i < n; i++) { g.beginPath(); g.arc(P[i][0], P[i][1], wide(i) + 4, 0, 7); g.fill(); }
  for (let i = 0; i < n - 1; i++) {   // 身體：背亮、腹暗，看起來是圓的
    const [x, y] = P[i], a = dir(i), w = wide(i), nx = Math.sin(a), ny = -Math.cos(a);
    g.strokeStyle = grad(g, x + nx * w, y + ny * w, x - nx * w, y - ny * w, [[0, C.body[0]], [0.28, C.body[1]], [0.6, C.body[2]], [1, C.body[3]]]);
    g.lineWidth = 7; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x + nx * w, y + ny * w); g.lineTo(x - nx * w, y - ny * w); g.stroke();
  }
  g.strokeStyle = C.line; g.lineWidth = 2.2;   // 鱗片
  for (let i = 6, row = 0; i < n - 4; i += 4, row++) { const a = dir(i), w = wide(i); for (const q of row % 2 ? [-0.62, 0, 0.62] : [-0.32, 0.32]) { g.beginPath(); g.arc(P[i][0] + Math.sin(a) * w * q, P[i][1] - Math.cos(a) * w * q, w * 0.34, a - 1.5, a + 1.5); g.stroke(); } }
  dragonHead(g, 146, 65, 1.08, C);
}
function dragonHead(g, x, y, s, C) {
  g.save(); g.translate(x, y); g.rotate(0.06); g.scale(s, s); g.lineJoin = 'round'; g.lineCap = 'round';
  // 鬃毛：往後飄的火焰
  for (const [mx, my, r, l] of [[-22, -20, -2.75, 62], [-28, -6, 3.05, 70], [-28, 10, 2.75, 66], [-20, 24, 2.4, 56], [-6, 32, 2.05, 44]]) { flame(g, mx, my, r, l + 7, 13, INK); flame(g, mx, my, r, l, 9, C.mane[0]); flame(g, mx, my, r, l * 0.62, 5, C.mane[1]); }
  // 角
  for (const [c, w] of [[INK, 15], [C.horn, 9]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-6, -26); g.bezierCurveTo(-20, -48, -44, -50, -66, -44); g.moveTo(-28, -45); g.quadraticCurveTo(-36, -58, -50, -62); g.stroke(); }
  // 下顎、舌頭
  const jaw = () => { g.beginPath(); g.moveTo(-14, 14); g.quadraticCurveTo(14, 18, 34, 27); g.quadraticCurveTo(46, 30, 54, 20); g.quadraticCurveTo(60, 36, 42, 42); g.quadraticCurveTo(10, 46, -18, 32); g.closePath(); };
  g.fillStyle = '#5c0604'; g.beginPath(); g.moveTo(0, 4); g.lineTo(62, 4); g.lineTo(50, 28); g.lineTo(0, 24); g.fill();
  g.strokeStyle = '#ff4a2a'; g.lineWidth = 7; g.beginPath(); g.moveTo(14, 18); g.quadraticCurveTo(38, 22, 52, 10); g.quadraticCurveTo(60, 6, 68, 12); g.stroke();
  jaw(); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.fillStyle = grad(g, 0, 14, 0, 44, [[0, C.jaw[0]], [1, C.jaw[1]]]); g.fill();
  for (const [a, b] of [[30, 26], [44, 25]]) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(a - 4, b + 1); g.lineTo(a + 1, b - 12); g.lineTo(a + 5, b + 1); g.fill(); }
  // 鬍子
  for (const [a, r, l] of [[6, 2.0, 24], [19, 1.8, 24], [32, 1.6, 20]]) { flame(g, a, 40, r, l, 6, INK); flame(g, a, 40, r, l - 5, 3.6, C.beard); }
  // 上半部：額頭、鼻樑、上唇
  const top = () => { g.beginPath(); g.moveTo(-32, 18); g.quadraticCurveTo(-36, -14, -14, -28); g.quadraticCurveTo(4, -38, 20, -26); g.quadraticCurveTo(30, -14, 44, -19); g.bezierCurveTo(52, -32, 76, -26, 76, -9); g.quadraticCurveTo(78, 4, 66, 7); g.quadraticCurveTo(40, 2, 22, 11); g.quadraticCurveTo(4, 22, -32, 18); g.closePath(); };
  top(); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.fillStyle = grad(g, 0, -34, 0, 18, [[0, C.face[0]], [0.45, C.face[1]], [1, C.face[2]]]); g.fill();
  for (const [a, b, l] of [[62, 5, 17], [47, 3, 11], [34, 5, 10]]) { g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(a - 5, b); g.lineTo(a, b + l); g.lineTo(a + 5, b); g.closePath(); g.stroke(); g.fill(); }
  g.fillStyle = INK; g.beginPath(); g.ellipse(65, -12, 5, 4, -0.5, 0, 7); g.fill();
  // 眼睛和怒眉
  g.fillStyle = INK; g.beginPath(); g.ellipse(7, -11, 13, 9.5, 0.25, 0, 7); g.fill(); g.fillStyle = '#fffdf0'; g.beginPath(); g.ellipse(8, -10, 10, 7, 0.25, 0, 7); g.fill();
  g.fillStyle = '#e01707'; g.beginPath(); g.arc(11, -9, 5.4, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(12, -9, 2.6, 0, 7); g.fill();
  flame(g, 24, -13, -2.72, 50, 8, INK); flame(g, 22, -14, -2.72, 44, 5, C.brow);
  // 長鬚
  for (const [c, w] of [[INK, 7], [C.horn, 3.6]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(70, -4); g.bezierCurveTo(98, 6, 104, -26, 126, -20); g.bezierCurveTo(140, -16, 140, -2, 130, -2); g.stroke(); }
  g.restore();
}

// 寫著「玩家留言」的小牌子
function sign(g, t, y) {
  const w = t.length > 6 ? 168 : 128;   // 英文比較長，招牌跟著加寬
  g.fillStyle = '#2a0503'; rr(g, W / 2 - w, y - 27, w * 2, 52, 12); g.fill();
  g.fillStyle = grad(g, 0, y - 25, 0, y + 23, [[0, '#c4221a'], [1, '#7d0f0b']]); rr(g, W / 2 - w + 6, y - 23, w * 2 - 12, 44, 9); g.fill();
  g.strokeStyle = '#ffdf83'; g.lineWidth = 4; g.stroke();
  head(g, t, y, '#ffe9a6', t.length > 6 ? 25 : 30);
}
const mirrored = (g, draw) => { draw(); g.save(); g.translate(W, 0); g.scale(-1, 1); draw(); g.restore(); };

// ---------- 神明賜福：整座廟。背後的佛光和金粉是另外兩層，會動 ----------
function pillar(g) {
  g.fillStyle = '#2a0402'; g.fillRect(16, 60, 104, H - 60);
  g.fillStyle = grad(g, 20, 0, 116, 0, [[0, '#6d0b07'], [0.3, '#f0402a'], [0.55, '#c51f14'], [1, '#4d0604']]); g.fillRect(20, 60, 96, H - 60);
  for (const y of [84, H - 74]) {
    g.fillStyle = '#2a0402'; g.fillRect(8, y - 4, 120, 32); g.fillStyle = grad(g, 12, 0, 124, 0, [[0, '#a8650d'], [0.35, '#fff2ae'], [0.6, '#eda822'], [1, '#7d4506']]); g.fillRect(12, y, 112, 24);
    g.fillStyle = '#a3170f'; for (let x = 26; x < 120; x += 21) { g.beginPath(); g.arc(x, y + 12, 5, 0, 7); g.fill(); }
  }
}
function roof(g) {
  const eave = () => { g.moveTo(-20, 34); g.quadraticCurveTo(140, 96, 350, 84); g.lineTo(W - 350, 84); g.quadraticCurveTo(W - 140, 96, W + 20, 34); };
  const ridge = () => { g.beginPath(); g.moveTo(70, 6); g.quadraticCurveTo(190, 42, 360, 37); g.lineTo(W - 360, 37); g.quadraticCurveTo(W - 190, 42, W - 70, 6); };
  g.save(); g.beginPath(); eave(); g.lineTo(W + 20, -10); g.lineTo(-20, -10); g.closePath(); g.shadowColor = 'rgba(40,0,0,0.8)'; g.shadowBlur = 22; g.shadowOffsetY = 8;
  g.fillStyle = grad(g, 0, 10, 0, 92, [[0, '#8f2c06'], [0.55, '#ee7d1a'], [1, '#ffb545']]); g.fill(); g.shadowColor = 'transparent'; g.clip();
  for (let x = -10; x < W + 20; x += 26) {   // 一排一排的瓦
    const lean = (x - W / 2) * 0.05;
    g.strokeStyle = 'rgba(95,24,2,0.9)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - lean, 0); g.lineTo(x + lean, 100); g.stroke();
    g.strokeStyle = 'rgba(255,226,150,0.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - lean + 12, 0); g.lineTo(x + lean + 12, 100); g.stroke();
  }
  g.restore();
  g.strokeStyle = '#4a0d02'; g.lineWidth = 11; g.beginPath(); eave(); g.stroke(); g.strokeStyle = '#ffd75e'; g.lineWidth = 6; g.stroke();
  const drop = u => { const m = u < 0.5 ? u * 2 : (1 - u) * 2, k = Math.min(1, m / 0.72), a = 1 - k, x = a * a * -20 + 2 * a * k * 140 + k * k * 350 + Math.max(0, m - 0.72) / 0.28 * 162; return [u < 0.5 ? x : W - x, a * a * 34 + 2 * a * k * 96 + k * k * 84]; };
  for (let i = 1; i < 40; i++) { const [x, y] = drop(i / 40); g.fillStyle = '#4a0d02'; g.beginPath(); g.arc(x, y + 5, 10, 0, 7); g.fill(); g.fillStyle = i % 2 ? '#ffe27a' : '#1fa877'; g.beginPath(); g.arc(x, y + 5, 7, 0, 7); g.fill(); g.fillStyle = '#b81d16'; g.beginPath(); g.arc(x, y + 5, 2.6, 0, 7); g.fill(); }
  ridge(); g.strokeStyle = '#4a0d02'; g.lineWidth = 32; g.stroke(); g.strokeStyle = '#f7bd3a'; g.lineWidth = 26; g.stroke(); g.strokeStyle = '#a3170f'; g.lineWidth = 15; g.stroke();
  for (const [c, off] of [['#fff3bd', 0], ['#2fc794', 17], ['#ffcf3f', 34]]) { g.strokeStyle = c; g.lineWidth = 8; g.setLineDash([8, 43]); g.lineDashOffset = -off; ridge(); g.stroke(); }
  g.setLineDash([]);
  for (const f of [1, -1]) for (const [r, l, w] of [[-2.55, 74, 10], [3.0, 66, 9]]) { g.save(); if (f < 0) { g.translate(W, 0); g.scale(-1, 1); } flame(g, 78, 10, r, l + 6, w + 4, '#4a0d02'); flame(g, 78, 10, r, l, w, '#ffd75e'); g.restore(); }   // 燕尾
}
function temple(g) {
  // 中間壓暗一點，字才清楚，四周的佛光照樣亮
  g.save(); g.translate(W / 2, H / 2 + 6); g.scale(1.72, 1);
  const k = g.createRadialGradient(0, 0, 20, 0, 0, 262); [[0, 0.94], [0.6, 0.86], [0.82, 0.5], [1, 0]].forEach(([a, o]) => k.addColorStop(a, `rgba(72,4,3,${o})`));
  g.fillStyle = k; g.fillRect(-262, -262, 524, 524); g.restore();
  mirrored(g, () => { pillar(g); g.save(); g.translate(0, 74); g.scale(0.84, 0.84); dragon(g, JADE); g.restore(); });
  roof(g);
  g.save(); g.translate(W / 2, 40); g.scale(0.86, 0.86); pearl(g, 0, 0); g.restore();
  mirrored(g, () => { cloud(g, 60, H - 22, 1.05); cloud(g, 208, H - 12, 0.9); cloud(g, 330, H - 4, 0.72, -1); });
}
let raysC = null, dustC = null;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export function rays() {   // 佛光：整張慢慢轉
  if (raysC) return raysC;
  raysC = canvas(512, 512); const g = raysC.getContext('2d');
  const k = g.createRadialGradient(256, 256, 10, 256, 256, 256); [[0, '#ffcf4a'], [0.3, '#e0590f'], [0.62, '#a8160b'], [1, '#6b0805']].forEach(([a, c]) => k.addColorStop(a, c));
  g.fillStyle = k; g.fillRect(0, 0, 512, 512); g.translate(256, 256);
  for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10, w = i % 2 ? 0.07 : 0.12; g.fillStyle = i % 2 ? 'rgba(255,190,70,0.5)' : 'rgba(255,208,84,0.85)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 380, a - w, a + w); g.fill(); }
  return raysC;
}
export function dust() {   // 金粉：往上飄，上下接得起來
  if (dustC) return dustC;
  dustC = canvas(512, 256); const g = dustC.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 34; i++) {
    const x = (i * 197 + 31) % 512, y = (i * 83 + 17) % 256, r = 2 + (i * 7) % 5;
    for (const yy of [y - 256, y, y + 256]) { g.save(); g.translate(x, yy); glow(g, 0, 0, r * 3, 'rgba(255,205,90,0.9)', 'rgba(255,160,30,0)'); g.fillStyle = '#fffbe0'; g.beginPath(); for (let k = 0; k < 8; k++) { const q = k % 2 ? r * 0.3 : r * 1.5; g.lineTo(Math.cos(k * Math.PI / 4) * q, Math.sin(k * Math.PI / 4) * q); } g.fill(); g.restore(); }
  }
  return dustC;
}

const plain = (g, c) => (l, x, y) => { g.fillStyle = c; g.fillText(l, x, y); };
const goldText = (g, edge, shine) => (l, x, y, z) => {
  g.lineJoin = 'round'; g.shadowColor = shine; g.shadowBlur = 26; g.strokeStyle = edge; g.lineWidth = z * 0.18; g.strokeText(l, x, y); g.shadowBlur = 0;
  g.fillStyle = grad(g, 0, y - z * 0.88, 0, y + z * 0.12, [[0, '#fffbe0'], [0.42, '#ffd84f'], [0.58, '#f0a51e'], [1, '#ffeaa0']]); g.fillText(l, x, y);
};
// 雕刻最多的兩種，框只畫一次就存起來，換留言時不會頓一下
const kept = [];
function keep(g, i, draw) {
  if (!kept[i]) { kept[i] = canvas(W, H); draw(kept[i].getContext('2d')); }
  g.drawImage(kept[i], 0, 0);
}
const DRAW = [
  (g, s, t, by) => {
    g.fillStyle = '#10213f'; g.fillRect(0, 0, W, H);
    head(g, t, 42, '#fde68a');
    text(g, s, by, 924, 400, plain(g, '#ffffff'));
  },
  (g, s, t, by) => {
    g.fillStyle = grad(g, 0, 0, W, H, [[0, '#c8201d'], [0.5, '#b01513'], [1, '#c8201d']]); g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,205,90,${0.12 + (i * 37 % 10) / 40})`; g.fillRect((i * 397) % W, (i * 211) % H, 2 + i % 4, 2 + i % 3); }   // 灑金
    box(g, 14, 6, '#f6c945'); box(g, 27, 2, '#f6c945');
    head(g, t, 58, '#ffe9a6');
    text(g, s, by, 916, 380, plain(g, '#ffe27a'));
  },
  (g, s, t, by) => {
    g.fillStyle = '#3a0b0d'; g.fillRect(0, 0, W, H);
    glow(g, W / 2, H / 2, 620, 'rgba(150,40,24,0.75)', 'rgba(58,11,13,0)');
    lantern(g, 84, 190); lantern(g, W - 84, 190);
    head(g, t, 42, '#ffd27a');
    text(g, s, by, 706, 410, (l, x, y) => { g.shadowColor = '#ff9a3c'; g.shadowBlur = 18; g.fillStyle = '#fff4d6'; g.fillText(l, x, y); g.shadowBlur = 0; });
  },
  (g, s, t, by) => {
    keep(g, 0, k => { plaque(k); mirrored(k, () => dragon(k, GOLDEN)); pearl(k, W / 2, 68); });
    sign(g, t, H - 33);
    text(g, s, by, 700, 312, goldText(g, '#4a0f04', '#ff5a1f'));
  },
  (g, s, t, by) => {
    keep(g, 1, temple);
    sign(g, t, H - 33);
    text(g, s, by, 690, 318, goldText(g, '#4d0503', '#ffb02e'));
  },
];
// 最高級只畫廟和字，背景是透明的：電視上佛光和金粉在後面動。flat = 全部畫成一張（視窗裡的小預覽）
export function paint(g, tier, message, title, by = '', flat = false) {
  g.clearRect(0, 0, W, H);
  if (flat && tier === 4) { g.drawImage(rays(), W / 2 - 590, H / 2 - 590, 1180, 1180); g.globalCompositeOperation = 'lighter'; g.drawImage(dust(), 0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
  DRAW[tier](g, message, title, by);
}
