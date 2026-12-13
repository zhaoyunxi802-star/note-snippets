const {
  PluginSettingTab,
  Setting,
  FuzzySuggestModal,
  Notice,
  normalizePath,
} = require("obsidian");
const { Platform } = require("obsidian");
const { label, listCommands, openHotkeys } = require("./hotkeys");
const { shell, home, section, button, keys, icon } = require("./settings-view");
const { language, t } = require("./language");
const exampleZh = require("../examples/常用片段示例.md");
const exampleEn = require("../examples/Sample snippets.md");

const { profileSettings } = require("./profile-ui");
const { defaults, validTriggers } = require("./config");
const { example } = require("./triggers");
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
    if (this.page === "typing") this.keyHints();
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
      if (key === "trigger" || key === "browseTrigger")
        input.setPlaceholder(t("留空仅用命令", "Command only"));
      input.setValue(this.plugin.settings[key]);
      input.inputEl.addEventListener("change", async () => {
        const value = input.getValue().trim();
        const error = validate(value);
        if (error) {
          new Notice(error);
          input.setValue(this.plugin.settings[key]);
          return;
        }
        const normalized =
          key === "sourceTag" && value ? "#" + value.replace(/^#/, "") : value;
        input.setValue(normalized);
        await this.save(key, normalized);
      });
    });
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
      for (const f of p.sources.keys()) list.createEl("div", { text: f.path });
    }
  }
  drawSources(el) {
    const p = this.plugin;
    section(
      el,
      t("通用素材", "Shared snippets"),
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
  drawHotkeys(el) {
    const p = this.plugin,
      rows = listCommands(p);
    const count = rows.filter((r) => r.bindings?.length).length;
    const head = section(
      el,
      t("快捷键", "Hotkeys"),
      rows.every((r) => r.bindings !== null)
        ? t("已设置 ", "Assigned ") + count + " / " + rows.length
        : "",
    );
    head.addClass("ns-hotkey-title");
    el.createDiv({
      cls: "ns-help",
      text: t(
        "点击命令，在 Obsidian 快捷键设置中添加或修改。",
        "Select a command to edit its hotkeys in Obsidian.",
      ),
    });
    const list = el.createDiv({ cls: "ns-hotkeys" });
    for (const row of rows) {
      const name = t(row.zh, row.en);
      const b = button(
        list,
        "",
        () => {
          try {
            if (openHotkeys(p, row.command)) return;
          } catch {}
          new Notice(
            t(
              "请在「设置 → 快捷键」搜索 ",
              "In Settings → Hotkeys, search for ",
            ) +
              p.manifest.name +
              ": " +
              name,
          );
        },
        "",
        "ns-hotkey-row",
      );
      b.dataset.command = row.command;
      const info = b.createSpan({ cls: "ns-command" });
      info.createSpan({ text: name });
      if (row.advanced || row.disabled)
        info.createEl("small", {
          text: row.advanced
            ? t("需启用高级功能", "Requires Advanced")
            : t("方案已停用", "Profile disabled"),
        });
      b.disabled = !!row.disabled;
      const value = b.createSpan({ cls: "ns-bindings" });
      if (row.bindings?.length)
        keys(
          value,
          row.bindings.map((k) =>
            label(k, Platform?.isMacOS || Platform?.isIosApp),
          ),
        );
      else
        value.createSpan({
          text:
            row.bindings === null
              ? t("无法读取", "Unavailable")
              : t("未设置", "Unassigned"),
        });
      if (!row.disabled) icon(b, "chevron-right");
    }
  }

  drawTyping(el) {
    const p = this.plugin;
    section(el, t("打开候选", "Open suggestions"));
    this.hints = el.createDiv({ cls: "ns-hints" });
    this.keyHints();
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
          "例如 ;;、；； 或 ;； 都能打开同一菜单。适用于搜索、分组、本篇收录和自定义方案，仅匹配触发符。",
          "For example, ;;, ；； and ;； open the same menu. Applies to search, groups, local capture and profiles. Only the trigger is matched.",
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
            new Notice(e.message);
          }
        }),
      );
    dual.settingEl.dataset.option = "dualTriggers";
    this.textField(
      "trigger",
      t("搜索素材", "Search trigger"),
      t(
        "接着输入原文或别名。留空可单独关闭此字符入口。",
        "Follow with text or an alias. Leave blank to use only a command or hotkey.",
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
    this.drawHotkeys(el);
    section(el, t("确认与编辑", "Insert and edit"));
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
          "首次点击选中删除，再点一次或按 Enter 确认。Esc 取消。",
          "Right selects Delete. Enter confirms once; Left or Escape returns. When enabled, a first click selects Delete and a second click or Enter confirms.",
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
    for (const [label, action] of [
      ["→  Enter", t("删除选中的素材", "Delete selected snippet")],
      [
        "Tab",
        t(
          "填写下一处，内层填完回到外层",
          "Next field, including nested snippets",
        ),
      ],
      ["Shift + Tab", t("回到上一处", "Previous field")],
      ["Esc", t("取消当前搜索", "Cancel search")],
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
        "六项独立练习。选择「应用」才会修改按键与方案，可随时跳过。",
        "Six lessons. Only Apply changes your preferences.",
      ),
    });
    button(
      hero,
      t("高级练习", "Practice"),
      () => p.openPractice("advanced"),
      "play",
      "mod-cta",
    );
    new Setting(el)
      .setName(t("启用高级功能", "Enable advanced features"))
      .setDesc(
        t(
          "启用本篇和白板收录、智能排序、选择模式与触发方案。关闭后保留素材、方案与历史。",
          "Enable local capture, smart order, selection mode and profiles. Turning this off keeps your data.",
        ),
      )
      .addToggle((b) =>
        b.setValue(p.settings.advanced).onChange(async (v) => {
          const first = v && !p.settings.progress.advancedOffered;
          if (first) p.settings.progress.advancedOffered = true;
          await this.save("advanced", v);
          p.bindCommands();
          this.display();
          if (first) p.openPractice("advanced");
        }),
      );
    if (!p.settings.advanced) {
      for (const [id, title, desc] of require("./lessons").topics(t)) {
        const b = button(
          el,
          "",
          () => p.openPractice("advanced", id),
          "play",
          "ns-topic-link",
        );
        const info = b.createSpan();
        info.createEl("strong", { text: title });
        info.createDiv({ cls: "ns-help", text: desc });
      }
      return;
    }
    const sections = [
      [t("触发方案", "Profiles"), "profiles"],
      [t("本篇与白板", "Local capture"), "local"],
      [t("按键与排序记录", "Keys and usage"), "keys"],
    ];
    const nav = el.createDiv({ cls: "ns-advanced-nav" });
    const current = this.sub || "profiles";
    for (const [caption, id] of sections) {
      const b = button(nav, caption, () => {
        this.sub = id;
        this.display();
      });
      b.dataset.sub = id;
      if (current === id) b.setAttribute("aria-current", "page");
    }
    if (current === "profiles") return profileSettings(this, el);
    if (current === "keys")
      return require("./profile-ui").usageSettings(this, el);
    section(el, t("仅本篇或本白板使用", "Note and canvas snippets"));
    el.createEl("p", {
      cls: "ns-help",
      text: t(
        "右键「收录到本篇」可保存到当前笔记。白板内用「收录到本白板」，所有文本卡片和笔记卡片共享。笔记卡片还能调用原笔记素材。重启后保留，备份请包含插件的 data.json。",
        "Right-click to save to this note or canvas. Text and Markdown cards share one canvas collection. Markdown cards also see their note’s snippets. Back up the plugin’s data.json to keep them.",
      ),
    });
    this.textField(
      "localTrigger",
      t("本篇收录触发字符", "Local capture trigger (optional)"),
      t(
        "例如设为 --+，输入 --+内容" +
          p.settings.aliasSeparator +
          "别名 即可收录到当前笔记或白板。留空关闭。",
        "For example, set --+ and type --+text" +
          p.settings.aliasSeparator +
          "alias to save locally. Blank disables it.",
      ),
      (v) => this.triggerError("localTrigger", v),
    );
  }
  triggerError(key, value) {
    try {
      validTriggers(
        { ...this.plugin.settings, [key]: value },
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
