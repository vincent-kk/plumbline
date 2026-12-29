# scripts — What Holds for the Whole Repository

## Purpose

Makes a release, tells GitHub's machines what to run, and holds what the tests of all packages share. What belongs to the extension
alone is in `apps/vscode/scripts/`. `docs/development.md` tells how each is run.

- `source-rules/` — tests that judge the source of every package at once.
- `ci/` — asks a system for the facts that the product rests on there, on the machines of GitHub, and tells the workflow which jobs a
  change needs.
- `release/` — puts a version on GitHub: its tag, its text and its package, once the checks have passed.
- `test-folder/`, `test-limits/`, `test-report/`, `test-scope/` — what the unit tests of `vitest.config.ts` need: their temporary folder,
  the package they run in, how long they may take, the files about failed ones, which `tellFailures.mjs` tells, which of them
  GitHub leaves out, and which a change can break.

## Always do

- Start from the top of the repository, and name every file from there.

## Ask first

- What pushes, tags, publishes or uses a sign-in in another way than `release/` does.
- A rule in `source-rules/` that one package is left out of: it is meant for all.

## Never do

- Be imported by product code, or enter what is released.
