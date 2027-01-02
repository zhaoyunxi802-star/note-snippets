const { fold, starts } = require("./triggers");
const fields = {
  trigger: ["搜索素材", "Search snippets"],
  browseTrigger: ["浏览素材分组", "Browse groups"],
  hereTrigger: ["搜索临时素材", "Local snippets"],
  locationTrigger: ["按路径查找素材", "Find by path"],
  vaultTrigger: ["搜索全部来源", "All sources"],
  localTrigger: ["旧版临时收录", "Legacy local capture"],
  aliasSeparator: ["收录别名分隔符", "Alias separator"],
  pagePrev: ["上一页", "Previous page"],
  pageNext: ["下一页", "Next page"],
};
const actions = {
  toggle: ["切换搜索与选择", "Switch mode"],
  next: ["下一条", "Next"],
  prev: ["上一条", "Previous"],
  accept: ["确认", "Accept"],
  edit: ["编辑", "Edit"],
  back: ["上一级", "Parent"],
  open: ["进入分组", "Open group"],
  direct: ["直选键", "Direct key"],
};
function triggerRows(s, external = false) {
  const rows = Object.entries(fields).map(([key, name]) => ({
    key,
    name,
    value: s[key] || "",
    page: key.startsWith("page") || key === "aliasSeparator",
    external,
  }));
  for (const p of s.profiles || []) {
    if (external && p.enabled === false) continue;
    rows.push({
      key: "profile:" + p.id,
      name: ["自定义搜索 · " + p.name, "Custom search · " + p.name],
      value: p.trigger || "",
      external,
    });
  }
  return rows;
}
function triggerPairs(s, other) {
  const pairs = [],
    seen = new Map(),
    local = triggerRows(s).filter((r) => r.value);
  for (const row of local) {
    const code = (row.page ? "P" : "T") + fold(row.value, !!s.dualTriggers);
    if (seen.has(code)) pairs.push([seen.get(code), row]);
    else seen.set(code, row);
  }
  if (other && s.characterTriggers && other.characterTriggers !== false) {
    const dual = s.dualTriggers || other.dualTriggers;
    for (const b of triggerRows(other, true)) {
      if (b.page || !b.value) continue;
      for (const a of local)
        if (
          !a.page &&
          (starts(a.value, b.value, dual) || starts(b.value, a.value, dual))
        )
          pairs.push([a, b]);
    }
  }
  return pairs;
}
function keyGroups(keys) {
  const byKey = new Map();
  for (const [field, value] of Object.entries(keys)) {
    if (!value || !actions[field]) continue;
    const list = field === "direct" ? Array.from(value) : [value];
    list.forEach((key, index) => {
      const id = key.toLowerCase();
      if (!byKey.has(id)) byKey.set(id, []);
      byKey.get(id).push({ field, index, key });
    });
  }
  return [...byKey.values()].filter((group) => group.length > 1);
}
function keyCaption(row, t) {
  return (
    t(...actions[row.field]) +
    (row.field === "direct" ? " #" + (row.index + 1) : "")
  );
}
function keyMessage(keys, t) {
  return keyGroups(keys)
    .map((g) => g[0].key + " · " + g.map((r) => keyCaption(r, t)).join(" ↔ "))
    .join(" / ");
}
function pageOwners(s, value, t) {
  if (!value) return [];
  const { enabled } = require("./features"),
    { profiles, keysFor } = require("./profiles");
  const norm = (x) => fold(x || "", s.dualTriggers);
  const out = [];
  const routes = profiles(s);
  if (s.characterTriggers) {
    const active = new Set(routes.map((p) => p.trigger));
    if (enabled(s, "local")) active.add(s.localTrigger);
    for (const row of triggerRows(s)) {
      if (row.page || !row.value || !active.has(row.value)) continue;
      if (
        routes.some(
          (p) =>
            p.trigger && norm(row.value).startsWith(norm(p.trigger + value)),
        )
      )
        out.push(t(...row.name) + "「" + row.value + "」");
    }
  }
  if (enabled(s, "custom")) {
    const labels = new Map(triggerRows(s).map((r) => [r.key, t(...r.name)]));
    for (const p of routes) {
      if (p.sort === "fixed") continue;
      const keys = keysFor(s, p);
      for (const [field, key] of Object.entries(keys)) {
        if (!actions[field] || !key) continue;
        const index = (field === "direct" ? Array.from(key) : [key]).findIndex(
          (k) => norm(k).toLowerCase() === norm(value).toLowerCase(),
        );
        if (index < 0) continue;
        const owner = p.keys
          ? p.name ||
            labels.get(p.id === "search" ? "trigger" : "browseTrigger")
          : t("通用选择按键", "Selection keys");
        out.push(owner + " · " + keyCaption({ field, index }, t));
      }
    }
  }
  return [...new Set(out)];
}
// Compare only commands that can run in this layer. A field Tab and
// selection Tab never run together, and are not global registrations.
function localOwners(s, layer, key, shift, t) {
  if (layer === "fields") return [];
  if (layer === "results" && key === "ARROWRIGHT" && !shift)
    return [t("打开候选操作或进入下一级", "Open actions or enter a group")];
  if (key === "SPACE") {
    if (shift || s.confirmKey === "enter")
      return layer === "detail" ? [] : [t("输入字面空格", "Type a space")];
    return [t("空格确认候选", "Space accepts the result")];
  }
  if (key === "ENTER" && s.confirmKey !== "space")
    return [t("回车确认", "Enter to accept")];
  if (
    [
      "ESCAPE",
      "ESC",
      "PAGEUP",
      "PAGEDOWN",
      "ARROWUP",
      "ARROWDOWN",
      "ARROWLEFT",
      "ARROWRIGHT",
    ].includes(key)
  )
    return [t("当前层导航或返回", "Navigation or back")];
  if (layer === "detail") return [];
  const owners = pageOwners(s, key, t);
  if (
    s.paging &&
    [s.pageNext, s.pagePrev].some((k) => k && k.toUpperCase() === key)
  )
    owners.push(t("候选翻页", "Result paging"));
  return owners;
}
module.exports = {
  localOwners,
  pageOwners,
  triggerRows,
  triggerPairs,
  keyGroups,
  keyCaption,
  keyMessage,
};
