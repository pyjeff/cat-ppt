# 设计稿先行（Design-first）

先用 AI 生图画出**整页设计稿**（含文字排版），确认后再用代码**忠实还原**成可编辑 HTML / PPTX。
美感来自生图模型的整体构图能力；可编辑性来自还原。试点：`样品PPT/04-科技-AI-Agent发布会/`。

## 什么时候用

| 用设计稿先行 | 用代码先行（直接写 HTML） |
|---|---|
| 发布会、路演、课件、品牌、科普——要“好看”、有角色或插画世界 | 咨询/研究报告、数据密集的传阅型文档 |
| 用户愿意先看设计稿再定 | 赶时间、预算紧（生图每页约 1–2 分钟、约 1.4 万 token） |
| 页数 ≤ 15 | 页数很多、结构高度重复 |

## 流程

```
大纲确认 → 封面 3 个方向（整页设计稿）→ 用户选 → 选中的封面 = 母图
→ 母图派生其余各页设计稿（每批 ≤4 并行）→ 2×2 总览确认 → 生成还原素材 → 写 HTML 还原 → 自检 → 转 PPTX → 对比
```

### 1. 提示词六段式（每页一份，写进 `design/*-jobs.json`）

```
A complete, finished 16:9 presentation slide (page N of the deck).      ← 声明这是整页设计稿
THEME: 这页讲什么（一句话）
CAMERA / VISUAL: 镜头 + 主角在做什么 + 主角占画面哪里（如 right 55%, cropped by the edge）
LAYOUT: 文字块在哪、对齐方式、页边距（7% margins）
TEXT (exact, nothing else): 每一段要出现的文字，原样加引号；强调词写明颜色
STYLE DNA: 原样粘贴整套统一的 style_dna 段落
DESIGN BASELINE: top design-studio keynote quality, clean print typography with strong size contrast,
  generous negative space, strict alignment, quiet background detail; no web buttons, no nested rounded
  cards, no rainbow gradients, no clip-art icons, no brush calligraphy.
```
job 设置：`"aspect": "wide", "text": true`。

**封面三个方向**：在图像媒介和视觉点子上不同（如 3D 玻璃 / 网点版画 / 赛璐璐角色），不是同一张图换配色。有品牌时三个方向都必须带品牌色和真 Logo/吉祥物（Logo 作为 `refs` 传入，提示词写明“Image 2 is the brand logo, keep it unchanged”）。

### 2. 母图派生

其余各页 job 加：
```json
"refs": ["drafts/cover-XX.png"],
"refRole": "Image 1 is the mother design of this deck, for reference only: keep the same world, the same character with exactly the same design, the same medium, palette, line weight and light. Redesign the text, layout and composition completely."
```
不写 refRole 会把封面版式也锁死。每页的 CAMERA 要换（全景 / 俯视 / 特写 / 动作 / 留白）。

### 3. 总览确认
```powershell
node -e "import('<skill>/scripts/lib/imageops.mjs').then(async m=>{await m.grid([...],'deck-2x2.png',{cols:2});await m.closeImageOps()})"
```
或 `scripts/stack.mjs`。逐张看原图（不要只看缩略图）：画风是否统一、版式是否各不相同、中文是否正确、有没有“五分钟测试”不过的页——不合格的页删掉重生成。

### 4. 还原素材路由（不要从设计稿上直接裁）

| 设计稿里的东西 | 还原方式 | 产物 |
|---|---|---|
| 背景（底色、点阵、光晕、纸纹） | 以设计稿为 ref 生成**无字净板**：“Recreate ONLY its empty background … remove every text, character and object” | `media/plate.png` → `.slide { background: url(...) }`，PPTX 中为锁定背景 |
| 画出来的物件（角色、插画物件、图标、立体物件） | 以设计稿为 ref，**每个物件一张** `"transparent": true` 重画：“redraw its X as a standalone asset, same design…, complete, isolated” | `media/sN-xxx.png` 透明 PNG → `<img class="cut">`，PPTX 中是可单独拖动的图片 |
| 照片、截图、地图 | 用原素材文件（不要用 AI 重画真实照片） | `.img-frame` |
| 文字、数字、色条、数据条、表格、简单图表 | 原生 HTML/CSS（`data-chart` 做图表） | PPTX 原生文本框/形状/图表 |

生成后用 `imageops.trimAlpha()` 裁掉透明边再摆放；在深色和浅色底上各看一遍，有残边、缺块、被裁的单独重生成。

### 4b. 整页净板 + 自动拆分（第 1 批验证过的快速路线，推荐）

照片、静物、剪纸这类“画在纸上”的页面，不必一个个重画物件：
1. **整页无字净板**：以设计稿为 ref，提示词写“Edit it, do not redesign it … remove every text, number, chart, line, rule … keep every photo/object exactly”，得到构图不变、只去掉文字和平面图形的净板（`design/plates/sN.png`）
2. **文字定位**：`python -I <skill>/scripts/dev/textmap.py 设计稿.png 净板.png design/map/sN` → 每块文字的 1280 坐标、墨色、标注图；`align` 值 <10 说明净板没漂移
3. **拆物件**（让照片/剪纸能单独拖动）：`python -I <skill>/scripts/dev/split-plate.py 净板.png media sN --mode=rect|key`
   - `rect`：照片窗（矩形、拱形）裁成图片，拱形在 HTML 里用 `border-radius` 还原；底图用同页纸纹补齐
   - `key`：剪纸、线稿等印在纸上的图形，按纸色抠成透明 PNG
   - 照片带渐隐、和背景融在一起的页（检测出整页一个物件）：不拆，净板直接当背景
   - 静物摄影（物件带投影、台面）：不拆，净板当背景
4. **白底页**（咨询报告）：Codex 额度不够时可直接用程序做净板——设计稿里大块照片原样保留，其余填白
5. 写片段时文字只写 `data-box="块号"`（多块用 `+`，或直接 `"x,y,w,h"`），然后 `node <skill>/scripts/dev/fit-text.mjs <deck>`：浏览器里按字形墨迹自动算字号、行距、位置并写回片段；元素上自己写的其他样式（字间距、斜体、颜色）会保留
   - 单个字、数字宽度不可靠时加 `data-fit="h"`（按高度定字号）；居中/右对齐加 `data-align`
   - 数字和单位分开写两个元素时，两个框之间留几像素，否则自检报重叠

第 1 批实测（4 套 × 8 页）：设计稿 28 张 + 净板 27 张，其余全部程序完成；HTML ↔ PPTX 相似度 93.4%–98.9%，绝大多数 97% 以上。

### 5. 写 HTML 还原（分页片段）

- `deck.json` + `theme.css`（style_dna 变量、净板背景、跨页复用类）+ `slides/sNN.html`
- 位置按设计稿量：设计稿宽 W 映射到 1280，系数 = 1280 / W，标题字号、色条、主角位置都按比例换算
- **逐字照搬设计稿文字**，不增删；字号、字重、颜色以设计稿为准（标题不能缩水）
- `node <skill>/scripts/assemble.mjs <deck>` 组装；以后改单页只改对应片段再组装
- 动效：`data-anim`（可加 `data-anim-order`）入场；相邻页同一元素加相同 `data-morph-id` 并在后一页 `"transition": "morph"`

### 6. 验收
`check.mjs` → `render.mjs --sheet`（和 deck-2x2 并排看）→ `html2pptx.mjs` → `compare.mjs`。

## 试点数据（04 Nova Agent 2.0，5 页）
- 生图 16 张：封面 3 方向 + 内页 3 + 净板 1 + 透明物件 8 + 透明测试 1；每张 60–110 秒，4 路并行
- 中文文字 100% 正确；Codex 生图原生支持透明底
- PPTX：文本框 25、图片 8（全部可单独拖动）、形状 8、切换 5 页、入场动画 15 个对象、一镜到底 1 处
- HTML ↔ PPTX 相似度 97.2%–99.2%
