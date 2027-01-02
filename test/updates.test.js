const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("module"),
  loadModule = Module._load;
Module._load = function (id, ...args) {
  if (id === "obsidian") return { Modal: class {} };
  return loadModule.call(this, id, ...args);
};
const { newer, changes } = require("../src/updates");
Module._load = loadModule;
const { load, migrate } = require("../src/config");
const { version } = require("../manifest.json");
test("A manual legacy trigger, local library and custom routes survive beta.3 upgrades and reloads", async () => {
  const settings = migrate(
    {
      advanced: true,
      source: "Examples/Source.md",
      trigger: "--",
      browseTrigger: "---",
      paging: true,
      visibleRows: 4,
      pageNext: "]",
      dualTriggers: true,
      profiles: [
        {
          id: "cards",
          name: "Cards",
          trigger: ";;",
          mode: "pick",
          source: "all",
          sort: "original",
        },
      ],
      keys: { next: "s", prev: "w" },
      progress: { done: ["rank"], steps: { basic: 2 } },
      library: {
        notes: {
          "N:Sample.canvas": [{ localId: "s1", alias: "fr", body: "frac" }],
        },
        usage: { "N:Sample.canvas": { "L:s1": { time: 23, n: 3 } } },
      },
      include: ["Examples"],
      exclude: ["Archive"],
      locationTrigger: "",
      showBind: false,
    },
    "1.3.3-beta.3",
  );
  // Simulate changing the retained legacy field in Settings, outside practice.
  settings.vaultTrigger = "--?";
  assert.equal(
    migrate({ ...settings, lastVersion: "1.3.0-beta.9" }, version).vaultTrigger,
    "",
  );
  let current = structuredClone(settings),
    backups = [],
    writes = 0;
  const p = {
    manifest: { dir: "demo", version },
    loadData: async () => structuredClone(current),
    saveData: async (data) => {
      writes++;
      current = structuredClone(data);
    },
    app: {
      vault: {
        adapter: {
          exists: async () => true,
          write: async (_, raw) => backups.push(raw),
          read: async () => backups.at(-1),
        },
      },
    },
  };
  const upgraded = await load(p);
  assert.deepEqual(JSON.parse(backups[0]), settings);
  assert.deepEqual(upgraded, { ...settings, lastVersion: version });
  assert.deepEqual(await load(p), upgraded);
  assert.equal(writes, 1);
  assert.equal(backups.length, 1);
});
test("Release notes are bundled in both languages for the current build", () => {
  const entry = changes[version];
  assert(entry.summary.every(Boolean));
  assert(
    entry.items.length &&
      entry.items.every((row) => row.length === 4 && row.every(Boolean)),
  );
});
test("All stable entries have dated bilingual release notes", () => {
  for (const [id, entry] of Object.entries(changes)) {
    if (id.includes("-")) continue;
    assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/);
    assert(entry.summary.length === 2 && entry.summary.every(Boolean));
    assert(
      entry.items.length &&
        entry.items.every((row) => row.length === 4 && row.every(Boolean)),
    );
  }
});
test("An update excludes initial installs, same versions and downgrades", () => {
  for (const old of [null, undefined, "", version, "unknown", "2.0.0"])
    assert.equal(newer(version, old), false);
  assert(newer("1.3.3-beta.10", "1.3.3-beta.9"));
  assert(newer("1.3.3", "1.3.3-beta.10"));
  assert(!newer("1.3.3-beta.1", "1.3.3"));
  assert(newer("1.4.0", "1.3.99"));
});
test("Upgrade preview follows a verified backup and save only once, preserving preferences", async () => {
  const events = [];
  let copy,
    saved = migrate(
      {
        trigger: "--",
        paging: true,
        pageNext: "]",
        progress: { basicDone: true },
      },
      "1.3.2",
    );
  const adapter = {
    exists: () => true,
    write: (_, s) => (copy = s),
    read: () => copy,
  };
  const plugin = {
    app: { vault: { adapter } },
    manifest: { dir: "test", version },
    loadData: () => saved,
    saveData: (s) => {
      events.push("saved");
      saved = s;
    },
  };
  const run = () =>
    load(plugin, (old) => {
      if (newer(version, old)) events.push(old);
    });
  await run();
  await run();
  assert.deepEqual(events, ["saved", "1.3.2"]);
  assert.equal(saved.trigger, "--");
  assert.equal(saved.pageNext, "]");
  assert(saved.progress.basicDone);
  saved = JSON.parse(copy);
  adapter.read = () => "bad";
  await assert.rejects(run());
  assert.deepEqual(events, ["saved", "1.3.2"]);
});
