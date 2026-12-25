#!/usr/bin/env node
// 把多张图纵向拼成一张：node scripts/stack.mjs <out.png> <img1> <img2> ...
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { findBrowser } from './lib/browser.mjs';

const [out, ...ins] = process.argv.slice(2);
if (!out || !ins.length) { console.error('用法：node scripts/stack.mjs <out.png> <img...>'); process.exit(1); }
const browser = await chromium.launch({ executablePath: findBrowser() });
const page = await browser.newPage({ viewport: { width: 1984, height: 800 } });
const imgs = ins.map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
await page.setContent(`<body style="margin:0;background:#1b1d22">${imgs.map(s => `<img src="${s}" style="display:block;width:1984px">`).join('')}</body>`);
await page.waitForTimeout(300);
await page.screenshot({ path: path.resolve(out), fullPage: true });
await browser.close();
console.log('✔ ' + path.resolve(out));
