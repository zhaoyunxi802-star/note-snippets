const { searchKey, sameName, scopeKey } = require("./format");

// A separator inside a wikilink, a URL, or following a backslash is literal.
function parseQuery(raw, separator) {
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
      if (ch === "/" && !url) {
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

function matchRank(fields, query) {
  const values = fields.filter(Boolean).map(searchKey);
  if (values.some((v) => v === query)) return 0;
  if (values.some((v) => v.startsWith(query))) return 1;
  return values.some((v) => v.includes(query)) ? 2 : 3;
}

function candidates(index, raw, browse, separator, source, writable) {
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
  );
  if (shortcut) {
    q.path.unshift(...shortcut.path);
    q.pathAliases.unshift(...shortcut.path.map(() => ""));
  }
  const initial = !browse && !raw.trim();
  const key = scopeKey(q.path);
  const under = (path) =>
    q.path.every((p, i) => path[i] != null && sameName(p, path[i]));
  const query = searchKey(q.term);
  let result = [];
  const direct = browse || initial || (shortcut && !q.term);
  if (q.explicitAlias && writable) {
    const exact = [];
    for (const h of index.headings) {
      if ((!source || h.source===source) && writable(h.source) &&
          scopeKey(h.path)===scopeKey([...q.path,q.term]))
        exact.push({type:"alias", heading:h, source:h.source, alias:q.alias, label:h.name});
    }
    for (const e of index.entries) {
      if ((!source || e.source===source) && writable(e.source) &&
          scopeKey(e.path)===key && sameName(e.body,q.term))
        exact.push({type:"alias", entry:e, source:e.source, alias:q.alias, label:e.body});
    }
    if (exact.length) return exact;
  }
  if (browse || (!initial && !q.explicitAlias)) {
    for (const h of index.headings) {
      if (source && h.source !== source) continue;
      const parent = h.path.slice(0, -1);
      if (direct ? scopeKey(parent) !== key : !under(parent)) continue;
      const rank = matchRank([h.name, ...h.aliases], query);
      if (rank < 3)
        result.push({
          type: "heading",
          heading: h, label: h.name,
          path: h.path,
          source: h.source,
          rank,
        });
    }
  }
  const entries = browse && !q.path.length ? [] : index.entries;
  for (const e of entries) {
    if (source && e.source !== source) continue;
    if (direct ? scopeKey(e.path) !== key : !under(e.path)) continue;
    const rank = matchRank([e.alias, ...(e.alias || "").split("、"), e.body], query);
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
  if (!result.length && q.term && !q.path.some((p) => !p))
    result.push({ type: "add", label: "存入素材笔记", ...q });
  return result;
}

module.exports = { candidates, parseQuery };
