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
        "写推导时，只记得矩阵长什么样？输入下面的搜索词，看一眼公式预览，再按回车。",
        "Writing a proof? Type the query below, check the formula preview, then press Enter.",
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
        "练习完成。要在日常笔记里用这套按键，可到 Note Snippets 设置的「输入与确认」修改。",
        "Practice complete. To use these keys in your notes, change them under Typing and selection in Note Snippets settings.",
      ),
    },
  ];
}

module.exports = { matrix, lessons };
