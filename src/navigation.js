const directory = require("./directory");
const { enabled } = require("./features");
const { t } = require("./language");
function docLabel(el, text) {
  const span = el.ownerDocument.createElement("span");
  span.textContent = text;
  el.append(span);
  return span;
}
// Shared by the regular editor, Canvas cards and practice. Keep the editor
// query and the selected scope in the same history entry.
class SearchNavigation {
  get inputRoot() {
    return this.prefix + (this.pathText || "");
  }
  // The real trigger remains in the editor. Only the text following it is scoped.
  setRoute(id) {
    const profile = this.profileFor(id);
    if (!profile) return;
    this.locked = this.profile = { ...profile, trigger: this.prefix };
    this.pick = false;
    this.sourcePath = null;
    this.scope = null;
    this.within = null;
    this.withinIndex = null;
    this.lastQuery = null;
  }
  contentTerm() {
    // A folder or file name is not a content query.
    if (this.locating) return this.filterTerm || "";
    return (this.query() || "").slice(
      (this.scope?.prefix ?? this.inputRoot).length,
    );
  }
  get resultKey() {
    return this.locating
      ? this.filterKey
      : this.rows?.[this.selected]?.entry?.key;
  }
  setSearchText(text, keepKey) {
    if (this.query() !== text) this.replace(this.from, this.head, text);
    this.refresh(keepKey);
  }
  allNotes() {
    if (!this.profileFor("nsVault")) return;
    this.rememberLevel();
    const term = this.contentTerm(),
      key = this.resultKey;
    this.setRoute("nsVault");
    this.locations = null;
    this.folder = "";
    this.pathText = "";
    this.setSearchText(this.prefix + term, key);
  }
  chooseSource() {
    const route = this.profileFor("nsLocation");
    if (!route || this.locating) return;
    const term = this.contentTerm();
    this.rememberLevel();
    this.filterTerm = term;
    this.filterKey = this.resultKey;
    this.termSources = new Set(this.notes?.keys());
    this.pendingLocations = new Set();
    this.prefix =
      this.plugin.settings.characterTriggers === false ? "" : route.trigger;
    this.setRoute("nsLocation");
    this.folder = "";
    this.pathText = "";
    this.locations = null;
    this.setSearchText(this.prefix + term);
  }
  resolveScope(text) {
    if (this.locations && this.pathText) {
      if (text.startsWith(this.pathText))
        text = text.slice(this.pathText.length);
      else {
        this.locations = null;
        this.folder = "";
        this.pathText = "";
        this.within = this.withinIndex = this.scope = null;
      }
    }
    if (this.locating) {
      this.parsed = directory.splitLocation(this.plugin, text);
      const { locations, prefix, term } = this.parsed;
      if (locations.length > 1 || locations[0]?.toLowerCase().endsWith(".md")) {
        this.locations = locations;
        this.pathText = prefix;
        text = term;
      }
    }
    if (this.locations && this.withinIndex !== this.plugin.index) {
      const file =
        this.locations.length === 1
          ? this.plugin.app?.vault?.getFileByPath?.(this.locations[0])
          : null;
      this.within =
        (file?.path === this.locations[0] &&
          this.plugin.sources.get(file)?.indexed) ||
        directory.subset(this.plugin.index, this.locations);
      this.withinIndex = this.plugin.index;
    }
    return text;
  }
  locationMatches() {
    const parsed = this.parsed;
    const single = parsed.locations.length === 1 ? parsed.locations[0] : null;
    this.folder = single?.endsWith("/") ? single : "";
    const rows = directory.lookup(this.plugin, parsed.term, this.folder);
    if (
      this.filterTerm &&
      parsed.term === this.filterTerm &&
      this.termSources?.size
    ) {
      const seen = new Set(rows.map((r) => r.location));
      for (const r of directory.directory(this.plugin)) {
        if (
          this.termSources.has(r.location) &&
          r.location.startsWith(this.folder) &&
          !seen.has(r.location)
        )
          rows.push(r);
      }
    }
    return rows;
  }
  get locating() {
    return (
      this.profile?.id === "nsLocation" && this.profile.route && !this.locations
    );
  }
  rememberLevel() {
    const row = this.rows[this.selected];
    if (this.levels.length >= 64) this.levels.shift();
    this.levels.push({
      raw: this.query(),
      pathText: this.pathText,
      filterTerm: this.filterTerm,
      filterKey: this.filterKey,
      entryKey: row?.entry?.key,
      termSources: this.termSources,
      profile: this.profile,
      pending: this.pendingLocations,
      scope: this.scope,
      locked: this.locked,
      locations: this.locations,
      folder: this.folder,
      sourcePath: this.sourcePath,
      pick: this.pick,
      selected: this.selected,
      scrollTop: this.popup?.scrollTop ?? 0,
      location: row?.location,
      heading: row?.heading,
      source: row?.source,
    });
  }
  get hasParent() {
    return !!(
      this.levels?.length ||
      this.sourcePath ||
      this.scope ||
      this.folder ||
      this.locations
    );
  }
  goBack() {
    if (!this.hasParent) return false;
    this.resetDelete();
    const level = this.levels.at(-1);
    if (this.sourcePath && level?.sourcePath !== this.sourcePath) {
      const key = this.resultKey;
      this.sourcePath = null;
      this.lastQuery = null;
      this.refresh(key);
      return true;
    }
    if (!level) {
      this.openFolder(
        (this.locations?.[0] || this.folder || "").replace(/[^/]+\/?$/, ""),
        false,
      );
      return true;
    }
    this.levels.pop();
    this.profile = level.profile;
    this.pathText = level.pathText;
    this.filterTerm = level.filterTerm;
    this.filterKey = level.filterKey;
    this.termSources = level.termSources;
    this.pendingLocations = level.pending;
    this.scope = level.scope;
    this.locked = level.locked;
    this.sourcePath = level.sourcePath;
    this.pick = level.pick;
    this.locations = level.locations;
    this.folder = level.folder;
    this.within = null;
    this.withinIndex = null;
    this.lastQuery = null;
    if (this.query() !== level.raw)
      this.replace(this.from, this.head, level.raw);
    this.refresh(level.entryKey);
    if (this.popup) this.popup.scrollTop = level.scrollTop;
    if (level.entryKey) {
      if (this.rows.length) this.select(this.selected);
      return true;
    }
    if (this.rows.length) {
      const at = this.rows.findIndex((r) =>
        level.location
          ? r.location === level.location
          : level.heading &&
            r.heading === level.heading &&
            r.source === level.source,
      );
      this.select(
        at >= 0 ? at : Math.min(level.selected, this.rows.length - 1),
      );
    }
    return true;
  }
  get pathTrigger() {
    return this.plugin.settings.characterTriggers === false
      ? ""
      : this.profileFor("nsLocation")?.trigger || "";
  }
  enterFolder(row) {
    if (!row?.location) return;
    if (row.type !== "folder") {
      this.selectLocation(row);
      return;
    }
    this.openFolder(row.location);
  }
  openFolder(folder, remember = true) {
    if (remember) this.rememberLevel();
    this.prefix = this.pathTrigger;
    this.setRoute("nsLocation");
    this.locations = null;
    this.folder = folder;
    this.pathText = "";
    this.setSearchText(this.prefix + folder);
  }
  get canPick() {
    return !this.locating && this.rows.some((row) => row.type === "entry");
  }
  navBar() {
    if (!this.hasParent && !this.locating && !this.folder && !this.locations)
      return;
    let bar = this.popup.querySelector(".ns-bar");
    if (!bar) {
      bar = this.popup.ownerDocument.createElement("div");
      bar.className = "ns-bar";
      this.popup.prepend(bar);
    }
    if (this.hasParent) {
      const b = bar.ownerDocument.createElement("button");
      b.tabIndex = -1;
      b.type = "button";
      b.className = "ns-up";
      b.textContent = t("← 上一级", "← Back");
      b.title = "Alt + ↑";
      b.onclick = (e) => {
        e.stopPropagation();
        this.goBack();
      };
      bar.prepend(b);
    }
    this.crumbs(bar);
  }
  resetLocations() {
    this.pathText = "";
    this.filterTerm = "";
    this.filterKey = undefined;
    this.termSources = null;
    this.levels = [];
    this.folder = "";
    this.locations = null;
    this.pendingLocations = new Set();
    this.within = null;
    this.withinIndex = null;
  }
  selectLocation(row, multi = false) {
    if (!row?.location) return;
    if (multi) {
      if (this.pendingLocations.has(row.location))
        this.pendingLocations.delete(row.location);
      else this.pendingLocations.add(row.location);
      this.draw();
      this.position();
      return;
    }
    this.rememberLevel();
    const chosen = new Set(this.pendingLocations);
    chosen.add(row.location);
    this.locations = [...chosen];
    this.pendingLocations = new Set();
    // The selected scope lives in this session, never in the default profile.
    this.prefix =
      this.plugin.settings.characterTriggers === false
        ? ""
        : this.profileFor("search")?.trigger || "";
    this.setRoute("nsLocation");
    this.pathText = "";
    this.folder = "";
    this.setSearchText(
      this.inputRoot + (this.filterTerm || ""),
      this.filterKey,
    );
  }
  crumbs(bar) {
    const path = this.folder || this.locations?.[0];
    if (!path || this.locations?.length > 1) return;
    const parts = path.split("/").filter(Boolean);
    if (!path.endsWith("/")) parts.pop();
    const nav = bar.ownerDocument.createElement("span");
    nav.className = "ns-crumbs";
    nav.title = path;
    const link = (label, path) => {
      const b = nav.ownerDocument.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.title = path || t("根目录", "Root");
      b.onclick = () => {
        if (this.locating && this.folder === path && !this.parsed?.term) return;
        const i = this.levels.findLastIndex(
          (l) =>
            l.profile?.id === "nsLocation" && !l.locations && l.folder === path,
        );
        if (i >= 0) {
          this.levels.length = i + 1;
          this.goBack();
        } else {
          this.levels = [];
          this.openFolder(path, false);
        }
      };
      nav.append(b);
    };
    link(t("根目录", "Root"), "");
    let folder = "";
    for (const name of parts) {
      folder += name + "/";
      nav.append(" › ");
      link(name, folder);
    }
    if (!path.endsWith("/"))
      nav.append(" › " + path.split("/").pop().replace(/\.md$/i, ""));
    if (this.scope?.group)
      nav.append(" › " + this.scope.group.slice(0, -1).split("/").join(" › "));
    bar.append(nav);
    nav.scrollLeft = nav.scrollWidth;
  }
  locationBar() {
    if (
      !enabled(this.plugin.settings, "multi") ||
      !["search", "nsLocation", "nsVault"].includes(this.profile.id)
    )
      return;
    let bar = this.popup.querySelector(".ns-bar");
    if (!bar) {
      bar = this.popup.ownerDocument.createElement("div");
      bar.className = "ns-bar";
      this.popup.prepend(bar);
    }
    const button = (label, title, run) => {
      const b = bar.ownerDocument.createElement("button");
      b.type = "button";
      b.tabIndex = -1;
      b.className = "ns-scope-link";
      b.textContent = label;
      b.title = title;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        run();
      });
      bar.append(b);
    };
    const hint = (label) => {
      if (this.plugin.settings.showHints !== false)
        docLabel(this.popup, label).className = "ns-scope-hint ns-route-help";
    };
    if (!this.locating && !this.locations)
      button(
        t("指定来源", "Choose source"),
        t(
          "保留关键词，按笔记或文件夹查找",
          "Choose a note or folder with the current query",
        ),
        () => this.chooseSource(),
      );
    if (this.locating) {
      const n = this.pendingLocations.size;
      hint(
        n
          ? t(
              "已选 " + n + " 项 · Ctrl+↵ 搜索",
              "Selected " + n + " · Ctrl+↵ Search",
            )
          : t(
              "Shift+↵ 多选",
              "Shift+↵ Mark",
            ),
      );
      if (n)
        button(
          t("在所选范围搜索", "Search selection"),
          [...this.pendingLocations].join("\n"),
          () =>
            this.selectLocation({ location: [...this.pendingLocations][0] }),
        );
    } else if (this.locations?.length > 1)
      button(
        t("已选 ", "Selected ") + this.locations.length + " ×",
        this.locations.join("\n"),
        () => this.goBack(),
      );
    else if (
      this.profile.id === "search" &&
      this.plugin.settings.quickOnly &&
      this.plugin.settings.source
    )
      button(
        t("查全部", "All sources"),
        t("保留关键词查全部来源", "Expand to all sources"),
        () => this.allNotes(),
      );
  }
}
module.exports = { SearchNavigation, docLabel };
