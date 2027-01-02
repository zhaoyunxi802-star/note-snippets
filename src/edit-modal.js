const { imeKey, trackIME } = require("./keyboard");
const {
  Modal,
  Notice,
  ButtonComponent,
  Component,
  MarkdownRenderer,
} = require("obsidian");
const { t } = require("./language");
const { previewTree } = require("./headings");
const { encodeDraft, decodeDraft } = require("./draft");

class SourceModal extends Modal {
  constructor(plugin, row, saved) {
    super(plugin.app);
    this.plugin = plugin;
    this.row = row;
    this.saved = saved;
  }
  setup(title) {
    this.modalEl.addClass("note-snippets-dialog");
    this.setTitle(title);
    this.contentEl.createEl("small", {
      cls: "ns-source",
      text:
        this.row.source?.path ||
        this.plugin.settings.source ||
        t("默认素材笔记", "Default snippet note"),
    });
  }
  field(label, value, multiline = false) {
    const wrapper = this.contentEl.createEl("label", { cls: "ns-field" });
    wrapper.createSpan({ text: label });
    const input = wrapper.createEl(multiline ? "textarea" : "input");
    input.value = value;
    return input;
  }
  footer(message, label, save) {
    const footer = this.contentEl.createDiv({ cls: "ns-footer" });
    footer.createEl("small", { text: message });
    new ButtonComponent(footer).setButtonText(label).setCta().onClick(save);
  }
  async commit(write, message) {
    if (this.busy) return;
    this.busy = true;
    try {
      await write();
      this.close();
      this.saved?.();
      new Notice(message);
    } catch (e) {
      new Notice(e.message);
    } finally {
      this.busy = false;
    }
  }
  onClose() {
    this.contentEl.empty();
  }
}

class EditSnippetModal extends SourceModal {
  onOpen() {
    const { row, plugin } = this,
      capture = row.capture !== undefined,
      heading = !!row.heading;
    const local = row.local || row.entry?.localId;
    this.setup(
      local
        ? row.source?.canvas
          ? t("本白板素材", "This canvas")
          : t("本篇素材", "This note")
        : capture
          ? t("收录选区", "Save selection")
          : heading
            ? t("编辑标题", "Edit heading")
            : t("编辑素材", "Edit snippet"),
    );
    const v = {
      path: (row.heading || row.entry)?.path || [],
      alias: heading ? row.heading.aliases.join("、") : row.entry?.alias || "",
      term: capture ? row.capture : row.entry?.body || "",
      mathPreview: row.entry?.mathPreview || "",
    };
    const kind = heading
      ? "heading"
      : row.entry?.cell ||
          (capture && !/\n|^\s*(?:>|\x60{3}|~{3}|\$\$)/.test(v.term))
        ? "table"
        : "block";
    let read, focus, original;
    if (local) {
      const alias = this.field(
        t("别名（可留空）", "Alias (optional)"),
        v.alias,
      );
      const body = this.field(t("插入内容", "Content"), v.term, true);
      body.rows = 4;
      const preview = this.field(
        t("数学预览（可选）", "Math preview (optional)"),
        v.mathPreview,
      );
      focus = alias;
      read = () => ({
        path: [],
        term: body.value,
        alias: alias.value.trim(),
        mathPreview: preview.value.trim(),
      });
    } else if (plugin.settings.compactEditor) {
      original = encodeDraft(v, kind);
      const input = this.field(
        t("分组路径与原文", "Path and Markdown"),
        original,
        true,
      );
      input.classList.add("ns-compact");
      input.rows = Math.min(15, Math.max(5, original.split("\n").length + 1));
      read = () => decodeDraft(input.value, kind);
      focus = input;
      input.setSelectionRange(0, 0);
    } else {
      const path = this.field(
        heading
          ? t("完整标题路径（含标题名）", "Heading path including name")
          : t("所在分组", "Group path"),
        v.path.join("/"),
      );
      path.placeholder = t(
        "笔记开头；或输入 一级标题/子标题",
        "Top of note, or Heading/Subheading",
      );
      const list = this.contentEl.createEl("datalist");
      list.id = "ns-path-" + Date.now();
      const source = row.source?.path || plugin.settings.source;
      for (const h of plugin.index.headings.filter(
        (h) => h.source.path === source,
      ))
        list.createEl("option", { attr: { value: h.path.join("/") } });
      path.setAttribute("list", list.id);
      const body = heading
        ? null
        : this.field(t("插入内容", "Content"), v.term, true);
      if (body)
        body.rows = Math.min(12, Math.max(3, v.term.split("\n").length));
      const alias = this.field(t("别名", "Aliases"), v.alias);
      alias.placeholder = t("多个别名用「、」分隔", "Separate aliases with 、");
      const preview =
        kind === "table"
          ? this.field(
              t("数学预览（可选）", "Math preview (optional)"),
              v.mathPreview,
            )
          : null;
      read = () => ({
        path: path.value.trim()
          ? path.value.split("/").map((x) => x.trim())
          : [],
        alias: alias.value.trim(),
        term: body?.value ?? "",
        mathPreview: preview?.value ?? "",
      });
      focus = path;
    }
    const save = () =>
      this.commit(
        () => {
          const data = read();
          if (
            data.path.some((s) => !s.trim()) ||
            (!heading && !data.term.trim())
          )
            throw Error(
              t("请检查内容及标题路径", "Check the content and heading path"),
            );
          if (local) return plugin.changeLocal(row.source, row.entry, data);
          return capture
            ? plugin.captureSelection(data)
            : plugin.editSnippet(row, data);
        },
        local
          ? row.source?.canvas
            ? t("已保存到本白板", "Saved to this canvas")
            : t("已保存到本篇", "Saved to this note")
          : t("已保存到素材笔记", "Saved to snippet note"),
      );
    this.footer(
      capture
        ? t(
            "Enter 默认收录 · Ctrl/⌘ + Enter 保存",
            "Enter to capture · Ctrl/⌘ + Enter to save",
          )
        : t("Ctrl/⌘ + Enter 保存", "Ctrl/⌘ + Enter to save"),
      capture ? t("收录", "Save selection") : t("保存", "Save"),
      save,
    );
    trackIME(this.contentEl);
    this.contentEl.addEventListener("keydown", (e) => {
      if (
        e.key !== "Enter" ||
        e.defaultPrevented ||
        imeKey(e) ||
        e.repeat ||
        e.shiftKey
      )
        return;
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.target.tagName === "INPUT" ||
        (capture && e.target === focus && focus.value === original)
      ) {
        e.preventDefault();
        e.stopPropagation();
        void save();
      }
    });
    require("./focus-field").focusField(focus);
  }
}
class DeleteHeadingModal extends SourceModal {
  onOpen() {
    const { row, plugin } = this;
    this.setup(t("删除标题", "Delete heading") + " · " + row.heading.name);
    const record = plugin.sources.get(row.source);
    if (!record?.indexed?.headings.includes(row.heading)) {
      this.close();
      new Notice(t("来源已变化，请重新选择", "Source changed. Select again."));
      return;
    }
    const tree = previewTree(record.text, row.heading);
    const area = this.contentEl.createDiv({ cls: "ns-tree" });
    this.renderer = new Component();
    this.renderer.load();
    const render = (host, node) => {
      if (node.body) {
        const el = host.createDiv({ cls: "markdown-rendered ns-section-body" });
        MarkdownRenderer.render(
          this.app,
          node.body,
          el,
          row.source.path,
          this.renderer,
        ).catch(() => {
          el.textContent = node.body;
        });
      }
      for (const child of node.children) {
        const details = host.createEl("details");
        details.createEl("summary", { text: child.name });
        details.addEventListener("toggle", () => {
          if (details.open && !details.dataset.drawn) {
            details.dataset.drawn = "1";
            render(details, child);
          }
        });
      }
    };
    render(area, tree);
    if (!tree.children.length && !tree.body)
      area.createEl("small", { text: t("空标题", "Empty heading") });
    const opt = this.contentEl.createEl("label", { cls: "ns-danger-option" }),
      checkbox = opt.createEl("input", { attr: { type: "checkbox" } });
    opt.createSpan({
      text: t(
        "同时删除全部子标题及内容",
        "Also delete all descendants and content",
      ),
    });
    const submit = () =>
      this.commit(
        () => plugin.deleteHeading(row, checkbox.checked),
        t("已删除标题", "Heading deleted"),
      );
    this.footer(
      t(
        "默认保留素材，子标题提升为顶层。",
        "Content is kept; child headings become top-level.",
      ),
      t("仅删除标题", "Remove heading"),
      submit,
    );
    const button = this.contentEl.querySelector(".ns-footer button");
    checkbox.addEventListener("change", () => {
      button.textContent = checkbox.checked
        ? t("删除全部内容", "Delete all content")
        : t("仅删除标题", "Remove heading");
      button.classList.toggle("mod-warning", checkbox.checked);
    });
  }
  onClose() {
    this.renderer?.unload();
    super.onClose();
  }
}
module.exports = { EditSnippetModal, DeleteHeadingModal };
