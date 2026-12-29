# core — What Needs No Editor

## Purpose

Owns what both products use: the command-line tool and the VS Code extension. It is a package of its own, is never published, and
goes as source into the bundle of whoever uses it. Each module is one fractal, in one of two places:

- `tools/` holds the access to what is outside: what differs between the systems, git, repositories, GitHub, the disk, models and the
  servers of an API, the blame of a file, the pull request of a commit, and texts made safe to show. A tool knows no feature.
- `features/` holds shared behaviour: the changes of a pull request, the data and the operations of the branch graph, a commit message. A
  feature uses tools and other features. A part of a product of the extension stands under the name of that product.

`tools/` and `features/` only tell the two kinds apart and own nothing, so they have no documents of their own.

## Conventions

- `package.json` is the boundary. `exports` lists what others may use, as `@plumbline/core/tools/git`; `imports` gives each module its name
  inside of core, as `#core/tools/git`. A module that is not listed is found under neither name.
- `./src/*` in `exports` is for tests and scripts alone. The lint refuses it in the code of a product.

## Always do

- Reach another module by its name and through its entry point; the lint refuses the rest. A path that climbs out of a module hides
  which way it depends.
- Start every process by `startChild` of `tools/platform`, and call that in three places only: for git in
  `tools/git/lib/process/startGit.ts`, for `gh` in `tools/github/lib/gh/startGh.ts`, and for the programs that ask a model in
  `tools/text-model/lib/program/startProgram.ts`. Another would run without the pinned environment and the masking of secrets.
- Ask `tools/platform` what a system does. A module that decides it by itself decides otherwise than the next one.
- Declare a package of somebody else in `dependencies`, with its version in the catalog of `pnpm-workspace.yaml`. The command-line tool
  bundles none of them and has to declare what it uses of core as well.

## Ask first

- Adding a module, or moving one between `tools/` and `features/` or between the packages: it changes which way they depend on each other.
- A dependency on another package: every user of the command-line tool installs it.

## Never do

- Import `vscode`, the extension or the command-line tool. What only one of them has is passed in.
- Name a setting, a command or a text of one product as if everybody had it.
