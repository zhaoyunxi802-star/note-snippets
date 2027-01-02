# Note Snippets · 常用素材

**Turn your notes into a reusable snippet library.** Search, preview, and insert text, LaTeX formulas, tables, callouts, and other Markdown blocks without switching notes. Available in notes and Canvas.

[English user guide](README.en.md) · [Obsidian Community](https://community.obsidian.md/plugins/note-snippets) · [Releases](https://github.com/zhaoyunxi802-star/note-snippets/releases)

## 让已有笔记成为随写随用的素材库

把常用公式、短语、表格、提示框和代码块收录到普通 Markdown 笔记中，按内容、别名或分组搜索，在光标处预览并插入可独立编辑的副本。

![输入 //set，预览差集符号，回车插入 LaTeX 源码](assets/quick-start-zh.gif)

## 三步上手

1. 在 Obsidian 第三方插件市场安装并启用 **Note Snippets**。
2. 打开插件设置 → 默认素材笔记，创建示例素材笔记，或指定已有笔记。
3. 在另一篇笔记中输入 `//matrix`（使用示例笔记时）或自己的关键词，回车插入，按 Tab 依次填写模板占位符。

首次使用可在「概览 → 入门练习」体验，练习不会修改已有笔记。

## 常用操作

| 操作 | 默认方式 |
| --- | --- |
| 搜索素材（内容、别名、分组） | `//关键词` |
| 浏览素材分组 | `///` |
| 查找指定笔记或文件夹 | `//@关键词`（启用多笔记搜索后） |
| 搜索本篇或白板的临时素材 | `//.关键词`（启用临时素材后） |
| 选中内容并收录 | 编辑器右键菜单 |
| 候选选择 / 插入 / 取消 | ↑ ↓ / Enter / Esc |
| 候选编辑、删除等操作 | → 进入，← → 切换，Enter 执行 |
| 连续填写模板 | Tab / Shift+Tab |

素材可用 Markdown 标题分组、别名检索；`$0`、`$1` 等标记填写位置。[素材格式与完整示例](examples/常用片段示例.md)

## 按需开启高级功能

- **多笔记搜索**：从指定笔记、文件夹或标签范围查找素材。
- **临时素材**：在当前笔记或整张 Canvas 内收录和复用，按需转为通用素材。
- **自定义搜索**：配置不同触发符、搜索范围、排序和固定键位。
- **展开预览**：浏览长素材，切换渲染、源码和公式适宽视图。

新安装时上述高级功能默认关闭，可按需启用；快捷键支持在 Obsidian 原生设置中分配。

## 关于 1.3.3

改进候选展示、长素材预览、搜索状态保持、中文输入法和移动端占位符导航。升级时保留已有素材及配置；旧版固定编辑、绑键快捷键现在可在 Obsidian 中自行分配。开启删除确认时需两次独立确认。

[完整中文使用手册（1.3.3）](https://github.com/zhaoyunxi802-star/note-snippets/blob/7bf1036f0a9d0d9906b38f85fd2d8050af193e61/README.md) · [MIT License](LICENSE)
