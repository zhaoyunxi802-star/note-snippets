const { profileTargets } = require("./profiles");

const lower = (s) => s.trim().normalize("NFKC").toLowerCase();
const keyOf = ({ file, group }) => JSON.stringify([file, group || ""]);

// Work only on the profile draft. Preserve the first target for older readers.
function writeScopes(p, items) {
  delete p.file;
  delete p.group;
  delete p.extraScopes;
  if (!items.length) return;
  p.file = items[0].file;
  if (p.source === "group") p.group = items[0].group;
  if (items.length > 1) p.extraScopes = items.slice(1);
}

function pickerModel(p, paths, headings) {
  const groups = p.source === "group";
  const notes = new Map();
  const selected = new Map();
  const known = new Map();
  function add(file, group, aliases = [], missing = false) {
    const target = groups ? { file, group } : { file };
    const id = keyOf(target);
    if (!notes.has(file))
      notes.set(file, { file, path: lower(file), items: [] });
    let row = known.get(id);
    if (!row) {
      row = { id, target, missing, terms: new Set() };
      known.set(id, row);
      notes.get(file).items.push(row);
    }
    if (group) {
      row.terms.add(lower(group));
      for (const alias of aliases) row.terms.add(lower(alias));
    }
    return row;
  }
  const enabled = new Set(paths);
  if (groups) {
    for (const h of headings)
      if (enabled.has(h.source.path) && h.path.length)
        add(h.source.path, h.path.join("/"), h.aliases);
  } else for (const file of enabled) add(file);
  for (const target of profileTargets(p)) {
    if (!target.file || (groups && !target.group)) continue;
    const id = keyOf(groups ? target : { file: target.file });
    const item =
      known.get(id) ||
      add(target.file, groups ? target.group : undefined, [], true);
    selected.set(item.id, item.target);
  }
  const sorted = [...notes.values()].sort((a, b) =>
    a.file.localeCompare(b.file),
  );
  function filter(group = "", file = "", only = false) {
    const q = lower(group),
      path = lower(file);
    const result = [];
    for (const note of sorted) {
      if (path && !note.path.includes(path)) continue;
      const items = note.items.filter((row) => {
        if ((only || row.missing) && !selected.has(row.id)) return false;
        return !q || [...row.terms].some((term) => term.includes(q));
      });
      if (items.length) result.push({ file: note.file, items });
    }
    return result;
  }
  function toggle(items, checked) {
    for (const row of items) {
      if (!checked) selected.delete(row.id);
      else if (!row.missing) selected.set(row.id, row.target);
    }
    writeScopes(p, [...selected.values()]);
  }
  return { filter, toggle, selected, groups };
}

function mountScopes(el, plugin, p, changed) {
  const { t } = require("./language");
  const { search, check, pages } = require("./manager");
  const model = pickerModel(
    p,
    [...plugin.sources.keys()].map((f) => f.path),
    plugin.index.headings,
  );
  const { groups, selected } = model;
  const panel = el.createDiv({ cls: "ns-profile-scopes" });
  const fields = panel.createDiv({ cls: "ns-scope-filters" });
  const group =
    groups &&
    search(
      fields,
      t("搜索分组名、别名或层级", "Find a group, alias or hierarchy"),
    );
  const file = search(
    fields,
    groups
      ? t("筛选来源笔记或路径", "Filter notes or paths")
      : t("搜索笔记或路径", "Search notes or paths"),
  );
  const tools = panel.createDiv({ cls: "ns-scope-tools" });
  const all = check(tools, t("全选筛选结果", "Select all matches"));
  const only = check(tools, t("只看已选", "Selected only"));
  const status = tools.createSpan({ attr: { "aria-live": "polite" } });
  const list = panel.createDiv({ cls: "ns-scope-list" });
  if (groups)
    panel.createDiv({
      cls: "ns-help",
      text: t(
        "勾选笔记只选中匹配的分组，展开可单选。搜索素材时包含子分组。",
        "Check a note for its matching groups or expand to pick individually. Results include subgroups.",
      ),
    });
  const expanded = new Set();
  let rows, items;
  const syncBox = (input, set) => {
    let count = 0;
    for (const row of set) if (selected.has(row.id)) count++;
    input.checked = count > 0 && count === set.length;
    input.indeterminate = count > 0 && count < set.length;
    input.disabled = !set.length;
    if (input.disclosure) {
      const arrow =
        input.disclosure.getAttribute("aria-expanded") === "true" ? " ▴" : " ▾";
      input.disclosure.setText(count + " / " + set.length + arrow);
    }
  };
  function sync() {
    syncBox(all, items);
    status.setText(
      t(
        "匹配 " +
          rows.length +
          " 篇 · 已选 " +
          selected.size +
          (groups ? " 组" : " 篇"),
        rows.length +
          " notes · " +
          selected.size +
          (groups ? " groups selected" : " selected"),
      ),
    );
    for (const input of list.querySelectorAll("input"))
      syncBox(input, input.scopeRows);
  }
  function apply(set, value) {
    model.toggle(set, value);
    if (only.checked || set.some((row) => row.missing)) {
      const y = list.scrollTop;
      const focusIndex = [...list.querySelectorAll("input")].indexOf(
        list.ownerDocument.activeElement,
      );
      render();
      list.scrollTop = y;
      if (focusIndex >= 0) {
        const inputs = list.querySelectorAll("input");
        (inputs[Math.min(focusIndex, inputs.length - 1)] || only).focus();
      }
    } else sync();
    changed();
  }
  function box(el, label, set) {
    const input = check(el, label);
    input.scopeRows = set;
    syncBox(input, set);
    input.onchange = () => apply(set, input.checked);
    if (set.some((row) => row.missing))
      input.parentElement.createSpan({
        cls: "ns-unavailable",
        text: t("不可用，请移除", "Unavailable — remove"),
      });
    return input;
  }
  function render() {
    rows = model.filter(group?.value || "", file.value, only.checked);
    items = rows.flatMap((r) => r.items);
    pages(list, rows, ({ file, items }) => {
      const card = list.createDiv({ cls: "ns-scope-note" });
      const head = card.createDiv({ cls: "ns-scope-head" });
      const input = box(head, file, items);
      if (!groups) return;
      const caption = items.slice(0, 2).map((r) => r.target.group);
      input.parentElement.querySelector("span").createSpan({
        cls: "ns-scope-caption",
        text: caption.join(" · ") + (items.length > 2 ? " …" : ""),
      });
      if (items.length === 1) return;
      const more = head.createEl("button", {
        cls: "clickable-icon",
        attr: {
          type: "button",
          "aria-label": t("查看分组 ", "Show groups ") + file,
        },
      });
      input.disclosure = more;
      const sub = card.createDiv({ cls: "ns-scope-children" });
      const draw = () => {
        const open = expanded.has(file);
        sub.hidden = !open;
        more.setAttribute("aria-expanded", String(open));
        syncBox(input, items);
        if (open && !sub.firstChild)
          pages(sub, items, (r) => box(sub, r.target.group, [r]));
      };
      more.onclick = () => {
        if (expanded.has(file)) expanded.delete(file);
        else expanded.add(file);
        draw();
      };
      draw();
    });
    list.scrollTop = 0;
    sync();
  }
  all.onchange = () => apply(items, all.checked);
  only.onchange = render;
  file.oninput = render;
  if (group) group.oninput = render;
  render();
}
module.exports = { pickerModel, writeScopes, mountScopes };
