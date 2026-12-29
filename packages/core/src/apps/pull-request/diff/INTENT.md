# pull-request/diff — The Diff of a Pull Request

## Purpose

Brings the commits of one pull request into the repository, finds the commit it is compared
with, and computes its files and lines with local git. It also tells which changes of a file are in
comments alone. The rules are the cards `prd-1` to
`prd-8`; this file records only the boundary.

## Always do

- Run only for a pull request the user opened. `listCommits` alone needs none: it lists what lies between two commits, for whoever
  asked about them.
- Compare the result with GitHub's counts and say when they differ: in a shallow clone, or
  after a forced push, git computes a wrong diff without an error.
- Choose commits by the ids GitHub gave, checked, and never by a name from its answer.

## Ask first

- Keeping a reference to what was fetched, or a diff on disk: the cache is shared by the
  clones of a machine, and a diff is source code.
- Hiding a file by anything but a rule the user switched on.
- A language among those whose comments are judged by default. It is described by its marks in the setting, and has to
  be compared with a tool of the language or with programs that try to deceive it.

## Never do

- Move a reference, write `FETCH_HEAD`, or check anything out.
- Send a request; the facts come through an injected function.
- Import `vscode` or `pr-trace`.
- Import the compiler, or `lib/comments/compiler`, from code that runs in the extension host.
- Count a line of code among those of comments. What is not known is not told.
