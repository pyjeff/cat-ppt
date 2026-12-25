#!/usr/bin/env node
// 双端对比：HTML 截图 vs PPTX 真实渲染（PowerPoint/WPS），逐页并排 + 相似度
// 用法：node scripts/compare.mjs <deck/index.html> <deck.pptx> [outDir]
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openDeck } from './lib/browser.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const themeFlag = (argv.find(a => a.startsWith('--theme=')) || '').split('=')[1];
const [htmlArg, pptxArg, outArg] = argv.filter(a => !a.startsWith('--'));
if (!htmlArg || !pptxArg) { console.error('用法：node scripts/compare.mjs <deck/index.html> <deck.pptx> [outDir]'); process.exit(1); }
const htmlPath = path.resolve(htmlArg), pptxPath = path.resolve(pptxArg);
const outDir = path.resolve(outArg || pptxPath.replace(/\.pptx$/i, '') + '_compare');
const htmlDir = path.join(outDir, 'html'), pptDir = path.join(outDir, 'pptx');
fs.mkdirSync(htmlDir, { recursive: true });

// 1. HTML 截图（1920 宽）
const { browser, page } = await openDeck(htmlPath, { scale: 1.5, query: 'export=1' + (themeFlag ? '&theme=' + themeFlag : '') });
const slides = await page.$$('.deck > .slide');
for (let i = 0; i < slides.length; i++) await slides[i].screenshot({ path: path.join(htmlDir, `slide-${String(i + 1).padStart(2, '0')}.png`) });

// 2. PPTX 渲染
let engine = '';
try {
  const out = execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(here, 'pptx2png.ps1'), pptxPath, pptDir, '1920'], { encoding: 'utf8' });
  engine = (out.match(/OK (\S+)/) || [])[1] || '';
} catch (e) {
  console.error('✖ PPTX 渲染失败（需要本机 PowerPoint 或 WPS）：', e.stderr || e.message);
  await browser.close(); process.exit(2);
}

// 3. 在浏览器里算相似度并拼对比图
const pairs = slides.map((_, i) => {
  const n = String(i + 1).padStart(2, '0');
  const read = f => fs.existsSync(f) ? 'data:image/png;base64,' + fs.readFileSync(f).toString('base64') : '';
  return { i: i + 1, html: read(path.join(htmlDir, `slide-${n}.png`)), ppt: read(path.join(pptDir, `slide-${n}.png`)) };
});
const sheet = await browser.newPage({ viewport: { width: 1360, height: 800 } });
await sheet.setContent('<body></body>');
const scores = await sheet.evaluate(async (pairs) => {
  const load = src => new Promise(r => { if (!src) return r(null); const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
  const W = 320, H = 180;
  function gray(im) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data; const g = new Float32Array(W * H);
    for (let k = 0; k < W * H; k++) g[k] = (d[k * 4] * .299 + d[k * 4 + 1] * .587 + d[k * 4 + 2] * .114);
    return g;
  }
  const res = [];
  for (const p of pairs) {
    const a = await load(p.html), b = await load(p.ppt);
    if (!a || !b) { res.push({ i: p.i, score: null }); continue; }
    const ga = gray(a), gb = gray(b);
    let diff = 0, hot = 0;
    for (let k = 0; k < ga.length; k++) { const d = Math.abs(ga[k] - gb[k]); diff += d; if (d > 40) hot++; }
    res.push({ i: p.i, score: +(100 - diff / ga.length / 255 * 100).toFixed(1), hotPct: +(hot / ga.length * 100).toFixed(1) });
  }
  return res;
}, pairs);

const rows = pairs.map((p, k) => {
  const s = scores[k];
  const tag = s.score == null ? '缺图' : `相似度 ${s.score}% · 明显差异 ${s.hotPct}%`;
  const bad = s.score != null && s.hotPct > 4;
  return `<div class="row"><div class="lab ${bad ? 'bad' : ''}">第 ${p.i} 页 · ${tag}</div>
    <div class="pair"><figure><img src="${p.html}"><figcaption>HTML</figcaption></figure><figure><img src="${p.ppt}"><figcaption>PPTX（${engine}）</figcaption></figure></div></div>`;
}).join('');
await sheet.setContent(`<style>body{margin:0;padding:20px;background:#17191e;color:#cfd3dc;font:15px 'Microsoft YaHei'}
  .row{margin-bottom:22px}.lab{margin:0 0 8px;font-weight:700}.lab.bad{color:#ff8a6b}
  .pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0}img{width:100%;display:block;border-radius:4px;background:#fff}
  figcaption{font-size:12px;opacity:.6;padding-top:4px}</style>${rows}`);
await sheet.waitForTimeout(300);
const sheetFile = path.join(outDir, 'compare.png');
await sheet.screenshot({ path: sheetFile, fullPage: true });
fs.writeFileSync(path.join(outDir, 'compare.json'), JSON.stringify({ engine, scores }, null, 2));
await browser.close();

console.log(`✔ 对比完成（渲染引擎：${engine}）→ ${sheetFile}`);
scores.forEach(s => console.log(`  第 ${String(s.i).padStart(2)} 页  相似度 ${s.score ?? '-'}%  明显差异 ${s.hotPct ?? '-'}%${s.hotPct > 4 ? '  ← 需检查' : ''}`));
