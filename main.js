var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// src/format.js
var require_format = __commonJS({
  "src/format.js"(exports2, module2) {
    var aliasLine = /^%%\s*别名[：:]\s*(.*?)\s*%%$/u;
    var headingAliasLine = /^%%\s*标题(?:别名|别称)[：:]\s*(.+?)\s*%%$/u;
    var followingAlias = /^-\s+(?:别名|别称|Alias)[：:]\s*(.+?)\s*$/iu;
    var followingHeadingAlias = /^-\s+(?:分组别名|标题别名|标题别称|Heading aliases)[：:]\s*(.+?)\s*$/iu;
    var dictionaryHeader = "| \u7D20\u6750\u522B\u540D | \u63D2\u5165\u5185\u5BB9 |";
    var headingLine = /^(#{1,6})[ \t]+(.+?)\s*$/;
    var dictionaryMarker = "%% \u522B\u79F0\u8868 %%";
    var fenceLine = /^\s*(`{3,}|~{3,})/;
    var searchKey = (text) => text.toLowerCase().replace(
      /(?<=\p{Script=Han}) +(?=[a-z0-9])|(?<=[a-z0-9]) +(?=\p{Script=Han})/gu,
      ""
    );
    var sameName = (a, b) => searchKey(a) === searchKey(b);
    var scopeKey = (path) => JSON.stringify(path.map(searchKey));
    function tableCells(line) {
      return line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((s) => s.trim().replace(/\\\|/g, "|"));
    }
    function columnGroups(columns) {
      const groups = [];
      for (let col = 0; col < columns.length; ) {
        const valid = ["\u7247\u6BB5\u522B\u79F0", "\u7D20\u6750\u522B\u540D"].includes(columns[col]) && columns[col + 1] === "\u63D2\u5165\u5185\u5BB9" || columns[col] === "Snippet alias" && columns[col + 1] === "Insert text";
        if (!valid) return [];
        const width = ["\u6570\u5B66\u9884\u89C8", "Math preview"].includes(columns[col + 2]) ? 3 : 2;
        groups.push({ col, width });
        col += width;
      }
      return groups;
    }
    function writeCells(line, col, values) {
      const parts = line.split(/(?<!\\)\|/);
      const first = /^\s*\|/.test(line) ? 1 : 0;
      for (let j = 0; j < values.length; j++) parts[first + col + j] = " " + values[j] + " ";
      return parts.join("|");
    }
    function startsTable(lines, i) {
      const header = lines[i], divider = lines[i + 1];
      if (!header?.includes("|") || !divider?.includes("|")) return false;
      const cells = tableCells(divider);
      return cells.every((cell) => /^:?-+:?$/.test(cell)) && cells.length === tableCells(header).length;
    }
    function indexNote2(text, sourceTag = "") {
      const lines = text.replace(/\r\n/g, "\n").split("\n");
      const entries = [], headings = [], stack = [], tables = [];
      let pendingLine = -1, pending = "", i = 0;
      if (lines[0] === "---") {
        const end = lines.findIndex(
          (line, n) => n > 0 && /^(---|\.\.\.)$/.test(line)
        );
        if (end > 0) i = end + 1;
      }
      const add = (body, start, end, alias = "", mathPreview = "", prefixLine = -1, group = null, cell = group) => {
        if (body.trim())
          entries.push({
            body,
            alias,
            mathPreview,
            start,
            end,
            prefixLine,
            group,
            cell,
            path: stack.map((h) => h.name)
          });
      };
      const addBlock = (start) => {
        let body = lines.slice(start, i).join("\n");
        const wrapped = lines[start].match(/^(~{3,})note-snippets-verbatim$/);
        if (wrapped && lines[i - 1] === wrapped[1]) body = lines.slice(start + 1, i - 1).join("\n");
        const suffix = lines[i]?.trim().match(followingAlias);
        if (suffix) i++;
        add(body, start, i, suffix?.[1] || pending, "", pending ? pendingLine : -1);
        pending = "";
      };
      while (i < lines.length) {
        const line = lines[i], trimmed = line.trim();
        if (!trimmed) {
          i++;
          continue;
        }
        if (sourceTag && trimmed.startsWith("#")) {
          const words = trimmed.toLowerCase().split(/\s+/);
          if (words.includes(sourceTag.toLowerCase()) && words.every((w) => w.startsWith("#"))) {
            i++;
            continue;
          }
        }
        const alias = trimmed.match(aliasLine);
        if (alias) {
          pending = alias[1];
          pendingLine = i;
          i++;
          continue;
        }
        const headingAliases = trimmed.match(followingHeadingAlias) || trimmed.match(headingAliasLine);
        if (headingAliases && stack.length) {
          const delimiter = /^-\s+Heading aliases/i.test(trimmed) ? /,|、/ : "\u3001";
          stack.at(-1).aliasLines.push(i);
          stack.at(-1).aliases.push(
            ...headingAliases[1].split(delimiter).map((s) => s.trim()).filter(Boolean)
          );
          pending = "";
          i++;
          continue;
        }
        if (followingAlias.test(trimmed) || followingHeadingAlias.test(trimmed)) {
          i++;
          continue;
        }
        if (trimmed.startsWith("%%") || trimmed.startsWith("<!--")) {
          const closing = trimmed.startsWith("%%") ? "%%" : "-->";
          i++;
          if (!trimmed.slice(closing === "%%" ? 2 : 4).includes(closing)) {
            while (i < lines.length && !lines[i++].includes(closing)) {
            }
          }
          pending = "";
          continue;
        }
        const heading = line.match(headingLine);
        if (heading) {
          while (stack.length && stack.at(-1).level >= heading[1].length)
            stack.pop();
          const name = heading[2].replace(/[ \t]+#+$/, "").trim();
          const item = {
            name,
            aliases: [],
            aliasLines: [],
            level: heading[1].length,
            line: i,
            path: [...stack.map((h) => h.name), name]
          };
          headings.push(item);
          stack.push(item);
          pending = "";
          i++;
          continue;
        }
        if (startsTable(lines, i)) {
          const start2 = i;
          let previous = i - 1;
          while (previous >= 0 && !lines[previous].trim()) previous--;
          const columns = tableCells(line);
          const groups = columnGroups(columns);
          const marked = lines[previous]?.trim() === dictionaryMarker;
          if (marked && !groups.length && columns.length === 3 && ["\u6570\u5B66\u9884\u89C8", "Math preview"].includes(columns[2]))
            groups.push({ col: 0, width: 3 });
          const dictionary = groups.length || marked;
          i += 2;
          while (i < lines.length && lines[i].includes("|") && !followingAlias.test(lines[i].trim()) && !headingLine.test(lines[i]) && !startsTable(lines, i))
            i++;
          if (!dictionary || followingAlias.test(lines[i]?.trim() || ""))
            addBlock(start2);
          else {
            for (let n = start2 + 2; n < i; n++) {
              const cells = tableCells(lines[n]);
              if (!groups.length) {
                add(cells.slice(1).join("|"), n, n + 1, cells[0]);
                continue;
              }
              for (const group of groups) {
                const { col, width } = group;
                add(
                  cells[col + 1] || "",
                  n,
                  n + 1,
                  cells[col] || "",
                  width === 3 ? cells[col + 2] || "" : "",
                  -1,
                  groups.length > 1 ? group : null,
                  group
                );
              }
            }
            if (groups.length || columns.length === 2)
              tables.push({ start: start2 + 2, end: i, columns: columns.length, groups, path: stack.map((h) => h.name) });
          }
          pending = "";
          continue;
        }
        const start = i++, fence = line.match(fenceLine);
        if (fence) {
          const end = new RegExp(
            "^\\s*" + fence[1][0] + "{" + fence[1].length + ",}\\s*$"
          );
          while (i < lines.length && !end.test(lines[i++])) {
          }
        } else if (trimmed.startsWith("$$") && !trimmed.slice(2).includes("$$")) {
          while (i < lines.length && !lines[i++].trimEnd().endsWith("$$")) {
          }
        } else if (/^\s*>/.test(line)) {
          while (i < lines.length && /^\s*>/.test(lines[i])) i++;
        } else {
          while (i < lines.length && lines[i].trim() && !startsTable(lines, i) && !followingAlias.test(lines[i].trim()) && !followingHeadingAlias.test(lines[i].trim()) && !/^\s*(?:#|\||>|%%|<!--|`{3}|~{3}|\$\$)/.test(lines[i]))
            i++;
          if (!pending && !followingAlias.test(lines[i]?.trim() || "")) {
            for (let n = start; n < i; n++) add(lines[n], n, n + 1);
            continue;
          }
        }
        addBlock(start);
      }
      const shortcuts = headings.flatMap(
        (h) => h.aliases.filter(
          (alias) => /^[\p{P}\p{S}]+$/u.test(alias) && !/[\/|]/.test(alias)
        ).map((alias) => ({ alias, path: h.path }))
      ).sort((a, b) => b.alias.length - a.alias.length);
      return { entries, headings, lines, tables, shortcuts };
    }
    function removeEntry2(text, { start, end, prefixLine, group }) {
      const lines = text.match(/[^\n]*\n|[^\n]+$/g) || [];
      if (group) {
        const original = lines[start];
        const ending = original.match(/\r?\n$/)?.[0] || "";
        const rest = writeCells(original.slice(0, original.length - ending.length), group.col, Array(group.width).fill(""));
        if (tableCells(rest).some(Boolean)) {
          lines[start] = rest + ending;
          return lines.join("");
        }
      }
      return lines.filter((_, n) => n !== prefixLine && (n < start || n >= end)).join("");
    }
    function addToNote2(text, request, locale = "zh") {
      const headingPrefix = locale === "zh" ? "- \u5206\u7EC4\u522B\u540D\uFF1A" : "- Heading aliases: ";
      let idx = indexNote2(text);
      const path = request.path;
      const aliases = request.pathAliases || [];
      const existing = idx.headings.filter(
        (h) => aliases[h.path.length - 1] && scopeKey(h.path) === scopeKey(path.slice(0, h.path.length))
      ).reverse();
      let changed = false;
      for (const h of existing) {
        const extra = aliases[h.path.length - 1].split(locale === "zh" ? "\u3001" : /,|、/).map((a) => a.trim()).filter((a) => a && !h.aliases.includes(a));
        if (!extra.length) continue;
        const current = idx.lines[h.line + 1]?.match(followingHeadingAlias);
        const value = current ? [current[1], ...extra] : extra;
        const useEnglish = current ? /^-\s+Heading/i.test(current[0]) : locale === "en";
        const prefix = useEnglish ? "- Heading aliases: " : "- \u5206\u7EC4\u522B\u540D\uFF1A";
        idx.lines.splice(
          h.line + 1,
          current ? 1 : 0,
          prefix + value.join(useEnglish ? ", " : "\u3001")
        );
        changed = true;
      }
      if (changed) {
        text = idx.lines.join(text.includes("\r\n") ? "\r\n" : "\n");
        idx = indexNote2(text);
      }
      if (idx.entries.some(
        (e) => scopeKey(e.path) === scopeKey(path) && e.body === request.term && (!request.alias || e.alias === request.alias)
      ))
        return text;
      let parent, depth = 0;
      while (depth < path.length) {
        const h = idx.headings.find(
          (h2) => scopeKey(h2.path) === scopeKey(path.slice(0, depth + 1))
        );
        if (!h) break;
        parent = h;
        depth++;
      }
      const lines = idx.lines;
      const next = !path.length ? idx.headings[0] : parent && idx.headings.find(
        (h) => h.line > parent.line && (depth === path.length || h.level <= parent.level)
      );
      const pos = next?.line ?? lines.length;
      const section = [];
      let level = parent?.level || 0;
      for (let i = depth; i < path.length; i++) {
        if (++level > 6)
          throw Error(
            locale === "zh" ? "Markdown \u6700\u591A\u652F\u6301\u516D\u7EA7\u6807\u9898" : "Markdown supports six heading levels."
          );
        section.push("#".repeat(level) + " " + path[i]);
        if (aliases[i]) section.push(headingPrefix + aliases[i]);
        section.push("");
      }
      const block = /\n|^\s*(?:>|\x60{3}|~{3}|\$\$)/.test(request.term);
      if (block) {
        section.push(request.term);
        if (request.alias)
          section.push(
            (locale === "zh" ? "- \u522B\u540D\uFF1A" : "- Alias: ") + request.alias
          );
      } else {
        const table = idx.tables.find((t2) => scopeKey(t2.path) === scopeKey(path) && (!request.mathPreview || t2.groups.some((g) => g.width === 3)));
        const escapeCell = (s) => s.replace(/\|/g, "\\|");
        const values = [escapeCell(request.alias || ""), escapeCell(request.term)];
        const preview = escapeCell(request.mathPreview || "");
        const row = "| " + (preview ? [...values, preview] : values).join(" | ") + " |";
        if (table) {
          if (table.groups.length > 1) {
            for (let n = table.start; n < table.end; n++) {
              const cells = tableCells(lines[n]);
              const slot = table.groups.find(({ col: col2, width }) => (!preview || width === 3) && cells.length === table.columns && cells.slice(col2, col2 + width).every((cell) => !cell));
              if (slot) {
                lines[n] = writeCells(lines[n], slot.col, preview ? [...values, preview] : values);
                return lines.join(text.includes("\r\n") ? "\r\n" : "\n");
              }
            }
          }
          const padded = Array(table.columns).fill("");
          const col = preview ? table.groups.find((g) => g.width === 3).col : 0;
          padded.splice(col, preview ? 3 : 2, ...values, ...preview ? [preview] : []);
          lines.splice(table.end, 0, "| " + padded.join(" | ") + " |");
          return lines.join(text.includes("\r\n") ? "\r\n" : "\n");
        }
        section.push(
          (locale === "zh" ? dictionaryHeader : "| Snippet alias | Insert text |") + (preview ? locale === "zh" ? " \u6570\u5B66\u9884\u89C8 |" : " Math preview |" : ""),
          preview ? "| --- | --- | --- |" : "| --- | --- |",
          row
        );
      }
      const before = lines.slice(0, pos).join("\n") + (pos < lines.length && pos > 0 ? "\n" : "");
      const after = lines.slice(pos).join("\n");
      const gap = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
      const result = before + gap + section.join("\n") + (after ? "\n\n" + after : "\n");
      return text.includes("\r\n") ? result.replace(/\n/g, "\r\n") : result;
    }
    function setHeadingAliases2(text, heading, aliases, locale) {
      const lines = text.split(/\r?\n/);
      for (const n of [...heading.aliasLines].reverse()) lines.splice(n, 1);
      if (aliases.length) lines.splice(
        heading.line + 1,
        0,
        (locale === "zh" ? "- \u5206\u7EC4\u522B\u540D\uFF1A" : "- Heading aliases: ") + aliases.join("\u3001")
      );
      return lines.join(text.includes("\r\n") ? "\r\n" : "\n");
    }
    function editEntry2(text, entry, value, locale = "zh", tag = "") {
      const { term, path, alias } = value;
      const error = (msg) => {
        throw Error(msg);
      };
      if (!term.trim() || /[\r\n]/.test(alias) || path.some((h) => !h.trim() || /[\r\n]/.test(h)))
        error("\u5185\u5BB9\u4E0D\u80FD\u4E3A\u7A7A\uFF0C\u5206\u7EC4\u548C\u522B\u540D\u987B\u5199\u5728\u4E00\u884C / Invalid entry");
      const preview = value.mathPreview ?? entry.mathPreview;
      const samePath = scopeKey(path) === scopeKey(entry.path);
      if (samePath && term === entry.body && alias === entry.alias && preview === entry.mathPreview) return text;
      const index = indexNote2(text, tag);
      if (index.entries.some((e) => scopeKey(e.path) === scopeKey(path) && e.body === term && e.alias === alias && !(e.start === entry.start && e.cell?.col === entry.cell?.col)))
        error("\u76EE\u6807\u5206\u7EC4\u4E2D\u5DF2\u6709\u76F8\u540C\u7D20\u6750 / Duplicate entry");
      const eol = text.includes("\r\n") ? "\r\n" : "\n";
      let result;
      if (samePath && entry.cell && (!preview || entry.cell.width === 3) && !/[\r\n]/.test(term)) {
        const lines = text.split(/\r?\n/);
        lines[entry.start] = writeCells(
          lines[entry.start],
          entry.cell.col,
          [alias, term, ...entry.cell.width === 3 ? [preview] : []].map((s) => s.replace(/\|/g, "\\|"))
        );
        result = lines.join(eol);
      } else if (samePath && !entry.cell) {
        const lines = text.split(/\r?\n/);
        const replacement = term.split(/\r?\n/);
        if (alias) replacement.push((locale === "zh" ? "- \u522B\u540D\uFF1A" : "- Alias: ") + alias);
        lines.splice(entry.start, entry.end - entry.start, ...replacement);
        if (entry.prefixLine >= 0) lines.splice(entry.prefixLine, 1);
        result = lines.join(eol);
      } else {
        const stripped = removeEntry2(text, entry);
        result = captureToNote2(stripped, { ...value, mathPreview: preview }, locale);
        if (result === stripped) error("\u76EE\u6807\u4E2D\u5DF2\u6709\u76F8\u540C\u5185\u5BB9 / Destination already contains this content");
      }
      const after = indexNote2(result, tag);
      if (after.entries.length !== index.entries.length || !after.entries.some((e) => scopeKey(e.path) === scopeKey(path) && e.body === term && e.alias === alias && e.mathPreview === preview))
        error("\u6B64\u6539\u52A8\u65E0\u6CD5\u5B8C\u6574\u4FDD\u5B58\u7D20\u6750\uFF0C\u8BF7\u68C0\u67E5\u5185\u5BB9\u3001\u6807\u9898\u53CA\u9884\u89C8 / Could not preserve snippet structure");
      return result;
    }
    function captureToNote2(text, value, locale) {
      if (!value.term.trim() || value.path.some((n) => !n.trim() || /[\r\n]/.test(n))) throw Error("\u5185\u5BB9\u6216\u8DEF\u5F84\u65E0\u6548 / Invalid content or path");
      const matches = (note) => indexNote2(note).entries.some((e) => scopeKey(e.path) === scopeKey(value.path) && e.body === value.term && e.alias === value.alias && (!value.mathPreview || e.mathPreview === value.mathPreview));
      if (matches(text)) return text;
      const next = addToNote2(text, value, locale);
      if (matches(next)) return next;
      const fence = "~".repeat(Math.max(3, ...Array.from(value.term.matchAll(/^~+/gm), (m) => m[0].length + 1)));
      const wrapped = addToNote2(text, { ...value, term: fence + "note-snippets-verbatim\n" + value.term + "\n" + fence }, locale);
      if (!matches(wrapped)) throw Error("\u65E0\u6CD5\u5B8C\u6574\u4FDD\u5B58\u9009\u533A / Could not preserve the selection");
      return wrapped;
    }
    function expand(body) {
      const stops = [];
      let text = "", last = 0;
      for (const match of body.matchAll(/(?<!\\)\$(\d+)(?![\d$])/g)) {
        text += body.slice(last, match.index);
        stops.push({ order: Number(match[1]), pos: text.length });
        last = match.index + match[0].length;
      }
      return {
        text: text + body.slice(last),
        stops: stops.sort((a, b) => a.order - b.order)
      };
    }
    function previewMarkdown(row) {
      const body = row.body.trim();
      const markdown = /^(?:>|#{1,6}\s|\x60|~{3}|!\[|\[\[|\|)/.test(body);
      const bareMath = !markdown && !/\n|(?<!\\)\$(?!\d)/.test(body) && (/^\\[a-zA-Z]+/.test(body) || !/\p{Script=Han}/u.test(body) && /\\[a-zA-Z]+|[a-zA-Z0-9)][_^][\w{]/.test(body));
      if (row.mathPreview || bareMath) {
        const tex = (row.mathPreview || body).replace(
          /(?<!\\)\$\d+/g,
          "{\\square}"
        );
        return "$$\n" + tex + "\n$$";
      }
      return row.body.replace(/(?<!\\)\$(\d+)(?![\d$])/g, "\u25A1");
    }
    module2.exports = {
      indexNote: indexNote2,
      addToNote: addToNote2,
      removeEntry: removeEntry2,
      editEntry: editEntry2,
      setHeadingAliases: setHeadingAliases2,
      expand,
      previewMarkdown,
      searchKey,
      scopeKey,
      sameName,
      dictionaryHeader,
      tableCells,
      captureToNote: captureToNote2
    };
  }
});

// src/search.js
var require_search = __commonJS({
  "src/search.js"(exports2, module2) {
    var { searchKey } = require_format();
    function parseQuery(raw, separator, allowGroups = true) {
      const parts = [], pathAliases = [];
      let field = "", alias = "", inAlias = false, wiki = false, url = false;
      for (let i = 0; i < raw.length; i++) {
        const ch = raw[i];
        if (raw.startsWith("[[", i)) wiki = true;
        if (raw.startsWith("]]", i)) wiki = false;
        if (raw.startsWith("://", i)) url = true;
        if (!wiki && raw[i - 1] !== "\\") {
          if (allowGroups && ch === "/" && !url) {
            parts.push(field.trim());
            pathAliases.push(alias.trim());
            field = "";
            alias = "";
            inAlias = false;
            continue;
          }
          if (!inAlias && raw.startsWith(separator, i) && !raw.startsWith("://", i)) {
            inAlias = true;
            i += separator.length - 1;
            continue;
          }
        }
        if (inAlias) alias += ch;
        else field += ch;
      }
      return {
        path: parts,
        pathAliases,
        term: field.trim(),
        alias: alias.trim(),
        explicitAlias: inAlias
      };
    }
    var normalized = /* @__PURE__ */ new WeakMap();
    function prepare2(row) {
      const alias = row.alias;
      const values = [searchKey(row.body ?? row.name)];
      if (alias) {
        values.push(searchKey(alias));
        if (alias.includes("\u3001")) {
          for (const part of alias.split("\u3001"))
            if (part) values.push(searchKey(part));
        }
      }
      if (row.aliases) {
        for (const part of row.aliases) if (part) values.push(searchKey(part));
      }
      normalized.set(row, values);
      return values;
    }
    function matchRank(row, query) {
      if (!query) return 1;
      let rank = 3;
      for (const value of normalized.get(row) ?? prepare2(row)) {
        if (value === query) return 0;
        if (value.startsWith(query)) rank = 1;
        else if (rank === 3 && value.includes(query)) rank = 2;
      }
      return rank;
    }
    function candidates(index, raw, browse, separator, source, writable, capture = "default") {
      const shortcuts = source ? index.shortcuts.filter((s) => s.source === source) : index.shortcuts;
      const shortcut = !browse && shortcuts.find((s) => raw.startsWith(s.alias));
      if (shortcut) {
        const matches = shortcuts.filter((s) => s.alias === shortcut.alias);
        if (matches.length > 1)
          return matches.map((s) => ({
            type: "heading",
            label: s.path.join(" / ") + " \xB7 " + s.source.path,
            path: s.path,
            source: s.source
          }));
        source = shortcut.source;
      }
      const q = parseQuery(
        shortcut ? raw.slice(shortcut.alias.length).replace(/^\//, "") : raw,
        separator,
        capture !== "local"
      );
      if (shortcut) {
        q.path.unshift(...shortcut.path);
        q.pathAliases.unshift(...shortcut.path.map(() => ""));
      }
      const initial = !browse && !raw.trim();
      const parts = q.path.map(searchKey);
      function under(path, levels = path.length, exact = direct) {
        if (exact ? levels !== parts.length : levels < parts.length) return false;
        for (let i = 0; i < parts.length; i++)
          if (searchKey(path[i]) !== parts[i]) return false;
        return true;
      }
      const query = searchKey(q.term);
      let result = [];
      const direct = browse && !q.term || initial || shortcut && !q.term;
      if (q.explicitAlias && writable) {
        const exact = [];
        for (const h of index.headings) {
          if ((!source || h.source === source) && under(h.path, h.path.length - 1, true) && searchKey(h.path.at(-1)) === query && writable(h.source))
            exact.push({
              type: "alias",
              heading: h,
              source: h.source,
              alias: q.alias,
              label: h.name
            });
        }
        for (const e of index.entries) {
          if ((!source || e.source === source) && under(e.path, e.path.length, true) && (normalized.get(e)?.[0] ?? searchKey(e.body)) === query && writable(e.source))
            exact.push({
              type: "alias",
              entry: e,
              source: e.source,
              alias: q.alias,
              label: e.body
            });
        }
        if (exact.length) return exact;
      }
      if (browse || !initial && !q.explicitAlias) {
        for (const h of index.headings) {
          if (source && h.source !== source) continue;
          if (!under(h.path, h.path.length - 1)) continue;
          const rank = matchRank(h, query);
          if (rank < 3)
            result.push({
              type: "heading",
              heading: h,
              label: h.name,
              path: h.path,
              source: h.source,
              rank
            });
        }
      }
      const entries = browse && !q.path.length ? [] : index.entries;
      for (const e of entries) {
        if (source && e.source !== source) continue;
        if (!under(e.path)) continue;
        const rank = matchRank(e, query);
        if (rank < 3)
          result.push({
            type: "entry",
            entry: e,
            label: e.body,
            body: e.body,
            mathPreview: e.mathPreview,
            source: e.source,
            rank
          });
      }
      result.sort((a, b) => a.rank - b.rank);
      const names = /* @__PURE__ */ new Set(), repeated = /* @__PURE__ */ new Set();
      for (const row of result) {
        if (row.type !== "heading") continue;
        if (names.has(row.label)) repeated.add(row.label);
        names.add(row.label);
      }
      for (const row of result) {
        if (row.type === "heading" && repeated.has(row.label))
          row.label += " \xB7 " + row.source.path;
      }
      if (capture && !browse && q.term && !q.path.some((p) => !p) && (q.explicitAlias || !result.some((r) => r.rank === 0))) {
        const action = {
          type: "add",
          label: "\u5B58\u5165\u7D20\u6750\u7B14\u8BB0",
          ...q,
          local: capture === "local",
          rank: q.explicitAlias ? -2 : 4
        };
        if (q.explicitAlias) result.unshift(action);
        else result.push(action);
      }
      return result;
    }
    module2.exports = { prepare: prepare2, candidates, parseQuery };
  }
});

// src/headings.js
var require_headings = __commonJS({
  "src/headings.js"(exports2, module2) {
    var { indexNote: indexNote2, scopeKey, setHeadingAliases: setHeadingAliases2 } = require_format();
    function sectionEnd(index, h) {
      return index.headings.find((n) => n.line > h.line && n.level <= h.level)?.line ?? index.lines.length;
    }
    function snapshot(text, heading) {
      const index = indexNote2(text);
      const root = index.headings.find((h) => h.line === heading.line);
      if (!root) throw Error("Heading changed");
      const end = sectionEnd(index, root);
      const nested = index.headings.filter((h) => h.line >= root.line && h.line < end);
      return { index, root, end, nested };
    }
    function previewTree(text, heading) {
      const { index, end, nested } = snapshot(text, heading);
      const stack = [];
      let tree;
      nested.forEach((h, i) => {
        const aliases = new Set(h.aliasLines);
        const body = index.lines.slice(h.line + 1, nested[i + 1]?.line ?? end).filter((_, n) => !aliases.has(h.line + 1 + n)).join("\n").trim();
        const node = { name: h.name, level: h.level, body, children: [] };
        while (stack.length && stack.at(-1).level >= h.level) stack.pop();
        if (stack.length) stack.at(-1).children.push(node);
        else tree = node;
        stack.push(node);
      });
      return tree;
    }
    function removeHeading2(text, heading, withContents) {
      const { index, root, end, nested } = snapshot(text, heading), lines = index.lines;
      const segment = lines.splice(root.line, end - root.line);
      if (!withContents) {
        const aliases = new Set(root.aliasLines.map((n) => n - root.line));
        let shift = 0;
        const childLevels = [];
        for (const h of nested.slice(1)) {
          while (childLevels.length && childLevels.at(-1) >= h.level) childLevels.pop();
          if (!childLevels.length) shift = h.level - 1;
          const n = h.line - root.line;
          segment[n] = segment[n].replace(/^#+/, "#".repeat(h.level - shift));
          childLevels.push(h.level);
        }
        const keep = segment.filter((_, n) => n > 0 && !aliases.has(n));
        const pos = index.headings.find((h) => h.line < root.line || h.line >= end);
        const insert = pos ? pos.line >= end ? pos.line - (end - root.line) : pos.line : lines.length;
        if (keep.some((s) => s.trim())) lines.splice(insert, 0, "", ...keep, "");
      }
      return lines.join(text.includes("\r\n") ? "\r\n" : "\n");
    }
    function editHeading2(text, h, path, alias, locale) {
      if (!path.length || path.some((p) => !p.trim() || /[\r\n]/.test(p))) throw Error("\u8BF7\u8F93\u5165\u5B8C\u6574\u6807\u9898\u8DEF\u5F84 / Enter a heading path");
      const join = scopeKey, before = h.path, parent = path.slice(0, -1);
      if (parent.length >= before.length && join(parent.slice(0, before.length)) === join(before))
        throw Error("\u4E0D\u80FD\u79FB\u52A8\u5230\u81EA\u8EAB\u7684\u5B50\u5206\u7EC4 / Cannot move into a descendant");
      const idx = indexNote2(text);
      if (idx.headings.some((other) => other.line !== h.line && join(other.path) === join(path))) throw Error("\u76EE\u6807\u5DF2\u6709\u540C\u540D\u6807\u9898 / Heading already exists");
      const updated = setHeadingAliases2(text, h, alias.split("\u3001").map((a) => a.trim()).filter(Boolean), locale);
      const { index, root, end, nested } = snapshot(updated, h), lines = index.lines;
      const eol = text.includes("\r\n") ? "\r\n" : "\n";
      if (join(parent) === join(before.slice(0, -1))) {
        lines[root.line] = "#".repeat(root.level) + " " + path.at(-1);
        return lines.join(eol);
      }
      const section = lines.splice(root.line, end - root.line);
      const rest = indexNote2(lines.join(eol));
      let anchor, level = 0, depth = 0;
      for (; depth < parent.length; depth++) {
        const found = rest.headings.filter((n) => join(n.path) === join(parent.slice(0, depth + 1)));
        if (found.length > 1) throw Error("\u76EE\u6807\u8DEF\u5F84\u4E0D\u552F\u4E00 / Ambiguous destination");
        if (!found.length) break;
        anchor = found[0];
        level = anchor.level;
      }
      const prefix = [];
      for (const name of parent.slice(depth)) prefix.push("#".repeat(++level) + " " + name, "");
      const delta = level + 1 - root.level;
      for (const sub of nested) {
        if (sub.level + delta > 6) throw Error("\u6700\u591A\u516D\u7EA7\u6807\u9898 / Maximum heading depth is six");
        const i = sub.line - root.line;
        section[i] = sub === root ? "#".repeat(sub.level + delta) + " " + path.at(-1) : section[i].replace(/^#+/, "#".repeat(sub.level + delta));
      }
      lines.splice(anchor ? sectionEnd(rest, anchor) : lines.length, 0, "", ...prefix, ...section, "");
      return lines.join(eol);
    }
    module2.exports = { previewTree, removeHeading: removeHeading2, editHeading: editHeading2 };
  }
});

// src/triggers.js
var require_triggers = __commonJS({
  "src/triggers.js"(exports2, module2) {
    var marks = /* @__PURE__ */ new Map([
      ["\u3002", "."],
      ["\u3001", "/"],
      ["\u3010", "["],
      ["\u3011", "]"],
      ["\u300A", "<"],
      ["\u300B", ">"],
      ["\u201C", '"'],
      ["\u201D", '"'],
      ["\u2018", "'"],
      ["\u2019", "'"],
      ["\u2014", "-"],
      ["\u2026", "^"],
      ["\uFFE5", "$"],
      ["\xA5", "$"],
      ["\xB7", "`"],
      ["\uFF5E", "~"]
    ]);
    function fold(value, dual = true) {
      if (!dual) return value;
      return value.replace(
        /[\uFF01-\uFF5E。、【】《》“”‘’—…¥·￥]/g,
        (c) => marks.get(c) ?? String.fromCharCode(c.charCodeAt(0) - 65248)
      );
    }
    function starts(text, trigger, dual = false) {
      if (text.startsWith(trigger)) return true;
      if (!dual || text.length < trigger.length) return false;
      return fold(text.slice(0, trigger.length)) === fold(trigger);
    }
    function example(trigger) {
      const plain = fold(trigger);
      if (plain !== trigger) return plain;
      const zh = {
        ".": "\u3002",
        "[": "\u3010",
        "]": "\u3011",
        "<": "\u300A",
        ">": "\u300B",
        "-": "\u2014",
        "^": "\u2026",
        $: "\uFFE5",
        '"': "\u201C",
        "'": "\u2018"
      };
      return plain.replace(
        /[!-~]/g,
        (c) => zh[c] ?? String.fromCharCode(c.charCodeAt(0) + 65248)
      );
    }
    function collision(list, dual) {
      const seen = /* @__PURE__ */ new Map();
      for (const value of list) {
        if (!value) continue;
        const key = fold(value, !!dual);
        if (seen.has(key)) return [seen.get(key), value];
        seen.set(key, value);
      }
    }
    module2.exports = { fold, starts, example, collision };
  }
});

// src/features.js
var require_features = __commonJS({
  "src/features.js"(exports2, module2) {
    var { fold } = require_triggers();
    var names = ["custom", "local", "multi"];
    function enabled2(s, feature) {
      return s.advanced !== false && s.modules?.[feature] !== false;
    }
    function toggleModule(s, key, on) {
      const modules = Object.fromEntries(
        names.map((k) => [k, k === key ? on : enabled2(s, k)])
      );
      return { ...s, modules, advanced: names.some((k) => modules[k]) };
    }
    var guides = {
      custom: "rank",
      local: "local",
      multi: "routes",
      showBind: "slots",
      allowPreview: "reader",
      manualZoom: "zoom"
    };
    function guideFor(next, key, on) {
      const lesson = guides[key], p = next.progress;
      if (!lesson || p.guides?.[key] || p.offered?.[key] || p.done.includes(lesson) || p.steps[lesson] != null)
        return;
      next.progress = { ...p, guides: { ...p.guides, [key]: true } };
      return on ? lesson : void 0;
    }
    function derived(base) {
      return {
        browseTrigger: base ? base + Array.from(base).at(-1) : "",
        hereTrigger: base ? base + "." : "",
        locationTrigger: base ? base + "@" : ""
      };
    }
    function changeBase(s, base) {
      const next = { ...s, trigger: base }, old = derived(s.trigger), fresh = derived(base);
      if (base && s.trigger) {
        for (const key of Object.keys(old))
          if (s[key] === old[key]) next[key] = fresh[key];
      }
      return next;
    }
    function migrateRoutes(s, saved) {
      const auto = derived(s.trigger);
      const legacyTagged = saved.schema === void 0 && saved.advanced === void 0 && saved.modules === void 0 && saved.quickOnly === void 0 && !s.advanced && typeof saved.sourceTag === "string" && !!saved.sourceTag.trim();
      s.quickOnly = saved.quickOnly ?? !legacyTagged;
      s.showBind = saved.showBind === true;
      s.allowPreview = saved.allowPreview === true;
      s.manualZoom = saved.manualZoom === true;
      s.modules = Object.fromEntries(
        names.map((k) => [k, saved.modules?.[k] ?? s.advanced])
      );
      if (legacyTagged) {
        s.modules.multi = true;
        s.advanced = true;
      }
      s.advanced = s.advanced && names.some((k) => s.modules[k]);
      s.showHints = saved.showHints ?? true;
      s.vaultTrigger = saved.vaultTrigger ?? "";
      const legacyDefault = !saved.lastVersion || /^1\.3\.0-(?:alpha|beta)\./.test(saved.lastVersion);
      if (legacyDefault && (s.vaultTrigger === "//?" || s.trigger && s.vaultTrigger === s.trigger + "?") && saved.progress?.choices?.vaultTrigger !== "applied")
        s.vaultTrigger = "";
      const retired = saved.lastVersion === "1.3.0-beta.9" && !saved.locationTrigger;
      const existing = [
        s.trigger,
        s.browseTrigger,
        s.localTrigger,
        s.vaultTrigger,
        saved.locationTrigger,
        saved.hereTrigger,
        ...Array.isArray(s.profiles) ? s.profiles.map((p) => p?.trigger) : []
      ];
      for (const name of ["locationTrigger", "hereTrigger"]) {
        const key = auto[name];
        const free = key && !existing.some(
          (v) => typeof v === "string" && v && fold(v, s.dualTriggers) === fold(key, s.dualTriggers)
        );
        s[name] = saved[name] === void 0 || name === "locationTrigger" && retired ? free ? key : "" : saved[name];
      }
    }
    module2.exports = {
      enabled: enabled2,
      names,
      toggleModule,
      guideFor,
      derived,
      changeBase,
      migrateRoutes
    };
  }
});

// src/keyboard.js
var require_keyboard = __commonJS({
  "src/keyboard.js"(exports2, module2) {
    var active = /* @__PURE__ */ new WeakSet();
    var watched = /* @__PURE__ */ new WeakSet();
    function trackIME(el) {
      if (watched.has(el)) return;
      watched.add(el);
      const end = () => active.delete(el);
      el.addEventListener("compositionstart", () => active.add(el), true);
      el.addEventListener("compositionend", end, true);
      el.addEventListener("blur", end, true);
    }
    function imeKey(e) {
      return !!e && (active.has(e.currentTarget) || active.has(e.target) || e.isComposing || e.keyCode === 229 || e.key === "Process" || e.key === "Unidentified" || e.key === "Dead");
    }
    function editorComposing(menu) {
      return menu.compositionActive || menu.view.composing && !(menu.orphanedPreedit && menu.view.compositionStarted);
    }
    function composing(menu, event = menu.win?.event) {
      return editorComposing(menu) || active.has(menu.pickTarget) || event?.type === "keydown" && imeKey(event);
    }
    function context(menu) {
      if (menu.sourceInput) return "source";
      if (menu.detail) return "detail";
      if (menu.deleteAction) return "action";
      return menu.from == null ? "editor" : "results";
    }
    function formFocused(menu) {
      const el = menu?.view.dom?.ownerDocument?.activeElement;
      return !el?.closest?.(".prompt") && !!el?.closest?.("input,textarea,select,.modal");
    }
    function available(menu) {
      if (!menu?.popup?.isConnected || menu.from == null || !menu.focused || menu.destroyed || menu.deleteAction || menu.deleting || menu.saving || composing(menu))
        return false;
      const { selection, readOnly } = menu.view.state;
      return !readOnly && selection.main.empty && selection.ranges.length === 1;
    }
    var rowActions = {
      edit: ["\u7F16\u8F91\u5F53\u524D\u7D20\u6750\u6216\u5206\u7EC4", "Edit current snippet or group"],
      bind: ["\u4E3A\u5F53\u524D\u7D20\u6750\u7ED1\u952E", "Bind a key to current snippet"]
    };
    function resultActions(plugin, row, profile) {
      const list = [];
      const preview = row.type === "entry" && plugin.settings.allowPreview;
      if (row.origins?.size > 1) return preview ? ["expand", "origin"] : ["origin"];
      const editable = plugin.canDelete?.(row) || row.type === "heading" && row.heading && plugin.writable?.(row.source);
      if (editable) list.push("edit");
      if (preview) list.push("expand");
      if (editable) list.push("delete");
      if (row.entry?.localId && plugin.canPromote?.(row) !== false)
        list.push("promote");
      if (plugin.settings.showBind && require_features().enabled(plugin.settings, "custom") && !plugin.modal && row.type === "entry" && row.entry?.key && !row.entry.localId && !row.origins && profile.sort !== "fixed")
        list.push("bind");
      return list;
    }
    function cycle(items, current, back) {
      const i = items.indexOf(current);
      return items[(i + items.length + (back ? -1 : 1)) % items.length];
    }
    function rowCommand(menu, action, checking) {
      if (!available(menu) || context(menu) !== "results" || menu.locating || !Object.hasOwn(rowActions, action))
        return false;
      const row = menu.rows[menu.selected];
      if (!row || row.origins?.size > 1) return false;
      const button = menu.items?.children[menu.selected - menu.firstRendered]?.querySelector('button[data-action="' + action + '"]');
      if (!button || button.disabled || button.hidden) return false;
      if (!checking && !menu.win?.event?.repeat) void menu.runAction(row, action);
      return true;
    }
    function registerRowActions(plugin, t2) {
      for (const [action, labels] of Object.entries(rowActions))
        plugin.addCommand({
          id: "candidate-" + action,
          name: t2("\u5019\u9009 \xB7 ", "Result \xB7 ") + t2(...labels),
          checkCallback: (checking) => rowCommand(plugin.currentMenu(false), action, checking)
        });
    }
    var zoomKeys = ["smaller", "larger", "reset"];
    function allowed(settings, key) {
      return settings?.allowPreview === true && (!zoomKeys.includes(key) || settings.manualZoom === true);
    }
    module2.exports = {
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
      registerRowActions
    };
  }
});

// src/language.js
var require_language = __commonJS({
  "src/language.js"(exports2, module2) {
    var { getLanguage } = require("obsidian");
    function language2() {
      const locale = getLanguage?.() || document.documentElement.lang || navigator.language;
      return /^zh/i.test(locale) ? "zh" : "en";
    }
    function t2(zh, en) {
      return language2() === "zh" ? zh : en;
    }
    module2.exports = { language: language2, t: t2 };
  }
});

// src/draft.js
var require_draft = __commonJS({
  "src/draft.js"(exports2, module2) {
    var { tableCells } = require_format();
    function encodeDraft(v, kind) {
      const path = v.path.join("/");
      if (kind === "heading") return path + "\n- \u5206\u7EC4\u522B\u540D\uFF1A" + v.alias;
      if (kind === "table") {
        const cells = [v.alias, v.term, v.mathPreview || ""].map((s) => s.replace(/\|/g, "\\|"));
        return path + "\n| \u7247\u6BB5\u522B\u79F0 | \u63D2\u5165\u5185\u5BB9 | \u67E5\u627E\u6E32\u67D3 |\n| --- | --- | --- |\n| " + cells.join(" | ") + " |";
      }
      return path + "\n" + v.term + "\n- \u522B\u540D\uFF1A" + v.alias;
    }
    function decodeDraft(raw, kind) {
      const [first, ...lines] = raw.replace(/\r\n/g, "\n").split("\n");
      const path = first.trim() ? first.split("/").map((s) => s.trim()) : [];
      if (path.some((s) => !s)) throw Error("\u8DEF\u5F84\u542B\u6709\u7A7A\u6807\u9898 / Empty heading in path");
      if (kind === "table") {
        if (lines.length !== 3 || tableCells(lines[0]).length !== 3 || !tableCells(lines[1]).every((s) => /^:?-+:?$/.test(s))) throw Error("\u8BF7\u4FDD\u7559\u4E09\u5217\u8868\u683C\u683C\u5F0F / Keep the three-column table");
        const cells = tableCells(lines[2]);
        if (cells.length !== 3) throw Error("\u6570\u636E\u884C\u9700\u8981\u4E09\u5217 / Expected three cells");
        return { path, alias: cells[0], term: cells[1], mathPreview: cells[2] };
      }
      const label = kind === "heading" ? /^-\s*(?:分组别名|Heading aliases)[:：]\s*(.*)$/i : /^-\s*(?:别名|Alias)[:：]\s*(.*)$/i;
      const match = lines.at(-1)?.match(label);
      if (match) lines.pop();
      if (kind === "heading" && lines.some((s) => s.trim())) throw Error("\u8BF7\u5728\u9996\u884C\u586B\u5199\u6807\u9898\u8DEF\u5F84 / Put the heading path on the first line");
      return { path, alias: match?.[1]?.trim() || "", term: lines.join("\n") };
    }
    module2.exports = { encodeDraft, decodeDraft };
  }
});

// src/focus-field.js
var require_focus_field = __commonJS({
  "src/focus-field.js"(exports2, module2) {
    function focusField(field) {
      const doc = field.ownerDocument, win = doc.defaultView;
      const root = field.closest(".modal") || field.parentElement;
      let touched = false;
      const touch = () => {
        touched = true;
      };
      root.addEventListener("pointerdown", touch, true);
      root.addEventListener("keydown", touch, true);
      const apply = () => {
        if (!touched && field.isConnected && doc.activeElement !== field && (!doc.activeElement?.closest(".modal") || root.contains(doc.activeElement)))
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
    module2.exports = { focusField };
  }
});

// src/edit-modal.js
var require_edit_modal = __commonJS({
  "src/edit-modal.js"(exports2, module2) {
    var { imeKey, trackIME } = require_keyboard();
    var {
      Modal,
      Notice: Notice2,
      ButtonComponent,
      Component,
      MarkdownRenderer
    } = require("obsidian");
    var { t: t2 } = require_language();
    var { previewTree } = require_headings();
    var { encodeDraft, decodeDraft } = require_draft();
    var SourceModal = class extends Modal {
      constructor(plugin, row, saved) {
        super(plugin.app);
        this.plugin = plugin;
        this.row = row;
        this.saved = saved;
      }
      setup(title) {
        this.modalEl.addClass("note-snippets-dialog");
        this.setTitle(title);
        this.contentEl.createEl("small", {
          cls: "ns-source",
          text: this.row.source?.path || this.plugin.settings.source || t2("\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0", "Default snippet note")
        });
      }
      field(label, value, multiline = false) {
        const wrapper = this.contentEl.createEl("label", { cls: "ns-field" });
        wrapper.createSpan({ text: label });
        const input = wrapper.createEl(multiline ? "textarea" : "input");
        input.value = value;
        return input;
      }
      footer(message, label, save) {
        const footer = this.contentEl.createDiv({ cls: "ns-footer" });
        footer.createEl("small", { text: message });
        new ButtonComponent(footer).setButtonText(label).setCta().onClick(save);
      }
      async commit(write, message) {
        if (this.busy) return;
        this.busy = true;
        try {
          await write();
          this.close();
          this.saved?.();
          new Notice2(message);
        } catch (e) {
          new Notice2(e.message);
        } finally {
          this.busy = false;
        }
      }
      onClose() {
        this.contentEl.empty();
      }
    };
    var EditSnippetModal2 = class extends SourceModal {
      onOpen() {
        const { row, plugin } = this, capture = row.capture !== void 0, heading = !!row.heading;
        const local = row.local || row.entry?.localId;
        this.setup(
          local ? row.source?.canvas ? t2("\u672C\u767D\u677F\u7D20\u6750", "This canvas") : t2("\u672C\u7BC7\u7D20\u6750", "This note") : capture ? t2("\u6536\u5F55\u9009\u533A", "Save selection") : heading ? t2("\u7F16\u8F91\u6807\u9898", "Edit heading") : t2("\u7F16\u8F91\u7D20\u6750", "Edit snippet")
        );
        const v = {
          path: (row.heading || row.entry)?.path || [],
          alias: heading ? row.heading.aliases.join("\u3001") : row.entry?.alias || "",
          term: capture ? row.capture : row.entry?.body || "",
          mathPreview: row.entry?.mathPreview || ""
        };
        const kind = heading ? "heading" : row.entry?.cell || capture && !/\n|^\s*(?:>|\x60{3}|~{3}|\$\$)/.test(v.term) ? "table" : "block";
        let read, focus, original;
        if (local) {
          const alias = this.field(
            t2("\u522B\u540D\uFF08\u53EF\u7559\u7A7A\uFF09", "Alias (optional)"),
            v.alias
          );
          const body = this.field(t2("\u63D2\u5165\u5185\u5BB9", "Content"), v.term, true);
          body.rows = 4;
          const preview = this.field(
            t2("\u6570\u5B66\u9884\u89C8\uFF08\u53EF\u9009\uFF09", "Math preview (optional)"),
            v.mathPreview
          );
          focus = alias;
          read = () => ({
            path: [],
            term: body.value,
            alias: alias.value.trim(),
            mathPreview: preview.value.trim()
          });
        } else if (plugin.settings.compactEditor) {
          original = encodeDraft(v, kind);
          const input = this.field(
            t2("\u5206\u7EC4\u8DEF\u5F84\u4E0E\u539F\u6587", "Path and Markdown"),
            original,
            true
          );
          input.classList.add("ns-compact");
          input.rows = Math.min(15, Math.max(5, original.split("\n").length + 1));
          read = () => decodeDraft(input.value, kind);
          focus = input;
          input.setSelectionRange(0, 0);
        } else {
          const path = this.field(
            heading ? t2("\u5B8C\u6574\u6807\u9898\u8DEF\u5F84\uFF08\u542B\u6807\u9898\u540D\uFF09", "Heading path including name") : t2("\u6240\u5728\u5206\u7EC4", "Group path"),
            v.path.join("/")
          );
          path.placeholder = t2(
            "\u7B14\u8BB0\u5F00\u5934\uFF1B\u6216\u8F93\u5165 \u4E00\u7EA7\u6807\u9898/\u5B50\u6807\u9898",
            "Top of note, or Heading/Subheading"
          );
          const list = this.contentEl.createEl("datalist");
          list.id = "ns-path-" + Date.now();
          const source = row.source?.path || plugin.settings.source;
          for (const h of plugin.index.headings.filter(
            (h2) => h2.source.path === source
          ))
            list.createEl("option", { attr: { value: h.path.join("/") } });
          path.setAttribute("list", list.id);
          const body = heading ? null : this.field(t2("\u63D2\u5165\u5185\u5BB9", "Content"), v.term, true);
          if (body)
            body.rows = Math.min(12, Math.max(3, v.term.split("\n").length));
          const alias = this.field(t2("\u522B\u540D", "Aliases"), v.alias);
          alias.placeholder = t2("\u591A\u4E2A\u522B\u540D\u7528\u300C\u3001\u300D\u5206\u9694", "Separate aliases with \u3001");
          const preview = kind === "table" ? this.field(
            t2("\u6570\u5B66\u9884\u89C8\uFF08\u53EF\u9009\uFF09", "Math preview (optional)"),
            v.mathPreview
          ) : null;
          read = () => ({
            path: path.value.trim() ? path.value.split("/").map((x) => x.trim()) : [],
            alias: alias.value.trim(),
            term: body?.value ?? "",
            mathPreview: preview?.value ?? ""
          });
          focus = path;
        }
        const save = () => this.commit(
          () => {
            const data = read();
            if (data.path.some((s) => !s.trim()) || !heading && !data.term.trim())
              throw Error(
                t2("\u8BF7\u68C0\u67E5\u5185\u5BB9\u53CA\u6807\u9898\u8DEF\u5F84", "Check the content and heading path")
              );
            if (local) return plugin.changeLocal(row.source, row.entry, data);
            return capture ? plugin.captureSelection(data) : plugin.editSnippet(row, data);
          },
          local ? row.source?.canvas ? t2("\u5DF2\u4FDD\u5B58\u5230\u672C\u767D\u677F", "Saved to this canvas") : t2("\u5DF2\u4FDD\u5B58\u5230\u672C\u7BC7", "Saved to this note") : t2("\u5DF2\u4FDD\u5B58\u5230\u7D20\u6750\u7B14\u8BB0", "Saved to snippet note")
        );
        this.footer(
          capture ? t2(
            "Enter \u9ED8\u8BA4\u6536\u5F55 \xB7 Ctrl/\u2318 + Enter \u4FDD\u5B58",
            "Enter to capture \xB7 Ctrl/\u2318 + Enter to save"
          ) : t2("Ctrl/\u2318 + Enter \u4FDD\u5B58", "Ctrl/\u2318 + Enter to save"),
          capture ? t2("\u6536\u5F55", "Save selection") : t2("\u4FDD\u5B58", "Save"),
          save
        );
        trackIME(this.contentEl);
        this.contentEl.addEventListener("keydown", (e) => {
          if (e.key !== "Enter" || e.defaultPrevented || imeKey(e) || e.repeat || e.shiftKey)
            return;
          if (e.ctrlKey || e.metaKey || e.target.tagName === "INPUT" || capture && e.target === focus && focus.value === original) {
            e.preventDefault();
            e.stopPropagation();
            void save();
          }
        });
        require_focus_field().focusField(focus);
      }
    };
    var DeleteHeadingModal = class extends SourceModal {
      onOpen() {
        const { row, plugin } = this;
        this.setup(t2("\u5220\u9664\u6807\u9898", "Delete heading") + " \xB7 " + row.heading.name);
        const record = plugin.sources.get(row.source);
        if (!record?.indexed?.headings.includes(row.heading)) {
          this.close();
          new Notice2(t2("\u6765\u6E90\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9", "Source changed. Select again."));
          return;
        }
        const tree = previewTree(record.text, row.heading);
        const area = this.contentEl.createDiv({ cls: "ns-tree" });
        this.renderer = new Component();
        this.renderer.load();
        const render = (host, node) => {
          if (node.body) {
            const el = host.createDiv({ cls: "markdown-rendered ns-section-body" });
            MarkdownRenderer.render(
              this.app,
              node.body,
              el,
              row.source.path,
              this.renderer
            ).catch(() => {
              el.textContent = node.body;
            });
          }
          for (const child of node.children) {
            const details = host.createEl("details");
            details.createEl("summary", { text: child.name });
            details.addEventListener("toggle", () => {
              if (details.open && !details.dataset.drawn) {
                details.dataset.drawn = "1";
                render(details, child);
              }
            });
          }
        };
        render(area, tree);
        if (!tree.children.length && !tree.body)
          area.createEl("small", { text: t2("\u7A7A\u6807\u9898", "Empty heading") });
        const opt = this.contentEl.createEl("label", { cls: "ns-danger-option" }), checkbox = opt.createEl("input", { attr: { type: "checkbox" } });
        opt.createSpan({
          text: t2(
            "\u540C\u65F6\u5220\u9664\u5168\u90E8\u5B50\u6807\u9898\u53CA\u5185\u5BB9",
            "Also delete all descendants and content"
          )
        });
        const submit = () => this.commit(
          () => plugin.deleteHeading(row, checkbox.checked),
          t2("\u5DF2\u5220\u9664\u6807\u9898", "Heading deleted")
        );
        this.footer(
          t2(
            "\u9ED8\u8BA4\u4FDD\u7559\u7D20\u6750\uFF0C\u5B50\u6807\u9898\u63D0\u5347\u4E3A\u9876\u5C42\u3002",
            "Content is kept; child headings become top-level."
          ),
          t2("\u4EC5\u5220\u9664\u6807\u9898", "Remove heading"),
          submit
        );
        const button = this.contentEl.querySelector(".ns-footer button");
        checkbox.addEventListener("change", () => {
          button.textContent = checkbox.checked ? t2("\u5220\u9664\u5168\u90E8\u5185\u5BB9", "Delete all content") : t2("\u4EC5\u5220\u9664\u6807\u9898", "Remove heading");
          button.classList.toggle("mod-warning", checkbox.checked);
        });
      }
      onClose() {
        this.renderer?.unload();
        super.onClose();
      }
    };
    module2.exports = { EditSnippetModal: EditSnippetModal2, DeleteHeadingModal };
  }
});

// src/profiles.js
var require_profiles = __commonJS({
  "src/profiles.js"(exports2, module2) {
    var { fold, starts } = require_triggers();
    var { enabled: enabled2 } = require_features();
    var { candidates } = require_search();
    var { scopeKey, searchKey } = require_format();
    var baseKeys = {
      toggle: "Tab",
      next: "",
      prev: "",
      accept: "",
      edit: "",
      back: "",
      open: "",
      direct: "123456789"
    };
    var builtin = ["search", "browse"];
    function profiles2(s) {
      const routes = baseProfiles(s);
      if (s.quickOnly !== void 0) {
        if ((s.quickOnly || !enabled2(s, "multi")) && s.source)
          routes[0].source = "quick";
        const extras = [
          ["nsVault", "vaultTrigger", "\u5168\u90E8\u6765\u6E90", "All sources"],
          [
            "nsLocation",
            "locationTrigger",
            "\u6309\u7B14\u8BB0\u6216\u6587\u4EF6\u5939\u67E5\u627E",
            "Notes and folders"
          ],
          ["nsHere", "hereTrigger", "\u672C\u7BC7\u6216\u672C\u767D\u677F", "This note or canvas"]
        ];
        for (const [id, trigger, zh, en] of extras) {
          if (!enabled2(s, id === "nsHere" ? "local" : "multi")) continue;
          if (routes.some((p) => p.id === id)) continue;
          routes.push({
            id,
            trigger: s[trigger] || "",
            zh,
            en,
            source: id === "nsHere" ? "local" : "all",
            sort: id === "nsHere" ? "recent" : "original",
            mode: "search",
            route: true
          });
        }
      }
      return routes;
    }
    function baseProfiles(s) {
      if (!enabled2(s, "custom"))
        return [
          {
            id: "search",
            source: "all",
            mode: "search",
            sort: "original",
            trigger: s.trigger
          },
          {
            id: "browse",
            source: "all",
            mode: "search",
            sort: "original",
            trigger: s.browseTrigger
          }
        ];
      return [
        {
          id: "search",
          source: "all",
          sort: "smart",
          mode: "search",
          ...s.primary,
          trigger: s.trigger
        },
        {
          id: "browse",
          source: "all",
          sort: "original",
          mode: "search",
          ...s.browser,
          trigger: s.browseTrigger
        },
        ...(s.profiles || []).filter((p) => p.enabled !== false)
      ];
    }
    function keysFor(s, p) {
      return { ...baseKeys, ...s.keys, ...p?.keys };
    }
    function keyError(keys) {
      const all = Object.entries(keys).filter(([k, v]) => k !== "direct" && v).map(([, v]) => v.toLowerCase()).concat(Array.from(keys.direct.toLowerCase()));
      if (all.some((k) => k !== "tab" && !/^\S$/u.test(k)) || keys.direct.length > 26)
        return "invalid";
      if (new Set(all).size !== all.length) return "duplicate";
    }
    function triggerConflict(s, p) {
      if (!p.trigger) return false;
      const key = fold(p.trigger, !!s.dualTriggers);
      const existing = [
        s.trigger,
        s.browseTrigger,
        s.localTrigger,
        s.vaultTrigger,
        s.locationTrigger,
        s.hereTrigger,
        ...(s.profiles || []).filter((o) => o.id !== p.id).map((o) => o.trigger)
      ];
      return existing.some(
        (other) => other && fold(other, !!s.dualTriggers) === key
      );
    }
    function detect(list, raw, dual = false) {
      let best;
      for (const p of list)
        if (p.trigger && (!best || best.trigger.length < p.trigger.length) && starts(raw, p.trigger, dual))
          best = p;
      return best;
    }
    function fingerprint(text) {
      let a = 2166136261, b = 2654435769;
      for (let i = 0; i < text.length; i++) {
        const n = text.charCodeAt(i);
        a = Math.imul(a ^ n, 16777619);
        b = Math.imul(b ^ n, 1540483477);
      }
      return (a >>> 0).toString(36) + "." + (b >>> 0).toString(36);
    }
    function entryKey2(e) {
      return e.localId ? "L:" + e.localId : "F:" + e.source.path + "\n" + fingerprint(JSON.stringify([e.path, e.body]));
    }
    function library(data = {}) {
      const notes = { ...data.notes }, usage = { ...data.usage };
      for (const dict of [notes, usage]) {
        for (const key of Object.keys(dict)) {
          const board = /^(N:.*\.canvas)#card:[^/]+$/i.exec(key)?.[1];
          if (!board) continue;
          if (dict === notes) {
            notes[board] = [...notes[board] || [], ...notes[key]];
          } else {
            const history = { ...usage[board] };
            for (const [id, stats] of Object.entries(usage[key])) {
              const prev = history[id];
              history[id] = {
                n: (prev?.n || 0) + stats.n,
                time: Math.max(prev?.time || 0, stats.time)
              };
            }
            usage[board] = history;
          }
          delete dict[key];
        }
      }
      return { notes, usage };
    }
    function noteKey2(path) {
      return "N:" + path;
    }
    function localEntries(lib, path) {
      if (!path) return [];
      return (lib.notes[noteKey2(path)] || []).map((v) => ({
        ...v,
        path: [],
        source: {
          path,
          .../\.canvas$/i.test(path) ? { canvas: { path } } : {}
        },
        key: "L:" + v.localId
      }));
    }
    function localValue2(data, id) {
      return {
        body: data.term,
        alias: data.alias || "",
        mathPreview: data.mathPreview || "",
        localId: id
      };
    }
    function trimMap(list, limit) {
      const names = Object.keys(list);
      if (names.length > limit)
        for (const k of names.sort((a, b) => list[b].time - list[a].time).slice(limit))
          delete list[k];
    }
    function recordUse2(lib, key, path, now = Date.now()) {
      if (!key) return;
      const add = (bucket, limit) => {
        const h = lib.usage[bucket] ??= {};
        const m = h[key] ??= { n: 0, time: 0 };
        m.n++;
        m.time = now;
        trimMap(h, limit);
      };
      if (path) add(noteKey2(path), 160);
      if (!key.startsWith("L:")) add("global", 1600);
    }
    function forget2(lib, key) {
      for (const h of Object.values(lib.usage)) delete h[key];
    }
    function relocate2(lib, s, oldPath, next) {
      let changed = false;
      const change = (path) => path === oldPath || path.startsWith(oldPath + "/") ? next == null ? null : next + path.slice(oldPath.length) : path;
      const move = (obj, key, to) => {
        if (key === to) return;
        changed = true;
        if (to !== null) obj[to] = obj[key];
        delete obj[key];
      };
      for (const dict of [lib.notes, lib.usage]) {
        for (const k of Object.keys(dict)) {
          if (!k.startsWith("N:")) continue;
          const path = change(k.slice(2));
          move(dict, k, path === null ? null : noteKey2(path));
        }
      }
      function keyPath(k) {
        if (!k?.startsWith("F:")) return k;
        const i = k.indexOf("\n"), path = change(k.slice(2, i));
        return path === null ? null : "F:" + path + k.slice(i);
      }
      for (const h of Object.values(lib.usage))
        for (const k of Object.keys(h)) move(h, k, keyPath(k));
      for (const p of [s.primary, s.browser, ...s.profiles || []].filter(
        Boolean
      )) {
        for (const target of profileTargets(p)) {
          if (target.file && next != null && target.file !== change(target.file)) {
            target.file = change(target.file);
            changed = true;
          }
        }
        if (p.slots)
          p.slots = p.slots.map((k) => {
            const key = keyPath(k);
            if (k !== key) changed = true;
            return key;
          });
      }
      return changed;
    }
    function profileTargets(p) {
      return Array.isArray(p.extraScopes) ? [p, ...p.extraScopes] : [p];
    }
    function sourceIndex(index, local, p, s) {
      const file = p.source === "default" ? s.source : p.file;
      if (p.source === "local")
        return { entries: local, headings: [], shortcuts: [] };
      if (p.source === "all" || !p.source)
        return local.length ? { ...index, entries: [...local, ...index.entries] } : index;
      const targets = /* @__PURE__ */ new Map();
      for (const target of p.source === "default" ? [{ file }] : profileTargets(p)) {
        if (!target.file) continue;
        const parts = p.source === "group" ? target.group?.split("/").map((x) => x.trim()).filter(Boolean) : [];
        if (p.source === "group" && !parts?.length) continue;
        if (!targets.has(target.file)) targets.set(target.file, /* @__PURE__ */ new Map());
        const depths = targets.get(target.file);
        if (!depths.has(parts.length)) depths.set(parts.length, /* @__PURE__ */ new Set());
        depths.get(parts.length).add(scopeKey(parts));
      }
      const accept = (e) => {
        const depths = targets.get(e.source.path);
        if (!depths) return false;
        for (const [depth, paths] of depths)
          if (!depth || e.path.length >= depth && paths.has(scopeKey(e.path.slice(0, depth))))
            return true;
        return false;
      };
      return {
        entries: index.entries.filter(accept),
        headings: index.headings.filter(accept),
        shortcuts: index.shortcuts.filter(accept)
      };
    }
    function asRow(entry, rank = 0) {
      return {
        type: "entry",
        entry,
        label: entry.body,
        body: entry.body,
        mathPreview: entry.mathPreview,
        source: entry.source,
        rank
      };
    }
    function rankRows(rows, p, lib, path, raw, now = Date.now()) {
      const local = lib.usage[noteKey2(path)] || {}, global = lib.usage.global || {};
      const query = searchKey(raw), mode = p.sort;
      const score = (m) => m ? Math.log2(1 + m.n) + 1 / (1 + Math.max(0, now - m.time) / 864e5) : 0;
      const decorated = rows.map((row, i) => {
        const e = row.entry;
        const id = e?.key, a = local[id], b = global[id];
        const value = mode === "recent" ? Math.max(a?.time || 0, b?.time || 0) : mode === "frequent" ? b?.n || a?.n || 0 : mode === "smart" ? score(a) * 3 + score(b) + (e?.localId ? 2 : 0) : 0;
        const exact = query && e?.alias?.split("\u3001").some((v) => searchKey(v.trim()) === query);
        return { row, i, value, rank: exact ? -1 : row.rank ?? 0 };
      });
      return decorated.sort((a, b) => a.rank - b.rank || b.value - a.value || a.i - b.i).map((x) => x.row);
    }
    function findRows(plugin, p, owner, raw, scope, browse = false, unbounded = false, within = null) {
      const path = typeof owner === "string" ? owner : owner?.path;
      const s = plugin.settings, lib = plugin.library;
      const base = within ?? plugin.index;
      if (p.source === "quick") {
        const file = plugin.app?.vault?.getFileByPath?.(s.source);
        within = plugin.sources?.get(file)?.indexed ?? sourceIndex(base, [], { source: "default" }, s);
      }
      if ((!lib || s.advanced === false) && !p.route)
        return candidates(
          within ?? base,
          raw,
          browse,
          s.aliasSeparator,
          scope,
          plugin.writable?.bind(plugin)
        );
      const local = !lib || !enabled2(s, "local") ? [] : localEntries(lib, path);
      if (lib && enabled2(s, "local") && !(p.route && p.id === "nsHere") && owner?.canvas && owner.note?.path && owner.note.path !== path)
        local.push(...localEntries(lib, owner.note.path));
      if (!within && !p.extraScopes?.length && ["default", "group", "file"].includes(p.source)) {
        const file = plugin.app?.vault?.getFileByPath?.(
          p.source === "default" ? s.source : p.file
        );
        if (file) within = plugin.sources?.get(file)?.indexed;
      }
      const idx = sourceIndex(
        within ?? base,
        p.route && p.source !== "local" ? [] : local,
        p.source === "quick" ? { source: "all" } : p,
        s
      );
      const localSearch = p.id === "nsHere" || p.id === "localSave";
      const initial = !raw.trim() && !browse;
      const ordinary = builtin.includes(p.id);
      let rows;
      if (p.sort === "fixed") {
        const entries = new Map(idx.entries.map((e) => [e.key, e]));
        const counts = /* @__PURE__ */ new Map();
        for (const e of idx.entries)
          counts.set(e.key, (counts.get(e.key) || 0) + 1);
        const q = searchKey(raw);
        rows = [];
        (p.slots || []).forEach((key, i) => {
          const e = entries.get(key);
          if (!e || counts.get(key) !== 1 || q && !searchKey(e.alias + " " + e.body).includes(q))
            return;
          rows.push({ ...asRow(e), slot: i });
        });
      } else if (initial && p.route && p.source !== "local") {
        const top = candidates(idx, "", true, s.aliasSeparator);
        rows = top.concat(
          idx.entries.filter((e) => !e.path.length).map((e) => asRow(e))
        );
      } else if (initial && !ordinary) {
        rows = idx.entries.map((e) => asRow(e));
      } else if (initial && p.sort === "smart") {
        const used = lib.usage[noteKey2(path)] || {};
        rows = idx.entries.filter((e) => !e.path.length || used[e.key]).map((e) => asRow(e));
      } else {
        rows = candidates(
          idx,
          raw,
          browse,
          s.aliasSeparator,
          scope,
          localSearch && path ? (file) => file.path === path : ordinary ? plugin.writable?.bind(plugin) : void 0,
          localSearch && path ? "local" : ordinary ? "default" : false
        );
        if (p.id === "search" && s.quickOnly)
          rows = rows.filter((r) => r.type !== "add" || !!s.source);
      }
      if (p.sort !== "fixed" && p.sort !== "original" && rows.length > 1)
        rows = rankRows(rows, p, lib, path, raw);
      return !unbounded && p.limit ? rows.slice(0, p.limit) : rows;
    }
    module2.exports = {
      baseKeys,
      builtin,
      profiles: profiles2,
      keysFor,
      keyError,
      triggerConflict,
      detect,
      entryKey: entryKey2,
      library,
      noteKey: noteKey2,
      localEntries,
      localValue: localValue2,
      recordUse: recordUse2,
      relocate: relocate2,
      forget: forget2,
      sourceIndex,
      profileTargets,
      rankRows,
      findRows
    };
  }
});

// src/preview.js
var require_preview = __commonJS({
  "src/preview.js"(exports2, module2) {
    function markMatch(target, query) {
      const needle = query?.trim().toLowerCase();
      if (!needle || needle.length > 100) return;
      const doc = target.ownerDocument;
      const walker = doc.createTreeWalker(
        target,
        doc.defaultView.NodeFilter.SHOW_TEXT
      );
      for (let n = 0; n < 80 && walker.nextNode(); n++) {
        const node = walker.currentNode;
        if (node.parentElement.closest(
          "pre,code,.math,mjx-container,svg,mark,.internal-embed,script,style,button,textarea,[contenteditable=true]"
        ))
          continue;
        const i = node.data.toLowerCase().indexOf(needle);
        if (i < 0 || node.data.slice(i, i + needle.length).toLowerCase() !== needle)
          continue;
        const mark = doc.createElement("mark");
        mark.className = "ns-hit";
        const text = node.splitText(i);
        text.splitText(needle.length);
        text.replaceWith(mark);
        mark.append(text);
        break;
      }
    }
    function fitScale(width, mathWidth, current) {
      if (!width || !mathWidth) return current;
      return Math.max(
        50,
        Math.min(100, Math.floor((width - 6) * current / mathWidth))
      );
    }
    module2.exports = { markMatch, fitScale };
  }
});

// src/conflicts.js
var require_conflicts = __commonJS({
  "src/conflicts.js"(exports2, module2) {
    var { fold, starts } = require_triggers();
    var fields = {
      trigger: ["\u641C\u7D22\u7D20\u6750", "Search snippets"],
      browseTrigger: ["\u6D4F\u89C8\u7D20\u6750\u5206\u7EC4", "Browse groups"],
      hereTrigger: ["\u641C\u7D22\u4E34\u65F6\u7D20\u6750", "Local snippets"],
      locationTrigger: ["\u6309\u8DEF\u5F84\u67E5\u627E\u7D20\u6750", "Find by path"],
      vaultTrigger: ["\u641C\u7D22\u5168\u90E8\u6765\u6E90", "All sources"],
      localTrigger: ["\u65E7\u7248\u4E34\u65F6\u6536\u5F55", "Legacy local capture"],
      aliasSeparator: ["\u6536\u5F55\u522B\u540D\u5206\u9694\u7B26", "Alias separator"],
      pagePrev: ["\u4E0A\u4E00\u9875", "Previous page"],
      pageNext: ["\u4E0B\u4E00\u9875", "Next page"]
    };
    var actions = {
      toggle: ["\u5207\u6362\u641C\u7D22\u4E0E\u9009\u62E9", "Switch mode"],
      next: ["\u4E0B\u4E00\u6761", "Next"],
      prev: ["\u4E0A\u4E00\u6761", "Previous"],
      accept: ["\u786E\u8BA4", "Accept"],
      edit: ["\u7F16\u8F91", "Edit"],
      back: ["\u4E0A\u4E00\u7EA7", "Parent"],
      open: ["\u8FDB\u5165\u5206\u7EC4", "Open group"],
      direct: ["\u76F4\u9009\u952E", "Direct key"]
    };
    function triggerRows(s, external = false) {
      const rows = Object.entries(fields).map(([key, name]) => ({
        key,
        name,
        value: s[key] || "",
        page: key.startsWith("page") || key === "aliasSeparator",
        external
      }));
      for (const p of s.profiles || []) {
        if (external && p.enabled === false) continue;
        rows.push({
          key: "profile:" + p.id,
          name: ["\u81EA\u5B9A\u4E49\u641C\u7D22 \xB7 " + p.name, "Custom search \xB7 " + p.name],
          value: p.trigger || "",
          external
        });
      }
      return rows;
    }
    function triggerPairs(s, other) {
      const pairs = [], seen = /* @__PURE__ */ new Map(), local = triggerRows(s).filter((r) => r.value);
      for (const row of local) {
        const code = (row.page ? "P" : "T") + fold(row.value, !!s.dualTriggers);
        if (seen.has(code)) pairs.push([seen.get(code), row]);
        else seen.set(code, row);
      }
      if (other && s.characterTriggers && other.characterTriggers !== false) {
        const dual = s.dualTriggers || other.dualTriggers;
        for (const b of triggerRows(other, true)) {
          if (b.page || !b.value) continue;
          for (const a of local)
            if (!a.page && (starts(a.value, b.value, dual) || starts(b.value, a.value, dual)))
              pairs.push([a, b]);
        }
      }
      return pairs;
    }
    function keyGroups(keys) {
      const byKey = /* @__PURE__ */ new Map();
      for (const [field, value] of Object.entries(keys)) {
        if (!value || !actions[field]) continue;
        const list = field === "direct" ? Array.from(value) : [value];
        list.forEach((key, index) => {
          const id = key.toLowerCase();
          if (!byKey.has(id)) byKey.set(id, []);
          byKey.get(id).push({ field, index, key });
        });
      }
      return [...byKey.values()].filter((group) => group.length > 1);
    }
    function keyCaption(row, t2) {
      return t2(...actions[row.field]) + (row.field === "direct" ? " #" + (row.index + 1) : "");
    }
    function keyMessage(keys, t2) {
      return keyGroups(keys).map((g) => g[0].key + " \xB7 " + g.map((r) => keyCaption(r, t2)).join(" \u2194 ")).join(" / ");
    }
    function pageOwners(s, value, t2) {
      if (!value) return [];
      const { enabled: enabled2 } = require_features(), { profiles: profiles2, keysFor } = require_profiles();
      const norm = (x) => fold(x || "", s.dualTriggers);
      const out = [];
      const routes = profiles2(s);
      if (s.characterTriggers) {
        const active = new Set(routes.map((p) => p.trigger));
        if (enabled2(s, "local")) active.add(s.localTrigger);
        for (const row of triggerRows(s)) {
          if (row.page || !row.value || !active.has(row.value)) continue;
          if (routes.some(
            (p) => p.trigger && norm(row.value).startsWith(norm(p.trigger + value))
          ))
            out.push(t2(...row.name) + "\u300C" + row.value + "\u300D");
        }
      }
      if (enabled2(s, "custom")) {
        const labels = new Map(triggerRows(s).map((r) => [r.key, t2(...r.name)]));
        for (const p of routes) {
          if (p.sort === "fixed") continue;
          const keys = keysFor(s, p);
          for (const [field, key] of Object.entries(keys)) {
            if (!actions[field] || !key) continue;
            const index = (field === "direct" ? Array.from(key) : [key]).findIndex(
              (k) => norm(k).toLowerCase() === norm(value).toLowerCase()
            );
            if (index < 0) continue;
            const owner = p.keys ? p.name || labels.get(p.id === "search" ? "trigger" : "browseTrigger") : t2("\u901A\u7528\u9009\u62E9\u6309\u952E", "Selection keys");
            out.push(owner + " \xB7 " + keyCaption({ field, index }, t2));
          }
        }
      }
      return [...new Set(out)];
    }
    function localOwners(s, layer, key, shift, t2) {
      if (layer === "fields") return [];
      if (layer === "results" && key === "ARROWRIGHT" && !shift)
        return [t2("\u6253\u5F00\u5019\u9009\u64CD\u4F5C\u6216\u8FDB\u5165\u4E0B\u4E00\u7EA7", "Open actions or enter a group")];
      if (key === "SPACE") {
        if (shift || s.confirmKey === "enter")
          return layer === "detail" ? [] : [t2("\u8F93\u5165\u5B57\u9762\u7A7A\u683C", "Type a space")];
        return [t2("\u7A7A\u683C\u786E\u8BA4\u5019\u9009", "Space accepts the result")];
      }
      if (key === "ENTER" && s.confirmKey !== "space")
        return [t2("\u56DE\u8F66\u786E\u8BA4", "Enter to accept")];
      if ([
        "ESCAPE",
        "ESC",
        "PAGEUP",
        "PAGEDOWN",
        "ARROWUP",
        "ARROWDOWN",
        "ARROWLEFT",
        "ARROWRIGHT"
      ].includes(key))
        return [t2("\u5F53\u524D\u5C42\u5BFC\u822A\u6216\u8FD4\u56DE", "Navigation or back")];
      if (layer === "detail") return [];
      const owners = pageOwners(s, key, t2);
      if (s.paging && [s.pageNext, s.pagePrev].some((k) => k && k.toUpperCase() === key))
        owners.push(t2("\u5019\u9009\u7FFB\u9875", "Result paging"));
      return owners;
    }
    module2.exports = {
      localOwners,
      pageOwners,
      triggerRows,
      triggerPairs,
      keyGroups,
      keyCaption,
      keyMessage
    };
  }
});

// src/hotkeys.js
var require_hotkeys = __commonJS({
  "src/hotkeys.js"(exports2, module2) {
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
        Mod: mac ? "\u2318" : "Ctrl",
        Ctrl: mac ? "\u2303" : "Ctrl",
        Meta: mac ? "\u2318" : "Meta",
        Alt: mac ? "\u2325" : "Alt",
        Shift: mac ? "\u21E7" : "Shift"
      };
      const key = binding.key || binding.code || "";
      const main = key === " " ? "Space" : key.length === 1 ? key.toUpperCase() : key.replace(/^(?:Key(?=[A-Z]$)|Digit(?=\d$))/, "");
      return [...(binding.modifiers || []).map((m) => mods[m] || m), main].filter(Boolean).join(mac ? "" : " + ");
    }
    function describeShortcut(plugin, id, mac = false) {
      const command = plugin.manifest.id + ":" + id;
      const captions = readBindings(plugin.app, command)?.map((k) => label(k, mac)) || [];
      return { command, captions };
    }
    function openHotkeys(plugin, command, filter) {
      const { setting, commands } = plugin.app;
      if (!setting?.openTabById) return false;
      const name = filter || commands?.commands?.[command]?.name || plugin.manifest.name;
      const target = setting.openTabById("hotkeys") || setting.settingTabs?.find((tab) => tab.id === "hotkeys");
      if (!target?.setQuery) return false;
      target.setQuery(name);
      target.searchComponent?.setValue?.(name);
      return true;
    }
    function scope(id, prefix) {
      if (!id.startsWith(prefix)) return;
      const command = id.slice(prefix.length);
      if (command.startsWith("candidate-") || command === "preview-expand")
        return "results";
      if (command.startsWith("preview-")) return "detail";
      if (["next-field", "previous-field"].includes(command)) return "fields";
      if (["search-snippets", "browse-snippet-headings"].includes(command) || command.startsWith("profile-"))
        return "entry";
    }
    function overlaps(a, b) {
      return !a || !b || a === b || [a, b].includes("entry") && ![a, b].includes("detail");
    }
    function commandConflicts(plugin, mac = false, t2 = (zh) => zh, nativeOnly = []) {
      const prefix = plugin.manifest.id + ":", groups = /* @__PURE__ */ new Map();
      for (const [id, c] of Object.entries(plugin.app.commands?.commands || {})) {
        for (const binding of readBindings(plugin.app, id) || []) {
          if (!binding?.key && !binding?.code) continue;
          if (id.startsWith(prefix + "preview-") && plugin.settings && !require_keyboard().allowed(
            plugin.settings,
            id.slice((prefix + "preview-").length)
          ))
            continue;
          if (id === prefix + "candidate-bind" && plugin.settings && (!plugin.settings.showBind || !require_features().enabled(plugin.settings, "custom")))
            continue;
          const key = label({ ...binding, modifiers: [] }, mac).toUpperCase();
          const mods = [
            ...new Set(
              (binding.modifiers || []).map(
                (m) => m === "Mod" ? mac ? "Meta" : "Ctrl" : m
              )
            )
          ].sort();
          const code = JSON.stringify([mods, key]);
          if (!groups.has(code))
            groups.set(code, {
              label: label(binding, mac),
              commands: [],
              owners: []
            });
          const group = groups.get(code);
          const layer = scope(id, prefix);
          if (layer && plugin.settings && (!mods.length || mods.length === 1 && mods[0] === "Shift" && key === "SPACE")) {
            for (const name of require_conflicts().localOwners(
              plugin.settings,
              layer,
              key,
              !!mods.length,
              t2
            ))
              if (!group.owners.includes(name)) group.owners.push(name);
          }
          if (!group.commands.some((x) => x.id === id))
            group.commands.push({ id, name: c.name || id });
        }
      }
      return [...groups.values()].filter((g) => {
        if (g.owners.length) return true;
        if (g.commands.length < 2 || !g.commands.some((c) => c.id.startsWith(prefix)))
          return false;
        if (g.commands.some(
          (c, i) => g.commands.slice(i + 1).some(
            (other) => overlaps(scope(c.id, prefix), scope(other.id, prefix))
          )
        ))
          return true;
        nativeOnly.push(g);
        return false;
      });
    }
    function showHotkeyConflicts(plugin, el) {
      const { Platform: Platform2, Notice: Notice2 } = require("obsidian"), { t: t2 } = require_language();
      const nativeOnly = [];
      const groups = commandConflicts(
        plugin,
        Platform2?.isMacOS || Platform2?.isIosApp,
        t2,
        nativeOnly
      );
      for (const [items, title] of [
        [groups, t2("\u5FEB\u6377\u952E\u51B2\u7A81", "Hotkey conflicts")],
        [
          nativeOnly,
          t2(
            "\u539F\u751F\u91CD\u590D\u7ED1\u5B9A \xB7 \u4E0D\u540C\u754C\u9762\u7684\u547D\u4EE4\u5171\u7528\u4E00\u4E2A\u5FEB\u6377\u952E\uFF0CObsidian \u53EF\u80FD\u53EA\u54CD\u5E94\u7B2C\u4E00\u9879\u3002\u5EFA\u8BAE\u5206\u5F00\u8BBE\u7F6E\u3002",
            "Duplicate native hotkeys \xB7 Even across views, Obsidian may run only the first command. Assign different keys."
          )
        ]
      ]) {
        if (!items.length) continue;
        const panel = el.createDiv({ cls: "ns-hotkey-conflicts" });
        panel.createEl("strong", {
          text: title + (items === groups ? " \xB7 " + groups.length : "")
        });
        for (const group of items) {
          const box = panel.createDiv();
          box.createEl("kbd", { text: group.label });
          for (const owner of group.owners) box.createSpan({ text: owner + " \xB7 " });
          for (const c of group.commands) {
            const b = box.createEl("button", {
              text: c.name + " \u2197",
              attr: { type: "button" }
            });
            b.onclick = () => {
              try {
                if (openHotkeys(plugin, c.id)) return;
              } catch {
              }
              new Notice2(
                t2("\u8BF7\u5728\u5FEB\u6377\u952E\u8BBE\u7F6E\u4E2D\u641C\u7D22 ", "Search in Hotkeys for ") + c.name
              );
            };
          }
        }
      }
    }
    function shortcutText(plugin, id) {
      const { Platform: Platform2 } = require("obsidian");
      const { t: t2 } = require_language();
      return describeShortcut(
        plugin,
        id,
        Platform2?.isMacOS || Platform2?.isIosApp
      ).captions.join(" / ") || t2("\u672A\u8BBE\u7F6E", "Unassigned");
    }
    function shortcutButton(plugin, setting, id) {
      const { Platform: Platform2, Notice: Notice2 } = require("obsidian"), { t: t2 } = require_language();
      const { command, captions } = describeShortcut(
        plugin,
        id,
        Platform2?.isMacOS || Platform2?.isIosApp
      );
      const text = captions[0] || t2("\u672A\u8BBE\u7F6E", "Unassigned");
      setting.settingEl.dataset.command = command;
      setting.settingEl.addClass("ns-shortcut-line");
      setting.addButton((b) => {
        b.buttonEl.classList.add("ns-hotkey-link");
        b.setButtonText(
          text + (captions.length > 1 ? " +" + (captions.length - 1) : "") + " \u2197"
        );
        b.buttonEl.title = captions.join(" / ") || t2("\u5728 Obsidian \u5FEB\u6377\u952E\u8BBE\u7F6E\u4E2D\u4FEE\u6539", "Edit in Obsidian hotkeys");
        b.buttonEl.setAttribute(
          "aria-label",
          (plugin.app.commands?.commands?.[command]?.name || id) + " \xB7 " + b.buttonEl.title
        );
        b.onClick(() => {
          try {
            if (openHotkeys(plugin, command)) return;
          } catch {
          }
          new Notice2(
            t2("\u8BF7\u5728\u8BBE\u7F6E \u2192 \u5FEB\u6377\u952E\u4E2D\u641C\u7D22 ", "In Settings \u2192 Hotkeys search for ") + plugin.manifest.name
          );
        });
      });
    }
    function unusedBindings(plugin) {
      const manager = plugin.app.hotkeyManager;
      const keys = manager?.customKeys;
      if (!keys || typeof keys !== "object") return [];
      const prefix = plugin.manifest.id + ":profile-";
      const known = new Set(plugin.settings.profiles.map((p) => p.id));
      return Object.entries(keys).filter(([id, list]) => {
        const key = id.slice(prefix.length);
        return id.startsWith(prefix) && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(key) && !known.has(key) && !plugin.app.commands?.commands?.[id] && Array.isArray(list) && list.length && list.every((b) => b && Array.isArray(b.modifiers));
      }).map(([id, list]) => ({ id, snapshot: JSON.stringify(list), list }));
    }
    async function clearUnused(plugin, item) {
      const h = plugin.app.hotkeyManager;
      if (!unusedBindings(plugin).some(
        (x) => x.id === item.id && x.snapshot === item.snapshot
      ) || !["removeHotkeys", "setHotkeys", "save"].every(
        (k) => typeof h[k] === "function"
      ))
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
      const { Setting, Platform: Platform2, Notice: Notice2 } = require("obsidian"), { t: t2 } = require_language();
      const plugin = tab.plugin;
      for (const item of unusedBindings(plugin)) {
        let confirm = false;
        const captions = item.list.map(
          (k) => label(k, Platform2?.isMacOS || Platform2?.isIosApp)
        );
        new Setting(el).setName(t2("\u5931\u6548\u5FEB\u6377\u952E \xB7 ", "Unused hotkey \xB7 ") + captions.join(" / ")).setDesc(
          t2(
            "\u5BF9\u5E94\u7684\u81EA\u5B9A\u4E49\u65B9\u6848\u5DF2\u4E0D\u5B58\u5728\u3002\u4EC5\u6E05\u9664\u6B64\u65B9\u6848\u7684\u7ED1\u5B9A\u3002",
            "This profile no longer exists. Clear only its bindings."
          )
        ).addButton(
          (b) => b.setButtonText(t2("\u6E05\u7406", "Clear")).onClick(async () => {
            if (!confirm) {
              confirm = true;
              b.setWarning().setButtonText(t2("\u786E\u8BA4\u6E05\u7406", "Confirm removal"));
              return;
            }
            b.setDisabled(true);
            try {
              if (!await clearUnused(plugin, item))
                new Notice2(
                  t2(
                    "\u914D\u7F6E\u5DF2\u53D8\u5316\u6216\u5F53\u524D\u7248\u672C\u4E0D\u652F\u6301\u6E05\u7406\u3002",
                    "Settings changed or removal is unavailable."
                  )
                );
            } catch {
              new Notice2(t2("\u5FEB\u6377\u952E\u4FDD\u5B58\u5931\u8D25", "Could not save hotkeys"));
            }
            tab.display();
          })
        );
      }
    }
    module2.exports = {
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
      openHotkeys
    };
  }
});

// src/detail.js
var require_detail = __commonJS({
  "src/detail.js"(exports2, module2) {
    var { context, available, imeKey, cycle } = require_keyboard();
    var { t: t2 } = require_language();
    var { fitScale } = require_preview();
    var { openHotkeys, shortcutText } = require_hotkeys();
    var actions = {
      expand: ["\u5C55\u5F00\u7D20\u6750", "Expand snippet"],
      fit: ["\u516C\u5F0F\u9002\u5BBD", "Fit equation"],
      source: ["\u5207\u6362\u6E90\u7801\u4E0E\u6E32\u67D3", "Toggle source"],
      smaller: ["\u7F29\u5C0F", "Zoom out"],
      larger: ["\u653E\u5927", "Zoom in"],
      reset: ["\u91CD\u7F6E\u7F29\u653E", "Reset zoom"],
      back: ["\u8FD4\u56DE\u4E0A\u4E00\u5C42", "Go back one level"]
    };
    var { allowed } = require_keyboard();
    function modes(hasMath) {
      return hasMath ? ["rendered", "source", "fit"] : ["rendered", "source"];
    }
    function previewTitle(menu, key) {
      const plugin = menu.plugin?.modal?.hostPlugin ?? menu.plugin;
      const name = t2(...actions[key]);
      if (!plugin?.manifest || !plugin.app) return name;
      return name + " \xB7 " + (key === "back" ? "Esc \xB7 " : "") + shortcutText(plugin, "preview-" + key);
    }
    function previewCommand(menu, key, checking) {
      if (!available(menu) || !allowed(menu.plugin?.settings, key) || context(menu) !== (key === "expand" ? "results" : "detail") || menu.rows[menu.selected]?.type !== "entry")
        return false;
      if (key === "expand") {
        if (menu.detail || !menu.items.querySelector('.is-selected [data-action="expand"]'))
          return false;
        if (!checking && !menu.win?.event?.repeat) toggleDetail(menu);
        return true;
      }
      const button = menu.detail?.controls[key];
      if (!button || !button.isConnected || button.hidden || button.disabled)
        return false;
      if (!checking && !menu.win?.event?.repeat) {
        if (key === "source") menu.detail.flip();
        else button.click();
      }
      return true;
    }
    function registerPreviews(plugin) {
      for (const [key, labels] of Object.entries(actions))
        plugin.addCommand({
          id: "preview-" + key,
          name: t2("\u9884\u89C8 \xB7 ", "Preview \xB7 ") + t2(...labels),
          checkCallback: (checking) => previewCommand(plugin.currentMenu(false), key, checking)
        });
    }
    function toggleDetail(menu, index = menu.selected) {
      if (menu.detail) {
        closeDetail(menu);
        return;
      }
      const row = menu.rows[index];
      if (!allowed(menu.plugin?.settings, "expand") || row?.type !== "entry" || menu.sourceInput)
        return;
      if (index !== menu.selected) menu.select(index);
      const origin = menu.deleteAction;
      menu.resetDelete();
      const pop = menu.popup, item = menu.items.children[index - menu.firstRendered];
      if (!item) return;
      const preview = item.querySelector(".note-snippet-preview");
      if (!preview) return;
      void menu.renderPreview(preview);
      const doc = pop.ownerDocument;
      const add = (parent, tag, cls, text) => {
        const node = doc.createElement(tag);
        node.className = cls;
        if (text != null) node.textContent = text;
        parent.append(node);
        return node;
      };
      const scroll = pop.scrollTop;
      const bar = add(pop, "div", "ns-detail-bar");
      bar.setAttribute("role", "group");
      bar.setAttribute("aria-label", t2("\u7D20\u6750\u9884\u89C8", "Snippet preview"));
      pop.prepend(bar);
      const handlers = /* @__PURE__ */ new Map();
      bar.onclick = (e) => {
        e.stopPropagation();
        const b = e.target.closest("button");
        if (menu.detail === state && b && !b.disabled && !b.hidden)
          handlers.get(b)?.();
      };
      const button = (text, key, run, parent = bar) => {
        const title = actions[key] ? previewTitle(menu, key) : key;
        const b = add(parent, "button", "", text);
        if (actions[key]) state.controls[key] = b;
        b.type = "button";
        b.tabIndex = -1;
        b.title = title;
        b.setAttribute("aria-label", title);
        handlers.set(b, run);
        return b;
      };
      const raw = add(item, "pre", "ns-detail-code", row.body);
      raw.hidden = true;
      const meta = add(item, "div", "ns-detail-meta");
      const path = row.entry.path?.join(" / ");
      const paths = row.origins?.size > 1 ? [...row.origins] : [row.source.path];
      const line = [row.entry.alias, path].filter(Boolean).join(" \xB7 ");
      if (line) add(meta, "div", "ns-detail-label", line);
      add(meta, "div", "ns-detail-path", paths.join("\n"));
      const state = menu.detail = {
        item,
        origin,
        mode: "rendered",
        controls: {},
        bar,
        meta,
        raw,
        scroll,
        left: preview.scrollLeft,
        top: preview.scrollTop
      };
      pop.classList.add("ns-inspecting");
      item.classList.add("ns-inspected");
      preview.scrollTop = preview.scrollLeft = 0;
      button(t2("\u2190 \u8FD4\u56DE", "\u2190 Back"), "back", () => closeDetail(menu));
      const views = add(bar, "div", "ns-views");
      views.setAttribute("role", "group");
      views.setAttribute("aria-label", t2("Tab \u5207\u6362\u9884\u89C8\u6A21\u5F0F", "Tab switches views"));
      add(views, "span", "ns-mode-hint", t2("Tab \u5207\u6362", "Tab to switch"));
      const tabs = {};
      const equations = () => preview.querySelectorAll("mjx-container[display] > :is(mjx-math,svg)");
      let scale = 100, manual = 100, reset, minus, plus;
      const resize = (value) => {
        scale = Math.max(50, Math.min(200, value));
        item.style.setProperty("--ns-zoom", String(scale / 100));
        if (reset) {
          reset.textContent = scale + "%";
          reset.setAttribute("aria-label", reset.textContent + " \xB7 " + reset.title);
          minus.disabled = scale <= 50;
          plus.disabled = scale >= 200;
        }
      };
      const mark = (mode) => {
        state.mode = mode;
        for (const [id, b] of Object.entries(tabs))
          b.setAttribute("aria-pressed", String(id === mode));
        raw.hidden = mode !== "source";
        item.classList.toggle("ns-detail-raw", !raw.hidden);
      };
      function fit() {
        if (!equations().length) return false;
        mark("fit");
        let width = 0;
        for (const el of equations())
          width = Math.max(width, el.getBoundingClientRect().width);
        resize(fitScale(preview.clientWidth, width, scale));
        preview.scrollLeft = 0;
        for (const block of preview.querySelectorAll(".math-block"))
          block.scrollLeft = 0;
        return true;
      }
      function show(mode) {
        if (mode === "fit") {
          if (!fit()) return false;
        } else {
          mark(mode);
          resize(manual);
        }
        pop.scrollTop = 0;
        menu.position();
        return true;
      }
      for (const [id, label] of [
        ["rendered", t2("\u6E32\u67D3", "Rendered")],
        ["source", t2("\u6E90\u7801", "Source")],
        ["fit", t2("\u9002\u5BBD", "Fit")]
      ]) {
        const b = tabs[id] = button(
          label,
          id === "rendered" ? label : id,
          () => show(id),
          views
        );
        b.dataset.mode = id;
        b.className = "ns-detail-mode";
      }
      mark("rendered");
      state.cycle = (back) => show(cycle(modes(!tabs.fit.hidden), state.mode, back));
      state.fit = () => show("fit");
      state.flip = () => show(state.mode === "source" ? "rendered" : "source");
      const sync = () => {
        tabs.fit.hidden = !equations().length;
        if (state.mode === "fit" && !fit()) show("rendered");
      };
      const Observer = doc.defaultView.MutationObserver;
      if (Observer) {
        state.observer = new Observer(sync);
        state.observer.observe(preview, { childList: true, subtree: true });
      }
      sync();
      const Resize = doc.defaultView.ResizeObserver;
      if (Resize) {
        let lastWidth = preview.clientWidth;
        state.resizeObserver = new Resize(() => {
          if (preview.clientWidth === lastWidth) return;
          lastWidth = preview.clientWidth;
          if (menu.detail === state && state.mode === "fit" && lastWidth) fit();
        });
        state.resizeObserver.observe(preview);
      }
      if (allowed(menu.plugin.settings, "reset")) {
        const controls = add(bar, "div", "ns-detail-scale");
        const zoom = (delta) => {
          if (state.mode === "fit") mark("rendered");
          resize(delta ? scale + delta : 100);
          manual = scale;
          menu.position();
          state.zoomUsed = true;
        };
        minus = button("\u2212", "smaller", () => zoom(-10), controls);
        reset = button("100%", "reset", () => zoom(0), controls);
        reset.setAttribute("aria-live", "polite");
        plus = button("+", "larger", () => zoom(10), controls);
        state.zoom = zoom;
      }
      const plugin = menu.plugin;
      if (plugin?.app?.setting?.openTabById && plugin.manifest) {
        const link = button("", t2("\u8BBE\u7F6E\u9884\u89C8\u5FEB\u6377\u952E", "Set preview hotkeys"), () => {
          const { Notice: Notice2 } = require("obsidian");
          const label = plugin.manifest.name + t2(": \u9884\u89C8", ": Preview");
          try {
            plugin.app.setting.open();
            if (openHotkeys(plugin, null, label)) return;
          } catch {
          }
          new Notice2(t2("\u8BF7\u5728\u5FEB\u6377\u952E\u4E2D\u641C\u7D22 ", "Search Hotkeys for ") + label);
        });
        link.className = "ns-preview-hotkeys";
        require("obsidian").setIcon(link, "keyboard");
      }
      button(t2("\u63D2\u5165", "Insert"), t2("\u63D2\u5165\u7D20\u6750", "Insert snippet"), () => {
        if (menu.detail === state) void menu.accept();
      }).className = "mod-cta";
      pop.scrollTop = 0;
      menu.position();
    }
    function closeDetail(menu, restore = true) {
      const state = menu.detail;
      if (!state) return;
      menu.detail = null;
      const { item, bar, meta, raw, scroll, left, top } = state;
      state.observer?.disconnect();
      state.resizeObserver?.disconnect();
      bar.remove();
      meta.remove();
      raw.remove();
      item.classList.remove("ns-inspected", "ns-detail-raw");
      item.style.removeProperty("--ns-zoom");
      menu.popup?.classList.remove("ns-inspecting");
      if (restore && menu.popup) {
        const preview = item.querySelector(".note-snippet-preview");
        menu.position();
        menu.popup.scrollTop = scroll;
        if (state.origin?.button.isConnected && menu.rows[menu.selected] === state.origin.row) {
          menu.selectAction(state.origin.row, state.origin.button);
          menu.deleteAction.scroll = state.origin.scroll;
        }
        preview.scrollLeft = left;
        preview.scrollTop = top;
      }
    }
    function detailKey(menu, e) {
      if (menu.from === null || menu.sourceInput || e.defaultPrevented || e.ctrlKey || e.metaKey || imeKey(e))
        return false;
      const state = menu.detail;
      if (!state || e.altKey) return false;
      const key = e.key.toLowerCase();
      if (key === "tab") {
        if (!e.repeat) state.cycle(e.shiftKey);
        return true;
      }
      if (["arrowup", "arrowdown", "pageup", "pagedown"].includes(key)) {
        const step = key.startsWith("page") ? Math.max(35, menu.popup.clientHeight - state.bar.offsetHeight - 16) : 40;
        menu.popup.scrollTop += key.endsWith("down") ? step : -step;
        return true;
      }
      if (key === "escape" || key === "arrowleft") {
        if (!e.repeat) closeDetail(menu);
        return true;
      }
      if (key === "enter" || key === " ") {
        const mode = menu.plugin.settings.confirmKey;
        const confirm = key === "enter" || !e.shiftKey && mode !== "enter";
        if (confirm && !e.repeat) void menu.accept(e.key);
        return true;
      }
      return key.length === 1 || [
        "tab",
        "arrowleft",
        "arrowright",
        "arrowup",
        "arrowdown",
        "backspace",
        "delete",
        "home",
        "end",
        "pageup",
        "pagedown"
      ].includes(key);
    }
    module2.exports = {
      modes,
      allowed,
      toggleDetail,
      closeDetail,
      detailKey,
      actions,
      registerPreviews,
      previewTitle,
      previewCommand
    };
  }
});

// src/source-picker.js
var require_source_picker = __commonJS({
  "src/source-picker.js"(exports2, module2) {
    var { imeKey, trackIME } = require_keyboard();
    var { t: t2 } = require_language();
    var { searchKey } = require_format();
    function describe(file, cache) {
      const fm = cache?.getFileCache?.(file)?.frontmatter ?? {};
      const aliases = [
        ...new Set(
          [fm.aliases, fm.alias, fm["\u522B\u540D"], fm["\u522B\u79F0"]].flat().filter((v) => typeof v === "string" && v.trim()).map((v) => v.trim())
        )
      ];
      const name = file.basename || file.path.split("/").pop().replace(/\.md$/i, "");
      return {
        file,
        name,
        aliases,
        fields: [name, ...aliases, file.path, file.path.replace(/\.md$/i, "")].map(
          searchKey
        )
      };
    }
    function matches(notes, value) {
      const key = searchKey(value.trim().replaceAll("\\", "/"));
      if (!key) return notes;
      const buckets = [[], [], []];
      for (const note of notes) {
        const fields = note.fields;
        if (fields.includes(key)) buckets[0].push(note);
        else if (fields.some((v) => v.startsWith(key))) buckets[1].push(note);
        else if (fields.some((v) => v.includes(key))) buckets[2].push(note);
      }
      return buckets.flat();
    }
    function add(parent, tag, cls, text) {
      const el = parent.ownerDocument.createElement(tag);
      el.className = cls;
      if (text != null) el.textContent = text;
      parent.append(el);
      return el;
    }
    function button(parent, label, click) {
      const b = add(parent, "button", "", label);
      b.type = "button";
      b.tabIndex = -1;
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        click();
      };
      return b;
    }
    function sourceBar(menu) {
      const n = menu.notes.size;
      if (!menu.sourcePath && n < 2) return;
      let bar = menu.popup.querySelector(".ns-bar");
      if (!bar) {
        bar = add(menu.popup, "div", "ns-bar");
        menu.popup.prepend(bar);
      }
      const label = menu.sourcePath || t2("\u6765\u6E90 \xB7 " + n + " \u7BC7", "Sources \xB7 " + n);
      const b = button(bar, label, () => showSources(menu));
      b.className = "ns-source-button";
      b.title = label;
      b.setAttribute(
        "aria-label",
        t2("\u6309\u7B14\u8BB0\u540D\u3001\u8DEF\u5F84\u6216\u522B\u540D\u7B5B\u9009", "Filter by note, path or alias")
      );
      if (menu.sourcePath) {
        const clear = button(bar, "\xD7", () => choose(menu, null));
        clear.className = "ns-source-clear";
        clear.title = t2("\u6E05\u9664\u7B14\u8BB0\u7B5B\u9009", "Clear note filter");
        clear.setAttribute("aria-label", clear.title);
      }
    }
    function choose(menu, path) {
      const key = menu.resultKey;
      menu.sourceInput = null;
      menu.sourcePath = path;
      menu.view.focus();
      menu.resetDelete();
      if (menu.lastIndex !== menu.plugin.index || menu.query() !== menu.lastQuery) {
        menu.refresh(menu.query() === menu.lastQuery ? key : void 0);
        return;
      }
      menu.filterRows(key);
      menu.draw();
      menu.position();
    }
    function showSources(menu, only) {
      if (!menu.popup || menu.sourceInput || !menu.sourcePath && menu.notes.size < 2)
        return;
      const notes = Array.from(
        [...menu.notes.values()].filter((file) => !only || only.has(file.path)),
        (file) => describe(file, menu.plugin.modal ? null : menu.plugin.app?.metadataCache)
      );
      const previous = menu.deleteAction?.action, scroll = menu.popup.scrollTop;
      menu.releasePickFocus();
      menu.releasePreviews();
      menu.resetDelete();
      const pop = menu.popup;
      pop.replaceChildren();
      pop.scrollTop = 0;
      const panel = add(pop, "div", "ns-source-panel");
      const header = add(panel, "div", "ns-bar");
      const input = menu.sourceInput = add(header, "input", "ns-source-query");
      input.type = "search";
      input.setAttribute("autocapitalize", "off");
      input.setAttribute("autocorrect", "off");
      input.setAttribute("spellcheck", "false");
      input.placeholder = only ? t2("\u9009\u62E9\u8981\u7F16\u8F91\u7684\u539F\u6587\u51FA\u5904", "Choose the original to edit") : t2("\u641C\u7D22\u7B14\u8BB0\u540D\u3001\u8DEF\u5F84\u6216\u522B\u540D", "Note name, path or alias");
      input.setAttribute("aria-label", input.placeholder);
      const back = () => {
        menu.sourceInput = null;
        menu.view.focus();
        menu.draw();
        menu.refresh();
        if (menu.popup) menu.popup.scrollTop = scroll;
        if (previous === "origin")
          menu.selectAction(
            menu.rows[menu.selected],
            menu.items?.querySelector('.is-selected [data-action="origin"]')
          );
      };
      button(header, t2("\u8FD4\u56DE", "Back"), back).title = "Esc \xB7 Alt+\u2191";
      const nav = add(panel, "div", "ns-source-nav");
      if (!only)
        button(nav, t2("\u5168\u90E8\u6765\u6E90", "All sources"), () => choose(menu, null)).title = "Ctrl/\u2318+Enter";
      const status = add(nav, "small", "");
      const size = 24;
      let shown = notes, index = Math.max(
        0,
        notes.findIndex((n) => n.file.path === menu.sourcePath)
      );
      const prev = button(nav, "\u2039", () => move(Math.max(0, index - size)));
      const next = button(
        nav,
        "\u203A",
        () => move(Math.min(shown.length - 1, index + size))
      );
      prev.title = t2("\u4E0A\u4E00\u9875", "Previous page");
      next.title = t2("\u4E0B\u4E00\u9875", "Next page");
      const list = add(panel, "div", "ns-source-list");
      function render() {
        list.replaceChildren();
        const start = Math.floor(index / size) * size;
        status.textContent = shown.length ? index + 1 + " / " + shown.length : t2("\u6CA1\u6709\u5339\u914D\u7B14\u8BB0", "No matching notes");
        prev.disabled = start === 0;
        next.disabled = start + size >= shown.length;
        for (const { file, name, aliases } of shown.slice(start, start + size)) {
          const b = button(list, "", () => choose(menu, file.path));
          add(b, "strong", "", name);
          if (aliases.length) add(b, "small", "", aliases.join(" \xB7 "));
          add(b, "span", "", file.path);
          b.title = file.path;
        }
        list.scrollTop = 0;
        menu.position();
        mark();
        panel.ownerDocument.defaultView.requestAnimationFrame(() => {
          if (menu.sourceInput === input) mark();
        });
      }
      function mark() {
        list.querySelector(".is-selected")?.classList.remove("is-selected");
        const el = list.children[index % size];
        if (!el) return;
        el.classList.add("is-selected");
        status.textContent = index + 1 + " / " + shown.length;
        if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
        else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight)
          list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
      }
      function move(i) {
        if (!shown.length) return;
        const old = index;
        index = (i + shown.length) % shown.length;
        if (Math.floor(old / size) !== Math.floor(index / size)) render();
        else mark();
      }
      input.oninput = () => {
        shown = matches(notes, input.value);
        index = 0;
        render();
      };
      trackIME(input);
      input.onkeydown = (e) => {
        e.stopPropagation();
        if (e.defaultPrevented || imeKey(e)) return;
        if (e.key === "ArrowUp" && e.altKey) {
          e.preventDefault();
          back();
          return;
        }
        if (!only && e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          choose(menu, null);
          return;
        }
        if (!input.value && e.key === "ArrowLeft" && !e.shiftKey) {
          e.preventDefault();
          back();
          return;
        }
        if (![
          "Escape",
          "ArrowDown",
          "ArrowUp",
          "Enter",
          "PageDown",
          "PageUp"
        ].includes(e.key))
          return;
        e.preventDefault();
        if (e.key === "Escape") back();
        else if (e.key === "Enter") {
          if (shown[index]) choose(menu, shown[index].file.path);
        } else
          move(
            index + { ArrowDown: 1, ArrowUp: -1, PageDown: size, PageUp: -size }[e.key]
          );
      };
      input.onblur = () => queueMicrotask(() => {
        if (menu.sourceInput === input && !menu.focused) menu.close(false);
      });
      input.focus({ preventScroll: true });
      render();
    }
    module2.exports = { sourceBar, showSources, describe };
  }
});

// src/directory.js
var require_directory = __commonJS({
  "src/directory.js"(exports2, module2) {
    var { searchKey } = require_format();
    var { describe } = require_source_picker();
    var lastFolder = /* @__PURE__ */ new WeakMap();
    var cache = /* @__PURE__ */ new WeakMap();
    var children = /* @__PURE__ */ new WeakMap();
    function directory(plugin) {
      const index = plugin.index;
      const old = cache.get(index);
      if (old) return old;
      const rows = [], folders = /* @__PURE__ */ new Map();
      for (const file of plugin.sources.keys()) {
        const note = describe(
          file,
          plugin.modal ? null : plugin.app?.metadataCache
        );
        if (plugin.modal && file.aliases) {
          note.aliases = file.aliases;
        }
        rows.push({
          type: "note",
          label: note.name,
          aliases: note.aliases,
          fields: [note.name, ...note.aliases, note.name + ".md"].map(searchKey),
          location: file.path
        });
        let path = file.path;
        while (path.includes("/")) {
          path = path.slice(0, path.lastIndexOf("/"));
          if (!folders.has(path))
            folders.set(path, {
              type: "folder",
              location: path + "/",
              fields: [searchKey(path.split("/").pop())],
              label: path.split("/").pop(),
              count: 0
            });
          folders.get(path).count++;
        }
      }
      for (const folder of folders.values()) rows.push(folder);
      for (const row of rows) {
        const path = row.location.replace(/\/$/, "");
        row.depth = path.split("/").length;
        row.fullPath = searchKey(path);
        row.parent = path.slice(0, path.lastIndexOf("/") + 1);
      }
      rows.sort(
        (a, b) => Number(a.type === "note") - Number(b.type === "note") || a.location.localeCompare(b.location)
      );
      const groups = /* @__PURE__ */ new Map();
      for (const item of rows) {
        if (!groups.has(item.parent)) groups.set(item.parent, []);
        groups.get(item.parent).push(item);
      }
      children.set(rows, groups);
      cache.set(index, rows);
      return rows;
    }
    function lookup(plugin, raw, folder = "") {
      const q = searchKey(raw.trim().replaceAll("\\", "/"));
      const onlyFolders = q.endsWith("/");
      const term = onlyFolders ? q.slice(0, -1) : q;
      const rows = directory(plugin);
      if (!q) return (children.get(rows).get(folder) || []).slice();
      const byPath = term.includes("/");
      const exact = [], prefix = [], rest = [];
      let scope = rows;
      if (folder) {
        let hit = lastFolder.get(rows);
        if (hit?.folder !== folder) {
          hit = {
            folder,
            items: rows.filter(
              (r) => r.location !== folder && r.location.startsWith(folder)
            )
          };
          lastFolder.set(rows, hit);
        }
        scope = hit.items;
      }
      for (const row of scope) {
        if (onlyFolders && row.type !== "folder") continue;
        if (byPath) {
          const path = row.fullPath, stem = row.type === "note" ? path.slice(0, -3) : path;
          if (path === term || stem === term) exact.push(row);
          else if (path.startsWith(term)) prefix.push(row);
          else if (path.includes(term)) rest.push(row);
          continue;
        }
        if (row.fields.includes(term)) exact.push(row);
        else if (row.fields.some((k) => k.startsWith(term))) prefix.push(row);
        else if (row.fields.some((k) => k.includes(term))) rest.push(row);
      }
      return exact.concat(prefix, rest);
    }
    function subset(index, locations) {
      const files = new Set(locations.filter((k) => !k.endsWith("/")));
      const dirs = locations.filter((k) => k.endsWith("/"));
      const allowed = /* @__PURE__ */ new Set();
      function keep(row) {
        const f = row.source;
        if (allowed.has(f)) return true;
        if (files.has(f.path) || dirs.some((prefix) => f.path.startsWith(prefix))) {
          allowed.add(f);
          return true;
        }
        return false;
      }
      return {
        entries: index.entries.filter(keep),
        headings: index.headings.filter(keep),
        shortcuts: index.shortcuts.filter(keep)
      };
    }
    function grouped(rows) {
      const seen = /* @__PURE__ */ new Map(), result = [];
      for (const row of rows) {
        if (row.type !== "entry" || row.entry.localId) {
          result.push(row);
          continue;
        }
        const pos = seen.get(row.body);
        let prev = result[pos];
        if (!prev || prev.mathPreview !== row.mathPreview) {
          seen.set(row.body, result.length);
          result.push(row);
          continue;
        }
        if (prev.source === row.source && !prev.origins) {
          result.push(row);
          continue;
        }
        if (!prev.origins) prev = result[pos] = { ...prev };
        (prev.origins ??= /* @__PURE__ */ new Set([prev.source.path])).add(row.source.path);
      }
      return result;
    }
    var pathMaps = /* @__PURE__ */ new WeakMap();
    function splitLocation(plugin, raw) {
      const rows = directory(plugin);
      let paths = pathMaps.get(rows);
      if (!paths) {
        paths = /* @__PURE__ */ new Map();
        for (const r of rows) paths.set(asPrefix(r.location), r.location);
        pathMaps.set(rows, paths);
      }
      const normal = raw.replaceAll("\\", "/");
      if (normal.startsWith("[")) {
        const end = normal.indexOf("]/");
        if (end > 0) {
          const locations = normal.slice(1, end).split(" | ");
          if (locations.length > 1 && locations.every((x) => paths.get(asPrefix(x)) === x))
            return {
              locations,
              prefix: raw.slice(0, end + 2),
              term: raw.slice(end + 2)
            };
        }
      }
      let pos = normal.lastIndexOf("/");
      while (pos >= 0) {
        const prefix = normal.slice(0, pos + 1);
        const location = paths.get(prefix);
        if (location)
          return {
            locations: [location],
            prefix: raw.slice(0, pos + 1),
            term: raw.slice(pos + 1)
          };
        if (!pos) break;
        pos = normal.lastIndexOf("/", pos - 1);
      }
      return { locations: [], prefix: "", term: raw };
    }
    var asPrefix = (path) => path.endsWith("/") ? path : path + "/";
    function locationText(paths) {
      return paths.length === 1 ? asPrefix(paths[0]) : "[" + paths.join(" | ") + "]/";
    }
    module2.exports = {
      lookup,
      subset,
      grouped,
      directory,
      splitLocation,
      locationText
    };
  }
});

// src/trail.js
var require_trail = __commonJS({
  "src/trail.js"(exports2, module2) {
    var Trail = class {
      constructor() {
        this.clear();
      }
      clear() {
        this.positions = [];
        this.i = 0;
        this.exitStop = false;
        this.end = null;
      }
      get active() {
        return this.positions.length > 0;
      }
      get fieldCount() {
        return this.positions.length - Number(this.exitStop);
      }
      map(changes) {
        if (this.end !== null) this.end = changes.mapPos(this.end, 1);
        this.positions = this.positions.map(
          (p, i) => changes.mapPos(p, i <= this.i ? -1 : 1)
        );
      }
      enter(start, length, stops) {
        if (!stops.length) return;
        const fields = stops.map((s) => start + s.pos);
        if (!this.active || this.i === this.positions.length - 1) {
          this.exitStop = fields.at(-1) !== start + length;
          if (this.exitStop) fields.push(start + length);
        }
        if (!this.active) {
          this.end = start + length;
          this.positions = fields;
          this.i = 0;
        } else {
          this.positions.splice(this.i, 1, ...fields);
        }
      }
      move(back, finishAtLast = false) {
        const next = this.i + (back ? -1 : 1);
        if (!back && finishAtLast && this.active && next >= this.fieldCount) {
          const end = this.end;
          this.clear();
          return end;
        }
        if (next < 0 || next >= this.positions.length) {
          if (!back) this.clear();
          return null;
        }
        this.i = next;
        return this.positions[next];
      }
    };
    module2.exports = { Trail };
  }
});

// src/mobile-fields.js
var require_mobile_fields = __commonJS({
  "src/mobile-fields.js"(exports2, module2) {
    var { t: t2 } = require_language();
    function showMobileFields(menu) {
      const { trail, view, popupHost: host } = menu;
      const doc = host.ownerDocument;
      const native = doc.body.classList.contains("has-native-chrome");
      const rect = trail.active && menu.from === null && menu.focused && menu.plugin.settings.showHints !== false && view.coordsAtPos(menu.head);
      if (!rect || menu.destroyed || trail.i >= trail.fieldCount) {
        menu.fieldTip?.remove();
        return;
      }
      let tip = menu.fieldTip;
      if (!tip?.isConnected || tip.ownerDocument !== doc || tip.classList.contains("ns-field-actions") === native) {
        tip?.remove();
        tip = menu.fieldTip = doc.createElement("div");
        tip.className = "ns-field-tip";
        const count2 = doc.createElement("span");
        count2.setAttribute("role", "status");
        tip.append(count2);
        if (!native) {
          tip.classList.add("ns-field-actions");
          tip.setAttribute("role", "group");
          tip.setAttribute("aria-label", t2("\u586B\u5199\u5360\u4F4D\u7B26", "Fill placeholders"));
          for (const back of [true, false]) {
            const button = doc.createElement("button");
            button.type = "button";
            button.tabIndex = -1;
            button.addEventListener("pointerdown", (e) => e.preventDefault());
            button.addEventListener("mousedown", (e) => e.preventDefault());
            button.onclick = () => {
              if (menu.fieldTip === tip && tip.isConnected && menu.focused)
                menu.stepField(back, true);
            };
            if (back) tip.prepend(button);
            else tip.append(button);
          }
        }
        host.append(tip);
      }
      const count = tip.querySelector("span");
      const position = trail.i + 1 + " / " + trail.fieldCount;
      if (count.textContent !== position) count.textContent = position;
      if (!native) {
        const prev = tip.firstElementChild, next = tip.lastElementChild;
        prev.textContent = t2("\u4E0A\u4E00\u5904", "Back");
        next.textContent = trail.i + 1 === trail.fieldCount ? t2("\u5B8C\u6210", "Done") : t2("\u4E0B\u4E00\u5904", "Next");
        prev.disabled = !menu.canStepField(true);
        next.disabled = !menu.canStepField(false);
      }
      const win = doc.defaultView, viewport = win.visualViewport;
      const x = viewport?.offsetLeft ?? 0, y = viewport?.offsetTop ?? 0;
      const right = x + (viewport?.width ?? win.innerWidth), bottom = y + (viewport?.height ?? win.innerHeight);
      const r = menu.hostRect(rect);
      const height = tip.offsetHeight, width = tip.offsetWidth;
      const header = (menu.canvasFrame ?? view.dom)?.closest?.(".workspace-leaf-content")?.querySelector(":scope > .view-header")?.getBoundingClientRect();
      const top = Math.max(y, header?.bottom ?? y);
      const above = r.top - height - 8;
      tip.style.left = Math.max(x + 4, Math.min(right - width - 4, r.left - width / 2)) + "px";
      tip.style.top = Math.max(
        y + 4,
        Math.min(bottom - height - 4, above >= top + 4 ? above : r.bottom + 8)
      ) + "px";
      tip.style.visibility = r.top > bottom || r.bottom < y || r.left < x || r.left > right ? "hidden" : "visible";
    }
    module2.exports = { showMobileFields };
  }
});

// src/navigation.js
var require_navigation = __commonJS({
  "src/navigation.js"(exports2, module2) {
    var directory = require_directory();
    var { enabled: enabled2 } = require_features();
    var { t: t2 } = require_language();
    function docLabel(el, text) {
      const span = el.ownerDocument.createElement("span");
      span.textContent = text;
      el.append(span);
      return span;
    }
    var SearchNavigation = class {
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
        if (this.locating) return this.filterTerm || "";
        return (this.query() || "").slice(
          (this.scope?.prefix ?? this.inputRoot).length
        );
      }
      get resultKey() {
        return this.locating ? this.filterKey : this.rows?.[this.selected]?.entry?.key;
      }
      setSearchText(text, keepKey) {
        if (this.query() !== text) this.replace(this.from, this.head, text);
        this.refresh(keepKey);
      }
      allNotes() {
        if (!this.profileFor("nsVault")) return;
        this.rememberLevel();
        const term = this.contentTerm(), key = this.resultKey;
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
        this.pendingLocations = /* @__PURE__ */ new Set();
        this.prefix = this.plugin.settings.characterTriggers === false ? "" : route.trigger;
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
          const file = this.locations.length === 1 ? this.plugin.app?.vault?.getFileByPath?.(this.locations[0]) : null;
          this.within = file?.path === this.locations[0] && this.plugin.sources.get(file)?.indexed || directory.subset(this.plugin.index, this.locations);
          this.withinIndex = this.plugin.index;
        }
        return text;
      }
      locationMatches() {
        const parsed = this.parsed;
        const single = parsed.locations.length === 1 ? parsed.locations[0] : null;
        this.folder = single?.endsWith("/") ? single : "";
        const rows = directory.lookup(this.plugin, parsed.term, this.folder);
        if (this.filterTerm && parsed.term === this.filterTerm && this.termSources?.size) {
          const seen = new Set(rows.map((r) => r.location));
          for (const r of directory.directory(this.plugin)) {
            if (this.termSources.has(r.location) && r.location.startsWith(this.folder) && !seen.has(r.location))
              rows.push(r);
          }
        }
        return rows;
      }
      get locating() {
        return this.profile?.id === "nsLocation" && this.profile.route && !this.locations;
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
          source: row?.source
        });
      }
      get hasParent() {
        return !!(this.levels?.length || this.sourcePath || this.scope || this.folder || this.locations);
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
            false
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
          const at = this.rows.findIndex(
            (r) => level.location ? r.location === level.location : level.heading && r.heading === level.heading && r.source === level.source
          );
          this.select(
            at >= 0 ? at : Math.min(level.selected, this.rows.length - 1)
          );
        }
        return true;
      }
      get pathTrigger() {
        return this.plugin.settings.characterTriggers === false ? "" : this.profileFor("nsLocation")?.trigger || "";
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
          b.textContent = t2("\u2190 \u4E0A\u4E00\u7EA7", "\u2190 Back");
          b.title = "Alt + \u2191";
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
        this.filterKey = void 0;
        this.termSources = null;
        this.levels = [];
        this.folder = "";
        this.locations = null;
        this.pendingLocations = /* @__PURE__ */ new Set();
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
        this.pendingLocations = /* @__PURE__ */ new Set();
        this.prefix = this.plugin.settings.characterTriggers === false ? "" : this.profileFor("search")?.trigger || "";
        this.setRoute("nsLocation");
        this.pathText = "";
        this.folder = "";
        this.setSearchText(
          this.inputRoot + (this.filterTerm || ""),
          this.filterKey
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
        const link = (label, path2) => {
          const b = nav.ownerDocument.createElement("button");
          b.type = "button";
          b.textContent = label;
          b.title = path2 || t2("\u6839\u76EE\u5F55", "Root");
          b.onclick = () => {
            if (this.locating && this.folder === path2 && !this.parsed?.term) return;
            const i = this.levels.findLastIndex(
              (l) => l.profile?.id === "nsLocation" && !l.locations && l.folder === path2
            );
            if (i >= 0) {
              this.levels.length = i + 1;
              this.goBack();
            } else {
              this.levels = [];
              this.openFolder(path2, false);
            }
          };
          nav.append(b);
        };
        link(t2("\u6839\u76EE\u5F55", "Root"), "");
        let folder = "";
        for (const name of parts) {
          folder += name + "/";
          nav.append(" \u203A ");
          link(name, folder);
        }
        if (!path.endsWith("/"))
          nav.append(" \u203A " + path.split("/").pop().replace(/\.md$/i, ""));
        if (this.scope?.group)
          nav.append(" \u203A " + this.scope.group.slice(0, -1).split("/").join(" \u203A "));
        bar.append(nav);
        nav.scrollLeft = nav.scrollWidth;
      }
      locationBar() {
        if (!enabled2(this.plugin.settings, "multi") || !["search", "nsLocation", "nsVault"].includes(this.profile.id))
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
            t2("\u6307\u5B9A\u6765\u6E90", "Choose source"),
            t2(
              "\u4FDD\u7559\u5173\u952E\u8BCD\uFF0C\u6309\u7B14\u8BB0\u6216\u6587\u4EF6\u5939\u67E5\u627E",
              "Choose a note or folder with the current query"
            ),
            () => this.chooseSource()
          );
        if (this.locating) {
          const n = this.pendingLocations.size;
          hint(
            n ? t2(
              "\u5DF2\u9009 " + n + " \u9879 \xB7 Ctrl+\u21B5 \u641C\u7D22",
              "Selected " + n + " \xB7 Ctrl+\u21B5 Search"
            ) : t2(
              "Shift+\u21B5 \u591A\u9009",
              "Shift+\u21B5 Mark"
            )
          );
          if (n)
            button(
              t2("\u5728\u6240\u9009\u8303\u56F4\u641C\u7D22", "Search selection"),
              [...this.pendingLocations].join("\n"),
              () => this.selectLocation({ location: [...this.pendingLocations][0] })
            );
        } else if (this.locations?.length > 1)
          button(
            t2("\u5DF2\u9009 ", "Selected ") + this.locations.length + " \xD7",
            this.locations.join("\n"),
            () => this.goBack()
          );
        else if (this.profile.id === "search" && this.plugin.settings.quickOnly && this.plugin.settings.source)
          button(
            t2("\u67E5\u5168\u90E8", "All sources"),
            t2("\u4FDD\u7559\u5173\u952E\u8BCD\u67E5\u5168\u90E8\u6765\u6E90", "Expand to all sources"),
            () => this.allNotes()
          );
      }
    };
    module2.exports = { SearchNavigation, docLabel };
  }
});

// src/config.js
var require_config = __commonJS({
  "src/config.js"(exports2, module2) {
    var { library, keysFor, keyError } = require_profiles();
    var { triggerPairs } = require_conflicts();
    var { derived, migrateRoutes, names } = require_features();
    var SCHEMA = 2;
    var defaults = {
      source: "",
      sourceTag: "#tp",
      trigger: "//",
      browseTrigger: "///",
      localTrigger: "",
      aliasSeparator: "|",
      confirmKey: "both",
      visibleRows: 6,
      paging: false,
      pagePrev: "",
      pageNext: "",
      characterTriggers: true,
      dualTriggers: false,
      deleteTagged: false,
      confirmDelete: true,
      compactEditor: false
    };
    var plain = (o) => o !== null && typeof o === "object" && !Array.isArray(o);
    function validPath(s) {
      return typeof s === "string" && s.length > 0 && !s.split("/").some((x) => !x || x === "." || x === ".." || /[\\:\r\n\0]/.test(x));
    }
    function validLocalOwner(key) {
      if (!key.startsWith("N:")) return false;
      const id = key.slice(2);
      if (validPath(id)) return true;
      const external = /^file:[a-z]:\/(.+\.(?:md|canvas))$/i.exec(id);
      return !!external && validPath(external[1]);
    }
    function assert(ok, msg = "\u65E0\u6548\u7684\u8BBE\u7F6E\u6587\u4EF6 / Invalid settings") {
      if (!ok) throw Error(msg);
    }
    function validTriggers(s, other) {
      const list = [
        s.trigger,
        s.browseTrigger,
        s.localTrigger,
        s.vaultTrigger,
        s.locationTrigger,
        s.hereTrigger,
        ...s.profiles.map((p) => p.trigger)
      ].filter(Boolean);
      if (typeof s.trigger !== "string" || typeof s.browseTrigger !== "string" || list.some((v) => typeof v !== "string" || /\s/.test(v)))
        throw Error("\u89E6\u53D1\u7B26\u4E0D\u80FD\u5305\u542B\u7A7A\u767D / No whitespace in triggers");
      const pair = triggerPairs(s, other)[0];
      if (pair) {
        const desc = pair.map((r) => r.name.join(" / ") + "\u300C" + r.value + "\u300D").join(" \u2194 ");
        throw Error(
          (pair[1].external ? "\u4E0E\u53E6\u4E00\u7248\u672C\u51B2\u7A81 / Trigger overlaps another active version \xB7 " : "\u89E6\u53D1\u7B26\u51B2\u7A81 / Trigger conflict \xB7 ") + desc
        );
      }
      if (!s.aliasSeparator || /[\s\\/]/.test(s.aliasSeparator))
        throw Error("\u522B\u540D\u5206\u9694\u7B26\u65E0\u6548 / Invalid separator");
    }
    function migrate(saved, version) {
      assert(plain(saved));
      assert(
        saved.schema === void 0 || Number.isInteger(saved.schema) && saved.schema <= SCHEMA,
        "\u914D\u7F6E\u7248\u672C\u4E0D\u517C\u5BB9 / Incompatible settings version"
      );
      const s = {
        ...defaults,
        browseTrigger: derived(saved.trigger ?? defaults.trigger).browseTrigger,
        ...saved,
        advanced: saved.advanced ?? !!(saved.library || saved.profiles?.length || saved.localTrigger || saved.primary || saved.keys),
        profiles: saved.profiles || [],
        sourceMode: saved.sourceMode ?? "mixed",
        include: saved.include ?? [],
        exclude: saved.exclude ?? [],
        progress: { done: [], steps: {}, choices: {}, ...saved.progress },
        schema: SCHEMA,
        lastVersion: version
      };
      migrateRoutes(s, saved);
      s.library = library(saved.library);
      return s;
    }
    function validate(s) {
      assert(["mixed", "only", "all"].includes(s.sourceMode));
      assert(
        [
          s.sourceTag,
          s.source,
          s.trigger,
          s.browseTrigger,
          s.localTrigger,
          s.vaultTrigger,
          s.locationTrigger,
          s.hereTrigger,
          s.aliasSeparator
        ].every((v) => typeof v === "string")
      );
      assert(!s.source || validPath(s.source) && /\.md$/i.test(s.source));
      assert(!s.sourceTag || /^#[\p{L}\p{N}\p{M}_/-]+$/u.test(s.sourceTag));
      assert(
        Number.isInteger(s.visibleRows) && s.visibleRows >= 0 && s.visibleRows <= 20
      );
      assert(
        typeof s.paging === "boolean" && [s.pagePrev, s.pageNext].every(
          (k) => typeof k === "string" && (k === "" || /^\S$/u.test(k))
        ) && (!s.pagePrev || s.pagePrev !== s.pageNext)
      );
      assert(["both", "space", "enter"].includes(s.confirmKey));
      for (const k of [
        "advanced",
        "confirmDelete",
        "deleteTagged",
        "compactEditor",
        "characterTriggers",
        "dualTriggers",
        "track",
        "quickOnly",
        "showBind",
        "allowPreview",
        "manualZoom",
        "showHints"
      ])
        assert(s[k] === void 0 || typeof s[k] === "boolean");
      if (s.modules)
        assert(
          plain(s.modules) && names.every((k) => typeof s.modules[k] === "boolean")
        );
      for (const list of [s.include, s.exclude])
        assert(
          Array.isArray(list) && list.every(
            (r) => plain(r) && validPath(r.path) && ["folder", "note"].includes(r.kind) && typeof r.deep === "boolean"
          )
        );
      assert(
        Array.isArray(s.profiles) && s.profiles.every(
          (p) => plain(p) && typeof p.name === "string" && typeof p.trigger === "string" && typeof p.id === "string" && /^[a-zA-Z0-9_-]+$/.test(p.id) && !["search", "browse", "localSave"].includes(p.id)
        )
      );
      assert(new Set(s.profiles.map((p) => p.id)).size === s.profiles.length);
      validTriggers(s);
      for (const p of [{}, s.primary, s.browser, ...s.profiles]) {
        if (p === void 0) continue;
        assert(plain(p));
        const ks = keysFor(s, p);
        assert(
          Object.values(ks).every((v) => typeof v === "string") && !keyError(ks),
          "\u6309\u952E\u914D\u7F6E\u51B2\u7A81 / Invalid selection keys"
        );
        assert(
          !p.slots || Array.isArray(p.slots) && p.slots.every((k) => k === null || typeof k === "string")
        );
        assert(
          !p.source || ["all", "default", "local", "group", "file"].includes(p.source)
        );
        assert(
          !p.sort || ["original", "smart", "fixed", "recent", "frequent"].includes(p.sort)
        );
        assert(!p.mode || ["pick", "search"].includes(p.mode));
        assert(!p.group || typeof p.group === "string");
        assert(!p.file || validPath(p.file));
        if (p.extraScopes !== void 0) {
          assert(["file", "group"].includes(p.source) && validPath(p.file));
          assert(Array.isArray(p.extraScopes));
          const seen = /* @__PURE__ */ new Set();
          for (const item of [p, ...p.extraScopes]) {
            assert(plain(item) && validPath(item.file));
            if (p.source === "group")
              assert(typeof item.group === "string" && item.group.trim());
            const id = JSON.stringify([
              item.file,
              p.source === "group" ? item.group : ""
            ]);
            assert(!seen.has(id), "\u6765\u6E90\u6216\u5206\u7EC4\u91CD\u590D / Duplicate source or group");
            seen.add(id);
          }
        }
        assert(p.limit == null || Number.isInteger(p.limit) && p.limit >= 0);
      }
      assert(
        plain(s.progress) && Array.isArray(s.progress.done) && plain(s.progress.steps) && plain(s.progress.choices)
      );
      for (const [key, i] of Object.entries(s.progress.steps))
        assert(
          [
            "basic",
            "rank",
            "slots",
            "local",
            "canvas",
            "pick",
            "nest",
            "reader",
            "zoom",
            "routes"
          ].includes(key) && Number.isInteger(i) && i >= 0 && i < 6
        );
      const ids = /* @__PURE__ */ new Set();
      for (const [k, items] of Object.entries(s.library.notes)) {
        assert(validLocalOwner(k) && Array.isArray(items));
        for (const e of items) {
          assert(
            plain(e) && typeof e.localId === "string" && !ids.has(e.localId) && typeof e.body === "string" && typeof e.alias === "string" && (!e.mathPreview || typeof e.mathPreview === "string")
          );
          ids.add(e.localId);
        }
      }
      for (const [k, h] of Object.entries(s.library.usage)) {
        assert((k === "global" || k.startsWith("N:")) && plain(h));
        for (const stat of Object.values(h))
          assert(
            plain(stat) && Number.isFinite(stat.time) && Number.isFinite(stat.n)
          );
      }
      return s;
    }
    function decode(text, current, version, full) {
      const raw = JSON.parse(text, (key, v) => {
        assert(!["__proto__", "constructor", "prototype"].includes(key));
        return v;
      });
      const input = raw?.format === "note-snippets" ? raw.settings : raw;
      assert(
        plain(input) && typeof input.trigger === "string" && typeof input.source === "string" && typeof input.aliasSeparator === "string"
      );
      assert(
        !input.library || plain(input.library) && plain(input.library.notes) && plain(input.library.usage)
      );
      if (full) assert(input.library, "\u6587\u4EF6\u4E0D\u542B\u7D20\u6750\u6570\u636E / Missing library");
      const merged = full || input.schema >= 2 ? { ...input } : { ...current, ...input };
      if (!full) {
        merged.library = current.library;
        merged.progress = current.progress;
      }
      return validate(migrate(merged, version));
    }
    function encode(s, full) {
      const out = { ...s };
      if (!full) {
        delete out.library;
        delete out.progress;
      }
      return JSON.stringify({ format: "note-snippets", settings: out }, null, 2);
    }
    async function backup(p, s, reason) {
      const adapter = p.app.vault.adapter, folder = p.manifest.dir + "/backups";
      if (!await adapter.exists(folder)) await adapter.mkdir(folder);
      const file = folder + "/" + (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-") + "-" + reason + ".json";
      const raw = JSON.stringify(s, null, 2);
      await adapter.write(file, raw);
      if (await adapter.read(file) !== raw)
        throw Error("\u5907\u4EFD\u6821\u9A8C\u5931\u8D25 / Backup verification failed");
      return file;
    }
    async function load(p, onUpgrade) {
      const saved = await p.loadData() || {};
      const s = migrate(saved, p.manifest.version);
      if (Object.keys(saved).length && (saved.schema !== SCHEMA || saved.lastVersion !== p.manifest.version)) {
        await backup(p, saved, "upgrade");
        await p.saveData(s);
        onUpgrade?.(saved.lastVersion);
      }
      return s;
    }
    module2.exports = {
      defaults,
      migrate,
      decode,
      encode,
      backup,
      load,
      validate,
      validTriggers,
      validPath
    };
  }
});

// src/bind-slot.js
var require_bind_slot = __commonJS({
  "src/bind-slot.js"(exports2, module2) {
    var { imeKey, trackIME } = require_keyboard();
    var { Modal } = require("obsidian");
    var { t: t2 } = require_language();
    var { validTriggers } = require_config();
    var { keysFor, keyError, baseKeys } = require_profiles();
    function bindSlot(plugin, entry, profileId, letter, trigger) {
      const s = plugin.settings;
      const existing = s.profiles.find((x) => x.id === profileId);
      if (!require_features().enabled(s, "custom") || !entry.key || entry.localId || plugin.index.entries.filter((e) => e.key === entry.key).length !== 1)
        throw Error(
          t2(
            "\u7D20\u6750\u5DF2\u53D8\u5316\u6216\u6709\u91CD\u540D\u6761\u76EE\u3002\u8BF7\u5148\u786E\u8BA4\u6765\u6E90\u3002",
            "Check that the item still exists and is unique."
          )
        );
      if (profileId && (!existing || existing.sort !== "fixed" || existing.source !== "all" || existing.enabled === false))
        throw Error(t2("\u65B9\u6848\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u8BD5", "Profile changed. Try again."));
      const draft = existing ? { ...existing, slots: [...existing.slots || []] } : {
        id: crypto.randomUUID(),
        name: t2("\u5FEB\u6377\u6536\u85CF", "Quick favorites"),
        mode: "pick",
        sort: "fixed",
        source: "all",
        enabled: true,
        trigger,
        keys: { ...baseKeys, direct: "" },
        slots: []
      };
      if (!existing) {
        let i = 1;
        const title = draft.name;
        while (s.profiles.some((p) => p.name === draft.name))
          draft.name = title + " " + ++i;
      }
      if (!/^[a-z0-9]$/.test(letter))
        throw Error(t2("\u8BF7\u586B\u4E00\u4E2A\u82F1\u6587\u5B57\u6BCD\u6216\u6570\u5B57", "Choose one letter or digit."));
      const keys = keysFor(s, draft);
      let pos = keys.direct.toLowerCase().indexOf(letter);
      if (pos < 0) {
        pos = keys.direct.length;
        keys.direct += letter;
        if (keyError(keys))
          throw Error(
            require_conflicts().keyMessage(keys, t2) || t2("\u6309\u952E\u51B2\u7A81\u6216\u9762\u677F\u5DF2\u6EE1", "Conflicting key or full panel.")
          );
      }
      if (draft.slots[pos] && draft.slots[pos] !== entry.key)
        throw Error(
          t2("\u8BE5\u4F4D\u7F6E\u5DF2\u7ECF\u6709\u7D20\u6750\uFF0C\u8BF7\u6362\u4E00\u4E2A\u952E", "Slot occupied. Choose another key.")
        );
      draft.keys = keys;
      draft.slots[pos] = entry.key;
      const next = {
        ...s,
        profiles: existing ? s.profiles.map((p) => p.id === profileId ? draft : p) : [...s.profiles, draft]
      };
      validTriggers(next, plugin.otherSettings?.());
      return next;
    }
    var BindModal = class extends Modal {
      constructor(plugin, entry, done) {
        super(plugin.app);
        Object.assign(this, { plugin, entry, done });
      }
      onOpen() {
        const el = this.contentEl;
        this.modalEl.addClass("ns-review-dialog");
        this.modalEl.addClass("ns-bind-dialog");
        el.addClass("ns-settings");
        this.setTitle(t2("\u7ED1\u5B9A\u56FA\u5B9A\u952E\u4F4D", "Bind a fixed key"));
        el.createDiv({ cls: "ns-bind-entry", text: this.entry.body.slice(0, 100) });
        const list = this.plugin.settings.profiles.filter(
          (p) => p.source === "all" && p.sort === "fixed" && p.mode === "pick" && p.enabled !== false
        );
        function field(title, tag) {
          const label = el.createEl("label", { cls: "ns-bind-field" });
          label.createSpan({ text: title });
          return label.createEl(tag);
        }
        const compact = !!this.plugin.settings.compactEditor;
        const key = field(t2("\u7ED1\u5B9A\u952E", "Key"), "input");
        key.dataset.slot = "";
        key.autocomplete = "off";
        key.spellcheck = false;
        if (!compact) key.maxLength = 1;
        const profile = field(t2("\u56FA\u5B9A\u9762\u677F", "Panel"), "select");
        for (const p of list)
          profile.createEl("option", { text: p.name, attr: { value: p.id } });
        profile.createEl("option", {
          text: t2("\u65B0\u5EFA\u5FEB\u6377\u6536\u85CF", "New quick favorites"),
          attr: { value: "" }
        });
        const trigger = field(t2("\u9762\u677F\u89E6\u53D1\u7B26", "Panel trigger"), "input");
        const shortcut = el.createDiv({ cls: "ns-bind-shortcuts" });
        for (const [code, name] of [
          ["\u2191 \u2193", t2("\u6362\u9762\u677F", "Panel")],
          ["Enter", t2("\u4FDD\u5B58", "Save")],
          ["Esc", t2("\u53D6\u6D88", "Cancel")]
        ]) {
          shortcut.createEl("kbd", { text: code });
          shortcut.createSpan({ text: name });
        }
        const summary = el.createDiv({
          cls: "ns-bind-summary",
          attr: { "aria-live": "polite" }
        });
        const msg = el.createDiv({ cls: "ns-bind-msg", attr: { role: "alert" } });
        const actions = el.createDiv({ cls: "ns-tools ns-review-actions" });
        const cancel = actions.createEl("button", { text: t2("\u53D6\u6D88", "Cancel") });
        const save = actions.createEl("button", {
          cls: "mod-cta",
          text: t2("\u7ED1\u5B9A", "Bind")
        });
        const defaultTrigger = [";;", "@@", "::", "!!", ".."].find(
          (v) => !require_profiles().triggerConflict(this.plugin.settings, {
            trigger: v
          })
        ) || "";
        let newTrigger = defaultTrigger;
        const read = () => {
          const text = key.value.trim();
          const parts = compact && !profile.value ? text.match(/^(\S+)\s+([A-Za-z0-9])$/) : null;
          return {
            letter: (parts ? parts[2] : text).toLowerCase(),
            prefix: parts ? parts[1] : trigger.value.trim()
          };
        };
        const preview = () => {
          const { letter, prefix } = read();
          const seq = (prefix && this.plugin.settings.characterTriggers !== false ? prefix : t2("\u547D\u4EE4 \u2192 ", "Command \u2192 ")) + (letter || "\u2026");
          const p = list.find((p2) => p2.id === profile.value);
          const keys = p ? keysFor(this.plugin.settings, p).direct : "";
          const used = [...keys].filter((_, i) => p.slots?.[i]);
          summary.setText(
            t2("\u63D2\u5165\u65F6\u8F93\u5165 ", "Insert with ") + seq + (used.length ? t2(" \xB7 \u5DF2\u5360\u7528 ", " \xB7 Occupied ") + used.join(" ") : "")
          );
          msg.setText("");
        };
        const update = () => {
          const p = list.find((p2) => p2.id === profile.value);
          trigger.disabled = !!p;
          trigger.value = p ? p.trigger : newTrigger;
          trigger.parentElement.hidden = compact || !!p;
          key.placeholder = compact && !p ? t2("\u5B57\u6BCD\uFF0C\u6216\u89E6\u53D1\u7B26 \u7A7A\u683C \u5B57\u6BCD", "Key or trigger space key") : t2("\u4E00\u4E2A\u5B57\u6BCD\u6216\u6570\u5B57", "One letter or digit");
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
              prefix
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
          if (e.target === key && ["ArrowDown", "ArrowUp"].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            e.stopPropagation();
            const n = profile.options.length;
            profile.selectedIndex = (profile.selectedIndex + n + (e.key === "ArrowDown" ? 1 : -1)) % n;
            update();
            key.select();
            return;
          }
          if (e.key === "Enter" && (e.target === key || e.target === trigger || e.ctrlKey || e.metaKey)) {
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
        require_focus_field().focusField(key);
      }
    };
    module2.exports = { BindModal, bindSlot };
  }
});

// src/menu.js
var require_menu = __commonJS({
  "src/menu.js"(exports2, module2) {
    var {
      context,
      imeKey,
      composing,
      editorComposing,
      resultActions,
      cycle
    } = require_keyboard();
    var {
      toggleDetail,
      closeDetail,
      detailKey,
      previewTitle
    } = require_detail();
    var { markMatch } = require_preview();
    var { enabled: enabled2 } = require_features();
    var { noteKey: noteKey2 } = require_profiles();
    var directory = require_directory();
    var { sourceBar, showSources } = require_source_picker();
    var { EditSnippetModal: EditSnippetModal2, DeleteHeadingModal } = require_edit_modal();
    var {
      Notice: Notice2,
      MarkdownRenderer,
      Component,
      Keymap,
      Platform: Platform2,
      setIcon
    } = require("obsidian");
    var { profiles: profiles2, keysFor, detect, findRows } = require_profiles();
    var { readBindings } = require_hotkeys();
    var { starts, fold } = require_triggers();
    var { Trail } = require_trail();
    var { showMobileFields } = require_mobile_fields();
    var { t: t2 } = require_language();
    var { expand, previewMarkdown } = require_format();
    var activationCommands2 = [
      ["search-snippets", "\u641C\u7D22\u7D20\u6750", "Search snippets", "trigger"],
      [
        "browse-snippet-headings",
        "\u6D4F\u89C8\u7D20\u6750\u5206\u7EC4",
        "Browse snippet headings",
        "browseTrigger"
      ]
    ];
    var { SearchNavigation, docLabel } = require_navigation();
    var SnippetMenu2 = class extends SearchNavigation {
      constructor(view, plugin) {
        super();
        this.view = view;
        this.plugin = plugin;
        this.rows = [];
        this.trail = new Trail();
        this.mobileFields = !!Platform2?.isMobile && !plugin.modal;
        this.first = null;
        this.compositionActive = false;
        this.committed = null;
        this.from = null;
        this.key = (e) => this.onKey(e);
        this.keyUp = (e) => {
          if (this.pick && this.from !== null && ["Control", "Meta", "Alt"].includes(e.key) && this.focused)
            this.syncPickFocus();
          if (e.key === "/" && this.first) this.first.sealed = true;
        };
        this.outside = (e) => {
          if (this.popup?.contains(e.target) || this.keepFocus?.(e.target)) return;
          if (this.mobileFields && this.trail.active && (this.fieldTip?.contains(e.target) || this.from === null && e.target.closest?.(".mobile-toolbar")))
            return;
          this.first = null;
          this.cancelFields();
          this.close();
        };
        this.reposition = () => {
          if (this.mobileFields) this.scheduleField();
          else this.fieldTip?.remove();
          if (this.popup) this.schedule();
        };
        this.bindInputWindow = () => {
          const win = view.contentDOM.ownerDocument.defaultView;
          if (!win || win === this.win) return;
          this.listeners?.abort();
          if (this.win) {
            this.orphanedPreedit = false;
            this.compositionActive = false;
            this.pageComposition = null;
            if (this.mobileFields) this.cancelFields();
            this.win.cancelAnimationFrame(this.frame);
            this.frame = 0;
            this.close();
          }
          this.win = win;
          this.listeners = new win.AbortController();
          const options = { capture: true, signal: this.listeners.signal };
          win.addEventListener("keydown", this.key, options);
          win.addEventListener("keyup", this.keyUp, options);
          view.contentDOM.addEventListener(
            "compositionstart",
            () => {
              this.pageComposition = context(this) === "results" && this.pageSize && this.rows.length > this.pageSize && (this.plugin.settings.pageNext || this.plugin.settings.pagePrev) && this.view.state.selection.main.empty ? {
                start: this.from,
                head: this.head,
                query: this.query(),
                selected: this.selected,
                popup: this.popup
              } : null;
              this.orphanedPreedit = false;
              this.compositionActive = true;
              this.scheduleField();
              this.first = null;
              this.committed = null;
            },
            options
          );
          view.contentDOM.addEventListener(
            "compositionupdate",
            () => {
              this.orphanedPreedit = false;
              this.compositionActive = true;
            },
            options
          );
          view.contentDOM.addEventListener(
            "compositionend",
            (event) => {
              this.orphanedPreedit = false;
              this.compositionActive = false;
              this.scheduleField();
              const before = this.pageComposition;
              this.pageComposition = null;
              if (before && event.data && Array.from(event.data).length === 1) {
                const dir = this.pageDirection({ key: event.data }, before.query);
                if (dir)
                  this.win.setTimeout(() => {
                    if (context(this) !== "results" || this.popup !== before.popup || !this.focused || this.from !== before.start || this.head !== before.head + event.data.length || this.query() !== before.query + event.data || this.view.state.readOnly || this.compositionActive)
                      return;
                    this.replace(before.head, this.head, "");
                    this.refresh();
                    if (this.selected !== before.selected && this.rows.length > before.selected)
                      this.select(before.selected);
                    this.flipPage(dir);
                  });
              }
              if (!event.data) this.committed = null;
              queueMicrotask(() => this.afterTyping());
              if (this.from !== null) this.schedule();
            },
            options
          );
          view.contentDOM.addEventListener(
            "blur",
            () => {
              this.fieldTip?.remove();
              this.first = null;
              this.committed = null;
              if (this.compositionActive && view.compositionStarted && !view.composing)
                this.orphanedPreedit = true;
              this.compositionActive = false;
              this.pageComposition = null;
              queueMicrotask(() => {
                if (!this.focused) this.close();
              });
            },
            options
          );
          const host = this.canvasFrame?.ownerDocument.defaultView;
          if (this.mobileFields) {
            const viewport = (host ?? win).visualViewport;
            viewport?.addEventListener("resize", this.reposition, options);
            viewport?.addEventListener("scroll", this.reposition, options);
            view.contentDOM.addEventListener(
              "focus",
              () => this.scheduleField(),
              options
            );
          }
          for (const target of host ? [win, host] : [win]) {
            target.addEventListener("pointerdown", this.outside, options);
            target.addEventListener("resize", this.reposition, options);
            target.addEventListener("scroll", this.reposition, options);
          }
        };
        view.contentDOM.addEventListener("focus", this.bindInputWindow, true);
        this.bindInputWindow();
      }
      get canvasFrame() {
        const frame = this.view.dom.ownerDocument.defaultView?.frameElement;
        return frame?.closest(".canvas-node") ? frame : null;
      }
      ownsKey(e) {
        return e.composedPath().includes(this.view.contentDOM) || !!this.pickTarget && e.target === this.pickTarget;
      }
      // On Windows a native IME can start preedit before a cancellable keydown.
      // While navigating with letters, focus a non-editable target. Never change
      // contenteditable, the document selection, or the system input method.
      syncPickFocus() {
        if (this.sourceInput) return;
        const v = this.view, doc = v.dom.ownerDocument;
        if (!this.pick || !this.rows.length || !this.popup || !/^Win/i.test(this.win.navigator.platform) || !Object.values(this.keys).some(
          (key) => key.toLowerCase() !== "tab" && /[a-z]/i.test(key)
        )) {
          this.releasePickFocus();
          return;
        }
        if (editorComposing(this) || !this.focused) return;
        if (!this.pickTarget) {
          let target = this.popup;
          if (this.canvasFrame || v.dom.closest(".canvas-node")) {
            target = doc.createElement("span");
            target.className = "ns-pick-focus";
            target.setAttribute("role", "group");
            v.dom.append(target);
          }
          target.tabIndex = -1;
          target.setAttribute(
            "aria-label",
            t2("\u7D20\u6750\u9009\u62E9\uFF0C\u6309\u65B9\u5411\u952E\u79FB\u52A8", "Snippet selection, use arrow keys")
          );
          this.pickTarget = target;
          require_keyboard().trackIME(target);
          target.onblur = () => queueMicrotask(() => {
            if (this.pickTarget === target && !this.focused) this.close();
          });
        }
        if (doc.activeElement !== this.pickTarget)
          this.pickTarget.focus({ preventScroll: true });
      }
      releasePickFocus(restore = true) {
        const el = this.pickTarget;
        if (!el) return;
        this.pickTarget = null;
        el.onblur = null;
        if (restore && el.ownerDocument.activeElement === el && this.view.contentDOM.isConnected)
          this.view.focus();
        if (el !== this.popup) el.remove();
      }
      get focused() {
        const el = this.view.contentDOM;
        return !!this.sourceInput && this.sourceInput.ownerDocument.activeElement === this.sourceInput || el.contains(el.ownerDocument.activeElement) || !!this.pickTarget && this.pickTarget === el.ownerDocument.activeElement;
      }
      update(u) {
        this.bindInputWindow();
        if (this.orphanedPreedit && !this.view.compositionStarted)
          this.orphanedPreedit = false;
        if (!this.mobileFields && (u.docChanged || u.selectionSet))
          this.fieldTip?.remove();
        if (this.first?.sealed && (u.docChanged || u.selectionSet))
          this.first = null;
        if (this.first && u.docChanged)
          this.first.changes = this.first.changes.compose(u.changes);
        if (u.transactions?.some(
          (tr) => tr.isUserEvent?.("undo") || tr.isUserEvent?.("redo")
        ))
          this.cancelFields();
        if (this.mobileFields && this.trail.active) {
          if (!editorComposing(this) && (u.state.readOnly || !u.state.selection.main.empty || u.state.selection.ranges.length !== 1))
            this.cancelFields();
          else if (u.docChanged || u.selectionSet || u.geometryChanged)
            this.scheduleField();
        }
        if (this.trail.active && u.docChanged) this.trail.map(u.changes);
        if (u.docChanged || u.selectionSet) this.committed = null;
        if (this.from === null && this.dual && this.plugin.settings.characterTriggers !== false && u.docChanged && u.state.selection.ranges.length === 1 && u.state.selection.main.empty && u.transactions.some(
          (tr) => tr.isUserEvent("input.type") || this.compositionActive && tr.isUserEvent("input") && !tr.isUserEvent("input.paste")
        )) {
          const head = u.state.selection.main.head;
          u.changes.iterChanges((a, b, from, to) => {
            if (from < head && head <= to)
              this.committed = { head, from, doc: u.state.doc };
          });
          if (this.committed && !this.compositionActive)
            queueMicrotask(() => this.afterTyping());
        }
        if (this.from !== null && (u.docChanged || u.selectionSet || u.viewportChanged))
          this.schedule();
      }
      get dual() {
        return this.plugin.settings.dualTriggers === true;
      }
      afterTyping() {
        const item = this.committed, v = this.view;
        if (!item || editorComposing(this)) return;
        this.committed = null;
        if (!this.dual || v.state.readOnly || !this.focused || this.from !== null || this.plugin.settings.characterTriggers === false || v.state.doc !== item.doc || this.head !== item.head || !v.state.selection.main.empty)
          return;
        const triggers = this.triggers;
        for (const tr of triggers) {
          const start = item.head - tr.length;
          if (start < 0 || !this.allowedAt(start)) continue;
          if (starts(v.state.sliceDoc(start, item.head), tr, true)) {
            this.open(start);
            return;
          }
        }
        if (item.head - item.from <= 1) return;
        const text = v.state.sliceDoc(item.from, item.head);
        if (text.includes("\n")) return;
        for (const tr of triggers) {
          const end = Math.min(item.head - 1, item.from + tr.length);
          for (let at = Math.max(0, item.from - tr.length + 1); at + tr.length <= end; at++) {
            if (this.allowedAt(at) && starts(v.state.sliceDoc(at, at + tr.length), tr, true)) {
              this.open(at);
              return;
            }
          }
        }
      }
      allowedAt(start) {
        const prev = this.view.state.sliceDoc(Math.max(0, start - 1), start);
        return prev !== ":" && (!this.dual || prev !== "\uFF1A");
      }
      schedule() {
        if (this.frame) return;
        this.frame = this.win.requestAnimationFrame(() => {
          this.frame = 0;
          this.refresh();
        });
      }
      get head() {
        return this.view.state.selection.main.head;
      }
      get captureLabel() {
        return this.owner?.canvas ? t2("\u6536\u5F55\u5230\u672C\u767D\u677F", "Save to this canvas") : t2("\u6536\u5F55\u5230\u672C\u7BC7", "Save to this note");
      }
      get routes() {
        const list = profiles2(this.plugin.settings).map(
          (p) => p.route ? { ...p, name: t2(p.zh, p.en) } : p
        );
        const trigger = this.plugin.settings.localTrigger;
        if (trigger && enabled2(this.plugin.settings, "local"))
          list.push({
            id: "localSave",
            source: "local",
            sort: "recent",
            trigger,
            name: this.captureLabel,
            mode: "search"
          });
        return list;
      }
      get triggers() {
        return this.routes.map((p) => p.trigger).filter(Boolean).sort((a, b) => b.length - a.length);
      }
      get routeTitle() {
        if (this.profile.id === "nsHere")
          return this.owner?.canvas ? t2("\u672C\u767D\u677F", "Canvas") : t2("\u672C\u7BC7", "This note");
        if (this.profile.id === "search" && enabled2(this.plugin.settings, "multi") && (!this.plugin.settings.quickOnly || !this.plugin.settings.source))
          return t2("\u5168\u90E8\u6765\u6E90", "All sources");
        if (this.profile.id === "nsLocation")
          return this.locating ? t2("\u627E\u7B14\u8BB0", "Find notes") : t2("\u641C\u5185\u5BB9", "Search content");
        return this.profile.name || (this.browse ? t2("\u5206\u7EC4", "Groups") : t2("\u641C\u7D22\u7D20\u6750", "Snippets"));
      }
      profileFor(key) {
        const id = key === "trigger" ? "search" : key === "browseTrigger" ? "browse" : key;
        return this.routes.find((p) => p.id === id);
      }
      switchProfile(id, keep = true) {
        const p = this.profileFor(id);
        if (!p) return;
        const carry = keep && p.id !== "localSave" && this.profile?.id !== "localSave";
        const raw = carry ? this.contentTerm() : "";
        const key = carry ? this.resultKey : void 0;
        const start = this.from ?? this.head;
        const prefix = p.trigger || "";
        this.scope = null;
        if (start !== this.head || prefix || raw)
          this.replace(start, this.head, prefix + raw);
        this.open(start, p, key);
      }
      toggleMode() {
        this.resetDelete();
        this.pick = !this.pick;
        this.draw();
        this.position();
      }
      get pageSize() {
        const s = this.plugin.settings;
        return s.paging && !this.plugin.modal && this.profile?.sort !== "fixed" ? s.visibleRows || 6 : 0;
      }
      get pageStart() {
        return this.pageSize ? Math.floor(this.selected / this.pageSize) * this.pageSize : 0;
      }
      // Menu actions and longer triggers own their keys before optional page shortcuts.
      pageKey(value, raw = this.query()) {
        if (!value) return "";
        const s = this.plugin.settings;
        const norm = (k) => fold(k || "", this.dual);
        const key = norm(value);
        if (key === " " || key === "/" || key === norm(s.aliasSeparator)) return "";
        if (!this.locked && raw != null && this.triggers.some((trigger) => starts(trigger, raw + value, this.dual)))
          return "";
        if (this.plugin.library && enabled2(s, "custom") && this.keys) {
          const same = (k) => norm(k).toLowerCase() === key.toLowerCase();
          if (this.canPick && same(this.keys.toggle)) return "";
          if (this.pick && Object.entries(this.keys).some(
            ([action, k]) => action === "direct" ? Array.from(k).some(same) : same(k)
          ))
            return "";
        }
        return value;
      }
      pageDirection(e, raw) {
        if (imeKey(e) || !this.pageSize || this.rows.length <= this.pageSize || e.ctrlKey || e.altKey || e.metaKey)
          return 0;
        if (e.key === "PageUp") return -1;
        if (e.key === "PageDown") return 1;
        const s = this.plugin.settings;
        if (!s.pagePrev && !s.pageNext) return 0;
        const k = e.key;
        if (!k || Array.from(k).length !== 1) return 0;
        const key = fold(k, this.dual);
        const dir = key === fold(s.pagePrev || "", this.dual) ? -1 : key === fold(s.pageNext || "", this.dual) ? 1 : 0;
        return dir && this.pageKey(k, raw) ? dir : 0;
      }
      flipPage(direction) {
        const target = this.pageStart + direction * this.pageSize;
        if (target >= 0 && target < this.rows.length) this.select(target);
      }
      drawPages() {
        const size = this.pageSize;
        if (!size || this.rows.length <= size) return;
        const doc = this.popup.ownerDocument, footer = doc.createElement("div"), s = this.plugin.settings;
        footer.className = "ns-pages";
        const add = (dir, key, title) => {
          const b = doc.createElement("button");
          b.type = "button";
          b.tabIndex = -1;
          b.textContent = dir < 0 ? "\u2039 " + key : key + " \u203A";
          b.title = title;
          b.setAttribute("aria-label", title);
          b.disabled = dir < 0 ? this.pageStart === 0 : this.pageStart + size >= this.rows.length;
          b.onclick = (e) => {
            e.stopPropagation();
            this.flipPage(dir);
          };
          footer.append(b);
        };
        add(-1, this.pageKey(s.pagePrev) || "PgUp", t2("\u4E0A\u4E00\u9875", "Previous page"));
        docLabel(
          footer,
          this.pageStart / size + 1 + " / " + Math.ceil(this.rows.length / size)
        );
        add(1, this.pageKey(s.pageNext) || "PgDn", t2("\u4E0B\u4E00\u9875", "Next page"));
        this.popup.append(footer);
      }
      directKey(row, i) {
        if (this.pageSize) {
          if (i < this.pageStart || i >= this.pageStart + this.pageSize) return "";
          i -= this.pageStart;
        }
        if (!this.pick || row.type !== "entry") return "";
        return this.keys.direct[row.slot ?? i] || "";
      }
      buildBar() {
        if (!this.plugin.library || this.plugin.settings.advanced === false) return;
        const bar = this.popup.ownerDocument.createElement("div");
        bar.className = "ns-bar";
        const routes = this.routes;
        const add = (name, run, title) => {
          const b = bar.ownerDocument.createElement("button");
          b.type = "button";
          b.textContent = name;
          b.title = title || name;
          b.tabIndex = -1;
          b.addEventListener("click", (e) => {
            e.stopPropagation();
            run();
          });
          bar.append(b);
          return b;
        };
        const sheet = bar.ownerDocument.createElement("div");
        sheet.className = "ns-chooser";
        sheet.hidden = true;
        add(
          this.routeTitle + " \u25BE",
          () => {
            sheet.hidden = !sheet.hidden;
            this.position();
          },
          t2("\u5207\u6362\u65B9\u6848", "Switch profile")
        ).classList.add("ns-mode-label");
        const info = bar.ownerDocument.createElement("small");
        info.textContent = this.pick ? [
          ["prev", t2("\u4E0A", "Up")],
          ["next", t2("\u4E0B", "Down")],
          ["accept", t2("\u786E\u8BA4", "OK")],
          ["edit", t2("\u7F16\u8F91", "Edit")],
          ["back", t2("\u8FD4\u56DE", "Back")],
          ["open", t2("\u8FDB\u5165", "Open")]
        ].filter(([k]) => this.keys[k]).map(([k, n]) => this.keys[k].toUpperCase() + " " + n).join("  ") : "";
        if (this.plugin.settings.showHints !== false) bar.append(info);
        if (enabled2(this.plugin.settings, "custom") && this.canPick && this.keys.toggle) {
          const mode = add(
            (this.pick ? t2("\u9009\u62E9", "Select") : t2("\u641C\u7D22", "Search")) + "  " + this.keys.toggle,
            () => this.toggleMode(),
            t2("\u5207\u6362\u641C\u7D22\u4E0E\u9009\u62E9", "Toggle search / selection")
          );
          mode.classList.toggle("is-pick", this.pick);
        } else if (!this.locating)
          info.textContent = this.rows[0]?.type === "heading" ? t2("\u2191\u2193 \u9009\u62E9 \xB7 \u21B5 \u8FDB\u5165", "\u2191\u2193 Select \xB7 \u21B5 Open") : t2("Esc \u5173\u95ED", "Esc Close");
        for (const p of routes) {
          if (p.route && (!p.trigger || !this.plugin.settings.advanced)) continue;
          const b = add(
            (p.name || (p.id === "browse" ? t2("\u5206\u7EC4", "Groups") : t2("\u641C\u7D22\u7D20\u6750", "Snippets"))) + "  " + (p.trigger || ""),
            () => this.activate(p.id)
          );
          sheet.append(b);
        }
        bar.append(sheet);
        this.popup.prepend(bar);
      }
      select(i) {
        closeDetail(this);
        if (!this.rows.length) return;
        this.resetDelete();
        const previous = this.items.children[this.selected - this.firstRendered];
        previous?.classList.remove("is-selected");
        previous?.setAttribute("aria-selected", "false");
        this.selected = (i + this.rows.length) % this.rows.length;
        if (this.pageSize && this.pageStart !== this.firstRendered || this.selected < this.firstRendered || this.selected >= this.rendered + 35) {
          this.draw();
          this.position();
          return;
        }
        if (this.selected >= this.rendered)
          this.appendRows(this.rendered, this.selected + 1);
        const item = this.items.children[this.selected - this.firstRendered];
        item.classList.add("is-selected");
        item.setAttribute("aria-selected", "true");
        this.reveal(item);
        this.position();
      }
      shortcut(e, row, input = e.key) {
        if (!this.plugin.library || !enabled2(this.plugin.settings, "custom") || !this.rows.length || this.deleteAction)
          return false;
        const raw = this.query(), key = input.toLowerCase();
        if (input.length === 1 && !this.locked && this.triggers.some((x) => starts(x, raw + input, this.dual)))
          return false;
        if (e.shiftKey && input === "Tab") return false;
        if (key === this.keys.toggle.toLowerCase()) {
          if (!this.canPick) return false;
          if (!e.repeat) this.toggleMode();
          return true;
        }
        if (!this.pick) return false;
        const action = Object.keys(this.keys).find(
          (n) => n !== "direct" && this.keys[n].toLowerCase() === key
        );
        if (action === "next" || action === "prev") {
          this.select(this.selected + (action === "next" ? 1 : -1));
          return true;
        }
        if (action) {
          if (e.repeat) return true;
          if (action === "edit" && (this.plugin.canDelete(row) || row?.heading && this.plugin.writable(row.source)))
            void this.runAction(row, "edit");
          if (action === "accept" || action === "open" && row?.type === "heading")
            void this.accept(input);
          if (action === "back") {
            if (this.goBack()) return true;
            const text = raw.slice(this.prefix.length).replace(/[^/]+\/?$/, "");
            if (!text) this.switchProfile(this.profile.id, false);
            else {
              this.replace(this.from, this.head, this.prefix + text);
              this.refresh();
            }
          }
          return true;
        }
        const i = this.keys.direct.toLowerCase().indexOf(key);
        if (input.length === 1 && i !== -1) {
          const pos = this.rows.findIndex(
            (r, j) => this.directKey(r, j).toLowerCase() === key
          );
          if (pos !== -1 && !e.repeat) {
            this.selected = pos;
            void this.accept(input);
          }
          return true;
        }
        if (input.length === 1 && input === e.key && e.keyCode !== 229) {
          this.pick = false;
          this.releasePickFocus();
        }
        return false;
      }
      replace(from, to, text, head = from + text.length) {
        this.view.dispatch({
          changes: { from, to, insert: text },
          selection: { anchor: head },
          userEvent: "input"
        });
      }
      query() {
        if (this.from === null || this.from > this.head || !this.view.state.selection.main.empty)
          return null;
        const text = this.view.state.sliceDoc(this.from, this.head);
        return !text.includes("\n") && (this.locked ? starts(text, this.locked.trigger || "", this.dual) : this.triggers.some((t3) => starts(text, t3, this.dual))) ? text : null;
      }
      open(from, locked = null, keepKey) {
        if (this.mobileFields) this.fieldTip?.remove();
        this.resetLocations();
        this.scope = null;
        this.committed = null;
        this.locked = locked;
        this.profile = null;
        this.owner = this.plugin.editorFile?.(this.view);
        this.first = null;
        this.from = from;
        this.selected = 0;
        this.lastQuery = null;
        this.refresh(keepKey);
      }
      close(restore = true) {
        this.pageComposition = null;
        this.releasePickFocus(restore);
        this.committed = null;
        this.releasePreviews();
        this.resetDelete();
        this.scope = null;
        this.locked = null;
        this.profile = null;
        this.prefix = "";
        this.from = null;
        this.rows = [];
        this.sourceInput = null;
        this.resetLocations();
        this.sourcePath = null;
        this.notes = null;
        this.matches = null;
        this.popup?.remove();
        this.popup = null;
        this.items = null;
        this.scheduleField();
      }
      releasePreviews() {
        closeDetail(this, false);
        this.observer?.disconnect();
        this.previews?.unload();
        this.previews = null;
      }
      refresh(keepKey) {
        if (this.from === null || this.compositionActive) return;
        const raw = this.query();
        if (raw === null || !this.focused) {
          this.close();
          return;
        }
        if (this.sourceInput) {
          if (this.sourceInput.ownerDocument.activeElement === this.sourceInput) {
            this.position();
            return;
          }
          this.sourceInput = null;
          this.lastQuery = null;
        }
        if (this.lastQuery !== raw || this.lastIndex !== this.plugin.index) {
          const previous = this.lastQuery === raw ? this.rows[this.selected]?.entry?.key : null;
          this.resetDelete();
          this.lastQuery = raw;
          this.lastIndex = this.plugin.index;
          this.selected = 0;
          const p = this.locked || detect(this.routes, raw, this.dual);
          if (!p) {
            this.close();
            return;
          }
          if (this.profile?.id !== p.id) {
            this.resetLocations();
            this.sourcePath = null;
            this.pick = p.mode === "pick";
            this.scope = null;
          }
          this.profile = p;
          this.prefix = raw.slice(0, p.trigger?.length || 0);
          this.keys = keysFor(this.plugin.settings, p);
          if (this.scope && !raw.startsWith(this.scope.prefix)) this.scope = null;
          this.browse = p.id === "browse" || !!this.scope;
          const term = this.resolveScope(raw.slice(this.prefix.length));
          this.previewQuery = this.locating ? "" : term;
          const text = (this.scope?.group || "") + term;
          this.matches = this.locating ? this.locationMatches() : findRows(
            this.plugin,
            p,
            this.owner,
            text,
            this.scope?.source,
            this.browse,
            true,
            this.within
          );
          if (p.id === "search" && this.plugin.settings.quickOnly !== void 0 && !this.plugin.settings.source)
            this.matches = this.matches.filter((r) => r.type !== "add");
          if (!text && this.locations?.length === 1 && this.matches.length === 1) {
            const root = this.matches[0], name = this.locations[0].split("/").pop().replace(/\.md$/i, "");
            if (root.type === "heading" && root.path.length === 1 && root.path[0] === name && !/[/|]/.test(name)) {
              const nested = findRows(
                this.plugin,
                p,
                this.owner,
                name + "/",
                root.source,
                true,
                true,
                this.within
              );
              if (nested.length) this.matches = nested;
            }
          }
          this.notes = /* @__PURE__ */ new Map();
          for (const row of this.matches) {
            if (row.source?.path && !row.entry?.localId && !this.notes.has(row.source.path))
              this.notes.set(row.source.path, row.source);
          }
          this.filterRows(keepKey ?? previous);
          this.draw();
        }
        this.position();
      }
      filterRows(keepKey) {
        let rows = this.sourcePath ? this.matches.filter(
          (r) => r.source?.path === this.sourcePath && !r.entry?.localId
        ) : this.matches;
        if (!this.sourcePath && this.notes.size > 1 && this.profile.route && !this.locating)
          rows = directory.grouped(rows);
        this.rows = this.profile.limit ? rows.slice(0, this.profile.limit) : rows;
        if (this.rows.length < rows.length && rows.at(-1)?.type === "add")
          this.rows.push(rows.at(-1));
        this.selected = keepKey ? Math.max(
          0,
          this.rows.findIndex((r) => r.entry?.key === keepKey)
        ) : 0;
      }
      draw() {
        const doc = this.popupHost.ownerDocument;
        if (!this.popup) {
          this.popup = doc.createElement("div");
          this.popup.className = "note-snippets-menu";
          this.popup.setAttribute("role", "listbox");
          this.popupHost.append(this.popup);
          this.popup.addEventListener("pointerdown", (e) => {
            if (e.target !== this.sourceInput) e.preventDefault();
          });
          this.popup.addEventListener("scroll", () => {
            const pop = this.popup;
            if (this.pageSize || this.detail) return;
            if (pop && !this.sourceInput && this.firstRendered > 0 && pop.scrollTop < 8) {
              const height = pop.scrollHeight;
              this.appendRows(
                Math.max(0, this.firstRendered - 35),
                this.firstRendered,
                true
              );
              pop.scrollTop += pop.scrollHeight - height;
              return;
            }
            if (pop && !this.sourceInput && this.rows.length && pop.scrollTop + pop.clientHeight >= pop.scrollHeight - 12)
              this.appendRows(this.rendered, this.rendered + 35);
          });
          this.popup.addEventListener("click", (e) => {
            if (this.sourceInput) return;
            e.preventDefault();
            if (this.detail) return;
            const row = e.target.closest("[data-index]");
            if (row) {
              const index = Number(row.dataset.index);
              const action = e.target.closest("button[data-action]")?.dataset.action;
              const more = e.target.closest(".ns-more");
              if (action || more) {
                if (this.selected !== index) {
                  this.resetDelete();
                  this.items.children[this.selected - this.firstRendered]?.classList.remove("is-selected");
                  this.items.children[this.selected - this.firstRendered]?.setAttribute("aria-selected", "false");
                  this.selected = index;
                  row.classList.add("is-selected");
                  row.setAttribute("aria-selected", "true");
                }
                if (more) {
                  if (this.deleteAction?.row === this.rows[index])
                    this.resetDelete();
                  else
                    this.selectAction(
                      this.rows[index],
                      row.querySelector("button[data-action]")
                    );
                  return;
                }
                if (action === "expand" || action === "origin")
                  this.selectAction(
                    this.rows[index],
                    e.target.closest("button[data-action]")
                  );
                void this.runAction(this.rows[index], action);
                return;
              }
              if (e.target.closest(".ns-action-layer") || this.deleteAction?.row === this.rows[index]) {
                this.resetDelete();
                return;
              }
              this.resetDelete();
              this.selected = index;
              void this.accept();
            }
          });
        }
        this.releasePreviews();
        this.popup.replaceChildren();
        this.popup.classList.toggle("ns-route", this.profile.id === "nsLocation");
        this.popup.classList.toggle("ns-path-mode", this.locating);
        this.items = doc.createElement("div");
        this.items.className = "ns-items";
        this.items.classList.toggle(
          "ns-grid",
          this.profile.sort === "fixed" && this.pick && this.rows.length > 1 && this.rows.every((r) => r.body?.length < 32 && !r.body.includes("\n"))
        );
        this.popup.append(this.items);
        this.buildBar();
        this.locationBar();
        if (this.sourcePath || !this.profile.route && this.profile.id !== "search" && enabled2(this.plugin.settings, "multi") || this.plugin.settings.quickOnly === void 0)
          sourceBar(this);
        const capture = this.rows.findIndex((r) => r.type === "add");
        if (capture > 0) {
          const bar = this.popup.querySelector(".ns-bar") || doc.createElement("div");
          if (!bar.parentElement) {
            bar.className = "ns-bar";
            this.popup.prepend(bar);
          }
          const b = bar.ownerDocument.createElement("button");
          b.type = "button";
          b.className = "ns-scope-link ns-quick-save";
          b.textContent = "\uFF0B " + (this.rows[capture].local ? this.captureLabel : t2("\u6536\u5F55", "Save"));
          b.onclick = () => {
            this.select(capture);
            void this.accept();
          };
          bar.append(b);
        }
        this.navBar();
        this.drawPages();
        this.popup.scrollTop = 0;
        this.firstRendered = 0;
        this.rendered = 0;
        this.syncPickFocus();
        if (!this.rows.length) {
          this.items.setAttribute("role", "status");
          this.items.classList.add("ns-empty");
          this.items.textContent = this.locating ? t2("\u6CA1\u6709\u5339\u914D\u7684\u6587\u4EF6\u5939\u6216\u7B14\u8BB0", "No matching folders or notes") : this.profile.id === "localSave" ? t2(
            "\u8F93\u5165\u5185\u5BB9\uFF0C\u53EF\u5728\u5206\u9694\u7B26\u540E\u586B\u5199\u522B\u540D",
            "Type content and optionally an alias"
          ) : this.plugin.sources.size || this.profile.source === "local" ? t2("\u6CA1\u6709\u5339\u914D\u9879", "No matches") : t2(
            "\u5728 Note Snippets \u8BBE\u7F6E\u4E2D\u9009\u62E9\u7B14\u8BB0\u6216\u521B\u5EFA\u793A\u4F8B\uFF0C\u5373\u53EF\u5F00\u59CB\u641C\u7D22\u3002",
            "Choose a note or create a sample in Note Snippets settings to start searching."
          );
          return;
        }
        this.previews = new Component();
        this.previews.load();
        const component = this.previews;
        this.observer = new this.popup.ownerDocument.defaultView.IntersectionObserver(
          (records) => {
            if (component !== this.previews) return;
            for (const { target, isIntersecting } of records) {
              if (!isIntersecting) continue;
              this.renderPreview(target);
            }
          },
          { root: this.popup, rootMargin: "80px" }
        );
        this.firstRendered = this.pageSize ? this.pageStart : Math.max(0, this.selected - 34);
        this.appendRows(
          this.firstRendered,
          this.firstRendered + (this.pageSize || 35)
        );
        this.reveal(this.popup.querySelector(".is-selected"));
      }
      async renderPreview(target) {
        if (target.dataset.started || !this.previews) return;
        target.dataset.started = "true";
        this.observer.unobserve(target);
        const row = this.rows[Number(target.parentElement.dataset.index)];
        const component = this.previews;
        try {
          await MarkdownRenderer.render(
            this.plugin.app,
            previewMarkdown(row),
            target,
            row.source.path,
            component
          );
        } catch {
          target.textContent = row.body;
        }
        if (component === this.previews && target.isConnected) {
          markMatch(target, this.previewQuery);
          this.schedule();
        }
      }
      reveal(item) {
        if (!item || !this.popup) return;
        const box = this.popup.getBoundingClientRect(), rect = item.getBoundingClientRect();
        const top = box.top + (this.popup.querySelector(".ns-bar")?.offsetHeight || 0) + 4;
        const bottom = box.bottom - (this.popup.querySelector(".ns-route-help")?.offsetHeight || 0) - (this.popup.querySelector(".ns-pages")?.offsetHeight || 0);
        if (rect.top < top) this.popup.scrollTop += rect.top - top;
        else if (rect.bottom > bottom - 4)
          this.popup.scrollTop += Math.min(
            rect.top - top,
            rect.bottom - bottom + 4
          );
      }
      appendRows(first, end, prepend = false) {
        const fragment = this.items.ownerDocument.createDocumentFragment();
        const expandTitle = this.plugin.settings.allowPreview ? previewTitle(this, "expand") : "";
        const actionKeys = {};
        const host = this.plugin.modal?.hostPlugin ?? this.plugin;
        this.rows.slice(first, end).forEach((row, offset) => {
          const item = this.popup.ownerDocument.createElement("div");
          item.className = "suggestion-item" + (first + offset === this.selected ? " is-selected" : "");
          item.dataset.index = String(first + offset);
          if (this.notes.size > 1 && row.source?.path) item.title = row.source.path;
          item.setAttribute("role", "option");
          item.setAttribute("aria-posinset", String(first + offset + 1));
          item.setAttribute("aria-setsize", String(this.rows.length));
          item.setAttribute(
            "aria-selected",
            String(first + offset === this.selected)
          );
          fragment.append(item);
          if (row.location) {
            item.classList.add(
              "ns-location",
              row.type === "folder" ? "ns-folder" : "ns-note"
            );
            item.dataset.depth = String(row.depth);
            const base = this.folder ? this.folder.split("/").length : 1;
            item.style.setProperty(
              "--ns-level",
              String(Math.min(5, Math.max(0, row.depth - base)))
            );
            item.title = row.location;
            const folder = row.type === "folder";
            const icon = docLabel(item, "");
            icon.className = "ns-path-icon";
            if (setIcon) setIcon(icon, folder ? "folder" : "file-text");
            else icon.textContent = folder ? "\u25B8" : "\u25C7";
            const checked = this.pendingLocations.has(row.location);
            const tick = docLabel(item, checked ? "\u2713" : "+");
            tick.className = "ns-check-location";
            tick.classList.toggle("is-marked", checked);
            tick.title = t2("\u52A0\u5165\u6216\u79FB\u51FA\u8303\u56F4", "Toggle selection");
            tick.onclick = (e) => {
              e.stopPropagation();
              this.selectLocation(row, true);
            };
            const label = docLabel(item, "");
            label.className = "ns-location-label";
            docLabel(label, row.label);
            const relative = row.parent.slice(this.folder.length);
            if (relative) docLabel(label, relative).className = "ns-location-path";
            docLabel(
              item,
              row.type === "folder" ? row.count + t2(" \u7BC7", " notes") : row.aliases.join(" \xB7 ")
            ).className = "ns-location-detail";
            if (folder && !this.pendingLocations.size) {
              const search = docLabel(item, t2("\u641C\u76EE\u5F55", "Search"));
              search.className = "ns-search-dir";
              search.title = t2("\u641C\u7D22\u6574\u4E2A\u76EE\u5F55", "Search this folder") + " (Ctrl/\u2318 + Enter)";
              search.onclick = (e) => {
                e.stopPropagation();
                this.selected = first + offset;
                this.selectLocation(row);
              };
            }
          } else if (row.type === "entry") {
            const preview = item.ownerDocument.createElement("div");
            preview.className = "markdown-rendered note-snippet-preview";
            item.setAttribute("aria-label", row.body);
            item.append(preview);
            if (row.entry.localId) {
              const tag = docLabel(
                item,
                row.source.canvas ? t2("\u672C\u767D\u677F", "Canvas") : this.owner?.canvas ? t2("\u539F\u7B14\u8BB0", "Note") : t2("\u672C\u7BC7", "Local")
              );
              tag.title = row.source.path;
              const n = this.plugin.library?.usage?.[noteKey2(this.owner?.path)]?.[row.entry.key]?.n;
              if (n >= 5 && enabled2(this.plugin.settings, "custom") && this.plugin.settings.track !== false && this.plugin.settings.source && this.plugin.canPromote?.(row) !== false) {
                tag.textContent += t2(
                  " \xB7 \u5DF2\u7528 " + n + " \u6B21\uFF0C\u5EFA\u8BAE\u8F6C\u901A\u7528",
                  " \xB7 Used " + n + " times \xB7 Promote?"
                );
                tag.classList.add("ns-frequent");
              }
              tag.classList.add("ns-local");
            }
            if (row.origins?.size > 1) {
              const tag = docLabel(item, row.origins.size + t2(" \u7BC7", " notes"));
              tag.className = "ns-local ns-shared";
              tag.title = [...row.origins].slice(0, 30).join("\n");
              tag.onclick = (e) => {
                e.stopPropagation();
                showSources(this, row.origins);
              };
            }
            this.observer.observe(preview);
          } else {
            item.textContent = row.type === "heading" ? (this.locations && row.heading ? "H" + row.path.length + "  " : "\u25B8 ") + (this.notes.size > 1 && row.heading ? row.heading.name : row.label) : row.type === "alias" ? (row.alias ? t2("\u6DFB\u52A0\u522B\u540D", "Add alias") : t2("\u6E05\u9664\u522B\u540D", "Clear aliases")) + " \xB7 " + row.label + (row.alias ? " \u2192 " + row.alias : "") + " \xB7 " + row.source.path : row.local ? this.captureLabel + (row.alias ? " \xB7 " + row.alias : "") : t2("\u5B58\u5165\u7D20\u6750\u7B14\u8BB0", "Save to default note");
          }
          if (this.notes.size > 1 && row.source?.path && (row.type === "heading" && row.heading || row.type === "entry" && !row.entry.localId && !(row.origins?.size > 1))) {
            const path = row.source.path;
            const tag = docLabel(item, path.split("/").pop().replace(/\.md$/i, ""));
            tag.title = path;
            tag.className = "ns-local ns-file-tag";
          }
          if (row.type === "heading" && this.profile.id === "search" && row.source?.path === this.plugin.settings.source) {
            docLabel(item, t2("\u21B5 \u8865\u5168\u8DEF\u5F84", "\u21B5 Complete path")).className = "ns-location-detail";
          }
          if (row.type === "add" && row.path?.length) {
            const label = row.path.join("/");
            const isNew = !this.plugin.index.headings.some(
              (h) => h.source?.path === this.plugin.settings.source && h.path.join("/") === label
            );
            docLabel(
              item,
              (isNew ? t2("\u65B0\u5EFA\u5206\u7EC4 \xB7 ", "New group \xB7 ") : t2("\u5B58\u5230 \xB7 ", "Save in \xB7 ")) + label
            ).className = "ns-location-detail";
          }
          const actions = resultActions(this.plugin, row, this.profile);
          const key = this.directKey(row, first + offset);
          if (key) {
            const k = docLabel(item, key.toUpperCase());
            k.className = "ns-key";
            item.prepend(k);
          }
          let layer;
          if (actions.length) {
            item.classList.add("ns-has-actions");
            const more = item.ownerDocument.createElement("button");
            more.type = "button";
            more.tabIndex = -1;
            more.className = "ns-more";
            more.textContent = "\u22EF";
            more.title = t2("\u66F4\u591A\u64CD\u4F5C\uFF08\u2192\uFF09", "More actions (\u2192)");
            more.setAttribute("aria-label", more.title);
            more.setAttribute("aria-expanded", "false");
            layer = item.ownerDocument.createElement("div");
            layer.className = "ns-action-layer";
            layer.setAttribute("role", "group");
            layer.setAttribute(
              "aria-label",
              t2(
                "\u2190 \u2192 \u5207\u6362\u64CD\u4F5C\uFF0CEnter \u6267\u884C\uFF0C\u9996\u9879\u6309 \u2190 \u6216\u4EFB\u610F\u9879\u6309 Esc \u8FD4\u56DE",
                "\u2190 \u2192 switch actions, Enter runs, Esc or \u2190 at the first action returns"
              )
            );
            layer.title = layer.getAttribute("aria-label");
            layer.hidden = true;
            item.append(layer, more);
          }
          for (const action of actions) {
            const button = item.ownerDocument.createElement("button");
            button.type = "button";
            button.tabIndex = -1;
            button.dataset.action = action;
            button.className = "note-snippets-delete";
            button.setAttribute("aria-label", this.actionLabel(action));
            button.textContent = this.actionLabel(action);
            const shortcut = (action === "bind" || action === "edit") && host.manifest && host.app ? actionKeys[action] ??= require_hotkeys().shortcutText(
              host,
              "candidate-" + action
            ) : "";
            button.title = [
              action === "expand" ? expandTitle : button.textContent,
              shortcut,
              row.source.path
            ].filter(Boolean).join(" \xB7 ");
            layer.append(button);
          }
        });
        if (prepend) {
          this.items.prepend(fragment);
          this.firstRendered = first;
        } else {
          this.items.append(fragment);
          this.rendered = Math.min(this.rows.length, end);
        }
      }
      actionLabel(action) {
        if (action === "expand") return t2("\u5C55\u5F00", "Expand");
        if (action === "origin") return t2("\u9009\u62E9\u51FA\u5904", "Choose origin");
        if (action === "bind") return t2("\u7ED1\u952E", "Bind");
        if (action === "promote") return t2("\u8F6C\u901A\u7528", "Promote");
        return action === "delete" ? t2("\u5220\u9664", "Delete") : t2("\u7F16\u8F91", "Edit");
      }
      setActionLayer(button, open) {
        const layer = button.closest(".ns-action-layer");
        if (!layer) return;
        layer.hidden = !open;
        const more = layer.nextElementSibling;
        more.setAttribute("aria-expanded", String(open));
        more.textContent = open ? "\xD7" : "\u22EF";
        more.title = open ? t2("\u8FD4\u56DE\u7D20\u6750\uFF08Esc\uFF09", "Back to snippet (Esc)") : t2("\u66F4\u591A\u64CD\u4F5C\uFF08\u2192\uFF09", "More actions (\u2192)");
        more.setAttribute("aria-label", more.title);
      }
      selectAction(row, button) {
        const scroll = this.deleteAction?.scroll ?? this.popup.scrollTop;
        this.resetDelete();
        if (!button) return;
        const action = button.dataset.action;
        this.deleteAction = { row, button, action, scroll };
        this.setActionLayer(button, true);
        button.classList.add("is-armed");
        button.textContent = this.actionLabel(action) + " \u21B5";
        button.setAttribute("aria-pressed", "true");
        const layer = button.parentElement;
        layer.scrollLeft = button.offsetLeft - (layer.clientWidth - button.offsetWidth) / 2;
      }
      resetDelete() {
        if (!this.deleteAction) return;
        const { button, action } = this.deleteAction;
        this.setActionLayer(button, false);
        button.classList.remove("is-armed");
        button.setAttribute("aria-label", this.actionLabel(action));
        button.textContent = this.actionLabel(action);
        button.removeAttribute("aria-pressed");
        if (this.popup) this.popup.scrollTop = this.deleteAction.scroll;
        this.deleteAction = null;
      }
      runAction(row, action) {
        if (action === "expand") return toggleDetail(this);
        if (row?.origins?.size > 1) {
          if (action === "origin") showSources(this, row.origins);
          return;
        }
        if (action === "promote") {
          if (this.saving) return;
          this.saving = true;
          this.resetDelete();
          const from = this.from, doc = this.view.state.doc, head = this.head;
          return this.plugin.promote(row).then(() => {
            if (this.from === from && this.view.state.doc === doc && this.head === head) {
              this.close();
              this.replace(from, head, "");
            }
            new Notice2(t2("\u5DF2\u8F6C\u4E3A\u901A\u7528\u7D20\u6750", "Moved to the default note"));
          }).catch((e) => new Notice2(e.message)).finally(() => {
            this.saving = false;
          });
        }
        if (action === "delete" && !row.heading) return this.requestDelete(row);
        if (action !== "bind" && !row.entry?.localId && !this.plugin.writable(row.source))
          return;
        this.openDialog(action, row);
      }
      // An unchanged editor can safely resume the menu after dismissing a dialog.
      openDialog(action, row) {
        const returnToAction = !!this.deleteAction, scroll = this.deleteAction?.scroll ?? this.popup?.scrollTop ?? 0;
        const {
          from,
          head,
          profile,
          locked,
          scope,
          sourcePath,
          pathText,
          filterTerm,
          termSources,
          pick,
          folder,
          locations,
          levels,
          pendingLocations,
          selected
        } = this;
        const v = this.view, doc = v.state.doc;
        const unchanged = () => v.dom.isConnected && v.state.doc === doc && this.head === head && v.state.selection.main.empty;
        this.close();
        let saved = false;
        const done = () => {
          saved = true;
          if (unchanged()) {
            this.replace(from, head, "");
            v.focus();
          }
          if (action === "bind") new Notice2(t2("\u56FA\u5B9A\u952E\u4F4D\u5DF2\u4FDD\u5B58", "Key saved"));
        };
        const Class = action === "bind" ? require_bind_slot().BindModal : action === "delete" ? DeleteHeadingModal : EditSnippetModal2;
        const modal = new Class(
          this.plugin,
          action === "bind" ? row.entry : row,
          done
        );
        const onClose = modal.onClose?.bind(modal);
        modal.onClose = () => {
          onClose?.();
          this.win.requestAnimationFrame(() => {
            if (saved || modal.busy || this.destroyed || this.from !== null || !unchanged())
              return;
            const active = v.dom.ownerDocument.activeElement;
            if (active && active !== v.dom.ownerDocument.body && !v.dom.contains(active) && active.isConnected && !modal.modalEl?.contains(active))
              return;
            v.focus();
            Object.assign(this, {
              from,
              profile,
              locked,
              scope,
              sourcePath,
              pathText,
              filterTerm,
              termSources,
              pick,
              folder,
              locations,
              levels,
              pendingLocations,
              lastQuery: null
            });
            this.refresh();
            if (this.rows.length)
              this.select(Math.min(selected, this.rows.length - 1));
            if (this.popup) {
              this.popup.scrollTop = scroll;
              const current = this.rows[this.selected];
              if (returnToAction && current && current.source === row.source && current.body === row.body && current.heading === row.heading)
                this.selectAction(
                  current,
                  this.items.querySelector(
                    '.is-selected [data-action="' + action + '"]'
                  )
                );
            }
          });
        };
        modal.open();
      }
      async requestDelete(row) {
        if (this.deleting || !this.plugin.canDelete?.(row)) return;
        if (this.plugin.settings.confirmDelete && (this.deleteAction?.row !== row || !this.deleteAction.confirming)) {
          this.selectAction(
            row,
            this.items.children[this.selected - this.firstRendered].querySelector(
              '[data-action="delete"]'
            )
          );
          if (this.deleteAction) {
            this.deleteAction.confirming = true;
            const b = this.deleteAction.button;
            b.textContent = t2("\u786E\u8BA4\u5220\u9664", "Confirm delete") + " \u21B5";
            b.setAttribute("aria-label", b.textContent);
          }
          return;
        }
        this.resetDelete();
        this.deleting = true;
        try {
          await this.plugin.deleteEntry(row);
          new Notice2(t2("\u5DF2\u4ECE\u6765\u6E90\u7B14\u8BB0\u5220\u9664\u7D20\u6750", "Deleted snippet from source"));
        } catch (error) {
          new Notice2(error.message);
        } finally {
          this.deleting = false;
          this.refresh();
        }
      }
      get popupHost() {
        return (this.canvasFrame?.ownerDocument ?? this.view.dom.ownerDocument).body;
      }
      fitRows() {
        const pop = this.popup, items = this.items, limit = this.plugin.settings.visibleRows ?? 6;
        if (!limit || this.sourceInput || !items?.isConnected || items.childElementCount <= limit) {
          pop.style.removeProperty("--ns-row-height-limit");
          return;
        }
        const children = items.children, first = children[0].getBoundingClientRect();
        let count = 1, top = first.top, bottom = first.bottom;
        for (let i = 1; i < children.length; i++) {
          const rect = children[i].getBoundingClientRect();
          if (rect.top > top + 1) {
            if (++count > limit) break;
            top = rect.top;
          }
          bottom = Math.max(bottom, rect.bottom);
        }
        const chrome = pop.scrollHeight - items.offsetHeight + pop.offsetHeight - pop.clientHeight;
        pop.style.setProperty(
          "--ns-row-height-limit",
          Math.ceil(chrome + bottom - first.top) + "px"
        );
      }
      position() {
        if (!this.popup) return;
        if (!this.detail) this.fitRows();
        const pop = this.popup;
        const caret = this.view.coordsAtPos(this.head);
        const anchor = this.profile?.id === "nsLocation" ? this.view.coordsAtPos(this.from) : null;
        const rect = caret && anchor ? { left: anchor.left, top: caret.top, bottom: caret.bottom } : caret;
        if (this.popup !== pop || !pop.isConnected) return;
        if (!rect) {
          this.close();
          return;
        }
        const win = pop.ownerDocument.defaultView;
        const { left, top, bottom } = this.hostRect(rect);
        const below = bottom + 4;
        const roomBelow = Math.max(0, win.innerHeight - below - 4);
        const roomAbove = Math.max(0, top - 8);
        const scoped = this.profile?.id === "nsLocation";
        const above = scoped && roomBelow < Math.min(380, win.innerHeight * 0.52) && roomAbove > roomBelow;
        pop.style.setProperty(
          "--snippet-room",
          (scoped ? above ? roomAbove : roomBelow : Math.max(roomBelow, roomAbove)) + "px"
        );
        pop.style.left = Math.max(4, Math.min(left, win.innerWidth - pop.offsetWidth - 6)) + "px";
        pop.style.top = ((scoped ? !above : pop.offsetHeight <= roomBelow) ? below : Math.max(4, top - pop.offsetHeight - 4)) + "px";
      }
      hostRect(rect) {
        let { left, top, bottom } = rect;
        const frame = this.canvasFrame;
        if (frame && frame.offsetWidth && frame.offsetHeight) {
          const bounds = frame.getBoundingClientRect();
          const sx = bounds.width / frame.offsetWidth;
          const sy = bounds.height / frame.offsetHeight;
          left = bounds.left + (left + frame.clientLeft) * sx;
          top = bounds.top + (top + frame.clientTop) * sy;
          bottom = bounds.top + (bottom + frame.clientTop) * sy;
        }
        return { left, top, bottom };
      }
      async accept() {
        const row = this.rows[this.selected];
        if (!row) return;
        const from = this.from, head = this.head;
        if (row.location) {
          this.enterFolder(row);
          return;
        }
        if (row.type === "heading") {
          this.rememberLevel();
          const group = row.path.join("/") + "/";
          const prefix = this.inputRoot + (this.locations ? "" : group);
          this.scope = {
            prefix,
            source: row.source,
            group: this.locations ? group : ""
          };
          this.lastQuery = null;
          this.locked = this.profile;
          this.setSearchText(prefix);
          return;
        }
        if (row.type === "alias") {
          if (this.saving) return;
          this.saving = true;
          const raw = this.query();
          try {
            const aliases = row.heading ? row.heading.aliases : row.entry.alias.split("\u3001");
            const alias = row.alias ? [
              ...new Set(
                [...aliases, ...row.alias.split("\u3001")].map((s) => s.trim()).filter(Boolean)
              )
            ].join("\u3001") : "";
            await this.plugin.editSnippet(row, {
              alias,
              term: row.entry?.body,
              mathPreview: row.entry?.mathPreview,
              path: row.entry?.path
            });
            if (this.from === from && this.head === head && this.query() === raw) {
              this.close();
              this.replace(from, head, "");
            }
            new Notice2(t2("\u522B\u540D\u5DF2\u66F4\u65B0", "Aliases updated"));
          } catch (e) {
            new Notice2(e.message);
          } finally {
            this.saving = false;
          }
          return;
        }
        let body = row.body;
        if (row.type === "add") {
          if (this.saving) return;
          this.saving = true;
          const original = this.view.state.sliceDoc(from, head);
          try {
            if (row.local) {
              await this.plugin.changeLocal(this.owner, null, row);
              new Notice2(
                this.owner?.canvas ? t2("\u5DF2\u5B58\u5165\u672C\u767D\u677F", "Saved to this canvas") : t2("\u5DF2\u5B58\u5165\u672C\u7BC7", "Saved to this note")
              );
            } else {
              await this.plugin.saveEntry(row);
              this.savedNotice();
            }
          } catch (e) {
            new Notice2(t2("\u6536\u5F55\u5931\u8D25\uFF1A", "Could not save: ") + e.message);
            return;
          } finally {
            this.saving = false;
          }
          if (this.from !== from || this.head !== head || this.view.state.sliceDoc(from, head) !== original)
            return;
          body = row.term;
        }
        const { text, stops } = expand(body);
        this.close();
        this.replace(from, head, text, from + (stops[0]?.pos ?? text.length));
        this.trail.enter(from, text.length, stops);
        if (stops.length) this.showField();
        if (row.type === "entry") this.plugin.used?.(row.entry, this.owner?.path);
        return row;
      }
      cancelFields() {
        this.trail.clear();
        this.fieldTip?.remove();
        this.fieldTip = null;
        if (this.fieldFrame) this.win.cancelAnimationFrame(this.fieldFrame);
        this.fieldFrame = 0;
      }
      scheduleField() {
        if (!this.mobileFields || !this.trail.active || this.destroyed || this.fieldFrame || this.from !== null)
          return;
        this.fieldFrame = this.win.requestAnimationFrame(() => {
          this.fieldFrame = 0;
          this.showField();
        });
      }
      canStepField(back) {
        const { state, dom } = this.view;
        return this.mobileFields && !this.destroyed && dom.isConnected && this.from === null && !this.compositionActive && !require_keyboard().formFocused(this) && !editorComposing(this) && !state.readOnly && state.selection.ranges.length === 1 && state.selection.main.empty && this.trail.active && (!back || this.trail.i > 0);
      }
      stepField(back, touch = false) {
        if (touch && !this.canStepField(back)) return false;
        const anchor = this.trail.move(back, touch);
        if (anchor === null) {
          if (!this.trail.active) this.fieldTip?.remove();
          return false;
        }
        this.view.dispatch({ selection: { anchor }, scrollIntoView: true });
        if (touch && !this.focused) this.view.focus();
        this.showField();
        return true;
      }
      showField() {
        if (this.mobileFields) return showMobileFields(this);
        this.fieldTip?.remove();
        this.fieldTip = null;
        if (this.plugin.modal || this.plugin.settings.showHints === false || !this.trail.active || this.trail.positions.length < 2 || this.from !== null || !this.focused)
          return;
        const doc = this.view.dom.ownerDocument;
        const rect = this.view.coordsAtPos?.(this.head);
        if (!rect) return;
        const tip = doc.createElement("div");
        this.fieldTip = tip;
        tip.className = "ns-field-tip";
        tip.textContent = this.trail.i + 1 + " / " + this.trail.positions.length + "   Tab \u21B9";
        tip.style.left = Math.max(4, Math.min(rect.left, doc.defaultView.innerWidth - 110)) + "px";
        tip.style.top = (rect.top > 35 ? rect.top - 31 : rect.bottom + 4) + "px";
        doc.body.append(tip);
        this.win.setTimeout(() => {
          tip.remove();
          if (this.fieldTip === tip) this.fieldTip = null;
        }, 1050);
      }
      savedNotice() {
        new Notice2(t2("\u5DF2\u5B58\u5165\u7D20\u6750\u7B14\u8BB0", "Saved to default note"));
      }
      activate(key) {
        this.view.contentDOM.focus();
        if (this.from !== null && this.query() != null) {
          if (key === "nsLocation") return this.chooseSource();
          if (key === "nsVault") return this.allNotes();
          return this.switchProfile(key);
        }
        this.switchProfile(key, false);
      }
      activationBinding(event) {
        if (this.from === null && !this.canvasFrame && !this.view.dom.closest(".canvas-node") || !this.plugin.manifest || !this.view.state.selection.main.empty)
          return;
        const modifiers = Keymap.getModifiers(event);
        for (const [id, , , key] of this.plugin.bindings?.() || activationCommands2) {
          const command = this.plugin.manifest.id + ":" + id;
          const bindings = readBindings(this.plugin.app, command) ?? [];
          if (bindings.some(
            (binding) => Keymap.compileModifiers(binding.modifiers) === modifiers && (binding.code ? binding.code === event.code : binding.key?.toLowerCase() === event.key.toLowerCase())
          ))
            return key;
        }
      }
      enterActions(row) {
        const first = this.items.children[this.selected - this.firstRendered]?.querySelector("button[data-action]");
        if (first) this.selectAction(row, first);
        else if (row?.type === "heading") void this.accept();
      }
      actionKey(e) {
        const { row, action, button } = this.deleteAction;
        if (e.key === "Enter") {
          if (!e.repeat && !this.deleting) void this.runAction(row, action);
        } else if (e.key === "Escape" || e.key === " ") {
          if (!e.repeat) this.resetDelete();
        } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          if (e.repeat) return true;
          const back = e.key === "ArrowLeft";
          const next = back ? button.previousElementSibling : button.nextElementSibling;
          if (next) this.selectAction(row, next);
          else if (back) this.resetDelete();
        } else if (e.key === "Tab") {
          if (!e.repeat)
            this.selectAction(
              row,
              cycle(
                [...button.parentElement.querySelectorAll("[data-action]")],
                button,
                e.shiftKey
              )
            );
        } else if (e.key.length !== 1 && ![
          "ArrowUp",
          "ArrowDown",
          "PageUp",
          "PageDown",
          "Delete",
          "Backspace"
        ].includes(e.key))
          return false;
        return true;
      }
      onKey(e) {
        const v = this.view;
        if (e.defaultPrevented || !this.ownsKey(e) || v.state.readOnly || v.state.selection.ranges.length !== 1 || imeKey(e) || composing(this, e) || this.sourceInput)
          return;
        if (this.committed) this.afterTyping();
        if (["Control", "Meta", "Alt"].includes(e.key)) {
          this.releasePickFocus();
          return;
        }
        if (["Shift", "AltGraph"].includes(e.key)) return;
        const eat = () => {
          e.preventDefault();
          e.stopImmediatePropagation();
        };
        const modified = e.ctrlKey || e.altKey || e.metaKey;
        const layer = context(this);
        if (layer === "detail") {
          if (detailKey(this, e)) eat();
          return;
        }
        if (layer === "action") {
          if (!modified && this.actionKey(e)) eat();
          return;
        }
        if (this.from !== null && !e.shiftKey && !e.metaKey && !e.ctrlKey && e.altKey) {
          const k = e.key.toLowerCase();
          if (k === "arrowup" && this.hasParent) {
            eat();
            if (!e.repeat) this.goBack();
            return;
          }
        }
        if (this.locating && (e.ctrlKey || e.metaKey) && e.key === "Enter" && !e.altKey && !e.shiftKey && (this.pendingLocations.size || this.rows[this.selected]?.location)) {
          eat();
          if (!e.repeat)
            this.selectLocation(
              this.pendingLocations.size ? { location: [...this.pendingLocations][0] } : this.rows[this.selected]
            );
          return;
        }
        const activation = this.activationBinding(e);
        if (activation) {
          eat();
          if (!e.repeat && this.profile?.id !== this.profileFor(activation)?.id)
            this.activate(activation);
          return;
        }
        if (this.from !== null) {
          this.refresh();
          if (this.from !== null && !modified) {
            const row = this.rows[this.selected];
            const dir = this.pageDirection(e);
            if (dir) {
              eat();
              if (!e.repeat) this.flipPage(dir);
              return;
            }
            if (!e.shiftKey && !this.deleteAction && e.key === "ArrowLeft" && this.hasParent) {
              eat();
              if (!e.repeat) this.goBack();
              return;
            }
            if (!e.shiftKey && this.locating && ["Tab", "ArrowRight"].includes(e.key)) {
              eat();
              if (!e.repeat) this.enterFolder(row);
              return;
            }
            if (this.locating && e.key === "Enter") {
              eat();
              if (!e.repeat) {
                if (e.shiftKey) this.selectLocation(row, true);
                else this.enterFolder(row);
              }
              return;
            }
            if (e.key === "Backspace" && !this.deleteAction && this.hasParent && this.query() === (this.scope?.prefix ?? (this.locating ? this.prefix + this.folder : this.inputRoot))) {
              eat();
              if (!e.repeat) this.goBack();
              return;
            }
            if (this.locating && e.key === " ") {
              eat();
              this.replace(this.head, this.head, " ");
              this.refresh();
              return;
            }
            if (e.key !== " " && this.shortcut(e, row)) {
              eat();
              return;
            }
            if (e.key === "Enter" && (e.repeat || this.deleting)) {
              eat();
              return;
            }
            if (["ArrowRight", "ArrowLeft"].includes(e.key) && !e.shiftKey) {
              eat();
              if (e.key === "ArrowRight" && !e.repeat) this.enterActions(row);
              return;
            }
            if (!e.shiftKey && (e.key === "ArrowLeft" || e.key === "Delete")) {
              eat();
              return;
            }
            if (e.key === "Escape") {
              eat();
              if (e.repeat) return;
              const from = this.from;
              this.close();
              if (this.trail.active) this.replace(from, this.head, "");
              return;
            }
            if (e.key === "PageDown" || e.key === "PageUp") {
              eat();
              this.popup.scrollBy(
                0,
                (e.key === "PageDown" ? 1 : -1) * this.popup.clientHeight * 0.85
              );
              return;
            }
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              eat();
              this.select(this.selected + (e.key === "ArrowDown" ? 1 : -1));
              return;
            }
            const mode = this.plugin.settings.confirmKey;
            const confirm = e.key === "Enter" && (mode !== "space" || row?.type === "add" || row?.type === "alias") || e.key === " " && !e.shiftKey && mode !== "enter";
            if (confirm && this.rows.length) {
              eat();
              void this.accept(e.key);
              return;
            }
            if (e.key.length === 1) {
              eat();
              this.replace(this.head, this.head, e.key);
              this.refresh();
              return;
            }
            if (e.key === "Backspace" && this.head > this.from) {
              eat();
              this.replace(this.head - 1, this.head, "");
              this.refresh();
              return;
            }
          }
          if (!e.altKey && ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v" || e.shiftKey && e.key === "Insert"))
            return;
          if (!modified && e.key === "Tab" && this.trail.active) eat();
          this.close();
          return;
        }
        if (e.key === "Tab" && !modified && this.trail.active) {
          if (this.stepField(e.shiftKey)) {
            eat();
            return;
          }
        }
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape"].includes(
          e.key
        ))
          this.cancelFields();
        if (this.plugin.settings.characterTriggers === false) return;
        const s = v.state, triggers = this.triggers, head = this.head;
        const pending = this.first;
        this.first = null;
        if (modified || !s.selection.main.empty && !pending || e.key.length !== 1)
          return;
        if (fold(e.key, this.dual) === "/" && pending && pending.changes.length === pending.doc.length && pending.changes.newLength === s.doc.length) {
          eat();
          const undo = pending.changes.invert(pending.doc);
          v.dispatch({
            changes: undo.compose(pending.docChanges(e.key)),
            selection: { anchor: pending.at + 2 },
            userEvent: "input"
          });
          if (triggers.some((tr) => fold(tr, this.dual) === "//"))
            this.open(pending.at);
          return;
        }
        if (!s.selection.main.empty) return;
        for (const tr of triggers) {
          const start = head - tr.length + 1;
          if (start >= 0 && fold(e.key, this.dual) === fold(tr.at(-1), this.dual) && starts(s.sliceDoc(start, head) + e.key, tr, this.dual) && this.allowedAt(start)) {
            eat();
            this.replace(head, head, e.key);
            this.open(start);
            return;
          }
        }
        if (triggers.some((t3) => starts(t3, "//", this.dual)) && e.key === "/" && this.allowedAt(head)) {
          this.first = {
            at: head,
            doc: s.doc,
            changes: s.changes([]),
            docChanges: (second) => s.changes({ from: head, insert: "/" + second })
          };
        }
      }
      destroy() {
        this.destroyed = true;
        this.cancelFields();
        this.win.cancelAnimationFrame(this.frame);
        this.close(false);
        this.view.contentDOM.removeEventListener(
          "focus",
          this.bindInputWindow,
          true
        );
        this.listeners.abort();
        this.plugin.menus.delete(this);
      }
    };
    module2.exports = { SnippetMenu: SnippetMenu2, activationCommands: activationCommands2 };
  }
});

// src/resolve.js
var require_resolve = __commonJS({
  "src/resolve.js"(exports2, module2) {
    var { imeKey, trackIME } = require_keyboard();
    var { Modal, Notice: Notice2 } = require("obsidian");
    var { t: t2 } = require_language();
    var { triggerRows, triggerPairs } = require_conflicts();
    var { validTriggers } = require_config();
    var { fold } = require_triggers();
    function editConflict(tab, proposal, afterSave) {
      const plugin = tab.plugin, current = plugin.settings;
      const pairs = triggerPairs(proposal, plugin.otherSettings());
      if (!pairs.length) return false;
      const original = new Map(triggerRows(current).map((r) => [r.key, r.value]));
      const draft = {
        ...proposal,
        profiles: proposal.profiles.map((p) => ({ ...p }))
      };
      const snapshot = JSON.stringify(triggerRows(current));
      class Resolve extends Modal {
        onClose() {
          this.contentEl.empty();
        }
        onOpen() {
          this.setTitle(t2("\u89E3\u51B3\u6309\u952E\u51B2\u7A81", "Resolve conflicts"));
          const el = this.contentEl;
          el.addClass("ns-resolve");
          el.createEl("p", {
            text: t2(
              "\u76F4\u63A5\u4FEE\u6539\u4EFB\u4E00\u9879\uFF0C\u6216\u6E05\u7A7A\u4EE5\u505C\u7528\u8BE5\u5B57\u7B26\u3002\u4FDD\u5B58\u524D\u4E0D\u4F1A\u6539\u52A8\u914D\u7F6E\u3002",
              "Edit either field or clear a character to disable it. Changes apply only on save."
            )
          });
          const inputs = /* @__PURE__ */ new Map();
          const status = el.createDiv({
            cls: "ns-conflict-message",
            attr: { role: "status" }
          });
          const list = el.createDiv();
          const foot = el.createDiv({ cls: "ns-update-actions" });
          const button = (host, text, fn) => {
            const b = host.createEl("button", { text, attr: { type: "button" } });
            b.onclick = fn;
            return b;
          };
          button(foot, t2("\u53D6\u6D88", "Cancel"), () => this.close());
          const save = button(foot, t2("\u4FDD\u5B58\u4FEE\u6539", "Save changes"), async () => {
            if (!refresh()) return;
            if (plugin.settings !== current || snapshot !== JSON.stringify(triggerRows(current))) {
              new Notice2(
                t2(
                  "\u8BBE\u7F6E\u5DF2\u6539\u53D8\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u3002",
                  "Settings changed. Reopen the dialog."
                )
              );
              return;
            }
            save.disabled = true;
            try {
              const next = {
                ...current,
                dualTriggers: draft.dualTriggers,
                profiles: draft.profiles
              };
              for (const row of triggerRows(draft))
                if (!row.key.startsWith("profile:")) next[row.key] = row.value;
              await plugin.replaceConfig(next);
              this.close();
              afterSave?.();
              tab.display();
            } catch (e) {
              save.disabled = false;
              new Notice2(e.message);
            }
          });
          save.addClass("mod-cta");
          const show = (row) => {
            const id = (row.external ? "other:" : "") + row.key;
            if (inputs.has(id)) return;
            const holder = list.createDiv({ cls: "ns-conflict-field" });
            const name = (row.external ? t2("\u53E6\u4E00\u7248\u672C \xB7 ", "Other version \xB7 ") : "") + t2(...row.name);
            holder.createSpan({ text: name });
            const input = holder.createEl("input", {
              attr: { type: "text", "aria-label": name, spellcheck: "false" }
            });
            input.value = row.value;
            inputs.set(id, input);
            if (row.external) {
              input.readOnly = true;
              return;
            }
            const set = (value) => {
              if (row.key.startsWith("profile:"))
                draft.profiles.find((p) => "profile:" + p.id === row.key).trigger = value;
              else draft[row.key] = value;
              refresh();
            };
            input.oninput = () => set(input.value);
            const old = original.get(row.key) || "";
            if (old !== row.value)
              button(holder, t2("\u6062\u590D", "Undo"), () => {
                input.value = old;
                set(old);
              });
            if (row.key !== "aliasSeparator")
              button(holder, t2("\u6E05\u7A7A", "Clear"), () => {
                input.value = "";
                set("");
                input.focus();
              });
          };
          const refresh = () => {
            const conflicts = triggerPairs(draft, plugin.otherSettings());
            const ids = /* @__PURE__ */ new Set();
            for (const pair of conflicts)
              for (const row of pair) {
                show(row);
                ids.add((row.external ? "other:" : "") + row.key);
              }
            for (const [id, input] of inputs)
              input.setAttribute("aria-invalid", String(ids.has(id)));
            let msg = conflicts.map(
              (pair) => pair.map(
                (r) => (r.external ? t2("\u53E6\u4E00\u7248\u672C \xB7 ", "Other version \xB7 ") : "") + t2(...r.name) + "\u300C" + r.value + "\u300D"
              ).join(" \u2194 ")
            ).join("\n");
            try {
              validTriggers(draft, plugin.otherSettings());
              for (const k of ["pagePrev", "pageNext"]) {
                const x = draft[k];
                if (x && (!/^\S$/u.test(x) || ["/", draft.aliasSeparator].some(
                  (v) => fold(x, draft.dualTriggers) === fold(v, draft.dualTriggers)
                ))) {
                  show(triggerRows(draft).find((row) => row.key === k));
                  throw Error(
                    t2(
                      "\u7FFB\u9875\u952E\u987B\u4E3A\u5355\u4E2A\u5B57\u7B26\uFF0C\u4E0D\u80FD\u4F7F\u7528\u8DEF\u5F84\u6216\u522B\u540D\u5206\u9694\u7B26\u3002",
                      "Choose one page character other than a path or alias separator."
                    )
                  );
                }
              }
            } catch (e) {
              msg ||= e.message;
            }
            save.disabled = !!msg;
            status.setText(
              msg || t2("\u5DF2\u89E3\u51B3\uFF0C\u4FDD\u5B58\u540E\u751F\u6548\u3002", "Resolved. Save to apply.")
            );
            status.classList.toggle("is-ok", !msg);
            return !msg;
          };
          for (const row of triggerRows(draft))
            if (original.get(row.key) !== row.value) show(row);
          refresh();
          trackIME(el);
          el.onkeydown = (e) => {
            if (e.key === "Enter" && !e.defaultPrevented && !imeKey(e) && !e.repeat && e.target.tagName === "INPUT") {
              e.preventDefault();
              if (!save.disabled) save.click();
            }
          };
        }
      }
      new Resolve(plugin.app).open();
      return true;
    }
    module2.exports = { editConflict };
  }
});

// src/updates.js
var require_updates = __commonJS({
  "src/updates.js"(exports2, module2) {
    var { Modal, Notice: Notice2 } = require("obsidian");
    var { t: t2 } = require_language();
    var { enabled: enabled2 } = require_features();
    var changes = {
      "1.3.3": {
        date: "2027-01-02",
        summary: [
          "\u5148\u641C\u5206\u7EC4\uFF0C\u518D\u6279\u91CF\u9009\u62E9\u5305\u542B\u8FD9\u4E9B\u5206\u7EC4\u7684\u6765\u6E90\u7B14\u8BB0\u3002",
          "Find groups across notes, then select matching sources in bulk."
        ],
        rowHotkeys: true,
        items: [
          [
            "\u7B5B\u9009\u5E76\u591A\u9009",
            "Filter and select",
            "\u5728\u81EA\u5B9A\u4E49\u641C\u7D22\u4E2D\u9009\u62E9\u300C\u6307\u5B9A\u5206\u7EC4\u300D\uFF0C\u8F93\u5165\u5206\u7EC4\u540D\u6216\u522B\u540D\uFF0C\u518D\u6309\u7B14\u8BB0\u540D\u6216\u8DEF\u5F84\u7B5B\u9009\u3002\u5168\u9009\u53EA\u52FE\u9009\u7B5B\u9009\u7ED3\u679C\uFF0C\u5207\u6362\u641C\u7D22\u8BCD\u4F1A\u4FDD\u7559\u5DF2\u9009\u9879\u3002",
            "Choose Selected groups in Custom search. Search by group or alias, then filter by note or path. Select all affects only matches. Selections persist across filters."
          ],
          [
            "\u9884\u89C8\u4E0E\u8DEF\u5F84",
            "Preview and paths",
            "\u5728\u300C\u6309\u952E\u4E0E\u7F16\u8F91 \u2192 \u5019\u9009\u4E0E\u9884\u89C8\u300D\u6253\u5F00\u5C55\u5F00\uFF0C\u6309\u9700\u5F00\u542F\u624B\u52A8\u7F29\u653E\u3002\u53EF\u7F16\u8F91\u7D20\u6750\u6309\u7F16\u8F91\u3001\u5C55\u5F00\u3001\u5220\u9664\u6392\u5217\u3002\u8DEF\u5F84\u4E2D\u56DE\u8F66\u6216 \u2192 \u8FDB\u5165\uFF0CShift+\u56DE\u8F66\u591A\u9009\u3002",
            "Enable Preview under Controls \u2192 Results and preview, then optionally enable zoom. Editable snippets show Edit, Expand, Delete. Enter or Right opens a location. Shift+Enter marks several."
          ],
          [
            "\u6279\u91CF\u6807\u7B7E",
            "Bulk tagging",
            "\u672A\u7D22\u5F15\u65F6\u77ED\u6682\u7B49\u5F85\u518D\u68C0\u67E5\u3002\u8DF3\u8FC7\u7684\u7B14\u8BB0\u6309\u539F\u56E0\u5217\u51FA\uFF0C\u4E0D\u8986\u76D6\u5F02\u5E38\u5C5E\u6027\u6216\u6B63\u6587\u3002",
            "Retry pending metadata and see skipped notes by reason. Malformed properties and inline tags are left untouched."
          ],
          [
            "\u4ECE 1.3.2 \u5347\u7EA7",
            "Upgrading from 1.3.2",
            "Ctrl/\u2318+Shift+E\u3001B \u6539\u4E3A\u81EA\u9009\uFF0C\u5DF2\u6709\u5206\u914D\u4FDD\u7559\u3002\u4E0B\u65B9\u6309\u94AE\u53EF\u67E5\u770B\u51B2\u7A81\u5E76\u8BBE\u7F6E\u3002\u5F00\u542F\u5220\u9664\u786E\u8BA4\u540E\u9700\u5206\u4E24\u6B21\u6309 Enter\u3002",
            "Ctrl/Cmd+Shift+E and B are opt-in. Existing bindings stay intact. Check conflicts and assign below. With deletion confirmation on, press Enter twice separately."
          ]
        ]
      },
      "1.3.3-rc.2": {
        summary: [
          "\u81EA\u5B9A\u4E49\u641C\u7D22\u53EF\u9009\u591A\u7BC7\u7B14\u8BB0\u3001\u591A\u4E2A\u5206\u7EC4\u3002\u5C55\u5F00\u9884\u89C8\u5DF2\u79FB\u5230\u300C\u5019\u9009\u4E0E\u9884\u89C8\u300D\u3002",
          "Search selected notes or groups together. Preview now lives under Results and preview."
        ],
        rowHotkeys: true,
        items: [
          [
            "\u7EC4\u5408\u641C\u7D22\u8303\u56F4",
            "Combine search scopes",
            "\u5728\u81EA\u5B9A\u4E49\u65B9\u6848\u4E2D\u9009\u62E9\u300C\u6307\u5B9A\u6765\u6E90\u7B14\u8BB0\u300D\u6216\u300C\u6307\u5B9A\u5206\u7EC4\u300D\uFF0C\u53EF\u7EE7\u7EED\u6DFB\u52A0\u5DF2\u542F\u7528\u7684\u7B14\u8BB0\uFF0C\u6216\u8DE8\u7B14\u8BB0\u6DFB\u52A0\u5206\u7EC4\u3002\u5B50\u5206\u7EC4\u81EA\u52A8\u5305\u542B\u3002\u591A\u7BC7\u7ED3\u679C\u7684\u6807\u9898\u4E5F\u6807\u660E\u51FA\u5904\u3002",
            "Add enabled notes or groups across notes to a custom profile. Groups include their children. Headings now show the source in multi-note results."
          ],
          [
            "\u9884\u89C8\u4E0E\u8DEF\u5F84",
            "Preview and paths",
            "\u5728\u300C\u6309\u952E\u4E0E\u7F16\u8F91 \u2192 \u5019\u9009\u4E0E\u9884\u89C8\u300D\u6253\u5F00\u5C55\u5F00\uFF0C\u6309\u9700\u5F00\u542F\u624B\u52A8\u7F29\u653E\u3002\u53EF\u7F16\u8F91\u7D20\u6750\u6309\u7F16\u8F91\u3001\u5C55\u5F00\u3001\u5220\u9664\u6392\u5217\u3002\u8DEF\u5F84\u4E2D\u56DE\u8F66\u6216 \u2192 \u8FDB\u5165\uFF0CShift+\u56DE\u8F66\u591A\u9009\u3002",
            "Enable Preview under Controls \u2192 Results and preview, then optionally enable zoom. Editable snippets show Edit, Expand, Delete. Enter or Right opens a location. Shift+Enter marks several."
          ],
          [
            "\u6279\u91CF\u6807\u7B7E",
            "Bulk tagging",
            "\u672A\u7D22\u5F15\u65F6\u77ED\u6682\u7B49\u5F85\u518D\u68C0\u67E5\u3002\u8DF3\u8FC7\u7684\u7B14\u8BB0\u6309\u539F\u56E0\u5217\u51FA\uFF0C\u4E0D\u8986\u76D6\u5F02\u5E38\u5C5E\u6027\u6216\u6B63\u6587\u3002",
            "Retry pending metadata and see skipped notes by reason. Malformed properties and inline tags are left untouched."
          ],
          [
            "\u4ECE 1.3.2 \u5347\u7EA7",
            "Upgrading from 1.3.2",
            "Ctrl/\u2318+Shift+E\u3001B \u6539\u4E3A\u81EA\u9009\uFF0C\u5DF2\u6709\u5206\u914D\u4FDD\u7559\u3002\u4E0B\u65B9\u6309\u94AE\u53EF\u67E5\u770B\u51B2\u7A81\u5E76\u8BBE\u7F6E\u3002\u5F00\u542F\u5220\u9664\u786E\u8BA4\u540E\u9700\u5206\u4E24\u6B21\u6309 Enter\u3002",
            "Ctrl/Cmd+Shift+E and B are opt-in. Existing bindings stay intact. Check conflicts and assign below. With deletion confirmation on, press Enter twice separately."
          ]
        ]
      },
      "1.3.3-rc.1": {
        summary: [
          "\u641C\u7D22\u548C Tab \u586B\u5199\u7167\u65E7\u3002\u65E7\u7F16\u8F91\u3001\u7ED1\u952E\u5FEB\u6377\u952E\u5DF2\u6539\u4E3A\u81EA\u9009\u3002",
          "Search and Tab filling are unchanged. Edit and Bind shortcuts are now opt-in."
        ],
        rowHotkeys: true,
        items: [
          [
            "\u627E\u56DE\u539F\u6765\u7684\u5FEB\u6377\u952E",
            "Restore your shortcuts",
            "\u7F16\u8F91\u548C\u7ED1\u952E\u4E0D\u518D\u56FA\u5B9A\u5360\u7528 Ctrl/\u2318+Shift+E \u6216 B\u3002\u5DF2\u6709\u5206\u914D\u4FDD\u7559\u3002\u70B9\u4E0B\u65B9\u6309\u94AE\u68C0\u67E5\u51B2\u7A81\uFF0C\u518D\u6309\u9700\u5206\u914D\u3002\u7ED1\u952E\u9700\u5148\u5F00\u542F\u5BF9\u5E94\u529F\u80FD\u3002",
            "Ctrl/Cmd+Shift+E and Ctrl/Cmd+Shift+B are no longer reserved. Existing assignments stay in place. Check for conflicts below before assigning keys. Enable binding to use Bind."
          ],
          [
            "\u64CD\u4F5C\u4E0E\u5220\u9664",
            "Actions and deletion",
            "\u6309 \u2192 \u8FDB\u5165\u64CD\u4F5C\uFF0C\u2190 \u2192 \u9009\u62E9\uFF0CEsc \u8FD4\u56DE\u3002\u5F00\u542F\u5220\u9664\u786E\u8BA4\u65F6\uFF0C\u9009\u4E2D\u5220\u9664\u540E\u5206\u4E24\u6B21\u6309 Enter\u3002\u5207\u6362\u64CD\u4F5C\u4F1A\u53D6\u6D88\u5F85\u786E\u8BA4\u3002\u5173\u95ED\u786E\u8BA4\u65F6\u4ECD\u53EA\u9700\u4E00\u6B21\u3002",
            "Press \u2192 to open actions, \u2190 or \u2192 to choose, and Esc to return. With confirmation on, press Enter twice separately to delete. Changing actions cancels confirmation. With it off, one press still deletes."
          ],
          [
            "\u9884\u89C8\u548C\u516C\u5F0F",
            "Preview and formulas",
            "\u5C55\u5F00\u4E0E\u624B\u52A8\u7F29\u653E\u9ED8\u8BA4\u5173\u95ED\uFF0C\u53EF\u5728\u9AD8\u7EA7\u529F\u80FD\u5F00\u542F\u3002\u5C55\u5F00\u540E Tab \u5207\u6362\u6E32\u67D3\u3001\u6E90\u7801\u548C\u516C\u5F0F\u9002\u5BBD\uFF0CEnter \u63D2\u5165\u539F\u6587\u3002\u79FB\u52A8\u7AEF\u53EF\u628A\u4E0A\u4E00\u5904\u3001\u4E0B\u4E00\u5904\u547D\u4EE4\u6DFB\u52A0\u5230\u7F16\u8F91\u5DE5\u5177\u680F\u3002",
            "Preview and manual zoom start off in Advanced. In preview, Tab switches between rendered, source and fit for formulas. Enter inserts the original. On mobile, add the previous and next field commands to your toolbar."
          ],
          [
            "\u8303\u56F4\u4E0E\u51FA\u5904",
            "Scope and originals",
            "\u9ED8\u8BA4 // \u641C\u5185\u5BB9\uFF0C//@ \u627E\u7B14\u8BB0\u6216\u6587\u4EF6\u5939\uFF0C\u9009\u5B9A\u7B14\u8BB0\u540E\u6309 Enter \u641C\u5185\u5BB9\u3002\u4FEE\u6539\u591A\u7BC7\u7B14\u8BB0\u4E2D\u7684\u76F8\u540C\u7D20\u6750\u65F6\uFF0C\u5148\u9009\u5177\u4F53\u51FA\u5904\uFF0C\u4E0D\u6539\u53D8\u641C\u7D22\u8303\u56F4\u3002",
            "By default, // searches content and //@ finds notes or folders. Press Enter on a note to search within it. To change a duplicate, choose its original without changing the search scope."
          ]
        ]
      },
      "1.3.3-beta.10": {
        summary: [
          "\u5019\u9009\u64CD\u4F5C\u6539\u7528 \u2190 \u2192 \u5207\u6362\uFF0C\u9884\u89C8\u4ECD\u7528 Tab \u5207\u6362\u89C6\u56FE\u3002",
          "Move between actions with \u2190 \u2192. Tab still switches preview views."
        ],
        items: [
          [
            "\u5019\u9009\u64CD\u4F5C",
            "Row actions",
            "\u6309 \u2192 \u9009\u4E2D\u9996\u9879\uFF0C\u672B\u9879\u6309 \u2192 \u505C\u7559\u3002\u9996\u9879\u6309 \u2190 \u6216\u968F\u65F6\u6309 Esc \u8FD4\u56DE\u5019\u9009\u3002\u4ECD\u53EF\u7528 Tab \u548C Shift+Tab \u5FAA\u73AF\u3002",
            "Right selects the first action and stops at the last. Left at the first action or Esc returns to results. Tab and Shift+Tab still cycle."
          ]
        ]
      },
      "1.3.3-beta.9": {
        summary: [
          "\u7528 \u2192 \u6253\u5F00\u64CD\u4F5C\uFF0CTab \u5207\u6362\uFF0CEnter \u786E\u8BA4\u3002",
          "Open actions with \u2192, cycle with Tab and confirm with Enter."
        ],
        items: [
          [
            "\u5019\u9009\u64CD\u4F5C",
            "Row actions",
            "\u2190 \u6216 Esc \u9010\u5C42\u8FD4\u56DE\u3002\u53EF\u7F16\u8F91\u6807\u9898\u6309 Enter \u8FDB\u5165\uFF0C\u6309 \u2192 \u7BA1\u7406\u3002",
            "\u2190 or Esc goes back one level. Enter opens a group and \u2192 manages it."
          ],
          [
            "\u6309\u9700\u5C55\u5F00",
            "Optional preview",
            "\u5728\u9AD8\u7EA7\u529F\u80FD \u2192 \u5C55\u5F00\u9884\u89C8\u4E2D\u542F\u7528\u3002Tab \u5207\u6362\u6E32\u67D3\u3001\u6E90\u7801\u548C\u9002\u5BBD\u3002\u624B\u52A8\u7F29\u653E\u72EC\u7ACB\u5F00\u542F\uFF0C\u539F\u6709\u5FEB\u6377\u952E\u4FDD\u7559\u3002",
            "Enable Preview in Advanced. Tab switches between rendered, source and fit. Manual zoom is optional. Assigned hotkeys are retained."
          ]
        ]
      },
      "1.3.3-beta.8": {
        summary: [
          "\u952E\u76D8\u64CD\u4F5C\u53EA\u4F5C\u7528\u4E8E\u5F53\u524D\u5C42\uFF0C\u7F16\u8F91\u548C\u7ED1\u952E\u5FEB\u6377\u952E\u6539\u7531 Obsidian \u7BA1\u7406\u3002",
          "Keys act on the current layer. Obsidian manages Edit and Bind hotkeys."
        ],
        items: [
          [
            "\u5019\u9009\u64CD\u4F5C",
            "Result actions",
            "\u7F16\u8F91\u548C\u7ED1\u952E\u9ED8\u8BA4\u672A\u5206\u914D\uFF0C\u5728\u300C\u6309\u952E\u4E0E\u7F16\u8F91\u300D\u6309\u9700\u8BBE\u7F6E\u3002\u539F\u6709\u89E6\u53D1\u7B26\u548C\u81EA\u5B9A\u4E49\u7ED1\u5B9A\u4FDD\u7559\u3002",
            "Edit and Bind start unassigned. Set them in Hotkeys. Existing triggers and custom bindings are retained."
          ],
          [
            "\u8F93\u5165\u4E0E\u9884\u89C8",
            "Typing and preview",
            "\u7EC4\u5B57\u65F6\u6309\u952E\u4EA4\u7ED9\u8F93\u5165\u6CD5\u3002\u9884\u89C8\u4E2D\u76F4\u9009\u6682\u505C\uFF0C\u6309 Esc \u8FD4\u56DE\u539F\u5019\u9009\u3002",
            "The IME owns composition. Preview pauses direct selection until you return with Esc."
          ]
        ]
      },
      "1.3.3-beta.7": {
        summary: [
          "\u9884\u89C8\u6309\u952E\u6539\u7531 Obsidian \u7BA1\u7406\u3002\u9996\u6B21\u5F00\u542F\u9AD8\u7EA7\u529F\u80FD\u65F6\uFF0C\u53EF\u7528\u793A\u4F8B\u7EC3\u4E60\u3002",
          "Assign preview hotkeys in Obsidian. Try a sample when enabling advanced tools."
        ],
        items: [
          [
            "\u9996\u6B21\u542F\u7528\u6F14\u793A",
            "First-use practice",
            "\u5F00\u542F\u81EA\u5B9A\u4E49\u641C\u7D22\u3001\u4E34\u65F6\u7D20\u6750\u3001\u591A\u7B14\u8BB0\u641C\u7D22\u6216\u5019\u9009\u7ED1\u952E\u65F6\uFF0C\u9996\u6B21\u663E\u793A\u5BF9\u5E94\u7EC3\u4E60\u3002\u8DF3\u8FC7\u540E\u53EF\u4ECE\u9AD8\u7EA7\u7EC3\u4E60\u91CD\u770B\u3002",
            "Try a sample when you enable custom search, local snippets, multiple notes or key binding. Skip now and replay from advanced practice."
          ],
          [
            "\u624B\u673A\u8FDE\u7EED\u586B\u5199",
            "Fill fields on mobile",
            "\u5728\u8BBE\u7F6E \u2192 \u754C\u9762 \u2192 \u7F16\u8F91\u5668\u5DE5\u5177\u680F\u624B\u52A8\u6DFB\u52A0\u300C\u4E0B\u4E00\u5904\u5360\u4F4D\u7B26\u6216\u5B8C\u6210\u300D\u548C\u300C\u4E0A\u4E00\u5904\u5360\u4F4D\u7B26\u300D\u3002\u586B\u5B8C\u5185\u5C42\u5206\u6BCD\u518D\u70B9\u4E0B\u4E00\u5904\uFF0C\u56DE\u5230\u79EF\u5206\u53D8\u91CF\u3002\u6700\u540E\u4E00\u5904\u518D\u70B9\u4E00\u6B21\u5B8C\u6210\u3002\u975E\u539F\u751F\u754C\u9762\u4E5F\u53EF\u70B9\u5149\u6807\u65C1\u7684\u6309\u94AE\u3002",
            "In Settings \u2192 Interface \u2192 Editor toolbar, add Next placeholder or finish and Previous placeholder. Advance from a nested denominator to the outer variable. Tap Next on the last field to finish. With native interface off, you can also use the buttons by the caret."
          ],
          [
            "\u4FDD\u7559\u81EA\u5B9A\u4E49\u8BBE\u7F6E",
            "Keep custom settings",
            "\u4FEE\u590D\u624B\u52A8\u8BBE\u7F6E\u7684\u65E7\u7248\u5168\u5E93\u89E6\u53D1\u7B26\u5728\u66F4\u65B0\u540E\u88AB\u6E05\u7A7A\u7684\u95EE\u9898\u3002\u72EC\u7ACB\u8BBE\u7F6E\u7A97\u53E3\u4F1A\u5728\u672C\u7A97\u53E3\u521B\u5EFA\u5BFC\u51FA\u6587\u4EF6\u3002",
            "Manual all-source triggers now survive upgrades. Exports use the window that contains the settings page."
          ],
          [
            "\u7EE7\u7EED\u641C\u7D22",
            "Keep your place",
            "\u5207\u6362\u5185\u5BB9\u641C\u7D22\u65B9\u6848\u6216\u6765\u6E90\u65F6\uFF0C\u539F\u7D20\u6750\u4ECD\u5728\u7ED3\u679C\u4E2D\u5C31\u7EE7\u7EED\u9009\u4E2D\u5B83\u3002\u8DEF\u5F84\u548C\u6587\u4EF6\u5939\u540D\u4E0D\u4F1A\u5F53\u4F5C\u6B63\u6587\u641C\u7D22\u8BCD\u30021.16 \u8D77\u8FD8\u53EF\u5728\u547D\u4EE4\u9762\u677F\u641C\u300C\u516C\u5F0F\u300D\u300C\u6807\u9898\u300D\u6216\u300C\u767D\u677F\u300D\u3002",
            "Switch content profiles or sources without losing a matching snippet. Folder names stay out of content queries. In 1.16 or later, try formula, groups or canvas in the command palette."
          ],
          [
            "\u9884\u89C8\u5FEB\u6377\u952E",
            "Preview hotkeys",
            "\u539F\u6709 Alt \u7EC4\u5408\u4E0D\u518D\u9ED8\u8BA4\u751F\u6548\u3002\u524D\u5F80\u300C\u6309\u952E\u4E0E\u7F16\u8F91 \u2192 \u9884\u89C8\u5FEB\u6377\u952E\u300D\u5206\u914D\u5C55\u5F00\u3001\u9002\u5BBD\u3001\u7F29\u653E\u3001\u6E90\u7801\u548C\u8FD4\u56DE\u64CD\u4F5C\u3002Esc \u4ECD\u53EF\u8FD4\u56DE\u3002",
            "Previous Alt combinations are now opt-in. Assign expand, fit, zoom, source and back under Controls \u2192 Preview hotkeys. Esc still goes back."
          ],
          [
            "\u5B9A\u4F4D\u51B2\u7A81",
            "Find conflicts",
            "\u91CD\u590D\u89E6\u53D1\u7B26\u53EF\u5728\u540C\u4E00\u7A97\u53E3\u8C03\u6574\u3002\u9009\u62E9\u6309\u952E\u91CD\u590D\u65F6\uFF0C\u70B9\u64CD\u4F5C\u540D\u79F0\u8DF3\u5230\u5BF9\u5E94\u8F93\u5165\u6846\u3002\u7CFB\u7EDF\u5FEB\u6377\u952E\u51B2\u7A81\u5217\u5728\u300C\u6309\u952E\u4E0E\u7F16\u8F91\u300D\u4E0B\u3002",
            "Resolve duplicate triggers together. Click a conflicting selection action to edit its key. Find Obsidian hotkey conflicts in Controls."
          ],
          [
            "\u6309\u952E\u51B2\u7A81\u65F6\u770B\u9875\u811A",
            "Check the page footer",
            "\u4F8B\u5982\u628A 1 \u8BBE\u4E3A\u4E0B\u4E00\u9875\u65F6\uFF0C\u641C\u7D22\u6A21\u5F0F\u6309 1 \u7FFB\u9875\u3002\u8FDB\u5165\u9009\u62E9\u6A21\u5F0F\u540E\uFF0C\u5982\u679C 1 \u5DF2\u7528\u4E8E\u76F4\u9009\uFF0C\u5C31\u4F1A\u63D2\u5165\u5BF9\u5E94\u7D20\u6750\u3002\u7528 PgUp \u6216 PgDn \u4ECD\u53EF\u7FFB\u9875\u3002",
            "If 1 is your next-page key, it turns pages in search mode. In selection mode, a direct binding to 1 wins. PgUp and PgDn still work."
          ],
          [
            "\u89E6\u53D1\u7B26\u53EF\u4EE5\u63A5\u7740\u8F93\u5165",
            "Keep typing a longer trigger",
            "\u7FFB\u9875\u5B57\u7B26\u4E0E\u66F4\u957F\u7684\u89E6\u53D1\u7B26\u3001\u8DEF\u5F84\u6216\u522B\u540D\u5206\u9694\u7B26\u91CD\u5408\u65F6\uFF0C\u4F18\u5148\u4FDD\u7559\u8F93\u5165\u3002",
            "Longer triggers, path separators and alias separators take priority over custom page shortcuts."
          ],
          [
            "\u968F\u65F6\u56DE\u770B",
            "Revisit these notes",
            "\u4ECE\u8BBE\u7F6E\u9875\u9876\u90E8\u6253\u5F00\u300C\u66F4\u65B0\u9884\u89C8\u300D\u3002\u5347\u7EA7\u63D0\u793A\u53EA\u51FA\u73B0\u4E00\u6B21\uFF0C\u4E0D\u4F1A\u6253\u65AD\u8F93\u5165\u3002",
            "Open What\u2019s new at the top of settings. Each upgrade shows a single notification without taking focus."
          ]
        ]
      },
      "1.3.2": {
        date: "2026-12-28",
        summary: [
          "\u767D\u677F\u5FEB\u6377\u952E\u4FEE\u590D\uFF0C\u5019\u9009\u652F\u6301\u5206\u9875\u3002",
          "Canvas shortcut fixes and optional pagination."
        ],
        items: [
          [
            "\u5019\u9009\u7A97\u53E3",
            "Suggestions",
            "\u9ED8\u8BA4\u8FDE\u7EED\u6EDA\u52A8\uFF0C\u663E\u793A 6 \u884C\u3002\u53EF\u5728\u300C\u6309\u952E\u4E0E\u7F16\u8F91\u300D\u8C03\u6574\u884C\u6570\u3001\u542F\u7528\u5206\u9875\u5E76\u6307\u5B9A\u7FFB\u9875\u5B57\u7B26\u3002",
            "Scroll through six rows by default. In Controls, choose a row count, enable pages and set page shortcuts."
          ],
          [
            "\u66F4\u591A\u64CD\u4F5C",
            "More actions",
            "\u6309 \u2192 \u6216\u70B9 \u22EF \u5C55\u5F00\u64CD\u4F5C\uFF0C\u6309 \u2190 \u8FD4\u56DE\uFF0CEsc \u6536\u8D77\u3002",
            "Press \u2192 or click \u22EF for actions. Step back with \u2190 or close with Esc."
          ],
          [
            "\u767D\u677F",
            "Canvas",
            "\u6587\u672C\u5361\u7247\u548C\u7B14\u8BB0\u5361\u7247\u90FD\u53EF\u4EE5\u4ECE\u547D\u4EE4\u9762\u677F\u6216\u5FEB\u6377\u952E\u6253\u5F00\u641C\u7D22\u3002",
            "Open search from the command palette or a hotkey in text and note cards."
          ]
        ]
      },
      "1.3.1": {
        date: "2026-12-16",
        summary: ["\u547D\u4EE4\u9762\u677F\u4E0E\u767D\u677F\u7126\u70B9\u4FEE\u590D", "Command palette and Canvas focus"],
        items: [
          [
            "\u547D\u4EE4\u9762\u677F",
            "Command palette",
            "\u5DF2\u542F\u7528\u7684\u641C\u7D22\u547D\u4EE4\u4FDD\u6301\u53EF\u89C1\u3002\u65B0\u589E\u300C\u6253\u5F00\u7D20\u6750\u7BA1\u7406\u5668\u300D\uFF0C\u4E5F\u80FD\u5728\u6CA1\u6709\u7F16\u8F91\u7B14\u8BB0\u65F6\u4F7F\u7528\u3002",
            "Enabled searches stay visible. Open the snippet manager even when no note is being edited."
          ],
          [
            "\u767D\u677F\u4E0E\u5FEB\u6377\u952E",
            "Canvas and hotkeys",
            "\u5207\u6362\u7126\u70B9\u540E\uFF0C\u641C\u7D22\u53EF\u4EE5\u56DE\u5230\u552F\u4E00\u9009\u4E2D\u7684\u53EF\u7F16\u8F91\u5361\u7247\u3002\u547D\u4EE4\u540D\u79F0\u66F4\u7B80\u77ED\uFF0C\u4FDD\u7559\u539F\u5FEB\u6377\u952E\u3002",
            "Search can resume in a single selected editable card after focus changes. Shorter command names keep existing hotkeys."
          ]
        ]
      },
      "1.3.0": {
        date: "2026-12-15",
        summary: [
          "\u591A\u7B14\u8BB0\u641C\u7D22\u3001\u4E34\u65F6\u7D20\u6750\u4E0E\u667A\u80FD\u6392\u5E8F",
          "Multiple sources, local snippets and smart ranking"
        ],
        items: [
          [
            "\u6309\u8DEF\u5F84\u67E5\u627E",
            "Find by path",
            "\u9ED8\u8BA4\u8F93\u5165 //@ \u6309\u8DEF\u5F84\u3001\u7B14\u8BB0\u540D\u6216\u522B\u540D\u67E5\u627E\u3002\u56DE\u8F66\u8FDB\u5165\u6587\u4EF6\u5939\u6216\u641C\u7D22\u9009\u4E2D\u7B14\u8BB0\uFF0C\u2190 \u8FD4\u56DE\uFF0CCtrl/\u2318 + \u56DE\u8F66\u641C\u7D22\u6574\u4E2A\u76EE\u5F55\u3002",
            "Use //@ to find paths, note names or aliases. Enter opens a folder or searches a note. Go back with \u2190 or search a folder with Ctrl/Cmd + Enter."
          ],
          [
            "\u4E34\u65F6\u7D20\u6750",
            "Local snippets",
            "\u53EF\u4EE5\u53EA\u5728\u5F53\u524D\u7B14\u8BB0\u5185\u590D\u7528\u7D20\u6750\uFF0C\u540C\u4E00\u767D\u677F\u5185\u7684\u5361\u7247\u4E5F\u80FD\u5171\u4EAB\u4E00\u4EFD\u4E34\u65F6\u7D20\u6750\u3002",
            "Keep snippets in one note or share them across cards on the same Canvas."
          ],
          [
            "\u9AD8\u7EA7\u529F\u80FD",
            "Advanced features",
            "\u52A0\u5165\u667A\u80FD\u6392\u5E8F\u3001\u6309\u952E\u9009\u62E9\u3001\u5D4C\u5957\u5360\u4F4D\u7B26\u548C\u5206\u6B65\u7EC3\u4E60\u3002\u5347\u7EA7\u524D\u81EA\u52A8\u5907\u4EFD\u8BBE\u7F6E\uFF0C\u4FDD\u7559\u65E2\u6709\u6765\u6E90\u548C\u89E6\u53D1\u7B26\u3002",
            "Added smart ranking, keyboard selection, nested fields and guided practice. Upgrades back up settings and preserve sources and triggers."
          ]
        ]
      },
      "1.2.7": {
        date: "2026-12-11",
        summary: [
          "\u53F3\u952E\u6536\u5F55\u3001\u5408\u5E76\u7F16\u8F91\u4E0E\u591A\u5217\u522B\u79F0\u8868",
          "Selection capture, editing and multi-column tables"
        ],
        items: [
          [
            "\u6536\u5F55\u4E0E\u7F16\u8F91",
            "Capture and edit",
            "\u9009\u4E2D\u6587\u5B57\u540E\u53F3\u952E\u6536\u5F55\uFF0C\u56DE\u8F66\u4FDD\u5B58\u3002\u7F16\u8F91\u65F6\u53EF\u4E00\u8D77\u4FEE\u6539\u539F\u6587\u3001\u522B\u540D\u548C\u5206\u7EC4\uFF0C\u53E6\u6709\u7CBE\u7B80\u8F93\u5165\u6846\u3002",
            "Save a selection from its context menu. Edit text, aliases and groups together or use a compact field."
          ],
          [
            "\u8868\u683C\u4E0E\u5206\u7EC4",
            "Tables and groups",
            "\u522B\u79F0\u8868\u53EF\u5E76\u6392\u653E\u7F6E\u591A\u7EC4\u5185\u5BB9\u5E76\u5206\u522B\u8BBE\u7F6E\u516C\u5F0F\u9884\u89C8\u3002\u6807\u9898\u53EF\u6539\u540D\u3001\u79FB\u52A8\u6216\u9884\u89C8\u540E\u5220\u9664\uFF0C\u9ED8\u8BA4\u4FDD\u7559\u7D20\u6750\u5E76\u63D0\u5347\u5B50\u6807\u9898\u3002",
            "Place several alias and content pairs side by side with independent math previews. Rename or move groups and preview deletions. By default, snippets are retained and child headings promoted."
          ]
        ]
      },
      "1.2.3": {
        date: "2026-12-10",
        summary: [
          "\u652F\u6301\u767D\u677F\u5361\u7247\u4E0E\u5019\u9009\u5220\u9664",
          "Canvas cards and deletion from search"
        ],
        items: [
          [
            "\u767D\u677F\u8F93\u5165",
            "Canvas editing",
            "\u767D\u677F\u6587\u672C\u5361\u7247\u4E0E\u7B14\u8BB0\u5361\u7247\u652F\u6301\u5B57\u7B26\u89E6\u53D1\u3001\u641C\u7D22\u548C\u5206\u7EC4\u6D4F\u89C8\u3002\u4F7F\u7528\u4E0A\u4E0B\u952E\u9009\u62E9\u65F6\u5149\u6807\u7559\u5728\u539F\u5904\u3002",
            "Text and note cards gained triggers, search and group browsing. Arrow navigation keeps the caret in place."
          ],
          [
            "\u5220\u9664\u8303\u56F4",
            "Deletion scope",
            "\u53EF\u4ECE\u641C\u7D22\u7ED3\u679C\u5220\u9664\u7D20\u6750\u3002\u9ED8\u8BA4\u53EA\u5141\u8BB8\u5220\u9664\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0\u4E2D\u7684\u5185\u5BB9\uFF0C\u53EF\u81EA\u884C\u6269\u5C55\u5230\u6807\u7B7E\u6765\u6E90\u3002",
            "Delete directly from results. Deletion was limited to the default note unless tagged sources were explicitly enabled."
          ]
        ]
      },
      "1.2.0": {
        date: "2026-12-09",
        summary: [
          "\u9996\u4E2A\u6B63\u5F0F\u7248\u4E0E\u53CC\u8BED\u5165\u95E8\u7EC3\u4E60",
          "First release and bilingual practice"
        ],
        items: [
          [
            "\u641C\u7D22\u4E0E\u63D2\u5165",
            "Search and insert",
            "\u4ECE\u81EA\u5DF1\u7684\u7B14\u8BB0\u4E2D\u67E5\u627E\u5E76\u63D2\u5165 LaTeX\u3001\u63D0\u793A\u6846\u548C\u5B8C\u6574\u7684 Markdown \u8868\u683C\u3002\u63D0\u4F9B\u4E2D\u82F1\u6587\u4E94\u6B65\u5165\u95E8\u7EC3\u4E60\u3002",
            "Find and insert LaTeX, callouts and whole Markdown tables from your notes. Learn the basics in five guided steps in Chinese or English."
          ]
        ]
      }
    };
    function versionParts(v) {
      const m = typeof v === "string" && /^(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta|rc)\.(\d+))?$/.exec(v);
      return m ? [
        +m[1],
        +m[2],
        +m[3],
        ["alpha", "beta", "rc", void 0].indexOf(m[4]),
        Number(m[5] || 0)
      ] : null;
    }
    function newer(current, previous) {
      const a = versionParts(current), b = versionParts(previous);
      if (!a || !b) return false;
      const i = a.findIndex((x, i2) => x !== b[i2]);
      return i >= 0 && a[i] > b[i];
    }
    var UpdatePreview = class extends Modal {
      constructor(p) {
        super(p.app);
        this.plugin = p;
      }
      onOpen() {
        const p = this.plugin, v = p.manifest.version, el = this.contentEl;
        this.setTitle(t2("\u66F4\u65B0\u9884\u89C8", "What\u2019s new") + " \xB7 " + v);
        el.addClass("ns-updates");
        const history = Object.keys(changes).filter((id) => /^\d+\.\d+\.\d+$/.test(id) && newer(v, id)).sort((a, b) => newer(a, b) ? -1 : 1);
        const targets = /* @__PURE__ */ new Map();
        if (history.length) {
          const nav = el.createDiv({ cls: "ns-history-nav" });
          const home = nav.createEl("button", {
            attr: { type: "button" },
            text: t2("\u2191 \u672C\u6B21\u66F4\u65B0", "\u2191 Current")
          });
          const clearHighlight = () => el.querySelector(".ns-history-hit")?.classList.remove("ns-history-hit");
          home.onclick = () => {
            clearHighlight();
            el.scrollTop = 0;
          };
          const jump = nav.createEl("select", {
            cls: "dropdown",
            attr: { "aria-label": t2("\u8DF3\u8F6C\u5230\u6B63\u5F0F\u7248", "Jump to a stable release") }
          });
          jump.createEl("option", {
            text: t2("\u5386\u6B21\u6B63\u5F0F\u7248", "Past releases") + " (" + history.length + ")",
            attr: { value: "" }
          });
          for (const id of history)
            jump.createEl("option", {
              text: id + " \xB7 " + changes[id].date,
              attr: { value: id }
            });
          jump.onchange = () => {
            const target = targets.get(jump.value);
            clearHighlight();
            if (target) {
              el.scrollTop += target.getBoundingClientRect().top - nav.getBoundingClientRect().bottom - 8;
              target.classList.add("ns-history-hit");
            }
            jump.value = "";
          };
        }
        const render = (host, entry) => {
          for (const [zh, en, body, translation] of entry.items) {
            const row = host.createDiv({ cls: "ns-change" });
            row.createEl("strong", { text: t2(zh, en) });
            row.createDiv({ text: t2(body, translation) });
          }
        };
        if (changes[v]) render(el, changes[v]);
        else
          el.createEl("p", {
            text: t2(
              "\u6B64\u7248\u672C\u6CA1\u6709\u9644\u5E26\u8BE6\u7EC6\u8BF4\u660E\u3002",
              "No detailed notes for this version."
            )
          });
        const actions = el.createDiv({ cls: "ns-update-actions" });
        const action = (label, fn) => {
          const b = actions.createEl("button", {
            text: label,
            attr: { type: "button" }
          });
          b.onclick = () => {
            this.close();
            fn();
          };
          return b;
        };
        if (changes[v]?.rowHotkeys) {
          const { openHotkeys } = require_hotkeys();
          for (const [key, label] of [
            ["edit", t2("\u7F16\u8F91\u5FEB\u6377\u952E \u2197", "Edit hotkey \u2197")],
            ["bind", t2("\u7ED1\u952E\u5FEB\u6377\u952E \u2197", "Bind hotkey \u2197")]
          ]) {
            action(label, () => {
              try {
                if (!p.settingsTab?.containerEl?.isConnected)
                  p.app.setting?.open?.();
                if (openHotkeys(p, p.manifest.id + ":candidate-" + key)) return;
              } catch {
              }
              new Notice2(
                t2(
                  "\u8BF7\u5728\u8BBE\u7F6E \u2192 \u5FEB\u6377\u952E\u4E2D\u641C\u7D22 Note Snippets",
                  "Search for Note Snippets in Settings \u2192 Hotkeys"
                )
              );
            }).dataset.command = "candidate-" + key;
          }
        }
        action(t2("\u6309\u952E\u4E0E\u7F16\u8F91", "Controls"), () => {
          const ui = p.app.setting;
          if (p.settingsTab.containerEl?.isConnected) p.settingsTab.show("typing");
          else if (ui?.openTabById) {
            p.settingsTab.page = "typing";
            ui.open();
            ui.openTabById(p.manifest.id);
          } else
            new Notice2(
              t2(
                "\u6253\u5F00\u8BBE\u7F6E \u2192 Note Snippets \u2192 \u6309\u952E\u4E0E\u7F16\u8F91",
                "Open Settings \u2192 Note Snippets \u2192 Controls"
              )
            );
        }).addClass("mod-cta");
        if (enabled2(p.settings, "custom"))
          action(
            t2("\u7EC3\u4E60\u9009\u62E9\u952E", "Practice selection keys"),
            () => p.openPractice("advanced", "pick")
          );
        if (history.length)
          el.createEl("h3", { text: t2("\u5386\u6B21\u6B63\u5F0F\u7248", "Release history") });
        for (const id of history) {
          const entry = changes[id], section = el.createEl("section", { cls: "ns-release" });
          targets.set(id, section);
          const head = section.createEl("h4");
          head.createSpan({ text: id });
          head.createEl("time", {
            text: entry.date,
            attr: { datetime: entry.date }
          });
          section.createDiv({ cls: "ns-release-title", text: t2(...entry.summary) });
          render(section, entry);
        }
      }
      onClose() {
        this.contentEl.empty();
        this.plugin.updatePreview = null;
      }
    };
    function showUpdates(p) {
      if (p.updatePreview) return;
      p.updatePreview = new UpdatePreview(p);
      p.updatePreview.open();
    }
    function notifyUpgrade(p, previous) {
      const current = p.manifest.version;
      if (!newer(current, previous)) return false;
      const box = document.createDocumentFragment(), label = document.createElement("div"), more = document.createElement("button");
      label.textContent = p.manifest.name + " \xB7 " + previous + " \u2192 " + current;
      box.append(label);
      if (changes[current])
        box.append(document.createTextNode(t2(...changes[current].summary)));
      more.textContent = t2("\u66F4\u65B0\u9884\u89C8", "What\u2019s new");
      more.className = "ns-update-link";
      box.append(more);
      const notice = new Notice2(box, 15e3);
      more.onclick = () => {
        notice.hide();
        showUpdates(p);
      };
      p.register(() => notice.hide());
      return true;
    }
    module2.exports = { newer, notifyUpgrade, showUpdates, changes };
  }
});

// src/settings-view.js
var require_settings_view = __commonJS({
  "src/settings-view.js"(exports2, module2) {
    var { imeKey, trackIME } = require_keyboard();
    var { starts } = require_triggers();
    var { setIcon, renderMath, finishRenderMath } = require("obsidian");
    var { t: t2 } = require_language();
    var { profiles: profiles2, findRows, keysFor } = require_profiles();
    var { indexNote: indexNote2, expand, previewMarkdown } = require_format();
    function icon(el, name) {
      const span = el.createSpan({ cls: "ns-icon" });
      span.setAttribute("aria-hidden", "true");
      setIcon(span, name);
      return span;
    }
    function button(el, label, cb, ico, cls = "") {
      const b = el.createEl("button", {
        cls: "ns-btn " + cls,
        attr: { type: "button" }
      });
      if (ico) icon(b, ico);
      if (label) b.createSpan({ text: label });
      b.onclick = cb;
      return b;
    }
    function section(el, title, desc) {
      const row = el.createDiv({ cls: "ns-section-title" });
      row.createEl("strong", { text: title });
      if (desc) row.createSpan({ text: desc });
      return row;
    }
    function keys(el, values) {
      for (const text of values.filter(Boolean)) el.createEl("kbd", { text });
    }
    function preview(el, entry) {
      const md = previewMarkdown(entry);
      if (md.startsWith("$$") && md.endsWith("$$") && md.length < 320 && renderMath) {
        try {
          el.append(renderMath(md.slice(2, -2).trim(), false));
          finishRenderMath?.();
          return;
        } catch {
        }
      }
      el.createSpan({ text: md.slice(0, 110) + (md.length > 110 ? "\u2026" : "") });
    }
    function exampleFor(plugin) {
      const entries = plugin.index.entries;
      const item = entries.find((e) => e.body === "\\alpha" && e.alias) || entries.find((e) => e.alias && e.body.length < 45) || entries[0];
      if (!item) return "matrix";
      return item.alias?.split("\u3001")[0] || item.body.split("\n")[0].slice(0, 14);
    }
    function readOnlyDemo(tab, el, sample) {
      const p = tab.plugin, s = p.settings, ordinary = s.quickOnly && s.source ? p.sources.get(p.app.vault.getFileByPath(s.source))?.indexed : p.index, example = !ordinary?.entries.length;
      let provider = ordinary && ordinary !== p.index ? Object.assign(Object.create(p), { index: ordinary }) : p;
      if (example) {
        const index = indexNote2(sample);
        for (const k of ["entries", "headings", "shortcuts"])
          for (const x of index[k]) x.source = { path: "" };
        provider = { index, settings: s, writable: () => false };
      }
      const box = el.createDiv({ cls: "ns-play" }), bar = box.createDiv({ cls: "ns-play-head" });
      const heading = bar.createDiv();
      icon(heading, "scan-line");
      heading.createEl("strong", { text: t2("\u8BD5\u8BD5\u7D20\u6750\u641C\u7D22", "Try a search") });
      bar.createSpan({
        text: example ? t2("\u793A\u4F8B\u7D20\u6750 \xB7 \u4E0D\u5199\u5165\u7B14\u8BB0", "Sample \xB7 Preview only") : t2("\u4F7F\u7528\u5F53\u524D\u7D20\u6750 \xB7 \u4E0D\u8BB0\u5F55\u64CD\u4F5C", "Your snippets \xB7 Preview only")
      });
      const help = box.createDiv({ cls: "ns-help" });
      const route = { ...profiles2(s)[0], source: "all" }, toggle = keysFor(s, route).toggle, prefix = s.characterTriggers ? s.trigger : "";
      help.setText(
        !prefix ? t2(
          "\u5728\u7B14\u8BB0\u91CC\u8FD0\u884C\u300C\u641C\u7D22\u7D20\u6750\u300D\uFF0C\u518D\u8F93\u5165\u522B\u540D\u6216\u539F\u6587\u3002",
          "Run Search snippets, then type an alias or some text."
        ) : route.mode === "pick" ? t2("\u5728\u7B14\u8BB0\u91CC\u8F93\u5165 ", "Type ") + prefix + t2(
          toggle ? "\uFF0C\u6309 " + toggle + " \u5207\u6362\u5230\u641C\u7D22\uFF0C\u518D\u8F93\u5165\u522B\u540D\u3002" : " \u8FDB\u5165\u9009\u62E9\u6A21\u5F0F\u3002\u4E0B\u65B9\u53EF\u4EE5\u6309\u522B\u540D\u8BD5\u641C\u3002",
          toggle ? " and press " + toggle + " to search by alias." : " to select. Try an alias below."
        ) : t2("\u5728\u7B14\u8BB0\u91CC\u8F93\u5165 ", "In a note, type ") + prefix + t2(
          "\uFF0C\u518D\u8F93\u5165\u522B\u540D\u6216\u539F\u6587\u3002\u8FD9\u91CC\u5DF2\u586B\u597D\u89E6\u53D1\u7B26\u3002",
          " followed by an alias or text. The trigger is already filled in here."
        )
      );
      const row = box.createDiv({ cls: "ns-demo-line" });
      const line = row.createDiv({ cls: "ns-demo-search" });
      icon(line, "search");
      if (prefix) line.createEl("code", { text: prefix, cls: "ns-prefix" });
      const input = line.createEl("input", {
        attr: {
          "aria-label": t2("\u8BD5\u641C\u7D20\u6750", "Search snippets"),
          placeholder: t2("\u8F93\u5165\u522B\u540D\u6216\u539F\u6587", "Alias or text"),
          spellcheck: "false",
          autocapitalize: "off",
          autocorrect: "off",
          autocomplete: "off"
        }
      });
      const clear = button(
        line,
        "",
        () => {
          input.value = "";
          input.focus();
          render();
        },
        "x",
        "ns-icon-btn"
      );
      clear.setAttribute("aria-label", t2("\u6E05\u7A7A\u641C\u7D22", "Clear query"));
      const confirm = s.confirmKey === "space" ? "Space" : "Enter";
      const submit = button(
        row,
        t2("\u8BD5\u63D2\u5165", "Insert"),
        () => accept(),
        "corner-down-left",
        "mod-cta"
      );
      const list = box.createDiv({ cls: "ns-examples" }), result = box.createDiv({ cls: "ns-output" });
      result.setAttribute("aria-live", "polite");
      const tips = box.createDiv({ cls: "ns-demo-tips" });
      keys(tips, ["\u2191", "\u2193"]);
      tips.createSpan({ text: t2("\u9009\u62E9", "Select") });
      keys(tips, [confirm]);
      tips.createSpan({ text: t2("\u8BD5\u63D2\u5165", "Try") });
      const reset = button(
        tips,
        t2("\u6362\u4E2A\u4F8B\u5B50", "Next example"),
        () => {
          cycle++;
          input.value = examples[cycle % examples.length];
          render();
        },
        "rotate-cw",
        "ns-link"
      );
      let rows = [], active = 0, cycle = 0;
      const examples = [
        .../* @__PURE__ */ new Set([
          example ? "matrix" : exampleFor(provider),
          ...provider.index.entries.filter((e) => e.alias && e.alias.length < 20).map((e) => e.alias.split("\u3001")[0])
        ])
      ];
      reset.hidden = examples.length < 2;
      function accept() {
        const r = rows[active];
        if (!r) return;
        const { text, stops } = expand(r.body);
        const pos = stops[0]?.pos ?? text.length;
        result.empty();
        result.hidden = false;
        const h = result.createDiv({ cls: "ns-result-head" });
        icon(h, "check-circle-2");
        h.createSpan({ text: t2("\u63D2\u5165\u7ED3\u679C", "Inserted text") });
        button(
          h,
          t2("\u7EE7\u7EED\u8BD5\u641C", "Try again"),
          () => {
            render();
            input.focus();
            input.select();
          },
          "rotate-ccw",
          "ns-link"
        );
        const code = result.createEl("code");
        code.append(text.slice(0, pos));
        code.createSpan({ cls: "ns-caret" });
        code.append(text.slice(pos));
        if (stops.length)
          result.createDiv({
            cls: "ns-help",
            text: stops.length > 1 ? t2(
              "\u7AD6\u7EBF\u662F\u7B2C\u4E00\u5904\u586B\u5199\u4F4D\u7F6E\u3002\u5728\u7B14\u8BB0\u4E2D\u6309 Tab \u586B\u4E0B\u4E00\u5904\u3002",
              "The caret marks the first field. Press Tab in a note for the next one."
            ) : t2(
              "\u7AD6\u7EBF\u662F\u63D2\u5165\u540E\u53EF\u4EE5\u76F4\u63A5\u586B\u5199\u7684\u4F4D\u7F6E\u3002",
              "The caret shows where you can start typing."
            )
          });
        list.hidden = true;
        tips.hidden = true;
      }
      function highlight() {
        Array.from(list.children).forEach(
          (child, i) => child.classList.toggle("is-current", i === active)
        );
      }
      function render() {
        result.hidden = true;
        list.hidden = false;
        tips.hidden = false;
        list.empty();
        result.empty();
        active = 0;
        const query = input.value.trim();
        const raw = prefix && starts(query, prefix, s.dualTriggers) ? query.slice(prefix.length) : query;
        rows = findRows(
          provider,
          route,
          p.app.workspace.getActiveFile()?.path,
          raw,
          null
        ).filter((r) => r.type === "entry").slice(0, 3);
        if (!raw && !rows.length)
          rows = provider.index.entries.slice(0, 3).map((e) => ({ ...e, entry: e }));
        submit.disabled = !rows.length;
        clear.hidden = !query;
        if (!rows.length)
          list.createDiv({
            cls: "ns-help",
            text: t2(
              examples.length > 1 ? "\u6CA1\u6709\u5339\u914D\u9879\u3002\u6362\u4E2A\u8BCD\uFF0C\u6216\u70B9\u4E0B\u65B9\u300C\u6362\u4E2A\u4F8B\u5B50\u300D\u3002" : "\u6CA1\u6709\u5339\u914D\u9879\u3002\u8BD5\u8BD5\u7D20\u6750\u539F\u6587\u6216\u6E05\u7A7A\u641C\u7D22\u3002",
              "No matches. Try another alias or example."
            )
          });
        rows.forEach((r, i) => {
          const b = button(list, "", () => {
            active = i;
            accept();
          });
          b.title = r.body;
          preview(b.createSpan({ cls: "ns-preview" }), r);
          b.createSpan({
            cls: "ns-preview-name",
            text: r.entry.alias || r.entry.source?.path || ""
          });
          icon(b, "corner-down-left");
        });
        highlight();
      }
      input.value = examples[0];
      render();
      input.oninput = render;
      input.addEventListener("focus", () => {
        if (input.value === examples[cycle % examples.length]) input.select();
      });
      trackIME(input);
      input.onkeydown = (e) => {
        if (e.defaultPrevented || imeKey(e) || e.ctrlKey || e.metaKey || e.altKey)
          return;
        if (e.key === "Enter" && s.confirmKey !== "space" || e.key === " " && !e.shiftKey && s.confirmKey !== "enter") {
          e.preventDefault();
          e.stopPropagation();
          if (!e.repeat) accept();
        } else if (["ArrowDown", "ArrowUp"].includes(e.key) && rows.length) {
          e.preventDefault();
          e.stopPropagation();
          if (list.hidden) render();
          active = (active + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
          highlight();
        }
      };
    }
    function home(tab, el, sample) {
      const p = tab.plugin, s = p.settings, has = s.source && p.app.vault.getFileByPath(s.source);
      const summary = el.createDiv({ cls: "ns-summary" });
      icon(summary, has ? "file-text" : "file-plus-2");
      const name = summary.createDiv();
      name.createEl("strong", {
        text: has ? s.source : t2("\u9009\u62E9\u4E00\u7BC7\u7B14\u8BB0\u5B58\u653E\u7D20\u6750", "Choose a note for your snippets")
      });
      name.createDiv({
        cls: "ns-help",
        text: has ? t2("\u9ED8\u8BA4\u7B14\u8BB0 \xB7 ", "Default note \xB7 ") + p.index.entries.filter((e) => e.source.path === s.source).length + t2(" \u6761\u7D20\u6750", " snippets") : t2(
          "\u5148\u7528\u793A\u4F8B\u8BD5\u641C\uFF0C\u51C6\u5907\u597D\u540E\u518D\u8FDE\u63A5\u81EA\u5DF1\u7684\u7B14\u8BB0\u3002",
          "Try a sample below or connect a note."
        )
      });
      button(
        summary,
        has ? t2("\u66F4\u6362\u7B14\u8BB0", "Change note") : t2("\u9009\u62E9\u7B14\u8BB0", "Choose note"),
        () => {
          tab.show("source");
        },
        "folder-open",
        has ? "" : "mod-cta"
      );
      readOnlyDemo(tab, el, sample);
      section(el, t2("\u5E38\u7528\u64CD\u4F5C", "Everyday actions"));
      const group = el.createDiv({ cls: "ns-reference" });
      const tip = (ico, name2, detail, hot, dest) => {
        const b = button(
          group,
          "",
          () => dest === "practice" ? p.openPractice() : tab.show(dest),
          ico
        );
        const text = b.createSpan();
        text.createEl("strong", { text: name2 });
        text.createDiv({ cls: "ns-help", text: detail });
        keys(b, hot);
        icon(b, "chevron-right");
      };
      tip(
        "list-tree",
        t2("\u6309\u5206\u7EC4\u67E5\u627E", "Browse by group"),
        t2(
          "\u9009\u4E2D\u6807\u9898\uFF0C\u8FDB\u5165\u4E0B\u4E00\u5C42\u3002\u70B9\u6B64\u66F4\u6539\u89E6\u53D1\u7B26\u3002",
          "Choose a heading to explore it. Click to change the trigger."
        ),
        [
          s.characterTriggers && s.browseTrigger ? s.browseTrigger : t2("\u547D\u4EE4", "Command")
        ],
        "typing"
      );
      tip(
        "bookmark-plus",
        t2("\u6536\u5F55\u9009\u4E2D\u5185\u5BB9", "Save a selection"),
        t2(
          "\u53F3\u952E\u300C\u6536\u5F55\u5230\u7D20\u6750\u7B14\u8BB0\u300D\u3002\u70B9\u6B64\u7BA1\u7406\u6765\u6E90\u3002",
          "Right-click to save to the default note. Manage sources here."
        ),
        [t2("\u53F3\u952E", "Right-click")],
        "source"
      );
      tip(
        "play",
        t2("\u8DDF\u7740\u7EC3\u4E00\u6B21", "Start a walkthrough"),
        t2(
          "\u4ECE\u63D2\u5165\u77E9\u9635\u5F00\u59CB\uFF0C\u6536\u5F55\u3001\u5206\u7EC4\u3001\u6362\u6309\u952E\u3002",
          "Insert, save, organize and change keys."
        ),
        [],
        "practice"
      );
    }
    function shell(tab, el) {
      const p = tab.plugin;
      const root = el.createDiv({ cls: "ns-settings" });
      const top = root.createDiv({ cls: "ns-top" });
      top.createSpan({ cls: "ns-mark", text: "//" });
      top.createEl("strong", { text: p.manifest.name || "Note Snippets" });
      const updates = button(
        top,
        t2("\u66F4\u65B0\u9884\u89C8", "What\u2019s new"),
        () => require_updates().showUpdates(p),
        null,
        "ns-changes-button"
      );
      updates.createSpan({ cls: "ns-version", text: p.manifest.version });
      button(
        top,
        t2("\u5165\u95E8\u7EC3\u4E60", "Guided practice"),
        () => p.openPractice(),
        "play",
        "ns-practice"
      );
      const nav = root.createDiv({ cls: "ns-nav" });
      nav.setAttribute("role", "navigation");
      nav.setAttribute("aria-label", "Note Snippets");
      const tabs = [
        ["home", "house", t2("\u6982\u89C8", "Overview")],
        ["source", "files", t2("\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0", "Default note")],
        ["typing", "keyboard", t2("\u6309\u952E\u4E0E\u7F16\u8F91", "Controls")],
        ["advanced", "layers", t2("\u9AD8\u7EA7\u529F\u80FD", "Advanced")]
      ];
      for (const [id, ico, name] of tabs) {
        const b = button(nav, name, () => tab.show(id), ico);
        b.dataset.page = id;
        if (tab.page === id) b.setAttribute("aria-current", "page");
      }
      return root.createDiv({ cls: "ns-pane ns-" + tab.page + "-pane" });
    }
    module2.exports = { shell, home, button, icon, keys, section, preview };
  }
});

// examples/常用片段示例.md
var require__ = __commonJS({
  "examples/\u5E38\u7528\u7247\u6BB5\u793A\u4F8B.md"(exports2, module2) {
    module2.exports = "| \u7D20\u6750\u522B\u540D | \u63D2\u5165\u5185\u5BB9 |\r\n| --- | --- |\r\n| \u5DEE\u96C6 | \\setminus |\r\n| matrix | \\begin{pmatrix}$0\\end{pmatrix} |\r\n\r\n# \u590D\u4E60\r\n- \u5206\u7EC4\u522B\u540D\uFF1A\uFF1B\u3001\u7B14\u8BB0\r\n\r\n> [!NOTE] \u590D\u4E60\u8981\u70B9\r\n> $0\r\n- \u522B\u540D\uFF1A\u56DE\u987E\r\n";
  }
});

// examples/Sample snippets.md
var require_Sample_snippets = __commonJS({
  "examples/Sample snippets.md"(exports2, module2) {
    module2.exports = "| Snippet alias | Insert text |\r\n| --- | --- |\r\n| difference | \\setminus |\r\n| matrix | \\begin{pmatrix}$0\\end{pmatrix} |\r\n\r\n# Review\r\n- Heading aliases: ;, notes\r\n\r\n> [!NOTE] Review notes\r\n> $0\r\n- Alias: recap\r\n";
  }
});

// src/sources.js
var require_sources = __commonJS({
  "src/sources.js"(exports2, module2) {
    function matches(path, r) {
      if (r.kind === "note") return path === r.path;
      if (!path.startsWith(r.path + "/")) return false;
      return r.deep || !path.slice(r.path.length + 1).includes("/");
    }
    function reason(s, path, tagged) {
      if (path === s.source) return "default";
      if (s.exclude?.some((r) => matches(path, r))) return "excluded";
      if (s.include?.some((r) => matches(path, r))) return "listed";
      if (s.sourceMode === "all") return "all";
      if (s.sourceMode !== "only" && s.sourceTag && tagged()) return "tag";
      return "";
    }
    function rename(s, before, after) {
      let dirty = false;
      for (const name of ["include", "exclude"]) {
        if (!s[name]) continue;
        s[name] = s[name].flatMap((r) => {
          if (r.path !== before && !r.path.startsWith(before + "/")) return [r];
          dirty = true;
          return after ? [{ ...r, path: after + r.path.slice(before.length) }] : [];
        });
      }
      return dirty;
    }
    function planTag(before, tag, remove, inline = false) {
      if (before !== void 0 && before !== null && typeof before !== "string" && !(Array.isArray(before) && before.every((t2) => typeof t2 === "string")))
        return { skip: "format" };
      const all = typeof before === "string" ? before.split(",").map((t2) => t2.trim()).filter(Boolean) : before || [];
      const name = tag.replace(/^#/, "");
      const eq = (t2) => t2.trim().replace(/^#/, "").toLowerCase() === name.toLowerCase();
      const present = all.some(eq);
      if (!remove && (present || inline)) return { skip: "exists" };
      if (remove && !present) return { skip: inline ? "inline" : "missing" };
      const after = remove ? all.filter((t2) => !eq(t2)) : [...all, name];
      return { before, after: after.length ? after : void 0, inline };
    }
    function applyTags(fm, row, undo) {
      const expected = undo ? row.after : row.before, value = undo ? row.before : row.after;
      if (JSON.stringify(fm.tags) !== JSON.stringify(expected))
        throw Error("\u6807\u7B7E\u5DF2\u53D8\u5316 / Tags changed");
      if (value === void 0) delete fm.tags;
      else fm.tags = Array.isArray(value) ? value.slice() : value;
    }
    async function batchTags(p, rows, undo) {
      if (p.tagBusy) throw Error("\u6B63\u5728\u5904\u7406 / Busy");
      p.tagBusy = true;
      const ok = [], failed = [];
      try {
        for (const row of rows) {
          try {
            if (p.app.vault.getFileByPath(row.path) !== row.file)
              throw Error("\u8DEF\u5F84\u5DF2\u53D8\u5316 / Path changed");
            await p.app.fileManager.processFrontMatter(
              row.file,
              (fm) => applyTags(fm, row, undo)
            );
            ok.push(row);
          } catch (e) {
            failed.push({ ...row, error: e.message });
          }
        }
        if (undo) p.undoTags = failed;
        else if (ok.length) p.undoTags = ok;
        return { ok, failed };
      } finally {
        p.tagBusy = false;
        if (p.indexPending) p.publishIndex();
      }
    }
    module2.exports = { matches, reason, rename, planTag, applyTags, batchTags };
  }
});

// src/manager.js
var require_manager = __commonJS({
  "src/manager.js"(exports2, module2) {
    var { Modal, Notice: Notice2, FuzzySuggestModal } = require("obsidian");
    var { t: t2 } = require_language();
    var { button, section } = require_settings_view();
    var { EditSnippetModal: EditSnippetModal2 } = require_edit_modal();
    var { localEntries } = require_profiles();
    var { planTag, batchTags, matches } = require_sources();
    var config2 = require_config();
    var help = (el, text) => el.createDiv({ cls: "ns-help", text });
    var bar = (el) => el.createDiv({ cls: "ns-tools" });
    function check(el, title, value = false) {
      const label = el.createEl("label", { cls: "ns-check" });
      const input = label.createEl("input", { attr: { type: "checkbox" } });
      input.checked = value;
      label.createSpan({ text: title });
      return input;
    }
    function select(el, options, value, label) {
      const sel = el.createEl("select", {
        cls: "dropdown",
        attr: { "aria-label": label }
      });
      for (const [id, text] of options)
        sel.createEl("option", { text, attr: { value: id } });
      sel.value = value;
      return sel;
    }
    function search(el, title) {
      const input = el.createEl("input", {
        attr: {
          type: "search",
          "aria-label": title,
          placeholder: title,
          autocapitalize: "off",
          autocorrect: "off",
          spellcheck: "false"
        }
      });
      return input;
    }
    function pages(el, items, render) {
      el.empty();
      if (!items.length) {
        help(el, t2("\u6682\u65E0\u5339\u914D\u9879", "Nothing to show"));
        return;
      }
      let i = 0;
      function more() {
        const end = Math.min(i + 60, items.length);
        for (; i < end; i++) render(items[i]);
        if (i < items.length) {
          const b = button(
            el,
            t2("\u52A0\u8F7D\u66F4\u591A", "Show more") + " \xB7 " + (items.length - i),
            () => {
              b.remove();
              more();
            },
            "chevrons-down",
            "ns-link"
          );
        }
      }
      more();
    }
    function previewList(el, lines, review2 = false) {
      const size = 60, many = lines.length > size;
      let offset = 0, visible = lines, input, count, prev, next;
      if (many) {
        const controls = bar(el);
        controls.addClass("ns-review-nav");
        input = search(
          controls,
          review2 ? t2("\u7B5B\u9009\u9884\u89C8\uFF0C\u4E0D\u6539\u53D8\u5E94\u7528\u8303\u56F4", "Filter preview only") : t2("\u7B5B\u9009\u8DEF\u5F84", "Filter paths")
        );
        const nav = controls.createDiv({ cls: "ns-review-pages" });
        const page = (n) => {
          offset += n * size;
          paint();
        };
        prev = button(
          nav,
          t2("\u4E0A\u4E00\u9875", "Previous"),
          () => page(-1),
          null,
          "ns-link"
        );
        count = nav.createSpan({ attr: { "aria-live": "polite" } });
        next = button(nav, t2("\u4E0B\u4E00\u9875", "Next"), () => page(1), null, "ns-link");
        input.oninput = () => {
          const q = input.value.trim().toLowerCase();
          visible = q ? lines.filter((v) => v.toLowerCase().includes(q)) : lines;
          offset = 0;
          paint();
        };
      }
      const list = el.createDiv({ cls: "ns-list ns-review-list" });
      function paint() {
        const end = Math.min(visible.length, offset + size);
        list.empty();
        if (many) {
          prev.disabled = offset === 0;
          next.disabled = end === visible.length;
          count.setText(
            (visible.length ? offset + 1 : 0) + "\u2013" + end + " / " + visible.length
          );
        }
        if (!visible.length) help(list, t2("\u6682\u65E0\u5339\u914D\u9879", "Nothing to show"));
        const fragment = el.ownerDocument.createDocumentFragment();
        for (let i = offset; i < end; i++) {
          const div = el.ownerDocument.createElement("div");
          div.className = "ns-review-line";
          div.textContent = visible[i];
          fragment.append(div);
        }
        list.append(fragment);
        list.scrollTop = 0;
      }
      paint();
    }
    var Review = class extends Modal {
      constructor(p, title, desc, lines, label, apply, danger) {
        super(p.app);
        Object.assign(this, { caption: title, desc, lines, label, apply, danger });
      }
      onOpen() {
        this.modalEl.addClass("ns-review-dialog");
        this.setTitle(this.caption);
        const el = this.contentEl;
        el.addClass("ns-settings");
        help(el, this.desc);
        previewList(el, this.lines, true);
        const msg = help(el, ""), row = bar(el);
        row.addClass("ns-review-actions");
        if (this.lines.length > 60)
          row.createEl("small", {
            text: t2("\u64CD\u4F5C\u8303\u56F4\u5171 ", "Applies to all ") + this.lines.length + t2(" \u9879", " items")
          });
        const cancel = button(row, t2("\u53D6\u6D88", "Cancel"), () => this.close());
        const confirm = button(
          row,
          this.label,
          async () => {
            if (confirm.disabled) return;
            confirm.disabled = cancel.disabled = true;
            msg.setText(t2("\u5904\u7406\u4E2D\u2026", "Working\u2026"));
            try {
              await this.apply();
              this.close();
            } catch (e) {
              msg.setText(e.message);
              cancel.disabled = false;
            }
          },
          null,
          this.danger ? "mod-warning" : "mod-cta"
        );
      }
    };
    function review(...args) {
      new Review(...args).open();
    }
    function draw(tab, el) {
      const s = tab.plugin.settings;
      tab.drawSources(el);
      const entries = tab.plugin.index.entries.filter(
        (e) => e.source.path === s.source
      );
      if (entries.length) {
        const details = el.createEl("details", { cls: "ns-details" });
        details.createEl("summary", {
          text: t2("\u67E5\u770B\u9ED8\u8BA4\u7B14\u8BB0\u5206\u7EC4", "Default note groups") + " \xB7 " + entries.length
        });
        const groups = /* @__PURE__ */ new Map();
        for (const item of entries) {
          const key = item.path.join(" / ") || t2("\u6807\u9898\u524D", "Before headings");
          groups.set(key, (groups.get(key) || 0) + 1);
        }
        for (const [key, n] of groups) help(details, key + " \xB7 " + n);
      }
      tab.examples(el);
    }
    var PathPicker = class extends FuzzySuggestModal {
      constructor(app, folder, cb) {
        super(app);
        this.folder = folder;
        this.choose = cb;
        this.setPlaceholder(
          folder ? t2("\u9009\u62E9\u6587\u4EF6\u5939", "Select a folder") : t2("\u9009\u62E9\u7B14\u8BB0", "Select a note")
        );
      }
      getItems() {
        return this.folder ? this.app.vault.getAllLoadedFiles().filter((f) => f.children && f.path !== "/") : this.app.vault.getMarkdownFiles();
      }
      getItemText(f) {
        return f.path;
      }
      onChooseItem(f) {
        this.choose(f.path);
      }
    };
    function drawRules(tab, el) {
      const p = tab.plugin, s = p.settings;
      const draft = {
        sourceMode: s.sourceMode,
        include: [...s.include],
        exclude: [...s.exclude]
      };
      section(el, t2("\u54EA\u4E9B\u7B14\u8BB0\u53C2\u4E0E\u641C\u7D22\uFF1F", "Which notes are searched?"));
      const mode = select(
        el,
        [
          ["mixed", t2("\u6807\u7B7E + \u767D\u540D\u5355", "Tag + allowlist")],
          ["only", t2("\u4EC5\u767D\u540D\u5355", "Allowlist only")],
          ["all", t2("\u5168\u5E93\uFF0C\u6392\u9664\u9ED1\u540D\u5355", "Vault except blocklist")]
        ],
        s.sourceMode,
        t2("\u6765\u6E90\u8303\u56F4", "Source scope")
      );
      help(
        el,
        t2(
          "\u9ED8\u8BA4\u7B14\u8BB0\u59CB\u7EC8\u4FDD\u7559\u3002\u5176\u4ED6\u7B14\u8BB0\u5148\u770B\u9ED1\u540D\u5355\uFF0C\u518D\u6309\u6240\u9009\u8303\u56F4\u52A0\u5165\u3002\u6587\u4EF6\u5939\u89C4\u5219\u4E5F\u4F1A\u5339\u914D\u4EE5\u540E\u65B0\u5EFA\u7684\u7B14\u8BB0\u3002",
          "The default note stays available. The blocklist wins for all other notes. Folder rules include future notes."
        )
      );
      const cols = el.createDiv({ cls: "ns-two" });
      const bodies = {};
      for (const key of ["include", "exclude"]) {
        const col = cols.createDiv({ cls: "ns-box" });
        col.createEl("strong", {
          text: key === "include" ? t2("\u767D\u540D\u5355", "Allowlist") : t2("\u9ED1\u540D\u5355", "Blocklist")
        });
        const tools = bar(col);
        for (const folder of [false, true]) {
          button(
            tools,
            folder ? t2("\u6587\u4EF6\u5939", "Folder") : t2("\u7B14\u8BB0", "Note"),
            () => new PathPicker(p.app, folder, (path) => {
              if (!draft[key].some((r) => r.path === path))
                draft[key].push({
                  path,
                  kind: folder ? "folder" : "note",
                  deep: folder
                });
              render();
            }).open(),
            folder ? "folder-plus" : "file-plus",
            "ns-link"
          );
        }
        bodies[key] = col.createDiv({ cls: "ns-list" });
      }
      const row = bar(el), total = row.createSpan();
      const preview = button(
        row,
        t2("\u9884\u89C8\u5E76\u5E94\u7528", "Preview & apply"),
        () => {
          const planned = compute();
          review(
            p,
            t2("\u786E\u8BA4\u6765\u6E90\u8303\u56F4", "Review sources"),
            t2("\u9884\u8BA1\u7EB3\u5165 ", "Includes ") + planned.length + t2(
              " \u7BC7\u7B14\u8BB0\u3002\u53EA\u66F4\u65B0\u641C\u7D22\u7D22\u5F15\uFF0C\u4E0D\u4FEE\u6539\u7B14\u8BB0\u3002",
              " notes. Only the index changes."
            ),
            planned,
            t2("\u5E94\u7528\u89C4\u5219", "Apply rules"),
            async () => {
              await p.replaceConfig({ ...p.settings, ...draft });
              await p.reloadIndex();
              tab.display();
            }
          );
        },
        "list-checks",
        "mod-cta"
      );
      function compute() {
        const files = p.app.vault.getMarkdownFiles(), next = { ...p.settings, ...draft }, labels = {
          default: t2("\u9ED8\u8BA4", "Default"),
          listed: t2("\u767D\u540D\u5355", "Allowed"),
          tag: t2("\u6807\u7B7E", "Tag"),
          all: t2("\u5168\u5E93", "Vault")
        };
        return files.flatMap((file) => {
          const why = p.sourceReason(file, next);
          return labels[why] ? [labels[why] + " \xB7 " + file.path] : [];
        });
      }
      function count() {
        total.setText(
          t2("\u9884\u8BA1\u641C\u7D22 ", "Search ") + compute().length + t2(" \u7BC7\u7B14\u8BB0", " notes")
        );
        preview.disabled = JSON.stringify(draft) === JSON.stringify({
          sourceMode: s.sourceMode,
          include: s.include,
          exclude: s.exclude
        });
      }
      function render() {
        for (const [key, list] of Object.entries(bodies)) {
          pages(list, draft[key], (r) => {
            const line = bar(list);
            line.createSpan({ text: r.path });
            if (r.kind === "folder") {
              const c = check(line, t2("\u542B\u5B50\u76EE\u5F55", "Recursive"), r.deep);
              c.onchange = () => {
                draft[key][draft[key].indexOf(r)] = { ...r, deep: c.checked };
                render();
              };
            }
            const b = button(
              line,
              "",
              () => {
                draft[key] = draft[key].filter((x) => x !== r);
                render();
              },
              "x",
              "ns-icon-btn"
            );
            b.setAttribute("aria-label", t2("\u79FB\u9664\u89C4\u5219 ", "Remove ") + r.path);
          });
        }
        count();
      }
      mode.onchange = () => {
        draft.sourceMode = mode.value;
        count();
      };
      render();
      section(
        el,
        t2("\u6807\u7B7E\u6765\u6E90", "Tag sources"),
        t2("\u4EE5\u4E0B\u8BBE\u7F6E\u5373\u65F6\u751F\u6548", "Changes below apply immediately")
      );
      tab.tagSettings(el);
      el.querySelector("[data-option=sourceTag] input")?.addEventListener(
        "change",
        () => setTimeout(count, 0)
      );
    }
    function drawTags(tab, el) {
      const p = tab.plugin, tag = p.settings.sourceTag;
      section(
        el,
        t2("\u6279\u91CF\u5904\u7406\u6765\u6E90\u6807\u7B7E", "Batch source tags"),
        tag || t2("\u672A\u542F\u7528", "Off")
      );
      if (!tag) {
        help(
          el,
          t2("\u8BF7\u5148\u5728\u6765\u6E90\u89C4\u5219\u91CC\u586B\u5199\u6807\u7B7E\u3002", "Set a source tag in Sources first.")
        );
        return;
      }
      help(
        el,
        t2(
          "\u4EC5\u4FEE\u6539\u7B14\u8BB0\u5C5E\u6027\u4E2D\u7684 tags\u3002\u5DF2\u542B\u6807\u7B7E\u7684\u7B14\u8BB0\u4F1A\u8DF3\u8FC7\uFF0C\u6B63\u6587\u6807\u7B7E\u4FDD\u6301\u539F\u6837\u3002\u4E0A\u4E00\u6B21\u6279\u91CF\u4FEE\u6539\u53EF\u5728\u672C\u6B21\u63D2\u4EF6\u8FD0\u884C\u671F\u95F4\u64A4\u9500\u3002",
          "Only the tags property changes. Existing tags are skipped. Inline tags remain. Undo the latest batch before reloading the plugin."
        )
      );
      if (p.settings.sourceMode !== "mixed")
        help(
          el,
          t2(
            "\u5F53\u524D\u6765\u6E90\u6A21\u5F0F\u4E0D\u6309\u6807\u7B7E\u7B5B\u9009\u3002\u66F4\u6539\u6807\u7B7E\u4E0D\u4E00\u5B9A\u5F71\u54CD\u5019\u9009\u3002",
            "This source mode does not filter by tag."
          )
        );
      const tools = bar(el), input = search(tools, t2("\u641C\u7D22\u7B14\u8BB0\u6216\u8DEF\u5F84", "Filter by path"));
      let folder = "";
      const choose = button(
        tools,
        t2("\u9009\u62E9\u6587\u4EF6\u5939", "Folder"),
        () => new PathPicker(p.app, true, (path) => {
          folder = path;
          choose.title = path;
          render();
        }).open(),
        "folder-open"
      );
      const deep = check(tools, t2("\u542B\u5B50\u76EE\u5F55", "Recursive"), true);
      button(
        tools,
        t2("\u5168\u5E93", "Reset folder"),
        () => {
          folder = "";
          render();
        },
        null,
        "ns-link"
      );
      const stats = bar(el), all = check(stats, t2("\u5168\u9009\u7B5B\u9009\u7ED3\u679C", "Select filtered")), count = stats.createSpan();
      const list = el.createDiv({ cls: "ns-list" }), actions = bar(el), log = help(el, "");
      const selected = /* @__PURE__ */ new Set(), files = p.app.vault.getMarkdownFiles().sort((a, b) => a.path.localeCompare(b.path));
      let visible = [];
      const add = button(
        actions,
        t2("\u6DFB\u52A0 ", "Add ") + tag,
        () => plan(false),
        "plus",
        "mod-cta"
      );
      const remove = button(
        actions,
        t2("\u79FB\u9664 ", "Remove ") + tag,
        () => plan(true),
        "minus"
      );
      const undo = button(
        actions,
        t2("\u64A4\u9500\u4E0A\u6B21", "Undo last"),
        () => {
          const rows = p.undoTags;
          review(
            p,
            t2("\u64A4\u9500\u6807\u7B7E\u4FEE\u6539", "Undo tag changes"),
            t2("\u8DF3\u8FC7\u6807\u7B7E\u5DF2\u53D8\u5316\u7684\u7B14\u8BB0\u3002", "Notes with changed tags are skipped."),
            rows.map((r) => r.path),
            t2("\u64A4\u9500", "Undo"),
            () => run(rows, true)
          );
        },
        "undo-2",
        "ns-link"
      );
      function state() {
        all.checked = visible.length > 0 && visible.every((f) => selected.has(f));
        all.indeterminate = !all.checked && selected.size > 0;
        count.setText(
          (folder ? folder + " \xB7 " : "") + t2("\u5DF2\u9009 ", "Selected ") + selected.size + " / " + visible.length
        );
        add.disabled = remove.disabled = !selected.size || p.tagBusy;
        undo.disabled = !p.undoTags?.length || p.tagBusy;
      }
      function render(clear = true) {
        if (clear) selected.clear();
        visible = files.filter(
          (f) => (!folder || matches(f.path, {
            path: folder,
            kind: "folder",
            deep: deep.checked
          })) && f.path.toLowerCase().includes(input.value.trim().toLowerCase())
        );
        pages(list, visible, (file) => {
          const line = bar(list), c = check(line, file.path, selected.has(file));
          c.onchange = () => {
            if (c.checked) selected.add(file);
            else selected.delete(file);
            state();
          };
          if (p.tagged(file)) line.createEl("small", { text: tag });
        });
        state();
      }
      async function run(rows, back) {
        const { ok, failed } = await batchTags(p, rows, back);
        render();
        log.setText(
          t2("\u5B8C\u6210 ", "Updated ") + ok.length + t2("\uFF0C\u8DF3\u8FC7\u6216\u5931\u8D25 ", " \xB7 skipped or failed ") + failed.length
        );
        for (const r of failed) help(log, r.path + " \xB7 " + r.error);
      }
      async function plan(rem) {
        const chosen = [...selected], cache = p.app.metadataCache;
        if (chosen.some((f) => !cache.getFileCache(f))) {
          log.setText(t2("\u6B63\u5728\u7B49\u5F85\u7B14\u8BB0\u7D22\u5F15\u2026", "Waiting for note metadata\u2026"));
          add.disabled = remove.disabled = true;
          await new Promise((resolve) => setTimeout(resolve, 400));
          if (!el.isConnected) return;
          state();
          if (chosen.length !== selected.size || chosen.some((f) => !selected.has(f)) || p.tagBusy) {
            log.setText(t2("\u9009\u62E9\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u8BD5\u3002", "Selection changed. Try again."));
            return;
          }
          render(false);
        }
        const rows = [], skips = /* @__PURE__ */ new Map();
        let inline = 0;
        for (const file of chosen) {
          const item = cache.getFileCache(file);
          const body = item?.tags?.some(
            (v) => v.tag.toLowerCase() === tag.toLowerCase()
          );
          const change = item ? planTag(item.frontmatter?.tags, tag, rem, body) : { skip: "unindexed" };
          if (rem && body) inline++;
          if (change.skip) {
            if (!skips.has(change.skip)) skips.set(change.skip, []);
            skips.get(change.skip).push(file.path);
          } else rows.push({ ...change, path: file.path, file });
        }
        const summary = t2("\u4FEE\u6539 ", "Change ") + rows.length + t2(" \u7BC7\uFF0C\u8DF3\u8FC7 ", " \xB7 skip ") + (chosen.length - rows.length) + (inline ? t2("\uFF0C\u4FDD\u7559\u6B63\u6587\u6807\u7B7E ", " \xB7 inline kept ") + inline : "");
        const labels = {
          unindexed: t2("\u7D22\u5F15\u5C1A\u672A\u5C31\u7EEA\uFF0C\u7A0D\u540E\u91CD\u8BD5", "Index not ready. Retry shortly"),
          format: t2(
            "tags \u683C\u5F0F\u5F02\u5E38\uFF0C\u8BF7\u6539\u4E3A\u6587\u672C\u6216\u7EAF\u6587\u672C\u5217\u8868",
            "Invalid tags. Use text or a list of strings"
          ),
          exists: t2("\u5C5E\u6027\u6216\u6B63\u6587\u5DF2\u6709\u6807\u7B7E", "Already tagged in properties or body"),
          inline: t2("\u4EC5\u6B63\u6587\u6709\u6807\u7B7E\uFF0C\u4FDD\u7559\u539F\u6587", "Inline only, left intact"),
          missing: t2("\u5C5E\u6027\u4E2D\u6CA1\u6709\u8BE5\u6807\u7B7E", "Tag not found in properties")
        };
        const explain = () => {
          for (const [reason, paths] of skips) {
            const details = log.createEl("details", { cls: "ns-tag-reason" });
            details.createEl("summary", {
              text: labels[reason] + " \xB7 " + paths.length
            });
            details.open = reason === "unindexed" || reason === "format";
            previewList(details, paths, true);
          }
        };
        log.setText(summary);
        explain();
        if (!rows.length) return;
        review(
          p,
          (rem ? t2("\u79FB\u9664 ", "Remove ") : t2("\u6DFB\u52A0 ", "Add ")) + tag,
          summary,
          rows.map((r) => r.path),
          t2("\u786E\u8BA4\u4FEE\u6539", "Apply"),
          async () => {
            await run(rows, false);
            explain();
          },
          rem
        );
      }
      all.onchange = () => {
        selected.clear();
        if (all.checked) for (const f of visible) selected.add(f);
        render(false);
      };
      input.oninput = deep.onchange = () => render();
      render();
    }
    function drawLocal(tab, el) {
      const p = tab.plugin, items = Object.keys(p.library.notes).filter((k) => k.startsWith("N:")).flatMap((k) => localEntries(p.library, k.slice(2))).map((entry) => ({
        entry,
        source: entry.source,
        body: entry.body,
        type: "entry"
      }));
      section(el, t2("\u4E34\u65F6\u7D20\u6750", "Local snippets"), String(items.length));
      if (!items.length) {
        help(
          el,
          t2(
            "\u5728\u7B14\u8BB0\u6216\u767D\u677F\u9009\u4E2D\u6587\u5B57\uFF0C\u53F3\u952E\u6536\u5F55\u5230\u672C\u7BC7\u6216\u672C\u767D\u677F\u3002\u5185\u5BB9\u4F1A\u4FDD\u7559\u5230\u4F60\u4E3B\u52A8\u6E05\u7406\u3002",
            "Right-click a selection to save to this note or canvas."
          )
        );
        return;
      }
      const tools = bar(el), paths = [...new Set(items.map((r) => r.source.path))].sort();
      const filter = select(
        tools,
        [
          ["", t2("\u6240\u6709\u7B14\u8BB0\u4E0E\u767D\u677F", "All notes and canvases")],
          ...paths.map((p2) => [p2, p2])
        ],
        paths.includes(tab.localPath) ? tab.localPath : "",
        t2("\u6240\u5728\u7B14\u8BB0", "Owner")
      );
      const input = search(tools, t2("\u641C\u7D22\u539F\u6587\u3001\u522B\u540D\u6216\u8DEF\u5F84", "Text, alias or path"));
      const top = bar(el), all = check(top, t2("\u5168\u9009", "Select all")), count = top.createSpan();
      const list = el.createDiv({ cls: "ns-list" }), actions = bar(el), selected = /* @__PURE__ */ new Set();
      let visible = [];
      const move = button(
        actions,
        t2("\u8F6C\u901A\u7528", "Promote"),
        () => confirm([...selected], true),
        "arrow-up-right"
      );
      const trash = button(
        actions,
        t2("\u5220\u9664\u6240\u9009", "Delete selected"),
        () => confirm([...selected]),
        "trash"
      );
      const clear = button(
        actions,
        t2("\u6E05\u7A7A\u5F53\u524D\u8303\u56F4", "Clear filtered"),
        () => confirm(visible),
        "eraser",
        "ns-link"
      );
      function state() {
        all.checked = visible.length > 0 && selected.size === visible.length;
        all.indeterminate = !!selected.size && !all.checked;
        count.setText(selected.size + " / " + visible.length);
        move.disabled = trash.disabled = !selected.size;
        clear.disabled = !visible.length;
      }
      function confirm(rows, promote = false) {
        const label = promote ? t2("\u8F6C\u901A\u7528", "Promote") : t2("\u5220\u9664\u4E34\u65F6\u7D20\u6750", "Delete local snippets");
        review(
          p,
          label,
          (promote ? t2(
            "\u5199\u5165\u9ED8\u8BA4\u7B14\u8BB0\u540E\u79FB\u9664\u672C\u5730\u526F\u672C\u3002",
            "Saved to the default note before removing the original."
          ) : t2(
            "\u4E0D\u4F1A\u5220\u9664\u7B14\u8BB0\u6216\u767D\u677F\u3002\u6B64\u64CD\u4F5C\u4E0D\u80FD\u64A4\u9500\u3002",
            "Notes and canvases remain. Cannot be undone."
          )) + " \xB7 " + rows.length,
          rows.map((r) => r.source.path + " \xB7 " + r.body.slice(0, 100)),
          label,
          async () => {
            if (promote) {
              let done = 0;
              try {
                for (const row of rows) {
                  await p.promote(row);
                  done++;
                }
              } catch (e) {
                throw Error(done + " / " + rows.length + " \xB7 " + e.message);
              } finally {
                tab.display();
              }
            } else {
              await p.removeLocalBatch(rows);
              tab.display();
            }
          },
          !promote
        );
      }
      function render(reset = true) {
        if (reset) selected.clear();
        tab.localPath = filter.value;
        visible = items.filter(
          (r) => (!filter.value || r.source.path === filter.value) && [r.source.path, r.body, r.entry.alias].join(" ").toLowerCase().includes(input.value.toLowerCase().trim())
        );
        pages(list, visible, (r) => {
          const line = bar(list), c = check(line, r.body.slice(0, 120), selected.has(r));
          c.onchange = () => {
            if (c.checked) selected.add(r);
            else selected.delete(r);
            state();
          };
          c.parentElement.createEl("small", {
            text: [r.entry.alias, r.source.path].filter(Boolean).join(" \xB7 ")
          });
          button(
            line,
            t2("\u7F16\u8F91", "Edit"),
            () => new EditSnippetModal2(p, r, () => tab.display()).open(),
            "pencil",
            "ns-link"
          );
        });
        state();
      }
      all.onchange = () => {
        selected.clear();
        if (all.checked) for (const r of visible) selected.add(r);
        render(false);
      };
      filter.onchange = input.oninput = () => render();
      render();
    }
    function welcome(tab, el) {
      const p = tab.plugin, s = p.settings.progress;
      if (s.basicDone || s.dismissed) return;
      const row = el.createDiv({ cls: "ns-advanced-intro" });
      const left = row.createDiv();
      left.createEl("strong", {
        text: t2("\u4ECE\u4E00\u7BC7\u7D20\u6750\u7B14\u8BB0\u5F00\u59CB", "Start with one snippet note")
      });
      help(
        left,
        t2(
          "\u8DF3\u8FC7\u4F1A\u4FDD\u7559\u5F53\u524D\u8BBE\u7F6E\uFF0C\u7EC3\u4E60\u5185\u5BB9\u4E0D\u4F1A\u5199\u5165\u7B14\u8BB0\u3002",
          "Skip to keep your settings. Exercises never write notes."
        )
      );
      button(
        row,
        s.steps.basic ? t2("\u7EE7\u7EED\u7EC3\u4E60", "Resume") : t2("\u5F00\u59CB\u7EC3\u4E60", "Start"),
        () => p.openPractice(),
        "play",
        "mod-cta"
      );
      button(
        row,
        t2("\u8DF3\u8FC7", "Skip"),
        () => {
          s.dismissed = true;
          p.scheduleSave();
          tab.display();
        },
        null,
        "ns-link"
      );
    }
    function configPanel(tab, el) {
      const p = tab.plugin;
      const d = el.createEl("details", { cls: "ns-details" });
      d.createEl("summary", { text: t2("\u5907\u4EFD\u3001\u5BFC\u5165\u4E0E\u8FC1\u79FB", "Backup and transfer") });
      help(
        d,
        t2(
          "\u5347\u7EA7\u548C\u5BFC\u5165\u524D\u81EA\u52A8\u5907\u4EFD\u5230\u63D2\u4EF6\u76EE\u5F55 backups\u3002\u5B8C\u6574\u5907\u4EFD\u5305\u542B\u79C1\u4EBA\u7D20\u6750\u3001\u4F7F\u7528\u8BB0\u5F55\u548C\u7EC3\u4E60\u8FDB\u5EA6\uFF0C\u4E0D\u542B\u7B14\u8BB0\u6B63\u6587\u3002",
          "Backups before updates and imports are kept in backups. Full backups include local snippets, usage and progress, not source files."
        )
      );
      const actions = bar(d);
      for (const full2 of [false, true])
        button(
          actions,
          full2 ? t2("\u5BFC\u51FA\u5B8C\u6574\u5907\u4EFD", "Export full backup") : t2("\u4EC5\u5BFC\u51FA\u8BBE\u7F6E", "Export preferences"),
          () => {
            const doc = d.doc ?? d.ownerDocument;
            const win = d.win ?? doc.defaultView;
            const a = doc.createElement("a");
            const url = win.URL.createObjectURL(
              new win.Blob([config2.encode(p.settings, full2)], {
                type: "application/json"
              })
            );
            a.href = url;
            a.download = "note-snippets-" + (full2 ? "full" : "settings") + "-" + Date.now() + ".json";
            d.append(a);
            a.click();
            a.remove();
            win.setTimeout(() => win.URL.revokeObjectURL(url), 3e4);
          },
          "download"
        );
      const full = check(
        d,
        t2(
          "\u5BFC\u5165\u65F6\u4E00\u5E76\u66FF\u6362\u4E34\u65F6\u7D20\u6750\u3001\u4F7F\u7528\u8BB0\u5F55\u4E0E\u8FDB\u5EA6",
          "Also replace local snippets, history and progress on import"
        )
      );
      function preview(text) {
        const desired = full.checked;
        const read = () => config2.decode(text, p.settings, p.manifest.version, desired);
        const s = read();
        const count = Object.values(s.library.notes).reduce(
          (n, v) => n + v.length,
          0
        );
        const lines = [
          s.source || "\u2014",
          [s.trigger, s.browseTrigger].map(
            (v) => s.characterTriggers && v ? v : t2("\u4EC5\u547D\u4EE4", "Command only")
          ).join(" \xB7 "),
          t2("\u65B9\u6848 ", "Profiles ") + s.profiles.length,
          t2("\u767D\u540D\u5355 / \u9ED1\u540D\u5355 ", "Allowed / blocked ") + s.include.length + " / " + s.exclude.length,
          t2("\u4E34\u65F6\u7D20\u6750 ", "Local snippets ") + count
        ];
        if (s.source && !p.app.vault.getFileByPath(s.source))
          lines.push(
            t2("\u5F53\u524D\u5E93\u672A\u627E\u5230\u6B64\u9ED8\u8BA4\u7B14\u8BB0", "Source note missing in this vault")
          );
        if (s.sourceMode === "all")
          lines.push(
            t2("\u5C06\u7D22\u5F15\u5168\u5E93\u4E2D\u672A\u6392\u9664\u7684\u7B14\u8BB0", "Indexes all non-blocked notes")
          );
        review(
          p,
          t2("\u5BFC\u5165\u9884\u89C8", "Review import"),
          desired ? t2(
            "\u5C06\u66FF\u6362\u8BBE\u7F6E\u548C\u5168\u90E8\u4E2A\u4EBA\u6570\u636E\u3002",
            "Replaces preferences and personal data."
          ) : t2(
            "\u4EC5\u66FF\u6362\u8BBE\u7F6E\u4E0E\u65B9\u6848\uFF0C\u4FDD\u7559\u672C\u5E93\u7684\u7D20\u6750\u3001\u8BB0\u5F55\u4E0E\u8FDB\u5EA6\u3002",
            "Replace settings and profiles. Keep this vault\u2019s local data."
          ),
          lines,
          t2("\u5907\u4EFD\u5E76\u5BFC\u5165", "Back up & import"),
          async () => {
            const next = read();
            config2.validTriggers(next, p.otherSettings());
            await p.replaceConfig(next, true);
            tab.display();
            new Notice2(t2("\u5BFC\u5165\u5B8C\u6210", "Imported"));
          },
          desired
        );
      }
      const file = d.createEl("input", { attr: { type: "file", accept: ".json" } });
      file.hidden = true;
      file.onchange = async () => {
        try {
          if (file.files[0]) preview(await file.files[0].text());
        } catch (e) {
          new Notice2(e.message);
        } finally {
          file.value = "";
        }
      };
      const bottom = bar(d);
      button(bottom, t2("\u5BFC\u5165 JSON", "Import JSON"), () => file.click(), "upload");
      const list = d.createDiv();
      button(
        bottom,
        t2("\u67E5\u770B\u81EA\u52A8\u5907\u4EFD", "View backups"),
        async () => {
          const dir = p.manifest.dir + "/backups", a = p.app.vault.adapter;
          try {
            const names = await a.exists(dir) ? (await a.list(dir)).files.filter((f) => f.endsWith(".json")).sort().reverse() : [];
            pages(
              list,
              names,
              (f) => button(
                list,
                f.split("/").at(-1),
                async () => {
                  try {
                    preview(await a.read(f));
                  } catch (e) {
                    new Notice2(e.message);
                  }
                },
                "history",
                "ns-link"
              )
            );
          } catch (e) {
            new Notice2(e.message);
          }
        },
        "history",
        "ns-link"
      );
    }
    module2.exports = {
      drawRules,
      drawTags,
      drawLocal,
      review,
      select,
      search,
      check,
      pages,
      draw,
      welcome,
      configPanel,
      previewList
    };
  }
});

// src/scope-picker.js
var require_scope_picker = __commonJS({
  "src/scope-picker.js"(exports2, module2) {
    var { profileTargets } = require_profiles();
    var lower = (s) => s.trim().normalize("NFKC").toLowerCase();
    var keyOf = ({ file, group }) => JSON.stringify([file, group || ""]);
    function writeScopes(p, items) {
      delete p.file;
      delete p.group;
      delete p.extraScopes;
      if (!items.length) return;
      p.file = items[0].file;
      if (p.source === "group") p.group = items[0].group;
      if (items.length > 1) p.extraScopes = items.slice(1);
    }
    function pickerModel(p, paths, headings) {
      const groups = p.source === "group";
      const notes = /* @__PURE__ */ new Map();
      const selected = /* @__PURE__ */ new Map();
      const known = /* @__PURE__ */ new Map();
      function add(file, group, aliases = [], missing = false) {
        const target = groups ? { file, group } : { file };
        const id = keyOf(target);
        if (!notes.has(file))
          notes.set(file, { file, path: lower(file), items: [] });
        let row = known.get(id);
        if (!row) {
          row = { id, target, missing, terms: /* @__PURE__ */ new Set() };
          known.set(id, row);
          notes.get(file).items.push(row);
        }
        if (group) {
          row.terms.add(lower(group));
          for (const alias of aliases) row.terms.add(lower(alias));
        }
        return row;
      }
      const enabled2 = new Set(paths);
      if (groups) {
        for (const h of headings)
          if (enabled2.has(h.source.path) && h.path.length)
            add(h.source.path, h.path.join("/"), h.aliases);
      } else for (const file of enabled2) add(file);
      for (const target of profileTargets(p)) {
        if (!target.file || groups && !target.group) continue;
        const id = keyOf(groups ? target : { file: target.file });
        const item = known.get(id) || add(target.file, groups ? target.group : void 0, [], true);
        selected.set(item.id, item.target);
      }
      const sorted = [...notes.values()].sort(
        (a, b) => a.file.localeCompare(b.file)
      );
      function filter(group = "", file = "", only = false) {
        const q = lower(group), path = lower(file);
        const result = [];
        for (const note of sorted) {
          if (path && !note.path.includes(path)) continue;
          const items = note.items.filter((row) => {
            if ((only || row.missing) && !selected.has(row.id)) return false;
            return !q || [...row.terms].some((term) => term.includes(q));
          });
          if (items.length) result.push({ file: note.file, items });
        }
        return result;
      }
      function toggle(items, checked) {
        for (const row of items) {
          if (!checked) selected.delete(row.id);
          else if (!row.missing) selected.set(row.id, row.target);
        }
        writeScopes(p, [...selected.values()]);
      }
      return { filter, toggle, selected, groups };
    }
    function mountScopes(el, plugin, p, changed) {
      const { t: t2 } = require_language();
      const { search, check, pages } = require_manager();
      const model = pickerModel(
        p,
        [...plugin.sources.keys()].map((f) => f.path),
        plugin.index.headings
      );
      const { groups, selected } = model;
      const panel = el.createDiv({ cls: "ns-profile-scopes" });
      const fields = panel.createDiv({ cls: "ns-scope-filters" });
      const group = groups && search(
        fields,
        t2("\u641C\u7D22\u5206\u7EC4\u540D\u3001\u522B\u540D\u6216\u5C42\u7EA7", "Find a group, alias or hierarchy")
      );
      const file = search(
        fields,
        groups ? t2("\u7B5B\u9009\u6765\u6E90\u7B14\u8BB0\u6216\u8DEF\u5F84", "Filter notes or paths") : t2("\u641C\u7D22\u7B14\u8BB0\u6216\u8DEF\u5F84", "Search notes or paths")
      );
      const tools = panel.createDiv({ cls: "ns-scope-tools" });
      const all = check(tools, t2("\u5168\u9009\u7B5B\u9009\u7ED3\u679C", "Select all matches"));
      const only = check(tools, t2("\u53EA\u770B\u5DF2\u9009", "Selected only"));
      const status = tools.createSpan({ attr: { "aria-live": "polite" } });
      const list = panel.createDiv({ cls: "ns-scope-list" });
      if (groups)
        panel.createDiv({
          cls: "ns-help",
          text: t2(
            "\u52FE\u9009\u7B14\u8BB0\u53EA\u9009\u4E2D\u5339\u914D\u7684\u5206\u7EC4\uFF0C\u5C55\u5F00\u53EF\u5355\u9009\u3002\u641C\u7D22\u7D20\u6750\u65F6\u5305\u542B\u5B50\u5206\u7EC4\u3002",
            "Check a note for its matching groups or expand to pick individually. Results include subgroups."
          )
        });
      const expanded = /* @__PURE__ */ new Set();
      let rows, items;
      const syncBox = (input, set) => {
        let count = 0;
        for (const row of set) if (selected.has(row.id)) count++;
        input.checked = count > 0 && count === set.length;
        input.indeterminate = count > 0 && count < set.length;
        input.disabled = !set.length;
        if (input.disclosure) {
          const arrow = input.disclosure.getAttribute("aria-expanded") === "true" ? " \u25B4" : " \u25BE";
          input.disclosure.setText(count + " / " + set.length + arrow);
        }
      };
      function sync() {
        syncBox(all, items);
        status.setText(
          t2(
            "\u5339\u914D " + rows.length + " \u7BC7 \xB7 \u5DF2\u9009 " + selected.size + (groups ? " \u7EC4" : " \u7BC7"),
            rows.length + " notes \xB7 " + selected.size + (groups ? " groups selected" : " selected")
          )
        );
        for (const input of list.querySelectorAll("input"))
          syncBox(input, input.scopeRows);
      }
      function apply(set, value) {
        model.toggle(set, value);
        if (only.checked || set.some((row) => row.missing)) {
          const y = list.scrollTop;
          const focusIndex = [...list.querySelectorAll("input")].indexOf(
            list.ownerDocument.activeElement
          );
          render();
          list.scrollTop = y;
          if (focusIndex >= 0) {
            const inputs = list.querySelectorAll("input");
            (inputs[Math.min(focusIndex, inputs.length - 1)] || only).focus();
          }
        } else sync();
        changed();
      }
      function box(el2, label, set) {
        const input = check(el2, label);
        input.scopeRows = set;
        syncBox(input, set);
        input.onchange = () => apply(set, input.checked);
        if (set.some((row) => row.missing))
          input.parentElement.createSpan({
            cls: "ns-unavailable",
            text: t2("\u4E0D\u53EF\u7528\uFF0C\u8BF7\u79FB\u9664", "Unavailable \u2014 remove")
          });
        return input;
      }
      function render() {
        rows = model.filter(group?.value || "", file.value, only.checked);
        items = rows.flatMap((r) => r.items);
        pages(list, rows, ({ file: file2, items: items2 }) => {
          const card = list.createDiv({ cls: "ns-scope-note" });
          const head = card.createDiv({ cls: "ns-scope-head" });
          const input = box(head, file2, items2);
          if (!groups) return;
          const caption = items2.slice(0, 2).map((r) => r.target.group);
          input.parentElement.querySelector("span").createSpan({
            cls: "ns-scope-caption",
            text: caption.join(" \xB7 ") + (items2.length > 2 ? " \u2026" : "")
          });
          if (items2.length === 1) return;
          const more = head.createEl("button", {
            cls: "clickable-icon",
            attr: {
              type: "button",
              "aria-label": t2("\u67E5\u770B\u5206\u7EC4 ", "Show groups ") + file2
            }
          });
          input.disclosure = more;
          const sub = card.createDiv({ cls: "ns-scope-children" });
          const draw = () => {
            const open = expanded.has(file2);
            sub.hidden = !open;
            more.setAttribute("aria-expanded", String(open));
            syncBox(input, items2);
            if (open && !sub.firstChild)
              pages(sub, items2, (r) => box(sub, r.target.group, [r]));
          };
          more.onclick = () => {
            if (expanded.has(file2)) expanded.delete(file2);
            else expanded.add(file2);
            draw();
          };
          draw();
        });
        list.scrollTop = 0;
        sync();
      }
      all.onchange = () => apply(items, all.checked);
      only.onchange = render;
      file.oninput = render;
      if (group) group.oninput = render;
      render();
    }
    module2.exports = { pickerModel, writeScopes, mountScopes };
  }
});

// src/profile-ui.js
var require_profile_ui = __commonJS({
  "src/profile-ui.js"(exports2, module2) {
    var { mountScopes, writeScopes } = require_scope_picker();
    var { keyGroups, keyCaption, keyMessage } = require_conflicts();
    var { shortcutButton, describeShortcut } = require_hotkeys();
    var { starts } = require_triggers();
    var { Modal, Setting, Notice: Notice2, FuzzySuggestModal } = require("obsidian");
    var {
      profiles: profiles2,
      builtin,
      keysFor,
      keyError,
      sourceIndex,
      profileTargets,
      baseKeys
    } = require_profiles();
    var { t: t2 } = require_language();
    var { section, button, icon, keys, preview } = require_settings_view();
    var sorts = () => ({
      smart: t2("\u667A\u80FD\u6392\u5E8F", "Smart"),
      recent: t2("\u6700\u8FD1\u4F7F\u7528", "Recent"),
      frequent: t2("\u4F7F\u7528\u9891\u7387", "Frequency"),
      original: t2("\u7B14\u8BB0\u539F\u5E8F", "Original"),
      fixed: t2("\u56FA\u5B9A\u952E\u4F4D", "Fixed slots")
    });
    function title(p) {
      return p.name || (p.id === "browse" ? t2("\u5206\u7EC4\u6D4F\u89C8", "Groups") : t2("\u65E5\u5E38\u641C\u7D22", "Search"));
    }
    function choose(el, name, opts, val, fn) {
      return new Setting(el).setName(name).addDropdown((d) => {
        for (const [key, label] of Object.entries(opts)) d.addOption(key, label);
        d.setValue(val).onChange(fn);
      });
    }
    function edit(el, name, val, fn, hint = "", trim = true) {
      return new Setting(el).setName(name).addText(
        (b) => b.setValue(String(val ?? "")).setPlaceholder(hint).onChange((v) => fn(trim ? v.trim() : v))
      );
    }
    function keyFields(el, keys2) {
      const labels = {
        toggle: t2("\u5207\u6362\u641C\u7D22\u4E0E\u9009\u62E9", "Switch mode"),
        next: t2("\u4E0B\u4E00\u6761", "Next"),
        prev: t2("\u4E0A\u4E00\u6761", "Previous"),
        accept: t2("\u786E\u8BA4", "Accept"),
        edit: t2("\u7F16\u8F91", "Edit"),
        back: t2("\u4E0A\u4E00\u7EA7", "Parent"),
        open: t2("\u8FDB\u5165\u5206\u7EC4", "Open group"),
        direct: t2("\u76F4\u9009\u952E\uFF08\u4F9D\u6B21\u586B\u5199\uFF09", "Direct keys in order")
      };
      el.createEl("p", {
        text: t2(
          "\u9009\u62E9\u6A21\u5F0F\u4E0B\u6BCF\u9879\u586B\u4E00\u4E2A\u5B57\u7B26\u6216 Tab\u3002\u7559\u7A7A\u505C\u7528\u3002\u65B9\u5411\u952E\u548C\u539F\u786E\u8BA4\u952E\u4ECD\u6709\u6548\u3002",
          "One character or Tab for each action. Blank disables it. Arrow keys and normal confirmation still work."
        )
      });
      const grid = el.createDiv({ cls: "ns-keyfields" });
      const warning = el.createDiv({ cls: "ns-error", attr: { role: "status" } });
      const controls = /* @__PURE__ */ new Map();
      const check = () => {
        const e = keyError(keys2);
        warning.hidden = !e;
        for (const input of controls.values())
          input.removeAttribute("aria-invalid");
        if (Object.values(keys2).some((v) => v?.includes(" "))) {
          warning.setText(
            t2(
              "\u7A7A\u683C\u7528\u4E8E\u786E\u8BA4\u6216\u8F93\u5165\u7A7A\u683C\uFF0C\u4E0D\u80FD\u4F5C\u4E3A\u76F4\u9009\u6216\u9009\u62E9\u6309\u952E\u3002\u8BF7\u5728\u300C\u5019\u9009\u786E\u8BA4\u952E\u300D\u8C03\u6574\u3002",
              "Space is reserved for confirmation or typing. Change Accept suggestion instead."
            )
          );
          return;
        }
        if (e === "duplicate") {
          warning.empty();
          for (const group of keyGroups(keys2)) {
            const row = warning.createDiv({ cls: "ns-key-clash" });
            row.createEl("kbd", { text: group[0].key });
            for (const hit of group) {
              const input = controls.get(hit.field);
              input.setAttribute("aria-invalid", "true");
              const b = row.createEl("button", {
                text: keyCaption(hit, t2),
                attr: { type: "button" }
              });
              b.onclick = () => {
                input.focus();
                if (hit.field === "direct")
                  input.setSelectionRange(hit.index, hit.index + 1);
                else input.select();
              };
            }
          }
          return;
        }
        warning.setText(
          e ? t2(
            "\u6BCF\u9879\u7528\u5355\u4E2A\u5B57\u7B26\u6216 Tab\uFF0C\u76F4\u9009\u952E\u6700\u591A 26 \u4E2A\u3002",
            "Use one character or Tab, up to 26 direct keys."
          ) : ""
        );
      };
      for (const [k, label] of Object.entries(labels)) {
        const row = edit(
          grid,
          label,
          keys2[k],
          (v) => {
            keys2[k] = v;
            check();
          },
          "",
          false
        );
        const input = row.settingEl.querySelector("input");
        controls.set(k, input);
        input.setAttribute("aria-label", label);
        if (k === "direct") row.settingEl.addClass("ns-wide");
      }
      check();
    }
    function warnKeys(keys2) {
      const error = keyError(keys2);
      if (error)
        new Notice2(
          error === "duplicate" ? keyMessage(keys2, t2) || t2(
            "\u6309\u952E\u91CD\u590D\uFF0C\u8BF7\u4E3A\u4E0D\u540C\u64CD\u4F5C\u5206\u914D\u4E0D\u540C\u6309\u952E",
            "Each key may have only one action"
          ) : t2(
            "\u6BCF\u9879\u7528\u4E00\u4E2A\u5B57\u7B26\u6216 Tab\uFF0C\u76F4\u9009\u952E\u6700\u591A 26 \u4E2A",
            "Use one character or Tab and at most 26 direct keys"
          )
        );
      return !!error;
    }
    function details(el, label, open = false) {
      const d = el.createEl("details", { cls: "ns-details" });
      d.open = open;
      d.createEl("summary", { text: label });
      return d;
    }
    var SlotPicker = class extends FuzzySuggestModal {
      constructor(app, list, cb) {
        super(app);
        this.list = list;
        this.cb = cb;
        this.setPlaceholder(t2("\u641C\u7D22\u7D20\u6750\u6216\u522B\u540D", "Find a snippet or alias"));
      }
      getItems() {
        return this.list;
      }
      getItemText(e) {
        return [e.alias, e.body, e.source.path, e.path.join("/")].filter(Boolean).join("  \xB7  ");
      }
      onChooseItem(e) {
        this.cb(e);
      }
    };
    var ProfileModal = class extends Modal {
      constructor(tab, data, global = false) {
        super(tab.app);
        this.tab = tab;
        this.plugin = tab.plugin;
        this.global = global;
        this.p = JSON.parse(JSON.stringify(data));
        this.scopeDrafts = /* @__PURE__ */ new Map();
        this.advanced = false;
      }
      onOpen() {
        this.modalEl.addClass("ns-profile");
        this.setTitle(
          this.global ? t2("\u901A\u7528\u9009\u62E9\u6309\u952E", "Selection keys") : title(this.p)
        );
        this.draw();
      }
      draw() {
        const el = this.contentEl, p = this.p, s = this.plugin.settings, core = builtin.includes(p.id);
        el.empty();
        const redraw = () => {
          this.advanced = !!el.querySelector("details[open]");
          this.draw();
        };
        if (this.global) {
          keyFields(el, p);
          this.footer();
          return;
        }
        this.summary = el.createDiv({ cls: "ns-flow" });
        el.oninput = (event) => {
          if (!event.target.closest(".ns-profile-scopes"))
            queueMicrotask(() => this.refreshSummary());
        };
        this.refreshSlots = null;
        this.refreshSummary();
        if (!core) {
          edit(el, t2("\u65B9\u6848\u540D\u79F0", "Name"), p.name, (v) => p.name = v);
          edit(
            el,
            t2("\u89E6\u53D1\u5B57\u7B26", "Trigger"),
            p.trigger,
            (v) => p.trigger = v,
            t2("\u7559\u7A7A\u4EC5\u7528\u547D\u4EE4\u6216\u5FEB\u6377\u952E", "Blank for command only")
          ).setDesc(
            t2(
              "\u4FDD\u5B58\u540E\u5728\u65B9\u6848\u65C1\u8BBE\u7F6E\u5FEB\u6377\u952E\u3002",
              "After saving, use Set hotkey beside the profile."
            )
          );
          choose(
            el,
            t2("\u7D20\u6750\u6765\u6E90", "Source"),
            {
              all: t2("\u5168\u90E8\u5DF2\u542F\u7528\u6765\u6E90", "All enabled sources"),
              default: t2("\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0", "Default note"),
              file: t2("\u6307\u5B9A\u6765\u6E90\u7B14\u8BB0", "Selected notes"),
              group: t2("\u6307\u5B9A\u5206\u7EC4", "Selected groups"),
              local: t2("\u4EC5\u672C\u7BC7", "This note only")
            },
            p.source,
            (v) => {
              this.scopeDrafts.set(
                p.source,
                profileTargets(p).filter((x) => x.file).map(({ file, group }) => ({ file, group }))
              );
              p.source = v;
              writeScopes(p, this.scopeDrafts.get(v) || []);
              p.slots = [];
              redraw();
            }
          );
          if (["file", "group"].includes(p.source))
            mountScopes(el, this.plugin, p, () => {
              this.refreshSummary();
              this.refreshSlots?.();
            });
        }
        const orders = sorts();
        if (core || p.source === "local") delete orders.fixed;
        if (!orders[p.sort]) p.sort = "smart";
        choose(el, t2("\u6392\u5E8F", "Sort by"), orders, p.sort, (v) => {
          p.sort = v;
          redraw();
        });
        choose(
          el,
          t2("\u6253\u5F00\u540E", "Start in"),
          {
            search: t2("\u76F4\u63A5\u8F93\u5165\u641C\u7D22\u8BCD", "Search"),
            pick: t2("\u9009\u62E9\u6A21\u5F0F", "Selection mode")
          },
          p.mode || "search",
          (v) => p.mode = v
        );
        const adv = details(
          el,
          t2("\u66F4\u591A\u8BBE\u7F6E\u4E0E\u72EC\u7ACB\u6309\u952E", "More options and keys"),
          this.advanced
        );
        edit(
          adv,
          t2("\u6700\u591A\u663E\u793A\u6761\u6570\uFF080 \u4E0D\u9650\uFF09", "Maximum results (0 for all)"),
          p.limit || 0,
          (v) => p.limit = Number(v)
        );
        new Setting(adv).setName(t2("\u6CBF\u7528\u901A\u7528\u6309\u952E", "Inherit selection keys")).addToggle(
          (x) => x.setValue(!p.keys).onChange((v) => {
            p.keys = v ? void 0 : keysFor(s, p);
            redraw();
          })
        );
        if (p.keys) keyFields(adv, p.keys);
        if (p.sort === "fixed") {
          const block = el.createDiv({ cls: "ns-slots" });
          el.insertBefore(block, adv);
          this.refreshSlots = () => {
            block.empty();
            const list = sourceIndex(this.plugin.index, [], p, s).entries;
            const specs = keysFor(s, p).direct;
            p.slots ??= [];
            if (!list.length) {
              block.createEl("p", {
                text: t2(
                  p.source === "group" ? "\u5148\u9009\u62E9\u4E0A\u65B9\u7684\u6765\u6E90\u4E0E\u5206\u7EC4\u3002\u9700\u8981\u81F3\u5C11\u4E00\u6761\u53EF\u7ED1\u5B9A\u7D20\u6750\u3002" : "\u5F53\u524D\u6765\u6E90\u6CA1\u6709\u53EF\u7ED1\u5B9A\u7684\u7D20\u6750\u3002\u8BF7\u66F4\u6362\u6765\u6E90\u6216\u5148\u6536\u5F55\u7D20\u6750\u3002",
                  "Choose a source with at least one snippet. For a group, select both note and group."
                )
              });
              return;
            }
            const top = section(block, t2("\u7ED1\u5B9A\u7D20\u6750", "Bind snippets"));
            button(
              top,
              t2(
                p.source === "group" ? "\u6309\u5206\u7EC4\u987A\u5E8F\u586B\u7A7A\u4F4D" : "\u6309\u7B14\u8BB0\u987A\u5E8F\u586B\u7A7A\u4F4D",
                "Fill empty slots"
              ),
              () => {
                const used = new Set(p.slots.filter(Boolean));
                const free = list.filter((e) => !used.has(e.key));
                for (let i = 0; i < specs.length && free.length; i++)
                  if (!p.slots[i]) p.slots[i] = free.shift().key;
                redraw();
              },
              "list-plus",
              "ns-link"
            );
            block.createDiv({
              cls: "ns-help",
              text: t2(
                "\u70B9\u952E\u4F4D\u9009\u7D20\u6750\uFF0C\xD7 \u53EA\u89E3\u9664\u7ED1\u5B9A\u3002\u4FDD\u5B58\u540E\u751F\u6548\u3002",
                "Click a slot to choose a snippet. \xD7 unbinds it. Save to apply."
              )
            });
            const grid = block.createDiv({ cls: "ns-matrix" });
            for (const [i, key] of Array.from(specs).entries()) {
              const entry = list.find((x) => x.key === p.slots[i]);
              const cell = grid.createDiv({ cls: "ns-cell" });
              const assign = button(
                cell,
                "",
                () => new SlotPicker(this.app, list, (x) => {
                  p.slots[i] = x.key;
                  redraw();
                }).open()
              );
              keys(assign, [key.toUpperCase()]);
              const val = assign.createSpan();
              if (entry) {
                assign.title = entry.body;
                preview(val, entry);
              } else if (p.slots[i]) val.setText(t2("\u91CD\u65B0\u7ED1\u5B9A", "Reassign"));
              else {
                icon(val, "plus");
                assign.classList.add("is-empty");
              }
              assign.setAttribute(
                "aria-label",
                key.toUpperCase() + " \xB7 " + (entry?.alias || entry?.body || t2("\u7ED1\u5B9A", "Assign"))
              );
              if (p.slots[i]) {
                const unbind = button(
                  cell,
                  "",
                  () => {
                    p.slots[i] = null;
                    redraw();
                  },
                  "x",
                  "ns-icon-btn"
                );
                unbind.setAttribute("aria-label", t2("\u89E3\u7ED1 ", "Clear ") + key);
              }
            }
            const refresh = button(
              block,
              t2("\u6309\u952E\u6709\u53D8\u5316\uFF0C\u5237\u65B0\u9762\u677F", "Refresh changed keys"),
              redraw,
              "refresh-cw",
              "ns-link"
            );
            refresh.hidden = true;
            adv.oninput = () => queueMicrotask(() => {
              refresh.hidden = keysFor(s, p).direct === specs;
            });
          };
          this.refreshSlots();
        }
        this.footer();
      }
      refreshSummary() {
        const el = this.summary, p = this.p;
        el.empty();
        const first = p.trigger && this.plugin.settings.characterTriggers ? p.trigger : t2("\u547D\u4EE4", "Command");
        keys(el, [first]);
        icon(el, "arrow-right");
        el.createSpan({
          text: p.extraScopes?.length ? String(p.extraScopes.length + 1) + (p.source === "group" ? t2(" \u4E2A\u5206\u7EC4", " groups") : t2(" \u7BC7\u7B14\u8BB0", " notes")) : p.source === "quick" ? t2("\u9ED8\u8BA4\u4E0E\u4E34\u65F6\u7D20\u6750", "Default + local") : p.source === "group" ? p.group || t2("\u6307\u5B9A\u5206\u7EC4", "Group") : p.source === "local" ? t2("\u672C\u7BC7", "This note") : p.source === "file" ? p.file || t2("\u6765\u6E90\u7B14\u8BB0", "Source note") : p.source === "default" ? t2("\u9ED8\u8BA4\u7B14\u8BB0", "Default note") : p.id === "browse" ? t2("\u5206\u7EC4", "Groups") : t2("\u5168\u90E8\u7D20\u6750", "All snippets")
        });
        icon(el, "arrow-right");
        el.createSpan({
          text: p.mode === "pick" ? t2("\u6309\u952E\u9009\u62E9", "Select by key") : t2("\u8F93\u5165\u641C\u7D22\u8BCD", "Type to search")
        });
        const desc = {
          smart: t2(
            "\u5E38\u7528\u9879\u9760\u524D\uFF0C\u7CBE\u786E\u522B\u540D\u4F18\u5148\u3002",
            "Frequently used first, exact aliases first when searching."
          ),
          original: t2(
            "\u4FDD\u7559\u7D20\u6750\u5728\u7B14\u8BB0\u4E2D\u7684\u6392\u5217\u987A\u5E8F\u3002",
            "Keep the order of the source note."
          ),
          recent: t2("\u521A\u63D2\u5165\u7684\u7D20\u6750\u9760\u524D\u3002", "Latest insertions appear first."),
          frequent: t2("\u6309\u6210\u529F\u63D2\u5165\u7684\u6B21\u6570\u6392\u5217\u3002", "Rank by insertion count."),
          fixed: t2(
            "\u6BCF\u4E2A\u952E\u4F4D\u5BF9\u5E94\u56FA\u5B9A\u7D20\u6750\uFF0C\u4E0D\u968F\u4F7F\u7528\u6B21\u6570\u6539\u53D8\u3002",
            "Bindings stay put as usage changes."
          )
        };
        el.createDiv({ cls: "ns-help", text: desc[p.sort] });
      }
      footer() {
        new Setting(this.contentEl).setClass("ns-profile-footer").addButton(
          (b) => b.setButtonText(t2("\u53D6\u6D88", "Cancel")).onClick(() => this.close())
        ).addButton(
          (b) => b.setCta().setButtonText(t2("\u4FDD\u5B58", "Save")).onClick(() => this.save())
        );
      }
      async save() {
        const p = this.p, s = {
          ...this.plugin.settings,
          profiles: [...this.plugin.settings.profiles]
        };
        if (this.global) {
          if (warnKeys(p)) return;
          s.keys = p;
        } else {
          if (warnKeys(keysFor(s, p))) return;
          if (!Number.isInteger(p.limit ?? 0) || (p.limit ?? 0) < 0)
            return new Notice2(
              t2("\u5019\u9009\u6570\u987B\u4E3A\u975E\u8D1F\u6574\u6570", "Use a nonnegative integer limit")
            );
          if (builtin.includes(p.id)) {
            const { id, trigger, ...opts } = p;
            if (opts.source === "quick") delete opts.source;
            s[id === "search" ? "primary" : "browser"] = opts;
          } else {
            if (!p.name || s.profiles.some((x) => x.name === p.name && x.id !== p.id))
              return new Notice2(t2("\u8BF7\u8F93\u5165\u552F\u4E00\u7684\u65B9\u6848\u540D", "Choose a unique name"));
            if (/\s/.test(p.trigger))
              return new Notice2(t2("\u89E6\u53D1\u7B26\u4E0D\u80FD\u542B\u7A7A\u683C", "No whitespace in triggers"));
            if (["file", "group"].includes(p.source)) {
              const files = new Set(
                [...this.plugin.sources.keys()].map((f) => f.path)
              );
              const available = p.source === "group" ? new Set(
                this.plugin.index.headings.map(
                  (h) => JSON.stringify([h.source.path, h.path.join("/")])
                )
              ) : null;
              if (!p.file || p.source === "group" && !p.group)
                return new Notice2(t2("\u8BF7\u81F3\u5C11\u52FE\u9009\u4E00\u9879", "Select at least one match"));
              const seen = /* @__PURE__ */ new Set();
              for (const target of profileTargets(p)) {
                if (!files.has(target.file))
                  return new Notice2(
                    t2("\u8BF7\u9009\u62E9\u5DF2\u542F\u7528\u7684\u6765\u6E90\u7B14\u8BB0", "Choose an enabled source")
                  );
                const id = JSON.stringify([
                  target.file,
                  p.source === "group" ? target.group : ""
                ]);
                if (available && !available.has(id))
                  return new Notice2(
                    t2(
                      "\u8BF7\u5728\u300C\u53EA\u770B\u5DF2\u9009\u300D\u4E2D\u79FB\u9664\u4E0D\u53EF\u7528\u7684\u5206\u7EC4",
                      "Remove unavailable groups under Selected only"
                    )
                  );
                if (seen.has(id))
                  return new Notice2(
                    t2("\u8BF7\u79FB\u9664\u91CD\u590D\u7684\u8303\u56F4", "Remove the duplicate scope")
                  );
                seen.add(id);
              }
            }
            if (p.sort === "fixed" && (!keysFor(s, p).direct || !p.slots.slice(0, keysFor(s, p).direct.length).some(Boolean)))
              return new Notice2(
                t2("\u8BF7\u81F3\u5C11\u7ED1\u5B9A\u4E00\u4E2A\u76F4\u9009\u952E", "Assign at least one direct key")
              );
            const draft = {
              ...s,
              profiles: s.profiles.some((x) => x.id === p.id) ? s.profiles.map((x) => x.id === p.id ? p : x) : [...s.profiles, p]
            };
            if (require_resolve().editConflict(this.tab, draft, () => this.close()))
              return;
            if (p.trigger && profiles2(s).some(
              (x) => x.id !== p.id && x.trigger && (starts(x.trigger, p.trigger, s.dualTriggers) || starts(p.trigger, x.trigger, s.dualTriggers))
            ))
              new Notice2(
                t2(
                  "\u5B58\u5728\u5171\u540C\u524D\u7F00\uFF0C\u5B8C\u6574\u8F93\u5165\u65F6\u4F18\u5148\u4F7F\u7528\u8F83\u957F\u7684\u89E6\u53D1\u7B26",
                  "Shared prefix. The longest matching trigger takes precedence."
                )
              );
            const i = s.profiles.findIndex((x) => x.id === p.id);
            if (i < 0) s.profiles.push(p);
            else s.profiles[i] = p;
          }
        }
        if (await update(this.tab, s)) this.close();
      }
      onClose() {
        this.contentEl.empty();
      }
    };
    async function update(tab, next) {
      try {
        await tab.plugin.replaceConfig(next);
      } catch (error) {
        new Notice2(error.message);
        tab.display();
        return false;
      }
      tab.display();
      return true;
    }
    function presetList() {
      return [
        [t2("\u81EA\u5B9A\u4E49", "Custom"), "all", "smart", "search"],
        [t2("\u672C\u7BC7\u901F\u9009", "This note"), "local", "recent", "pick"],
        [t2("\u56FA\u5B9A\u6536\u85CF", "Favorites"), "all", "fixed", "pick"],
        [t2("\u6700\u8FD1\u4F7F\u7528", "Recently used"), "all", "recent", "pick"],
        [t2("\u4F7F\u7528\u9891\u7387", "Most used"), "all", "frequent", "pick"],
        [t2("\u6307\u5B9A\u5206\u7EC4", "Group"), "group", "original", "search"],
        [t2("\u6570\u5B66\u7B26\u53F7\u9762\u677F", "Symbols"), "group", "fixed", "pick"]
      ];
    }
    function profileSettings(tab, el) {
      const plugin = tab.plugin, s = plugin.settings;
      const top = section(el, t2("\u6211\u7684\u65B9\u6848", "My profiles"));
      const presets = presetList();
      function create(i) {
        const [name, source, sort, mode] = presets[i];
        const draft = {
          id: crypto.randomUUID(),
          name,
          source,
          sort,
          mode,
          trigger: "",
          enabled: true
        };
        if (i === 6) draft.keys = { ...baseKeys, direct: "asdfghjkl" };
        new ProfileModal(tab, draft).open();
      }
      button(
        top,
        t2("\u81EA\u5B9A\u4E49\u65B9\u6848", "Custom profile"),
        () => create(0),
        "plus",
        "mod-cta"
      );
      const group = el.createDiv({ cls: "ns-existing" });
      for (const p of [...profiles2(s).slice(0, 2), ...s.profiles]) {
        const core = builtin.includes(p.id);
        const cmd = p.id === "search" ? "search-snippets" : p.id === "browse" ? "browse-snippet-headings" : "profile-" + p.id;
        const row = new Setting(group).setName(title(p)).setDesc(
          [
            sorts()[p.sort],
            p.mode === "pick" ? t2("\u6253\u5F00\u5373\u9009", "Select first") : t2("\u6253\u5F00\u540E\u641C\u7D22", "Type to search")
          ].join("  \xB7  ")
        );
        const badge = row.settingEl.createDiv({ cls: "ns-badge" });
        row.settingEl.prepend(badge);
        keys(badge, [
          p.trigger && s.characterTriggers ? p.trigger : t2("\u547D\u4EE4", "Command")
        ]);
        if (!core)
          row.addToggle(
            (b) => b.setValue(p.enabled !== false).onChange((v) => {
              void update(tab, {
                ...s,
                profiles: s.profiles.map(
                  (item) => item.id === p.id ? { ...item, enabled: v } : item
                )
              });
            })
          );
        row.addButton(
          (b) => b.setButtonText(t2("\u7F16\u8F91", "Edit")).onClick(() => new ProfileModal(tab, p).open())
        );
        row.addExtraButton(
          (b) => b.setIcon("copy").setTooltip(t2("\u590D\u5236\u65B9\u6848", "Duplicate")).onClick(
            () => new ProfileModal(tab, {
              ...p,
              id: crypto.randomUUID(),
              name: title(p) + " 2",
              enabled: true,
              trigger: ""
            }).open()
          )
        );
        if (!core)
          row.addExtraButton(
            (b) => b.setIcon("trash").setTooltip(t2("\u5220\u9664\u65B9\u6848\uFF0C\u4E0D\u5220\u9664\u7D20\u6750", "Remove profile only")).onClick(() => {
              const { captions } = describeShortcut(plugin, cmd);
              if (!row.settingEl.hasClass("ns-confirm")) {
                row.settingEl.addClass("ns-confirm");
                row.setDesc(
                  t2(
                    "\u518D\u70B9\u4E00\u6B21\u5220\u9664\u6B64\u65B9\u6848\uFF0C\u7D20\u6750\u4F1A\u4FDD\u7559",
                    "Click again to remove this profile only"
                  ) + (captions.length ? t2(
                    "\u3002\u5220\u9664\u540E\u53EF\u5728\u300C\u6309\u952E\u4E0E\u7F16\u8F91\u300D\u6E05\u7406\u5931\u6548\u5FEB\u6377\u952E ",
                    ". After deletion, review unused hotkeys in Controls: "
                  ) + captions.join(", ") : "")
                );
                return;
              }
              void update(tab, {
                ...s,
                profiles: s.profiles.filter((v) => v.id !== p.id)
              });
            })
          );
        if (!core && p.enabled !== false) shortcutButton(plugin, row, cmd);
      }
      section(
        el,
        t2("\u4ECE\u9884\u8BBE\u521B\u5EFA", "Start from a preset"),
        t2("\u9009\u62E9\u7528\u9014\uFF0C\u518D\u8BBE\u89E6\u53D1\u7B26\u6216\u5FEB\u6377\u952E", "Choose a use, then a trigger or hotkey")
      );
      const tiles = el.createDiv({ cls: "ns-presets" });
      const options = [
        [
          1,
          "file-text",
          t2("\u53EA\u770B\u672C\u7BC7\u6216\u672C\u767D\u677F\u7684\u7D20\u6750", "Note or canvas snippets only")
        ],
        [6, "sigma", t2("\u7ED9\u5206\u7EC4\u91CC\u7684\u7B26\u53F7\u7ED1\u5B9A\u5B57\u6BCD", "Assign letters to symbols")],
        [2, "pin", t2("\u8BA9\u6BCF\u4E2A\u952E\u59CB\u7EC8\u5BF9\u5E94\u540C\u4E00\u6761", "Keep favorite items in place")],
        [3, "history", t2("\u521A\u63D2\u5165\u8FC7\u7684\u6392\u5728\u524D\u9762", "Last inserted first")],
        [4, "chart-no-axes-column", t2("\u4F18\u5148\u663E\u793A\u5E38\u7528\u7D20\u6750", "Most inserted first")],
        [
          5,
          "folder-tree",
          t2(
            "\u9009\u62E9\u591A\u7BC7\u6765\u6E90\u4E2D\u7684\u5206\u7EC4\u53CA\u5B50\u5206\u7EC4",
            "Search groups and children across notes"
          )
        ]
      ];
      for (const [i, ico, desc] of options) {
        const b = button(tiles, "", () => create(i), ico);
        b.dataset.preset = String(i);
        const info = b.createSpan();
        info.createEl("strong", { text: presets[i][0] });
        info.createDiv({ cls: "ns-help", text: desc });
        icon(b, "plus");
      }
    }
    function usageSettings(tab, more) {
      const plugin = tab.plugin, s = plugin.settings;
      new Setting(more).setName(t2("\u901A\u7528\u9009\u62E9\u6309\u952E", "Selection keys")).setDesc(
        t2(
          "\u9009\u62E9\u6A21\u5F0F\u4E0B\u53EF\u7528\u5B57\u6BCD\u5BFC\u822A\u6216\u76F4\u63A5\u63D2\u5165\u3002\u6BCF\u5957\u65B9\u6848\u4E5F\u53EF\u5355\u72EC\u8BBE\u7F6E\u3002",
          "Navigate or insert with letters in selection mode. You can override keys per profile."
        )
      ).addButton(
        (b) => b.setButtonText(t2("\u81EA\u5B9A\u4E49", "Customize")).onClick(() => new ProfileModal(tab, keysFor(s), true).open())
      );
      new Setting(more).setName(t2("\u8BB0\u5F55\u4F7F\u7528\u60C5\u51B5", "Remember insertions")).setDesc(
        t2(
          "\u4EC5\u6210\u529F\u63D2\u5165\u65F6\u8BB0\u5F55\u6B21\u6570\u548C\u65F6\u95F4\uFF0C\u4F9B\u6392\u5E8F\u4F7F\u7528\u3002\u5173\u95ED\u540E\u505C\u6B62\u65B0\u589E\u8BB0\u5F55\u3002",
          "Counts and times successful insertions for ranking. Turn off to stop recording."
        )
      ).addToggle(
        (b) => b.setValue(s.track !== false).onChange((v) => tab.save("track", v))
      );
      new Setting(more).setName(t2("\u6E05\u7A7A\u4F7F\u7528\u8BB0\u5F55", "Clear usage history")).setDesc(
        t2("\u4FDD\u7559\u672C\u7BC7\u7D20\u6750\u548C\u56FA\u5B9A\u952E\u4F4D\u3002", "Preserves local snippets and bindings.")
      ).addButton((b) => {
        let armed = false;
        b.setButtonText(t2("\u6E05\u7A7A", "Clear")).onClick(() => {
          if (!armed) {
            armed = true;
            b.setButtonText(t2("\u786E\u8BA4\u6E05\u7A7A", "Confirm"));
            return;
          }
          void update(tab, {
            ...plugin.settings,
            library: { ...plugin.library, usage: {} }
          });
        });
      });
    }
    module2.exports = { profileSettings, usageSettings };
  }
});

// src/slot-plan.js
var require_slot_plan = __commonJS({
  "src/slot-plan.js"(exports2, module2) {
    var { keysFor, keyError, sourceIndex } = require_profiles();
    var { t: t2 } = require_language();
    function inventory(index, s) {
      const rows = [];
      for (const p of s.profiles) {
        if (p.sort !== "fixed" || !p.slots?.some(Boolean)) continue;
        const direct = keysFor(s, p).direct, wanted = new Set(p.slots), entries = /* @__PURE__ */ new Map();
        for (const e of sourceIndex(index, [], p, s).entries)
          if (wanted.has(e.key)) entries.set(e.key, entries.has(e.key) ? null : e);
        p.slots.forEach((key, i) => {
          if (!key) return;
          const entry = entries.get(key), letter = direct[i] || "";
          const name = entry ? [entry.alias, entry.body, entry.source.path].filter(Boolean).join(" \xB7 ") : entry === null ? t2("\u6709\u91CD\u590D\u9879", "Ambiguous") : p.source === "local" ? t2("\u4F9D\u8D56\u5F53\u524D\u7B14\u8BB0", "Note-specific") : t2("\u5F53\u524D\u6765\u6E90\u672A\u627E\u5230", "Unavailable in current scope");
          rows.push({
            id: p.id,
            i,
            key,
            letter,
            label: p.name + " \xB7 " + (letter || "#" + (i + 1)) + " \xB7 " + name,
            missing: !letter || !entry && p.source !== "local"
          });
        });
      }
      return rows;
    }
    function applyBatch(s, changes) {
      const next = { ...s, profiles: [...s.profiles] }, drafts = /* @__PURE__ */ new Map();
      for (const [r] of changes) {
        const pos = s.profiles.findIndex((p2) => p2.id === r.id), p = next.profiles[pos];
        if (!p || p.sort !== "fixed" || p.slots?.[r.i] !== r.key || (keysFor(s, p).direct[r.i] || "") !== r.letter)
          throw Error(t2("\u952E\u4F4D\u5DF2\u53D8\u52A8\uFF0C\u8BF7\u5237\u65B0", "Bindings changed. Refresh first."));
        if (!drafts.has(r.id)) {
          next.profiles[pos] = { ...p, slots: [...p.slots], keys: keysFor(s, p) };
          drafts.set(r.id, next.profiles[pos]);
        }
        drafts.get(r.id).slots[r.i] = null;
      }
      const existing = ([r, k]) => k !== null && drafts.get(r.id).keys.direct.toLowerCase().includes(k.toLowerCase());
      const ordered = [...changes].sort(
        (a, b) => Number(existing(b)) - Number(existing(a))
      );
      for (const [r, target] of ordered) {
        if (target === null) continue;
        const p = drafts.get(r.id), k = target.toLowerCase();
        if (!/^[a-z0-9]$/.test(k))
          throw Error(t2("\u8BF7\u8F93\u5165\u4E00\u4E2A\u5B57\u6BCD\u6216\u6570\u5B57", "Use a letter or digit."));
        let i = p.keys.direct.toLowerCase().indexOf(k);
        if (i < 0) {
          i = r.i;
          if (i >= p.keys.direct.length || p.slots[i]) i = p.keys.direct.length;
          if (p.slots[i]) throw Error(t2("\u76EE\u6807\u4F4D\u7F6E\u5DF2\u5360\u7528", "Occupied position"));
          p.keys.direct = p.keys.direct.slice(0, i) + k + p.keys.direct.slice(i + 1);
        }
        if (keyError(p.keys) || p.slots[i])
          throw Error(
            require_conflicts().keyMessage(p.keys, t2) || t2("\u6309\u952E\u51B2\u7A81\u6216\u9762\u677F\u5DF2\u6EE1", "Key conflict or full panel") + " \xB7 " + p.name + " \xB7 " + k
          );
        p.slots[i] = r.key;
      }
      return next;
    }
    module2.exports = { inventory, applyBatch };
  }
});

// src/batch-slots.js
var require_batch_slots = __commonJS({
  "src/batch-slots.js"(exports2, module2) {
    var { Setting, Notice: Notice2 } = require("obsidian");
    var { t: t2 } = require_language();
    var { button } = require_settings_view();
    var { review, check, pages, search, select } = require_manager();
    var { inventory, applyBatch } = require_slot_plan();
    function render(tab, el) {
      const p = tab.plugin;
      new Setting(el).setName(t2("\u5728\u5019\u9009\u4E2D\u63D0\u4F9B\u7ED1\u952E", "Offer key binding in suggestions")).setDesc(
        t2(
          "\u5728\u300C\u6309\u952E\u4E0E\u7F16\u8F91\u300D\u53EF\u8BBE\u7F6E\u7ED1\u952E\u5FEB\u6377\u952E\u3002\u5173\u95ED\u540E\u9690\u85CF\u5165\u53E3\u5E76\u505C\u7528\u8FD9\u4E2A\u5FEB\u6377\u952E\uFF0C\u5DF2\u7ED1\u952E\u4ECD\u53EF\u7528\u3002",
          "Assign a shortcut in Keys and editing. Turning this off hides the action and disables its shortcut. Existing bindings still work."
        )
      ).addToggle(
        (b) => b.setValue(p.settings.showBind === true).onChange((v) => tab.setFeature("showBind", v))
      );
      button(
        el,
        t2("\u7EC3\u4E60\u7ED1\u952E", "Practice binding"),
        () => p.openPractice("advanced", "slots"),
        "play",
        "ns-link"
      );
      const rows = inventory(p.index, p.settings);
      if (!rows.length) {
        el.createDiv({
          cls: "ns-help",
          text: t2("\u6682\u65E0\u5DF2\u7ED1\u952E\u7684\u7D20\u6750\u3002", "No bound snippets yet.")
        });
        return;
      }
      const tools = el.createDiv({ cls: "ns-tools" }), filter = search(
        tools,
        t2("\u67E5\u5185\u5BB9\u3001\u6765\u6E90\u6216\u6309\u952E", "Filter text, source or key")
      );
      const profiles2 = select(
        tools,
        [
          ["", t2("\u5168\u90E8\u65B9\u6848", "All profiles")],
          ...p.settings.profiles.filter((x) => rows.some((r) => r.id === x.id)).map((x) => [x.id, x.name])
        ],
        "",
        t2("\u65B9\u6848", "Profile")
      );
      const missing = check(tools, t2("\u4EC5\u5F85\u68C0\u67E5", "Needs review"));
      const bar = el.createDiv({ cls: "ns-tools" }), marked = /* @__PURE__ */ new Set(), edited = /* @__PURE__ */ new Map();
      let visible = [];
      const selectAll = button(bar, t2("\u5168\u9009\u5339\u914D\u9879", "Select results"), () => {
        for (const r of visible) marked.add(r);
        paint();
      });
      button(bar, t2("\u6E05\u7A7A\u9009\u62E9", "Deselect"), () => {
        marked.clear();
        paint();
      });
      const remove = button(bar, "", () => confirm(true), null, "mod-warning"), save = button(bar, "", () => confirm(false), null, "mod-cta");
      el.createDiv({
        cls: "ns-help",
        text: t2(
          "\u52FE\u9009\u7528\u4E8E\u89E3\u7ED1\u3002\u76F4\u63A5\u6539\u53F3\u4FA7\u6309\u952E\u53EF\u6279\u91CF\u6362\u952E\u6216\u4E92\u6362\u3002\u6570\u91CF\u5305\u542B\u7B5B\u9009\u9690\u85CF\u7684\u9879\u76EE\uFF0C\u63D0\u4EA4\u524D\u53EF\u6838\u5BF9\u6E05\u5355\u3002",
          "Check to unbind. Edit keys to reassign or swap. Review includes filtered-out selections."
        )
      });
      const list = el.createDiv();
      function counts() {
        remove.textContent = t2("\u89E3\u7ED1", "Unbind") + " (" + marked.size + ")";
        remove.disabled = !marked.size;
        save.textContent = t2("\u4FDD\u5B58\u6539\u952E", "Reassign") + " (" + edited.size + ")";
        save.disabled = !edited.size;
        selectAll.disabled = !visible.length;
      }
      function confirm(drop) {
        const plan = drop ? [...marked].map((r) => [r, null]) : [...edited];
        try {
          applyBatch(p.settings, plan);
        } catch (e) {
          new Notice2(e.message);
          return;
        }
        review(
          p,
          drop ? t2("\u786E\u8BA4\u89E3\u7ED1", "Review removal") : t2("\u786E\u8BA4\u6539\u952E", "Review key changes"),
          t2(
            "\u53EA\u66F4\u65B0\u952E\u4F4D\uFF0C\u4FDD\u7559\u7D20\u6750\u548C\u65B9\u6848\u3002",
            "Snippets and profiles will be preserved."
          ),
          plan.map(([r, k]) => (k ? r.letter + " \u2192 " + k + " \xB7 " : "") + r.label),
          t2("\u5E94\u7528", "Apply") + " (" + plan.length + ")",
          async () => {
            await p.replaceConfig(applyBatch(p.settings, plan));
            tab.display();
          },
          drop
        );
      }
      function paint() {
        visible = rows.filter(
          (r) => (!profiles2.value || profiles2.value === r.id) && (!missing.checked || r.missing) && r.label.toLowerCase().includes(filter.value.toLowerCase())
        );
        pages(list, visible, (r) => {
          const line = list.createDiv({ cls: "ns-binding-line" });
          const box = check(
            line,
            (r.missing ? "\u26A0 " : "") + r.label.slice(0, 160),
            marked.has(r)
          );
          box.title = r.label;
          box.onchange = () => {
            box.checked ? marked.add(r) : marked.delete(r);
            counts();
          };
          const input = line.createEl("input", {
            attr: {
              type: "text",
              maxlength: "1",
              "aria-label": t2("\u65B0\u952E\u4F4D ", "New key ") + r.label.slice(0, 80)
            }
          });
          input.value = edited.get(r) ?? r.letter;
          input.oninput = () => {
            if (input.value === r.letter) edited.delete(r);
            else edited.set(r, input.value);
            counts();
          };
        });
        counts();
      }
      filter.oninput = profiles2.onchange = missing.onchange = paint;
      paint();
    }
    module2.exports = { render };
  }
});

// src/settings.js
var require_settings = __commonJS({
  "src/settings.js"(exports2, module2) {
    var { editConflict } = require_resolve();
    var {
      PluginSettingTab,
      Setting,
      FuzzySuggestModal,
      Notice: Notice2,
      normalizePath
    } = require("obsidian");
    var { shortcutButton, showUnused } = require_hotkeys();
    var { enabled: enabled2, toggleModule, changeBase, guideFor } = require_features();
    var triggerCommands = {
      trigger: "search-snippets",
      browseTrigger: "browse-snippet-headings",
      hereTrigger: "profile-nsHere",
      locationTrigger: "profile-nsLocation",
      vaultTrigger: "profile-nsVault"
    };
    var { shell, home, section, button, keys, icon } = require_settings_view();
    var { language: language2, t: t2 } = require_language();
    var exampleZh = require__();
    var exampleEn = require_Sample_snippets();
    var { profileSettings } = require_profile_ui();
    var { defaults, validTriggers } = require_config();
    var { example, fold } = require_triggers();
    var manager = require_manager();
    var SourcePicker = class extends FuzzySuggestModal {
      constructor(app, choose) {
        super(app);
        this.choose = choose;
        this.setPlaceholder(
          t2("\u641C\u7D22\u7B14\u8BB0\u540D\u6216\u5E93\u5185\u8DEF\u5F84", "Search by note name or vault path")
        );
      }
      getItems() {
        return this.app.vault.getMarkdownFiles();
      }
      getItemText(file) {
        return file.path;
      }
      onChooseItem(file) {
        void this.choose(file.path);
      }
    };
    var SnippetSettings2 = class extends PluginSettingTab {
      constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
        this.page = "home";
      }
      async save(key, value) {
        const p = this.plugin;
        if (p.settings[key] === value) return;
        p.settings[key] = value;
        await p.persist();
        if (key === "source" || key === "sourceTag") await p.reloadIndex();
        else for (const menu of p.menus) menu.close();
        if (this.page === "source" && this.summary?.isConnected) {
          this.drawGuide();
          this.sourceInfo();
        }
        if (this.page === "advanced" && this.summary?.isConnected)
          this.sourceInfo();
        if (this.page === "typing") this.keyHints();
      }
      async setFeature(key, value) {
        const p = this.plugin;
        const next = ["showBind", "allowPreview", "manualZoom"].includes(key) ? { ...p.settings, [key]: value } : toggleModule(p.settings, key, value);
        const lesson = guideFor(next, key, value);
        try {
          await p.replaceConfig(next);
        } catch (error) {
          new Notice2(error.message);
          this.display();
          return;
        }
        if (!this.containerEl.isConnected) return;
        this.display();
        if (lesson) p.openPractice("advanced", lesson, true);
      }
      async createSample() {
        if (this.creating) return;
        this.creating = true;
        try {
          const vault = this.app.vault;
          const base = t2("\u5E38\u7528\u7D20\u6750\u793A\u4F8B", "Sample snippets");
          let path = base + ".md";
          for (let n = 2; vault.getAbstractFileByPath(path); n++)
            path = base + " " + n + ".md";
          const file = await vault.create(
            path,
            language2() === "zh" ? exampleZh : exampleEn
          );
          await this.save("source", file.path);
          this.display();
          new Notice2(
            t2(
              "\u5DF2\u9009\u7528\u793A\u4F8B\u3002\u6253\u5F00\u53E6\u4E00\u7BC7\u7B14\u8BB0\uFF0C",
              "Sample selected. In another note, "
            ) + (this.plugin.settings.characterTriggers && this.plugin.settings.trigger ? t2("\u8F93\u5165 ", "type ") + this.plugin.settings.trigger : t2("\u8FD0\u884C\u300C\u641C\u7D22\u7D20\u6750\u300D\u540E\u8F93\u5165 ", "run Search snippets and type ")) + "matrix"
          );
        } catch (e) {
          new Notice2(t2("\u521B\u5EFA\u793A\u4F8B\u5931\u8D25\uFF1A", "Could not create sample: ") + e.message);
        } finally {
          this.creating = false;
        }
      }
      textField(key, name, description, validate) {
        const setting = new Setting(this.pane).setName(name).setDesc(description);
        setting.settingEl.dataset.option = key;
        setting.addText((input) => {
          if (key === "trigger" || key.endsWith("Trigger"))
            input.setPlaceholder(t2("\u7559\u7A7A\u4EC5\u7528\u547D\u4EE4", "Command only"));
          input.setValue(this.plugin.settings[key]);
          input.inputEl.addEventListener("change", async () => {
            const value = input.getValue().trim();
            const error = validate(value);
            if (key === "aliasSeparator" && !error && editConflict(this, { ...this.plugin.settings, aliasSeparator: value })) {
              input.setValue(this.plugin.settings[key]);
              return;
            }
            if (error) {
              input.setValue(this.plugin.settings[key]);
              if ((key === "trigger" || key.endsWith("Trigger")) && editConflict(
                this,
                key === "trigger" ? changeBase(this.plugin.settings, value) : { ...this.plugin.settings, [key]: value }
              ))
                return;
              new Notice2(error);
              return;
            }
            const normalized = key === "sourceTag" && value ? "#" + value.replace(/^#/, "") : value;
            input.setValue(normalized);
            if (key === "trigger" && normalized !== this.plugin.settings.trigger) {
              const next = changeBase(this.plugin.settings, normalized);
              try {
                await this.plugin.replaceConfig(next);
                const linked = this.containerEl.querySelector(
                  '[data-option="browseTrigger"] input'
                );
                if (linked) linked.value = next.browseTrigger;
                this.keyHints();
              } catch (e) {
                new Notice2(e.message);
                input.setValue(this.plugin.settings.trigger);
              }
              return;
            }
            await this.save(key, normalized);
          });
        });
        if (triggerCommands[key])
          shortcutButton(this.plugin, setting, triggerCommands[key]);
      }
      show(id) {
        this.page = id;
        this.display();
        this.containerEl.scrollTop = 0;
        this.containerEl.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
      }
      display() {
        const host = this.containerEl;
        host.empty();
        const el = this.pane = shell(this, host);
        this.guide = null;
        if (this.page === "home") {
          manager.welcome(this, el);
          home(this, el, t2(exampleZh, exampleEn));
          manager.configPanel(this, el);
        }
        this.summary = null;
        if (this.page === "source") manager.draw(this, el);
        if (this.page === "advanced") this.drawAdvanced(el);
        if (this.page === "typing") this.drawTyping(el);
      }
      sourceInfo() {
        const p = this.plugin;
        this.summary.empty();
        if (this.page === "source") {
          this.summary.createSpan({
            text: p.settings.source ? p.index.entries.filter((e) => e.source.path === p.settings.source).length + t2(" \u6761\u7D20\u6750", " snippets") : t2("\u5C1A\u672A\u9009\u62E9\u9ED8\u8BA4\u7B14\u8BB0", "No default note")
          });
          return;
        }
        const n = p.sources.size;
        this.summary.createSpan({
          text: t2("\u5DF2\u8FDE\u63A5 ", "Connected ") + n + t2(" \u7BC7\u7B14\u8BB0\uFF0C\u5171 ", " notes with ") + p.index.entries.length + t2(" \u6761\u901A\u7528\u7D20\u6750", " snippets")
        });
        if (n) {
          const list = this.summary.createEl("details", { cls: "ns-sources-list" });
          list.createEl("summary", { text: t2("\u67E5\u770B\u7B14\u8BB0", "View sources") });
          list.addEventListener(
            "toggle",
            () => {
              if (!list.open) return;
              const holder = list.createDiv();
              manager.previewList(
                holder,
                Array.from(p.sources.keys(), (f) => f.path)
              );
            },
            { once: true }
          );
        }
      }
      drawSources(el) {
        const p = this.plugin;
        section(
          el,
          t2("\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0", "Default note"),
          t2("\u5728\u6240\u6709\u7B14\u8BB0\u4E2D\u90FD\u80FD\u8C03\u7528", "Available across this vault")
        );
        this.summary = el.createDiv({ cls: "ns-source-summary" });
        this.sourceInfo();
        let pathBox;
        const choose = async (value) => {
          let path = normalizePath(value.trim().replace(/\\/g, "/"));
          if (!/\.md$/i.test(path)) path += ".md";
          const file = this.app.vault.getFileByPath(path);
          if (file?.extension !== "md") {
            pathBox.setValue(p.settings.source);
            new Notice2(
              t2(
                "\u8BF7\u9009\u62E9\u5E93\u5185\u5DF2\u6709\u7684 Markdown \u7B14\u8BB0",
                "Choose an existing Markdown note in this vault."
              )
            );
            return;
          }
          pathBox.setValue(file.path);
          await this.save("source", file.path);
        };
        new Setting(el).setName(t2("\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0", "Default note")).setDesc(
          t2(
            "\u901A\u7528\u7D20\u6750\u9ED8\u8BA4\u5B58\u5230\u8FD9\u91CC\uFF0C\u652F\u6301\u5B50\u6587\u4EF6\u5939\u8DEF\u5F84\u3002",
            "Enter a vault path or choose a note for shared snippets."
          )
        ).addText((input) => {
          pathBox = input;
          input.setValue(p.settings.source).setPlaceholder(t2("\u6587\u4EF6\u5939/\u5E38\u7528\u7D20\u6750.md", "Folder/Snippets.md"));
          input.inputEl.addEventListener(
            "change",
            () => void choose(input.getValue())
          );
        }).addButton(
          (b) => b.setButtonText(t2("\u9009\u62E9\u7B14\u8BB0", "Choose note")).onClick(() => new SourcePicker(this.app, choose).open())
        );
      }
      tagSettings(el) {
        const p = this.plugin;
        this.textField(
          "sourceTag",
          t2("\u6765\u6E90\u6807\u7B7E", "Source tag"),
          t2(
            "\u4E0E\u767D\u540D\u5355\u5408\u5E76\u4F7F\u7528\u3002\u7559\u7A7A\u540E\u4E0D\u6309\u6807\u7B7E\u641C\u7D22\u3002",
            "Include this exact inline or property tag in mixed mode. Leave blank to ignore tags."
          ),
          (v) => v && (!/^#?[\p{L}\p{N}\p{M}_/-]+$/u.test(v) || /^#?\d+$/.test(v)) ? t2("\u8BF7\u8F93\u5165\u4E00\u4E2A\u6709\u6548\u7684\u6807\u7B7E", "Enter one valid tag.") : ""
        );
        new Setting(el).setName(t2("\u5141\u8BB8\u7F16\u8F91\u6807\u7B7E\u6765\u6E90", "Allow changes to tagged sources")).setDesc(
          t2(
            "\u5173\u95ED\u65F6\u4EC5\u53EF\u4ECE\u8FD9\u4E9B\u7B14\u8BB0\u53D6\u7528\u7D20\u6750\u3002\u5F00\u542F\u540E\u53EF\u4FEE\u6539\u548C\u5220\u9664\u3002",
            "Allow alias changes, edits, moves and deletions in tagged sources as well as the default note."
          )
        ).addToggle(
          (b) => b.setValue(p.settings.deleteTagged).onChange((v) => this.save("deleteTagged", v))
        );
      }
      examples(el) {
        section(el, t2("\u683C\u5F0F\u4E0E\u793A\u4F8B", "Examples"));
        this.guide = el.createEl("details", { cls: "ns-details" });
        this.drawGuide();
        const example2 = el.createEl("details", { cls: "ns-details" });
        example2.createEl("summary", {
          text: t2("\u65B0\u5EFA\u793A\u4F8B\u7D20\u6750\u7B14\u8BB0", "Create a sample note")
        });
        new Setting(example2).setName(t2("\u65B0\u5EFA\u5E76\u8BBE\u4E3A\u9ED8\u8BA4\u7B14\u8BB0", "Create and use as default")).setDesc(
          t2(
            "\u542B\u77E9\u9635\u548C\u590D\u4E60\u6846\u3002\u4F1A\u5207\u6362\u9ED8\u8BA4\u6765\u6E90\uFF0C\u539F\u7B14\u8BB0\u4FDD\u7559\u3002",
            "Includes a matrix and review callout. Replaces your default source without changing the old note."
          )
        ).addButton(
          (b) => b.setButtonText(t2("\u521B\u5EFA\u5E76\u9009\u7528", "Create and select")).onClick(() => this.createSample())
        );
      }
      keyHints() {
        const s = this.plugin.settings, wrap = this.hints;
        wrap.empty();
        const hint = (title, parts) => {
          const line = wrap.createDiv();
          line.createSpan({ text: title });
          keys(line, parts);
        };
        const forms = (trigger) => s.dualTriggers && example(trigger) !== trigger ? [trigger, t2("\u6216", "or"), example(trigger)] : [trigger];
        const action = (trigger) => s.characterTriggers && trigger ? forms(trigger) : [t2("\u547D\u4EE4\u6216\u5FEB\u6377\u952E", "Command or hotkey")];
        const accept = s.confirmKey === "space" ? "Space" : "Enter";
        hint(t2("\u641C\u7D22", "Search"), [
          ...action(s.trigger),
          t2("\u522B\u540D", "alias"),
          accept
        ]);
        hint(t2("\u6D4F\u89C8", "Browse"), [...action(s.browseTrigger), "\u2193", accept]);
      }
      drawTyping(el) {
        const p = this.plugin;
        section(el, t2("\u6253\u5F00\u5019\u9009", "Open suggestions"));
        this.hints = el.createDiv({ cls: "ns-hints" });
        this.keyHints();
        require_hotkeys().showHotkeyConflicts(p, el);
        showUnused(this, el);
        new Setting(el).setName(t2("\u8F93\u5165\u5B57\u7B26\u65F6\u89E6\u53D1", "Open suggestions when typing triggers")).setDesc(
          t2(
            "\u5173\u95ED\u540E\u53EA\u4F7F\u7528\u547D\u4EE4\u6216\u5FEB\u6377\u952E\u3002",
            "Turn off for command-only activation. In Settings \u2192 Hotkeys, search Note Snippets to assign keys to Search snippets and Browse snippet headings."
          )
        ).addToggle(
          (toggle) => toggle.setValue(p.settings.characterTriggers).onChange((value) => this.save("characterTriggers", value))
        );
        const dual = new Setting(el).setName(t2("\u4E2D\u82F1\u6587\u6807\u70B9\u5747\u53EF\u89E6\u53D1", "Match Chinese and English triggers")).setDesc(
          t2(
            "\u4F8B\u5982 ;;\u3001\uFF1B\uFF1B \u6216 ;\uFF1B \u90FD\u80FD\u6253\u5F00\u540C\u4E00\u83DC\u5355\u3002\u53EA\u5339\u914D\u89E6\u53D1\u5B57\u7B26\uFF0C\u4FDD\u7559\u7D20\u6750\u539F\u6587\u3002",
            "For example, ;;, \uFF1B\uFF1B and ;\uFF1B open the same menu. Only the trigger is matched."
          )
        ).addToggle(
          (b) => b.setValue(!!p.settings.dualTriggers).onChange(async (enabled3) => {
            try {
              if (enabled3)
                validTriggers(
                  { ...p.settings, dualTriggers: true },
                  p.otherSettings()
                );
              await this.save("dualTriggers", enabled3);
            } catch (e) {
              p.settings.dualTriggers = !enabled3;
              b.setValue(!enabled3);
              if (enabled3 && editConflict(this, { ...p.settings, dualTriggers: true }))
                return;
              new Notice2(e.message);
            }
          })
        );
        dual.settingEl.dataset.option = "dualTriggers";
        this.textField(
          "trigger",
          t2("\u641C\u7D22\u7D20\u6750", "Search trigger"),
          t2(
            "\u8F93\u5165\u539F\u6587\u6216\u522B\u540D\u3002\u6539\u52A8\u65F6\u9ED8\u8BA4\u5165\u53E3\u4F1A\u8DDF\u968F\uFF0C\u5DF2\u81EA\u5B9A\u4E49\u7684\u5165\u53E3\u4FDD\u6301\u539F\u6837\u3002\u7559\u7A7A\u4EC5\u5173\u95ED\u6B64\u9879\u3002",
            "Search by text or alias. Stock triggers follow changes. Custom triggers stay fixed. Blank disables this trigger only."
          ),
          (v) => this.triggerError("trigger", v)
        );
        this.textField(
          "browseTrigger",
          t2("\u6D4F\u89C8\u5206\u7EC4", "Heading browser trigger"),
          t2(
            "\u5148\u5217\u9876\u5C42\u6807\u9898\u3002\u7559\u7A7A\u540E\u53EF\u7528\u547D\u4EE4\u6216\u5FEB\u6377\u952E\u6D4F\u89C8\u3002",
            "Browse headings. Leave blank to use only a command or hotkey."
          ),
          (v) => this.triggerError("browseTrigger", v)
        );
        this.textField(
          "aliasSeparator",
          t2("\u6536\u5F55\u522B\u540D\u5206\u9694\u7B26", "Alias separator"),
          t2(
            "\u6536\u5F55\u65F6\u653E\u5728\u5185\u5BB9\u4E0E\u522B\u540D\u4E4B\u95F4\uFF0C\u4E5F\u7528\u4E8E\u8DEF\u5F84\u4E2D\u7684\u5206\u7EC4\u522B\u540D\u3002",
            "When saving, place this between content and alias. It also works on heading segments."
          ),
          (v) => !v || /[\s/\\]/.test(v) ? t2(
            "\u5206\u9694\u7B26\u4E0D\u80FD\u4E3A\u7A7A\u6216\u542B\u7A7A\u767D\u3001\u659C\u6760\u3001\u53CD\u659C\u6760",
            "Use a non-empty separator without spaces or slashes."
          ) : ""
        );
        new Setting(el).setName(t2("\u5019\u9009\u786E\u8BA4\u952E", "Accept suggestion")).setDesc(
          t2(
            "\u641C\u7D22\u8BCD\u5E38\u5E26\u7A7A\u683C\u65F6\u9009\u300C\u4EC5\u56DE\u8F66\u300D\u3002\u4E5F\u53EF\u7528 Shift + \u7A7A\u683C\u8F93\u5165\u7A7A\u683C\u3002",
            "Choose Enter only to type spaces normally. Shift+Space also inserts a space."
          )
        ).addDropdown(
          (d) => d.addOption("both", t2("\u56DE\u8F66\u6216\u7A7A\u683C", "Enter or Space")).addOption("enter", t2("\u4EC5\u56DE\u8F66", "Enter only")).addOption("space", t2("\u4EC5\u7A7A\u683C", "Space only")).setValue(p.settings.confirmKey).onChange((v) => this.save("confirmKey", v))
        );
        section(el, t2("\u5019\u9009\u4E0E\u9884\u89C8", "Results and preview"));
        const browse = new Setting(el);
        browse.settingEl.addClass("ns-browse-setting");
        browse.setName(t2("\u5019\u9009\u6D4F\u89C8\u65B9\u5F0F", "Browse results")).addDropdown(
          (d) => d.addOption("scroll", t2("\u8FDE\u7EED\u6EDA\u52A8", "Scroll")).addOption("page", t2("\u5206\u9875", "Pages")).setValue(p.settings.paging ? "page" : "scroll").onChange(async (v) => {
            await this.save("paging", v === "page");
            this.display();
            this.pane.querySelector(".ns-browse-setting select")?.focus({ preventScroll: true });
          })
        );
        new Setting(el).setName(t2("\u5019\u9009\u7A97\u53E3\u663E\u793A\u884C\u6570", "Visible suggestion rows")).setDesc(
          t2(
            "\u9ED8\u8BA4 6 \u884C\u3002\u5206\u9875\u65F6\u300C\u81EA\u52A8\u300D\u6309\u6BCF\u9875 6 \u6761\u3002\u957F\u5185\u5BB9\u53EF\u5728\u9875\u5185\u6EDA\u52A8\u3002",
            "Defaults to 6 rows. Auto uses 6 per page. Scroll within a page for tall previews."
          )
        ).addDropdown((d) => {
          d.addOption("0", t2("\u81EA\u52A8", "Auto"));
          for (let n = 1; n <= 20; n++) d.addOption(String(n), String(n));
          d.setValue(String(p.settings.visibleRows ?? 6)).onChange(
            (v) => this.save("visibleRows", Number(v))
          );
        });
        if (p.settings.paging) {
          for (const [k, other, title, fallback] of [
            [
              "pagePrev",
              "pageNext",
              t2("\u4E0A\u4E00\u9875\u5B57\u7B26", "Previous page character"),
              "PageUp"
            ],
            [
              "pageNext",
              "pagePrev",
              t2("\u4E0B\u4E00\u9875\u5B57\u7B26", "Next page character"),
              "PageDown"
            ]
          ]) {
            const pageRow = new Setting(el);
            pageRow.setName(title).setDesc(
              t2(
                "\u4E0E\u89E6\u53D1\u7B26\u6216\u9009\u62E9\u6309\u952E\u51B2\u7A81\u65F6\uFF0C\u6539\u7528 ",
                "If a trigger or selection key takes priority, use "
              ) + fallback
            ).addText((b) => {
              b.setValue(p.settings[k] || "").setPlaceholder(fallback);
              pageRow.settingEl.addClass("ns-page-row");
              const hint = pageRow.settingEl.createDiv({ cls: "ns-page-owner" });
              const explain = () => {
                hint.empty();
                const owners = require_conflicts().pageOwners(
                  p.settings,
                  b.inputEl.value,
                  t2
                );
                hint.hidden = !owners.length;
                if (!owners.length) return;
                hint.createSpan({
                  text: t2(
                    "\u4EE5\u4E0B\u64CD\u4F5C\u4F18\u5148\uFF0C\u7FFB\u9875\u53EF\u6309 ",
                    "These actions take priority. Use "
                  ) + fallback + " \xB7 " + owners.join(" / ")
                });
                button(hint, t2("\u6539\u7FFB\u9875\u952E", "Change page key"), () => {
                  b.inputEl.focus();
                  b.inputEl.select();
                });
              };
              explain();
              b.inputEl.addEventListener("input", explain);
              b.inputEl.addEventListener("change", async () => {
                const v = b.inputEl.value;
                const norm = (x) => fold(x || "", p.settings.dualTriggers);
                if (v && (norm(v) === norm(p.settings[other]) || norm(v) === norm(p.settings.aliasSeparator))) {
                  b.setValue(p.settings[k]);
                  explain();
                  editConflict(this, { ...p.settings, [k]: v });
                  return;
                }
                const owner = v && norm(v) === "/" ? t2("\u8DEF\u5F84\u5206\u9694\u7B26", "Path separator") : null;
                if (v && (!/^\S$/u.test(v) || owner)) {
                  new Notice2(
                    owner ? title + "\u300C" + v + "\u300D \u2194 " + owner : t2(
                      "\u8BF7\u586B\u5355\u4E2A\u975E\u7A7A\u767D\u5B57\u7B26\u3002",
                      "Enter one non-space character."
                    )
                  );
                  b.setValue(p.settings[k]);
                  explain();
                  b.inputEl.focus();
                  b.inputEl.select();
                  return;
                }
                await this.save(k, v);
              });
            });
          }
        }
        const box = el.createDiv({ cls: "ns-preview-options" });
        for (const [feature, topic, title, description] of [
          [
            "allowPreview",
            "reader",
            t2("\u5C55\u5F00\u7D20\u6750", "Expand snippets"),
            t2(
              "\u5728\u64CD\u4F5C\u680F\u9009\u300C\u5C55\u5F00\u300D\u3002\u53EF\u7F16\u8F91\u7D20\u6750\u6309\u4E24\u6B21 \u2192 \u540E\u56DE\u8F66\u3002Tab \u5207\u6362\u6E32\u67D3\u3001\u6E90\u7801\u4E0E\u516C\u5F0F\u9002\u5BBD\u3002",
              "Choose Expand from \u22EF. For editable snippets press Right twice, then Enter. Tab cycles rendered, source and fit views."
            )
          ],
          [
            "manualZoom",
            "zoom",
            t2("\u624B\u52A8\u7F29\u653E", "Manual zoom"),
            t2(
              "\u9884\u89C8\u4E2D\u663E\u793A\u7F29\u5C0F\u3001\u590D\u4F4D\u548C\u653E\u5927\u3002\u81EA\u52A8\u9002\u5BBD\u4E0D\u53D7\u5F71\u54CD\u3002",
              "Show zoom out, reset and zoom in. Fit works independently."
            )
          ]
        ]) {
          if (feature === "manualZoom" && !p.settings.allowPreview) continue;
          const parent = feature === "manualZoom" ? box.createDiv({ cls: "ns-zoom-child" }) : box;
          const row = new Setting(parent).setName(title).setDesc(description).addToggle(
            (b) => b.setValue(!!p.settings[feature]).onChange((v) => this.setFeature(feature, v))
          );
          row.settingEl.dataset.feature = feature;
          const practice = button(
            parent,
            t2("\u7EC3\u4E60", "Try it") + " \xB7 " + title,
            () => p.openPractice("advanced", topic),
            "play",
            "ns-link"
          );
          practice.dataset.demo = topic;
        }
        const guide = el.createEl("details", { cls: "ns-details ns-preview-keys" });
        guide.createEl("summary", { text: t2("\u9884\u89C8\u5FEB\u6377\u952E", "Preview hotkeys") });
        guide.createDiv({
          cls: "ns-help",
          text: t2(
            "\u70B9\u51FB\u53F3\u4FA7\u6309\u94AE\u524D\u5F80 Obsidian \u5FEB\u6377\u952E\u8BBE\u7F6E\u3002Esc \u8FD4\u56DE\u4E0A\u4E00\u5C42\u3002",
            "Open Hotkeys with the buttons below. Esc goes back one level."
          )
        });
        const { rowActions } = require_keyboard();
        const { actions, allowed } = require_detail();
        const availableViews = Object.entries(actions).filter(
          ([id]) => allowed(p.settings, id)
        );
        guide.hidden = !p.settings.allowPreview;
        for (const [key, labels] of availableViews)
          shortcutButton(
            p,
            new Setting(guide).setName(t2(...labels)),
            "preview-" + key
          );
        section(el, t2("\u7F16\u8F91\u4E0E\u5220\u9664", "Edit and delete"));
        const commands = Object.entries(rowActions).filter(
          ([id]) => id !== "bind" || enabled2(p.settings, "custom") && p.settings.showBind
        );
        for (const [key, labels] of commands)
          shortcutButton(
            p,
            new Setting(el).setName(t2(...labels)),
            "candidate-" + key
          );
        new Setting(el).setName(t2("\u7CBE\u7B80\u7F16\u8F91\u7A97\u53E3", "Compact editor")).setDesc(
          t2(
            "\u5728\u540C\u4E00\u6587\u672C\u6846\u7F16\u8F91\u5206\u7EC4\u8DEF\u5F84\u3001\u7D20\u6750\u539F\u6587\u548C\u522B\u540D\u3002",
            "Edit the path, content and aliases in one text field."
          )
        ).addToggle(
          (b) => b.setValue(p.settings.compactEditor).onChange((v) => this.save("compactEditor", v))
        );
        new Setting(el).setName(t2("\u70B9\u51FB\u5220\u9664\u524D\u786E\u8BA4", "Confirm snippet deletion")).setDesc(
          t2(
            "\u5F00\u542F\u540E\uFF0C\u7528 \u2190 \u2192 \u9009\u4E2D\u5220\u9664\uFF0C\u6309 Enter \u540E\u518D\u6309\u4E00\u6B21\u786E\u8BA4\u3002\u9F20\u6807\u9700\u70B9\u4E24\u6B21\u3002\u5207\u6362\u64CD\u4F5C\u6216\u6309 Esc \u53D6\u6D88\u3002",
            "When enabled, use \u2190 \u2192 to select Delete, then press Enter twice or click Delete twice. Switch actions or press Esc to cancel."
          )
        ).addToggle(
          (b) => b.setValue(p.settings.confirmDelete).onChange((v) => this.save("confirmDelete", v))
        );
        const more = el.createEl("details", { cls: "ns-details" });
        more.createEl("summary", {
          text: t2("\u5019\u9009\u6309\u952E\u4E0E\u5360\u4F4D\u7B26\u901F\u67E5", "Selection keys and fields")
        });
        const jump = button(
          more,
          t2("\u9884\u89C8\u5FEB\u6377\u952E", "Preview hotkeys"),
          () => {
            guide.open = true;
            guide.querySelector("summary").focus();
            guide.scrollIntoView({ block: "nearest" });
          },
          "keyboard",
          "ns-link"
        );
        const { shortcutText } = require_hotkeys();
        jump.hidden = guide.hidden;
        jump.title = t2("\u5728\u4E0A\u65B9\u4FEE\u6539\u9884\u89C8\u5FEB\u6377\u952E", "Edit preview shortcuts above");
        for (const [label, action] of [
          ...availableViews.map(([key, labels]) => [
            shortcutText(p, "preview-" + key),
            t2(...labels)
          ]),
          [
            "\u2190 \u2192",
            t2(
              "\u2192 \u6253\u5F00\u64CD\u4F5C\uFF0C\u5DE6\u53F3\u5207\u6362\u3002\u9996\u9879\u6309 \u2190 \u6216\u6309 Esc \u8FD4\u56DE",
              "Right opens actions. Move with \u2190 \u2192. Esc or Left at the first action returns."
            )
          ],
          ["Enter", t2("\u6267\u884C\u5F53\u524D\u52A8\u4F5C", "Run selected action")],
          ...p.settings.allowPreview ? [["Tab / Shift+Tab", t2("\u9884\u89C8\u4E2D\u5207\u6362\u89C6\u56FE", "Switch preview views")]] : [],
          [
            "\u2190 / Alt + \u2191",
            t2(
              "\u8FD4\u56DE\u4E0A\u4E00\u7EA7\uFF0C\u4FDD\u7559\u539F\u6765\u7684\u67E5\u8BE2\u548C\u9009\u62E9",
              "Back to the previous search and selection"
            )
          ],
          ...commands.map(([key, labels]) => [
            shortcutText(p, "candidate-" + key),
            t2(...labels)
          ]),
          [
            "Tab",
            t2(
              "\u586B\u5199\u4E0B\u4E00\u5904\uFF0C\u5185\u5C42\u586B\u5B8C\u56DE\u5230\u5916\u5C42",
              "Next field, including nested snippets"
            )
          ],
          ["Shift + Tab", t2("\u56DE\u5230\u4E0A\u4E00\u5904", "Previous field")],
          ["Esc", t2("\u8FD4\u56DE\u4E0A\u4E00\u5C42\u6216\u53D6\u6D88\u641C\u7D22", "Back to results or cancel search")]
        ]) {
          if (!label) continue;
          const line = more.createDiv({ cls: "ns-short" });
          keys(line, [label]);
          line.createSpan({ text: action });
        }
      }
      drawAdvanced(el) {
        const p = this.plugin;
        const hero = el.createDiv({ cls: "ns-advanced-intro" });
        const intro = hero.createDiv();
        intro.createEl("strong", {
          text: p.settings.advanced ? t2("\u6309\u4F60\u7684\u4E60\u60EF\u8BBE\u7F6E", "Make it your own") : t2("\u5148\u7EC3\u4E60\uFF0C\u518D\u51B3\u5B9A\u8981\u4E0D\u8981\u5F00", "Try it before enabling")
        });
        intro.createDiv({
          cls: "ns-help",
          text: t2(
            "\u6309\u9700\u542F\u7528\u4E0B\u65B9\u6A21\u5757\u3002\u5173\u95ED\u540E\u4FDD\u7559\u8BBE\u7F6E\u548C\u7D20\u6750\u3002\u7EC3\u4E60\u4F7F\u7528\u72EC\u7ACB\u793A\u4F8B\u3002",
            "Enable modules independently. Turning one off keeps its settings and snippets. Practice uses samples."
          )
        });
        button(
          hero,
          t2("\u9AD8\u7EA7\u7EC3\u4E60", "Practice"),
          () => p.openPractice("advanced"),
          "play",
          "mod-cta"
        );
        const nav = (field, items) => {
          const current2 = this[field] || items[0][0], row = el.createDiv({ cls: "ns-advanced-nav" });
          if (field !== "sub") row.addClass("ns-secondary-nav");
          for (const [id, label] of items) {
            const b = button(row, label, () => {
              this[field] = id;
              this.display();
              this.containerEl.querySelector('[data-sub="' + id + '"]')?.focus({ preventScroll: true });
            });
            b.dataset.sub = id;
            if (id === current2) b.setAttribute("aria-current", "page");
          }
          return current2;
        };
        const current = nav("sub", [
          ["profiles", t2("\u81EA\u5B9A\u4E49\u641C\u7D22", "Custom search")],
          ["local", t2("\u4E34\u65F6\u7D20\u6750", "Local snippets")],
          ["multi", t2("\u591A\u7B14\u8BB0\u641C\u7D22", "Multiple notes")]
        ]);
        const [key, name, desc, lesson] = {
          profiles: [
            "custom",
            t2("\u542F\u7528\u81EA\u5B9A\u4E49\u641C\u7D22", "Enable custom search"),
            t2(
              "\u8C03\u6574\u5019\u9009\u6392\u5E8F\u3001\u5B57\u6BCD\u9009\u62E9\u548C\u56FA\u5B9A\u952E\u4F4D\u3002",
              "Customize ranking, selection keys and bindings."
            ),
            "rank"
          ],
          local: [
            "local",
            t2("\u542F\u7528\u4E34\u65F6\u7D20\u6750", "Enable local snippets"),
            t2(
              "\u7528\u540C\u4E00\u4E2A\u5165\u53E3\u641C\u7D22\u548C\u6536\u5F55\uFF0C\u8303\u56F4\u9650\u4E8E\u5F53\u524D\u7B14\u8BB0\u6216\u6574\u5F20\u767D\u677F\u3002",
              "Search and save within one note or canvas."
            ),
            "local"
          ],
          multi: [
            "multi",
            t2("\u542F\u7528\u591A\u7B14\u8BB0\u641C\u7D22", "Enable multiple notes"),
            t2(
              "\u6309\u8DEF\u5F84\u6216\u522B\u540D\u9501\u5B9A\u6765\u6E90\u3002\u5173\u95ED\u65F6\u53EA\u7D22\u5F15\u9ED8\u8BA4\u7B14\u8BB0\u3002",
              "Choose sources by path or alias. Off indexes only the default note."
            ),
            "routes"
          ]
        }[current];
        new Setting(el).setName(name).setDesc(desc).addToggle(
          (b) => b.setValue(enabled2(p.settings, key)).onChange((v) => this.setFeature(key, v))
        );
        if (!enabled2(p.settings, key)) {
          button(
            el,
            t2("\u5148\u7528\u793A\u4F8B\u7EC3\u4E60", "Try a sample"),
            () => p.openPractice("advanced", lesson),
            "play",
            "ns-link"
          );
          return;
        }
        if (current === "profiles") {
          const part = nav("customTab", [
            ["plans", t2("\u89E6\u53D1\u65B9\u6848", "Profiles")],
            ["keys", t2("\u9009\u62E9\u4E0E\u6392\u5E8F", "Keys and ranking")],
            ["bindings", t2("\u7ED1\u952E\u7BA1\u7406", "Key bindings")]
          ]);
          if (part === "bindings") return require_batch_slots().render(this, el);
          if (part === "keys") {
            new Setting(el).setName(t2("\u663E\u793A\u5019\u9009\u64CD\u4F5C\u63D0\u793A", "Show keyboard hints")).setDesc(
              t2(
                "\u9690\u85CF\u64CD\u4F5C\u8BF4\u660E\uFF0C\u4FDD\u7559\u53EF\u70B9\u51FB\u7684\u6309\u94AE\u3002",
                "Hide explanatory hints while keeping controls."
              )
            ).addToggle(
              (b) => b.setValue(p.settings.showHints !== false).onChange((v) => this.save("showHints", v))
            );
            return require_profile_ui().usageSettings(this, el);
          }
          button(
            el,
            t2("\u7EC3\u4E60\u81EA\u5B9A\u4E49\u6392\u5E8F", "Practice ranking"),
            () => p.openPractice("advanced", "rank"),
            "play",
            "ns-link"
          );
          return profileSettings(this, el);
        }
        if (current === "multi") {
          this.textField(
            "locationTrigger",
            t2("\u6309\u8DEF\u5F84\u641C\u7D22", "Find by path"),
            t2(
              "\u7A7A\u67E5\u8BE2\u53EA\u770B\u5F53\u524D\u5C42\u3002\u8F93\u5165\u7B14\u8BB0\u540D\u6216\u522B\u540D\u53EF\u67E5\u5B50\u76EE\u5F55\u3002\u56DE\u8F66\u6253\u5F00\u76EE\u5F55\u6216\u641C\u7D22\u7B14\u8BB0\uFF0C\u2190 \u8FD4\u56DE\u3002Ctrl/\u2318 + \u56DE\u8F66\u641C\u7D22\u6574\u4E2A\u76EE\u5F55\u3002",
              "Browse one level or type to search descendants. Enter opens a folder or searches a note. Left goes back. Ctrl/Cmd + Enter searches a folder."
            ),
            (v) => this.triggerError("locationTrigger", v)
          );
          const all = new Setting(el).setName(t2("\u67E5\u5168\u90E8\u6765\u6E90", "All sources")).setDesc(
            t2(
              "\u4E5F\u53EF\u4EE5\u5728\u641C\u7D22\u5019\u9009\u4E0A\u70B9\u300C\u67E5\u5168\u90E8\u300D\u3002",
              "Also available from the search menu."
            )
          );
          shortcutButton(p, all, "profile-nsVault");
          button(
            el,
            t2("\u7EC3\u4E60\u591A\u7B14\u8BB0\u641C\u7D22", "Practice searching notes"),
            () => p.openPractice("advanced", "routes"),
            "play",
            "ns-link"
          );
          new Setting(el).setName(t2("\u65E5\u5E38\u641C\u7D22\u53EA\u67E5\u5E38\u7528\u7D20\u6750", "Keep everyday search focused")).setDesc(
            t2(
              "\u67E5\u9ED8\u8BA4\u7B14\u8BB0\u548C\u4E34\u65F6\u7D20\u6750\u3002\u672A\u8BBE\u9ED8\u8BA4\u7B14\u8BB0\u65F6\u67E5\u5168\u90E8\u542F\u7528\u6765\u6E90\u3002",
              "Search the default note and local snippets, or all sources without a default. Use All sources to expand this search."
            )
          ).addToggle(
            (b) => b.setValue(p.settings.quickOnly).onChange((v) => this.save("quickOnly", v))
          );
          this.summary = el.createDiv({ cls: "ns-source-summary" });
          this.sourceInfo();
          if (p.settings.vaultTrigger)
            this.textField(
              "vaultTrigger",
              t2("\u65E7\u7248\u5168\u5E93\u89E6\u53D1\u7B26", "Legacy all-source trigger"),
              t2("\u7559\u7A7A\u79FB\u9664\u3002", "Clear to remove."),
              (v) => this.triggerError("vaultTrigger", v)
            );
          if (nav("multiTab", [
            ["rules", t2("\u6765\u6E90\u89C4\u5219", "Sources")],
            ["tags", t2("\u6279\u91CF\u6807\u7B7E", "Batch tags")]
          ]) === "tags")
            return manager.drawTags(this, el);
          return manager.drawRules(this, el);
        }
        button(
          el,
          t2("\u7EC3\u4E60\u4E34\u65F6\u6536\u5F55", "Practice local capture"),
          () => p.openPractice("advanced", "local"),
          "play",
          "ns-link"
        );
        this.textField(
          "hereTrigger",
          t2("\u641C\u7D22\u4E0E\u6536\u5F55", "Search and save"),
          t2(
            "\u8F93\u5165\u5185\u5BB9\uFF0C\u672A\u627E\u5230\u65F6\u6309\u56DE\u8F66\u6536\u5F55\u3002\u7528\u5206\u9694\u7B26\u6DFB\u52A0\u522B\u540D\u3002",
            "Type a query. Press Enter to save a missing item. Append an alias with the separator."
          ),
          (v) => this.triggerError("hereTrigger", v)
        );
        section(el, t2("\u4EC5\u672C\u7BC7\u6216\u672C\u767D\u677F\u4F7F\u7528", "Note and canvas snippets"));
        el.createEl("p", {
          cls: "ns-help",
          text: t2(
            "\u53F3\u952E\u300C\u6536\u5F55\u5230\u672C\u7BC7\u300D\u53EF\u4FDD\u5B58\u5230\u5F53\u524D\u7B14\u8BB0\u3002\u767D\u677F\u5185\u7528\u300C\u6536\u5F55\u5230\u672C\u767D\u677F\u300D\uFF0C\u6240\u6709\u6587\u672C\u5361\u7247\u548C\u7B14\u8BB0\u5361\u7247\u5171\u4EAB\u3002\u7B14\u8BB0\u5361\u7247\u8FD8\u80FD\u8C03\u7528\u539F\u7B14\u8BB0\u7D20\u6750\u3002\u91CD\u542F\u540E\u4FDD\u7559\uFF0C\u5907\u4EFD\u8BF7\u5305\u542B\u63D2\u4EF6\u7684 data.json\u3002",
            "Right-click to save to this note or canvas. Text and Markdown cards share one canvas collection. Markdown cards also see their note\u2019s snippets. Back up the plugin\u2019s data.json to keep them."
          )
        });
        if (p.settings.localTrigger)
          this.textField(
            "localTrigger",
            t2("\u65E7\u7248\u6536\u5F55\u5165\u53E3", "Legacy capture trigger"),
            t2(
              "\u5DF2\u4FDD\u7559\u81EA\u5B9A\u4E49\u5165\u53E3\uFF0C\u7559\u7A7A\u53EF\u79FB\u9664\u3002",
              "Your old trigger still works. Clear to remove."
            ),
            (v) => this.triggerError("localTrigger", v)
          );
        manager.drawLocal(this, el);
      }
      triggerError(key, value) {
        try {
          validTriggers(
            key === "trigger" ? changeBase(this.plugin.settings, value) : { ...this.plugin.settings, [key]: value },
            this.plugin.otherSettings()
          );
          return "";
        } catch (e) {
          return e.message;
        }
      }
      drawGuide() {
        if (!this.guide) return;
        const g = this.guide, s = this.plugin.settings;
        g.empty();
        g.createEl("summary", {
          text: t2("\u7D20\u6750\u7B14\u8BB0\u5199\u6CD5\u901F\u67E5", "Note format reference")
        });
        const example2 = (zh, en, value) => {
          g.createEl("p", { text: t2(zh, en) });
          g.createEl("pre").createEl("code", { text: value });
        };
        example2(
          "\u5355\u884C\u7D20\u6750\u653E\u5728\u8FD9\u4E24\u5217\u91CC\u3002\u522B\u540D\u53EF\u7559\u7A7A\uFF0C\u539F\u6587\u4E5F\u80FD\u641C\u5230\u3002",
          "For one item per row, use these two headers. Leave the alias blank to search by content.",
          t2(exampleZh, exampleEn).split(/\r?\n\s*\r?\n/)[0].split(/\r?\n/).slice(0, 3).join("\n")
        );
        example2(
          "\u7ED9\u5206\u7EC4\u53D6\u522B\u540D\uFF0C\u5199\u5728\u6807\u9898\u7684\u4E0B\u4E00\u884C\u3002\u7ED9\u6574\u5757\u5185\u5BB9\u53D6\u522B\u540D\uFF0C\u5199\u5728\u5757\u7684\u4E0B\u4E00\u884C\u3002\u666E\u901A\u8868\u683C\u4E5F\u9002\u7528\u3002",
          "Write a group alias directly below its heading. Write a block alias directly below the whole block, including a regular table.",
          t2(
            "# \u590D\u4E60\n- \u5206\u7EC4\u522B\u540D\uFF1A\uFF1B\n\n> [!note] \u590D\u4E60\u8981\u70B9\n> \u5F85\u586B\u5199\n- \u522B\u540D\uFF1A\u56DE\u987E",
            "# Review\n- Heading aliases: ;\n\n> [!note] Review notes\n> Add a point here\n- Alias: recap"
          )
        );
        const prefix = s.characterTriggers ? s.trigger : "";
        if (!prefix)
          g.createEl("p", {
            text: t2(
              "\u4EE5\u4E0B\u4E24\u4F8B\u5148\u8FD0\u884C\u300C\u641C\u7D22\u7D20\u6750\u300D\uFF0C\u518D\u8F93\u5165\u793A\u4F8B\u5185\u5BB9\u3002",
              "Run Search snippets before typing either example."
            )
          });
        example2(
          "\u7ED9\u5DF2\u6709\u5206\u7EC4\u8FFD\u52A0\u522B\u540D",
          "Add an alias to an existing group",
          prefix + t2("\u5B57\u6BCD", "Letters") + s.aliasSeparator + "\uFF1B"
        );
        example2(
          "\u8FB9\u5199\u8FB9\u6536\u5F55\u65F6\uFF0C\u7528\u4E0B\u9762\u7684\u5199\u6CD5\u5EFA\u7ACB\u4E24\u7EA7\u5206\u7EC4\uFF0C\u5E76\u7ED9\u516C\u5F0F\u53D6\u522B\u540D\u3002",
          "Save while writing. This creates two nested groups and names the formula.",
          prefix + t2("\u96C6\u5408/\u5173\u7CFB", "Sets/Relations") + "/\\in" + s.aliasSeparator + t2("\u5C5E\u4E8E", "member")
        );
      }
    };
    module2.exports = { SnippetSettings: SnippetSettings2, defaults };
  }
});

// src/lessons.js
var require_lessons = __commonJS({
  "src/lessons.js"(exports2, module2) {
    var matrix = "\\begin{pmatrix}$0\\end{pmatrix}";
    function lessons(t2) {
      const group = t2("\u96C6\u5408", "Sets"), child = t2("\u5173\u7CFB", "Relations");
      const alias = t2("\u771F\u5B50\u96C6", "subset"), member = t2("\u5C5E\u4E8E", "member");
      const shortcut = t2("\u3011", "]");
      return [
        {
          title: t2("\u63D2\u5165\u4E00\u4E2A\u77E9\u9635", "Insert a matrix"),
          detail: t2(
            "\u8F93\u5165\u4E0B\u9762\u7684\u641C\u7D22\u8BCD\uFF0C\u6309\u56DE\u8F66\u63D2\u5165\u77E9\u9635\uFF0C\u5149\u6807\u4F1A\u505C\u5728\u5F85\u586B\u5199\u7684\u4F4D\u7F6E\u3002",
            "Type the query and press Enter. The cursor will land inside the inserted matrix."
          ),
          query: "//matrix",
          check: ({ row }) => row.type === "entry" && row.body === matrix,
          win: t2(
            "\u77E9\u9635\u6E90\u7801\u5DF2\u7ECF\u63D2\u5165\u3002\u5149\u6807\u505C\u5728\u4E24\u4FA7\u62EC\u53F7\u4E4B\u95F4\uFF0C\u53EF\u4EE5\u76F4\u63A5\u586B\u5199\u3002",
            "The LaTeX is in the editor. The cursor is inside the matrix, ready for its first entry."
          )
        },
        {
          title: t2("\u628A\u516C\u5F0F\u5B58\u4E0B\u6765", "Save a formula"),
          detail: t2(
            "\u628A\u771F\u5B50\u96C6\u7B26\u53F7\u5B58\u5230\u7B14\u8BB0\u5F00\u5934\u3002\u7AD6\u7EBF\u5DE6\u8FB9\u5199\u8981\u63D2\u5165\u7684\u539F\u6587\uFF0C\u53F3\u8FB9\u5199\u4E0B\u6B21\u60F3\u641C\u7684\u522B\u540D\u3002\u8F93\u5165\u540E\u9009\u62E9\u300C\u5B58\u5165\u7D20\u6750\u7B14\u8BB0\u300D\u3002",
            "Save the proper-subset symbol at the top of the note. Put its LaTeX before the bar and a name you will remember after it. Choose \u201CSave to default note\u201D."
          ),
          query: "//\\subsetneq|" + alias,
          check: ({ row }) => row.type === "add" && !row.path.length && row.term === "\\subsetneq" && row.alias === alias,
          win: t2(
            "\u516C\u5F0F\u5DF2\u5B58\u5165\u7EC3\u4E60\u7B14\u8BB0\u3002\u4E0B\u6B21\u641C\u300C\u771F\u5B50\u96C6\u300D\u5C31\u80FD\u63D2\u5165\u5B83\u3002",
            "Saved. Next time, search for \u201Csubset\u201D to insert it."
          )
        },
        {
          title: t2("\u7ED9\u7D20\u6750\u5206\u7EC4", "Organize a group"),
          detail: t2(
            "\u628A\u300C\u5C5E\u4E8E\u300D\u653E\u5230\u300C\u96C6\u5408\u300D\u91CC\u7684\u300C\u5173\u7CFB\u300D\u5206\u7EC4\u3002\u659C\u6760\u5206\u5C42\uFF0C\u5173\u7CFB\u540E\u7684 |\u3011 \u7ED9\u8FD9\u4E2A\u5206\u7EC4\u53D6\u5FEB\u6377\u522B\u540D\u3002\u8F93\u5165\u540E\u9009\u62E9\u6536\u5F55\u3002",
            "File the membership symbol in Sets \u2192 Relations. Slashes separate groups. The |] after Relations gives that group a shortcut. Enter the command and save."
          ),
          query: "//" + group + "/" + child + "|" + shortcut + "/\\in|" + member,
          check: ({ row }) => row.type === "add" && row.path.join("/") === group + "/" + child && row.pathAliases[1] === shortcut && row.term === "\\in" && row.alias === member,
          win: t2(
            "\u5C55\u5F00\u4E0B\u65B9\u7684\u7EC3\u4E60\u7B14\u8BB0\uFF0C\u80FD\u770B\u5230\u4E24\u4E2A\u5C42\u7EA7\u7684\u6807\u9898\u3001\u5206\u7EC4\u522B\u540D\uFF0C\u4EE5\u53CA\u65B0\u7D20\u6750\u6240\u5728\u7684\u8868\u683C\u3002",
            "Open the practice note below to see the nested headings, the group alias and the new table row."
          )
        },
        {
          title: t2("\u7528\u5206\u7EC4\u522B\u540D\u627E\u56DE\u6765", "Find it by its group alias"),
          detail: t2(
            "\u8FD9\u6B21\u53EA\u8F93\u5165\u5206\u7EC4\u7684\u5FEB\u6377\u522B\u540D\uFF0C\u5C31\u80FD\u770B\u5230\u521A\u6536\u5F55\u7684\u300C\u5C5E\u4E8E\u300D\u3002\u786E\u8BA4\u5019\u9009\uFF0C\u628A\u5B83\u63D2\u5165\u7EC3\u4E60\u533A\u3002",
            "Open the group using just its shortcut. Select the membership symbol you just saved to insert it."
          ),
          query: "//" + shortcut,
          check: ({ row, query }) => query === "//" + shortcut && row.type === "entry" && row.body === "\\in",
          win: t2(
            "\u8F93\u5165\u4E24\u4E2A\u659C\u6760\u548C\u4E00\u4E2A\u522B\u540D\uFF0C\u5C31\u53D6\u51FA\u4E86\u5B50\u5206\u7EC4\u91CC\u7684\u516C\u5F0F\u3002",
            "You reached a nested formula with a single group alias."
          )
        },
        {
          title: t2("\u6362\u6210\u987A\u624B\u7684\u6309\u952E", "Try different keys"),
          detail: t2(
            "\u628A\u7EC3\u4E60\u89E6\u53D1\u7B26\u4ECE // \u6539\u6210 ;;\uFF0C\u786E\u8BA4\u952E\u9009\u300C\u4EC5\u7A7A\u683C\u300D\u3002\u7528\u65B0\u89E6\u53D1\u7B26\u641C\u7D22\u77E9\u9635\uFF0C\u518D\u6309\u7A7A\u683C\u63D2\u5165\u3002",
            "Change the practice trigger from // to ;; and select Space only. Search for the matrix with the new trigger, then press Space to insert it."
          ),
          query: ";;matrix",
          check: ({ row, query, key, settings }) => query === ";;matrix" && row.type === "entry" && row.body === matrix && settings.trigger === ";;" && settings.confirmKey === "space" && key === " ",
          win: t2(
            "\u7EC3\u4E60\u5B8C\u6210\u3002\u8981\u5728\u65E5\u5E38\u7B14\u8BB0\u91CC\u7528\u8FD9\u5957\u6309\u952E\uFF0C\u53EF\u5230 Note Snippets \u8BBE\u7F6E\u7684\u300C\u6309\u952E\u4E0E\u7F16\u8F91\u300D\u4FEE\u6539\u3002",
            "Practice complete. To use these keys in your notes, change them under Controls in Note Snippets settings."
          )
        }
      ];
    }
    function topics(t2) {
      return [
        [
          "routes",
          t2("\u4ECE\u591A\u7BC7\u7B14\u8BB0\u627E\u5230\u4E00\u6761\u7D20\u6750", "Search across notes"),
          t2(
            "\u5148\u641C\u5185\u5BB9\uFF0C\u6216\u7528\u7B14\u8BB0\u522B\u540D\u3001\u6587\u4EF6\u5939\u9501\u5B9A\u8303\u56F4\u3002",
            "Search text first or narrow by alias or folder."
          ),
          "folder-search"
        ],
        [
          "local",
          t2("\u53EA\u5728\u8FD9\u7BC7\u7B14\u8BB0\u91CC\u7528", "Keep it in this note"),
          t2(
            "\u5148\u4E34\u65F6\u6536\u5F55\uFF0C\u9700\u8981\u65F6\u518D\u8F6C\u6210\u901A\u7528\u7D20\u6750\u3002",
            "Save locally, then promote a favorite."
          ),
          "bookmark"
        ],
        [
          "canvas",
          t2("\u5728\u540C\u4E00\u767D\u677F\u8DE8\u5361\u7247\u53D6\u7528", "Reuse across a canvas"),
          t2(
            "\u5728\u5361\u7247 A \u6536\u5F55\uFF0C\u5728\u5361\u7247 B \u63D2\u5165\u3002",
            "Save on card A and insert on card B."
          ),
          "panels-top-left"
        ],
        [
          "rank",
          t2("\u8BA9\u5E38\u7528\u7B26\u53F7\u6392\u5230\u524D\u9762", "Bring favorites forward"),
          t2("\u5BF9\u6BD4\u667A\u80FD\u6392\u5E8F\u548C\u7B14\u8BB0\u539F\u5E8F\u3002", "Compare smart order with note order."),
          "list-ordered"
        ],
        [
          "pick",
          t2("\u7528\u5B57\u6BCD\u952E\u9009\u4E0B\u4E00\u6761", "Navigate by letter"),
          t2(
            "\u5728\u641C\u7D22\u4E0E\u9009\u62E9\u4E4B\u95F4\u5207\u6362\uFF0C\u8BD5\u8BD5 A \u952E\u3002",
            "Switch modes and use A to move down."
          ),
          "keyboard"
        ],
        [
          "slots",
          t2("\u4E3A\u7B26\u53F7\u56FA\u5B9A\u952E\u4F4D", "Pin a symbol to a key"),
          t2(
            "\u8BBE\u7F6E\u72EC\u7ACB\u5165\u53E3\uFF0C\u6309\u4E00\u4E2A\u5B57\u6BCD\u63D2\u5165 \u03B2\u3002",
            "Use a separate trigger and a key for \u03B2."
          ),
          "layout-grid"
        ],
        [
          "nest",
          t2("\u5728\u79EF\u5206\u91CC\u586B\u5199\u5206\u5F0F", "Nest a fraction"),
          t2(
            "\u586B\u5B8C\u5206\u6BCD\uFF0C\u518D\u6309 Tab \u56DE\u5230\u79EF\u5206\u53D8\u91CF\u3002",
            "Return to the integral after the denominator."
          ),
          "braces"
        ],
        [
          "reader",
          t2("\u5C55\u5F00\u5E76\u5207\u6362\u89C6\u56FE", "Switch preview views"),
          t2(
            "\u7528 Tab \u67E5\u770B\u6E90\u7801\uFF0C\u518D\u63D2\u5165\u516C\u5F0F\u3002",
            "Use Tab to see the source, then insert."
          ),
          "eye"
        ],
        [
          "zoom",
          t2("\u624B\u52A8\u7F29\u653E", "Manual zoom"),
          t2("\u653E\u5927\u793A\u4F8B\uFF0C\u63D2\u5165\u539F\u6587\u3002", "Enlarge the example and insert its source."),
          "zoom-in"
        ]
      ];
    }
    var integral = "\\int_0^1 $0\\,d$1";
    var fraction = "\\frac{$0}{$1}";
    function challenges(t2, id) {
      const task = (title, detail, query, check, win, extra = {}) => ({
        title,
        detail,
        query,
        check,
        win,
        ...extra
      });
      if (id === "reader" || id === "zoom") {
        const zoom = id === "zoom";
        return [
          task(
            zoom ? t2("\u653E\u5927\u9884\u89C8", "Enlarge the preview") : t2("\u9884\u89C8\u516C\u5F0F\u6E90\u7801", "View formula source"),
            zoom ? t2(
              "\u586B\u5165\u793A\u4F8B\uFF0C\u70B9 \u22EF \u2192 \u5C55\u5F00\uFF0C\u70B9 \uFF0B \u653E\u5927\uFF0C\u518D\u70B9\u63D2\u5165\u3002",
              "Fill the example, choose \u22EF \u2192 Expand, press +, then Insert."
            ) : t2(
              "\u586B\u5165\u793A\u4F8B\uFF0C\u6309 \u2192 \u8FDB\u5165\u64CD\u4F5C\uFF0C\u5DE6\u53F3\u9009\u62E9\u300C\u5C55\u5F00\u300D\uFF0C\u6309 Enter \u5C55\u5F00\uFF0C\u518D\u6309 Tab \u67E5\u770B\u6E90\u7801\uFF0C\u518D\u6309 Enter \u63D2\u5165\u3002\u4E5F\u53EF\u4EE5\u70B9 \u22EF \u548C\u89C6\u56FE\u540D\u79F0\u3002",
              "Fill the example. Press \u2192 for actions, then use \u2190 \u2192 to choose Expand. Press Enter to expand, Tab for source, Enter to insert. You can also click \u22EF and the view names."
            ),
            "//demo",
            (a) => a.row?.type === "entry" && (zoom ? a.zoomUsed : a.viewMode === "source"),
            t2(
              "\u89C6\u56FE\u53EA\u5F71\u54CD\u9605\u8BFB\uFF0C\u63D2\u5165\u7684\u662F\u539F\u6587\u3002",
              "The view changed, the inserted source stayed the same."
            ),
            {
              keys: zoom ? ["ArrowRight", "Enter"] : ["ArrowRight", "Enter", "Tab"]
            }
          )
        ];
      }
      const inserted = (body) => (a) => a.row.type === "entry" && a.row.body === body;
      const saved = ({ row }) => row.type === "add" && row.local && row.term === "\\theta" && row.alias === "th";
      if (id === "routes") {
        const note = t2("\u4EE3\u6570", "algebra"), folder = t2("\u6570\u5B66/", "Math/");
        return [
          task(
            t2("\u628A\u5E38\u7528\u8F93\u5165\u7559\u7ED9\u53CC\u659C\u6760", "Start with favorites"),
            t2(
              "\u8F93\u5165 //set \u5E76\u6309\u56DE\u8F66\u3002\u8FD9\u91CC\u6709\u4E09\u7BC7\u8BFE\u7A0B\u7B14\u8BB0\uFF0C\u65E5\u5E38\u5165\u53E3\u53EA\u67E5\u9ED8\u8BA4\u7B14\u8BB0\u548C\u4E34\u65F6\u7D20\u6750\u3002",
              "Type //set and press Enter. This route searches your default note and local captures."
            ),
            "//set",
            (a) => a.profile === "search" && a.row.body === "\\setminus",
            t2("\u53EF\u5728\u4E0B\u65B9\u51B3\u5B9A\u65E5\u5E38\u641C\u7D22\u8303\u56F4\u3002", "Choose your everyday scope below.")
          ),
          task(
            t2("\u6D4F\u89C8\u6839\u76EE\u5F55", "Browse one level at a time"),
            t2(
              "\u8F93\u5165 //@\uFF0C\u53EA\u663E\u793A\u6839\u76EE\u5F55\u4E0B\u7684\u6587\u4EF6\u5939\u548C\u7B14\u8BB0\u3002\u56DE\u8F66\u8FDB\u5165\u6570\u5B66\uFF0C\u518D\u56DE\u8F66\u641C\u7D22\u7B2C\u4E00\u8BB2\uFF0C\u518D\u56DE\u8F66\u63D2\u5165 \u03B1\u3002",
              "Type //@ to list root items. Press Enter on Math, then Enter on Lecture one, then Enter to insert \u03B1."
            ),
            "//@",
            (a) => a.locations?.[0]?.startsWith(folder) && a.row.body === "\\alpha",
            t2("\u2192 \u8FDB\u5165\u76EE\u5F55\uFF0C\u2190 \u8FD4\u56DE\u3002", "Right opens a folder and Left goes back."),
            { keys: ["Enter", "Enter", "Enter"] }
          ),
          task(
            t2("\u901A\u8FC7\u522B\u540D\u76F4\u63A5\u627E\u7B14\u8BB0", "Find a note by alias"),
            t2(
              "\u8F93\u5165 //@\u4EE3\u6570\uFF0C\u8DE8\u76EE\u5F55\u67E5\u627E\u7B14\u8BB0\u522B\u540D\u3002\u6309\u56DE\u8F66\u641C\u7D22\u8FD9\u7BC7\u7B14\u8BB0\uFF0C\u518D\u56DE\u8F66\u63D2\u5165 \u03B1\u3002",
              "Type //@algebra to find a note by alias across folders. Enter searches this note, then Enter inserts \u03B1."
            ),
            "//@" + note,
            (a) => a.locations?.length === 1 && a.row.body === "\\alpha",
            t2(
              "\u8F93\u5165\u540D\u79F0\u53EF\u641C\u7D22\u5404\u5C42\uFF0C\u7559\u7A7A\u53EA\u6D4F\u89C8\u5F53\u524D\u5C42\u3002",
              "Type to search descendants. An empty query lists one level."
            ),
            { keys: ["Enter", "Enter"] }
          ),
          task(
            t2("\u9650\u5B9A\u6574\u4E2A\u6587\u4EF6\u5939", "Scope a folder"),
            t2(
              "\u8F93\u5165 //@\u6570\u5B66\uFF0C\u6309 \u2192 \u67E5\u770B\u5B50\u9879\uFF0C\u2190 \u8FD4\u56DE\u3002Ctrl/\u2318 + \u56DE\u8F66\u641C\u7D22\u6574\u4E2A\u76EE\u5F55\uFF0C\u6309 \u2193 \u9009 \u03B2\uFF0C\u518D\u56DE\u8F66\u3002",
              "Type //@Math. Right opens the folder. Left goes back. Ctrl/Cmd + Enter searches the folder. Down selects \u03B2, then Enter inserts it."
            ),
            "//@" + folder.slice(0, -1),
            (a) => a.locations?.[0] === folder && a.row.body === "\\beta",
            t2(
              "Ctrl/\u2318 + \u56DE\u8F66\u67E5\u6574\u4E2A\u76EE\u5F55\u3002",
              "Ctrl/Cmd + Enter includes enabled descendants."
            ),
            {
              keys: ["ArrowRight", "ArrowLeft", "Ctrl+Enter", "ArrowDown", "Enter"]
            }
          ),
          task(
            t2("\u76F4\u63A5\u8F93\u5165\u7B14\u8BB0\u8DEF\u5F84\u548C\u5173\u952E\u8BCD", "Type the note path and a keyword"),
            t2(
              "\u8F93\u5165 //@\u6570\u5B66/02 \u7B2C\u4E8C\u8BB2.md/beta\uFF0C\u56DE\u8F66\u63D2\u5165 \u03B2\u3002",
              "Type //@Math/02 Lecture two.md/beta and press Enter."
            ),
            "//@" + folder + t2("02 \u7B2C\u4E8C\u8BB2.md/", "02 Lecture two.md/") + "beta",
            (a) => a.locations?.[0]?.startsWith(folder) && a.row.body === "\\beta",
            t2(
              "\u70B9\u300C\u67E5\u5168\u90E8\u300D\u6216\u300C\u6307\u5B9A\u6765\u6E90\u300D\u53EF\u5E26\u7740\u5173\u952E\u8BCD\u5207\u6362\u8303\u56F4\u3002\u540C\u4E00\u6761\u7D20\u6750\u4ECD\u5728\u7ED3\u679C\u4E2D\u65F6\uFF0C\u4F1A\u7EE7\u7EED\u9009\u4E2D\u5B83\u3002",
              "All sources and Choose source keep the query and the selected snippet if it is still in the results."
            ),
            { keys: ["Enter"] }
          )
        ];
      }
      const local = id === "local";
      if (local || id === "canvas")
        return [
          task(
            local ? t2("\u6682\u5B58\u4E00\u4E2A\u89D2\u5EA6\u7B26\u53F7", "Save an angle symbol") : t2("\u5728\u5361\u7247 A \u6536\u5F55", "Save on card A"),
            local ? t2(
              "\u8F93\u5165 //. \u540E\u53EF\u641C\u7D22\u672C\u7BC7\u3002\u672A\u5339\u914D\u65F6\uFF0C\u586B\u5199 \u03B8 \u7684\u6E90\u7801\u548C\u522B\u540D th\uFF0C\u6309\u56DE\u8F66\u6536\u5F55\u3002",
              "Here //. saves locally. Name the source for \u03B8 th and press Enter."
            ) : t2(
              "\u5728\u6A21\u62DF\u767D\u677F\u7684\u6587\u672C\u5361\u7247\u91CC\uFF0C\u7528 //. \u6536\u5F55 \u03B8\uFF0C\u522B\u540D\u8BBE\u4E3A th\u3002",
              "In a simulated text card, use //. to save \u03B8 as th."
            ),
            "//.\\theta|th",
            saved,
            local ? t2(
              "\u5DF2\u5B58\u5165\u7EC3\u4E60\u7B14\u8BB0\u7684\u672C\u7BC7\u7D20\u6750\u3002\u5B9E\u9645\u4F7F\u7528\u65F6\u4E5F\u53EF\u4EE5\u9009\u4E2D\u6587\u5B57\uFF0C\u53F3\u952E\u300C\u6536\u5F55\u5230\u672C\u7BC7\u300D\u3002",
              "Saved locally. You can also right-click a selection and save to this note."
            ) : t2(
              "\u5DF2\u6536\u5F55\u5230\u6574\u5F20\u767D\u677F\u3002\u4E0B\u4E00\u6B65\u5207\u6362\u5230\u53E6\u4E00\u5F20\u5361\u7247\u3002",
              "Saved on this board. Move to a different card next."
            )
          ),
          task(
            local ? t2("\u8F6C\u6210\u901A\u7528\u7D20\u6750", "Promote the snippet") : t2("\u5728\u5361\u7247 B \u53D6\u7528", "Insert on card B"),
            local ? t2(
              "\u641C th\uFF0C\u70B9\u51FB\u5019\u9009\u672B\u5C3E\u7684\u300C\u8F6C\u901A\u7528\u300D\u3002\u8FD9\u6B21\u5148\u522B\u6309\u56DE\u8F66\u3002",
              "Search th. Click Promote at the end of the result instead of inserting it."
            ) : t2(
              "\u73B0\u5728\u662F\u540C\u4E00\u767D\u677F\u7684\u7B14\u8BB0\u5361\u7247\u3002\u641C th\uFF0C\u786E\u8BA4\u300C\u672C\u767D\u677F\u300D\u7684\u5019\u9009\u3002",
              "In a Markdown card on the same board, search th and insert the Canvas result."
            ),
            "//.th",
            local ? (a) => a.action === "promote" && a.row.body === "\\theta" : (a) => inserted("\\theta")(a) && !!a.row.source.canvas,
            local ? t2(
              "\u5DF2\u8F6C\u5165\u901A\u7528\u7EC3\u4E60\u7B14\u8BB0\u3002\u672C\u7BC7\u526F\u672C\u5DF2\u79FB\u9664\u3002",
              "Moved into the shared practice note and removed the local copy."
            ) : t2(
              "\u540C\u4E00\u767D\u677F\u7684\u5361\u7247\u5171\u4EAB\u8FD9\u6761\u7D20\u6750\u3002\u6362\u5230\u53E6\u4E00\u5F20\u767D\u677F\u5C31\u4E0D\u4F1A\u5E26\u8FC7\u53BB\u3002",
              "Cards on this board share \u03B8. Other boards do not."
            ),
            { promote: local }
          ),
          ...local ? [
            task(
              t2("\u6362\u4E00\u7BC7\u7B14\u8BB0\u518D\u8BD5", "Try another note"),
              t2(
                "\u5DF2\u5207\u6362\u5230\u7EC3\u4E60\u7B14\u8BB0 B\u3002\u518D\u641C\u4E00\u6B21 th\uFF0C\u6309\u56DE\u8F66\u3002",
                "In note B, search th again and press Enter."
              ),
              "//th",
              (a) => inserted("\\theta")(a) && !a.row.entry.localId,
              t2(
                "\u73B0\u5728\u5176\u4ED6\u7B14\u8BB0\u4E5F\u80FD\u7528 \u03B8\u3002\u5B9E\u9645\u5FEB\u6377\u6536\u5F55\u53EF\u5728\u300C\u9AD8\u7EA7\u529F\u80FD \u2192 \u4E34\u65F6\u7D20\u6750\u300D\u8BBE\u7F6E\u3002",
                "\u03B8 now works across notes. Set your local trigger under Advanced \u2192 Local capture."
              )
            )
          ] : []
        ];
      if (id === "rank")
        return [
          task(
            t2("\u5148\u7528\u4E00\u6B21 \u03B3", "Use \u03B3 once"),
            t2(
              "\u539F\u987A\u5E8F\u4E3A \u03B1\u3001\u03B2\u3001\u03B3\u3002\u5148\u641C gamma \u5E76\u63D2\u5165\uFF0C\u7EC3\u4E60\u4F1A\u8BB0\u4E0B\u8FD9\u4E00\u6B21\u4F7F\u7528\u3002",
              "The note lists \u03B1, \u03B2, \u03B3. Search gamma and insert it once."
            ),
            "//gamma",
            inserted("\\gamma"),
            t2(
              "\u5DF2\u8BB0\u5F55\u4E00\u6B21\u63D2\u5165\u3002\u518D\u6253\u5F00\u641C\u7D22\uFF0C\u770B\u770B\u7B2C\u4E00\u6761\u53D8\u6210\u4E86\u4EC0\u4E48\u3002",
              "One insertion recorded. Check which result now comes first."
            )
          ),
          task(
            t2("\u89C2\u5BDF\u987A\u5E8F\u53D8\u5316", "Compare the order"),
            t2(
              "\u53EA\u8F93\u5165 //\u3002\u8BD5\u7740\u5207\u6362\u6392\u5E8F\uFF0C\u6700\u540E\u7528\u667A\u80FD\u6392\u5E8F\u786E\u8BA4\u7B2C\u4E00\u6761 \u03B3\u3002",
              "Type // alone. Compare both orders, then accept \u03B3 first in Smart order."
            ),
            "//",
            (a) => a.query === "//" && a.sort === "smart" && a.selected === 0 && inserted("\\gamma")(a),
            t2(
              "\u667A\u80FD\u6392\u5E8F\u4F1A\u53C2\u8003\u672C\u7BC7\u4F7F\u7528\u8BB0\u5F55\u3002\u7CBE\u786E\u522B\u540D\u4ECD\u4F18\u5148\u3002\u53EF\u5728\u300C\u89E6\u53D1\u65B9\u6848 \u2192 \u65E5\u5E38\u641C\u7D22\u300D\u8C03\u6574\u3002",
              "Smart order uses this note\u2019s history. Exact aliases still win. Change it under Profiles \u2192 Search."
            ),
            { compare: true }
          )
        ];
      if (id === "pick")
        return [
          task(
            t2("\u7528\u5B57\u6BCD\u952E\u9009\u4E2D \u03B2", "Move to \u03B2 with a letter"),
            t2(
              "\u8F93\u5165 //\uFF0C\u6309 Tab \u8FDB\u5165\u9009\u62E9\u6A21\u5F0F\uFF0C\u518D\u6309\u4E0B\u65B9\u9009\u5B9A\u7684\u5B57\u6BCD\u79FB\u52A8\u5230 \u03B2\uFF0C\u56DE\u8F66\u63D2\u5165\u3002",
              "Type //, press Tab to select, use the chosen letter to move down, then press Enter to insert \u03B2."
            ),
            "//",
            (a) => a.moved && a.pick && inserted("\\beta")(a),
            t2(
              "\u9009\u5B9A\u7684\u5B57\u6BCD\u53EA\u5728\u9009\u62E9\u6A21\u5F0F\u91CC\u79FB\u52A8\u5019\u9009\u3002\u6309\u952E\u53EF\u5728\u300C\u9AD8\u7EA7\u529F\u80FD \u2192 \u81EA\u5B9A\u4E49\u641C\u7D22 \u2192 \u9009\u62E9\u4E0E\u6392\u5E8F\u300D\u81EA\u5B9A\u4E49\u3002",
              "The chosen letter navigates in selection mode. Customize it under Advanced \u2192 Custom search \u2192 Keys and ranking."
            ),
            {}
          ),
          task(
            t2("\u8BA9\u5B57\u6BCD\u6062\u590D\u8F93\u5165", "Type the letter again"),
            t2(
              "\u8FD9\u6B21\u76F4\u63A5\u8F93\u5165 //alpha\u3002\u7559\u5728\u641C\u7D22\u6A21\u5F0F\uFF0C\u5B57\u6BCD\u4F1A\u6B63\u5E38\u8F93\u5165\u3002",
              "Type //alpha directly. In search mode letters work normally."
            ),
            "//alpha",
            (a) => a.query === "//alpha" && !a.pick && inserted("\\alpha")(a),
            t2(
              "\u73B0\u5728\u4F60\u53EF\u4EE5\u6309 Tab \u5728\u8F93\u5165\u6587\u5B57\u4E0E\u64CD\u4F5C\u5019\u9009\u4E4B\u95F4\u5207\u6362\u3002",
              "Tab switches between typing and selecting."
            )
          )
        ];
      if (id === "slots")
        return [
          task(
            t2("\u7ED9 \u03B2 \u9009\u4E00\u4E2A\u4F4D\u7F6E", "Choose a key for \u03B2"),
            t2(
              "\u70B9\u4E00\u4E2A\u952E\u4F4D\u7ED1\u5B9A \u03B2\u3002\u518D\u8F93\u5165 @@ \u6253\u5F00\u72EC\u7ACB\u9762\u677F\uFF0C\u6309\u521A\u624D\u7ED1\u5B9A\u7684\u5B57\u6BCD\u3002",
              "Assign \u03B2 to a key below. Type @@ to open its own panel, then press the letter."
            ),
            "@@",
            (a) => a.profile === "symbols" && a.key?.toLowerCase() === a.binding && inserted("\\beta")(a),
            t2(
              "\u56FA\u5B9A\u952E\u4F4D\u4E0D\u968F\u6392\u5E8F\u53D8\u5316\u3002\u5148\u5728\u300C\u7ED1\u952E\u7BA1\u7406\u300D\u5F00\u542F\u5019\u9009\u7ED1\u952E\uFF0C\u518D\u70B9\u5019\u9009\u7684\u300C\u7ED1\u952E\u300D\uFF0C\u8F93\u5165\u5B57\u6BCD\u6216\u6570\u5B57\uFF0C\u56DE\u8F66\u7ED1\u5B9A\u3002\u7528 \u2191 \u2193 \u5207\u6362\u9762\u677F\u3002",
              "The key stays fixed. Enable binding under Key bindings, then click Bind on a result, type a letter or digit and press Enter. Use \u2191 \u2193 to switch panels."
            ),
            { slots: true }
          )
        ];
      if (id === "nest")
        return [
          task(
            t2("\u63D2\u5165\u5916\u5C42\u79EF\u5206", "Insert the integral"),
            t2(
              "\u63D2\u5165\u79EF\u5206\u6A21\u677F\u3002\u7B2C\u4E00\u4E2A\u7A7A\u7559\u7ED9\u88AB\u79EF\u51FD\u6570\uFF0C\u7B2C\u4E8C\u4E2A\u7A7A\u7559\u7ED9\u79EF\u5206\u53D8\u91CF\u3002",
              "Insert the integral. Its two fields are for the integrand and variable."
            ),
            "//int",
            inserted(integral),
            t2(
              "\u5149\u6807\u5DF2\u5728\u88AB\u79EF\u51FD\u6570\u7684\u4F4D\u7F6E\u3002\u4E0B\u4E00\u6B65\u5728\u8FD9\u91CC\u518D\u63D2\u5165\u4E00\u4E2A\u5206\u5F0F\u3002",
              "The caret is ready for a fraction inside the integral."
            )
          ),
          task(
            t2("\u5728\u5149\u6807\u5904\u63D2\u5165\u5206\u5F0F", "Insert a fraction inside"),
            t2(
              "\u76F4\u63A5\u8F93\u5165 //frac \u5E76\u786E\u8BA4\uFF0C\u4FDD\u7559\u5DF2\u6709\u7684\u79EF\u5206\u3002",
              "Type //frac here and accept it, keeping the integral."
            ),
            "//frac",
            (a) => inserted(fraction)(a) && a.text === "\\int_0^1 \\frac{}{}\\,d",
            t2(
              "\u73B0\u5728\u5149\u6807\u5728\u5206\u5B50\u3002\u4E0B\u4E00\u6B65\u8BD5\u8BD5\u586B\u5B8C\u5206\u6BCD\u56DE\u5230\u5916\u5C42\u3002",
              "The caret is in the numerator. Fill both fields next."
            ),
            { keep: true }
          ),
          task(
            t2("\u586B\u5B8C\u5206\u5F0F\uFF0C\u56DE\u5230\u79EF\u5206", "Return to the outer field"),
            t2(
              "\u4F9D\u6B21\u8F93\u5165 1\u3001Tab\u30012\u3001Tab\u3001x\u3002\u7B2C\u4E8C\u6B21 Tab \u4F1A\u8DF3\u5230\u5916\u5C42\u7684\u79EF\u5206\u53D8\u91CF\u3002",
              "Type 1, Tab, 2, Tab, x. The second Tab returns to the outer variable."
            ),
            "1 \u2192 Tab \u2192 2 \u2192 Tab \u2192 x",
            (a) => a.text === "\\int_0^1 \\frac{1}{2}\\,dx" && a.tabs >= 2,
            t2(
              "\u79EF\u5206\u5DF2\u586B\u597D\u3002Shift + Tab \u53EF\u8FD4\u56DE\u4E0A\u4E00\u5904\u3002\u5728\u624B\u673A\u7B14\u8BB0\u4E2D\uFF0C\u53EF\u628A\u300C\u4E0B\u4E00\u5904\u5360\u4F4D\u7B26\u6216\u5B8C\u6210\u300D\u548C\u300C\u4E0A\u4E00\u5904\u5360\u4F4D\u7B26\u300D\u52A0\u5230\u7F16\u8F91\u5668\u5DE5\u5177\u680F\u3002",
              "Shift + Tab goes back. For mobile notes, add Next placeholder or finish and Previous placeholder to the editor toolbar."
            ),
            { keep: true, typing: true, keys: ["1", "Tab", "2", "Tab", "x"] }
          )
        ];
      return [];
    }
    module2.exports = { matrix, lessons, topics, challenges, integral, fraction };
  }
});

// src/onboarding.js
var require_onboarding = __commonJS({
  "src/onboarding.js"(exports2, module2) {
    var { t: t2 } = require_language();
    var { lessons, matrix, integral, fraction } = require_lessons();
    var { expand } = require_format();
    var { keysFor, keyError, baseKeys } = require_profiles();
    var { enabled: enabled2, changeBase } = require_features();
    var { validTriggers } = require_config();
    var { button } = require_settings_view();
    function restore(m) {
      if (!m.hostPlugin) return;
      const s = m.hostPlugin.settings, id = m.topic, lab = m.session;
      const i = m.stage = Math.min(
        s.progress.steps[id || "basic"] || 0,
        m.steps.length - 1
      );
      if (!id) {
        if (i >= 2)
          lab.saveEntry({
            path: [],
            term: "\\subsetneq",
            alias: t2("\u771F\u5B50\u96C6", "subset")
          });
        if (i >= 3)
          lab.saveEntry({
            path: [t2("\u96C6\u5408", "Sets"), t2("\u5173\u7CFB", "Relations")],
            pathAliases: ["", t2("\u3011", "]")],
            term: "\\in",
            alias: t2("\u5C5E\u4E8E", "member")
          });
      } else if (i) {
        if (id === "local" || id === "canvas") {
          if (i === 1)
            lab.changeLocal(
              { path: id === "local" ? "A.md" : "Demo.canvas" },
              null,
              { term: "\\theta", alias: "th" }
            );
          else lab.saveEntry({ path: [], term: "\\theta", alias: "th" });
        }
        if (id === "rank") lab.used(lab.index.entries[2], "A.md");
        if (id === "nest") {
          const outer = expand(integral), start = outer.stops[0].pos;
          let text = outer.text, stops = outer.stops.map((s2) => s2.pos);
          if (i === 2) {
            const inner = expand(fraction);
            text = text.slice(0, start) + inner.text + text.slice(start);
            stops = [
              ...inner.stops.map((s2) => start + s2.pos),
              stops[1] + inner.text.length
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
        browseTrigger
      } = m.hostPlugin.settings;
      const session = m.session.settings;
      session.trigger = characterTriggers ? trigger : "";
      session.browseTrigger = characterTriggers ? browseTrigger : "";
      session.confirmKey = confirmKey;
      session.aliasSeparator = aliasSeparator;
      const steps = lessons(t2);
      for (const [i, step] of steps.entries()) {
        if (i === 4) continue;
        step.query = session.trigger + step.query.slice(2).replaceAll("|", () => aliasSeparator);
        if (i === 1)
          step.detail = t2("\u8F93\u5165\u516C\u5F0F\u539F\u6587\uFF0C\u7528 ", "Type the source, use ") + aliasSeparator + t2(
            " \u5206\u9694\u522B\u540D\uFF0C\u518D\u9009\u62E9\u300C\u5B58\u5165\u7D20\u6750\u7B14\u8BB0\u300D\u3002",
            " before the alias, then save to the default note."
          );
        if (i === 2) step.detail = step.detail.replace("|", () => aliasSeparator);
        if (i === 3) {
          step.check = ({ row, query }) => query === step.query && row.type === "entry" && row.body === "\\in";
          step.win = t2(
            "\u7528\u89E6\u53D1\u7B26\u548C\u4E00\u4E2A\u5206\u7EC4\u522B\u540D\u5C31\u80FD\u53D6\u51FA\u516C\u5F0F\u3002",
            "A trigger and a group alias lead straight to your formula."
          );
        }
        if (confirmKey === "space")
          step.detail = step.detail.replace("\u6309\u56DE\u8F66", "\u6309\u7A7A\u683C").replace("press Enter", "press Space");
      }
      steps[4] = {
        title: t2("\u7528\u81EA\u5DF1\u7684\u6309\u952E\u518D\u63D2\u5165\u4E00\u6B21", "Use your own keys"),
        query: session.trigger + "matrix",
        detail: t2(
          "\u73B0\u5728\u7528\u5F53\u524D\u89E6\u53D1\u7B26\u641C\u7D22\u77E9\u9635\u3002\u786E\u8BA4\u952E\u4E3A ",
          "Search for the matrix. Accept with "
        ) + {
          both: t2("\u56DE\u8F66\u6216\u7A7A\u683C", "Enter or Space"),
          enter: t2("\u56DE\u8F66", "Enter"),
          space: t2("\u7A7A\u683C", "Space")
        }[confirmKey],
        check: ({ row, key }) => row.body === matrix && (key === "Enter" || key === " "),
        win: t2(
          "\u5DF2\u638C\u63E1\u641C\u7D22\u3001\u6536\u5F55\u548C\u5206\u7EC4\u3002\u4EE5\u540E\u53EF\u5728\u300C\u6309\u952E\u4E0E\u7F16\u8F91\u300D\u7EE7\u7EED\u8C03\u6574\u3002",
          "Change these preferences any time under Controls."
        )
      };
      if (!session.trigger) {
        steps[4].detail = steps[4].detail.replace(
          "\u73B0\u5728\u7528\u5F53\u524D\u89E6\u53D1\u7B26\u641C\u7D22\u77E9\u9635\u3002",
          "\u641C\u7D22\u77E9\u9635\u3002"
        );
        for (const step of steps) {
          step.commandOnly = true;
          step.detail = t2(
            "\u5148\u70B9\u300C\u641C\u7D22\u7D20\u6750\u300D\u6A21\u62DF\u8FD0\u884C\u547D\u4EE4\u3002\u5728\u7B14\u8BB0\u4E2D\u53EF\u4F7F\u7528\u547D\u4EE4\u9762\u677F\u6216\u5FEB\u6377\u952E\u3002",
            "Click Search snippets to simulate the command. In a note, use the command palette or your hotkey. "
          ) + step.detail;
        }
      }
      m.steps = steps;
    }
    function checkpoint(m) {
      const p = m.hostPlugin;
      if (!p) return;
      const progress = p.settings.progress, key = m.topic || "basic";
      if (m.stage === m.steps.length) {
        delete progress.steps[key];
        if (key === "basic") progress.basicDone = true;
        else if ((["routes", "reader", "zoom"].includes(key) || p.settings.advanced) && !progress.done.includes(key))
          progress.done.push(key);
      } else if (key === "basic" || ["routes", "reader", "zoom"].includes(key) || p.settings.advanced)
        progress.steps[key] = m.stage;
      p.scheduleSave();
    }
    function offer(m) {
      const p = m.hostPlugin;
      if (!p) return;
      const s = p.settings, id = m.topic, stage = m.stage;
      if (id && !enabled2(
        s,
        id === "routes" ? "multi" : ["canvas", "local"].includes(id) ? "local" : "custom"
      ))
        return;
      const key = !id ? ["input", "separator"][stage] : id === "routes" && !stage ? "scope" : (id === "canvas" || id === "local") && !stage ? "local" : id === "rank" && stage === 1 ? "rank" : id === "pick" && !stage ? "pick" : id === "slots" ? "slots" : null;
      if (!key || s.progress.choices[key]) return;
      const el = m.feedback.createDiv({ cls: "ns-custom" });
      el.dataset.setup = key;
      el.createEl("strong", { text: t2("\u7528\u4E8E\u6211\u7684\u7B14\u8BB0", "Use in my notes") });
      const fields = el.createDiv({ cls: "ns-tools" });
      const field = (name, value, options) => {
        const label = fields.createEl("label");
        label.createSpan({ text: name });
        const input = label.createEl(options ? "select" : "input", {
          attr: { "aria-label": name }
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
          t2("\u65E5\u5E38\u641C\u7D22\u8303\u56F4", "Everyday scope"),
          s.quickOnly ? "quick" : "all",
          [
            ["quick", t2("\u9ED8\u8BA4\u7B14\u8BB0\u4E0E\u4E34\u65F6\u7D20\u6750", "Default + local")],
            ["all", t2("\u5168\u90E8\u5DF2\u542F\u7528\u6765\u6E90", "All enabled sources")]
          ]
        );
        el.createDiv({
          cls: "ns-help",
          text: t2(
            "\u672A\u9009\u9ED8\u8BA4\u7B14\u8BB0\u65F6\uFF0C\u5148\u67E5\u5168\u90E8\u6765\u6E90\u3002\u7EC3\u4E60\u59CB\u7EC8\u4F7F\u7528\u793A\u4F8B\u6309\u952E\u3002",
            "Without a default note, all sources are searched. Practice uses sample keys."
          )
        });
        const path = field(t2("\u8DEF\u5F84\u641C\u7D22", "Path search"), s.locationTrigger);
        read = (next) => {
          next.quickOnly = mode() === "quick";
          next.locationTrigger = path();
        };
      } else if (key === "input") {
        el.createDiv({
          cls: "ns-help",
          text: t2(
            "\u7559\u7A7A\u53EA\u7528\u547D\u4EE4\u6216\u5FEB\u6377\u952E\u3002\u53EF\u5728\u300C\u6309\u952E\u4E0E\u7F16\u8F91\u300D\u67E5\u770B\u7ED1\u5B9A\u3002",
            "Leave either blank for command or hotkey access. See Controls to check bindings."
          )
        });
        const trigger = field(t2("\u641C\u7D22", "Search"), s.trigger);
        const browse = field(t2("\u5206\u7EC4", "Browse"), s.browseTrigger);
        const dual = field(
          t2("\u4E2D\u82F1\u6587\u89E6\u53D1", "Punctuation"),
          s.dualTriggers ? "both" : "exact",
          [
            ["exact", t2("\u7CBE\u786E\u5339\u914D", "Exact")],
            ["both", t2("\u4E2D\u82F1\u6587\u901A\u7528", "Both")]
          ]
        );
        const confirm = field(t2("\u786E\u8BA4", "Accept"), s.confirmKey, [
          ["both", t2("\u56DE\u8F66\u6216\u7A7A\u683C", "Enter or Space")],
          ["enter", t2("\u56DE\u8F66", "Enter")],
          ["space", t2("\u7A7A\u683C", "Space")]
        ]);
        read = (next) => {
          const updated = changeBase(next, trigger());
          Object.assign(next, updated, {
            browseTrigger: browse() === s.browseTrigger ? updated.browseTrigger : browse(),
            confirmKey: confirm(),
            dualTriggers: dual() === "both",
            characterTriggers: s.characterTriggers !== false
          });
        };
      } else if (key === "separator") {
        const alias = field(t2("\u522B\u540D\u5206\u9694\u7B26", "Alias separator"), s.aliasSeparator);
        read = (next) => next.aliasSeparator = alias();
      } else if (key === "local") {
        const local = field(
          t2("\u672C\u7BC7\u4E0E\u767D\u677F\u641C\u7D22\u53CA\u6536\u5F55", "Search and save locally"),
          s.hereTrigger
        );
        read = (next) => next.hereTrigger = local();
      } else if (key === "rank") {
        const sort = field(
          t2("\u65E5\u5E38\u641C\u7D22\u6392\u5E8F", "Search order"),
          s.primary?.sort || "smart",
          [
            ["smart", t2("\u667A\u80FD\u6392\u5E8F", "Smart")],
            ["original", t2("\u7B14\u8BB0\u539F\u5E8F", "Original")],
            ["recent", t2("\u6700\u8FD1\u4F7F\u7528", "Recent")],
            ["frequent", t2("\u4F7F\u7528\u9891\u7387", "Frequent")]
          ]
        );
        read = (next) => next.primary = { ...next.primary, sort: sort() };
      } else if (key === "pick") {
        const current = keysFor(s, s.primary);
        const toggle = field(t2("\u5207\u6362\u6A21\u5F0F", "Switch mode"), current.toggle);
        const down = field(
          t2("\u4E0B\u4E00\u6761", "Next"),
          current.next || m.session.settings.keys.next
        );
        const up = field(t2("\u4E0A\u4E00\u6761", "Previous"), current.prev);
        read = (next) => {
          const keys = { ...current, next: down(), prev: up(), toggle: toggle() };
          if (keyError(keys) || !keys.toggle)
            throw Error(
              require_conflicts().keyMessage(keys, t2) || t2(
                "\u8BF7\u586B\u5199\u5207\u6362\u952E\uFF0C\u907F\u514D\u4E0E\u76F4\u9009\u952E\u53CA\u5176\u4ED6\u6309\u952E\u91CD\u590D\u3002",
                "Set a mode key. Use unique keys including direct keys."
              )
            );
          if (next.primary?.keys) next.primary = { ...next.primary, keys };
          else next.keys = keys;
        };
      } else if (key === "slots") {
        const entries = p.index.entries;
        if (!entries.length) {
          el.setText(
            t2(
              "\u8FDE\u63A5\u7D20\u6750\u7B14\u8BB0\u540E\uFF0C\u53EF\u5728\u89E6\u53D1\u65B9\u6848\u4E2D\u521B\u5EFA\u56FA\u5B9A\u952E\u4F4D\u3002",
              "Connect a note before setting up fixed keys."
            )
          );
          return;
        }
        const trigger = field(t2("\u72EC\u7ACB\u5165\u53E3", "Trigger"), "@@");
        const limited = entries.length > 80;
        const search = limited ? fields.createEl("input", {
          attr: {
            type: "search",
            autocapitalize: "off",
            autocorrect: "off",
            spellcheck: "false",
            placeholder: t2("\u641C\u539F\u6587\u3001\u522B\u540D\u6216\u8DEF\u5F84", "Text, alias or path")
          }
        }) : null;
        const which = field(t2("\u9009\u62E9\u771F\u5B9E\u7D20\u6750", "Choose a snippet"), "", []);
        const select = fields.querySelector("select");
        const repaint = () => {
          const query = search?.value.trim().toLowerCase();
          select.replaceChildren();
          select.createEl("option", {
            text: limited ? t2("\u6700\u591A\u663E\u793A 80 \u6761\uFF0C\u8BF7\u5148\u7B5B\u9009", "Showing up to 80. Type to narrow.") : t2("\u8BF7\u9009\u62E9", "Select"),
            attr: { value: "" }
          });
          for (let i = 0; i < entries.length && select.options.length <= 80; i++) {
            const e = entries[i];
            if (query && ![e.alias, e.body, e.source.path].some(
              (x) => x?.toLowerCase().includes(query)
            ))
              continue;
            select.createEl("option", {
              text: (e.alias || e.body).slice(0, 35) + " \xB7 " + e.source.path,
              attr: { value: String(i) }
            });
          }
        };
        if (search) search.oninput = repaint;
        repaint();
        const letter = m.binding;
        el.createDiv({
          text: t2(
            "\u5165\u53E3\u53EF\u7559\u7A7A\uFF0C\u4EC5\u7528\u547D\u4EE4\u6216\u5FEB\u6377\u952E\u3002\u65B0\u5EFA\u56FA\u5B9A\u952E\u4F4D\u65B9\u6848\uFF0C\u7ED1\u5B9A ",
            "Leave the trigger blank for command access. Create fixed profile for "
          ) + letter.toUpperCase()
        });
        read = (next) => {
          const e = entries[which()];
          if (!e || p.index.entries.filter((x) => x.key === e.key).length !== 1)
            throw Error(t2("\u8BF7\u9009\u62E9\u4E00\u6761\u552F\u4E00\u7684\u7D20\u6750\u3002", "Select a unique snippet."));
          const name = t2("\u56FA\u5B9A\u6536\u85CF ", "Favorites ") + (trigger() || letter.toUpperCase());
          if (next.profiles.some((p2) => p2.name === name))
            throw Error(t2("\u540C\u540D\u65B9\u6848\u5DF2\u5B58\u5728", "Profile exists"));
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
              slots: [e.key]
            }
          ];
        };
      }
      const status = el.createDiv({
        cls: "ns-help",
        text: t2(
          "\u4EC5\u300C\u5E94\u7528\u300D\u4F1A\u4FEE\u6539\u5B9E\u9645\u8BBE\u7F6E\u3002\u8DF3\u8FC7\u4FDD\u7559\u5F53\u524D\u503C\u3002",
          "Only Apply changes preferences. Skip keeps current values."
        )
      });
      const actions = el.createDiv({ cls: "ns-tools" });
      m.next.hidden = true;
      async function save(apply) {
        if (m.committing) return;
        m.committing = true;
        try {
          if (p.settings !== s)
            throw Error(t2("\u8BBE\u7F6E\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u8BD5", "Settings changed. Retry."));
          const next = {
            ...s,
            progress: {
              ...s.progress,
              choices: {
                ...s.progress.choices,
                [key]: apply ? "applied" : "skipped"
              }
            }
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
      button(actions, t2("\u8DF3\u8FC7", "Skip"), () => save(false), null, "ns-link");
      button(
        actions,
        t2("\u5E94\u7528\u5E76\u7EE7\u7EED", "Apply & continue"),
        () => save(true),
        "check",
        "mod-cta"
      );
    }
    module2.exports = { restore, personalize, checkpoint, offer };
  }
});

// src/tutorial.js
var require_tutorial = __commonJS({
  "src/tutorial.js"(exports2, module2) {
    var { starts, fold } = require_triggers();
    var onboarding = require_onboarding();
    var { Modal, Setting, setIcon } = require("obsidian");
    var { EditorView, ViewPlugin: ViewPlugin2 } = require("@codemirror/view");
    var { indexNote: indexNote2, addToNote: addToNote2 } = require_format();
    var { SnippetMenu: SnippetMenu2 } = require_menu();
    var { language: language2, t: t2 } = require_language();
    var {
      lessons,
      topics,
      challenges,
      matrix,
      integral,
      fraction
    } = require_lessons();
    var {
      library,
      entryKey: entryKey2,
      noteKey: noteKey2,
      localValue: localValue2,
      recordUse: recordUse2
    } = require_profiles();
    var PracticeSession = class {
      constructor(modal, id) {
        this.modal = modal;
        this.app = modal.app;
        this.menus = /* @__PURE__ */ new Set();
        this.file = { path: "Practice.md" };
        this.sources = /* @__PURE__ */ new Map([[this.file, true]]);
        this.library = library();
        this.settings = {
          advanced: !!id,
          trigger: "//",
          browseTrigger: "///",
          confirmKey: "both",
          aliasSeparator: "|",
          profiles: [],
          source: this.file.path
        };
        this.note = "";
        if (!id) this.saveEntry({ alias: "matrix", term: matrix, path: [] });
        if (id === "local" || id === "canvas")
          Object.assign(this.settings, { hereTrigger: "//.", quickOnly: true });
        if (["rank", "pick", "slots"].includes(id))
          for (const name of ["alpha", "beta", "gamma"])
            this.saveEntry({ alias: name, term: "\\" + name, path: [] });
        if (id === "pick") this.settings.keys = { next: "a" };
        if (id === "routes") {
          Object.assign(this.settings, {
            quickOnly: true,
            vaultTrigger: "",
            locationTrigger: "//@",
            hereTrigger: "//."
          });
          this.samples = [
            {
              path: t2("\u6570\u5B66/01 \u7B2C\u4E00\u8BB2.md", "Math/01 Lecture one.md"),
              aliases: [t2("\u4EE3\u6570", "algebra")],
              body: "\\alpha"
            },
            {
              path: t2("\u6570\u5B66/02 \u7B2C\u4E8C\u8BB2.md", "Math/02 Lecture two.md"),
              aliases: [],
              body: "\\beta"
            },
            {
              path: t2("\u7269\u7406/\u7B2C\u4E00\u8BB2.md", "Physics/Lecture one.md"),
              aliases: [],
              body: "\\gamma"
            }
          ];
          this.saveEntry({ path: [], term: "\\setminus", alias: "set" });
          this.changeLocal({ path: "A.md" }, null, {
            term: "\\theta",
            alias: "th"
          });
        }
        if (id === "reader" || id === "zoom") {
          this.settings.allowPreview = true;
          this.settings.manualZoom = id === "zoom";
          this.saveEntry({ alias: "demo", term: "\\frac{x^2+1}{1+x}", path: [] });
        }
        if (id === "nest") {
          this.saveEntry({ alias: "int", term: integral, path: [] });
          this.saveEntry({ alias: "frac", term: fraction, path: [] });
        }
        this.indexNote();
      }
      indexNote() {
        this.index = indexNote2(this.note);
        for (const item of [
          ...this.index.entries,
          ...this.index.headings,
          ...this.index.shortcuts
        ]) {
          item.source = this.file;
          if (item.body) item.key = entryKey2(item);
        }
        for (const source of this.samples || []) {
          this.sources.set(source, true);
          const entry = { source, path: [], body: source.body, alias: "" };
          entry.key = entryKey2(entry);
          this.index.entries.push(entry);
        }
      }
      saveEntry(row) {
        this.note = addToNote2(this.note, row, language2());
        this.indexNote();
      }
      canPromote() {
        return !!this.modal.task?.promote;
      }
      writable() {
        return false;
      }
      canDelete() {
        return false;
      }
      editorFile() {
        return this.owner;
      }
      used(e, path) {
        if (this.modal.topic === "rank") recordUse2(this.library, e.key, path);
      }
      changeLocal(owner, entry, row) {
        const all = this.library.notes[noteKey2(owner.path)] ??= [];
        all.push(localValue2(row, crypto.randomUUID()));
        this.indexNote();
      }
      promote(row) {
        const key = noteKey2(row.source.path);
        const entries = this.library.notes[key] || [];
        this.saveEntry({ path: [], term: row.body, alias: row.entry.alias });
        this.library.notes[key] = entries.filter(
          (e) => e.localId !== row.entry.localId
        );
      }
      bind(letter) {
        const keys = "asd";
        const items = this.index.entries.map((e) => e.key);
        const beta = items.splice(1, 1)[0];
        items.splice(keys.indexOf(letter), 0, beta);
        this.settings.profiles = [
          {
            id: "symbols",
            name: t2("\u6570\u5B66\u7B26\u53F7", "Symbols"),
            trigger: "@@",
            mode: "pick",
            source: "all",
            sort: "fixed",
            keys: { direct: keys },
            slots: items
          }
        ];
      }
    };
    var PracticeMenu = class extends SnippetMenu2 {
      get popupHost() {
        return this.plugin.modal.results;
      }
      keepFocus(target) {
        return !!target.closest?.(".ns-lab-controls");
      }
      position() {
        const panel = this.popup?.querySelector(".ns-source-panel");
        if (!panel || this.currentPanel === panel) return;
        this.currentPanel = panel;
        this.win.requestAnimationFrame(() => {
          if (!panel.isConnected) return;
          const frame = this.plugin.modal.contentEl, footer = frame.querySelector(".practice-actions");
          const box = panel.getBoundingClientRect(), area = frame.getBoundingClientRect();
          const end = area.bottom - (footer?.offsetHeight || 0) - 8;
          if (box.bottom > end)
            frame.scrollTop += Math.min(box.top - area.top, box.bottom - end);
        });
      }
      savedNotice() {
      }
      buildBar() {
        if (this.plugin.modal.topic === "pick" || this.plugin.modal.topic === "slots")
          super.buildBar();
      }
      onKey(e) {
        const modal = this.plugin.modal;
        if (!this.ownsKey(e)) return;
        if (e.defaultPrevented || require_keyboard().imeKey(e)) return;
        const key = e.key;
        const before = this.selected;
        super.onKey(e);
        if (!e.defaultPrevented) return;
        if (this.pick && key.toLowerCase() === this.keys?.next?.toLowerCase() && this.selected !== before)
          modal.moved = true;
        if (modal.task?.typing && e.key === "Tab" && !e.shiftKey) modal.tabs++;
      }
      async accept(key) {
        const modal = this.plugin.modal;
        const raw = this.query();
        const action = {
          query: this.profile && raw != null ? (this.profile.trigger || "") + raw.slice(this.prefix.length) : raw,
          key,
          settings: this.plugin.settings,
          selected: this.selected,
          pick: this.pick,
          profile: this.profile?.id,
          locations: this.locations,
          sort: this.profile?.sort,
          binding: modal.binding,
          viewMode: this.detail?.mode,
          zoomUsed: this.detail?.zoomUsed,
          moved: modal.moved
        };
        const row = await super.accept();
        if (row && modal.menu === this) modal.evaluate({ ...action, row });
      }
      runAction(row, action) {
        if (action === "expand") return super.runAction(row, action);
        if (action !== "promote") return;
        const modal = this.plugin.modal;
        if (!modal.task.promote) return;
        this.plugin.promote(row);
        this.close();
        this.replace(0, this.view.state.doc.length, "");
        modal.evaluate({ row, action });
      }
    };
    function btn(parent, text, run, cls = "") {
      const b = parent.createEl("button", { text, cls, attr: { type: "button" } });
      b.onclick = run;
      return b;
    }
    function mark(el, name) {
      const icon = el.createSpan({
        cls: "ns-lab-icon",
        attr: { "aria-hidden": "true" }
      });
      setIcon(icon, name);
    }
    var PracticeModal2 = class extends Modal {
      onOpen() {
        this.modalEl.classList.add("note-snippets-practice", "ns-lab");
        this.titleEl.setText(t2("\u5165\u95E8\u7EC3\u4E60", "Guided practice"));
        this.completed = new Set(this.hostPlugin?.settings.progress.done || []);
        this.basics = lessons(t2);
        const order = [
          "rank",
          "pick",
          "slots",
          "nest",
          "local",
          "canvas",
          "routes"
        ];
        this.catalog = topics(t2).sort(
          (a, b) => order.indexOf(a[0]) - order.indexOf(b[0])
        );
        this.basicStage = 0;
        this.basicNote = null;
        if (this.startTrack === "advanced")
          this.startTopic ? this.start(this.startTopic) : this.catalogView();
        else this.start();
      }
      dispose() {
        this.view?.destroy();
        this.view = null;
        this.menu = null;
        this.task = null;
      }
      frame(advanced) {
        this.dispose();
        const el = this.contentEl;
        el.empty();
        el.scrollTop = 0;
        const header = el.createDiv({ cls: "ns-lab-header" });
        const bar = header.createDiv({ cls: "ns-lab-tabs" });
        for (const [adv, label] of [
          [false, t2("\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0", "Default note")],
          [true, t2("\u9AD8\u7EA7\u5B9E\u6218", "Advanced")]
        ]) {
          const b = btn(
            bar,
            label,
            () => adv ? this.catalogView() : this.start()
          );
          if (advanced === adv) b.setAttribute("aria-current", "page");
        }
        header.createEl("small", {
          text: advanced ? t2("\u72EC\u7ACB\u793A\u4F8B \xB7 \u53EF\u8DF3\u8FC7\u8BBE\u7F6E", "Samples \xB7 Optional setup") : t2(
            "\u53EA\u4FDD\u5B58\u8FDB\u5EA6\u548C\u5DF2\u5E94\u7528\u7684\u8BBE\u7F6E",
            "Progress and applied preferences only"
          )
        });
        if (this.firstEnable)
          btn(header, t2("\u8DF3\u8FC7\u6F14\u793A", "Skip demo"), () => this.close());
        return el;
      }
      catalogView() {
        const el = this.frame(true);
        this.session = null;
        this.topic = null;
        el.createEl("h3", {
          text: t2("\u4ECA\u5929\u60F3\u8BA9\u54EA\u4E00\u6B65\u66F4\u5FEB\uFF1F", "What would you like to speed up?")
        });
        el.createDiv({
          cls: "ns-lab-copy",
          text: t2(
            "\u4EFB\u9009\u4E00\u9879\u3002\u65E0\u9700\u542F\u7528\u9AD8\u7EA7\u529F\u80FD\uFF0C\u4E5F\u4E0D\u4F1A\u6539\u52A8\u7B14\u8BB0\u6216\u6392\u5E8F\u3002",
            "Choose any exercise. No setup, note changes or usage tracking."
          )
        });
        const grid = el.createDiv({ cls: "ns-lab-catalog" });
        for (const [id, title, desc, ico] of this.catalog) {
          const group = {
            rank: t2("\u81EA\u5B9A\u4E49\u641C\u7D22", "Custom search"),
            local: t2("\u4E34\u65F6\u7D20\u6750", "Local snippets"),
            routes: t2("\u591A\u7B14\u8BB0\u641C\u7D22", "Multiple notes"),
            reader: t2("\u5C55\u5F00\u9884\u89C8", "Preview")
          }[id];
          if (group) grid.createDiv({ cls: "ns-topic-group", text: group });
          const b = btn(grid, "", () => this.start(id));
          b.dataset.lesson = id;
          const done = this.completed.has(id);
          if (this.hostPlugin?.settings.progress.steps[id])
            b.createEl("small", { text: t2("\u7EE7\u7EED", "Resume") });
          if (done) b.addClass("is-done");
          mark(b, done ? "check-circle-2" : ico);
          const info = b.createSpan();
          info.createEl("strong", { text: title });
          info.createDiv({ text: desc });
        }
        el.createDiv({
          cls: "ns-lab-foot",
          text: t2(
            "\u6B63\u5F0F\u4F7F\u7528\u65F6\uFF0C\u524D\u5F80\u300C\u8BBE\u7F6E \u2192 Note Snippets \u2192 \u9AD8\u7EA7\u529F\u80FD\u300D\u3002",
            "For everyday use, open Note Snippets \u2192 Advanced."
          )
        });
      }
      start(id = null) {
        this.topic = id;
        this.steps = id ? challenges(t2, id) : this.basics;
        this.stage = id ? 0 : this.basicStage;
        this.session = new PracticeSession(this, id);
        onboarding.restore(this);
        if (!this.hostPlugin && !id && this.basicNote) {
          this.session.note = this.basicNote;
          this.session.indexNote();
        }
        this.draw();
      }
      draw() {
        onboarding.personalize(this);
        const id = this.topic, i = this.stage, s = this.session;
        const el = this.frame(!!id);
        const task = this.task = this.steps[i];
        this.passed = false;
        this.moved = false;
        this.tabs = 0;
        this.binding = "";
        const rollback = JSON.stringify({
          note: s.note,
          settings: s.settings,
          library: s.library,
          resume: this.resume ?? null
        });
        const progress = el.createDiv({ cls: "ns-lab-progress" });
        progress.createEl("strong", {
          text: id ? this.catalog.find((r) => r[0] === id)[1] : t2("\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0", "Default note")
        });
        const meter = progress.createDiv({ cls: "ns-lab-meter" });
        this.steps.forEach(
          (_, j) => meter.createSpan({ cls: j < i ? "done" : j === i ? "now" : "later" })
        );
        progress.createSpan({ text: i + 1 + " / " + this.steps.length });
        el.createEl("h3", { text: task.title });
        this.detail = el.createDiv({ cls: "ns-lab-copy", text: task.detail });
        s.owner = { path: id === "local" && i === 2 ? "B.md" : "A.md" };
        if (id === "canvas") {
          const canvas = { path: "Demo.canvas" };
          s.owner = {
            path: canvas.path,
            canvas,
            note: i ? { path: "B.md" } : void 0
          };
          const flow = el.createDiv({ cls: "ns-lab-flow" });
          [t2("\u5361\u7247 A \xB7 \u6587\u672C", "A \xB7 Text"), t2("\u5361\u7247 B \xB7 \u7B14\u8BB0", "B \xB7 Note")].forEach(
            (label, j) => {
              if (j) mark(flow, "arrow-right");
              flow.createSpan({ cls: i === j ? "is-here" : "", text: label });
            }
          );
        }
        if (!this.hostPlugin && !id && i === 4) this.drawKeys(el);
        if (id === "pick" && !i) {
          const row = el.createDiv({ cls: "ns-lab-options" });
          row.createSpan({ text: t2("\u4E0B\u4E00\u6761", "Move down") });
          for (const key of ["a", "l"]) {
            const b = btn(row, key.toUpperCase(), () => {
              s.settings.keys.next = key;
              this.moved = false;
              for (const child of row.querySelectorAll("button"))
                child.setAttribute("aria-pressed", String(child === b));
              this.menu.close();
              this.showKeys();
              this.fill();
            });
            b.setAttribute("aria-pressed", String(key === s.settings.keys.next));
          }
        }
        if (task.slots) this.slots(el);
        if (task.compare) this.orders(el);
        const controls = el.createDiv({ cls: "ns-lab-controls" });
        const prompt = controls.createDiv({ cls: "ns-lab-query" });
        if (task.commandOnly)
          btn(
            prompt,
            t2("\u641C\u7D22\u7D20\u6750", "Search snippets"),
            () => {
              this.view.focus();
              this.menu.open(0, this.menu.profileFor("trigger"));
            },
            "ns-lab-command"
          );
        prompt.createEl("code", { text: task.query });
        if (!task.typing) {
          this.fillButton = btn(
            prompt,
            t2("\u586B\u5165\u793A\u4F8B", "Fill example"),
            () => this.fill(),
            "ns-lab-fill"
          );
          this.fillButton.disabled = !!task.slots || !this.hostPlugin && !id && i === 4;
        }
        const host = controls.createDiv({ cls: "practice-editor" });
        this.keys = controls.createDiv({ cls: "ns-lab-buttons" });
        this.results = el.createDiv({ cls: "practice-candidates" });
        this.feedback = el.createDiv({
          cls: "practice-feedback",
          attr: { role: "status", "aria-live": "polite" }
        });
        this.feedback.setText(
          task.slots ? t2("\u5148\u9009\u4E00\u4E2A\u5B57\u6BCD\uFF0C\u518D\u6253\u5F00\u9762\u677F\u3002", "Choose a letter first.") : task.typing ? t2(
            "\u53EF\u4EE5\u76F4\u63A5\u6572\u952E\uFF0C\u4E5F\u53EF\u4EE5\u70B9\u4E0A\u65B9\u6309\u952E\u3002",
            "Type or use the buttons above."
          ) : task.promote ? t2(
            "\u5019\u9009\u51FA\u73B0\u540E\uFF0C\u70B9\u300C\u8F6C\u901A\u7528\u300D\u3002",
            "Click Promote on the matching result."
          ) : t2(
            "\u53EF\u81EA\u5DF1\u8F93\u5165\uFF0C\u6216\u70B9\u300C\u586B\u5165\u793A\u4F8B\u300D\u540E\u4EB2\u624B\u786E\u8BA4\u3002",
            "Type or fill the example, then accept it yourself."
          )
        );
        const details = el.createEl("details");
        details.createEl("summary", {
          text: t2("\u67E5\u770B\u7EC3\u4E60\u7D20\u6750", "View practice snippets")
        });
        this.source = details.createEl("pre");
        this.updateSource();
        const actions = el.createDiv({ cls: "practice-actions" });
        btn(actions, t2("\u91CD\u8BD5\u672C\u6B65", "Retry step"), () => {
          const { resume, ...state } = JSON.parse(rollback);
          this.resume = resume;
          Object.assign(s, state);
          s.indexNote();
          this.draw();
        });
        if (id) btn(actions, t2("\u7EC3\u4E60\u76EE\u5F55", "All topics"), () => this.catalogView());
        this.next = btn(
          actions,
          i < this.steps.length - 1 ? t2("\u4E0B\u4E00\u6B65", "Next") : id ? t2("\u5B8C\u6210\u5E76\u8FD4\u56DE", "Finish topic") : t2("\u5B8C\u6210\u57FA\u7840\u7EC3\u4E60", "Finish essentials"),
          () => this.advance(),
          "mod-cta"
        );
        this.next.disabled = true;
        this.makeEditor(host);
        this.showKeys();
        if (task.keep) {
          const v = this.view;
          v.dispatch({
            changes: { from: 0, insert: this.resume.text },
            selection: { anchor: this.resume.pos }
          });
          this.menu.trail.positions = this.resume.stops.slice();
          this.menu.trail.i = this.resume.i;
        }
        this.view.focus();
      }
      makeEditor(host) {
        const modal = this;
        this.view = new EditorView({
          parent: host,
          root: host.ownerDocument,
          extensions: [
            EditorView.contentAttributes.of({
              "aria-label": t2("\u7EC3\u4E60\u8F93\u5165\u533A", "Practice editor")
            }),
            EditorView.lineWrapping,
            ViewPlugin2.fromClass(
              class extends PracticeMenu {
                constructor(view) {
                  super(view, modal.session);
                  modal.menu = this;
                }
              }
            ),
            EditorView.updateListener.of((u) => {
              if (modal.view !== u.view || !u.docChanged) return;
              if (modal.task?.typing) {
                queueMicrotask(() => {
                  if (modal.view === u.view) modal.evaluate({ typing: true });
                });
              }
              if (!u.transactions.some((tr) => tr.isUserEvent("input.paste")))
                return;
              const view = u.view;
              view.dom.ownerDocument.defaultView.requestAnimationFrame(() => {
                if (modal.view !== view || !view.hasFocus) return;
                const line = view.state.doc.lineAt(modal.menu.head);
                const q = line.text.slice(0, modal.menu.head - line.from);
                const start = modal.task.keep ? fold(q, !!modal.session.settings.dualTriggers).lastIndexOf("//") : 0;
                if (start >= 0 && modal.menu.triggers.some(
                  (tr) => starts(q.slice(start), tr, modal.session.settings.dualTriggers)
                ))
                  modal.menu.open(line.from + start);
              });
            })
          ]
        });
      }
      drawKeys(el) {
        const s = this.session.settings;
        const change = () => {
          this.menu?.close();
          this.fillButton.disabled = s.trigger !== ";;" || s.confirmKey !== "space";
        };
        const row = el.createDiv({ cls: "ns-lab-options" });
        new Setting(row).setName(t2("\u89E6\u53D1\u7B26", "Trigger")).addDropdown(
          (d) => d.addOption("//", "//").addOption(";;", ";;").setValue(s.trigger).onChange((v) => {
            s.trigger = v;
            change();
          })
        );
        new Setting(row).setName(t2("\u786E\u8BA4\u952E", "Accept")).addDropdown(
          (d) => d.addOption("both", t2("\u56DE\u8F66\u6216\u7A7A\u683C", "Enter or Space")).addOption("space", t2("\u4EC5\u7A7A\u683C", "Space only")).addOption("enter", t2("\u4EC5\u56DE\u8F66", "Enter only")).setValue(s.confirmKey).onChange((v) => {
            s.confirmKey = v;
            change();
          })
        );
      }
      slots(el) {
        const row = el.createDiv({ cls: "ns-lab-options" });
        for (const letter of "asd") {
          const b = btn(row, letter.toUpperCase() + "  +", () => {
            this.binding = letter;
            this.session.bind(letter);
            this.menu.close();
            for (const [j, button] of Array.from(row.children).entries()) {
              const k = "asd"[j];
              button.setAttribute("aria-pressed", String(k === letter));
              button.setText(k.toUpperCase() + (k === letter ? "  \u03B2" : "  +"));
            }
            this.fillButton.disabled = false;
            this.feedback.setText(
              t2("\u73B0\u5728\u8F93\u5165 @@\uFF0C\u518D\u6309 ", "Now type @@ and press ") + letter.toUpperCase()
            );
            this.showKeys();
            this.view.focus();
          });
          b.dataset.bind = letter;
        }
      }
      orders(el) {
        const row = el.createDiv({ cls: "ns-lab-controls ns-lab-options" });
        for (const [sort, label] of [
          ["smart", t2("\u667A\u80FD\u6392\u5E8F", "Smart")],
          ["original", t2("\u7B14\u8BB0\u539F\u5E8F", "Original")]
        ]) {
          const b = btn(row, label, () => {
            this.session.settings.primary = { sort };
            for (const child of row.children)
              child.setAttribute("aria-pressed", String(child === b));
            this.fill();
          });
          b.dataset.sort = sort;
          b.setAttribute("aria-pressed", String(sort === "smart"));
        }
      }
      showKeys() {
        this.keys.empty();
        const keys = this.task.slots ? this.binding ? [this.binding] : [] : this.topic === "pick" && !this.stage ? ["Tab", this.session.settings.keys.next, "Enter"] : this.task.keys || (this.task.promote ? [] : [
          this.session.settings.confirmKey === "space" || !this.hostPlugin && !this.topic && this.stage === 4 ? " " : "Enter"
        ]);
        for (const key of keys) {
          const b = btn(
            this.keys,
            key === " " ? t2("\u7A7A\u683C", "Space") : {
              ArrowLeft: "\u2190",
              ArrowRight: "\u2192",
              ArrowUp: "\u2191",
              ArrowDown: "\u2193"
            }[key] ?? key.toUpperCase(),
            () => {
              const target = this.menu.pickTarget || this.view.contentDOM;
              target.focus({ preventScroll: true });
              const event = new target.ownerDocument.defaultView.KeyboardEvent(
                "keydown",
                {
                  key: key === "Ctrl+Enter" ? "Enter" : key,
                  ctrlKey: key === "Ctrl+Enter",
                  bubbles: true,
                  composed: true,
                  cancelable: true
                }
              );
              if (target.dispatchEvent(event) && this.task.typing && key.length === 1)
                this.view.dispatch(this.view.state.replaceSelection(key));
            }
          );
          b.dataset.key = key;
          b.onpointerdown = (e) => e.preventDefault();
        }
      }
      fill() {
        if (this.fillButton?.disabled) return;
        const m = this.menu;
        m.close();
        this.view.focus();
        let from = 0;
        if (this.task.keep) {
          m.replace(
            0,
            this.view.state.doc.length,
            this.resume.text,
            this.resume.pos
          );
          m.trail.positions = this.resume.stops.slice();
          m.trail.i = this.resume.i;
          from = this.resume.pos;
        } else m.trail.clear();
        this.moved = false;
        m.replace(
          from,
          this.task.keep ? from : this.view.state.doc.length,
          this.task.query
        );
        m.open(from, this.task.commandOnly ? m.profileFor("trigger") : null);
      }
      updateSource() {
        this.source.setText(
          [
            this.session.note,
            ...(this.session.samples || []).map(
              (f) => f.path + " " + f.aliases.join(" ") + " \u2192 " + f.body
            ),
            ...Object.entries(this.session.library.notes).filter(([, a]) => a.length).map(
              ([k, a]) => k.slice(2) + "\n" + a.map((x) => x.alias + " \u2192 " + x.body).join("\n")
            )
          ].filter(Boolean).join("\n\n") || t2("\u6682\u65F6\u4E3A\u7A7A", "Empty")
        );
      }
      evaluate(a) {
        if (this.passed || !this.task) return;
        const text = this.view.state.doc.toString();
        this.updateSource();
        if (this.task.typing && !a.typing) return;
        const ok = this.task.check({ ...a, tabs: this.tabs, text });
        if (!ok) {
          if (!a.typing)
            this.feedback.setText(
              this.task.promote ? t2(
                "\u91CD\u65B0\u641C\u7D22 th\uFF0C\u70B9\u51FB\u300C\u8F6C\u901A\u7528\u300D\u3002",
                "Search th again and click Promote."
              ) : this.task.slots ? t2(
                "\u5148\u6253\u5F00\u9762\u677F\uFF0C\u518D\u6309\u4F60\u7ED9 \u03B2 \u7ED1\u5B9A\u7684\u5B57\u6BCD\u3002",
                "Open the panel and press your key for \u03B2."
              ) : t2(
                "\u8FD8\u5DEE\u4E00\u6B65\u3002\u53EF\u70B9\u91CD\u8BD5\uFF0C\u518D\u6309\u63D0\u793A\u64CD\u4F5C\u3002",
                "Try again and follow the prompt above."
              )
            );
          return;
        }
        this.passed = true;
        this.next.disabled = false;
        this.feedback.addClass("is-done");
        this.feedback.setText("\u2713  " + this.task.win);
        this.resume = {
          text,
          pos: this.menu.head,
          stops: this.menu.trail.positions.slice(),
          i: this.menu.trail.i
        };
        onboarding.offer(this);
        this.feedback.scrollIntoView({ block: "nearest" });
        if (this.topic && this.stage === this.steps.length - 1)
          this.completed.add(this.topic);
      }
      advance() {
        if (!this.passed) return;
        this.stage++;
        onboarding.checkpoint(this);
        if (this.stage < this.steps.length) {
          if (!this.topic) {
            this.basicStage = this.stage;
            this.basicNote = this.session.note;
          }
          this.draw();
          return;
        }
        if (this.topic) return this.catalogView();
        this.basicStage = 0;
        this.basicNote = null;
        const el = this.frame(false);
        mark(el, "check-circle-2");
        el.createEl("h3", { text: t2("\u57FA\u7840\u7EC3\u4E60\u5B8C\u6210", "Essentials complete") });
        el.createDiv({
          cls: "ns-lab-copy",
          text: t2(
            "\u53EF\u5728\u300C\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0\u300D\u9009\u62E9\u6216\u65B0\u5EFA\u7B14\u8BB0\u3002\u5DF2\u5E94\u7528\u7684\u8BBE\u7F6E\u4F1A\u4FDD\u7559\uFF0C\u7EC3\u4E60\u5185\u5BB9\u4E0D\u4F1A\u5199\u5165\u7B14\u8BB0\u3002",
            "Choose a note under Default note. Applied preferences are saved, practice text is discarded."
          )
        });
        const row = el.createDiv({ cls: "practice-actions" });
        btn(row, t2("\u770B\u770B\u9AD8\u7EA7\u7EC3\u4E60", "Explore advanced"), () => this.catalogView());
        btn(row, t2("\u5B8C\u6210", "Done"), () => this.close(), "mod-cta");
      }
      onClose() {
        this.dispose();
        this.session = null;
        this.contentEl.empty();
        this.afterClose?.();
      }
    };
    module2.exports = { PracticeModal: PracticeModal2, PracticeSession };
  }
});

// src/main.js
var { prepare } = require_search();
var { editHeading, removeHeading } = require_headings();
var { EditSnippetModal } = require_edit_modal();
var {
  profiles,
  noteKey,
  entryKey,
  localValue,
  recordUse,
  forget,
  relocate
} = require_profiles();
var {
  Plugin,
  Platform,
  getAllTags,
  Notice,
  editorInfoField,
  requireApiVersion
} = require("obsidian");
var { ViewPlugin } = require("@codemirror/view");
var {
  indexNote,
  addToNote,
  removeEntry,
  editEntry,
  setHeadingAliases,
  captureToNote
} = require_format();
var { SnippetMenu, activationCommands } = require_menu();
var { SnippetSettings } = require_settings();
var config = require_config();
var rules = require_sources();
var { enabled } = require_features();
var { PracticeModal } = require_tutorial();
var { language, t } = require_language();
function searchTerms(id) {
  if (!requireApiVersion?.("1.16.0")) return {};
  const aliases = {
    trigger: t(
      ["\u516C\u5F0F", "\u63D2\u5165\u7D20\u6750", "\u7247\u6BB5"],
      ["formula", "insert snippet", "LaTeX"]
    ),
    browseTrigger: t(["\u6807\u9898", "\u5C42\u7EA7"], ["groups", "sections"]),
    nsLocation: t(["\u6587\u4EF6\u5939", "\u7B14\u8BB0\u540D"], ["folder", "note name"]),
    nsVault: t(["\u591A\u7B14\u8BB0"], ["multiple notes"]),
    nsHere: t(["\u672C\u7BC7", "\u767D\u677F"], ["current note", "canvas"]),
    capture: t(["\u767D\u677F", "\u4FDD\u5B58\u9009\u533A"], ["canvas", "capture selection"])
  }[id];
  return Array.isArray(aliases) ? { aliases } : {};
}
module.exports = class NoteSnippets extends Plugin {
  async onload() {
    let previous;
    this.settings = await config.load(this, (version) => {
      previous = version;
    });
    this.library = this.settings.library;
    this.pendingWrite = Promise.resolve();
    this.index = indexNote("");
    this.menus = /* @__PURE__ */ new Set();
    this.sources = /* @__PURE__ */ new Map();
    const plugin = this;
    this.registerEditorExtension(
      ViewPlugin.fromClass(
        class extends SnippetMenu {
          constructor(view) {
            super(view, plugin);
            plugin.menus.add(this);
          }
        }
      )
    );
    const { vault, metadataCache, workspace } = this.app;
    this.registerEvent(
      workspace.on("active-leaf-change", () => {
        for (const m of this.menus)
          if (!m.focused) {
            if (m.mobileFields) m.cancelFields();
            m.close();
          }
      })
    );
    this.registerEvent(
      workspace.on("editor-menu", (menu, editor) => {
        const selection = editor.getSelection();
        if (!selection.trim()) return;
        const owner = this.editorFile(
          editor.cm ?? this.currentMenu(true)?.view
        );
        if (owner && enabled(this.settings, "local"))
          menu.addItem(
            (item) => item.setTitle(
              owner.canvas ? t("\u6536\u5F55\u5230\u672C\u767D\u677F", "Save to this canvas") : t("\u6536\u5F55\u5230\u672C\u7BC7", "Save to this note")
            ).setIcon("bookmark").onClick(() => this.openLocal(owner, selection))
          );
        menu.addItem(
          (item) => item.setTitle(
            this.manifest.id === "note-snippets-preview" ? t(
              "\u9884\u89C8\u7248 \xB7 \u6536\u5F55\u5230\u7D20\u6750\u7B14\u8BB0",
              "Preview \xB7 Save selection to snippet note"
            ) : t("\u6536\u5F55\u5230\u7D20\u6750\u7B14\u8BB0", "Save selection to snippet note")
          ).setIcon("bookmark-plus").onClick(
            () => new EditSnippetModal(this, { capture: selection }).open()
          )
        );
      })
    );
    this.registerEvent(
      metadataCache.on(
        "changed",
        (file, data) => void this.refreshFile(file, data)
      )
    );
    for (const event of ["create", "modify"])
      this.registerEvent(
        vault.on(event, (file) => {
          if (file.extension === "md" && (file.path === this.settings.source || event === "create" && this.isSource(file)))
            void this.refreshFile(file);
        })
      );
    this.registerEvent(
      vault.on("delete", (file) => {
        this.moveReferences(file.path, null);
        let removed = false;
        for (const src of this.sources.keys()) {
          if (src === file || src.path.startsWith(file.path + "/")) {
            this.sources.delete(src);
            removed = true;
          }
        }
        if (removed) this.publishIndex();
      })
    );
    this.registerEvent(
      vault.on("rename", (file, oldPath) => {
        this.moveReferences(oldPath, file.path);
        const primary = this.settings.source;
        if (primary === oldPath || primary.startsWith(oldPath + "/")) {
          this.settings.source = file.path + primary.slice(oldPath.length);
          void this.persist();
        }
        if (file.extension !== void 0) void this.refreshFile(file);
        else void this.reloadIndex();
      })
    );
    this.register(() => {
      this.reloadId = (this.reloadId || 0) + 1;
      this.sources.clear();
      if (this.timer) {
        clearTimeout(this.timer);
        void this.persist();
      }
    });
    let disposed = false;
    this.register(() => {
      disposed = true;
      this.updatePreview?.close();
    });
    workspace.onLayoutReady(() => {
      if (disposed) return;
      void this.reloadIndex();
      if (require_updates().notifyUpgrade(this, previous)) return;
      const state = this.settings.progress;
      if (!state.offered && !state.basicDone && !state.dismissed) {
        state.offered = true;
        this.scheduleSave();
        const box = document.createDocumentFragment();
        const text = document.createElement("div");
        text.textContent = this.manifest.name + " \xB7 " + t(
          "\u4ECE\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0\u5F00\u59CB\uFF0C\u7EC3\u4E60\u63D2\u5165\u548C\u6536\u5F55",
          "Practice inserting and saving snippets in one note"
        );
        box.append(text);
        const start = document.createElement("button");
        start.textContent = t("\u5F00\u59CB\u5165\u95E8\u7EC3\u4E60", "Start practice");
        box.append(start);
        const msg = new Notice(box, 12e3);
        start.onclick = () => {
          msg.hide();
          this.openPractice();
        };
        this.register(() => msg.hide());
      }
    });
    require_detail().registerPreviews(this);
    require_keyboard().registerRowActions(this, t);
    this.commandsAdded = /* @__PURE__ */ new Map();
    this.bindCommands();
    if (Platform?.isMobile) {
      for (const [id, name, icon, back] of [
        [
          "next-field",
          t("\u4E0B\u4E00\u5904\u5360\u4F4D\u7B26\u6216\u5B8C\u6210", "Next placeholder or finish"),
          "arrow-right-to-line",
          false
        ],
        [
          "previous-field",
          t("\u4E0A\u4E00\u5904\u5360\u4F4D\u7B26", "Previous placeholder"),
          "arrow-left-to-line",
          true
        ]
      ]) {
        this.addCommand({
          id,
          name,
          icon,
          checkCallback: (checking) => {
            const menu = this.currentMenu(false);
            if (!menu?.canStepField(back)) return false;
            return checking || menu.stepField(back, true);
          }
        });
      }
    }
    this.addCommand({
      id: "open-snippet-manager",
      name: t("\u6253\u5F00\u7D20\u6750\u7BA1\u7406\u5668", "Open snippet manager"),
      callback: () => {
        const settings = this.app.setting;
        if (!settings?.openTabById)
          return new Notice(
            t(
              "\u8BF7\u5728\u8BBE\u7F6E\u4E2D\u6253\u5F00 Note Snippets \u2192 \u7D20\u6750\u7BA1\u7406\u5668",
              "Open Settings \u2192 Note Snippets \u2192 Snippet manager"
            )
          );
        this.settingsTab.page = "source";
        settings.open();
        settings.openTabById(this.manifest.id);
      }
    });
    this.addCommand({
      id: "capture-local",
      ...searchTerms("capture"),
      name: t("\u6536\u5F55\u9009\u533A\u4E3A\u4E34\u65F6\u7D20\u6750", "Save selection as a local snippet"),
      checkCallback: (checking) => {
        if (!enabled(this.settings, "local")) return false;
        const menu = this.currentMenu(true);
        if (!menu || require_keyboard().composing(menu)) return false;
        const owner = this.editorFile(menu.view);
        if (!owner) return false;
        if (!checking) {
          const sel = menu.view.state.selection.main;
          this.openLocal(owner, menu.view.state.sliceDoc(sel.from, sel.to));
        }
        return true;
      }
    });
    this.addCommand({
      id: "start-tutorial",
      name: t("\u5F00\u59CB\u5165\u95E8\u7EC3\u4E60", "Start guided practice"),
      callback: () => this.openPractice()
    });
    this.register(() => this.practice?.close());
    this.settingsTab = new SnippetSettings(this.app, this);
    this.addSettingTab(this.settingsTab);
  }
  // Commands are registered only once per id. Obsidian owns shortcut assignment.
  bindings() {
    return [
      ...activationCommands,
      ...profiles(this.settings).slice(2).map((p) => {
        const names = {
          nsVault: ["\u641C\u7D22\u5168\u90E8\u6765\u6E90", "Search all sources"],
          nsLocation: ["\u6309\u8DEF\u5F84\u67E5\u627E\u7D20\u6750", "Find snippets by path"],
          nsHere: ["\u641C\u7D22\u4E34\u65F6\u7D20\u6750", "Search local snippets"]
        };
        const [zh, en] = p.route && names[p.id] || [
          "\u81EA\u5B9A\u4E49\u641C\u7D22 \xB7 " + p.name,
          "Custom search \xB7 " + p.name
        ];
        return ["profile-" + p.id, zh, en, p.id];
      })
    ];
  }
  bindCommands() {
    const bindings = this.bindings();
    for (const [id, caption] of this.commandsAdded)
      if (!bindings.some((b) => b[0] === id && t(b[1], b[2]) === caption) && this.removeCommand) {
        this.removeCommand(id);
        this.commandsAdded.delete(id);
      }
    for (const [id, zh, en, key] of bindings) {
      if (this.commandsAdded.has(id)) continue;
      this.addCommand({
        id,
        name: t(zh, en),
        ...searchTerms(key),
        checkCallback: (checking) => {
          if (!this.commandsAdded.has(id)) return false;
          const menu = this.currentMenu(false);
          const { context, composing, formFocused } = require_keyboard();
          if (menu && (composing(menu) || formFocused(menu) || !["editor", "results"].includes(context(menu))))
            return false;
          if (checking) return true;
          if (menu) menu.activate(key);
          else
            new Notice(
              this.currentMenu(true) ? t(
                "\u8BF7\u5148\u53D6\u6D88\u9009\u533A\uFF0C\u5C06\u5149\u6807\u653E\u5728\u8981\u63D2\u5165\u7D20\u6750\u7684\u4F4D\u7F6E\u3002",
                "Clear the selection and place the cursor where you want to insert a snippet."
              ) : t(
                "\u8BF7\u5148\u5728\u7B14\u8BB0\u6216\u767D\u677F\u5361\u7247\u4E2D\u8FDB\u5165\u7F16\u8F91\u72B6\u6001\uFF0C\u518D\u8FD0\u884C\u6B64\u547D\u4EE4\u3002",
                "Start editing a note or canvas card before running this command."
              )
            );
          return true;
        }
      });
      this.commandsAdded.set(id, t(zh, en));
    }
  }
  currentMenu(selection) {
    const leaf = this.app.workspace.activeLeaf;
    if (!leaf) return;
    const candidates = [...this.menus].filter(
      (m) => leaf.containerEl.contains(m.canvasFrame ?? m.view.dom) && !m.view.state.readOnly
    );
    let target = candidates.find((m) => m.focused);
    if (!target && !leaf.view.canvas)
      target = candidates.find((m) => m.view === leaf.view.editor?.cm);
    const selectionSet = leaf.view.canvas?.selection;
    if (!target && selectionSet?.size === 1) {
      const [node] = selectionSet;
      const matches = candidates.filter(
        (m) => node?.nodeEl?.contains(m.canvasFrame ?? m.view.dom) && m.view.dom.isConnected !== false
      );
      if (matches.length === 1) target = matches[0];
    }
    if (target && target.view.state.selection.main.empty !== selection)
      return target;
  }
  editorFile(view) {
    const workspace = this.app.workspace;
    const node = (view?.dom?.ownerDocument.defaultView?.frameElement ?? view?.dom)?.closest(".canvas-node");
    const info = editorInfoField && view?.state?.field?.(editorInfoField, false)?.file;
    const active = workspace.activeLeaf;
    const resolve = (leaf) => {
      const board = leaf?.view;
      if (!board?.canvas || board.file?.extension !== "canvas") return;
      let matched = false, note;
      if (node) {
        for (const n of board.canvas.nodes?.values() ?? []) {
          if (n.nodeEl === node || n.nodeEl?.contains(node)) {
            matched = true;
            if (n.file?.extension === "md") note = n.file;
            break;
          }
        }
      }
      if (!matched && !leaf.containerEl?.contains(node ?? view?.dom)) return;
      if (!matched && info?.extension === "md") note = info;
      return { path: board.file.path, canvas: board.file, note };
    };
    const current = resolve(active);
    if (current) return current;
    if (node) {
      for (const leaf of workspace.getLeavesOfType("canvas")) {
        if (leaf === active) continue;
        const board = resolve(leaf);
        if (board) return board;
      }
      return null;
    }
    return info || active?.view?.file || workspace.getActiveFile();
  }
  persist() {
    clearTimeout(this.timer);
    this.timer = null;
    const snapshot = JSON.parse(JSON.stringify(this.settings));
    const write = this.pendingWrite.then(() => this.saveData(snapshot));
    this.pendingWrite = write.catch(
      (err) => new Notice(
        t("\u7D20\u6750\u6570\u636E\u4FDD\u5B58\u5931\u8D25", "Could not save snippet data") + " \xB7 " + err.message
      )
    );
    return write;
  }
  scheduleSave() {
    if (!this.timer)
      this.timer = setTimeout(() => void this.persist().catch(() => {
      }), 900);
  }
  used(entry, path) {
    if (!entry?.key || !enabled(this.settings, "custom") || this.settings.track === false)
      return;
    recordUse(this.library, entry.key, path);
    this.scheduleSave();
  }
  moveReferences(before, after) {
    const moved = rules.rename(this.settings, before, after);
    if (relocate(this.library, this.settings, before, after) || moved)
      this.scheduleSave();
  }
  openLocal(owner, selection) {
    if (!selection.trim()) return;
    new EditSnippetModal(this, {
      source: owner,
      capture: selection,
      local: true
    }).open();
  }
  async changeLocal(owner, entry, value) {
    const path = owner.canvas?.path ?? owner.path;
    if (!this.app.vault.getFileByPath(path))
      throw Error(t("\u7B14\u8BB0\u5DF2\u79FB\u52A8\u6216\u5220\u9664", "Note moved or deleted"));
    const key = noteKey(path), notes = this.library.notes;
    const prev = notes[key] || [], old = prev.find((e) => e.localId === entry?.localId);
    if (entry && (!old || old.body !== entry.body || old.alias !== entry.alias || old.mathPreview !== entry.mathPreview))
      throw Error(
        t("\u7D20\u6750\u6709\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9", "Snippet changed. Select it again.")
      );
    if (value && old?.body !== value.term && prev.some((e) => e !== old && e.body === value.term))
      throw Error(
        owner.canvas ? t("\u672C\u767D\u677F\u5DF2\u6709\u76F8\u540C\u5185\u5BB9", "Already saved on this canvas") : t("\u672C\u7BC7\u5DF2\u6709\u76F8\u540C\u5185\u5BB9", "Already saved in this note")
      );
    const updated = prev.slice();
    if (!value) updated.splice(updated.indexOf(old), 1);
    else {
      const item = localValue(value, old?.localId || crypto.randomUUID());
      if (old) updated[updated.indexOf(old)] = item;
      else updated.push(item);
    }
    notes[key] = updated;
    try {
      await this.persist();
    } catch (e) {
      if (notes[key] === updated) notes[key] = prev;
      throw e;
    }
    if (!value) {
      forget(this.library, entry.key);
      this.scheduleSave();
    }
    this.refreshLocalMenus();
  }
  // Local entries are composed at query time. Keep the shared index and cached folder tree.
  refreshLocalMenus() {
    for (const menu of this.menus)
      if (menu.from !== null) {
        menu.lastQuery = null;
        menu.schedule();
      }
  }
  canPromote(row) {
    return !!row.entry?.localId && !!this.settings.source && !!this.app.vault.getFileByPath(this.settings.source);
  }
  async promote(row) {
    const e = row.entry;
    if (!e.localId) return;
    const note = this.library.notes[noteKey(row.source.path)];
    if (!note?.some(
      (x) => x.localId === e.localId && x.body === e.body && x.alias === e.alias
    ))
      throw Error(t("\u8BF7\u91CD\u65B0\u9009\u62E9\u7D20\u6750", "Choose the snippet again"));
    await this.captureSelection({
      term: e.body,
      alias: e.alias,
      path: [],
      mathPreview: e.mathPreview
    });
    await this.changeLocal(row.source, e, null);
  }
  openPractice(track = "basic", topic, firstEnable = false) {
    this.practice?.close();
    this.practice = new PracticeModal(this.app);
    this.practice.hostPlugin = this;
    this.practice.liveTrigger = this.settings.characterTriggers ? this.settings.trigger : "";
    this.practice.startTrack = track;
    this.practice.startTopic = topic;
    this.practice.firstEnable = firstEnable;
    this.practice.afterClose = () => {
      this.practice = null;
      if (this.settingsTab?.containerEl?.isConnected)
        this.settingsTab.display();
    };
    this.practice.open();
  }
  tagged(file, tag = this.settings.sourceTag) {
    if (!tag) return false;
    const cache = this.app.metadataCache.getFileCache(file);
    return !!cache && (getAllTags(cache) || []).some(
      (v) => v.toLowerCase() === tag.toLowerCase()
    );
  }
  sourceReason(file, s = this.settings) {
    return file?.extension === "md" ? rules.reason(s, file.path, () => this.tagged(file, s.sourceTag)) : "";
  }
  isSource(file) {
    if (!enabled(this.settings, "multi"))
      return file?.extension === "md" && file.path === this.settings.source;
    const match = this.sourceReason(file);
    return !!match && match !== "excluded";
  }
  otherSettings() {
    return this.app.plugins?.plugins?.[this.manifest.id === "note-snippets-preview" ? "note-snippets" : "note-snippets-preview"]?.settings;
  }
  async replaceConfig(next, backup = false) {
    if (this.configBusy)
      throw Error(t("\u914D\u7F6E\u6B63\u5728\u4FDD\u5B58", "Settings are being saved"));
    this.configBusy = true;
    try {
      await this.pendingWrite;
      const prev = this.settings;
      if (backup) await config.backup(this, prev, "import");
      this.settings = next;
      this.library = next.library;
      try {
        await this.persist();
      } catch (err) {
        this.settings = prev;
        this.library = prev.library;
        throw err;
      }
      for (const m of this.menus) m.close();
      this.bindCommands();
      if (backup || enabled(prev, "multi") !== enabled(next, "multi"))
        await this.reloadIndex();
    } finally {
      this.configBusy = false;
    }
  }
  async removeLocalBatch(rows) {
    const notes = { ...this.library.notes }, keys = /* @__PURE__ */ new Set(), groups = /* @__PURE__ */ new Map();
    for (const row of rows) {
      const path = row.source.path, key = noteKey(path);
      const old = notes[key]?.find((x) => x.localId === row.entry.localId);
      if (!old || old.body !== row.body || old.alias !== row.entry.alias || old.mathPreview !== row.entry.mathPreview)
        throw Error(
          t("\u7D20\u6750\u5DF2\u53D8\u5316\uFF0C\u8BF7\u5237\u65B0", "Snippets changed. Refresh first.")
        );
      keys.add(row.entry.key);
      if (!groups.has(key)) groups.set(key, /* @__PURE__ */ new Set());
      groups.get(key).add(old.localId);
    }
    for (const [k, ids] of groups) {
      notes[k] = notes[k].filter((e) => !ids.has(e.localId));
      if (!notes[k].length) delete notes[k];
    }
    const usage = {};
    for (const [k, stats] of Object.entries(this.library.usage))
      usage[k] = Object.fromEntries(
        Object.entries(stats).filter(([id]) => !keys.has(id))
      );
    await this.replaceConfig({ ...this.settings, library: { notes, usage } });
  }
  publishIndex() {
    if (this.tagBusy) {
      this.indexPending = true;
      return;
    }
    this.indexPending = false;
    const index = { entries: [], headings: [], shortcuts: [] };
    for (const { indexed } of [...this.sources.entries()].sort(
      ([a], [b]) => Number(b.path === this.settings.source) - Number(a.path === this.settings.source) || a.path.localeCompare(b.path)
    ).map((pair) => pair[1])) {
      if (!indexed) continue;
      for (const k of Object.keys(index))
        for (const row of indexed[k]) index[k].push(row);
    }
    index.shortcuts.sort((a, b) => b.alias.length - a.alias.length);
    this.index = index;
    for (const menu of this.menus) menu.schedule();
  }
  async refreshFile(file, data, publish = true) {
    if (!this.isSource(file)) {
      if (this.sources.delete(file) && publish) this.publishIndex();
      return;
    }
    const previous = this.sources.get(file);
    if (data !== void 0 && previous?.path === file.path && previous?.text === data && !previous.reading)
      return;
    const record = { indexed: previous?.indexed, reading: true };
    this.sources.set(file, record);
    try {
      const text = data ?? await this.app.vault.cachedRead(file);
      if (this.sources.get(file) !== record) return;
      if (previous?.path === file.path && previous?.text === text && !previous.reading) {
        this.sources.set(file, previous);
        return;
      }
      const parsed = indexNote(text, this.settings.sourceTag);
      const indexed = {};
      for (const k of ["entries", "headings", "shortcuts"])
        indexed[k] = parsed[k].map((row) => ({ ...row, source: file }));
      for (const e of indexed.entries) {
        prepare(e);
        e.key = entryKey(e);
      }
      for (const h of indexed.headings) prepare(h);
      this.sources.set(file, { text, indexed, path: file.path });
    } catch (error) {
      if (this.sources.get(file) !== record) return;
      this.sources.delete(file);
      console.error("Note Snippets: read failed", file.path, error);
    }
    if (publish) this.publishIndex();
  }
  async reloadIndex() {
    const generation = this.reloadId = (this.reloadId || 0) + 1;
    const vault = this.app.vault, s = this.settings;
    const files = (enabled(s, "multi") && (s.sourceTag || s.include?.length || s.sourceMode === "all") ? vault.getMarkdownFiles() : [vault.getFileByPath(s.source)].filter(Boolean)).filter((f) => this.isSource(f));
    this.sources.clear();
    let cursor = 0, lastYield = Date.now(), pause;
    const worker = async () => {
      while (generation === this.reloadId && cursor < files.length) {
        if (!pause && Date.now() - lastYield > 16)
          pause = new Promise(
            (resolve) => setTimeout(() => {
              lastYield = Date.now();
              pause = null;
              resolve();
            }, 0)
          );
        if (pause) {
          await pause;
          continue;
        }
        const file = files[cursor++];
        if (vault.getFileByPath(file.path) === file)
          await this.refreshFile(file, void 0, false);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(6, files.length) }, worker)
    );
    if (generation === this.reloadId) this.publishIndex();
  }
  canDelete(row) {
    return row?.type === "entry" && (!!row.entry?.localId || this.writable(row.source));
  }
  writable(file) {
    return this.sources.has(file) && (file.path === this.settings.source || this.settings.deleteTagged && this.isSource(file) && this.tagged(file));
  }
  async changeSource(row, transform) {
    const file = row.source, record = this.sources.get(file);
    const changed = () => Error(
      t(
        "\u6765\u6E90\u7B14\u8BB0\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u7D20\u6750\u3002",
        "The source changed. Select the snippet again."
      )
    );
    const valid = row.heading ? record?.indexed?.headings.includes(row.heading) : record?.indexed?.entries.includes(row.entry);
    if (!this.writable(file) || !valid) throw changed();
    try {
      await this.app.vault.process(file, (text) => {
        if (!this.writable(file) || text !== record.text || this.app.vault.getFileByPath(file.path) !== file)
          throw changed();
        return transform(text);
      });
    } finally {
      await this.refreshFile(file);
    }
  }
  deleteEntry(row) {
    if (row.entry.localId) return this.changeLocal(row.source, row.entry, null);
    return this.changeSource(row, (text) => removeEntry(text, row.entry)).then(
      () => {
        forget(this.library, row.entry.key);
        this.scheduleSave();
      }
    );
  }
  deleteHeading(row, withContents) {
    return this.changeSource(
      row,
      (text) => removeHeading(text, row.heading, withContents)
    );
  }
  async captureSelection(value) {
    const file = this.app.vault.getFileByPath(this.settings.source);
    if (!file)
      throw Error(
        t("\u8BF7\u5148\u9009\u62E9\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0", "Choose a default snippet note first")
      );
    await this.app.vault.process(
      file,
      (text) => captureToNote(text, value, language())
    );
    await this.refreshFile(file);
  }
  editSnippet(row, values) {
    if (row.entry?.localId)
      return this.changeLocal(row.source, row.entry, values);
    return this.changeSource(
      row,
      (text) => row.heading ? values.path ? editHeading(
        text,
        row.heading,
        values.path,
        values.alias,
        language()
      ) : setHeadingAliases(
        text,
        row.heading,
        values.alias.split("\u3001").map((a) => a.trim()).filter(Boolean),
        language()
      ) : editEntry(
        text,
        row.entry,
        values,
        language(),
        this.settings.sourceTag
      )
    );
  }
  async saveEntry(row) {
    const file = this.app.vault.getFileByPath(this.settings.source);
    if (file?.extension !== "md")
      throw Error(
        t(
          "\u8BF7\u5148\u5728 Note Snippets \u8BBE\u7F6E\u4E2D\u9009\u62E9\u6216\u521B\u5EFA\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0",
          "Choose or create a default note in Note Snippets settings first."
        )
      );
    await this.app.vault.process(
      file,
      (text) => addToNote(text, row, language())
    );
    await this.refreshFile(file);
  }
};
