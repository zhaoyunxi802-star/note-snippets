const assert = require("node:assert/strict"),
  test = require("node:test");
const {
  migrate,
  load,
  encode,
  decode,
  validTriggers,
} = require("../src/config");
const {
  reason,
  rename,
  planTag,
  applyTags,
  batchTags,
} = require("../src/sources");
const legacy = {
  source: "x/default.md",
  sourceTag: "#tp",
  trigger: ";;",
  browseTrigger: ";;;",
  aliasSeparator: "|",
  compactEditor: true,
};
const folder = (path, deep = true) => ({ kind: "folder", path, deep });
const note = (path) => ({ kind: "note", path, deep: false });
test("library scopes: explicit default, blacklist priority and exact paths", () => {
  const s = {
    ...legacy,
    include: [folder("x"), note("y.md")],
    exclude: [folder("x/private"), note(legacy.source)],
  };
  const check = (f, tag = false) => reason(s, f, () => tag);
  assert.equal(check(legacy.source), "default");
  assert.equal(check("x/private/q.md", true), "excluded");
  assert.equal(check("x/a/b.md"), "listed");
  assert.equal(check("xx/a.md"), "");
  s.include = [folder("x", false)];
  assert.equal(check("x/a/b.md"), "");
  assert.equal(check("x/b.md"), "listed");
  assert.equal(check("tag.md", true), "tag");
  s.sourceMode = "only";
  assert.equal(check("tag.md", true), "");
  s.sourceMode = "all";
  assert.equal(check("no.md"), "all");
  assert.equal(check("x/private/q.md"), "excluded");
});
test("move and delete rules with folders", () => {
  const s = {
    include: [folder("a"), note("abc/c.md")],
    exclude: [note("a/private.md")],
  };
  assert.ok(rename(s, "a", "tmp/a"));
  assert.equal(s.include[1].path, "abc/c.md");
  assert.equal(s.exclude[0].path, "tmp/a/private.md");
  rename(s, "tmp", null);
  assert.equal(s.include.length, 1);
  assert.equal(s.exclude.length, 0);
});
test("property tags preserve inline tags, order, duplicates, and user changes", () => {
  assert.equal(
    planTag(["Tpic", "other"], "#tp", false).after.join(),
    "Tpic,other,tp",
  );
  assert.equal(planTag("#TP", "#tp", false).skip, "exists");
  assert.equal(planTag(undefined, "#tp", true, true).skip, "inline");
  assert.equal(planTag(undefined, "#tp", false, true).skip, "exists");
  assert.equal(planTag([3], "#tp", true).skip, "format");
  const fm = { tags: ["x", "tp"], title: "keep" },
    row = planTag(fm.tags, "#tp", true);
  applyTags(fm, row, false);
  assert.deepEqual(fm, { tags: ["x"], title: "keep" });
  fm.tags = ["x", "new"];
  assert.throws(() => applyTags(fm, row, true));
  fm.tags = ["x"];
  applyTags(fm, row, true);
  assert.deepEqual(fm.tags, ["x", "tp"]);
});
test("partial tag batch and guarded undo", async () => {
  const a = { path: "a.md" },
    b = { path: "b.md" },
    c = { path: "c.md" };
  const p = {
    app: {
      vault: { getFileByPath: (k) => [a, b].find((f) => f.path === k) },
      fileManager: { processFrontMatter: async (f, fn) => fn(f) },
    },
  };
  const rows = [a, b, c].map((file) => ({
    file,
    path: file.path,
    ...planTag(undefined, "#tp", false),
  }));
  assert.equal((await batchTags(p, rows, false)).ok.length, 2);
  b.tags = ["unrelated"];
  const undo = await batchTags(p, p.undoTags, true);
  assert.equal(undo.failed.length, 1);
  assert.equal(a.tags, undefined);
  assert.deepEqual(b.tags, ["unrelated"]);
});
test("legacy upgrade is backed up before saving and is idempotent", async () => {
  const writes = [];
  let raw = legacy,
    copy = null;
  const adapter = {
    exists: () => false,
    mkdir: () => {},
    write: (f, s) => {
      copy = s;
      writes.push("copy");
    },
    read: () => copy,
  };
  const p = {
    app: { vault: { adapter } },
    manifest: { dir: "plugins/demo", version: "1.3.0-beta.2" },
    loadData: () => raw,
    saveData: (s) => {
      raw = s;
      writes.push("save");
    },
  };
  const s = await load(p);
  assert.deepEqual(JSON.parse(copy), legacy);
  assert.equal(s.advanced, true);
  assert.deepEqual(s.modules, { custom: false, local: false, multi: true });
  assert.equal(s.quickOnly, false);
  assert.equal(require("../src/profiles").profiles(s)[0].source, "all");
  assert.equal(s.compactEditor, true);
  assert.equal(s.trigger, ";;");
  await load(p);
  assert.deepEqual(writes, ["copy", "save"]);
  raw = legacy;
  adapter.read = () => "corrupt";
  await assert.rejects(load(p));
  assert.equal(raw, legacy);
});
test("settings-only migration preserves local records, full restores them", () => {
  const s = migrate(
    {
      ...legacy,
      advanced: true,
      include: [folder("a")],
      library: {
        notes: {
          "N:a.canvas#card:1": [{ localId: "1", alias: "x", body: "X" }],
        },
        usage: {},
      },
    },
    "beta",
  );
  s.progress.steps.nest = 2;
  s.profiles = [
    {
      name: "demo",
      id: "p1",
      keys: { direct: "a" },
      slots: ["F:k"],
      sort: "fixed",
      source: "all",
      trigger: "@@",
    },
  ];
  const v = migrate({}, "beta");
  const a = decode(encode(s, false), v, "beta", false);
  assert.deepEqual(a.library, v.library);
  assert.deepEqual(a.profiles, s.profiles);
  assert.deepEqual(decode(encode(s, true), v, "beta", true), s);
  assert.throws(() => decode(encode(s, false), v, "beta", true));
  assert.throws(() => decode("{}", s, "beta", true));
  assert.throws(() =>
    decode(JSON.stringify({ ...s, schema: 999 }), v, "beta", true),
  );
  assert.throws(() =>
    decode(JSON.stringify({ ...s, source: "../other.md" }), v, "beta", true),
  );
  assert.throws(() =>
    validTriggers(s, { trigger: ";;", browseTrigger: ";;;" }),
  );
});

test("legacy file-scoped local snippets round trip without granting external source access", () => {
  const s = migrate(legacy, "before");
  const owner = "N:file:E:/class notes/第六章.md";
  const items = [{ localId: "test-1", body: "x", alias: "a" }];
  s.library.notes[owner] = items;
  const restore = () => decode(encode(s, true), s, "after", true);
  assert.deepEqual(restore().library.notes[owner], items);
  const source = s.source;
  s.source = owner.slice(2);
  assert.throws(restore);
  s.source = source;
  s.include = [{ kind: "note", path: owner.slice(2), deep: false }];
  assert.throws(restore);
  s.include = [];
  for (const bad of [
    "N:file:D:/a/../b.md",
    "N:file:Z://abc.md",
    "N:file:E:/x.exe",
    "N:../../x.md",
  ]) {
    s.library.notes = { [bad]: items };
    assert.throws(restore);
  }
});

test("1.3.0 retains tagged-only sources without enabling unrelated features", () => {
  const upgrade = (old) => migrate(old, "1.3.0");
  for (const old of [
    {},
    { ...legacy, sourceTag: "" },
    { ...legacy, advanced: false },
  ]) {
    assert.equal(upgrade(old).modules.multi, false);
  }
  const tagged = upgrade({ ...legacy, source: "", sourceTag: "#math" });
  assert.equal(tagged.modules.multi, true);
  assert.equal(tagged.quickOnly, false);
  assert.equal(
    reason(tagged, "other.md", () => true),
    "tag",
  );
  assert.deepEqual(upgrade(tagged), tagged);
  const beta = {
    ...tagged,
    quickOnly: true,
    modules: { custom: true, local: true, multi: false },
  };
  assert.deepEqual(upgrade(beta), beta);
});
