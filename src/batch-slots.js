const { Setting, Notice } = require("obsidian");
const { t } = require("./language");
const { button } = require("./settings-view");
const { review, check, pages, search, select } = require("./manager");
const { inventory, applyBatch } = require("./slot-plan");
function render(tab, el) {
  const p = tab.plugin;
  new Setting(el)
    .setName(t("在候选中提供绑键", "Offer key binding in suggestions"))
    .setDesc(
      t(
        "在「按键与编辑」可设置绑键快捷键。关闭后隐藏入口并停用这个快捷键，已绑键仍可用。",
        "Assign a shortcut in Keys and editing. Turning this off hides the action and disables its shortcut. Existing bindings still work.",
      ),
    )
    .addToggle((b) =>
      b
        .setValue(p.settings.showBind === true)
        .onChange((v) => tab.setFeature("showBind", v)),
    );
  button(
    el,
    t("练习绑键", "Practice binding"),
    () => p.openPractice("advanced", "slots"),
    "play",
    "ns-link",
  );
  const rows = inventory(p.index, p.settings);
  if (!rows.length) {
    el.createDiv({
      cls: "ns-help",
      text: t("暂无已绑键的素材。", "No bound snippets yet."),
    });
    return;
  }
  const tools = el.createDiv({ cls: "ns-tools" }),
    filter = search(
      tools,
      t("查内容、来源或按键", "Filter text, source or key"),
    );
  const profiles = select(
    tools,
    [
      ["", t("全部方案", "All profiles")],
      ...p.settings.profiles
        .filter((x) => rows.some((r) => r.id === x.id))
        .map((x) => [x.id, x.name]),
    ],
    "",
    t("方案", "Profile"),
  );
  const missing = check(tools, t("仅待检查", "Needs review"));
  const bar = el.createDiv({ cls: "ns-tools" }),
    marked = new Set(),
    edited = new Map();
  let visible = [];
  const selectAll = button(bar, t("全选匹配项", "Select results"), () => {
    for (const r of visible) marked.add(r);
    paint();
  });
  button(bar, t("清空选择", "Deselect"), () => {
    marked.clear();
    paint();
  });
  const remove = button(bar, "", () => confirm(true), null, "mod-warning"),
    save = button(bar, "", () => confirm(false), null, "mod-cta");
  el.createDiv({
    cls: "ns-help",
    text: t(
      "勾选用于解绑。直接改右侧按键可批量换键或互换。数量包含筛选隐藏的项目，提交前可核对清单。",
      "Check to unbind. Edit keys to reassign or swap. Review includes filtered-out selections.",
    ),
  });
  const list = el.createDiv();
  function counts() {
    remove.textContent = t("解绑", "Unbind") + " (" + marked.size + ")";
    remove.disabled = !marked.size;
    save.textContent = t("保存改键", "Reassign") + " (" + edited.size + ")";
    save.disabled = !edited.size;
    selectAll.disabled = !visible.length;
  }
  function confirm(drop) {
    const plan = drop ? [...marked].map((r) => [r, null]) : [...edited];
    try {
      applyBatch(p.settings, plan);
    } catch (e) {
      new Notice(e.message);
      return;
    }
    review(
      p,
      drop
        ? t("确认解绑", "Review removal")
        : t("确认改键", "Review key changes"),
      t(
        "只更新键位，保留素材和方案。",
        "Snippets and profiles will be preserved.",
      ),
      plan.map(([r, k]) => (k ? r.letter + " → " + k + " · " : "") + r.label),
      t("应用", "Apply") + " (" + plan.length + ")",
      async () => {
        await p.replaceConfig(applyBatch(p.settings, plan));
        tab.display();
      },
      drop,
    );
  }
  function paint() {
    visible = rows.filter(
      (r) =>
        (!profiles.value || profiles.value === r.id) &&
        (!missing.checked || r.missing) &&
        r.label.toLowerCase().includes(filter.value.toLowerCase()),
    );
    pages(list, visible, (r) => {
      const line = list.createDiv({ cls: "ns-binding-line" });
      const box = check(
        line,
        (r.missing ? "⚠ " : "") + r.label.slice(0, 160),
        marked.has(r),
      );
      box.title = r.label;
      box.onchange = () => {
        box.checked ? marked.add(r) : marked.delete(r);
        counts();
      };
      const input = line.createEl("input", {
        attr: {
          type: "text",
          maxlength: "1",
          "aria-label": t("新键位 ", "New key ") + r.label.slice(0, 80),
        },
      });
      input.value = edited.get(r) ?? r.letter;
      input.oninput = () => {
        if (input.value === r.letter) edited.delete(r);
        else edited.set(r, input.value);
        counts();
      };
    });
    counts();
  }
  filter.oninput = profiles.onchange = missing.onchange = paint;
  paint();
}
module.exports = { render };
