# blame — Why This Line Is as It Is

## Purpose

Blames the open files and shows it in the editor: at the end of the cursor's line, in its hover, over a whole file and in the status
bar. It answers others what is known of a line. This file records only the boundary; `DETAIL.md` has the rules.

## Always do

- Register the hover provider for files and for the two schemes that show a version of one, each by name, and answer only at the end
  of a line that shows blame, or over the column of commits: elsewhere the hover belongs to the language.
- Keep every visible text, separator and length of its own in `constants/presentation.ts`, so that they can be changed in one
  place.
- Draw per-line text only within the visible range: a decoration for every line of a large file
  makes the editor slow.
- Show an edited document only a table moved along every edit or blamed from its
  unsaved text, never a table computed for other text (card `bl-11`).

- Read a version of a file only once the user enters it or rests the pointer on it: one tab can hold thousands.

## Ask first

- Showing anything at the line end besides author, time and summary; a pull request
  never goes there.
- Adding anything to the status bar: there is one item of the blame, which the user reads all day.
- Telling others more of a document than `Blamed` does.

## Never do

- Start git or send HTTP; data comes through the injected dependencies.
- Use the built-in git extension.
- Know who shows something beside it: it tells what changes, and the extension joins the others to it.
