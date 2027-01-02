const {
  context,
  imeKey,
  composing,
  editorComposing,
  resultActions,
  cycle,
} = require("./keyboard");
const {
  toggleDetail,
  closeDetail,
  detailKey,
  previewTitle,
} = require("./detail");

const { markMatch } = require("./preview");
const { enabled } = require("./features");
const { noteKey } = require("./profiles");
const directory = require("./directory");
const { sourceBar, showSources } = require("./source-picker");
const { EditSnippetModal, DeleteHeadingModal } = require("./edit-modal");
const {
  Notice,
  MarkdownRenderer,
  Component,
  Keymap,
  Platform,
  setIcon,
} = require("obsidian");

const { profiles, keysFor, detect, findRows } = require("./profiles");
const { readBindings } = require("./hotkeys");
const { starts, fold } = require("./triggers");
const { Trail } = require("./trail");
const { showMobileFields } = require("./mobile-fields");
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

const { SearchNavigation, docLabel } = require("./navigation");
class SnippetMenu extends SearchNavigation {
  constructor(view, plugin) {
    super();
    this.view = view;
    this.plugin = plugin;
    this.rows = [];
    this.trail = new Trail();
    this.mobileFields = !!Platform?.isMobile && !plugin.modal;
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
      if (
        this.mobileFields &&
        this.trail.active &&
        (this.fieldTip?.contains(e.target) ||
          (this.from === null && e.target.closest?.(".mobile-toolbar")))
      )
        return;
      this.first = null;
      this.cancelFields();
      this.close();
    };
    this.reposition = () => {
      if (this.mobileFields) this.scheduleField();
      else this.fieldTip?.remove();
      if (this.popup) this.schedule();
    };
    // Canvas can adopt an already-created editor into its own document.
    this.bindInputWindow = () => {
      const win = view.contentDOM.ownerDocument.defaultView;
      if (!win || win === this.win) return;
      this.listeners?.abort();
      if (this.win) {
        this.orphanedPreedit = false;
        this.compositionActive = false;
        this.pageComposition = null;
        if (this.mobileFields) this.cancelFields();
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
          this.pageComposition =
            context(this) === "results" &&
            this.pageSize &&
            this.rows.length > this.pageSize &&
            (this.plugin.settings.pageNext || this.plugin.settings.pagePrev) &&
            this.view.state.selection.main.empty
              ? {
                  start: this.from,
                  head: this.head,
                  query: this.query(),
                  selected: this.selected,
                  popup: this.popup,
                }
              : null;
          this.orphanedPreedit = false;
          this.compositionActive = true;
          this.scheduleField();
          this.first = null;
          this.committed = null;
        },
        options,
      );
      view.contentDOM.addEventListener(
        "compositionupdate",
        () => {
          this.orphanedPreedit = false;
          this.compositionActive = true;
        },
        options,
      );
      view.contentDOM.addEventListener(
        "compositionend",
        (event) => {
          this.orphanedPreedit = false;
          this.compositionActive = false;
          this.scheduleField();
          const before = this.pageComposition;
          this.pageComposition = null;
          if (before && event.data && Array.from(event.data).length === 1) {
            const dir = this.pageDirection({ key: event.data }, before.query);
            // Canvas applies the committed text after compositionend microtasks.
            if (dir)
              this.win.setTimeout(() => {
                if (
                  context(this) !== "results" ||
                  this.popup !== before.popup ||
                  !this.focused ||
                  this.from !== before.start ||
                  this.head !== before.head + event.data.length ||
                  this.query() !== before.query + event.data ||
                  this.view.state.readOnly ||
                  this.compositionActive
                )
                  return;
                this.replace(before.head, this.head, "");
                this.refresh();
                if (
                  this.selected !== before.selected &&
                  this.rows.length > before.selected
                )
                  this.select(before.selected);
                this.flipPage(dir);
              });
          }
          if (!event.data) this.committed = null;
          queueMicrotask(() => this.afterTyping());
          if (this.from !== null) this.schedule();
        },
        options,
      );
      view.contentDOM.addEventListener(
        "blur",
        () => {
          this.fieldTip?.remove();
          this.first = null;
          this.committed = null;
          if (
            this.compositionActive &&
            view.compositionStarted &&
            !view.composing
          )
            this.orphanedPreedit = true;
          this.compositionActive = false;
          this.pageComposition = null;
          queueMicrotask(() => {
            if (!this.focused) this.close();
          });
        },
        options,
      );
      const host = this.canvasFrame?.ownerDocument.defaultView;
      if (this.mobileFields) {
        const viewport = (host ?? win).visualViewport;
        viewport?.addEventListener("resize", this.reposition, options);
        viewport?.addEventListener("scroll", this.reposition, options);
        view.contentDOM.addEventListener(
          "focus",
          () => this.scheduleField(),
          options,
        );
      }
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
    if (this.sourceInput) return;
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
    if (editorComposing(this) || !this.focused) return;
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
      require("./keyboard").trackIME(target);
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
  get focused() {
    const el = this.view.contentDOM;
    return (
      (!!this.sourceInput &&
        this.sourceInput.ownerDocument.activeElement === this.sourceInput) ||
      el.contains(el.ownerDocument.activeElement) ||
      (!!this.pickTarget && this.pickTarget === el.ownerDocument.activeElement)
    );
  }
  update(u) {
    this.bindInputWindow();
    if (this.orphanedPreedit && !this.view.compositionStarted)
      this.orphanedPreedit = false;
    if (!this.mobileFields && (u.docChanged || u.selectionSet))
      this.fieldTip?.remove();
    if (this.first?.sealed && (u.docChanged || u.selectionSet))
      this.first = null;
    if (this.first && u.docChanged)
      this.first.changes = this.first.changes.compose(u.changes);
    if (
      u.transactions?.some(
        (tr) => tr.isUserEvent?.("undo") || tr.isUserEvent?.("redo"),
      )
    )
      this.cancelFields();
    if (this.mobileFields && this.trail.active) {
      if (
        !editorComposing(this) &&
        (u.state.readOnly ||
          !u.state.selection.main.empty ||
          u.state.selection.ranges.length !== 1)
      )
        this.cancelFields();
      else if (u.docChanged || u.selectionSet || u.geometryChanged)
        this.scheduleField();
    }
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
    if (!item || editorComposing(this)) return;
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
    const list = profiles(this.plugin.settings).map((p) =>
      p.route ? { ...p, name: t(p.zh, p.en) } : p,
    );
    const trigger = this.plugin.settings.localTrigger;
    if (trigger && enabled(this.plugin.settings, "local"))
      list.push({
        id: "localSave",
        source: "local",
        sort: "recent",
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
    if (this.profile.id === "nsHere")
      return this.owner?.canvas
        ? t("本白板", "Canvas")
        : t("本篇", "This note");
    if (
      this.profile.id === "search" &&
      enabled(this.plugin.settings, "multi") &&
      (!this.plugin.settings.quickOnly || !this.plugin.settings.source)
    )
      return t("全部来源", "All sources");
    if (this.profile.id === "nsLocation")
      return this.locating
        ? t("找笔记", "Find notes")
        : t("搜内容", "Search content");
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
    const carry =
      keep && p.id !== "localSave" && this.profile?.id !== "localSave";
    const raw = carry ? this.contentTerm() : "";
    const key = carry ? this.resultKey : undefined;
    const start = this.from ?? this.head;
    const prefix = p.trigger || "";
    this.scope = null;
    if (start !== this.head || prefix || raw)
      this.replace(start, this.head, prefix + raw);
    this.open(start, p, key);
  }
  toggleMode() {
    this.resetDelete();
    this.pick = !this.pick;
    this.draw();
    this.position();
  }
  get pageSize() {
    const s = this.plugin.settings;
    return s.paging && !this.plugin.modal && this.profile?.sort !== "fixed"
      ? s.visibleRows || 6
      : 0;
  }
  get pageStart() {
    return this.pageSize
      ? Math.floor(this.selected / this.pageSize) * this.pageSize
      : 0;
  }
  // Menu actions and longer triggers own their keys before optional page shortcuts.
  pageKey(value, raw = this.query()) {
    if (!value) return "";
    const s = this.plugin.settings;
    const norm = (k) => fold(k || "", this.dual);
    const key = norm(value);
    if (key === " " || key === "/" || key === norm(s.aliasSeparator)) return "";
    if (
      !this.locked &&
      raw != null &&
      this.triggers.some((trigger) => starts(trigger, raw + value, this.dual))
    )
      return "";
    if (this.plugin.library && enabled(s, "custom") && this.keys) {
      const same = (k) => norm(k).toLowerCase() === key.toLowerCase();
      if (this.canPick && same(this.keys.toggle)) return "";
      if (
        this.pick &&
        Object.entries(this.keys).some(([action, k]) =>
          action === "direct" ? Array.from(k).some(same) : same(k),
        )
      )
        return "";
    }
    return value;
  }
  pageDirection(e, raw) {
    if (
      imeKey(e) ||
      !this.pageSize ||
      this.rows.length <= this.pageSize ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey
    )
      return 0;
    if (e.key === "PageUp") return -1;
    if (e.key === "PageDown") return 1;
    const s = this.plugin.settings;
    if (!s.pagePrev && !s.pageNext) return 0;
    const k = e.key;
    if (!k || Array.from(k).length !== 1) return 0;
    const key = fold(k, this.dual);
    const dir =
      key === fold(s.pagePrev || "", this.dual)
        ? -1
        : key === fold(s.pageNext || "", this.dual)
          ? 1
          : 0;
    return dir && this.pageKey(k, raw) ? dir : 0;
  }
  flipPage(direction) {
    const target = this.pageStart + direction * this.pageSize;
    if (target >= 0 && target < this.rows.length) this.select(target);
  }
  drawPages() {
    const size = this.pageSize;
    if (!size || this.rows.length <= size) return;
    const doc = this.popup.ownerDocument,
      footer = doc.createElement("div"),
      s = this.plugin.settings;
    footer.className = "ns-pages";
    const add = (dir, key, title) => {
      const b = doc.createElement("button");
      b.type = "button";
      b.tabIndex = -1;
      b.textContent = dir < 0 ? "‹ " + key : key + " ›";
      b.title = title;
      b.setAttribute("aria-label", title);
      b.disabled =
        dir < 0
          ? this.pageStart === 0
          : this.pageStart + size >= this.rows.length;
      b.onclick = (e) => {
        e.stopPropagation();
        this.flipPage(dir);
      };
      footer.append(b);
    };
    add(-1, this.pageKey(s.pagePrev) || "PgUp", t("上一页", "Previous page"));
    docLabel(
      footer,
      this.pageStart / size + 1 + " / " + Math.ceil(this.rows.length / size),
    );
    add(1, this.pageKey(s.pageNext) || "PgDn", t("下一页", "Next page"));
    this.popup.append(footer);
  }
  directKey(row, i) {
    if (this.pageSize) {
      if (i < this.pageStart || i >= this.pageStart + this.pageSize) return "";
      i -= this.pageStart;
    }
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
    ).classList.add("ns-mode-label");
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
    if (this.plugin.settings.showHints !== false) bar.append(info);
    if (
      enabled(this.plugin.settings, "custom") &&
      this.canPick &&
      this.keys.toggle
    ) {
      const mode = add(
        (this.pick ? t("选择", "Select") : t("搜索", "Search")) +
          "  " +
          this.keys.toggle,
        () => this.toggleMode(),
        t("切换搜索与选择", "Toggle search / selection"),
      );
      mode.classList.toggle("is-pick", this.pick);
    } else if (!this.locating)
      info.textContent =
        this.rows[0]?.type === "heading"
          ? t("↑↓ 选择 · ↵ 进入", "↑↓ Select · ↵ Open")
          : t("Esc 关闭", "Esc Close");
    for (const p of routes) {
      if (p.route && (!p.trigger || !this.plugin.settings.advanced)) continue;
      const b = add(
        (p.name ||
          (p.id === "browse"
            ? t("分组", "Groups")
            : t("搜索素材", "Snippets"))) +
          "  " +
          (p.trigger || ""),
        () => this.activate(p.id),
      );
      sheet.append(b);
    }
    bar.append(sheet);
    this.popup.prepend(bar);
  }
  select(i) {
    closeDetail(this);
    if (!this.rows.length) return;
    this.resetDelete();
    const previous = this.items.children[this.selected - this.firstRendered];
    previous?.classList.remove("is-selected");
    previous?.setAttribute("aria-selected", "false");
    this.selected = (i + this.rows.length) % this.rows.length;
    if (
      (this.pageSize && this.pageStart !== this.firstRendered) ||
      this.selected < this.firstRendered ||
      this.selected >= this.rendered + 35
    ) {
      this.draw();
      this.position();
      return;
    }
    if (this.selected >= this.rendered)
      this.appendRows(this.rendered, this.selected + 1);
    const item = this.items.children[this.selected - this.firstRendered];
    item.classList.add("is-selected");
    item.setAttribute("aria-selected", "true");
    this.reveal(item);
    this.position();
  }
  shortcut(e, row, input = e.key) {
    if (
      !this.plugin.library ||
      !enabled(this.plugin.settings, "custom") ||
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
      if (!this.canPick) return false;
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
        if (this.goBack()) return true;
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
  open(from, locked = null, keepKey) {
    if (this.mobileFields) this.fieldTip?.remove();
    this.resetLocations();
    this.scope = null;
    this.committed = null;
    this.locked = locked;
    this.profile = null;
    this.owner = this.plugin.editorFile?.(this.view);
    this.first = null;
    this.from = from;
    this.selected = 0;
    this.lastQuery = null;
    this.refresh(keepKey);
  }
  close(restore = true) {
    this.pageComposition = null;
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
    this.sourceInput = null;
    this.resetLocations();
    this.sourcePath = null;
    this.notes = null;
    this.matches = null;
    this.popup?.remove();
    this.popup = null;
    this.items = null;
    this.scheduleField();
  }
  releasePreviews() {
    closeDetail(this, false);
    this.observer?.disconnect();
    this.previews?.unload();
    this.previews = null;
  }
  refresh(keepKey) {
    if (this.from === null || this.compositionActive) return;
    const raw = this.query();
    if (raw === null || !this.focused) {
      this.close();
      return;
    }
    if (this.sourceInput) {
      if (this.sourceInput.ownerDocument.activeElement === this.sourceInput) {
        this.position();
        return;
      }
      this.sourceInput = null;
      this.lastQuery = null;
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
        this.resetLocations();
        this.sourcePath = null;
        this.pick = p.mode === "pick";
        this.scope = null;
      }
      this.profile = p;
      this.prefix = raw.slice(0, p.trigger?.length || 0);
      this.keys = keysFor(this.plugin.settings, p);
      if (this.scope && !raw.startsWith(this.scope.prefix)) this.scope = null;
      this.browse = p.id === "browse" || !!this.scope;
      const term = this.resolveScope(raw.slice(this.prefix.length));
      this.previewQuery = this.locating ? "" : term;
      const text = (this.scope?.group || "") + term;
      this.matches = this.locating
        ? this.locationMatches()
        : findRows(
            this.plugin,
            p,
            this.owner,
            text,
            this.scope?.source,
            this.browse,
            true,
            this.within,
          );
      if (
        p.id === "search" &&
        this.plugin.settings.quickOnly !== undefined &&
        !this.plugin.settings.source
      )
        this.matches = this.matches.filter((r) => r.type !== "add");
      if (!text && this.locations?.length === 1 && this.matches.length === 1) {
        // Only skip a redundant title when doing so cannot hide any sibling entries.
        const root = this.matches[0],
          name = this.locations[0].split("/").pop().replace(/\.md$/i, "");
        if (
          root.type === "heading" &&
          root.path.length === 1 &&
          root.path[0] === name &&
          !/[/|]/.test(name)
        ) {
          const nested = findRows(
            this.plugin,
            p,
            this.owner,
            name + "/",
            root.source,
            true,
            true,
            this.within,
          );
          if (nested.length) this.matches = nested;
        }
      }
      this.notes = new Map();
      for (const row of this.matches) {
        if (
          row.source?.path &&
          !row.entry?.localId &&
          !this.notes.has(row.source.path)
        )
          this.notes.set(row.source.path, row.source);
      }
      this.filterRows(keepKey ?? previous);
      this.draw();
    }
    this.position();
  }
  filterRows(keepKey) {
    let rows = this.sourcePath
      ? this.matches.filter(
          (r) => r.source?.path === this.sourcePath && !r.entry?.localId,
        )
      : this.matches;
    if (
      !this.sourcePath &&
      this.notes.size > 1 &&
      this.profile.route &&
      !this.locating
    )
      rows = directory.grouped(rows);
    this.rows = this.profile.limit ? rows.slice(0, this.profile.limit) : rows;
    if (this.rows.length < rows.length && rows.at(-1)?.type === "add")
      this.rows.push(rows.at(-1));
    // Match after filtering, grouping and limits. A previous index may now
    // point at an unrelated snippet, or even at the capture action.
    this.selected = keepKey
      ? Math.max(
          0,
          this.rows.findIndex((r) => r.entry?.key === keepKey),
        )
      : 0;
  }
  draw() {
    const doc = this.popupHost.ownerDocument;
    if (!this.popup) {
      this.popup = doc.createElement("div");
      this.popup.className = "note-snippets-menu";
      this.popup.setAttribute("role", "listbox");
      this.popupHost.append(this.popup);
      this.popup.addEventListener("pointerdown", (e) => {
        if (e.target !== this.sourceInput) e.preventDefault();
      });
      this.popup.addEventListener("scroll", () => {
        const pop = this.popup;
        if (this.pageSize || this.detail) return;
        if (
          pop &&
          !this.sourceInput &&
          this.firstRendered > 0 &&
          pop.scrollTop < 8
        ) {
          const height = pop.scrollHeight;
          this.appendRows(
            Math.max(0, this.firstRendered - 35),
            this.firstRendered,
            true,
          );
          pop.scrollTop += pop.scrollHeight - height;
          return;
        }
        if (
          pop &&
          !this.sourceInput &&
          this.rows.length &&
          pop.scrollTop + pop.clientHeight >= pop.scrollHeight - 12
        )
          this.appendRows(this.rendered, this.rendered + 35);
      });
      this.popup.addEventListener("click", (e) => {
        if (this.sourceInput) return;
        e.preventDefault();
        if (this.detail) return;
        const row = e.target.closest("[data-index]");
        if (row) {
          const index = Number(row.dataset.index);
          const action = e.target.closest("button[data-action]")?.dataset
            .action;
          const more = e.target.closest(".ns-more");
          if (action || more) {
            if (this.selected !== index) {
              this.resetDelete();
              this.items.children[
                this.selected - this.firstRendered
              ]?.classList.remove("is-selected");
              this.items.children[
                this.selected - this.firstRendered
              ]?.setAttribute("aria-selected", "false");
              this.selected = index;
              row.classList.add("is-selected");
              row.setAttribute("aria-selected", "true");
            }
            if (more) {
              if (this.deleteAction?.row === this.rows[index])
                this.resetDelete();
              else
                this.selectAction(
                  this.rows[index],
                  row.querySelector("button[data-action]"),
                );
              return;
            }
            if (action === "expand" || action === "origin")
              this.selectAction(
                this.rows[index],
                e.target.closest("button[data-action]"),
              );
            void this.runAction(this.rows[index], action);
            return;
          }
          if (
            e.target.closest(".ns-action-layer") ||
            this.deleteAction?.row === this.rows[index]
          ) {
            this.resetDelete();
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
    this.popup.classList.toggle("ns-route", this.profile.id === "nsLocation");
    this.popup.classList.toggle("ns-path-mode", this.locating);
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
    this.locationBar();
    if (
      this.sourcePath ||
      (!this.profile.route &&
        this.profile.id !== "search" &&
        enabled(this.plugin.settings, "multi")) ||
      this.plugin.settings.quickOnly === undefined
    )
      sourceBar(this);
    const capture = this.rows.findIndex((r) => r.type === "add");
    if (capture > 0) {
      const bar =
        this.popup.querySelector(".ns-bar") || doc.createElement("div");
      if (!bar.parentElement) {
        bar.className = "ns-bar";
        this.popup.prepend(bar);
      }
      const b = bar.ownerDocument.createElement("button");
      b.type = "button";
      b.className = "ns-scope-link ns-quick-save";
      b.textContent =
        "＋ " +
        (this.rows[capture].local ? this.captureLabel : t("收录", "Save"));
      b.onclick = () => {
        this.select(capture);
        void this.accept();
      };
      bar.append(b);
    }
    this.navBar();
    this.drawPages();
    this.popup.scrollTop = 0;
    this.firstRendered = 0;
    this.rendered = 0;
    this.syncPickFocus();
    if (!this.rows.length) {
      this.items.setAttribute("role", "status");
      this.items.classList.add("ns-empty");
      this.items.textContent = this.locating
        ? t("没有匹配的文件夹或笔记", "No matching folders or notes")
        : this.profile.id === "localSave"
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
            this.renderPreview(target);
          }
        },
        { root: this.popup, rootMargin: "80px" },
      );
    this.firstRendered = this.pageSize
      ? this.pageStart
      : Math.max(0, this.selected - 34);
    this.appendRows(
      this.firstRendered,
      this.firstRendered + (this.pageSize || 35),
    );
    this.reveal(this.popup.querySelector(".is-selected"));
  }
  async renderPreview(target) {
    if (target.dataset.started || !this.previews) return;
    target.dataset.started = "true";
    this.observer.unobserve(target);
    const row = this.rows[Number(target.parentElement.dataset.index)];
    const component = this.previews;
    try {
      await MarkdownRenderer.render(
        this.plugin.app,
        previewMarkdown(row),
        target,
        row.source.path,
        component,
      );
    } catch {
      target.textContent = row.body;
    }
    if (component === this.previews && target.isConnected) {
      markMatch(target, this.previewQuery);
      this.schedule();
    }
  }
  reveal(item) {
    if (!item || !this.popup) return;
    const box = this.popup.getBoundingClientRect(),
      rect = item.getBoundingClientRect();
    const top =
      box.top + (this.popup.querySelector(".ns-bar")?.offsetHeight || 0) + 4;
    const bottom =
      box.bottom -
      (this.popup.querySelector(".ns-route-help")?.offsetHeight || 0) -
      (this.popup.querySelector(".ns-pages")?.offsetHeight || 0);
    if (rect.top < top) this.popup.scrollTop += rect.top - top;
    else if (rect.bottom > bottom - 4)
      this.popup.scrollTop += Math.min(
        rect.top - top,
        rect.bottom - bottom + 4,
      );
  }
  appendRows(first, end, prepend = false) {
    const fragment = this.items.ownerDocument.createDocumentFragment();
    const expandTitle = this.plugin.settings.allowPreview
      ? previewTitle(this, "expand")
      : "";
    const actionKeys = {};
    const host = this.plugin.modal?.hostPlugin ?? this.plugin;
    this.rows.slice(first, end).forEach((row, offset) => {
      const item = this.popup.ownerDocument.createElement("div");
      item.className =
        "suggestion-item" +
        (first + offset === this.selected ? " is-selected" : "");
      item.dataset.index = String(first + offset);
      if (this.notes.size > 1 && row.source?.path) item.title = row.source.path;
      item.setAttribute("role", "option");
      item.setAttribute("aria-posinset", String(first + offset + 1));
      item.setAttribute("aria-setsize", String(this.rows.length));
      item.setAttribute(
        "aria-selected",
        String(first + offset === this.selected),
      );
      fragment.append(item);
      if (row.location) {
        item.classList.add(
          "ns-location",
          row.type === "folder" ? "ns-folder" : "ns-note",
        );
        item.dataset.depth = String(row.depth);
        const base = this.folder ? this.folder.split("/").length : 1;
        item.style.setProperty(
          "--ns-level",
          String(Math.min(5, Math.max(0, row.depth - base))),
        );
        item.title = row.location;
        const folder = row.type === "folder";
        const icon = docLabel(item, "");
        icon.className = "ns-path-icon";
        if (setIcon) setIcon(icon, folder ? "folder" : "file-text");
        else icon.textContent = folder ? "▸" : "◇";
        const checked = this.pendingLocations.has(row.location);
        const tick = docLabel(item, checked ? "✓" : "+");
        tick.className = "ns-check-location";
        tick.classList.toggle("is-marked", checked);
        tick.title = t("加入或移出范围", "Toggle selection");
        tick.onclick = (e) => {
          e.stopPropagation();
          this.selectLocation(row, true);
        };
        const label = docLabel(item, "");
        label.className = "ns-location-label";
        docLabel(label, row.label);
        const relative = row.parent.slice(this.folder.length);
        if (relative) docLabel(label, relative).className = "ns-location-path";
        docLabel(
          item,
          row.type === "folder"
            ? row.count + t(" 篇", " notes")
            : row.aliases.join(" · "),
        ).className = "ns-location-detail";
        if (folder && !this.pendingLocations.size) {
          const search = docLabel(item, t("搜目录", "Search"));
          search.className = "ns-search-dir";
          search.title =
            t("搜索整个目录", "Search this folder") + " (Ctrl/⌘ + Enter)";
          search.onclick = (e) => {
            e.stopPropagation();
            this.selected = first + offset;
            this.selectLocation(row);
          };
        }
      } else if (row.type === "entry") {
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
          const n =
            this.plugin.library?.usage?.[noteKey(this.owner?.path)]?.[
              row.entry.key
            ]?.n;
          if (
            n >= 5 &&
            enabled(this.plugin.settings, "custom") &&
            this.plugin.settings.track !== false &&
            this.plugin.settings.source &&
            this.plugin.canPromote?.(row) !== false
          ) {
            tag.textContent += t(
              " · 已用 " + n + " 次，建议转通用",
              " · Used " + n + " times · Promote?",
            );
            tag.classList.add("ns-frequent");
          }
          tag.classList.add("ns-local");
        }
        if (row.origins?.size > 1) {
          const tag = docLabel(item, row.origins.size + t(" 篇", " notes"));
          tag.className = "ns-local ns-shared";
          tag.title = [...row.origins].slice(0, 30).join("\n");
          tag.onclick = (e) => {
            e.stopPropagation();
            showSources(this, row.origins);
          };
        }
        this.observer.observe(preview);
      } else {
        item.textContent =
          row.type === "heading"
            ? (this.locations && row.heading
                ? "H" + row.path.length + "  "
                : "▸ ") +
              (this.notes.size > 1 && row.heading
                ? row.heading.name
                : row.label)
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
      if (
        this.notes.size > 1 &&
        row.source?.path &&
        ((row.type === "heading" && row.heading) ||
          (row.type === "entry" &&
            !row.entry.localId &&
            !(row.origins?.size > 1)))
      ) {
        const path = row.source.path;
        const tag = docLabel(item, path.split("/").pop().replace(/\.md$/i, ""));
        tag.title = path;
        tag.className = "ns-local ns-file-tag";
      }
      if (
        row.type === "heading" &&
        this.profile.id === "search" &&
        row.source?.path === this.plugin.settings.source
      ) {
        docLabel(item, t("↵ 补全路径", "↵ Complete path")).className =
          "ns-location-detail";
      }
      if (row.type === "add" && row.path?.length) {
        const label = row.path.join("/");
        const isNew = !this.plugin.index.headings.some(
          (h) =>
            h.source?.path === this.plugin.settings.source &&
            h.path.join("/") === label,
        );
        docLabel(
          item,
          (isNew
            ? t("新建分组 · ", "New group · ")
            : t("存到 · ", "Save in · ")) + label,
        ).className = "ns-location-detail";
      }
      const actions = resultActions(this.plugin, row, this.profile);
      const key = this.directKey(row, first + offset);
      if (key) {
        const k = docLabel(item, key.toUpperCase());
        k.className = "ns-key";
        item.prepend(k);
      }
      let layer;
      if (actions.length) {
        item.classList.add("ns-has-actions");
        const more = item.ownerDocument.createElement("button");
        more.type = "button";
        more.tabIndex = -1;
        more.className = "ns-more";
        more.textContent = "⋯";
        more.title = t("更多操作（→）", "More actions (→)");
        more.setAttribute("aria-label", more.title);
        more.setAttribute("aria-expanded", "false");
        layer = item.ownerDocument.createElement("div");
        layer.className = "ns-action-layer";
        layer.setAttribute("role", "group");
        layer.setAttribute(
          "aria-label",
          t(
            "← → 切换操作，Enter 执行，首项按 ← 或任意项按 Esc 返回",
            "← → switch actions, Enter runs, Esc or ← at the first action returns",
          ),
        );
        layer.title = layer.getAttribute("aria-label");
        layer.hidden = true;
        item.append(layer, more);
      }
      for (const action of actions) {
        const button = item.ownerDocument.createElement("button");
        button.type = "button";
        button.tabIndex = -1;
        button.dataset.action = action;
        button.className = "note-snippets-delete";
        button.setAttribute("aria-label", this.actionLabel(action));
        button.textContent = this.actionLabel(action);
        const shortcut =
          (action === "bind" || action === "edit") && host.manifest && host.app
            ? (actionKeys[action] ??= require("./hotkeys").shortcutText(
                host,
                "candidate-" + action,
              ))
            : "";
        button.title = [
          action === "expand" ? expandTitle : button.textContent,
          shortcut,
          row.source.path,
        ]
          .filter(Boolean)
          .join(" · ");
        layer.append(button);
      }
    });
    if (prepend) {
      this.items.prepend(fragment);
      this.firstRendered = first;
    } else {
      this.items.append(fragment);
      this.rendered = Math.min(this.rows.length, end);
    }
  }
  actionLabel(action) {
    if (action === "expand") return t("展开", "Expand");
    if (action === "origin") return t("选择出处", "Choose origin");
    if (action === "bind") return t("绑键", "Bind");
    if (action === "promote") return t("转通用", "Promote");
    return action === "delete" ? t("删除", "Delete") : t("编辑", "Edit");
  }
  setActionLayer(button, open) {
    const layer = button.closest(".ns-action-layer");
    if (!layer) return;
    layer.hidden = !open;
    const more = layer.nextElementSibling;
    more.setAttribute("aria-expanded", String(open));
    more.textContent = open ? "×" : "⋯";
    more.title = open
      ? t("返回素材（Esc）", "Back to snippet (Esc)")
      : t("更多操作（→）", "More actions (→)");
    more.setAttribute("aria-label", more.title);
  }
  selectAction(row, button) {
    const scroll = this.deleteAction?.scroll ?? this.popup.scrollTop;
    this.resetDelete();
    if (!button) return;
    const action = button.dataset.action;
    this.deleteAction = { row, button, action, scroll };
    this.setActionLayer(button, true);
    button.classList.add("is-armed");
    button.textContent = this.actionLabel(action) + " ↵";
    button.setAttribute("aria-pressed", "true");
    const layer = button.parentElement;
    layer.scrollLeft =
      button.offsetLeft - (layer.clientWidth - button.offsetWidth) / 2;
  }
  resetDelete() {
    if (!this.deleteAction) return;
    const { button, action } = this.deleteAction;
    this.setActionLayer(button, false);
    button.classList.remove("is-armed");
    button.setAttribute("aria-label", this.actionLabel(action));
    button.textContent = this.actionLabel(action);
    button.removeAttribute("aria-pressed");
    if (this.popup) this.popup.scrollTop = this.deleteAction.scroll;
    this.deleteAction = null;
  }
  runAction(row, action) {
    if (action === "expand") return toggleDetail(this);
    if (row?.origins?.size > 1) {
      if (action === "origin") showSources(this, row.origins);
      return;
    }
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
    if (
      action !== "bind" &&
      !row.entry?.localId &&
      !this.plugin.writable(row.source)
    )
      return;
    this.openDialog(action, row);
  }
  // An unchanged editor can safely resume the menu after dismissing a dialog.
  openDialog(action, row) {
    const returnToAction = !!this.deleteAction,
      scroll = this.deleteAction?.scroll ?? this.popup?.scrollTop ?? 0;
    const {
      from,
      head,
      profile,
      locked,
      scope,
      sourcePath,
      pathText,
      filterTerm,
      termSources,
      pick,
      folder,
      locations,
      levels,
      pendingLocations,
      selected,
    } = this;
    const v = this.view,
      doc = v.state.doc;
    const unchanged = () =>
      v.dom.isConnected &&
      v.state.doc === doc &&
      this.head === head &&
      v.state.selection.main.empty;
    this.close();
    let saved = false;
    const done = () => {
      saved = true;
      if (unchanged()) {
        this.replace(from, head, "");
        v.focus();
      }
      if (action === "bind") new Notice(t("固定键位已保存", "Key saved"));
    };
    const Class =
      action === "bind"
        ? require("./bind-slot").BindModal
        : action === "delete"
          ? DeleteHeadingModal
          : EditSnippetModal;
    const modal = new Class(
      this.plugin,
      action === "bind" ? row.entry : row,
      done,
    );
    const onClose = modal.onClose?.bind(modal);
    modal.onClose = () => {
      onClose?.();
      this.win.requestAnimationFrame(() => {
        if (
          saved ||
          modal.busy ||
          this.destroyed ||
          this.from !== null ||
          !unchanged()
        )
          return;
        const active = v.dom.ownerDocument.activeElement;
        if (
          active &&
          active !== v.dom.ownerDocument.body &&
          !v.dom.contains(active) &&
          active.isConnected &&
          !modal.modalEl?.contains(active)
        )
          return;
        v.focus();
        Object.assign(this, {
          from,
          profile,
          locked,
          scope,
          sourcePath,
          pathText,
          filterTerm,
          termSources,
          pick,
          folder,
          locations,
          levels,
          pendingLocations,
          lastQuery: null,
        });
        this.refresh();
        if (this.rows.length)
          this.select(Math.min(selected, this.rows.length - 1));
        if (this.popup) {
          this.popup.scrollTop = scroll;
          const current = this.rows[this.selected];
          if (
            returnToAction &&
            current &&
            current.source === row.source &&
            current.body === row.body &&
            current.heading === row.heading
          )
            this.selectAction(
              current,
              this.items.querySelector(
                '.is-selected [data-action="' + action + '"]',
              ),
            );
        }
      });
    };
    modal.open();
  }
  async requestDelete(row) {
    if (this.deleting || !this.plugin.canDelete?.(row)) return;
    if (
      this.plugin.settings.confirmDelete &&
      (this.deleteAction?.row !== row || !this.deleteAction.confirming)
    ) {
      this.selectAction(
        row,
        this.items.children[this.selected - this.firstRendered].querySelector(
          '[data-action="delete"]',
        ),
      );
      if (this.deleteAction) {
        this.deleteAction.confirming = true;
        const b = this.deleteAction.button;
        b.textContent = t("确认删除", "Confirm delete") + " ↵";
        b.setAttribute("aria-label", b.textContent);
      }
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
  fitRows() {
    const pop = this.popup,
      items = this.items,
      limit = this.plugin.settings.visibleRows ?? 6;
    if (
      !limit ||
      this.sourceInput ||
      !items?.isConnected ||
      items.childElementCount <= limit
    ) {
      pop.style.removeProperty("--ns-row-height-limit");
      return;
    }
    // Measure actual rows, including wrapped text and multiple grid columns.
    const children = items.children,
      first = children[0].getBoundingClientRect();
    let count = 1,
      top = first.top,
      bottom = first.bottom;
    for (let i = 1; i < children.length; i++) {
      const rect = children[i].getBoundingClientRect();
      if (rect.top > top + 1) {
        if (++count > limit) break;
        top = rect.top;
      }
      bottom = Math.max(bottom, rect.bottom);
    }
    const chrome =
      pop.scrollHeight -
      items.offsetHeight +
      pop.offsetHeight -
      pop.clientHeight;
    pop.style.setProperty(
      "--ns-row-height-limit",
      Math.ceil(chrome + bottom - first.top) + "px",
    );
  }
  position() {
    if (!this.popup) return;
    if (!this.detail) this.fitRows();
    const pop = this.popup;
    const caret = this.view.coordsAtPos(this.head);
    const anchor =
      this.profile?.id === "nsLocation"
        ? this.view.coordsAtPos(this.from)
        : null;
    const rect =
      caret && anchor
        ? { left: anchor.left, top: caret.top, bottom: caret.bottom }
        : caret;
    if (this.popup !== pop || !pop.isConnected) return;
    if (!rect) {
      this.close();
      return;
    }
    const win = pop.ownerDocument.defaultView;
    const { left, top, bottom } = this.hostRect(rect);
    const below = bottom + 4;
    const roomBelow = Math.max(0, win.innerHeight - below - 4);
    const roomAbove = Math.max(0, top - 8);
    const scoped = this.profile?.id === "nsLocation";
    const above =
      scoped &&
      roomBelow < Math.min(380, win.innerHeight * 0.52) &&
      roomAbove > roomBelow;
    pop.style.setProperty(
      "--snippet-room",
      (scoped
        ? above
          ? roomAbove
          : roomBelow
        : Math.max(roomBelow, roomAbove)) + "px",
    );
    pop.style.left =
      Math.max(4, Math.min(left, win.innerWidth - pop.offsetWidth - 6)) + "px";
    pop.style.top =
      ((scoped ? !above : pop.offsetHeight <= roomBelow)
        ? below
        : Math.max(4, top - pop.offsetHeight - 4)) + "px";
  }
  hostRect(rect) {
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
    return { left, top, bottom };
  }
  async accept() {
    const row = this.rows[this.selected];
    if (!row) return;
    const from = this.from,
      head = this.head;
    if (row.location) {
      this.enterFolder(row);
      return;
    }
    if (row.type === "heading") {
      this.rememberLevel();
      const group = row.path.join("/") + "/";
      const prefix = this.inputRoot + (this.locations ? "" : group);
      this.scope = {
        prefix,
        source: row.source,
        group: this.locations ? group : "",
      };
      this.lastQuery = null;
      this.locked = this.profile;
      this.setSearchText(prefix);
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
          mathPreview: row.entry?.mathPreview,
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
    if (stops.length) this.showField();
    if (row.type === "entry") this.plugin.used?.(row.entry, this.owner?.path);
    return row;
  }
  cancelFields() {
    this.trail.clear();
    this.fieldTip?.remove();
    this.fieldTip = null;
    if (this.fieldFrame) this.win.cancelAnimationFrame(this.fieldFrame);
    this.fieldFrame = 0;
  }
  scheduleField() {
    if (
      !this.mobileFields ||
      !this.trail.active ||
      this.destroyed ||
      this.fieldFrame ||
      this.from !== null
    )
      return;
    this.fieldFrame = this.win.requestAnimationFrame(() => {
      this.fieldFrame = 0;
      this.showField();
    });
  }
  canStepField(back) {
    const { state, dom } = this.view;
    return (
      this.mobileFields &&
      !this.destroyed &&
      dom.isConnected &&
      this.from === null &&
      !this.compositionActive &&
      !require("./keyboard").formFocused(this) &&
      !editorComposing(this) &&
      !state.readOnly &&
      state.selection.ranges.length === 1 &&
      state.selection.main.empty &&
      this.trail.active &&
      (!back || this.trail.i > 0)
    );
  }
  stepField(back, touch = false) {
    if (touch && !this.canStepField(back)) return false;
    const anchor = this.trail.move(back, touch);
    if (anchor === null) {
      if (!this.trail.active) this.fieldTip?.remove();
      return false;
    }
    this.view.dispatch({ selection: { anchor }, scrollIntoView: true });
    if (touch && !this.focused) this.view.focus();
    this.showField();
    return true;
  }
  showField() {
    if (this.mobileFields) return showMobileFields(this);
    this.fieldTip?.remove();
    this.fieldTip = null;
    if (
      this.plugin.modal ||
      this.plugin.settings.showHints === false ||
      !this.trail.active ||
      this.trail.positions.length < 2 ||
      this.from !== null ||
      !this.focused
    )
      return;
    const doc = this.view.dom.ownerDocument;
    const rect = this.view.coordsAtPos?.(this.head);
    if (!rect) return;
    const tip = doc.createElement("div");
    this.fieldTip = tip;
    tip.className = "ns-field-tip";
    tip.textContent =
      this.trail.i + 1 + " / " + this.trail.positions.length + "   Tab ↹";
    tip.style.left =
      Math.max(4, Math.min(rect.left, doc.defaultView.innerWidth - 110)) + "px";
    tip.style.top = (rect.top > 35 ? rect.top - 31 : rect.bottom + 4) + "px";
    doc.body.append(tip);
    this.win.setTimeout(() => {
      tip.remove();
      if (this.fieldTip === tip) this.fieldTip = null;
    }, 1050);
  }
  savedNotice() {
    new Notice(t("已存入素材笔记", "Saved to default note"));
  }
  activate(key) {
    this.view.contentDOM.focus();
    if (this.from !== null && this.query() != null) {
      if (key === "nsLocation") return this.chooseSource();
      if (key === "nsVault") return this.allNotes();
      return this.switchProfile(key);
    }
    this.switchProfile(key, false);
  }
  activationBinding(event) {
    if (
      (this.from === null &&
        !this.canvasFrame &&
        !this.view.dom.closest(".canvas-node")) ||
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
  enterActions(row) {
    const first = this.items.children[
      this.selected - this.firstRendered
    ]?.querySelector("button[data-action]");
    if (first) this.selectAction(row, first);
    else if (row?.type === "heading") void this.accept();
  }
  actionKey(e) {
    const { row, action, button } = this.deleteAction;
    if (e.key === "Enter") {
      if (!e.repeat && !this.deleting) void this.runAction(row, action);
    } else if (e.key === "Escape" || e.key === " ") {
      if (!e.repeat) this.resetDelete();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      if (e.repeat) return true;
      const back = e.key === "ArrowLeft";
      const next = back
        ? button.previousElementSibling
        : button.nextElementSibling;
      if (next) this.selectAction(row, next);
      else if (back) this.resetDelete();
    } else if (e.key === "Tab") {
      if (!e.repeat)
        this.selectAction(
          row,
          cycle(
            [...button.parentElement.querySelectorAll("[data-action]")],
            button,
            e.shiftKey,
          ),
        );
    } else if (
      e.key.length !== 1 &&
      ![
        "ArrowUp",
        "ArrowDown",
        "PageUp",
        "PageDown",
        "Delete",
        "Backspace",
      ].includes(e.key)
    )
      return false;
    return true;
  }
  onKey(e) {
    const v = this.view;
    if (
      e.defaultPrevented ||
      !this.ownsKey(e) ||
      v.state.readOnly ||
      v.state.selection.ranges.length !== 1 ||
      imeKey(e) ||
      composing(this, e) ||
      this.sourceInput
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
    const modified = e.ctrlKey || e.altKey || e.metaKey;
    const layer = context(this);
    if (layer === "detail") {
      if (detailKey(this, e)) eat();
      return;
    }
    if (layer === "action") {
      if (!modified && this.actionKey(e)) eat();
      return;
    }
    if (
      this.from !== null &&
      !e.shiftKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      e.altKey
    ) {
      const k = e.key.toLowerCase();
      if (k === "arrowup" && this.hasParent) {
        eat();
        if (!e.repeat) this.goBack();
        return;
      }
    }
    if (
      this.locating &&
      (e.ctrlKey || e.metaKey) &&
      e.key === "Enter" &&
      !e.altKey &&
      !e.shiftKey &&
      (this.pendingLocations.size || this.rows[this.selected]?.location)
    ) {
      eat();
      if (!e.repeat)
        this.selectLocation(
          this.pendingLocations.size
            ? { location: [...this.pendingLocations][0] }
            : this.rows[this.selected],
        );
      return;
    }
    const activation = this.activationBinding(e);
    if (activation) {
      eat();
      if (!e.repeat && this.profile?.id !== this.profileFor(activation)?.id)
        this.activate(activation);
      return;
    }
    if (this.from !== null) {
      this.refresh();
      if (this.from !== null && !modified) {
        const row = this.rows[this.selected];
        const dir = this.pageDirection(e);
        if (dir) {
          eat();
          if (!e.repeat) this.flipPage(dir);
          return;
        }
        if (
          !e.shiftKey &&
          !this.deleteAction &&
          e.key === "ArrowLeft" &&
          this.hasParent
        ) {
          eat();
          if (!e.repeat) this.goBack();
          return;
        }
        if (
          !e.shiftKey &&
          this.locating &&
          ["Tab", "ArrowRight"].includes(e.key)
        ) {
          eat();
          if (!e.repeat) this.enterFolder(row);
          return;
        }
        if (this.locating && e.key === "Enter") {
          eat();
          if (!e.repeat) {
            if (e.shiftKey) this.selectLocation(row, true);
            else this.enterFolder(row);
          }
          return;
        }
        if (
          e.key === "Backspace" &&
          !this.deleteAction &&
          this.hasParent &&
          this.query() ===
            (this.scope?.prefix ??
              (this.locating ? this.prefix + this.folder : this.inputRoot))
        ) {
          eat();
          if (!e.repeat) this.goBack();
          return;
        }
        if (this.locating && e.key === " ") {
          eat();
          this.replace(this.head, this.head, " ");
          this.refresh();
          return;
        }
        if (e.key !== " " && this.shortcut(e, row)) {
          eat();
          return;
        }
        if (e.key === "Enter" && (e.repeat || this.deleting)) {
          eat();
          return;
        }
        if (["ArrowRight", "ArrowLeft"].includes(e.key) && !e.shiftKey) {
          eat();
          if (e.key === "ArrowRight" && !e.repeat) this.enterActions(row);
          return;
        }
        if (!e.shiftKey && (e.key === "ArrowLeft" || e.key === "Delete")) {
          eat();
          return;
        }
        if (e.key === "Escape") {
          eat();
          if (e.repeat) return;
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
          (e.key === "Enter" &&
            (mode !== "space" ||
              row?.type === "add" ||
              row?.type === "alias")) ||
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
      // Let CodeMirror handle paste. The resulting transaction updates
      // the active query, or closes it for multiline content.
      if (
        !e.altKey &&
        (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") ||
          (e.shiftKey && e.key === "Insert"))
      )
        return;
      if (!modified && e.key === "Tab" && this.trail.active) eat();
      this.close();
      // The key belongs to this candidate session, never also advance a field.
      return;
    }
    if (e.key === "Tab" && !modified && this.trail.active) {
      if (this.stepField(e.shiftKey)) {
        eat();
        return;
      }
    }
    if (
      ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape"].includes(
        e.key,
      )
    )
      this.cancelFields();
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
    this.destroyed = true;
    this.cancelFields();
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
