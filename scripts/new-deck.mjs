#!/usr/bin/env node
// 新建 deck：node scripts/new-deck.mjs <输出目录> [--theme=paper] [--title=标题]
// 生成自包含目录：index.html + _forge/（引擎、主题副本）+ media/（素材）
// 引擎复制进 deck，整个文件夹拷到别的电脑也能打开
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const flag = k => (argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=');
const fragments = argv.includes('--fragments');
const dir = argv.find(a => !a.startsWith('--'));
if (!dir) { console.error('用法：node scripts/new-deck.mjs <输出目录> [--theme=paper] [--title=标题] [--fragments]'); process.exit(1); }
const theme = flag('theme') || 'paper';
const title = flag('title') || '未命名演示';
const out = path.resolve(dir);
const themeFile = path.join(root, 'engine/themes', theme + '.css');
if (!fs.existsSync(themeFile)) {
  console.error(`没有主题 ${theme}，可选：` + fs.readdirSync(path.join(root, 'engine/themes')).map(f => f.replace('.css', '')).join(' / '));
  process.exit(1);
}
if (fs.existsSync(path.join(out, 'index.html'))) { console.error('目标目录已有 index.html，不覆盖：' + out); process.exit(1); }

fs.mkdirSync(path.join(out, '_forge/themes'), { recursive: true });
fs.mkdirSync(path.join(out, 'media'), { recursive: true });
for (const f of ['base.css', 'runtime.js', 'charts.js', 'editor.js']) fs.copyFileSync(path.join(root, 'engine', f), path.join(out, '_forge', f));
for (const f of fs.readdirSync(path.join(root, 'engine/themes'))) fs.copyFileSync(path.join(root, 'engine/themes', f), path.join(out, '_forge/themes', f));

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
if (fragments) {
  fs.mkdirSync(path.join(out, 'slides'), { recursive: true });
  fs.writeFileSync(path.join(out, 'deck.json'), JSON.stringify({ title, theme, ratio: '16:9', transition: 'fade', lang: 'zh-CN' }, null, 2) + '\n');
  if (!fs.existsSync(path.join(out, 'theme.css'))) {
    fs.writeFileSync(path.join(out, 'theme.css'), `/* ${title} · 专属样式 */\n:root {\n}\n`);
  }
  if (!fs.existsSync(path.join(out, 'slides/s01.html'))) {
    fs.writeFileSync(path.join(out, 'slides/s01.html'), `<!-- slide: {"layout": "cover", "name": "封面"} -->\n<div class="pad" style="justify-content:center;">\n  <div class="stack" style="--gap:24px; max-width:900px;">\n    <div class="t-kicker" data-anim>副标题 / 栏目</div>\n    <h1 class="t-display" data-anim>${esc(title)}</h1>\n    <p class="t-lead" data-anim>一句话说明这份演示要解决什么问题。</p>\n  </div>\n</div>\n<aside class="notes">开场白。</aside>\n`);
  }
  console.log(`✔ 已创建分页模式 deck：${out}\n  主题：${theme}\n  下一步：编辑 slides/sNN.html 与 theme.css，再运行 assemble.mjs 组装`);
  process.exit(0);
}
fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="_forge/base.css">
<link rel="stylesheet" id="theme" href="_forge/themes/${theme}.css">
<style>
  /* 本 deck 专属样式写这里（优先用 :root 变量覆盖，不改 _forge 里的文件） */
</style>
</head>
<body>
<div class="deck">

  <section class="slide" data-layout="cover">
    <div class="pad" style="justify-content:center;">
      <div class="stack" style="--gap:24px; max-width:900px;">
        <div class="t-kicker" data-anim>副标题 / 栏目</div>
        <h1 class="t-display" data-anim>${esc(title)}</h1>
        <p class="t-lead" data-anim>一句话说明这份演示要解决什么问题。</p>
      </div>
    </div>
    <aside class="notes">开场白。</aside>
  </section>

  <!-- 从 cat-ppt/layouts/library.html 复制需要的页型到这里 -->

  <section class="slide" data-layout="closing">
    <div class="pad center-all">
      <h2 class="t-display">谢谢</h2>
    </div>
  </section>

</div>
<script src="_forge/charts.js"></script>
<script src="_forge/runtime.js"></script>
</body>
</html>
`);
console.log(`✔ 已创建 ${out}\n  主题：${theme}\n  下一步：编辑 index.html，素材放进 media/`);
