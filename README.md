# CardToGalgame

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)

将普通 SillyTavern 角色卡（V2/V3 PNG 或 JSON）转换为**「轻量图片角色卡 + 远程大型美术资产包 + 配套防掉格式预设」**形态的可玩日式 Galgame 角色卡。项目内置标准 Agent Skill（`.agents/skills/card-to-galgame/`）、数据驱动 Galgame SPA 引擎、确定性 Node.js CLI 工具链与零酒馆依赖的静态验收系统。

---

## 核心架构与特性

- **两部分解耦交付 + 配套预设**：
  - **Part 1 — 轻量 V3 图片角色卡**（`dist/<slug>/card/<slug>-galgame.png`）：内嵌 `[TAG:*]` 路由世界书与轻量远程加载外壳，体积极小；
  - **Part 2 — 远程托管目录**（`dist/<slug>/remote-deploy/`）：单文件 `index.html` + `pack-manifest.json` + `<slug>-assets.zip` 资产包（支持 WebP 有损/透明通道优化），在酒馆内自动流式下载、浏览器内解压并持久化缓存至 **IndexedDB**；对于 100–400 MB 级大型开放世界卡支持按需分段加载策略；
  - **Companion Preset — 配套默认预设**（`dist/<slug>/preset/CardToGalgame-Default.json`）：开箱即用的 SillyTavern OpenAI 预设，同时前端启动卡片内置 `TavernHelper.getPreset('in_use')` / `replacePreset` 一键无损注入与撤回 `<由角色卡注入>Galgame 防掉格式`。
- **完整 SillyTavern 沉浸运行时体验**：
  - 聊天框内紧凑启动卡片（`欢迎进入游戏`、预设检测、酒馆助手版本检测、资源包状态、三级模型入口）→ 点击进入**真全屏接管（`100vw × 100dvh`）** → 手机竖屏「请横置设备」提示 → 原生全屏提示 → 全屏画廊进度加载 → 主标题界面与 `EXIT` 无损恢复酒馆界面。
- **三级 AI 模型路由与严格上下文隔离（大 / 中 / 小模型）**：
  - **大模型（Large）**：负责主线 Galgame 演出（`[TAG:MODE_GAL]`）与小说模式（`[TAG:MODE_STORY]`）的剧情分支推进；
  - **中模型（Medium）**：负责变量结算、日程/晨报/道具，以及每 5 轮独立上下文的无损记忆压缩（`[TAG:MODE_COMPRESS]`）；
  - **小模型（Small）**：负责高频私聊/动态与独立上下文的破损 JSON 自动修复（`responseFixer`）；
  - 内置酒馆默认通道串行队列与思考标签（`<think>`）剥离提取器，避免多轮并发串扰与截断卡死。
- **三路线剧情适配**：支持原卡固定剧情（`fixed_plot`）、用户共创 ≥ 1 小时线性多结局主线（`linear_adaptation`），以及大型世界书全量还原长线开放世界（`open_world_sandbox`，保留原卡建档设定、蓝灯常驻世界书与 AI 动态开局）。
- **反 AI 味日式清透视觉标准**：内置 5 套低饱和清透日式主题与 4 张风格基准参考图（`.agents/skills/card-to-galgame/references/style-refs/`），强制全量真实栅格美术图与立绘真实 RGBA 透明通道校验。
- **打包后零酒馆静态全检 & 自动角色线 Mermaid 图**：
  - `cli/verify-package.mjs` 直接对打包成品校验：**每个角色/表情触发、每个场景/背景/CG 触发、开场与全章结局试跑、游戏性难度平衡、防拖沓节奏、酒馆 AI 推进钩子与世界书 Token 预算、零孤儿冗余资源、配套预设存在性**，并自动生成 `story-route-map.md`（含 Mermaid `flowchart TD` 角色线与剧情流程图）。

---

## 目录结构

```text
CardToGalgame/
├── .agents/skills/card-to-galgame/   # 标准 Agent Skill（SKILL.md + references/ + 4 张风格参考图）
├── cli/                              # 确定性 Node.js ESM 工具链与单元测试
│   ├── extract-card.mjs              # 提取 V2/V3 PNG 或 JSON 角色卡
│   ├── validate-blueprint.mjs        # 校验 Blueprint 与 PNG 真实透明通道
│   ├── build-card.mjs                # 打包 Part 1 PNG + Part 2 远程部署包 + 配套预设
│   ├── verify-package.mjs            # 打包后零酒馆静态全检 + 生成角色线 Mermaid 图
│   ├── preview-server.mjs            # 本地 CORS 静态资源/试玩服务器
│   ├── setup-st-sandbox.mjs          # 一键配置本地 SillyTavern + JS-Slash-Runner 实机验收环境
│   ├── export-skill.mjs              # 一键导出便携式 card-to-galgame-skill.zip
│   └── test/cli.test.mjs             # CLI 自动化测试（node --test）
├── engine/                           # React + Vite 单文件 Galgame SPA 引擎源码与预编译模板
├── presets/                          # SillyTavern 配套默认预设（CardToGalgame-Default.json）
├── LICENSE                           # GNU AGPLv3
└── package.json
```

---

## 快速上手

### 1. 安装依赖与验证

```bash
npm install
npm run build:engine
npm run test:cli
```

### 2. 作为 Agent Skill 使用

你可以直接将本仓库内的 `.agents/skills/card-to-galgame/` 配合仓库工具使用，或一键打包成独立可移植的 Skill 压缩包：

```bash
npm run export:skill
# 生成 card-to-galgame-skill.zip，解压出 card-to-galgame/ 放入：
# ~/.gemini/config/skills/ 、~/.claude/skills/ 、~/.codex/skills/ 或项目 .agents/skills/
```

### 3. 角色卡转换与打包全流程

```bash
# 1) 提取普通角色卡（支持 V2/V3 PNG 或 JSON）
node cli/extract-card.mjs --input path/to/card.png --out work/my-card/source

# 2) 校验 Blueprint 结构与立绘透明 PNG 通道
node cli/validate-blueprint.mjs \
  --blueprint work/my-card/galgame-blueprint.json \
  --assets-dir work/my-card/assets \
  --strict-assets

# 3) 构建两段式交付物 + 配套预设（可选 --optimize-webp 压缩体积 70%~85%）
node cli/build-card.mjs \
  --blueprint work/my-card/galgame-blueprint.json \
  --assets-dir work/my-card/assets \
  --cover work/my-card/source/cover.png \
  --out dist/my-card \
  --host-url https://your-cdn.example.com/my-card/index.html \
  --optimize-webp \
  --strict-assets

# 4) 打包后必做静态全检（无需打开酒馆：校验角色/场景/剧情/难度/节奏/AI推进/预设 + 生成角色线图）
node cli/verify-package.mjs --dist dist/my-card

# 5) 本地无酒馆浏览器预览（模拟远程资产包下载与 IndexedDB 缓存）
node cli/preview-server.mjs --dir dist/my-card/remote-deploy --port 4173
```

---

## 开源协议

本项目基于 **GNU Affero General Public License v3.0 (AGPL-3.0)** 开源，详见 [LICENSE](./LICENSE)。
