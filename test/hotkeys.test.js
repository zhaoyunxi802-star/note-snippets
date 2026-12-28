const test = require("node:test");
const assert = require("node:assert/strict");
const {
  label,
  readBindings,
  describeShortcut,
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
test("show only the requested inline shortcut in the plugin namespace and filter the native tab", () => {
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
  const { command, captions } = describeShortcut(plugin, "profile-a");
  assert.deepEqual(captions, ["Ctrl + X"]);
  assert.deepEqual(describeShortcut(plugin, "profile-b").captions, []);
  assert.equal(openHotkeys(plugin, command), true);
  assert.equal(filter, "Test: A");
});

test("Only remove confirmed stale profile keys, preserving disabled and shared bindings", async () => {
  const { unusedBindings, clearUnused } = require("../src/hotkeys");
  const prefix = "note-snippets:profile-",
    id = "11111111-0000-4000-8000-000000000001",
    gone = prefix + id,
    disabled = id.replace(/^1/, "2");
  const list = [{ modifiers: ["Alt"], key: "F" }];
  const customKeys = {
    [gone]: list,
    [prefix + disabled]: list,
    [prefix + "nsHere"]: list,
    ["other:profile-" + id]: list,
  };
  const h = {
    customKeys,
    removeHotkeys(k) {
      delete customKeys[k];
    },
    setHotkeys(k, v) {
      customKeys[k] = v;
    },
    async save() {
      throw Error("disk");
    },
  };
  const p = {
    settings: { profiles: [{ id: disabled, enabled: false }] },
    manifest: { id: "note-snippets" },
    app: { hotkeyManager: h },
  };
  assert.deepEqual(
    unusedBindings(p).map((x) => x.id),
    [gone],
  );
  const [row] = unusedBindings(p);
  p.settings.profiles.push({ id });
  assert.equal(await clearUnused(p, row), false);
  p.settings.profiles.pop();
  customKeys[gone] = [{ modifiers: [], key: "Z" }];
  assert.equal(await clearUnused(p, row), false);
  customKeys[gone] = list;
  await assert.rejects(clearUnused(p, row), /disk/);
  assert.deepEqual(customKeys[gone], list);
  h.save = async () => {};
  assert.equal(await clearUnused(p, row), true);
  assert.equal(Object.keys(customKeys).length, 3);
  assert.deepEqual(customKeys[prefix + "nsHere"], list);
});
