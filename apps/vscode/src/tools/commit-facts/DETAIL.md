# commit-facts — Contract

## Requirements

Whoever shows a commit reads the same of it once and says the same of it. A name such as `len-9` marks one decision wherever it
is used.

## API Contracts

- A commit is read once for all who show it, by `createCommitReads`: its names, its message and the commits that the message
  names. The last `COMMIT_READS.kept` commits keep theirs, so that the next place has them at once. Whoever forgets the reads by
  itself needs its own, for that ends those of the others too.
- A title and a message are read up to `COMMIT_TEXT.titleLimit` and `COMMIT_TEXT.bodyLimit`: everything that reads such a text
  takes a time that grows only with its length, because no time limit can stop a computation.
- Of a message only addresses, numbers of pull requests and the ids of local commits become links. An address ends at a
  backslash, which a browser takes for a slash: what follows would be the real server.
- `shortId` writes the beginning of an id, as long everywhere. `tools/revisions`, on which this module builds, has one of its own.
- `FILE_KIND` gives git's letter of a kind of change and `FILE_KINDS` its word and color, the same in every list of files.
- `COMMIT_ACTS` names what can be done with a commit, with its icon and what is said then (card `len-20`). The names are here and
  not in `commit-acts`, because the card of the hover and the pages show them where `vscode` is not.
- The entry point uses no `vscode` and can be loaded in a browser. Nothing in it may call what only Node has while a file is
  loaded: a page loads every file of an entry point, whichever name it takes.
- An id in a message is a link when its commit is in this repository (card `len-9`), so a revert
  leads to its original from the sentence git writes. That takes a git call for each id, so only
  the first `COMMIT_READS.namedIdsMax` words that may be ids are looked up. A name that is both an id and a
  branch means the branch to git, which is accepted.
- `ownName` marks the user's own name, as in `Ann (You)`, and writes `You` for an empty one. That is for the
  places that have a line of their own: the cards, `Commit Details`, the lens above a function, the details of the graph, comments. A text
  that shares its line with something else takes the name by `nameInLine`, which is `You` alone: the end of a line and the status bar. Where even a card has no
  room, `cutName` cuts the name of another one and gives `You` for the user, never a piece of their name.
- Whether a commit is the user's own is told by the mail (card `len-22`): the author mail that `.mailmap` gives equals the worktree's
  `user.email`, compared in lowercase. Without `user.email` nothing is marked. `createYouReader` marks what passes through
  it, after the cache, so that the mark is never stored. It reads the user once per worktree for the session, so a changed
  `user.name` or `user.email` shows after a restart; a read that failed is not remembered. `userName` gives `user.name` with the
  mark for what is not committed yet, so that the user has one name everywhere. `.mailmap` is not asked for it. Authors are still counted by mail. A comment or a pull
  request is told by the account, which `features/pull-request` compares.
- `createYouReader` also remembers the last 16 commits of the user that it read of each worktree (`ownCommits`), by which the picture of the
  user is found for a line that no commit has.
- The lists with the name alone are the rows of the graph, the histories of the side bar, and the pull requests and commits of the
  reviewer. They read from what `createYouReader` wraps.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-commit-facts-you — the user's own commits

- A commit whose mapped mail equals `user.email` in any case has the mark, another or one
  without `user.email` keeps its name; an empty name has a word; a text that shares its line has the word, as does a card without room for the name; the reader reads the user once per
  worktree, gives their name with the mark, or a word without one, and remembers their last commits.

## Last Updated

With every change to a text, a rule or a trigger above.
