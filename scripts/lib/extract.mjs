// 在页面里运行：逐页读取可转换元素，并打标记
// 返回 { slides: [{ index, notes, w, h, bg, bgImage, items }], warnings }
// items 按 DOM 顺序（即层级顺序）：
//   text   原生文本框        shape  原生形状（可带原生阴影）
//   image  原生图片          chart  原生图表
//   island 独立透明 PNG（SVG、渐变块、伪元素装饰、旋转元素、data-pptx="raster" 整块……），可单独拖动

export function extractInPage(opts = {}) {
  const INLINE = new Set(['inline', 'contents']);
  const CJK_FONTS = ['Microsoft YaHei', '微软雅黑', 'SimHei', '黑体', 'SimSun', '宋体', 'DengXian', '等线', 'KaiTi', '楷体', 'FangSong', '仿宋',
    'Noto Sans SC', 'Noto Serif SC', 'Source Han Sans SC', 'Source Han Serif SC', 'PingFang SC'];
  const LATIN_FONTS = ['Arial', 'Arial Black', 'Calibri', 'Cambria', 'Constantia', 'Corbel', 'Candara', 'Times New Roman', 'Georgia',
    'Segoe UI', 'Segoe UI Light', 'Segoe UI Semilight', 'Segoe UI Semibold', 'Segoe UI Black', 'Bahnschrift', 'Consolas', 'Courier New',
    'Impact', 'Verdana', 'Tahoma', 'Trebuchet MS'];
  const FONT_ALIAS = { '微软雅黑': 'Microsoft YaHei', '黑体': 'SimHei', '宋体': 'SimSun', '等线': 'DengXian', '楷体': 'KaiTi', '仿宋': 'FangSong', 'PingFang SC': 'Microsoft YaHei' };
  const warnings = [];
  const flatten = !!opts.flatten;
  let islandSeq = 0;

  function parseColor(str) {
    if (!str) return null;
    let m = str.match(/rgba?\(([^)]+)\)/);
    if (m) {
      const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
      const a = p.length > 3 ? p[3] : 1;
      return { hex: p.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase(), a };
    }
    m = str.match(/color\(srgb ([^)]+)\)/);
    if (m) {
      const p = m[1].split(/[\s\/]+/).filter(Boolean).map(Number);
      const a = p.length > 3 ? p[3] : 1;
      return { hex: p.slice(0, 3).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase(), a };
    }
    return null;
  }
  // 字体：latin 取栈里第一个已知字体；ea（中文）取栈里第一个中文字体
  function fonts(cs) {
    const fams = cs.fontFamily.split(',').map(s => s.trim().replace(/^["']|["']$/g, ''));
    const find = list => { for (const f of fams) { const hit = list.find(s => s.toLowerCase() === f.toLowerCase()); if (hit) return FONT_ALIAS[hit] || hit; } return null; };
    const firstKnown = (() => { for (const f of fams) { const hit = [...LATIN_FONTS, ...CJK_FONTS].find(s => s.toLowerCase() === f.toLowerCase()); if (hit) return FONT_ALIAS[hit] || hit; } return null; })();
    const ea = find(CJK_FONTS) || 'Microsoft YaHei';
    return { latin: firstKnown || ea, ea };
  }
  function resolveColor(host, value) {
    const t = document.createElement('i');
    t.style.color = value;
    host.appendChild(t);
    const c = parseColor(getComputedStyle(t).color);
    t.remove();
    return c ? c.hex : null;
  }
  // 四角圆角 → [{x,y}]（左上、右上、右下、左下），百分比按宽高换算，按 CSS 规范等比缩小
  function cornerRadii(cs, rect) {
    const raw = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'].map(k => {
      const parts = (cs[k] || '0').split(' ');
      const conv = (v, base) => v.endsWith('%') ? parseFloat(v) / 100 * base : parseFloat(v) || 0;
      return { x: conv(parts[0], rect.width), y: conv(parts[1] || parts[0], rect.height) };
    });
    const [tl, tr, br, bl] = raw;
    const ratio = (len, sum) => sum > 0 ? len / sum : Infinity;
    const f = Math.min(1,
      ratio(rect.width, tl.x + tr.x), ratio(rect.width, bl.x + br.x),
      ratio(rect.height, tl.y + bl.y), ratio(rect.height, tr.y + br.y));
    return raw.map(c => ({ x: c.x * f, y: c.y * f }));
  }
  // box-shadow → 最显著的一个外阴影（内阴影返回 inset 标记）
  function parseShadow(str) {
    if (!str || str === 'none') return null;
    const parts = str.split(/,(?![^(]*\))/).map(s => s.trim());
    let best = null, inset = false;
    for (const p of parts) {
      if (/\binset\b/.test(p)) { inset = true; continue; }
      const colM = p.match(/rgba?\([^)]+\)|color\([^)]+\)|#[0-9a-f]{3,8}/i);
      const nums = p.replace(colM ? colM[0] : '', '').trim().split(/\s+/).map(parseFloat).filter(n => !isNaN(n));
      const [x = 0, y = 0, blur = 0, spread = 0] = nums;
      const col = parseColor(colM ? colM[0] : 'rgba(0,0,0,.3)') || { hex: '000000', a: .3 };
      if (col.a < 0.01) continue;
      const s = { x, y, blur, spread, hex: col.hex, a: col.a };
      if (!best || s.blur + Math.abs(s.spread) > best.blur + Math.abs(best.spread)) best = s;
    }
    return { best, inset };
  }
  function effOpacity(el, slide) {
    let o = 1;
    for (let n = el; n && n !== slide.parentElement; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
    return o;
  }
  function visible(el) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  }
  // 伪元素是否画了东西（有尺寸的色块、边框、渐变；文字另行提示）
  function pseudoPaints(el, which) {
    const ps = getComputedStyle(el, which);
    if (!ps.content || ps.content === 'none' || ps.content === 'normal' || ps.display === 'none') return false;
    const bg = parseColor(ps.backgroundColor);
    return (bg && bg.a > 0.01) || ps.backgroundImage !== 'none' || parseFloat(ps.borderTopWidth) > 0 || parseFloat(ps.borderLeftWidth) > 0
      || (ps.boxShadow && ps.boxShadow !== 'none') || ps.content.replace(/["']/g, '').trim().length > 0;
  }

  const slides = Array.from(document.querySelectorAll('.deck > .slide'));
  const out = [];

  slides.forEach((slide, si) => {
    const sr = slide.getBoundingClientRect();
    const rel = r => ({ x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height });
    const items = [];
    const notesEl = slide.querySelector('.notes');
    const notes = notesEl ? notesEl.textContent.trim().replace(/[ \t]+/g, ' ') : '';
    const sw = msg => warnings.push(`第 ${si + 1} 页：${msg}`);

    function island(el, deep, why) {
      if (flatten) return;
      const id = 'i' + (++islandSeq);
      el.setAttribute('data-pf-island', id);
      if (deep) el.setAttribute('data-pf-deep', '');
      const r = el.getBoundingClientRect();
      items.push({ type: 'island', id, deep, why, ...rel(r), name: (el.getAttribute('data-name') || el.className || el.tagName).toString().slice(0, 40) });
    }

    // 元素自身的绘制能否用原生形状表达；返回 { shape, nonNative }
    function paintOf(el, cs) {
      if (el === slide) return { shape: null, nonNative: false };
      const bg = parseColor(cs.backgroundColor);
      const hasBgColor = bg && bg.a > 0.01;
      const hasBgImage = cs.backgroundImage !== 'none';
      const sides = ['Top', 'Right', 'Bottom', 'Left'];
      const bws = sides.map(s => parseFloat(cs['border' + s + 'Width']) || 0);
      const anyBorder = bws.some(w => w > 0) && sides.some(s => cs['border' + s + 'Style'] !== 'none');
      const uniformBorder = anyBorder && sides.every(s =>
        cs['border' + s + 'Width'] === cs.borderTopWidth && cs['border' + s + 'Color'] === cs.borderTopColor && cs['border' + s + 'Style'] === cs.borderTopStyle);
      const sh = parseShadow(cs.boxShadow);
      const hasOutline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
      const paints = hasBgColor || hasBgImage || anyBorder || (sh && (sh.best || sh.inset)) || hasOutline;
      if (!paints) return { shape: null, nonNative: false };
      const r = rel(el.getBoundingClientRect());
      const rr = cornerRadii(cs, { width: r.w, height: r.h });
      const radii = rr.map(c => Math.min(c.x, c.y));
      if (!paints) return { shape: null, nonNative: false };
      const isPctCircle = rr.every(c => Math.abs(c.x - r.w / 2) < 0.5 && Math.abs(c.y - r.h / 2) < 0.5);
      const oddCorners = !isPctCircle && (Math.max(...radii) - Math.min(...radii) > 0.5 || rr.some(c => Math.abs(c.x - c.y) > 0.5));
      // 单边/不等边的实线边框：每条边转成一个原生细长矩形（直角时）
      const solidSides = sides.filter((s, k) => bws[k] > 0 && cs['border' + s + 'Style'] === 'solid');
      const sideLines = anyBorder && !uniformBorder && radii.every(v => v < 0.5)
        && sides.every((s, k) => bws[k] === 0 || cs['border' + s + 'Style'] === 'none' || cs['border' + s + 'Style'] === 'solid');
      const native = !hasBgImage && (!anyBorder || uniformBorder || sideLines) && !hasOutline && cs.transform === 'none' && !oddCorners && !(sh && sh.inset)
        && (!uniformBorder || cs.borderTopStyle === 'solid' || cs.borderTopStyle === 'dashed');
      if (!native) return { shape: null, nonNative: true };
      const op = effOpacity(el, slide);
      const lines = sideLines ? solidSides.map(s => {
        const k = sides.indexOf(s), w = bws[k], col = parseColor(cs['border' + s + 'Color']);
        if (!col || col.a < 0.01) return null;
        const g = s === 'Top' ? { x: r.x, y: r.y, w: r.w, h: w } : s === 'Bottom' ? { x: r.x, y: r.y + r.h - w, w: r.w, h: w }
          : s === 'Left' ? { x: r.x, y: r.y, w, h: r.h } : { x: r.x + r.w - w, y: r.y, w, h: r.h };
        return { type: 'shape', ...g, kind: 'rect', radius: 0, fill: { hex: col.hex, a: col.a * op }, line: null, shadow: null, name: '边线' };
      }).filter(Boolean) : [];
      if (!hasBgColor && !uniformBorder) {
        if (lines.length) return { shape: null, extra: lines, nonNative: false };
        // 只有阴影：阴影挂在一个透明形状上
        if (!(sh && sh.best)) return { shape: null, nonNative: false };
      }
      const radius = Math.min(radii[0], Math.min(r.w, r.h) / 2);
      const isCircle = isPctCircle || (radius >= Math.min(r.w, r.h) / 2 - 0.5 && Math.abs(r.w - r.h) < 1);
      const border = uniformBorder ? parseColor(cs.borderTopColor) : null;
      return {
        shape: {
          type: 'shape', ...r,
          kind: isCircle ? 'ellipse' : radius > 0.5 ? 'roundRect' : 'rect',
          radius,
          fill: hasBgColor ? { hex: bg.hex, a: bg.a * op } : null,
          line: border && border.a > 0 ? { hex: border.hex, a: border.a * op, w: bws[0], dash: cs.borderTopStyle === 'dashed' } : null,
          shadow: sh && sh.best ? { ...sh.best, a: sh.best.a * op } : null,
          name: (el.getAttribute('data-name') || '').slice(0, 40),
        },
        extra: lines,
        nonNative: false,
      };
    }

    function textOf(el, cs) {
      const runs = [];
      const blockKids = [];
      const textNodes = [];
      let hasDirect = false;
      function walkInline(node, inheritCs) {
        node.childNodes.forEach(ch => {
          if (ch.nodeType === 3) {
            const t = ch.textContent.replace(/\s+/g, ' ');
            if (!t.trim() && !runs.length) return;
            if (t.trim() && node === el) hasDirect = true;
            if (t.trim()) textNodes.push(ch);
            runs.push({ text: t, cs: inheritCs, el: node });
          } else if (ch.nodeType === 1) {
            if (ch.tagName === 'BR') { runs.push({ br: true }); return; }
            const ccs = getComputedStyle(ch);
            if (ccs.display === 'none') return;
            const inlinePaint = ch !== el && (parseColor(ccs.backgroundColor) || { a: 0 }).a > 0.01;
            if (!INLINE.has(ccs.display) || inlinePaint || ch.matches('[data-pptx="raster"], img, svg, [data-chart], .notes')) { blockKids.push(ch); return; }
            if (ch.closest('.notes')) return;
            walkInline(ch, ccs);
          }
        });
      }
      walkInline(el, cs);
      if (!runs.some(r => r.text && r.text.trim())) return { text: null, blockKids: Array.from(el.children) };
      if (hasDirect && blockKids.some(k => k.textContent.trim())) sw(`「${el.textContent.trim().slice(0, 16)}…」文字和带文字的块级子元素混排，转换后位置可能偏差`);

      while (runs.length && runs[0].text !== undefined && !runs[0].text.trim()) runs.shift();
      while (runs.length && runs[runs.length - 1].text !== undefined && !runs[runs.length - 1].text.trim()) runs.pop();
      if (runs.length && runs[0].text) runs[0].text = runs[0].text.replace(/^\s+/, '');
      const last = runs[runs.length - 1];
      if (last && last.text) last.text = last.text.replace(/\s+$/, '');

      const op = effOpacity(el, slide);
      const outRuns = runs.map(r => {
        if (r.br) return { br: true };
        const c = r.cs;
        const col = parseColor(c.webkitTextFillColor && c.webkitTextFillColor !== c.color && !/rgba?\(0, 0, 0, 0\)/.test(c.webkitTextFillColor) ? c.webkitTextFillColor : c.color) || { hex: '000000', a: 1 };
        let text = r.text;
        if (c.textTransform === 'uppercase') text = text.toUpperCase();
        const ls = parseFloat(c.letterSpacing);
        const f = fonts(c);
        const wt = parseInt(c.fontWeight, 10);
        let bold = wt >= 600;
        // PPT 只有“常规/加粗”两档：有独立字重字体的家族，按字重换成对应字体名
        if (f.latin === 'Segoe UI') {
          if (wt >= 850) { f.latin = 'Segoe UI Black'; bold = false; }
          else if (wt >= 550 && wt < 650) { f.latin = 'Segoe UI Semibold'; bold = false; }
          else if (wt <= 320) { f.latin = 'Segoe UI Light'; bold = false; }
          else if (wt <= 370) { f.latin = 'Segoe UI Semilight'; bold = false; }
        }
        // 思源（Noto）可变字体：Windows 把各字重注册成独立字体名
        const NOTO = { 'Noto Sans SC': [[850, 'Black'], [450, 'Medium', 550], [0, 'Light', 320]], 'Noto Serif SC': [[850, 'Black'], [550, 'SemiBold', 650], [450, 'Medium', 550], [0, 'Light', 320]] };
        for (const key of ['latin', 'ea']) {
          const rules = NOTO[f[key]];
          if (!rules) continue;
          const hit = rules.find(([lo, , hi]) => wt >= lo && (hi === undefined || wt < hi));
          if (hit) { f[key] = `${f[key]} ${hit[1]}`; if (key === 'ea' || f.ea === f.latin) bold = false; }
        }
        return {
          text,
          size: parseFloat(c.fontSize),
          bold,
          italic: c.fontStyle === 'italic',
          underline: /underline/.test(c.textDecorationLine),
          strike: /line-through/.test(c.textDecorationLine),
          color: col.hex, a: col.a * (r.el === el ? op : effOpacity(r.el, slide)),
          font: f.latin, ea: f.ea,
          spacing: isNaN(ls) ? 0 : ls,
        };
      });

      // 只量文字节点本身（不含同一元素里的色块、图标等块级子元素）
      const rects = [];
      textNodes.forEach(tn => { const rg = document.createRange(); rg.selectNodeContents(tn); rects.push(...Array.from(rg.getClientRects()).filter(r => r.width > 0 && r.height > 0)); });
      const tight = rects.reduce((u, r) => ({ left: Math.min(u.left, r.left), top: Math.min(u.top, r.top), right: Math.max(u.right, r.right), bottom: Math.max(u.bottom, r.bottom) }),
        { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
      tight.width = tight.right - tight.left; tight.height = tight.bottom - tight.top;
      const er = el.getBoundingClientRect();
      const pl = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
      const pr = parseFloat(cs.paddingRight) + parseFloat(cs.borderRightWidth);
      const content = { left: er.left + pl, width: er.width - pl - pr };
      const fs = parseFloat(cs.fontSize);
      const lh = cs.lineHeight === 'normal' ? fs * 1.3 : parseFloat(cs.lineHeight);
      const lineTops = new Set(rects.map(r => Math.round(r.top / 4)));
      const lines = Math.max(1, Math.round(tight.height / lh));
      const singleLine = lines <= 1 || lineTops.size <= 1;
      let align = cs.textAlign;
      if (align === 'start' || align === '-webkit-auto') align = 'left';
      if (align === 'end') align = 'right';
      if (!['left', 'center', 'right', 'justify'].includes(align)) align = 'left';

      let x, w;
      if (singleLine) {
        const slack = Math.max(12, tight.width * 0.12);
        w = tight.width + slack;
        x = align === 'center' ? tight.left - slack / 2 : align === 'right' ? tight.left - slack : tight.left;
      } else {
        x = content.left; w = content.width + Math.max(6, content.width * 0.02);
        if (align === 'right') x -= (w - content.width);
        if (align === 'center') x -= (w - content.width) / 2;
      }
      const firstH = rects.length ? rects[0].height : fs * 1.32;
      const lineTop = tight.top - (lh - firstH) / 2;
      const box = { x: x - sr.left, y: lineTop - sr.top, w, h: tight.bottom - lineTop };
      return {
        text: { type: 'text', ...box, runs: outRuns, align, lineHeight: lh, wrap: !singleLine, lines, name: (el.getAttribute('data-name') || '').slice(0, 40) },
        blockKids,
      };
    }

    function walk(el) {
      if (!(el instanceof Element)) return;
      if (el.matches('.notes, script, style, template')) return;
      if (!visible(el)) return;
      const cs = getComputedStyle(el);
      if (parseFloat(cs.opacity) === 0) return;
      const anim = el.getAttribute('data-anim');
      const morph = el.getAttribute('data-morph-id');
      const tag = (it) => { if (anim !== null) { it.anim = anim || 'fade-up'; it.animOrder = parseInt(el.getAttribute('data-anim-order') || el.style.getPropertyValue('--i') || '0', 10) || 0; } if (morph) it.morph = morph; return it; };
      const push = it => items.push(tag(it));

      if (el.matches('[data-pptx="ignore"]')) { el.setAttribute('data-pf-hide', ''); return; }
      if (el.matches('[data-pptx="raster"]')) { island(el, true, '整块栅格'); tagLast(); return; }

      if (el.matches('[data-chart]')) {
        let spec = null;
        try { spec = JSON.parse(el.getAttribute('data-chart')); } catch (e) { sw('图表 JSON 解析失败，改为图片'); island(el, true, '图表解析失败'); return; }
        const f = fonts(cs);
        const pal = (spec.colors && spec.colors.length ? spec.colors : ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'])
          .map(c => resolveColor(el, c)).filter(Boolean);
        push({
          type: 'chart', ...rel(el.getBoundingClientRect()), spec, palette: pal,
          axisMin: Number.isFinite(parseFloat(el.getAttribute('data-chart-min'))) ? parseFloat(el.getAttribute('data-chart-min')) : null,
          axisMax: Number.isFinite(parseFloat(el.getAttribute('data-chart-max'))) ? parseFloat(el.getAttribute('data-chart-max')) : null,
          textColor: resolveColor(el, 'var(--text-2)') || '444444',
          strongColor: resolveColor(el, 'var(--text-1)') || '111111',
          lineColor: resolveColor(el, 'var(--line)') || 'DDDDDD',
          font: f.ea,
        });
        el.setAttribute('data-pf-hide', '');
        return;
      }

      if (el.tagName === 'IMG') {
        if (!el.complete || !el.naturalWidth) { sw(`图片加载失败：${el.getAttribute('src')}`); return; }
        const ir = el.getBoundingClientRect();
        let rot = 0, box = rel(ir);
        if (cs.transform && cs.transform !== 'none') {
          const m = cs.transform.match(/matrix\(([^)]+)\)/);
          if (m) {
            const [a, b] = m[1].split(',').map(Number);
            rot = Math.round(Math.atan2(b, a) * 180 / Math.PI);
            if (Math.abs(rot) > 0.5 && el.offsetWidth > 0 && el.offsetHeight > 0) {
              const scale = Math.hypot(a, b) || 1;
              const uw = el.offsetWidth * scale, uh = el.offsetHeight * scale;
              const cx = (ir.left + ir.right) / 2 - sr.left, cy = (ir.top + ir.bottom) / 2 - sr.top;
              box = { x: cx - uw / 2, y: cy - uh / 2, w: uw, h: uh };
            }
          }
        }
        let radii = cornerRadii(cs, ir);
        for (let p = el.parentElement; p && p !== slide; p = p.parentElement) {
          const pcs = getComputedStyle(p);
          if (pcs.overflow !== 'visible') {
            const pr = p.getBoundingClientRect();
            if (Math.abs(pr.width - ir.width) < 2 && Math.abs(pr.height - ir.height) < 2) {
              const pr2 = cornerRadii(pcs, pr);
              radii = radii.map((r, i) => ({ x: Math.max(r.x, pr2[i].x), y: Math.max(r.y, pr2[i].y) }));
            }
            break;
          }
        }
        push({ type: 'image', ...box, rotate: rot ? ((rot % 360) + 360) % 360 : 0, imgIndex: Array.from(document.images).indexOf(el), fit: cs.objectFit, pos: cs.objectPosition, radii, opacity: effOpacity(el, slide), name: (el.getAttribute('alt') || '').slice(0, 40) });
        el.setAttribute('data-pf-hide', '');
        return;
      }
      if (/^(svg|canvas|video|iframe)$/i.test(el.tagName)) { island(el, true, el.tagName.toLowerCase()); tagLast(); return; }

      const bgClip = cs.webkitBackgroundClip || cs.backgroundClip;
      if (bgClip === 'text') { sw(`「${el.textContent.trim().slice(0, 12)}」是渐变文字，转成图片（不可改字）`); island(el, true, '渐变文字'); tagLast(); return; }
      if (cs.transform !== 'none' && el.textContent.trim()) { sw(`「${el.textContent.trim().slice(0, 12)}」带旋转/变形，整块转成图片`); island(el, true, '变形元素'); tagLast(); return; }

      const { shape, extra, nonNative } = paintOf(el, cs);
      if (shape) push(shape);
      if (extra && extra.length) extra.forEach(push);
      if (shape || (extra && extra.length)) el.setAttribute('data-pf-shape', '');
      const pseudoPaint = pseudoPaints(el, '::before') || pseudoPaints(el, '::after');
      if (nonNative || pseudoPaint) { island(el, false, nonNative ? '非原生绘制' : '伪元素装饰'); tagLast(); }

      ['::before', '::after'].forEach(w => { const c = getComputedStyle(el, w).content; if (c && c !== 'none' && c !== 'normal' && c.replace(/["']/g, '').trim()) sw(`伪元素里写了文字 ${c}，会随装饰变成图片（不可改字）`); });

      const res = textOf(el, cs);
      if (res.text) { push(res.text); el.setAttribute('data-pf-text', ''); }
      res.blockKids.forEach(walk);

      function tagLast() { const it = items[items.length - 1]; if (it && it.type === 'island') tag(it); }
    }
    Array.from(slide.children).forEach(walk);
    const scs = getComputedStyle(slide);
    const bgc = parseColor(scs.backgroundColor);
    const slidePseudo = pseudoPaints(slide, '::before') || pseudoPaints(slide, '::after');
    out.push({
      index: si + 1, notes, items, w: sr.width, h: sr.height,
      bg: bgc && bgc.a > 0 ? bgc.hex : 'FFFFFF',
      bgImage: flatten || scs.backgroundImage !== 'none' || slidePseudo,
      transition: slide.getAttribute('data-transition') || document.documentElement.getAttribute('data-transition') || '',
      transitionDur: slide.getAttribute('data-transition-dur') || document.documentElement.getAttribute('data-transition-dur') || '',
    });
  });

  // 截图用样式：
  //  默认：隐藏已原生化的部分（文字透明、图片/图表隐藏、原生形状去底色去阴影）
  //  html.pf-bg：只留每页背景
  //  html.pf-iso：只显示当前孤岛（[data-pf-cur]），透明背景
  const st = document.createElement('style');
  st.id = 'pf-raster-style';
  st.textContent = `
    [data-pf-text], [data-pf-text] * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; }
    [data-pf-hide] { visibility: hidden !important; }
    [data-pf-shape] { background-color: transparent !important; border-color: transparent !important; box-shadow: none !important; }
    html.pf-bg .slide * { visibility: hidden !important; }
    html.pf-iso, html.pf-iso body, html.pf-iso .deck, html.pf-iso .deck-stage { background: transparent !important; }
    html.pf-iso .slide { background: transparent !important; }
    html.pf-iso .slide::before, html.pf-iso .slide::after { visibility: hidden !important; }
    html.pf-iso .slide * { visibility: hidden !important; }
    html.pf-iso [data-pf-cur] { visibility: visible !important; }
    html.pf-iso [data-pf-cur][data-pf-deep] * { visibility: visible !important; }
    html.pf-iso [data-pf-cur]:not([data-pf-deep]) > * { visibility: hidden !important; }
  `;
  document.head.appendChild(st);
  return { slides: out, warnings };
}

// 在页面里把图片按显示效果（裁切、圆角）画成 PNG/JPEG
export async function imageDataInPage(args) {
  const { imgIndex, w, h, fit, pos, radii, scale } = args;
  const img = document.images[imgIndex];
  const W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const rounded = (radii || []).some(r => r.x > 0.5 || r.y > 0.5);
  if (rounded) { ctx.beginPath(); ctx.roundRect(0, 0, W, H, radii.map(r => ({ x: r.x * scale, y: r.y * scale }))); ctx.clip(); }
  const nw = img.naturalWidth, nh = img.naturalHeight;
  const [px, py] = (pos || '50% 50%').split(' ').map(v => v.endsWith('%') ? parseFloat(v) / 100 : 0.5);
  let dw = W, dh = H, dx = 0, dy = 0;
  if (fit === 'cover' || fit === 'contain') {
    const k = fit === 'cover' ? Math.max(W / nw, H / nh) : Math.min(W / nw, H / nh);
    dw = nw * k; dh = nh * k; dx = (W - dw) * px; dy = (H - dh) * (isNaN(py) ? 0.5 : py);
  }
  ctx.drawImage(img, dx, dy, dw, dh);
  const transparent = rounded || fit === 'contain' || /\.(png|svg|gif|webp)(\?|$)/i.test(img.currentSrc);
  return transparent ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.92);
}

// 在页面里裁掉截图四周的透明边，返回裁后图片与位置（截图坐标，单位为设备像素）
export async function trimInPage({ src, region }) {
  const im = new Image(); im.src = src; await im.decode();
  const W = im.naturalWidth, H = im.naturalHeight;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, W, H).data;
  const r = region || { x0: 0, y0: 0, x1: W, y1: H };
  const rx0 = Math.max(0, Math.floor(r.x0)), ry0 = Math.max(0, Math.floor(r.y0)), rx1 = Math.min(W, Math.ceil(r.x1)), ry1 = Math.min(H, Math.ceil(r.y1));
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let v = ry0; v < ry1; v++) {
    const row = v * W * 4;
    for (let u = rx0; u < rx1; u++) if (d[row + u * 4 + 3] > 3) { if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
  }
  if (x1 < 0) return null;
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext('2d').drawImage(c, -x0, -y0);
  return { data: o.toDataURL('image/png'), x: x0, y: y0, w: o.width, h: o.height };
}
