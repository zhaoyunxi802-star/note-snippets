const test = require("node:test"),
  assert = require("node:assert/strict");
const { allowed, cycle, resultActions } = require("../src/keyboard");
const { migrate, validate } = require("../src/config");
const { guideFor } = require("../src/features");
const { commandConflicts } = require("../src/hotkeys");
const row = { type: "entry", entry: { key: "f" } };
const settings = {
  allowPreview: true,
  manualZoom: false,
  showBind: true,
  advanced: true,
};
const plugin = { settings, canDelete: () => true, writable: () => true };
const profile = { sort: "original" };
test("Absent flags never auto-enable on new or upgraded vaults", () => {
  for (const saved of [
    {},
    {
      lastVersion: "1.3.3-beta.8",
      trigger: "--",
      showBind: true,
      advanced: true,
    },
  ]) {
    const s = migrate(saved, "1.3.3-beta.9");
    assert.equal(s.allowPreview, false);
    assert.equal(s.manualZoom, false);
    assert.equal(s.trigger, saved.trigger || "//");
    assert.equal(s.showBind, !!saved.showBind);
    validate(s);
  }
});
test("Preview and zoom offers are independent, one-time and survive reload", () => {
  const s = migrate({}, "dev");
  for (const [flag, lesson] of [
    ["allowPreview", "reader"],
    ["manualZoom", "zoom"],
  ]) {
    s[flag] = true;
    assert.equal(guideFor(s, flag, true), lesson);
    assert(!guideFor(s, flag, true));
    s.progress.steps[lesson] = 0;
    assert(!guideFor(migrate(s, "dev"), flag, true));
  }
  validate(s);
});
test("Zoom saved but disabled with preview; fit never requires zoom", () => {
  for (const key of ["smaller", "larger", "reset"]) {
    assert(!allowed({ manualZoom: true }, key));
    assert(!allowed(settings, key));
    assert(allowed({ ...settings, manualZoom: true }, key));
  }
  for (const key of ["expand", "source", "fit", "back"])
    assert(allowed(settings, key));
});
test("Same action order on keyboard and pointer, respecting fixed profile", () => {
  assert.deepEqual(resultActions(plugin, row, profile), [
    "edit",
    "expand",
    "delete",
    "bind",
  ]);
  assert.deepEqual(resultActions(plugin, row, { sort: "fixed" }), [
    "edit",
    "expand",
    "delete",
  ]);
  assert.deepEqual(
    resultActions(plugin, { type: "heading", heading: {} }, profile),
    ["edit", "delete"],
  );
});
test("One preview only or no actions on read-only entries", () => {
  const readOnly = { settings: { allowPreview: true } };
  assert.deepEqual(resultActions(readOnly, row, profile), ["expand"]);
  assert.deepEqual(resultActions({ settings: {} }, row, profile), []);
});
test("Merged items cannot expose editing until a specific source is chosen", () => {
  const item = { ...row, origins: new Set(["a", "b"]) };
  assert.deepEqual(resultActions(plugin, item, profile), ["expand", "origin"]);
  assert.deepEqual(resultActions({ ...plugin, settings: {} }, item, profile), [
    "origin",
  ]);
});
test("Local entries offer promotion, never Bind", () => {
  assert.deepEqual(
    resultActions(
      plugin,
      { type: "entry", entry: { localId: "a", key: "x" } },
      profile,
    ),
    ["edit", "expand", "delete", "promote"],
  );
});
test("Forward and reverse cycle wrap on the current layer", () => {
  const list = ["rendered", "source", "fit"];
  assert.equal(cycle(list, "rendered", true), "fit");
  assert.equal(cycle(list, "fit", false), "rendered");
  assert.equal(cycle(["expand"], "expand", true), "expand");
});
test("Disabled zoom native assignments stay intact without conflict noise", () => {
  const key = { key: "Q", modifiers: ["Alt"] };
  const p = {
    manifest: { id: "ns" },
    settings,
    app: {
      commands: {
        commands: { "ns:preview-larger": {}, "ns:preview-source": {} },
      },
      hotkeyManager: { getHotkeys: () => [key] },
    },
  };
  assert.equal(commandConflicts(p).length, 0);
  p.settings = { ...settings, manualZoom: true };
  assert.equal(commandConflicts(p).length, 1);
});

test("Right opens actions only in results, not in preview or fields", () => {
  const { localOwners } = require("../src/conflicts");
  const owners = (layer) =>
    localOwners({}, layer, "ARROWRIGHT", false, (zh) => zh);
  assert.deepEqual(owners("results"), ["打开候选操作或进入下一级"]);
  assert.deepEqual(owners("fields"), []);
  assert(!owners("detail").includes(owners("results")[0]));
});
