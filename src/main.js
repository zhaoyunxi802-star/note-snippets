const { prepare } = require("./search");
const { editHeading, removeHeading } = require("./headings");
const { EditSnippetModal } = require("./edit-modal");
const {
  profiles,
  noteKey,
  entryKey,
  localValue,
  recordUse,
  forget,
  relocate,
} = require("./profiles");
const {
  Plugin,
  Platform,
  getAllTags,
  Notice,
  editorInfoField,
  requireApiVersion,
} = require("obsidian");
const { ViewPlugin } = require("@codemirror/view");
const {
  indexNote,
  addToNote,
  removeEntry,
  editEntry,
  setHeadingAliases,
  captureToNote,
} = require("./format");
const { SnippetMenu, activationCommands } = require("./menu");
const { SnippetSettings } = require("./settings");
const config = require("./config");
const rules = require("./sources");
const { enabled } = require("./features");
const { PracticeModal } = require("./tutorial");
const { language, t } = require("./language");

// Alternative search terms only. Keep IDs and captions stable for existing bindings.
function searchTerms(id) {
  if (!requireApiVersion?.("1.16.0")) return {};
  const aliases = {
    trigger: t(
      ["公式", "插入素材", "片段"],
      ["formula", "insert snippet", "LaTeX"],
    ),
    browseTrigger: t(["标题", "层级"], ["groups", "sections"]),
    nsLocation: t(["文件夹", "笔记名"], ["folder", "note name"]),
    nsVault: t(["多笔记"], ["multiple notes"]),
    nsHere: t(["本篇", "白板"], ["current note", "canvas"]),
    capture: t(["白板", "保存选区"], ["canvas", "capture selection"]),
  }[id];
  return Array.isArray(aliases) ? { aliases } : {};
}

module.exports = class NoteSnippets extends Plugin {
  async onload() {
    let previous;
    this.settings = await config.load(this, (version) => {
      previous = version;
    });
    this.library = this.settings.library;
    this.pendingWrite = Promise.resolve();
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
    this.registerEvent(
      workspace.on("active-leaf-change", () => {
        for (const m of this.menus)
          if (!m.focused) {
            if (m.mobileFields) m.cancelFields();
            m.close();
          }
      }),
    );
    this.registerEvent(
      workspace.on("editor-menu", (menu, editor) => {
        const selection = editor.getSelection();
        if (!selection.trim()) return;
        const owner = this.editorFile(
          editor.cm ?? this.currentMenu(true)?.view,
        );
        if (owner && enabled(this.settings, "local"))
          menu.addItem((item) =>
            item
              .setTitle(
                owner.canvas
                  ? t("收录到本白板", "Save to this canvas")
                  : t("收录到本篇", "Save to this note"),
              )
              .setIcon("bookmark")
              .onClick(() => this.openLocal(owner, selection)),
          );
        menu.addItem((item) =>
          item
            .setTitle(
              this.manifest.id === "note-snippets-preview"
                ? t(
                    "预览版 · 收录到素材笔记",
                    "Preview · Save selection to snippet note",
                  )
                : t("收录到素材笔记", "Save selection to snippet note"),
            )
            .setIcon("bookmark-plus")
            .onClick(() =>
              new EditSnippetModal(this, { capture: selection }).open(),
            ),
        );
      }),
    );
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
          if (
            file.extension === "md" &&
            (file.path === this.settings.source ||
              (event === "create" && this.isSource(file)))
          )
            void this.refreshFile(file);
        }),
      );
    this.registerEvent(
      vault.on("delete", (file) => {
        this.moveReferences(file.path, null);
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
        this.moveReferences(oldPath, file.path);
        const primary = this.settings.source;
        if (primary === oldPath || primary.startsWith(oldPath + "/")) {
          this.settings.source = file.path + primary.slice(oldPath.length);
          void this.persist();
        }
        if (file.extension !== undefined) void this.refreshFile(file);
        else void this.reloadIndex();
      }),
    );
    this.register(() => {
      this.reloadId = (this.reloadId || 0) + 1;
      this.sources.clear();
      if (this.timer) {
        clearTimeout(this.timer);
        void this.persist();
      }
    });
    let disposed = false;
    this.register(() => {
      disposed = true;
      this.updatePreview?.close();
    });
    workspace.onLayoutReady(() => {
      if (disposed) return;
      void this.reloadIndex();
      if (require("./updates").notifyUpgrade(this, previous)) return;
      const state = this.settings.progress;
      if (!state.offered && !state.basicDone && !state.dismissed) {
        state.offered = true;
        this.scheduleSave();
        const box = document.createDocumentFragment();
        const text = document.createElement("div");
        text.textContent =
          this.manifest.name +
          " · " +
          t(
            "从默认素材笔记开始，练习插入和收录",
            "Practice inserting and saving snippets in one note",
          );
        box.append(text);
        const start = document.createElement("button");
        start.textContent = t("开始入门练习", "Start practice");
        box.append(start);
        const msg = new Notice(box, 12000);
        start.onclick = () => {
          msg.hide();
          this.openPractice();
        };
        this.register(() => msg.hide());
      }
    });
    require("./detail").registerPreviews(this);
    require("./keyboard").registerRowActions(this, t);
    this.commandsAdded = new Map();
    this.bindCommands();
    if (Platform?.isMobile) {
      for (const [id, name, icon, back] of [
        [
          "next-field",
          t("下一处占位符或完成", "Next placeholder or finish"),
          "arrow-right-to-line",
          false,
        ],
        [
          "previous-field",
          t("上一处占位符", "Previous placeholder"),
          "arrow-left-to-line",
          true,
        ],
      ]) {
        this.addCommand({
          id,
          name,
          icon,
          checkCallback: (checking) => {
            const menu = this.currentMenu(false);
            if (!menu?.canStepField(back)) return false;
            return checking || menu.stepField(back, true);
          },
        });
      }
    }
    this.addCommand({
      id: "open-snippet-manager",
      name: t("打开素材管理器", "Open snippet manager"),
      callback: () => {
        const settings = this.app.setting;
        if (!settings?.openTabById)
          return new Notice(
            t(
              "请在设置中打开 Note Snippets → 素材管理器",
              "Open Settings → Note Snippets → Snippet manager",
            ),
          );
        this.settingsTab.page = "source";
        settings.open();
        settings.openTabById(this.manifest.id);
      },
    });
    this.addCommand({
      id: "capture-local",
      ...searchTerms("capture"),
      name: t("收录选区为临时素材", "Save selection as a local snippet"),
      checkCallback: (checking) => {
        if (!enabled(this.settings, "local")) return false;
        const menu = this.currentMenu(true);
        if (!menu || require("./keyboard").composing(menu)) return false;
        const owner = this.editorFile(menu.view);
        if (!owner) return false;
        if (!checking) {
          const sel = menu.view.state.selection.main;
          this.openLocal(owner, menu.view.state.sliceDoc(sel.from, sel.to));
        }
        return true;
      },
    });
    this.addCommand({
      id: "start-tutorial",
      name: t("开始入门练习", "Start guided practice"),
      callback: () => this.openPractice(),
    });
    this.register(() => this.practice?.close());
    this.settingsTab = new SnippetSettings(this.app, this);
    this.addSettingTab(this.settingsTab);
  }
  // Commands are registered only once per id. Obsidian owns shortcut assignment.
  bindings() {
    return [
      ...activationCommands,
      ...profiles(this.settings)
        .slice(2)
        .map((p) => {
          const names = {
            nsVault: ["搜索全部来源", "Search all sources"],
            nsLocation: ["按路径查找素材", "Find snippets by path"],
            nsHere: ["搜索临时素材", "Search local snippets"],
          };
          const [zh, en] = (p.route && names[p.id]) || [
            "自定义搜索 · " + p.name,
            "Custom search · " + p.name,
          ];
          return ["profile-" + p.id, zh, en, p.id];
        }),
    ];
  }
  bindCommands() {
    const bindings = this.bindings();
    for (const [id, caption] of this.commandsAdded)
      if (
        !bindings.some((b) => b[0] === id && t(b[1], b[2]) === caption) &&
        this.removeCommand
      ) {
        this.removeCommand(id);
        this.commandsAdded.delete(id);
      }
    for (const [id, zh, en, key] of bindings) {
      if (this.commandsAdded.has(id)) continue;
      this.addCommand({
        id,
        name: t(zh, en),
        ...searchTerms(key),
        checkCallback: (checking) => {
          if (!this.commandsAdded.has(id)) return false;
          const menu = this.currentMenu(false);
          const { context, composing, formFocused } = require("./keyboard");
          if (
            menu &&
            (composing(menu) ||
              formFocused(menu) ||
              !["editor", "results"].includes(context(menu)))
          )
            return false;
          if (checking) return true;
          if (menu) menu.activate(key);
          else
            new Notice(
              this.currentMenu(true)
                ? t(
                    "请先取消选区，将光标放在要插入素材的位置。",
                    "Clear the selection and place the cursor where you want to insert a snippet.",
                  )
                : t(
                    "请先在笔记或白板卡片中进入编辑状态，再运行此命令。",
                    "Start editing a note or canvas card before running this command.",
                  ),
            );
          return true;
        },
      });
      this.commandsAdded.set(id, t(zh, en));
    }
  }
  currentMenu(selection) {
    const leaf = this.app.workspace.activeLeaf;
    if (!leaf) return;
    const candidates = [...this.menus].filter(
      (m) =>
        leaf.containerEl.contains(m.canvasFrame ?? m.view.dom) &&
        !m.view.state.readOnly,
    );
    // A palette can take focus away from a Canvas editor. Never guess
    // between cards or target the last editor after a deselection.
    let target = candidates.find((m) => m.focused);
    if (!target && !leaf.view.canvas)
      target = candidates.find((m) => m.view === leaf.view.editor?.cm);
    const selectionSet = leaf.view.canvas?.selection;
    if (!target && selectionSet?.size === 1) {
      const [node] = selectionSet;
      const matches = candidates.filter(
        (m) =>
          node?.nodeEl?.contains(m.canvasFrame ?? m.view.dom) &&
          m.view.dom.isConnected !== false,
      );
      if (matches.length === 1) target = matches[0];
    }
    if (target && target.view.state.selection.main.empty !== selection)
      return target;
  }
  editorFile(view) {
    const workspace = this.app.workspace;
    const node = (
      view?.dom?.ownerDocument.defaultView?.frameElement ?? view?.dom
    )?.closest(".canvas-node");
    const info =
      editorInfoField && view?.state?.field?.(editorInfoField, false)?.file;
    // Focus may still be in another pane when the context menu opens.
    const active = workspace.activeLeaf;
    const resolve = (leaf) => {
      const board = leaf?.view;
      if (!board?.canvas || board.file?.extension !== "canvas") return;
      let matched = false,
        note;
      if (node) {
        for (const n of board.canvas.nodes?.values() ?? []) {
          if (n.nodeEl === node || n.nodeEl?.contains(node)) {
            matched = true;
            if (n.file?.extension === "md") note = n.file;
            break;
          }
        }
      }
      if (!matched && !leaf.containerEl?.contains(node ?? view?.dom)) return;
      if (!matched && info?.extension === "md") note = info;
      return { path: board.file.path, canvas: board.file, note };
    };
    const current = resolve(active);
    if (current) return current;
    if (node) {
      for (const leaf of workspace.getLeavesOfType("canvas")) {
        if (leaf === active) continue;
        const board = resolve(leaf);
        if (board) return board;
      }
      return null;
    }
    return info || active?.view?.file || workspace.getActiveFile();
  }
  persist() {
    clearTimeout(this.timer);
    this.timer = null;
    const snapshot = JSON.parse(JSON.stringify(this.settings));
    const write = this.pendingWrite.then(() => this.saveData(snapshot));
    this.pendingWrite = write.catch(
      (err) =>
        new Notice(
          t("素材数据保存失败", "Could not save snippet data") +
            " · " +
            err.message,
        ),
    );
    return write;
  }
  scheduleSave() {
    if (!this.timer)
      this.timer = setTimeout(() => void this.persist().catch(() => {}), 900);
  }
  used(entry, path) {
    if (
      !entry?.key ||
      !enabled(this.settings, "custom") ||
      this.settings.track === false
    )
      return;
    recordUse(this.library, entry.key, path);
    this.scheduleSave();
  }
  moveReferences(before, after) {
    const moved = rules.rename(this.settings, before, after);
    if (relocate(this.library, this.settings, before, after) || moved)
      this.scheduleSave();
  }
  openLocal(owner, selection) {
    if (!selection.trim()) return;
    new EditSnippetModal(this, {
      source: owner,
      capture: selection,
      local: true,
    }).open();
  }
  async changeLocal(owner, entry, value) {
    const path = owner.canvas?.path ?? owner.path;
    if (!this.app.vault.getFileByPath(path))
      throw Error(t("笔记已移动或删除", "Note moved or deleted"));
    const key = noteKey(path),
      notes = this.library.notes;
    const prev = notes[key] || [],
      old = prev.find((e) => e.localId === entry?.localId);
    if (
      entry &&
      (!old ||
        old.body !== entry.body ||
        old.alias !== entry.alias ||
        old.mathPreview !== entry.mathPreview)
    )
      throw Error(
        t("素材有变化，请重新选择", "Snippet changed. Select it again."),
      );
    if (
      value &&
      old?.body !== value.term &&
      prev.some((e) => e !== old && e.body === value.term)
    )
      throw Error(
        owner.canvas
          ? t("本白板已有相同内容", "Already saved on this canvas")
          : t("本篇已有相同内容", "Already saved in this note"),
      );
    const updated = prev.slice();
    if (!value) updated.splice(updated.indexOf(old), 1);
    else {
      const item = localValue(value, old?.localId || crypto.randomUUID());
      if (old) updated[updated.indexOf(old)] = item;
      else updated.push(item);
    }
    notes[key] = updated;
    try {
      await this.persist();
    } catch (e) {
      if (notes[key] === updated) notes[key] = prev;
      throw e;
    }
    if (!value) {
      forget(this.library, entry.key);
      this.scheduleSave();
    }
    this.refreshLocalMenus();
  }
  // Local entries are composed at query time. Keep the shared index and cached folder tree.
  refreshLocalMenus() {
    for (const menu of this.menus)
      if (menu.from !== null) {
        menu.lastQuery = null;
        menu.schedule();
      }
  }
  canPromote(row) {
    return (
      !!row.entry?.localId &&
      !!this.settings.source &&
      !!this.app.vault.getFileByPath(this.settings.source)
    );
  }
  async promote(row) {
    const e = row.entry;
    if (!e.localId) return;
    const note = this.library.notes[noteKey(row.source.path)];
    if (
      !note?.some(
        (x) =>
          x.localId === e.localId && x.body === e.body && x.alias === e.alias,
      )
    )
      throw Error(t("请重新选择素材", "Choose the snippet again"));
    await this.captureSelection({
      term: e.body,
      alias: e.alias,
      path: [],
      mathPreview: e.mathPreview,
    });
    await this.changeLocal(row.source, e, null);
  }

  openPractice(track = "basic", topic, firstEnable = false) {
    this.practice?.close();
    this.practice = new PracticeModal(this.app);
    this.practice.hostPlugin = this;
    this.practice.liveTrigger = this.settings.characterTriggers
      ? this.settings.trigger
      : "";
    this.practice.startTrack = track;
    this.practice.startTopic = topic;
    this.practice.firstEnable = firstEnable;
    this.practice.afterClose = () => {
      this.practice = null;
      if (this.settingsTab?.containerEl?.isConnected)
        this.settingsTab.display();
    };
    this.practice.open();
  }
  tagged(file, tag = this.settings.sourceTag) {
    if (!tag) return false;
    const cache = this.app.metadataCache.getFileCache(file);
    return (
      !!cache &&
      (getAllTags(cache) || []).some(
        (v) => v.toLowerCase() === tag.toLowerCase(),
      )
    );
  }
  sourceReason(file, s = this.settings) {
    return file?.extension === "md"
      ? rules.reason(s, file.path, () => this.tagged(file, s.sourceTag))
      : "";
  }
  isSource(file) {
    if (!enabled(this.settings, "multi"))
      return file?.extension === "md" && file.path === this.settings.source;
    const match = this.sourceReason(file);
    return !!match && match !== "excluded";
  }
  otherSettings() {
    return this.app.plugins?.plugins?.[
      this.manifest.id === "note-snippets-preview"
        ? "note-snippets"
        : "note-snippets-preview"
    ]?.settings;
  }
  async replaceConfig(next, backup = false) {
    if (this.configBusy)
      throw Error(t("配置正在保存", "Settings are being saved"));
    this.configBusy = true;
    try {
      await this.pendingWrite;
      const prev = this.settings;
      if (backup) await config.backup(this, prev, "import");
      this.settings = next;
      this.library = next.library;
      try {
        await this.persist();
      } catch (err) {
        this.settings = prev;
        this.library = prev.library;
        throw err;
      }
      for (const m of this.menus) m.close();
      this.bindCommands();
      if (backup || enabled(prev, "multi") !== enabled(next, "multi"))
        await this.reloadIndex();
    } finally {
      this.configBusy = false;
    }
  }
  async removeLocalBatch(rows) {
    const notes = { ...this.library.notes },
      keys = new Set(),
      groups = new Map();
    for (const row of rows) {
      const path = row.source.path,
        key = noteKey(path);
      const old = notes[key]?.find((x) => x.localId === row.entry.localId);
      if (
        !old ||
        old.body !== row.body ||
        old.alias !== row.entry.alias ||
        old.mathPreview !== row.entry.mathPreview
      )
        throw Error(
          t("素材已变化，请刷新", "Snippets changed. Refresh first."),
        );
      keys.add(row.entry.key);
      if (!groups.has(key)) groups.set(key, new Set());
      groups.get(key).add(old.localId);
    }
    for (const [k, ids] of groups) {
      notes[k] = notes[k].filter((e) => !ids.has(e.localId));
      if (!notes[k].length) delete notes[k];
    }
    const usage = {};
    for (const [k, stats] of Object.entries(this.library.usage))
      usage[k] = Object.fromEntries(
        Object.entries(stats).filter(([id]) => !keys.has(id)),
      );
    await this.replaceConfig({ ...this.settings, library: { notes, usage } });
  }
  publishIndex() {
    if (this.tagBusy) {
      this.indexPending = true;
      return;
    }
    this.indexPending = false;
    const index = { entries: [], headings: [], shortcuts: [] };
    for (const { indexed } of [...this.sources.entries()]
      .sort(
        ([a], [b]) =>
          Number(b.path === this.settings.source) -
            Number(a.path === this.settings.source) ||
          a.path.localeCompare(b.path),
      )
      .map((pair) => pair[1])) {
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
    if (
      data !== undefined &&
      previous?.path === file.path &&
      previous?.text === data &&
      !previous.reading
    )
      return;
    const record = { indexed: previous?.indexed, reading: true };
    this.sources.set(file, record);
    try {
      const text = data ?? (await this.app.vault.cachedRead(file));
      if (this.sources.get(file) !== record) return;
      if (
        previous?.path === file.path &&
        previous?.text === text &&
        !previous.reading
      ) {
        this.sources.set(file, previous);
        return;
      }
      const parsed = indexNote(text, this.settings.sourceTag);
      const indexed = {};
      for (const k of ["entries", "headings", "shortcuts"])
        indexed[k] = parsed[k].map((row) => ({ ...row, source: file }));
      for (const e of indexed.entries) {
        prepare(e);
        e.key = entryKey(e);
      }
      for (const h of indexed.headings) prepare(h);
      this.sources.set(file, { text, indexed, path: file.path });
    } catch (error) {
      if (this.sources.get(file) !== record) return;
      this.sources.delete(file);
      console.error("Note Snippets: read failed", file.path, error);
    }
    if (publish) this.publishIndex();
  }
  async reloadIndex() {
    const generation = (this.reloadId = (this.reloadId || 0) + 1);
    const vault = this.app.vault,
      s = this.settings;
    const files = (
      enabled(s, "multi") &&
      (s.sourceTag || s.include?.length || s.sourceMode === "all")
        ? vault.getMarkdownFiles()
        : [vault.getFileByPath(s.source)].filter(Boolean)
    ).filter((f) => this.isSource(f));
    this.sources.clear();
    let cursor = 0,
      lastYield = Date.now(),
      pause;
    const worker = async () => {
      while (generation === this.reloadId && cursor < files.length) {
        if (!pause && Date.now() - lastYield > 16)
          pause = new Promise((resolve) =>
            setTimeout(() => {
              lastYield = Date.now();
              pause = null;
              resolve();
            }, 0),
          );
        if (pause) {
          await pause;
          continue;
        }
        const file = files[cursor++];
        if (vault.getFileByPath(file.path) === file)
          await this.refreshFile(file, undefined, false);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(6, files.length) }, worker),
    );
    if (generation === this.reloadId) this.publishIndex();
  }
  canDelete(row) {
    return (
      row?.type === "entry" &&
      (!!row.entry?.localId || this.writable(row.source))
    );
  }
  writable(file) {
    return (
      this.sources.has(file) &&
      (file.path === this.settings.source ||
        (this.settings.deleteTagged &&
          this.isSource(file) &&
          this.tagged(file)))
    );
  }
  async changeSource(row, transform) {
    const file = row.source,
      record = this.sources.get(file);
    const changed = () =>
      Error(
        t(
          "来源笔记已变化，请重新选择素材。",
          "The source changed. Select the snippet again.",
        ),
      );
    const valid = row.heading
      ? record?.indexed?.headings.includes(row.heading)
      : record?.indexed?.entries.includes(row.entry);
    if (!this.writable(file) || !valid) throw changed();
    try {
      await this.app.vault.process(file, (text) => {
        if (
          !this.writable(file) ||
          text !== record.text ||
          this.app.vault.getFileByPath(file.path) !== file
        )
          throw changed();
        return transform(text);
      });
    } finally {
      await this.refreshFile(file);
    }
  }
  deleteEntry(row) {
    if (row.entry.localId) return this.changeLocal(row.source, row.entry, null);
    return this.changeSource(row, (text) => removeEntry(text, row.entry)).then(
      () => {
        forget(this.library, row.entry.key);
        this.scheduleSave();
      },
    );
  }
  deleteHeading(row, withContents) {
    return this.changeSource(row, (text) =>
      removeHeading(text, row.heading, withContents),
    );
  }
  async captureSelection(value) {
    const file = this.app.vault.getFileByPath(this.settings.source);
    if (!file)
      throw Error(
        t("请先选择默认素材笔记", "Choose a default snippet note first"),
      );
    await this.app.vault.process(file, (text) =>
      captureToNote(text, value, language()),
    );
    await this.refreshFile(file);
  }
  editSnippet(row, values) {
    if (row.entry?.localId)
      return this.changeLocal(row.source, row.entry, values);
    return this.changeSource(row, (text) =>
      row.heading
        ? values.path
          ? editHeading(
              text,
              row.heading,
              values.path,
              values.alias,
              language(),
            )
          : setHeadingAliases(
              text,
              row.heading,
              values.alias
                .split("、")
                .map((a) => a.trim())
                .filter(Boolean),
              language(),
            )
        : editEntry(
            text,
            row.entry,
            values,
            language(),
            this.settings.sourceTag,
          ),
    );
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
