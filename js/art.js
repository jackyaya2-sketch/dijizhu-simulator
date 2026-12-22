// 圖集：掛畫、地毯、招牌、月曆、春聯、符紙全部畫在同一張 2048x1024 的圖上，整間房子只用一張貼圖。
import { THREE } from './core.js';
import { artMap, baseUrl, ver, pending } from './stage.js';

const W = 2048, H = 1024, at = (x, y, w, h, i = 1) => [(x + i) / W, (y + i) / H, (w - i * 2) / W, (h - i * 2) / H];
export const RUG = [0, 1, 2, 3].map(i => at((i % 2) * 512, (i >> 1) * 512, 512, 512));
const cell = i => [1024 + (i % 4) * 256, (i >> 2) * 288, 256, 288];
// 第 i 幅畫（0~7），依照畫框的寬高比從中間裁一塊
export function paint(i, w = 1, h = 1) {
  const [x, y, cw, ch] = cell(i), k = Math.min(cw / w, ch / h), pw = w * k, ph = h * k;
  return at(x + (cw - pw) / 2, y + (ch - ph) / 2, pw, ph, 2);
}
export const SIGN = {
  offer: at(1024, 576, 256, 128), notes: at(1280, 576, 384, 288), calendar: at(1664, 576, 160, 240), stove: at(1824, 576, 96, 128), talisman: at(1920, 576, 128, 320),
  plaque: at(1472, 864, 288, 78), fu: at(1152, 704, 128, 128), ink: at(1888, 896, 160, 112),
  coupletL: at(1024, 704, 64, 320), coupletR: at(1088, 704, 64, 320), coupletT: at(1152, 880, 320, 64), seal: at(1760, 832, 128, 192),
};

const c = document.createElement('canvas');
c.width = W; c.height = H;
const g = c.getContext('2d');
const SERIF = '"Songti TC", "Noto Serif TC", "PMingLiU", serif';
const rnd = n => { let s = n; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const box = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
const text = (s, x, y, size, color, weight = 900) => { g.fillStyle = color; g.font = `${weight} ${size}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };

function plainRugs() {   // 圖還沒載入前先有顏色
  for (const [i, [a, b, d]] of [['#7f2f28', '#d9b27a', '#2f3d52'], ['#8b6f57', '#e3d3b4', '#5d4a3a'], ['#6f7f6a', '#dfd8bf', '#46543f'], ['#5c6b80', '#d8cfb8', '#394559']].entries()) {
    const x = (i % 2) * 512, y = (i >> 1) * 512;
    box(x, y, 512, 512, a);
    g.lineWidth = 14; g.strokeStyle = b; g.strokeRect(x + 34, y + 34, 444, 444);
    g.lineWidth = 34; g.strokeStyle = d; g.strokeRect(x + 66, y + 66, 380, 380);
    g.lineWidth = 8; g.strokeStyle = b; g.strokeRect(x + 96, y + 96, 320, 320);
  }
}
function signs() {
  // 賽錢箱
  box(1024, 576, 256, 128, '#f3d48a'); g.strokeStyle = '#8a5a20'; g.lineWidth = 5; g.strokeRect(1030, 582, 244, 116);
  text('賽錢', 1152, 644, 92, '#7f1d1d');
  // 留言板
  {
    const X = 1280, Y = 576, r = rnd(5);
    box(X, Y, 384, 288, '#b98a55');
    for (let i = 0; i < 900; i++) box(X + r() * 382, Y + r() * 286, 2 + r() * 2, 2, r() < 0.5 ? 'rgba(90,55,25,0.25)' : 'rgba(235,200,150,0.22)');
    box(X, Y, 384, 84, '#7f1d1d'); box(X, Y + 80, 384, 4, '#d9a441');
    text('留言板', X + 192, Y + 44, 62, '#fde68a');
    for (const [x, y, turn, paper] of [[72, 150, -0.07, '#fff7d6'], [192, 146, 0.05, '#fecaca'], [312, 152, -0.04, '#fde68a'], [126, 236, 0.05, '#cfe8d5'], [262, 238, -0.06, '#fff7d6']]) {
      g.save(); g.translate(X + x, Y + y); g.rotate(turn);
      box(-45, -30, 94, 68, 'rgba(0,0,0,0.25)'); box(-48, -34, 94, 68, paper);
      for (const [k, w] of [[-12, 66], [2, 74], [16, 46]]) box(-38, k, w, 5, 'rgba(67,20,10,0.55)');
      g.fillStyle = '#dc2626'; g.beginPath(); g.arc(0, -27, 6, 0, 7); g.fill();
      g.restore();
    }
  }
  // 日曆
  {
    const X = 1664, Y = 576;
    box(X, Y, 160, 240, '#fbf6e6'); box(X, Y, 160, 42, '#b3261e'); text('農民曆', X + 80, Y + 23, 28, '#fde68a');
    text('初一', X + 80, Y + 72, 26, '#7a6a50', 700); text('15', X + 80, Y + 134, 88, '#b3261e'); text('宜祭祀', X + 48, Y + 202, 24, '#3b2a1a', 700); text('忌動土', X + 118, Y + 202, 24, '#3b2a1a', 700);
    box(X + 79, Y + 188, 2, 32, '#c9b48a');
  }
  // 灶君
  box(1824, 576, 96, 128, '#b91c1c'); g.strokeStyle = '#fbbf24'; g.lineWidth = 6; g.strokeRect(1829, 581, 86, 118);
  text('灶', 1872, 614, 46, '#fde68a'); text('君', 1872, 666, 46, '#fde68a');
  // 符紙
  {
    const X = 1920, Y = 576;
    box(X, Y, 128, 320, '#f5c842'); g.strokeStyle = '#b91c1c'; g.lineWidth = 5; g.lineCap = 'round'; g.strokeRect(X + 9, Y + 9, 110, 302);
    text('敕', X + 64, Y + 54, 58, '#b91c1c'); text('令', X + 64, Y + 116, 58, '#b91c1c');
    g.beginPath(); g.moveTo(X + 64, Y + 152); for (let i = 0; i < 5; i++) g.quadraticCurveTo(X + (i % 2 ? 18 : 110), Y + 164 + i * 26, X + 64, Y + 176 + i * 26); g.stroke();
  }
  // 封門符
  box(1760, 832, 128, 192, '#facc15'); g.strokeStyle = '#b91c1c'; g.lineWidth = 7; g.strokeRect(1768, 840, 112, 176); text('封', 1824, 900, 74, '#b91c1c'); g.lineWidth = 8; g.beginPath(); g.moveTo(1792, 950); g.bezierCurveTo(1860, 960, 1780, 985, 1856, 1000); g.stroke();
  // 匾額：黑底金字
  box(1472, 864, 288, 78, '#1b1410'); [...'金玉滿堂'].forEach((q, i) => { text(q, 1511 + i * 71, 906, 56, '#6b4310'); text(q, 1510 + i * 71, 904, 56, '#f3c55a'); });
  // 福字：掛的時候會轉 45 度，字先往反方向轉
  box(1152, 704, 128, 128, '#c81e1e'); g.strokeStyle = '#f2b93b'; g.lineWidth = 4; g.strokeRect(1159, 711, 114, 114); g.save(); g.translate(1216, 768); g.rotate(Math.PI / 4); text('福', 0, 4, 78, '#f7d774'); g.restore();
  // 毛筆字
  box(1888, 896, 160, 112, '#fbf5e4'); text('靜', 1932, 952, 66, '#1a1512'); text('心', 2004, 954, 62, '#1a1512'); box(2030, 984, 11, 13, '#b91c1c');
  // 春聯
  for (const [k, s] of [[0, '天增歲月人增壽'], [1, '春滿乾坤福滿門']]) { const X = 1024 + k * 64; box(X, 704, 64, 320, '#c81e1e'); g.strokeStyle = '#f2b93b'; g.lineWidth = 3; g.strokeRect(X + 4, 708, 56, 312); [...s].forEach((q, i) => text(q, X + 32, 732 + i * 43, 36, '#241007')); }
  box(1152, 880, 320, 64, '#c81e1e'); g.strokeStyle = '#f2b93b'; g.lineWidth = 3; g.strokeRect(1156, 884, 312, 56); ['五', '福', '臨', '門'].forEach((q, i) => text(q, 1192 + i * 80, 913, 44, '#241007'));
}
for (let i = 0; i < 8; i++) box(...cell(i), ['#cfc8b4', '#c9d2b0', '#e2c3bd', '#d6a582', '#b6c79a', '#dba06c', '#d99a6a', '#d5cfbf'][i]);
plainRugs();
signs();
const t = new THREE.CanvasTexture(c);
t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
artMap.value = t;
const pic = (file, draw) => pending.push(new Promise(ok => { const i = new Image(); i.onload = () => { draw(i); t.needsUpdate = true; ok(); }; i.onerror = ok; i.src = baseUrl + file + ver; }));
pic('paintings.jpg', i => { const w = i.width / 4, h = i.height / 2; for (let k = 0; k < 8; k++) g.drawImage(i, (k % 4) * w, (k >> 2) * h, w, h, ...cell(k)); });
pic('rugs.jpg', i => { const w = i.width / 2, h = i.height / 2; for (let k = 0; k < 4; k++) g.drawImage(i, (k % 2) * w, (k >> 1) * h, w, h, (k % 2) * 512, (k >> 1) * 512, 512, 512); });
