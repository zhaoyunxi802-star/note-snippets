const test = require("node:test");
const assert = require("node:assert/strict");
const { indexNote, removeEntry } = require("../src/format");
test("Delete only the chosen duplicate dictionary row, retaining CRLF, table headings and other sources of text", () => {
  const header = "| 素材别名 | 插入内容 |\r\n| --- | --- |\r\n";
  const text = header + "| a | same |\r\n| b | same |\r\n# Keep\r\nsame";
  const entries = indexNote(text).entries;
  assert.equal(removeEntry(text, entries[1]), header + "| a | same |\r\n# Keep\r\nsame");
  assert.equal(removeEntry(text, entries[2]), text.slice(0,-4));
});
test("Delete a block with its prefix and suffix aliases but preserve intervening blank and tag lines", () => {
  const text="%% 别名：旧 %%\r\n\r\n#tp\n> [!note] test\n> body\r\n- Alias: updated\r\n# Next\n";
  const entry=indexNote(text,"#tp").entries[0];
  assert.equal(removeEntry(text,entry),"\r\n#tp\n# Next\n");
});
test("Remove an entire regular table and its alias, or a single ordinary line", () => {
 const text="first\nsecond\n\n| A | B |\n| - | - |\n| x | y |\n- 别名：表格\nend";
 const entries=indexNote(text).entries;
 assert.equal(removeEntry(text,entries[2]),"first\nsecond\n\nend");
 assert.equal(removeEntry(text,entries[1]),text.replace("second\n",""));
});
