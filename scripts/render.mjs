#!/usr/bin/env node
// 逐页截图：node scripts/render.mjs <deck/index.html> [outDir] [--theme=nebula] [--scale=1] [--sheet]
//   --sheet 额外生成一张总览拼图 contact-sheet.png（每行 3 页）
import path from 'node:path';
import fs from 'node:fs';
import { openDeck } from './lib/browser.mjs';

const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const pos = args.filter(a => !a.startsWith('--'));
if (!pos[0]) { console.error('用法：node scripts/render.mjs <deck/index.html> [outDir] [--theme=名] [--scale=1] [--sheet]'); process.exit(1); }
const htmlPath = path.resolve(pos[0]);
const outDir = path.resolve(pos[1] || path.join(path.dirname(htmlPath), 'shots'));
const scale = parseFloat(flags.scale || '1');
const query = 'export=1' + (flags.theme ? '&theme=' + flags.theme : '');

const { browser, page, errors } = await openDeck(htmlPath, { scale, query });
fs.mkdirSync(outDir, { recursive: true });
const slides = await page.$$('.deck > .slide');
const names = await page.$$eval('.deck > .slide', ss => ss.map((s, i) => s.dataset.name || String(i + 1)));
const files = [];
for (let i = 0; i < slides.length; i++) {
  const f = path.join(outDir, `slide-${String(i + 1).padStart(2, '0')}.png`);
  await slides[i].screenshot({ path: f });
  files.push(f);
}

if (flags.sheet) {
  // 用浏览器拼一张总览图
  const cols = Math.min(3, files.length), tw = 640, th = 360, gap = 16;
  const heading = flags.heading ? `<div style="padding:${gap}px ${gap}px 0;font-size:22px;font-weight:700;color:#fff">${String(flags.heading)}</div>` : '';
  const rows = Math.ceil(files.length / cols);
  const imgs = files.map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
  const sheet = await browser.newPage({ viewport: { width: cols * tw + (cols + 1) * gap, height: rows * (th + 28) + (rows + 1) * gap }, deviceScaleFactor: 1 });
  await sheet.setContent(`<body style="margin:0;background:#1b1d22;font:16px 'Microsoft YaHei';color:#c9ccd6">${heading}
    <div style="display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:${gap}px;padding:${gap}px">
    ${imgs.map((src, i) => `<div><img src="${src}" style="width:${tw}px;height:${th}px;display:block;border-radius:6px"><div style="padding-top:8px">${names[i]}</div></div>`).join('')}
    </div></body>`);
  const f = path.join(outDir, 'contact-sheet.png');
  await sheet.screenshot({ path: f, fullPage: true });
  console.log('总览图：' + f);
}
await browser.close();
console.log(`✔ 已截图 ${files.length} 页 → ${outDir}`);
if (errors.length) { console.log('⚠ 页面脚本报错：'); errors.forEach(e => console.log('  - ' + e)); }
