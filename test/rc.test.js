const { test } = require("node:test");
const assert = require("node:assert/strict");
const { composing } = require("../src/keyboard");
const { migrate, validate, encode, decode } = require("../src/config");

test("Only a verified stale preedit after blur releases the editor", () => {
  const menu = { view: { composing: true, compositionStarted: true } };
  assert.ok(composing(menu));
  menu.orphanedPreedit = true;
  assert.ok(!composing(menu));
  menu.view.compositionStarted = false;
  assert.ok(composing(menu));
});

test("Fresh composition and native IME signals always beat blur recovery", () => {
  const menu = {
    view: { composing: true, compositionStarted: true },
    orphanedPreedit: true,
  };
  for (const signal of [
    { isComposing: true },
    { keyCode: 229 },
    { key: "Process" },
    { key: "Unidentified" },
  ]) {
    assert.ok(composing(menu, { type: "keydown", ...signal }));
  }
  menu.compositionActive = true;
  assert.ok(composing(menu));
});

test("Stable migration retains explicit delete choice and future fields", () => {
  const { version } = require("../manifest.json");
  for (const confirmDelete of [false, true]) {
    const data = {
      lastVersion: "1.3.2",
      source: "Course/Examples.md",
      trigger: ";;",
      confirmDelete,
      futureField: { keep: 3 },
    };
    const next = validate(migrate(data, version));
    const full = decode(encode(next, true), next, version, true);
    for (const k of Object.keys(data).filter((k) => k !== "lastVersion")) {
      assert.deepEqual(full[k], data[k]);
    }
    assert.ok(!full.allowPreview && !full.manualZoom);
  }
});
