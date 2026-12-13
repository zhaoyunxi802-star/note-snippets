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
      Modal: class {},
      Plugin: class {},
      PluginSettingTab: class {},
      FuzzySuggestModal: class {},
      Notice: class {},
      Component: class {
        load() {}
        unload() {}
      },
      getLanguage: () => "zh",
    };
  return orig.call(this, id, ...args);
};
require.extensions[".md"] = (mod, file) => (mod.exports = "");
const { SnippetMenu } = require("../src/menu");
const Plugin = require("../src/main");
const { indexNote } = require("../src/format");
const {
  library,
  entryKey,
  noteKey,
  localEntries,
  baseKeys,
} = require("../src/profiles");
const f = { path: "templates.md" };
const owner = { path: "doc.md" };
const plugin = new Plugin();
const index = indexNote(
  "| 素材别名 | 插入内容 |\n|---|---|\n|int|\\int_{$0}^{$1} $2\\,d$3|\n|fr|\\frac{$0}{$1}|\n|abs|\\lvert $0\\rvert $1|\n# 字母\n|素材别名|插入内容|\n|---|---|\n|@a|\\alpha|",
);
for (const e of [...index.entries, ...index.headings]) {
  e.source = f;
  if (e.body) e.key = entryKey(e);
}
const lib = library();
const cfg = {
  trigger: "--",
  browseTrigger: "---",
  confirmKey: "both",
  characterTriggers: true,
  aliasSeparator: "|",
  source: f.path,
  library: lib,
  profiles: [
    {
      id: "p1",
      trigger: ";;",
      sort: "fixed",
      source: "all",
      mode: "pick",
      keys: { ...baseKeys, direct: "as" },
      slots: [index.entries[3].key, index.entries[0].key],
    },
    { id: "p2", trigger: "--.", sort: "recent", source: "local", mode: "pick" },
    {
      id: "p3",
      trigger: "!!",
      sort: "original",
      source: "all",
      mode: "pick",
      keys: { ...baseKeys, next: "a", prev: "q" },
    },
    { id: "p4", trigger: "", sort: "original", source: "all", mode: "pick" },
  ],
};
let saved;
Object.assign(plugin, {
  app: { vault: { getFileByPath: (p) => (p === owner.path ? owner : f) } },
  index,
  library: lib,
  settings: cfg,
  menus: new Set(),
  sources: new Map([[f, { indexed: index }]]),
  editorFile: () => owner,
  pendingWrite: Promise.resolve(),
  saveData: async (d) => {
    saved = structuredClone(d);
  },
});
let menu;
const editor = new EditorView({
  parent: document.querySelector("#host"),
  extensions: [
    ViewPlugin.fromClass(
      class extends SnippetMenu {
        constructor(view) {
          super(view, plugin);
          menu = this;
          plugin.menus.add(this);
        }
        position() {}
      },
    ),
  ],
});
editor.focus();
function key(k, opt = {}) {
  const e = new win.KeyboardEvent("keydown", {
    key: k,
    bubbles: true,
    cancelable: true,
    composed: true,
    ...opt,
  });
  (menu.pickTarget || editor.contentDOM).dispatchEvent(e);
  if (!e.defaultPrevented && k.length === 1 && !opt.isComposing)
    editor.dispatch(editor.state.replaceSelection(k));
  return e.defaultPrevented;
}
function type(s) {
  for (const c of s) key(c);
}
function value() {
  return editor.state.doc.toString();
}
function reset() {
  menu.close();
  menu.trail.clear();
  editor.dispatch({
    changes: { from: 0, to: editor.state.doc.length, insert: "" },
    selection: { anchor: 0 },
  });
}
(async () => {
  type("--int");
  key("Enter");
  type("0");
  key("Tab");
  type("1");
  key("Tab");
  type("--fr");
  key("Enter");
  type("x");
  key("Tab");
  type("2");
  key("Tab");
  type("t");
  assert.equal(value(), "\\int_{0}^{1} \\frac{x}{2}\\,dt");
  key("Tab", { shiftKey: true });
  assert.equal(menu.head, value().indexOf("2"));
  console.log("nested and reverse OK");
  reset();
  type("--abs");
  key("Enter");
  type("--fr");
  key("Escape");
  type("x");
  key("Tab");
  type("+");
  assert.equal(value(), "\\lvert x\\rvert +");
  reset();
  type(";;a");
  assert.equal(value(), "\\alpha");
  type("a");
  assert.equal(value(), "\\alphaa");
  reset();
  type("!!");
  key("a");
  assert.equal(menu.selected, 1);
  assert.equal(value(), "!!");
  key("q");
  assert.equal(menu.selected, 0);
  key("Tab");
  type("abs");
  key("Enter");
  assert.equal(value(), "\\lvert \\rvert ");
  reset();
  type("---");
  assert.equal(menu.profile.id, "browse");
  key("Enter");
  assert.equal(menu.rows[0].body, "\\alpha");
  reset();
  type("--");
  key("ArrowRight");
  assert.equal(menu.deleteAction.action, "delete");
  key("ArrowRight");
  assert.equal(menu.deleteAction.action, "edit");
  key("ArrowLeft");
  key("Escape");
  assert(!menu.deleteAction);
  assert.equal(value(), "--");
  key("Escape");
  console.log("shortcuts and actions OK");
  reset();
  menu.activate("p4");
  assert.equal(value(), "");
  key("1");
  assert(value().includes("int"));
  reset();
  await plugin.changeLocal(owner, null, { term: "TEST", alias: "a" });
  assert.equal(saved.library.notes[noteKey(owner.path)].length, 1);
  type("--.");
  assert.equal(menu.profile.id, "p2");
  key("1");
  assert.equal(value(), "TEST");
  reset();
  type("--.");
  const row = menu.rows[0];
  await plugin.editSnippet(row, { term: "CHANGED", alias: "b" });
  menu.refresh();
  assert.equal(menu.rows[0].body, "CHANGED");
  await assert.rejects(() => plugin.deleteEntry(row));
  await plugin.deleteEntry(menu.rows[0]);
  menu.refresh();
  assert.equal(menu.rows.length, 0);
  console.log("isolated capture/edit/delete OK");
  reset();
  type("--");
  assert.equal(key("a", { isComposing: true }), false);
  assert.equal(value(), "--");
  reset();
  type("--");
  menu.switchProfile("p3");
  assert.equal(menu.profile.id, "p3");
  assert.equal(value(), "!!");
  reset();
  cfg.trigger = "//";
  cfg.browseTrigger = "///";
  type("//abs");
  key("Enter");
  assert.equal(value(), "\\lvert \\rvert ");
  console.log("IME, profile switch, slash OK");
  reset();
  cfg.trigger = "";
  type("//");
  assert.equal(menu.from, null);
  key("/");
  assert.equal(menu.profile.id, "browse");
  reset();
  cfg.browseTrigger = "";
  type("///");
  assert.equal(menu.from, null);
  menu.activate("trigger");
  assert.equal(value(), "///");
  type("abs");
  key("Enter");
  assert.equal(value(), "///\\lvert \\rvert ");
  reset();
  menu.activate("browseTrigger");
  assert.equal(value(), "");
  key("Enter");
  assert.equal(value(), "字母/");
  key("Enter");
  assert.equal(value(), "\\alpha");
  reset();
  cfg.trigger = "//";
  type("///");
  assert.equal(menu.profile.id, "search");
  cfg.browseTrigger = "///";
  console.log("Empty search/browse triggers and command routes OK");
  reset();
  type("／／");
  assert.equal(menu.from, null);
  cfg.dualTriggers = true;
  reset();
  type("/／abs");
  key("Enter");
  assert.equal(value(), "\\lvert \\rvert ");
  reset();
  type("／／/");
  key("Enter");
  assert.equal(value(), "／／/字母/");
  reset();
  type(";；");
  assert.equal(menu.profile.id, "p1");
  key("a");
  assert.equal(value(), "\\alpha");
  reset();
  const savedProfiles = cfg.profiles;
  cfg.profiles = [];
  cfg.trigger = "；；";
  cfg.browseTrigger = "；；；";
  cfg.localTrigger = ";;+";
  type("；;＋中文；Ａ|别名！");
  menu.refresh();
  assert.equal(menu.profile.id, "localSave");
  assert.equal(menu.rows[0].term, "中文；Ａ");
  assert.equal(menu.rows[0].alias, "别名！");
  reset();
  const commit = (s, userEvent = "input.type.compose") =>
    editor.dispatch({ ...editor.state.replaceSelection(s), userEvent });
  const composition = (name, data) =>
    editor.contentDOM.dispatchEvent(
      new win.CompositionEvent(name, { data, bubbles: true }),
    );
  const tick = () => new Promise((r) => setTimeout(r, 30));
  composition("compositionstart", "");
  commit("；；");
  await Promise.resolve();
  assert.equal(menu.from, null);
  composition("compositionend", "；；");
  await tick();
  assert.equal(menu.profile?.id, "search");
  reset();
  commit(";；;");
  await tick();
  assert.equal(menu.profile?.id, "browse");
  reset();
  type("；");
  commit(";abs");
  await tick();
  key("Enter");
  assert.equal(value(), "\\lvert \\rvert ");
  reset();
  commit(";;abs");
  await tick();
  key("Enter");
  assert.equal(value(), "\\lvert \\rvert ");
  reset();
  commit("；；", "input.paste");
  await tick();
  assert.equal(menu.from, null);
  reset();
  cfg.characterTriggers = false;
  commit("；；");
  await tick();
  assert.equal(menu.from, null);
  cfg.characterTriggers = true;
  cfg.profiles = savedProfiles;
  cfg.dualTriggers = false;
  console.log(
    "Mixed triggers, IME, browse, fixed slots and literal content OK",
  );

  reset();
  // Full-width search, Tab, down, S/W with Windows IME active.
  const beforeKeys = { ...cfg };
  Object.assign(cfg, {
    trigger: ";;",
    browseTrigger: ";;;",
    localTrigger: ";;+",
    dualTriggers: true,
    profiles: [],
    advanced: true,
    keys: { ...baseKeys, next: "s", prev: "w" },
  });
  const processKey = (code, extra = {}) =>
    key("Process", { code, keyCode: 229, ...extra });
  reset();
  type("；；");
  assert.equal(menu.profile.id, "search");
  assert.equal(processKey("KeyS"), false);
  key("Tab");
  assert(menu.pick);
  assert.equal(document.activeElement, menu.popup);
  await tick();
  assert.equal(document.activeElement, menu.popup);
  key("ArrowDown");
  assert.equal(menu.selected, 1);
  assert(processKey("KeyS"));
  assert.equal(menu.selected, 2);
  assert(processKey("KeyW", { shiftKey: true }));
  assert.equal(menu.selected, 1);
  assert(!processKey("KeyS", { ctrlKey: true }));
  assert(!processKey("KeyS", { isComposing: true }));
  assert(!processKey("KeyG"));
  assert.equal(menu.selected, 1);
  key("s");
  key("W", { shiftKey: true });
  assert.equal(menu.selected, 1);
  assert.equal(value(), "；；");
  key("Tab");
  assert(editor.hasFocus);
  assert(!menu.pick);
  composition("compositionstart", "");
  assert(!processKey("KeyS"));
  commit("数学");
  composition("compositionend", "数学");
  await tick();
  assert.equal(value(), "；；数学");
  reset();
  type(";;");
  key("Tab");
  key("Escape");
  assert(editor.hasFocus);
  assert.equal(menu.from, null);
  reset();
  type(";;");
  key("Tab");
  key("f");
  assert(!menu.pick);
  assert(editor.hasFocus);
  assert.equal(value(), ";;f");
  reset();
  type(";;");
  key("Tab");
  const expanded = (row) => require("../src/format").expand(row.body).text;
  const expected = expanded(menu.rows[1]);
  processKey("Digit2");
  assert.equal(value(), expected);
  assert(editor.hasFocus);
  reset();
  type(";;");
  key("Tab");
  const outside = document.createElement("input");
  document.body.append(outside);
  outside.focus();
  await tick();
  assert.equal(document.activeElement, outside);
  assert.equal(menu.from, null);
  outside.remove();
  editor.focus();
  reset();
  type(";;");
  key("Tab");
  key("ArrowRight");
  assert(!processKey("KeyS"));
  assert.equal(menu.selected, 0);
  key("ArrowLeft");
  assert(processKey("KeyS"));
  assert.equal(menu.selected, 1);
  const moved = expanded(menu.rows[menu.selected]);
  key("Enter");
  assert(editor.hasFocus);
  assert.equal(value(), moved);
  reset();
  delete cfg.keys;
  delete cfg.advanced;
  Object.assign(cfg, beforeKeys);
  console.log(
    "Windows IME selection, W/S, Tab, direct keys, focus and preedit OK",
  );
  cfg.trigger = "--";
  cfg.browseTrigger = "---";
  cfg.localTrigger = "--+";
  type("--+x/y|xy");
  key("Enter");
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(value(), "x/y");
  reset();
  type("--.");
  const item = menu.rows[0];
  assert.equal(item.body, "x/y");
  plugin.captureSelection = async () => {
    throw Error("test write refused");
  };
  await assert.rejects(plugin.promote(item));
  assert.equal(localEntries(lib, owner.path).length, 1);
  let captured;
  plugin.captureSelection = async (data) => {
    captured = data;
  };
  await plugin.promote(item);
  assert.equal(captured.term, "x/y");
  assert.equal(localEntries(lib, owner.path).length, 0);
  console.log("inline local save and promotion rollback OK");
  reset();
  cfg.primary = { mode: "pick", keys: { ...baseKeys, next: "a", prev: "q" } };
  type("---");
  assert.equal(menu.profile.id, "browse");
  reset();
  type("--");
  key("Tab");
  type("abs");
  key("Enter");
  assert.equal(value(), "\\lvert \\rvert ");
  console.log("pick-first and escape to search OK");

  reset();
  delete plugin.editorFile;
  cfg.primary = {};
  const host = document.querySelector("#host");
  host.classList.add("canvas-node");
  const doc = { path: "linked.md", extension: "md" };
  const board = { path: "test.canvas", extension: "canvas" };
  const other = { path: "other.canvas", extension: "canvas" };
  const openCard = (file, id, note) => {
    reset();
    plugin.app.workspace = {
      activeLeaf: {
        containerEl: host,
        view: {
          file,
          canvas: { nodes: new Map([[id, { nodeEl: host, id, file: note }]]) },
        },
      },
    };
  };
  for (const note of [undefined, doc]) {
    openCard(board, "1", note);
    type("!!");
    assert(menu.pickTarget && host.contains(menu.pickTarget));
    assert.equal(document.activeElement, menu.pickTarget);
    assert(processKey("KeyA"));
    assert.equal(menu.selected, 1);
    key("Escape");
    assert(editor.hasFocus);
    assert(!host.querySelector(".ns-pick-focus"));
  }
  console.log("Canvas card pick focus and IME OK");
  openCard(board, "1");
  const background = plugin.app.workspace.activeLeaf;
  plugin.app.workspace = {
    activeLeaf: { view: { file: doc } },
    getLeavesOfType: () => [background],
  };
  assert.equal(plugin.editorFile(editor).path, board.path);
  type("--+shared|cs");
  assert.match(menu.items.textContent, /本白板/);
  key("Enter");
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(value(), "shared");
  assert.equal(saved.library.notes[noteKey(board.path)][0].alias, "cs");
  openCard(board, "2");
  type("--cs");
  assert.equal(menu.rows[0].body, "shared");
  assert.equal(menu.items.querySelector(".ns-local").textContent, "本白板");
  key("Enter");
  assert.equal(value(), "shared");
  await plugin.changeLocal(doc, null, { term: "personal", alias: "zzz" });
  openCard(board, "3", doc);
  type("--.");
  assert.deepEqual(
    menu.rows.map((r) => r.body),
    ["shared", "personal"],
  );
  assert.deepEqual(
    [...menu.items.querySelectorAll(".ns-local")].map((x) => x.textContent),
    ["本白板", "原笔记"],
  );
  const r = menu.rows[0];
  await plugin.editSnippet(r, { term: "revised", alias: "updated" });
  openCard(board, "3", doc);
  type("--+fromnote|inside");
  key("Enter");
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(value(), "fromnote");
  assert.deepEqual(
    localEntries(lib, doc.path).map((e) => e.body),
    ["personal"],
  );
  openCard(other, "4", doc);
  type("--.");
  assert.deepEqual(
    menu.rows.map((r) => r.body),
    ["personal"],
  );
  openCard(board, "5");
  type("--.");
  assert.deepEqual(
    menu.rows.map((r) => r.body),
    ["revised", "fromnote"],
  );
  await plugin.deleteEntry(menu.rows[0]);
  openCard(board, "6", doc);
  type("--.");
  assert.deepEqual(
    menu.rows.map((r) => r.body),
    ["fromnote", "personal"],
  );
  assert.equal(localEntries(library(saved.library), board.path).length, 1);
  console.log(
    "Canvas cross-card capture, isolation, edit, persistence and delete OK",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(plugin.timer);
    editor.destroy();
    win.close();
  });
