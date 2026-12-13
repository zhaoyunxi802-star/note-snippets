const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  indexNote,
  addToNote,
  expand,
  previewMarkdown,
} = require("../src/format");
const { candidates } = require("../src/search");

function loadExample(name) {
  return indexNote(
    fs.readFileSync(path.join(__dirname, "../examples", name), "utf8"),
  );
}

for (const [example, heading, shortcut, alias] of [
  ["常用片段示例.md", "复习", "；", "回顾"],
  ["Sample snippets.md", "Review", ";", "recap"],
]) {
  test("First search, heading shortcut and block alias: " + example, () => {
    const index = loadExample(example);
    const [matrix] = candidates(index, "matrix", false, "|");
    assert.equal(matrix.body, "\\begin{pmatrix}$0\\end{pmatrix}");
    assert.equal(expand(matrix.body).stops[0].pos, "\\begin{pmatrix}".length);
    assert.match(previewMarkdown(matrix), /^\$\$/);
    assert.equal(candidates(index, "", false, "|").length, 2);
    assert.equal(candidates(index, "", true, "|")[0].label, heading);
    assert.equal(
      candidates(index, shortcut, false, "|")[0].body,
      candidates(index, alias, false, "|")[0].body,
    );
  });
}

test("A regular table is inserted whole, including alignment and escaped pipes", () => {
  const table = "| Left | Right |\n| :--- | ---: |\n| A | x\\|y |";
  const original = table + "\n- Alias: comparison\n";
  assert.deepEqual(
    indexNote(original).entries.map((e) => [e.alias, e.body]),
    [["comparison", table]],
  );
  const updated = addToNote(
    original,
    { path: [], alias: "short", term: "shortcut" },
    "en",
  );
  assert.equal(indexNote(updated).entries[0].body, table);
  assert.match(updated, /\| Snippet alias \| Insert text \|/);
});

for (const [locale, trigger] of [
  ["en", "::"],
  ["zh", "|"],
]) {
  test("Save nested aliases, then repeat safely: " + locale, () => {
    const base = "---\r\ntags: [tp]\r\n---\r\n\r\n# Sets\r\n";
    const [request] = candidates(
      indexNote(base),
      "Sets" +
        trigger +
        "group/Operations" +
        trigger +
        "】/\\subsetneq" +
        trigger +
        "subset",
      false,
      trigger,
    );
    const saved = addToNote(base, request, locale),
      index = indexNote(saved);
    assert.ok(saved.startsWith(base.trimEnd()));
    assert.deepEqual(
      index.headings.map((h) => h.aliases),
      [["group"], ["】"]],
    );
    assert.equal(
      candidates(index, "】", false, trigger)[0].body,
      "\\subsetneq",
    );
    assert.equal(index.entries[0].alias, "subset");
    assert.equal(addToNote(saved, request, locale), saved);
  });
}

test("Read older vault formats without rewriting them", () => {
  const text =
    "%% 别称表 %%\n\n| 别称 | 内容 | 数学预览 |\n| --- | --- | --- |\n| a | aleph | \\aleph |\n\n%% 别名：说明 %%\n> 原文";
  const index = indexNote(text);
  assert.equal(index.entries.length, 2);
  assert.equal(index.entries[0].mathPreview, "\\aleph");
  assert.equal(index.entries[1].alias, "说明");
});

test("Same-named headings keep the selected source", () => {
  const entries = [],
    headings = [],
    shortcuts = [];
  for (const file of ["A/Source.md", "B/Source.md"]) {
    const source = { path: file },
      parsed = indexNote("# Shared\n\n" + file);
    headings.push(...parsed.headings.map((h) => ({ ...h, source })));
    entries.push(...parsed.entries.map((e) => ({ ...e, source })));
  }
  const index = { entries, headings, shortcuts };
  const choices = candidates(index, "", true, "|");
  assert.equal(new Set(choices.map((c) => c.label)).size, 2);
  assert.deepEqual(
    candidates(index, "Shared/", true, "|", choices[1].source).map(
      (r) => r.body,
    ),
    ["B/Source.md"],
  );
});

test("Older Chinese notes can receive new aliases and rows in place", () => {
  const text =
    "# 关系\n- 标题别称：；\n\n| 片段别称 | 插入内容 |\n| --- | --- |\n| 差集 | \\setminus |\n\n> 复习\n- 别称：回顾\n";
  const [request] = candidates(
    indexNote(text),
    "关系|】/\\in|属于",
    false,
    "|",
  );
  const updated = addToNote(text, request, "zh");
  const idx = indexNote(updated);
  assert.deepEqual(idx.headings[0].aliases, ["；", "】"]);
  assert.equal(idx.tables.length, 1);
  assert.deepEqual(
    idx.entries.map((e) => e.alias),
    ["差集", "属于", "回顾"],
  );
  assert.equal(candidates(idx, "】", false, "|").length, 3);
});

for (const locale of ["zh", "en"]) {
  test(
    "All five guided exercises with the previous exercise's saved note: " +
      locale,
    () => {
      const { matrix, lessons } = require("../src/lessons");
      const steps = lessons((zh, en) => (locale === "zh" ? zh : en));
      let note = addToNote(
        "",
        { path: [], alias: "matrix", term: matrix },
        locale,
      );
      const settings = { trigger: "//", confirmKey: "both" };
      for (const [i, step] of steps.entries()) {
        const final = i === steps.length - 1;
        if (final)
          Object.assign(settings, { trigger: ";;", confirmKey: "space" });
        const query = step.query;
        assert.ok(query.startsWith(settings.trigger));
        const [row] = candidates(
          indexNote(note),
          query.slice(settings.trigger.length),
          false,
          "|",
        );
        const action = { row, query, key: final ? " " : "Enter", settings };
        if (row.type === "add") note = addToNote(note, row, locale);
        if (final) {
          assert.equal(step.check({ ...action, key: "Enter" }), false);
          assert.equal(
            step.check({
              ...action,
              settings: { ...settings, confirmKey: "both" },
            }),
            false,
          );
        }
        assert.ok(step.check(action), step.title);
      }
      assert.equal(indexNote(note).entries.length, 3);
      assert.equal(indexNote(note).headings.length, 2);
    },
  );
}
