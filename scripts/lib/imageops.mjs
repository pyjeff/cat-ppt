// 借用浏览器 canvas 做图片处理（不依赖 sharp 等原生库）
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { findBrowser } from './browser.mjs';

let _browser = null;
async function page() {
  if (!_browser) _browser = await chromium.launch({ executablePath: findBrowser() });
  return _browser.newPage();
}
export async function closeImageOps() { if (_browser) { await _browser.close(); _browser = null; } }

const mimeOf = buf => buf.slice(8, 12).toString() === 'WEBP' ? 'image/webp' : buf[0] === 0x89 ? 'image/png' : 'image/jpeg';
const dataUrl = file => { const b = fs.readFileSync(file); return `data:${mimeOf(b)};base64,` + b.toString('base64'); };

// 图片信息：尺寸、是否有透明像素、四角颜色
export async function inspect(file) {
  const p = await page();
  const r = await p.evaluate(async src => {
    const im = new Image(); im.src = src; await im.decode();
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let transparent = 0;
    for (let k = 3; k < d.length; k += 4 * 7) if (d[k] < 250) transparent++;
    const px = (u, v) => { const k = (v * c.width + u) * 4; return '#' + [d[k], d[k + 1], d[k + 2]].map(n => n.toString(16).padStart(2, '0')).join(''); };
    return { w: c.width, h: c.height, transparentRatio: transparent / (d.length / 4 / 7), corners: [px(2, 2), px(c.width - 3, 2), px(2, c.height - 3), px(c.width - 3, c.height - 3)] };
  }, dataUrl(file));
  await p.close();
  return r;
}

// 抠掉纯色底（默认取四角平均色），输出带透明通道的 PNG，并裁掉四周透明边
export async function keyOut(file, out, { tolerance = 60, soft = 40, trim = true } = {}) {
  const p = await page();
  const res = await p.evaluate(async ({ src, tolerance, soft, trim }) => {
    const im = new Image(); im.src = src; await im.decode();
    const W = im.naturalWidth, H = im.naturalHeight;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const img = x.getImageData(0, 0, W, H); const d = img.data;
    const sample = [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3]].map(([u, v]) => { const k = (v * W + u) * 4; return [d[k], d[k + 1], d[k + 2]]; });
    const key = [0, 1, 2].map(i => sample.reduce((s, a) => s + a[i], 0) / 4);
    const isGreen = key[1] > 150 && key[0] < 120 && key[2] < 120;
    for (let k = 0; k < d.length; k += 4) {
      const dist = Math.hypot(d[k] - key[0], d[k + 1] - key[1], d[k + 2] - key[2]);
      if (dist < tolerance) d[k + 3] = 0;
      else if (dist < tolerance + soft) {
        d[k + 3] = Math.round(255 * (dist - tolerance) / soft);
        if (isGreen) d[k + 1] = Math.min(d[k + 1], Math.max(d[k], d[k + 2])); // 去绿边
      } else if (isGreen && d[k + 1] > Math.max(d[k], d[k + 2]) + 30) d[k + 1] = Math.max(d[k], d[k + 2]);
    }
    x.putImageData(img, 0, 0);
    let out = c;
    if (trim) {
      let x0 = W, y0 = H, x1 = 0, y1 = 0;
      for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) if (d[(v * W + u) * 4 + 3] > 8) { if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
      if (x1 > x0 && y1 > y0) {
        const pad = 8; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
        out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
        out.getContext('2d').drawImage(c, -x0, -y0);
      }
    }
    return { data: out.toDataURL('image/png'), w: out.width, h: out.height, key: key.map(Math.round) };
  }, { src: dataUrl(file), tolerance, soft, trim });
  await p.close();
  fs.writeFileSync(out, Buffer.from(res.data.split(',')[1], 'base64'));
  return res;
}

// 裁掉透明图四周的空白（原地覆盖），返回新尺寸
export async function trimAlpha(file, out = file, pad = 4) {
  const p = await page();
  const res = await p.evaluate(async ({ src, pad }) => {
    const im = new Image(); im.src = src; await im.decode();
    const W = im.naturalWidth, H = im.naturalHeight;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) if (d[(v * W + u) * 4 + 3] > 8) { if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
    if (x1 < 0) return null;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
    const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
    o.getContext('2d').drawImage(c, -x0, -y0);
    return { data: o.toDataURL('image/png'), w: o.width, h: o.height };
  }, { src: dataUrl(file), pad });
  await p.close();
  if (res) fs.writeFileSync(out, Buffer.from(res.data.split(',')[1], 'base64'));
  return res && { w: res.w, h: res.h };
}

// 网格拼图（2×2 总览等）
export async function grid(files, out, { cols = 2, width = 1920, gap = 16, labels = [] } = {}) {
  const p = await page();
  await p.setViewportSize({ width, height: 800 });
  const cellW = Math.floor((width - gap * (cols + 1)) / cols);
  await p.setContent(`<body style="margin:0;background:#1b1d22;font:16px 'Microsoft YaHei';color:#c9ccd6">
    <div style="display:grid;grid-template-columns:repeat(${cols},${cellW}px);gap:${gap}px;padding:${gap}px">
    ${files.map((f, i) => `<div><img src="${dataUrl(f)}" style="width:${cellW}px;display:block;border-radius:6px">${labels[i] ? `<div style="padding-top:6px">${labels[i]}</div>` : ''}</div>`).join('')}
    </div></body>`);
  await p.waitForTimeout(300);
  await p.screenshot({ path: out, fullPage: true });
  await p.close();
}
