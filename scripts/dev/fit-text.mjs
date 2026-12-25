#!/usr/bin/env node
// 按设计稿量出的文字框，自动算出字号、行距和位置，写回分页片段（设计稿先行还原用）
// 用法：node scripts/dev/fit-text.mjs <deck 目录>
//
// 片段里给文字元素写 data-box，值是 design/map/sN.json 里的块编号（多块用 + 合并），或直接写 "x,y,w,h"：
//   <h1 class="abs" data-box="2">水的三态变化</h1>
//   <h2 class="abs" data-box="5+6" data-align="left">冰和水，<br>可以互相变</h2>
//   data-align：left（默认）| center | right；data-fit="h" 按高度定字号（单字、数字等宽度不可靠时）
// 工具会：组装 → 浏览器里逐个测“墨迹”边界（字形实际像素）→ 让墨迹贴合框 → 把 left/top/font-size/line-height 写进元素 style → 再组装
// 字体、字重、颜色、字间距仍由你在 CSS 里定；它只管尺寸和位置。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openDeck } from '../lib/browser.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(process.argv[2] || '.');
const assemble = () => execFileSync(process.execPath, [path.join(here, '../assemble.mjs'), dir, '--force'], { stdio: 'pipe' });
const slideFiles = fs.readdirSync(path.join(dir, 'slides')).filter(f => /^s\d+\.html$/.test(f)).sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)));

// 每页的框表
const boxesOf = {};
slideFiles.forEach((f, i) => {
  const mp = path.join(dir, 'design/map', `s${parseInt(f.slice(1))}.json`);
  boxesOf[i + 1] = fs.existsSync(mp) ? JSON.parse(fs.readFileSync(mp, 'utf8')).boxes : [];
});

assemble();
const { browser, page } = await openDeck(path.join(dir, 'index.html'), { scale: 1 });
const results = await page.evaluate(boxesOf => {
  const cv = document.createElement('canvas').getContext('2d');
  const out = {};
  const resolve = (n, spec) => {
    if (/^[\d.]+,[\d.]+,[\d.]+,[\d.]+$/.test(spec)) { const [x, y, w, h] = spec.split(',').map(Number); return { x, y, w, h }; }
    const bs = spec.split('+').map(id => (boxesOf[n] || []).find(b => b.id === +id)).filter(Boolean);
    if (!bs.length) return null;
    const x0 = Math.min(...bs.map(b => b.x)), y0 = Math.min(...bs.map(b => b.y));
    const x1 = Math.max(...bs.map(b => b.x + b.w)), y1 = Math.max(...bs.map(b => b.y + b.h));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  // 一行文字的墨迹：逐个文本节点按各自字体测量
  function lineInk(el, lineIdx) {
    const runs = []; let li = 0;
    const walk = node => {
      for (const c of node.childNodes) {
        if (c.nodeName === 'BR') { li++; continue; }
        if (c.nodeType === 3) { if (li === lineIdx && c.textContent.trim()) runs.push([c.textContent, c.parentElement]); }
        else if (c.nodeType === 1) walk(c);
      }
    };
    walk(el);
    let w = 0, asc = 0, desc = 0, left = null, right = 0;
    runs.forEach(([t, host], k) => {
      const cs = getComputedStyle(host);
      cv.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      cv.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
      const s = k === 0 ? t.replace(/^\s+/, '') : t;
      const m = cv.measureText(s);
      if (left === null) left = -m.actualBoundingBoxLeft;
      right = w + m.actualBoundingBoxRight;
      w += m.width;
      asc = Math.max(asc, m.actualBoundingBoxAscent); desc = Math.max(desc, m.actualBoundingBoxDescent);
    });
    return { adv: w, left: left || 0, right, asc, desc };
  }
  function baselines(el) {
    // 在每行开头插入 0 高度标记，读出各行基线
    const marks = [];
    const mk = () => { const s = document.createElement('span'); s.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; return s; };
    const first = mk(); el.insertBefore(first, el.firstChild); marks.push(first);
    el.querySelectorAll('br').forEach(br => { const s = mk(); br.after(s); marks.push(s); });
    const top = el.getBoundingClientRect();
    const r = marks.map(s => s.getBoundingClientRect().bottom - top.top);
    marks.forEach(s => s.remove());
    return r;
  }
  document.querySelectorAll('.slide').forEach(slide => {
    const n = +slide.dataset.slide;
    const sr = slide.getBoundingClientRect();
    slide.querySelectorAll('[data-box]').forEach(el => {
      const spec = el.dataset.box, box = resolve(n, spec);
      if (!box) { (out[n] ||= []).push({ spec, error: '找不到框' }); return; }
      const align = el.dataset.align || 'left';
      el.style.position = 'absolute'; el.style.whiteSpace = 'nowrap'; el.style.left = '0px'; el.style.top = '0px';
      el.style.margin = '0'; el.style.width = 'auto'; el.style.fontSize = '100px'; el.style.lineHeight = '1.3';
      const nLines = el.querySelectorAll('br').length + 1;
      const inks = [...Array(nLines)].map((_, i) => lineInk(el, i));
      let fs;
      if (el.dataset.fit === 'h') {
        const one = inks[0].asc + inks[0].desc;
        fs = nLines === 1 ? 100 * box.h / one : 100 * box.h / (one + (nLines - 1) * 130);
      } else {
        const widest = Math.max(...inks.map(k => k.right - k.left));
        fs = 100 * box.w / widest;
      }
      fs = Math.round(fs * 2) / 2;
      el.style.fontSize = fs + 'px';
      // 统一中括号：子元素若写了 em 字号会一起缩放
      const ink2 = [...Array(nLines)].map((_, i) => lineInk(el, i));
      let lh = 1.3;
      if (nLines > 1) {
        const pitch = (box.h - ink2[0].asc - ink2[nLines - 1].desc) / (nLines - 1);
        lh = Math.max(0.9, pitch / fs);
      }
      el.style.lineHeight = lh.toFixed(3);
      const bl = baselines(el);
      const top = box.y - (bl[0] - ink2[0].asc);
      const er = el.getBoundingClientRect();
      let left;
      if (align === 'center') left = box.x + box.w / 2 - er.width / 2;
      else if (align === 'right') left = box.x + box.w - (er.width - (ink2[0].adv - ink2[0].right));
      else left = box.x - ink2[0].left;
      if (align !== 'left') el.style.textAlign = align;
      (out[n] ||= []).push({ spec, style: `left:${left.toFixed(1)}px; top:${top.toFixed(1)}px; font-size:${fs}px; line-height:${lh.toFixed(3)}; white-space:nowrap;` + (align !== 'left' ? ` text-align:${align};` : '') });
      void sr;
    });
  });
  return out;
}, boxesOf);
await browser.close();

let total = 0, errs = 0;
slideFiles.forEach((f, i) => {
  const list = results[i + 1] || [];
  if (!list.length) return;
  const file = path.join(dir, 'slides', f);
  let src = fs.readFileSync(file, 'utf8');
  for (const r of list) {
    if (r.error) { console.log(`✖ ${f} data-box="${r.spec}" ${r.error}`); errs++; continue; }
    const esc = r.spec.replace(/[.+]/g, m => '\\' + m);
    // 找到含这个 data-box 的开始标签：保留作者写的其他样式，只替换定位相关的属性
    const FIT = /^(left|top|font-size|line-height|white-space|text-align)$/;
    src = src.replace(new RegExp(`<[a-z0-9]+\\b[^>]*\\bdata-box="${esc}"[^>]*>`, 'i'), tag => {
      let own = '';
      tag = tag.replace(/\s+style="([^"]*)"/g, (m, s) => {
        own += s.split(';').map(x => x.trim()).filter(x => x && !FIT.test(x.split(':')[0].trim())).map(x => x + '; ').join('');
        return '';
      });
      return tag.replace(`data-box="${r.spec}"`, `data-box="${r.spec}" style="${own}${r.style}"`);
    });
    total++;
  }
  fs.writeFileSync(file, src);
});
assemble();
console.log(`✔ 已定位 ${total} 个文字块${errs ? `，${errs} 个失败` : ''}`);
