const { JSDOM } = require("jsdom"),
  assert = require("node:assert/strict");
const dom = new JSDOM("<body><div id='host'></div>", {
  pretendToBeVisual: true,
});
const win = dom.window;
Object.defineProperty(win.navigator, "platform", { value: "Win32" });
for (const key of [
  "document",
  "window",
  "Window",
  "HTMLElement",
  "Element",
  "Node",
  "MutationObserver",
  "DOMRect",
  "getComputedStyle",
  "requestAnimationFrame",
  "cancelAnimationFrame",
])
  global[key] = win[key];
win.HTMLElement.prototype.scrollIntoView = function () {};
win.Range.prototype.getClientRects = () => [];
win.Range.prototype.getBoundingClientRect = () => new DOMRect(1, 3, 10, 14);
win.IntersectionObserver = class {
  unobserve() {}
  observe() {}
  disconnect() {}
};
const { EditorView, ViewPlugin } = require("@codemirror/view");
const Module = require("module"),
  orig = Module._load;
Module._load = function (id, ...args) {
  if (id === "@codemirror/view") return { EditorView, ViewPlugin };
  if (id === "obsidian")
    return {
      MarkdownRenderer: {
        async render(app, body, el) {
          el.textContent = body;
        },
      },
      Modal: class {
        open() {
          this.contentEl = document.body.createDiv();
          this.onOpen();
        }
        setTitle(label) {
          this.title = label;
        }
        close() {
          this.onClose();
          this.contentEl.remove();
        }
      },
      setIcon() {},
      Setting: class {
        constructor(parent) {
          this.parent = parent;
        }
        setName() {
          return this;
        }
        addDropdown(cb) {
          const el = this.parent.createEl("select");
          cb({
            addOption(k, v) {
              el.add(new win.Option(v, k));
              return this;
            },
            setValue(v) {
              el.value = v;
              return this;
            },
            onChange(fn) {
              el.onchange = () => fn(el.value);
              return this;
            },
          });
          return this;
        }
      },
      Plugin: class {},
      PluginSettingTab: class {},
      FuzzySuggestModal: class {},
      Notice: class {
        constructor(box) {
          if (box?.nodeType === 11) {
            this.box = document.body.createDiv();
            this.box.append(box);
          }
        }
        hide() {
          this.box?.remove();
        }
      },
      Component: class {
        load() {}
        unload() {}
      },
      getLanguage: () => process.env.LAB_LANG || "zh",
    };
  return orig.call(this, id, ...args);
};
require.extensions[".md"] = (mod, file) => (mod.exports = "");
const el = win.HTMLElement.prototype;
el.addClass = function (...names) {
  this.classList.add(...names);
};
el.setText = function (text) {
  this.textContent = text;
};
el.empty = function () {
  this.replaceChildren();
};
el.createEl = function (kind, opt = {}) {
  const n = document.createElement(kind);
  if (opt.text) n.textContent = opt.text;
  if (opt.cls) n.className = opt.cls;
  for (const [k, v] of Object.entries(opt.attr || {})) n.setAttribute(k, v);
  this.appendChild(n);
  return n;
};
el.createSpan = function (opt) {
  return this.createEl("span", opt);
};
el.createDiv = function (opt) {
  return this.createEl("div", opt);
};
const { notifyUpgrade, showUpdates } = require("../src/updates");
const { PracticeModal } = require("../src/tutorial");
const modal = new PracticeModal();
modal.modalEl = document.body.createDiv();
modal.titleEl = modal.modalEl.createDiv();
modal.contentEl = modal.modalEl.createDiv();
const button = (q) => modal.contentEl.querySelector(q);
const wait = () => new Promise((r) => setTimeout(r, 10));
async function key(k) {
  const node = modal.menu.pickTarget || modal.view.contentDOM;
  const e = new win.KeyboardEvent("keydown", {
    key: k.replace(/^(Alt|Ctrl)\+/, ""),
    ctrlKey: k.startsWith("Ctrl+"),
    altKey: k.startsWith("Alt+"),
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  if (node.dispatchEvent(e) && k.length === 1)
    modal.view.dispatch(modal.view.state.replaceSelection(k));
  await wait();
}
function complete() {
  assert.ok(
    modal.passed,
    modal.task.title +
      " / " +
      modal.feedback.textContent +
      " / " +
      modal.view.state.doc.toString(),
  );
  assert.equal(modal.next.disabled, false);
  modal.next.click();
}
async function fill() {
  assert.equal(modal.fillButton.disabled, false);
  modal.fillButton.click();
  await wait();
  assert.ok(modal.menu.rows.length, modal.task.title + " shows no results");
}
const { editConflict } = require("../src/resolve");
async function run() {
  const settings = require("../src/config").migrate(
    {
      trigger: "--",
      browseTrigger: "---",
      dualTriggers: true,
      profiles: [{ id: "math", name: "Math", trigger: ";;" }],
    },
    "dev",
  );
  const mock = {
    settings,
    otherSettings: () => null,
    replaceConfig: async (next) => {
      mock.settings = next;
    },
  };
  const tab = { plugin: mock, display() {} };
  const conflict = () =>
    editConflict(tab, { ...settings, browseTrigger: "；；" });
  assert(conflict());
  let dialog = document.querySelector(".ns-resolve");
  assert(dialog.querySelector(".mod-cta").disabled);
  assert(dialog.textContent.includes("Math"));
  dialog.querySelector(".ns-update-actions button").click();
  assert.equal(mock.settings, settings);
  assert(conflict());
  dialog = document.querySelector(".ns-resolve");
  const field = dialog.querySelectorAll("input")[1];
  field.value = "++";
  field.oninput();
  assert.equal(dialog.querySelectorAll('[aria-invalid="true"]').length, 0);
  assert(!dialog.querySelector(".mod-cta").disabled);
  await dialog.querySelector(".mod-cta").onclick();
  assert.equal(mock.settings.browseTrigger, "；；");
  assert.equal(mock.settings.profiles[0].trigger, "++");
  assert.equal(settings.profiles[0].trigger, ";;");
  console.log("Conflict modal cancellation, editing and atomic save OK");
  const restore = [],
    calls = [],
    host = {
      app: {},
      manifest: require("../manifest.json"),
      settings: { advanced: true },
      register: (f) => restore.push(f),
      settingsTab: { containerEl: document.body, show: (id) => calls.push(id) },
      openPractice: (...args) => calls.push(args),
    };
  assert(!notifyUpgrade(host, host.manifest.version));
  assert(notifyUpgrade(host, "1.3.2"));
  document.querySelector(".ns-update-link").click();
  assert(host.updatePreview.title.includes(host.manifest.version));
  assert(
    host.updatePreview.title.startsWith(
      process.env.LAB_LANG === "en" ? "What’s new" : "更新预览",
    ),
  );
  const history = [
    ...document.querySelectorAll(".ns-updates .ns-release h4 span"),
  ].map((n) => n.textContent);
  assert.deepEqual(history, [
    "1.3.2",
    "1.3.1",
    "1.3.0",
    "1.2.7",
    "1.2.3",
    "1.2.0",
  ]);
  const jump = document.querySelector(".ns-history-nav select");
  assert.equal(jump.options.length, history.length + 1);
  jump.value = "1.2.0";
  jump.onchange();
  assert.equal(jump.value, "");
  assert.equal(
    document.querySelector(".ns-history-hit h4 span").textContent,
    "1.2.0",
  );
  document.querySelector(".ns-history-nav button").click();
  assert.equal(host.updatePreview.contentEl.scrollTop, 0);
  assert.deepEqual(
    [...document.querySelectorAll(".ns-update-actions [data-command]")].map(
      (button) => button.dataset.command,
    ),
    ["candidate-edit", "candidate-bind"],
  );
  document.querySelector(".ns-update-actions button.mod-cta").click();
  assert.equal(host.updatePreview, null);
  showUpdates(host);
  document.querySelector(".ns-update-actions button:last-child").click();
  assert.deepEqual(calls, ["typing", ["advanced", "pick"]]);
  host.settings.advanced = false;
  showUpdates(host);
  assert.equal(
    document.querySelectorAll(".ns-update-actions button:not([data-command])").length,
    1,
  );
  host.updatePreview.close();
  for (const cleanup of restore) cleanup();
  console.log(
    "Upgrade notice, history, settings, practice and manual reopening OK",
  );
  {
    const { BindModal } = require("../src/bind-slot");
    const { migrate } = require("../src/config");
    const entry = { body: "alpha", key: "a" };
    const sandbox = {
      app: {},
      settings: migrate({ advanced: true }, "test"),
      index: { entries: [entry] },
      replaceConfig: async (s) => {
        sandbox.settings = s;
      },
    };
    const dialog = () => {
      const d = new BindModal(sandbox, entry, () => {});
      d.modalEl = document.body.createDiv();
      d.contentEl = d.modalEl.createDiv();
      d.setTitle = () => {};
      d.close = () => d.modalEl.remove();
      d.onOpen();
      return d;
    };
    const hit = (el, key, opts = {}) =>
      el.dispatchEvent(
        new win.KeyboardEvent("keydown", {
          key,
          bubbles: true,
          cancelable: true,
          ...opts,
        }),
      );
    let d = dialog(),
      field = d.contentEl.querySelector("[data-slot]");
    assert.equal(document.activeElement, field);
    field.value = "a";
    hit(field, "Enter", { isComposing: true });
    assert.equal(sandbox.settings.profiles.length, 0);
    hit(field, "Enter");
    await wait();
    assert.equal(sandbox.settings.profiles[0].trigger, ";;");
    sandbox.settings.compactEditor = true;
    d = dialog();
    field = d.contentEl.querySelector("[data-slot]");
    hit(field, "ArrowDown");
    assert.equal(d.contentEl.querySelector("select").value, "");
    field.value = "%% b";
    hit(field, "Enter");
    await wait();
    assert.equal(sandbox.settings.profiles[1].trigger, "%%");
    d = dialog();
    field = d.contentEl.querySelector("[data-slot]");
    hit(field, "Escape");
    assert(!field.isConnected);
    console.log(
      "Keyboard binding, compact entry, profile selection, IME and cancel OK",
    );
  }
  modal.onOpen();
  for (let i = 0; i < 5; i++) {
    if (i === 4) {
      for (const [j, v] of [";;", "space"].entries()) {
        const ctl = modal.contentEl.querySelectorAll("select")[j];
        ctl.value = v;
        ctl.dispatchEvent(new win.Event("change"));
      }
    }
    await fill();
    if (i === 0) {
      assert(!modal.menu.popup.querySelector("[data-action=expand]"));
    }
    await key(i === 4 ? " " : "Enter");
    complete();
  }
  console.log("Basic 5 OK");
  for (const lesson of ["reader", "zoom"]) {
    modal.start(lesson);
    await fill();
    await key("ArrowRight");
    await key("Enter");
    assert(modal.menu.detail);
    if (lesson === "reader") {
      await key("Tab");
      assert.equal(modal.menu.detail.mode, "source");
      assert(!modal.menu.detail.controls.larger);
    } else modal.menu.detail.controls.larger.click();
    await key("Enter");
    complete();
  }
  console.log("Preview & zoom guided exercises OK");
  modal.start("routes");
  for (let i = 0; i < 5; i++) {
    await fill();
    for (const k of modal.task.keys ?? ["Enter"]) await key(k);
    complete();
  }
  console.log("Scopes, alias, directory and local practice OK");
  modal.catalogView();
  for (const id of ["local", "canvas", "rank", "pick", "slots", "nest"]) {
    button('[data-lesson="' + id + '"]').click();
    const count = modal.steps.length;
    for (let i = 0; i < count; i++) {
      if (id === "slots") button('[data-bind="s"]').click();
      if (modal.task.typing) {
        for (const k of ["1", "Tab", "2", "Tab", "x"]) await key(k);
      } else {
        await fill();
        if (id === "rank" && i === 1) {
          button('[data-sort="original"]').click();
          assert.equal(modal.menu.rows[0].body, "\\alpha");
          button('[data-sort="smart"]').click();
          assert.equal(modal.menu.rows[0].body, "\\gamma");
        }
        if (modal.task.promote) button('[data-action="promote"]').click();
        else if (id === "slots") await key("s");
        else if (id === "pick" && i === 0) {
          await key("Tab");
          await key("a");
          await key("Enter");
        } else await key("Enter");
      }
      complete();
    }
    console.log(id + " OK");
  }
  assert.equal(modal.completed.size, 9);
  modal.start("slots");
  button('[data-bind="a"]').click();
  await fill();
  await key("Enter");
  assert.equal(modal.passed, false);
  modal.start("local");
  await fill();
  await key("Enter");
  complete();
  modal.start("local");
  assert.deepEqual(modal.session.library.notes, {});
  modal.start("nest");
  await fill();
  await key("Enter");
  complete();
  await fill();
  await key("Enter");
  complete();
  for (const b of modal.keys.children) {
    b.click();
    await wait();
  }
  assert.ok(modal.passed);
  modal.start("nest");
  for (const s of ["//int", "//frac"]) {
    for (const k of s) await key(k);
    await key("Enter");
    complete();
  }
  await key("9");
  button(".practice-actions button").click();
  assert.equal(modal.stage, 2);
  assert.equal(modal.view.state.doc.toString(), "\\int_0^1 \\frac{}{}\\,d");
  for (const k of ["1", "Tab", "2", "Tab", "x"]) await key(k);
  complete();
  modal.start("pick");
  modal.contentEl.querySelectorAll(".ns-lab-options button")[1].click();
  for (const k of ["Tab", "l", "Enter"]) await key(k);
  complete();
  for (const k of "//alpha") await key(k);
  await key("Enter");
  complete();
  modal.start();
  for (const k of "//matrix") await key(k);
  await key("Enter");
  complete();
  const { migrate } = require("../src/config");
  const p = (modal.hostPlugin = {
    settings: migrate({ trigger: ";;", browseTrigger: ";;;" }, "beta"),
    otherSettings: () => null,
    replaceConfig: async (next) => {
      p.settings = next;
    },
    scheduleSave() {},
    index: {
      entries: [{ key: "abc", body: "abc", source: { path: "sample.md" } }],
    },
  });
  modal.start();
  assert.equal(modal.task.query, ";;matrix");
  await fill();
  await key("Enter");
  const opts = modal.contentEl.querySelectorAll(".ns-custom input");
  assert.equal(opts.length, 2);
  opts[0].value = "bad key";
  button(".ns-custom button.mod-cta").click();
  await wait();
  assert.equal(modal.stage, 0);
  opts[0].value = "//";
  opts[1].value = "///";
  modal.contentEl.querySelectorAll(".ns-custom select")[0].value = "both";
  modal.contentEl.querySelectorAll(".ns-custom select")[1].value = "space";
  button(".ns-custom button.mod-cta").click();
  await wait();
  assert.equal(p.settings.trigger, "//");
  assert.equal(p.settings.dualTriggers, true);
  assert.equal(modal.stage, 1);
  await fill();
  await key(" ");
  button(".ns-custom input").value = ":";
  button(".ns-custom button.mod-cta").click();
  await wait();
  assert.ok(modal.task.query.includes(":"));
  await fill();
  await key(" ");
  complete();
  modal.start();
  assert.equal(modal.stage, 3);
  await fill();
  await key(" ");
  complete();
  await fill();
  await key(" ");
  complete();
  assert.equal(p.settings.progress.basicDone, true);
  modal.start();
  for (const k of "／/matrix") await key(k);
  await key(" ");
  assert.equal(button(".ns-custom"), null);
  p.settings.advanced = true;
  p.settings.modules = { custom: true, local: true, multi: true };
  modal.start("local");
  await fill();
  await key("Enter");
  button(".ns-custom .ns-link").click();
  await wait();
  assert.equal(modal.stage, 1);
  assert.equal(p.settings.localTrigger, "");
  modal.start("local");
  await fill();
  button('[data-action="promote"]').click();
  complete();
  modal.start("local");
  assert.equal(modal.stage, 2);
  await fill();
  await key("Enter");
  complete();
  for (const topic of ["canvas", "rank", "pick", "slots", "nest"]) {
    modal.start(topic);
    const n = modal.steps.length;
    for (let j = 0; j < n; j++) {
      modal.start(topic);
      assert.equal(modal.stage, j);
      if (topic === "slots") button('[data-bind="s"]').click();
      if (modal.task.typing)
        for (const k of ["1", "Tab", "2", "Tab", "x"]) await key(k);
      else {
        await fill();
        if (topic === "pick" && !j) {
          await key("Tab");
          await key("a");
        }
        await key(topic === "slots" ? "s" : "Enter");
      }
      assert.ok(modal.passed, topic + " " + j);
      if (button(".ns-custom button.mod-cta")) {
        if (topic === "slots") button(".ns-custom select").value = "0";
        button(".ns-custom button.mod-cta").click();
        await wait();
      } else complete();
    }
  }
  assert.equal(p.settings.progress.done.length, 6);
  modal.start("routes");
  for (let i = 0; i < 5; i++) {
    await fill();
    for (const k of modal.task.keys ?? ["Enter"]) await key(k);
    assert.ok(modal.passed);
    if (button(".ns-custom")) {
      assert.equal(i, 0);
      button(".ns-custom .mod-cta").click();
      await wait();
    } else complete();
    if (i === 1) {
      modal.start("routes");
      assert.equal(modal.stage, 2);
    }
  }
  assert.equal(p.settings.vaultTrigger, "");
  assert.equal(p.settings.locationTrigger, "//@");
  assert.equal(p.settings.progress.done.length, 7);
  assert.equal(p.settings.profiles.length, 1);
  assert.equal(p.settings.keys.next, "a");
  assert.equal(p.settings.primary.sort, "smart");
  assert.deepEqual(p.settings.library.notes, {});
  p.settings = migrate(
    {
      trigger: "",
      browseTrigger: "",
      progress: { choices: { input: "applied", separator: "skipped" } },
    },
    "v4",
  );
  modal.start();
  assert.equal(modal.task.query, "matrix");
  button(".ns-lab-command").click();
  for (const k of "matrix") await key(k);
  await key("Enter");
  complete();
  for (let i = 1; i < 5; i++) {
    await fill();
    await key("Enter");
    complete();
  }
  assert.equal(p.settings.trigger, "");
  assert.equal(p.settings.progress.basicDone, true);
  console.log("Command-only practice OK");
  console.log(
    "Guided preferences, skip, conflict, apply, resume all topics OK",
  );
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    modal.onClose();
    win.close();
  });
