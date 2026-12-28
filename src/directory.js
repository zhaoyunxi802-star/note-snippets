const { searchKey } = require("./format");
const { describe } = require("./source-picker");
const lastFolder = new WeakMap(),
  cache = new WeakMap(),
  children = new WeakMap();
function directory(plugin) {
  const index = plugin.index;
  const old = cache.get(index);
  if (old) return old;
  const rows = [],
    folders = new Map();
  for (const file of plugin.sources.keys()) {
    const note = describe(
      file,
      plugin.modal ? null : plugin.app?.metadataCache,
    );
    if (plugin.modal && file.aliases) {
      note.aliases = file.aliases;
    }
    rows.push({
      type: "note",
      label: note.name,
      aliases: note.aliases,
      fields: [note.name, ...note.aliases, note.name + ".md"].map(searchKey),
      location: file.path,
    });
    let path = file.path;
    while (path.includes("/")) {
      path = path.slice(0, path.lastIndexOf("/"));
      if (!folders.has(path))
        folders.set(path, {
          type: "folder",
          location: path + "/",
          fields: [searchKey(path.split("/").pop())],
          label: path.split("/").pop(),
          count: 0,
        });
      folders.get(path).count++;
    }
  }
  for (const folder of folders.values()) rows.push(folder);
  for (const row of rows) {
    const path = row.location.replace(/\/$/, "");
    row.depth = path.split("/").length;
    row.fullPath = searchKey(path);
    row.parent = path.slice(0, path.lastIndexOf("/") + 1);
  }
  rows.sort(
    (a, b) =>
      Number(a.type === "note") - Number(b.type === "note") ||
      a.location.localeCompare(b.location),
  );
  const groups = new Map();
  for (const item of rows) {
    if (!groups.has(item.parent)) groups.set(item.parent, []);
    groups.get(item.parent).push(item);
  }
  children.set(rows, groups);
  cache.set(index, rows);
  return rows;
}
function lookup(plugin, raw, folder = "") {
  const q = searchKey(raw.trim().replaceAll("\\", "/"));
  const onlyFolders = q.endsWith("/");
  const term = onlyFolders ? q.slice(0, -1) : q;
  const rows = directory(plugin);
  if (!q) return (children.get(rows).get(folder) || []).slice();
  // Only use parent segments when the query actually contains a path.
  const byPath = term.includes("/");
  const exact = [],
    prefix = [],
    rest = [];
  // Retain only the last scope per index, even across deep navigation.
  let scope = rows;
  if (folder) {
    let hit = lastFolder.get(rows);
    if (hit?.folder !== folder) {
      hit = {
        folder,
        items: rows.filter(
          (r) => r.location !== folder && r.location.startsWith(folder),
        ),
      };
      lastFolder.set(rows, hit);
    }
    scope = hit.items;
  }
  for (const row of scope) {
    if (onlyFolders && row.type !== "folder") continue;
    if (byPath) {
      const path = row.fullPath,
        stem = row.type === "note" ? path.slice(0, -3) : path;
      if (path === term || stem === term) exact.push(row);
      else if (path.startsWith(term)) prefix.push(row);
      else if (path.includes(term)) rest.push(row);
      continue;
    }
    if (row.fields.includes(term)) exact.push(row);
    else if (row.fields.some((k) => k.startsWith(term))) prefix.push(row);
    else if (row.fields.some((k) => k.includes(term))) rest.push(row);
  }
  return exact.concat(prefix, rest);
}
function subset(index, locations) {
  const files = new Set(locations.filter((k) => !k.endsWith("/")));
  const dirs = locations.filter((k) => k.endsWith("/"));
  const allowed = new Set();
  function keep(row) {
    const f = row.source;
    if (allowed.has(f)) return true;
    if (files.has(f.path) || dirs.some((prefix) => f.path.startsWith(prefix))) {
      allowed.add(f);
      return true;
    }
    return false;
  }
  return {
    entries: index.entries.filter(keep),
    headings: index.headings.filter(keep),
    shortcuts: index.shortcuts.filter(keep),
  };
}
function grouped(rows) {
  const seen = new Map(),
    result = [];
  for (const row of rows) {
    if (row.type !== "entry" || row.entry.localId) {
      result.push(row);
      continue;
    }
    const pos = seen.get(row.body);
    let prev = result[pos];
    if (!prev || prev.mathPreview !== row.mathPreview) {
      seen.set(row.body, result.length);
      result.push(row);
      continue;
    }
    if (prev.source === row.source && !prev.origins) {
      result.push(row);
      continue;
    }
    if (!prev.origins) prev = result[pos] = { ...prev };
    (prev.origins ??= new Set([prev.source.path])).add(row.source.path);
  }
  return result;
}
// Only resolve exact, enabled vault paths. Text after the longest known
// prefix is the content query. Ambiguous names are left for the picker.
const pathMaps = new WeakMap();
function splitLocation(plugin, raw) {
  const rows = directory(plugin);
  let paths = pathMaps.get(rows);
  if (!paths) {
    paths = new Map();
    for (const r of rows) paths.set(asPrefix(r.location), r.location);
    pathMaps.set(rows, paths);
  }
  const normal = raw.replaceAll("\\", "/");
  if (normal.startsWith("[")) {
    const end = normal.indexOf("]/");
    if (end > 0) {
      const locations = normal.slice(1, end).split(" | ");
      if (
        locations.length > 1 &&
        locations.every((x) => paths.get(asPrefix(x)) === x)
      )
        return {
          locations,
          prefix: raw.slice(0, end + 2),
          term: raw.slice(end + 2),
        };
    }
  }
  let pos = normal.lastIndexOf("/");
  while (pos >= 0) {
    const prefix = normal.slice(0, pos + 1);
    const location = paths.get(prefix);
    if (location)
      return {
        locations: [location],
        prefix: raw.slice(0, pos + 1),
        term: raw.slice(pos + 1),
      };
    if (!pos) break;
    pos = normal.lastIndexOf("/", pos - 1);
  }
  return { locations: [], prefix: "", term: raw };
}
const asPrefix = (path) => (path.endsWith("/") ? path : path + "/");
function locationText(paths) {
  return paths.length === 1
    ? asPrefix(paths[0])
    : "[" + paths.join(" | ") + "]/";
}

module.exports = {
  lookup,
  subset,
  grouped,
  directory,
  splitLocation,
  locationText,
};
