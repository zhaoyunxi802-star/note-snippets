// Obsidian may focus the dialog or its CTA just after onOpen. Reassert
// the input once the dialog is mounted, without overriding a user's next move.
function focusField(field) {
  const doc = field.ownerDocument,
    win = doc.defaultView;
  const root = field.closest(".modal") || field.parentElement;
  let touched = false;
  const touch = () => {
    touched = true;
  };
  root.addEventListener("pointerdown", touch, true);
  root.addEventListener("keydown", touch, true);
  const apply = () => {
    if (
      !touched &&
      field.isConnected &&
      doc.activeElement !== field &&
      (!doc.activeElement?.closest(".modal") ||
        root.contains(doc.activeElement))
    )
      field.focus({ preventScroll: true });
  };
  field.autofocus = true;
  apply();
  queueMicrotask(apply);
  win.requestAnimationFrame(() => {
    apply();
    win.requestAnimationFrame(() => {
      apply();
      root.removeEventListener("pointerdown", touch, true);
      root.removeEventListener("keydown", touch, true);
    });
  });
}
module.exports = { focusField };
