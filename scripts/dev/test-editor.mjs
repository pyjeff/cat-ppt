#!/usr/bin/env node
// 编辑模式端到端测试：建测试 deck → 起 serve → 按 E、拖动、改字、Ctrl+S → 检查保存结果
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { findBrowser } from '../lib/browser.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const skill = path.resolve(here, '../..');
const dir = path.join(skill, 'out', 'test-edit');
fs.rmSync(dir, { recursive: true, force: true });
execFileSync('node', [path.join(skill, 'scripts/new-deck.mjs'), dir, '--theme=paper', '--title=编辑测试'], { stdio: 'ignore' });
// 塞一个图表页进去
let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
html = html.replace('<!-- 从 ppt-forge/layouts/library.html 复制需要的页型到这里 -->',
  `<section class="slide"><div class="pad"><h2 class="t-h1">图表页</h2><div class="chart" style="height:300px" data-chart='{"type":"bar","labels":["A","B"],"series":[{"name":"x","values":[3,5]}]}'></div></div></section>`);
fs.writeFileSync(path.join(dir, 'index.html'), html);

const port = 5399;
const srv = spawn('node', [path.join(skill, 'scripts/serve.mjs'), dir, `--port=${port}`], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const ok = [], bad = [];
const check = (cond, msg) => (cond ? ok : bad).push(msg);
const browser = await chromium.launch({ executablePath: findBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__pfReady === true);
  await page.waitForTimeout(1200); // 等入场动画结束
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.PFEditor && window.PFEditor.isOn());
  check(await page.$('#pf-ed-bar') !== null, '按 E 出现编辑工具栏');

  const h1 = page.locator('.slide.is-active h1');
  const b0 = await h1.boundingBox();
  await page.mouse.move(b0.x + 20, b0.y + 20); await page.mouse.down();
  await page.mouse.move(b0.x + 80, b0.y + 60, { steps: 5 }); await page.mouse.up();
  const b1 = await h1.boundingBox();
  check(Math.abs((b1.x - b0.x) - 60) < 3 && Math.abs((b1.y - b0.y) - 40) < 3, `拖动标题移动 (${(b1.x - b0.x).toFixed(0)}, ${(b1.y - b0.y).toFixed(0)})`);

  await h1.dblclick();
  await page.keyboard.type('改过的标题');
  await page.keyboard.press('Escape');
  check((await h1.textContent()).includes('改过的标题'), '双击改字');

  await page.keyboard.press('ArrowRight'); // 选中状态下方向键 = 微调
  const b2 = await h1.boundingBox();
  check(Math.abs(b2.x - b1.x - 1) < 1.5, '方向键微调 1px');

  await page.click('#pf-ed-bar [data-a="bigger"]');
  check(await h1.evaluate(n => n.style.fontSize !== ''), 'A+ 改字号');

  await page.keyboard.press('Control+z');
  check(await h1.evaluate(n => n.style.fontSize === ''), 'Ctrl+Z 撤销');

  await page.keyboard.press('Control+s');
  await page.waitForTimeout(600);
  const saved = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  check(fs.existsSync(path.join(dir, 'index.html.bak')), '首次保存生成 .bak 备份');
  check(saved.includes('改过的标题'), '保存内容包含改动');
  check(/style="[^"]*left:\s*61px/.test(saved), '保存了位置');
  for (const bad2 of ['pf-sel', 'pf-ed-bar', 'deck-stage', 'deck-chrome', 'is-active', 'contenteditable', 'data-index', 'data-chart-max', '<svg']) check(!saved.includes(bad2), `保存文件不含 ${bad2}`);

  // 重新打开保存的文件，翻页和图表正常
  const p2 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await p2.goto(`http://127.0.0.1:${port}/#/2`);
  await p2.waitForFunction(() => window.__pfReady === true);
  check(await p2.$('.slide.is-active .chart svg') !== null, '重新打开后图表正常渲染');
  check(!errs.length, '页面无脚本报错' + (errs.length ? '：' + errs.join(' | ') : ''));
} finally {
  await browser.close();
  srv.kill();
}
ok.forEach(m => console.log('✔ ' + m));
bad.forEach(m => console.log('✖ ' + m));
console.log(bad.length ? `✖ ${bad.length} 项失败` : `✔ 全部 ${ok.length} 项通过`);
process.exit(bad.length ? 1 : 0);
