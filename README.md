<div align="center">

# cat-ppt

**告别 AI PPT 模板味与「导出改不动」：一套把演示做成真 3D 交互空间舞台、同时一键编译 100% 原生可编辑 PPTX 的开源 Agent Skill**

*An HTML-first AI presentation & interactive 3D spatial-stage Agent Skill that compiles into 100% natively editable PPTX files — verified pixel-by-pixel in PowerPoint / WPS.*

[![Version](https://img.shields.io/badge/version-v0.5.0-2563EB.svg)](#)
[![License](https://img.shields.io/badge/license-MIT-10B981.svg)](#license)
[![Agent Skill](https://img.shields.io/badge/Agent_Skill-Claude_Code_%7C_Codex_%7C_Antigravity-F59E0B.svg)](#快速安装)
[![3D Engine](https://img.shields.io/badge/3D_Stage-Offline_Three.js-8B5CF6.svg)](#六大真-3d-空间舞台载体)

</div>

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

### 1. 多源文档导入 & 四维乘法公式
直接丢给它 **Word 教案、PDF 报告、Excel 数据、Markdown 讲稿或旧 `.pptx`**，`scripts/ingest.py` 自动解析为结构化知识底座，提炼核心论点、因果链与常见认知误区，再通过 Storytelling 重排为「开场悬念 → 分幕推进 → 冲突质证 → 顿悟 → 迁移收束」。

### 2. 三轨高审美路线（淘汰弱审美纯代码模板）
| 路线 | 工作方式 | 适用场景 |
| :--- | :--- | :--- |
| **母图混合排版（Hybrid）** | 封面三选一锁定 `style_dna` + 关键页主视觉 / 透明 Morph 物件 + 杂志级去卡片化排版 + 原生可改数图表 | 年度汇报、季度复盘、咨询诊断、学术答辩 |
| **设计稿先行（Design-First）** | 逐页生成整页绘本/画册级设计稿 → 确认 → 拆解净板与透明物件 → 高保真可编辑还原 | 品牌发布会、路演 BP、文旅画册、人物叙事 |
| **真 3D 空间舞台（3D Spatial Stage）** | 离线 Three.js 六大 3D 舞台 + 精细多部件建模 + 透明立牌 + 先猜后验实验 + 无字底板双轨导出可编辑 PPTX | 公开课、K12/STEM 互动课件、科技硬件拆解、文旅沙盘 |

### 3. 六大真 3D 空间舞台载体（内置于 `engine/popup3d.js`，100% 离线 `file://` 可运行）
1. **3D 立体翻页书（`createSculptedBook`）**：双拱曲面精装书 + 24 段柔性弯曲真纸翻页 + 纸雕/黏土立牌弹起（语文绘本、物理科普、古建文化）。
2. **博物馆爆炸拆解展台（`createExplodedPedestal`）**：360° 环视拆解 + 实时 3D 工程引线 + 单层 X 光透视虚化（AI GPU 芯片、硬件发布、器官解剖）。
3. **微缩切面沙盘（`createIsometricDiorama`）**：三层可展开地质剖面 + 实时水位/粒子滑块交互（都江堰水利、地理生态、城市规划）。
4. **3D 空间展廊（`createSpatialGallery`）**：清水混凝土美术馆沿 Z 轴纵深穿越漫游（企业发展史、AI 七十年演进、品牌故事）。
5. **NASA 卫星 3D 地球与飞线网络（`createGlobeNetwork`）**：离线真实 NASA 卫星海陆夜景 + 菲涅尔大气 + 洲际 3D 贝塞尔光弧（丝路光缆、全球出海业务）。
6. **暗室物理光学实验工作台（`createLabWorkbench`）**：光学面包板 + 实时物理公式驱动（三棱镜七彩色散、41.8° 全反射、凸透镜成像光路）。

### 4. 为什么导出的 PPTX 能 100% 原生编辑？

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

## 快速安装

### 1. 克隆仓库并安装依赖

```bash
git clone https://github.com/pyjeff/cat-ppt.git
cd cat-ppt
npm install
```

> 环境要求：Node.js 18+、本机已安装 Chrome / Edge（供 Playwright 无头渲染）、Python 3.9+（供多源文档解析与图片透明抠图）。如需双端像素比对验收，建议在装有 PowerPoint 或 WPS 的 Windows 环境运行 `compare.mjs`。

### 2. 挂载为 Agent Skill

将整个 `cat-ppt` 目录放到你所用 AI 编程助手的技能目录中即可自动识别（触发词：`做PPT`、`做课件`、`翻新旧PPT`、`3D立体书`、`3D展台` 等）：

- **Antigravity / 通用 `.agents`**：放入 `~/.agents/skills/cat-ppt` 或项目 `.agents/skills.json`
- **Claude Code**：放入 `~/.claude/skills/cat-ppt`
- **Codex CLI**：放入 `~/.codex/skills/cat-ppt`

---

## 常用工作流命令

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

# 6. 调用本机 PowerPoint / WPS 真实渲染并逐页像素比对验收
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
