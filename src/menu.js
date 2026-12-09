const { Notice, MarkdownRenderer, Component } = require("obsidian");

const { candidates } = require("./search");
const { t } = require("./language");
const { expand, previewMarkdown } = require("./format");

class SnippetMenu {
  constructor(view, plugin) {
    this.view = view;
    this.plugin = plugin;
    this.win = view.dom.ownerDocument.defaultView;
    this.rows = [];
    this.stops = [];
    this.first = null;
    this.from = null;
    this.key = (e) => this.onKey(e);
    this.keyUp = (e) => {
      if (e.key === "/" && this.first) this.first.sealed = true;
    };
    this.outside = (e) => {
      if (this.popup?.contains(e.target)) return;
      this.first = null;
      this.stops = [];
      this.close();
    };
    this.reposition = () => {
      if (this.popup) this.schedule();
    };
    this.win.addEventListener("keydown", this.key, true);
    this.win.addEventListener("keyup", this.keyUp, true);
    this.win.addEventListener("pointerdown", this.outside, true);
    this.win.addEventListener("resize", this.reposition);
    this.win.addEventListener("scroll", this.reposition, true);
  }
  update(u) {
    if (this.first?.sealed && (u.docChanged || u.selectionSet))
      this.first = null;
    if (this.first && u.docChanged)
      this.first.changes = this.first.changes.compose(u.changes);
    if (this.stops.length && u.docChanged)
      this.stops = this.stops.map((p) => u.changes.mapPos(p, 1));
    if (
      this.from !== null &&
      (u.docChanged || u.selectionSet || u.viewportChanged)
    )
      this.schedule();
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
  get trigger() {
    return this.plugin.settings.trigger;
  }
  get triggers() {
    return [this.trigger, this.plugin.settings.browseTrigger].sort(
      (a, b) => b.length - a.length,
    );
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
    return !text.includes("\n") && this.triggers.some((t) => text.startsWith(t))
      ? text
      : null;
  }
  open(from) {
    this.first = null;
    this.from = from;
    this.selected = 0;
    this.lastQuery = null;
    this.refresh();
  }
  close() {
    this.releasePreviews();
    this.scope = null;
    this.from = null;
    this.rows = [];
    this.popup?.remove();
    this.popup = null;
  }
  releasePreviews() {
    this.observer?.disconnect();
    this.previews?.unload();
    this.previews = null;
  }
  refresh() {
    if (this.from === null) return;
    const raw = this.query();
    if (raw === null || !this.view.hasFocus) {
      this.close();
      return;
    }
    if (this.lastQuery !== raw || this.lastIndex !== this.plugin.index) {
      this.lastQuery = raw;
      this.lastIndex = this.plugin.index;
      this.selected = 0;
      const prefix = this.triggers.find((t) => raw.startsWith(t));
      this.browse = prefix === this.plugin.settings.browseTrigger;
      if (this.scope && !raw.startsWith(this.scope.prefix)) this.scope = null;
      this.rows = candidates(
        this.plugin.index,
        raw.slice(prefix.length),
        this.browse,
        this.plugin.settings.aliasSeparator,
        this.scope?.source,
      );
      this.draw();
    }
    this.position();
  }
  draw() {
    const doc = this.view.dom.ownerDocument;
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
          this.selected = Number(row.dataset.index);
          void this.accept();
        }
      });
    }
    this.releasePreviews();
    this.popup.replaceChildren();
    this.rendered = 0;
    if (!this.rows.length) {
      this.popup.textContent = this.plugin.sources.size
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
    this.observer = new this.win.IntersectionObserver(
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
      this.popup.append(item);
      if (row.type === "entry") {
        const preview = item.ownerDocument.createElement("div");
        preview.className = "markdown-rendered note-snippet-preview";
        item.setAttribute("aria-label", row.body);
        item.append(preview);
        this.observer.observe(preview);
      } else
        item.textContent =
          row.type === "heading"
            ? "▸ " + row.label
            : t("存入素材笔记", "Save to default note");
    });
    this.rendered = Math.min(this.rows.length, end);
  }
  get popupHost() {
    return this.view.dom.ownerDocument.body;
  }
  position() {
    if (!this.popup) return;
    const rect = this.view.coordsAtPos(this.head);
    if (!rect) {
      this.close();
      return;
    }
    const pop = this.popup;
    const below = rect.bottom + 4;
    const roomBelow = Math.max(0, this.win.innerHeight - below - 4);
    const roomAbove = Math.max(0, rect.top - 8);
    pop.style.setProperty(
      "--snippet-room",
      Math.max(roomBelow, roomAbove) + "px",
    );
    pop.style.left =
      Math.max(
        4,
        Math.min(rect.left, this.win.innerWidth - pop.offsetWidth - 6),
      ) + "px";
    pop.style.top =
      (pop.offsetHeight <= roomBelow
        ? below
        : Math.max(4, rect.top - pop.offsetHeight - 4)) + "px";
  }
  async accept() {
    const row = this.rows[this.selected];
    if (!row) return;
    const from = this.from,
      head = this.head;
    if (row.type === "heading") {
      const prefix =
        this.plugin.settings.browseTrigger + row.path.join("/") + "/";
      this.scope = { prefix, source: row.source };
      this.replace(from, head, prefix);
      this.refresh();
      return;
    }
    let body = row.body;
    if (row.type === "add") {
      if (this.saving) return;
      this.saving = true;
      const original = this.view.state.sliceDoc(from, head);
      try {
        await this.plugin.saveEntry(row);
        this.savedNotice();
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
    this.stops = [];
    this.replace(from, head, text, from + (stops[0]?.pos ?? text.length));
    this.stops = stops.slice(1).map((s) => from + s.pos);
    if (stops.length && stops.at(-1).pos !== text.length)
      this.stops.push(from + text.length);
    return row;
  }
  savedNotice() {
    new Notice(t("已存入素材笔记", "Saved to default note"));
  }
  onKey(e) {
    const v = this.view;
    if (
      !e.composedPath().includes(v.contentDOM) ||
      v.state.readOnly ||
      e.isComposing ||
      e.keyCode === 229 ||
      v.composing
    )
      return;
    if (e.key === "Shift" || e.key === "AltGraph") return;
    const eat = () => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const modified = e.ctrlKey || e.altKey || e.metaKey;
    if (this.from !== null) {
      this.refresh();
      if (this.from !== null && !modified) {
        if (e.key === "Escape") {
          eat();
          this.close();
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
        if (["ArrowDown", "ArrowUp"].includes(e.key) && this.rows.length) {
          eat();
          const previous = this.popup.children[this.selected];
          previous?.classList.remove("is-selected");
          previous?.setAttribute("aria-selected", "false");
          this.selected =
            (this.selected +
              (e.key === "ArrowDown" ? 1 : -1) +
              this.rows.length) %
            this.rows.length;
          if (this.selected >= this.rendered)
            this.appendRows(this.rendered, this.selected + 1);
          const current = this.popup.children[this.selected];
          current.classList.add("is-selected");
          current.setAttribute("aria-selected", "true");
          current.scrollIntoView({ block: "nearest" });
          this.position();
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
    if (e.key === "Tab" && !modified && !e.shiftKey && this.stops.length) {
      eat();
      const anchor = this.stops.shift();
      v.dispatch({ selection: { anchor }, scrollIntoView: true });
      return;
    }
    if (
      ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape"].includes(
        e.key,
      )
    )
      this.stops = [];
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
      e.key === "/" &&
      pending &&
      pending.changes.length === pending.doc.length &&
      pending.changes.newLength === s.doc.length
    ) {
      eat();
      this.stops = [];
      const undo = pending.changes.invert(pending.doc);
      v.dispatch({
        changes: undo.compose(pending.docChanges),
        selection: { anchor: pending.at + 2 },
        userEvent: "input",
      });
      if (triggers.includes("//")) this.open(pending.at);
      return;
    }
    if (!s.selection.main.empty) return;
    for (const tr of triggers) {
      const start = head - tr.length + 1;
      if (
        e.key === tr.at(-1) &&
        start >= 0 &&
        s.sliceDoc(start, head) === tr.slice(0, -1) &&
        !s.sliceDoc(Math.max(0, start - 1), start).endsWith(":")
      ) {
        eat();
        this.stops = [];
        this.replace(head, head, e.key);
        this.open(start);
        return;
      }
    }
    if (
      triggers.some((t) => t.startsWith("//")) &&
      e.key === "/" &&
      !s.sliceDoc(Math.max(0, head - 1), head).endsWith(":")
    ) {
      this.first = {
        at: head,
        doc: s.doc,
        changes: s.changes([]),
        docChanges: s.changes({ from: head, insert: "//" }),
      };
    }
  }
  destroy() {
    this.win.cancelAnimationFrame(this.frame);
    this.close();
    this.win.removeEventListener("keydown", this.key, true);
    this.win.removeEventListener("keyup", this.keyUp, true);
    this.win.removeEventListener("pointerdown", this.outside, true);
    this.win.removeEventListener("resize", this.reposition);
    this.win.removeEventListener("scroll", this.reposition, true);
    this.plugin.menus.delete(this);
  }
}

module.exports = { SnippetMenu };
