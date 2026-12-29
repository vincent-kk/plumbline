# cli — The Command-Line Tool

## Purpose

Answers from a terminal, for people and for agents, which pull request code comes from. It shares the code and the cache of the
extension, so that what one of them asked GitHub is known to the other, and works as well where no extension is.

## Conventions

- Each command reads in a unit of its own (`lib/trace`, `lib/pulls`, `lib/landed`) and gives a value. `lib/texts` makes the text of it, and
  `--json` prints the value itself.

## Always do

- Offer only what `git` and `gh` do not do in one call: an answer that is kept, a computation that somebody would else repeat for every
  commit, a walk through the graph.
- Keep the fields of the types in `types/answers.ts` as they are. They are the form of `--json`, which programs read.
- Put the answer on standard output and all else on standard error.
- Take the process from `Surroundings`, so that a test reaches neither the user's `gh` nor GitHub.

## Ask first

- A command that writes, to a repository or to GitHub.
- A package of somebody else: everybody who starts the program by `npx` waits for it. It goes into `dependencies` and never into the bundle.
- Another default for blame than that of the extension: the two would share no entry of the cache any more.

## Never do

- Import `vscode` or the extension, or read its settings.
- Delete anything from the cache because of a limit of its own; the limits are the user's, in the settings of the extension.
- End by `process.exit`, which cuts an answer that still goes through a pipe.
- Fetch, or repeat what git wrote to standard error, which can hold an address with a password.
