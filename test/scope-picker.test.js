const { test } = require("node:test");
const assert = require("node:assert/strict");
const { pickerModel } = require("../src/scope-picker");
const { profileTargets, sourceIndex } = require("../src/profiles");
const paths = ["Math/A.md", "Math/B.md", "Other/A.md"];
function h(i, path, ...aliases) {
  return { source: { path: paths[i] }, path: path.split("/"), aliases };
}
const headings = [
  h(0, "Calculus/积分", "Integral"),
  h(0, "Algebra"),
  h(1, "积分", "integral"),
  h(1, "积分法"),
  h(2, "概率"),
];
test("Find groups before filtering sources; select matching groups only", () => {
  const p = { source: "group" };
  const m = pickerModel(p, paths, headings);
  assert.equal(m.filter("积分").length, 2);
  assert.deepEqual(
    m.filter("INTEGRAL", "math/B").map((n) => n.file),
    [paths[1]],
  );
  m.toggle(
    m.filter("积分").flatMap((n) => n.items),
    true,
  );
  assert.deepEqual(
    profileTargets(p).map((x) => x.group),
    ["Calculus/积分", "积分", "积分法"],
  );
  m.toggle(m.filter("Integral", "B.md")[0].items, false);
  assert.deepEqual(
    profileTargets(p).map((x) => x.group),
    ["Calculus/积分", "积分法"],
  );
  assert.equal(m.filter("", "", true).length, 2);
  assert.equal(m.filter("积分", "Other").length, 0);
});
test("Old scopes round trip, stale items are removable but not granted", () => {
  const p = {
    source: "group",
    file: paths[2],
    group: "概率",
    extraScopes: [{ file: paths[0], group: "Algebra" }],
  };
  const old = structuredClone(p);
  const m = pickerModel(p, paths.slice(0, 2), headings);
  const stale = m.filter("概率")[0].items;
  assert(stale[0].missing);
  m.toggle(m.filter("algebra")[0].items, true);
  assert.deepEqual(p, old);
  m.toggle(stale, false);
  m.toggle(stale, true);
  assert.deepEqual(p, { source: "group", file: paths[0], group: "Algebra" });
  assert.equal(m.filter("概率").length, 0);
  m.toggle(m.filter()[0].items, false);
  assert.deepEqual(p, { source: "group" });
});
test("Select all applies beyond the visible page, not beyond the filter", () => {
  const p = { source: "file" };
  const m = pickerModel(
    p,
    [...Array.from({ length: 135 }, (_, i) => "D/" + i + ".md"), "extra.md"],
    [],
  );
  m.toggle(m.filter("", "extra")[0].items, true);
  const hits = m.filter("", "D/").flatMap((n) => n.items);
  m.toggle(hits, true);
  assert.equal(profileTargets(p).length, 136);
  m.toggle(hits, false);
  assert.deepEqual(p, { source: "file", file: "extra.md" });
});
test("Same-name headings merge per note, not across notes. Overlaps include each entry once", () => {
  const p = { source: "group" };
  const hs = [...headings, h(1, "积分", "定积分"), h(1, "积分/方法")];
  const m = pickerModel(p, paths, hs);
  m.toggle(
    m.filter("积分").flatMap((n) => n.items),
    true,
  );
  assert.equal(m.selected.size, 4);
  const index = {
    entries: headings.concat(h(1, "积分/方法")),
    headings: hs,
    shortcuts: [],
  };
  assert.equal(sourceIndex(index, [], p, {}).entries.length, 4);
});
