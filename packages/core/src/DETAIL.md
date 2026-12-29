# core — Contract

## Requirements

- A call without a user action writes nothing under `.git` (card `git-8`). A write there takes `index.lock`, which can fail the
  user's own git command, and starts the repository's hooks.
- What holds for the source of every package, such as what an entry point may export, is in `scripts/DETAIL.md`.

## API Contracts

- `GIT_OPTIONAL_LOCKS=0` does not cover `git diff`, which refreshes the index of a file
  whose time alone changed. The `git` module therefore pins
  `diff.autoRefreshIndex=false`, and a caller that compares the working tree must ask by
  content, as `isSavedAsHead` of `blame-engine` does.
- Core has no build of its own: `exports` names TypeScript files, and the bundler of each product reads them. A build would be a step
  before every test and every type check, for nobody who needs it. Its version stays at 0.0.0, since it is in both products and
  is never released. Without one, pnpm could not pack the command-line tool.
- Every entry point is listed by itself in `imports` and `exports`. A pattern with a second choice, such as a file and then its folder,
  passes the type check and fails in the bundler and in the tests.
- The helpers of the tests are here and not in a package of their own: most of them are for the tests of core and are built on its code,
  so that such a package and core would need each other.

## Acceptance Criteria

### AC-core-background-calls — calls without a user action

- One scenario runs every background call of `repo`, `key-memory`, `blame-engine` and `pr-trace` over a
  touched, a changed and a renamed file, before and after `HEAD` moves, in a main
  worktree, a linked worktree and with a split index: every byte under
  `.git` stays, `post-index-change` does not run, and a touched file is not taken for a
  changed one. The scenario must start every subcommand of the read table except the
  ones it names, so a new background call has to join it.

### AC-core-left-out-tests — tests that not every system can run

- `needs` names what the test needs, tries once whether this system can do it, and puts the reason behind the name of the test.
- On macOS nothing is left out, and on another system only for what is known to be missing there. A probe that broke would else leave out
  tests that can run.
- A run ends with the number of tests that were left out for each reason.

### AC-core-made-up-program — programs that tests make up

- One helper installs each program that the product starts in a test, as a script for Node: the arguments, the variables and every byte of
  its pipes arrive as they were given, it ends with the code of its script, and it is one process to who ends it. A script of the shell would
  not start on Windows, and a test that finds no program can pass without a proof. Only what git starts, by its own shell, is one.
- The search path of such a test names no folder of the system, where the real `gh`, `claude` or `codex` can be.

### AC-core-test-repository — scripted test repository

- The helper commits with the synthetic identity at fixed dates and removes its folder. It opens no editor of the user, and
  the one that a test names is opened. A git that waits is ended after a minute and named, also where a failure is allowed: the
  time limit of a test does not reach a call that blocks its process.
- Its paths are written as git writes them, with `/` and with the long names of Windows, so that they can be compared with what
  git tells and stand in a script of its shell.

## Last Updated

With every change to what a background call may do, to how core is given to others, or to the helpers of the tests.
