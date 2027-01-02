const { Modal, Notice } = require("obsidian");
const { t } = require("./language");
const { enabled } = require("./features");

// Bundle both languages so upgrade notes work offline, even before indexing.
const changes = {
  "1.3.3": {
    date: "2027-01-02",
    summary: [
      "先搜分组，再批量选择包含这些分组的来源笔记。",
      "Find groups across notes, then select matching sources in bulk.",
    ],
    rowHotkeys: true,
    items: [
      [
        "筛选并多选",
        "Filter and select",
        "在自定义搜索中选择「指定分组」，输入分组名或别名，再按笔记名或路径筛选。全选只勾选筛选结果，切换搜索词会保留已选项。",
        "Choose Selected groups in Custom search. Search by group or alias, then filter by note or path. Select all affects only matches. Selections persist across filters.",
      ],
      [
        "预览与路径",
        "Preview and paths",
        "在「按键与编辑 → 候选与预览」打开展开，按需开启手动缩放。可编辑素材按编辑、展开、删除排列。路径中回车或 → 进入，Shift+回车多选。",
        "Enable Preview under Controls → Results and preview, then optionally enable zoom. Editable snippets show Edit, Expand, Delete. Enter or Right opens a location. Shift+Enter marks several.",
      ],
      [
        "批量标签",
        "Bulk tagging",
        "未索引时短暂等待再检查。跳过的笔记按原因列出，不覆盖异常属性或正文。",
        "Retry pending metadata and see skipped notes by reason. Malformed properties and inline tags are left untouched.",
      ],
      [
        "从 1.3.2 升级",
        "Upgrading from 1.3.2",
        "Ctrl/⌘+Shift+E、B 改为自选，已有分配保留。下方按钮可查看冲突并设置。开启删除确认后需分两次按 Enter。",
        "Ctrl/Cmd+Shift+E and B are opt-in. Existing bindings stay intact. Check conflicts and assign below. With deletion confirmation on, press Enter twice separately.",
      ],
    ],
  },
  "1.3.3-rc.2": {
    summary: [
      "自定义搜索可选多篇笔记、多个分组。展开预览已移到「候选与预览」。",
      "Search selected notes or groups together. Preview now lives under Results and preview.",
    ],
    rowHotkeys: true,
    items: [
      [
        "组合搜索范围",
        "Combine search scopes",
        "在自定义方案中选择「指定来源笔记」或「指定分组」，可继续添加已启用的笔记，或跨笔记添加分组。子分组自动包含。多篇结果的标题也标明出处。",
        "Add enabled notes or groups across notes to a custom profile. Groups include their children. Headings now show the source in multi-note results.",
      ],
      [
        "预览与路径",
        "Preview and paths",
        "在「按键与编辑 → 候选与预览」打开展开，按需开启手动缩放。可编辑素材按编辑、展开、删除排列。路径中回车或 → 进入，Shift+回车多选。",
        "Enable Preview under Controls → Results and preview, then optionally enable zoom. Editable snippets show Edit, Expand, Delete. Enter or Right opens a location. Shift+Enter marks several.",
      ],
      [
        "批量标签",
        "Bulk tagging",
        "未索引时短暂等待再检查。跳过的笔记按原因列出，不覆盖异常属性或正文。",
        "Retry pending metadata and see skipped notes by reason. Malformed properties and inline tags are left untouched.",
      ],
      [
        "从 1.3.2 升级",
        "Upgrading from 1.3.2",
        "Ctrl/⌘+Shift+E、B 改为自选，已有分配保留。下方按钮可查看冲突并设置。开启删除确认后需分两次按 Enter。",
        "Ctrl/Cmd+Shift+E and B are opt-in. Existing bindings stay intact. Check conflicts and assign below. With deletion confirmation on, press Enter twice separately.",
      ],
    ],
  },
  "1.3.3-rc.1": {
    summary: [
      "搜索和 Tab 填写照旧。旧编辑、绑键快捷键已改为自选。",
      "Search and Tab filling are unchanged. Edit and Bind shortcuts are now opt-in.",
    ],
    rowHotkeys: true,
    items: [
      [
        "找回原来的快捷键",
        "Restore your shortcuts",
        "编辑和绑键不再固定占用 Ctrl/⌘+Shift+E 或 B。已有分配保留。点下方按钮检查冲突，再按需分配。绑键需先开启对应功能。",
        "Ctrl/Cmd+Shift+E and Ctrl/Cmd+Shift+B are no longer reserved. Existing assignments stay in place. Check for conflicts below before assigning keys. Enable binding to use Bind.",
      ],
      [
        "操作与删除",
        "Actions and deletion",
        "按 → 进入操作，← → 选择，Esc 返回。开启删除确认时，选中删除后分两次按 Enter。切换操作会取消待确认。关闭确认时仍只需一次。",
        "Press → to open actions, ← or → to choose, and Esc to return. With confirmation on, press Enter twice separately to delete. Changing actions cancels confirmation. With it off, one press still deletes.",
      ],
      [
        "预览和公式",
        "Preview and formulas",
        "展开与手动缩放默认关闭，可在高级功能开启。展开后 Tab 切换渲染、源码和公式适宽，Enter 插入原文。移动端可把上一处、下一处命令添加到编辑工具栏。",
        "Preview and manual zoom start off in Advanced. In preview, Tab switches between rendered, source and fit for formulas. Enter inserts the original. On mobile, add the previous and next field commands to your toolbar.",
      ],
      [
        "范围与出处",
        "Scope and originals",
        "默认 // 搜内容，//@ 找笔记或文件夹，选定笔记后按 Enter 搜内容。修改多篇笔记中的相同素材时，先选具体出处，不改变搜索范围。",
        "By default, // searches content and //@ finds notes or folders. Press Enter on a note to search within it. To change a duplicate, choose its original without changing the search scope.",
      ],
    ],
  },
  "1.3.3-beta.10": {
    summary: [
      "候选操作改用 ← → 切换，预览仍用 Tab 切换视图。",
      "Move between actions with ← →. Tab still switches preview views.",
    ],
    items: [
      [
        "候选操作",
        "Row actions",
        "按 → 选中首项，末项按 → 停留。首项按 ← 或随时按 Esc 返回候选。仍可用 Tab 和 Shift+Tab 循环。",
        "Right selects the first action and stops at the last. Left at the first action or Esc returns to results. Tab and Shift+Tab still cycle.",
      ],
    ],
  },
  "1.3.3-beta.9": {
    summary: [
      "用 → 打开操作，Tab 切换，Enter 确认。",
      "Open actions with →, cycle with Tab and confirm with Enter.",
    ],
    items: [
      [
        "候选操作",
        "Row actions",
        "← 或 Esc 逐层返回。可编辑标题按 Enter 进入，按 → 管理。",
        "← or Esc goes back one level. Enter opens a group and → manages it.",
      ],
      [
        "按需展开",
        "Optional preview",
        "在高级功能 → 展开预览中启用。Tab 切换渲染、源码和适宽。手动缩放独立开启，原有快捷键保留。",
        "Enable Preview in Advanced. Tab switches between rendered, source and fit. Manual zoom is optional. Assigned hotkeys are retained.",
      ],
    ],
  },
  "1.3.3-beta.8": {
    summary: [
      "键盘操作只作用于当前层，编辑和绑键快捷键改由 Obsidian 管理。",
      "Keys act on the current layer. Obsidian manages Edit and Bind hotkeys.",
    ],
    items: [
      [
        "候选操作",
        "Result actions",
        "编辑和绑键默认未分配，在「按键与编辑」按需设置。原有触发符和自定义绑定保留。",
        "Edit and Bind start unassigned. Set them in Hotkeys. Existing triggers and custom bindings are retained.",
      ],
      [
        "输入与预览",
        "Typing and preview",
        "组字时按键交给输入法。预览中直选暂停，按 Esc 返回原候选。",
        "The IME owns composition. Preview pauses direct selection until you return with Esc.",
      ],
    ],
  },
  "1.3.3-beta.7": {
    summary: [
      "预览按键改由 Obsidian 管理。首次开启高级功能时，可用示例练习。",
      "Assign preview hotkeys in Obsidian. Try a sample when enabling advanced tools.",
    ],
    items: [
      [
        "首次启用演示",
        "First-use practice",
        "开启自定义搜索、临时素材、多笔记搜索或候选绑键时，首次显示对应练习。跳过后可从高级练习重看。",
        "Try a sample when you enable custom search, local snippets, multiple notes or key binding. Skip now and replay from advanced practice.",
      ],
      [
        "手机连续填写",
        "Fill fields on mobile",
        "在设置 → 界面 → 编辑器工具栏手动添加「下一处占位符或完成」和「上一处占位符」。填完内层分母再点下一处，回到积分变量。最后一处再点一次完成。非原生界面也可点光标旁的按钮。",
        "In Settings → Interface → Editor toolbar, add Next placeholder or finish and Previous placeholder. Advance from a nested denominator to the outer variable. Tap Next on the last field to finish. With native interface off, you can also use the buttons by the caret.",
      ],
      [
        "保留自定义设置",
        "Keep custom settings",
        "修复手动设置的旧版全库触发符在更新后被清空的问题。独立设置窗口会在本窗口创建导出文件。",
        "Manual all-source triggers now survive upgrades. Exports use the window that contains the settings page.",
      ],
      [
        "继续搜索",
        "Keep your place",
        "切换内容搜索方案或来源时，原素材仍在结果中就继续选中它。路径和文件夹名不会当作正文搜索词。1.16 起还可在命令面板搜「公式」「标题」或「白板」。",
        "Switch content profiles or sources without losing a matching snippet. Folder names stay out of content queries. In 1.16 or later, try formula, groups or canvas in the command palette.",
      ],
      [
        "预览快捷键",
        "Preview hotkeys",
        "原有 Alt 组合不再默认生效。前往「按键与编辑 → 预览快捷键」分配展开、适宽、缩放、源码和返回操作。Esc 仍可返回。",
        "Previous Alt combinations are now opt-in. Assign expand, fit, zoom, source and back under Controls → Preview hotkeys. Esc still goes back.",
      ],
      [
        "定位冲突",
        "Find conflicts",
        "重复触发符可在同一窗口调整。选择按键重复时，点操作名称跳到对应输入框。系统快捷键冲突列在「按键与编辑」下。",
        "Resolve duplicate triggers together. Click a conflicting selection action to edit its key. Find Obsidian hotkey conflicts in Controls.",
      ],
      [
        "按键冲突时看页脚",
        "Check the page footer",
        "例如把 1 设为下一页时，搜索模式按 1 翻页。进入选择模式后，如果 1 已用于直选，就会插入对应素材。用 PgUp 或 PgDn 仍可翻页。",
        "If 1 is your next-page key, it turns pages in search mode. In selection mode, a direct binding to 1 wins. PgUp and PgDn still work.",
      ],
      [
        "触发符可以接着输入",
        "Keep typing a longer trigger",
        "翻页字符与更长的触发符、路径或别名分隔符重合时，优先保留输入。",
        "Longer triggers, path separators and alias separators take priority over custom page shortcuts.",
      ],
      [
        "随时回看",
        "Revisit these notes",
        "从设置页顶部打开「更新预览」。升级提示只出现一次，不会打断输入。",
        "Open What’s new at the top of settings. Each upgrade shows a single notification without taking focus.",
      ],
    ],
  },
  "1.3.2": {
    date: "2026-12-28",
    summary: [
      "白板快捷键修复，候选支持分页。",
      "Canvas shortcut fixes and optional pagination.",
    ],
    items: [
      [
        "候选窗口",
        "Suggestions",
        "默认连续滚动，显示 6 行。可在「按键与编辑」调整行数、启用分页并指定翻页字符。",
        "Scroll through six rows by default. In Controls, choose a row count, enable pages and set page shortcuts.",
      ],
      [
        "更多操作",
        "More actions",
        "按 → 或点 ⋯ 展开操作，按 ← 返回，Esc 收起。",
        "Press → or click ⋯ for actions. Step back with ← or close with Esc.",
      ],
      [
        "白板",
        "Canvas",
        "文本卡片和笔记卡片都可以从命令面板或快捷键打开搜索。",
        "Open search from the command palette or a hotkey in text and note cards.",
      ],
    ],
  },

  "1.3.1": {
    date: "2026-12-16",
    summary: ["命令面板与白板焦点修复", "Command palette and Canvas focus"],
    items: [
      [
        "命令面板",
        "Command palette",
        "已启用的搜索命令保持可见。新增「打开素材管理器」，也能在没有编辑笔记时使用。",
        "Enabled searches stay visible. Open the snippet manager even when no note is being edited.",
      ],
      [
        "白板与快捷键",
        "Canvas and hotkeys",
        "切换焦点后，搜索可以回到唯一选中的可编辑卡片。命令名称更简短，保留原快捷键。",
        "Search can resume in a single selected editable card after focus changes. Shorter command names keep existing hotkeys.",
      ],
    ],
  },
  "1.3.0": {
    date: "2026-12-15",
    summary: [
      "多笔记搜索、临时素材与智能排序",
      "Multiple sources, local snippets and smart ranking",
    ],
    items: [
      [
        "按路径查找",
        "Find by path",
        "默认输入 //@ 按路径、笔记名或别名查找。回车进入文件夹或搜索选中笔记，← 返回，Ctrl/⌘ + 回车搜索整个目录。",
        "Use //@ to find paths, note names or aliases. Enter opens a folder or searches a note. Go back with ← or search a folder with Ctrl/Cmd + Enter.",
      ],
      [
        "临时素材",
        "Local snippets",
        "可以只在当前笔记内复用素材，同一白板内的卡片也能共享一份临时素材。",
        "Keep snippets in one note or share them across cards on the same Canvas.",
      ],
      [
        "高级功能",
        "Advanced features",
        "加入智能排序、按键选择、嵌套占位符和分步练习。升级前自动备份设置，保留既有来源和触发符。",
        "Added smart ranking, keyboard selection, nested fields and guided practice. Upgrades back up settings and preserve sources and triggers.",
      ],
    ],
  },
  "1.2.7": {
    date: "2026-12-11",
    summary: [
      "右键收录、合并编辑与多列别称表",
      "Selection capture, editing and multi-column tables",
    ],
    items: [
      [
        "收录与编辑",
        "Capture and edit",
        "选中文字后右键收录，回车保存。编辑时可一起修改原文、别名和分组，另有精简输入框。",
        "Save a selection from its context menu. Edit text, aliases and groups together or use a compact field.",
      ],
      [
        "表格与分组",
        "Tables and groups",
        "别称表可并排放置多组内容并分别设置公式预览。标题可改名、移动或预览后删除，默认保留素材并提升子标题。",
        "Place several alias and content pairs side by side with independent math previews. Rename or move groups and preview deletions. By default, snippets are retained and child headings promoted.",
      ],
    ],
  },
  "1.2.3": {
    date: "2026-12-10",
    summary: [
      "支持白板卡片与候选删除",
      "Canvas cards and deletion from search",
    ],
    items: [
      [
        "白板输入",
        "Canvas editing",
        "白板文本卡片与笔记卡片支持字符触发、搜索和分组浏览。使用上下键选择时光标留在原处。",
        "Text and note cards gained triggers, search and group browsing. Arrow navigation keeps the caret in place.",
      ],
      [
        "删除范围",
        "Deletion scope",
        "可从搜索结果删除素材。默认只允许删除默认素材笔记中的内容，可自行扩展到标签来源。",
        "Delete directly from results. Deletion was limited to the default note unless tagged sources were explicitly enabled.",
      ],
    ],
  },
  "1.2.0": {
    date: "2026-12-09",
    summary: [
      "首个正式版与双语入门练习",
      "First release and bilingual practice",
    ],
    items: [
      [
        "搜索与插入",
        "Search and insert",
        "从自己的笔记中查找并插入 LaTeX、提示框和完整的 Markdown 表格。提供中英文五步入门练习。",
        "Find and insert LaTeX, callouts and whole Markdown tables from your notes. Learn the basics in five guided steps in Chinese or English.",
      ],
    ],
  },
};
function versionParts(v) {
  const m =
    typeof v === "string" &&
    /^(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta|rc)\.(\d+))?$/.exec(v);
  return m
    ? [
        +m[1],
        +m[2],
        +m[3],
        ["alpha", "beta", "rc", undefined].indexOf(m[4]),
        Number(m[5] || 0),
      ]
    : null;
}
function newer(current, previous) {
  const a = versionParts(current),
    b = versionParts(previous);
  if (!a || !b) return false;
  const i = a.findIndex((x, i) => x !== b[i]);
  return i >= 0 && a[i] > b[i];
}
class UpdatePreview extends Modal {
  constructor(p) {
    super(p.app);
    this.plugin = p;
  }
  onOpen() {
    const p = this.plugin,
      v = p.manifest.version,
      el = this.contentEl;
    this.setTitle(t("更新预览", "What’s new") + " · " + v);
    el.addClass("ns-updates");
    const history = Object.keys(changes)
      .filter((id) => /^\d+\.\d+\.\d+$/.test(id) && newer(v, id))
      .sort((a, b) => (newer(a, b) ? -1 : 1));
    const targets = new Map();
    if (history.length) {
      const nav = el.createDiv({ cls: "ns-history-nav" });
      const home = nav.createEl("button", {
        attr: { type: "button" },
        text: t("↑ 本次更新", "↑ Current"),
      });
      const clearHighlight = () =>
        el.querySelector(".ns-history-hit")?.classList.remove("ns-history-hit");
      home.onclick = () => {
        clearHighlight();
        el.scrollTop = 0;
      };
      const jump = nav.createEl("select", {
        cls: "dropdown",
        attr: { "aria-label": t("跳转到正式版", "Jump to a stable release") },
      });
      jump.createEl("option", {
        text: t("历次正式版", "Past releases") + " (" + history.length + ")",
        attr: { value: "" },
      });
      for (const id of history)
        jump.createEl("option", {
          text: id + " · " + changes[id].date,
          attr: { value: id },
        });
      jump.onchange = () => {
        const target = targets.get(jump.value);
        clearHighlight();
        if (target) {
          el.scrollTop +=
            target.getBoundingClientRect().top -
            nav.getBoundingClientRect().bottom -
            8;
          target.classList.add("ns-history-hit");
        }
        jump.value = "";
      };
    }
    const render = (host, entry) => {
      for (const [zh, en, body, translation] of entry.items) {
        const row = host.createDiv({ cls: "ns-change" });
        row.createEl("strong", { text: t(zh, en) });
        row.createDiv({ text: t(body, translation) });
      }
    };
    if (changes[v]) render(el, changes[v]);
    else
      el.createEl("p", {
        text: t(
          "此版本没有附带详细说明。",
          "No detailed notes for this version.",
        ),
      });
    const actions = el.createDiv({ cls: "ns-update-actions" });
    const action = (label, fn) => {
      const b = actions.createEl("button", {
        text: label,
        attr: { type: "button" },
      });
      b.onclick = () => {
        this.close();
        fn();
      };
      return b;
    };
    if (changes[v]?.rowHotkeys) {
      const { openHotkeys } = require("./hotkeys");
      for (const [key, label] of [
        ["edit", t("编辑快捷键 ↗", "Edit hotkey ↗")],
        ["bind", t("绑键快捷键 ↗", "Bind hotkey ↗")],
      ]) {
        action(label, () => {
          try {
            if (!p.settingsTab?.containerEl?.isConnected)
              p.app.setting?.open?.();
            if (openHotkeys(p, p.manifest.id + ":candidate-" + key)) return;
          } catch {}
          new Notice(
            t(
              "请在设置 → 快捷键中搜索 Note Snippets",
              "Search for Note Snippets in Settings → Hotkeys",
            ),
          );
        }).dataset.command = "candidate-" + key;
      }
    }
    action(t("按键与编辑", "Controls"), () => {
      const ui = p.app.setting;
      if (p.settingsTab.containerEl?.isConnected) p.settingsTab.show("typing");
      else if (ui?.openTabById) {
        p.settingsTab.page = "typing";
        ui.open();
        ui.openTabById(p.manifest.id);
      } else
        new Notice(
          t(
            "打开设置 → Note Snippets → 按键与编辑",
            "Open Settings → Note Snippets → Controls",
          ),
        );
    }).addClass("mod-cta");
    if (enabled(p.settings, "custom"))
      action(t("练习选择键", "Practice selection keys"), () =>
        p.openPractice("advanced", "pick"),
      );
    if (history.length)
      el.createEl("h3", { text: t("历次正式版", "Release history") });
    for (const id of history) {
      const entry = changes[id],
        section = el.createEl("section", { cls: "ns-release" });
      targets.set(id, section);
      const head = section.createEl("h4");
      head.createSpan({ text: id });
      head.createEl("time", {
        text: entry.date,
        attr: { datetime: entry.date },
      });
      section.createDiv({ cls: "ns-release-title", text: t(...entry.summary) });
      render(section, entry);
    }
  }
  onClose() {
    this.contentEl.empty();
    this.plugin.updatePreview = null;
  }
}
function showUpdates(p) {
  if (p.updatePreview) return;
  p.updatePreview = new UpdatePreview(p);
  p.updatePreview.open();
}
function notifyUpgrade(p, previous) {
  const current = p.manifest.version;
  if (!newer(current, previous)) return false;
  const box = document.createDocumentFragment(),
    label = document.createElement("div"),
    more = document.createElement("button");
  label.textContent = p.manifest.name + " · " + previous + " → " + current;
  box.append(label);
  if (changes[current])
    box.append(document.createTextNode(t(...changes[current].summary)));
  more.textContent = t("更新预览", "What’s new");
  more.className = "ns-update-link";
  box.append(more);
  const notice = new Notice(box, 15000);
  more.onclick = () => {
    notice.hide();
    showUpdates(p);
  };
  p.register(() => notice.hide());
  return true;
}
module.exports = { newer, notifyUpgrade, showUpdates, changes };
