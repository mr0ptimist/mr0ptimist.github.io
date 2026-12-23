# AGENTS.md

## 项目概述

Hugo 静态博客（https://mr0ptimist.github.io/），使用 PaperMod 主题（git submodule）。内容为中文，聚焦图形渲染、GPU 优化、游戏引擎内部原理。推送到 `main` 分支后通过 GitHub Actions 部署到 GitHub Pages。

## 开发命令

```bash
hugo server -D -p 1313 --poll 500ms     # Windows 本地预览（含草稿，支持整包替换）
hugo                                    # 构建到 public/
python scripts/new-post.py              # 交互式创建文章 — 生成 Page Bundle（文章名/index.md + context.json）
python scripts/organize_post_images.py           # 整理文章图片到 Page Bundle，自动压缩
python scripts/organize_post_images.py --dry-run # 预览整理计划，不执行
python scripts/organize_post_images.py --post "文章名"  # 只处理指定文章
```

`bat/` 目录下的等效 `.bat` 文件：`serve_启动预览.bat`、`build_构建发布.bat`、`new-post_新建文章.bat`、`clean_清除输出.bat`、`organize_images_整理贴图.bat`。

Hugo 版本：0.160.1 extended。

## 架构

- **主题**：PaperMod，以 git submodule 形式位于 `themes/PaperMod` — 禁止直接修改主题文件
- **定制覆盖**：统一放在 `layouts/_partials/`、`layouts/`（根级模板）、`assets/css/extended/`、`archetypes/`
- **客户端功能**（`layouts/_partials/extend_footer.html`）：
  - `##` 标题自动折叠为 details/summary，禁止手动包裹 `<details>` 标签
  - 拖动正文右边缘或左侧固定目录的右边缘调整宽度，当前标签页内记忆
  - TOC 自动过滤深层标题、高亮当前激活章节
- **DDS/EXR 直接查看器**：浏览器端像素解码 + WebGL 显示，无需生成预览 PNG。详情见 `static/js/AGENTS.md`
- **KaTeX 数学公式**：本地托管（`static/vendor/katex/`），全站加载。`$...$` 行内、`$$...$$` 块级，初始化在 `extend_footer.html`
- **Mermaid 图表**：本地托管（`static/vendor/mermaid.min.js`），按需加载。初始化在 `static/js/mermaid-init.js`
- **draw.io 图表**：短代码 `{{< drawio >}}`（`layouts/shortcodes/drawio.html`），客户端渲染 embed.diagrams.net，自动适配暗色模式、按图幅内容设边框。`.drawio` 文件放文章 Page Bundle（`src` 按资源名匹配，找不到时页面内显示警告框）；`ratio` 默认 `3/1`，也可用 `height="600"` 指定像素高。图优先 Mermaid，需要精细形状/可交互时才用 drawio
- **GPU 调用图**：vis-network 短代码（`{{< gpugraph >}}`），本地托管（`static/vendor/vis-network.min.js`）
- **列表排序**：`static/js/sort-bar.js` 共享模块，`list.html` 和 `section/local.html` 通过 `window.SortBarConfig` 配置
- **404 页面**：`layouts/404.html`，中文友好提示
- **第三方库**：全部本地托管在 `static/vendor/`，零 CDN 依赖。版本和更新命令见 `static/vendor/AGENTS.md`
- **树形列表视图**：`layouts/_partials/post_tree.html` 递归 partial，基于 Hugo `.Sections` 渲染文件夹层级。`list.html`（`/posts/`）和 `section/local.html`（`/local/`）均已接入。需在分组文件夹中添加 `_index.md`（含 `title`）使其成为 Hugo section。样式：`assets/css/extended/post-tree.css`
- **缩略图预览**：树形视图中自动提取每篇文章首张图片（DDS/EXR/PNG/JPG/WebP），DDS/EXR 由 `image-viewer.js` 转为 canvas 显示
- **自定义头部**：`layouts/_partials/header.html`（主题切换、文章字数/图数/文件夹大小、VS Code/资源管理器/Claude Code 快捷按钮）；`article_folder_size.html` 递归统计 Page Bundle 的全部文件，包含 Hugo 忽略的附件。
- **本地文章生成**：`static/js/publish-local.js` 配置面板调用 `scripts/local_publish_server.py` 的本机 HTTP 服务（1314），由 `serve_启动预览.bat` 与 Hugo 一起运行；DDS/EXR 转 PNG 后，按所选 public / protect 整包生成到 `content/posts/` / `content/protect/`，只覆盖所选目标。protect 由 Git 忽略并从生产构建排除，详见 `scripts/README-publish-local.md`。
- **快捷按钮协议链**：按钮走 `winfs:`/`cc:`/`cca:` 自定义协议，兼容旧 `postpub:` 入口。注册表（`HKCU\Software\Classes\{winfs,cc,cca,postpub}`）只指向 `pythonw.exe` 和 `%LOCALAPPDATA%\GithubIO\protocols\protocol-relay.py`——由 `scripts/setup_winfs_protocol.py` 拷贝安装，**注册表里不含任何项目路径**；中继在点击时从 URL 载荷（由 `serve_启动预览.bat` 每次 serve 写入 `config/development/hugo.toml` 的 `vscodeContentBase` 生成）向上找 `hugo.toml` 定位项目根，再转发给 `scripts/dev_actions.py`。Claude 用 Python 控制台调用原生 `claude.exe`，模型与 `prompts.json` 沿用现有配置。项目搬家后无需重新注册协议——**勿把绝对路径写回注册表或脚本**
- Hugo server 在 watch 模式下自动重载，无需手动重启

## 内容规则

**详细规范见 [`content/AGENTS.md`](content/AGENTS.md)**。关键底线：

- Front matter 必须用 **TOML**（`+++` 分隔符），禁止 YAML（`---`）
- 处理任何文章前，必须先读取其所在目录的 `context.json`
- 禁止在 `##` 外包裹 `<details>` 标签；禁止在同一 `##` 内的 `###` 小节之间放 `---`
- 分组文件夹需添加 `_index.md`（含 `title`），空文件夹自动隐藏

## 调试教训（2026-08 mermaid 布局爆炸）

**事故**：`motion-reduce.css` 全局 `* { transition-duration: 0.01ms !important }`
破坏 mermaid 11.16 的 label 测量 → foreignObject 钳到 16384px → 画布 16530px。
已修复为 `pre.mermaid` 内元素豁免 transition-duration，**勿删豁免**。

**要点**：
- 视觉/节点正常 ≠ 布局正常：查 `svg.getAttribute('width')`，别只看截图
- 全局动效覆盖必须豁免 mermaid（依赖 transition 的库同理）
- headless Chrome 默认 `prefers-reduced-motion: reduce`，CDP 测试环境 = 用户开减弱动态的环境

**调试工具链**：
- CDP 实测（headless + node WebSocket，`Runtime.evaluate` 量 computed/getBBox）
- CSS 二分：隔离页逐个 `<link>` css 文件，**@media 内规则当整体测**
- hook 中间态：patch `SVGElement.prototype.getBBox/setAttribute` 抓渲染中值
- 像素裁决：Read 截图有 vision 误读风险，PIL 采样同点像素 open/closed 对照
- `mmdc` 干净环境渲染做尺寸基准，定位环境因素
- SVG 无 `.click()`，用 `dispatchEvent(new MouseEvent('click',{bubbles:true}))`
- 静默失败排查：CDP `Debugger.setPauseOnExceptions('all')` 暂停在**被 catch 吞掉**的异常上，直接拿到抛错行号（`.catch(function(){})` 类问题的唯一可靠手段）
- 可复用回归脚本：`scripts/cdp/`（树列表分组守恒/排序，静态期望值 vs headless Chrome 实际 DOM，用法见该目录 README）
