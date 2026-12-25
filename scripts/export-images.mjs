#!/usr/bin/env node
// 只要图片：把每页导出为高清 PNG，并打包 zip（小红书图文、朋友圈、只发图的场合）
// 用法：node scripts/export-images.mjs <deck/index.html> [outDir] [--scale=2] [--theme=名]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { openDeck } from './lib/browser.mjs';

const require = createRequire(import.meta.url);
const JSZip = require('jszip');
const argv = process.argv.slice(2);
const flag = k => (argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1];
const pos = argv.filter(a => !a.startsWith('--'));
if (!pos[0]) { console.error('用法：node scripts/export-images.mjs <deck/index.html> [outDir] [--scale=2]'); process.exit(1); }
const html = path.resolve(pos[0]);
const out = path.resolve(pos[1] || path.join(path.dirname(html), 'dist', 'images'));
const scale = parseFloat(flag('scale') || '2');
fs.mkdirSync(out, { recursive: true });
fs.readdirSync(out).filter(f => /^\d+\.png$/.test(f)).forEach(f => fs.rmSync(path.join(out, f)));

const { browser, page } = await openDeck(html, { scale, query: 'export=1' + (flag('theme') ? '&theme=' + flag('theme') : '') });
const slides = await page.$$('.deck > .slide');
const zip = new JSZip();
let size = '';
for (let i = 0; i < slides.length; i++) {
  const name = String(i + 1).padStart(2, '0') + '.png';
  const buf = await slides[i].screenshot({ type: 'png' });
  fs.writeFileSync(path.join(out, name), buf);
  zip.file(name, buf);
  if (!size) { const b = await slides[i].boundingBox(); size = `${Math.round(b.width * scale)}×${Math.round(b.height * scale)}`; }
}
await browser.close();
const zipFile = path.join(path.dirname(out), 'images.zip');
fs.writeFileSync(zipFile, await zip.generateAsync({ type: 'nodebuffer' }));
console.log(`✔ 已导出 ${slides.length} 张 ${size} PNG → ${out}`);
console.log(`  打包：${zipFile}`);
