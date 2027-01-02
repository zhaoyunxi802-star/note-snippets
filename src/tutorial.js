const { starts, fold } = require("./triggers");
const onboarding = require("./onboarding");
const { Modal, Setting, setIcon } = require("obsidian");
const { EditorView, ViewPlugin } = require("@codemirror/view");
const { indexNote, addToNote } = require("./format");
const { SnippetMenu } = require("./menu");
const { language, t } = require("./language");
const {
  lessons,
  topics,
  challenges,
  matrix,
  integral,
  fraction,
} = require("./lessons");
const {
  library,
  entryKey,
  noteKey,
  localValue,
  recordUse,
} = require("./profiles");

// Only the candidate engine and editor are shared with the vault. Storage and
// every configuration change belong to this disposable exercise.
class PracticeSession {
  constructor(modal, id) {
    this.modal = modal;
    this.app = modal.app;
    this.menus = new Set();
    this.file = { path: "Practice.md" };
    this.sources = new Map([[this.file, true]]);
    this.library = library();
    this.settings = {
      advanced: !!id,
      trigger: "//",
      browseTrigger: "///",
      confirmKey: "both",
      aliasSeparator: "|",
      profiles: [],
      source: this.file.path,
    };
    this.note = "";
    if (!id) this.saveEntry({ alias: "matrix", term: matrix, path: [] });
    if (id === "local" || id === "canvas")
      Object.assign(this.settings, { hereTrigger: "//.", quickOnly: true });
    if (["rank", "pick", "slots"].includes(id))
      for (const name of ["alpha", "beta", "gamma"])
        this.saveEntry({ alias: name, term: "\\" + name, path: [] });
    if (id === "pick") this.settings.keys = { next: "a" };
    if (id === "routes") {
      Object.assign(this.settings, {
        quickOnly: true,
        vaultTrigger: "",
        locationTrigger: "//@",
        hereTrigger: "//.",
      });
      this.samples = [
        {
          path: t("数学/01 第一讲.md", "Math/01 Lecture one.md"),
          aliases: [t("代数", "algebra")],
          body: "\\alpha",
        },
        {
          path: t("数学/02 第二讲.md", "Math/02 Lecture two.md"),
          aliases: [],
          body: "\\beta",
        },
        {
          path: t("物理/第一讲.md", "Physics/Lecture one.md"),
          aliases: [],
          body: "\\gamma",
        },
      ];
      this.saveEntry({ path: [], term: "\\setminus", alias: "set" });
      this.changeLocal({ path: "A.md" }, null, {
        term: "\\theta",
        alias: "th",
      });
    }
    if (id === "reader" || id === "zoom") {
      this.settings.allowPreview = true;
      this.settings.manualZoom = id === "zoom";
      this.saveEntry({ alias: "demo", term: "\\frac{x^2+1}{1+x}", path: [] });
    }
    if (id === "nest") {
      this.saveEntry({ alias: "int", term: integral, path: [] });
      this.saveEntry({ alias: "frac", term: fraction, path: [] });
    }
    this.indexNote();
  }
  indexNote() {
    this.index = indexNote(this.note);
    for (const item of [
      ...this.index.entries,
      ...this.index.headings,
      ...this.index.shortcuts,
    ]) {
      item.source = this.file;
      if (item.body) item.key = entryKey(item);
    }
    for (const source of this.samples || []) {
      this.sources.set(source, true);
      const entry = { source, path: [], body: source.body, alias: "" };
      entry.key = entryKey(entry);
      this.index.entries.push(entry);
    }
  }
  saveEntry(row) {
    this.note = addToNote(this.note, row, language());
    this.indexNote();
  }
  canPromote() {
    return !!this.modal.task?.promote;
  }
  writable() {
    return false;
  }
  canDelete() {
    return false;
  }
  editorFile() {
    return this.owner;
  }
  used(e, path) {
    if (this.modal.topic === "rank") recordUse(this.library, e.key, path);
  }
  changeLocal(owner, entry, row) {
    const all = (this.library.notes[noteKey(owner.path)] ??= []);
    all.push(localValue(row, crypto.randomUUID()));
    this.indexNote();
  }
  promote(row) {
    const key = noteKey(row.source.path);
    const entries = this.library.notes[key] || [];
    this.saveEntry({ path: [], term: row.body, alias: row.entry.alias });
    this.library.notes[key] = entries.filter(
      (e) => e.localId !== row.entry.localId,
    );
  }
  bind(letter) {
    const keys = "asd";
    const items = this.index.entries.map((e) => e.key);
    const beta = items.splice(1, 1)[0];
    items.splice(keys.indexOf(letter), 0, beta);
    this.settings.profiles = [
      {
        id: "symbols",
        name: t("数学符号", "Symbols"),
        trigger: "@@",
        mode: "pick",
        source: "all",
        sort: "fixed",
        keys: { direct: keys },
        slots: items,
      },
    ];
  }
}
class PracticeMenu extends SnippetMenu {
  get popupHost() {
    return this.plugin.modal.results;
  }
  keepFocus(target) {
    return !!target.closest?.(".ns-lab-controls");
  }
  position() {
    const panel = this.popup?.querySelector(".ns-source-panel");
    if (!panel || this.currentPanel === panel) return;
    this.currentPanel = panel;
    this.win.requestAnimationFrame(() => {
      if (!panel.isConnected) return;
      const frame = this.plugin.modal.contentEl,
        footer = frame.querySelector(".practice-actions");
      const box = panel.getBoundingClientRect(),
        area = frame.getBoundingClientRect();
      const end = area.bottom - (footer?.offsetHeight || 0) - 8;
      if (box.bottom > end)
        frame.scrollTop += Math.min(box.top - area.top, box.bottom - end);
    });
  }
  savedNotice() {}
  buildBar() {
    if (
      this.plugin.modal.topic === "pick" ||
      this.plugin.modal.topic === "slots"
    )
      super.buildBar();
  }
  onKey(e) {
    const modal = this.plugin.modal;
    if (!this.ownsKey(e)) return;
    if (e.defaultPrevented || require("./keyboard").imeKey(e)) return;
    const key = e.key;
    const before = this.selected;
    super.onKey(e);
    if (!e.defaultPrevented) return;
    if (
      this.pick &&
      key.toLowerCase() === this.keys?.next?.toLowerCase() &&
      this.selected !== before
    )
      modal.moved = true;
    if (modal.task?.typing && e.key === "Tab" && !e.shiftKey) modal.tabs++;
  }
  async accept(key) {
    const modal = this.plugin.modal;
    const raw = this.query();
    const action = {
      query:
        this.profile && raw != null
          ? (this.profile.trigger || "") + raw.slice(this.prefix.length)
          : raw,
      key,
      settings: this.plugin.settings,
      selected: this.selected,
      pick: this.pick,
      profile: this.profile?.id,
      locations: this.locations,
      sort: this.profile?.sort,
      binding: modal.binding,
      viewMode: this.detail?.mode,
      zoomUsed: this.detail?.zoomUsed,
      moved: modal.moved,
    };
    const row = await super.accept();
    if (row && modal.menu === this) modal.evaluate({ ...action, row });
  }
  runAction(row, action) {
    if (action === "expand") return super.runAction(row, action);
    if (action !== "promote") return;
    const modal = this.plugin.modal;
    if (!modal.task.promote) return;
    this.plugin.promote(row);
    this.close();
    this.replace(0, this.view.state.doc.length, "");
    modal.evaluate({ row, action });
  }
}
function btn(parent, text, run, cls = "") {
  const b = parent.createEl("button", { text, cls, attr: { type: "button" } });
  b.onclick = run;
  return b;
}
function mark(el, name) {
  const icon = el.createSpan({
    cls: "ns-lab-icon",
    attr: { "aria-hidden": "true" },
  });
  setIcon(icon, name);
}
class PracticeModal extends Modal {
  onOpen() {
    this.modalEl.classList.add("note-snippets-practice", "ns-lab");
    this.titleEl.setText(t("入门练习", "Guided practice"));
    this.completed = new Set(this.hostPlugin?.settings.progress.done || []);
    this.basics = lessons(t);
    const order = [
      "rank",
      "pick",
      "slots",
      "nest",
      "local",
      "canvas",
      "routes",
    ];
    this.catalog = topics(t).sort(
      (a, b) => order.indexOf(a[0]) - order.indexOf(b[0]),
    );
    this.basicStage = 0;
    this.basicNote = null;
    if (this.startTrack === "advanced")
      this.startTopic ? this.start(this.startTopic) : this.catalogView();
    else this.start();
  }
  dispose() {
    this.view?.destroy();
    this.view = null;
    this.menu = null;
    this.task = null;
  }
  frame(advanced) {
    this.dispose();
    const el = this.contentEl;
    el.empty();
    el.scrollTop = 0;
    const header = el.createDiv({ cls: "ns-lab-header" });
    const bar = header.createDiv({ cls: "ns-lab-tabs" });
    for (const [adv, label] of [
      [false, t("默认素材笔记", "Default note")],
      [true, t("高级实战", "Advanced")],
    ]) {
      const b = btn(bar, label, () =>
        adv ? this.catalogView() : this.start(),
      );
      if (advanced === adv) b.setAttribute("aria-current", "page");
    }
    header.createEl("small", {
      text: advanced
        ? t("独立示例 · 可跳过设置", "Samples · Optional setup")
        : t(
            "只保存进度和已应用的设置",
            "Progress and applied preferences only",
          ),
    });
    if (this.firstEnable)
      btn(header, t("跳过演示", "Skip demo"), () => this.close());
    return el;
  }
  catalogView() {
    const el = this.frame(true);
    this.session = null;
    this.topic = null;
    el.createEl("h3", {
      text: t("今天想让哪一步更快？", "What would you like to speed up?"),
    });
    el.createDiv({
      cls: "ns-lab-copy",
      text: t(
        "任选一项。无需启用高级功能，也不会改动笔记或排序。",
        "Choose any exercise. No setup, note changes or usage tracking.",
      ),
    });
    const grid = el.createDiv({ cls: "ns-lab-catalog" });
    for (const [id, title, desc, ico] of this.catalog) {
      const group = {
        rank: t("自定义搜索", "Custom search"),
        local: t("临时素材", "Local snippets"),
        routes: t("多笔记搜索", "Multiple notes"),
        reader: t("展开预览", "Preview"),
      }[id];
      if (group) grid.createDiv({ cls: "ns-topic-group", text: group });
      const b = btn(grid, "", () => this.start(id));
      b.dataset.lesson = id;
      const done = this.completed.has(id);
      if (this.hostPlugin?.settings.progress.steps[id])
        b.createEl("small", { text: t("继续", "Resume") });
      if (done) b.addClass("is-done");
      mark(b, done ? "check-circle-2" : ico);
      const info = b.createSpan();
      info.createEl("strong", { text: title });
      info.createDiv({ text: desc });
    }
    el.createDiv({
      cls: "ns-lab-foot",
      text: t(
        "正式使用时，前往「设置 → Note Snippets → 高级功能」。",
        "For everyday use, open Note Snippets → Advanced.",
      ),
    });
  }
  start(id = null) {
    this.topic = id;
    this.steps = id ? challenges(t, id) : this.basics;
    this.stage = id ? 0 : this.basicStage;
    this.session = new PracticeSession(this, id);
    onboarding.restore(this);
    if (!this.hostPlugin && !id && this.basicNote) {
      this.session.note = this.basicNote;
      this.session.indexNote();
    }
    this.draw();
  }
  draw() {
    onboarding.personalize(this);
    const id = this.topic,
      i = this.stage,
      s = this.session;
    const el = this.frame(!!id);
    const task = (this.task = this.steps[i]);
    this.passed = false;
    this.moved = false;
    this.tabs = 0;
    this.binding = "";
    const rollback = JSON.stringify({
      note: s.note,
      settings: s.settings,
      library: s.library,
      resume: this.resume ?? null,
    });
    const progress = el.createDiv({ cls: "ns-lab-progress" });
    progress.createEl("strong", {
      text: id
        ? this.catalog.find((r) => r[0] === id)[1]
        : t("默认素材笔记", "Default note"),
    });
    const meter = progress.createDiv({ cls: "ns-lab-meter" });
    this.steps.forEach((_, j) =>
      meter.createSpan({ cls: j < i ? "done" : j === i ? "now" : "later" }),
    );
    progress.createSpan({ text: i + 1 + " / " + this.steps.length });
    el.createEl("h3", { text: task.title });
    this.detail = el.createDiv({ cls: "ns-lab-copy", text: task.detail });
    s.owner = { path: id === "local" && i === 2 ? "B.md" : "A.md" };
    if (id === "canvas") {
      const canvas = { path: "Demo.canvas" };
      s.owner = {
        path: canvas.path,
        canvas,
        note: i ? { path: "B.md" } : undefined,
      };
      const flow = el.createDiv({ cls: "ns-lab-flow" });
      [t("卡片 A · 文本", "A · Text"), t("卡片 B · 笔记", "B · Note")].forEach(
        (label, j) => {
          if (j) mark(flow, "arrow-right");
          flow.createSpan({ cls: i === j ? "is-here" : "", text: label });
        },
      );
    }
    if (!this.hostPlugin && !id && i === 4) this.drawKeys(el);
    if (id === "pick" && !i) {
      const row = el.createDiv({ cls: "ns-lab-options" });
      row.createSpan({ text: t("下一条", "Move down") });
      for (const key of ["a", "l"]) {
        const b = btn(row, key.toUpperCase(), () => {
          s.settings.keys.next = key;
          this.moved = false;
          for (const child of row.querySelectorAll("button"))
            child.setAttribute("aria-pressed", String(child === b));
          this.menu.close();
          this.showKeys();
          this.fill();
        });
        b.setAttribute("aria-pressed", String(key === s.settings.keys.next));
      }
    }
    if (task.slots) this.slots(el);
    if (task.compare) this.orders(el);
    const controls = el.createDiv({ cls: "ns-lab-controls" });
    const prompt = controls.createDiv({ cls: "ns-lab-query" });
    if (task.commandOnly)
      btn(
        prompt,
        t("搜索素材", "Search snippets"),
        () => {
          this.view.focus();
          this.menu.open(0, this.menu.profileFor("trigger"));
        },
        "ns-lab-command",
      );
    prompt.createEl("code", { text: task.query });
    if (!task.typing) {
      this.fillButton = btn(
        prompt,
        t("填入示例", "Fill example"),
        () => this.fill(),
        "ns-lab-fill",
      );
      this.fillButton.disabled =
        !!task.slots || (!this.hostPlugin && !id && i === 4);
    }
    const host = controls.createDiv({ cls: "practice-editor" });
    this.keys = controls.createDiv({ cls: "ns-lab-buttons" });
    this.results = el.createDiv({ cls: "practice-candidates" });
    this.feedback = el.createDiv({
      cls: "practice-feedback",
      attr: { role: "status", "aria-live": "polite" },
    });
    this.feedback.setText(
      task.slots
        ? t("先选一个字母，再打开面板。", "Choose a letter first.")
        : task.typing
          ? t(
              "可以直接敲键，也可以点上方按键。",
              "Type or use the buttons above.",
            )
          : task.promote
            ? t(
                "候选出现后，点「转通用」。",
                "Click Promote on the matching result.",
              )
            : t(
                "可自己输入，或点「填入示例」后亲手确认。",
                "Type or fill the example, then accept it yourself.",
              ),
    );
    const details = el.createEl("details");
    details.createEl("summary", {
      text: t("查看练习素材", "View practice snippets"),
    });
    this.source = details.createEl("pre");
    this.updateSource();
    const actions = el.createDiv({ cls: "practice-actions" });
    btn(actions, t("重试本步", "Retry step"), () => {
      const { resume, ...state } = JSON.parse(rollback);
      this.resume = resume;
      Object.assign(s, state);
      s.indexNote();
      this.draw();
    });
    if (id) btn(actions, t("练习目录", "All topics"), () => this.catalogView());
    this.next = btn(
      actions,
      i < this.steps.length - 1
        ? t("下一步", "Next")
        : id
          ? t("完成并返回", "Finish topic")
          : t("完成基础练习", "Finish essentials"),
      () => this.advance(),
      "mod-cta",
    );
    this.next.disabled = true;
    this.makeEditor(host);
    this.showKeys();
    if (task.keep) {
      const v = this.view;
      v.dispatch({
        changes: { from: 0, insert: this.resume.text },
        selection: { anchor: this.resume.pos },
      });
      this.menu.trail.positions = this.resume.stops.slice();
      this.menu.trail.i = this.resume.i;
    }
    this.view.focus();
  }
  makeEditor(host) {
    const modal = this;
    this.view = new EditorView({
      parent: host,
      root: host.ownerDocument,
      extensions: [
        EditorView.contentAttributes.of({
          "aria-label": t("练习输入区", "Practice editor"),
        }),
        EditorView.lineWrapping,
        ViewPlugin.fromClass(
          class extends PracticeMenu {
            constructor(view) {
              super(view, modal.session);
              modal.menu = this;
            }
          },
        ),
        EditorView.updateListener.of((u) => {
          if (modal.view !== u.view || !u.docChanged) return;
          if (modal.task?.typing) {
            queueMicrotask(() => {
              if (modal.view === u.view) modal.evaluate({ typing: true });
            });
          }
          if (!u.transactions.some((tr) => tr.isUserEvent("input.paste")))
            return;
          const view = u.view;
          view.dom.ownerDocument.defaultView.requestAnimationFrame(() => {
            if (modal.view !== view || !view.hasFocus) return;
            const line = view.state.doc.lineAt(modal.menu.head);
            const q = line.text.slice(0, modal.menu.head - line.from);
            const start = modal.task.keep
              ? fold(q, !!modal.session.settings.dualTriggers).lastIndexOf("//")
              : 0;
            if (
              start >= 0 &&
              modal.menu.triggers.some((tr) =>
                starts(q.slice(start), tr, modal.session.settings.dualTriggers),
              )
            )
              modal.menu.open(line.from + start);
          });
        }),
      ],
    });
  }
  drawKeys(el) {
    const s = this.session.settings;
    const change = () => {
      this.menu?.close();
      this.fillButton.disabled = s.trigger !== ";;" || s.confirmKey !== "space";
    };
    const row = el.createDiv({ cls: "ns-lab-options" });
    new Setting(row).setName(t("触发符", "Trigger")).addDropdown((d) =>
      d
        .addOption("//", "//")
        .addOption(";;", ";;")
        .setValue(s.trigger)
        .onChange((v) => {
          s.trigger = v;
          change();
        }),
    );
    new Setting(row).setName(t("确认键", "Accept")).addDropdown((d) =>
      d
        .addOption("both", t("回车或空格", "Enter or Space"))
        .addOption("space", t("仅空格", "Space only"))
        .addOption("enter", t("仅回车", "Enter only"))
        .setValue(s.confirmKey)
        .onChange((v) => {
          s.confirmKey = v;
          change();
        }),
    );
  }
  slots(el) {
    const row = el.createDiv({ cls: "ns-lab-options" });
    for (const letter of "asd") {
      const b = btn(row, letter.toUpperCase() + "  +", () => {
        this.binding = letter;
        this.session.bind(letter);
        this.menu.close();
        for (const [j, button] of Array.from(row.children).entries()) {
          const k = "asd"[j];
          button.setAttribute("aria-pressed", String(k === letter));
          button.setText(k.toUpperCase() + (k === letter ? "  β" : "  +"));
        }
        this.fillButton.disabled = false;
        this.feedback.setText(
          t("现在输入 @@，再按 ", "Now type @@ and press ") +
            letter.toUpperCase(),
        );
        this.showKeys();
        this.view.focus();
      });
      b.dataset.bind = letter;
    }
  }
  orders(el) {
    const row = el.createDiv({ cls: "ns-lab-controls ns-lab-options" });
    for (const [sort, label] of [
      ["smart", t("智能排序", "Smart")],
      ["original", t("笔记原序", "Original")],
    ]) {
      const b = btn(row, label, () => {
        this.session.settings.primary = { sort };
        for (const child of row.children)
          child.setAttribute("aria-pressed", String(child === b));
        this.fill();
      });
      b.dataset.sort = sort;
      b.setAttribute("aria-pressed", String(sort === "smart"));
    }
  }
  showKeys() {
    this.keys.empty();
    const keys = this.task.slots
      ? this.binding
        ? [this.binding]
        : []
      : this.topic === "pick" && !this.stage
        ? ["Tab", this.session.settings.keys.next, "Enter"]
        : this.task.keys ||
          (this.task.promote
            ? []
            : [
                this.session.settings.confirmKey === "space" ||
                (!this.hostPlugin && !this.topic && this.stage === 4)
                  ? " "
                  : "Enter",
              ]);
    for (const key of keys) {
      const b = btn(
        this.keys,
        key === " "
          ? t("空格", "Space")
          : ({
              ArrowLeft: "←",
              ArrowRight: "→",
              ArrowUp: "↑",
              ArrowDown: "↓",
            }[key] ?? key.toUpperCase()),
        () => {
          const target = this.menu.pickTarget || this.view.contentDOM;
          target.focus({ preventScroll: true });
          const event = new target.ownerDocument.defaultView.KeyboardEvent(
            "keydown",
            {
              key: key === "Ctrl+Enter" ? "Enter" : key,
              ctrlKey: key === "Ctrl+Enter",
              bubbles: true,
              composed: true,
              cancelable: true,
            },
          );
          if (
            target.dispatchEvent(event) &&
            this.task.typing &&
            key.length === 1
          )
            this.view.dispatch(this.view.state.replaceSelection(key));
        },
      );
      b.dataset.key = key;
      b.onpointerdown = (e) => e.preventDefault();
    }
  }
  fill() {
    if (this.fillButton?.disabled) return;
    const m = this.menu;
    m.close();
    this.view.focus();
    let from = 0;
    if (this.task.keep) {
      m.replace(
        0,
        this.view.state.doc.length,
        this.resume.text,
        this.resume.pos,
      );
      m.trail.positions = this.resume.stops.slice();
      m.trail.i = this.resume.i;
      from = this.resume.pos;
    } else m.trail.clear();
    this.moved = false;
    m.replace(
      from,
      this.task.keep ? from : this.view.state.doc.length,
      this.task.query,
    );
    m.open(from, this.task.commandOnly ? m.profileFor("trigger") : null);
  }
  updateSource() {
    this.source.setText(
      [
        this.session.note,
        ...(this.session.samples || []).map(
          (f) => f.path + " " + f.aliases.join(" ") + " → " + f.body,
        ),
        ...Object.entries(this.session.library.notes)
          .filter(([, a]) => a.length)
          .map(
            ([k, a]) =>
              k.slice(2) +
              "\n" +
              a.map((x) => x.alias + " → " + x.body).join("\n"),
          ),
      ]
        .filter(Boolean)
        .join("\n\n") || t("暂时为空", "Empty"),
    );
  }
  evaluate(a) {
    if (this.passed || !this.task) return;
    const text = this.view.state.doc.toString();
    this.updateSource();
    if (this.task.typing && !a.typing) return;
    const ok = this.task.check({ ...a, tabs: this.tabs, text });
    if (!ok) {
      if (!a.typing)
        this.feedback.setText(
          this.task.promote
            ? t(
                "重新搜索 th，点击「转通用」。",
                "Search th again and click Promote.",
              )
            : this.task.slots
              ? t(
                  "先打开面板，再按你给 β 绑定的字母。",
                  "Open the panel and press your key for β.",
                )
              : t(
                  "还差一步。可点重试，再按提示操作。",
                  "Try again and follow the prompt above.",
                ),
        );
      return;
    }
    this.passed = true;
    this.next.disabled = false;
    this.feedback.addClass("is-done");
    this.feedback.setText("✓  " + this.task.win);
    this.resume = {
      text,
      pos: this.menu.head,
      stops: this.menu.trail.positions.slice(),
      i: this.menu.trail.i,
    };
    onboarding.offer(this);
    this.feedback.scrollIntoView({ block: "nearest" });
    if (this.topic && this.stage === this.steps.length - 1)
      this.completed.add(this.topic);
  }
  advance() {
    if (!this.passed) return;
    this.stage++;
    onboarding.checkpoint(this);
    if (this.stage < this.steps.length) {
      if (!this.topic) {
        this.basicStage = this.stage;
        this.basicNote = this.session.note;
      }
      this.draw();
      return;
    }
    if (this.topic) return this.catalogView();
    this.basicStage = 0;
    this.basicNote = null;
    const el = this.frame(false);
    mark(el, "check-circle-2");
    el.createEl("h3", { text: t("基础练习完成", "Essentials complete") });
    el.createDiv({
      cls: "ns-lab-copy",
      text: t(
        "可在「默认素材笔记」选择或新建笔记。已应用的设置会保留，练习内容不会写入笔记。",
        "Choose a note under Default note. Applied preferences are saved, practice text is discarded.",
      ),
    });
    const row = el.createDiv({ cls: "practice-actions" });
    btn(row, t("看看高级练习", "Explore advanced"), () => this.catalogView());
    btn(row, t("完成", "Done"), () => this.close(), "mod-cta");
  }
  onClose() {
    this.dispose();
    this.session = null;
    this.contentEl.empty();
    this.afterClose?.();
  }
}
module.exports = { PracticeModal, PracticeSession };
