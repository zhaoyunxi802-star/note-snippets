const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  trackIME,
  imeKey,
  composing,
  context,
  rowCommand,
  registerRowActions,
} = require("../src/keyboard");
const { commandConflicts } = require("../src/hotkeys");
const { migrate } = require("../src/config");
const { localOwners } = require("../src/conflicts");
const zh = (a) => a;
function sample() {
  const calls = [];
  return {
    calls,
    focused: true,
    from: 0,
    selected: 0,
    firstRendered: 0,
    rows: [{ type: "entry" }],
    popup: { isConnected: true },
    items: { children: [{ querySelector: () => ({}) }] },
    view: { state: { selection: { main: { empty: true }, ranges: [{}] } } },
    runAction(r, a) {
      calls.push(a);
    },
  };
}
test("Only the top layer routes candidate actions", () => {
  const m = sample();
  assert.equal(context(m), "results");
  for (const key of [
    "detail",
    "deleteAction",
    "sourceInput",
    "locating",
    "compositionActive",
    "saving",
    "deleting",
    "destroyed",
  ]) {
    m[key] = true;
    assert(!rowCommand(m, "edit", false), key);
    m[key] = false;
  }
  assert.deepEqual(m.calls, []);
});
test("Edit and Bind register unassigned, checks never open dialogs", () => {
  const m = sample(),
    entries = [];
  registerRowActions(
    { currentMenu: () => m, addCommand: (c) => entries.push(c) },
    zh,
  );
  assert.deepEqual(
    entries.map((c) => c.id),
    ["candidate-edit", "candidate-bind"],
  );
  for (const c of entries) {
    assert(!c.hotkeys);
    assert(c.checkCallback(true));
  }
  assert.deepEqual(m.calls, []);
  entries.forEach((c) => c.checkCallback(false));
  assert.deepEqual(m.calls, ["edit", "bind"]);
});
test("No target guessing for duplicate, unavailable or noneditable results", () => {
  for (const change of [
    (m) => (m.focused = false),
    (m) => (m.view.state.readOnly = true),
    (m) => (m.view.state.selection.main.empty = false),
    (m) => m.view.state.selection.ranges.push({}),
    (m) => (m.rows[0].origins = new Set(["a", "b"])),
    (m) => (m.items.children = []),
    (m) => (m.popup.isConnected = false),
  ]) {
    const m = sample();
    change(m);
    assert(!rowCommand(m, "bind", false));
    assert.equal(m.calls.length, 0);
  }
});
test("Neither raw 229 nor Process nor Unidentified is a navigation key", () => {
  for (const e of [
    { keyCode: 229, key: "Enter" },
    { key: "Process", code: "KeyS" },
    { key: "Unidentified", code: "Digit1" },
    { key: "Dead" },
    { key: "Tab", isComposing: true },
  ]) {
    const m = sample();
    m.win = { event: { ...e, type: "keydown" } };
    assert(imeKey(e));
    assert(!rowCommand(m, "edit", false));
  }
  assert(!imeKey({ key: "s", code: "KeyS" }));
});
test("Composition belongs to its own target until end or blur without isComposing", () => {
  const p = new EventTarget(),
    other = new EventTarget(),
    m = sample();
  m.pickTarget = p;
  trackIME(p);
  trackIME(p);
  for (const type of ["compositionend", "blur"]) {
    p.dispatchEvent(new Event("compositionstart"));
    assert(composing(m));
    assert(!rowCommand(m, "bind", true));
    for (const key of [" ", "Tab", "Enter", "ArrowDown", "s"]) {
      assert(imeKey({ key, currentTarget: p }));
      assert(!imeKey({ key, currentTarget: other }));
    }
    p.dispatchEvent(new Event(type));
    assert(!composing(m));
    assert(rowCommand(m, "edit", true));
  }
});
function groups(ids, key, mods = [], opt = {}) {
  const commands = Object.fromEntries(
    ids.map((id) => ["ns:" + id, { name: id }]),
  );
  return commandConflicts({
    manifest: { id: "ns" },
    settings: migrate(
      {
        advanced: true,
        modules: { custom: true },
        allowPreview: true,
        showBind: true,
        manualZoom: true,
        keys: { next: "s" },
        ...opt,
      },
      "dev",
    ),
    app: {
      commands: { commands },
      hotkeyManager: { getHotkeys: () => [{ key, modifiers: mods }] },
    },
  });
}
test("Independent layers are not reported as overlapping local actions", () => {
  assert.equal(
    groups(["preview-back", "candidate-edit", "next-field"], "J", ["Alt"])
      .length,
    0,
  );
  assert.equal(
    groups(["preview-expand", "candidate-edit"], "J", ["Alt"]).length,
    1,
  );
  assert.equal(
    groups(["candidate-bind", "candidate-edit"], "J", ["Alt"]).length,
    1,
  );
  assert.equal(
    groups(["preview-source", "preview-fit"], "J", ["Alt"]).length,
    1,
  );
});
test("Only unmodified candidate keys conflict with in-scope selection and direct keys", () => {
  assert.match(groups(["candidate-edit"], "s")[0].owners.join(), /下一条/);
  assert.match(groups(["candidate-edit"], "1")[0].owners.join(), /直选键/);
  assert.equal(groups(["candidate-edit"], "s", ["Alt"]).length, 0);
  assert.equal(groups(["preview-back"], "s").length, 0);
  assert.equal(
    groups(["candidate-edit"], "s", [], {
      advanced: false,
      modules: { custom: false },
    }).length,
    0,
  );
  assert.equal(groups(["next-field"], "Tab").length, 0);
});
test("Space reports confirmation or literal input, Shift+Space remains literal", () => {
  assert.deepEqual(
    localOwners({ confirmKey: "both" }, "results", "SPACE", false, zh),
    ["空格确认候选"],
  );
  assert.deepEqual(
    localOwners({ confirmKey: "enter" }, "results", "SPACE", false, zh),
    ["输入字面空格"],
  );
  assert.deepEqual(
    localOwners({ confirmKey: "both" }, "results", "SPACE", true, zh),
    ["输入字面空格"],
  );
});

test("Disjoint native commands still need a separate duplicate registration advisory", () => {
  const warnings = [];
  const conflicts = commandConflicts(
    {
      manifest: { id: "ns" },
      app: {
        commands: {
          commands: { "ns:preview-back": {}, "ns:preview-expand": {} },
        },
        hotkeyManager: { getHotkeys: () => [{ key: "V", modifiers: ["Alt"] }] },
      },
    },
    false,
    zh,
    warnings,
  );
  assert.equal(conflicts.length, 0);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].commands.length, 2);
});
