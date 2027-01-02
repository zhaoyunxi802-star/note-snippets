const { Modal, Notice, FuzzySuggestModal } = require("obsidian");
const { t } = require("./language");
const { button, section } = require("./settings-view");
const { EditSnippetModal } = require("./edit-modal");
const { localEntries } = require("./profiles");
const { planTag, batchTags, matches } = require("./sources");
const config = require("./config");
const help = (el, text) => el.createDiv({ cls: "ns-help", text });
const bar = (el) => el.createDiv({ cls: "ns-tools" });
function check(el, title, value = false) {
  const label = el.createEl("label", { cls: "ns-check" });
  const input = label.createEl("input", { attr: { type: "checkbox" } });
  input.checked = value;
  label.createSpan({ text: title });
  return input;
}
function select(el, options, value, label) {
  const sel = el.createEl("select", {
    cls: "dropdown",
    attr: { "aria-label": label },
  });
  for (const [id, text] of options)
    sel.createEl("option", { text, attr: { value: id } });
  sel.value = value;
  return sel;
}
function search(el, title) {
  const input = el.createEl("input", {
    attr: {
      type: "search",
      "aria-label": title,
      placeholder: title,
      autocapitalize: "off",
      autocorrect: "off",
      spellcheck: "false",
    },
  });
  return input;
}
function pages(el, items, render) {
  el.empty();
  if (!items.length) {
    help(el, t("暂无匹配项", "Nothing to show"));
    return;
  }
  let i = 0;
  function more() {
    const end = Math.min(i + 60, items.length);
    for (; i < end; i++) render(items[i]);
    if (i < items.length) {
      const b = button(
        el,
        t("加载更多", "Show more") + " · " + (items.length - i),
        () => {
          b.remove();
          more();
        },
        "chevrons-down",
        "ns-link",
      );
    }
  }
  more();
}
// Display a bounded window over a snapshot. Filtering never changes the operation.
function previewList(el, lines, review = false) {
  const size = 60,
    many = lines.length > size;
  let offset = 0,
    visible = lines,
    input,
    count,
    prev,
    next;
  if (many) {
    const controls = bar(el);
    controls.addClass("ns-review-nav");
    input = search(
      controls,
      review
        ? t("筛选预览，不改变应用范围", "Filter preview only")
        : t("筛选路径", "Filter paths"),
    );
    const nav = controls.createDiv({ cls: "ns-review-pages" });
    const page = (n) => {
      offset += n * size;
      paint();
    };
    prev = button(
      nav,
      t("上一页", "Previous"),
      () => page(-1),
      null,
      "ns-link",
    );
    count = nav.createSpan({ attr: { "aria-live": "polite" } });
    next = button(nav, t("下一页", "Next"), () => page(1), null, "ns-link");
    input.oninput = () => {
      const q = input.value.trim().toLowerCase();
      visible = q ? lines.filter((v) => v.toLowerCase().includes(q)) : lines;
      offset = 0;
      paint();
    };
  }
  const list = el.createDiv({ cls: "ns-list ns-review-list" });
  function paint() {
    const end = Math.min(visible.length, offset + size);
    list.empty();
    if (many) {
      prev.disabled = offset === 0;
      next.disabled = end === visible.length;
      count.setText(
        (visible.length ? offset + 1 : 0) + "–" + end + " / " + visible.length,
      );
    }
    if (!visible.length) help(list, t("暂无匹配项", "Nothing to show"));
    const fragment = el.ownerDocument.createDocumentFragment();
    for (let i = offset; i < end; i++) {
      const div = el.ownerDocument.createElement("div");
      div.className = "ns-review-line";
      div.textContent = visible[i];
      fragment.append(div);
    }
    list.append(fragment);
    list.scrollTop = 0;
  }
  paint();
}
class Review extends Modal {
  constructor(p, title, desc, lines, label, apply, danger) {
    super(p.app);
    Object.assign(this, { caption: title, desc, lines, label, apply, danger });
  }
  onOpen() {
    this.modalEl.addClass("ns-review-dialog");
    this.setTitle(this.caption);
    const el = this.contentEl;
    el.addClass("ns-settings");
    help(el, this.desc);
    previewList(el, this.lines, true);
    const msg = help(el, ""),
      row = bar(el);
    row.addClass("ns-review-actions");
    if (this.lines.length > 60)
      row.createEl("small", {
        text:
          t("操作范围共 ", "Applies to all ") +
          this.lines.length +
          t(" 项", " items"),
      });
    const cancel = button(row, t("取消", "Cancel"), () => this.close());
    const confirm = button(
      row,
      this.label,
      async () => {
        if (confirm.disabled) return;
        confirm.disabled = cancel.disabled = true;
        msg.setText(t("处理中…", "Working…"));
        try {
          await this.apply();
          this.close();
        } catch (e) {
          msg.setText(e.message);
          cancel.disabled = false;
        }
      },
      null,
      this.danger ? "mod-warning" : "mod-cta",
    );
  }
}
function review(...args) {
  new Review(...args).open();
}
function draw(tab, el) {
  const s = tab.plugin.settings;
  tab.drawSources(el);
  const entries = tab.plugin.index.entries.filter(
    (e) => e.source.path === s.source,
  );
  if (entries.length) {
    const details = el.createEl("details", { cls: "ns-details" });
    details.createEl("summary", {
      text:
        t("查看默认笔记分组", "Default note groups") + " · " + entries.length,
    });
    const groups = new Map();
    for (const item of entries) {
      const key = item.path.join(" / ") || t("标题前", "Before headings");
      groups.set(key, (groups.get(key) || 0) + 1);
    }
    for (const [key, n] of groups) help(details, key + " · " + n);
  }
  tab.examples(el);
}
class PathPicker extends FuzzySuggestModal {
  constructor(app, folder, cb) {
    super(app);
    this.folder = folder;
    this.choose = cb;
    this.setPlaceholder(
      folder
        ? t("选择文件夹", "Select a folder")
        : t("选择笔记", "Select a note"),
    );
  }
  getItems() {
    return this.folder
      ? this.app.vault
          .getAllLoadedFiles()
          .filter((f) => f.children && f.path !== "/")
      : this.app.vault.getMarkdownFiles();
  }
  getItemText(f) {
    return f.path;
  }
  onChooseItem(f) {
    this.choose(f.path);
  }
}
function drawRules(tab, el) {
  const p = tab.plugin,
    s = p.settings;
  const draft = {
    sourceMode: s.sourceMode,
    include: [...s.include],
    exclude: [...s.exclude],
  };
  section(el, t("哪些笔记参与搜索？", "Which notes are searched?"));
  const mode = select(
    el,
    [
      ["mixed", t("标签 + 白名单", "Tag + allowlist")],
      ["only", t("仅白名单", "Allowlist only")],
      ["all", t("全库，排除黑名单", "Vault except blocklist")],
    ],
    s.sourceMode,
    t("来源范围", "Source scope"),
  );
  help(
    el,
    t(
      "默认笔记始终保留。其他笔记先看黑名单，再按所选范围加入。文件夹规则也会匹配以后新建的笔记。",
      "The default note stays available. The blocklist wins for all other notes. Folder rules include future notes.",
    ),
  );
  const cols = el.createDiv({ cls: "ns-two" });
  const bodies = {};
  for (const key of ["include", "exclude"]) {
    const col = cols.createDiv({ cls: "ns-box" });
    col.createEl("strong", {
      text:
        key === "include" ? t("白名单", "Allowlist") : t("黑名单", "Blocklist"),
    });
    const tools = bar(col);
    for (const folder of [false, true]) {
      button(
        tools,
        folder ? t("文件夹", "Folder") : t("笔记", "Note"),
        () =>
          new PathPicker(p.app, folder, (path) => {
            if (!draft[key].some((r) => r.path === path))
              draft[key].push({
                path,
                kind: folder ? "folder" : "note",
                deep: folder,
              });
            render();
          }).open(),
        folder ? "folder-plus" : "file-plus",
        "ns-link",
      );
    }
    bodies[key] = col.createDiv({ cls: "ns-list" });
  }
  const row = bar(el),
    total = row.createSpan();
  const preview = button(
    row,
    t("预览并应用", "Preview & apply"),
    () => {
      const planned = compute();
      review(
        p,
        t("确认来源范围", "Review sources"),
        t("预计纳入 ", "Includes ") +
          planned.length +
          t(
            " 篇笔记。只更新搜索索引，不修改笔记。",
            " notes. Only the index changes.",
          ),
        planned,
        t("应用规则", "Apply rules"),
        async () => {
          await p.replaceConfig({ ...p.settings, ...draft });
          await p.reloadIndex();
          tab.display();
        },
      );
    },
    "list-checks",
    "mod-cta",
  );
  function compute() {
    const files = p.app.vault.getMarkdownFiles(),
      next = { ...p.settings, ...draft },
      labels = {
        default: t("默认", "Default"),
        listed: t("白名单", "Allowed"),
        tag: t("标签", "Tag"),
        all: t("全库", "Vault"),
      };
    return files.flatMap((file) => {
      const why = p.sourceReason(file, next);
      return labels[why] ? [labels[why] + " · " + file.path] : [];
    });
  }
  function count() {
    total.setText(
      t("预计搜索 ", "Search ") + compute().length + t(" 篇笔记", " notes"),
    );
    preview.disabled =
      JSON.stringify(draft) ===
      JSON.stringify({
        sourceMode: s.sourceMode,
        include: s.include,
        exclude: s.exclude,
      });
  }
  function render() {
    for (const [key, list] of Object.entries(bodies)) {
      pages(list, draft[key], (r) => {
        const line = bar(list);
        line.createSpan({ text: r.path });
        if (r.kind === "folder") {
          const c = check(line, t("含子目录", "Recursive"), r.deep);
          c.onchange = () => {
            draft[key][draft[key].indexOf(r)] = { ...r, deep: c.checked };
            render();
          };
        }
        const b = button(
          line,
          "",
          () => {
            draft[key] = draft[key].filter((x) => x !== r);
            render();
          },
          "x",
          "ns-icon-btn",
        );
        b.setAttribute("aria-label", t("移除规则 ", "Remove ") + r.path);
      });
    }
    count();
  }
  mode.onchange = () => {
    draft.sourceMode = mode.value;
    count();
  };
  render();
  section(
    el,
    t("标签来源", "Tag sources"),
    t("以下设置即时生效", "Changes below apply immediately"),
  );
  tab.tagSettings(el);
  el.querySelector("[data-option=sourceTag] input")?.addEventListener(
    "change",
    () => setTimeout(count, 0),
  );
}
function drawTags(tab, el) {
  const p = tab.plugin,
    tag = p.settings.sourceTag;
  section(
    el,
    t("批量处理来源标签", "Batch source tags"),
    tag || t("未启用", "Off"),
  );
  if (!tag) {
    help(
      el,
      t("请先在来源规则里填写标签。", "Set a source tag in Sources first."),
    );
    return;
  }
  help(
    el,
    t(
      "仅修改笔记属性中的 tags。已含标签的笔记会跳过，正文标签保持原样。上一次批量修改可在本次插件运行期间撤销。",
      "Only the tags property changes. Existing tags are skipped. Inline tags remain. Undo the latest batch before reloading the plugin.",
    ),
  );
  if (p.settings.sourceMode !== "mixed")
    help(
      el,
      t(
        "当前来源模式不按标签筛选。更改标签不一定影响候选。",
        "This source mode does not filter by tag.",
      ),
    );
  const tools = bar(el),
    input = search(tools, t("搜索笔记或路径", "Filter by path"));
  let folder = "";
  const choose = button(
    tools,
    t("选择文件夹", "Folder"),
    () =>
      new PathPicker(p.app, true, (path) => {
        folder = path;
        choose.title = path;
        render();
      }).open(),
    "folder-open",
  );
  const deep = check(tools, t("含子目录", "Recursive"), true);
  button(
    tools,
    t("全库", "Reset folder"),
    () => {
      folder = "";
      render();
    },
    null,
    "ns-link",
  );
  const stats = bar(el),
    all = check(stats, t("全选筛选结果", "Select filtered")),
    count = stats.createSpan();
  const list = el.createDiv({ cls: "ns-list" }),
    actions = bar(el),
    log = help(el, "");
  const selected = new Set(),
    files = p.app.vault
      .getMarkdownFiles()
      .sort((a, b) => a.path.localeCompare(b.path));
  let visible = [];
  const add = button(
    actions,
    t("添加 ", "Add ") + tag,
    () => plan(false),
    "plus",
    "mod-cta",
  );
  const remove = button(
    actions,
    t("移除 ", "Remove ") + tag,
    () => plan(true),
    "minus",
  );
  const undo = button(
    actions,
    t("撤销上次", "Undo last"),
    () => {
      const rows = p.undoTags;
      review(
        p,
        t("撤销标签修改", "Undo tag changes"),
        t("跳过标签已变化的笔记。", "Notes with changed tags are skipped."),
        rows.map((r) => r.path),
        t("撤销", "Undo"),
        () => run(rows, true),
      );
    },
    "undo-2",
    "ns-link",
  );
  function state() {
    all.checked = visible.length > 0 && visible.every((f) => selected.has(f));
    all.indeterminate = !all.checked && selected.size > 0;
    count.setText(
      (folder ? folder + " · " : "") +
        t("已选 ", "Selected ") +
        selected.size +
        " / " +
        visible.length,
    );
    add.disabled = remove.disabled = !selected.size || p.tagBusy;
    undo.disabled = !p.undoTags?.length || p.tagBusy;
  }
  function render(clear = true) {
    if (clear) selected.clear();
    visible = files.filter(
      (f) =>
        (!folder ||
          matches(f.path, {
            path: folder,
            kind: "folder",
            deep: deep.checked,
          })) &&
        f.path.toLowerCase().includes(input.value.trim().toLowerCase()),
    );
    pages(list, visible, (file) => {
      const line = bar(list),
        c = check(line, file.path, selected.has(file));
      c.onchange = () => {
        if (c.checked) selected.add(file);
        else selected.delete(file);
        state();
      };
      if (p.tagged(file)) line.createEl("small", { text: tag });
    });
    state();
  }
  async function run(rows, back) {
    const { ok, failed } = await batchTags(p, rows, back);
    render();
    log.setText(
      t("完成 ", "Updated ") +
        ok.length +
        t("，跳过或失败 ", " · skipped or failed ") +
        failed.length,
    );
    for (const r of failed) help(log, r.path + " · " + r.error);
  }
  async function plan(rem) {
    const chosen = [...selected],
      cache = p.app.metadataCache;
    // New files can appear in the vault before their first metadata event.
    if (chosen.some((f) => !cache.getFileCache(f))) {
      log.setText(t("正在等待笔记索引…", "Waiting for note metadata…"));
      add.disabled = remove.disabled = true;
      await new Promise((resolve) => setTimeout(resolve, 400));
      if (!el.isConnected) return;
      state();
      if (
        chosen.length !== selected.size ||
        chosen.some((f) => !selected.has(f)) ||
        p.tagBusy
      ) {
        log.setText(t("选择已变化，请重试。", "Selection changed. Try again."));
        return;
      }
      render(false);
    }
    const rows = [],
      skips = new Map();
    let inline = 0;
    for (const file of chosen) {
      const item = cache.getFileCache(file);
      const body = item?.tags?.some(
        (v) => v.tag.toLowerCase() === tag.toLowerCase(),
      );
      const change = item
        ? planTag(item.frontmatter?.tags, tag, rem, body)
        : { skip: "unindexed" };
      if (rem && body) inline++;
      if (change.skip) {
        if (!skips.has(change.skip)) skips.set(change.skip, []);
        skips.get(change.skip).push(file.path);
      } else rows.push({ ...change, path: file.path, file });
    }
    const summary =
      t("修改 ", "Change ") +
      rows.length +
      t(" 篇，跳过 ", " · skip ") +
      (chosen.length - rows.length) +
      (inline ? t("，保留正文标签 ", " · inline kept ") + inline : "");
    const labels = {
      unindexed: t("索引尚未就绪，稍后重试", "Index not ready. Retry shortly"),
      format: t(
        "tags 格式异常，请改为文本或纯文本列表",
        "Invalid tags. Use text or a list of strings",
      ),
      exists: t("属性或正文已有标签", "Already tagged in properties or body"),
      inline: t("仅正文有标签，保留原文", "Inline only, left intact"),
      missing: t("属性中没有该标签", "Tag not found in properties"),
    };
    const explain = () => {
      for (const [reason, paths] of skips) {
        const details = log.createEl("details", { cls: "ns-tag-reason" });
        details.createEl("summary", {
          text: labels[reason] + " · " + paths.length,
        });
        details.open = reason === "unindexed" || reason === "format";
        previewList(details, paths, true);
      }
    };
    log.setText(summary);
    explain();
    if (!rows.length) return;
    review(
      p,
      (rem ? t("移除 ", "Remove ") : t("添加 ", "Add ")) + tag,
      summary,
      rows.map((r) => r.path),
      t("确认修改", "Apply"),
      async () => {
        await run(rows, false);
        explain();
      },
      rem,
    );
  }
  all.onchange = () => {
    selected.clear();
    if (all.checked) for (const f of visible) selected.add(f);
    render(false);
  };
  input.oninput = deep.onchange = () => render();
  render();
}
function drawLocal(tab, el) {
  const p = tab.plugin,
    items = Object.keys(p.library.notes)
      .filter((k) => k.startsWith("N:"))
      .flatMap((k) => localEntries(p.library, k.slice(2)))
      .map((entry) => ({
        entry,
        source: entry.source,
        body: entry.body,
        type: "entry",
      }));
  section(el, t("临时素材", "Local snippets"), String(items.length));
  if (!items.length) {
    help(
      el,
      t(
        "在笔记或白板选中文字，右键收录到本篇或本白板。内容会保留到你主动清理。",
        "Right-click a selection to save to this note or canvas.",
      ),
    );
    return;
  }
  const tools = bar(el),
    paths = [...new Set(items.map((r) => r.source.path))].sort();
  const filter = select(
    tools,
    [
      ["", t("所有笔记与白板", "All notes and canvases")],
      ...paths.map((p) => [p, p]),
    ],
    paths.includes(tab.localPath) ? tab.localPath : "",
    t("所在笔记", "Owner"),
  );
  const input = search(tools, t("搜索原文、别名或路径", "Text, alias or path"));
  const top = bar(el),
    all = check(top, t("全选", "Select all")),
    count = top.createSpan();
  const list = el.createDiv({ cls: "ns-list" }),
    actions = bar(el),
    selected = new Set();
  let visible = [];
  const move = button(
    actions,
    t("转通用", "Promote"),
    () => confirm([...selected], true),
    "arrow-up-right",
  );
  const trash = button(
    actions,
    t("删除所选", "Delete selected"),
    () => confirm([...selected]),
    "trash",
  );
  const clear = button(
    actions,
    t("清空当前范围", "Clear filtered"),
    () => confirm(visible),
    "eraser",
    "ns-link",
  );
  function state() {
    all.checked = visible.length > 0 && selected.size === visible.length;
    all.indeterminate = !!selected.size && !all.checked;
    count.setText(selected.size + " / " + visible.length);
    move.disabled = trash.disabled = !selected.size;
    clear.disabled = !visible.length;
  }
  function confirm(rows, promote = false) {
    const label = promote
      ? t("转通用", "Promote")
      : t("删除临时素材", "Delete local snippets");
    review(
      p,
      label,
      (promote
        ? t(
            "写入默认笔记后移除本地副本。",
            "Saved to the default note before removing the original.",
          )
        : t(
            "不会删除笔记或白板。此操作不能撤销。",
            "Notes and canvases remain. Cannot be undone.",
          )) +
        " · " +
        rows.length,
      rows.map((r) => r.source.path + " · " + r.body.slice(0, 100)),
      label,
      async () => {
        if (promote) {
          let done = 0;
          try {
            for (const row of rows) {
              await p.promote(row);
              done++;
            }
          } catch (e) {
            throw Error(done + " / " + rows.length + " · " + e.message);
          } finally {
            tab.display();
          }
        } else {
          await p.removeLocalBatch(rows);
          tab.display();
        }
      },
      !promote,
    );
  }
  function render(reset = true) {
    if (reset) selected.clear();
    tab.localPath = filter.value;
    visible = items.filter(
      (r) =>
        (!filter.value || r.source.path === filter.value) &&
        [r.source.path, r.body, r.entry.alias]
          .join(" ")
          .toLowerCase()
          .includes(input.value.toLowerCase().trim()),
    );
    pages(list, visible, (r) => {
      const line = bar(list),
        c = check(line, r.body.slice(0, 120), selected.has(r));
      c.onchange = () => {
        if (c.checked) selected.add(r);
        else selected.delete(r);
        state();
      };
      c.parentElement.createEl("small", {
        text: [r.entry.alias, r.source.path].filter(Boolean).join(" · "),
      });
      button(
        line,
        t("编辑", "Edit"),
        () => new EditSnippetModal(p, r, () => tab.display()).open(),
        "pencil",
        "ns-link",
      );
    });
    state();
  }
  all.onchange = () => {
    selected.clear();
    if (all.checked) for (const r of visible) selected.add(r);
    render(false);
  };
  filter.onchange = input.oninput = () => render();
  render();
}
function welcome(tab, el) {
  const p = tab.plugin,
    s = p.settings.progress;
  if (s.basicDone || s.dismissed) return;
  const row = el.createDiv({ cls: "ns-advanced-intro" });
  const left = row.createDiv();
  left.createEl("strong", {
    text: t("从一篇素材笔记开始", "Start with one snippet note"),
  });
  help(
    left,
    t(
      "跳过会保留当前设置，练习内容不会写入笔记。",
      "Skip to keep your settings. Exercises never write notes.",
    ),
  );
  button(
    row,
    s.steps.basic ? t("继续练习", "Resume") : t("开始练习", "Start"),
    () => p.openPractice(),
    "play",
    "mod-cta",
  );
  button(
    row,
    t("跳过", "Skip"),
    () => {
      s.dismissed = true;
      p.scheduleSave();
      tab.display();
    },
    null,
    "ns-link",
  );
}
function configPanel(tab, el) {
  const p = tab.plugin;
  const d = el.createEl("details", { cls: "ns-details" });
  d.createEl("summary", { text: t("备份、导入与迁移", "Backup and transfer") });
  help(
    d,
    t(
      "升级和导入前自动备份到插件目录 backups。完整备份包含私人素材、使用记录和练习进度，不含笔记正文。",
      "Backups before updates and imports are kept in backups. Full backups include local snippets, usage and progress, not source files.",
    ),
  );
  const actions = bar(d);
  for (const full of [false, true])
    button(
      actions,
      full
        ? t("导出完整备份", "Export full backup")
        : t("仅导出设置", "Export preferences"),
      () => {
        const doc = d.doc ?? d.ownerDocument;
        const win = d.win ?? doc.defaultView;
        const a = doc.createElement("a");
        const url = win.URL.createObjectURL(
          new win.Blob([config.encode(p.settings, full)], {
            type: "application/json",
          }),
        );
        a.href = url;
        a.download =
          "note-snippets-" +
          (full ? "full" : "settings") +
          "-" +
          Date.now() +
          ".json";
        d.append(a);
        a.click();
        a.remove();
        win.setTimeout(() => win.URL.revokeObjectURL(url), 30000);
      },
      "download",
    );
  const full = check(
    d,
    t(
      "导入时一并替换临时素材、使用记录与进度",
      "Also replace local snippets, history and progress on import",
    ),
  );
  function preview(text) {
    const desired = full.checked;
    const read = () =>
      config.decode(text, p.settings, p.manifest.version, desired);
    const s = read();
    const count = Object.values(s.library.notes).reduce(
      (n, v) => n + v.length,
      0,
    );
    const lines = [
      s.source || "—",
      [s.trigger, s.browseTrigger]
        .map((v) =>
          s.characterTriggers && v ? v : t("仅命令", "Command only"),
        )
        .join(" · "),
      t("方案 ", "Profiles ") + s.profiles.length,
      t("白名单 / 黑名单 ", "Allowed / blocked ") +
        s.include.length +
        " / " +
        s.exclude.length,
      t("临时素材 ", "Local snippets ") + count,
    ];
    if (s.source && !p.app.vault.getFileByPath(s.source))
      lines.push(
        t("当前库未找到此默认笔记", "Source note missing in this vault"),
      );
    if (s.sourceMode === "all")
      lines.push(
        t("将索引全库中未排除的笔记", "Indexes all non-blocked notes"),
      );
    review(
      p,
      t("导入预览", "Review import"),
      desired
        ? t(
            "将替换设置和全部个人数据。",
            "Replaces preferences and personal data.",
          )
        : t(
            "仅替换设置与方案，保留本库的素材、记录与进度。",
            "Replace settings and profiles. Keep this vault’s local data.",
          ),
      lines,
      t("备份并导入", "Back up & import"),
      async () => {
        const next = read();
        config.validTriggers(next, p.otherSettings());
        await p.replaceConfig(next, true);
        tab.display();
        new Notice(t("导入完成", "Imported"));
      },
      desired,
    );
  }
  const file = d.createEl("input", { attr: { type: "file", accept: ".json" } });
  file.hidden = true;
  file.onchange = async () => {
    try {
      if (file.files[0]) preview(await file.files[0].text());
    } catch (e) {
      new Notice(e.message);
    } finally {
      file.value = "";
    }
  };
  const bottom = bar(d);
  button(bottom, t("导入 JSON", "Import JSON"), () => file.click(), "upload");
  const list = d.createDiv();
  button(
    bottom,
    t("查看自动备份", "View backups"),
    async () => {
      const dir = p.manifest.dir + "/backups",
        a = p.app.vault.adapter;
      try {
        const names = (await a.exists(dir))
          ? (await a.list(dir)).files
              .filter((f) => f.endsWith(".json"))
              .sort()
              .reverse()
          : [];
        pages(list, names, (f) =>
          button(
            list,
            f.split("/").at(-1),
            async () => {
              try {
                preview(await a.read(f));
              } catch (e) {
                new Notice(e.message);
              }
            },
            "history",
            "ns-link",
          ),
        );
      } catch (e) {
        new Notice(e.message);
      }
    },
    "history",
    "ns-link",
  );
}
module.exports = {
  drawRules,
  drawTags,
  drawLocal,
  review,
  select,
  search,
  check,
  pages,
  draw,
  welcome,
  configPanel,
  previewList,
};
