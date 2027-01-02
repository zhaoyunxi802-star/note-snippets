// Never infer text or navigation from a physical key while the IME owns it.
// Listen only on the lifetime-bound form/focus target. A keydown can lose
// isComposing while the IME candidate picker is still active.
const active = new WeakSet(),
  watched = new WeakSet();
function trackIME(el) {
  if (watched.has(el)) return;
  watched.add(el);
  const end = () => active.delete(el);
  el.addEventListener("compositionstart", () => active.add(el), true);
  el.addEventListener("compositionend", end, true);
  el.addEventListener("blur", end, true);
}
function imeKey(e) {
  return (
    !!e &&
    (active.has(e.currentTarget) ||
      active.has(e.target) ||
      e.isComposing ||
      e.keyCode === 229 ||
      e.key === "Process" ||
      e.key === "Unidentified" ||
      e.key === "Dead")
  );
}

// Chromium may run the native command before our editor capture handler.
// Only inspect the current event in the editor's own window, never a stale key.
// Some older CM builds keep a started-but-empty composition across a real
// blur and mark the next plain document transaction as composing. Only ignore
// that orphan. A new DOM composition, 229 or isComposing always wins.
function editorComposing(menu) {
  return (
    menu.compositionActive ||
    (menu.view.composing &&
      !(menu.orphanedPreedit && menu.view.compositionStarted))
  );
}
function composing(menu, event = menu.win?.event) {
  return (
    editorComposing(menu) ||
    active.has(menu.pickTarget) ||
    (event?.type === "keydown" && imeKey(event))
  );
}
function context(menu) {
  if (menu.sourceInput) return "source";
  if (menu.detail) return "detail";
  if (menu.deleteAction) return "action";
  return menu.from == null ? "editor" : "results";
}
function formFocused(menu) {
  const el = menu?.view.dom?.ownerDocument?.activeElement;
  // The command palette can briefly retain focus when running a command.
  return (
    !el?.closest?.(".prompt") && !!el?.closest?.("input,textarea,select,.modal")
  );
}
function available(menu) {
  if (
    !menu?.popup?.isConnected ||
    menu.from == null ||
    !menu.focused ||
    menu.destroyed ||
    menu.deleteAction ||
    menu.deleting ||
    menu.saving ||
    composing(menu)
  )
    return false;
  const { selection, readOnly } = menu.view.state;
  return !readOnly && selection.main.empty && selection.ranges.length === 1;
}
const rowActions = {
  edit: ["编辑当前素材或分组", "Edit current snippet or group"],
  bind: ["为当前素材绑键", "Bind a key to current snippet"],
};
// Action order is shared by the row menu, touch targets and keyboard navigation.
function resultActions(plugin, row, profile) {
  const list = [];
  const preview = row.type === "entry" && plugin.settings.allowPreview;
  if (row.origins?.size > 1) return preview ? ["expand", "origin"] : ["origin"];
  const editable =
    plugin.canDelete?.(row) ||
    (row.type === "heading" && row.heading && plugin.writable?.(row.source));
  if (editable) list.push("edit");
  if (preview) list.push("expand");
  if (editable) list.push("delete");
  if (row.entry?.localId && plugin.canPromote?.(row) !== false)
    list.push("promote");
  if (
    plugin.settings.showBind &&
    require("./features").enabled(plugin.settings, "custom") &&
    !plugin.modal &&
    row.type === "entry" &&
    row.entry?.key &&
    !row.entry.localId &&
    !row.origins &&
    profile.sort !== "fixed"
  )
    list.push("bind");
  return list;
}
function cycle(items, current, back) {
  const i = items.indexOf(current);
  return items[(i + items.length + (back ? -1 : 1)) % items.length];
}
function rowCommand(menu, action, checking) {
  if (
    !available(menu) ||
    context(menu) !== "results" ||
    menu.locating ||
    !Object.hasOwn(rowActions, action)
  )
    return false;
  const row = menu.rows[menu.selected];
  if (!row || row.origins?.size > 1) return false;
  // Rendering already enforces permissions, fixed profiles and module flags.
  const button = menu.items?.children[
    menu.selected - menu.firstRendered
  ]?.querySelector('button[data-action="' + action + '"]');
  if (!button || button.disabled || button.hidden) return false;
  if (!checking && !menu.win?.event?.repeat) void menu.runAction(row, action);
  return true;
}
function registerRowActions(plugin, t) {
  for (const [action, labels] of Object.entries(rowActions))
    plugin.addCommand({
      id: "candidate-" + action,
      name: t("候选 · ", "Result · ") + t(...labels),
      checkCallback: (checking) =>
        rowCommand(plugin.currentMenu(false), action, checking),
    });
}
const zoomKeys = ["smaller", "larger", "reset"];
function allowed(settings, key) {
  return (
    settings?.allowPreview === true &&
    (!zoomKeys.includes(key) || settings.manualZoom === true)
  );
}
module.exports = {
  allowed,
  resultActions,
  cycle,
  formFocused,
  trackIME,
  imeKey,
  editorComposing,
  composing,
  context,
  available,
  rowActions,
  rowCommand,
  registerRowActions,
};
