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
function openHotkeys(plugin, command, filter) {
  const { setting, commands } = plugin.app;
  if (!setting?.openTabById) return false;
  const name =
    filter || commands?.commands?.[command]?.name || plugin.manifest.name;
  const target =
    setting.openTabById("hotkeys") ||
    setting.settingTabs?.find((tab) => tab.id === "hotkeys");
  if (!target?.setQuery) return false;
  target.setQuery(name);
  target.searchComponent?.setValue?.(name);
  return true;
}
// Local layers are disjoint. Obsidian 1.16.2 still resolves a duplicated
// native shortcut to a single command, even if its checkCallback returns false.
function scope(id, prefix) {
  if (!id.startsWith(prefix)) return;
  const command = id.slice(prefix.length);
  if (command.startsWith("candidate-") || command === "preview-expand")
    return "results";
  if (command.startsWith("preview-")) return "detail";
  if (["next-field", "previous-field"].includes(command)) return "fields";
  if (
    ["search-snippets", "browse-snippet-headings"].includes(command) ||
    command.startsWith("profile-")
  )
    return "entry";
}
function overlaps(a, b) {
  return (
    !a ||
    !b ||
    a === b ||
    ([a, b].includes("entry") && ![a, b].includes("detail"))
  );
}
function commandConflicts(
  plugin,
  mac = false,
  t = (zh) => zh,
  nativeOnly = [],
) {
  const prefix = plugin.manifest.id + ":",
    groups = new Map();
  for (const [id, c] of Object.entries(plugin.app.commands?.commands || {})) {
    for (const binding of readBindings(plugin.app, id) || []) {
      if (!binding?.key && !binding?.code) continue;
      if (
        id.startsWith(prefix + "preview-") &&
        plugin.settings &&
        !require("./keyboard").allowed(
          plugin.settings,
          id.slice((prefix + "preview-").length),
        )
      )
        continue;
      if (
        id === prefix + "candidate-bind" &&
        plugin.settings &&
        (!plugin.settings.showBind ||
          !require("./features").enabled(plugin.settings, "custom"))
      )
        continue;
      const key = label({ ...binding, modifiers: [] }, mac).toUpperCase();
      const mods = [
        ...new Set(
          (binding.modifiers || []).map((m) =>
            m === "Mod" ? (mac ? "Meta" : "Ctrl") : m,
          ),
        ),
      ].sort();
      const code = JSON.stringify([mods, key]);
      if (!groups.has(code))
        groups.set(code, {
          label: label(binding, mac),
          commands: [],
          owners: [],
        });
      const group = groups.get(code);
      const layer = scope(id, prefix);
      if (
        layer &&
        plugin.settings &&
        (!mods.length ||
          (mods.length === 1 && mods[0] === "Shift" && key === "SPACE"))
      ) {
        for (const name of require("./conflicts").localOwners(
          plugin.settings,
          layer,
          key,
          !!mods.length,
          t,
        ))
          if (!group.owners.includes(name)) group.owners.push(name);
      }
      if (!group.commands.some((x) => x.id === id))
        group.commands.push({ id, name: c.name || id });
    }
  }
  return [...groups.values()].filter((g) => {
    if (g.owners.length) return true;
    if (
      g.commands.length < 2 ||
      !g.commands.some((c) => c.id.startsWith(prefix))
    )
      return false;
    if (
      g.commands.some((c, i) =>
        g.commands
          .slice(i + 1)
          .some((other) =>
            overlaps(scope(c.id, prefix), scope(other.id, prefix)),
          ),
      )
    )
      return true;
    nativeOnly.push(g);
    return false;
  });
}
function showHotkeyConflicts(plugin, el) {
  const { Platform, Notice } = require("obsidian"),
    { t } = require("./language");
  const nativeOnly = [];
  const groups = commandConflicts(
    plugin,
    Platform?.isMacOS || Platform?.isIosApp,
    t,
    nativeOnly,
  );
  for (const [items, title] of [
    [groups, t("快捷键冲突", "Hotkey conflicts")],
    [
      nativeOnly,
      t(
        "原生重复绑定 · 不同界面的命令共用一个快捷键，Obsidian 可能只响应第一项。建议分开设置。",
        "Duplicate native hotkeys · Even across views, Obsidian may run only the first command. Assign different keys.",
      ),
    ],
  ]) {
    if (!items.length) continue;
    const panel = el.createDiv({ cls: "ns-hotkey-conflicts" });
    panel.createEl("strong", {
      text: title + (items === groups ? " · " + groups.length : ""),
    });
    for (const group of items) {
      const box = panel.createDiv();
      box.createEl("kbd", { text: group.label });
      for (const owner of group.owners) box.createSpan({ text: owner + " · " });
      for (const c of group.commands) {
        const b = box.createEl("button", {
          text: c.name + " ↗",
          attr: { type: "button" },
        });
        b.onclick = () => {
          try {
            if (openHotkeys(plugin, c.id)) return;
          } catch {}
          new Notice(
            t("请在快捷键设置中搜索 ", "Search in Hotkeys for ") + c.name,
          );
        };
      }
    }
  }
}
function shortcutText(plugin, id) {
  const { Platform } = require("obsidian");
  const { t } = require("./language");
  return (
    describeShortcut(
      plugin,
      id,
      Platform?.isMacOS || Platform?.isIosApp,
    ).captions.join(" / ") || t("未设置", "Unassigned")
  );
}
function shortcutButton(plugin, setting, id) {
  const { Platform, Notice } = require("obsidian"),
    { t } = require("./language");
  const { command, captions } = describeShortcut(
    plugin,
    id,
    Platform?.isMacOS || Platform?.isIosApp,
  );
  const text = captions[0] || t("未设置", "Unassigned");
  setting.settingEl.dataset.command = command;
  setting.settingEl.addClass("ns-shortcut-line");
  setting.addButton((b) => {
    b.buttonEl.classList.add("ns-hotkey-link");
    b.setButtonText(
      text + (captions.length > 1 ? " +" + (captions.length - 1) : "") + " ↗",
    );
    b.buttonEl.title =
      captions.join(" / ") ||
      t("在 Obsidian 快捷键设置中修改", "Edit in Obsidian hotkeys");
    b.buttonEl.setAttribute(
      "aria-label",
      (plugin.app.commands?.commands?.[command]?.name || id) +
        " · " +
        b.buttonEl.title,
    );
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
  commandConflicts,
  showHotkeyConflicts,
  unusedBindings,
  clearUnused,
  showUnused,
  shortcutButton,
  shortcutText,
  readBindings,
  label,
  describeShortcut,
  openHotkeys,
};
