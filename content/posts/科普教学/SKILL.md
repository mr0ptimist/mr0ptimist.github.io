---
name: githubio-tutorial-post
description: 在 MrOptimist Hugo 博客（D:\GithubIO\content\posts\科普教学\）编写并接入原生交互式科普文章。当用户要把图形学/渲染/算法科普做成带交互 Canvas 演示的博客文章、或向科普教学专栏新增文章时使用。
---

# 科普教学专栏接入流程（原生 Markdown + 交互组件）

所有科普文章完全自包含在 `D:\GithubIO\content\posts\科普教学\<文章目录名>\`（Page Bundle），正文用**原生 Markdown**（完整复用博客 TOC、章节自动折叠、宽度滑块、KaTeX 公式、代码块复制与站内搜索），仅把交互式 Canvas 演示抽成同目录的 `demos.js`，通过 `{{< demo >}}` 短代码挂载，**零 iframe**。

## 1. 目录结构（Page Bundle 自包含）

```
content/posts/科普教学/<文章目录名>/
  index.md        ← 原生 Markdown 正文 + {{< demo id="..." >}} 挂载点
  demos.js        ← 本文全部交互演示组件（共享数学核心 + 挂载注册表）
  cover.png       ← 列表页缩略图（截取最具代表性的 Canvas 画面）
  context.json    ← 按 content/AGENTS.md 记录参考源码与说明
```

## 2. 编写 `index.md`

严格遵守 `content/AGENTS.md`：
- Front matter 用 **TOML（`+++`）**，`categories = ['科普教学']`。
- 文字、公式（`$...$` / `$$...$$`）、HLSL/GLSL 代码块、对比表格全部写原生 Markdown。
- `##` 会被全站 JS 自动折叠，禁止手动包 `<details>`；`---` 只允许放在 `##` 章节之间。
- 在需要交互演示的章节插入短代码（同一文章的 `demos.js` 会由短代码自动去重，仅加载一次）：

```go
{{< demo id="step" title="演示 1：分步动画标题" >}}
```

> 默认加载当前 Page Bundle 内的 `demos.js`；如需自定义脚本名，可加 `script="custom.js"`。

## 3. 编写 `demos.js`（关键工程要求）

1. **复用全局样式类名**（定义在 `assets/css/extended/interactive-demo.css`）：
   - 容器：`.idemo-shell` → `.idemo-toolbar`（`.idemo-title` + `.idemo-btns` + `.idemo-btn` / `.active`）→ `.idemo-stage`（单图或 `.idemo-split` 双图 + `.idemo-box-head` + `.idemo-canvas`）→ `.idemo-step-bar` / `.idemo-controls` / `.idemo-readout` / `.idemo-legend`。
   - 所有 UI 颜色由 PaperMod CSS 变量（`--theme` / `--entry` / `--code-bg` / `--primary` / `--secondary` / `--border`）自动驱动，**禁止手写霓虹蓝或固定深色背景皮肤**。
2. **Canvas 血泪纪律**：
   - **DPR 感知**：背板尺寸 = `Math.round(rect.width * dpr)`，若 `rect.width < 10`（例如 `##` 折叠态）直接跳过绘制。
   - **必须挂 `ResizeObserver`**：监听 Canvas/挂载容器尺寸变化并重绘——确保用户展开 `##` 折叠章节或拖动博客宽度滑块时 Canvas 立刻清晰重绘。
   - **必须挂 `MutationObserver`**：监听 `document.documentElement` 的 `data-theme` 属性变化并重绘 Canvas，实时同步博客亮/暗模式。
   - **动画节奏**：自动步进用 `setInterval`（1000–1300ms/步），禁止 rAF 每帧 +1 步。
   - **文字克制**：解释性图例放底部 `.idemo-legend`，画布内最多 1 个自适应定位且钳制在画布内的动态标签（务必显式 `ctx.textAlign = 'left'`）。
   - **语义色克制**（仅用于 Canvas 几何图元区分）：
     - Light：`vec #2563eb` / `pos #0f766e` / `fold #b45309` / `err #be123c`
     - Dark：`vec #60a5fa` / `pos #34d399` / `fold #f59e0b` / `err #fb7185`
3. **挂载模式**：
   扫描 `.idemo-mount`，按 `el.dataset.demoId` 从 `REGISTRY` 分发挂载函数，并打 `el.dataset.mounted = '1'` 防重复初始化。

## 4. 构建与无头验证

1. 在 `D:\GithubIO` 验证开发与生产双环境构建均无报错，且 `SKILL.md` 未被发布：

```powershell
Set-Location D:\GithubIO
hugo --environment development -D -d .tmp-check-dev
hugo --environment production -d .tmp-check-prod
```

2. 用本地静态服务 + Playwright 无头浏览器打开真实生成的文章页面，断言：
   - 0 `pageerror` / 0 意外 `console.error`；
   - 每个 `.idemo-canvas` 均非空白；
   - 切换亮/暗主题与点击交互按钮后画布正常更新；
   - `Read` 全页及各 Canvas 截图复核，确认与原站排版融合无重叠/裁切。
3. 从复核截图中挑选一张作为文章的 `cover.png`，并清理临时构建目录 `.tmp-check-*`。

**完成判据**：双环境 Hugo 构建退出码 0、无头验证全绿、截图视觉复核通过、`cover.png` 与 `context.json` 齐全。
