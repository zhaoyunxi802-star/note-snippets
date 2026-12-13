function matches(path, r) {
  if (r.kind === "note") return path === r.path;
  if (!path.startsWith(r.path + "/")) return false;
  return r.deep || !path.slice(r.path.length + 1).includes("/");
}
function reason(s, path, tagged) {
  if (path === s.source) return "default";
  if (s.exclude?.some((r) => matches(path, r))) return "excluded";
  if (s.include?.some((r) => matches(path, r))) return "listed";
  if (s.sourceMode === "all") return "all";
  if (s.sourceMode !== "only" && s.sourceTag && tagged()) return "tag";
  return "";
}
function rename(s, before, after) {
  let dirty = false;
  for (const name of ["include", "exclude"]) {
    if (!s[name]) continue;
    s[name] = s[name].flatMap((r) => {
      if (r.path !== before && !r.path.startsWith(before + "/")) return [r];
      dirty = true;
      return after ? [{ ...r, path: after + r.path.slice(before.length) }] : [];
    });
  }
  return dirty;
}
function planTag(before, tag, remove, inline = false) {
  if (
    before !== undefined &&
    before !== null &&
    typeof before !== "string" &&
    !(Array.isArray(before) && before.every((t) => typeof t === "string"))
  )
    return { skip: "format" };
  const all =
    typeof before === "string"
      ? before
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      : before || [];
  const name = tag.replace(/^#/, "");
  const eq = (t) =>
    t.trim().replace(/^#/, "").toLowerCase() === name.toLowerCase();
  const present = all.some(eq);
  if (!remove && (present || inline)) return { skip: "exists" };
  if (remove && !present) return { skip: inline ? "inline" : "missing" };
  const after = remove ? all.filter((t) => !eq(t)) : [...all, name];
  return { before, after: after.length ? after : undefined, inline };
}
function applyTags(fm, row, undo) {
  const expected = undo ? row.after : row.before,
    value = undo ? row.before : row.after;
  if (JSON.stringify(fm.tags) !== JSON.stringify(expected))
    throw Error("标签已变化 / Tags changed");
  if (value === undefined) delete fm.tags;
  else fm.tags = Array.isArray(value) ? value.slice() : value;
}
async function batchTags(p, rows, undo) {
  if (p.tagBusy) throw Error("正在处理 / Busy");
  p.tagBusy = true;
  const ok = [],
    failed = [];
  try {
    for (const row of rows) {
      try {
        if (p.app.vault.getFileByPath(row.path) !== row.file)
          throw Error("路径已变化 / Path changed");
        await p.app.fileManager.processFrontMatter(row.file, (fm) =>
          applyTags(fm, row, undo),
        );
        ok.push(row);
      } catch (e) {
        failed.push({ ...row, error: e.message });
      }
    }
    if (undo) p.undoTags = failed;
    else if (ok.length) p.undoTags = ok;
    return { ok, failed };
  } finally {
    p.tagBusy = false;
    if (p.indexPending) p.publishIndex();
  }
}
module.exports = { matches, reason, rename, planTag, applyTags, batchTags };
