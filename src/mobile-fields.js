const { t } = require("./language");

// The native toolbar lives outside the document. Web toolbars can take focus
// on pointerdown, so provide the same actions beside the cursor there.
function showMobileFields(menu) {
  const { trail, view, popupHost: host } = menu;
  const doc = host.ownerDocument;
  const native = doc.body.classList.contains("has-native-chrome");
  const rect =
    trail.active &&
    menu.from === null &&
    menu.focused &&
    menu.plugin.settings.showHints !== false &&
    view.coordsAtPos(menu.head);
  if (!rect || menu.destroyed || trail.i >= trail.fieldCount) {
    menu.fieldTip?.remove();
    return;
  }
  let tip = menu.fieldTip;
  if (
    !tip?.isConnected ||
    tip.ownerDocument !== doc ||
    tip.classList.contains("ns-field-actions") === native
  ) {
    tip?.remove();
    tip = menu.fieldTip = doc.createElement("div");
    tip.className = "ns-field-tip";
    const count = doc.createElement("span");
    count.setAttribute("role", "status");
    tip.append(count);
    if (!native) {
      tip.classList.add("ns-field-actions");
      tip.setAttribute("role", "group");
      tip.setAttribute("aria-label", t("填写占位符", "Fill placeholders"));
      for (const back of [true, false]) {
        const button = doc.createElement("button");
        button.type = "button";
        button.tabIndex = -1;
        button.addEventListener("pointerdown", (e) => e.preventDefault());
        button.addEventListener("mousedown", (e) => e.preventDefault());
        button.onclick = () => {
          if (menu.fieldTip === tip && tip.isConnected && menu.focused)
            menu.stepField(back, true);
        };
        if (back) tip.prepend(button);
        else tip.append(button);
      }
    }
    host.append(tip);
  }
  const count = tip.querySelector("span");
  const position = trail.i + 1 + " / " + trail.fieldCount;
  if (count.textContent !== position) count.textContent = position;
  if (!native) {
    const prev = tip.firstElementChild,
      next = tip.lastElementChild;
    prev.textContent = t("上一处", "Back");
    next.textContent =
      trail.i + 1 === trail.fieldCount
        ? t("完成", "Done")
        : t("下一处", "Next");
    prev.disabled = !menu.canStepField(true);
    next.disabled = !menu.canStepField(false);
  }
  const win = doc.defaultView,
    viewport = win.visualViewport;
  const x = viewport?.offsetLeft ?? 0,
    y = viewport?.offsetTop ?? 0;
  const right = x + (viewport?.width ?? win.innerWidth),
    bottom = y + (viewport?.height ?? win.innerHeight);
  const r = menu.hostRect(rect);
  const height = tip.offsetHeight,
    width = tip.offsetWidth;
  // Mobile pane headers float over the editor, even when the scroller
  // starts at y=0. Keep the first line's controls off the navigation buttons.
  const header = (menu.canvasFrame ?? view.dom)
    ?.closest?.(".workspace-leaf-content")
    ?.querySelector(":scope > .view-header")
    ?.getBoundingClientRect();
  const top = Math.max(y, header?.bottom ?? y);
  const above = r.top - height - 8;
  tip.style.left =
    Math.max(x + 4, Math.min(right - width - 4, r.left - width / 2)) + "px";
  tip.style.top =
    Math.max(
      y + 4,
      Math.min(bottom - height - 4, above >= top + 4 ? above : r.bottom + 8),
    ) + "px";
  tip.style.visibility =
    r.top > bottom || r.bottom < y || r.left < x || r.left > right
      ? "hidden"
      : "visible";
}
module.exports = { showMobileFields };
