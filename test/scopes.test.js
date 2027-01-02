const { test } = require("node:test");
const assert = require("node:assert/strict");
const { sourceIndex, relocate, findRows } = require("../src/profiles");
const { indexNote } = require("../src/format");
const { migrate, validate, encode, decode } = require("../src/config");
const { version } = require("../manifest.json");
const data = { entries: [], shortcuts: [], headings: [] };
for (const file of ["X/A.md", "B.md", "unrelated.md"]) {
  const src = indexNote("before\n# Alpha\none\n## Sub\ntwo\n# Beta\nthree");
  for (const k of Object.keys(data))
    for (const row of src[k])
      data[k].push({ ...row, source: { path: file }, key: file + row.body });
}
const profile = {
  id: "my",
  name: "My",
  trigger: "!:",
  sort: "original",
  source: "group",
  file: "X/A.md",
  group: "Alpha",
  extraScopes: [
    { file: "X/A.md", group: "Alpha/Sub" },
    { file: "B.md", group: "Beta" },
  ],
};
test("Multiple notes restrict results and exclude inactive/removed sources", () => {
  const p = {
    source: "file",
    file: "X/A.md",
    extraScopes: [{ file: "B.md" }, { file: "missing.md" }],
  };
  const idx = sourceIndex(data, [], p, {});
  assert.equal(idx.entries.length, 8);
  assert.equal(idx.headings.length, 6);
  assert(idx.entries.every((e) => e.source.path !== "unrelated.md"));
});
test("Parent and child scopes across notes include children exactly once", () => {
  const idx = sourceIndex(data, [], profile, {});
  assert.deepEqual(
    idx.entries.map((e) => e.body),
    ["one", "two", "three"],
  );
  assert.deepEqual(
    idx.headings.map((h) => h.name),
    ["Alpha", "Sub", "Beta"],
  );
  assert.deepEqual(
    sourceIndex(
      data,
      [],
      { ...profile, extraScopes: undefined },
      {},
    ).entries.map((e) => e.body),
    ["one", "two"],
  );
});
test("Entry search and fixed slots cannot widen an explicit selection", () => {
  const plugin = {
    index: data,
    settings: { advanced: true, aliasSeparator: "|" },
    library: { notes: {}, usage: {} },
    app: { vault: { getFileByPath: () => ({}) } },
    sources: { get: () => ({ indexed: { entries: [] } }) },
  };
  const list = (p, raw = "", within) =>
    findRows(plugin, p, "qx", raw, null, false, false, within).map(
      (r) => r.entry?.key,
    );
  assert.deepEqual(list(profile), ["X/A.mdone", "X/A.mdtwo", "B.mdthree"]);
  assert.deepEqual(list(profile, "three"), ["B.mdthree"]);
  assert.deepEqual(
    list({ ...profile, sort: "fixed", slots: ["B.mdthree", "X/A.mdthree"] }),
    ["B.mdthree"],
  );
  assert.deepEqual(
    list(
      profile,
      "",
      sourceIndex(data, [], { source: "file", file: "B.md" }, {}),
    ),
    ["B.mdthree"],
  );
});
test("Additional scopes round-trip and follow both folder and note renames", () => {
  const s = validate(
    migrate({ advanced: true, profiles: [structuredClone(profile)] }, version),
  );
  const copy = decode(encode(s, true), s, version, true);
  assert.deepEqual(copy.profiles[0].extraScopes, profile.extraScopes);
  assert(relocate(copy.library, copy, "X", "Z"));
  assert(relocate(copy.library, copy, "B.md", "D.md"));
  assert.equal(copy.profiles[0].file, "Z/A.md");
  assert.deepEqual(
    copy.profiles[0].extraScopes.map((x) => x.file),
    ["Z/A.md", "D.md"],
  );
});
test("Reject duplicate, empty group or invalid paths in imported scopes", () => {
  for (const extraScopes of [
    [{ file: "X/A.md", group: "Alpha" }],
    [{ file: "../bad.md", group: "Beta" }],
    [{ file: "B.md", group: "" }],
    {},
  ])
    assert.throws(() =>
      validate(
        migrate(
          { advanced: true, profiles: [{ ...profile, extraScopes }] },
          version,
        ),
      ),
    );
});
