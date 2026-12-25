#!/usr/bin/env node
// 分页组装：把 slides/s01.html … sNN.html 合并成一个 index.html
// 用法：node scripts/assemble.mjs <deck 目录> [--out=index.html]
//
// deck 目录结构：
//   deck.json        { "title", "theme": "paper", "ratio": "16:9", "transition": "", "lang": "zh-CN" }
//   theme.css        （可选）整套共享样式：跨页复用的类一律写这里
//   slides/sNN.html  每页一个片段：
//       <!-- slide: {"class": "sA", "layout": "cover", "transition": "fade", "name": "封面"} -->
//       <style> .title { font-size: 96px } </style>     ← 自动限定到本页，不串到别的页
//       <div class="pad"> …本页内容… </div>
//       <aside class="notes">演讲备注</aside>
// 好处：每页单独改、可并行多人/多个子 Agent 写；单页 CSS 不会污染其他页。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const argv = process.argv.slice(2);
const force = argv.includes('--force');
const dir = path.resolve(argv.find(a => !a.startsWith('--')) || '.');
const outName = (argv.find(a => a.startsWith('--out=')) || '--out=index.html').slice(6);
const conf = fs.existsSync(path.join(dir, 'deck.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'deck.json'), 'utf8').replace(/^\uFEFF/, '')) : {};
const slidesDir = path.join(dir, 'slides');
if (!fs.existsSync(slidesDir)) { console.error('缺少 slides/ 目录：' + slidesDir); process.exit(1); }
const files = fs.readdirSync(slidesDir).filter(f => /^s\d+\.html$/i.test(f)).sort((a, b) => parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10));
if (!files.length) { console.error('slides/ 里没有 sNN.html'); process.exit(1); }

// 给 CSS 选择器加作用域（支持 @media / @supports 嵌套；@keyframes / @font-face 原样保留）
function scopeCss(css, scope) {
  let out = '', i = 0;
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) { out += css.slice(i); break; }
    const head = css.slice(i, open).trim();
    let depth = 1, j = open + 1;
    while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
    const body = css.slice(open + 1, j - 1);
    if (/^@(media|supports|container)/i.test(head)) out += `${head}{${scopeCss(body, scope)}}\n`;
    else if (/^@/.test(head)) out += `${head}{${body}}\n`;
    else {
      const sels = head.split(',').map(s => s.trim()).filter(Boolean).map(s => {
        if (s === ':root' || s === '.slide' || s === 'section') return scope;
        if (/^(:root|\.slide)\b/.test(s)) return s.replace(/^(:root|\.slide)/, scope);
        return `${scope} ${s}`;
      });
      out += `${sels.join(', ')}{${body}}\n`;
    }
    i = j;
  }
  return out;
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const sections = [], scoped = [];
files.forEach((f, idx) => {
  const n = idx + 1;
  let src = fs.readFileSync(path.join(slidesDir, f), 'utf8');
  let meta = {};
  src = src.replace(/^\s*<!--\s*slide:\s*({[\s\S]*?})\s*-->/, (m, j) => { try { meta = JSON.parse(j); } catch (e) { console.error(`✖ ${f} 头部 JSON 格式错误：${e.message}`); process.exit(1); } return ''; });
  src = src.replace(/<style>([\s\S]*?)<\/style>/g, (m, css) => { scoped.push(`/* ${f} */\n` + scopeCss(css, `.slide[data-slide="${n}"]`)); return ''; });
  const attrs = [`class="slide${meta.class ? ' ' + esc(meta.class) : ''}"`, `data-slide="${n}"`];
  if (meta.layout) attrs.push(`data-layout="${esc(meta.layout)}"`);
  if (meta.name) attrs.push(`data-name="${esc(meta.name)}"`);
  if (meta.transition) attrs.push(`data-transition="${esc(meta.transition)}"`);
  if (meta.transitionDur) attrs.push(`data-transition-dur="${esc(meta.transitionDur)}"`);
  if (meta.style) attrs.push(`style="${esc(meta.style)}"`);
  sections.push(`  <!-- ${f} -->\n  <section ${attrs.join(' ')}>\n${src.trim().split('\n').map(l => '    ' + l).join('\n')}\n  </section>`);
});

// 保护：index.html 若在浏览器编辑模式里改过（指纹对不上），不覆盖
const deckBody = s => { const m = s.match(/<div class="deck">([\s\S]*)<\/div>\s*<script/); return m ? m[1] : s; };
const md5 = s => crypto.createHash('md5').update(s.replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 16);
const outFile = path.join(dir, outName);
if (fs.existsSync(outFile) && !force) {
  const old = fs.readFileSync(outFile, 'utf8');
  const mark = (old.match(/<meta name="pf-assembled" content="([0-9a-f]+)">/) || [])[1];
  if (!mark || mark !== md5(deckBody(old))) {
    console.error(`✖ ${outName} 被手动或在编辑模式里改过，重新组装会丢掉这些修改。\n  确认要以 slides/ 为准覆盖，请加 --force（会先备份为 ${outName}.bak）`);
    process.exit(2);
  }
}
if (fs.existsSync(outFile) && force) fs.copyFileSync(outFile, outFile + '.bak');

const forge = fs.existsSync(path.join(dir, '_forge')) ? '_forge' : path.relative(dir, path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../engine')).replace(/\\/g, '/');
const themeCss = fs.existsSync(path.join(dir, 'theme.css')) ? '<link rel="stylesheet" href="theme.css">\n' : '';
const html = `<!doctype html>
<html lang="${esc(conf.lang || 'zh-CN')}"${conf.ratio && conf.ratio !== '16:9' ? ` data-ratio="${esc(conf.ratio)}"` : ''}${conf.transition ? ` data-transition="${esc(conf.transition)}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(conf.title || '未命名演示')}</title>
<link rel="stylesheet" href="${forge}/base.css">
<link rel="stylesheet" id="theme" href="${forge}/themes/${esc(conf.theme || 'paper')}.css">
${themeCss}<style>
${scoped.join('\n')}</style>
</head>
<body>
<!-- 由 assemble.mjs 从 slides/ 生成；请改 slides/sNN.html 后重新组装，不要直接改本文件 -->
<div class="deck">
${sections.join('\n\n')}
</div>
<script src="${forge}/charts.js"></script>
<script src="${forge}/runtime.js"></script>
</body>
</html>
`;
fs.writeFileSync(outFile, html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta name="pf-assembled" content="${md5(deckBody(html))}">`));
console.log(`✔ 已组装 ${files.length} 页 → ${path.join(dir, outName)}`);
