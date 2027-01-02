# Note Snippets

[中文](README.md)

Halfway through a proof, you know you need a matrix but have to stop and type its LaTeX scaffolding. Writing a review, you remember last week’s comparison table but forget which note contains it. **Type a few familiar characters at the cursor to preview and insert the material you use again and again.**

![Type //set, preview the symbol and press Enter to insert LaTeX](assets/quick-start.gif)

| What you remember | How to use it |
| --- | --- |
| Part of a formula | Type `//set` to find a saved `\setminus`. Preview the symbol and insert the LaTeX source. |
| A name you gave it | Type `//matrix` and press Enter. The cursor lands inside the matrix, ready for its first entry. |
| A whole block you want to reuse | Give a callout the alias `recap`. Type `//recap` to insert an editable copy into the current note. |

Keep these snippets in an ordinary Markdown note. Its headings serve as **groups**. An **alias** is a search term you choose for a snippet or group.

Each upgrade shows a one-time notification. Open **What’s new** for the changes, related settings and earlier release notes. Reopen it at the top of plugin settings, even offline.

**Upgrading from 1.3.2**  Ctrl/Cmd+Shift+E and B are now optional. Existing assignments stay in place. In What’s new, choose Edit hotkey or Bind hotkey to check conflicts in Obsidian Hotkeys. With confirmation on, press Enter twice separately after selecting Delete.

In Advanced → Custom search, choose Selected notes to filter notes by path. For Selected groups, search by group name, alias or hierarchy, then narrow by note or path. Check a note to select its matching groups or expand to pick individually. Select all affects only matches and other selections persist. Search includes subgroups without duplicate results.

**Optional preview.** Enable Preview in Controls → Results and preview. For editable snippets, press Right twice then Enter, or choose ⋯ → Expand. Tab and Shift+Tab cycle through rendered, source and fit views. Enter inserts the original. Left or Esc goes back one layer.

## Try it in a practice note

1. For manual installation, copy `main.js`, `manifest.json` and `styles.css` into your vault’s `.obsidian/plugins/note-snippets/`. Reload Obsidian and enable **Note Snippets** in Community plugins.
2. Open **Settings → Note Snippets → Overview**. Try a search and click **Insert** to see the source and caret position. The preview uses your snippets or a built-in sample and leaves notes and usage history untouched. Click **Guided practice** or run **Note Snippets: Start guided practice** from the command palette. Insert a matrix, save a formula, create nested groups, retrieve a formula using a group shortcut, then change the trigger and confirmation key. The temporary note is discarded when you close the tutorial.
3. To use it in your vault, open **Default note → Create a sample note → Create and select**, or use **Choose note** to pick an existing note by path. From another note, type `//matrix` to try the sample, or search for content from your own note.

**Guided practice → Default note** has five steps. Type the command yourself or choose **Fill example** and accept a result. Retry restores the current step. Only Apply & continue saves preferences. Skip keeps current values. The plugin remembers completed steps and discards practice content.

**Guided practice → Advanced** offers seven independent scenarios. Save for one note and promote to shared use, retrieve an item across simulated canvas cards, compare Smart with Original order, switch from typing to letter navigation, bind β to a key, or nest a fraction inside an integral. Each uses its own sample data.

## Navigate and bind from the keyboard

- Enable Advanced → Multiple notes and type `//@`. An empty query lists the current level. Type a name, path or alias to search descendants. Enter or Right opens a folder or searches a note. Left or a breadcrumb takes you back.
- Shift + Enter marks locations. Ctrl/Cmd + Enter searches marked locations. Choose source retains the query. All sources expands the scope.
- After enabling binding under Advanced → Custom search → Key bindings, click Bind on an eligible snippet, type a letter or digit, and press Enter. Up and Down switch panels. Tab edits a new trigger. With the compact editor, type `;; e` for a new trigger and key or enter one key to accept the suggested trigger.
- Assign Edit and Bind in Obsidian Hotkeys if needed. Both start unassigned. The plugin no longer claims Ctrl+Shift+E/B. Esc leaves preview and restores direct selection. Composition belongs to the IME. Shift+Space inserts a literal space.
- Click Edit on a writable item. Ctrl/Cmd + Enter saves. Esc cancels. In the action row, Esc or Left at the first action returns to results.

## Start with a search scope

| Goal | Example | Next step |
| --- | --- | --- |
| Everyday insertion | `//set` | Search the default note and local captures. Click All to keep your query and expand the search. |
| Browse headings | `///` | Press Enter to open a group. |
| Search across notes | `//matrix` | Click All sources or Choose source. |
| Choose a note | `//@algebra` | Press Enter to search this note, then type a keyword. |
| Choose a folder | `//@Math` | Select Math. Enter lists children. Ctrl/Cmd + Enter searches the folder. |
| Save and reuse locally | `//.eps` | Search this note or canvas. Press Enter to save a missing snippet. |

Shift + Enter or + selects multiple locations. Enter includes the highlighted location. Search selection uses just the marked items. Backspace on an empty query returns to the directory. All source rules still apply. Click the count next to a duplicate to choose its origin before editing.

**Advanced → Multiple notes** contains everyday scope, source rules and batch tags. When disabled, only the default note is indexed. Upgrades from 1.2.7 keep tagged notes in the original search scope. New installations start with the default note only.

Guided practice → Advanced covers custom search, local snippets and multiple notes in that order. Pick any lesson. The exercises use sample data.

With suggestion binding on, click Bind beside a snippet and choose a panel and a free letter or digit. During field navigation a counter briefly shows your position, including the final exit when present.

**Advanced → Custom search → Key bindings** lets you enable the Bind action (off by default). Existing bindings stay active. Filter by profile, text or key. Check items to unbind, or edit keys to swap or reassign. Review before applying. Notes stay unchanged.

## Narrow results to one note

Type `//matrix`, click All sources, then Choose source. Select a note to keep `//matrix` with its source above the list. You can also type `//@Math/Lecture one.md/matrix` directly. Inserting replaces the whole query. `//group/text` still works in the default note.

## Library and transfer

The default note stays connected. Pick Tag + allowlist, Allowlist only, or Vault except blocklist. Blocked extra notes are always excluded. Folder rules can include descendants and match new notes. Preview the scope before applying. Indexing a whole vault can be expensive.

Batch tags edits only the tags property. Inline tags stay in place. Undo the latest batch before reloading the plugin. Conflicting changes are skipped. With Advanced enabled, manage note and canvas snippets in Advanced → Local snippets.

Under Overview → Backup and transfer, export preferences or a full backup with local snippets, usage and lesson progress. Imports keep existing local data unless explicitly selected. Backups before upgrades and imports are in the plugin’s backups folder. Source files and Obsidian hotkeys are separate.

## Choose how each command opens

Preview and manual zoom start off, even after an upgrade. The first time you enable each option, try a sample or skip it. Replay from advanced practice. Fit works independently of manual zoom and appears for display math. Equations that still overflow at 50% scroll horizontally. Use Up, Down, PgUp and PgDn to read long previews.

**Preview hotkeys** are opt-in. Previous built-in Alt shortcuts are removed. In Controls → Preview hotkeys, select a button to open Obsidian Hotkeys. You can also click the keyboard icon in the preview. Search for “Note Snippets: Preview” to bind expand, fit, source, zoom out, zoom in, reset and back. Commands work only in applicable results or previews. Opening a preview directly by command returns straight to results on Esc. Assigned shortcuts are retained while disabled. Tab and Shift+Tab resume field navigation after results close.

**First use.** Enabling custom search, local snippets, multiple notes or suggestion key binding for the first time opens a sample exercise. Skip or close it once to dismiss it. Existing features stay quiet after upgrades. Replay topics from advanced practice. Samples never edit your notes. Preferences only change when you apply them.

Under **Controls → Visible suggestion rows**, choose Auto or 1–20 rows (default 6). Choose Scroll (default) or Pages. Use the page buttons, PageUp / PageDown or optional single-character shortcuts. Choose uncommon characters. Longer triggers, separators and selection keys take priority. The footer shows PgUp / PgDn when a custom page key is unavailable. Auto uses six items per page. Direct selection numbers restart on each page. Fixed slots keep their layout. Press Right or click ⋯ to show actions over a snippet. Use ← → to move between actions and Esc to return. Review and clear unused hotkeys for deleted profiles in Controls.

Under **Controls**, clear either the search or group trigger independently. For example, leave search blank and keep `;;;` for browsing. Typing `;;` no longer opens search. Use **Search snippets** from the command palette or assign it a hotkey. Turning off character triggers pauses all typed shortcuts and keeps your saved triggers.

Switching content profiles or sources keeps your keyword. The same snippet stays selected if available. Otherwise the first result is selected. Folder names stay out of content queries.

In Obsidian 1.16 or later, try **formula**, **groups** or **canvas** in the command palette. Right-click a command to pin it. On mobile you can add **Search snippets** under **Settings → Interface → Editor toolbar**. Older versions still use the original command names. To capture text on Canvas, edit the card and select the text first.

Click the shortcut beside a trigger to edit it in Obsidian Settings → Hotkeys. Search for Note Snippets there for all commands. Path and global searches have no default hotkey. Changing the main trigger to `--` updates stock routes to `---`, `--.` and `--@`. Blank and customized routes stay fixed.

With a blank search trigger, click **Search snippets** in the guided practice before typing the example. Practice leaves your Obsidian hotkeys unchanged.

## Navigate with letters while a Chinese IME is active

Under Advanced → Custom search → Keys and ranking, assign `S` to Next and `W` to Previous. Open suggestions and press `Tab` to switch to selection mode. On Windows, the menu receives the letter keys. Move with `S` and `W`, press Enter to insert, or press `Tab` again to type a Pinyin query. Finish or cancel an active composition before switching modes.

## Type without switching keyboards

Enable **Match Chinese and English triggers** under **Controls** or choose **Both** in the first guided setup. This option is off by default and works with Advanced off.

For a `;;` search trigger, `；；matrix` and `;；matrix` find the same matrix. A `;;;` group trigger also accepts `；；；`. Full-width characters and common Chinese punctuation are supported, including `／／` and `、、` for `//`. Local capture and custom profiles share this setting. Only triggers are matched this way. Queries, alias separators and snippet text stay intact. If two triggers would become identical, change one before enabling the option.

## Optional features in 1.3.0

Enable Custom search, Local snippets and Multiple notes independently in **Settings → Note Snippets → Advanced**. They start off for new users. Upgrades with Advanced already on retain all three. Turning off a module keeps its data and settings.

- **Smart ordering** keeps exact alias matches first. The empty search can surface items from groups you use in the current note. Choose Original for the old order. Existing triggers and confirmation keys are preserved.
- **Local snippets**. Type `//.\varepsilon|eps` and press Enter to save and insert. Next time use `//.eps`. In ordinary and local searches, partial matches keep Save last. Exact matches suppress duplicates. Explicit aliases prioritize saving or editing aliases. Local snippets are shared across the canvas. With usage tracking and Custom search on, five uses in one place suggest promoting an item. Only clicking Promote moves it to the default note.
- **Profiles** combine a source, ordering and selection keys. Start from a preset and assign a trigger or bind its named command in Obsidian Settings → Hotkeys. Use the menu header to switch profiles. Longer triggers sharing a prefix take precedence.
- **Fixed slots** let you assign a key to a specific snippet. Try the Symbols preset with a group, a `;;` trigger and A bound to `\alpha`. Type `;;a` to insert it. A missing or changed item may need reassignment. Other slots stay put. Tab toggles between selection and typing in the menu.
- **Nested fields** let you insert a fraction inside an integral and resume the outer fields with Tab. Shift + Tab goes back. Escape cancels an open inner search first.
- **On mobile**, add **Next placeholder or finish** and **Previous placeholder** under **Settings → Interface → Editor toolbar** in Obsidian 1.16. Advance from the denominator to the outer variable. Tap Next on the last field to finish at the end of the formula. Tap elsewhere in the note to stop without removing your text. With hints on, the native interface shows progress and the web interface adds buttons by the caret. Guided practice uses its own example keys.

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
- **Default note** selects the capture destination and explains the format. Source rules and tags are under **Advanced → Multiple notes**.
- **Advanced → Custom search → Profiles** offers six presets. For Symbols, choose a note and group, click **Fill empty slots**, adjust individual keys and save.
- **Controls** brings together triggers, editing options, confirmation keys and a field navigation reference.


Choose a default note to receive shared snippets. To search other notes as well, give them the source tag (initially `#tp`). Inline and frontmatter tags match exactly. Clear the tag setting to stop including notes by tag. You can change both search triggers, the alias separator and which key accepts a suggestion. Choose Enter only if you often type spaces in your queries.

## Development

Run `npm ci --prefix qa`, `node qa/tutorial.cjs` and `node qa/editor.cjs` for guided practice and editor checks.

With Node.js 22 or newer, run `npm ci`, `npm test`, then `npm run build`. Test the three installation files in a separate vault. Markdown parsing lives in `src/format.js`, search in `src/search.js`, the editor menu in `src/menu.js`, and the guided practice in `src/tutorial.js`. Settings live in `src/settings.js`, `src/settings-view.js` and `src/profile-ui.js` and vault events in `src/main.js`. [MIT license](LICENSE)

## Canvas and hotkeys

With Local snippets enabled, choose **Save to this canvas** from a text or Markdown card. All editable cards on the same canvas can use it. The local capture trigger works the same way. Markdown cards also show existing snippets from their linked note. The Canvas and Note badges identify the source that edits and deletions affect. New canvas snippets stay on that canvas. Older text-card collections and usage history are merged into their parent canvas.

Edit a Canvas text card or Markdown file card to use the same triggers as in a note. In Settings → Hotkeys, search for Note Snippets and bind Search snippets or Browse snippet headings. Turn off Open suggestions when typing triggers in the plugin settings for command-only activation.

Right opens actions and selects the first. Move with ← → and press Enter to run, or use ⋯. Right stops at the last action. Left at the first action or Esc returns to results. Tab and Shift+Tab still cycle. With confirmation enabled, delete needs a fresh confirmation. Changing actions cancels it. Enter opens headings. Right manages writable headings and opens read-only ones. Both keys open folders and notes in path search. For duplicates, choose the original before editing. This is separate from setting the search scope.

Repeat alias/content pairs horizontally in a dictionary table. Each pair may have its own Math preview column. Empty aliases are searchable by content. Deletion affects the selected pair, and new entries fill empty groups first.

## Edit saved snippets

Choose Edit at the end of a result to change its heading, text or aliases. A blank destination moves to the top of the source note. Use 、 between aliases. An exact heading path or snippet body followed by the alias separator offers to append aliases; an empty alias clears them.

Choose the compact editor to edit the path and Markdown in one field. Capture an editor selection from its context menu. Removing a heading keeps its entries at the top and promotes child headings unless you explicitly choose to delete its entire subtree.

Optional editor checks use isolated dependencies. Run `npm ci --prefix qa --ignore-scripts` and `node qa/editor.cjs` from the repository root. The harness uses CodeMirror with an in-memory note and mocked Obsidian APIs.
