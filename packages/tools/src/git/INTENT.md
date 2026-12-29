# git — Git Invocation Layer

## Purpose

The only place in the products that starts a git process. What reads carries the pinned prefix
and the scrubbed environment, so the user's git configuration and environment cannot change what
a caller reads. What changes a repository for the user runs as in a terminal of theirs. The rules
and their evidence are the cards `git-1` to `git-13` and `gv-11`; this file records only the
boundary.

## Always do

- Read only through `createGitRunner`, and change a repository only through `createGitWriter`. The scripted test repository helper in
  `src/__tests__/helpers/` is the exception in `src/`: it builds the repositories
  this layer and the modules above it are tested against.
- Build every path-filter call with `buildPathFilteredInvocation`. It is the only
  place that drops `--literal-pathspecs`, and a search of the
  source for any other site must find none.
- Return git output as bytes; parsing belongs to the calling module.

## Ask first

- Adding a form to `writeForms.ts`, or a word to one: it runs with the user's hooks and sign-in.
- Adding a subcommand to the read or the write table, or to the pinned
  per-subcommand options; a name in neither table is refused on purpose.
- Changing the pinned prefix, the environment rule or the minimum git version;
  each change needs the hostile suites rerun on the affected git version.

## Never do

- Accept `-c`, a global option or an environment variable from a caller.
- Import a feature or another tool than `platform`; they depend on this layer, so the import would close a cycle.
- Classify a failure by anything except the exit code, the signal and git's English
  stderr; the scrubbed environment sets `LC_ALL=C` to keep stderr English.
