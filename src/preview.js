// Only touch ordinary text in rendered rows. Never rewrite Markdown, math or embeds.
function markMatch(target, query) {
  const needle = query?.trim().toLowerCase();
  if (!needle || needle.length > 100) return;
  const doc = target.ownerDocument;
  const walker = doc.createTreeWalker(
    target,
    doc.defaultView.NodeFilter.SHOW_TEXT,
  );
  for (let n = 0; n < 80 && walker.nextNode(); n++) {
    const node = walker.currentNode;
    if (
      node.parentElement.closest(
        "pre,code,.math,mjx-container,svg,mark,.internal-embed,script,style,button,textarea,[contenteditable=true]",
      )
    )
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

// Measure the typeset expression, not the full-width MathJax wrapper.
function fitScale(width, mathWidth, current) {
  if (!width || !mathWidth) return current;
  return Math.max(
    50,
    Math.min(100, Math.floor(((width - 6) * current) / mathWidth)),
  );
}

module.exports = { markMatch, fitScale };
