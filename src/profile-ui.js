const { mountScopes, writeScopes } = require("./scope-picker");
const { keyGroups, keyCaption, keyMessage } = require("./conflicts");
const { shortcutButton, describeShortcut } = require("./hotkeys");
const { starts } = require("./triggers");
const { Modal, Setting, Notice, FuzzySuggestModal } = require("obsidian");
const {
  profiles,
  builtin,
  keysFor,
  keyError,
  sourceIndex,
  profileTargets,

  baseKeys,
} = require("./profiles");
const { t } = require("./language");
const { section, button, icon, keys, preview } = require("./settings-view");
const sorts = () => ({
  smart: t("智能排序", "Smart"),
  recent: t("最近使用", "Recent"),
  frequent: t("使用频率", "Frequency"),
  original: t("笔记原序", "Original"),
  fixed: t("固定键位", "Fixed slots"),
});
function title(p) {
  return (
    p.name ||
    (p.id === "browse" ? t("分组浏览", "Groups") : t("日常搜索", "Search"))
  );
}
function choose(el, name, opts, val, fn) {
  return new Setting(el).setName(name).addDropdown((d) => {
    for (const [key, label] of Object.entries(opts)) d.addOption(key, label);
    d.setValue(val).onChange(fn);
  });
}
function edit(el, name, val, fn, hint = "", trim = true) {
  return new Setting(el).setName(name).addText((b) =>
    b
      .setValue(String(val ?? ""))
      .setPlaceholder(hint)
      .onChange((v) => fn(trim ? v.trim() : v)),
  );
}
function keyFields(el, keys) {
  const labels = {
    toggle: t("切换搜索与选择", "Switch mode"),
    next: t("下一条", "Next"),
    prev: t("上一条", "Previous"),
    accept: t("确认", "Accept"),
    edit: t("编辑", "Edit"),
    back: t("上一级", "Parent"),
    open: t("进入分组", "Open group"),
    direct: t("直选键（依次填写）", "Direct keys in order"),
  };
  el.createEl("p", {
    text: t(
      "选择模式下每项填一个字符或 Tab。留空停用。方向键和原确认键仍有效。",
      "One character or Tab for each action. Blank disables it. Arrow keys and normal confirmation still work.",
    ),
  });
  const grid = el.createDiv({ cls: "ns-keyfields" });
  const warning = el.createDiv({ cls: "ns-error", attr: { role: "status" } });
  const controls = new Map();
  const check = () => {
    const e = keyError(keys);
    warning.hidden = !e;
    for (const input of controls.values())
      input.removeAttribute("aria-invalid");
    if (Object.values(keys).some((v) => v?.includes(" "))) {
      warning.setText(
        t(
          "空格用于确认或输入空格，不能作为直选或选择按键。请在「候选确认键」调整。",
          "Space is reserved for confirmation or typing. Change Accept suggestion instead.",
        ),
      );
      return;
    }
    if (e === "duplicate") {
      warning.empty();
      for (const group of keyGroups(keys)) {
        const row = warning.createDiv({ cls: "ns-key-clash" });
        row.createEl("kbd", { text: group[0].key });
        for (const hit of group) {
          const input = controls.get(hit.field);
          input.setAttribute("aria-invalid", "true");
          const b = row.createEl("button", {
            text: keyCaption(hit, t),
            attr: { type: "button" },
          });
          b.onclick = () => {
            input.focus();
            if (hit.field === "direct")
              input.setSelectionRange(hit.index, hit.index + 1);
            else input.select();
          };
        }
      }
      return;
    }
    warning.setText(
      e
        ? t(
            "每项用单个字符或 Tab，直选键最多 26 个。",
            "Use one character or Tab, up to 26 direct keys.",
          )
        : "",
    );
  };
  for (const [k, label] of Object.entries(labels)) {
    const row = edit(
      grid,
      label,
      keys[k],
      (v) => {
        keys[k] = v;
        check();
      },
      "",
      false,
    );
    const input = row.settingEl.querySelector("input");
    controls.set(k, input);
    input.setAttribute("aria-label", label);
    if (k === "direct") row.settingEl.addClass("ns-wide");
  }
  check();
}
function warnKeys(keys) {
  const error = keyError(keys);
  if (error)
    new Notice(
      error === "duplicate"
        ? keyMessage(keys, t) ||
            t(
              "按键重复，请为不同操作分配不同按键",
              "Each key may have only one action",
            )
        : t(
            "每项用一个字符或 Tab，直选键最多 26 个",
            "Use one character or Tab and at most 26 direct keys",
          ),
    );
  return !!error;
}
function details(el, label, open = false) {
  const d = el.createEl("details", { cls: "ns-details" });
  d.open = open;
  d.createEl("summary", { text: label });
  return d;
}
class SlotPicker extends FuzzySuggestModal {
  constructor(app, list, cb) {
    super(app);
    this.list = list;
    this.cb = cb;
    this.setPlaceholder(t("搜索素材或别名", "Find a snippet or alias"));
  }
  getItems() {
    return this.list;
  }
  getItemText(e) {
    return [e.alias, e.body, e.source.path, e.path.join("/")]
      .filter(Boolean)
      .join("  ·  ");
  }
  onChooseItem(e) {
    this.cb(e);
  }
}
class ProfileModal extends Modal {
  constructor(tab, data, global = false) {
    super(tab.app);
    this.tab = tab;
    this.plugin = tab.plugin;
    this.global = global;
    this.p = JSON.parse(JSON.stringify(data));
    this.scopeDrafts = new Map();
    this.advanced = false;
  }
  onOpen() {
    this.modalEl.addClass("ns-profile");
    this.setTitle(
      this.global ? t("通用选择按键", "Selection keys") : title(this.p),
    );
    this.draw();
  }
  draw() {
    const el = this.contentEl,
      p = this.p,
      s = this.plugin.settings,
      core = builtin.includes(p.id);
    el.empty();
    const redraw = () => {
      this.advanced = !!el.querySelector("details[open]");
      this.draw();
    };
    if (this.global) {
      keyFields(el, p);
      this.footer();
      return;
    }
    this.summary = el.createDiv({ cls: "ns-flow" });
    el.oninput = (event) => {
      if (!event.target.closest(".ns-profile-scopes"))
        queueMicrotask(() => this.refreshSummary());
    };
    this.refreshSlots = null;
    this.refreshSummary();
    if (!core) {
      edit(el, t("方案名称", "Name"), p.name, (v) => (p.name = v));
      edit(
        el,
        t("触发字符", "Trigger"),
        p.trigger,
        (v) => (p.trigger = v),
        t("留空仅用命令或快捷键", "Blank for command only"),
      ).setDesc(
        t(
          "保存后在方案旁设置快捷键。",
          "After saving, use Set hotkey beside the profile.",
        ),
      );
      choose(
        el,
        t("素材来源", "Source"),
        {
          all: t("全部已启用来源", "All enabled sources"),
          default: t("默认素材笔记", "Default note"),
          file: t("指定来源笔记", "Selected notes"),
          group: t("指定分组", "Selected groups"),
          local: t("仅本篇", "This note only"),
        },
        p.source,
        (v) => {
          this.scopeDrafts.set(
            p.source,
            profileTargets(p)
              .filter((x) => x.file)
              .map(({ file, group }) => ({ file, group })),
          );
          p.source = v;
          writeScopes(p, this.scopeDrafts.get(v) || []);
          p.slots = [];
          redraw();
        },
      );
      if (["file", "group"].includes(p.source))
        mountScopes(el, this.plugin, p, () => {
          this.refreshSummary();
          this.refreshSlots?.();
        });
    }
    const orders = sorts();
    if (core || p.source === "local") delete orders.fixed;
    if (!orders[p.sort]) p.sort = "smart";
    choose(el, t("排序", "Sort by"), orders, p.sort, (v) => {
      p.sort = v;
      redraw();
    });
    choose(
      el,
      t("打开后", "Start in"),
      {
        search: t("直接输入搜索词", "Search"),
        pick: t("选择模式", "Selection mode"),
      },
      p.mode || "search",
      (v) => (p.mode = v),
    );
    const adv = details(
      el,
      t("更多设置与独立按键", "More options and keys"),
      this.advanced,
    );
    edit(
      adv,
      t("最多显示条数（0 不限）", "Maximum results (0 for all)"),
      p.limit || 0,
      (v) => (p.limit = Number(v)),
    );
    new Setting(adv)
      .setName(t("沿用通用按键", "Inherit selection keys"))
      .addToggle((x) =>
        x.setValue(!p.keys).onChange((v) => {
          p.keys = v ? undefined : keysFor(s, p);
          redraw();
        }),
      );
    if (p.keys) keyFields(adv, p.keys);
    if (p.sort === "fixed") {
      const block = el.createDiv({ cls: "ns-slots" });
      el.insertBefore(block, adv);
      this.refreshSlots = () => {
        block.empty();
        const list = sourceIndex(this.plugin.index, [], p, s).entries;
        const specs = keysFor(s, p).direct;
        p.slots ??= [];
        if (!list.length) {
          block.createEl("p", {
            text: t(
              p.source === "group"
                ? "先选择上方的来源与分组。需要至少一条可绑定素材。"
                : "当前来源没有可绑定的素材。请更换来源或先收录素材。",
              "Choose a source with at least one snippet. For a group, select both note and group.",
            ),
          });

          return;
        }
        const top = section(block, t("绑定素材", "Bind snippets"));
        button(
          top,
          t(
            p.source === "group" ? "按分组顺序填空位" : "按笔记顺序填空位",
            "Fill empty slots",
          ),
          () => {
            const used = new Set(p.slots.filter(Boolean));
            const free = list.filter((e) => !used.has(e.key));
            for (let i = 0; i < specs.length && free.length; i++)
              if (!p.slots[i]) p.slots[i] = free.shift().key;
            redraw();
          },
          "list-plus",
          "ns-link",
        );
        block.createDiv({
          cls: "ns-help",
          text: t(
            "点键位选素材，× 只解除绑定。保存后生效。",
            "Click a slot to choose a snippet. × unbinds it. Save to apply.",
          ),
        });
        const grid = block.createDiv({ cls: "ns-matrix" });
        for (const [i, key] of Array.from(specs).entries()) {
          const entry = list.find((x) => x.key === p.slots[i]);
          const cell = grid.createDiv({ cls: "ns-cell" });
          const assign = button(cell, "", () =>
            new SlotPicker(this.app, list, (x) => {
              p.slots[i] = x.key;
              redraw();
            }).open(),
          );
          keys(assign, [key.toUpperCase()]);
          const val = assign.createSpan();
          if (entry) {
            assign.title = entry.body;
            preview(val, entry);
          } else if (p.slots[i]) val.setText(t("重新绑定", "Reassign"));
          else {
            icon(val, "plus");
            assign.classList.add("is-empty");
          }
          assign.setAttribute(
            "aria-label",
            key.toUpperCase() +
              " · " +
              (entry?.alias || entry?.body || t("绑定", "Assign")),
          );
          if (p.slots[i]) {
            const unbind = button(
              cell,
              "",
              () => {
                p.slots[i] = null;
                redraw();
              },
              "x",
              "ns-icon-btn",
            );
            unbind.setAttribute("aria-label", t("解绑 ", "Clear ") + key);
          }
        }
        const refresh = button(
          block,
          t("按键有变化，刷新面板", "Refresh changed keys"),
          redraw,
          "refresh-cw",
          "ns-link",
        );
        refresh.hidden = true;
        adv.oninput = () =>
          queueMicrotask(() => {
            refresh.hidden = keysFor(s, p).direct === specs;
          });
      };
      this.refreshSlots();
    }
    this.footer();
  }
  refreshSummary() {
    const el = this.summary,
      p = this.p;
    el.empty();
    const first =
      p.trigger && this.plugin.settings.characterTriggers
        ? p.trigger
        : t("命令", "Command");
    keys(el, [first]);
    icon(el, "arrow-right");
    el.createSpan({
      text: p.extraScopes?.length
        ? String(p.extraScopes.length + 1) +
          (p.source === "group"
            ? t(" 个分组", " groups")
            : t(" 篇笔记", " notes"))
        : p.source === "quick"
          ? t("默认与临时素材", "Default + local")
          : p.source === "group"
            ? p.group || t("指定分组", "Group")
            : p.source === "local"
              ? t("本篇", "This note")
              : p.source === "file"
                ? p.file || t("来源笔记", "Source note")
                : p.source === "default"
                  ? t("默认笔记", "Default note")
                  : p.id === "browse"
                    ? t("分组", "Groups")
                    : t("全部素材", "All snippets"),
    });
    icon(el, "arrow-right");
    el.createSpan({
      text:
        p.mode === "pick"
          ? t("按键选择", "Select by key")
          : t("输入搜索词", "Type to search"),
    });
    const desc = {
      smart: t(
        "常用项靠前，精确别名优先。",
        "Frequently used first, exact aliases first when searching.",
      ),
      original: t(
        "保留素材在笔记中的排列顺序。",
        "Keep the order of the source note.",
      ),
      recent: t("刚插入的素材靠前。", "Latest insertions appear first."),
      frequent: t("按成功插入的次数排列。", "Rank by insertion count."),
      fixed: t(
        "每个键位对应固定素材，不随使用次数改变。",
        "Bindings stay put as usage changes.",
      ),
    };
    el.createDiv({ cls: "ns-help", text: desc[p.sort] });
  }

  footer() {
    new Setting(this.contentEl)
      .setClass("ns-profile-footer")
      .addButton((b) =>
        b.setButtonText(t("取消", "Cancel")).onClick(() => this.close()),
      )
      .addButton((b) =>
        b
          .setCta()
          .setButtonText(t("保存", "Save"))
          .onClick(() => this.save()),
      );
  }
  async save() {
    const p = this.p,
      s = {
        ...this.plugin.settings,
        profiles: [...this.plugin.settings.profiles],
      };
    if (this.global) {
      if (warnKeys(p)) return;
      s.keys = p;
    } else {
      if (warnKeys(keysFor(s, p))) return;
      if (!Number.isInteger(p.limit ?? 0) || (p.limit ?? 0) < 0)
        return new Notice(
          t("候选数须为非负整数", "Use a nonnegative integer limit"),
        );
      if (builtin.includes(p.id)) {
        const { id, trigger, ...opts } = p;
        if (opts.source === "quick") delete opts.source;
        s[id === "search" ? "primary" : "browser"] = opts;
      } else {
        if (
          !p.name ||
          s.profiles.some((x) => x.name === p.name && x.id !== p.id)
        )
          return new Notice(t("请输入唯一的方案名", "Choose a unique name"));
        if (/\s/.test(p.trigger))
          return new Notice(t("触发符不能含空格", "No whitespace in triggers"));
        if (["file", "group"].includes(p.source)) {
          const files = new Set(
            [...this.plugin.sources.keys()].map((f) => f.path),
          );
          const available =
            p.source === "group"
              ? new Set(
                  this.plugin.index.headings.map((h) =>
                    JSON.stringify([h.source.path, h.path.join("/")]),
                  ),
                )
              : null;
          if (!p.file || (p.source === "group" && !p.group))
            return new Notice(t("请至少勾选一项", "Select at least one match"));
          const seen = new Set();
          for (const target of profileTargets(p)) {
            if (!files.has(target.file))
              return new Notice(
                t("请选择已启用的来源笔记", "Choose an enabled source"),
              );
            const id = JSON.stringify([
              target.file,
              p.source === "group" ? target.group : "",
            ]);
            if (available && !available.has(id))
              return new Notice(
                t(
                  "请在「只看已选」中移除不可用的分组",
                  "Remove unavailable groups under Selected only",
                ),
              );
            if (seen.has(id))
              return new Notice(
                t("请移除重复的范围", "Remove the duplicate scope"),
              );
            seen.add(id);
          }
        }
        if (
          p.sort === "fixed" &&
          (!keysFor(s, p).direct ||
            !p.slots.slice(0, keysFor(s, p).direct.length).some(Boolean))
        )
          return new Notice(
            t("请至少绑定一个直选键", "Assign at least one direct key"),
          );
        const draft = {
          ...s,
          profiles: s.profiles.some((x) => x.id === p.id)
            ? s.profiles.map((x) => (x.id === p.id ? p : x))
            : [...s.profiles, p],
        };
        if (
          require("./resolve").editConflict(this.tab, draft, () => this.close())
        )
          return;
        if (
          p.trigger &&
          profiles(s).some(
            (x) =>
              x.id !== p.id &&
              x.trigger &&
              (starts(x.trigger, p.trigger, s.dualTriggers) ||
                starts(p.trigger, x.trigger, s.dualTriggers)),
          )
        )
          new Notice(
            t(
              "存在共同前缀，完整输入时优先使用较长的触发符",
              "Shared prefix. The longest matching trigger takes precedence.",
            ),
          );
        const i = s.profiles.findIndex((x) => x.id === p.id);
        if (i < 0) s.profiles.push(p);
        else s.profiles[i] = p;
      }
    }
    if (await update(this.tab, s)) this.close();
  }
  onClose() {
    this.contentEl.empty();
  }
}
// Keep drafts outside the active configuration until the shared save succeeds.
async function update(tab, next) {
  try {
    await tab.plugin.replaceConfig(next);
  } catch (error) {
    new Notice(error.message);
    tab.display();
    return false;
  }
  tab.display();
  return true;
}
function presetList() {
  return [
    [t("自定义", "Custom"), "all", "smart", "search"],
    [t("本篇速选", "This note"), "local", "recent", "pick"],
    [t("固定收藏", "Favorites"), "all", "fixed", "pick"],
    [t("最近使用", "Recently used"), "all", "recent", "pick"],
    [t("使用频率", "Most used"), "all", "frequent", "pick"],
    [t("指定分组", "Group"), "group", "original", "search"],
    [t("数学符号面板", "Symbols"), "group", "fixed", "pick"],
  ];
}
function profileSettings(tab, el) {
  const plugin = tab.plugin,
    s = plugin.settings;
  const top = section(el, t("我的方案", "My profiles"));
  const presets = presetList();
  function create(i) {
    const [name, source, sort, mode] = presets[i];
    const draft = {
      id: crypto.randomUUID(),
      name,
      source,
      sort,
      mode,
      trigger: "",
      enabled: true,
    };
    if (i === 6) draft.keys = { ...baseKeys, direct: "asdfghjkl" };
    new ProfileModal(tab, draft).open();
  }
  button(
    top,
    t("自定义方案", "Custom profile"),
    () => create(0),
    "plus",
    "mod-cta",
  );
  const group = el.createDiv({ cls: "ns-existing" });
  for (const p of [...profiles(s).slice(0, 2), ...s.profiles]) {
    const core = builtin.includes(p.id);
    const cmd =
      p.id === "search"
        ? "search-snippets"
        : p.id === "browse"
          ? "browse-snippet-headings"
          : "profile-" + p.id;

    const row = new Setting(group)
      .setName(title(p))
      .setDesc(
        [
          sorts()[p.sort],
          p.mode === "pick"
            ? t("打开即选", "Select first")
            : t("打开后搜索", "Type to search"),
        ].join("  ·  "),
      );
    const badge = row.settingEl.createDiv({ cls: "ns-badge" });
    row.settingEl.prepend(badge);
    keys(badge, [
      p.trigger && s.characterTriggers ? p.trigger : t("命令", "Command"),
    ]);
    if (!core)
      row.addToggle((b) =>
        b.setValue(p.enabled !== false).onChange((v) => {
          void update(tab, {
            ...s,
            profiles: s.profiles.map((item) =>
              item.id === p.id ? { ...item, enabled: v } : item,
            ),
          });
        }),
      );
    row.addButton((b) =>
      b
        .setButtonText(t("编辑", "Edit"))
        .onClick(() => new ProfileModal(tab, p).open()),
    );
    row.addExtraButton((b) =>
      b
        .setIcon("copy")
        .setTooltip(t("复制方案", "Duplicate"))
        .onClick(() =>
          new ProfileModal(tab, {
            ...p,
            id: crypto.randomUUID(),
            name: title(p) + " 2",
            enabled: true,
            trigger: "",
          }).open(),
        ),
    );
    if (!core)
      row.addExtraButton((b) =>
        b
          .setIcon("trash")
          .setTooltip(t("删除方案，不删除素材", "Remove profile only"))
          .onClick(() => {
            const { captions } = describeShortcut(plugin, cmd);
            if (!row.settingEl.hasClass("ns-confirm")) {
              row.settingEl.addClass("ns-confirm");
              row.setDesc(
                t(
                  "再点一次删除此方案，素材会保留",
                  "Click again to remove this profile only",
                ) +
                  (captions.length
                    ? t(
                        "。删除后可在「按键与编辑」清理失效快捷键 ",
                        ". After deletion, review unused hotkeys in Controls: ",
                      ) + captions.join(", ")
                    : ""),
              );
              return;
            }
            void update(tab, {
              ...s,
              profiles: s.profiles.filter((v) => v.id !== p.id),
            });
          }),
      );
    if (!core && p.enabled !== false) shortcutButton(plugin, row, cmd);
  }
  section(
    el,
    t("从预设创建", "Start from a preset"),
    t("选择用途，再设触发符或快捷键", "Choose a use, then a trigger or hotkey"),
  );
  const tiles = el.createDiv({ cls: "ns-presets" });
  const options = [
    [
      1,
      "file-text",
      t("只看本篇或本白板的素材", "Note or canvas snippets only"),
    ],
    [6, "sigma", t("给分组里的符号绑定字母", "Assign letters to symbols")],
    [2, "pin", t("让每个键始终对应同一条", "Keep favorite items in place")],
    [3, "history", t("刚插入过的排在前面", "Last inserted first")],
    [4, "chart-no-axes-column", t("优先显示常用素材", "Most inserted first")],
    [
      5,
      "folder-tree",
      t(
        "选择多篇来源中的分组及子分组",
        "Search groups and children across notes",
      ),
    ],
  ];
  for (const [i, ico, desc] of options) {
    const b = button(tiles, "", () => create(i), ico);
    b.dataset.preset = String(i);
    const info = b.createSpan();
    info.createEl("strong", { text: presets[i][0] });
    info.createDiv({ cls: "ns-help", text: desc });
    icon(b, "plus");
  }
}
function usageSettings(tab, more) {
  const plugin = tab.plugin,
    s = plugin.settings;
  new Setting(more)
    .setName(t("通用选择按键", "Selection keys"))
    .setDesc(
      t(
        "选择模式下可用字母导航或直接插入。每套方案也可单独设置。",
        "Navigate or insert with letters in selection mode. You can override keys per profile.",
      ),
    )
    .addButton((b) =>
      b
        .setButtonText(t("自定义", "Customize"))
        .onClick(() => new ProfileModal(tab, keysFor(s), true).open()),
    );
  new Setting(more)
    .setName(t("记录使用情况", "Remember insertions"))
    .setDesc(
      t(
        "仅成功插入时记录次数和时间，供排序使用。关闭后停止新增记录。",
        "Counts and times successful insertions for ranking. Turn off to stop recording.",
      ),
    )
    .addToggle((b) =>
      b.setValue(s.track !== false).onChange((v) => tab.save("track", v)),
    );
  new Setting(more)
    .setName(t("清空使用记录", "Clear usage history"))
    .setDesc(
      t("保留本篇素材和固定键位。", "Preserves local snippets and bindings."),
    )
    .addButton((b) => {
      let armed = false;
      b.setButtonText(t("清空", "Clear")).onClick(() => {
        if (!armed) {
          armed = true;
          b.setButtonText(t("确认清空", "Confirm"));
          return;
        }
        void update(tab, {
          ...plugin.settings,
          library: { ...plugin.library, usage: {} },
        });
      });
    });
}
module.exports = { profileSettings, usageSettings };
