# tools — Access to What Is Outside

## Purpose

Holds the access of both products, the command-line tool and the VS Code extension, to what is outside of them: what differs between the
systems, git, repositories, GitHub, the disk, models and the servers of an API, the blame of a file, the pull request of a commit, and
texts made safe to show. Each folder is one module. The package is never published, and goes as source into the bundle of whoever uses it.

## Conventions

- `package.json` is the boundary. `exports` lists what others may use, as `@plumbline/tools/git`; `imports` gives each module its name
  inside of the package, as `#tools/git`. A module that is not listed is found under neither name.
- `./src/*` in `exports` is for tests and scripts alone. The lint refuses it in the code of a product.

## Always do

- Reach another module by its name and through its entry point; the lint refuses the rest. A path that climbs out of a module hides
  which way it depends.
- Start every process by `startChild` of `platform`, and call that in three places only: for git in `git/lib/process/startGit.ts`, for
  `gh` in `github/lib/gh/startGh.ts`, and for the programs that ask a model in `text-model/lib/program/startProgram.ts`. Another
  would run without the pinned environment and the masking of secrets.
- Ask `platform` what a system does. A module that decides it by itself decides otherwise than the next one.

## Ask first

- Adding a module, or moving one between this package, `features` and a product: it changes which way they depend on each other.
- A dependency on a package of somebody else. There is none, and every user of the command-line tool would have to install it.

## Never do

- Import `vscode`, a feature or a product, in a test either. What only one of them has is passed in.
- Name a setting, a command or a text of one product as if everybody had it.
