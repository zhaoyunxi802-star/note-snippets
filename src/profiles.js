const { fold, starts } = require("./triggers");
const { enabled } = require("./features");
const { candidates } = require("./search");
const { scopeKey, searchKey } = require("./format");

const baseKeys = {
  toggle: "Tab",
  next: "",
  prev: "",
  accept: "",
  edit: "",
  back: "",
  open: "",
  direct: "123456789",
};
const builtin = ["search", "browse"];
function profiles(s) {
  const routes = baseProfiles(s);
  if (s.quickOnly !== undefined) {
    if ((s.quickOnly || !enabled(s, "multi")) && s.source)
      routes[0].source = "quick";
    const extras = [
      ["nsVault", "vaultTrigger", "全部来源", "All sources"],
      [
        "nsLocation",
        "locationTrigger",
        "按笔记或文件夹查找",
        "Notes and folders",
      ],
      ["nsHere", "hereTrigger", "本篇或本白板", "This note or canvas"],
    ];
    for (const [id, trigger, zh, en] of extras) {
      if (!enabled(s, id === "nsHere" ? "local" : "multi")) continue;
      if (routes.some((p) => p.id === id)) continue;
      routes.push({
        id,
        trigger: s[trigger] || "",
        zh,
        en,
        source: id === "nsHere" ? "local" : "all",
        sort: id === "nsHere" ? "recent" : "original",
        mode: "search",
        route: true,
      });
    }
  }
  return routes;
}
function baseProfiles(s) {
  if (!enabled(s, "custom"))
    return [
      {
        id: "search",
        source: "all",
        mode: "search",
        sort: "original",
        trigger: s.trigger,
      },
      {
        id: "browse",
        source: "all",
        mode: "search",
        sort: "original",
        trigger: s.browseTrigger,
      },
    ];
  return [
    {
      id: "search",
      source: "all",
      sort: "smart",
      mode: "search",
      ...s.primary,
      trigger: s.trigger,
    },
    {
      id: "browse",
      source: "all",
      sort: "original",
      mode: "search",
      ...s.browser,
      trigger: s.browseTrigger,
    },
    ...(s.profiles || []).filter((p) => p.enabled !== false),
  ];
}
function keysFor(s, p) {
  return { ...baseKeys, ...s.keys, ...p?.keys };
}
function keyError(keys) {
  const all = Object.entries(keys)
    .filter(([k, v]) => k !== "direct" && v)
    .map(([, v]) => v.toLowerCase())
    .concat(Array.from(keys.direct.toLowerCase()));
  if (
    all.some((k) => k !== "tab" && !/^\S$/u.test(k)) ||
    keys.direct.length > 26
  )
    return "invalid";
  if (new Set(all).size !== all.length) return "duplicate";
}
function triggerConflict(s, p) {
  if (!p.trigger) return false;
  const key = fold(p.trigger, !!s.dualTriggers);
  const existing = [
    s.trigger,
    s.browseTrigger,
    s.localTrigger,
    s.vaultTrigger,
    s.locationTrigger,
    s.hereTrigger,
    ...(s.profiles || []).filter((o) => o.id !== p.id).map((o) => o.trigger),
  ];
  return existing.some(
    (other) => other && fold(other, !!s.dualTriggers) === key,
  );
}
function detect(list, raw, dual = false) {
  let best;
  for (const p of list)
    if (
      p.trigger &&
      (!best || best.trigger.length < p.trigger.length) &&
      starts(raw, p.trigger, dual)
    )
      best = p;
  return best;
}
// Opaque keys avoid keeping a second copy of the user's Markdown in usage history.
function fingerprint(text) {
  let a = 2166136261,
    b = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const n = text.charCodeAt(i);
    a = Math.imul(a ^ n, 16777619);
    b = Math.imul(b ^ n, 0x5bd1e995);
  }
  return (a >>> 0).toString(36) + "." + (b >>> 0).toString(36);
}
function entryKey(e) {
  return e.localId
    ? "L:" + e.localId
    : "F:" +
        e.source.path +
        "\n" +
        fingerprint(JSON.stringify([e.path, e.body]));
}
function library(data = {}) {
  const notes = { ...data.notes },
    usage = { ...data.usage };
  // Old text cards stored separate lists. Merge in memory once on load,
  // preserving IDs (including distinct entries with the same body) and history.
  for (const dict of [notes, usage]) {
    for (const key of Object.keys(dict)) {
      const board = /^(N:.*\.canvas)#card:[^/]+$/i.exec(key)?.[1];
      if (!board) continue;
      if (dict === notes) {
        notes[board] = [...(notes[board] || []), ...notes[key]];
      } else {
        const history = { ...usage[board] };
        for (const [id, stats] of Object.entries(usage[key])) {
          const prev = history[id];
          history[id] = {
            n: (prev?.n || 0) + stats.n,
            time: Math.max(prev?.time || 0, stats.time),
          };
        }
        usage[board] = history;
      }
      delete dict[key];
    }
  }
  return { notes, usage };
}
function noteKey(path) {
  return "N:" + path;
}
function localEntries(lib, path) {
  if (!path) return [];
  return (lib.notes[noteKey(path)] || []).map((v) => ({
    ...v,
    path: [],
    source: {
      path,
      ...(/\.canvas$/i.test(path) ? { canvas: { path } } : {}),
    },
    key: "L:" + v.localId,
  }));
}
function localValue(data, id) {
  return {
    body: data.term,
    alias: data.alias || "",
    mathPreview: data.mathPreview || "",
    localId: id,
  };
}
function trimMap(list, limit) {
  const names = Object.keys(list);
  if (names.length > limit)
    for (const k of names
      .sort((a, b) => list[b].time - list[a].time)
      .slice(limit))
      delete list[k];
}
function recordUse(lib, key, path, now = Date.now()) {
  if (!key) return;
  const add = (bucket, limit) => {
    const h = (lib.usage[bucket] ??= {});
    const m = (h[key] ??= { n: 0, time: 0 });
    m.n++;
    m.time = now;
    trimMap(h, limit);
  };
  if (path) add(noteKey(path), 160);
  if (!key.startsWith("L:")) add("global", 1600);
}
function forget(lib, key) {
  for (const h of Object.values(lib.usage)) delete h[key];
}
function relocate(lib, s, oldPath, next) {
  let changed = false;
  const change = (path) =>
    path === oldPath || path.startsWith(oldPath + "/")
      ? next == null
        ? null
        : next + path.slice(oldPath.length)
      : path;
  const move = (obj, key, to) => {
    if (key === to) return;
    changed = true;
    if (to !== null) obj[to] = obj[key];
    delete obj[key];
  };
  for (const dict of [lib.notes, lib.usage]) {
    for (const k of Object.keys(dict)) {
      if (!k.startsWith("N:")) continue;
      const path = change(k.slice(2));
      move(dict, k, path === null ? null : noteKey(path));
    }
  }
  function keyPath(k) {
    if (!k?.startsWith("F:")) return k;
    const i = k.indexOf("\n"),
      path = change(k.slice(2, i));
    return path === null ? null : "F:" + path + k.slice(i);
  }
  for (const h of Object.values(lib.usage))
    for (const k of Object.keys(h)) move(h, k, keyPath(k));
  for (const p of [s.primary, s.browser, ...(s.profiles || [])].filter(
    Boolean,
  )) {
    for (const target of profileTargets(p)) {
      if (target.file && next != null && target.file !== change(target.file)) {
        target.file = change(target.file);
        changed = true;
      }
    }
    if (p.slots)
      p.slots = p.slots.map((k) => {
        const key = keyPath(k);
        if (k !== key) changed = true;
        return key;
      });
  }
  return changed;
}
// Keep the first target in the legacy file/group fields for older installs.
function profileTargets(p) {
  return Array.isArray(p.extraScopes) ? [p, ...p.extraScopes] : [p];
}
function sourceIndex(index, local, p, s) {
  const file = p.source === "default" ? s.source : p.file;
  if (p.source === "local")
    return { entries: local, headings: [], shortcuts: [] };
  if (p.source === "all" || !p.source)
    return local.length
      ? { ...index, entries: [...local, ...index.entries] }
      : index;
  // One pass over the active index. A child covered by two scopes occurs once.
  const targets = new Map();
  for (const target of p.source === "default"
    ? [{ file }]
    : profileTargets(p)) {
    if (!target.file) continue;
    const parts =
      p.source === "group"
        ? target.group
            ?.split("/")
            .map((x) => x.trim())
            .filter(Boolean)
        : [];
    if (p.source === "group" && !parts?.length) continue;
    if (!targets.has(target.file)) targets.set(target.file, new Map());
    const depths = targets.get(target.file);
    if (!depths.has(parts.length)) depths.set(parts.length, new Set());
    depths.get(parts.length).add(scopeKey(parts));
  }
  const accept = (e) => {
    const depths = targets.get(e.source.path);
    if (!depths) return false;
    for (const [depth, paths] of depths)
      if (
        !depth ||
        (e.path.length >= depth && paths.has(scopeKey(e.path.slice(0, depth))))
      )
        return true;
    return false;
  };
  return {
    entries: index.entries.filter(accept),
    headings: index.headings.filter(accept),
    shortcuts: index.shortcuts.filter(accept),
  };
}
function asRow(entry, rank = 0) {
  return {
    type: "entry",
    entry,
    label: entry.body,
    body: entry.body,
    mathPreview: entry.mathPreview,
    source: entry.source,
    rank,
  };
}
function rankRows(rows, p, lib, path, raw, now = Date.now()) {
  const local = lib.usage[noteKey(path)] || {},
    global = lib.usage.global || {};
  const query = searchKey(raw),
    mode = p.sort;
  const score = (m) =>
    m ? Math.log2(1 + m.n) + 1 / (1 + Math.max(0, now - m.time) / 86400000) : 0;
  const decorated = rows.map((row, i) => {
    const e = row.entry;
    const id = e?.key,
      a = local[id],
      b = global[id];
    const value =
      mode === "recent"
        ? Math.max(a?.time || 0, b?.time || 0)
        : mode === "frequent"
          ? b?.n || a?.n || 0
          : mode === "smart"
            ? score(a) * 3 + score(b) + (e?.localId ? 2 : 0)
            : 0;
    const exact =
      query && e?.alias?.split("、").some((v) => searchKey(v.trim()) === query);
    return { row, i, value, rank: exact ? -1 : (row.rank ?? 0) };
  });
  return decorated
    .sort((a, b) => a.rank - b.rank || b.value - a.value || a.i - b.i)
    .map((x) => x.row);
}
function findRows(
  plugin,
  p,
  owner,
  raw,
  scope,
  browse = false,
  unbounded = false,
  within = null,
) {
  const path = typeof owner === "string" ? owner : owner?.path;
  const s = plugin.settings,
    lib = plugin.library;
  const base = within ?? plugin.index;
  if (p.source === "quick") {
    const file = plugin.app?.vault?.getFileByPath?.(s.source);
    within =
      plugin.sources?.get(file)?.indexed ??
      sourceIndex(base, [], { source: "default" }, s);
  }
  if ((!lib || s.advanced === false) && !p.route)
    return candidates(
      within ?? base,
      raw,
      browse,
      s.aliasSeparator,
      scope,
      plugin.writable?.bind(plugin),
    );
  // A Markdown card also sees its own note. New captures belong to the board.
  const local = !lib || !enabled(s, "local") ? [] : localEntries(lib, path);
  if (
    lib &&
    enabled(s, "local") &&
    !(p.route && p.id === "nsHere") &&
    owner?.canvas &&
    owner.note?.path &&
    owner.note.path !== path
  )
    local.push(...localEntries(lib, owner.note.path));
  // Reuse the existing per-note index, without widening a path restriction.
  if (
    !within &&
    !p.extraScopes?.length &&
    ["default", "group", "file"].includes(p.source)
  ) {
    const file = plugin.app?.vault?.getFileByPath?.(
      p.source === "default" ? s.source : p.file,
    );
    if (file) within = plugin.sources?.get(file)?.indexed;
  }
  const idx = sourceIndex(
    within ?? base,
    p.route && p.source !== "local" ? [] : local,
    p.source === "quick" ? { source: "all" } : p,
    s,
  );
  const localSearch = p.id === "nsHere" || p.id === "localSave";
  const initial = !raw.trim() && !browse;
  const ordinary = builtin.includes(p.id);
  let rows;
  if (p.sort === "fixed") {
    const entries = new Map(idx.entries.map((e) => [e.key, e]));
    const counts = new Map();
    for (const e of idx.entries)
      counts.set(e.key, (counts.get(e.key) || 0) + 1);
    const q = searchKey(raw);
    rows = [];
    (p.slots || []).forEach((key, i) => {
      const e = entries.get(key);
      if (
        !e ||
        counts.get(key) !== 1 ||
        (q && !searchKey(e.alias + " " + e.body).includes(q))
      )
        return;
      rows.push({ ...asRow(e), slot: i });
    });
  } else if (initial && p.route && p.source !== "local") {
    const top = candidates(idx, "", true, s.aliasSeparator);
    rows = top.concat(
      idx.entries.filter((e) => !e.path.length).map((e) => asRow(e)),
    );
  } else if (initial && !ordinary) {
    rows = idx.entries.map((e) => asRow(e));
  } else if (initial && p.sort === "smart") {
    const used = lib.usage[noteKey(path)] || {};
    rows = idx.entries
      .filter((e) => !e.path.length || used[e.key])
      .map((e) => asRow(e));
  } else {
    rows = candidates(
      idx,
      raw,
      browse,
      s.aliasSeparator,
      scope,
      localSearch && path
        ? (file) => file.path === path
        : ordinary
          ? plugin.writable?.bind(plugin)
          : undefined,
      localSearch && path ? "local" : ordinary ? "default" : false,
    );
    if (p.id === "search" && s.quickOnly)
      rows = rows.filter((r) => r.type !== "add" || !!s.source);
  }
  if (p.sort !== "fixed" && p.sort !== "original" && rows.length > 1)
    rows = rankRows(rows, p, lib, path, raw);
  return !unbounded && p.limit ? rows.slice(0, p.limit) : rows;
}
module.exports = {
  baseKeys,
  builtin,
  profiles,
  keysFor,
  keyError,
  triggerConflict,
  detect,
  entryKey,
  library,
  noteKey,
  localEntries,
  localValue,
  recordUse,
  relocate,
  forget,
  sourceIndex,
  profileTargets,
  rankRows,
  findRows,
};
