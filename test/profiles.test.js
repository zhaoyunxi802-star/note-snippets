const test = require("node:test"),
  assert = require("node:assert/strict");
const { indexNote, expand } = require("../src/format");
const {
  library,
  noteKey,
  localEntries,
  entryKey,
  profiles,
  detect,
  findRows,
  keysFor,
  keyError,
  recordUse,
  relocate,
  triggerConflict,
} = require("../src/profiles");
const { Trail } = require("../src/trail");
const path = "中文/甲.md";
function setup() {
  const index = indexNote(
    "first\nsecond\n# 字母\n| 片段别称 | 插入内容 |\n| --- | --- |\n| @a | \\alpha |\n| @a2 | \\aleph |\n# 其他\nthird",
  );
  for (const item of [
    ...index.entries,
    ...index.headings,
    ...index.shortcuts,
  ]) {
    item.source = { path: "x/s.md" };
    if (item.body) item.key = entryKey(item);
  }
  const settings = {
    source: "x/s.md",
    trigger: "--",
    browseTrigger: "---",
    aliasSeparator: "|",
    profiles: [],
  };
  const plugin = { index, settings, library: library(), writable: () => true };
  const [main, groups] = profiles(settings);
  return {
    plugin,
    settings,
    main,
    groups,
    entries: index.entries,
    lib: plugin.library,
    get: (q = "", p = main, n = path) =>
      findRows(plugin, p, n, q, undefined, p.id === "browse"),
  };
}
test("cold start keeps root order; repeated group items surface only in their own note", () => {
  const { entries, lib, get, main } = setup();
  assert.deepEqual(
    get().map((x) => x.body),
    ["first", "second"],
  );
  for (let i = 0; i < 7; i++) recordUse(lib, entries[2].key, path);
  recordUse(lib, entries[1].key, path);
  assert.equal(get()[0].body, "\\alpha");
  assert(!get("", main, "乙.md").some((x) => x.body === "\\alpha"));
  assert.equal(get("", { ...main, sort: "original" })[0].body, "first");
});
test("exact aliases beat popular prefixes and scoped results do not leak", () => {
  const { entries, lib, get, groups } = setup();
  for (let i = 0; i < 24; i++) recordUse(lib, entries[3].key, path);
  assert.equal(get("@a")[0].body, "\\alpha");
  assert.deepEqual(
    get("", groups).map((r) => r.label),
    ["字母", "其他"],
  );
  assert.deepEqual(
    get("其他/", groups).map((r) => r.body),
    ["third"],
  );
  assert.equal(get("new|alias")[0].type, "add");
});
test("custom profiles filter by source/group, order by frequency or recency and limit", () => {
  const { entries, lib, get } = setup();
  const p = {
    id: "custom",
    source: "group",
    file: "x/s.md",
    group: "字母",
    sort: "frequent",
    limit: 1,
  };
  recordUse(lib, entries[2].key, path, 1);
  recordUse(lib, entries[2].key, path, 2);
  recordUse(lib, entries[3].key, path, 3);
  assert.deepEqual(
    get("", p).map((r) => r.body),
    ["\\alpha"],
  );
  assert.equal(get("", { ...p, sort: "recent" })[0].body, "\\aleph");
  assert.deepEqual(get("missing", p), []);
  assert.deepEqual(get("", { ...p, file: "unrelated" }), []);
});
test("fixed keys remain tied to content and missing slots cannot slide", () => {
  const { entries, get, plugin } = setup();
  const p = {
    id: "fixed",
    source: "all",
    sort: "fixed",
    slots: [entries[0].key, entries[2].key],
  };
  plugin.index.entries = entries.slice(1).reverse();
  assert.deepEqual(
    get("", p).map((r) => [r.body, r.slot]),
    [["\\alpha", 1]],
  );
  plugin.index.entries.push(entries[2]);
  assert.equal(get("", p).length, 0);
});
test("local contents survive reload, rename and move with note only", () => {
  const { lib, settings, get } = setup();
  lib.notes[noteKey(path)] = [{ localId: "one", body: "abc", alias: "def" }];
  const e = localEntries(lib, path)[0];
  recordUse(lib, e.key, path);
  assert.equal(get("def")[0].body, "abc");
  assert(!lib.usage.global);
  const copy = library(JSON.parse(JSON.stringify(lib)));
  relocate(copy, settings, "中文", "移后");
  assert.equal(localEntries(copy, path).length, 0);
  assert.equal(localEntries(copy, "移后/甲.md")[0].body, "abc");
  relocate(copy, settings, "移后/甲.md", null);
  assert.deepEqual(copy.notes, {});
});
test("renaming source folders preserves bindings and history; removing invalidates slots", () => {
  const { lib, settings, entries } = setup();
  const old = entries[2].key;
  settings.profiles = [{ slots: [old], file: "x/s.md" }];
  recordUse(lib, old, path);
  relocate(lib, settings, "x", "new");
  const p = settings.profiles[0];
  assert.equal(p.file, "new/s.md");
  assert.equal(lib.usage.global[p.slots[0]].n, 1);
  relocate(lib, settings, "new/s.md", null);
  assert.deepEqual(p.slots, [null]);
});
test("longest matching trigger, inherited bindings and collision detection", () => {
  const { settings } = setup();
  settings.profiles = [
    { id: "local", trigger: "--." },
    { id: "off", enabled: false, trigger: "--!" },
  ];
  const list = profiles(settings);
  assert.equal(detect(list, "---").id, "browse");
  assert.equal(detect(list, "--.abc").id, "local");
  assert.equal(detect(list, "--!").id, "search");
  assert(triggerConflict(settings, { id: "new", trigger: "--." }));
  const keys = keysFor(settings, { keys: { next: "a" } });
  assert(!keyError(keys));
  assert.equal(keyError({ ...keys, direct: "A" }), "duplicate");
});
test("A trailing caret stop remains available to Tab but is not a fillable field", () => {
  const tr = new Trail();
  for (const [body, n, exit] of [
    ["\\frac{$0}{$1}", 2, true],
    ["\\int_{$0}^{$1} $2\\,d$3", 4, false],
    ["\\begin{pmatrix}$0\\end{pmatrix}", 1, true],
  ]) {
    const { text, stops } = expand(body);
    tr.enter(0, text.length, stops);
    assert.equal(tr.fieldCount, n);
    assert.equal(tr.positions.length, n + Number(exit));
    assert.equal(tr.positions.at(-1), text.length);
    tr.clear();
    assert.equal(tr.fieldCount, 0);
  }
});
test("Mobile completion includes the filled final variable without changing Tab semantics", () => {
  const t = new Trail();
  t.enter(5, 8, [{ pos: 2 }, { pos: 8 }]);
  assert.equal(t.move(false, true), 13);
  t.map({ mapPos: (p, assoc) => (p === 13 && assoc > 0 ? 17 : p) });
  assert.equal(t.move(true, true), 7);
  assert.equal(t.move(false, true), 13);
  assert.equal(t.move(false, true), 17);
  assert(!t.active);
  assert.equal(t.move(false, true), null);
});
test("nested tab fields resume the parent and allow reverse traversal", () => {
  const tr = new Trail();
  const outer = expand("\\int_{$0}^{$1} $2\\,d$3");
  tr.enter(0, outer.text.length, outer.stops);
  tr.move(false);
  const current = tr.move(false);
  const child = expand("\\frac{$0}{$1}");
  tr.map({
    mapPos: (x, side) =>
      x > current || (x === current && side > 0) ? x + child.text.length : x,
  });
  tr.enter(current, child.text.length, child.stops);
  assert.equal(tr.fieldCount, 5);
  assert.equal(tr.move(false), current + child.stops[1].pos);
  assert.equal(tr.move(false), outer.stops[3].pos + child.text.length);
  assert.equal(tr.move(true), current + child.stops[1].pos);
});

test("a new symbols preset does not read an empty group or offer unrelated items", () => {
  const { get } = setup();
  assert.deepEqual(
    get("", {
      id: "custom",
      source: "group",
      sort: "original",
      file: "x/s.md",
    }),
    [],
  );
});
test("local capture is opt-in and keeps slashes and wiki pipes intact", () => {
  const { get, settings } = setup();
  const p = { id: "localSave" };
  const r = get("x/y+![[a|b]]|test", p)[0];
  assert.deepEqual([r.local, r.term, r.alias], [true, "x/y+![[a|b]]", "test"]);
  settings.localTrigger = "--+";
  assert(triggerConflict(settings, { id: "other", trigger: "--+" }));
});
test("Card collections and history merge once, preserving aliases and distinct IDs", () => {
  const a = noteKey("folder/a.canvas#card:one"),
    b = noteKey("folder/a.canvas#card:two"),
    c = noteKey("folder/a.canvas");
  const lib = library({
    notes: {
      [a]: [{ localId: "a", body: "dup", alias: "first" }],
      [b]: [{ localId: "b", body: "dup", alias: "second" }],
      [c]: [{ localId: "c", body: "exists" }],
      [noteKey("folder/a.canvas#card:dir/ok.md")]: [
        { localId: "other", body: "ok" },
      ],
    },
    usage: {
      [a]: { id: { n: 1, time: 33 } },
      [b]: { id: { n: 3, time: 10 } },
      [c]: { id: { n: 2, time: 12 } },
    },
  });
  assert.deepEqual(
    localEntries(lib, "folder/a.canvas").map((e) => e.localId),
    ["c", "a", "b"],
  );
  assert.equal(lib.notes[a], undefined);
  assert.equal(lib.usage[b], undefined);
  assert.deepEqual(lib.usage[c].id, { n: 6, time: 33 });
  assert.deepEqual(library(lib), lib);
  assert.equal(
    localEntries(lib, "folder/a.canvas#card:dir/ok.md")[0].body,
    "ok",
  );
  relocate(lib, {}, "folder/a.canvas", "new.canvas");
  assert.equal(localEntries(lib, "new.canvas")[1].alias, "first");
  assert.equal(lib.usage[noteKey("new.canvas")].id.n, 6);
  relocate(lib, {}, "new.canvas", null);
  assert.equal(localEntries(lib, "new.canvas").length, 0);
  assert.equal(lib.usage[noteKey("new.canvas")], undefined);
});
test("Canvas entries stay on the board while linked note entries follow the note", () => {
  const { lib, get, main } = setup();
  const card = (path, note) => ({
    path,
    canvas: { path },
    note: note ? { path: note } : undefined,
  });
  const local = { id: "mine", source: "local", sort: "original" };
  lib.notes[noteKey("board.canvas")] = [
    { localId: "a", body: "alpha", alias: "ax" },
  ];
  lib.notes[noteKey("note.md")] = [{ localId: "b", body: "beta", alias: "bx" }];
  const read = (owner) => get("", local, owner).map((r) => r.body);
  assert.deepEqual(read(card("board.canvas")), ["alpha"]);
  assert.deepEqual(read(card("board.canvas", "note.md")), ["alpha", "beta"]);
  assert.deepEqual(read(card("other.canvas", "note.md")), ["beta"]);
  assert.deepEqual(read("note.md"), ["beta"]);
  assert.deepEqual(read(card("other.canvas")), []);
  assert.deepEqual(read(card("board.canvas", "different.md")), ["alpha"]);
  const results = get("ax", main, card("board.canvas", "note.md"));
  assert.equal(results[0].source.canvas.path, "board.canvas");
  assert.equal(
    get("bx", local, card("board.canvas", "note.md"))[0].source.path,
    "note.md",
  );
  assert.equal(get("ax", local, card("other.canvas", "note.md")).length, 0);
  assert.equal(
    get("ax", { ...local, source: "default" }, card("board.canvas")).length,
    0,
  );
});
test("Basic mode keeps 1.2.7 order and hides advanced rows without losing data", () => {
  const { lib, settings, get, entries } = setup();
  settings.advanced = false;
  settings.primary = { mode: "pick", sort: "smart" };
  settings.profiles = [{ id: "custom", trigger: "@@", source: "local" }];
  lib.notes[noteKey(path)] = [
    { localId: "id", body: "secret-local", alias: "secret" },
  ];
  recordUse(lib, entries[2].key, path);
  const basic = profiles(settings);
  assert.deepEqual(
    basic.map((x) => x.id),
    ["search", "browse"],
  );
  assert.equal(basic[0].mode, "search");
  assert.deepEqual(
    get("", basic[0]).map((r) => r.body),
    ["first", "second"],
  );
  assert(!get("secret", basic[0]).some((r) => r.entry?.localId));
  settings.advanced = true;
  const active = profiles(settings);
  assert.equal(active.length, 3);
  assert.equal(active[0].mode, "pick");
  assert.equal(get("secret", active[2])[0].body, "secret-local");
  assert.ok(get("", active[0]).some((r) => r.body === "\\alpha"));
});
