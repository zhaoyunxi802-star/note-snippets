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
function listCommands(plugin) {
  const s = plugin.settings;
  const rows = plugin.bindings().map(([id, zh, en]) => ({ id, zh, en }));
  rows.push(
    { id: "start-tutorial", zh: "开始入门练习", en: "Start guided practice" },
    {
      id: "capture-local",
      zh: "收录选区到本篇或本白板",
      en: "Save selection to current note or canvas",
      advanced: !s.advanced,
    },
  );
  for (const profile of s.profiles) {
    if (s.advanced && profile.enabled !== false) continue;
    rows.push({
      id: "profile-" + profile.id,
      zh: profile.name,
      en: profile.name,
      disabled: true,
      advanced: !s.advanced,
    });
  }
  return rows.map((row) => {
    const command = plugin.manifest.id + ":" + row.id;
    return { ...row, command, bindings: readBindings(plugin.app, command) };
  });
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
module.exports = { readBindings, label, listCommands, openHotkeys };
