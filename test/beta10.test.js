const test = require("node:test");
const assert = require("node:assert/strict");
const {
  migrate,
  validate,
  encode,
  decode,
  validTriggers,
} = require("../src/config");
const { enabled, toggleModule, changeBase } = require("../src/features");
const {
  profiles,
  findRows,
  library,
  noteKey,
  localValue,
} = require("../src/profiles");
const { candidates } = require("../src/search");
const version = "1.3.0-beta.10";
const fresh = (over = {}) =>
  validate(migrate({ source: "Main.md", ...over }, version));
test("Scope modules turn on independently and retain user settings", () => {
  let s = fresh();
  assert(!s.advanced);
  assert.deepEqual(
    profiles(s).map((p) => p.id),
    ["search", "browse"],
  );
  s = toggleModule(s, "local", true);
  assert.deepEqual(
    profiles(s).map((p) => p.id),
    ["search", "browse", "nsHere"],
  );
  assert.equal(profiles(s)[0].sort, "original");
  s = toggleModule(s, "multi", true);
  assert(enabled(s, "multi"));
  s = toggleModule(s, "local", false);
  const round = decode(encode(s, true), s, version, true);
  assert(!enabled(round, "local"));
  assert(enabled(round, "multi"));
  assert(!enabled(round, "custom"));
  assert(!profiles(round).some((p) => p.id === "nsHere"));
  assert.equal(toggleModule(round, "multi", false).advanced, false);
});
test("Upgrade beta.9 stock paths once, honor blank and full-width conflicts", () => {
  const upgraded = fresh({
    lastVersion: "1.3.0-beta.9",
    advanced: true,
    locationTrigger: "",
    localTrigger: "++",
  });
  assert.equal(upgraded.locationTrigger, "//@");
  assert.equal(upgraded.localTrigger, "++");
  assert.equal(fresh({ ...upgraded, locationTrigger: "" }).locationTrigger, "");
  assert.equal(
    fresh({
      lastVersion: "1.3.0-beta.9",
      locationTrigger: "",
      dualTriggers: true,
      profiles: [{ id: "custom", name: "Test", trigger: "／／＠" }],
    }).locationTrigger,
    "",
  );
  assert.equal(fresh({ locationTrigger: "!!" }).locationTrigger, "!!");
});
test("Change the parent trigger without modifying manual or disabled children", () => {
  const next = changeBase(fresh(), "--");
  assert.deepEqual(
    [next.browseTrigger, next.hereTrigger, next.locationTrigger],
    ["---", "--.", "--@"],
  );
  const custom = changeBase(
    { ...next, hereTrigger: "", locationTrigger: "##" },
    ";;",
  );
  assert.deepEqual(
    [custom.browseTrigger, custom.hereTrigger, custom.locationTrigger],
    [";;;", "", "##"],
  );
  assert.equal(changeBase(custom, "").browseTrigger, ";;;");
  assert.throws(() =>
    validTriggers(
      changeBase({ ...next, profiles: [{ id: "q", trigger: "!!@" }] }, "!!"),
    ),
  );
});
const file = { path: "Main.md" };
const idx = {
  entries: [
    { body: "alphabet", alias: "ab", source: file, path: [], key: "a" },
  ],
  headings: [],
  shortcuts: [],
};
test("Exact results suppress capture, partial matches keep it last, alias edits come first", () => {
  const get = (raw) => candidates(idx, raw, false, "|", null, () => true);
  assert.deepEqual(
    get("ab").map((x) => x.type),
    ["entry"],
  );
  assert.deepEqual(
    get("alp").map((x) => x.type),
    ["entry", "add"],
  );
  assert.equal(get("alphabet|z")[0].type, "alias");
  assert.equal(get("alpha|z")[0].type, "add");
  assert.equal(get("missing")[0].term, "missing");
  assert(!candidates(idx, "alp", true, "|").some((x) => x.type === "add"));
});
test("Unified local route preserves LaTeX fractions, links, aliases, and board ownership", () => {
  const s = fresh({ advanced: true }),
    p = profiles(s).find((r) => r.id === "nsHere");
  const lib = library(),
    owner = { path: "A.canvas", canvas: {}, note: { path: "B.md" } };
  lib.notes[noteKey(owner.path)] = [
    localValue({ term: "alphabet", alias: "ab" }, "a"),
  ];
  const read = (raw, where = owner) =>
    findRows({ settings: s, library: lib, index: idx }, p, where, raw);
  assert.deepEqual(
    read("alp").map((r) => r.type),
    ["entry", "add"],
  );
  assert.equal(read("ab").length, 1);
  assert.equal(read("alphabet|z")[0].type, "alias");
  assert.equal(read("x/y|ratio")[0].term, "x/y");
  assert.equal(read("x/y|ratio")[0].alias, "ratio");
  assert.equal(read("![[a|200]]|img")[0].term, "![[a|200]]");
  assert.equal(read("ab", { path: "C.canvas" })[0].local, true);
  assert.equal(read("missing", null).length, 0);
});
test("Nested heading browser only searches descendants when given a query", () => {
  const headings = [["A"], ["A", "X"], ["A", "X", "Needle"]].map((path) => ({
    name: path.at(-1),
    path,
    source: file,
  }));
  const get = (q) =>
    candidates({ ...idx, headings }, q, true, "|")
      .filter((x) => x.type === "heading")
      .map((x) => x.label);
  assert.deepEqual(get(""), ["A"]);
  assert.deepEqual(get("A/"), ["X"]);
  assert.deepEqual(get("Needle"), ["Needle"]);
});
