#!/usr/bin/env node
// HTML deck → PPTX
// 用法：node scripts/html2pptx.mjs <deck/index.html> [out.pptx] [--mode=editable|image] [--flatten] [--theme=名] [--debug]
//   editable（默认）：文字、图片、图表、纯色形状为原生元素；其余装饰（SVG、渐变块、伪元素、旋转元素、
//                    data-pptx="raster" 整块）各自转成一张透明 PNG，按原层级放置，都能单独拖动
//   --flatten       ：装饰合成一张背景图（旧做法，元素最少）
//   image           ：每页一张高清截图，外观完全一致但不可编辑
// 动画：data-anim → 翻页后自动错峰淡入；<section data-transition="fade|push|morph"> → 切换效果；
//       data-morph-id 相同的元素在相邻两页之间做一镜到底（PowerPoint 2019+/365）
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { openDeck } from './lib/browser.mjs';
import { extractInPage, imageDataInPage, trimInPage } from './lib/extract.mjs';
import { textOffsetPx } from './lib/calib.mjs';
import { postProcess } from './lib/pptx-post.mjs';

const require = createRequire(import.meta.url);
const PptxGenJS = require('pptxgenjs');

const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const pos = args.filter(a => !a.startsWith('--'));
if (!pos[0]) { console.error('用法：node scripts/html2pptx.mjs <deck/index.html> [out.pptx] [--mode=editable|image] [--flatten]'); process.exit(1); }
const htmlPath = path.resolve(pos[0]);
const outPath = path.resolve(pos[1] || htmlPath.replace(/\.html?$/i, '') + (flags.mode === 'image' ? '.image.pptx' : '.pptx'));
const mode = flags.mode === 'image' ? 'image' : 'editable';
const flatten = !!flags.flatten;
const SCALE = 2;

const IN = px => +(px / 96).toFixed(4);     // 96px = 1in（1280×720 = 13.333×7.5in）
const PT = px => +(px * 0.75).toFixed(2);   // 1px = 0.75pt
const T = a => Math.round((1 - Math.max(0, Math.min(1, a))) * 100); // alpha → transparency

async function main() {
  const t0 = Date.now();
  const { browser, page, errors } = await openDeck(htmlPath, { scale: SCALE, query: 'export=1' + (flags.theme ? '&theme=' + flags.theme : '') });
  const pres = new PptxGenJS();
  const size = await page.$eval('.deck > .slide', s => { const r = s.getBoundingClientRect(); return { w: r.width, h: r.height }; });
  pres.defineLayout({ name: 'PF', width: IN(size.w), height: IN(size.h) });
  pres.layout = 'PF';
  pres.title = (await page.title()) || path.basename(htmlPath);
  pres.author = 'cat-ppt';

  const report = { file: htmlPath, out: outPath, mode, flatten, size, slides: [], warnings: [] };
  const slideHandles = await page.$$('.deck > .slide');
  const eaMap = {};
  const slideMeta = [];

  if (mode === 'image') {
    const meta = await page.$$eval('.deck > .slide', ss => ss.map(s => { const n = s.querySelector('.notes'); return { notes: n ? n.textContent.trim() : '', transition: s.dataset.transition || document.documentElement.dataset.transition || '' }; }));
    for (let i = 0; i < slideHandles.length; i++) {
      const buf = await slideHandles[i].screenshot({ type: 'png' });
      const s = pres.addSlide();
      s.background = { data: 'image/png;base64,' + buf.toString('base64') };
      if (meta[i].notes) s.addNotes(meta[i].notes);
      slideMeta.push({ transition: meta[i].transition === 'morph' ? 'fade' : meta[i].transition });
      report.slides.push({ index: i + 1, image: true });
    }
  } else {
    const { slides, warnings } = await page.evaluate(extractInPage, { flatten });
    report.warnings.push(...warnings);
    const dbg = flags.debug ? outPath.replace(/\.pptx$/i, '') + '_debug' : null;
    if (dbg) fs.mkdirSync(dbg, { recursive: true });

    for (let i = 0; i < slides.length; i++) {
      const data = slides[i];
      const s = pres.addSlide();
      const count = { text: 0, image: 0, shape: 0, chart: 0, island: 0 };
      let animSeq = 0;
      const nameOf = (it, fallback) => {
        if (it.morph) return '!!' + it.morph;
        if (it.anim) return `pfA${String(it.animOrder || 0).padStart(2, '0')}_${++animSeq}`;
        return (it.name || fallback || '').replace(/[<>&"]/g, '').slice(0, 40) || undefined;
      };

      // 背景：纯色直接用 PPT 背景色（可改）；有渐变/纹理/伪元素时截背景图
      if (data.bgImage) {
        if (!flatten) await page.evaluate(() => document.documentElement.classList.add('pf-bg'));
        const bgBuf = await slideHandles[i].screenshot({ type: 'jpeg', quality: 92 });
        await page.evaluate(() => document.documentElement.classList.remove('pf-bg'));
        s.background = { data: 'image/jpeg;base64,' + bgBuf.toString('base64') };
        if (dbg) fs.writeFileSync(path.join(dbg, `bg-${String(i + 1).padStart(2, '0')}.jpg`), bgBuf);
      } else s.background = { color: data.bg };

      for (const it of data.items) {
        try {
          if (it.type === 'shape') { addShape(pres, s, it, nameOf(it, '形状')); count.shape++; }
          else if (it.type === 'image') {
            const uri = await page.evaluate(imageDataInPage, { ...it, scale: SCALE });
            s.addImage({ data: uri.replace(/^data:/, ''), x: IN(it.x), y: IN(it.y), w: IN(it.w), h: IN(it.h), rotate: it.rotate || undefined, transparency: it.opacity < 1 ? T(it.opacity) : undefined, objectName: nameOf(it, '图片') });
            count.image++;
          }
          else if (it.type === 'text') { addText(s, it, eaMap, nameOf(it)); count.text++; }
          else if (it.type === 'chart') { addChart(pres, s, it, nameOf(it, '图表')); count.chart++; }
          else if (it.type === 'island') {
            const pic = await islandShot(page, slideHandles[i], it, size);
            if (!pic) continue;
            s.addImage({ data: pic.data.replace(/^data:/, ''), x: IN(pic.x), y: IN(pic.y), w: IN(pic.w), h: IN(pic.h), objectName: nameOf(it, it.why) });
            if (dbg) fs.writeFileSync(path.join(dbg, `s${i + 1}-${it.id}.png`), Buffer.from(pic.data.split(',')[1], 'base64'));
            count.island++;
          }
        } catch (e) {
          report.warnings.push(`第 ${i + 1} 页：${it.type} 转换失败：${e.message}`);
        }
      }
      if (data.notes) s.addNotes(data.notes);
      slideMeta.push({ transition: data.transition, transitionDur: data.transitionDur });
      if (dbg) fs.writeFileSync(path.join(dbg, `items-${String(i + 1).padStart(2, '0')}.json`), JSON.stringify(data, null, 1));
      report.slides.push({ index: i + 1, ...count });
    }
  }

  await browser.close();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const raw = await pres.write({ outputType: 'nodebuffer' });
  const { buf, stats } = await postProcess(raw, { eaMap, slides: slideMeta });
  fs.writeFileSync(outPath, buf);
  report.post = stats;
  report.pageErrors = errors;
  report.seconds = +((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(outPath.replace(/\.pptx$/i, '.report.json'), JSON.stringify(report, null, 2));

  console.log(`✔ 已生成 ${outPath}`);
  console.log(`  模式：${mode === 'image' ? '图片版（不可编辑）' : flatten ? '可编辑版（装饰合成背景）' : '可编辑版（物件独立）'} · ${report.slides.length} 页 · ${Math.round(size.w)}×${Math.round(size.h)} · ${report.seconds}s`);
  if (mode === 'editable') {
    const sum = report.slides.reduce((a, s) => { for (const k in s) if (typeof s[k] === 'number' && k !== 'index') a[k] = (a[k] || 0) + s[k]; return a; }, {});
    console.log(`  原生元素：文本框 ${sum.text || 0} · 图片 ${sum.image || 0} · 形状 ${sum.shape || 0} · 图表 ${sum.chart || 0} · 独立装饰图 ${sum.island || 0}`);
  }
  if (stats.transitions || stats.animated) console.log(`  动画：切换 ${stats.transitions} 页 · 入场动画 ${stats.animated} 个对象`);
  if (report.warnings.length) { console.log(`  ⚠ ${report.warnings.length} 条提示：`); report.warnings.forEach(w => console.log('    - ' + w)); }
  if (errors.length) { console.log('  ⚠ 页面脚本报错：'); errors.forEach(e => console.log('    - ' + e)); }
}

// 孤岛：只显示该元素，透明背景截整页，再在元素附近（含阴影、伪元素外溢余量）裁掉透明边
async function islandShot(page, slideHandle, it, size) {
  const pad = 120;
  const region = {
    x0: Math.max(0, it.x - pad) * SCALE, y0: Math.max(0, it.y - pad) * SCALE,
    x1: Math.min(size.w, it.x + it.w + pad) * SCALE, y1: Math.min(size.h, it.y + it.h + pad) * SCALE,
  };
  await page.evaluate(id => { document.documentElement.classList.add('pf-iso'); document.querySelector(`[data-pf-island="${id}"]`).setAttribute('data-pf-cur', ''); }, it.id);
  const buf = await slideHandle.screenshot({ omitBackground: true, type: 'png' });
  await page.evaluate(id => { document.documentElement.classList.remove('pf-iso'); document.querySelector(`[data-pf-island="${id}"]`).removeAttribute('data-pf-cur'); }, it.id);
  const t = await page.evaluate(trimInPage, { src: 'data:image/png;base64,' + buf.toString('base64'), region });
  if (!t) return null;
  return { data: t.data, x: t.x / SCALE, y: t.y / SCALE, w: t.w / SCALE, h: t.h / SCALE };
}

function addShape(pres, s, it, name) {
  const shapeType = it.kind === 'ellipse' ? pres.ShapeType.ellipse : it.kind === 'roundRect' ? pres.ShapeType.roundRect : pres.ShapeType.rect;
  const opt = { x: IN(it.x), y: IN(it.y), w: IN(it.w), h: IN(it.h), objectName: name };
  opt.fill = it.fill ? { color: it.fill.hex, transparency: T(it.fill.a) } : { type: 'none' };
  if (it.line) {
    // CSS 边框画在盒子内侧，PPT 线条居中，往里收半个线宽
    const hw = it.line.w / 2;
    Object.assign(opt, { x: IN(it.x + hw), y: IN(it.y + hw), w: IN(it.w - it.line.w), h: IN(it.h - it.line.w) });
    opt.line = { color: it.line.hex, width: PT(it.line.w), transparency: T(it.line.a), dashType: it.line.dash ? 'dash' : 'solid' };
  } else opt.line = { type: 'none' };
  if (it.kind === 'roundRect') opt.rectRadius = IN(it.radius);
  if (it.shadow) {
    const sh = it.shadow;
    opt.shadow = {
      type: 'outer', color: sh.hex, opacity: Math.max(0, Math.min(1, sh.a)),
      blur: PT(sh.blur), offset: PT(Math.hypot(sh.x, sh.y)),
      angle: Math.round(((Math.atan2(sh.y, sh.x) * 180 / Math.PI) + 360) % 360),
    };
  }
  s.addShape(shapeType, opt);
}

function addText(s, it, eaMap, name) {
  const runs = [];
  it.runs.forEach(r => {
    if (r.br) { if (runs.length) runs[runs.length - 1].options.breakLine = true; return; }
    if (!r.text) return;
    if (r.font !== r.ea && !eaMap[r.font]) eaMap[r.font] = r.ea;
    runs.push({
      text: r.text,
      options: {
        fontSize: PT(r.size), bold: r.bold, italic: r.italic, underline: r.underline ? { style: 'sng' } : undefined, strike: r.strike ? 'sngStrike' : undefined,
        color: r.color, transparency: r.a < 1 ? T(r.a) : undefined,
        fontFace: r.font, charSpacing: r.spacing ? PT(r.spacing) : undefined,
      },
    });
  });
  if (!runs.length) return;
  const firstSize = (it.runs.find(r => r.text) || { size: 16 }).size;
  const dy = textOffsetPx(it.lineHeight, firstSize);
  s.addText(runs, {
    x: IN(it.x), y: IN(it.y - dy), w: IN(it.w), h: IN(Math.max(it.h, it.lineHeight)),
    margin: 0, valign: 'top', align: it.align, isTextBox: true,
    wrap: it.wrap, fit: 'none',
    lineSpacing: PT(it.lineHeight), paraSpaceBefore: 0, paraSpaceAfter: 0,
    objectName: name,
  });
}

function addChart(pres, s, it, name) {
  const sp = it.spec;
  const typeMap = { bar: pres.ChartType.bar, hbar: pres.ChartType.bar, line: pres.ChartType.line, pie: pres.ChartType.pie, donut: pres.ChartType.doughnut };
  const ct = typeMap[sp.type || 'bar'];
  if (!ct) throw new Error('不支持的图表类型 ' + sp.type);
  const isPie = sp.type === 'pie' || sp.type === 'donut';
  const series = (sp.series || []).map(se => ({ name: se.name || '', labels: sp.labels || [], values: se.values || [] }));
  const data = isPie ? series.slice(0, 1) : series;
  const unit = sp.unit ? `"${sp.unit.replace(/"/g, '')}"` : '';
  const fs = 10.5;
  const opt = {
    x: IN(it.x), y: IN(it.y), w: IN(it.w), h: IN(it.h), objectName: name,
    chartColors: it.palette.length ? it.palette : undefined,
    showLegend: sp.showLegend !== undefined ? !!sp.showLegend : (isPie || series.length > 1), legendPos: isPie ? 'r' : 't',
    legendFontSize: 12, legendColor: it.textColor, legendFontFace: it.font,
    showValue: !isPie && sp.showValues !== false,
    dataLabelColor: it.strongColor, dataLabelFontSize: fs, dataLabelFontFace: it.font, dataLabelFontBold: true,
    dataLabelFormatCode: `General${unit}`,
    catAxisLabelColor: it.textColor, catAxisLabelFontSize: 11, catAxisLabelFontFace: it.font,
    valAxisLabelColor: it.textColor, valAxisLabelFontSize: 10, valAxisLabelFontFace: it.font,
    valGridLine: { color: it.lineColor, size: 1 }, catGridLine: { style: 'none' },
    catAxisLineShow: false, valAxisLineShow: false,
  };
  const axisMin = sp.min !== undefined ? sp.min : (Number.isFinite(it.axisMin) ? it.axisMin : 0);
  const axisMax = sp.max !== undefined ? sp.max : (Number.isFinite(it.axisMax) ? it.axisMax : null);
  if (axisMax !== null && !isPie) {
    opt.valAxisMaxVal = axisMax;
    opt.valAxisMinVal = axisMin;
    opt.valAxisMajorUnit = (axisMax - axisMin) / 4;
  }
  if (sp.type === 'bar' || sp.type === 'hbar') {
    opt.barDir = sp.type === 'hbar' ? 'bar' : 'col';
    opt.barGapWidthPct = 60;
    opt.dataLabelPosition = 'outEnd';
    if (sp.type === 'hbar') { opt.catAxisOrientation = 'maxMin'; opt.valAxisHidden = true; opt.valGridLine = { style: 'none' }; }
  }
  if (sp.type === 'line') { opt.lineSize = 3; opt.lineDataSymbol = 'circle'; opt.lineDataSymbolSize = 8; opt.dataLabelPosition = 't'; }
  if (isPie) {
    opt.showPercent = sp.showValues !== false; opt.showValue = false;
    opt.dataLabelColor = 'FFFFFF'; opt.dataLabelPosition = 'ctr';
    opt.dataLabelFormatCode = '0%';
    if (sp.type === 'donut') opt.holeSize = 58;
  }
  s.addChart(ct, data, opt);
}

main().catch(e => { console.error('✖ 转换失败：', e); process.exit(1); });
