const { imeKey, trackIME } = require("./keyboard");
const { Modal } = require("obsidian");
const { t } = require("./language");
const { validTriggers } = require("./config");
const { keysFor, keyError, baseKeys } = require("./profiles");
function bindSlot(plugin, entry, profileId, letter, trigger) {
  const s = plugin.settings;
  const existing = s.profiles.find((x) => x.id === profileId);
  if (
    !require("./features").enabled(s, "custom") ||
    !entry.key ||
    entry.localId ||
    plugin.index.entries.filter((e) => e.key === entry.key).length !== 1
  )
    throw Error(
      t(
        "素材已变化或有重名条目。请先确认来源。",
        "Check that the item still exists and is unique.",
      ),
    );
  if (
    profileId &&
    (!existing ||
      existing.sort !== "fixed" ||
      existing.source !== "all" ||
      existing.enabled === false)
  )
    throw Error(t("方案已变化，请重试", "Profile changed. Try again."));
  const draft = existing
    ? { ...existing, slots: [...(existing.slots || [])] }
    : {
        id: crypto.randomUUID(),
        name: t("快捷收藏", "Quick favorites"),
        mode: "pick",
        sort: "fixed",
        source: "all",
        enabled: true,
        trigger,
        keys: { ...baseKeys, direct: "" },
        slots: [],
      };
  if (!existing) {
    let i = 1;
    const title = draft.name;
    while (s.profiles.some((p) => p.name === draft.name))
      draft.name = title + " " + ++i;
  }
  if (!/^[a-z0-9]$/.test(letter))
    throw Error(t("请填一个英文字母或数字", "Choose one letter or digit."));
  const keys = keysFor(s, draft);
  let pos = keys.direct.toLowerCase().indexOf(letter);
  if (pos < 0) {
    pos = keys.direct.length;
    keys.direct += letter;
    if (keyError(keys))
      throw Error(
        require("./conflicts").keyMessage(keys, t) ||
          t("按键冲突或面板已满", "Conflicting key or full panel."),
      );
  }
  if (draft.slots[pos] && draft.slots[pos] !== entry.key)
    throw Error(
      t("该位置已经有素材，请换一个键", "Slot occupied. Choose another key."),
    );
  draft.keys = keys;
  draft.slots[pos] = entry.key;
  const next = {
    ...s,
    profiles: existing
      ? s.profiles.map((p) => (p.id === profileId ? draft : p))
      : [...s.profiles, draft],
  };
  validTriggers(next, plugin.otherSettings?.());
  return next;
}
class BindModal extends Modal {
  constructor(plugin, entry, done) {
    super(plugin.app);
    Object.assign(this, { plugin, entry, done });
  }
  onOpen() {
    const el = this.contentEl;
    this.modalEl.addClass("ns-review-dialog");
    this.modalEl.addClass("ns-bind-dialog");
    el.addClass("ns-settings");
    this.setTitle(t("绑定固定键位", "Bind a fixed key"));
    el.createDiv({ cls: "ns-bind-entry", text: this.entry.body.slice(0, 100) });
    const list = this.plugin.settings.profiles.filter(
      (p) =>
        p.source === "all" &&
        p.sort === "fixed" &&
        p.mode === "pick" &&
        p.enabled !== false,
    );
    function field(title, tag) {
      const label = el.createEl("label", { cls: "ns-bind-field" });
      label.createSpan({ text: title });
      return label.createEl(tag);
    }
    const compact = !!this.plugin.settings.compactEditor;
    const key = field(t("绑定键", "Key"), "input");
    key.dataset.slot = "";
    key.autocomplete = "off";
    key.spellcheck = false;
    if (!compact) key.maxLength = 1;
    const profile = field(t("固定面板", "Panel"), "select");
    for (const p of list)
      profile.createEl("option", { text: p.name, attr: { value: p.id } });
    profile.createEl("option", {
      text: t("新建快捷收藏", "New quick favorites"),
      attr: { value: "" },
    });
    const trigger = field(t("面板触发符", "Panel trigger"), "input");
    const shortcut = el.createDiv({ cls: "ns-bind-shortcuts" });
    for (const [code, name] of [
      ["↑ ↓", t("换面板", "Panel")],
      ["Enter", t("保存", "Save")],
      ["Esc", t("取消", "Cancel")],
    ]) {
      shortcut.createEl("kbd", { text: code });
      shortcut.createSpan({ text: name });
    }
    const summary = el.createDiv({
      cls: "ns-bind-summary",
      attr: { "aria-live": "polite" },
    });
    const msg = el.createDiv({ cls: "ns-bind-msg", attr: { role: "alert" } });
    const actions = el.createDiv({ cls: "ns-tools ns-review-actions" });
    const cancel = actions.createEl("button", { text: t("取消", "Cancel") });
    const save = actions.createEl("button", {
      cls: "mod-cta",
      text: t("绑定", "Bind"),
    });
    const defaultTrigger =
      [";;", "@@", "::", "!!", ".."].find(
        (v) =>
          !require("./profiles").triggerConflict(this.plugin.settings, {
            trigger: v,
          }),
      ) || "";
    let newTrigger = defaultTrigger;
    const read = () => {
      const text = key.value.trim();
      const parts =
        compact && !profile.value
          ? text.match(/^(\S+)\s+([A-Za-z0-9])$/)
          : null;
      return {
        letter: (parts ? parts[2] : text).toLowerCase(),
        prefix: parts ? parts[1] : trigger.value.trim(),
      };
    };
    const preview = () => {
      const { letter, prefix } = read();
      const seq =
        (prefix && this.plugin.settings.characterTriggers !== false
          ? prefix
          : t("命令 → ", "Command → ")) + (letter || "…");
      const p = list.find((p) => p.id === profile.value);
      const keys = p ? keysFor(this.plugin.settings, p).direct : "";
      const used = [...keys].filter((_, i) => p.slots?.[i]);
      summary.setText(
        t("插入时输入 ", "Insert with ") +
          seq +
          (used.length ? t(" · 已占用 ", " · Occupied ") + used.join(" ") : ""),
      );
      msg.setText("");
    };
    const update = () => {
      const p = list.find((p) => p.id === profile.value);
      trigger.disabled = !!p;
      trigger.value = p ? p.trigger : newTrigger;
      trigger.parentElement.hidden = compact || !!p;
      key.placeholder =
        compact && !p
          ? t("字母，或触发符 空格 字母", "Key or trigger space key")
          : t("一个字母或数字", "One letter or digit");
      if (!compact || p) key.value = key.value.trim().split(/\s+/).pop();
      preview();
    };
    trigger.oninput = () => {
      newTrigger = trigger.value;
      preview();
    };
    profile.onchange = update;
    key.oninput = preview;
    update();
    cancel.onclick = () => this.close();
    save.onclick = async () => {
      if (save.disabled) return;
      try {
        save.disabled = true;
        const { letter, prefix } = read();
        const next = bindSlot(
          this.plugin,
          this.entry,
          profile.value,
          letter,
          prefix,
        );
        await this.plugin.replaceConfig(next);
        this.close();
        this.done();
      } catch (e) {
        msg.setText(e.message);
        save.disabled = false;
        key.focus();
        key.select();
      }
    };
    trackIME(el);
    el.onkeydown = (e) => {
      if (e.defaultPrevented || imeKey(e)) return;
      if (
        e.target === key &&
        ["ArrowDown", "ArrowUp"].includes(e.key) &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        e.preventDefault();
        e.stopPropagation();
        const n = profile.options.length;
        profile.selectedIndex =
          (profile.selectedIndex + n + (e.key === "ArrowDown" ? 1 : -1)) % n;
        update();
        key.select();
        return;
      }
      if (
        e.key === "Enter" &&
        (e.target === key || e.target === trigger || e.ctrlKey || e.metaKey)
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) save.click();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    };
    require("./focus-field").focusField(key);
  }
}
module.exports = { BindModal, bindSlot };
