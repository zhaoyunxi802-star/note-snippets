const { EditSnippetModal, DeleteHeadingModal } = require("./edit-modal");
const { Notice, MarkdownRenderer, Component, Keymap } = require("obsidian");

const { candidates } = require("./search");
const { t } = require("./language");
const { expand, previewMarkdown } = require("./format");

const activationCommands = [
  ["search-snippets", "搜索素材", "Search snippets", "trigger"],
  ["browse-snippet-headings", "浏览素材分组", "Browse snippet headings", "browseTrigger"],
];

class SnippetMenu {
  constructor(view, plugin) {
    this.view = view;
    this.plugin = plugin;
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
  get focused() {
    const el = this.view.contentDOM;
    return el.contains(el.ownerDocument.activeElement);
  }
  update(u) {
    this.bindInputWindow();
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
    this.resetDelete();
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
    if (raw === null || !this.focused) {
      this.close();
      return;
    }
    if (this.lastQuery !== raw || this.lastIndex !== this.plugin.index) {
      this.resetDelete();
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
        this.plugin.writable?.bind(this.plugin),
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
          const action = e.target.closest("button[data-action]")?.dataset.action;
          if (action) {
            if (this.selected !== index) {
              this.resetDelete();
              this.popup.children[this.selected]?.classList.remove("is-selected");
              this.popup.children[this.selected]?.setAttribute("aria-selected", "false");
              this.selected = index;
              row.classList.add("is-selected");
              row.setAttribute("aria-selected", "true");
            }
            void this.runAction(this.rows[index],action);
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
    this.observer = new this.popup.ownerDocument.defaultView.IntersectionObserver(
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
      } else {
        item.textContent = row.type === "heading" ? "▸ " + row.label :
          row.type === "alias" ? (row.alias ? t("添加别名","Add alias") : t("清除别名","Clear aliases")) +
          " · " + row.label + (row.alias ? " → " + row.alias : "") + " · " + row.source.path :
          t("存入素材笔记", "Save to default note");
      }
      const actions = this.plugin.canDelete?.(row) ? ["delete","edit"] :
        row.type==="heading" && row.heading && this.plugin.writable?.(row.source) ? ["delete","edit"] : [];
      for (const action of actions) {
        const button = item.ownerDocument.createElement("button");
        button.type="button"; button.tabIndex=-1;button.dataset.action=action;
        button.className="note-snippets-delete";
        button.setAttribute("aria-label",this.actionLabel(action));
          button.textContent=this.actionLabel(action);
        button.title=button.textContent+" · "+row.source.path;
        item.append(button);
      }
    });
    this.rendered = Math.min(this.rows.length, end);
  }
  actionLabel(action) {
    return action==="delete" ? t("删除","Delete") : t("编辑","Edit");
  }
  selectAction(row, button) {
    this.resetDelete();
    if(!button)return;
    const action=button.dataset.action;
    this.deleteAction={row,button,action};
    button.classList.add("is-armed");
    button.textContent=(action==="delete" ? t("确认删除","Confirm deletion") : this.actionLabel(action)) + " ↵";
  }
  resetDelete() {
    if(!this.deleteAction)return;
    const {button,action}=this.deleteAction;
    button.classList.remove("is-armed");button.setAttribute("aria-label",this.actionLabel(action));
          button.textContent=this.actionLabel(action);
    this.deleteAction=null;
  }
  runAction(row,action) {
    if(action==="delete" && !row.heading)return this.requestDelete(row);
    if(!this.plugin.writable(row.source))return;
    const {from,head}=this, doc=this.view.state.doc;
    this.close();
    const ModalClass=action==="delete" ? DeleteHeadingModal : EditSnippetModal;
    new ModalClass(this.plugin,row,()=>{
      if(this.view.dom.isConnected && this.view.state.doc===doc && this.head===head)
        this.replace(from,head,"");
    }).open();
  }
  async requestDelete(row) {
    if (this.deleting || !this.plugin.canDelete?.(row)) return;
    if (this.plugin.settings.confirmDelete &&
        (this.deleteAction?.row !== row || this.deleteAction.action !== "delete")) {
      this.selectAction(row,this.popup.children[this.selected].querySelector('[data-action="delete"]'));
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
    return (this.canvasFrame?.ownerDocument ?? this.view.dom.ownerDocument).body;
  }
  position() {
    if (!this.popup) return;
    const rect = this.view.coordsAtPos(this.head);
    if (!rect) {
      this.close();
      return;
    }
    const pop = this.popup;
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
      Math.max(
        4,
        Math.min(left, win.innerWidth - pop.offsetWidth - 6),
      ) + "px";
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
      const prefix =
        this.plugin.settings.browseTrigger + row.path.join("/") + "/";
      this.scope = { prefix, source: row.source };
      this.replace(from, head, prefix);
      this.refresh();
      return;
    }
    if (row.type==="alias") {
      if(this.saving)return;
      this.saving=true;
      const raw=this.query();
      try {
        const aliases=row.heading ? row.heading.aliases : row.entry.alias.split("、");
        const alias=row.alias ? [...new Set([...aliases,...row.alias.split("、")].map(s=>s.trim()).filter(Boolean))].join("、") : "";
        await this.plugin.editSnippet(row,{alias,term:row.entry?.body,path:row.entry?.path});
        if(this.from===from && this.head===head && this.query()===raw){this.close();this.replace(from,head,"")}
        new Notice(t("别名已更新","Aliases updated"));
      } catch(e){new Notice(e.message)} finally {this.saving=false}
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
  activate(key) {
    this.view.contentDOM.focus();
    const from = this.from ?? this.head;
    this.replace(from, this.head, this.plugin.settings[key]);
    this.open(from);
  }
  activationBinding(event) {
    if ((!this.canvasFrame && this.from === null) || !this.plugin.manifest ||
        !this.view.state.selection.main.empty) return;
    // Canvas handles the binding here. A note may receive the same keydown after the global command already opened the menu.
    const modifiers = Keymap.getModifiers(event);
    const manager = this.plugin.app.hotkeyManager;
    for (const [id, , , key] of activationCommands) {
      const command = this.plugin.manifest.id + ":" + id;
      const bindings = manager?.getHotkeys(command) ?? [];
      if (bindings.some(binding =>
        Keymap.compileModifiers(binding.modifiers) === modifiers &&
        (binding.code ? binding.code === event.code :
          binding.key?.toLowerCase() === event.key.toLowerCase())
      )) return key;
    }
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
    const activation = this.activationBinding(e);
    if (activation) {
      eat();
      if (!e.repeat && this.query() !== this.plugin.settings[activation]) this.activate(activation);
      return;
    }
    const modified = e.ctrlKey || e.altKey || e.metaKey;
    if (this.from !== null) {
      this.refresh();
      if (this.from !== null && !modified) {
        const row = this.rows[this.selected];
        if (e.key === "Enter" && (e.repeat || this.deleting)) {
          eat();
          return;
        }
        if (["ArrowRight","ArrowLeft"].includes(e.key) && !e.shiftKey) {
          eat();
          const buttons=Array.from(this.popup.children[this.selected]?.querySelectorAll("button[data-action]") || []);
          const at=buttons.indexOf(this.deleteAction?.button);
          const next=e.key==="ArrowRight" ? Math.min(at+1,buttons.length-1) : at-1;
          this.selectAction(row,buttons[next]);
          return;
        }
        if (this.deleteAction) {
          if (e.key === "Enter" || e.key === "Backspace" || e.key === "Delete") {
            eat();
            if (e.key === "Enter" && !e.repeat) void this.runAction(row,this.deleteAction.action);
            return;
          }
          this.resetDelete();
          if (["Escape", "ArrowLeft", " "].includes(e.key)) { eat(); return; }
        }
        if (!e.shiftKey && (e.key === "ArrowLeft" || e.key === "Delete")) {
          eat();
          return;
        }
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
        if (["ArrowDown", "ArrowUp"].includes(e.key)) {
          eat();
          if (!this.rows.length) return;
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
    this.view.contentDOM.removeEventListener("focus", this.bindInputWindow, true);
    this.listeners.abort();
    this.plugin.menus.delete(this);
  }
}

module.exports = { SnippetMenu, activationCommands };
