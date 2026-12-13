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

1. **Preview 1.3.0-beta.5** is available on [GitHub Releases](https://github.com/zhaoyunxi802-star/note-snippets/releases/tag/1.3.0-beta.5). For a separate install, extract `Note-Snippets-Preview-1.3.0-beta.5.zip` into `.obsidian/plugins/note-snippets-preview/`, reload Obsidian and enable **Note Snippets Preview**. Disable the stable plugin in this vault first to avoid overlapping triggers. The preview has its own settings. To test an in-place upgrade, back up `.obsidian/plugins/note-snippets/` and replace only `main.js`, `manifest.json` and `styles.css` with the individual assets. For the stable release, install **Note Snippets** from [Community plugins](https://community.obsidian.md/plugins/note-snippets).
2. Open **Settings → Note Snippets → Overview**. Try a search and click **Insert** to see the source and caret position. The preview uses your snippets or a built-in sample and leaves notes and usage history untouched. Click **Guided practice** or run **Note Snippets: Start guided practice** from the command palette. Insert a matrix, save a formula, create nested groups, retrieve a formula using a group shortcut, then change the trigger and confirmation key. The temporary note is discarded when you close the tutorial.
3. To use it in your vault, open **Library → Default → Create a sample note → Create and select**, or use **Choose note** to pick an existing note by path. From another note, type `//matrix` to try the sample, or search for content from your own note.

**Guided practice → Essentials** has five steps. Type the command yourself or choose **Fill example** and accept a result. Retry restores the current step. Only Apply & continue saves preferences. Skip keeps current values. The plugin remembers completed steps and discards practice content.

**Guided practice → Advanced** offers six independent scenarios. Save for one note and promote to shared use, retrieve an item across simulated canvas cards, compare Smart with Original order, switch from typing to letter navigation, bind β to a key, or nest a fraction inside an integral. Each uses its own sample data.

## Library and transfer

The default note stays connected. Pick Tag + allowlist, Allowlist only, or Vault except blocklist. Blocked extra notes are always excluded. Folder rules can include descendants and match new notes. Preview the scope before applying. Indexing a whole vault can be expensive.

Batch tags edits only the tags property. Inline tags stay in place. Undo the latest batch before reloading the plugin. Conflicting changes are skipped. With Advanced enabled, manage note and canvas snippets in Library → Local.

Under Overview → Backup and transfer, export preferences or a full backup with local snippets, usage and lesson progress. Imports keep existing local data unless explicitly selected. Backups before upgrades and imports are in the plugin’s backups folder. Source files and Obsidian hotkeys are separate.

## Choose how each command opens

Under **Controls**, clear either the search or group trigger independently. For example, leave search blank and keep `;;;` for browsing. Typing `;;` no longer opens search. Use **Search snippets** from the command palette or assign it a hotkey. Turning off character triggers pauses all typed shortcuts and keeps your saved triggers.

**Controls → Hotkeys** shows every binding and labels commands with no hotkey as **Unassigned**. Select a command to edit its bindings in Obsidian. Returning refreshes the list for this vault. Enable an inactive profile before editing its hotkeys. Saving a selection locally requires Advanced and a text selection.

With a blank search trigger, click **Search snippets** in the guided practice before typing the example. Practice leaves your Obsidian hotkeys unchanged.

## Navigate with letters while a Chinese IME is active

Under Advanced → Keys and usage, assign `S` to Next and `W` to Previous. Open suggestions and press `Tab` to switch to selection mode. On Windows, the menu receives the letter keys. Move with `S` and `W`, press Enter to insert, or press `Tab` again to type a Pinyin query. Finish or cancel an active composition before switching modes.

## Type without switching keyboards

Enable **Match Chinese and English triggers** under **Controls** or choose **Both** in the first guided setup. This option is off by default and works with Advanced off.

For a `;;` search trigger, `；；matrix` and `;；matrix` find the same matrix. A `;;;` group trigger also accepts `；；；`. Full-width characters and common Chinese punctuation are supported, including `／／` and `、、` for `//`. Local capture and custom profiles share this setting. Only triggers are matched this way. Queries, alias separators and snippet text stay intact. If two triggers would become identical, change one before enabling the option.

## Optional features in 1.3.0-beta.5

New installations and upgrades from 1.2.7 start with Advanced off. The basic workflow keeps the note’s original order. To use local capture, smart order, profiles or custom selection keys in your notes, turn on **Settings → Note Snippets → Advanced**. Disabling this keeps the stored snippets, profiles and history. Nested field navigation is available in both modes.

- **Smart ordering** keeps exact alias matches first. The empty search can surface items from groups you use in the current note. Choose Original for the old order. Existing triggers and confirmation keys are preserved.
- **Note-only snippets** persist across restarts. Select text, right-click and choose Save to this note. Optionally set a local capture trigger such as `--+` and type `--+text|alias`. Use Promote to copy to the default source and remove the local item after a successful write. On a canvas, local captures are shared across the whole board.
- **Profiles** combine a source, ordering and selection keys. Start from a preset and assign a trigger or bind its named command in Obsidian Settings → Hotkeys. Use the menu header to switch profiles. Longer triggers sharing a prefix take precedence.
- **Fixed slots** let you assign a key to a specific snippet. Try the Symbols preset with a group, a `;;` trigger and A bound to `\alpha`. Type `;;a` to insert it. A missing or changed item may need reassignment. Other slots stay put. Tab toggles between selection and typing in the menu.
- **Nested fields** let you insert a fraction inside an integral and resume the outer fields with Tab. Shift + Tab goes back. Escape cancels an open inner search first.

Back up this plugin’s `data.json` to preserve note-only content and profiles. Only successful insertions are counted. You can stop recording or clear history in settings. Removing a profile preserves the underlying snippets.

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

- **Overview** lets you try a search and start guided practice.
- **Library** connects notes and tags and includes a note format reference.
- **Advanced → Profiles** offers six presets. For Symbols, choose a note and group, click **Fill empty slots**, adjust individual keys and save.
- **Controls** brings together triggers, editing options, confirmation keys and a field navigation reference.


Choose a default note to receive shared snippets. To search other notes as well, give them the source tag (initially `#tp`). Inline and frontmatter tags match exactly. Clear the tag setting to stop including notes by tag. You can change both search triggers, the alias separator and which key accepts a suggestion. Choose Enter only if you often type spaces in your queries.

## Development

Run `npm ci --prefix qa`, `node qa/tutorial.cjs` and `node qa/editor.cjs` for guided practice and editor checks.

With Node.js 22 or newer, run `npm ci`, `npm test`, then `npm run build`. Test the three installation files in a separate vault. Markdown parsing lives in `src/format.js`, search in `src/search.js`, the editor menu in `src/menu.js`, and the guided practice in `src/tutorial.js`. Settings live in `src/settings.js`, `src/settings-view.js` and `src/profile-ui.js` and vault events in `src/main.js`. [MIT license](LICENSE)

## Canvas and hotkeys

With Advanced enabled, choose **Save to this canvas** from a text or Markdown card. All editable cards on the same canvas can use it. The local capture trigger works the same way. Markdown cards also show existing snippets from their linked note. The Canvas and Note badges identify the source that edits and deletions affect. New canvas snippets stay on that canvas. Older text-card collections and usage history are merged into their parent canvas.

Edit a Canvas text card or Markdown file card to use the same triggers as in a note. In Settings → Hotkeys, search for Note Snippets and bind Search snippets or Browse snippet headings. Turn off Open suggestions when typing triggers in the plugin settings for command-only activation.

Select a snippet and press Right then Enter, or click Delete at the end of its row. Right selects the action and a single Enter deletes. By default the first click selects the delete action; another click or Enter confirms. Escape cancels. Settings can turn off confirmation or allow deletion from tagged notes in addition to the default note.

Repeat alias/content pairs horizontally in a dictionary table. Each pair may have its own Math preview column. Empty aliases are searchable by content. Deletion affects the selected pair, and new entries fill empty groups first.

## Edit saved snippets

Choose Edit at the end of a result to change its heading, text or aliases. A blank destination moves to the top of the source note. Use 、 between aliases. An exact heading path or snippet body followed by the alias separator offers to append aliases; an empty alias clears them.

Choose the compact editor to edit the path and Markdown in one field. Capture an editor selection from its context menu. Removing a heading keeps its entries at the top and promotes child headings unless you explicitly choose to delete its entire subtree.

Optional editor checks use isolated dependencies. Run `npm ci --prefix qa --ignore-scripts` and `node qa/editor.cjs` from the repository root. The harness uses CodeMirror with an in-memory note and mocked Obsidian APIs.
