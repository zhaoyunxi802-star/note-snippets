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
      Keymap: {
        getModifiers: (e) => (e.altKey ? 1 : 0),
        compileModifiers: (mods) => (mods.includes("Alt") ? 1 : 0),
      },
      MarkdownRenderer: {
        async render(app, body, el) {
          el.textContent = body;
        },
      },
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
const { previewCommand } = require("../src/detail");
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
  if (
    !e.defaultPrevented &&
    k.length === 1 &&
    !opt.ctrlKey &&
    !opt.metaKey &&
    !opt.isComposing
  )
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
  const secondNote = { path: "数学/templates.md" };
  const extra = Array.from({ length: 1500 }, (_, i) => ({
    ...index.entries[0],
    body: "intSample" + i,
    key: "sample" + i,
    source: secondNote,
  }));
  const extraGroup = { ...index.headings[0], source: secondNote };
  plugin.app.metadataCache = {
    getFileCache: (file) =>
      file === secondNote
        ? { frontmatter: { aliases: ["代数", "Calculus"] } }
        : {},
  };
  plugin.index = {
    ...index,
    entries: [...index.entries, ...extra],
    headings: [...index.headings, extraGroup],
  };
  cfg.advanced = false;
  type("--int");
  menu.refresh();
  assert.equal(menu.rows.length, 1501);
  key("ArrowUp");
  assert.equal(menu.selected, 1500);
  assert.ok(menu.items.childElementCount <= 35);
  key("ArrowDown");
  assert.equal(menu.selected, 0);
  menu.popup.querySelector(".ns-source-button").click();
  const lookup = (q) => {
    const el = menu.sourceInput;
    el.value = q;
    el.dispatchEvent(new win.Event("input"));
    return menu.popup.querySelectorAll(".ns-source-list button");
  };
  const press = (k) =>
    menu.sourceInput.dispatchEvent(
      new win.KeyboardEvent("keydown", {
        key: k,
        bubbles: true,
        cancelable: true,
      }),
    );
  await Promise.resolve();
  assert.equal(lookup("templates").length, 2);
  assert.equal(lookup("数学\\tem").length, 1);
  assert.equal(lookup("代数").length, 1);
  assert.equal(lookup("CALCULUS").length, 1);
  press("Enter");
  assert.equal(value(), "--int");
  assert.equal(menu.rows.length, 1500);
  assert.equal(menu.sourcePath, secondNote.path);
  menu.select(19);
  const filteredKey = menu.rows[menu.selected].entry.key;
  menu.popup.querySelector(".ns-source-clear").click();
  assert.equal(
    menu.rows[menu.selected].entry.key,
    filteredKey,
    "clearing the source keeps the result",
  );
  menu.popup.querySelector(".ns-source-button").click();
  await Promise.resolve();
  assert.equal(lookup("CALCULUS").length, 1);
  assert.equal(menu.sourceInput.getAttribute("autocapitalize"), "off");
  assert.equal(menu.sourceInput.getAttribute("autocorrect"), "off");
  assert.equal(menu.sourceInput.getAttribute("spellcheck"), "false");
  press("Enter");
  assert.equal(menu.rows[menu.selected].entry.key, filteredKey);
  key("S");
  menu.refresh();
  assert.equal(menu.rows.length, 1500);
  menu.popup.querySelector(".ns-source-clear").click();
  assert.equal(menu.sourcePath, null);
  reset();
  type("---");
  menu.refresh();
  menu.popup.querySelector(".ns-source-button").click();
  press("Escape");
  assert.equal(menu.rows.length, 2);
  menu.popup.querySelector(".ns-source-button").click();
  lookup("数学")[0].click();
  assert.equal(menu.rows.length, 1);
  assert.equal(menu.rows[0].source, secondNote);
  reset();
  type("--int");
  menu.refresh();
  assert.equal(menu.notes.size, 2);
  menu.popup.querySelector(".ns-source-button").click();
  lookup("代数");
  press("Enter");
  key("Enter");
  assert.equal(value(), "intSample0");
  reset();
  {
    const { migrate, validate } = require("../src/config");
    const { bindSlot } = require("../src/bind-slot");
    const s = migrate(
      {
        ...cfg,
        advanced: true,
        trigger: "//",
        browseTrigger: "///",
        profiles: [],
        library: lib,
      },
      "beta7",
    );
    plugin.settings = s;
    plugin.library = s.library;
    const third = { path: "数学/深层/概念.md" },
      outside = { path: "数学史/概念.md" };
    const pack = (source, body, key) => ({
      path: [],
      source,
      body,
      key,
      alias: "",
    });
    const a = pack(secondNote, "commonOne", "one"),
      b = pack(third, "commonOne", "two");
    plugin.index = {
      ...index,
      entries: [...index.entries, a, b, pack(outside, "commonTwo", "three")],
      headings: [...index.headings, extraGroup],
    };
    for (const source of [secondNote, third, outside])
      plugin.sources.set(source, {});
    {
      const prior = plugin.index;
      const file = { path: "Course/mind/Levels.md" };
      const sample = "# Levels\n## Sum\n$$S=\\bigcup B$$";
      const data = require("../src/format").indexNote(sample);
      for (const k of ["entries", "headings", "shortcuts"])
        data[k].forEach((row) => (row.source = file));
      plugin.sources.set(file, { indexed: data });
      plugin.index = data;
      type("//@Course");
      key("Enter");
      type("mind");
      key("Enter");
      assert(menu.locating);
      key("Enter");
      assert.equal(value(), "//");
      assert.equal(menu.rows[0].heading.name, "Sum");
      key("Enter");
      assert.equal(value(), "//");
      assert(menu.rows.some((row) => row.body?.includes("bigcup")));
      key("ArrowLeft");
      type("bigcup");
      assert.equal(menu.rows.length, 1);
      key("Enter");
      assert(value().includes("bigcup") && !value().includes("//"));
      reset();
      plugin.sources.delete(file);
      plugin.index = prior;
    }
    plugin.manifest = { id: "note-snippets" };
    {
      const prior = plugin.index,
        wasQuick = s.quickOnly;
      const shared = pack(f, "matchFirst", "first");
      const second = pack(f, "matchSecond", "second");
      const broad = {
        ...index,
        entries: [pack(secondNote, "matchNew", "new"), shared, second],
      };
      plugin.index = broad;
      plugin.sources.set(f, {
        indexed: { ...index, entries: [shared, second] },
      });
      s.quickOnly = true;
      type("//match");
      menu.select(menu.rows.findIndex((r) => r.entry === second));
      assert.equal(menu.rows[menu.selected].entry.key, "second");
      menu.allNotes();
      assert.equal(value(), "//match");
      assert.equal(
        menu.rows[menu.selected].entry.key,
        "second",
        "all sources preserves entry after reorder",
      );
      menu.chooseSource();
      menu.selectLocation({ location: f.path });
      assert.equal(value(), "//match");
      assert.equal(
        menu.rows[menu.selected].entry.key,
        "second",
        "same note preserves entry",
      );
      menu.activate("trigger");
      assert.equal(value(), "//match");
      assert.equal(menu.rows[menu.selected].entry.key, "second");
      menu.chooseSource();
      menu.selectLocation({ location: secondNote.path });
      assert.equal(
        menu.selected,
        0,
        "do not keep a numeric index after removing a match",
      );
      assert.equal(menu.rows[0].entry.key, "new");
      reset();
      plugin.index = prior;
      plugin.sources.set(f, { indexed: index });
      s.quickOnly = wasQuick;
    }
    plugin.app.hotkeyManager = { getHotkeys: () => [] };
    type("//test");
    assert(!key("ArrowDown", { altKey: true }));
    reset();
    type("//test");
    assert(!key("ArrowRight", { altKey: true }));
    reset();
    plugin.app.hotkeyManager.getHotkeys = (id) =>
      id === "note-snippets:profile-nsLocation"
        ? [{ modifiers: ["Alt"], key: "ArrowDown" }]
        : [];
    type("//test");
    assert(key("ArrowDown", { altKey: true }));
    assert.equal(value(), "//@test");
    reset();
    delete plugin.app.hotkeyManager;
    delete plugin.manifest;
    type("//@");
    assert(menu.locating);
    assert(menu.rows.every((r) => r.parent === ""));
    assert(!menu.rows.some((r) => r.location === third.path));
    reset();
    type("//@数学/");
    assert(menu.rows.every((r) => r.parent === "数学/"));
    assert(!menu.rows.some((r) => r.location === third.path));
    reset();
    type("//@数学/深层/");
    menu.popup.querySelector(".ns-crumbs button").click();
    assert.equal(value(), "//@");
    reset();
    type("//@数学/深层/");
    key("ArrowLeft");
    assert.equal(value(), "//@数学/");
    key("ArrowLeft");
    assert.equal(value(), "//@");
    reset();
    type("//@数学/深层/概念.md/common");
    assert.equal(menu.locations[0], third.path);
    assert.equal(menu.rows[0].entry, b);
    key("Enter");
    assert.equal(value(), "commonOne");
    reset();
    type("//common");
    menu.allNotes();
    menu.activate("nsLocation");
    assert(menu.locating);
    assert.equal(value(), "//@common");
    assert(menu.rows.some((r) => r.location === secondNote.path));
    for (let i = 0; i < 6; i++) key("Backspace");
    type("代数");
    key("Enter");
    assert.equal(value(), "//common");
    key("Enter");
    assert.equal(value(), "commonOne");
    reset();
    type("//@");
    type("数学/深层/概");
    assert.equal(menu.rows[0].location, third.path);
    key("Tab");
    type("common");
    key("Enter");
    assert.equal(value(), "commonOne");
    reset();
    type("//@数学");
    assert(!menu.popup.querySelector(".ns-bar").textContent.includes("Tab"));
    assert.equal(menu.items.children[0].dataset.depth, "1");
    assert(!menu.items.querySelector('[data-depth="2"]'));
    assert(menu.rows.every((r) => r.label.includes("数学")));
    key("ArrowRight");
    assert.equal(menu.folder, "数学/");
    assert(menu.items.querySelector('[data-depth="2"]'));
    assert(menu.rows.every((r) => r.parent === "数学/"));
    key("ArrowRight");
    assert.equal(menu.folder, "数学/深层/");
    key("Enter");
    assert.equal(menu.locations[0], third.path);
    assert.equal(value(), "//");
    type("common");
    key("ArrowLeft");
    assert.equal(menu.folder, "数学/深层/");
    assert(menu.locating);
    key("ArrowUp", { altKey: true });
    assert.equal(menu.folder, "数学/");
    key("ArrowLeft");
    assert.equal(value(), "//@数学");
    assert.equal(menu.selected, 0);
    key("Enter", { shiftKey: true });
    key("ArrowDown");
    key("Enter", { ctrlKey: true });
    assert.deepEqual(menu.locations, ["数学/"]);
    key("ArrowLeft");
    assert(menu.pendingLocations.has("数学/"));
    reset();
    type("///");
    assert(!menu.popup.querySelector(".ns-bar").textContent.includes("Tab"));
    key("ArrowDown");
    key("Enter");
    assert(menu.scope);
    key("ArrowLeft");
    assert.equal(menu.selected, 1);
    assert.equal(value(), "///");
    reset();
    type("//int");
    assert(menu.popup.querySelector(".ns-bar").textContent.includes("Tab"));
    const opened = [];
    assert.equal(s.showBind, false);
    assert(!menu.items.querySelector('[data-action="bind"]'));
    assert(!key("b", { ctrlKey: true, shiftKey: true }));
    s.showBind = true;
    reset();
    type("//int");
    menu.openDialog = (action) => opened.push(action);
    const { rowCommand } = require("../src/keyboard");
    assert(!key("b", { ctrlKey: true, shiftKey: true }));
    reset();
    type("//int");
    assert(!key("e", { ctrlKey: true, shiftKey: true }));
    assert.deepEqual(opened, []);
    reset();
    type("//int");
    assert(rowCommand(menu, "bind", false));
    assert(rowCommand(menu, "edit", false));
    assert.deepEqual(opened, ["bind", "edit"]);
    s.showBind = false;
    menu.draw();
    assert(!rowCommand(menu, "bind", true));
    assert(!key("b", { ctrlKey: true, shiftKey: true }));
    s.showBind = true;
    delete menu.openDialog;
    reset();
    assert(!key("b", { ctrlKey: true, shiftKey: true }));
    reset();
    console.log(
      "Folder levels, history, menu hints, marked scope and keyboard actions OK",
    );
    type("//common");
    menu.allNotes();
    assert.equal(menu.query(), "//common");
    key("ArrowLeft");
    assert.equal(menu.query(), "//common");
    assert.equal(menu.rows[0].type, "add");
    menu.allNotes();
    assert.equal(menu.query(), "//common");
    assert.equal(menu.rows.length, 2);
    assert.equal(menu.rows[0].origins.size, 2);
    assert.equal(
      menu.items.children[0].querySelectorAll(
        "button[data-action]:not([data-action=origin])",
      ).length,
      0,
    );
    menu.popup.querySelector(".ns-shared").click();
    assert.equal(lookup("数学").length, 2);
    lookup("代数");
    press("Enter");
    assert.equal(menu.rows[0].entry, a);
    assert(!menu.rows[0].origins);
    key("Enter");
    assert.equal(value(), "commonOne");
    reset();
    type("//@代数");
    key("Enter");
    assert.equal(menu.locations[0], secondNote.path);
    type("common");
    assert.equal(menu.rows[0].entry, a);
    key("Enter");
    assert.equal(value(), "commonOne");
    reset();
    type("//@数学");
    key("Enter");
    assert(menu.locating);
    assert.equal(value(), "//@数学/");
    type("深层");
    assert.deepEqual(
      menu.rows.map((r) => r.location),
      ["数学/深层/"],
    );
    menu.items.querySelector(".ns-location-label").click();
    assert.equal(menu.folder, "数学/深层/");
    key("Enter");
    assert.equal(value(), "//");
    assert(menu.popup.querySelector(".ns-crumbs").textContent.includes("概念"));
    key("ArrowLeft");
    key("ArrowLeft");
    assert.equal(value(), "//@数学/深层");
    assert(menu.locating);
    reset();
    type("//@数学");
    key("Enter", { ctrlKey: true });
    type("common");
    assert.equal(menu.rows.length, 1);
    assert.equal(menu.rows[0].origins.size, 2);
    for (let i = 0; i < 7; i++) key("Backspace");
    assert(menu.locating);
    reset();
    type("//@概念");
    assert.equal(menu.rows.length, 2);
    key("Enter", { shiftKey: true });
    key("ArrowDown");
    key("Enter");
    assert.equal(menu.locations.length, 2);
    assert.equal(menu.rows.length, 2);
    reset();
    type("//@");
    key("Escape");
    assert.equal(menu.locations, null);
    reset();
    plugin.library.notes[noteKey(owner.path)] = [
      require("../src/profiles").localValue(
        { term: "personal", alias: "test" },
        "id7",
      ),
    ];
    type("//.");
    assert.equal(menu.rows.length, 1);
    assert.equal(menu.rows[0].body, "personal");
    reset();
    type("//.pers");
    assert(menu.popup.querySelector(".ns-quick-save"));
    assert.equal(menu.rows.at(-1).type, "add");
    reset();
    type("//.test");
    assert(!menu.rows.some((r) => r.type === "add"));
    reset();
    type("//.a/b|ratio");
    assert.equal(menu.rows[0].term, "a/b");
    assert(menu.rows[0].local);
    const sharedIndex = plugin.index;
    key("Enter");
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(value(), "a/b");
    assert.equal(plugin.index, sharedIndex);
    reset();
    type("//.ratio");
    assert.equal(menu.rows[0].body, "a/b");
    key("Enter");
    assert.equal(value(), "a/b");
    reset();
    type("//.a/b|new");
    assert.equal(menu.rows[0].type, "alias");
    key("Enter");
    await new Promise((resolve) => setTimeout(resolve, 20));
    reset();
    type("//.new");
    assert.equal(menu.rows[0].body, "a/b");
    reset();
    type("//test");
    assert.equal(menu.rows[0].body, "personal");
    reset();
    const next = bindSlot(plugin, a, "", "a", ";;");
    plugin.settings = next;
    validate(next);
    const { inventory, applyBatch } = require("../src/slot-plan");
    const both = bindSlot(plugin, b, next.profiles[0].id, "b", ";;");
    const [ra, rb] = inventory(plugin.index, both);
    assert(!ra.missing && !rb.missing);
    const changed = applyBatch(both, [
      [ra, "c"],
      [rb, "a"],
    ]);
    assert.equal(
      changed.profiles[0].slots[changed.profiles[0].keys.direct.indexOf("c")],
      "one",
    );
    assert.equal(
      changed.profiles[0].slots[changed.profiles[0].keys.direct.indexOf("a")],
      "two",
    );
    const swapped = applyBatch(both, [
      [ra, "b"],
      [rb, "a"],
    ]);
    validate(swapped);
    assert.deepEqual(swapped.profiles[0].slots, ["two", "one"]);
    assert.throws(() => applyBatch(both, [[ra, "b"]]));
    assert.throws(() => applyBatch(swapped, [[ra, null]]));
    const partial = applyBatch(both, [[ra, null]]);
    assert.deepEqual(partial.profiles[0].slots, [null, "two"]);
    const cleared = applyBatch(both, [
      [ra, null],
      [rb, null],
    ]);
    validate(cleared);
    assert.equal(inventory(plugin.index, cleared).length, 0);
    assert.equal(inventory(plugin.index, both).length, 2);
    assert.equal(
      inventory({ ...plugin.index, entries: [] }, both).filter((x) => x.missing)
        .length,
      2,
    );
    console.log(
      "Inline path + keyword, scope change, atomic batch swap, stale, clear and conflict OK",
    );
    assert.throws(() => bindSlot(plugin, b, next.profiles[0].id, "a", ";;"));
    type(";;a");
    assert.equal(value(), "commonOne");
    reset();
    s.advanced = false;
    plugin.settings = s;
    assert(!menu.profileFor("nsLocation"));
    assert(!menu.profileFor("nsHere"));
    s.advanced = true;
    s.vaultTrigger = "//?";
    s.locationTrigger = "//@";
    plugin.settings = s;
    type("//?common");
    assert.equal(menu.rows.length, 2);
    reset();
    type("//@代数");
    key("Enter");
    type("common");
    key("Enter");
    assert.equal(value(), "commonOne");
    reset();
    s.locationTrigger = "";
    menu.activate("nsLocation");
    type("代数");
    key("Enter");
    type("common");
    key("Enter");
    assert.equal(value(), "commonOne");
    reset();
    plugin.settings = cfg;
    plugin.library = lib;
    for (const source of [secondNote, third, outside])
      plugin.sources.delete(source);
    console.log(
      "Quick, global, grouped origins, alias, recursive folder, multi-select, local, binding, command-only OK",
    );
  }
  plugin.index = index;
  delete cfg.advanced;
  console.log(
    "Large result wrap, duplicate basenames, path, aliases, browse, reset and insert OK",
  );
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
  assert.equal(menu.deleteAction.action, "edit");
  const more = menu.items.querySelector(".ns-more"),
    layer = menu.items.querySelector(".ns-action-layer");
  assert.equal(layer.hidden, false);
  assert.equal(more.getAttribute("aria-expanded"), "true");
  key("ArrowLeft");
  assert(layer.hidden);
  more.click();
  assert(!layer.hidden);
  more.click();
  assert(layer.hidden);
  assert.equal(value(), "--");
  key("ArrowRight");
  key("ArrowRight");
  assert.equal(menu.deleteAction.action, "delete");
  key("ArrowRight");
  assert.equal(menu.deleteAction.action, "delete");
  key("ArrowLeft");
  assert.equal(menu.deleteAction.action, "edit");
  key("Tab");
  assert.equal(menu.deleteAction.action, "delete");
  assert(!menu.deleteAction.confirming);
  key("Tab", { shiftKey: true });
  assert.equal(menu.deleteAction.action, "edit");
  key("ArrowLeft");
  key("Escape");
  assert(!menu.deleteAction);
  assert.equal(value(), "--");
  key("Escape");
  console.log("shortcuts and actions OK");
  Object.assign(cfg, { allowPreview: true, manualZoom: true });
  reset();
  type("--");
  const sample = win.document.createElement("div");
  sample.innerHTML =
    "<code>Test</code><span class='math'>Test</span><p>Test Test</p>";
  const beforeText = sample.textContent;
  require("../src/preview").markMatch(sample, "test");
  assert.equal(sample.textContent, beforeText);
  assert.equal(sample.querySelectorAll(".ns-hit").length, 1);
  assert.equal(sample.querySelector("p .ns-hit").textContent, "Test");
  const originalRow = menu.rows[0],
    originalItem = menu.items.firstElementChild;
  const originalPreview = originalItem.querySelector(".note-snippet-preview");
  assert(previewCommand(menu, "expand", false));
  assert(menu.detail);
  assert(menu.detail.meta.textContent.includes(originalRow.source.path));
  assert(originalPreview.textContent.length > 0);
  const fitButton = menu.detail.bar.querySelector('[data-mode="fit"]');
  assert(fitButton.hidden);
  const math = win.document.createElement("mjx-container");
  math.setAttribute("display", "true");
  const formula = win.document.createElement("mjx-math");
  formula.getBoundingClientRect = () => ({ width: 600 });
  math.append(formula);
  Object.defineProperty(originalPreview, "clientWidth", { value: 456 });
  originalPreview.append(math);
  await Promise.resolve();
  assert(!fitButton.hidden);
  assert(previewCommand(menu, "fit", false));
  assert.equal(originalItem.style.getPropertyValue("--ns-zoom"), "0.75");
  previewCommand(menu, "reset", false);
  assert.equal(originalItem.style.getPropertyValue("--ns-zoom"), "1");
  previewCommand(menu, "source", false);
  assert(!menu.detail.raw.hidden);
  assert(!fitButton.hidden);
  assert.equal(
    menu.detail.bar
      .querySelector('[data-mode="source"]')
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(menu.detail.raw.textContent, originalRow.body);
  menu.detail.raw.click();
  assert.equal(value(), "--");
  previewCommand(menu, "smaller", false);
  assert.equal(originalItem.style.getPropertyValue("--ns-zoom"), "0.9");
  key("Escape");
  assert(!menu.detail && menu.popup);
  assert.equal(
    menu.items.firstElementChild.querySelector(".note-snippet-preview"),
    originalPreview,
  );
  originalItem.querySelector(".ns-more").click();
  originalItem.querySelector('[data-action="expand"]').click();
  assert(menu.detail);
  key("ArrowDown");
  assert(menu.detail && menu.selected === 0);
  assert.equal(value(), "--");
  key("Escape");
  assert.equal(menu.deleteAction.action, "expand");
  key("Escape");
  previewCommand(menu, "expand", false);
  previewCommand(menu, "source", false);
  key("Enter");
  assert.equal(value(), require("../src/format").expand(originalRow.body).text);
  console.log(
    "Detail, zoom, source, navigation, insertion and preview reuse OK",
  );
  reset();
  Object.assign(cfg, {
    paging: true,
    visibleRows: 1,
    pageNext: "]",
    pagePrev: "[",
  });
  type("--");
  assert(menu.rows.length > 1);
  assert.equal(menu.items.children.length, 1);
  const dualBefore = cfg.dualTriggers;
  cfg.dualTriggers = true;
  assert(!key("Process", { keyCode: 229, code: "BracketRight" }));
  assert.equal(menu.firstRendered, 0);
  assert(key("】"));
  assert.equal(menu.firstRendered, 1);
  assert(key("【"));
  assert.equal(menu.firstRendered, 0);
  cfg.dualTriggers = dualBefore;
  assert(key("]"));
  assert.equal(menu.firstRendered, 1);
  assert.equal(value(), "--");
  key("PageUp");
  assert.equal(menu.firstRendered, 0);
  key("PageDown");
  assert.equal(menu.firstRendered, 1);
  key("[");
  assert.equal(menu.firstRendered, 0);
  menu.popup.querySelector(".ns-pages button:last-child").click();
  assert.equal(menu.firstRendered, 1);
  key("ArrowUp");
  assert.equal(menu.firstRendered, 0);
  key("ArrowDown");
  assert.equal(menu.firstRendered, 1);
  key("Tab");
  previewCommand(menu, "expand", false);
  assert(menu.detail);
  key("PageUp");
  assert.equal(menu.firstRendered, 1);
  key("Escape");
  assert.equal(menu.selected, 1);
  assert(menu.pick);
  assert.equal(menu.directKey(menu.rows[1], 1), "1");
  assert.equal(menu.directKey(menu.rows[0], 0), "");
  key("Tab");
  type("abs");
  assert.equal(menu.firstRendered, 0);
  assert.equal(value(), "--abs");
  reset();
  cfg.paging = false;
  cfg.visibleRows = 6;
  Object.assign(cfg, {
    paging: true,
    visibleRows: 1,
    pageNext: ".",
    pagePrev: "[",
  });
  type("--.");
  assert.equal(value(), "--.", "custom route takes priority over page key");
  assert.equal(menu.profile.id, "p2");
  reset();
  cfg.keys = { ...baseKeys, toggle: "x" };
  cfg.pageNext = "x";
  type("--");
  key("x");
  assert(menu.pick && menu.firstRendered === 0);
  delete cfg.keys;
  reset();
  cfg.pageNext = "1";
  type("--");
  key("Tab");
  assert(menu.pick);
  assert.match(
    menu.popup.querySelector(".ns-pages button:last-child").textContent,
    /PgDn/,
  );
  key("1");
  assert.equal(menu.from, null, "direct selection takes priority");
  reset();
  type("--");
  key("1");
  assert.equal(menu.firstRendered, 1, "page key works in search mode");
  reset();
  cfg.pageNext = "a";
  cfg.visibleRows = 2;
  type("!!");
  assert(menu.pick && menu.rows.length > 2);
  key("a");
  assert.equal(menu.selected, 1, "profile next key takes priority");
  key("PageDown");
  assert.equal(menu.selected, 2);
  reset();
  Object.assign(cfg, { paging: false, visibleRows: 6, pageNext: "]" });
  console.log(
    "Paging, route precedence, profile keys and local selection numbers OK",
  );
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
  type("--fr");
  const choice = [...menu.popup.querySelectorAll(".ns-chooser button")].find(
    (b) => b.textContent.includes("!!"),
  );
  assert(choice);
  choice.click();
  assert.equal(value(), "!!fr", "chooser must carry the content keyword");
  assert.equal(menu.rows[menu.selected].entry.alias, "fr");
  menu.activate("p4");
  assert.equal(value(), "fr", "command-only profile keeps just the keyword");
  menu.activate("trigger");
  assert.equal(value(), "--fr");
  previewCommand(menu, "expand", false);
  previewCommand(menu, "source", false);
  assert.equal(menu.detail.raw.textContent, "\\frac{$0}{$1}");
  key("Enter");
  assert.equal(value(), "\\frac{}{}");
  type("a");
  key("Tab");
  type("b");
  assert.equal(value(), "\\frac{a}{b}");
  console.log("Query, selection, source preview and placeholder insertion OK");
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
  Object.assign(cfg, {
    paging: true,
    visibleRows: 1,
    pageNext: "]",
    pagePrev: "[",
  });
  menu.activate("trigger");
  const prefix132 = value();
  cfg.pageNext = "🚀";
  composition("compositionstart", "");
  commit("🚀");
  composition("compositionend", "🚀");
  await tick();
  assert.equal(value(), prefix132);
  assert.equal(menu.firstRendered, 1);
  key("PageUp");
  cfg.pageNext = "]";
  composition("compositionstart", "");
  commit("】");
  composition("compositionend", "】");
  await tick();
  assert.equal(value(), prefix132);
  assert.equal(menu.firstRendered, 1);
  composition("compositionstart", "");
  commit("【");
  composition("compositionend", "【");
  await tick();
  assert.equal(value(), prefix132);
  assert.equal(menu.firstRendered, 0);
  reset();
  cfg.paging = false;
  cfg.visibleRows = 6;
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
  for (const mods of [{ ctrlKey: true }, { metaKey: true }]) {
    menu.activate("trigger");
    assert(!key("v", mods));
    assert.notEqual(menu.from, null);
    commit("abs", "input.paste");
    await tick();
    key("Enter");
    assert.equal(value(), "\\lvert \\rvert ");
    reset();
  }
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
  // LIFE: full-width search, Tab, down, S/W with Windows IME active.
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
  assert(!processKey("KeyS"));
  assert(key("s"));
  assert.equal(menu.selected, 2);
  assert(!processKey("KeyW", { shiftKey: true }));
  assert(key("w"));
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
  assert(!processKey("Digit2"));
  assert.equal(value(), ";;");
  key("2");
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
  assert(!processKey("KeyS"));
  assert(key("s"));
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
    type("--fr");
    assert.equal(menu.owner.canvas, board);
    assert.equal(menu.owner.note, note);
    assert(!key("Enter", { isComposing: true }));
    assert.equal(value(), "--fr");
    key("Enter");
    assert.equal(value(), "\\frac{}{}");
    reset();
    type("!!");
    assert(menu.pickTarget && host.contains(menu.pickTarget));
    assert.equal(document.activeElement, menu.pickTarget);
    assert(!processKey("KeyA"));
    assert(key("a"));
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
