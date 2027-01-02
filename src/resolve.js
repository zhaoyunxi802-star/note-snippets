const { imeKey, trackIME } = require("./keyboard");
const { Modal, Notice } = require("obsidian");
const { t } = require("./language");
const { triggerRows, triggerPairs } = require("./conflicts");
const { validTriggers } = require("./config");
const { fold } = require("./triggers");
function editConflict(tab, proposal, afterSave) {
  const plugin = tab.plugin,
    current = plugin.settings;
  const pairs = triggerPairs(proposal, plugin.otherSettings());
  if (!pairs.length) return false;
  const original = new Map(triggerRows(current).map((r) => [r.key, r.value]));
  const draft = {
    ...proposal,
    profiles: proposal.profiles.map((p) => ({ ...p })),
  };
  const snapshot = JSON.stringify(triggerRows(current));
  class Resolve extends Modal {
    onClose() {
      this.contentEl.empty();
    }
    onOpen() {
      this.setTitle(t("解决按键冲突", "Resolve conflicts"));
      const el = this.contentEl;
      el.addClass("ns-resolve");
      el.createEl("p", {
        text: t(
          "直接修改任一项，或清空以停用该字符。保存前不会改动配置。",
          "Edit either field or clear a character to disable it. Changes apply only on save.",
        ),
      });
      const inputs = new Map();
      const status = el.createDiv({
        cls: "ns-conflict-message",
        attr: { role: "status" },
      });
      const list = el.createDiv();
      const foot = el.createDiv({ cls: "ns-update-actions" });
      const button = (host, text, fn) => {
        const b = host.createEl("button", { text, attr: { type: "button" } });
        b.onclick = fn;
        return b;
      };
      button(foot, t("取消", "Cancel"), () => this.close());
      const save = button(foot, t("保存修改", "Save changes"), async () => {
        if (!refresh()) return;
        if (
          plugin.settings !== current ||
          snapshot !== JSON.stringify(triggerRows(current))
        ) {
          new Notice(
            t(
              "设置已改变，请重新打开。",
              "Settings changed. Reopen the dialog.",
            ),
          );
          return;
        }
        save.disabled = true;
        try {
          const next = {
            ...current,
            dualTriggers: draft.dualTriggers,
            profiles: draft.profiles,
          };
          for (const row of triggerRows(draft))
            if (!row.key.startsWith("profile:")) next[row.key] = row.value;
          await plugin.replaceConfig(next);
          this.close();
          afterSave?.();
          tab.display();
        } catch (e) {
          save.disabled = false;
          new Notice(e.message);
        }
      });
      save.addClass("mod-cta");
      const show = (row) => {
        const id = (row.external ? "other:" : "") + row.key;
        if (inputs.has(id)) return;
        const holder = list.createDiv({ cls: "ns-conflict-field" });
        const name =
          (row.external ? t("另一版本 · ", "Other version · ") : "") +
          t(...row.name);
        holder.createSpan({ text: name });
        const input = holder.createEl("input", {
          attr: { type: "text", "aria-label": name, spellcheck: "false" },
        });
        input.value = row.value;
        inputs.set(id, input);
        if (row.external) {
          input.readOnly = true;
          return;
        }
        const set = (value) => {
          if (row.key.startsWith("profile:"))
            draft.profiles.find((p) => "profile:" + p.id === row.key).trigger =
              value;
          else draft[row.key] = value;
          refresh();
        };
        input.oninput = () => set(input.value);
        const old = original.get(row.key) || "";
        if (old !== row.value)
          button(holder, t("恢复", "Undo"), () => {
            input.value = old;
            set(old);
          });
        if (row.key !== "aliasSeparator")
          button(holder, t("清空", "Clear"), () => {
            input.value = "";
            set("");
            input.focus();
          });
      };
      const refresh = () => {
        const conflicts = triggerPairs(draft, plugin.otherSettings());
        const ids = new Set();
        for (const pair of conflicts)
          for (const row of pair) {
            show(row);
            ids.add((row.external ? "other:" : "") + row.key);
          }
        for (const [id, input] of inputs)
          input.setAttribute("aria-invalid", String(ids.has(id)));
        let msg = conflicts
          .map((pair) =>
            pair
              .map(
                (r) =>
                  (r.external ? t("另一版本 · ", "Other version · ") : "") +
                  t(...r.name) +
                  "「" +
                  r.value +
                  "」",
              )
              .join(" ↔ "),
          )
          .join("\n");
        try {
          validTriggers(draft, plugin.otherSettings());
          for (const k of ["pagePrev", "pageNext"]) {
            const x = draft[k];
            if (
              x &&
              (!/^\S$/u.test(x) ||
                ["/", draft.aliasSeparator].some(
                  (v) =>
                    fold(x, draft.dualTriggers) === fold(v, draft.dualTriggers),
                ))
            ) {
              show(triggerRows(draft).find((row) => row.key === k));
              throw Error(
                t(
                  "翻页键须为单个字符，不能使用路径或别名分隔符。",
                  "Choose one page character other than a path or alias separator.",
                ),
              );
            }
          }
        } catch (e) {
          msg ||= e.message;
        }
        save.disabled = !!msg;
        status.setText(
          msg || t("已解决，保存后生效。", "Resolved. Save to apply."),
        );
        status.classList.toggle("is-ok", !msg);
        return !msg;
      };
      for (const row of triggerRows(draft))
        if (original.get(row.key) !== row.value) show(row);
      refresh();
      trackIME(el);
      el.onkeydown = (e) => {
        if (
          e.key === "Enter" &&
          !e.defaultPrevented &&
          !imeKey(e) &&
          !e.repeat &&
          e.target.tagName === "INPUT"
        ) {
          e.preventDefault();
          if (!save.disabled) save.click();
        }
      };
    }
  }
  new Resolve(plugin.app).open();
  return true;
}
module.exports = { editConflict };
