const { imeKey, trackIME } = require("./keyboard");
const { t } = require("./language");
const { searchKey } = require("./format");

function describe(file, cache) {
  const fm = cache?.getFileCache?.(file)?.frontmatter ?? {};
  const aliases = [
    ...new Set(
      [fm.aliases, fm.alias, fm["别名"], fm["别称"]]
        .flat()
        .filter((v) => typeof v === "string" && v.trim())
        .map((v) => v.trim()),
    ),
  ];
  const name =
    file.basename || file.path.split("/").pop().replace(/\.md$/i, "");
  return {
    file,
    name,
    aliases,
    fields: [name, ...aliases, file.path, file.path.replace(/\.md$/i, "")].map(
      searchKey,
    ),
  };
}
function matches(notes, value) {
  const key = searchKey(value.trim().replaceAll("\\", "/"));
  if (!key) return notes;
  const buckets = [[], [], []];
  for (const note of notes) {
    const fields = note.fields;
    if (fields.includes(key)) buckets[0].push(note);
    else if (fields.some((v) => v.startsWith(key))) buckets[1].push(note);
    else if (fields.some((v) => v.includes(key))) buckets[2].push(note);
  }
  return buckets.flat();
}
function add(parent, tag, cls, text) {
  const el = parent.ownerDocument.createElement(tag);
  el.className = cls;
  if (text != null) el.textContent = text;
  parent.append(el);
  return el;
}
function button(parent, label, click) {
  const b = add(parent, "button", "", label);
  b.type = "button";
  b.tabIndex = -1;
  b.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    click();
  };
  return b;
}
function sourceBar(menu) {
  const n = menu.notes.size;
  if (!menu.sourcePath && n < 2) return;
  let bar = menu.popup.querySelector(".ns-bar");
  if (!bar) {
    bar = add(menu.popup, "div", "ns-bar");
    menu.popup.prepend(bar);
  }
  const label = menu.sourcePath || t("来源 · " + n + " 篇", "Sources · " + n);
  const b = button(bar, label, () => showSources(menu));
  b.className = "ns-source-button";
  b.title = label;
  b.setAttribute(
    "aria-label",
    t("按笔记名、路径或别名筛选", "Filter by note, path or alias"),
  );
  if (menu.sourcePath) {
    const clear = button(bar, "×", () => choose(menu, null));
    clear.className = "ns-source-clear";
    clear.title = t("清除笔记筛选", "Clear note filter");
    clear.setAttribute("aria-label", clear.title);
  }
}
function choose(menu, path) {
  const key = menu.resultKey;
  menu.sourceInput = null;
  menu.sourcePath = path;
  menu.view.focus();
  menu.resetDelete();
  if (menu.lastIndex !== menu.plugin.index || menu.query() !== menu.lastQuery) {
    menu.refresh(menu.query() === menu.lastQuery ? key : undefined);
    return;
  }
  menu.filterRows(key);
  menu.draw();
  menu.position();
}
function showSources(menu, only) {
  if (
    !menu.popup ||
    menu.sourceInput ||
    (!menu.sourcePath && menu.notes.size < 2)
  )
    return;
  const notes = Array.from(
    [...menu.notes.values()].filter((file) => !only || only.has(file.path)),
    (file) =>
      describe(file, menu.plugin.modal ? null : menu.plugin.app?.metadataCache),
  );
  const previous = menu.deleteAction?.action,
    scroll = menu.popup.scrollTop;
  menu.releasePickFocus();
  menu.releasePreviews();
  menu.resetDelete();
  const pop = menu.popup;
  pop.replaceChildren();
  pop.scrollTop = 0;
  const panel = add(pop, "div", "ns-source-panel");
  const header = add(panel, "div", "ns-bar");
  const input = (menu.sourceInput = add(header, "input", "ns-source-query"));
  input.type = "search";
  input.setAttribute("autocapitalize", "off");
  input.setAttribute("autocorrect", "off");
  input.setAttribute("spellcheck", "false");
  input.placeholder = only
    ? t("选择要编辑的原文出处", "Choose the original to edit")
    : t("搜索笔记名、路径或别名", "Note name, path or alias");
  input.setAttribute("aria-label", input.placeholder);
  const back = () => {
    menu.sourceInput = null;
    menu.view.focus();
    menu.draw();
    menu.refresh();
    if (menu.popup) menu.popup.scrollTop = scroll;
    if (previous === "origin")
      menu.selectAction(
        menu.rows[menu.selected],
        menu.items?.querySelector('.is-selected [data-action="origin"]'),
      );
  };
  button(header, t("返回", "Back"), back).title = "Esc · Alt+↑";
  const nav = add(panel, "div", "ns-source-nav");
  if (!only)
    button(nav, t("全部来源", "All sources"), () => choose(menu, null)).title =
      "Ctrl/⌘+Enter";
  const status = add(nav, "small", "");
  const size = 24;
  let shown = notes,
    index = Math.max(
      0,
      notes.findIndex((n) => n.file.path === menu.sourcePath),
    );
  const prev = button(nav, "‹", () => move(Math.max(0, index - size)));
  const next = button(nav, "›", () =>
    move(Math.min(shown.length - 1, index + size)),
  );
  prev.title = t("上一页", "Previous page");
  next.title = t("下一页", "Next page");
  const list = add(panel, "div", "ns-source-list");
  function render() {
    list.replaceChildren();
    const start = Math.floor(index / size) * size;
    status.textContent = shown.length
      ? index + 1 + " / " + shown.length
      : t("没有匹配笔记", "No matching notes");
    prev.disabled = start === 0;
    next.disabled = start + size >= shown.length;
    for (const { file, name, aliases } of shown.slice(start, start + size)) {
      const b = button(list, "", () => choose(menu, file.path));
      add(b, "strong", "", name);
      if (aliases.length) add(b, "small", "", aliases.join(" · "));
      add(b, "span", "", file.path);
      b.title = file.path;
    }
    list.scrollTop = 0;
    menu.position();
    mark();
    panel.ownerDocument.defaultView.requestAnimationFrame(() => {
      if (menu.sourceInput === input) mark();
    });
  }
  function mark() {
    list.querySelector(".is-selected")?.classList.remove("is-selected");
    const el = list.children[index % size];
    if (!el) return;
    el.classList.add("is-selected");
    status.textContent = index + 1 + " / " + shown.length;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
    else if (
      el.offsetTop + el.offsetHeight >
      list.scrollTop + list.clientHeight
    )
      list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
  }
  function move(i) {
    if (!shown.length) return;
    const old = index;
    index = (i + shown.length) % shown.length;
    if (Math.floor(old / size) !== Math.floor(index / size)) render();
    else mark();
  }
  input.oninput = () => {
    shown = matches(notes, input.value);
    index = 0;
    render();
  };
  trackIME(input);
  input.onkeydown = (e) => {
    e.stopPropagation();
    if (e.defaultPrevented || imeKey(e)) return;
    if (e.key === "ArrowUp" && e.altKey) {
      e.preventDefault();
      back();
      return;
    }
    if (!only && e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      choose(menu, null);
      return;
    }
    if (!input.value && e.key === "ArrowLeft" && !e.shiftKey) {
      e.preventDefault();
      back();
      return;
    }
    if (
      ![
        "Escape",
        "ArrowDown",
        "ArrowUp",
        "Enter",
        "PageDown",
        "PageUp",
      ].includes(e.key)
    )
      return;
    e.preventDefault();
    if (e.key === "Escape") back();
    else if (e.key === "Enter") {
      if (shown[index]) choose(menu, shown[index].file.path);
    } else
      move(
        index +
          { ArrowDown: 1, ArrowUp: -1, PageDown: size, PageUp: -size }[e.key],
      );
  };
  input.onblur = () =>
    queueMicrotask(() => {
      if (menu.sourceInput === input && !menu.focused) menu.close(false);
    });
  input.focus({ preventScroll: true });
  render();
}
module.exports = { sourceBar, showSources, describe };
