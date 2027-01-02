const { t } = require("./language");
const { lessons, matrix, integral, fraction } = require("./lessons");
const { expand } = require("./format");
const { keysFor, keyError, baseKeys } = require("./profiles");
const { enabled, changeBase } = require("./features");
const { validTriggers } = require("./config");
const { button } = require("./settings-view");

function restore(m) {
  if (!m.hostPlugin) return;
  const s = m.hostPlugin.settings,
    id = m.topic,
    lab = m.session;
  const i = (m.stage = Math.min(
    s.progress.steps[id || "basic"] || 0,
    m.steps.length - 1,
  ));
  if (!id) {
    if (i >= 2)
      lab.saveEntry({
        path: [],
        term: "\\subsetneq",
        alias: t("真子集", "subset"),
      });
    if (i >= 3)
      lab.saveEntry({
        path: [t("集合", "Sets"), t("关系", "Relations")],
        pathAliases: ["", t("】", "]")],
        term: "\\in",
        alias: t("属于", "member"),
      });
  } else if (i) {
    if (id === "local" || id === "canvas") {
      if (i === 1)
        lab.changeLocal(
          { path: id === "local" ? "A.md" : "Demo.canvas" },
          null,
          { term: "\\theta", alias: "th" },
        );
      else lab.saveEntry({ path: [], term: "\\theta", alias: "th" });
    }
    if (id === "rank") lab.used(lab.index.entries[2], "A.md");
    if (id === "nest") {
      const outer = expand(integral),
        start = outer.stops[0].pos;
      let text = outer.text,
        stops = outer.stops.map((s) => s.pos);
      if (i === 2) {
        const inner = expand(fraction);
        text = text.slice(0, start) + inner.text + text.slice(start);
        stops = [
          ...inner.stops.map((s) => start + s.pos),
          stops[1] + inner.text.length,
        ];
      }
      m.resume = { text, stops, pos: stops[0], i: 0 };
    }
  }
}
function personalize(m) {
  if (!m.hostPlugin) return;
  m.session.settings.dualTriggers = !!m.hostPlugin.settings.dualTriggers;
  if (m.topic) return;
  const {
    trigger,
    confirmKey,
    aliasSeparator,
    characterTriggers,
    browseTrigger,
  } = m.hostPlugin.settings;
  const session = m.session.settings;
  session.trigger = characterTriggers ? trigger : "";
  session.browseTrigger = characterTriggers ? browseTrigger : "";
  session.confirmKey = confirmKey;
  session.aliasSeparator = aliasSeparator;
  const steps = lessons(t);
  for (const [i, step] of steps.entries()) {
    if (i === 4) continue;
    step.query =
      session.trigger +
      step.query.slice(2).replaceAll("|", () => aliasSeparator);
    if (i === 1)
      step.detail =
        t("输入公式原文，用 ", "Type the source, use ") +
        aliasSeparator +
        t(
          " 分隔别名，再选择「存入素材笔记」。",
          " before the alias, then save to the default note.",
        );
    if (i === 2) step.detail = step.detail.replace("|", () => aliasSeparator);
    if (i === 3) {
      step.check = ({ row, query }) =>
        query === step.query && row.type === "entry" && row.body === "\\in";
      step.win = t(
        "用触发符和一个分组别名就能取出公式。",
        "A trigger and a group alias lead straight to your formula.",
      );
    }
    if (confirmKey === "space")
      step.detail = step.detail
        .replace("按回车", "按空格")
        .replace("press Enter", "press Space");
  }
  steps[4] = {
    title: t("用自己的按键再插入一次", "Use your own keys"),
    query: session.trigger + "matrix",
    detail:
      t(
        "现在用当前触发符搜索矩阵。确认键为 ",
        "Search for the matrix. Accept with ",
      ) +
      {
        both: t("回车或空格", "Enter or Space"),
        enter: t("回车", "Enter"),
        space: t("空格", "Space"),
      }[confirmKey],
    check: ({ row, key }) =>
      row.body === matrix && (key === "Enter" || key === " "),
    win: t(
      "已掌握搜索、收录和分组。以后可在「按键与编辑」继续调整。",
      "Change these preferences any time under Controls.",
    ),
  };
  if (!session.trigger) {
    steps[4].detail = steps[4].detail.replace(
      "现在用当前触发符搜索矩阵。",
      "搜索矩阵。",
    );
    for (const step of steps) {
      step.commandOnly = true;
      step.detail =
        t(
          "先点「搜索素材」模拟运行命令。在笔记中可使用命令面板或快捷键。",
          "Click Search snippets to simulate the command. In a note, use the command palette or your hotkey. ",
        ) + step.detail;
    }
  }
  m.steps = steps;
}
function checkpoint(m) {
  const p = m.hostPlugin;
  if (!p) return;
  const progress = p.settings.progress,
    key = m.topic || "basic";
  if (m.stage === m.steps.length) {
    delete progress.steps[key];
    if (key === "basic") progress.basicDone = true;
    else if (
      (["routes", "reader", "zoom"].includes(key) || p.settings.advanced) &&
      !progress.done.includes(key)
    )
      progress.done.push(key);
  } else if (
    key === "basic" ||
    ["routes", "reader", "zoom"].includes(key) ||
    p.settings.advanced
  )
    progress.steps[key] = m.stage;
  p.scheduleSave();
}
function offer(m) {
  const p = m.hostPlugin;
  if (!p) return;
  const s = p.settings,
    id = m.topic,
    stage = m.stage;
  if (
    id &&
    !enabled(
      s,
      id === "routes"
        ? "multi"
        : ["canvas", "local"].includes(id)
          ? "local"
          : "custom",
    )
  )
    return;
  const key = !id
    ? ["input", "separator"][stage]
    : id === "routes" && !stage
      ? "scope"
      : (id === "canvas" || id === "local") && !stage
        ? "local"
        : id === "rank" && stage === 1
          ? "rank"
          : id === "pick" && !stage
            ? "pick"
            : id === "slots"
              ? "slots"
              : null;
  if (!key || s.progress.choices[key]) return;
  const el = m.feedback.createDiv({ cls: "ns-custom" });
  el.dataset.setup = key;
  el.createEl("strong", { text: t("用于我的笔记", "Use in my notes") });
  const fields = el.createDiv({ cls: "ns-tools" });
  const field = (name, value, options) => {
    const label = fields.createEl("label");
    label.createSpan({ text: name });
    const input = label.createEl(options ? "select" : "input", {
      attr: { "aria-label": name },
    });
    if (options)
      for (const [k, v] of options)
        input.createEl("option", { text: v, attr: { value: k } });
    input.value = value;
    return () => input.value.trim();
  };
  let read;
  if (key === "scope") {
    const mode = field(
      t("日常搜索范围", "Everyday scope"),
      s.quickOnly ? "quick" : "all",
      [
        ["quick", t("默认笔记与临时素材", "Default + local")],
        ["all", t("全部已启用来源", "All enabled sources")],
      ],
    );
    el.createDiv({
      cls: "ns-help",
      text: t(
        "未选默认笔记时，先查全部来源。练习始终使用示例按键。",
        "Without a default note, all sources are searched. Practice uses sample keys.",
      ),
    });
    const path = field(t("路径搜索", "Path search"), s.locationTrigger);
    read = (next) => {
      next.quickOnly = mode() === "quick";
      next.locationTrigger = path();
    };
  } else if (key === "input") {
    el.createDiv({
      cls: "ns-help",
      text: t(
        "留空只用命令或快捷键。可在「按键与编辑」查看绑定。",
        "Leave either blank for command or hotkey access. See Controls to check bindings.",
      ),
    });
    const trigger = field(t("搜索", "Search"), s.trigger);
    const browse = field(t("分组", "Browse"), s.browseTrigger);
    const dual = field(
      t("中英文触发", "Punctuation"),
      s.dualTriggers ? "both" : "exact",
      [
        ["exact", t("精确匹配", "Exact")],
        ["both", t("中英文通用", "Both")],
      ],
    );
    const confirm = field(t("确认", "Accept"), s.confirmKey, [
      ["both", t("回车或空格", "Enter or Space")],
      ["enter", t("回车", "Enter")],
      ["space", t("空格", "Space")],
    ]);
    read = (next) => {
      const updated = changeBase(next, trigger());
      Object.assign(next, updated, {
        browseTrigger:
          browse() === s.browseTrigger ? updated.browseTrigger : browse(),
        confirmKey: confirm(),
        dualTriggers: dual() === "both",
        characterTriggers: s.characterTriggers !== false,
      });
    };
  } else if (key === "separator") {
    const alias = field(t("别名分隔符", "Alias separator"), s.aliasSeparator);
    read = (next) => (next.aliasSeparator = alias());
  } else if (key === "local") {
    const local = field(
      t("本篇与白板搜索及收录", "Search and save locally"),
      s.hereTrigger,
    );
    read = (next) => (next.hereTrigger = local());
  } else if (key === "rank") {
    const sort = field(
      t("日常搜索排序", "Search order"),
      s.primary?.sort || "smart",
      [
        ["smart", t("智能排序", "Smart")],
        ["original", t("笔记原序", "Original")],
        ["recent", t("最近使用", "Recent")],
        ["frequent", t("使用频率", "Frequent")],
      ],
    );
    read = (next) => (next.primary = { ...next.primary, sort: sort() });
  } else if (key === "pick") {
    const current = keysFor(s, s.primary);
    const toggle = field(t("切换模式", "Switch mode"), current.toggle);
    const down = field(
      t("下一条", "Next"),
      current.next || m.session.settings.keys.next,
    );
    const up = field(t("上一条", "Previous"), current.prev);
    read = (next) => {
      const keys = { ...current, next: down(), prev: up(), toggle: toggle() };
      if (keyError(keys) || !keys.toggle)
        throw Error(
          require("./conflicts").keyMessage(keys, t) ||
            t(
              "请填写切换键，避免与直选键及其他按键重复。",
              "Set a mode key. Use unique keys including direct keys.",
            ),
        );
      if (next.primary?.keys) next.primary = { ...next.primary, keys };
      else next.keys = keys;
    };
  } else if (key === "slots") {
    const entries = p.index.entries;
    if (!entries.length) {
      el.setText(
        t(
          "连接素材笔记后，可在触发方案中创建固定键位。",
          "Connect a note before setting up fixed keys.",
        ),
      );
      return;
    }
    const trigger = field(t("独立入口", "Trigger"), "@@");
    const limited = entries.length > 80;
    const search = limited
      ? fields.createEl("input", {
          attr: {
            type: "search",
            autocapitalize: "off",
            autocorrect: "off",
            spellcheck: "false",
            placeholder: t("搜原文、别名或路径", "Text, alias or path"),
          },
        })
      : null;
    const which = field(t("选择真实素材", "Choose a snippet"), "", []);
    const select = fields.querySelector("select");
    const repaint = () => {
      const query = search?.value.trim().toLowerCase();
      select.replaceChildren();
      select.createEl("option", {
        text: limited
          ? t("最多显示 80 条，请先筛选", "Showing up to 80. Type to narrow.")
          : t("请选择", "Select"),
        attr: { value: "" },
      });
      for (let i = 0; i < entries.length && select.options.length <= 80; i++) {
        const e = entries[i];
        if (
          query &&
          ![e.alias, e.body, e.source.path].some((x) =>
            x?.toLowerCase().includes(query),
          )
        )
          continue;
        select.createEl("option", {
          text: (e.alias || e.body).slice(0, 35) + " · " + e.source.path,
          attr: { value: String(i) },
        });
      }
    };
    if (search) search.oninput = repaint;
    repaint();
    const letter = m.binding;
    el.createDiv({
      text:
        t(
          "入口可留空，仅用命令或快捷键。新建固定键位方案，绑定 ",
          "Leave the trigger blank for command access. Create fixed profile for ",
        ) + letter.toUpperCase(),
    });
    read = (next) => {
      const e = entries[which()];
      if (!e || p.index.entries.filter((x) => x.key === e.key).length !== 1)
        throw Error(t("请选择一条唯一的素材。", "Select a unique snippet."));
      const name =
        t("固定收藏 ", "Favorites ") + (trigger() || letter.toUpperCase());
      if (next.profiles.some((p) => p.name === name))
        throw Error(t("同名方案已存在", "Profile exists"));
      next.profiles = [
        ...next.profiles,
        {
          id: crypto.randomUUID(),
          name,
          trigger: trigger(),
          source: "all",
          mode: "pick",
          sort: "fixed",
          enabled: true,
          keys: { ...baseKeys, direct: letter },
          slots: [e.key],
        },
      ];
    };
  }
  const status = el.createDiv({
    cls: "ns-help",
    text: t(
      "仅「应用」会修改实际设置。跳过保留当前值。",
      "Only Apply changes preferences. Skip keeps current values.",
    ),
  });
  const actions = el.createDiv({ cls: "ns-tools" });
  m.next.hidden = true;
  async function save(apply) {
    if (m.committing) return;
    m.committing = true;
    try {
      if (p.settings !== s)
        throw Error(t("设置已变化，请重试", "Settings changed. Retry."));
      const next = {
        ...s,
        progress: {
          ...s.progress,
          choices: {
            ...s.progress.choices,
            [key]: apply ? "applied" : "skipped",
          },
        },
      };
      if (apply) {
        read(next);
        validTriggers(next, p.otherSettings());
      }
      await p.replaceConfig(next);
      if (m.task && el.isConnected) m.advance();
    } catch (err) {
      status.setText(err.message);
      status.classList.add("ns-error");
    } finally {
      m.committing = false;
    }
  }
  button(actions, t("跳过", "Skip"), () => save(false), null, "ns-link");
  button(
    actions,
    t("应用并继续", "Apply & continue"),
    () => save(true),
    "check",
    "mod-cta",
  );
}
module.exports = { restore, personalize, checkpoint, offer };
