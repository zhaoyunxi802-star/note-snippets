const aliasLine = /^%%\s*别名[：:]\s*(.*?)\s*%%$/u;
const headingAliasLine = /^%%\s*标题(?:别名|别称)[：:]\s*(.+?)\s*%%$/u;
const followingAlias = /^-\s+(?:别名|别称|Alias)[：:]\s*(.+?)\s*$/iu;
const followingHeadingAlias =
  /^-\s+(?:分组别名|标题别名|标题别称|Heading aliases)[：:]\s*(.+?)\s*$/iu;
const dictionaryHeader = "| 素材别名 | 插入内容 |";
const headingLine = /^(#{1,6})[ \t]+(.+?)\s*$/;
const dictionaryMarker = "%% 别称表 %%";
const fenceLine = /^\s*(`{3,}|~{3,})/;
// Easy Typing can insert a space between Chinese and Latin text during IME input.
const searchKey = (text) =>
  text
    .toLowerCase()
    .replace(
      /(?<=\p{Script=Han}) +(?=[a-z0-9])|(?<=[a-z0-9]) +(?=\p{Script=Han})/gu,
      "",
    );
const sameName = (a, b) => searchKey(a) === searchKey(b);
const scopeKey = (path) => JSON.stringify(path.map(searchKey));

function tableCells(line) {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((s) => s.trim().replace(/\\\|/g, "|"));
}

// A dictionary may repeat alias/content pairs. A preview belongs to the pair on its left.
function columnGroups(columns) {
  const groups = [];
  for (let col = 0; col < columns.length;) {
    const valid = (["片段别称", "素材别名"].includes(columns[col]) && columns[col+1] === "插入内容") ||
      (columns[col] === "Snippet alias" && columns[col+1] === "Insert text");
    if (!valid) return [];
    const width = ["数学预览", "Math preview"].includes(columns[col+2]) ? 3 : 2;
    groups.push({ col, width });
    col += width;
  }
  return groups;
}

// Change only the requested cells, leaving neighbouring Markdown and spacing intact.
function writeCells(line, col, values) {
  const parts = line.split(/(?<!\\)\|/);
  const first = /^\s*\|/.test(line) ? 1 : 0;
  for (let j = 0; j < values.length; j++) parts[first + col + j] = " " + values[j] + " ";
  return parts.join("|");
}

function startsTable(lines, i) {
  const header = lines[i],
    divider = lines[i + 1];
  if (!header?.includes("|") || !divider?.includes("|")) return false;
  const cells = tableCells(divider);
  return (
    cells.every((cell) => /^:?-+:?$/.test(cell)) &&
    cells.length === tableCells(header).length
  );
}

function indexNote(text, sourceTag = "") {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const entries = [],
    headings = [],
    stack = [],
    tables = [];
  let pendingLine = -1, pending = "",
    i = 0;
  if (lines[0] === "---") {
    const end = lines.findIndex(
      (line, n) => n > 0 && /^(---|\.\.\.)$/.test(line),
    );
    if (end > 0) i = end + 1;
  }
  const add = (body, start, end, alias = "", mathPreview = "", prefixLine = -1, group = null, cell = group) => {
    if (body.trim())
      entries.push({
        body,
        alias,
        mathPreview, start, end, prefixLine, group, cell,
        path: stack.map((h) => h.name),
      });
  };
  const addBlock = (start) => {
    let body = lines.slice(start, i).join("\n");
    const wrapped = lines[start].match(/^(~{3,})note-snippets-verbatim$/);
    if (wrapped && lines[i-1] === wrapped[1]) body = lines.slice(start+1,i-1).join("\n");
    const suffix = lines[i]?.trim().match(followingAlias);
    if (suffix) i++;
    add(body, start, i, suffix?.[1] || pending, "", pending ? pendingLine : -1);
    pending = "";
  };
  while (i < lines.length) {
    const line = lines[i],
      trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }
    if (sourceTag && trimmed.startsWith("#")) {
      const words = trimmed.toLowerCase().split(/\s+/);
      if (
        words.includes(sourceTag.toLowerCase()) &&
        words.every((w) => w.startsWith("#"))
      ) {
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
    const headingAliases =
      trimmed.match(followingHeadingAlias) || trimmed.match(headingAliasLine);
    if (headingAliases && stack.length) {
      const delimiter = /^-\s+Heading aliases/i.test(trimmed) ? /,|、/ : "、";
      stack.at(-1).aliasLines.push(i);
      stack.at(-1).aliases.push(
        ...headingAliases[1]
          .split(delimiter)
          .map((s) => s.trim())
          .filter(Boolean),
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
          /* skip note instructions */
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
        aliases: [], aliasLines: [],
        level: heading[1].length,
        line: i,
        path: [...stack.map((h) => h.name), name],
      };
      headings.push(item);
      stack.push(item);
      pending = "";
      i++;
      continue;
    }
    if (startsTable(lines, i)) {
      const start = i;
      let previous = i - 1;
      while (previous >= 0 && !lines[previous].trim()) previous--;
      const columns = tableCells(line);
      const groups = columnGroups(columns);
      const marked = lines[previous]?.trim() === dictionaryMarker;
      if (marked && !groups.length && columns.length === 3 && ["数学预览", "Math preview"].includes(columns[2]))
        groups.push({ col: 0, width: 3 });
      const dictionary = groups.length || marked;
      i += 2;
      while (
        i < lines.length &&
        lines[i].includes("|") &&
        !followingAlias.test(lines[i].trim()) &&
        !headingLine.test(lines[i]) &&
        !startsTable(lines, i)
      )
        i++;
      if (!dictionary || followingAlias.test(lines[i]?.trim() || ""))
        addBlock(start);
      else {
        for (let n = start + 2; n < i; n++) {
          const cells = tableCells(lines[n]);
          if (!groups.length) { // Legacy marked dictionaries may use custom headers.
            add(cells.slice(1).join("|"), n, n+1, cells[0]);
            continue;
          }
          for (const group of groups) {
            const {col, width} = group;
            add(cells[col+1] || "", n, n+1, cells[col] || "",
              width === 3 ? cells[col+2] || "" : "", -1, groups.length > 1 ? group : null, group);
          }
        }
        if (groups.length || columns.length === 2)
          tables.push({ start: start+2, end: i, columns: columns.length, groups, path: stack.map(h => h.name) });
      }
      pending = "";
      continue;
    }
    const start = i++,
      fence = line.match(fenceLine);
    if (fence) {
      const end = new RegExp(
        "^\\s*" + fence[1][0] + "{" + fence[1].length + ",}\\s*$",
      );
      while (i < lines.length && !end.test(lines[i++])) {
        /* consume fenced block */
      }
    } else if (trimmed.startsWith("$$") && !trimmed.slice(2).includes("$$")) {
      while (i < lines.length && !lines[i++].trimEnd().endsWith("$$")) {
        /* consume display math */
      }
    } else if (/^\s*>/.test(line)) {
      while (i < lines.length && /^\s*>/.test(lines[i])) i++;
    } else {
      while (
        i < lines.length &&
        lines[i].trim() &&
        !startsTable(lines, i) &&
        !followingAlias.test(lines[i].trim()) &&
        !followingHeadingAlias.test(lines[i].trim()) &&
        !/^\s*(?:#|\||>|%%|<!--|`{3}|~{3}|\$\$)/.test(lines[i])
      )
        i++;
      if (!pending && !followingAlias.test(lines[i]?.trim() || "")) {
        for (let n = start; n < i; n++) add(lines[n], n, n + 1);
        continue;
      }
    }
    addBlock(start);
  }
  const shortcuts = headings
    .flatMap((h) =>
      h.aliases
        .filter(
          (alias) => /^[\p{P}\p{S}]+$/u.test(alias) && !/[\/|]/.test(alias),
        )
        .map((alias) => ({ alias, path: h.path })),
    )
    .sort((a, b) => b.alias.length - a.alias.length);
  return { entries, headings, lines, tables, shortcuts };
}

// Keep every untouched line and its original line ending byte-for-byte.
function removeEntry(text, { start, end, prefixLine, group }) {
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

function addToNote(text, request, locale = "zh") {
  const headingPrefix =
    locale === "zh" ? "- 分组别名：" : "- Heading aliases: ";
  let idx = indexNote(text);
  const path = request.path;
  const aliases = request.pathAliases || [];
  // Add any explicitly requested aliases to existing ancestors in the same vault transaction.
  const existing = idx.headings
    .filter(
      (h) =>
        aliases[h.path.length - 1] &&
        scopeKey(h.path) === scopeKey(path.slice(0, h.path.length)),
    )
    .reverse();
  let changed = false;
  for (const h of existing) {
    const extra = aliases[h.path.length - 1]
      .split(locale === "zh" ? "、" : /,|、/)
      .map((a) => a.trim())
      .filter((a) => a && !h.aliases.includes(a));
    if (!extra.length) continue;
    const current = idx.lines[h.line + 1]?.match(followingHeadingAlias);
    const value = current ? [current[1], ...extra] : extra;
    const useEnglish = current
      ? /^-\s+Heading/i.test(current[0])
      : locale === "en";
    const prefix = useEnglish ? "- Heading aliases: " : "- 分组别名：";
    idx.lines.splice(
      h.line + 1,
      current ? 1 : 0,
      prefix + value.join(useEnglish ? ", " : "、"),
    );
    changed = true;
  }
  if (changed) {
    text = idx.lines.join(text.includes("\r\n") ? "\r\n" : "\n");
    idx = indexNote(text);
  }
  if (
    idx.entries.some(
      (e) =>
        scopeKey(e.path) === scopeKey(path) &&
        e.body === request.term &&
        (!request.alias || e.alias === request.alias),
    )
  )
    return text;
  let parent,
    depth = 0;
  while (depth < path.length) {
    const h = idx.headings.find(
      (h) => scopeKey(h.path) === scopeKey(path.slice(0, depth + 1)),
    );
    if (!h) break;
    parent = h;
    depth++;
  }
  const lines = idx.lines;
  const next = !path.length
    ? idx.headings[0]
    : parent &&
      idx.headings.find(
        (h) =>
          h.line > parent.line &&
          (depth === path.length || h.level <= parent.level),
      );
  const pos = next?.line ?? lines.length;
  const section = [];
  let level = parent?.level || 0;
  for (let i = depth; i < path.length; i++) {
    if (++level > 6)
      throw Error(
        locale === "zh"
          ? "Markdown 最多支持六级标题"
          : "Markdown supports six heading levels.",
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
        (locale === "zh" ? "- 别名：" : "- Alias: ") + request.alias,
      );
  } else {
    const table = idx.tables.find((t) => scopeKey(t.path) === scopeKey(path) && (!request.mathPreview || t.groups.some(g => g.width === 3)));
    const escapeCell = (s) => s.replace(/\|/g, "\\|");
    const values = [escapeCell(request.alias || ""), escapeCell(request.term)];
    const preview = escapeCell(request.mathPreview || "");
    const row = "| " + (preview ? [...values,preview] : values).join(" | ") + " |";
    if (table) {
      if (table.groups.length > 1) {
        for (let n = table.start; n < table.end; n++) {
          const cells = tableCells(lines[n]);
          const slot = table.groups.find(({col,width}) =>
            (!preview || width === 3) && cells.length === table.columns && cells.slice(col,col+width).every(cell => !cell));
          if (slot) {
            lines[n] = writeCells(lines[n], slot.col, preview ? [...values,preview] : values);
            return lines.join(text.includes("\r\n") ? "\r\n" : "\n");
          }
        }
      }
      const padded = Array(table.columns).fill("");
      const col = preview ? table.groups.find(g => g.width === 3).col : 0;
      padded.splice(col, preview ? 3 : 2, ...values, ...(preview ? [preview] : []));
      lines.splice(table.end, 0, "| " + padded.join(" | ") + " |");
      return lines.join(text.includes("\r\n") ? "\r\n" : "\n");
    }
    section.push(
      (locale === "zh" ? dictionaryHeader : "| Snippet alias | Insert text |") + (preview ? (locale === "zh" ? " 数学预览 |" : " Math preview |") : ""),
      preview ? "| --- | --- | --- |" : "| --- | --- |",
      row,
    );
  }
  const before =
    lines.slice(0, pos).join("\n") +
    (pos < lines.length && pos > 0 ? "\n" : "");
  const after = lines.slice(pos).join("\n");
  const gap =
    !before || before.endsWith("\n\n")
      ? ""
      : before.endsWith("\n")
        ? "\n"
        : "\n\n";
  const result =
    before + gap + section.join("\n") + (after ? "\n\n" + after : "\n");
  return text.includes("\r\n") ? result.replace(/\n/g, "\r\n") : result;
}

function setHeadingAliases(text, heading, aliases, locale) {
  const lines = text.split(/\r?\n/);
  for (const n of [...heading.aliasLines].reverse()) lines.splice(n, 1);
  if (aliases.length) lines.splice(heading.line + 1, 0,
    (locale === "zh" ? "- 分组别名：" : "- Heading aliases: ") + aliases.join("、"));
  return lines.join(text.includes("\r\n") ? "\r\n" : "\n");
}

function editEntry(text, entry, value, locale = "zh", tag = "") {
  const {term, path, alias} = value;
  const error = msg => {throw Error(msg)};
  if (!term.trim() || /[\r\n]/.test(alias) || path.some(h=>!h.trim() || /[\r\n]/.test(h)))
    error("内容不能为空，分组和别名须写在一行 / Invalid entry");
  const preview = value.mathPreview ?? entry.mathPreview;
  const samePath = scopeKey(path) === scopeKey(entry.path);
  if (samePath && term === entry.body && alias === entry.alias && preview === entry.mathPreview) return text;
  const index = indexNote(text, tag);
  if (index.entries.some(e=>scopeKey(e.path)===scopeKey(path) && e.body===term && e.alias===alias &&
      !(e.start===entry.start && e.cell?.col===entry.cell?.col)))
    error("目标分组中已有相同素材 / Duplicate entry");
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  let result;
  if (samePath && entry.cell && (!preview || entry.cell.width===3) && !/[\r\n]/.test(term)) {
    const lines = text.split(/\r?\n/);
    lines[entry.start] = writeCells(lines[entry.start], entry.cell.col,
      [alias,term,...(entry.cell.width===3?[preview]:[])].map(s=>s.replace(/\|/g,"\\|")));
    result = lines.join(eol);
  } else if (samePath && !entry.cell) {
    const lines = text.split(/\r?\n/);
    const replacement = term.split(/\r?\n/);
    if (alias) replacement.push((locale === "zh" ? "- 别名：" : "- Alias: ") + alias);
    lines.splice(entry.start,entry.end-entry.start,...replacement);
    if(entry.prefixLine >= 0)lines.splice(entry.prefixLine,1);
    result = lines.join(eol);
  } else {
    const stripped = removeEntry(text, entry);
    result = captureToNote(stripped, {...value, mathPreview: preview}, locale);
    if (result === stripped) error("目标中已有相同内容 / Destination already contains this content");
  }
  const after = indexNote(result,tag);
  if (after.entries.length !== index.entries.length || !after.entries.some(e=>
      scopeKey(e.path)===scopeKey(path) && e.body===term && e.alias===alias && e.mathPreview===preview))
    error("此改动无法完整保存素材，请检查内容、标题及预览 / Could not preserve snippet structure");
  return result;
}

function captureToNote(text,value,locale) {
  if (!value.term.trim() || value.path.some(n=>!n.trim() || /[\r\n]/.test(n))) throw Error("内容或路径无效 / Invalid content or path");
  const matches = note => indexNote(note).entries.some(e=>scopeKey(e.path)===scopeKey(value.path) &&
    e.body===value.term && e.alias===value.alias && (!value.mathPreview || e.mathPreview===value.mathPreview));
  if(matches(text))return text;
  const next=addToNote(text,value,locale);
  if(matches(next))return next;
  const fence="~".repeat(Math.max(3,...Array.from(value.term.matchAll(/^~+/gm),m=>m[0].length+1)));
  const wrapped=addToNote(text,{...value,term:fence+"note-snippets-verbatim\n"+value.term+"\n"+fence},locale);
  if(!matches(wrapped))throw Error("无法完整保存选区 / Could not preserve the selection");
  return wrapped;
}

function expand(body) {
  const stops = [];
  let text = "",
    last = 0;
  for (const match of body.matchAll(/(?<!\\)\$(\d+)(?![\d$])/g)) {
    text += body.slice(last, match.index);
    stops.push({ order: Number(match[1]), pos: text.length });
    last = match.index + match[0].length;
  }
  return {
    text: text + body.slice(last),
    stops: stops.sort((a, b) => a.order - b.order),
  };
}

function previewMarkdown(row) {
  const body = row.body.trim();
  const markdown = /^(?:>|#{1,6}\s|\x60|~{3}|!\[|\[\[|\|)/.test(body);
  const bareMath =
    !markdown &&
    !/\n|(?<!\\)\$(?!\d)/.test(body) &&
    (/^\\[a-zA-Z]+/.test(body) ||
      (!/\p{Script=Han}/u.test(body) &&
        /\\[a-zA-Z]+|[a-zA-Z0-9)][_^][\w{]/.test(body)));
  if (row.mathPreview || bareMath) {
    const tex = (row.mathPreview || body).replace(
      /(?<!\\)\$\d+/g,
      "{\\square}",
    );
    return "$$\n" + tex + "\n$$";
  }
  return row.body.replace(/(?<!\\)\$(\d+)(?![\d$])/g, "□");
}

module.exports = {
  indexNote,
  addToNote,
  removeEntry, editEntry, setHeadingAliases,
  expand,
  previewMarkdown,
  searchKey,
  scopeKey,
  sameName,
  dictionaryHeader, tableCells, captureToNote,
};
