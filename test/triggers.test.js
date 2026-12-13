const test = require("node:test");
const assert = require("node:assert/strict");
const { fold, starts, example } = require("../src/triggers");
const { triggerConflict, detect } = require("../src/profiles");
const { migrate, encode, decode, validTriggers } = require("../src/config");
test("exact by default, reversible Chinese punctuation and width variants when enabled", () => {
  for (const [a, b] of [
    ["；;", ";;"],
    ["。！", ".!"],
    ["【】", "[]"],
    ["、／", "//"],
    ["——", "--"],
    ["ＴＰ", "TP"],
    ["《》", "<>"],
    ["，：", ",:"],
    ["“”", '""'],
  ]) {
    assert.equal(starts(a, b), false);
    assert.ok(starts(a + "正文", b, true));
    assert.ok(starts(b, a, true));
    assert.equal(fold(example(b)), b);
  }
  assert.equal(fold("汉字㍿①π∑"), "汉字㍿①π∑");
  assert.equal(starts("ａ", "A", true), false);
});
test("prefer longest prefix without rewriting the query", () => {
  const list = [";;", "；；；", ";;+", "！"].map((trigger) => ({ trigger }));
  assert.equal(detect(list, "；;；内容", true), list[1]);
  assert.equal(detect(list, "；;＋", true), list[2]);
  assert.equal(detect(list, ";;", true), list[0]);
  assert.equal(detect(list, "!", true), list[3]);
  assert.equal(detect(list, "；;；内容"), undefined);
});
test("check collisions across input modes, profiles and imports", () => {
  const s = migrate(
    { trigger: ";;", browseTrigger: ";;;", localTrigger: "；；" },
    "v3",
  );
  assert.equal(s.dualTriggers, false);
  validTriggers(s);
  s.dualTriggers = true;
  assert.throws(() => validTriggers(s), /Trigger conflict/);
  assert.throws(
    () => decode(encode(s, false), s, "v3", false),
    /Trigger conflict/,
  );
  s.localTrigger = ";;+";
  validTriggers(s);
  assert.equal(triggerConflict(s, { id: "p", trigger: "；;＋" }), true);
  assert.equal(decode(encode(s, false), s, "v3", false).dualTriggers, true);
  assert.throws(() => validTriggers(s, { trigger: "；；" }), /overlaps/);
});
