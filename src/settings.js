const {
  PluginSettingTab,
  Setting,
  FuzzySuggestModal,
  Notice,
  normalizePath,
} = require("obsidian");
const { language, t } = require("./language");
const exampleZh = require("../examples/常用片段示例.md");
const exampleEn = require("../examples/Sample snippets.md");

const defaults = {
  source: "",
  sourceTag: "#tp",
  trigger: "//",
  browseTrigger: "///",
  aliasSeparator: "|",
  confirmKey: "both",
  characterTriggers: true,
  deleteTagged: false,
  confirmDelete: true,
  compactEditor: false,
};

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
  }
  async save(key, value) {
    const p = this.plugin;
    if (p.settings[key] === value) return;
    p.settings[key] = value;
    await p.saveData(p.settings);
    if (key === "source" || key === "sourceTag") await p.reloadIndex();
    else for (const menu of p.menus) menu.close();
    this.drawGuide();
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
          "已选用示例。打开另一篇笔记，输入 ",
          "Sample selected. In another note, type ",
        ) +
          this.plugin.settings.trigger +
          "matrix",
      );
    } catch (e) {
      new Notice(t("创建示例失败：", "Could not create sample: ") + e.message);
    } finally {
      this.creating = false;
    }
  }
  textField(key, name, description, validate) {
    const setting = new Setting(this.containerEl)
      .setName(name)
      .setDesc(description);
    setting.addText((input) => {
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
  display() {
    const el = this.containerEl;
    el.empty();
    const p = this.plugin;
    const heading = (zh, en) => new Setting(el).setName(t(zh, en)).setHeading();
    heading("开始使用", "Get started");
    new Setting(el)
      .setName(t("入门练习", "Guided practice"))
      .setDesc(
        t(
          "在临时素材笔记里练习插入公式、给素材取名、建立分组和修改确认键。",
          "Insert a formula, give it an alias, organize a group and try a different confirmation key in a temporary practice note.",
        ),
      )
      .addButton((b) =>
        b
          .setCta()
          .setButtonText(t("开始练习", "Start practice"))
          .onClick(() => p.openPractice()),
      );
    new Setting(el)
      .setName(t("用示例建立素材笔记", "Start with a sample note"))
      .setDesc(
        t(
          "新建一篇含公式和复习框的笔记，并把它设为新素材的保存位置。在另一篇笔记输入 ",
          "Create a note with formulas and a review callout and use it as the destination for new saves. In another note, type ",
        ) +
          p.settings.trigger +
          "matrix" +
          t(
            "，确认后可直接填写矩阵。",
            " and accept to start filling in a matrix.",
          ),
      )
      .addButton((b) =>
        b
          .setButtonText(t("创建并选用示例", "Create and select sample"))
          .onClick(() => this.createSample()),
      );

    heading("素材来源", "Snippet sources");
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
          "所有新收录的素材都写入这里。可输入子文件夹路径，或从列表中选择。",
          "New snippets are saved here. Enter a vault-relative path or choose a note.",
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
    this.textField(
      "sourceTag",
      t("来源标签", "Source tag"),
      t(
        "也搜索含此标签的其他笔记。精确匹配正文标签和 tags 属性；留空时只搜默认素材笔记。",
        "Also search notes with this exact inline or frontmatter tag. Leave blank to use only the default note.",
      ),
      (v) =>
        v && (!/^#?[\p{L}\p{N}\p{M}_/-]+$/u.test(v) || /^#?\d+$/.test(v))
          ? t("请输入一个有效的标签", "Enter one valid tag.")
          : "",
    );

    heading("输入与确认", "Typing and selection");
    new Setting(el)
      .setName(t("输入字符时触发", "Open suggestions when typing triggers"))
      .setDesc(t(
        "关闭后只通过命令启动。在「设置 → 快捷键」搜索 Note Snippets，分别为「搜索素材」和「浏览素材分组」绑定按键。",
        "Turn off for command-only activation. In Settings → Hotkeys, search Note Snippets to assign keys to Search snippets and Browse snippet headings.",
      ))
      .addToggle((toggle) => toggle.setValue(p.settings.characterTriggers)
        .onChange((value) => this.save("characterTriggers", value)));
    new Setting(el).setName(t("允许修改带标签的来源笔记", "Allow changes to tagged sources"))
      .setDesc(t("默认只修改默认素材笔记。开启后，带来源标签的笔记也可添加别名、修改、移动和删除素材。", "Allow alias changes, edits, moves and deletions in tagged sources as well as the default note."))
      .addToggle(b => b.setValue(p.settings.deleteTagged).onChange(v => this.save("deleteTagged", v)));
    new Setting(el).setName(t("删除素材前确认", "Confirm snippet deletion"))
      .setDesc(t("→ 选中删除，Enter 一次确认；← 或 Esc 返回。开启此选项时，鼠标首次点击也只选中删除，再点击或按 Enter 确认。", "Right selects Delete. Enter confirms once; Left or Escape returns. When enabled, a first click selects Delete and a second click or Enter confirms."))
      .addToggle(b => b.setValue(p.settings.confirmDelete).onChange(v => this.save("confirmDelete", v)));
    new Setting(el).setName(t("修改已收录的素材","Edit saved snippets")).setDesc(
      t("输入完整路径和分隔符来添加别名，例如 ","Append an alias using the full path and separator, e.g. ") +
      p.settings.trigger + "字母" + p.settings.aliasSeparator + "；" +
      t("。候选行尾点「编辑」即可移动或修改，多个别名用顿号分隔。"," . Use Edit at the end of a result. Separate multiple aliases with 、."));
    new Setting(el).setName(t("精简编辑窗口","Compact editor"))
      .setDesc(t("在同一文本框编辑分组路径、素材原文和别名。","Edit the path, content and aliases in one text field."))
      .addToggle(b=>b.setValue(p.settings.compactEditor).onChange(v=>this.save("compactEditor",v)));
    const triggerError = (other) => (v) =>
      !v || /\s/.test(v) || v === p.settings[other]
        ? t(
            "两个触发符须不同，且不能包含空白",
            "Use two different, non-empty triggers without spaces.",
          )
        : "";
    this.textField(
      "trigger",
      t("素材搜索触发字符", "Search trigger"),
      t(
        "在编辑器输入后，继续键入原文或别名筛选候选。",
        "Type this in the editor, then filter by content or alias.",
      ),
      triggerError("browseTrigger"),
    );
    this.textField(
      "browseTrigger",
      t("层级搜索触发字符", "Heading browser trigger"),
      t(
        "先列顶层标题，确认后进入子分组与其中的素材。",
        "Browse top-level headings, then select one to see its children.",
      ),
      triggerError("trigger"),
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
          "选「仅回车」可直接输入搜索空格。Shift+空格也可随时输入空格。",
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
    this.guide = el.createEl("details");
    this.drawGuide();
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
    example(
      "边写边收录：下面的写法会建立两级分组，并给公式取别名。",
      "Save while writing. This creates two nested groups and names the formula.",
      s.trigger +
        t("集合/关系", "Sets/Relations") +
        "/\\in" +
        s.aliasSeparator +
        t("属于", "member"),
    );
  }
}
module.exports = { SnippetSettings, defaults };
