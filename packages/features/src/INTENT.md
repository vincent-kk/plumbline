# features — What Needs No Editor

## Purpose

Holds the behaviour of the extension that needs no editor, so that another product can have it too: the changes of a pull request, the
data and the operations of the branch graph, a commit message. A part of a product of the extension stands under the name of that
product. The package is never published, and goes as source into the bundle of whoever uses it.

## Conventions

- `package.json` is the boundary, as in `packages/tools`: `exports` lists what others may use, as `@plumbline/features/graph/data`, and
  `imports` gives each module its name inside of the package, as `#features/graph/data`.

## Always do

- Reach another module by its name and through its entry point; the lint refuses the rest.
- Ask git, GitHub, the disk and the system by `@plumbline/tools`. A second way there would lack the pinned environment and the limits.
- Declare a package of somebody else in `dependencies`, with its version in the catalog of `pnpm-workspace.yaml`.

## Ask first

- Adding a module, or moving one between this package, `tools` and a product: it changes which way they depend on each other.
- Another dependency: a product that uses one module of this package has to have it as well.

## Never do

- Import `vscode` or a product, in a test either. What only one of them has is passed in.
- Name a setting, a command or a text of one product as if everybody had it.
