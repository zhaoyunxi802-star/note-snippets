const matrix = "\\begin{pmatrix}$0\\end{pmatrix}";

function lessons(t) {
  const group = t("集合", "Sets"),
    child = t("关系", "Relations");
  const alias = t("真子集", "subset"),
    member = t("属于", "member");
  const shortcut = t("】", "]");
  return [
    {
      title: t("插入一个矩阵", "Insert a matrix"),
      detail: t(
        "输入下面的搜索词，按回车插入矩阵，光标会停在待填写的位置。",
        "Type the query and press Enter. The cursor will land inside the inserted matrix.",
      ),
      query: "//matrix",
      check: ({ row }) => row.type === "entry" && row.body === matrix,
      win: t(
        "矩阵源码已经插入。光标停在两侧括号之间，可以直接填写。",
        "The LaTeX is in the editor. The cursor is inside the matrix, ready for its first entry.",
      ),
    },
    {
      title: t("把公式存下来", "Save a formula"),
      detail: t(
        "把真子集符号存到笔记开头。竖线左边写要插入的原文，右边写下次想搜的别名。输入后选择「存入素材笔记」。",
        "Save the proper-subset symbol at the top of the note. Put its LaTeX before the bar and a name you will remember after it. Choose “Save to default note”.",
      ),
      query: "//\\subsetneq|" + alias,
      check: ({ row }) =>
        row.type === "add" &&
        !row.path.length &&
        row.term === "\\subsetneq" &&
        row.alias === alias,
      win: t(
        "公式已存入练习笔记。下次搜「真子集」就能插入它。",
        "Saved. Next time, search for “subset” to insert it.",
      ),
    },
    {
      title: t("给素材分组", "Organize a group"),
      detail: t(
        "把「属于」放到「集合」里的「关系」分组。斜杠分层，关系后的 |】 给这个分组取快捷别名。输入后选择收录。",
        "File the membership symbol in Sets → Relations. Slashes separate groups. The |] after Relations gives that group a shortcut. Enter the command and save.",
      ),
      query: "//" + group + "/" + child + "|" + shortcut + "/\\in|" + member,
      check: ({ row }) =>
        row.type === "add" &&
        row.path.join("/") === group + "/" + child &&
        row.pathAliases[1] === shortcut &&
        row.term === "\\in" &&
        row.alias === member,
      win: t(
        "展开下方的练习笔记，能看到两个层级的标题、分组别名，以及新素材所在的表格。",
        "Open the practice note below to see the nested headings, the group alias and the new table row.",
      ),
    },
    {
      title: t("用分组别名找回来", "Find it by its group alias"),
      detail: t(
        "这次只输入分组的快捷别名，就能看到刚收录的「属于」。确认候选，把它插入练习区。",
        "Open the group using just its shortcut. Select the membership symbol you just saved to insert it.",
      ),
      query: "//" + shortcut,
      check: ({ row, query }) =>
        query === "//" + shortcut &&
        row.type === "entry" &&
        row.body === "\\in",
      win: t(
        "输入两个斜杠和一个别名，就取出了子分组里的公式。",
        "You reached a nested formula with a single group alias.",
      ),
    },
    {
      title: t("换成顺手的按键", "Try different keys"),
      detail: t(
        "把练习触发符从 // 改成 ;;，确认键选「仅空格」。用新触发符搜索矩阵，再按空格插入。",
        "Change the practice trigger from // to ;; and select Space only. Search for the matrix with the new trigger, then press Space to insert it.",
      ),
      query: ";;matrix",
      check: ({ row, query, key, settings }) =>
        query === ";;matrix" &&
        row.type === "entry" &&
        row.body === matrix &&
        settings.trigger === ";;" &&
        settings.confirmKey === "space" &&
        key === " ",
      win: t(
        "练习完成。要在日常笔记里用这套按键，可到 Note Snippets 设置的「按键与编辑」修改。",
        "Practice complete. To use these keys in your notes, change them under Controls in Note Snippets settings.",
      ),
    },
  ];
}

function topics(t) {
  return [
    [
      "routes",
      t("从多篇笔记找到一条素材", "Search across notes"),
      t(
        "先搜内容，或用笔记别名、文件夹锁定范围。",
        "Search text first or narrow by alias or folder.",
      ),
      "folder-search",
    ],
    [
      "local",
      t("只在这篇笔记里用", "Keep it in this note"),
      t(
        "先临时收录，需要时再转成通用素材。",
        "Save locally, then promote a favorite.",
      ),
      "bookmark",
    ],
    [
      "canvas",
      t("在同一白板跨卡片取用", "Reuse across a canvas"),
      t(
        "在卡片 A 收录，在卡片 B 插入。",
        "Save on card A and insert on card B.",
      ),
      "panels-top-left",
    ],
    [
      "rank",
      t("让常用符号排到前面", "Bring favorites forward"),
      t("对比智能排序和笔记原序。", "Compare smart order with note order."),
      "list-ordered",
    ],
    [
      "pick",
      t("用字母键选下一条", "Navigate by letter"),
      t(
        "在搜索与选择之间切换，试试 A 键。",
        "Switch modes and use A to move down.",
      ),
      "keyboard",
    ],
    [
      "slots",
      t("为符号固定键位", "Pin a symbol to a key"),
      t(
        "设置独立入口，按一个字母插入 β。",
        "Use a separate trigger and a key for β.",
      ),
      "layout-grid",
    ],
    [
      "nest",
      t("在积分里填写分式", "Nest a fraction"),
      t(
        "填完分母，再按 Tab 回到积分变量。",
        "Return to the integral after the denominator.",
      ),
      "braces",
    ],
    [
      "reader",
      t("展开并切换视图", "Switch preview views"),
      t(
        "用 Tab 查看源码，再插入公式。",
        "Use Tab to see the source, then insert.",
      ),
      "eye",
    ],
    [
      "zoom",
      t("手动缩放", "Manual zoom"),
      t("放大示例，插入原文。", "Enlarge the example and insert its source."),
      "zoom-in",
    ],
  ];
}
const integral = "\\int_0^1 $0\\,d$1",
  fraction = "\\frac{$0}{$1}";
function challenges(t, id) {
  const task = (title, detail, query, check, win, extra = {}) => ({
    title,
    detail,
    query,
    check,
    win,
    ...extra,
  });
  if (id === "reader" || id === "zoom") {
    const zoom = id === "zoom";
    return [
      task(
        zoom
          ? t("放大预览", "Enlarge the preview")
          : t("预览公式源码", "View formula source"),
        zoom
          ? t(
              "填入示例，点 ⋯ → 展开，点 ＋ 放大，再点插入。",
              "Fill the example, choose ⋯ → Expand, press +, then Insert.",
            )
          : t(
              "填入示例，按 → 进入操作，左右选择「展开」，按 Enter 展开，再按 Tab 查看源码，再按 Enter 插入。也可以点 ⋯ 和视图名称。",
              "Fill the example. Press → for actions, then use ← → to choose Expand. Press Enter to expand, Tab for source, Enter to insert. You can also click ⋯ and the view names.",
            ),
        "//demo",
        (a) =>
          a.row?.type === "entry" &&
          (zoom ? a.zoomUsed : a.viewMode === "source"),
        t(
          "视图只影响阅读，插入的是原文。",
          "The view changed, the inserted source stayed the same.",
        ),
        {
          keys: zoom ? ["ArrowRight", "Enter"] : ["ArrowRight", "Enter", "Tab"],
        },
      ),
    ];
  }
  const inserted = (body) => (a) =>
    a.row.type === "entry" && a.row.body === body;
  const saved = ({ row }) =>
    row.type === "add" &&
    row.local &&
    row.term === "\\theta" &&
    row.alias === "th";
  if (id === "routes") {
    const note = t("代数", "algebra"),
      folder = t("数学/", "Math/");
    return [
      task(
        t("把常用输入留给双斜杠", "Start with favorites"),
        t(
          "输入 //set 并按回车。这里有三篇课程笔记，日常入口只查默认笔记和临时素材。",
          "Type //set and press Enter. This route searches your default note and local captures.",
        ),
        "//set",
        (a) => a.profile === "search" && a.row.body === "\\setminus",
        t("可在下方决定日常搜索范围。", "Choose your everyday scope below."),
      ),
      task(
        t("浏览根目录", "Browse one level at a time"),
        t(
          "输入 //@，只显示根目录下的文件夹和笔记。回车进入数学，再回车搜索第一讲，再回车插入 α。",
          "Type //@ to list root items. Press Enter on Math, then Enter on Lecture one, then Enter to insert α.",
        ),
        "//@",
        (a) => a.locations?.[0]?.startsWith(folder) && a.row.body === "\\alpha",
        t("→ 进入目录，← 返回。", "Right opens a folder and Left goes back."),
        { keys: ["Enter", "Enter", "Enter"] },
      ),
      task(
        t("通过别名直接找笔记", "Find a note by alias"),
        t(
          "输入 //@代数，跨目录查找笔记别名。按回车搜索这篇笔记，再回车插入 α。",
          "Type //@algebra to find a note by alias across folders. Enter searches this note, then Enter inserts α.",
        ),
        "//@" + note,
        (a) => a.locations?.length === 1 && a.row.body === "\\alpha",
        t(
          "输入名称可搜索各层，留空只浏览当前层。",
          "Type to search descendants. An empty query lists one level.",
        ),
        { keys: ["Enter", "Enter"] },
      ),
      task(
        t("限定整个文件夹", "Scope a folder"),
        t(
          "输入 //@数学，按 → 查看子项，← 返回。Ctrl/⌘ + 回车搜索整个目录，按 ↓ 选 β，再回车。",
          "Type //@Math. Right opens the folder. Left goes back. Ctrl/Cmd + Enter searches the folder. Down selects β, then Enter inserts it.",
        ),
        "//@" + folder.slice(0, -1),
        (a) => a.locations?.[0] === folder && a.row.body === "\\beta",
        t(
          "Ctrl/⌘ + 回车查整个目录。",
          "Ctrl/Cmd + Enter includes enabled descendants.",
        ),
        {
          keys: ["ArrowRight", "ArrowLeft", "Ctrl+Enter", "ArrowDown", "Enter"],
        },
      ),
      task(
        t("直接输入笔记路径和关键词", "Type the note path and a keyword"),
        t(
          "输入 //@数学/02 第二讲.md/beta，回车插入 β。",
          "Type //@Math/02 Lecture two.md/beta and press Enter.",
        ),
        "//@" + folder + t("02 第二讲.md/", "02 Lecture two.md/") + "beta",
        (a) => a.locations?.[0]?.startsWith(folder) && a.row.body === "\\beta",
        t(
          "点「查全部」或「指定来源」可带着关键词切换范围。同一条素材仍在结果中时，会继续选中它。",
          "All sources and Choose source keep the query and the selected snippet if it is still in the results.",
        ),
        { keys: ["Enter"] },
      ),
    ];
  }
  const local = id === "local";
  if (local || id === "canvas")
    return [
      task(
        local
          ? t("暂存一个角度符号", "Save an angle symbol")
          : t("在卡片 A 收录", "Save on card A"),
        local
          ? t(
              "输入 //. 后可搜索本篇。未匹配时，填写 θ 的源码和别名 th，按回车收录。",
              "Here //. saves locally. Name the source for θ th and press Enter.",
            )
          : t(
              "在模拟白板的文本卡片里，用 //. 收录 θ，别名设为 th。",
              "In a simulated text card, use //. to save θ as th.",
            ),
        "//.\\theta|th",
        saved,
        local
          ? t(
              "已存入练习笔记的本篇素材。实际使用时也可以选中文字，右键「收录到本篇」。",
              "Saved locally. You can also right-click a selection and save to this note.",
            )
          : t(
              "已收录到整张白板。下一步切换到另一张卡片。",
              "Saved on this board. Move to a different card next.",
            ),
      ),
      task(
        local
          ? t("转成通用素材", "Promote the snippet")
          : t("在卡片 B 取用", "Insert on card B"),
        local
          ? t(
              "搜 th，点击候选末尾的「转通用」。这次先别按回车。",
              "Search th. Click Promote at the end of the result instead of inserting it.",
            )
          : t(
              "现在是同一白板的笔记卡片。搜 th，确认「本白板」的候选。",
              "In a Markdown card on the same board, search th and insert the Canvas result.",
            ),
        "//.th",
        local
          ? (a) => a.action === "promote" && a.row.body === "\\theta"
          : (a) => inserted("\\theta")(a) && !!a.row.source.canvas,
        local
          ? t(
              "已转入通用练习笔记。本篇副本已移除。",
              "Moved into the shared practice note and removed the local copy.",
            )
          : t(
              "同一白板的卡片共享这条素材。换到另一张白板就不会带过去。",
              "Cards on this board share θ. Other boards do not.",
            ),
        { promote: local },
      ),
      ...(local
        ? [
            task(
              t("换一篇笔记再试", "Try another note"),
              t(
                "已切换到练习笔记 B。再搜一次 th，按回车。",
                "In note B, search th again and press Enter.",
              ),
              "//th",
              (a) => inserted("\\theta")(a) && !a.row.entry.localId,
              t(
                "现在其他笔记也能用 θ。实际快捷收录可在「高级功能 → 临时素材」设置。",
                "θ now works across notes. Set your local trigger under Advanced → Local capture.",
              ),
            ),
          ]
        : []),
    ];
  if (id === "rank")
    return [
      task(
        t("先用一次 γ", "Use γ once"),
        t(
          "原顺序为 α、β、γ。先搜 gamma 并插入，练习会记下这一次使用。",
          "The note lists α, β, γ. Search gamma and insert it once.",
        ),
        "//gamma",
        inserted("\\gamma"),
        t(
          "已记录一次插入。再打开搜索，看看第一条变成了什么。",
          "One insertion recorded. Check which result now comes first.",
        ),
      ),
      task(
        t("观察顺序变化", "Compare the order"),
        t(
          "只输入 //。试着切换排序，最后用智能排序确认第一条 γ。",
          "Type // alone. Compare both orders, then accept γ first in Smart order.",
        ),
        "//",
        (a) =>
          a.query === "//" &&
          a.sort === "smart" &&
          a.selected === 0 &&
          inserted("\\gamma")(a),
        t(
          "智能排序会参考本篇使用记录。精确别名仍优先。可在「触发方案 → 日常搜索」调整。",
          "Smart order uses this note’s history. Exact aliases still win. Change it under Profiles → Search.",
        ),
        { compare: true },
      ),
    ];
  if (id === "pick")
    return [
      task(
        t("用字母键选中 β", "Move to β with a letter"),
        t(
          "输入 //，按 Tab 进入选择模式，再按下方选定的字母移动到 β，回车插入。",
          "Type //, press Tab to select, use the chosen letter to move down, then press Enter to insert β.",
        ),
        "//",
        (a) => a.moved && a.pick && inserted("\\beta")(a),
        t(
          "选定的字母只在选择模式里移动候选。按键可在「高级功能 → 自定义搜索 → 选择与排序」自定义。",
          "The chosen letter navigates in selection mode. Customize it under Advanced → Custom search → Keys and ranking.",
        ),
        {},
      ),
      task(
        t("让字母恢复输入", "Type the letter again"),
        t(
          "这次直接输入 //alpha。留在搜索模式，字母会正常输入。",
          "Type //alpha directly. In search mode letters work normally.",
        ),
        "//alpha",
        (a) => a.query === "//alpha" && !a.pick && inserted("\\alpha")(a),
        t(
          "现在你可以按 Tab 在输入文字与操作候选之间切换。",
          "Tab switches between typing and selecting.",
        ),
      ),
    ];
  if (id === "slots")
    return [
      task(
        t("给 β 选一个位置", "Choose a key for β"),
        t(
          "点一个键位绑定 β。再输入 @@ 打开独立面板，按刚才绑定的字母。",
          "Assign β to a key below. Type @@ to open its own panel, then press the letter.",
        ),
        "@@",
        (a) =>
          a.profile === "symbols" &&
          a.key?.toLowerCase() === a.binding &&
          inserted("\\beta")(a),
        t(
          "固定键位不随排序变化。先在「绑键管理」开启候选绑键，再点候选的「绑键」，输入字母或数字，回车绑定。用 ↑ ↓ 切换面板。",
          "The key stays fixed. Enable binding under Key bindings, then click Bind on a result, type a letter or digit and press Enter. Use ↑ ↓ to switch panels.",
        ),
        { slots: true },
      ),
    ];
  if (id === "nest")
    return [
      task(
        t("插入外层积分", "Insert the integral"),
        t(
          "插入积分模板。第一个空留给被积函数，第二个空留给积分变量。",
          "Insert the integral. Its two fields are for the integrand and variable.",
        ),
        "//int",
        inserted(integral),
        t(
          "光标已在被积函数的位置。下一步在这里再插入一个分式。",
          "The caret is ready for a fraction inside the integral.",
        ),
      ),
      task(
        t("在光标处插入分式", "Insert a fraction inside"),
        t(
          "直接输入 //frac 并确认，保留已有的积分。",
          "Type //frac here and accept it, keeping the integral.",
        ),
        "//frac",
        (a) => inserted(fraction)(a) && a.text === "\\int_0^1 \\frac{}{}\\,d",
        t(
          "现在光标在分子。下一步试试填完分母回到外层。",
          "The caret is in the numerator. Fill both fields next.",
        ),
        { keep: true },
      ),
      task(
        t("填完分式，回到积分", "Return to the outer field"),
        t(
          "依次输入 1、Tab、2、Tab、x。第二次 Tab 会跳到外层的积分变量。",
          "Type 1, Tab, 2, Tab, x. The second Tab returns to the outer variable.",
        ),
        "1 → Tab → 2 → Tab → x",
        (a) => a.text === "\\int_0^1 \\frac{1}{2}\\,dx" && a.tabs >= 2,
        t(
          "积分已填好。Shift + Tab 可返回上一处。在手机笔记中，可把「下一处占位符或完成」和「上一处占位符」加到编辑器工具栏。",
          "Shift + Tab goes back. For mobile notes, add Next placeholder or finish and Previous placeholder to the editor toolbar.",
        ),
        { keep: true, typing: true, keys: ["1", "Tab", "2", "Tab", "x"] },
      ),
    ];
  return [];
}
module.exports = { matrix, lessons, topics, challenges, integral, fraction };
