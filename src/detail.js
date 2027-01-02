const { context, available, imeKey, cycle } = require("./keyboard");
const { t } = require("./language");

const { fitScale } = require("./preview");

const { openHotkeys, shortcutText } = require("./hotkeys");
const actions = {
  expand: ["展开素材", "Expand snippet"],
  fit: ["公式适宽", "Fit equation"],
  source: ["切换源码与渲染", "Toggle source"],
  smaller: ["缩小", "Zoom out"],
  larger: ["放大", "Zoom in"],
  reset: ["重置缩放", "Reset zoom"],
  back: ["返回上一层", "Go back one level"],
};
const { allowed } = require("./keyboard");
function modes(hasMath) {
  return hasMath ? ["rendered", "source", "fit"] : ["rendered", "source"];
}
function previewTitle(menu, key) {
  const plugin = menu.plugin?.modal?.hostPlugin ?? menu.plugin;
  const name = t(...actions[key]);
  if (!plugin?.manifest || !plugin.app) return name;
  return (
    name +
    " · " +
    (key === "back" ? "Esc · " : "") +
    shortcutText(plugin, "preview-" + key)
  );
}
function previewCommand(menu, key, checking) {
  if (
    !available(menu) ||
    !allowed(menu.plugin?.settings, key) ||
    context(menu) !== (key === "expand" ? "results" : "detail") ||
    menu.rows[menu.selected]?.type !== "entry"
  )
    return false;
  if (key === "expand") {
    if (
      menu.detail ||
      !menu.items.querySelector('.is-selected [data-action="expand"]')
    )
      return false;
    if (!checking && !menu.win?.event?.repeat) toggleDetail(menu);
    return true;
  }
  const button = menu.detail?.controls[key];
  if (!button || !button.isConnected || button.hidden || button.disabled)
    return false;
  if (!checking && !menu.win?.event?.repeat) {
    if (key === "source") menu.detail.flip();
    else button.click();
  }
  return true;
}
function registerPreviews(plugin) {
  for (const [key, labels] of Object.entries(actions))
    plugin.addCommand({
      id: "preview-" + key,
      name: t("预览 · ", "Preview · ") + t(...labels),
      checkCallback: (checking) =>
        previewCommand(plugin.currentMenu(false), key, checking),
    });
}

// Keep the rendered Markdown in its original row. Re-rendering would restart embeds.
function toggleDetail(menu, index = menu.selected) {
  if (menu.detail) {
    closeDetail(menu);
    return;
  }
  const row = menu.rows[index];
  if (
    !allowed(menu.plugin?.settings, "expand") ||
    row?.type !== "entry" ||
    menu.sourceInput
  )
    return;
  if (index !== menu.selected) menu.select(index);
  const origin = menu.deleteAction;
  menu.resetDelete();
  const pop = menu.popup,
    item = menu.items.children[index - menu.firstRendered];
  if (!item) return;
  const preview = item.querySelector(".note-snippet-preview");
  if (!preview) return;
  void menu.renderPreview(preview);
  const doc = pop.ownerDocument;
  const add = (parent, tag, cls, text) => {
    const node = doc.createElement(tag);
    node.className = cls;
    if (text != null) node.textContent = text;
    parent.append(node);
    return node;
  };
  const scroll = pop.scrollTop;
  const bar = add(pop, "div", "ns-detail-bar");
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", t("素材预览", "Snippet preview"));
  pop.prepend(bar);
  const handlers = new Map();
  bar.onclick = (e) => {
    e.stopPropagation();
    const b = e.target.closest("button");
    if (menu.detail === state && b && !b.disabled && !b.hidden)
      handlers.get(b)?.();
  };
  const button = (text, key, run, parent = bar) => {
    const title = actions[key] ? previewTitle(menu, key) : key;
    const b = add(parent, "button", "", text);
    if (actions[key]) state.controls[key] = b;
    b.type = "button";
    b.tabIndex = -1;
    b.title = title;
    b.setAttribute("aria-label", title);
    handlers.set(b, run);
    return b;
  };
  const raw = add(item, "pre", "ns-detail-code", row.body);
  raw.hidden = true;
  const meta = add(item, "div", "ns-detail-meta");
  const path = row.entry.path?.join(" / ");
  const paths = row.origins?.size > 1 ? [...row.origins] : [row.source.path];
  const line = [row.entry.alias, path].filter(Boolean).join(" · ");
  if (line) add(meta, "div", "ns-detail-label", line);
  add(meta, "div", "ns-detail-path", paths.join("\n"));
  const state = (menu.detail = {
    item,
    origin,
    mode: "rendered",
    controls: {},
    bar,
    meta,
    raw,
    scroll,
    left: preview.scrollLeft,
    top: preview.scrollTop,
  });
  pop.classList.add("ns-inspecting");
  item.classList.add("ns-inspected");
  preview.scrollTop = preview.scrollLeft = 0;
  button(t("← 返回", "← Back"), "back", () => closeDetail(menu));
  const views = add(bar, "div", "ns-views");
  views.setAttribute("role", "group");
  views.setAttribute("aria-label", t("Tab 切换预览模式", "Tab switches views"));
  add(views, "span", "ns-mode-hint", t("Tab 切换", "Tab to switch"));
  const tabs = {};
  const equations = () =>
    preview.querySelectorAll("mjx-container[display] > :is(mjx-math,svg)");
  let scale = 100,
    manual = 100,
    reset,
    minus,
    plus;
  const resize = (value) => {
    scale = Math.max(50, Math.min(200, value));
    item.style.setProperty("--ns-zoom", String(scale / 100));
    if (reset) {
      reset.textContent = scale + "%";
      reset.setAttribute("aria-label", reset.textContent + " · " + reset.title);
      minus.disabled = scale <= 50;
      plus.disabled = scale >= 200;
    }
  };
  const mark = (mode) => {
    state.mode = mode;
    for (const [id, b] of Object.entries(tabs))
      b.setAttribute("aria-pressed", String(id === mode));
    raw.hidden = mode !== "source";
    item.classList.toggle("ns-detail-raw", !raw.hidden);
  };
  function fit() {
    if (!equations().length) return false;
    mark("fit");
    let width = 0;
    for (const el of equations())
      width = Math.max(width, el.getBoundingClientRect().width);
    resize(fitScale(preview.clientWidth, width, scale));
    preview.scrollLeft = 0;
    for (const block of preview.querySelectorAll(".math-block"))
      block.scrollLeft = 0;
    return true;
  }
  function show(mode) {
    if (mode === "fit") {
      if (!fit()) return false;
    } else {
      mark(mode);
      resize(manual);
    }
    pop.scrollTop = 0;
    menu.position();
    return true;
  }
  for (const [id, label] of [
    ["rendered", t("渲染", "Rendered")],
    ["source", t("源码", "Source")],
    ["fit", t("适宽", "Fit")],
  ]) {
    const b = (tabs[id] = button(
      label,
      id === "rendered" ? label : id,
      () => show(id),
      views,
    ));
    b.dataset.mode = id;
    b.className = "ns-detail-mode";
  }
  mark("rendered");
  state.cycle = (back) =>
    show(cycle(modes(!tabs.fit.hidden), state.mode, back));
  state.fit = () => show("fit");
  state.flip = () => show(state.mode === "source" ? "rendered" : "source");
  const sync = () => {
    tabs.fit.hidden = !equations().length;
    if (state.mode === "fit" && !fit()) show("rendered");
  };
  const Observer = doc.defaultView.MutationObserver;
  if (Observer) {
    state.observer = new Observer(sync);
    state.observer.observe(preview, { childList: true, subtree: true });
  }
  sync();
  const Resize = doc.defaultView.ResizeObserver;
  if (Resize) {
    let lastWidth = preview.clientWidth;
    state.resizeObserver = new Resize(() => {
      if (preview.clientWidth === lastWidth) return;
      lastWidth = preview.clientWidth;
      if (menu.detail === state && state.mode === "fit" && lastWidth) fit();
    });
    state.resizeObserver.observe(preview);
  }
  if (allowed(menu.plugin.settings, "reset")) {
    const controls = add(bar, "div", "ns-detail-scale");
    const zoom = (delta) => {
      if (state.mode === "fit") mark("rendered");
      resize(delta ? scale + delta : 100);
      manual = scale;
      menu.position();
      state.zoomUsed = true;
    };
    minus = button("−", "smaller", () => zoom(-10), controls);
    reset = button("100%", "reset", () => zoom(0), controls);
    reset.setAttribute("aria-live", "polite");
    plus = button("+", "larger", () => zoom(10), controls);
    state.zoom = zoom;
  }
  const plugin = menu.plugin;
  if (plugin?.app?.setting?.openTabById && plugin.manifest) {
    const link = button("", t("设置预览快捷键", "Set preview hotkeys"), () => {
      const { Notice } = require("obsidian");
      const label = plugin.manifest.name + t(": 预览", ": Preview");
      try {
        plugin.app.setting.open();
        if (openHotkeys(plugin, null, label)) return;
      } catch {}
      new Notice(t("请在快捷键中搜索 ", "Search Hotkeys for ") + label);
    });
    link.className = "ns-preview-hotkeys";
    require("obsidian").setIcon(link, "keyboard");
  }
  button(t("插入", "Insert"), t("插入素材", "Insert snippet"), () => {
    if (menu.detail === state) void menu.accept();
  }).className = "mod-cta";

  pop.scrollTop = 0;
  menu.position();
}
function closeDetail(menu, restore = true) {
  const state = menu.detail;
  if (!state) return;
  menu.detail = null;
  const { item, bar, meta, raw, scroll, left, top } = state;
  state.observer?.disconnect();
  state.resizeObserver?.disconnect();
  bar.remove();
  meta.remove();
  raw.remove();
  item.classList.remove("ns-inspected", "ns-detail-raw");
  item.style.removeProperty("--ns-zoom");
  menu.popup?.classList.remove("ns-inspecting");
  if (restore && menu.popup) {
    const preview = item.querySelector(".note-snippet-preview");
    menu.position();
    // Restore the list before the action captures its own return position.
    menu.popup.scrollTop = scroll;
    if (
      state.origin?.button.isConnected &&
      menu.rows[menu.selected] === state.origin.row
    ) {
      menu.selectAction(state.origin.row, state.origin.button);
      menu.deleteAction.scroll = state.origin.scroll;
    }
    preview.scrollLeft = left;
    preview.scrollTop = top;
  }
}
function detailKey(menu, e) {
  if (
    menu.from === null ||
    menu.sourceInput ||
    e.defaultPrevented ||
    e.ctrlKey ||
    e.metaKey ||
    imeKey(e)
  )
    return false;
  const state = menu.detail;
  if (!state || e.altKey) return false;
  const key = e.key.toLowerCase();
  if (key === "tab") {
    if (!e.repeat) state.cycle(e.shiftKey);
    return true;
  }
  if (["arrowup", "arrowdown", "pageup", "pagedown"].includes(key)) {
    const step = key.startsWith("page")
      ? Math.max(35, menu.popup.clientHeight - state.bar.offsetHeight - 16)
      : 40;
    menu.popup.scrollTop += key.endsWith("down") ? step : -step;
    return true;
  }
  if (key === "escape" || key === "arrowleft") {
    if (!e.repeat) closeDetail(menu);
    return true;
  }
  // A detail keystroke must never reach selection, paging or an outer field.
  if (key === "enter" || key === " ") {
    const mode = menu.plugin.settings.confirmKey;
    const confirm = key === "enter" || (!e.shiftKey && mode !== "enter");
    if (confirm && !e.repeat) void menu.accept(e.key);
    return true;
  }
  return (
    key.length === 1 ||
    [
      "tab",
      "arrowleft",
      "arrowright",
      "arrowup",
      "arrowdown",
      "backspace",
      "delete",
      "home",
      "end",
      "pageup",
      "pagedown",
    ].includes(key)
  );
}
module.exports = {
  modes,
  allowed,
  toggleDetail,
  closeDetail,
  detailKey,
  actions,
  registerPreviews,
  previewTitle,
  previewCommand,
};
