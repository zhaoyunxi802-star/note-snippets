const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  triggerPairs,
  keyGroups,
  keyMessage,
  pageOwners,
} = require("../src/conflicts");
const { commandConflicts } = require("../src/hotkeys");
const { migrate, validTriggers } = require("../src/config");
const zh = (s) => s;
test("Name both trigger owners, normalize punctuation, ignore shared prefixes", () => {
  const s = migrate(
    {
      trigger: "--",
      browseTrigger: "---",
      dualTriggers: true,
      profiles: [{ name: "数学", id: "abc", trigger: "－－" }],
    },
    "dev",
  );
  assert.deepEqual(
    triggerPairs(s).map((pair) => pair.map((r) => r.key)),
    [["trigger", "profile:abc"]],
  );
  assert.throws(() => validTriggers(s), /搜索素材.*数学/);
  s.profiles[0].trigger = "";
  assert.equal(triggerPairs(s).length, 0);
  assert(triggerPairs(s, { trigger: "--xyz" })[0][1].external);
  s.pagePrev = "【";
  s.pageNext = "[";
  assert.deepEqual(
    triggerPairs(s)[0].map((r) => r.key),
    ["pagePrev", "pageNext"],
  );
});
test("Direct key conflicts identify the exact position and every action", () => {
  const keys = { next: "s", prev: "S", direct: "12sS", toggle: "Tab" };
  assert.equal(keyGroups(keys)[0].length, 4);
  assert.match(keyMessage(keys, zh), /下一条.*上一条.*#3.*#4/);
  const s = migrate(
    { advanced: true, keys: { next: "s" }, trigger: "--", dualTriggers: true },
    "dev",
  );
  assert.deepEqual(pageOwners(s, "s", zh), ["通用选择按键 · 下一条"]);
  assert.match(pageOwners(s, "。", zh).join(""), /临时素材/);
  assert.deepEqual(pageOwners(s, "1", zh), ["通用选择按键 · 直选键 #1"]);
});
test("Alt+S shows Canvas and Note Snippets including default bindings but not unrelated conflicts", () => {
  const key = { key: "s", modifiers: ["Alt"] };
  const entries = {
    "ns:search": { name: "搜索素材" },
    "canvas:export": { name: "白板: 导出图片" },
    a: {},
    b: {},
  };
  const custom = {
    "ns:search": [{ code: "KeyS", modifiers: ["Alt"] }],
    a: [{ key: "X" }],
    b: [{ key: "X" }],
  };
  const p = {
    manifest: { id: "ns" },
    app: {
      commands: { commands: entries },
      hotkeyManager: {
        getHotkeys: (id) => custom[id],
        getDefaultHotkeys: () => [key],
      },
    },
  };
  const groups = commandConflicts(p);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].label, "Alt + S");
  assert.deepEqual(
    groups[0].commands.map((c) => c.name),
    ["搜索素材", "白板: 导出图片"],
  );
  custom["canvas:export"] = [];
  assert.deepEqual(commandConflicts(p), []);
});
