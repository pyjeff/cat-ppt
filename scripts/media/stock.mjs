#!/usr/bin/env node
// 开放授权图库（Openverse，无需 API Key，仅允许商用授权）
//   搜索并出缩略图拼图：node scripts/media/stock.mjs search "coffee shop interior" [--n=12] [--sheet=out.png] [--aspect=wide|tall|square]
//   下载原图并登记：    node scripts/media/stock.mjs get <id> <deck/media/文件名.jpg>
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { findBrowser } from '../lib/browser.mjs';
import { addCredit } from './credits.mjs';

const API = 'https://api.openverse.org/v1/images/';
const UA = { 'User-Agent': 'ppt-forge/0.1 (slide asset fetcher)' };
const [cmd, ...rest] = process.argv.slice(2);
const flags = Object.fromEntries(rest.filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || true]; }));
const pos = rest.filter(a => !a.startsWith('--'));
const CACHE = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../../out/.stock-cache');
fs.mkdirSync(CACHE, { recursive: true });

async function getJson(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return r.json();
}

if (cmd === 'search') {
  const q = pos[0];
  if (!q) { console.error('缺少搜索词'); process.exit(1); }
  const n = parseInt(flags.n || '12', 10);
  const params = new URLSearchParams({ q, page_size: String(Math.min(40, n * 2)), license_type: 'commercial', mature: 'false' });
  if (flags.cc0) params.set('license', 'cc0');   // 只要 CC0：免署名、多为专业图库，画质更稳
  if (flags.aspect) params.set('aspect_ratio', flags.aspect);
  params.set('size', flags.size || 'large');
  const data = await getJson(API + '?' + params);
  const items = (data.results || []).filter(x => (x.width || 0) >= 1200).slice(0, n);
  items.forEach((x, i) => fs.writeFileSync(path.join(CACHE, x.id + '.json'), JSON.stringify(x)));
  items.forEach((x, i) => console.log(`${String(i + 1).padStart(2)}. ${x.id}  ${x.width}×${x.height}  ${x.license.toUpperCase()} ${x.license_version || ''}  「${(x.title || '').slice(0, 40)}」 by ${x.creator || '未知'}`));
  if (flags.sheet && items.length) {
    const browser = await chromium.launch({ executablePath: findBrowser() });
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const thumbs = [];
    for (const x of items) {
      try {
        const r = await fetch(x.thumbnail, { headers: UA });
        thumbs.push('data:image/jpeg;base64,' + Buffer.from(await r.arrayBuffer()).toString('base64'));
      } catch { thumbs.push(''); }
    }
    await page.setContent(`<body style="margin:0;background:#222;font:14px sans-serif;color:#eee"><div style="display:grid;grid-template-columns:repeat(4,290px);gap:10px;padding:10px">
      ${items.map((x, i) => `<div><img src="${thumbs[i]}" style="width:290px;height:190px;object-fit:cover;display:block"><div>${i + 1}. ${x.width}×${x.height}</div></div>`).join('')}</div></body>`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.resolve(flags.sheet), fullPage: true });
    await browser.close();
    console.log('缩略图拼图：' + path.resolve(flags.sheet));
  }
} else if (cmd === 'get') {
  const [id, out] = pos;
  if (!id || !out) { console.error('用法：stock.mjs get <id> <输出文件>'); process.exit(1); }
  let meta;
  const cached = path.join(CACHE, id + '.json');
  meta = fs.existsSync(cached) ? JSON.parse(fs.readFileSync(cached, 'utf8')) : await getJson(API + id + '/');
  const r = await fetch(meta.url, { headers: UA, redirect: 'follow' });
  if (!r.ok) { console.error(`✖ 下载失败 HTTP ${r.status}：${meta.url}`); process.exit(1); }
  let buf = Buffer.from(await r.arrayBuffer());
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  // 统一转成真正的 JPEG（图库常返回 WebP），并拿到实际尺寸
  const browser = await chromium.launch({ executablePath: findBrowser() });
  const page = await browser.newPage();
  const mime = buf.slice(8, 12).toString() === 'WEBP' ? 'image/webp' : buf[0] === 0x89 ? 'image/png' : 'image/jpeg';
  const res = await page.evaluate(async (src) => {
    const im = new Image(); im.src = src; await im.decode();
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    c.getContext('2d').drawImage(im, 0, 0);
    return { w: c.width, h: c.height, data: c.toDataURL('image/jpeg', 0.92) };
  }, `data:${mime};base64,` + buf.toString('base64'));
  await browser.close();
  buf = Buffer.from(res.data.split(',')[1], 'base64');
  fs.writeFileSync(out, buf);
  meta.realSize = `${res.w}×${res.h}`;
  if (res.w < 1600) console.log(`  ⚠ 实际只有 ${res.w}×${res.h}，适合局部配图，不适合全屏大图`);
  addCredit(out, {
    source: 'Openverse', title: meta.title, creator: meta.creator, creatorUrl: meta.creator_url,
    license: `${(meta.license || '').toUpperCase()} ${meta.license_version || ''}`.trim(), licenseUrl: meta.license_url,
    landing: meta.foreign_landing_url, provider: meta.provider, size: meta.realSize,
  });
  console.log(`✔ ${out}（${(buf.length / 1024).toFixed(0)} KB，${meta.license.toUpperCase()}，作者 ${meta.creator}）`);
} else {
  console.error('命令：search | get'); process.exit(1);
}
