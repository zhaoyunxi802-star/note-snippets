const { imeKey, trackIME } = require("./keyboard");
const { starts } = require("./triggers");
const { setIcon, renderMath, finishRenderMath } = require("obsidian");
const { t } = require("./language");
const { profiles, findRows, keysFor } = require("./profiles");
const { indexNote, expand, previewMarkdown } = require("./format");

function icon(el, name) {
  const span = el.createSpan({ cls: "ns-icon" });
  span.setAttribute("aria-hidden", "true");
  setIcon(span, name);
  return span;
}
function button(el, label, cb, ico, cls = "") {
  const b = el.createEl("button", {
    cls: "ns-btn " + cls,
    attr: { type: "button" },
  });
  if (ico) icon(b, ico);
  if (label) b.createSpan({ text: label });
  b.onclick = cb;
  return b;
}
function section(el, title, desc) {
  const row = el.createDiv({ cls: "ns-section-title" });
  row.createEl("strong", { text: title });
  if (desc) row.createSpan({ text: desc });
  return row;
}
function keys(el, values) {
  for (const text of values.filter(Boolean)) el.createEl("kbd", { text });
}
function preview(el, entry) {
  const md = previewMarkdown(entry);
  if (
    md.startsWith("$$") &&
    md.endsWith("$$") &&
    md.length < 320 &&
    renderMath
  ) {
    try {
      el.append(renderMath(md.slice(2, -2).trim(), false));
      finishRenderMath?.();
      return;
    } catch {}
  }
  el.createSpan({ text: md.slice(0, 110) + (md.length > 110 ? "…" : "") });
}
function exampleFor(plugin) {
  const entries = plugin.index.entries;
  const item =
    entries.find((e) => e.body === "\\alpha" && e.alias) ||
    entries.find((e) => e.alias && e.body.length < 45) ||
    entries[0];
  if (!item) return "matrix";
  return item.alias?.split("、")[0] || item.body.split("\n")[0].slice(0, 14);
}
function readOnlyDemo(tab, el, sample) {
  const p = tab.plugin,
    s = p.settings,
    ordinary =
      s.quickOnly && s.source
        ? p.sources.get(p.app.vault.getFileByPath(s.source))?.indexed
        : p.index,
    example = !ordinary?.entries.length;
  let provider =
    ordinary && ordinary !== p.index
      ? Object.assign(Object.create(p), { index: ordinary })
      : p;
  if (example) {
    const index = indexNote(sample);
    for (const k of ["entries", "headings", "shortcuts"])
      for (const x of index[k]) x.source = { path: "" };
    provider = { index, settings: s, writable: () => false };
  }
  const box = el.createDiv({ cls: "ns-play" }),
    bar = box.createDiv({ cls: "ns-play-head" });
  const heading = bar.createDiv();
  icon(heading, "scan-line");
  heading.createEl("strong", { text: t("试试素材搜索", "Try a search") });
  bar.createSpan({
    text: example
      ? t("示例素材 · 不写入笔记", "Sample · Preview only")
      : t("使用当前素材 · 不记录操作", "Your snippets · Preview only"),
  });
  const help = box.createDiv({ cls: "ns-help" });
  const route = { ...profiles(s)[0], source: "all" },
    toggle = keysFor(s, route).toggle,
    prefix = s.characterTriggers ? s.trigger : "";
  help.setText(
    !prefix
      ? t(
          "在笔记里运行「搜索素材」，再输入别名或原文。",
          "Run Search snippets, then type an alias or some text.",
        )
      : route.mode === "pick"
        ? t("在笔记里输入 ", "Type ") +
          prefix +
          t(
            toggle
              ? "，按 " + toggle + " 切换到搜索，再输入别名。"
              : " 进入选择模式。下方可以按别名试搜。",
            toggle
              ? " and press " + toggle + " to search by alias."
              : " to select. Try an alias below.",
          )
        : t("在笔记里输入 ", "In a note, type ") +
          prefix +
          t(
            "，再输入别名或原文。这里已填好触发符。",
            " followed by an alias or text. The trigger is already filled in here.",
          ),
  );
  const row = box.createDiv({ cls: "ns-demo-line" });
  const line = row.createDiv({ cls: "ns-demo-search" });
  icon(line, "search");
  if (prefix) line.createEl("code", { text: prefix, cls: "ns-prefix" });
  const input = line.createEl("input", {
    attr: {
      "aria-label": t("试搜素材", "Search snippets"),
      placeholder: t("输入别名或原文", "Alias or text"),
      spellcheck: "false",
      autocapitalize: "off",
      autocorrect: "off",
      autocomplete: "off",
    },
  });
  const clear = button(
    line,
    "",
    () => {
      input.value = "";
      input.focus();
      render();
    },
    "x",
    "ns-icon-btn",
  );
  clear.setAttribute("aria-label", t("清空搜索", "Clear query"));
  const confirm = s.confirmKey === "space" ? "Space" : "Enter";
  const submit = button(
    row,
    t("试插入", "Insert"),
    () => accept(),
    "corner-down-left",
    "mod-cta",
  );
  const list = box.createDiv({ cls: "ns-examples" }),
    result = box.createDiv({ cls: "ns-output" });
  result.setAttribute("aria-live", "polite");
  const tips = box.createDiv({ cls: "ns-demo-tips" });
  keys(tips, ["↑", "↓"]);
  tips.createSpan({ text: t("选择", "Select") });
  keys(tips, [confirm]);
  tips.createSpan({ text: t("试插入", "Try") });
  const reset = button(
    tips,
    t("换个例子", "Next example"),
    () => {
      cycle++;
      input.value = examples[cycle % examples.length];
      render();
    },
    "rotate-cw",
    "ns-link",
  );
  let rows = [],
    active = 0,
    cycle = 0;
  const examples = [
    ...new Set([
      example ? "matrix" : exampleFor(provider),
      ...provider.index.entries
        .filter((e) => e.alias && e.alias.length < 20)
        .map((e) => e.alias.split("、")[0]),
    ]),
  ];
  reset.hidden = examples.length < 2;
  function accept() {
    const r = rows[active];
    if (!r) return;
    const { text, stops } = expand(r.body);
    const pos = stops[0]?.pos ?? text.length;
    result.empty();
    result.hidden = false;
    const h = result.createDiv({ cls: "ns-result-head" });
    icon(h, "check-circle-2");
    h.createSpan({ text: t("插入结果", "Inserted text") });
    button(
      h,
      t("继续试搜", "Try again"),
      () => {
        render();
        input.focus();
        input.select();
      },
      "rotate-ccw",
      "ns-link",
    );
    const code = result.createEl("code");
    code.append(text.slice(0, pos));
    code.createSpan({ cls: "ns-caret" });
    code.append(text.slice(pos));
    if (stops.length)
      result.createDiv({
        cls: "ns-help",
        text:
          stops.length > 1
            ? t(
                "竖线是第一处填写位置。在笔记中按 Tab 填下一处。",
                "The caret marks the first field. Press Tab in a note for the next one.",
              )
            : t(
                "竖线是插入后可以直接填写的位置。",
                "The caret shows where you can start typing.",
              ),
      });
    list.hidden = true;
    tips.hidden = true;
  }
  function highlight() {
    Array.from(list.children).forEach((child, i) =>
      child.classList.toggle("is-current", i === active),
    );
  }
  function render() {
    result.hidden = true;
    list.hidden = false;
    tips.hidden = false;
    list.empty();
    result.empty();
    active = 0;
    const query = input.value.trim();
    const raw =
      prefix && starts(query, prefix, s.dualTriggers)
        ? query.slice(prefix.length)
        : query;
    rows = findRows(
      provider,
      route,
      p.app.workspace.getActiveFile()?.path,
      raw,
      null,
    )
      .filter((r) => r.type === "entry")
      .slice(0, 3);
    if (!raw && !rows.length)
      rows = provider.index.entries
        .slice(0, 3)
        .map((e) => ({ ...e, entry: e }));
    submit.disabled = !rows.length;
    clear.hidden = !query;
    if (!rows.length)
      list.createDiv({
        cls: "ns-help",
        text: t(
          examples.length > 1
            ? "没有匹配项。换个词，或点下方「换个例子」。"
            : "没有匹配项。试试素材原文或清空搜索。",
          "No matches. Try another alias or example.",
        ),
      });
    rows.forEach((r, i) => {
      const b = button(list, "", () => {
        active = i;
        accept();
      });
      b.title = r.body;
      preview(b.createSpan({ cls: "ns-preview" }), r);
      b.createSpan({
        cls: "ns-preview-name",
        text: r.entry.alias || r.entry.source?.path || "",
      });
      icon(b, "corner-down-left");
    });
    highlight();
  }
  input.value = examples[0];
  render();
  input.oninput = render;
  input.addEventListener("focus", () => {
    if (input.value === examples[cycle % examples.length]) input.select();
  });
  trackIME(input);
  input.onkeydown = (e) => {
    if (e.defaultPrevented || imeKey(e) || e.ctrlKey || e.metaKey || e.altKey)
      return;
    if (
      (e.key === "Enter" && s.confirmKey !== "space") ||
      (e.key === " " && !e.shiftKey && s.confirmKey !== "enter")
    ) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) accept();
    } else if (["ArrowDown", "ArrowUp"].includes(e.key) && rows.length) {
      e.preventDefault();
      e.stopPropagation();
      if (list.hidden) render();
      active =
        (active + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
      highlight();
    }
  };
}
function home(tab, el, sample) {
  const p = tab.plugin,
    s = p.settings,
    has = s.source && p.app.vault.getFileByPath(s.source);
  const summary = el.createDiv({ cls: "ns-summary" });
  icon(summary, has ? "file-text" : "file-plus-2");
  const name = summary.createDiv();
  name.createEl("strong", {
    text: has
      ? s.source
      : t("选择一篇笔记存放素材", "Choose a note for your snippets"),
  });
  name.createDiv({
    cls: "ns-help",
    text: has
      ? t("默认笔记 · ", "Default note · ") +
        p.index.entries.filter((e) => e.source.path === s.source).length +
        t(" 条素材", " snippets")
      : t(
          "先用示例试搜，准备好后再连接自己的笔记。",
          "Try a sample below or connect a note.",
        ),
  });
  button(
    summary,
    has ? t("更换笔记", "Change note") : t("选择笔记", "Choose note"),
    () => {
      tab.show("source");
    },
    "folder-open",
    has ? "" : "mod-cta",
  );
  readOnlyDemo(tab, el, sample);
  section(el, t("常用操作", "Everyday actions"));
  const group = el.createDiv({ cls: "ns-reference" });
  const tip = (ico, name, detail, hot, dest) => {
    const b = button(
      group,
      "",
      () => (dest === "practice" ? p.openPractice() : tab.show(dest)),
      ico,
    );
    const text = b.createSpan();
    text.createEl("strong", { text: name });
    text.createDiv({ cls: "ns-help", text: detail });
    keys(b, hot);
    icon(b, "chevron-right");
  };
  tip(
    "list-tree",
    t("按分组查找", "Browse by group"),
    t(
      "选中标题，进入下一层。点此更改触发符。",
      "Choose a heading to explore it. Click to change the trigger.",
    ),
    [
      s.characterTriggers && s.browseTrigger
        ? s.browseTrigger
        : t("命令", "Command"),
    ],
    "typing",
  );
  tip(
    "bookmark-plus",
    t("收录选中内容", "Save a selection"),
    t(
      "右键「收录到素材笔记」。点此管理来源。",
      "Right-click to save to the default note. Manage sources here.",
    ),
    [t("右键", "Right-click")],
    "source",
  );
  tip(
    "play",
    t("跟着练一次", "Start a walkthrough"),
    t(
      "从插入矩阵开始，收录、分组、换按键。",
      "Insert, save, organize and change keys.",
    ),
    [],
    "practice",
  );
}
function shell(tab, el) {
  const p = tab.plugin;
  const root = el.createDiv({ cls: "ns-settings" });
  const top = root.createDiv({ cls: "ns-top" });
  top.createSpan({ cls: "ns-mark", text: "//" });
  top.createEl("strong", { text: p.manifest.name || "Note Snippets" });
  const updates = button(
    top,
    t("更新预览", "What’s new"),
    () => require("./updates").showUpdates(p),
    null,
    "ns-changes-button",
  );
  updates.createSpan({ cls: "ns-version", text: p.manifest.version });
  button(
    top,
    t("入门练习", "Guided practice"),
    () => p.openPractice(),
    "play",
    "ns-practice",
  );
  const nav = root.createDiv({ cls: "ns-nav" });
  nav.setAttribute("role", "navigation");
  nav.setAttribute("aria-label", "Note Snippets");
  const tabs = [
    ["home", "house", t("概览", "Overview")],
    ["source", "files", t("默认素材笔记", "Default note")],
    ["typing", "keyboard", t("按键与编辑", "Controls")],
    ["advanced", "layers", t("高级功能", "Advanced")],
  ];
  for (const [id, ico, name] of tabs) {
    const b = button(nav, name, () => tab.show(id), ico);
    b.dataset.page = id;
    if (tab.page === id) b.setAttribute("aria-current", "page");
  }
  return root.createDiv({ cls: "ns-pane ns-" + tab.page + "-pane" });
}
module.exports = { shell, home, button, icon, keys, section, preview };
