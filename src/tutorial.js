const { Modal, Setting } = require("obsidian");
const { EditorView, ViewPlugin } = require("@codemirror/view");
const { indexNote, addToNote } = require("./format");
const { SnippetMenu } = require("./menu");
const { language, t } = require("./language");

const { matrix, lessons } = require("./lessons");

// The practice editor uses the live suggestion menu with an in-memory note.
class PracticeMenu extends SnippetMenu {
  get popupHost() {
    return this.plugin.modal.results;
  }
  position() {} // Candidates stay beside the exercise, including on small screens.
  savedNotice() {} // The exercise reports the result in its own status region.
  async accept(key) {
    const query = this.query();
    const row = await super.accept();
    if (row && this.plugin.modal.menu === this)
      this.plugin.modal.evaluate({
        row,
        query,
        key,
        settings: this.plugin.settings,
      });
  }
}

class PracticeModal extends Modal {
  onOpen() {
    this.modalEl.addClass("note-snippets-practice");
    this.titleEl.setText(t("常用素材入门练习", "Guided snippet practice"));
    this.steps = lessons(t);
    this.stage = 0;
    this.note = addToNote(
      "",
      { path: [], alias: "matrix", term: matrix },
      language(),
    );
    this.session = {
      app: this.app,
      modal: this,
      menus: new Set(),
      sources: new Map([["practice", true]]),
      settings: {
        trigger: "//",
        browseTrigger: "///",
        aliasSeparator: "|",
        confirmKey: "both",
      },
      saveEntry: (row) => {
        this.note = addToNote(this.note, row, language());
        this.reindex();
        this.source.textContent = this.note;
      },
    };
    this.draw();
  }
  reindex() {
    this.session.index = indexNote(this.note);
    // Markdown previews resolve embeds relative to their source path.
    for (const row of this.session.index.entries) row.source = { path: "" };
  }
  draw() {
    this.view?.destroy();
    this.menu = null;
    const el = this.contentEl;
    el.empty();
    const task = this.steps[this.stage];
    this.checkpoint = this.note;
    this.passed = false;
    this.reindex();
    el.createDiv({
      cls: "practice-progress",
      text:
        t("练习 ", "Exercise ") + (this.stage + 1) + " / " + this.steps.length,
    });
    el.createEl("h3", { text: task.title });
    el.createEl("p", { text: task.detail });
    if (this.stage === this.steps.length - 1) this.drawKeys(el);
    el.createEl("code", { cls: "practice-query", text: task.query });
    const host = el.createDiv({ cls: "practice-editor" });
    this.results = el.createDiv({ cls: "practice-candidates" });
    this.feedback = el.createDiv({
      cls: "practice-feedback",
      attr: { role: "status" },
    });
    const details = el.createEl("details");
    details.createEl("summary", {
      text: t("查看练习素材笔记", "View practice note"),
    });
    this.source = details.createEl("pre", { text: this.note });
    const actions = el.createDiv({ cls: "practice-actions" });
    const reset = actions.createEl("button", {
      text: t("重试本步", "Retry exercise"),
    });
    reset.onclick = () => {
      this.note = this.checkpoint;
      this.draw();
    };
    this.next = actions.createEl("button", {
      cls: "mod-cta",
      text:
        this.stage === this.steps.length - 1
          ? t("完成", "Finish")
          : t("下一步", "Next"),
    });
    this.next.disabled = true;
    this.next.onclick = () => {
      if (!this.passed) return;
      if (++this.stage === this.steps.length) this.close();
      else this.draw();
    };
    el.createEl("small", {
      text: t(
        "练习使用临时笔记和独立设置，关闭后自动清空。",
        "The practice note and its settings are discarded when you close this window.",
      ),
    });
    const modal = this;
    this.view = new EditorView({
      parent: host,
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
        EditorView.updateListener.of((update) => {
          if (!update.transactions.some((tr) => tr.isUserEvent("input.paste")))
            return;
          const view = update.view;
          view.dom.ownerDocument.defaultView.requestAnimationFrame(() => {
            if (this.view !== view || !view.hasFocus) return;
            const line = view.state.doc.lineAt(this.menu.head);
            if (this.menu.triggers.some((tr) => line.text.startsWith(tr)))
              this.menu.open(line.from);
          });
        }),
      ],
    });
    this.view.focus();
  }
  drawKeys(el) {
    const s = this.session.settings;
    new Setting(el)
      .setName(t("练习触发符", "Practice trigger"))
      .addDropdown((d) =>
        d
          .addOption("//", "//")
          .addOption(";;", ";;")
          .setValue(s.trigger)
          .onChange((v) => {
            s.trigger = v;
            this.menu?.close();
          }),
      );
    new Setting(el)
      .setName(t("练习确认键", "Practice confirmation key"))
      .addDropdown((d) =>
        d
          .addOption("both", t("回车或空格", "Enter or Space"))
          .addOption("space", t("仅空格", "Space only"))
          .addOption("enter", t("仅回车", "Enter only"))
          .setValue(s.confirmKey)
          .onChange((v) => {
            s.confirmKey = v;
            this.menu?.close();
          }),
      );
  }
  evaluate(action) {
    if (this.passed) return;
    this.passed = this.steps[this.stage].check(action);
    this.next.disabled = !this.passed;
    this.feedback.textContent = this.passed
      ? this.steps[this.stage].win
      : t(
          "这次操作已执行。点「重试本步」恢复练习，再按上方提示试一次。",
          "Action performed. Use Retry exercise to restore this step and try the instructions again.",
        );
  }
  onClose() {
    this.view?.destroy();
    this.view = null;
    this.menu = null;
    this.contentEl.empty();
    this.afterClose?.();
  }
}

module.exports = { PracticeModal };
