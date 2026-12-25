#!/usr/bin/env node
// 自检：node scripts/check.mjs <deck/index.html> [--theme=名]
// 查：内容溢出/越界、字号过小、残留占位文案、图片加载失败、伪元素文字、缺备注、页面脚本报错
// 退出码：有 error 为 1，只有 warn 为 0
import path from 'node:path';
import { openDeck } from './lib/browser.mjs';

const argv = process.argv.slice(2);
const theme = (argv.find(a => a.startsWith('--theme=')) || '').split('=')[1];
const file = argv.find(a => !a.startsWith('--'));
if (!file) { console.error('用法：node scripts/check.mjs <deck/index.html> [--theme=名]'); process.exit(1); }

const { browser, page, errors } = await openDeck(path.resolve(file), { scale: 1, query: 'export=1' + (theme ? '&theme=' + theme : '') });
const issues = await page.evaluate(() => {
  const out = [];
  const PLACEHOLDER = /(lorem|ipsum|TODO|TBD|xxx+|请输入|占位|示例文字|标题文字|在此输入)/i;
  const slides = Array.from(document.querySelectorAll('.deck > .slide'));
  slides.forEach((slide, si) => {
    const p = (level, msg) => out.push({ slide: si + 1, level, msg });
    const sr = slide.getBoundingClientRect();
    const label = el => (el.textContent || el.getAttribute('src') || el.className || el.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 24);
    const all = slide.querySelectorAll('*');
    let tiny = 0;
    all.forEach(el => {
      if (el.closest('.notes')) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const decorative = el.closest('[data-pptx="raster"], .bleed, svg');
      // 越界
      if (!decorative && (r.right > sr.right + 1 || r.bottom > sr.bottom + 1 || r.left < sr.left - 1 || r.top < sr.top - 1)) {
        if (el.textContent.trim()) p('error', `元素超出页面边界：「${label(el)}」`);
      }
      // 文字被容器裁掉
      if (cs.overflow !== 'visible' && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2) && el.textContent.trim() && !el.matches('.slide, .img-frame, .bleed')) {
        p('error', `内容溢出容器：「${label(el)}」`);
      }
      // 直属文字检查
      const direct = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim());
      if (direct) {
        if (parseFloat(cs.fontSize) < 14 && !el.closest('svg, [data-chart]')) tiny++;
        if (PLACEHOLDER.test(el.textContent)) p('error', `疑似占位文案：「${label(el)}」`);
      }
      // 伪元素文字
      ['::before', '::after'].forEach(ps => {
        const c = getComputedStyle(el, ps).content;
        if (c && c !== 'none' && c !== 'normal' && c.replace(/["']/g, '').trim()) p('warn', `${ps} 里有文字 ${c}（转 PPTX 会丢失，请改成真实元素）`);
      });
      if (el.tagName === 'IMG' && (!el.complete || !el.naturalWidth)) p('error', `图片加载失败：${el.getAttribute('src')}`);
      if (el.tagName === 'IMG' && !el.closest('.img-frame, .bleed, [data-pptx="raster"], .cut') && !el.matches('.cut')) p('warn', `图片没有放进 .img-frame（透明物件请加 class="cut"）：${el.getAttribute('src')}`);
    });
    // SVG 内部越界检查（捕获图表折线/文字冲出 .chart 或页面画布）
    slide.querySelectorAll('svg').forEach(svg => {
      if (svg.closest('.notes, [data-pptx="raster"], .bleed')) return;
      const box = svg.closest('.chart') ? svg.closest('.chart').getBoundingClientRect() : svg.getBoundingClientRect();
      let overflowed = false;
      svg.querySelectorAll('path, polyline, polygon, rect, circle, ellipse, text').forEach(ch => {
        if (overflowed) return;
        const cr = ch.getBoundingClientRect();
        if (cr.width === 0 && cr.height === 0) return;
        if (cr.right > sr.right + 2 || cr.bottom > sr.bottom + 2 || cr.left < sr.left - 2 || cr.top < sr.top - 2) {
          p('error', `SVG 内部元素超出页面画布边界`);
          overflowed = true;
        } else if (svg.closest('.chart') && (cr.bottom > box.bottom + 8 || cr.top < box.top - 8 || cr.right > box.right + 12 || cr.left < box.left - 12)) {
          p('error', `图表元素溢出容器边界（请检查数值范围或轴刻度）`);
          overflowed = true;
        }
      });
    });
    if (tiny) p('warn', `${tiny} 处文字小于 14px（PPT 里会小于 10.5pt）`);
    // 文字和文字重叠（只查叶子文字块）
    const blocks = Array.from(all).filter(el => !el.closest('.notes, [data-pptx="raster"], svg') && Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim()))
      .map(el => {
        const rg = document.createRange(); rg.selectNodeContents(el);
        const b = rg.getBoundingClientRect();
        // 字框（ascent+descent）比字形高，单行大字按字号收紧，避免误报
        const fs = parseFloat(getComputedStyle(el).fontSize);
        const shrink = b.height < fs * 1.8 && b.height > fs ? (b.height - fs * 0.86) / 2 : 0;
        return { el, r: { left: b.left, right: b.right, top: b.top + shrink, bottom: b.bottom - shrink, width: b.width, height: b.height - shrink * 2 } };
      })
      .filter(b => b.r.width > 0);
    for (let a = 0; a < blocks.length; a++) for (let b = a + 1; b < blocks.length; b++) {
      const A = blocks[a], B = blocks[b];
      if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
      if (A.el.parentElement && A.el.parentElement === B.el.parentElement && getComputedStyle(A.el).display === 'inline' && getComputedStyle(B.el).display === 'inline') continue;
      const ix = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left);
      const iy = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
      // 行高留白会让文字框轻微相交，重叠面积超过较小框的 25% 才算真重叠
      const small = Math.min(A.r.width * A.r.height, B.r.width * B.r.height);
      if (ix > 4 && iy > 4 && ix * iy > small * 0.25) p('error', `文字重叠：「${label(A.el)}」和「${label(B.el)}」`);
    }
    if (!slide.querySelector('.notes')) p('info', '没有演讲者备注');
  });
  return out;
});
await browser.close();
errors.forEach(e => issues.push({ slide: 0, level: 'error', msg: '页面脚本报错：' + e }));

const icon = { error: '✖', warn: '⚠', info: '·' };
const errs = issues.filter(i => i.level === 'error').length;
const warns = issues.filter(i => i.level === 'warn').length;
issues.filter(i => i.level !== 'info').forEach(i => console.log(`${icon[i.level]} ${i.slide ? '第 ' + i.slide + ' 页：' : ''}${i.msg}`));
const noNotes = issues.filter(i => i.level === 'info').map(i => i.slide);
if (noNotes.length) console.log(`· 没有备注的页：${noNotes.join('、')}`);
console.log(errs ? `✖ 自检未通过：${errs} 个错误，${warns} 个提醒` : `✔ 自检通过${warns ? `（${warns} 个提醒）` : ''}`);
process.exit(errs ? 1 : 0);
