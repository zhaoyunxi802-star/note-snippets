const test = require("node:test");
const assert = require("node:assert/strict");
const { migrate, validate, encode, decode } = require("../src/config");
const {
  profiles,
  findRows,
  detect,
  library,
  localValue,
  noteKey,
} = require("../src/profiles");
test("Fresh install and upgrades have scoped commands and preserve existing preferences", () => {
  for (const value of [undefined, false, true]) {
    const updated = validate(
      migrate({ advanced: true, showBind: value }, "12"),
    );
    assert.equal(updated.showBind, value === true);
  }
  const fresh = validate(migrate({}, "7"));
  assert.deepEqual(
    profiles(fresh).map((p) => p.trigger),
    ["//", "///"],
  );
  const custom = validate(
    migrate(
      {
        source: "default.md",
        advanced: true,
        trigger: "--",
        browseTrigger: "---",
        profiles: [{ id: "existing", trigger: "--?", name: "old" }],
        localTrigger: "--.",
        dualTriggers: true,
        progress: { done: ["rank"] },
      },
      "7",
    ),
  );
  assert.equal(custom.vaultTrigger, "");
  assert.equal(custom.hereTrigger, "");
  assert.equal(custom.locationTrigger, "--@");
  assert.equal(detect(profiles(custom), "--？", true).id, "existing");
  assert.deepEqual(custom.progress.done, ["rank"]);
  assert.equal(profiles(custom)[0].source, "quick");
  custom.quickOnly = false;
  custom.locationTrigger = "";
  const round = decode(encode(custom, true), fresh, "7", true);
  assert.equal(profiles(round)[0].source, "all");
  assert.equal(round.locationTrigger, "");
});
test("Opt-out and full-width collisions preserve command-only access", () => {
  const s = migrate({ trigger: "", browseTrigger: "", advanced: true }, "7");
  assert.ok(profiles(s).every((p) => !p.trigger));
  assert.throws(() =>
    validate({
      ...s,
      dualTriggers: true,
      vaultTrigger: "//?",
      locationTrigger: "／／？",
    }),
  );
  const preset = validate(
    migrate(
      { advanced: true, dualTriggers: true, localTrigger: "／／？" },
      "7",
    ),
  );
  assert.equal(preset.vaultTrigger, "");
  assert.equal(detect(profiles(preset), "／／＠", true).id, "nsLocation");
});
test("Restore path routes and respect explicitly configured legacy bindings", () => {
  const settings = migrate(
    {
      trigger: "//",
      vaultTrigger: "//?",
      locationTrigger: "//@",
      progress: {
        choices: { vaultTrigger: "applied", locationTrigger: "applied" },
      },
    },
    "9",
  );
  assert.deepEqual(
    [settings.vaultTrigger, settings.locationTrigger],
    ["//?", "//@"],
  );
  const custom = validate(
    migrate(
      {
        ...settings,
        showBind: false,
        locationTrigger: "++",
        vaultTrigger: "!!",
      },
      "9",
    ),
  );
  const restored = decode(encode(custom, true), settings, "9", true);
  assert.deepEqual(
    [restored.showBind, restored.locationTrigger, restored.vaultTrigger],
    [false, "++", "!!"],
  );
});
test("Do not leak linked note local entries into the canvas-only route", () => {
  const owner = { path: "board.canvas", canvas: {}, note: { path: "card.md" } };
  const settings = migrate({ advanced: true, source: "main.md" }, "7");
  const lib = library();
  for (const path of ["board.canvas", "card.md"])
    lib.notes[noteKey(path)] = [localValue({ term: path, alias: "" }, path)];
  const plugin = {
    settings,
    library: lib,
    index: { entries: [], headings: [], shortcuts: [] },
  };
  const routes = profiles(settings);
  assert.deepEqual(
    findRows(
      plugin,
      routes.find((p) => p.id === "nsHere"),
      owner,
      "",
    ).map((x) => x.body),
    ["board.canvas"],
  );
  assert.equal(findRows(plugin, routes[0], owner, "").length, 2);
});
test("Quick search reads only the default index and local captures", () => {
  const file = { path: "a.md" },
    index = {
      entries: [{ body: "active", source: file, path: [] }],
      headings: [],
      shortcuts: [],
    };
  const settings = migrate({ advanced: true, source: file.path }, "7");
  const plugin = {
    settings,
    library: library(),
    app: { vault: { getFileByPath: () => file } },
    sources: new Map([[file, { indexed: index }]]),
    index: {
      get entries() {
        throw Error("full scan");
      },
    },
  };
  assert.equal(
    findRows(plugin, profiles(settings)[0], { path: "doc.md" }, "act")[0].body,
    "active",
  );
});
test("Paging defaults, bounds and settings roundtrip", () => {
  const s = migrate({}, "1.3.2");
  assert.equal(s.visibleRows, 6);
  assert.equal(s.paging, false);
  Object.assign(s, {
    visibleRows: 3,
    paging: true,
    pagePrev: "[",
    pageNext: "]",
  });
  const copy = decode(encode(s, false), migrate({}, "old"), "new", false);
  assert.equal(copy.pageNext, "]");
  assert.equal(copy.visibleRows, 3);
  assert.equal(copy.paging, true);
  for (const bad of [
    { visibleRows: 21 },
    { visibleRows: -1 },
    { pageNext: "[" },
    { pageNext: "  " },
  ]) {
    assert.throws(() => validate({ ...s, ...bad }));
  }
});
