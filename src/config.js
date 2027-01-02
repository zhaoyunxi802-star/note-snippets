const { library, keysFor, keyError } = require("./profiles");
const { triggerPairs } = require("./conflicts");
const { derived, migrateRoutes, names } = require("./features");
const SCHEMA = 2;
const defaults = {
  source: "",
  sourceTag: "#tp",
  trigger: "//",
  browseTrigger: "///",
  localTrigger: "",
  aliasSeparator: "|",
  confirmKey: "both",
  visibleRows: 6,
  paging: false,
  pagePrev: "",
  pageNext: "",
  characterTriggers: true,
  dualTriggers: false,
  deleteTagged: false,
  confirmDelete: true,
  compactEditor: false,
};
const plain = (o) => o !== null && typeof o === "object" && !Array.isArray(o);
function validPath(s) {
  return (
    typeof s === "string" &&
    s.length > 0 &&
    !s
      .split("/")
      .some((x) => !x || x === "." || x === ".." || /[\\:\r\n\0]/.test(x))
  );
}
// A legacy Windows editor can expose an external owner as file:X:/... .
// This is an opaque local-library key, never a vault source or file to open.
function validLocalOwner(key) {
  if (!key.startsWith("N:")) return false;
  const id = key.slice(2);
  if (validPath(id)) return true;
  const external = /^file:[a-z]:\/(.+\.(?:md|canvas))$/i.exec(id);
  return !!external && validPath(external[1]);
}
function assert(ok, msg = "无效的设置文件 / Invalid settings") {
  if (!ok) throw Error(msg);
}
function validTriggers(s, other) {
  const list = [
    s.trigger,
    s.browseTrigger,
    s.localTrigger,
    s.vaultTrigger,
    s.locationTrigger,
    s.hereTrigger,
    ...s.profiles.map((p) => p.trigger),
  ].filter(Boolean);
  if (
    typeof s.trigger !== "string" ||
    typeof s.browseTrigger !== "string" ||
    list.some((v) => typeof v !== "string" || /\s/.test(v))
  )
    throw Error("触发符不能包含空白 / No whitespace in triggers");
  const pair = triggerPairs(s, other)[0];
  if (pair) {
    const desc = pair
      .map((r) => r.name.join(" / ") + "「" + r.value + "」")
      .join(" ↔ ");
    throw Error(
      (pair[1].external
        ? "与另一版本冲突 / Trigger overlaps another active version · "
        : "触发符冲突 / Trigger conflict · ") + desc,
    );
  }
  if (!s.aliasSeparator || /[\s\\/]/.test(s.aliasSeparator))
    throw Error("别名分隔符无效 / Invalid separator");
}
function migrate(saved, version) {
  assert(plain(saved));
  assert(
    saved.schema === undefined ||
      (Number.isInteger(saved.schema) && saved.schema <= SCHEMA),
    "配置版本不兼容 / Incompatible settings version",
  );
  const s = {
    ...defaults,
    browseTrigger: derived(saved.trigger ?? defaults.trigger).browseTrigger,
    ...saved,
    advanced:
      saved.advanced ??
      !!(
        saved.library ||
        saved.profiles?.length ||
        saved.localTrigger ||
        saved.primary ||
        saved.keys
      ),
    profiles: saved.profiles || [],
    sourceMode: saved.sourceMode ?? "mixed",
    include: saved.include ?? [],
    exclude: saved.exclude ?? [],
    progress: { done: [], steps: {}, choices: {}, ...saved.progress },
    schema: SCHEMA,
    lastVersion: version,
  };
  migrateRoutes(s, saved);
  s.library = library(saved.library);
  return s;
}
function validate(s) {
  assert(["mixed", "only", "all"].includes(s.sourceMode));
  assert(
    [
      s.sourceTag,
      s.source,
      s.trigger,
      s.browseTrigger,
      s.localTrigger,
      s.vaultTrigger,
      s.locationTrigger,
      s.hereTrigger,
      s.aliasSeparator,
    ].every((v) => typeof v === "string"),
  );
  assert(!s.source || (validPath(s.source) && /\.md$/i.test(s.source)));
  assert(!s.sourceTag || /^#[\p{L}\p{N}\p{M}_/-]+$/u.test(s.sourceTag));
  assert(
    Number.isInteger(s.visibleRows) &&
      s.visibleRows >= 0 &&
      s.visibleRows <= 20,
  );
  assert(
    typeof s.paging === "boolean" &&
      [s.pagePrev, s.pageNext].every(
        (k) => typeof k === "string" && (k === "" || /^\S$/u.test(k)),
      ) &&
      (!s.pagePrev || s.pagePrev !== s.pageNext),
  );
  assert(["both", "space", "enter"].includes(s.confirmKey));
  for (const k of [
    "advanced",
    "confirmDelete",
    "deleteTagged",
    "compactEditor",
    "characterTriggers",
    "dualTriggers",
    "track",
    "quickOnly",
    "showBind",
    "allowPreview",
    "manualZoom",
    "showHints",
  ])
    assert(s[k] === undefined || typeof s[k] === "boolean");
  if (s.modules)
    assert(
      plain(s.modules) && names.every((k) => typeof s.modules[k] === "boolean"),
    );
  for (const list of [s.include, s.exclude])
    assert(
      Array.isArray(list) &&
        list.every(
          (r) =>
            plain(r) &&
            validPath(r.path) &&
            ["folder", "note"].includes(r.kind) &&
            typeof r.deep === "boolean",
        ),
    );
  assert(
    Array.isArray(s.profiles) &&
      s.profiles.every(
        (p) =>
          plain(p) &&
          typeof p.name === "string" &&
          typeof p.trigger === "string" &&
          typeof p.id === "string" &&
          /^[a-zA-Z0-9_-]+$/.test(p.id) &&
          !["search", "browse", "localSave"].includes(p.id),
      ),
  );
  assert(new Set(s.profiles.map((p) => p.id)).size === s.profiles.length);
  validTriggers(s);
  for (const p of [{}, s.primary, s.browser, ...s.profiles]) {
    if (p === undefined) continue;
    assert(plain(p));
    const ks = keysFor(s, p);
    assert(
      Object.values(ks).every((v) => typeof v === "string") && !keyError(ks),
      "按键配置冲突 / Invalid selection keys",
    );
    assert(
      !p.slots ||
        (Array.isArray(p.slots) &&
          p.slots.every((k) => k === null || typeof k === "string")),
    );
    assert(
      !p.source ||
        ["all", "default", "local", "group", "file"].includes(p.source),
    );
    assert(
      !p.sort ||
        ["original", "smart", "fixed", "recent", "frequent"].includes(p.sort),
    );
    assert(!p.mode || ["pick", "search"].includes(p.mode));
    assert(!p.group || typeof p.group === "string");
    assert(!p.file || validPath(p.file));
    if (p.extraScopes !== undefined) {
      assert(["file", "group"].includes(p.source) && validPath(p.file));
      assert(Array.isArray(p.extraScopes));
      const seen = new Set();
      for (const item of [p, ...p.extraScopes]) {
        assert(plain(item) && validPath(item.file));
        if (p.source === "group")
          assert(typeof item.group === "string" && item.group.trim());
        const id = JSON.stringify([
          item.file,
          p.source === "group" ? item.group : "",
        ]);
        assert(!seen.has(id), "来源或分组重复 / Duplicate source or group");
        seen.add(id);
      }
    }
    assert(p.limit == null || (Number.isInteger(p.limit) && p.limit >= 0));
  }
  assert(
    plain(s.progress) &&
      Array.isArray(s.progress.done) &&
      plain(s.progress.steps) &&
      plain(s.progress.choices),
  );
  for (const [key, i] of Object.entries(s.progress.steps))
    assert(
      [
        "basic",
        "rank",
        "slots",
        "local",
        "canvas",
        "pick",
        "nest",
        "reader",
        "zoom",
        "routes",
      ].includes(key) &&
        Number.isInteger(i) &&
        i >= 0 &&
        i < 6,
    );
  const ids = new Set();
  for (const [k, items] of Object.entries(s.library.notes)) {
    assert(validLocalOwner(k) && Array.isArray(items));
    for (const e of items) {
      assert(
        plain(e) &&
          typeof e.localId === "string" &&
          !ids.has(e.localId) &&
          typeof e.body === "string" &&
          typeof e.alias === "string" &&
          (!e.mathPreview || typeof e.mathPreview === "string"),
      );
      ids.add(e.localId);
    }
  }
  for (const [k, h] of Object.entries(s.library.usage)) {
    assert((k === "global" || k.startsWith("N:")) && plain(h));
    for (const stat of Object.values(h))
      assert(
        plain(stat) && Number.isFinite(stat.time) && Number.isFinite(stat.n),
      );
  }
  return s;
}
function decode(text, current, version, full) {
  const raw = JSON.parse(text, (key, v) => {
    assert(!["__proto__", "constructor", "prototype"].includes(key));
    return v;
  });
  const input = raw?.format === "note-snippets" ? raw.settings : raw;
  assert(
    plain(input) &&
      typeof input.trigger === "string" &&
      typeof input.source === "string" &&
      typeof input.aliasSeparator === "string",
  );
  assert(
    !input.library ||
      (plain(input.library) &&
        plain(input.library.notes) &&
        plain(input.library.usage)),
  );
  if (full) assert(input.library, "文件不含素材数据 / Missing library");
  const merged =
    full || input.schema >= 2 ? { ...input } : { ...current, ...input };
  if (!full) {
    merged.library = current.library;
    merged.progress = current.progress;
  }
  return validate(migrate(merged, version));
}
function encode(s, full) {
  const out = { ...s };
  if (!full) {
    delete out.library;
    delete out.progress;
  }
  return JSON.stringify({ format: "note-snippets", settings: out }, null, 2);
}
async function backup(p, s, reason) {
  const adapter = p.app.vault.adapter,
    folder = p.manifest.dir + "/backups";
  if (!(await adapter.exists(folder))) await adapter.mkdir(folder);
  const file =
    folder +
    "/" +
    new Date().toISOString().replace(/[:.]/g, "-") +
    "-" +
    reason +
    ".json";
  const raw = JSON.stringify(s, null, 2);
  await adapter.write(file, raw);
  if ((await adapter.read(file)) !== raw)
    throw Error("备份校验失败 / Backup verification failed");
  return file;
}
async function load(p, onUpgrade) {
  const saved = (await p.loadData()) || {};
  const s = migrate(saved, p.manifest.version);
  if (
    Object.keys(saved).length &&
    (saved.schema !== SCHEMA || saved.lastVersion !== p.manifest.version)
  ) {
    await backup(p, saved, "upgrade");
    await p.saveData(s);
    onUpgrade?.(saved.lastVersion);
  }
  return s;
}
module.exports = {
  defaults,
  migrate,
  decode,
  encode,
  backup,
  load,
  validate,
  validTriggers,
  validPath,
};
