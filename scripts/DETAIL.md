# scripts — Contract

## Requirements

- An entry point exports a name, a type included, only while product code outside its module
  uses it. Tests and scripts import the file they need instead. A name
  nobody uses makes the entry point useless as the list of what a change can break.
- No regular expression takes longer than its text grows. Titles, names and messages are written by
  others, and one long line of them could hold the extension host for minutes.

## API Contracts

- `source-rules/` judges the source of all packages at once. A rule that each package held for itself would say nothing of a new
  package, and what crosses two of them, such as an entry point of `packages/tools` and its users, belongs to neither.
- One run of Vitest at the top has the tests of all packages. A run for each package would bring its own workers, and together they
  would take more of the machine than `vitest.config.ts` allows.

## Acceptance Criteria

### AC-scripts-process-starts — what starts a process

- In product code only `startChild.ts` of `tools/platform` imports `child_process` for more than its types, and only the three files that
  `packages/tools/src/INTENT.md` names take `startChild`.

### AC-scripts-system-knowledge — what knows the system

- In product code only `tools/platform` asks for the system, names one or takes the sign between the folders of the search path. The sign between
  the parts of a path is taken only where `path.relative` gave them. The test names the files that do.

### AC-scripts-entry-points — what the entry points export

- Every name of every entry point in `packages`, and under `tools/` and `features/` of the extension, is imported or passed on by
  product code outside its module.
- Every entry point has its name in the `imports` of its package, every one that is listed in `exports` is used by another package, and every
  import is found. A folder without a name would be missed by this very test.

### AC-scripts-patterns — regular expressions

- Each one of the products, found in its source, against long runs of what a text may repeat. One that
  is built of texts must be built while its file is loaded, or it could not be found. Those that a user
  writes, to search with or for the comments of a language, cannot be timed before, and are ended by time instead. The default
  ones for comments are timed.

### AC-scripts-versions — the versions of the packages

- The products have one version, which `fixed` of the changesets holds together, and what is in `packages` stays at 0.0.0. Each product
  has that in `devDependencies` alone: what is published would else name a package that nobody can install.

### AC-scripts-left-out-way — the one way to leave a test out

- `needs` alone leaves a test out. No test asks for a system by its name, which would hide that a system can do a thing after all.

## Last Updated

With every change to a rule that holds for all packages, or to how their tests are run.
