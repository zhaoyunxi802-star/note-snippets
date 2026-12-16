const { test } = require("node:test"),
  assert = require("node:assert/strict");
const Module = require("module"),
  orig = Module._load,
  notices = [];
Module._load = function (id, ...args) {
  if (id === "obsidian")
    return new Proxy(
      {
        getLanguage: () => "zh",
        Notice: class {
          constructor(text) {
            notices.push(text);
          }
        },
      },
      { get: (o, k) => o[k] || class {} },
    );
  if (id === "@codemirror/view") return { ViewPlugin: { fromClass: (x) => x } };
  return orig.call(this, id, ...args);
};
const Plugin = require("../main.js");
Module._load = orig;
test("Palette keeps search routes visible and targets only the selected editable Canvas card", async () => {
  const p = new Plugin(),
    commands = {},
    leaf = {
      containerEl: { contains: () => true },
      view: { canvas: { selection: new Set() } },
    },
    stub = { on() {}, onLayoutReady() {} };
  const data = process.env.NS_FIXTURE
    ? require(require("path").resolve(process.env.NS_FIXTURE))
    : {};
  Object.assign(p, {
    manifest: require("../manifest.json"),
    loadData: async () => ({
      ...data,
      lastVersion: p.manifest.version,
      schema: 2,
    }),
    app: {
      workspace: { ...stub, activeLeaf: leaf },
      vault: stub,
      metadataCache: stub,
    },
    registerEditorExtension() {},
    registerEvent() {},
    register() {},
    addCommand(c) {
      commands[c.id] = c;
    },
    addSettingTab() {},
  });
  await p.onload();
  const search = commands["search-snippets"].checkCallback;
  assert.ok(commands["open-snippet-manager"]);
  for (const [id] of p.bindings()) assert.ok(commands[id].checkCallback(true));
  assert.ok(search(false));
  assert.equal(notices.length, 1);
  const hits = [],
    card = {
      view: { dom: {}, state: { selection: { main: { empty: true } } } },
      focused: false,
      activate: (k) => hits.push(k),
    };
  p.menus.add(card);
  const sel = leaf.view.canvas.selection;
  sel.add({ nodeEl: { contains: (el) => el === card.view.dom } });
  for (const [id, , , key] of p.bindings()) {
    commands[id].checkCallback(false);
    assert.equal(hits.pop(), key);
  }
  sel.add({});
  search(false);
  assert.equal(hits.length, 0);
  sel.clear();
  search(false);
  assert.equal(hits.length, 0);
  leaf.view = { editor: { cm: card.view } };
  search(false);
  assert.equal(hits.pop(), "trigger");
  card.view.state.selection.main.empty = false;
  search(false);
  assert.equal(hits.length, 0);
  card.view.state.selection.main.empty = true;
  card.view.state.readOnly = true;
  search(false);
  assert.equal(hits.length, 0);
});
