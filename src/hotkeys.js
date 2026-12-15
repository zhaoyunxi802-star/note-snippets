// Obsidian owns these bindings. Do not cache them or copy them into data.json.
function readBindings(app, command) {
  const h = app.hotkeyManager;
  if (typeof h?.getHotkeys !== "function") return null;
  try {
    const keys = h.getHotkeys(command) ?? h.getDefaultHotkeys?.(command) ?? [];
    return Array.isArray(keys) ? keys : null;
  } catch {
    return null;
  }
}
function label(binding, mac = false) {
  const mods = {
    Mod: mac ? "⌘" : "Ctrl",
    Ctrl: mac ? "⌃" : "Ctrl",
    Meta: mac ? "⌘" : "Meta",
    Alt: mac ? "⌥" : "Alt",
    Shift: mac ? "⇧" : "Shift",
  };
  const key = binding.key || binding.code || "";
  const main =
    key === " "
      ? "Space"
      : key.length === 1
        ? key.toUpperCase()
        : key.replace(/^(?:Key(?=[A-Z]$)|Digit(?=\d$))/, "");
  return [...(binding.modifiers || []).map((m) => mods[m] || m), main]
    .filter(Boolean)
    .join(mac ? "" : " + ");
}
function describeShortcut(plugin, id, mac = false) {
  const command = plugin.manifest.id + ":" + id;
  const captions =
    readBindings(plugin.app, command)?.map((k) => label(k, mac)) || [];
  return { command, captions };
}
function openHotkeys(plugin, command) {
  const { setting, commands } = plugin.app;
  if (!setting?.openTabById) return false;
  const name = commands?.commands?.[command]?.name || plugin.manifest.name;
  const target =
    setting.openTabById("hotkeys") ||
    setting.settingTabs?.find((tab) => tab.id === "hotkeys");
  if (!target?.setQuery) return false;
  target.setQuery(name);
  target.searchComponent?.setValue?.(name);
  return true;
}
function shortcutButton(plugin, setting, id) {
  const { Platform, Notice } = require("obsidian"),
    { t } = require("./language");
  const { command, captions } = describeShortcut(
    plugin,
    id,
    Platform?.isMacOS || Platform?.isIosApp,
  );
  const text = captions[0] || t("设置快捷键", "Set hotkey");
  setting.settingEl.dataset.command = command;
  setting.settingEl.addClass("ns-shortcut-line");
  setting.addButton((b) => {
    b.setButtonText(
      text + (captions.length > 1 ? " +" + (captions.length - 1) : "") + " ↗",
    );
    b.buttonEl.title =
      captions.join(" / ") ||
      t("在 Obsidian 快捷键设置中修改", "Edit in Obsidian hotkeys");
    b.onClick(() => {
      try {
        if (openHotkeys(plugin, command)) return;
      } catch {}
      new Notice(
        t("请在设置 → 快捷键中搜索 ", "In Settings → Hotkeys search for ") +
          plugin.manifest.name,
      );
    });
  });
}
module.exports = {
  shortcutButton,
  readBindings,
  label,
  describeShortcut,
  openHotkeys,
};
