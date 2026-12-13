const { EditSnippetModal, DeleteHeadingModal } = require("./edit-modal");
const { Notice, MarkdownRenderer, Component, Keymap } = require("obsidian");

const { profiles, keysFor, detect, findRows } = require("./profiles");
const { readBindings } = require("./hotkeys");
const { starts, fold } = require("./triggers");
const { Trail } = require("./trail");
const { t } = require("./language");
const { expand, previewMarkdown } = require("./format");

const activationCommands = [
  ["search-snippets", "搜索素材", "Search snippets", "trigger"],
  [
    "browse-snippet-headings",
    "浏览素材分组",
    "Browse snippet headings",
    "browseTrigger",
  ],
];

function docLabel(el, text) {
  const span = el.ownerDocument.createElement("span");
  span.textContent = text;
  el.append(span);
  return span;
}
class SnippetMenu {
  constructor(view, plugin) {
    this.view = view;
    this.plugin = plugin;
    this.rows = [];
    this.trail = new Trail();
    this.first = null;
    this.compositionActive = false;
    this.committed = null;
    this.from = null;
    this.key = (e) => this.onKey(e);
    this.keyUp = (e) => {
      if (
        this.pick &&
        this.from !== null &&
        ["Control", "Meta", "Alt"].includes(e.key) &&
        this.focused
      )
        this.syncPickFocus();
      if (e.key === "/" && this.first) this.first.sealed = true;
    };
    this.outside = (e) => {
      if (this.popup?.contains(e.target) || this.keepFocus?.(e.target)) return;
      this.first = null;
      this.trail.clear();
      this.close();
    };
    this.reposition = () => {
      if (this.popup) this.schedule();
    };
    // Canvas can adopt an already-created editor into its own document.
    this.bindInputWindow = () => {
      const win = view.contentDOM.ownerDocument.defaultView;
      if (!win || win === this.win) return;
      this.listeners?.abort();
      if (this.win) {
        this.win.cancelAnimationFrame(this.frame);
        this.frame = 0;
        this.close();
      }
      this.win = win;
      this.listeners = new win.AbortController();
      const options = { capture: true, signal: this.listeners.signal };
      win.addEventListener("keydown", this.key, options);
      win.addEventListener("keyup", this.keyUp, options);
      view.contentDOM.addEventListener(
        "compositionstart",
        () => {
          this.compositionActive = true;
          this.first = null;
          this.committed = null;
        },
        options,
      );
      view.contentDOM.addEventListener(
        "compositionend",
        (event) => {
          this.compositionActive = false;
          if (!event.data) this.committed = null;
          queueMicrotask(() => this.afterTyping());
          if (this.from !== null) this.schedule();
        },
        options,
      );
      view.contentDOM.addEventListener(
        "blur",
        () => {
          this.first = null;
          this.committed = null;
          this.compositionActive = false;
          queueMicrotask(() => {
            if (!this.focused) this.close();
          });
        },
        options,
      );
      const host = this.canvasFrame?.ownerDocument.defaultView;
      for (const target of host ? [win, host] : [win]) {
        target.addEventListener("pointerdown", this.outside, options);
        target.addEventListener("resize", this.reposition, options);
        target.addEventListener("scroll", this.reposition, options);
      }
    };
    view.contentDOM.addEventListener("focus", this.bindInputWindow, true);
    this.bindInputWindow();
  }
  get canvasFrame() {
    const frame = this.view.dom.ownerDocument.defaultView?.frameElement;
    return frame?.closest(".canvas-node") ? frame : null;
  }
  ownsKey(e) {
    return (
      e.composedPath().includes(this.view.contentDOM) ||
      (!!this.pickTarget && e.target === this.pickTarget)
    );
  }
  // On Windows a native IME can start preedit before a cancellable keydown.
  // While navigating with letters, focus a non-editable target. Never change
  // contenteditable, the document selection, or the system input method.
  syncPickFocus() {
    const v = this.view,
      doc = v.dom.ownerDocument;
    if (
      !this.pick ||
      !this.rows.length ||
      !this.popup ||
      !/^Win/i.test(this.win.navigator.platform) ||
      !Object.values(this.keys).some(
        (key) => key.toLowerCase() !== "tab" && /[a-z]/i.test(key),
      )
    ) {
      this.releasePickFocus();
      return;
    }
    if (this.compositionActive || v.composing || !this.focused) return;
    if (!this.pickTarget) {
      let target = this.popup;
      // Canvas iframe and card editors must keep focus in the same node.
      if (this.canvasFrame || v.dom.closest(".canvas-node")) {
        target = doc.createElement("span");
        target.className = "ns-pick-focus";
        target.setAttribute("role", "group");
        v.dom.append(target);
      }
      target.tabIndex = -1;
      target.setAttribute(
        "aria-label",
        t("素材选择，按方向键移动", "Snippet selection, use arrow keys"),
      );
      this.pickTarget = target;
      target.onblur = () =>
        queueMicrotask(() => {
          if (this.pickTarget === target && !this.focused) this.close();
        });
    }
    if (doc.activeElement !== this.pickTarget)
      this.pickTarget.focus({ preventScroll: true });
  }
  releasePickFocus(restore = true) {
    const el = this.pickTarget;
    if (!el) return;
    this.pickTarget = null;
    el.onblur = null;
    if (
      restore &&
      el.ownerDocument.activeElement === el &&
      this.view.contentDOM.isConnected
    )
      this.view.focus();
    if (el !== this.popup) el.remove();
  }
  // Some IMEs report Process/229 even for a non-editable target. Map only
  // bound keys in selection mode. Ongoing preedit belongs to the IME.
  selectionKey(e) {
    if (e.keyCode !== 229 && e.key !== "Process" && e.key !== "Unidentified")
      return e.key;
    if (!this.pick || this.from === null || e.ctrlKey || e.altKey || e.metaKey)
      return "";
    if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(-1).toLowerCase();
    if (/^Digit[0-9]$/.test(e.code) && !e.shiftKey) return e.code.slice(-1);
    return "";
  }
  get focused() {
    const el = this.view.contentDOM;
    return (
      el.contains(el.ownerDocument.activeElement) ||
      (!!this.pickTarget && this.pickTarget === el.ownerDocument.activeElement)
    );
  }
  update(u) {
    this.bindInputWindow();
    if (this.first?.sealed && (u.docChanged || u.selectionSet))
      this.first = null;
    if (this.first && u.docChanged)
      this.first.changes = this.first.changes.compose(u.changes);
    if (
      u.transactions?.some(
        (tr) => tr.isUserEvent?.("undo") || tr.isUserEvent?.("redo"),
      )
    )
      this.trail.clear();
    if (this.trail.active && u.docChanged) this.trail.map(u.changes);
    // Some IMEs report only a Process keydown, then commit punctuation via
    // CodeMirror. Inspect the committed range, never the composing text.
    if (u.docChanged || u.selectionSet) this.committed = null;
    if (
      this.from === null &&
      this.dual &&
      this.plugin.settings.characterTriggers !== false &&
      u.docChanged &&
      u.state.selection.ranges.length === 1 &&
      u.state.selection.main.empty &&
      u.transactions.some(
        (tr) =>
          tr.isUserEvent("input.type") ||
          (this.compositionActive &&
            tr.isUserEvent("input") &&
            !tr.isUserEvent("input.paste")),
      )
    ) {
      const head = u.state.selection.main.head;
      u.changes.iterChanges((a, b, from, to) => {
        if (from < head && head <= to)
          this.committed = { head, from, doc: u.state.doc };
      });
      if (this.committed && !this.compositionActive)
        queueMicrotask(() => this.afterTyping());
    }
    if (
      this.from !== null &&
      (u.docChanged || u.selectionSet || u.viewportChanged)
    )
      this.schedule();
  }
  get dual() {
    return this.plugin.settings.dualTriggers === true;
  }
  afterTyping() {
    const item = this.committed,
      v = this.view;
    if (!item || this.compositionActive || v.composing) return;
    this.committed = null;
    if (
      !this.dual ||
      v.state.readOnly ||
      !this.focused ||
      this.from !== null ||
      this.plugin.settings.characterTriggers === false ||
      v.state.doc !== item.doc ||
      this.head !== item.head ||
      !v.state.selection.main.empty
    )
      return;
    const triggers = this.triggers;
    for (const tr of triggers) {
      const start = item.head - tr.length;
      if (start < 0 || !this.allowedAt(start)) continue;
      if (starts(v.state.sliceDoc(start, item.head), tr, true)) {
        this.open(start);
        return;
      }
    }
    // A commit can finish a partially typed trigger and include a query.
    if (item.head - item.from <= 1) return;
    const text = v.state.sliceDoc(item.from, item.head);
    if (text.includes("\n")) return;
    for (const tr of triggers) {
      const end = Math.min(item.head - 1, item.from + tr.length);
      for (
        let at = Math.max(0, item.from - tr.length + 1);
        at + tr.length <= end;
        at++
      ) {
        if (
          this.allowedAt(at) &&
          starts(v.state.sliceDoc(at, at + tr.length), tr, true)
        ) {
          this.open(at);
          return;
        }
      }
    }
  }
  allowedAt(start) {
    const prev = this.view.state.sliceDoc(Math.max(0, start - 1), start);
    return prev !== ":" && (!this.dual || prev !== "：");
  }
  schedule() {
    if (this.frame) return;
    this.frame = this.win.requestAnimationFrame(() => {
      this.frame = 0;
      this.refresh();
    });
  }
  get head() {
    return this.view.state.selection.main.head;
  }
  get captureLabel() {
    return this.owner?.canvas
      ? t("收录到本白板", "Save to this canvas")
      : t("收录到本篇", "Save to this note");
  }
  get routes() {
    const list = profiles(this.plugin.settings);
    const trigger = this.plugin.settings.localTrigger;
    if (trigger && this.plugin.settings.advanced !== false)
      list.push({
        id: "localSave",
        trigger,
        name: this.captureLabel,
        mode: "search",
      });
    return list;
  }
  get triggers() {
    return this.routes
      .map((p) => p.trigger)
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);
  }
  get routeTitle() {
    return (
      this.profile.name ||
      (this.browse ? t("分组", "Groups") : t("搜索素材", "Snippets"))
    );
  }
  profileFor(key) {
    const id =
      key === "trigger" ? "search" : key === "browseTrigger" ? "browse" : key;
    return this.routes.find((p) => p.id === id);
  }
  switchProfile(id, keep = true) {
    const p = this.profileFor(id);
    if (!p) return;
    const old = this.query() || "";
    const raw =
      keep && !this.scope && p.id !== "localSave"
        ? old.slice(this.prefix?.length || 0)
        : "";
    const start = this.from ?? this.head;
    const prefix = p.trigger || "";
    this.scope = null;
    if (start !== this.head || prefix || raw)
      this.replace(start, this.head, prefix + raw);
    this.open(start, p);
  }
  toggleMode() {
    this.resetDelete();
    this.pick = !this.pick;
    this.draw();
    this.position();
  }
  directKey(row, i) {
    if (!this.pick || row.type !== "entry") return "";
    return this.keys.direct[row.slot ?? i] || "";
  }
  buildBar() {
    if (!this.plugin.library || this.plugin.settings.advanced === false) return;
    const bar = this.popup.ownerDocument.createElement("div");
    bar.className = "ns-bar";
    const routes = this.routes;
    const add = (name, run, title) => {
      const b = bar.ownerDocument.createElement("button");
      b.type = "button";
      b.textContent = name;
      b.title = title || name;
      b.tabIndex = -1;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        run();
      });
      bar.append(b);
      return b;
    };
    const sheet = bar.ownerDocument.createElement("div");
    sheet.className = "ns-chooser";
    sheet.hidden = true;
    add(
      this.routeTitle + " ▾",
      () => {
        sheet.hidden = !sheet.hidden;
        this.position();
      },
      t("切换方案", "Switch profile"),
    );
    const info = bar.ownerDocument.createElement("small");
    info.textContent = this.pick
      ? [
          ["prev", t("上", "Up")],
          ["next", t("下", "Down")],
          ["accept", t("确认", "OK")],
          ["edit", t("编辑", "Edit")],
          ["back", t("返回", "Back")],
          ["open", t("进入", "Open")],
        ]
          .filter(([k]) => this.keys[k])
          .map(([k, n]) => this.keys[k].toUpperCase() + " " + n)
          .join("  ")
      : "";
    bar.append(info);
    const mode = add(
      (this.pick ? t("选择", "Select") : t("搜索", "Search")) +
        "  " +
        this.keys.toggle,
      () => this.toggleMode(),
      t("切换搜索与选择", "Toggle search / selection"),
    );
    mode.classList.toggle("is-pick", this.pick);
    for (const p of routes) {
      const b = add(
        (p.name ||
          (p.id === "browse"
            ? t("分组", "Groups")
            : t("搜索素材", "Snippets"))) +
          "  " +
          (p.trigger || ""),
        () =>
          this.switchProfile(
            p.id,
            p.id !== "search" || this.profile.id === "search",
          ),
      );
      sheet.append(b);
    }
    bar.append(sheet);
    this.popup.prepend(bar);
  }
  select(i) {
    if (!this.rows.length) return;
    this.resetDelete();
    const previous = this.items.children[this.selected];
    previous?.classList.remove("is-selected");
    previous?.setAttribute("aria-selected", "false");
    this.selected = (i + this.rows.length) % this.rows.length;
    if (this.selected >= this.rendered)
      this.appendRows(this.rendered, this.selected + 1);
    const item = this.items.children[this.selected];
    item.classList.add("is-selected");
    item.setAttribute("aria-selected", "true");
    item.scrollIntoView({ block: "nearest" });
    this.position();
  }
  shortcut(e, row, input = e.key) {
    if (
      !this.plugin.library ||
      this.plugin.settings.advanced === false ||
      !this.rows.length ||
      this.deleteAction
    )
      return false;
    const raw = this.query(),
      key = input.toLowerCase();
    if (
      input.length === 1 &&
      !this.locked &&
      this.triggers.some((x) => starts(x, raw + input, this.dual))
    )
      return false;
    if (e.shiftKey && input === "Tab") return false;
    if (key === this.keys.toggle.toLowerCase()) {
      if (!e.repeat) this.toggleMode();
      return true;
    }
    if (!this.pick) return false;
    const action = Object.keys(this.keys).find(
      (n) => n !== "direct" && this.keys[n].toLowerCase() === key,
    );
    if (action === "next" || action === "prev") {
      this.select(this.selected + (action === "next" ? 1 : -1));
      return true;
    }
    if (action) {
      if (e.repeat) return true;
      if (
        action === "edit" &&
        (this.plugin.canDelete(row) ||
          (row?.heading && this.plugin.writable(row.source)))
      )
        void this.runAction(row, "edit");
      if (action === "accept" || (action === "open" && row?.type === "heading"))
        void this.accept(input);
      if (action === "back") {
        const text = raw.slice(this.prefix.length).replace(/[^/]+\/?$/, "");
        if (!text) this.switchProfile(this.profile.id, false);
        else {
          this.replace(this.from, this.head, this.prefix + text);
          this.refresh();
        }
      }
      return true;
    }
    const i = this.keys.direct.toLowerCase().indexOf(key);
    if (input.length === 1 && i !== -1) {
      const pos = this.rows.findIndex(
        (r, j) => this.directKey(r, j).toLowerCase() === key,
      );
      if (pos !== -1 && !e.repeat) {
        this.selected = pos;
        void this.accept(input);
      }
      return true;
    }
    if (input.length === 1 && input === e.key && e.keyCode !== 229) {
      this.pick = false;
      this.releasePickFocus();
    }
    return false;
  }

  replace(from, to, text, head = from + text.length) {
    this.view.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: head },
      userEvent: "input",
    });
  }
  query() {
    if (
      this.from === null ||
      this.from > this.head ||
      !this.view.state.selection.main.empty
    )
      return null;
    const text = this.view.state.sliceDoc(this.from, this.head);
    return !text.includes("\n") &&
      (this.locked
        ? starts(text, this.locked.trigger || "", this.dual)
        : this.triggers.some((t) => starts(text, t, this.dual)))
      ? text
      : null;
  }
  open(from, locked = null) {
    this.committed = null;
    this.locked = locked;
    this.profile = null;
    this.owner = this.plugin.editorFile?.(this.view);
    this.first = null;
    this.from = from;
    this.selected = 0;
    this.lastQuery = null;
    this.refresh();
  }
  close(restore = true) {
    this.releasePickFocus(restore);
    this.committed = null;
    this.releasePreviews();
    this.resetDelete();
    this.scope = null;
    this.locked = null;
    this.profile = null;
    this.prefix = "";
    this.from = null;
    this.rows = [];
    this.popup?.remove();
    this.popup = null;
    this.items = null;
  }
  releasePreviews() {
    this.observer?.disconnect();
    this.previews?.unload();
    this.previews = null;
  }
  refresh() {
    if (this.from === null || (this.dual && this.compositionActive)) return;
    const raw = this.query();
    if (raw === null || !this.focused) {
      this.close();
      return;
    }
    if (this.lastQuery !== raw || this.lastIndex !== this.plugin.index) {
      const previous =
        this.lastQuery === raw ? this.rows[this.selected]?.entry?.key : null;
      this.resetDelete();
      this.lastQuery = raw;
      this.lastIndex = this.plugin.index;
      this.selected = 0;
      const p = this.locked || detect(this.routes, raw, this.dual);
      if (!p) {
        this.close();
        return;
      }
      if (this.profile?.id !== p.id) {
        this.pick = p.mode === "pick";
        this.scope = null;
      }
      this.profile = p;
      this.prefix = raw.slice(0, p.trigger?.length || 0);
      this.keys = keysFor(this.plugin.settings, p);
      if (this.scope && !raw.startsWith(this.scope.prefix)) this.scope = null;
      this.browse = p.id === "browse" || !!this.scope;
      this.rows = findRows(
        this.plugin,
        p,
        this.owner,
        raw.slice(this.prefix.length),
        this.scope?.source,
        this.browse,
      );
      if (previous)
        this.selected = Math.max(
          0,
          this.rows.findIndex((r) => r.entry?.key === previous),
        );
      this.draw();
    }
    this.position();
  }
  draw() {
    const doc = this.popupHost.ownerDocument;
    if (!this.popup) {
      this.popup = doc.createElement("div");
      this.popup.className = "note-snippets-menu";
      this.popup.setAttribute("role", "listbox");
      this.popupHost.append(this.popup);
      this.popup.addEventListener("pointerdown", (e) => e.preventDefault());
      this.popup.addEventListener("scroll", () => {
        const pop = this.popup;
        if (pop && pop.scrollTop + pop.clientHeight >= pop.scrollHeight - 12)
          this.appendRows(this.rendered, this.rendered + 35);
      });
      this.popup.addEventListener("click", (e) => {
        e.preventDefault();
        const row = e.target.closest("[data-index]");
        if (row) {
          const index = Number(row.dataset.index);
          const action = e.target.closest("button[data-action]")?.dataset
            .action;
          if (action) {
            if (this.selected !== index) {
              this.resetDelete();
              this.items.children[this.selected]?.classList.remove(
                "is-selected",
              );
              this.items.children[this.selected]?.setAttribute(
                "aria-selected",
                "false",
              );
              this.selected = index;
              row.classList.add("is-selected");
              row.setAttribute("aria-selected", "true");
            }
            void this.runAction(this.rows[index], action);
            return;
          }
          this.resetDelete();
          this.selected = index;
          void this.accept();
        }
      });
    }
    this.releasePreviews();
    this.popup.replaceChildren();
    this.items = doc.createElement("div");
    this.items.className = "ns-items";
    this.items.classList.toggle(
      "ns-grid",
      this.profile.sort === "fixed" &&
        this.pick &&
        this.rows.length > 1 &&
        this.rows.every((r) => r.body?.length < 32 && !r.body.includes("\n")),
    );
    this.popup.append(this.items);
    this.buildBar();
    this.popup.scrollTop = 0;
    this.rendered = 0;
    this.syncPickFocus();
    if (!this.rows.length) {
      this.items.textContent =
        this.profile.id === "localSave"
          ? t(
              "输入内容，可在分隔符后填写别名",
              "Type content and optionally an alias",
            )
          : this.plugin.sources.size || this.profile.source === "local"
            ? t("没有匹配项", "No matches")
            : t(
                "在 Note Snippets 设置中选择笔记或创建示例，即可开始搜索。",
                "Choose a note or create a sample in Note Snippets settings to start searching.",
              );
      return;
    }
    this.previews = new Component();
    this.previews.load();
    const component = this.previews;
    this.observer =
      new this.popup.ownerDocument.defaultView.IntersectionObserver(
        (records) => {
          if (component !== this.previews) return;
          for (const { target, isIntersecting } of records) {
            if (!isIntersecting) continue;
            this.observer.unobserve(target);
            const row = this.rows[Number(target.parentElement.dataset.index)];
            MarkdownRenderer.render(
              this.plugin.app,
              previewMarkdown(row),
              target,
              row.source.path,
              component,
            )
              .then(() => {
                if (target.isConnected) this.schedule();
              })
              .catch(() => {
                target.textContent = row.body;
              });
          }
        },
        { root: this.popup, rootMargin: "80px" },
      );
    this.appendRows(0, Math.max(35, this.selected + 1));
    this.popup
      .querySelector(".is-selected")
      ?.scrollIntoView({ block: "nearest" });
  }
  appendRows(first, end) {
    this.rows.slice(first, end).forEach((row, offset) => {
      const item = this.popup.ownerDocument.createElement("div");
      item.className =
        "suggestion-item" +
        (first + offset === this.selected ? " is-selected" : "");
      item.dataset.index = String(first + offset);
      item.setAttribute("role", "option");
      item.setAttribute(
        "aria-selected",
        String(first + offset === this.selected),
      );
      this.items.append(item);
      if (row.type === "entry") {
        const preview = item.ownerDocument.createElement("div");
        preview.className = "markdown-rendered note-snippet-preview";
        item.setAttribute("aria-label", row.body);
        item.append(preview);
        if (row.entry.localId) {
          const tag = docLabel(
            item,
            row.source.canvas
              ? t("本白板", "Canvas")
              : this.owner?.canvas
                ? t("原笔记", "Note")
                : t("本篇", "Local"),
          );
          tag.title = row.source.path;
          tag.className = "ns-local";
        }
        this.observer.observe(preview);
      } else {
        item.textContent =
          row.type === "heading"
            ? "▸ " + row.label
            : row.type === "alias"
              ? (row.alias
                  ? t("添加别名", "Add alias")
                  : t("清除别名", "Clear aliases")) +
                " · " +
                row.label +
                (row.alias ? " → " + row.alias : "") +
                " · " +
                row.source.path
              : row.local
                ? this.captureLabel + (row.alias ? " · " + row.alias : "")
                : t("存入素材笔记", "Save to default note");
      }
      const actions = this.plugin.canDelete?.(row)
        ? ["delete", "edit"]
        : row.type === "heading" &&
            row.heading &&
            this.plugin.writable?.(row.source)
          ? ["delete", "edit"]
          : [];
      const key = this.directKey(row, first + offset);
      if (key) {
        const k = docLabel(item, key.toUpperCase());
        k.className = "ns-key";
        item.prepend(k);
      }
      if (row.entry?.localId && this.plugin.canPromote?.(row) !== false)
        actions.push("promote");
      for (const action of actions) {
        const button = item.ownerDocument.createElement("button");
        button.type = "button";
        button.tabIndex = -1;
        button.dataset.action = action;
        button.className = "note-snippets-delete";
        button.setAttribute("aria-label", this.actionLabel(action));
        button.textContent = this.actionLabel(action);
        button.title = button.textContent + " · " + row.source.path;
        item.append(button);
      }
    });
    this.rendered = Math.min(this.rows.length, end);
  }
  actionLabel(action) {
    if (action === "promote") return t("转通用", "Promote");
    return action === "delete" ? t("删除", "Delete") : t("编辑", "Edit");
  }
  selectAction(row, button) {
    this.resetDelete();
    if (!button) return;
    const action = button.dataset.action;
    this.deleteAction = { row, button, action };
    button.classList.add("is-armed");
    button.textContent =
      (action === "delete"
        ? t("确认删除", "Confirm deletion")
        : this.actionLabel(action)) + " ↵";
  }
  resetDelete() {
    if (!this.deleteAction) return;
    const { button, action } = this.deleteAction;
    button.classList.remove("is-armed");
    button.setAttribute("aria-label", this.actionLabel(action));
    button.textContent = this.actionLabel(action);
    this.deleteAction = null;
  }
  runAction(row, action) {
    if (action === "promote") {
      if (this.saving) return;
      this.saving = true;
      this.resetDelete();
      const from = this.from,
        doc = this.view.state.doc,
        head = this.head;
      return this.plugin
        .promote(row)
        .then(() => {
          if (
            this.from === from &&
            this.view.state.doc === doc &&
            this.head === head
          ) {
            this.close();
            this.replace(from, head, "");
          }
          new Notice(t("已转为通用素材", "Moved to the default note"));
        })
        .catch((e) => new Notice(e.message))
        .finally(() => {
          this.saving = false;
        });
    }
    if (action === "delete" && !row.heading) return this.requestDelete(row);
    if (!row.entry?.localId && !this.plugin.writable(row.source)) return;
    const { from, head } = this,
      doc = this.view.state.doc;
    this.close();
    const ModalClass =
      action === "delete" ? DeleteHeadingModal : EditSnippetModal;
    new ModalClass(this.plugin, row, () => {
      if (
        this.view.dom.isConnected &&
        this.view.state.doc === doc &&
        this.head === head
      )
        this.replace(from, head, "");
    }).open();
  }
  async requestDelete(row) {
    if (this.deleting || !this.plugin.canDelete?.(row)) return;
    if (
      this.plugin.settings.confirmDelete &&
      (this.deleteAction?.row !== row || this.deleteAction.action !== "delete")
    ) {
      this.selectAction(
        row,
        this.items.children[this.selected].querySelector(
          '[data-action="delete"]',
        ),
      );
      return;
    }
    this.resetDelete();
    this.deleting = true;
    try {
      await this.plugin.deleteEntry(row);
      new Notice(t("已从来源笔记删除素材", "Deleted snippet from source"));
    } catch (error) {
      new Notice(error.message);
    } finally {
      this.deleting = false;
      this.refresh();
    }
  }
  get popupHost() {
    return (this.canvasFrame?.ownerDocument ?? this.view.dom.ownerDocument)
      .body;
  }
  position() {
    if (!this.popup) return;
    const pop = this.popup;
    const rect = this.view.coordsAtPos(this.head);
    if (this.popup !== pop || !pop.isConnected) return;
    if (!rect) {
      this.close();
      return;
    }
    const win = pop.ownerDocument.defaultView;
    let { left, top, bottom } = rect;
    const frame = this.canvasFrame;
    if (frame && frame.offsetWidth && frame.offsetHeight) {
      const bounds = frame.getBoundingClientRect();
      const sx = bounds.width / frame.offsetWidth;
      const sy = bounds.height / frame.offsetHeight;
      left = bounds.left + (left + frame.clientLeft) * sx;
      top = bounds.top + (top + frame.clientTop) * sy;
      bottom = bounds.top + (bottom + frame.clientTop) * sy;
    }
    const below = bottom + 4;
    const roomBelow = Math.max(0, win.innerHeight - below - 4);
    const roomAbove = Math.max(0, top - 8);
    pop.style.setProperty(
      "--snippet-room",
      Math.max(roomBelow, roomAbove) + "px",
    );
    pop.style.left =
      Math.max(4, Math.min(left, win.innerWidth - pop.offsetWidth - 6)) + "px";
    pop.style.top =
      (pop.offsetHeight <= roomBelow
        ? below
        : Math.max(4, top - pop.offsetHeight - 4)) + "px";
  }
  async accept() {
    const row = this.rows[this.selected];
    if (!row) return;
    const from = this.from,
      head = this.head;
    if (row.type === "heading") {
      const prefix = this.prefix + row.path.join("/") + "/";
      this.scope = { prefix, source: row.source };
      this.locked = this.profile;
      this.replace(from, head, prefix);
      this.refresh();
      return;
    }
    if (row.type === "alias") {
      if (this.saving) return;
      this.saving = true;
      const raw = this.query();
      try {
        const aliases = row.heading
          ? row.heading.aliases
          : row.entry.alias.split("、");
        const alias = row.alias
          ? [
              ...new Set(
                [...aliases, ...row.alias.split("、")]
                  .map((s) => s.trim())
                  .filter(Boolean),
              ),
            ].join("、")
          : "";
        await this.plugin.editSnippet(row, {
          alias,
          term: row.entry?.body,
          path: row.entry?.path,
        });
        if (this.from === from && this.head === head && this.query() === raw) {
          this.close();
          this.replace(from, head, "");
        }
        new Notice(t("别名已更新", "Aliases updated"));
      } catch (e) {
        new Notice(e.message);
      } finally {
        this.saving = false;
      }
      return;
    }
    let body = row.body;
    if (row.type === "add") {
      if (this.saving) return;
      this.saving = true;
      const original = this.view.state.sliceDoc(from, head);
      try {
        if (row.local) {
          await this.plugin.changeLocal(this.owner, null, row);
          new Notice(
            this.owner?.canvas
              ? t("已存入本白板", "Saved to this canvas")
              : t("已存入本篇", "Saved to this note"),
          );
        } else {
          await this.plugin.saveEntry(row);
          this.savedNotice();
        }
      } catch (e) {
        new Notice(t("收录失败：", "Could not save: ") + e.message);
        return;
      } finally {
        this.saving = false;
      }
      if (
        this.from !== from ||
        this.head !== head ||
        this.view.state.sliceDoc(from, head) !== original
      )
        return;
      body = row.term;
    }
    const { text, stops } = expand(body);
    this.close();
    this.replace(from, head, text, from + (stops[0]?.pos ?? text.length));
    this.trail.enter(from, text.length, stops);
    if (row.type === "entry") this.plugin.used?.(row.entry, this.owner?.path);
    return row;
  }
  savedNotice() {
    new Notice(t("已存入素材笔记", "Saved to default note"));
  }
  activate(key) {
    this.view.contentDOM.focus();
    this.switchProfile(key, false);
  }
  activationBinding(event) {
    if (
      (!this.canvasFrame && this.from === null) ||
      !this.plugin.manifest ||
      !this.view.state.selection.main.empty
    )
      return;
    // Canvas handles the binding here. A note may receive the same keydown after the global command already opened the menu.
    const modifiers = Keymap.getModifiers(event);
    for (const [id, , , key] of this.plugin.bindings?.() ||
      activationCommands) {
      const command = this.plugin.manifest.id + ":" + id;
      const bindings = readBindings(this.plugin.app, command) ?? [];
      if (
        bindings.some(
          (binding) =>
            Keymap.compileModifiers(binding.modifiers) === modifiers &&
            (binding.code
              ? binding.code === event.code
              : binding.key?.toLowerCase() === event.key.toLowerCase()),
        )
      )
        return key;
    }
  }
  onKey(e) {
    const v = this.view;
    if (
      !this.ownsKey(e) ||
      v.state.readOnly ||
      e.isComposing ||
      v.composing ||
      this.compositionActive
    )
      return;
    if (this.committed) this.afterTyping();
    if (["Control", "Meta", "Alt"].includes(e.key)) {
      this.releasePickFocus();
      return;
    }
    if (["Shift", "AltGraph"].includes(e.key)) return;
    const eat = () => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    if (e.keyCode === 229 || e.key === "Process" || e.key === "Unidentified") {
      const key = this.selectionKey(e);
      if (!key || !this.focused) return;
      this.refresh();
      if (
        this.from !== null &&
        this.pick &&
        this.shortcut(e, this.rows[this.selected], key)
      )
        eat();
      return;
    }
    const activation = this.activationBinding(e);
    if (activation) {
      eat();
      if (!e.repeat && this.profile?.id !== this.profileFor(activation)?.id)
        this.activate(activation);
      return;
    }
    const modified = e.ctrlKey || e.altKey || e.metaKey;
    if (this.from !== null) {
      this.refresh();
      if (this.from !== null && !modified) {
        const row = this.rows[this.selected];
        if (this.shortcut(e, row)) {
          eat();
          return;
        }
        if (e.key === "Enter" && (e.repeat || this.deleting)) {
          eat();
          return;
        }
        if (["ArrowRight", "ArrowLeft"].includes(e.key) && !e.shiftKey) {
          eat();
          const buttons = Array.from(
            this.items.children[this.selected]?.querySelectorAll(
              "button[data-action]",
            ) || [],
          );
          const at = buttons.indexOf(this.deleteAction?.button);
          const next =
            e.key === "ArrowRight"
              ? Math.min(at + 1, buttons.length - 1)
              : at - 1;
          this.selectAction(row, buttons[next]);
          return;
        }
        if (this.deleteAction) {
          if (
            e.key === "Enter" ||
            e.key === "Backspace" ||
            e.key === "Delete"
          ) {
            eat();
            if (e.key === "Enter" && !e.repeat)
              void this.runAction(row, this.deleteAction.action);
            return;
          }
          this.resetDelete();
          if (["Escape", "ArrowLeft", " "].includes(e.key)) {
            eat();
            return;
          }
        }
        if (!e.shiftKey && (e.key === "ArrowLeft" || e.key === "Delete")) {
          eat();
          return;
        }
        if (e.key === "Escape") {
          eat();
          const from = this.from;
          this.close();
          if (this.trail.active) this.replace(from, this.head, "");
          return;
        }
        if (e.key === "PageDown" || e.key === "PageUp") {
          eat();
          this.popup.scrollBy(
            0,
            (e.key === "PageDown" ? 1 : -1) * this.popup.clientHeight * 0.85,
          );
          return;
        }
        if (["ArrowDown", "ArrowUp"].includes(e.key)) {
          eat();
          this.select(this.selected + (e.key === "ArrowDown" ? 1 : -1));
          return;
        }
        const mode = this.plugin.settings.confirmKey;
        const confirm =
          (e.key === "Enter" && mode !== "space") ||
          (e.key === " " && !e.shiftKey && mode !== "enter");
        if (confirm && this.rows.length) {
          eat();
          void this.accept(e.key);
          return;
        }
        if (e.key.length === 1) {
          eat();
          this.replace(this.head, this.head, e.key);
          this.refresh();
          return;
        }
        if (e.key === "Backspace" && this.head > this.from) {
          eat();
          this.replace(this.head - 1, this.head, "");
          this.refresh();
          return;
        }
      }
      if (modified || !["Process", "Dead", "Unidentified"].includes(e.key))
        this.close();
    }
    if (e.key === "Tab" && !modified && this.trail.active) {
      const anchor = this.trail.move(e.shiftKey);
      if (anchor !== null) {
        eat();
        v.dispatch({ selection: { anchor }, scrollIntoView: true });
        return;
      }
    }
    if (
      ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape"].includes(
        e.key,
      )
    )
      this.trail.clear();
    if (this.plugin.settings.characterTriggers === false) return;
    const s = v.state,
      triggers = this.triggers,
      head = this.head;
    const pending = this.first;
    this.first = null;
    if (modified || (!s.selection.main.empty && !pending) || e.key.length !== 1)
      return;
    // A lone slash belongs to the existing editor. If it generated a fraction,
    // undo just that first key's changes when the user immediately types slash again.
    if (
      fold(e.key, this.dual) === "/" &&
      pending &&
      pending.changes.length === pending.doc.length &&
      pending.changes.newLength === s.doc.length
    ) {
      eat();

      const undo = pending.changes.invert(pending.doc);
      v.dispatch({
        changes: undo.compose(pending.docChanges(e.key)),
        selection: { anchor: pending.at + 2 },
        userEvent: "input",
      });
      if (triggers.some((tr) => fold(tr, this.dual) === "//"))
        this.open(pending.at);
      return;
    }
    if (!s.selection.main.empty) return;
    for (const tr of triggers) {
      const start = head - tr.length + 1;
      if (
        start >= 0 &&
        fold(e.key, this.dual) === fold(tr.at(-1), this.dual) &&
        starts(s.sliceDoc(start, head) + e.key, tr, this.dual) &&
        this.allowedAt(start)
      ) {
        eat();

        this.replace(head, head, e.key);
        this.open(start);
        return;
      }
    }
    if (
      triggers.some((t) => starts(t, "//", this.dual)) &&
      e.key === "/" &&
      this.allowedAt(head)
    ) {
      this.first = {
        at: head,
        doc: s.doc,
        changes: s.changes([]),
        docChanges: (second) => s.changes({ from: head, insert: "/" + second }),
      };
    }
  }
  destroy() {
    this.win.cancelAnimationFrame(this.frame);
    this.close(false);
    this.view.contentDOM.removeEventListener(
      "focus",
      this.bindInputWindow,
      true,
    );
    this.listeners.abort();
    this.plugin.menus.delete(this);
  }
}

module.exports = { SnippetMenu, activationCommands };
