# features — Contract

## Requirements

- What a call without a user action may do is in `packages/tools/src/DETAIL.md`, and holds here as well.

## API Contracts

- How the package is given to others, and why it has no build, is told there too.
- The compiler of TypeScript is the only package of somebody else. It is in the thread that judges comments alone, so that a product which
  does not start that thread does not carry it.

## Acceptance Criteria

### AC-features-background-calls — calls without a user action

- One scenario runs every background call of the graph and of `repo`, `key-memory`, `blame-engine` and `pr-trace` over a
  touched, a changed and a renamed file, before and after `HEAD` moves, in a main
  worktree, a linked worktree and with a split index: every byte under
  `.git` stays, `post-index-change` does not run, and a touched file is not taken for a
  changed one. The scenario must start every subcommand of the read table except the
  ones it names, so a new background call has to join it.

## Last Updated

With every change to what the package depends on, or to what a background call may do.
