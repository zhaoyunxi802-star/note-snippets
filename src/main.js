const { editHeading, removeHeading } = require("./headings");
const { EditSnippetModal } = require("./edit-modal");
const { Plugin, getAllTags } = require("obsidian");
const { ViewPlugin } = require("@codemirror/view");
const { indexNote, addToNote, removeEntry, editEntry, setHeadingAliases, captureToNote } = require("./format");
const { SnippetMenu, activationCommands } = require("./menu");
const { SnippetSettings, defaults } = require("./settings");
const { PracticeModal } = require("./tutorial");
const { language, t } = require("./language");

module.exports = class NoteSnippets extends Plugin {
  async onload() {
    const saved = (await this.loadData()) || {};
    this.settings = {
      ...defaults,
      browseTrigger: (saved.trigger || defaults.trigger) + "/",
      ...saved,
    };
    this.index = indexNote("");
    this.menus = new Set();
    this.sources = new Map();
    const plugin = this;
    this.registerEditorExtension(
      ViewPlugin.fromClass(
        class extends SnippetMenu {
          constructor(view) {
            super(view, plugin);
            plugin.menus.add(this);
          }
        },
      ),
    );
    const { vault, metadataCache, workspace } = this.app;
    this.registerEvent(workspace.on("editor-menu",(menu,editor)=>{
      const selection=editor.getSelection();
      if(!selection.trim())return;
      menu.addItem(item=>item.setTitle(t("收录到素材笔记","Save selection to snippet note")).setIcon("bookmark-plus")
        .onClick(()=>new EditSnippetModal(this,{capture:selection}).open()));
    }));
    this.registerEvent(
      metadataCache.on(
        "changed",
        (file, data) => void this.refreshFile(file, data),
      ),
    );
    // The primary note is usable even while Obsidian is building its metadata cache.
    for (const event of ["create", "modify"])
      this.registerEvent(
        vault.on(event, (file) => {
          if (file.path === this.settings.source) void this.refreshFile(file);
        }),
      );
    this.registerEvent(
      vault.on("delete", (file) => {
        let removed = false;
        for (const src of this.sources.keys()) {
          if (src === file || src.path.startsWith(file.path + "/")) {
            this.sources.delete(src);
            removed = true;
          }
        }
        if (removed) this.publishIndex();
      }),
    );
    this.registerEvent(
      vault.on("rename", (file, oldPath) => {
        const primary = this.settings.source;
        if (primary === oldPath || primary.startsWith(oldPath + "/")) {
          this.settings.source = file.path + primary.slice(oldPath.length);
          void this.saveData(this.settings);
        }
        if (file.extension !== undefined) void this.refreshFile(file);
        else void this.reloadIndex();
      }),
    );
    this.register(() => this.sources.clear());
    workspace.onLayoutReady(() => void this.reloadIndex());
    for (const [id, zh, en, key] of activationCommands) {
      this.addCommand({
        id, name: t(zh, en),
        checkCallback: (checking) => {
          const leaf = workspace.activeLeaf;
          if (!leaf) return false;
          const menu = [...this.menus].find((m) => {
            const node = m.canvasFrame ?? m.view.dom;
            return leaf.containerEl.contains(node) &&
              (m.focused || m.view === leaf.view.editor?.cm) &&
              !m.view.state.readOnly && m.view.state.selection.main.empty;
          });
          if (!menu) return false;
          if (!checking) menu.activate(key);
          return true;
        },
      });
    }
    this.addCommand({
      id: "start-tutorial",
      name: t("开始入门练习", "Start guided practice"),
      callback: () => this.openPractice(),
    });
    this.register(() => this.practice?.close());
    this.addSettingTab(new SnippetSettings(this.app, this));
  }
  openPractice() {
    this.practice?.close();
    this.practice = new PracticeModal(this.app);
    this.practice.afterClose = () => {
      this.practice = null;
    };
    this.practice.open();
  }
  isSource(file) {
    if (file?.extension !== "md") return false;
    if (file.path === this.settings.source) return true;
    const tag = this.settings.sourceTag.toLowerCase();
    const cache = tag && this.app.metadataCache.getFileCache(file);
    return (
      !!cache && (getAllTags(cache) || []).some((t) => t.toLowerCase() === tag)
    );
  }
  publishIndex() {
    const index = { entries: [], headings: [], shortcuts: [] };
    for (const { indexed } of this.sources.values()) {
      if (!indexed) continue;
      for (const k of Object.keys(index))
        for (const row of indexed[k]) index[k].push(row);
    }
    index.shortcuts.sort((a, b) => b.alias.length - a.alias.length);
    this.index = index;
    for (const menu of this.menus) menu.schedule();
  }
  async refreshFile(file, data, publish = true) {
    if (!this.isSource(file)) {
      if (this.sources.delete(file) && publish) this.publishIndex();
      return;
    }
    const previous = this.sources.get(file);
    if (data !== undefined && previous?.text === data && !previous.reading)
      return;
    const record = { indexed: previous?.indexed, reading: true };
    this.sources.set(file, record);
    try {
      const text = data ?? (await this.app.vault.cachedRead(file));
      if (this.sources.get(file) !== record) return;
      if (previous?.text === text && !previous.reading) {
        this.sources.set(file, previous);
        return;
      }
      const parsed = indexNote(text, this.settings.sourceTag);
      const indexed = {};
      for (const k of ["entries", "headings", "shortcuts"])
        indexed[k] = parsed[k].map((row) => ({ ...row, source: file }));
      this.sources.set(file, { text, indexed });
    } catch (error) {
      if (this.sources.get(file) !== record) return;
      this.sources.delete(file);
      console.error("Note Snippets: read failed", file.path, error);
    }
    if (publish) this.publishIndex();
  }
  async reloadIndex() {
    this.sources.clear();
    const vault = this.app.vault;
    const files = this.settings.sourceTag
      ? vault.getMarkdownFiles()
      : [vault.getFileByPath(this.settings.source)].filter(Boolean);
    await Promise.all(
      files
        .filter((f) => this.isSource(f))
        .map((f) => this.refreshFile(f, undefined, false)),
    );
    this.publishIndex();
  }
  canDelete(row) {
    return row?.type === "entry" && this.writable(row.source);
  }
  writable(file) {
    return this.sources.has(file) && (file.path === this.settings.source ||
      (this.settings.deleteTagged && this.isSource(file)));
  }
  async changeSource(row, transform) {
    const file = row.source, record = this.sources.get(file);
    const changed = () => Error(t("来源笔记已变化，请重新选择素材。", "The source changed. Select the snippet again."));
    const valid = row.heading ? record?.indexed?.headings.includes(row.heading) : record?.indexed?.entries.includes(row.entry);
    if (!this.writable(file) || !valid) throw changed();
    try {
      await this.app.vault.process(file, text => {
        if (!this.writable(file) || text !== record.text || this.app.vault.getFileByPath(file.path) !== file) throw changed();
        return transform(text);
      });
    } finally { await this.refreshFile(file); }
  }
  deleteEntry(row) {
    return this.changeSource(row, text=>removeEntry(text,row.entry));
  }
  deleteHeading(row,withContents) {
    return this.changeSource(row,text=>removeHeading(text,row.heading,withContents));
  }
  async captureSelection(value) {
    const file=this.app.vault.getFileByPath(this.settings.source);
    if(!file)throw Error(t("请先选择默认素材笔记","Choose a default snippet note first"));
    await this.app.vault.process(file,text=>captureToNote(text,value,language()));
    await this.refreshFile(file);
  }
  editSnippet(row, values) {
    return this.changeSource(row, text=>row.heading
      ? values.path ? editHeading(text,row.heading,values.path,values.alias,language()) : setHeadingAliases(text,row.heading,values.alias.split("、").map(a=>a.trim()).filter(Boolean),language())
      : editEntry(text,row.entry,values,language(),this.settings.sourceTag));
  }
  async saveEntry(row) {
    const file = this.app.vault.getFileByPath(this.settings.source);
    if (file?.extension !== "md")
      throw Error(
        t(
          "请先在 Note Snippets 设置中选择或创建默认素材笔记",
          "Choose or create a default note in Note Snippets settings first.",
        ),
      );
    await this.app.vault.process(file, (text) =>
      addToNote(text, row, language()),
    );
    await this.refreshFile(file);
  }
};
