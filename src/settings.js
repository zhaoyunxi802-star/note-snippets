const { editConflict } = require("./resolve");
const {
  PluginSettingTab,
  Setting,
  FuzzySuggestModal,
  Notice,
  normalizePath,
} = require("obsidian");
const { shortcutButton, showUnused } = require("./hotkeys");
const { enabled, toggleModule, changeBase, guideFor } = require("./features");
const triggerCommands = {
  trigger: "search-snippets",
  browseTrigger: "browse-snippet-headings",
  hereTrigger: "profile-nsHere",
  locationTrigger: "profile-nsLocation",
  vaultTrigger: "profile-nsVault",
};
const { shell, home, section, button, keys, icon } = require("./settings-view");
const { language, t } = require("./language");
const exampleZh = require("../examples/常用片段示例.md");
const exampleEn = require("../examples/Sample snippets.md");

const { profileSettings } = require("./profile-ui");
const { defaults, validTriggers } = require("./config");
const { example, fold } = require("./triggers");
const manager = require("./manager");
class SourcePicker extends FuzzySuggestModal {
  constructor(app, choose) {
    super(app);
    this.choose = choose;
    this.setPlaceholder(
      t("搜索笔记名或库内路径", "Search by note name or vault path"),
    );
  }
  getItems() {
    return this.app.vault.getMarkdownFiles();
  }
  getItemText(file) {
    return file.path;
  }
  onChooseItem(file) {
    void this.choose(file.path);
  }
}

class SnippetSettings extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
    this.page = "home";
  }
  async save(key, value) {
    const p = this.plugin;
    if (p.settings[key] === value) return;
    p.settings[key] = value;
    await p.persist();
    if (key === "source" || key === "sourceTag") await p.reloadIndex();
    else for (const menu of p.menus) menu.close();
    if (this.page === "source" && this.summary?.isConnected) {
      this.drawGuide();
      this.sourceInfo();
    }
    if (this.page === "advanced" && this.summary?.isConnected)
      this.sourceInfo();
    if (this.page === "typing") this.keyHints();
  }
  async setFeature(key, value) {
    const p = this.plugin;
    const next = ["showBind", "allowPreview", "manualZoom"].includes(key)
      ? { ...p.settings, [key]: value }
      : toggleModule(p.settings, key, value);
    const lesson = guideFor(next, key, value);
    try {
      await p.replaceConfig(next);
    } catch (error) {
      new Notice(error.message);
      this.display();
      return;
    }
    if (!this.containerEl.isConnected) return;
    this.display();
    if (lesson) p.openPractice("advanced", lesson, true);
  }
  async createSample() {
    if (this.creating) return;
    this.creating = true;
    try {
      const vault = this.app.vault;
      const base = t("常用素材示例", "Sample snippets");
      let path = base + ".md";
      for (let n = 2; vault.getAbstractFileByPath(path); n++)
        path = base + " " + n + ".md";
      const file = await vault.create(
        path,
        language() === "zh" ? exampleZh : exampleEn,
      );
      await this.save("source", file.path);
      this.display();
      new Notice(
        t(
          "已选用示例。打开另一篇笔记，",
          "Sample selected. In another note, ",
        ) +
          (this.plugin.settings.characterTriggers &&
          this.plugin.settings.trigger
            ? t("输入 ", "type ") + this.plugin.settings.trigger
            : t("运行「搜索素材」后输入 ", "run Search snippets and type ")) +
          "matrix",
      );
    } catch (e) {
      new Notice(t("创建示例失败：", "Could not create sample: ") + e.message);
    } finally {
      this.creating = false;
    }
  }
  textField(key, name, description, validate) {
    const setting = new Setting(this.pane).setName(name).setDesc(description);
    setting.settingEl.dataset.option = key;
    setting.addText((input) => {
      if (key === "trigger" || key.endsWith("Trigger"))
        input.setPlaceholder(t("留空仅用命令", "Command only"));
      input.setValue(this.plugin.settings[key]);
      input.inputEl.addEventListener("change", async () => {
        const value = input.getValue().trim();
        const error = validate(value);
        if (
          key === "aliasSeparator" &&
          !error &&
          editConflict(this, { ...this.plugin.settings, aliasSeparator: value })
        ) {
          input.setValue(this.plugin.settings[key]);
          return;
        }
        if (error) {
          input.setValue(this.plugin.settings[key]);
          if (
            (key === "trigger" || key.endsWith("Trigger")) &&
            editConflict(
              this,
              key === "trigger"
                ? changeBase(this.plugin.settings, value)
                : { ...this.plugin.settings, [key]: value },
            )
          )
            return;
          new Notice(error);
          return;
        }
        const normalized =
          key === "sourceTag" && value ? "#" + value.replace(/^#/, "") : value;
        input.setValue(normalized);
        if (key === "trigger" && normalized !== this.plugin.settings.trigger) {
          const next = changeBase(this.plugin.settings, normalized);
          try {
            await this.plugin.replaceConfig(next);
            const linked = this.containerEl.querySelector(
              '[data-option="browseTrigger"] input',
            );
            if (linked) linked.value = next.browseTrigger;
            this.keyHints();
          } catch (e) {
            new Notice(e.message);
            input.setValue(this.plugin.settings.trigger);
          }
          return;
        }
        await this.save(key, normalized);
      });
    });
    if (triggerCommands[key])
      shortcutButton(this.plugin, setting, triggerCommands[key]);
  }

  show(id) {
    this.page = id;
    this.display();
    this.containerEl.scrollTop = 0;
    this.containerEl
      .querySelector('[aria-current="page"]')
      ?.focus({ preventScroll: true });
  }
  display() {
    const host = this.containerEl;
    host.empty();
    const el = (this.pane = shell(this, host));
    this.guide = null;
    if (this.page === "home") {
      manager.welcome(this, el);
      home(this, el, t(exampleZh, exampleEn));
      manager.configPanel(this, el);
    }
    this.summary = null;
    if (this.page === "source") manager.draw(this, el);
    if (this.page === "advanced") this.drawAdvanced(el);
    if (this.page === "typing") this.drawTyping(el);
  }
  sourceInfo() {
    const p = this.plugin;
    this.summary.empty();
    if (this.page === "source") {
      this.summary.createSpan({
        text: p.settings.source
          ? p.index.entries.filter((e) => e.source.path === p.settings.source)
              .length + t(" 条素材", " snippets")
          : t("尚未选择默认笔记", "No default note"),
      });
      return;
    }
    const n = p.sources.size;
    this.summary.createSpan({
      text:
        t("已连接 ", "Connected ") +
        n +
        t(" 篇笔记，共 ", " notes with ") +
        p.index.entries.length +
        t(" 条通用素材", " snippets"),
    });
    if (n) {
      const list = this.summary.createEl("details", { cls: "ns-sources-list" });
      list.createEl("summary", { text: t("查看笔记", "View sources") });
      list.addEventListener(
        "toggle",
        () => {
          if (!list.open) return;
          const holder = list.createDiv();
          manager.previewList(
            holder,
            Array.from(p.sources.keys(), (f) => f.path),
          );
        },
        { once: true },
      );
    }
  }
  drawSources(el) {
    const p = this.plugin;
    section(
      el,
      t("默认素材笔记", "Default note"),
      t("在所有笔记中都能调用", "Available across this vault"),
    );
    this.summary = el.createDiv({ cls: "ns-source-summary" });
    this.sourceInfo();
    let pathBox;
    const choose = async (value) => {
      let path = normalizePath(value.trim().replace(/\\/g, "/"));
      if (!/\.md$/i.test(path)) path += ".md";
      const file = this.app.vault.getFileByPath(path);
      if (file?.extension !== "md") {
        pathBox.setValue(p.settings.source);
        new Notice(
          t(
            "请选择库内已有的 Markdown 笔记",
            "Choose an existing Markdown note in this vault.",
          ),
        );
        return;
      }
      pathBox.setValue(file.path);
      await this.save("source", file.path);
    };
    new Setting(el)
      .setName(t("默认素材笔记", "Default note"))
      .setDesc(
        t(
          "通用素材默认存到这里，支持子文件夹路径。",
          "Enter a vault path or choose a note for shared snippets.",
        ),
      )
      .addText((input) => {
        pathBox = input;
        input
          .setValue(p.settings.source)
          .setPlaceholder(t("文件夹/常用素材.md", "Folder/Snippets.md"));
        input.inputEl.addEventListener(
          "change",
          () => void choose(input.getValue()),
        );
      })
      .addButton((b) =>
        b
          .setButtonText(t("选择笔记", "Choose note"))
          .onClick(() => new SourcePicker(this.app, choose).open()),
      );
  }
  tagSettings(el) {
    const p = this.plugin;
    this.textField(
      "sourceTag",
      t("来源标签", "Source tag"),
      t(
        "与白名单合并使用。留空后不按标签搜索。",
        "Include this exact inline or property tag in mixed mode. Leave blank to ignore tags.",
      ),
      (v) =>
        v && (!/^#?[\p{L}\p{N}\p{M}_/-]+$/u.test(v) || /^#?\d+$/.test(v))
          ? t("请输入一个有效的标签", "Enter one valid tag.")
          : "",
    );

    new Setting(el)
      .setName(t("允许编辑标签来源", "Allow changes to tagged sources"))
      .setDesc(
        t(
          "关闭时仅可从这些笔记取用素材。开启后可修改和删除。",
          "Allow alias changes, edits, moves and deletions in tagged sources as well as the default note.",
        ),
      )
      .addToggle((b) =>
        b
          .setValue(p.settings.deleteTagged)
          .onChange((v) => this.save("deleteTagged", v)),
      );
  }
  examples(el) {
    section(el, t("格式与示例", "Examples"));
    this.guide = el.createEl("details", { cls: "ns-details" });
    this.drawGuide();
    const example = el.createEl("details", { cls: "ns-details" });
    example.createEl("summary", {
      text: t("新建示例素材笔记", "Create a sample note"),
    });
    new Setting(example)
      .setName(t("新建并设为默认笔记", "Create and use as default"))
      .setDesc(
        t(
          "含矩阵和复习框。会切换默认来源，原笔记保留。",
          "Includes a matrix and review callout. Replaces your default source without changing the old note.",
        ),
      )
      .addButton((b) =>
        b
          .setButtonText(t("创建并选用", "Create and select"))
          .onClick(() => this.createSample()),
      );
  }
  keyHints() {
    const s = this.plugin.settings,
      wrap = this.hints;
    wrap.empty();
    const hint = (title, parts) => {
      const line = wrap.createDiv();
      line.createSpan({ text: title });
      keys(line, parts);
    };
    const forms = (trigger) =>
      s.dualTriggers && example(trigger) !== trigger
        ? [trigger, t("或", "or"), example(trigger)]
        : [trigger];
    const action = (trigger) =>
      s.characterTriggers && trigger
        ? forms(trigger)
        : [t("命令或快捷键", "Command or hotkey")];
    const accept = s.confirmKey === "space" ? "Space" : "Enter";
    hint(t("搜索", "Search"), [
      ...action(s.trigger),
      t("别名", "alias"),
      accept,
    ]);
    hint(t("浏览", "Browse"), [...action(s.browseTrigger), "↓", accept]);
  }
  drawTyping(el) {
    const p = this.plugin;
    section(el, t("打开候选", "Open suggestions"));
    this.hints = el.createDiv({ cls: "ns-hints" });
    this.keyHints();
    require("./hotkeys").showHotkeyConflicts(p, el);
    showUnused(this, el);
    new Setting(el)
      .setName(t("输入字符时触发", "Open suggestions when typing triggers"))
      .setDesc(
        t(
          "关闭后只使用命令或快捷键。",
          "Turn off for command-only activation. In Settings → Hotkeys, search Note Snippets to assign keys to Search snippets and Browse snippet headings.",
        ),
      )
      .addToggle((toggle) =>
        toggle
          .setValue(p.settings.characterTriggers)
          .onChange((value) => this.save("characterTriggers", value)),
      );
    const dual = new Setting(el)
      .setName(t("中英文标点均可触发", "Match Chinese and English triggers"))
      .setDesc(
        t(
          "例如 ;;、；； 或 ;； 都能打开同一菜单。只匹配触发字符，保留素材原文。",
          "For example, ;;, ；； and ;； open the same menu. Only the trigger is matched.",
        ),
      )
      .addToggle((b) =>
        b.setValue(!!p.settings.dualTriggers).onChange(async (enabled) => {
          try {
            if (enabled)
              validTriggers(
                { ...p.settings, dualTriggers: true },
                p.otherSettings(),
              );
            await this.save("dualTriggers", enabled);
          } catch (e) {
            p.settings.dualTriggers = !enabled;
            b.setValue(!enabled);
            if (
              enabled &&
              editConflict(this, { ...p.settings, dualTriggers: true })
            )
              return;
            new Notice(e.message);
          }
        }),
      );
    dual.settingEl.dataset.option = "dualTriggers";
    this.textField(
      "trigger",
      t("搜索素材", "Search trigger"),
      t(
        "输入原文或别名。改动时默认入口会跟随，已自定义的入口保持原样。留空仅关闭此项。",
        "Search by text or alias. Stock triggers follow changes. Custom triggers stay fixed. Blank disables this trigger only.",
      ),
      (v) => this.triggerError("trigger", v),
    );
    this.textField(
      "browseTrigger",
      t("浏览分组", "Heading browser trigger"),
      t(
        "先列顶层标题。留空后可用命令或快捷键浏览。",
        "Browse headings. Leave blank to use only a command or hotkey.",
      ),
      (v) => this.triggerError("browseTrigger", v),
    );
    this.textField(
      "aliasSeparator",
      t("收录别名分隔符", "Alias separator"),
      t(
        "收录时放在内容与别名之间，也用于路径中的分组别名。",
        "When saving, place this between content and alias. It also works on heading segments.",
      ),
      (v) =>
        !v || /[\s/\\]/.test(v)
          ? t(
              "分隔符不能为空或含空白、斜杠、反斜杠",
              "Use a non-empty separator without spaces or slashes.",
            )
          : "",
    );

    new Setting(el)
      .setName(t("候选确认键", "Accept suggestion"))
      .setDesc(
        t(
          "搜索词常带空格时选「仅回车」。也可用 Shift + 空格输入空格。",
          "Choose Enter only to type spaces normally. Shift+Space also inserts a space.",
        ),
      )
      .addDropdown((d) =>
        d
          .addOption("both", t("回车或空格", "Enter or Space"))
          .addOption("enter", t("仅回车", "Enter only"))
          .addOption("space", t("仅空格", "Space only"))
          .setValue(p.settings.confirmKey)
          .onChange((v) => this.save("confirmKey", v)),
      );
    section(el, t("候选与预览", "Results and preview"));
    const browse = new Setting(el);
    browse.settingEl.addClass("ns-browse-setting");
    browse.setName(t("候选浏览方式", "Browse results")).addDropdown((d) =>
      d
        .addOption("scroll", t("连续滚动", "Scroll"))
        .addOption("page", t("分页", "Pages"))
        .setValue(p.settings.paging ? "page" : "scroll")
        .onChange(async (v) => {
          await this.save("paging", v === "page");
          this.display();
          this.pane
            .querySelector(".ns-browse-setting select")
            ?.focus({ preventScroll: true });
        }),
    );
    new Setting(el)
      .setName(t("候选窗口显示行数", "Visible suggestion rows"))
      .setDesc(
        t(
          "默认 6 行。分页时「自动」按每页 6 条。长内容可在页内滚动。",
          "Defaults to 6 rows. Auto uses 6 per page. Scroll within a page for tall previews.",
        ),
      )
      .addDropdown((d) => {
        d.addOption("0", t("自动", "Auto"));
        for (let n = 1; n <= 20; n++) d.addOption(String(n), String(n));
        d.setValue(String(p.settings.visibleRows ?? 6)).onChange((v) =>
          this.save("visibleRows", Number(v)),
        );
      });
    if (p.settings.paging) {
      for (const [k, other, title, fallback] of [
        [
          "pagePrev",
          "pageNext",
          t("上一页字符", "Previous page character"),
          "PageUp",
        ],
        [
          "pageNext",
          "pagePrev",
          t("下一页字符", "Next page character"),
          "PageDown",
        ],
      ]) {
        const pageRow = new Setting(el);
        pageRow
          .setName(title)
          .setDesc(
            t(
              "与触发符或选择按键冲突时，改用 ",
              "If a trigger or selection key takes priority, use ",
            ) + fallback,
          )
          .addText((b) => {
            b.setValue(p.settings[k] || "").setPlaceholder(fallback);
            pageRow.settingEl.addClass("ns-page-row");
            const hint = pageRow.settingEl.createDiv({ cls: "ns-page-owner" });
            const explain = () => {
              hint.empty();
              const owners = require("./conflicts").pageOwners(
                p.settings,
                b.inputEl.value,
                t,
              );
              hint.hidden = !owners.length;
              if (!owners.length) return;
              hint.createSpan({
                text:
                  t(
                    "以下操作优先，翻页可按 ",
                    "These actions take priority. Use ",
                  ) +
                  fallback +
                  " · " +
                  owners.join(" / "),
              });
              button(hint, t("改翻页键", "Change page key"), () => {
                b.inputEl.focus();
                b.inputEl.select();
              });
            };
            explain();
            b.inputEl.addEventListener("input", explain);
            b.inputEl.addEventListener("change", async () => {
              const v = b.inputEl.value;
              const norm = (x) => fold(x || "", p.settings.dualTriggers);
              if (
                v &&
                (norm(v) === norm(p.settings[other]) ||
                  norm(v) === norm(p.settings.aliasSeparator))
              ) {
                b.setValue(p.settings[k]);
                explain();
                editConflict(this, { ...p.settings, [k]: v });
                return;
              }
              const owner =
                v && norm(v) === "/" ? t("路径分隔符", "Path separator") : null;
              if (v && (!/^\S$/u.test(v) || owner)) {
                new Notice(
                  owner
                    ? title + "「" + v + "」 ↔ " + owner
                    : t(
                        "请填单个非空白字符。",
                        "Enter one non-space character.",
                      ),
                );
                b.setValue(p.settings[k]);
                explain();
                b.inputEl.focus();
                b.inputEl.select();
                return;
              }
              await this.save(k, v);
            });
          });
      }
    }
    const box = el.createDiv({ cls: "ns-preview-options" });
    for (const [feature, topic, title, description] of [
      [
        "allowPreview",
        "reader",
        t("展开素材", "Expand snippets"),
        t(
          "在操作栏选「展开」。可编辑素材按两次 → 后回车。Tab 切换渲染、源码与公式适宽。",
          "Choose Expand from ⋯. For editable snippets press Right twice, then Enter. Tab cycles rendered, source and fit views.",
        ),
      ],
      [
        "manualZoom",
        "zoom",
        t("手动缩放", "Manual zoom"),
        t(
          "预览中显示缩小、复位和放大。自动适宽不受影响。",
          "Show zoom out, reset and zoom in. Fit works independently.",
        ),
      ],
    ]) {
      if (feature === "manualZoom" && !p.settings.allowPreview) continue;
      const parent =
        feature === "manualZoom"
          ? box.createDiv({ cls: "ns-zoom-child" })
          : box;
      const row = new Setting(parent)
        .setName(title)
        .setDesc(description)
        .addToggle((b) =>
          b
            .setValue(!!p.settings[feature])
            .onChange((v) => this.setFeature(feature, v)),
        );
      row.settingEl.dataset.feature = feature;
      const practice = button(
        parent,
        t("练习", "Try it") + " · " + title,
        () => p.openPractice("advanced", topic),
        "play",
        "ns-link",
      );
      practice.dataset.demo = topic;
    }
    const guide = el.createEl("details", { cls: "ns-details ns-preview-keys" });
    guide.createEl("summary", { text: t("预览快捷键", "Preview hotkeys") });
    guide.createDiv({
      cls: "ns-help",
      text: t(
        "点击右侧按钮前往 Obsidian 快捷键设置。Esc 返回上一层。",
        "Open Hotkeys with the buttons below. Esc goes back one level.",
      ),
    });
    const { rowActions } = require("./keyboard");
    const { actions, allowed } = require("./detail");
    const availableViews = Object.entries(actions).filter(([id]) =>
      allowed(p.settings, id),
    );
    guide.hidden = !p.settings.allowPreview;
    for (const [key, labels] of availableViews)
      shortcutButton(
        p,
        new Setting(guide).setName(t(...labels)),
        "preview-" + key,
      );
    section(el, t("编辑与删除", "Edit and delete"));
    const commands = Object.entries(rowActions).filter(
      ([id]) =>
        id !== "bind" || (enabled(p.settings, "custom") && p.settings.showBind),
    );
    for (const [key, labels] of commands)
      shortcutButton(
        p,
        new Setting(el).setName(t(...labels)),
        "candidate-" + key,
      );
    new Setting(el)
      .setName(t("精简编辑窗口", "Compact editor"))
      .setDesc(
        t(
          "在同一文本框编辑分组路径、素材原文和别名。",
          "Edit the path, content and aliases in one text field.",
        ),
      )
      .addToggle((b) =>
        b
          .setValue(p.settings.compactEditor)
          .onChange((v) => this.save("compactEditor", v)),
      );
    new Setting(el)
      .setName(t("点击删除前确认", "Confirm snippet deletion"))
      .setDesc(
        t(
          "开启后，用 ← → 选中删除，按 Enter 后再按一次确认。鼠标需点两次。切换操作或按 Esc 取消。",
          "When enabled, use ← → to select Delete, then press Enter twice or click Delete twice. Switch actions or press Esc to cancel.",
        ),
      )
      .addToggle((b) =>
        b
          .setValue(p.settings.confirmDelete)
          .onChange((v) => this.save("confirmDelete", v)),
      );

    const more = el.createEl("details", { cls: "ns-details" });
    more.createEl("summary", {
      text: t("候选按键与占位符速查", "Selection keys and fields"),
    });
    const jump = button(
      more,
      t("预览快捷键", "Preview hotkeys"),
      () => {
        guide.open = true;
        guide.querySelector("summary").focus();
        guide.scrollIntoView({ block: "nearest" });
      },
      "keyboard",
      "ns-link",
    );
    const { shortcutText } = require("./hotkeys");
    jump.hidden = guide.hidden;
    jump.title = t("在上方修改预览快捷键", "Edit preview shortcuts above");
    for (const [label, action] of [
      ...availableViews.map(([key, labels]) => [
        shortcutText(p, "preview-" + key),
        t(...labels),
      ]),
      [
        "← →",
        t(
          "→ 打开操作，左右切换。首项按 ← 或按 Esc 返回",
          "Right opens actions. Move with ← →. Esc or Left at the first action returns.",
        ),
      ],
      ["Enter", t("执行当前动作", "Run selected action")],
      ...(p.settings.allowPreview
        ? [["Tab / Shift+Tab", t("预览中切换视图", "Switch preview views")]]
        : []),
      [
        "← / Alt + ↑",
        t(
          "返回上一级，保留原来的查询和选择",
          "Back to the previous search and selection",
        ),
      ],
      ...commands.map(([key, labels]) => [
        shortcutText(p, "candidate-" + key),
        t(...labels),
      ]),
      [
        "Tab",
        t(
          "填写下一处，内层填完回到外层",
          "Next field, including nested snippets",
        ),
      ],
      ["Shift + Tab", t("回到上一处", "Previous field")],
      ["Esc", t("返回上一层或取消搜索", "Back to results or cancel search")],
    ]) {
      if (!label) continue;
      const line = more.createDiv({ cls: "ns-short" });
      keys(line, [label]);
      line.createSpan({ text: action });
    }
  }
  drawAdvanced(el) {
    const p = this.plugin;
    const hero = el.createDiv({ cls: "ns-advanced-intro" });
    const intro = hero.createDiv();
    intro.createEl("strong", {
      text: p.settings.advanced
        ? t("按你的习惯设置", "Make it your own")
        : t("先练习，再决定要不要开", "Try it before enabling"),
    });
    intro.createDiv({
      cls: "ns-help",
      text: t(
        "按需启用下方模块。关闭后保留设置和素材。练习使用独立示例。",
        "Enable modules independently. Turning one off keeps its settings and snippets. Practice uses samples.",
      ),
    });
    button(
      hero,
      t("高级练习", "Practice"),
      () => p.openPractice("advanced"),
      "play",
      "mod-cta",
    );
    const nav = (field, items) => {
      const current = this[field] || items[0][0],
        row = el.createDiv({ cls: "ns-advanced-nav" });
      if (field !== "sub") row.addClass("ns-secondary-nav");
      for (const [id, label] of items) {
        const b = button(row, label, () => {
          this[field] = id;
          this.display();
          this.containerEl
            .querySelector('[data-sub="' + id + '"]')
            ?.focus({ preventScroll: true });
        });
        b.dataset.sub = id;
        if (id === current) b.setAttribute("aria-current", "page");
      }
      return current;
    };
    const current = nav("sub", [
      ["profiles", t("自定义搜索", "Custom search")],
      ["local", t("临时素材", "Local snippets")],
      ["multi", t("多笔记搜索", "Multiple notes")],
    ]);
    const [key, name, desc, lesson] = {
      profiles: [
        "custom",
        t("启用自定义搜索", "Enable custom search"),
        t(
          "调整候选排序、字母选择和固定键位。",
          "Customize ranking, selection keys and bindings.",
        ),
        "rank",
      ],
      local: [
        "local",
        t("启用临时素材", "Enable local snippets"),
        t(
          "用同一个入口搜索和收录，范围限于当前笔记或整张白板。",
          "Search and save within one note or canvas.",
        ),
        "local",
      ],
      multi: [
        "multi",
        t("启用多笔记搜索", "Enable multiple notes"),
        t(
          "按路径或别名锁定来源。关闭时只索引默认笔记。",
          "Choose sources by path or alias. Off indexes only the default note.",
        ),
        "routes",
      ],
    }[current];
    new Setting(el)
      .setName(name)
      .setDesc(desc)
      .addToggle((b) =>
        b
          .setValue(enabled(p.settings, key))
          .onChange((v) => this.setFeature(key, v)),
      );
    if (!enabled(p.settings, key)) {
      button(
        el,
        t("先用示例练习", "Try a sample"),
        () => p.openPractice("advanced", lesson),
        "play",
        "ns-link",
      );
      return;
    }
    if (current === "profiles") {
      const part = nav("customTab", [
        ["plans", t("触发方案", "Profiles")],
        ["keys", t("选择与排序", "Keys and ranking")],
        ["bindings", t("绑键管理", "Key bindings")],
      ]);
      if (part === "bindings") return require("./batch-slots").render(this, el);
      if (part === "keys") {
        new Setting(el)
          .setName(t("显示候选操作提示", "Show keyboard hints"))
          .setDesc(
            t(
              "隐藏操作说明，保留可点击的按钮。",
              "Hide explanatory hints while keeping controls.",
            ),
          )
          .addToggle((b) =>
            b
              .setValue(p.settings.showHints !== false)
              .onChange((v) => this.save("showHints", v)),
          );
        return require("./profile-ui").usageSettings(this, el);
      }
      button(
        el,
        t("练习自定义排序", "Practice ranking"),
        () => p.openPractice("advanced", "rank"),
        "play",
        "ns-link",
      );
      return profileSettings(this, el);
    }
    if (current === "multi") {
      this.textField(
        "locationTrigger",
        t("按路径搜索", "Find by path"),
        t(
          "空查询只看当前层。输入笔记名或别名可查子目录。回车打开目录或搜索笔记，← 返回。Ctrl/⌘ + 回车搜索整个目录。",
          "Browse one level or type to search descendants. Enter opens a folder or searches a note. Left goes back. Ctrl/Cmd + Enter searches a folder.",
        ),
        (v) => this.triggerError("locationTrigger", v),
      );
      const all = new Setting(el)
        .setName(t("查全部来源", "All sources"))
        .setDesc(
          t(
            "也可以在搜索候选上点「查全部」。",
            "Also available from the search menu.",
          ),
        );
      shortcutButton(p, all, "profile-nsVault");
      button(
        el,
        t("练习多笔记搜索", "Practice searching notes"),
        () => p.openPractice("advanced", "routes"),
        "play",
        "ns-link",
      );
      new Setting(el)
        .setName(t("日常搜索只查常用素材", "Keep everyday search focused"))
        .setDesc(
          t(
            "查默认笔记和临时素材。未设默认笔记时查全部启用来源。",
            "Search the default note and local snippets, or all sources without a default. Use All sources to expand this search.",
          ),
        )
        .addToggle((b) =>
          b
            .setValue(p.settings.quickOnly)
            .onChange((v) => this.save("quickOnly", v)),
        );
      this.summary = el.createDiv({ cls: "ns-source-summary" });
      this.sourceInfo();
      if (p.settings.vaultTrigger)
        this.textField(
          "vaultTrigger",
          t("旧版全库触发符", "Legacy all-source trigger"),
          t("留空移除。", "Clear to remove."),
          (v) => this.triggerError("vaultTrigger", v),
        );
      if (
        nav("multiTab", [
          ["rules", t("来源规则", "Sources")],
          ["tags", t("批量标签", "Batch tags")],
        ]) === "tags"
      )
        return manager.drawTags(this, el);
      return manager.drawRules(this, el);
    }
    button(
      el,
      t("练习临时收录", "Practice local capture"),
      () => p.openPractice("advanced", "local"),
      "play",
      "ns-link",
    );
    this.textField(
      "hereTrigger",
      t("搜索与收录", "Search and save"),
      t(
        "输入内容，未找到时按回车收录。用分隔符添加别名。",
        "Type a query. Press Enter to save a missing item. Append an alias with the separator.",
      ),
      (v) => this.triggerError("hereTrigger", v),
    );
    section(el, t("仅本篇或本白板使用", "Note and canvas snippets"));
    el.createEl("p", {
      cls: "ns-help",
      text: t(
        "右键「收录到本篇」可保存到当前笔记。白板内用「收录到本白板」，所有文本卡片和笔记卡片共享。笔记卡片还能调用原笔记素材。重启后保留，备份请包含插件的 data.json。",
        "Right-click to save to this note or canvas. Text and Markdown cards share one canvas collection. Markdown cards also see their note’s snippets. Back up the plugin’s data.json to keep them.",
      ),
    });
    if (p.settings.localTrigger)
      this.textField(
        "localTrigger",
        t("旧版收录入口", "Legacy capture trigger"),
        t(
          "已保留自定义入口，留空可移除。",
          "Your old trigger still works. Clear to remove.",
        ),
        (v) => this.triggerError("localTrigger", v),
      );
    manager.drawLocal(this, el);
  }
  triggerError(key, value) {
    try {
      validTriggers(
        key === "trigger"
          ? changeBase(this.plugin.settings, value)
          : { ...this.plugin.settings, [key]: value },
        this.plugin.otherSettings(),
      );
      return "";
    } catch (e) {
      return e.message;
    }
  }
  drawGuide() {
    if (!this.guide) return;
    const g = this.guide,
      s = this.plugin.settings;
    g.empty();
    g.createEl("summary", {
      text: t("素材笔记写法速查", "Note format reference"),
    });
    const example = (zh, en, value) => {
      g.createEl("p", { text: t(zh, en) });
      g.createEl("pre").createEl("code", { text: value });
    };
    example(
      "单行素材放在这两列里。别名可留空，原文也能搜到。",
      "For one item per row, use these two headers. Leave the alias blank to search by content.",
      t(exampleZh, exampleEn)
        .split(/\r?\n\s*\r?\n/)[0]
        .split(/\r?\n/)
        .slice(0, 3)
        .join("\n"),
    );
    example(
      "给分组取别名，写在标题的下一行。给整块内容取别名，写在块的下一行。普通表格也适用。",
      "Write a group alias directly below its heading. Write a block alias directly below the whole block, including a regular table.",
      t(
        "# 复习\n- 分组别名：；\n\n> [!note] 复习要点\n> 待填写\n- 别名：回顾",
        "# Review\n- Heading aliases: ;\n\n> [!note] Review notes\n> Add a point here\n- Alias: recap",
      ),
    );
    const prefix = s.characterTriggers ? s.trigger : "";
    if (!prefix)
      g.createEl("p", {
        text: t(
          "以下两例先运行「搜索素材」，再输入示例内容。",
          "Run Search snippets before typing either example.",
        ),
      });
    example(
      "给已有分组追加别名",
      "Add an alias to an existing group",
      prefix + t("字母", "Letters") + s.aliasSeparator + "；",
    );
    example(
      "边写边收录时，用下面的写法建立两级分组，并给公式取别名。",
      "Save while writing. This creates two nested groups and names the formula.",
      prefix +
        t("集合/关系", "Sets/Relations") +
        "/\\in" +
        s.aliasSeparator +
        t("属于", "member"),
    );
  }
}
module.exports = { SnippetSettings, defaults };
