// 改過程式或圖檔之後、上線之前跑一次：node tools/version.mjs
// 依 js/ 和 assets/ 的內容算出版本號，寫進 3d.html。手機就不會把舊檔和新檔混在一起用（混用會打不開遊戲）
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), page = path.join(root, '3d.html');
const list = d => fs.readdirSync(path.join(root, d)).filter(f => !f.startsWith('.')).sort().map(f => `${d}/${f}`);
const js = list('js').filter(f => f.endsWith('.js')), hash = createHash('md5');
for (const f of [...js, ...list('assets')]) hash.update(f).update(fs.readFileSync(path.join(root, f)));
const v = hash.digest('hex').slice(0, 8);
// 先註冊版本對應再啟動平行請求，避免模組從第四層才開始下載 Three。
const preload = ['lib/three.core.js', 'lib/three.module.js',
  ...['main','core','world','en','enstory','cast','models','visitors','story','player',
    'porch','first-night','drowned','taoist','donate'].map(name => `js/${name}.js?v=${v}`)]
  .map(url => `  <link rel="modulepreload" href="./${url}">`).join('\n');
const block = `<script type="importmap">\n  { "imports": {\n${js.filter(f => f !== 'js/main.js').map(f => `    "./${f}": "./${f}?v=${v}"`).join(',\n')}\n  } }\n  </script>\n${preload}\n  <script type="module" src="./js/main.js?v=${v}"></script>`;
const old = fs.readFileSync(page, 'utf8'), find = /(?:<script type="importmap">[\s\S]*?<\/script>\s*(?:<link rel="modulepreload" [^>]*>\s*)*)?<script type="module" src="\.\/js\/main\.js[^"]*"><\/script>/;
if (!find.test(old)) { console.error('3d.html 裡找不到載入 js/main.js 的那一行'); process.exit(1); }
// 開場圖也帶版本號，不然換了圖，玩過的人還會看到舊的
const now = old.replace(find, block).replace(/(title-(?:wide|tall)\.jpg)(?:\?v=\w+)?/g, `$1?v=${v}`);
if (process.argv.includes('--check')) { console.log(now === old ? `版本號正確：${v}` : '版本號過期了，請執行 node tools/version.mjs'); process.exit(now === old ? 0 : 1); }
fs.writeFileSync(page, now);
console.log(`版本號：${v}`);
