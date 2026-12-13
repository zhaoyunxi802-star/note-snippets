// Single-code-unit equivalents keep CodeMirror positions and the user's text intact.
// Never apply Unicode normalization to the query, snippet, or heading alias.
const marks = new Map([
  ["。", "."],
  ["、", "/"],
  ["【", "["],
  ["】", "]"],
  ["《", "<"],
  ["》", ">"],
  ["“", '"'],
  ["”", '"'],
  ["‘", "'"],
  ["’", "'"],
  ["—", "-"],
  ["…", "^"],
  ["￥", "$"],
  ["¥", "$"],
  ["·", "`"],
  ["～", "~"],
]);
function fold(value, dual = true) {
  if (!dual) return value;
  return value.replace(
    /[\uFF01-\uFF5E。、【】《》“”‘’—…¥·￥]/g,
    (c) => marks.get(c) ?? String.fromCharCode(c.charCodeAt(0) - 0xfee0),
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
    ".": "。",
    "[": "【",
    "]": "】",
    "<": "《",
    ">": "》",
    "-": "—",
    "^": "…",
    $: "￥",
    '"': "“",
    "'": "‘",
  };
  return plain.replace(
    /[!-~]/g,
    (c) => zh[c] ?? String.fromCharCode(c.charCodeAt(0) + 0xfee0),
  );
}
function collision(list, dual) {
  const seen = new Map();
  for (const value of list) {
    if (!value) continue;
    const key = fold(value, !!dual);
    if (seen.has(key)) return [seen.get(key), value];
    seen.set(key, value);
  }
}
module.exports = { fold, starts, example, collision };
