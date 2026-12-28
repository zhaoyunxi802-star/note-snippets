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
// Only generated profile IDs qualify. Disabled profiles and built-ins still own their keys.
function unusedBindings(plugin) {
  const manager = plugin.app.hotkeyManager;
  const keys = manager?.customKeys;
  if (!keys || typeof keys !== "object") return [];
  const prefix = plugin.manifest.id + ":profile-";
  const known = new Set(plugin.settings.profiles.map((p) => p.id));
  return Object.entries(keys)
    .filter(([id, list]) => {
      const key = id.slice(prefix.length);
      return (
        id.startsWith(prefix) &&
        /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(key) &&
        !known.has(key) &&
        !plugin.app.commands?.commands?.[id] &&
        Array.isArray(list) &&
        list.length &&
        list.every((b) => b && Array.isArray(b.modifiers))
      );
    })
    .map(([id, list]) => ({ id, snapshot: JSON.stringify(list), list }));
}
async function clearUnused(plugin, item) {
  const h = plugin.app.hotkeyManager;
  if (
    !unusedBindings(plugin).some(
      (x) => x.id === item.id && x.snapshot === item.snapshot,
    ) ||
    !["removeHotkeys", "setHotkeys", "save"].every(
      (k) => typeof h[k] === "function",
    )
  )
    return false;
  const old = JSON.parse(item.snapshot);
  try {
    h.removeHotkeys(item.id);
    await h.save();
    return !h.customKeys[item.id]?.length;
  } catch (error) {
    if (!h.customKeys[item.id]?.length) h.setHotkeys(item.id, old);
    throw error;
  }
}
function showUnused(tab, el) {
  const { Setting, Platform, Notice } = require("obsidian"),
    { t } = require("./language");
  const plugin = tab.plugin;
  for (const item of unusedBindings(plugin)) {
    let confirm = false;
    const captions = item.list.map((k) =>
      label(k, Platform?.isMacOS || Platform?.isIosApp),
    );
    new Setting(el)
      .setName(t("失效快捷键 · ", "Unused hotkey · ") + captions.join(" / "))
      .setDesc(
        t(
          "对应的自定义方案已不存在。仅清除此方案的绑定。",
          "This profile no longer exists. Clear only its bindings.",
        ),
      )
      .addButton((b) =>
        b.setButtonText(t("清理", "Clear")).onClick(async () => {
          if (!confirm) {
            confirm = true;
            b.setWarning().setButtonText(t("确认清理", "Confirm removal"));
            return;
          }
          b.setDisabled(true);
          try {
            if (!(await clearUnused(plugin, item)))
              new Notice(
                t(
                  "配置已变化或当前版本不支持清理。",
                  "Settings changed or removal is unavailable.",
                ),
              );
          } catch {
            new Notice(t("快捷键保存失败", "Could not save hotkeys"));
          }
          tab.display();
        }),
      );
  }
}
module.exports = {
  unusedBindings,
  clearUnused,
  showUnused,
  shortcutButton,
  readBindings,
  label,
  describeShortcut,
  openHotkeys,
};
