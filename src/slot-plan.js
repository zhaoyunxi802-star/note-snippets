const { keysFor, keyError, sourceIndex } = require("./profiles");
const { t } = require("./language");

function inventory(index, s) {
  const rows = [];
  for (const p of s.profiles) {
    if (p.sort !== "fixed" || !p.slots?.some(Boolean)) continue;
    const direct = keysFor(s, p).direct,
      wanted = new Set(p.slots),
      entries = new Map();
    for (const e of sourceIndex(index, [], p, s).entries)
      if (wanted.has(e.key)) entries.set(e.key, entries.has(e.key) ? null : e);
    p.slots.forEach((key, i) => {
      if (!key) return;
      const entry = entries.get(key),
        letter = direct[i] || "";
      const name = entry
        ? [entry.alias, entry.body, entry.source.path]
            .filter(Boolean)
            .join(" · ")
        : entry === null
          ? t("有重复项", "Ambiguous")
          : p.source === "local"
            ? t("依赖当前笔记", "Note-specific")
            : t("当前来源未找到", "Unavailable in current scope");
      rows.push({
        id: p.id,
        i,
        key,
        letter,
        label: p.name + " · " + (letter || "#" + (i + 1)) + " · " + name,
        missing: !letter || (!entry && p.source !== "local"),
      });
    });
  }
  return rows;
}
// Vacate the entire selection before assigning keys, so swaps are atomic.
function applyBatch(s, changes) {
  const next = { ...s, profiles: [...s.profiles] },
    drafts = new Map();
  for (const [r] of changes) {
    const pos = s.profiles.findIndex((p) => p.id === r.id),
      p = next.profiles[pos];
    if (
      !p ||
      p.sort !== "fixed" ||
      p.slots?.[r.i] !== r.key ||
      (keysFor(s, p).direct[r.i] || "") !== r.letter
    )
      throw Error(t("键位已变动，请刷新", "Bindings changed. Refresh first."));
    if (!drafts.has(r.id)) {
      next.profiles[pos] = { ...p, slots: [...p.slots], keys: keysFor(s, p) };
      drafts.set(r.id, next.profiles[pos]);
    }
    drafts.get(r.id).slots[r.i] = null;
  }
  // Reassign existing letters before allocating new ones. A→C and B→A
  // must work even when A was the first edited field.
  const existing = ([r, k]) =>
    k !== null &&
    drafts.get(r.id).keys.direct.toLowerCase().includes(k.toLowerCase());
  const ordered = [...changes].sort(
    (a, b) => Number(existing(b)) - Number(existing(a)),
  );
  for (const [r, target] of ordered) {
    if (target === null) continue;
    const p = drafts.get(r.id),
      k = target.toLowerCase();
    if (!/^[a-z0-9]$/.test(k))
      throw Error(t("请输入一个字母或数字", "Use a letter or digit."));
    let i = p.keys.direct.toLowerCase().indexOf(k);
    if (i < 0) {
      i = r.i;
      if (i >= p.keys.direct.length || p.slots[i]) i = p.keys.direct.length;
      if (p.slots[i]) throw Error(t("目标位置已占用", "Occupied position"));
      p.keys.direct =
        p.keys.direct.slice(0, i) + k + p.keys.direct.slice(i + 1);
    }
    if (keyError(p.keys) || p.slots[i])
      throw Error(
        require("./conflicts").keyMessage(p.keys, t) ||
          t("按键冲突或面板已满", "Key conflict or full panel") +
            " · " +
            p.name +
            " · " +
            k,
      );
    p.slots[i] = r.key;
  }
  return next;
}
module.exports = { inventory, applyBatch };
