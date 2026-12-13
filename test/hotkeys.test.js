const test = require("node:test");
const assert = require("node:assert/strict");
const {
  label,
  readBindings,
  listCommands,
  openHotkeys,
} = require("../src/hotkeys");
const { migrate, decode, encode, validTriggers } = require("../src/config");
test("optional triggers survive migration, export, and import independently", () => {
  for (const trigger of ["", ";;"])
    for (const browseTrigger of ["", ";;;"]) {
      const s = migrate(
        {
          trigger,
          browseTrigger,
          dualTriggers: true,
          profiles: [{ id: "p", name: "profile", trigger: "" }],
        },
        "beta",
      );
      validTriggers(s);
      const copy = decode(encode(s, false), migrate({}, "old"), "new", false);
      assert.equal(copy.trigger, trigger);
      assert.equal(copy.browseTrigger, browseTrigger);
    }
  assert.throws(
    () => validTriggers(migrate({ trigger: "a b" }, "beta")),
    /whitespace/,
  );
});
test("show all shortcuts, respect explicit removal and handle an unavailable manager", () => {
  const a = { key: "a", modifiers: ["Mod", "Shift"] },
    b = { code: "Digit2", modifiers: ["Alt"] };
  const app = {
    hotkeyManager: {
      getHotkeys: (id) => ({ empty: [], pair: [a, b] })[id],
      getDefaultHotkeys: () => [a],
    },
  };
  assert.deepEqual(readBindings(app, "empty"), []);
  assert.deepEqual(readBindings(app, "default"), [a]);
  assert.deepEqual(
    readBindings(app, "pair").map((k) => label(k)),
    ["Ctrl + Shift + A", "Alt + 2"],
  );
  assert.equal(label(a, true), "⌘⇧A");
  assert.equal(readBindings({}, "x"), null);
});
test("read custom and paused profiles in current plugin namespace and filter the native tab", () => {
  let filter = "";
  const plugin = {
    manifest: { id: "preview" },
    settings: {
      advanced: true,
      profiles: [
        { id: "a", enabled: true },
        { id: "b", enabled: false, name: "B" },
      ],
    },
    bindings: () => [["profile-a", "A", "A"]],
    app: {
      commands: { commands: { "preview:profile-a": { name: "Test: A" } } },
      hotkeyManager: {
        getHotkeys: (id) =>
          id === "preview:profile-a" ? [{ key: "x", modifiers: ["Mod"] }] : [],
      },
      setting: {
        openTabById: (id) => {
          assert.equal(id, "hotkeys");
          return { setQuery: (q) => (filter = q) };
        },
      },
    },
  };
  const list = listCommands(plugin);
  assert.equal(list[0].bindings.length, 1);
  assert.equal(list.at(-1).disabled, true);
  assert.equal(openHotkeys(plugin, list[0].command), true);
  assert.equal(filter, "Test: A");
});
