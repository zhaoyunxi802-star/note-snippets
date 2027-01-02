const { test } = require("node:test"),
  assert = require("node:assert/strict");
const Module = require("module"),
  orig = Module._load,
  notices = [];
let currentApi = false;
Module._load = function (id, ...args) {
  if (id === "obsidian")
    return new Proxy(
      {
        getLanguage: () => "zh",
        requireApiVersion: (version) => currentApi && version === "1.16.0",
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
    listeners = new Map(),
    stub = {
      on(event, fn) {
        listeners.set(event, fn);
      },
      onLayoutReady() {},
    };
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
  assert(
    !commands["next-field"] && !commands["previous-field"],
    "desktop keeps its existing command list",
  );
  for (const event of ["canvas-menu", "link-menu", "file-menu"])
    assert(!listeners.has(event));
  const selectionMenu = listeners.get("editor-menu");
  const actions = [];
  const menu = {
    addItem(build) {
      const action = {
        setTitle(title) {
          this.title = title;
          return this;
        },
        setIcon() {
          return this;
        },
        onClick(cb) {
          this.run = cb;
          return this;
        },
      };
      build(action);
      actions.push(action);
    },
  };
  selectionMenu(menu, { getSelection: () => "" });
  assert.equal(actions.length, 0);
  const editorFile = p.editorFile;
  const oldSettings = p.settings;
  p.settings = { ...oldSettings, advanced: true, modules: { local: true } };
  p.editorFile = () => ({
    path: "Demo.canvas",
    canvas: { path: "Demo.canvas" },
  });
  selectionMenu(menu, { cm: {}, getSelection: () => "sample" });
  assert.deepEqual(
    actions.map((a) => a.title),
    ["收录到本白板", "收录到素材笔记"],
  );
  p.editorFile = editorFile;
  p.settings = oldSettings;
  for (const cmd of Object.values(commands))
    assert.equal(cmd.aliases, undefined);
  const search = commands["search-snippets"].checkCallback;
  const labels = {
    "open-snippet-manager": "打开素材管理器",
    "search-snippets": "搜索素材",
    "browse-snippet-headings": "浏览素材分组",
    "candidate-edit": "候选 · 编辑当前素材或分组",
    "candidate-bind": "候选 · 为当前素材绑键",
    "capture-local": "收录选区为临时素材",
    "start-tutorial": "开始入门练习",
    "profile-nsVault": "搜索全部来源",
    "profile-nsLocation": "按路径查找素材",
    "profile-nsHere": "搜索临时素材",
  };
  for (const [id, cmd] of Object.entries(commands)) {
    const profile = p.settings.profiles.find((v) => id === "profile-" + v.id);
    if (id.startsWith("preview-")) {
      assert.match(cmd.name, /^预览 · /);
      assert.equal(cmd.checkCallback(true), false);
      continue;
    }
    assert.equal(cmd.name, labels[id] ?? "自定义搜索 · " + profile.name);
  }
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
  leaf.view.editor = { cm: card.view };
  card.view.dom.isConnected = false;
  search(false);
  assert.equal(hits.length, 0);
  card.view.dom.isConnected = true;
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
  const original = Object.keys(commands);
  currentApi = true;
  try {
    await p.onload();
    assert.deepEqual(Object.keys(commands), original);
    assert(commands["search-snippets"].aliases?.includes("公式"));
    assert(commands["capture-local"].aliases?.includes("白板"));
    assert(commands["browse-snippet-headings"].aliases?.includes("标题"));
    for (const cmd of Object.values(commands)) assert(!cmd.hotkeys);
  } finally {
    currentApi = false;
  }
});
