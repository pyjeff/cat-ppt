// 启动本机 Chrome / Edge（不下载浏览器），打开 deck 并等待就绪
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CANDIDATES = [
  process.env.PF_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);

export function findBrowser() {
  const hit = CANDIDATES.find(p => fs.existsSync(p));
  if (!hit) throw new Error('找不到 Chrome 或 Edge，请设置环境变量 PF_BROWSER 指向浏览器可执行文件');
  return hit;
}

export async function openDeck(htmlPath, { scale = 2, query = 'export=1' } = {}) {
  const browser = await chromium.launch({
    executablePath: findBrowser(),
    args: ['--allow-file-access-from-files', '--font-render-hinting=none', '--disable-lcd-text'],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: scale });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const url = pathToFileURL(path.resolve(htmlPath)).href + (query ? '?' + query : '');
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pfReady === true, null, { timeout: 30000 });
  return { browser, page, errors };
}
