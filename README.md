<div align="center">

# cat-ppt

**告别 AI PPT 模板味与「导出改不动」：一套把演示做成真 3D 交互空间舞台、同时一键编译 100% 原生可编辑 PPTX 的开源 Agent Skill**

*An HTML-first AI presentation & interactive 3D spatial-stage Agent Skill that compiles into 100% natively editable PPTX files — verified pixel-by-pixel in PowerPoint / WPS.*

[![Version](https://img.shields.io/badge/version-v0.5.0-2563EB.svg)](#)
[![License](https://img.shields.io/badge/license-MIT-10B981.svg)](#开源协议)
[![Agent Skill](https://img.shields.io/badge/Agent_Skill-豆包桌面端_%7C_Claude_Code_%7C_Codex_%7C_Antigravity-F59E0B.svg)](#一分钟上手直接发给你的-agent)
[![3D Engine](https://img.shields.io/badge/3D_Stage-Offline_Three.js-8B5CF6.svg)](#六大真-3d-空间舞台载体)

</div>

---

## 一分钟上手：直接发给你的 Agent

不会敲命令行也没关系！直接把下面对应的**一句话指令**复制发给你的桌面 Agent（**豆包桌面端 / Antigravity / Claude Code / Codex**），它会自动帮你装好 `cat-ppt`。

### 方式 A：发给 Agent 一键安装（最简单，推荐）

直接复制下面整段话发给你的 Agent：

```text
请帮我安装开源 PPT 制作技能 cat-ppt：
1. 克隆仓库 https://github.com/pyjeff/cat-ppt.git 到我的本地 Agent 技能目录（如 ~/.agents/skills/cat-ppt、~/.claude/skills/cat-ppt、~/.codex/skills/cat-ppt 或豆包桌面端技能目录）；
2. 在 cat-ppt 目录内执行 npm install 安装依赖（如果本机缺少 Node.js 请先提示我）；
3. 读取 cat-ppt/SKILL.md，确认技能已成功加载并告诉我如何开始制作第一套 PPT。
```

### 方式 B：豆包桌面客户端图形界面导入（零代码，适合老师与职场用户）

1. 在本仓库页面点击右上角绿色 **`Code` → `Download ZIP`**（或前往 `Releases` 下载打包好的 `.zip`）并解压；
2. 打开 **豆包电脑客户端** → 左侧栏进入 **「技能 · 连接器 · 伙伴」→「我的技能」→「新建 / 上传技能」**；
3. 将包含 `SKILL.md` 的 `cat-ppt` 文件夹拖入上传并激活；
4. 回到对话框，直接拖入教案 / Word / PDF 或发送下方场景提示词即可调用！

> 开发者手动安装（终端 3 行命令）：
> ```bash
> git clone https://github.com/pyjeff/cat-ppt.git
> cd cat-ppt && npm install
> ```
> 再将 `cat-ppt` 文件夹放到 `~/.agents/skills/`、`~/.claude/skills/` 或 `~/.codex/skills/` 即可。

---

## 开箱即用：6 大高频场景提示词（复制即用）

安装完成后，直接把下面的话发给你的 Agent（按需替换括号里的主题或直接拖入附件）：

### 1. 老师备课：扔一份教案，做出「3D 立体翻页书 + 可编辑 PPTX」
```text
用 cat-ppt 技能，根据我上传的这份教案制作完整课堂课件：
- 请使用「真 3D 空间舞台（立体翻页书）」+ 原生可编辑 PPTX 双交付；
- 先给我出 3 套不同画风的封面三选一和逐页教学大纲，我拍板后再做整套；
- 保留教案里的重难点、易混辨析和课堂互动游戏。
```

### 2. 职场汇报：扔一份 Word / PDF 年报，做高管级「去模板味」汇报
```text
用 cat-ppt 技能，读取这份文档制作一份 12 页季度/年度管理层汇报 PPT：
- 选用「母图混合排版」模式，彻底去卡片化，封面先给我 3 个方向选；
- 所有核心数据必须做成原生可改数的图表，最终导出 100% 可编辑的 .pptx 并做排版自检。
```

### 3. 科技 / 产品发布会：做「3D 博物馆爆炸拆解展台」
```text
用 cat-ppt 技能，以「[你的产品/芯片/设备名称]」为主题做一套发布会级演示：
- 启用「真 3D 空间舞台 — 博物馆爆炸拆解展台」载体，支持 360° 拖拽、实时工程引线与单层透视聚焦；
- 先出 3 张高清封面方案和分幕大纲让我确认。
```

### 4. 文旅推介 / 地理生态：做「3D 微缩切面沙盘」
```text
用 cat-ppt 技能，为「[景区/城市/地理工程名称]」制作一套文旅/科普演示：
- 启用「真 3D 空间舞台 — 微缩切面沙盘」载体，加入交互滑块或昼夜切换体验；
- 同步生成可在 PowerPoint / WPS 中自由改字拖动的原生 .pptx。
```

### 5. 翻新旧 PPT：拯救老土旧稿，保留素材一键焕新
```text
用 cat-ppt 技能帮我翻新这份旧 PPT：
- 先拆解原稿里的文字、数据和可用实拍图，重排成有故事感的新大纲；
- 给我出 3 套全新视觉风格的封面三选一，选定后重做成高审美可编辑 .pptx。
```

### 6. 小红书 / 公众号图文：一键出高清 3:4 知识卡片组
```text
用 cat-ppt 技能，围绕「[你的主题]」制作一套 8 页 3:4 竖版小红书知识图文：
- 封面三选一定调，内页清爽高审美、手机缩略图一眼可读；
- 完成后直接帮我导出高清 PNG 图片包。
```

---

## 为什么做 `cat-ppt`？

市面上绝大多数 AI PPT 工具存在两个顽疾：
1. **一眼模板味**：千篇一律的卡片套娃，换个主题只是换张背景图，拿不出公开课、发布会或严肃商业汇报；
2. **导出来改不动**：要么只能网页预览，要么导出是一整张截图死图，文字、图表、物件在 PowerPoint / WPS 里完全无法二次编辑。

**`cat-ppt`** 从底层重构了 AI 做演示的工程链路：
- **底层乘法公式**：`信息 × 故事 × 视觉 × 交互`——先拆解你的教案 / Word / PDF / 年报 / 旧 PPT，再按悬念叙事重排大纲，统一画风封面三选一，最后同步交付 **离线 3D 交互网页 + 原生可编辑 `.pptx` + 高清图文包**。
- **真正可编辑**：绝非网页截图！底层通过无头浏览器亚像素测量布局，将文字、数据图表、形状、透明物件与 1.8s Morph 动画直接编译为原生 OOXML 对象，并自动调用本机 PowerPoint / WPS 逐页像素比对验收（实测还原度 **96% – 99.8%**）。

---

## 核心亮点

### 1. 三轨高审美路线（淘汰弱审美纯代码模板）
| 路线 | 工作方式 | 适用场景 |
| :--- | :--- | :--- |
| **母图混合排版（Hybrid）** | 封面三选一锁定 `style_dna` + 关键页主视觉 / 透明 Morph 物件 + 杂志级去卡片化排版 + 原生可改数图表 | 年度汇报、季度复盘、咨询诊断、学术答辩 |
| **设计稿先行（Design-First）** | 逐页生成整页绘本/画册级设计稿 → 确认 → 拆解净板与透明物件 → 高保真可编辑还原 | 品牌发布会、路演 BP、文旅画册、人物叙事 |
| **真 3D 空间舞台（3D Spatial Stage）** | 离线 Three.js 六大 3D 舞台 + 精细多部件建模 + 透明立牌 + 先猜后验实验 + 无字底板双轨导出可编辑 PPTX | 公开课、K12/STEM 互动课件、科技硬件拆解、文旅沙盘 |

### 2. 六大真 3D 空间舞台载体（内置于 `engine/popup3d.js`，100% 离线 `file://` 可运行）
1. **3D 立体翻页书（`createSculptedBook`）**：双拱曲面精装书 + 24 段柔性弯曲真纸翻页 + 纸雕/黏土立牌弹起（语文绘本、物理科普、古建文化）。
2. **博物馆爆炸拆解展台（`createExplodedPedestal`）**：360° 环视拆解 + 实时 3D 工程引线 + 单层 X 光透视虚化（AI GPU 芯片、硬件发布、器官解剖）。
3. **微缩切面沙盘（`createIsometricDiorama`）**：三层可展开地质剖面 + 实时水位/粒子滑块交互（都江堰水利、地理生态、城市规划）。
4. **3D 空间展廊（`createSpatialGallery`）**：清水混凝土美术馆沿 Z 轴纵深穿越漫游（企业发展史、AI 七十年演进、品牌故事）。
5. **NASA 卫星 3D 地球与飞线网络（`createGlobeNetwork`）**：离线真实 NASA 卫星海陆夜景 + 菲涅尔大气 + 洲际 3D 贝塞尔光弧（丝路光缆、全球出海业务）。
6. **暗室物理光学实验工作台（`createLabWorkbench`）**：光学面包板 + 实时物理公式驱动（三棱镜七彩色散、41.8° 全反射、凸透镜成像光路）。

### 3. 为什么导出的 PPTX 能 100% 原生编辑？

```mermaid
flowchart LR
  A["HTML 演示 / 3D 舞台"] --> B["Playwright 真实渲染\n亚像素测量坐标与样式"]
  B --> C["OOXML 原生编译器\naddText / addChart / addShape"]
  C --> D["中文基线校准\nPowerPoint & WPS 零偏移"]
  A -. "?clean=1 无字 3D 底板" .-> C
  D --> E["原生可编辑 .pptx\n独立拖动 / 改字 / 改数 / Morph"]
  E --> F["compare.mjs\n本机 PowerPoint 逐页像素验收"]
```

---

## 各平台适配现状与环境要求

| 桌面 Agent 平台 | 支持状态 | 生图方式 | 本地导出 `.pptx` 要求 |
| :--- | :---: | :--- | :--- |
| **Antigravity** | 原生完整支持 | 内置 Nano Banana / Codex CLI | Node.js 18+ & 本机 Chrome/Edge |
| **Claude Code / Codex** | 原生完整支持 | Codex CLI / MCP 生图工具 | Node.js 18+ & 本机 Chrome/Edge |
| **豆包桌面 Agent / 工作台** | 支持导入运行（持续优化中） | 建议直接调用豆包内置生图工具 | 如需 `html2pptx.mjs` 导出 `.pptx`，本机需具备 Node.js 18+ 与浏览器 |

> - **关于 `compare.mjs` 真机验收**：仅在安装了 PowerPoint 或 WPS 的 Windows 电脑上生效；macOS 或无 Office 环境可正常生成网页与 `.pptx`，自动跳过像素比对步即可。
> - **环境准备**：Node.js 18+、本机 Chrome / Edge、Python 3.9+（用于多源文档解析与透明抠图）。

---

## 常用 CLI 工作流命令（开发者参考）

```bash
# 1. 多源文档导入（Word / PDF / Excel / 旧 PPT → 结构化知识底座）
python scripts/ingest.py <源文件路径> <deck>/design/source-knowledge.md

# 2. 新建一个自包含课件 / 演示项目
node scripts/new-deck.mjs <deck目录> --title "演示标题" --fragments

# 3. 拼装分页并执行自动化质检（溢出 / 重叠 / 小字 / 坏图 / 占位词）
node scripts/assemble.mjs <deck目录>
node scripts/check.mjs <deck目录>/index.html

# 4. 逐页渲染并生成全景质检拼图
node scripts/render.mjs <deck目录>/index.html <deck目录>/_shots --sheet

# 5. 一键编译为 100% 原生可编辑 PPTX
node scripts/html2pptx.mjs <deck目录>/index.html <deck目录>/成品.pptx

# 6. 调用本机 PowerPoint / WPS 真实渲染并逐页像素比对验收（Windows）
node scripts/compare.mjs <deck目录>/index.html <deck目录>/成品.pptx

# 7. 可选：一键导出高清图文包（小红书 / 公众号）
node scripts/export-images.mjs <deck目录>/index.html
```

---

## 目录结构

```text
cat-ppt/
├── SKILL.md                  # Agent Skill 核心工作流与铁律定义
├── engine/                   # 离线 Three.js、六大 3D 舞台引擎 (popup3d.js)、NASA 地球贴图与运行底座
├── references/               # 四维公式、设计规范、HTML 写法、设计稿先行与 3D 互动课件指南
├── scripts/                  # new-deck / check / render / html2pptx / compare / ingest / media 工具链
├── layouts/                  # 去卡片化杂志级版式库
└── package.json
```

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎 Star、Fork 与 PR，一起探索 AI 时代更有审美、更有交互感的演示表达方式！
