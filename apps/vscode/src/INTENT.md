# src — Extension Source Root

## Purpose

Owns the code of the Plumbline extension that needs VS Code or is seen in it. VS Code loads the bundle that
`esbuild.mjs` builds from `extension/index.ts` and calls its `activate` and `deactivate`.
What needs no editor is in `packages/tools` and `packages/features`. Each module here is one fractal, in one of three places:

- `tools/` holds what any feature may use: the picture of an author, the colors of the product, what is said of
  a time, a commit and a pull request and done with a commit, what the pages are made of and how their messages are read, and versions of
  files in the editors. A tool knows no feature, uses
  other tools and imports nothing of `features/`. It may use `vscode` only if its own `INTENT.md` says so.
- `features/` holds what the user sees and does, such as the blame or the graph. A feature uses tools and other features. A product
  that has several parts has one folder with one entry point, and its parts are modules to each other and nothing to anybody else.
  Those that need no editor are in `packages/features/src/`, under the same name and for the same product.
- `extension/` joins them into one extension. Nothing uses it.

`tools/` and `features/` only tell the two kinds apart and own nothing, so they have no
documents of their own.

## Always do

- Reach another module by its name in `package.json`, as `#vscode/features/blame` or `@plumbline/tools/git`, and through its entry
  point; the lint refuses the rest. A path that climbs out of a module hides which way it depends.
- Keep `activate` and `deactivate` exported from `extension/index.ts`. VS Code finds
  the extension through these names, so renaming either one disables the
  extension without an error at build time.

## Ask first

- Adding an activation event, a contribution point or a workspace capability
  to `package.json`; each one changes when and where VS Code runs this code.
- Adding a module, or moving one between `tools/` and `features/` or to `packages`: it changes which way the
  modules depend on each other.

## Never do

- Import from `dist/` or `out/`; both hold build output that every build
  regenerates.
- Import the `vscode` module at runtime in a unit that a Vitest test exercises;
  Vitest runs outside the extension host, where that module does not exist.
- Import the command-line tool, or start it. What both need is in `packages`.
