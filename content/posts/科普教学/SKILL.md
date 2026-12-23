---
name: githubio-tutorial-post
description: 将交互式 HTML 科普教学页接入 MrOptimist Hugo 博客（D:\GithubIO\content\posts\科普教学\）。当用户要把交互 HTML 科普/图解/Demo 放到博客科普教学区、新建一篇交互科普文章、或按原站风格改造交互 HTML 时使用。
---

# 科普教学交互页接入流程（`content/posts/科普教学/`）

把单文件交互式 HTML 科普页面接入 `D:\GithubIO` 博客的 `科普教学` 专栏，保持与 PaperMod 原站一致的中性亮/暗观感。

## 1. 产出与校验交互 HTML

1. 按 `interactive-explainer` skill 产出单文件 HTML（零外部 CDN 依赖、DPR 感知 Canvas、共享数学核心）。
2. **强制遵循原站主题色板（见第 4 节）**：禁止使用高饱和霓虹蓝/赛博暗黑 UI 框架；页面 UI 严格使用 PaperMod 中性灰白（Light）/ 炭黑（Dark）色板，并内置父页面 `data-theme` 自动同步脚本。
3. 运行 `verify_explainer.py` 无头校验并 `Read` 截图复核，确认 0 报错、无重叠/裁切、亮暗模式均清晰可读。

**完成判据**：HTML 通过无头校验且复核截图无缺陷。

## 2. 落盘文件（固定 3 处）

1. **交互 HTML（首选 `static/demos/`）**：
   - 放到 `D:\GithubIO\static\demos\<slug>.html`（纯英文短横线文件名，如 `octahedral-normal-encoding.html`）。
   - `{{< htmlview >}}` 会将其以真实 URL `/demos/<slug>.html` 载入 iframe，支持新窗口全屏打开、收藏、且不产生 base64 体积膨胀。
2. **封面缩略图**：
   - 从校验截图中选一张最具代表性的 Canvas 截图，拷贝为 `D:\GithubIO\content\posts\科普教学\<文章目录名>\cover.png`（让列表页树形视图自动显示缩略图）。
3. **文章 Page Bundle**：
   - 目录：`D:\GithubIO\content\posts\科普教学\<文章目录名>\`
   - 必须包含 `index.md` 和 `context.json`（遵守 `content/AGENTS.md`）。

`index.md` 模板（必须用 TOML `+++`）：

```markdown
+++
date = 'YYYY-MM-DDTHH:MM:SS+08:00'
draft = false
title = '文章标题'
tags = ['图形学', '交互科普', '主题标签']
categories = ['科普教学']
+++

一两句话点出这篇交互科普解决的核心问题。

![封面说明](cover.png)

## 交互式图解演示

> 💡 可直接在下方交互操作，或点击工具栏右上角按钮在新窗口全屏打开。

{{< htmlview src="demos/<slug>.html" title="演示标题" height="860" >}}

---

## 核心要点速记

- 要点 1
- 要点 2
```

`context.json` 模板：

```json
{
  "rdc_files": [],
  "code_refs": [
    {
      "path": "D:/GithubIO/static/demos/<slug>.html",
      "note": "单文件交互演示源码"
    }
  ],
  "notes": "交互科普文章，通过 htmlview 嵌入 static/demos/<slug>.html"
}
```

**完成判据**：`static/demos/<slug>.html`、`cover.png`、`index.md`、`context.json` 全部就位，且遵守 `content/AGENTS.md`（TOML front matter、不在 `##` 外包 `<details>`、`---` 只放在 `##` 之间）。

## 3. 构建与验证

在 `D:\GithubIO` 执行构建确认无短代码/模板报错，且 `SKILL.md` 未被误构建为文章：

```powershell
Set-Location D:\GithubIO; hugo --gc
```

检查 `public/demos/<slug>.html` 与 `public/posts/科普教学/<文章目录名>/index.html` 均已生成，且 `public/posts/科普教学/skill/` 不存在。

**完成判据**：`hugo --gc` 退出码 0，目标产物存在且无多余页面。

## 4. 原站主题色板规范（PaperMod 中性亮/暗双模）

交互 HTML 的 CSS 变量必须对齐原站 `themes/PaperMod/assets/css/core/theme-vars.css`：

| 角色 | Light（默认） | Dark（`[data-theme="dark"]`） | 用途 |
|------|---------------|-------------------------------|------|
| `--theme` | `#ffffff` | `#1d1e20` | 页面主背景 |
| `--entry` | `#ffffff` | `#2e2e33` | 卡片 / 演示壳体背景 |
| `--code-bg` | `#f5f5f5` | `#37383e` | 工具栏 / 图例条 / 按钮底色 / 行内代码 |
| `--code-block-bg` | `#1c1d21` | `#26272b` | 代码块深色背景 |
| `--primary` | `#1e1e1e` | `#dadadb` | 标题、激活态强调、主文字 |
| `--content` | `#1f1f1f` | `#c4c4c5` | 正文文字 |
| `--secondary` | `#6c6c6c` | `#9b9c9d` | 次要说明、轴标签、图例文字 |
| `--tertiary` | `#d6d6d6` | `#414244` | 强分隔线、滑条轨道 |
| `--border` | `#e5e5e5` | `#333333` | 卡片与画布细边框 |
| `--canvas-bg` | `#fafafa` | `#161719` | Canvas 绘图表底色 |

**配色纪律**：
- **UI 控件克制中性**：按钮、滑条、徽章、卡片边框使用 `--primary` / `--secondary` / `--code-bg` / `--border`（激活态用反色胶囊 `background: var(--primary); color: var(--theme)`），不铺大片霓虹蓝或高饱和渐变。
- **语义色仅用于数据/几何区分**：在 Canvas 图元或对比曲线中按需使用克制语义色（Light / Dark 分别调低/调高明度以保对比度）：
  - 主几何/矢量：`#2563eb` / `#60a5fa`（仅作图元线，不作 UI 皮肤）
  - 正向/命中：`#0f766e` / `#34d399`
  - 警示/折叠：`#b45309` / `#f59e0b`
  - 重点/误差：`#be123c` / `#fb7185`

**父页面明暗主题自动同步脚本**（内嵌在 `<head>` 或 `<script>` 顶部，切换时回调 `onThemeChange` 重绘 Canvas）：

```js
(function syncHostTheme() {
  const root = document.documentElement;
  function apply(mode) {
    if (mode === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    window.dispatchEvent(new CustomEvent('blog-theme-change'));
  }
  try {
    const parentRoot = window.parent && window.parent !== window ? window.parent.document.documentElement : null;
    if (parentRoot) {
      apply(parentRoot.getAttribute('data-theme'));
      new MutationObserver(() => apply(parentRoot.getAttribute('data-theme')))
        .observe(parentRoot, { attributes: true, attributeFilter: ['data-theme'] });
      return;
    }
  } catch (_) {}
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  apply(mq.matches ? 'dark' : 'light');
  mq.addEventListener('change', (e) => apply(e.matches ? 'dark' : 'light'));
})();
```
