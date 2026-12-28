# src — Extension Source Root

## Purpose

Owns all runtime code of the Plumbline VS Code extension. VS Code loads the bundle that
`esbuild.js` builds from `extension/index.ts` and calls its `activate` and `deactivate`.
Each module is one fractal, in one of three places:

- `tools/` holds what any feature may use: what differs between the systems, the access to git, repositories, GitHub, the disk, models and the servers of an API, the blame of a file and the pull request of a commit, texts made safe for a page, the picture of an author, the colors of the product, what is said of
  a time, a commit and a pull request and done with a commit, what the pages are made of and how their messages are read, and versions of files in the editors. A tool knows no feature, uses
  other tools and imports nothing of `apps/`. It may use `vscode` only if its own `INTENT.md` says so.
- `apps/` holds the features. An app uses tools and other apps. A product that has several parts has one folder with one
  entry point, and its parts are modules to each other and nothing to anybody else.
- `extension/` joins them into one extension. Nothing uses it.

`tools/` and `apps/` only tell the two kinds apart and own nothing, so they have no
documents of their own.

## Always do

- Reach another module by its alias in `tsconfig.json` and through its entry point; the
  lint refuses the rest. A path that climbs out of a module hides which way it depends.
- Keep `activate` and `deactivate` exported from `extension/index.ts`. VS Code finds
  the extension through these names, so renaming either one disables the
  extension without an error at build time.
- Start every process by `startChild` of `tools/platform`, and call that in three places only: for git in
  `tools/git/lib/process/startGit.ts`, for `gh` in `tools/github/lib/gh/startGh.ts`, and for the programs that ask a model in
  `tools/text-model/lib/program/startProgram.ts`. Another would run without the pinned environment and the
  masking of secrets. `__tests__/processStarts.test.ts` finds any other.
- Ask `tools/platform` what a system does. A module that decides it by itself decides otherwise than the next one, and is
  tried on one system only. `__tests__/systemKnowledge.test.ts` finds one that does.

## Ask first

- Adding an activation event, a contribution point or a workspace capability
  to `package.json`; each one changes when and where VS Code runs this code.
- Adding a module, or moving one between `tools/` and `apps/`: it changes which way the
  modules depend on each other.

## Never do

- Import from `dist/` or `out/`; both hold build output that every build
  regenerates.
- Import the `vscode` module at runtime in a unit that a Vitest test exercises;
  Vitest runs outside the extension host, where that module does not exist.
