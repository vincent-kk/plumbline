# history — Commit and File History

## Purpose

Reads what the commands on a commit open: a file's content at a commit, one commit's header,
stat and patch, the commits that changed a file, and what the hover tells of a line besides
its blame (card `len-20`). It stands apart from the blame engine, key memory and
the cache, so that it can move to `graph/data`. What it shares with the engine is the
parsers of the parent, its error kinds with `lib/errors`, and `constants/gitTexts.ts`; a move
takes these along, and its importers change only their paths.

## Always do

- Read through the git runner with the fixed options of `DETAIL.md`: an external diff
  tool or a textconv filter is a command the user configured, and a reader never
  starts one.
- Use only subcommands of the git module's read table.
- Say when a result was cut at its limit.

## Ask first

- A subcommand outside the read table, such as `show`.
- Raising the patch limit or the history limit of `commit-facts`.

## Never do

- Import the blame engine, key memory or the cache store.
- Store anything; every read serves one user action or one thing on the screen.
- Import `vscode`.
