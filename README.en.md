# Note Snippets

[中文](README.md)

Halfway through a proof, you know you need a matrix but have to stop and type its LaTeX scaffolding. Writing a review, you remember last week’s comparison table but forget which note contains it. **Type a few familiar characters at the cursor to preview and insert the material you use again and again.**

| What you remember | How to use it |
| --- | --- |
| Part of a formula | Type `//set` to find a saved `\setminus`. Preview the symbol and insert the LaTeX source. |
| A name you gave it | Type `//matrix` and press Enter. The cursor lands inside the matrix, ready for its first entry. |
| A whole block you want to reuse | Give a callout the alias `recap`. Type `//recap` to insert an editable copy into the current note. |

Keep these snippets in an ordinary Markdown note. Its headings serve as **groups**. An **alias** is a search term you choose for a snippet or group.

## Try it in a practice note

1. For manual installation, copy `main.js`, `manifest.json` and `styles.css` into your vault’s `.obsidian/plugins/note-snippets/`. Reload Obsidian and enable **Note Snippets** in Community plugins.
2. Open **Settings → Note Snippets → Start practice**, or run **Note Snippets: Start guided practice** from the command palette. Insert a matrix, save a formula, create nested groups, retrieve a formula using a group shortcut, then change the trigger and confirmation key. The temporary note is discarded when you close the tutorial.
3. To use it in your vault, click **Create and select sample** in settings, or use **Choose note** to pick an existing note by path. From another note, type `//matrix` to try the sample, or search for content from your own note.

## Organize your note

For short phrases and single-line LaTeX, copy this table into your note.

| Snippet alias | Insert text |
| --- | --- |
| difference | \setminus |
| matrix | \begin{pmatrix}$0\end{pmatrix} |

An empty alias lets you search by content. An optional **Math preview** column specifies the formula shown in the menu. Bare LaTeX inserts its source. A display block preserves its delimiters. Use `$0` for the first cursor position and Tab to reach `$1`, `$2` and later positions.

Keep ordinary tables, callouts, code fences, media embeds and equations together by writing `- Alias: recap` immediately below a block. Use `- Heading aliases: ;, notes` below a heading to find it by name with `//notes` or open its group with `//;`. [Editable sample](examples/Sample%20snippets.md)

## Find and save while writing

- Type `//` to see snippets before the first heading. Add a query to search by text, alias or heading. Type `///` to browse from the top level, then select a heading to open its children.
- Type `//\subsetneq|subset` and choose **Save to default note** when it has no matches. The formula is inserted and saved before the first heading. Next time, type `//subset` to find it.
- Type `//Sets/Relations|]/\in|member` to create the nested groups, give Relations the shortcut `]` and save the membership symbol with the alias `member`. Type `//]` to open that group.
- Use the arrow keys to select, Enter or Space to accept, Esc to dismiss, Shift+Space for a literal space and PageUp/PageDown to scroll long previews.

## Settings

Choose a default note to receive everything you save. To search other notes as well, give them the source tag (initially `#tp`). Inline and frontmatter tags match exactly. Clear the tag setting to search only the default note. You can change both search triggers, the alias separator and which key accepts a suggestion. Choose Enter only if you often type spaces in your queries.

## Development

With Node.js 22 or newer, run `npm ci`, `npm test`, then `npm run build`. Test the three installation files in a separate vault. Markdown parsing lives in `src/format.js`, search in `src/search.js`, the editor menu in `src/menu.js`, and the guided practice in `src/tutorial.js`. Settings live in `src/settings.js` and vault events in `src/main.js`. [MIT license](LICENSE)

## Canvas and hotkeys

Edit a Canvas text card or Markdown file card to use the same triggers as in a note. In Settings → Hotkeys, search for Note Snippets and bind Search snippets or Browse snippet headings. Turn off Open suggestions when typing triggers in the plugin settings for command-only activation.

Select a snippet and press Right then Enter, or click Delete at the end of its row. Right selects the action and a single Enter deletes. By default the first click selects the delete action; another click or Enter confirms. Escape cancels. Settings can turn off confirmation or allow deletion from tagged notes in addition to the default note.

Repeat alias/content pairs horizontally in a dictionary table. Each pair may have its own Math preview column. Empty aliases are searchable by content. Deletion affects the selected pair, and new entries fill empty groups first.

## Edit saved snippets

Choose Edit at the end of a result to change its heading, text or aliases. A blank destination moves to the top of the source note. Use 、 between aliases. An exact heading path or snippet body followed by the alias separator offers to append aliases; an empty alias clears them.

Choose the compact editor to edit the path and Markdown in one field. Capture an editor selection from its context menu. Removing a heading keeps its entries at the top and promotes child headings unless you explicitly choose to delete its entire subtree.
