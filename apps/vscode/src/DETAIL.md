# src — Contract

## Requirements

- What holds for the source of every package, such as what an entry point may export, is in `scripts/DETAIL.md`, and what a call
  without a user action may do is in `packages/tools/src/DETAIL.md`.

## API Contracts

- The bundle holds all that the extension runs, what is in `packages` and the compiler of TypeScript included, since its package has no `node_modules`.
  That is why the manifest has only `devDependencies`: a name in `dependencies` would promise what nobody installs.
- The page of the product and its licence have their one home at the top of the repository, where GitHub shows them. The build copies
  both beside the manifest, where the program that makes the package looks for them; git ignores the copies.

## Acceptance Criteria

### AC-vscode-page-scripts — what the pages load

- The script of each page is bundled for a browser and reaches its first use of the page without anything that only Node has. The
  types know Node's names everywhere, and a unit test has them, so that neither would tell.

### AC-vscode-fake-document — the document of the unit tests

- For each act of a user the events in the order, the version and with the `isDirty` that VS Code 1.151.1 was recorded
  with, each in a turn of its own; the place of each change. The record is `helpers/documentEvents.ts`, to which a window
  check holds VS Code, so that another version that tells otherwise is noticed; an undo is compared only in a window with the focus of the
  keyboard, since the command reaches no editor in a hidden one. A test that fires an order of its own can pass over a
  defect that VS Code's order shows, so that a test says only what is done to a document.

## Last Updated

With every change to what the pages load, to the document of the tests or to what the package holds.
