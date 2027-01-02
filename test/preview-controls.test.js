const { test } = require("node:test");
const assert = require("node:assert/strict");
const { migrate } = require("../src/config");
const { guideFor, toggleModule } = require("../src/features");
const Module = require("node:module"),
  original = Module._load;
Module._load = function (id, ...args) {
  return id === "obsidian"
    ? { getLanguage: () => "en" }
    : original.call(this, id, ...args);
};
const {
  registerPreviews,
  previewCommand,
  detailKey,
} = require("../src/detail");
Module._load = original;
const version = require("../manifest.json").version;

test("Seven context actions register without global keys and do not run outside results", () => {
  const commands = new Map();
  registerPreviews({
    currentMenu: () => null,
    addCommand: (c) => commands.set(c.id, c),
  });
  assert.equal(commands.size, 7);
  for (const c of commands.values()) {
    assert(!c.hotkeys);
    assert.equal(c.checkCallback(true), false);
    assert.equal(c.checkCallback(false), false);
  }
});
function sample() {
  const count = { n: 0 };
  const control = {
    isConnected: true,
    click() {
      count.n++;
    },
  };
  const menu = {
    plugin: { settings: { allowPreview: true, manualZoom: true } },
    from: 0,
    focused: true,
    popup: { isConnected: true },
    view: { state: { selection: { main: { empty: true }, ranges: [{}] } } },
    selected: 0,
    rows: [{ type: "entry" }],
    detail: { controls: { fit: control } },
  };
  return { menu, count, control };
}
test("Checks are side effect free and disabled fit is unavailable in source mode", () => {
  const { menu, count, control } = sample();
  assert(previewCommand(menu, "fit", true));
  assert.equal(count.n, 0);
  assert(previewCommand(menu, "fit", false));
  assert.equal(count.n, 1);
  for (const k of ["hidden", "disabled"]) {
    control[k] = true;
    assert(!previewCommand(menu, "fit", false));
    control[k] = false;
  }
  assert.equal(count.n, 1);
});
test("No preview action on selections, composing, inactive or ambiguous cards", () => {
  for (const change of [
    (m) => (m.focused = false),
    (m) => (m.destroyed = true),
    (m) => (m.sourceInput = {}),
    (m) => (m.deleteAction = {}),
    (m) => (m.popup.isConnected = false),
    (m) => (m.view.state.readOnly = true),
    (m) => (m.view.state.selection.main.empty = false),
    (m) => m.view.state.selection.ranges.push({}),
    (m) => (m.rows[0].type = "heading"),
    (m) => (m.view.composing = true),
    (m) => (m.compositionActive = true),
  ]) {
    const { menu, count } = sample();
    change(menu);
    assert(!previewCommand(menu, "fit", false));
    assert.equal(count.n, 0);
  }
});
test("Old Alt combinations are not consumed by the preview keyboard handler", () => {
  const { menu } = sample();
  for (const key of ["v", "w", "/", "-", "=", "0"])
    assert.equal(detailKey(menu, { key, altKey: true }), false);
});
for (const [key, topic] of Object.entries({
  custom: "rank",
  local: "local",
  multi: "routes",
  showBind: "slots",
})) {
  test("First switch once, then skip/reload/reenable: " + key, () => {
    const base = migrate(
      { progress: { offered: true }, advanced: false },
      version,
    );
    const flip = (s, on) =>
      key === "showBind" ? { ...s, showBind: on } : toggleModule(s, key, on);
    const next = flip(base, true);
    assert.equal(guideFor(next, key, true), topic);
    assert.equal(base.progress.guides, undefined);
    assert.equal(next.progress.offered, true);
    const off = flip(migrate(next, version), false);
    assert(!guideFor(off, key, false));
    assert(!guideFor(flip(off, true), key, true));
    const old = flip(base, true);
    const disabled = flip(old, false);
    assert(!guideFor(disabled, key, false));
    assert(!guideFor(flip(disabled, true), key, true));
    for (const progress of [
      { done: [topic] },
      { offered: { [key]: true } },
      { steps: { [topic]: 1 } },
    ])
      assert(!guideFor(migrate({ progress }, version), key, true));
  });
}
