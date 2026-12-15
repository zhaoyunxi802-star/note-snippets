const { searchKey } = require("./format");

// A separator inside a wikilink, a URL, or following a backslash is literal.
function parseQuery(raw, separator, allowGroups = true) {
  const parts = [],
    pathAliases = [];
  let field = "",
    alias = "",
    inAlias = false,
    wiki = false,
    url = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (raw.startsWith("[[", i)) wiki = true;
    if (raw.startsWith("]]", i)) wiki = false;
    if (raw.startsWith("://", i)) url = true;
    if (!wiki && raw[i - 1] !== "\\") {
      if (allowGroups && ch === "/" && !url) {
        parts.push(field.trim());
        pathAliases.push(alias.trim());
        field = "";
        alias = "";
        inAlias = false;
        continue;
      }
      if (
        !inAlias &&
        raw.startsWith(separator, i) &&
        !raw.startsWith("://", i)
      ) {
        inAlias = true;
        i += separator.length - 1;
        continue;
      }
    }
    if (inAlias) alias += ch;
    else field += ch;
  }
  return {
    path: parts,
    pathAliases,
    term: field.trim(),
    alias: alias.trim(),
    explicitAlias: inAlias,
  };
}

// Indexed rows are replaced on edits. Never persist normalized text to settings.
const normalized = new WeakMap();
function prepare(row) {
  const alias = row.alias;
  const values = [searchKey(row.body ?? row.name)];
  if (alias) {
    values.push(searchKey(alias));
    if (alias.includes("、"))
      for (const part of alias.split("、"))
        if (part) values.push(searchKey(part));
  }
  if (row.aliases)
    for (const part of row.aliases) if (part) values.push(searchKey(part));
  normalized.set(row, values);
  return values;
}
function matchRank(row, query) {
  if (!query) return 1;
  let rank = 3;
  for (const value of normalized.get(row) ?? prepare(row)) {
    if (value === query) return 0;
    if (value.startsWith(query)) rank = 1;
    else if (rank === 3 && value.includes(query)) rank = 2;
  }
  return rank;
}

function candidates(
  index,
  raw,
  browse,
  separator,
  source,
  writable,
  capture = "default",
) {
  const shortcuts = source
    ? index.shortcuts.filter((s) => s.source === source)
    : index.shortcuts;
  const shortcut = !browse && shortcuts.find((s) => raw.startsWith(s.alias));
  if (shortcut) {
    const matches = shortcuts.filter((s) => s.alias === shortcut.alias);
    if (matches.length > 1)
      return matches.map((s) => ({
        type: "heading",
        label: s.path.join(" / ") + " · " + s.source.path,
        path: s.path,
        source: s.source,
      }));
    source = shortcut.source;
  }
  const q = parseQuery(
    shortcut ? raw.slice(shortcut.alias.length).replace(/^\//, "") : raw,
    separator,
    capture !== "local",
  );
  if (shortcut) {
    q.path.unshift(...shortcut.path);
    q.pathAliases.unshift(...shortcut.path.map(() => ""));
  }
  const initial = !browse && !raw.trim();
  const parts = q.path.map(searchKey);
  function under(path, levels = path.length, exact = direct) {
    if (exact ? levels !== parts.length : levels < parts.length) return false;
    for (let i = 0; i < parts.length; i++)
      if (searchKey(path[i]) !== parts[i]) return false;
    return true;
  }
  const query = searchKey(q.term);
  let result = [];
  const direct = (browse && !q.term) || initial || (shortcut && !q.term);
  if (q.explicitAlias && writable) {
    const exact = [];
    for (const h of index.headings) {
      if (
        (!source || h.source === source) &&
        under(h.path, h.path.length - 1, true) &&
        searchKey(h.path.at(-1)) === query &&
        writable(h.source)
      )
        exact.push({
          type: "alias",
          heading: h,
          source: h.source,
          alias: q.alias,
          label: h.name,
        });
    }
    for (const e of index.entries) {
      if (
        (!source || e.source === source) &&
        under(e.path, e.path.length, true) &&
        (normalized.get(e)?.[0] ?? searchKey(e.body)) === query &&
        writable(e.source)
      )
        exact.push({
          type: "alias",
          entry: e,
          source: e.source,
          alias: q.alias,
          label: e.body,
        });
    }
    if (exact.length) return exact;
  }
  if (browse || (!initial && !q.explicitAlias)) {
    for (const h of index.headings) {
      if (source && h.source !== source) continue;
      if (!under(h.path, h.path.length - 1)) continue;
      const rank = matchRank(h, query);
      if (rank < 3)
        result.push({
          type: "heading",
          heading: h,
          label: h.name,
          path: h.path,
          source: h.source,
          rank,
        });
    }
  }
  const entries = browse && !q.path.length ? [] : index.entries;
  for (const e of entries) {
    if (source && e.source !== source) continue;
    if (!under(e.path)) continue;
    const rank = matchRank(e, query);
    if (rank < 3)
      result.push({
        type: "entry",
        entry: e,
        label: e.body,
        body: e.body,
        mathPreview: e.mathPreview,
        source: e.source,
        rank,
      });
  }
  result.sort((a, b) => a.rank - b.rank);
  const names = new Set(),
    repeated = new Set();
  for (const row of result) {
    if (row.type !== "heading") continue;
    if (names.has(row.label)) repeated.add(row.label);
    names.add(row.label);
  }
  for (const row of result) {
    if (row.type === "heading" && repeated.has(row.label))
      row.label += " · " + row.source.path;
  }
  if (
    capture &&
    !browse &&
    q.term &&
    !q.path.some((p) => !p) &&
    (q.explicitAlias || !result.some((r) => r.rank === 0))
  ) {
    const action = {
      type: "add",
      label: "存入素材笔记",
      ...q,
      local: capture === "local",
      rank: q.explicitAlias ? -2 : 4,
    };
    if (q.explicitAlias) result.unshift(action);
    else result.push(action);
  }
  return result;
}

module.exports = { prepare, candidates, parseQuery };
