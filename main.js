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

// src/edit-modal.js
var require_edit_modal = __commonJS({
  "src/edit-modal.js"(exports2, module2) {
    var { Modal, Notice, ButtonComponent, Component, MarkdownRenderer } = require("obsidian");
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
        this.contentEl.createEl("small", { cls: "ns-source", text: this.row.source?.path || this.plugin.settings.source || t2("\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0", "Default snippet note") });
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
          new Notice(message);
        } catch (e) {
          new Notice(e.message);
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
        this.setup(capture ? t2("\u6536\u5F55\u9009\u533A", "Save selection") : heading ? t2("\u7F16\u8F91\u6807\u9898", "Edit heading") : t2("\u7F16\u8F91\u7D20\u6750", "Edit snippet"));
        const v = {
          path: (row.heading || row.entry)?.path || [],
          alias: heading ? row.heading.aliases.join("\u3001") : row.entry?.alias || "",
          term: capture ? row.capture : row.entry?.body || "",
          mathPreview: row.entry?.mathPreview || ""
        };
        const kind = heading ? "heading" : row.entry?.cell || capture && !/\n|^\s*(?:>|\x60{3}|~{3}|\$\$)/.test(v.term) ? "table" : "block";
        let read, focus, original;
        if (plugin.settings.compactEditor) {
          original = encodeDraft(v, kind);
          const input = this.field(t2("\u5206\u7EC4\u8DEF\u5F84\u4E0E\u539F\u6587", "Path and Markdown"), original, true);
          input.classList.add("ns-compact");
          input.rows = Math.min(15, Math.max(5, original.split("\n").length + 1));
          read = () => decodeDraft(input.value, kind);
          focus = input;
          input.setSelectionRange(0, 0);
        } else {
          const path = this.field(heading ? t2("\u5B8C\u6574\u6807\u9898\u8DEF\u5F84\uFF08\u542B\u6807\u9898\u540D\uFF09", "Heading path including name") : t2("\u6240\u5728\u5206\u7EC4", "Group path"), v.path.join("/"));
          path.placeholder = t2("\u7B14\u8BB0\u5F00\u5934\uFF1B\u6216\u8F93\u5165 \u4E00\u7EA7\u6807\u9898/\u5B50\u6807\u9898", "Top of note, or Heading/Subheading");
          const list = this.contentEl.createEl("datalist");
          list.id = "ns-path-" + Date.now();
          const source = row.source?.path || plugin.settings.source;
          for (const h of plugin.index.headings.filter((h2) => h2.source.path === source)) list.createEl("option", { attr: { value: h.path.join("/") } });
          path.setAttribute("list", list.id);
          const body = heading ? null : this.field(t2("\u63D2\u5165\u5185\u5BB9", "Content"), v.term, true);
          if (body) body.rows = Math.min(12, Math.max(3, v.term.split("\n").length));
          const alias = this.field(t2("\u522B\u540D", "Aliases"), v.alias);
          alias.placeholder = t2("\u591A\u4E2A\u522B\u540D\u7528\u300C\u3001\u300D\u5206\u9694", "Separate aliases with \u3001");
          const preview = kind === "table" ? this.field(t2("\u6570\u5B66\u9884\u89C8\uFF08\u53EF\u9009\uFF09", "Math preview (optional)"), v.mathPreview) : null;
          read = () => ({ path: path.value.trim() ? path.value.split("/").map((x) => x.trim()) : [], alias: alias.value.trim(), term: body?.value ?? "", mathPreview: preview?.value ?? "" });
          focus = path;
        }
        const save = () => this.commit(() => {
          const data = read();
          if (data.path.some((s) => !s.trim()) || !heading && !data.term.trim()) throw Error(t2("\u8BF7\u68C0\u67E5\u5185\u5BB9\u53CA\u6807\u9898\u8DEF\u5F84", "Check the content and heading path"));
          return capture ? plugin.captureSelection(data) : plugin.editSnippet(row, data);
        }, t2("\u5DF2\u4FDD\u5B58\u5230\u7D20\u6750\u7B14\u8BB0", "Saved to snippet note"));
        this.footer(capture ? t2("Enter \u9ED8\u8BA4\u6536\u5F55 \xB7 Ctrl/\u2318 + Enter \u4FDD\u5B58", "Enter to capture \xB7 Ctrl/\u2318 + Enter to save") : t2("Ctrl/\u2318 + Enter \u4FDD\u5B58", "Ctrl/\u2318 + Enter to save"), capture ? t2("\u6536\u5F55", "Save selection") : t2("\u4FDD\u5B58", "Save"), save);
        this.contentEl.addEventListener("keydown", (e) => {
          if (e.key !== "Enter" || e.isComposing || e.keyCode === 229 || e.shiftKey) return;
          if (e.ctrlKey || e.metaKey || e.target.tagName === "INPUT" || capture && e.target === focus && focus.value === original) {
            e.preventDefault();
            e.stopPropagation();
            void save();
          }
        });
        focus.focus();
      }
    };
    var DeleteHeadingModal = class extends SourceModal {
      onOpen() {
        const { row, plugin } = this;
        this.setup(t2("\u5220\u9664\u6807\u9898", "Delete heading") + " \xB7 " + row.heading.name);
        const record = plugin.sources.get(row.source);
        if (!record?.indexed?.headings.includes(row.heading)) {
          this.close();
          new Notice(t2("\u6765\u6E90\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9", "Source changed. Select again."));
          return;
        }
        const tree = previewTree(record.text, row.heading);
        const area = this.contentEl.createDiv({ cls: "ns-tree" });
        this.renderer = new Component();
        this.renderer.load();
        const render = (host, node) => {
          if (node.body) {
            const el = host.createDiv({ cls: "markdown-rendered ns-section-body" });
            MarkdownRenderer.render(this.app, node.body, el, row.source.path, this.renderer).catch(() => {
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
        if (!tree.children.length && !tree.body) area.createEl("small", { text: t2("\u7A7A\u6807\u9898", "Empty heading") });
        const opt = this.contentEl.createEl("label", { cls: "ns-danger-option" }), checkbox = opt.createEl("input", { attr: { type: "checkbox" } });
        opt.createSpan({ text: t2("\u540C\u65F6\u5220\u9664\u5168\u90E8\u5B50\u6807\u9898\u53CA\u5185\u5BB9", "Also delete all descendants and content") });
        const submit = () => this.commit(() => plugin.deleteHeading(row, checkbox.checked), t2("\u5DF2\u5220\u9664\u6807\u9898", "Heading deleted"));
        this.footer(t2("\u9ED8\u8BA4\u4FDD\u7559\u7D20\u6750\uFF0C\u5B50\u6807\u9898\u63D0\u5347\u4E3A\u9876\u5C42\u3002", "Content is kept; child headings become top-level."), t2("\u4EC5\u5220\u9664\u6807\u9898", "Remove heading"), submit);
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

// src/search.js
var require_search = __commonJS({
  "src/search.js"(exports2, module2) {
    var { searchKey, sameName, scopeKey } = require_format();
    function parseQuery(raw, separator) {
      const parts = [], pathAliases = [];
      let field = "", alias = "", inAlias = false, wiki = false, url = false;
      for (let i = 0; i < raw.length; i++) {
        const ch = raw[i];
        if (raw.startsWith("[[", i)) wiki = true;
        if (raw.startsWith("]]", i)) wiki = false;
        if (raw.startsWith("://", i)) url = true;
        if (!wiki && raw[i - 1] !== "\\") {
          if (ch === "/" && !url) {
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
    function matchRank(fields, query) {
      const values = fields.filter(Boolean).map(searchKey);
      if (values.some((v) => v === query)) return 0;
      if (values.some((v) => v.startsWith(query))) return 1;
      return values.some((v) => v.includes(query)) ? 2 : 3;
    }
    function candidates(index, raw, browse, separator, source, writable) {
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
        separator
      );
      if (shortcut) {
        q.path.unshift(...shortcut.path);
        q.pathAliases.unshift(...shortcut.path.map(() => ""));
      }
      const initial = !browse && !raw.trim();
      const key = scopeKey(q.path);
      const under = (path) => q.path.every((p, i) => path[i] != null && sameName(p, path[i]));
      const query = searchKey(q.term);
      let result = [];
      const direct = browse || initial || shortcut && !q.term;
      if (q.explicitAlias && writable) {
        const exact = [];
        for (const h of index.headings) {
          if ((!source || h.source === source) && writable(h.source) && scopeKey(h.path) === scopeKey([...q.path, q.term]))
            exact.push({ type: "alias", heading: h, source: h.source, alias: q.alias, label: h.name });
        }
        for (const e of index.entries) {
          if ((!source || e.source === source) && writable(e.source) && scopeKey(e.path) === key && sameName(e.body, q.term))
            exact.push({ type: "alias", entry: e, source: e.source, alias: q.alias, label: e.body });
        }
        if (exact.length) return exact;
      }
      if (browse || !initial && !q.explicitAlias) {
        for (const h of index.headings) {
          if (source && h.source !== source) continue;
          const parent = h.path.slice(0, -1);
          if (direct ? scopeKey(parent) !== key : !under(parent)) continue;
          const rank = matchRank([h.name, ...h.aliases], query);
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
        if (direct ? scopeKey(e.path) !== key : !under(e.path)) continue;
        const rank = matchRank([e.alias, ...(e.alias || "").split("\u3001"), e.body], query);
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
      if (!result.length && q.term && !q.path.some((p) => !p))
        result.push({ type: "add", label: "\u5B58\u5165\u7D20\u6750\u7B14\u8BB0", ...q });
      return result;
    }
    module2.exports = { candidates, parseQuery };
  }
});

// src/menu.js
var require_menu = __commonJS({
  "src/menu.js"(exports2, module2) {
    var { EditSnippetModal: EditSnippetModal2, DeleteHeadingModal } = require_edit_modal();
    var { Notice, MarkdownRenderer, Component, Keymap } = require("obsidian");
    var { candidates } = require_search();
    var { t: t2 } = require_language();
    var { expand, previewMarkdown } = require_format();
    var activationCommands2 = [
      ["search-snippets", "\u641C\u7D22\u7D20\u6750", "Search snippets", "trigger"],
      ["browse-snippet-headings", "\u6D4F\u89C8\u7D20\u6750\u5206\u7EC4", "Browse snippet headings", "browseTrigger"]
    ];
    var SnippetMenu2 = class {
      constructor(view, plugin) {
        this.view = view;
        this.plugin = plugin;
        this.rows = [];
        this.stops = [];
        this.first = null;
        this.from = null;
        this.key = (e) => this.onKey(e);
        this.keyUp = (e) => {
          if (e.key === "/" && this.first) this.first.sealed = true;
        };
        this.outside = (e) => {
          if (this.popup?.contains(e.target)) return;
          this.first = null;
          this.stops = [];
          this.close();
        };
        this.reposition = () => {
          if (this.popup) this.schedule();
        };
        this.bindInputWindow = () => {
          const win = view.contentDOM.ownerDocument.defaultView;
          if (!win || win === this.win) return;
          this.listeners?.abort();
          if (this.win) {
            this.win.cancelAnimationFrame(this.frame);
            this.frame = 0;
            this.close();
          }
          this.win = win;
          this.listeners = new win.AbortController();
          const options = { capture: true, signal: this.listeners.signal };
          win.addEventListener("keydown", this.key, options);
          win.addEventListener("keyup", this.keyUp, options);
          const host = this.canvasFrame?.ownerDocument.defaultView;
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
      get focused() {
        const el = this.view.contentDOM;
        return el.contains(el.ownerDocument.activeElement);
      }
      update(u) {
        this.bindInputWindow();
        if (this.first?.sealed && (u.docChanged || u.selectionSet))
          this.first = null;
        if (this.first && u.docChanged)
          this.first.changes = this.first.changes.compose(u.changes);
        if (this.stops.length && u.docChanged)
          this.stops = this.stops.map((p) => u.changes.mapPos(p, 1));
        if (this.from !== null && (u.docChanged || u.selectionSet || u.viewportChanged))
          this.schedule();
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
      get trigger() {
        return this.plugin.settings.trigger;
      }
      get triggers() {
        return [this.trigger, this.plugin.settings.browseTrigger].sort(
          (a, b) => b.length - a.length
        );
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
        return !text.includes("\n") && this.triggers.some((t3) => text.startsWith(t3)) ? text : null;
      }
      open(from) {
        this.first = null;
        this.from = from;
        this.selected = 0;
        this.lastQuery = null;
        this.refresh();
      }
      close() {
        this.releasePreviews();
        this.resetDelete();
        this.scope = null;
        this.from = null;
        this.rows = [];
        this.popup?.remove();
        this.popup = null;
      }
      releasePreviews() {
        this.observer?.disconnect();
        this.previews?.unload();
        this.previews = null;
      }
      refresh() {
        if (this.from === null) return;
        const raw = this.query();
        if (raw === null || !this.focused) {
          this.close();
          return;
        }
        if (this.lastQuery !== raw || this.lastIndex !== this.plugin.index) {
          this.resetDelete();
          this.lastQuery = raw;
          this.lastIndex = this.plugin.index;
          this.selected = 0;
          const prefix = this.triggers.find((t3) => raw.startsWith(t3));
          this.browse = prefix === this.plugin.settings.browseTrigger;
          if (this.scope && !raw.startsWith(this.scope.prefix)) this.scope = null;
          this.rows = candidates(
            this.plugin.index,
            raw.slice(prefix.length),
            this.browse,
            this.plugin.settings.aliasSeparator,
            this.scope?.source,
            this.plugin.writable?.bind(this.plugin)
          );
          this.draw();
        }
        this.position();
      }
      draw() {
        const doc = this.popupHost.ownerDocument;
        if (!this.popup) {
          this.popup = doc.createElement("div");
          this.popup.className = "note-snippets-menu";
          this.popup.setAttribute("role", "listbox");
          this.popupHost.append(this.popup);
          this.popup.addEventListener("pointerdown", (e) => e.preventDefault());
          this.popup.addEventListener("scroll", () => {
            const pop = this.popup;
            if (pop && pop.scrollTop + pop.clientHeight >= pop.scrollHeight - 12)
              this.appendRows(this.rendered, this.rendered + 35);
          });
          this.popup.addEventListener("click", (e) => {
            e.preventDefault();
            const row = e.target.closest("[data-index]");
            if (row) {
              const index = Number(row.dataset.index);
              const action = e.target.closest("button[data-action]")?.dataset.action;
              if (action) {
                if (this.selected !== index) {
                  this.resetDelete();
                  this.popup.children[this.selected]?.classList.remove("is-selected");
                  this.popup.children[this.selected]?.setAttribute("aria-selected", "false");
                  this.selected = index;
                  row.classList.add("is-selected");
                  row.setAttribute("aria-selected", "true");
                }
                void this.runAction(this.rows[index], action);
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
        this.rendered = 0;
        if (!this.rows.length) {
          this.popup.textContent = this.plugin.sources.size ? t2("\u6CA1\u6709\u5339\u914D\u9879", "No matches") : t2(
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
              this.observer.unobserve(target);
              const row = this.rows[Number(target.parentElement.dataset.index)];
              MarkdownRenderer.render(
                this.plugin.app,
                previewMarkdown(row),
                target,
                row.source.path,
                component
              ).then(() => {
                if (target.isConnected) this.schedule();
              }).catch(() => {
                target.textContent = row.body;
              });
            }
          },
          { root: this.popup, rootMargin: "80px" }
        );
        this.appendRows(0, Math.max(35, this.selected + 1));
        this.popup.querySelector(".is-selected")?.scrollIntoView({ block: "nearest" });
      }
      appendRows(first, end) {
        this.rows.slice(first, end).forEach((row, offset) => {
          const item = this.popup.ownerDocument.createElement("div");
          item.className = "suggestion-item" + (first + offset === this.selected ? " is-selected" : "");
          item.dataset.index = String(first + offset);
          item.setAttribute("role", "option");
          item.setAttribute(
            "aria-selected",
            String(first + offset === this.selected)
          );
          this.popup.append(item);
          if (row.type === "entry") {
            const preview = item.ownerDocument.createElement("div");
            preview.className = "markdown-rendered note-snippet-preview";
            item.setAttribute("aria-label", row.body);
            item.append(preview);
            this.observer.observe(preview);
          } else {
            item.textContent = row.type === "heading" ? "\u25B8 " + row.label : row.type === "alias" ? (row.alias ? t2("\u6DFB\u52A0\u522B\u540D", "Add alias") : t2("\u6E05\u9664\u522B\u540D", "Clear aliases")) + " \xB7 " + row.label + (row.alias ? " \u2192 " + row.alias : "") + " \xB7 " + row.source.path : t2("\u5B58\u5165\u7D20\u6750\u7B14\u8BB0", "Save to default note");
          }
          const actions = this.plugin.canDelete?.(row) ? ["delete", "edit"] : row.type === "heading" && row.heading && this.plugin.writable?.(row.source) ? ["delete", "edit"] : [];
          for (const action of actions) {
            const button = item.ownerDocument.createElement("button");
            button.type = "button";
            button.tabIndex = -1;
            button.dataset.action = action;
            button.className = "note-snippets-delete";
            button.setAttribute("aria-label", this.actionLabel(action));
            button.textContent = this.actionLabel(action);
            button.title = button.textContent + " \xB7 " + row.source.path;
            item.append(button);
          }
        });
        this.rendered = Math.min(this.rows.length, end);
      }
      actionLabel(action) {
        return action === "delete" ? t2("\u5220\u9664", "Delete") : t2("\u7F16\u8F91", "Edit");
      }
      selectAction(row, button) {
        this.resetDelete();
        if (!button) return;
        const action = button.dataset.action;
        this.deleteAction = { row, button, action };
        button.classList.add("is-armed");
        button.textContent = (action === "delete" ? t2("\u786E\u8BA4\u5220\u9664", "Confirm deletion") : this.actionLabel(action)) + " \u21B5";
      }
      resetDelete() {
        if (!this.deleteAction) return;
        const { button, action } = this.deleteAction;
        button.classList.remove("is-armed");
        button.setAttribute("aria-label", this.actionLabel(action));
        button.textContent = this.actionLabel(action);
        this.deleteAction = null;
      }
      runAction(row, action) {
        if (action === "delete" && !row.heading) return this.requestDelete(row);
        if (!this.plugin.writable(row.source)) return;
        const { from, head } = this, doc = this.view.state.doc;
        this.close();
        const ModalClass = action === "delete" ? DeleteHeadingModal : EditSnippetModal2;
        new ModalClass(this.plugin, row, () => {
          if (this.view.dom.isConnected && this.view.state.doc === doc && this.head === head)
            this.replace(from, head, "");
        }).open();
      }
      async requestDelete(row) {
        if (this.deleting || !this.plugin.canDelete?.(row)) return;
        if (this.plugin.settings.confirmDelete && (this.deleteAction?.row !== row || this.deleteAction.action !== "delete")) {
          this.selectAction(row, this.popup.children[this.selected].querySelector('[data-action="delete"]'));
          return;
        }
        this.resetDelete();
        this.deleting = true;
        try {
          await this.plugin.deleteEntry(row);
          new Notice(t2("\u5DF2\u4ECE\u6765\u6E90\u7B14\u8BB0\u5220\u9664\u7D20\u6750", "Deleted snippet from source"));
        } catch (error) {
          new Notice(error.message);
        } finally {
          this.deleting = false;
          this.refresh();
        }
      }
      get popupHost() {
        return (this.canvasFrame?.ownerDocument ?? this.view.dom.ownerDocument).body;
      }
      position() {
        if (!this.popup) return;
        const rect = this.view.coordsAtPos(this.head);
        if (!rect) {
          this.close();
          return;
        }
        const pop = this.popup;
        const win = pop.ownerDocument.defaultView;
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
        const below = bottom + 4;
        const roomBelow = Math.max(0, win.innerHeight - below - 4);
        const roomAbove = Math.max(0, top - 8);
        pop.style.setProperty(
          "--snippet-room",
          Math.max(roomBelow, roomAbove) + "px"
        );
        pop.style.left = Math.max(
          4,
          Math.min(left, win.innerWidth - pop.offsetWidth - 6)
        ) + "px";
        pop.style.top = (pop.offsetHeight <= roomBelow ? below : Math.max(4, top - pop.offsetHeight - 4)) + "px";
      }
      async accept() {
        const row = this.rows[this.selected];
        if (!row) return;
        const from = this.from, head = this.head;
        if (row.type === "heading") {
          const prefix = this.plugin.settings.browseTrigger + row.path.join("/") + "/";
          this.scope = { prefix, source: row.source };
          this.replace(from, head, prefix);
          this.refresh();
          return;
        }
        if (row.type === "alias") {
          if (this.saving) return;
          this.saving = true;
          const raw = this.query();
          try {
            const aliases = row.heading ? row.heading.aliases : row.entry.alias.split("\u3001");
            const alias = row.alias ? [...new Set([...aliases, ...row.alias.split("\u3001")].map((s) => s.trim()).filter(Boolean))].join("\u3001") : "";
            await this.plugin.editSnippet(row, { alias, term: row.entry?.body, path: row.entry?.path });
            if (this.from === from && this.head === head && this.query() === raw) {
              this.close();
              this.replace(from, head, "");
            }
            new Notice(t2("\u522B\u540D\u5DF2\u66F4\u65B0", "Aliases updated"));
          } catch (e) {
            new Notice(e.message);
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
            await this.plugin.saveEntry(row);
            this.savedNotice();
          } catch (e) {
            new Notice(t2("\u6536\u5F55\u5931\u8D25\uFF1A", "Could not save: ") + e.message);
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
        this.stops = [];
        this.replace(from, head, text, from + (stops[0]?.pos ?? text.length));
        this.stops = stops.slice(1).map((s) => from + s.pos);
        if (stops.length && stops.at(-1).pos !== text.length)
          this.stops.push(from + text.length);
        return row;
      }
      savedNotice() {
        new Notice(t2("\u5DF2\u5B58\u5165\u7D20\u6750\u7B14\u8BB0", "Saved to default note"));
      }
      activate(key) {
        this.view.contentDOM.focus();
        const from = this.from ?? this.head;
        this.replace(from, this.head, this.plugin.settings[key]);
        this.open(from);
      }
      activationBinding(event) {
        if (!this.canvasFrame && this.from === null || !this.plugin.manifest || !this.view.state.selection.main.empty) return;
        const modifiers = Keymap.getModifiers(event);
        const manager = this.plugin.app.hotkeyManager;
        for (const [id, , , key] of activationCommands2) {
          const command = this.plugin.manifest.id + ":" + id;
          const bindings = manager?.getHotkeys(command) ?? [];
          if (bindings.some(
            (binding) => Keymap.compileModifiers(binding.modifiers) === modifiers && (binding.code ? binding.code === event.code : binding.key?.toLowerCase() === event.key.toLowerCase())
          )) return key;
        }
      }
      onKey(e) {
        const v = this.view;
        if (!e.composedPath().includes(v.contentDOM) || v.state.readOnly || e.isComposing || e.keyCode === 229 || v.composing)
          return;
        if (e.key === "Shift" || e.key === "AltGraph") return;
        const eat = () => {
          e.preventDefault();
          e.stopImmediatePropagation();
        };
        const activation = this.activationBinding(e);
        if (activation) {
          eat();
          if (!e.repeat && this.query() !== this.plugin.settings[activation]) this.activate(activation);
          return;
        }
        const modified = e.ctrlKey || e.altKey || e.metaKey;
        if (this.from !== null) {
          this.refresh();
          if (this.from !== null && !modified) {
            const row = this.rows[this.selected];
            if (e.key === "Enter" && (e.repeat || this.deleting)) {
              eat();
              return;
            }
            if (["ArrowRight", "ArrowLeft"].includes(e.key) && !e.shiftKey) {
              eat();
              const buttons = Array.from(this.popup.children[this.selected]?.querySelectorAll("button[data-action]") || []);
              const at = buttons.indexOf(this.deleteAction?.button);
              const next = e.key === "ArrowRight" ? Math.min(at + 1, buttons.length - 1) : at - 1;
              this.selectAction(row, buttons[next]);
              return;
            }
            if (this.deleteAction) {
              if (e.key === "Enter" || e.key === "Backspace" || e.key === "Delete") {
                eat();
                if (e.key === "Enter" && !e.repeat) void this.runAction(row, this.deleteAction.action);
                return;
              }
              this.resetDelete();
              if (["Escape", "ArrowLeft", " "].includes(e.key)) {
                eat();
                return;
              }
            }
            if (!e.shiftKey && (e.key === "ArrowLeft" || e.key === "Delete")) {
              eat();
              return;
            }
            if (e.key === "Escape") {
              eat();
              this.close();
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
              if (!this.rows.length) return;
              const previous = this.popup.children[this.selected];
              previous?.classList.remove("is-selected");
              previous?.setAttribute("aria-selected", "false");
              this.selected = (this.selected + (e.key === "ArrowDown" ? 1 : -1) + this.rows.length) % this.rows.length;
              if (this.selected >= this.rendered)
                this.appendRows(this.rendered, this.selected + 1);
              const current = this.popup.children[this.selected];
              current.classList.add("is-selected");
              current.setAttribute("aria-selected", "true");
              current.scrollIntoView({ block: "nearest" });
              this.position();
              return;
            }
            const mode = this.plugin.settings.confirmKey;
            const confirm = e.key === "Enter" && mode !== "space" || e.key === " " && !e.shiftKey && mode !== "enter";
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
          if (modified || !["Process", "Dead", "Unidentified"].includes(e.key))
            this.close();
        }
        if (e.key === "Tab" && !modified && !e.shiftKey && this.stops.length) {
          eat();
          const anchor = this.stops.shift();
          v.dispatch({ selection: { anchor }, scrollIntoView: true });
          return;
        }
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape"].includes(
          e.key
        ))
          this.stops = [];
        if (this.plugin.settings.characterTriggers === false) return;
        const s = v.state, triggers = this.triggers, head = this.head;
        const pending = this.first;
        this.first = null;
        if (modified || !s.selection.main.empty && !pending || e.key.length !== 1)
          return;
        if (e.key === "/" && pending && pending.changes.length === pending.doc.length && pending.changes.newLength === s.doc.length) {
          eat();
          this.stops = [];
          const undo = pending.changes.invert(pending.doc);
          v.dispatch({
            changes: undo.compose(pending.docChanges),
            selection: { anchor: pending.at + 2 },
            userEvent: "input"
          });
          if (triggers.includes("//")) this.open(pending.at);
          return;
        }
        if (!s.selection.main.empty) return;
        for (const tr of triggers) {
          const start = head - tr.length + 1;
          if (e.key === tr.at(-1) && start >= 0 && s.sliceDoc(start, head) === tr.slice(0, -1) && !s.sliceDoc(Math.max(0, start - 1), start).endsWith(":")) {
            eat();
            this.stops = [];
            this.replace(head, head, e.key);
            this.open(start);
            return;
          }
        }
        if (triggers.some((t3) => t3.startsWith("//")) && e.key === "/" && !s.sliceDoc(Math.max(0, head - 1), head).endsWith(":")) {
          this.first = {
            at: head,
            doc: s.doc,
            changes: s.changes([]),
            docChanges: s.changes({ from: head, insert: "//" })
          };
        }
      }
      destroy() {
        this.win.cancelAnimationFrame(this.frame);
        this.close();
        this.view.contentDOM.removeEventListener("focus", this.bindInputWindow, true);
        this.listeners.abort();
        this.plugin.menus.delete(this);
      }
    };
    module2.exports = { SnippetMenu: SnippetMenu2, activationCommands: activationCommands2 };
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

// src/settings.js
var require_settings = __commonJS({
  "src/settings.js"(exports2, module2) {
    var {
      PluginSettingTab,
      Setting,
      FuzzySuggestModal,
      Notice,
      normalizePath
    } = require("obsidian");
    var { language: language2, t: t2 } = require_language();
    var exampleZh = require__();
    var exampleEn = require_Sample_snippets();
    var defaults2 = {
      source: "",
      sourceTag: "#tp",
      trigger: "//",
      browseTrigger: "///",
      aliasSeparator: "|",
      confirmKey: "both",
      characterTriggers: true,
      deleteTagged: false,
      confirmDelete: true,
      compactEditor: false
    };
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
      }
      async save(key, value) {
        const p = this.plugin;
        if (p.settings[key] === value) return;
        p.settings[key] = value;
        await p.saveData(p.settings);
        if (key === "source" || key === "sourceTag") await p.reloadIndex();
        else for (const menu of p.menus) menu.close();
        this.drawGuide();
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
          new Notice(
            t2(
              "\u5DF2\u9009\u7528\u793A\u4F8B\u3002\u6253\u5F00\u53E6\u4E00\u7BC7\u7B14\u8BB0\uFF0C\u8F93\u5165 ",
              "Sample selected. In another note, type "
            ) + this.plugin.settings.trigger + "matrix"
          );
        } catch (e) {
          new Notice(t2("\u521B\u5EFA\u793A\u4F8B\u5931\u8D25\uFF1A", "Could not create sample: ") + e.message);
        } finally {
          this.creating = false;
        }
      }
      textField(key, name, description, validate) {
        const setting = new Setting(this.containerEl).setName(name).setDesc(description);
        setting.addText((input) => {
          input.setValue(this.plugin.settings[key]);
          input.inputEl.addEventListener("change", async () => {
            const value = input.getValue().trim();
            const error = validate(value);
            if (error) {
              new Notice(error);
              input.setValue(this.plugin.settings[key]);
              return;
            }
            const normalized = key === "sourceTag" && value ? "#" + value.replace(/^#/, "") : value;
            input.setValue(normalized);
            await this.save(key, normalized);
          });
        });
      }
      display() {
        const el = this.containerEl;
        el.empty();
        const p = this.plugin;
        const heading = (zh, en) => new Setting(el).setName(t2(zh, en)).setHeading();
        heading("\u5F00\u59CB\u4F7F\u7528", "Get started");
        new Setting(el).setName(t2("\u5165\u95E8\u7EC3\u4E60", "Guided practice")).setDesc(
          t2(
            "\u5728\u4E34\u65F6\u7D20\u6750\u7B14\u8BB0\u91CC\u7EC3\u4E60\u63D2\u5165\u516C\u5F0F\u3001\u7ED9\u7D20\u6750\u53D6\u540D\u3001\u5EFA\u7ACB\u5206\u7EC4\u548C\u4FEE\u6539\u786E\u8BA4\u952E\u3002",
            "Insert a formula, give it an alias, organize a group and try a different confirmation key in a temporary practice note."
          )
        ).addButton(
          (b) => b.setCta().setButtonText(t2("\u5F00\u59CB\u7EC3\u4E60", "Start practice")).onClick(() => p.openPractice())
        );
        new Setting(el).setName(t2("\u7528\u793A\u4F8B\u5EFA\u7ACB\u7D20\u6750\u7B14\u8BB0", "Start with a sample note")).setDesc(
          t2(
            "\u65B0\u5EFA\u4E00\u7BC7\u542B\u516C\u5F0F\u548C\u590D\u4E60\u6846\u7684\u7B14\u8BB0\uFF0C\u5E76\u628A\u5B83\u8BBE\u4E3A\u65B0\u7D20\u6750\u7684\u4FDD\u5B58\u4F4D\u7F6E\u3002\u5728\u53E6\u4E00\u7BC7\u7B14\u8BB0\u8F93\u5165 ",
            "Create a note with formulas and a review callout and use it as the destination for new saves. In another note, type "
          ) + p.settings.trigger + "matrix" + t2(
            "\uFF0C\u786E\u8BA4\u540E\u53EF\u76F4\u63A5\u586B\u5199\u77E9\u9635\u3002",
            " and accept to start filling in a matrix."
          )
        ).addButton(
          (b) => b.setButtonText(t2("\u521B\u5EFA\u5E76\u9009\u7528\u793A\u4F8B", "Create and select sample")).onClick(() => this.createSample())
        );
        heading("\u7D20\u6750\u6765\u6E90", "Snippet sources");
        let pathBox;
        const choose = async (value) => {
          let path = normalizePath(value.trim().replace(/\\/g, "/"));
          if (!/\.md$/i.test(path)) path += ".md";
          const file = this.app.vault.getFileByPath(path);
          if (file?.extension !== "md") {
            pathBox.setValue(p.settings.source);
            new Notice(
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
            "\u6240\u6709\u65B0\u6536\u5F55\u7684\u7D20\u6750\u90FD\u5199\u5165\u8FD9\u91CC\u3002\u53EF\u8F93\u5165\u5B50\u6587\u4EF6\u5939\u8DEF\u5F84\uFF0C\u6216\u4ECE\u5217\u8868\u4E2D\u9009\u62E9\u3002",
            "New snippets are saved here. Enter a vault-relative path or choose a note."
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
        this.textField(
          "sourceTag",
          t2("\u6765\u6E90\u6807\u7B7E", "Source tag"),
          t2(
            "\u4E5F\u641C\u7D22\u542B\u6B64\u6807\u7B7E\u7684\u5176\u4ED6\u7B14\u8BB0\u3002\u7CBE\u786E\u5339\u914D\u6B63\u6587\u6807\u7B7E\u548C tags \u5C5E\u6027\uFF1B\u7559\u7A7A\u65F6\u53EA\u641C\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0\u3002",
            "Also search notes with this exact inline or frontmatter tag. Leave blank to use only the default note."
          ),
          (v) => v && (!/^#?[\p{L}\p{N}\p{M}_/-]+$/u.test(v) || /^#?\d+$/.test(v)) ? t2("\u8BF7\u8F93\u5165\u4E00\u4E2A\u6709\u6548\u7684\u6807\u7B7E", "Enter one valid tag.") : ""
        );
        heading("\u8F93\u5165\u4E0E\u786E\u8BA4", "Typing and selection");
        new Setting(el).setName(t2("\u8F93\u5165\u5B57\u7B26\u65F6\u89E6\u53D1", "Open suggestions when typing triggers")).setDesc(t2(
          "\u5173\u95ED\u540E\u53EA\u901A\u8FC7\u547D\u4EE4\u542F\u52A8\u3002\u5728\u300C\u8BBE\u7F6E \u2192 \u5FEB\u6377\u952E\u300D\u641C\u7D22 Note Snippets\uFF0C\u5206\u522B\u4E3A\u300C\u641C\u7D22\u7D20\u6750\u300D\u548C\u300C\u6D4F\u89C8\u7D20\u6750\u5206\u7EC4\u300D\u7ED1\u5B9A\u6309\u952E\u3002",
          "Turn off for command-only activation. In Settings \u2192 Hotkeys, search Note Snippets to assign keys to Search snippets and Browse snippet headings."
        )).addToggle((toggle) => toggle.setValue(p.settings.characterTriggers).onChange((value) => this.save("characterTriggers", value)));
        new Setting(el).setName(t2("\u5141\u8BB8\u4FEE\u6539\u5E26\u6807\u7B7E\u7684\u6765\u6E90\u7B14\u8BB0", "Allow changes to tagged sources")).setDesc(t2("\u9ED8\u8BA4\u53EA\u4FEE\u6539\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0\u3002\u5F00\u542F\u540E\uFF0C\u5E26\u6765\u6E90\u6807\u7B7E\u7684\u7B14\u8BB0\u4E5F\u53EF\u6DFB\u52A0\u522B\u540D\u3001\u4FEE\u6539\u3001\u79FB\u52A8\u548C\u5220\u9664\u7D20\u6750\u3002", "Allow alias changes, edits, moves and deletions in tagged sources as well as the default note.")).addToggle((b) => b.setValue(p.settings.deleteTagged).onChange((v) => this.save("deleteTagged", v)));
        new Setting(el).setName(t2("\u5220\u9664\u7D20\u6750\u524D\u786E\u8BA4", "Confirm snippet deletion")).setDesc(t2("\u2192 \u9009\u4E2D\u5220\u9664\uFF0CEnter \u4E00\u6B21\u786E\u8BA4\uFF1B\u2190 \u6216 Esc \u8FD4\u56DE\u3002\u5F00\u542F\u6B64\u9009\u9879\u65F6\uFF0C\u9F20\u6807\u9996\u6B21\u70B9\u51FB\u4E5F\u53EA\u9009\u4E2D\u5220\u9664\uFF0C\u518D\u70B9\u51FB\u6216\u6309 Enter \u786E\u8BA4\u3002", "Right selects Delete. Enter confirms once; Left or Escape returns. When enabled, a first click selects Delete and a second click or Enter confirms.")).addToggle((b) => b.setValue(p.settings.confirmDelete).onChange((v) => this.save("confirmDelete", v)));
        new Setting(el).setName(t2("\u4FEE\u6539\u5DF2\u6536\u5F55\u7684\u7D20\u6750", "Edit saved snippets")).setDesc(
          t2("\u8F93\u5165\u5B8C\u6574\u8DEF\u5F84\u548C\u5206\u9694\u7B26\u6765\u6DFB\u52A0\u522B\u540D\uFF0C\u4F8B\u5982 ", "Append an alias using the full path and separator, e.g. ") + p.settings.trigger + "\u5B57\u6BCD" + p.settings.aliasSeparator + "\uFF1B" + t2("\u3002\u5019\u9009\u884C\u5C3E\u70B9\u300C\u7F16\u8F91\u300D\u5373\u53EF\u79FB\u52A8\u6216\u4FEE\u6539\uFF0C\u591A\u4E2A\u522B\u540D\u7528\u987F\u53F7\u5206\u9694\u3002", " . Use Edit at the end of a result. Separate multiple aliases with \u3001.")
        );
        new Setting(el).setName(t2("\u7CBE\u7B80\u7F16\u8F91\u7A97\u53E3", "Compact editor")).setDesc(t2("\u5728\u540C\u4E00\u6587\u672C\u6846\u7F16\u8F91\u5206\u7EC4\u8DEF\u5F84\u3001\u7D20\u6750\u539F\u6587\u548C\u522B\u540D\u3002", "Edit the path, content and aliases in one text field.")).addToggle((b) => b.setValue(p.settings.compactEditor).onChange((v) => this.save("compactEditor", v)));
        const triggerError = (other) => (v) => !v || /\s/.test(v) || v === p.settings[other] ? t2(
          "\u4E24\u4E2A\u89E6\u53D1\u7B26\u987B\u4E0D\u540C\uFF0C\u4E14\u4E0D\u80FD\u5305\u542B\u7A7A\u767D",
          "Use two different, non-empty triggers without spaces."
        ) : "";
        this.textField(
          "trigger",
          t2("\u7D20\u6750\u641C\u7D22\u89E6\u53D1\u5B57\u7B26", "Search trigger"),
          t2(
            "\u5728\u7F16\u8F91\u5668\u8F93\u5165\u540E\uFF0C\u7EE7\u7EED\u952E\u5165\u539F\u6587\u6216\u522B\u540D\u7B5B\u9009\u5019\u9009\u3002",
            "Type this in the editor, then filter by content or alias."
          ),
          triggerError("browseTrigger")
        );
        this.textField(
          "browseTrigger",
          t2("\u5C42\u7EA7\u641C\u7D22\u89E6\u53D1\u5B57\u7B26", "Heading browser trigger"),
          t2(
            "\u5148\u5217\u9876\u5C42\u6807\u9898\uFF0C\u786E\u8BA4\u540E\u8FDB\u5165\u5B50\u5206\u7EC4\u4E0E\u5176\u4E2D\u7684\u7D20\u6750\u3002",
            "Browse top-level headings, then select one to see its children."
          ),
          triggerError("trigger")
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
            "\u9009\u300C\u4EC5\u56DE\u8F66\u300D\u53EF\u76F4\u63A5\u8F93\u5165\u641C\u7D22\u7A7A\u683C\u3002Shift+\u7A7A\u683C\u4E5F\u53EF\u968F\u65F6\u8F93\u5165\u7A7A\u683C\u3002",
            "Choose Enter only to type spaces normally. Shift+Space also inserts a space."
          )
        ).addDropdown(
          (d) => d.addOption("both", t2("\u56DE\u8F66\u6216\u7A7A\u683C", "Enter or Space")).addOption("enter", t2("\u4EC5\u56DE\u8F66", "Enter only")).addOption("space", t2("\u4EC5\u7A7A\u683C", "Space only")).setValue(p.settings.confirmKey).onChange((v) => this.save("confirmKey", v))
        );
        this.guide = el.createEl("details");
        this.drawGuide();
      }
      drawGuide() {
        if (!this.guide) return;
        const g = this.guide, s = this.plugin.settings;
        g.empty();
        g.createEl("summary", {
          text: t2("\u7D20\u6750\u7B14\u8BB0\u5199\u6CD5\u901F\u67E5", "Note format reference")
        });
        const example = (zh, en, value) => {
          g.createEl("p", { text: t2(zh, en) });
          g.createEl("pre").createEl("code", { text: value });
        };
        example(
          "\u5355\u884C\u7D20\u6750\u653E\u5728\u8FD9\u4E24\u5217\u91CC\u3002\u522B\u540D\u53EF\u7559\u7A7A\uFF0C\u539F\u6587\u4E5F\u80FD\u641C\u5230\u3002",
          "For one item per row, use these two headers. Leave the alias blank to search by content.",
          t2(exampleZh, exampleEn).split(/\r?\n\s*\r?\n/)[0].split(/\r?\n/).slice(0, 3).join("\n")
        );
        example(
          "\u7ED9\u5206\u7EC4\u53D6\u522B\u540D\uFF0C\u5199\u5728\u6807\u9898\u7684\u4E0B\u4E00\u884C\u3002\u7ED9\u6574\u5757\u5185\u5BB9\u53D6\u522B\u540D\uFF0C\u5199\u5728\u5757\u7684\u4E0B\u4E00\u884C\u3002\u666E\u901A\u8868\u683C\u4E5F\u9002\u7528\u3002",
          "Write a group alias directly below its heading. Write a block alias directly below the whole block, including a regular table.",
          t2(
            "# \u590D\u4E60\n- \u5206\u7EC4\u522B\u540D\uFF1A\uFF1B\n\n> [!note] \u590D\u4E60\u8981\u70B9\n> \u5F85\u586B\u5199\n- \u522B\u540D\uFF1A\u56DE\u987E",
            "# Review\n- Heading aliases: ;\n\n> [!note] Review notes\n> Add a point here\n- Alias: recap"
          )
        );
        example(
          "\u8FB9\u5199\u8FB9\u6536\u5F55\uFF1A\u4E0B\u9762\u7684\u5199\u6CD5\u4F1A\u5EFA\u7ACB\u4E24\u7EA7\u5206\u7EC4\uFF0C\u5E76\u7ED9\u516C\u5F0F\u53D6\u522B\u540D\u3002",
          "Save while writing. This creates two nested groups and names the formula.",
          s.trigger + t2("\u96C6\u5408/\u5173\u7CFB", "Sets/Relations") + "/\\in" + s.aliasSeparator + t2("\u5C5E\u4E8E", "member")
        );
      }
    };
    module2.exports = { SnippetSettings: SnippetSettings2, defaults: defaults2 };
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
            "\u5199\u63A8\u5BFC\u65F6\uFF0C\u53EA\u8BB0\u5F97\u77E9\u9635\u957F\u4EC0\u4E48\u6837\uFF1F\u8F93\u5165\u4E0B\u9762\u7684\u641C\u7D22\u8BCD\uFF0C\u770B\u4E00\u773C\u516C\u5F0F\u9884\u89C8\uFF0C\u518D\u6309\u56DE\u8F66\u3002",
            "Writing a proof? Type the query below, check the formula preview, then press Enter."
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
            "\u7EC3\u4E60\u5B8C\u6210\u3002\u8981\u5728\u65E5\u5E38\u7B14\u8BB0\u91CC\u7528\u8FD9\u5957\u6309\u952E\uFF0C\u53EF\u5230 Note Snippets \u8BBE\u7F6E\u7684\u300C\u8F93\u5165\u4E0E\u786E\u8BA4\u300D\u4FEE\u6539\u3002",
            "Practice complete. To use these keys in your notes, change them under Typing and selection in Note Snippets settings."
          )
        }
      ];
    }
    module2.exports = { matrix, lessons };
  }
});

// src/tutorial.js
var require_tutorial = __commonJS({
  "src/tutorial.js"(exports2, module2) {
    var { Modal, Setting } = require("obsidian");
    var { EditorView, ViewPlugin: ViewPlugin2 } = require("@codemirror/view");
    var { indexNote: indexNote2, addToNote: addToNote2 } = require_format();
    var { SnippetMenu: SnippetMenu2 } = require_menu();
    var { language: language2, t: t2 } = require_language();
    var { matrix, lessons } = require_lessons();
    var PracticeMenu = class extends SnippetMenu2 {
      get popupHost() {
        return this.plugin.modal.results;
      }
      position() {
      }
      // Candidates stay beside the exercise, including on small screens.
      savedNotice() {
      }
      // The exercise reports the result in its own status region.
      async accept(key) {
        const query = this.query();
        const row = await super.accept();
        if (row && this.plugin.modal.menu === this)
          this.plugin.modal.evaluate({
            row,
            query,
            key,
            settings: this.plugin.settings
          });
      }
    };
    var PracticeModal2 = class extends Modal {
      onOpen() {
        this.modalEl.addClass("note-snippets-practice");
        this.titleEl.setText(t2("\u5E38\u7528\u7D20\u6750\u5165\u95E8\u7EC3\u4E60", "Guided snippet practice"));
        this.steps = lessons(t2);
        this.stage = 0;
        this.note = addToNote2(
          "",
          { path: [], alias: "matrix", term: matrix },
          language2()
        );
        this.session = {
          app: this.app,
          modal: this,
          menus: /* @__PURE__ */ new Set(),
          sources: /* @__PURE__ */ new Map([["practice", true]]),
          settings: {
            trigger: "//",
            browseTrigger: "///",
            aliasSeparator: "|",
            confirmKey: "both"
          },
          saveEntry: (row) => {
            this.note = addToNote2(this.note, row, language2());
            this.reindex();
            this.source.textContent = this.note;
          }
        };
        this.draw();
      }
      reindex() {
        this.session.index = indexNote2(this.note);
        for (const row of this.session.index.entries) row.source = { path: "" };
      }
      draw() {
        this.view?.destroy();
        this.menu = null;
        const el = this.contentEl;
        el.empty();
        const task = this.steps[this.stage];
        this.checkpoint = this.note;
        this.passed = false;
        this.reindex();
        el.createDiv({
          cls: "practice-progress",
          text: t2("\u7EC3\u4E60 ", "Exercise ") + (this.stage + 1) + " / " + this.steps.length
        });
        el.createEl("h3", { text: task.title });
        el.createEl("p", { text: task.detail });
        if (this.stage === this.steps.length - 1) this.drawKeys(el);
        el.createEl("code", { cls: "practice-query", text: task.query });
        const host = el.createDiv({ cls: "practice-editor" });
        this.results = el.createDiv({ cls: "practice-candidates" });
        this.feedback = el.createDiv({
          cls: "practice-feedback",
          attr: { role: "status" }
        });
        const details = el.createEl("details");
        details.createEl("summary", {
          text: t2("\u67E5\u770B\u7EC3\u4E60\u7D20\u6750\u7B14\u8BB0", "View practice note")
        });
        this.source = details.createEl("pre", { text: this.note });
        const actions = el.createDiv({ cls: "practice-actions" });
        const reset = actions.createEl("button", {
          text: t2("\u91CD\u8BD5\u672C\u6B65", "Retry exercise")
        });
        reset.onclick = () => {
          this.note = this.checkpoint;
          this.draw();
        };
        this.next = actions.createEl("button", {
          cls: "mod-cta",
          text: this.stage === this.steps.length - 1 ? t2("\u5B8C\u6210", "Finish") : t2("\u4E0B\u4E00\u6B65", "Next")
        });
        this.next.disabled = true;
        this.next.onclick = () => {
          if (!this.passed) return;
          if (++this.stage === this.steps.length) this.close();
          else this.draw();
        };
        el.createEl("small", {
          text: t2(
            "\u7EC3\u4E60\u4F7F\u7528\u4E34\u65F6\u7B14\u8BB0\u548C\u72EC\u7ACB\u8BBE\u7F6E\uFF0C\u5173\u95ED\u540E\u81EA\u52A8\u6E05\u7A7A\u3002",
            "The practice note and its settings are discarded when you close this window."
          )
        });
        const modal = this;
        this.view = new EditorView({
          parent: host,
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
            EditorView.updateListener.of((update) => {
              if (!update.transactions.some((tr) => tr.isUserEvent("input.paste")))
                return;
              const view = update.view;
              view.dom.ownerDocument.defaultView.requestAnimationFrame(() => {
                if (this.view !== view || !view.hasFocus) return;
                const line = view.state.doc.lineAt(this.menu.head);
                if (this.menu.triggers.some((tr) => line.text.startsWith(tr)))
                  this.menu.open(line.from);
              });
            })
          ]
        });
        this.view.focus();
      }
      drawKeys(el) {
        const s = this.session.settings;
        new Setting(el).setName(t2("\u7EC3\u4E60\u89E6\u53D1\u7B26", "Practice trigger")).addDropdown(
          (d) => d.addOption("//", "//").addOption(";;", ";;").setValue(s.trigger).onChange((v) => {
            s.trigger = v;
            this.menu?.close();
          })
        );
        new Setting(el).setName(t2("\u7EC3\u4E60\u786E\u8BA4\u952E", "Practice confirmation key")).addDropdown(
          (d) => d.addOption("both", t2("\u56DE\u8F66\u6216\u7A7A\u683C", "Enter or Space")).addOption("space", t2("\u4EC5\u7A7A\u683C", "Space only")).addOption("enter", t2("\u4EC5\u56DE\u8F66", "Enter only")).setValue(s.confirmKey).onChange((v) => {
            s.confirmKey = v;
            this.menu?.close();
          })
        );
      }
      evaluate(action) {
        if (this.passed) return;
        this.passed = this.steps[this.stage].check(action);
        this.next.disabled = !this.passed;
        this.feedback.textContent = this.passed ? this.steps[this.stage].win : t2(
          "\u8FD9\u6B21\u64CD\u4F5C\u5DF2\u6267\u884C\u3002\u70B9\u300C\u91CD\u8BD5\u672C\u6B65\u300D\u6062\u590D\u7EC3\u4E60\uFF0C\u518D\u6309\u4E0A\u65B9\u63D0\u793A\u8BD5\u4E00\u6B21\u3002",
          "Action performed. Use Retry exercise to restore this step and try the instructions again."
        );
      }
      onClose() {
        this.view?.destroy();
        this.view = null;
        this.menu = null;
        this.contentEl.empty();
        this.afterClose?.();
      }
    };
    module2.exports = { PracticeModal: PracticeModal2 };
  }
});

// src/main.js
var { editHeading, removeHeading } = require_headings();
var { EditSnippetModal } = require_edit_modal();
var { Plugin, getAllTags } = require("obsidian");
var { ViewPlugin } = require("@codemirror/view");
var { indexNote, addToNote, removeEntry, editEntry, setHeadingAliases, captureToNote } = require_format();
var { SnippetMenu, activationCommands } = require_menu();
var { SnippetSettings, defaults } = require_settings();
var { PracticeModal } = require_tutorial();
var { language, t } = require_language();
module.exports = class NoteSnippets extends Plugin {
  async onload() {
    const saved = await this.loadData() || {};
    this.settings = {
      ...defaults,
      browseTrigger: (saved.trigger || defaults.trigger) + "/",
      ...saved
    };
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
    this.registerEvent(workspace.on("editor-menu", (menu, editor) => {
      const selection = editor.getSelection();
      if (!selection.trim()) return;
      menu.addItem((item) => item.setTitle(t("\u6536\u5F55\u5230\u7D20\u6750\u7B14\u8BB0", "Save selection to snippet note")).setIcon("bookmark-plus").onClick(() => new EditSnippetModal(this, { capture: selection }).open()));
    }));
    this.registerEvent(
      metadataCache.on(
        "changed",
        (file, data) => void this.refreshFile(file, data)
      )
    );
    for (const event of ["create", "modify"])
      this.registerEvent(
        vault.on(event, (file) => {
          if (file.path === this.settings.source) void this.refreshFile(file);
        })
      );
    this.registerEvent(
      vault.on("delete", (file) => {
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
        const primary = this.settings.source;
        if (primary === oldPath || primary.startsWith(oldPath + "/")) {
          this.settings.source = file.path + primary.slice(oldPath.length);
          void this.saveData(this.settings);
        }
        if (file.extension !== void 0) void this.refreshFile(file);
        else void this.reloadIndex();
      })
    );
    this.register(() => this.sources.clear());
    workspace.onLayoutReady(() => void this.reloadIndex());
    for (const [id, zh, en, key] of activationCommands) {
      this.addCommand({
        id,
        name: t(zh, en),
        checkCallback: (checking) => {
          const leaf = workspace.activeLeaf;
          if (!leaf) return false;
          const menu = [...this.menus].find((m) => {
            const node = m.canvasFrame ?? m.view.dom;
            return leaf.containerEl.contains(node) && (m.focused || m.view === leaf.view.editor?.cm) && !m.view.state.readOnly && m.view.state.selection.main.empty;
          });
          if (!menu) return false;
          if (!checking) menu.activate(key);
          return true;
        }
      });
    }
    this.addCommand({
      id: "start-tutorial",
      name: t("\u5F00\u59CB\u5165\u95E8\u7EC3\u4E60", "Start guided practice"),
      callback: () => this.openPractice()
    });
    this.register(() => this.practice?.close());
    this.addSettingTab(new SnippetSettings(this.app, this));
  }
  openPractice() {
    this.practice?.close();
    this.practice = new PracticeModal(this.app);
    this.practice.afterClose = () => {
      this.practice = null;
    };
    this.practice.open();
  }
  isSource(file) {
    if (file?.extension !== "md") return false;
    if (file.path === this.settings.source) return true;
    const tag = this.settings.sourceTag.toLowerCase();
    const cache = tag && this.app.metadataCache.getFileCache(file);
    return !!cache && (getAllTags(cache) || []).some((t2) => t2.toLowerCase() === tag);
  }
  publishIndex() {
    const index = { entries: [], headings: [], shortcuts: [] };
    for (const { indexed } of this.sources.values()) {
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
    if (data !== void 0 && previous?.text === data && !previous.reading)
      return;
    const record = { indexed: previous?.indexed, reading: true };
    this.sources.set(file, record);
    try {
      const text = data ?? await this.app.vault.cachedRead(file);
      if (this.sources.get(file) !== record) return;
      if (previous?.text === text && !previous.reading) {
        this.sources.set(file, previous);
        return;
      }
      const parsed = indexNote(text, this.settings.sourceTag);
      const indexed = {};
      for (const k of ["entries", "headings", "shortcuts"])
        indexed[k] = parsed[k].map((row) => ({ ...row, source: file }));
      this.sources.set(file, { text, indexed });
    } catch (error) {
      if (this.sources.get(file) !== record) return;
      this.sources.delete(file);
      console.error("Note Snippets: read failed", file.path, error);
    }
    if (publish) this.publishIndex();
  }
  async reloadIndex() {
    this.sources.clear();
    const vault = this.app.vault;
    const files = this.settings.sourceTag ? vault.getMarkdownFiles() : [vault.getFileByPath(this.settings.source)].filter(Boolean);
    await Promise.all(
      files.filter((f) => this.isSource(f)).map((f) => this.refreshFile(f, void 0, false))
    );
    this.publishIndex();
  }
  canDelete(row) {
    return row?.type === "entry" && this.writable(row.source);
  }
  writable(file) {
    return this.sources.has(file) && (file.path === this.settings.source || this.settings.deleteTagged && this.isSource(file));
  }
  async changeSource(row, transform) {
    const file = row.source, record = this.sources.get(file);
    const changed = () => Error(t("\u6765\u6E90\u7B14\u8BB0\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u7D20\u6750\u3002", "The source changed. Select the snippet again."));
    const valid = row.heading ? record?.indexed?.headings.includes(row.heading) : record?.indexed?.entries.includes(row.entry);
    if (!this.writable(file) || !valid) throw changed();
    try {
      await this.app.vault.process(file, (text) => {
        if (!this.writable(file) || text !== record.text || this.app.vault.getFileByPath(file.path) !== file) throw changed();
        return transform(text);
      });
    } finally {
      await this.refreshFile(file);
    }
  }
  deleteEntry(row) {
    return this.changeSource(row, (text) => removeEntry(text, row.entry));
  }
  deleteHeading(row, withContents) {
    return this.changeSource(row, (text) => removeHeading(text, row.heading, withContents));
  }
  async captureSelection(value) {
    const file = this.app.vault.getFileByPath(this.settings.source);
    if (!file) throw Error(t("\u8BF7\u5148\u9009\u62E9\u9ED8\u8BA4\u7D20\u6750\u7B14\u8BB0", "Choose a default snippet note first"));
    await this.app.vault.process(file, (text) => captureToNote(text, value, language()));
    await this.refreshFile(file);
  }
  editSnippet(row, values) {
    return this.changeSource(row, (text) => row.heading ? values.path ? editHeading(text, row.heading, values.path, values.alias, language()) : setHeadingAliases(text, row.heading, values.alias.split("\u3001").map((a) => a.trim()).filter(Boolean), language()) : editEntry(text, row.entry, values, language(), this.settings.sourceTag));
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
