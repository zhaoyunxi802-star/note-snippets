// Run against the built bundle. No simulated keypresses: toolbar actions call
// registered commands, text is entered through real CodeMirror transactions.
const { JSDOM } = require("jsdom");
const assert = require("node:assert/strict");
const dom = new JSDOM(
  "<body class='is-mobile is-phone'><main></main><div class='mobile-toolbar'><button></button></div></body>",
  { pretendToBeVisual: true },
);
const w = dom.window;
for (const k of [
  "window",
  "document",
  "Node",
  "Element",
  "Window",
  "HTMLElement",
  "DOMRect",
  "MutationObserver",
  "getComputedStyle",
  "requestAnimationFrame",
  "cancelAnimationFrame",
])
  global[k] = w[k];
w.Range.prototype.getClientRects = () => [];
w.Range.prototype.getBoundingClientRect = () => new DOMRect(20, 140, 5, 20);
w.HTMLElement.prototype.scrollIntoView = () => {};
w.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
const { EditorView } = require("@codemirror/view");
const { EditorSelection, EditorState } = require("@codemirror/state");
const Module = require("module"),
  load = Module._load;
Module._load = function (id, ...args) {
  if (id === "obsidian")
    return {
      Modal: class {},
      Plugin: class {},
      PluginSettingTab: class {},
      FuzzySuggestModal: class {},
      Component: class {
        load() {}
        unload() {}
      },
      Platform: { isMobile: true },
      getLanguage: () => "zh",
      requireApiVersion: () => true,
      MarkdownRenderer: {
        async render(app, body, el) {
          el.textContent = body;
        },
      },
    };
  return load.call(this, id, ...args);
};
const old = process.argv.includes("--baseline");
const folder = old ? "../../dev-133" : "..";
const Plugin = require(folder + "/main.js");
// Hotkey labels resolve the host platform lazily while rendering a popup.
const { indexNote } = require(folder + "/src/format");
const commands = {},
  listeners = {},
  noop = () => {};
const events = {
  on(name, fn) {
    listeners[name] = fn;
  },
  onLayoutReady: noop,
};
const p = new Plugin(),
  root = document.querySelector("main"),
  mockFile = { path: "sample.md", extension: "md" };
let extension, v, m, leaf;
Object.assign(p, {
  manifest: require(folder + "/manifest.json"),
  app: {
    workspace: { ...events },
    metadataCache: events,
    vault: { ...events, getFileByPath: () => mockFile },
  },
  registerEditorExtension(e) {
    extension = e;
  },
  register: noop,
  registerEvent: noop,
  addSettingTab: noop,
  addCommand(c) {
    commands[c.id] = c;
  },
  loadData: async () => ({
    schema: 2,
    lastVersion: p.manifest.version,
    trigger: "//",
    source: mockFile.path,
  }),
  used: noop,
  saveData: async () => assert.fail("unexpected write"),
});
const samples = {
  fr: "\\frac{$0}{$1}",
  mat: "\\begin{pmatrix}$0 & $1 \\\\ $2 & $3\\end{pmatrix}",
  int: "\\int_{$0}^{$1} $2\\,d$3",
};
const views = [];
function create(parent) {
  const view = new EditorView({
    parent,
    extensions: [extension, EditorState.allowMultipleSelections.of(true)],
  });
  view.coordsAtPos = () => new DOMRect(20, 140, 5, 20);
  views.push(view);
  return view;
}
function select(view) {
  v = view;
  m = [...p.menus].find((x) => x.view === v);
  leaf = p.app.workspace.activeLeaf = {
    containerEl: root,
    view: { file: mockFile, editor: { cm: v } },
  };
  v.focus();
}
function reset() {
  m.close();
  m.trail.clear();
  v.dispatch({
    changes: { from: 0, to: v.state.doc.length, insert: "" },
    selection: { anchor: 0 },
  });
  v.focus();
}
const value = () => v.state.doc.toString();
const type = (text) =>
  v.dispatch({ ...v.state.replaceSelection(text), userEvent: "input.type" });
const pointer = (el) =>
  el.dispatchEvent(
    Object.assign(
      new w.Event("pointerdown", { bubbles: true, cancelable: true }),
      { pointerType: "touch" },
    ),
  );
const run = (id) => commands[id].checkCallback(false);
function insert(name) {
  assert(run("search-snippets"));
  type(name);
  m.refresh();
  const index = m.rows.findIndex((r) => r.entry?.alias === name);
  assert(index >= 0, name + " missing: " + value());
  const item = m.items.querySelector('[data-index="' + index + '"]');
  pointer(item);
  item.click();
  assert(m.trail.active);
}
const examples = [
  ["fr", ["x", "2"], "\\frac{x}{2}"],
  [
    "mat",
    ["a", "b", "c", "d"],
    "\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}",
  ],
  ["int", ["0", "1", "x", "t"], "\\int_{0}^{1} x\\,dt"],
  ["nested", ["0", "1", "x", "2", "t"], "\\int_{0}^{1} \\frac{x}{2}\\,dt"],
];
const bar = document.querySelector(".mobile-toolbar button");
const next = "next-field",
  prev = "previous-field";
const enabled = (id) => commands[id].checkCallback(true);
function tap(back = false) {
  const button = m.fieldTip.querySelector(
    back ? "button:first-child" : "button:last-child",
  );
  assert(button && !button.disabled);
  assert.equal(pointer(button), false);
  button.click();
  assert(m.focused);
}
const tick = () => new Promise((r) => w.requestAnimationFrame(r));
function inactive() {
  assert(!enabled(next) && !enabled(prev));
  assert(!document.querySelector(".ns-field-tip"));
}
async function test() {
  await p.onload();
  const indexed = indexNote(
    require("node:fs").readFileSync(
      require("node:path").join(__dirname, "mobile-samples.md"),
      "utf8",
    ),
  );
  assert.equal(indexed.entries.length, 3);
  for (const e of indexed.entries) {
    assert.equal(e.body, samples[e.alias]);
    e.source = mockFile;
    e.key = e.alias;
  }
  p.index = indexed;
  p.sources.set(mockFile, { indexed });
  select(create(root));
  console.log("bundle", p.manifest.version);
  for (const mode of old ? ["manual"] : ["native", "inline"]) {
    document.body.classList.toggle("has-native-chrome", mode === "native");
    if (!old) inactive();
    for (const [name, fields, expected] of examples) {
      reset();
      insert(name === "nested" ? "int" : name);
      if (!old) {
        assert(enabled(next) && !enabled(prev));
        assert.equal(!!m.fieldTip.querySelector("button"), mode === "inline");
      }
      let manual = 0;
      let steps = 0;
      for (const [i, input] of fields.entries()) {
        if (i) {
          if (old) {
            // The old plugin has no movement command. Give manual aiming a
            // perfect tap on each exact boundary, even between adjacent braces.
            const pos = expected.indexOf(
              name === "nested" && i === 2 ? "\\frac" : input,
              v.state.selection.main.head,
            );
            pointer(v.contentDOM);
            v.dispatch({ selection: { anchor: pos } });
            manual++;
          } else {
            if (mode === "native") assert(run(next));
            else tap();
            steps++;
          }
        }
        if (name === "nested" && i === 2) insert("fr");
        type(input);
      }
      assert.equal(value(), expected);
      console.log(
        mode,
        name,
        manual,
        "precision taps",
        steps,
        "field actions",
        value(),
      );
      if (!old) {
        assert.equal(steps, fields.length - 1);
        assert(enabled(prev));
        if (mode === "native") assert(run(next));
        else {
          assert.equal(m.fieldTip.lastElementChild.textContent, "完成");
          tap();
        }
        assert.equal(m.head, expected.length);
        inactive();
        assert.equal(value(), expected);
      }
    }
  }
  reset();
  insert("fr");
  if (old) {
    assert(!commands["next-field"]);
    await new Promise((r) => w.setTimeout(r, 1120));
    assert(!m.fieldTip?.isConnected);
    type("x");
    type("2");
    assert.equal(value(), "\\frac{x2}{}");
    console.log("idle tip gone, no reposition", value());
    reset();
    insert("fr");
  }
  const tip = m.fieldTip;
  assert(tip?.isConnected);
  type("x");
  console.log("input keeps hint", tip.isConnected);
  pointer(bar);
  console.log("external toolbar pointer keeps trail", m.trail.active);
  console.log(
    "field commands",
    Object.keys(commands).filter((k) => k.includes("field")),
  );
  if (old) return;
  reset();
  type("before ");
  insert("int");
  for (const field of ["0", "1", "x"]) {
    type(field);
    assert(run(next));
  }
  type("time");
  assert(run(prev));
  assert(run(next));
  const last = value();
  assert(run(next));
  assert.equal(value(), last);
  assert.equal(
    m.head,
    last.length,
    "finish after returning to a filled variable",
  );
  inactive();
  reset();
  insert("fr");
  type("x");
  pointer(bar);
  assert(m.trail.active);
  bar.focus();
  await Promise.resolve();
  assert(!m.focused);
  assert(run(next));
  assert(m.focused);
  type("2");
  assert(run(prev));
  assert.equal(m.head, 6);
  assert(!run(prev));
  tap();
  assert.equal(m.head, 9);
  tap(true);
  assert.equal(m.head, 6);
  await new Promise((r) => w.setTimeout(r, 1110));
  assert(m.fieldTip.isConnected);
  pointer(document.body);
  inactive();
  assert(!run(next));
  reset();
  insert("fr");
  v.contentDOM.dispatchEvent(
    new w.CompositionEvent("compositionstart", { bubbles: true }),
  );
  await tick();
  assert(!enabled(next));
  assert(!run(next));
  assert(m.fieldTip.lastElementChild.disabled);
  v.contentDOM.dispatchEvent(
    new w.CompositionEvent("compositionend", { bubbles: true }),
  );
  await tick();
  assert(enabled(next));
  v.dispatch({ selection: { anchor: 1, head: 4 } });
  inactive();
  assert(!run(next));
  assert.equal(v.state.sliceDoc(1, 4), "fra");
  reset();
  insert("fr");
  v.dispatch({
    selection: EditorSelection.create([
      EditorSelection.cursor(0),
      EditorSelection.cursor(6),
    ]),
  });
  inactive();
  reset();
  insert("int");
  v.dispatch({
    changes: { from: 0, to: v.state.doc.length, insert: "" },
    userEvent: "undo",
  });
  inactive();
  reset();
  insert("fr");
  run("search-snippets");
  assert(!enabled(next));
  assert(!document.querySelector(".ns-field-tip"));
  pointer(document.body);
  inactive();
  reset();
  insert("fr");
  p.settings.showHints = false;
  type("x");
  await tick();
  assert(!m.fieldTip?.isConnected);
  assert(enabled(next));
  assert(run(next));
  p.settings.showHints = true;
  console.log(
    "focus loss, back, input, completion, cancellation, IME, selection, undo transaction, hidden hints OK",
  );
  const first = v,
    other = create(root);
  const before = value();
  select(other);
  listeners["active-leaf-change"]();
  inactive();
  assert(!run(next));
  assert.equal(first.state.doc.toString(), before);
  const board = { path: "demo.canvas", extension: "canvas" };
  const cards = [first, other].map((view, i) => {
    const host = document.createElement("div");
    host.className = "canvas-node";
    root.append(host);
    host.append(view.dom);
    return { nodeEl: host, file: i ? mockFile : undefined };
  });
  for (const [i, view] of [first, other].entries()) {
    select(view);
    const selection = new Set([cards[i]]);
    leaf.view = {
      file: board,
      canvas: { selection, nodes: new Map(cards.entries()) },
    };
    reset();
    insert("fr");
    assert.equal(m.owner.canvas, board);
    assert.equal(m.owner.note, cards[i].file);
    type("x");
    bar.focus();
    await Promise.resolve();
    selection.add(cards[1 - i]);
    assert(!run(next));
    selection.delete(cards[i]);
    assert(!run(next));
    selection.clear();
    selection.add(cards[i]);
    assert(run(next));
    type("2");
    assert(run(next));
    assert.equal(value(), "\\frac{x}{2}");
    inactive();
  }
  console.log(
    "editor isolation, selected text and note Canvas cards, ambiguous selection OK",
  );
}
test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const view of views) view.destroy();
    Module._load = load;
    w.close();
  });
