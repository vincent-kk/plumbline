# graph/view — The Branch Graph on the Screen

## Purpose

Draws the branch graph from what `graph/host` tells and says in words what its rows are, what an
operation would do and how it ended. The units of `lib/page` run in a webview and are the only ones
that know a browser. `lib/page/main.ts` is
the script that a webview loads, which the build bundles; the preview starts the page itself, with a time that
stands still.

## Always do

- Keep everything outside `lib/page` free of the DOM, of `vscode` and of Node, and decide there
  what is drawn. A rule inside the page can only be seen in a picture and not be tested.
- Give the same result for rows that arrive in pieces as for all of them at once.
- Put a text of somebody else into the page only as a text node or an attribute.
- Tell a kind by a form or an icon as well as by a color.

- Name each operation in the tables of its place, its question and its outcome. They do not compile
  without one, so that none is offered without a way to ask and to answer.

## Ask first

- Another column, or another thing that every row shows.
- A color that is neither the theme's own nor `ACCENT_STYLE` of `tools/page-kit`.

## Never do

- Start git, read a file, or ask GitHub; and import more than types of `graph/host` and
  `graph/actions`, whose code does not run in a browser.
- Run what the user has not agreed to: facts that were read again are asked about again unless they
  say the same.
- Import `graph/data` in `lib/lanes`: the placement states the fields it needs, and a piece has
  them.
