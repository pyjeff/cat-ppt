#!/usr/bin/env node
// 校准：测量「同一行文字」在浏览器和 PPT 渲染器里的垂直偏移，拟合修正公式
// 用法：node scripts/dev/calibrate.mjs [--font="Microsoft YaHei"] [--bold]
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { findBrowser } from '../lib/browser.mjs';

const require = createRequire(import.meta.url);
const PptxGenJS = require('pptxgenjs');
const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const FONT = ((argv.find(a => a.startsWith('--font=')) || '').split('=')[1] || 'Microsoft YaHei').replace(/"/g, '');
const BOLD = argv.includes('--bold');
const out = path.resolve(here, '../../out/calibrate');
fs.mkdirSync(out, { recursive: true });

const sizes = [16, 24, 34, 48, 76];
const ratios = [1.0, 1.2, 1.4, 1.65];
const cells = [];
ratios.forEach((r, ri) => sizes.forEach((f, fi) => cells.push({ f, r, L: Math.round(f * r * 100) / 100, x: fi * 256 + 16, y: ri * 180 + 16 })));
const TEXT = '国Hg';

// PPTX
const pres = new PptxGenJS(); pres.layout = 'LAYOUT_WIDE';
const s = pres.addSlide(); s.background = { color: 'FFFFFF' };
cells.forEach(c => s.addText(TEXT, { x: c.x / 96, y: c.y / 96, w: 230 / 96, h: c.L / 96, margin: 0, valign: 'top', fontFace: FONT, fontSize: c.f * 0.75, bold: BOLD, color: '000000', lineSpacing: c.L * 0.75, wrap: false, fit: 'none', isTextBox: true }));
const pptx = path.join(out, 'calib.pptx');
await pres.writeFile({ fileName: pptx });
execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(here, '../pptx2png.ps1'), pptx, path.join(out, 'ppt'), '2560'], { stdio: 'inherit' });

// HTML
const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;width:1280px;height:720px;background:#fff;position:relative">
${cells.map(c => `<div style="position:absolute;left:${c.x}px;top:${c.y}px;font:${BOLD ? 700 : 400} ${c.f}px/${c.L}px '${FONT}';white-space:nowrap;color:#000">${TEXT}</div>`).join('')}</body>`;
const browser = await chromium.launch({ executablePath: findBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
const htmlPng = path.join(out, 'html.png');
await page.screenshot({ path: htmlPng });

// 测量：每格第一行有墨迹的像素行（2x 坐标 → 除 2）
const measure = async (file) => page.evaluate(async ({ src, cells }) => {
  const im = new Image(); im.src = src; await im.decode();
  const c = document.createElement('canvas'); c.width = 2560; c.height = 1440;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0, 2560, 1440);
  const d = x.getImageData(0, 0, 2560, 1440).data;
  return cells.map(cell => {
    const x0 = cell.x * 2, x1 = (cell.x + 200) * 2, y0 = (cell.y - 14) * 2, y1 = (cell.y + 175) * 2;
    let top = null, bottom = null;
    for (let yy = y0; yy < y1; yy++) {
      let ink = false;
      for (let xx = x0; xx < x1; xx++) { const k = (yy * 2560 + xx) * 4; if (d[k] < 110) { ink = true; break; } }
      if (ink) { if (top === null) top = yy; bottom = yy; }
    }
    return { top: top / 2, bottom: bottom / 2 };
  });
}, { src: 'data:image/png;base64,' + fs.readFileSync(file).toString('base64'), cells });

await page.setViewportSize({ width: 1280, height: 720 });
const mh = await measure(htmlPng);
const mp = await measure(path.join(out, 'ppt', 'slide-01.png'));
await browser.close();

const rows = cells.map((c, i) => ({ f: c.f, r: c.r, L: c.L, dTop: +(mp[i].top - mh[i].top).toFixed(1), dH: +((mp[i].bottom - mp[i].top) - (mh[i].bottom - mh[i].top)).toFixed(1) }));
console.table(rows);
// 最小二乘拟合 dTop = a*L + b*f + c
const X = rows.map(r => [r.L, r.f, 1]), Y = rows.map(r => r.dTop);
const XtX = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], XtY = [0, 0, 0];
X.forEach((xr, i) => { for (let a = 0; a < 3; a++) { XtY[a] += xr[a] * Y[i]; for (let b = 0; b < 3; b++) XtX[a][b] += xr[a] * xr[b]; } });
const solve = (A, b) => { const n = 3, M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; for (let k = i + 1; k < n; k++) { const t = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= t * M[i][j]; } } const xx = Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let sum = M[i][n]; for (let j = i + 1; j < n; j++) sum -= M[i][j] * xx[j]; xx[i] = sum / M[i][i]; } return xx; };
const [a, b, c] = solve(XtX, XtY);
const resid = rows.map((r, i) => Math.abs(Y[i] - (a * r.L + b * r.f + c)));
const fit = { font: FONT, bold: BOLD, a: +a.toFixed(4), b: +b.toFixed(4), c: +c.toFixed(3), maxResidualPx: +Math.max(...resid).toFixed(2) };
console.log('拟合 dTop(px) = a*行高 + b*字号 + c →', fit);
fs.writeFileSync(path.join(out, `fit-${FONT.replace(/\s+/g, '_')}${BOLD ? '-bold' : ''}.json`), JSON.stringify({ fit, rows }, null, 2));
