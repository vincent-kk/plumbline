# src — Contract

## Requirements

- A call without a user action writes nothing under `.git` (card `git-8`). A write there takes `index.lock`, which can fail the
  user's own git command, and starts the repository's hooks.
- An entry point exports a name, a type included, only while product code outside its module
  uses it. Tests and the programs under `scripts/` import the file they need instead. A name
  nobody uses makes the entry point useless as the list of what a change can break.
- No regular expression takes longer than its text grows. Titles, names and messages are written by
  others, and one long line of them could hold the extension host for minutes.

## API Contracts

- `GIT_OPTIONAL_LOCKS=0` does not cover `git diff`, which refreshes the index of a file
  whose time alone changed. The `git` module therefore pins
  `diff.autoRefreshIndex=false`, and a caller that compares the working tree must ask by
  content, as `isSavedAsHead` of `blame-engine` does.

## Acceptance Criteria

### AC-src-background-calls — calls without a user action

- One scenario runs every background call of `repo`, `key-memory`, `blame-engine` and `pr-trace` over a
  touched, a changed and a renamed file, before and after `HEAD` moves, in a main
  worktree, a linked worktree and with a split index: every byte under
  `.git` stays, `post-index-change` does not run, and a touched file is not taken for a
  changed one. The scenario must start every subcommand of the read table except the
  ones it names, so a new background call has to join it.

### AC-src-process-starts — what starts a process

- In product code only `startChild.ts` of `tools/platform` imports `child_process` for more than its types, and only the three files that
  `INTENT.md` names take `startChild`.

### AC-src-system-knowledge — what knows the system

- In product code only `tools/platform` asks for the system, names one or takes the sign between the folders of the search path. The sign between
  the parts of a path is taken only where `path.relative` gave them. The test names the files that do.

### AC-src-page-scripts — what the pages load

- The script of each page is bundled for a browser and reaches its first use of the page without anything that only Node has. The
  types know Node's names everywhere, and a unit test has them, so that neither would tell.

### AC-src-entry-points — what the entry points export

- Every name of every entry point under `tools/` and `apps/` is imported or passed on by
  product code outside its module.

### AC-src-patterns — regular expressions

- Each one of the product, found in its source, against long runs of what a text may repeat. One that
  is built of texts must be built while its file is loaded, or it could not be found. Those that a user
  writes, to search with or for the comments of a language, cannot be timed before, and are ended by time instead. The default
  ones for comments are timed.

### AC-src-fake-document — the document of the unit tests

- For each act of a user the events in the order, the version and with the `isDirty` that VS Code 1.151.1 was recorded
  with, each in a turn of its own; the place of each change. The record is `helpers/documentEvents.ts`, to which a window
  check holds VS Code, so that another version that tells otherwise is noticed; an undo is compared only in a window with the focus of the
  keyboard, since the command reaches no editor in a hidden one. A test that fires an order of its own can pass over a
  defect that VS Code's order shows, so that a test says only what is done to a document.

### AC-src-left-out-tests — tests that not every system can run

- `needs` names what the test needs, tries once whether this system can do it, and puts the reason behind the name of the test.
- On macOS nothing is left out, and on another system only for what is known to be missing there. A probe that broke would else leave out
  tests that can run.
- A run ends with the number of tests that were left out for each reason.

### AC-src-left-out-way — the one way to leave a test out

- `needs` alone leaves a test out. No test asks for a system by its name, which would hide that a system can do a thing after all.

### AC-src-made-up-program — programs that tests make up

- One helper installs each program that the product starts in a test, as a script for Node: the arguments, the variables and every byte of
  its pipes arrive as they were given, it ends with the code of its script, and it is one process to who ends it. A script of the shell would
  not start on Windows, and a test that finds no program can pass without a proof. Only what git starts, by its own shell, is one.
- The search path of such a test names no folder of the system, where the real `gh`, `claude` or `codex` can be.

### AC-src-test-repository — scripted test repository

- The helper commits with the synthetic identity at fixed dates and removes its folder. It opens no editor of the user, and
  the one that a test names is opened. A git that waits is ended after a minute and named, also where a failure is allowed: the
  time limit of a test does not reach a call that blocks its process.
- Its paths are written as git writes them, with `/` and with the long names of Windows, so that they can be compared with what
  git tells and stand in a script of its shell.

## Last Updated

With every change to what a background call may do or to what an entry point may export.
