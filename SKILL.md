---
name: cat-ppt
description: 制作 PPT、课件、演示文稿、幻灯片、汇报材料、路演 BP、发布会 deck、小红书图文时使用。遵循「信息×故事×视觉×交互」四维公式，支持多源文档导入（Word/PDF/Excel/旧PPT），提供「母图混合排版」「设计稿先行」「真 3D 空间舞台（立体翻页书 / 爆炸展台 / 微缩沙盘 / 空间长廊 / 地球星图 / 实验工作台）」三轨高审美模式，封面三选一，一键转成文字/图片/图表/形状都能单独编辑拖动的原生 PPTX，PowerPoint/WPS 真实渲染逐页对比验收。触发词：做PPT、做课件、幻灯片、演示文稿、汇报、slides、deck、pptx、路演、发布会、小红书图文、翻新旧PPT、3D立体书、3D展台、3D沙盘。
---

# cat-ppt（v0.5）

**信息 × 故事 × 视觉 × 交互，HTML 优先，PPTX 可编辑可拖动。** 一套内容多端交付：浏览器放映（六大真 3D 空间舞台 / 先猜后验实验 / 1.8s 平滑切换 / 备注 / 总览 / `E` 键编辑）、原生可编辑 PPTX（每个元素独立拖动改字改表）、高清图片组。

下文 `<skill>` 指本文件所在目录。首次使用先在 `<skill>` 下运行 `npm install`。必读：
- [references/source-to-slides.md](references/source-to-slides.md) **四维公式与多源导入规范**（信息×故事×视觉×交互、教案/Word/PDF/年报解析、Storytelling 叙事重排、误区挖掘）
- [references/design-principles.md](references/design-principles.md) 设计规范（场合、style_dna、画风方向库、去卡片化、每页规则、自查清单）
- [references/authoring-rules.md](references/authoring-rules.md) 写法规范（怎么写 HTML 才能稳定转 PPTX）
- [references/design-first.md](references/design-first.md) 设计稿先行的完整做法（提示词模板、母图派生、素材路由、还原）
- [references/stem-interactive.md](references/stem-interactive.md) 理科/STEM 与互动课件规范（先猜后验实验、真 3D 立体书 Three.js + Codex 立牌、PPTX 定格兼容）

## 三轨高审美模式（正式淘汰弱审美“纯代码模板”）

| | 母图混合排版（Hybrid · 取代纯代码先行） | 设计稿先行（Design-First） | 真 3D 空间舞台模式（3D Spatial Stage · 6 大载体） |
| --- | --- | --- | --- |
| **做法** | Codex 封面三选一母图定调 + 关键页主视觉/透明 Morph 锚点 + 杂志级去卡片化代码排版与原生可编辑图表 | Codex 画整页设计稿 → 确认 → 派生净板与透明物件 → HTML 忠实还原 | 离线 Three.js（`popup3d.js`）六大 3D 空间舞台 + 多部件精细雕刻建模 + Codex 多层透明立牌 + 先猜后验实验 + `?clean=1` 无字底板转可编辑 PPTX |
| **适合** | 年度汇报、季度复盘、咨询诊断、学术答辩、数据与逻辑密集型演示 | 品牌发布会、路演 BP、人物/插画叙事、文化画册 | 公开课、科技/硬件发布、STEM 科普、文旅沙盘、历史展廊、全球业务星图、理化实验台 |
| **成本** | 低–中（3 张封面 + 2–4 张关键锚点图，原生图表 100% 精准） | 中–高（每页 2–4 张图，每张 1–2 分钟） | 中（3 张封面 + 4–7 张透明视觉层，3D 舞台与运镜本地实时渲染） |

### 真 3D 空间舞台六大载体选型库（内置于 `engine/popup3d.js`）
1. **立体翻页书（`createSculptedBook`）**：双拱曲面精装书 + 24 段柔性翻页 + 纸雕弹起 → 适合公开课、科普故事、文化典藏、语文/历史绘本。
2. **博物馆爆炸拆解展台（`createExplodedPedestal`）**：暗夜旋转聚光展台 + 3D 爆炸拆解与半透明剖切 → 适合 AI/硬件发布会、芯片/机械、生物细胞器官解剖。
3. **微缩切面沙盘（`createIsometricDiorama`）**：三层地质剖面微缩微景观 + 镜头一镜到底推拉俯冲 → 适合文旅推介、政务与智慧城市、地理生态课。
4. **3D 空间展廊 / 时间长廊（`createSpatialGallery`）**：极简美术馆长廊 + 镜头沿 Z 轴轨道穿越漫游 → 适合企业年度复盘、发展史、历史朝代、品牌故事。
5. **3D 地球 / 星图与飞线网络（`createGlobeNetwork`）**：写实地球/星图 + 经纬度飞跃运镜 + 发光 3D 贝塞尔飞线弧光 → 适合出海业务、全球产业链、地理天文、历史商路。
6. **3D 真实实验工作台（`createLabWorkbench`）**：暗黑耐腐蚀理化实验台 + 金属刻度导轨 + 实时仪器交互 → 适合光学/电学/力学/化学探究课、工程装置培训。

**强制询问原则**：开做前必须结合主题向用户推荐并确认选用哪种模式；**若适合 3D 展现，主动明确询问用户是否启用「真 3D 空间舞台模式」以及具体选用上述 6 种 3D 载体中的哪一种**。生图前说明预计张数。

## 工作流程

### 1. 信息底座、模式选择与生图渠道确认
- **已有素材先解析**：若用户提供了教案、演讲稿、Word、PDF、Excel、年报或旧 PPT，先运行 `python <skill>/scripts/ingest.py <输入路径> <deck>/design/source-knowledge.md` 抽取结构化知识底座，提炼核心知识点、数据、因果链与**常见认知误区**（详见 `references/source-to-slides.md`）。
- **问清需求与展现模式**（最多问 1 轮、最多 3 个问题，已明确的不问）：
  1. **场合与受众**（发布会 / 课堂 / 工作汇报 / 发给别人看）——决定字量和节奏；
  2. **呈现模式与 3D 载体确认（必须询问）**：给出场景化推荐，请用户选择「**母图混合排版** / **设计稿先行** / **真 3D 空间舞台模式**」；若启用 3D 模式，同时确认具体载体（立体翻页书 / 博物馆爆炸展台 / 微缩沙盘 / 空间展廊 / 地球星图网络 / 实验工作台）。用户说“你定 / 直接做”再按推荐推进并说明假设；
  3. **生图渠道检测与确认（必须）**：动手生图前，先检测并向用户确认本机可用的生图渠道（例如运行 `where.exe codex` / `which codex` 检查本机是否自带 `codex` CLI，以及宿主是否提供内置生图工具）。**若本机自带 `codex` CLI，默认优先使用 `codex` CLI（`scripts/media/gen-image.mjs`）生图**；仅在无 `codex` CLI 或用户指定时才使用内置生图工具或图库。
- 主题是专有名词（人、品牌、产品、作品）时**先查再问**。涉及真实品牌：先拿官网截图、真 Logo 和品牌色，封面候选都要带品牌，Logo 用真文件不重画。

### 2. 故事重排与大纲（Storytelling + 交互设计，等用户确认）
不要直接平铺直叙罗列要点。先按「开场抛悬念 → 分幕推进 → 冲突/误区质证 → 顿悟 → 迁移收束」重排叙事顺序，再给出逐页大纲：核心结论（标题写结论）· 视觉主角 / 3D 舞台模型 · 页型（去卡片化）· 交互机制（如先猜后验实验 / 随堂测）· 插图来源 · 预计生图张数。同时写出整套的 `style_dna`（见设计规范第 2 节）。

### 3. 封面三选一（必须，用户选定后才做整套）
**三种模式统一执行 Codex 封面三选一**（彻底淘汰低质感纯 CSS 封面候选）：三个方向在**图像媒介、色彩情绪与构图点子**上明显不同，生成 3 张高清封面拼图发给用户拍板（可混搭）。

### 4. 按选定模式制作
- **母图混合排版（Hybrid）**：
  1. 以选中封面为母图锁定整套配色、纸张/材质底纹与情绪光影；
  2. 为封面、章节过渡与核心视觉页生成统一 `style_dna` 的 Codex 主视觉或透明 3D Morph 物件；
  3. 用 `new-deck.mjs --fragments` 分页并行编写，`assemble.mjs` 组装；文字与数据页遵循杂志/出版物级**去卡片化**排版（≥50% 无圆角卡片框、大数字锚点、细分割线、无框原生 `data-chart` 图表），杜绝仪表盘套娃。
- **设计稿先行（Design-First）**：选中的封面作母图 → 派生各页设计稿 → 2×2 总览确认 → 生成净板 + 透明物件 → 分页片段还原 → 组装（详见 `references/design-first.md`）。
- **真 3D 空间舞台模式（3D Spatial Stage）**：
  1. 复制 `engine/three.min.js` 与 `engine/popup3d.js` 到 `<deck>/media/`，按选定载体调用对应舞台构建器（`createSculptedBook` / `createExplodedPedestal` / `createIsometricDiorama` / `createSpatialGallery` / `createGlobeNetwork` / `createLabWorkbench`）；
  2. 按选中封面 `style_dna` 用 Codex 批量生成透明视觉层（远景/前景/主角立牌/材质贴图）并打包为离线 Base64 `media/standees-data.js`（零 `file://` CORS 报错）；
  3. 严格遵守 `references/stem-interactive.md` 第四节**精细 3D 铁律**（禁止 1–2 个方块充当车辆/轮船/火箭/建筑，必须 `ExtrudeGeometry`/`LatheGeometry` 多部件雕刻 + PMREM 真实金属反射 + 丝滑运镜/柔性翻页 + 先猜后验交互）；
  4. 通过 `?ch=N&clean=1` 导出无字纯 3D WebGL 底板，组装配套 `index.html` 同步生成原生可编辑 `.pptx`。

### 5. 自检 → 亲自看
```powershell
node <skill>/scripts/check.mjs <deck>/index.html
node <skill>/scripts/render.mjs <deck>/index.html <deck>/_shots --sheet
```
`check` 的错误必须修。然后**亲自看**拼图和有疑问的单页，按设计规范第 6 节自查清单过一遍。

### 6. 转 PPTX → 双端对比
```powershell
node <skill>/scripts/html2pptx.mjs <deck>/index.html <deck>/<名>.pptx
node <skill>/scripts/compare.mjs <deck>/index.html <deck>/<名>.pptx
```
- 相似度 ≥ 98% 正常；原生图表页、超大字号页 96–98% 正常
- 标“需检查”的页打开 `_compare/compare.png` 看差异，改 HTML 后重转
- 需要百分百外观一致、不需要编辑：`--mode=image`；元素越少越好：`--flatten`
- 本机没有 PowerPoint/WPS 时 `compare` 不可用，如实告诉用户“未做 PPTX 渲染验收”

### 7. 交付
- HTML：双击打开（← → 翻页，F 全屏，O 总览，N 备注，**E 编辑**）；想直接保存修改用 `node <skill>/scripts/serve.mjs <deck>` 打开
- PPTX 路径、自检与对比结果、素材来源（`media/CREDITS.json`）
- 只要图片（小红书图文、朋友圈）：`node <skill>/scripts/export-images.mjs <deck>/index.html`
- 已知限制：PPT 里背景图和装饰图可拖动但不能改形状；一镜到底需 PowerPoint 2019+/365

### 翻新旧 PPT
```powershell
python <skill>/scripts/extract-pptx.py <旧.pptx> <deck>/source
```
拆出逐页文字、表格、备注和去重图片（`outline.md` + `media/`），挑可用实图复用，再按上面流程重做。

## 插图流程

**渠道优先级**：先检测本机生图渠道并询问用户确认；**本机有 `codex` CLI 时默认优先使用 `scripts/media/gen-image.mjs`**（支持多参考图、原生透明底与中文整页设计稿）；若本机无 `codex` CLI 或临时超额，再询问是否切换宿主内置生图工具或开放图库。

| 需要什么                        | 用什么                                                |
| --------------------------- | -------------------------------------------------- |
| 整页设计稿、插画、3D 主视觉、写实氛围大图、全屏封面 | 优先本机 Codex CLI `scripts/media/gen-image.mjs`             |
| 角色、物件、图标（要能单独拖动 / 跨页 Morph）  | 优先本机 Codex CLI `"transparent": true`（原生透明；不支持时自动纯绿底抠图）   |
| 真实照片（局部配图）                  | Openverse 开放图库 `scripts/media/stock.mjs`（下载前需用户同意） |
| 图表、流程、框架、装饰                 | 代码绘制（`data-chart`、SVG、CSS）                         |

**gen-image 任务**（`jobs.json` 数组，路径相对 jobs.json）：`out` · `prompt`（英文描述，文字原样加引号）· `aspect`（`wide` 16:9 / `landscape` 3:2 / `portrait` / `tall` 9:16 / `xhs` 3:4 / `square`）· `refs`（参考图：母图、品牌 Logo、本页设计稿）· `refRole`（参考图怎么用）· `text`（设计稿允许文字）· `transparent`（透明底物件）。已存在的文件跳过，删掉可重生成；`--concurrency=4` 并行。
- 同一套的提示词用同一段 style_dna；写明构图留白；生成后**必须亲自看图**
- `stock.mjs search "英文关键词" --cc0 --sheet=预览.png` → 看图挑选 → `stock.mjs get <id> <deck>/media/名.jpg`；接口给的多是约 1000px 预览图，只适合半屏以内的图片框
- 每张图的来源、提示词、授权自动记入 `media/CREDITS.json`；AI 图不能说成实拍

## 脚本一览

| 脚本 | 作用 |
|---|---|
| `engine/popup3d.js` + `three.min.js` | 离线电影级 3D 空间舞台引擎（六大 3D 载体、PMREM 金属反射、24 段柔性翻页、体积光与实时粒子） |
| `new-deck.mjs` | 新建自包含 deck（引擎复制进 `_forge/`） |
| `assemble.mjs` | 分页片段 `slides/sNN.html` 组装成 `index.html`（CSS 自动隔离；防止覆盖编辑过的文件） |
| `update-engine.mjs` | 把最新引擎同步到已有 deck |
| `serve.mjs` | 本地预览 + 编辑模式直接保存 |
| `check.mjs` | 自检：溢出、越界、重叠、小字、占位文案、坏图、伪元素文字 |
| `render.mjs` | 逐页截图 + 拼图（`--sheet`，显示 `data-name`） |
| `stack.mjs` | 多张拼图纵向拼接 |
| `html2pptx.mjs` | 转 PPTX（物件独立 / `--flatten` / `--mode=image`；动画与切换同步导出） |
| `compare.mjs` + `pptx2png.ps1` | 用 PowerPoint/WPS 真实渲染，逐页对比相似度 |
| `export-images.mjs` | 只导出图片 + zip |
| `ingest.py` | 多源文档解析器：将 Word/PDF/PPTX/Excel/CSV/Markdown 转为结构化知识底座 |
| `extract-pptx.py` | 拆解旧 PPT（含去重图片提取） |
| `media/gen-image.mjs` | Codex 批量生图（参考图、设计稿、透明底） |
| `media/stock.mjs` | Openverse 开放图库搜索/下载/登记 |
| `lib/imageops.mjs` | 图片工具：查看、抠底、裁透明边、网格拼图 |
| `dev/textmap.py` | 设计稿 vs 净板 → 每块文字的坐标与颜色（设计稿先行还原） |
| `dev/split-plate.py` | 净板拆成空底图 + 可拖动的照片/透明剪纸 |
| `dev/fit-text.mjs` | 按 `data-box` 自动算字号、行距、位置并写回片段 |
| `dev/calibrate.mjs` | 文字垂直位置校准（换字体或换渲染器时） |
| `dev/test-editor.mjs` | 编辑模式端到端测试 |

## 已知限制
- 文字垂直位置按“微软雅黑 + WPS”校准；用 PowerPoint 放映时可在装有 PowerPoint 的电脑上重跑 `dev/calibrate.mjs` 更新 `lib/calib.mjs`
- 视频暂不转换（PPTX 中为首帧图片）
- PPTX 不内嵌字体：Noto Serif SC、Segoe UI 等在没装的电脑上会被替换（思源可变字体按字重自动写成 “Noto Sans SC Black” 等字体名）
- Codex 生图有用量上限：批量生成前估算张数，失败的任务日志里会写恢复时间；已生成的文件会自动跳过，恢复后重跑同一个 jobs 文件即可
