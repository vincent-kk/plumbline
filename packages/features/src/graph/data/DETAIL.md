# graph/data — Contract

## Requirements

The cards `gd-1` and `gd-2`, and `gv-5` and `gv-10` for the order and the references. The view is
`graph/view`, the filters a user saves are kept by `graph/host`, and the operations that change a
repository are those of `graph/actions`.

## API Contracts

- A commit is named by a number, given in the order in which commits are first named, by a row or
  as a parent. Rows arrive in pieces and a parent comes after its children, so a place in the
  list of rows could not be told yet, and a piece that was sent would have to change.
- A piece sends the ids of the commits it names first, as bytes. The receiver keeps them in the
  order of the numbers.
- The arrays of a piece own their memory, so that they can be handed over without a copy.
- A stash is one row with one parent, the commit it was made on. The commits git keeps inside it
  for the index and the untracked files are no rows.
- Rows hold only what a commit-graph can tell: ids and parents. In a repository of 94,000
  commits with one, git gave these and the commit times in 110 ms, and in 880 ms with the author, the author's time
  and the subject, for which it has to read every commit. The texts of many commits are read by a call of
  their own and handed on as they come. On a busy machine git took 143 ms for 5,000 of them, 264 ms for 10,000, 463 ms for
  20,000 and 2.4 s for all 94,000, and gave 0.6, 1.3, 2.5 and 11.2 megabytes.
- Pieces go out after 300 rows and then after every 10,000. One comes also for an empty graph.
- The first piece that a reader tells at all is what a page without a graph is opened with. So it goes on to the commit
  of `HEAD` and 100 rows below it, wherever that is: opened at the top, the page would jump once `HEAD` comes. It also
  brings the texts of the first 300 rows, or of the 200 around `HEAD` when it lies below them, since rows that are drawn
  without a title look like a list that fills slowly. Those at the top come from a walk that begins with that of the rows.
  In the second case the texts at the top come with the next piece, for a user who goes there at once. Those of later graphs
  come without any, because the page has a graph with its titles then.
- After that piece the reader rests for 40 ms when others follow. They have come while it waited for its texts, and a page
  that gets them at once draws its first screen only after all of them.
- git is asked for the rows before the references are told, and no row is told before them. With thousands of references
  it takes a tenth of a second to hand them on, in which git can work.
- Rows are read on while the first piece waits for its texts. The call of the rows holds one of the few places for calls in
  the background, on a machine with two processors the only one, and the call for the texts would wait for it for ever.
- git gets the starts sorted: their order decides between commits of one time, and it must not
  change when a branch gets another name.
- Rows are read again only when the starts, the order or the cut of a shallow clone differ. What a
  change made uncertain is forgotten before the read begins, because a later read may end it.
  Rows that are being read from the same starts go on, and references that are being read are told
  before a change reads them again: a fetch or a tool may change references faster than all of them
  can be read. Rows do begin again when a start moves, as after each commit of a rebase, and are
  whole only once that ends.
- With the first parents only, a row has at most one parent and still says that it is a merge.
- One call reads all references, and another only for what it shows to be there: the stash, a `HEAD` that is on no
  branch. The remotes are read beside it, since most repositories have some and the first rows wait for both. A remote's name may hold a slash, so it is taken from
  the configuration; a branch of a remote that was removed gets the first part of its name, and one that is in no
  folder has no remote.
- With what a branch follows comes whether a push of git by itself goes there too (`upstream.isPushPlace`), in the same call. A setting
  that is wrong leaves it out and fails no call that worked without it.
- What a branch follows comes with what the remote has under that name (`upstream.there`), as git finds it by the settings:
  the two names can have nothing in common. The remote and the short name of a remote-tracking branch are cut out of its name,
  and are for the eye alone.
- A reference whose commit is missing, or whose file holds none, is left out and named in
  `unreadable`. git lists nothing at all for the first kind, so one stale remote branch would hide
  the whole graph; it leaves out the second kind with a warning that nobody sees. Which commits
  are missing is not taken from git's message: git 2.56.1 crashes when that of `refs/stash`
  is, which ends it by a signal, and on Windows with a code of its own. Two calls that ask only for ids and for their presence find all of them.
- git passes over an entry of the stash whose commit is missing, and the others keep their places.
  Their names are therefore git's own: counted here, one would name another entry, and an operation
  would drop it. Missing entries at the very end are not told.
- The commit of a `HEAD` on no branch can be missing too. The graph is drawn without it.
- In a partial clone a tag whose object is missing is one of a file, and is not told: every commit is
  there, and the graph draws no such tag.
- Rows of another order or form end as soon as they are asked for. A piece that comes afterwards is
  one of the new graph.
- A branch that follows a reference that was not read has lost it: git would count the commits
  between the two to tell the same.
- The name of a branch without a commit comes from `status`; the commands made for it can write.
- Hiding by kind, remote or age never hides the present branch or the commit of `HEAD`. Branches
  the user picked are shown alone, without `HEAD`. A picked one that is gone is told and left
  out, and with none left the graph is as without a pick. Hidden branches do not hide commits a
  tag leads to; tags are hidden by themselves.
- The files git does not track are counted one by one, also inside a new folder.
- What git is in the middle of is told by the files it keeps for it. A rebase is looked for
  first, because it picks and merges too. After the commit of a solved conflict only the list of
  the commits still to pick or to revert is left. A reftable repository keeps the picked commit in
  its tables, so git is asked there.
- git keeps a list only for several picked or reverted commits, which a terminal alone begins. That there is one is told
  (`isSeveral`), and nothing of what stands in it: how far such an operation went is left to git.
- Changes that a merge had put away and that nothing brings back any more count as no operation, as for git itself.

## Boundary Exemptions

### `packages/features/src/graph/data/constants/rowFlag.ts` — the flags of a row

- **Consumers**: `apps/vscode/src/features/graph/view/lib/**`
- **Direct import**: `allowed`
- **Reason**: The page and what it is built on run in a browser, and the entry point leads to code that starts git, which a
  bundle for a browser cannot hold.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-graph-data-refs — the references

- Branches with their time, what they follow here and on the remote, and the other worktree that has them; remotes with a
  slash; tags to commits, with a message or not; stashes; every state of `HEAD`; none of a tool;
  no call for a stash or a `HEAD` that needs none.

### AC-graph-data-where — why a graph may lack a commit

- It is on a branch when a branch here or of a remote, a tag or `HEAD` leads to it, and not when only a stash or a tool's
  reference does; it is missing beyond the cut of a shallow clone, and cut off when a
  branch can have it behind that; and nothing is said when git fails. Dates that are wrong
  change nothing, and only a commit that seems to be on no branch costs another walk.

### AC-graph-data-distance — how far a branch is from the one it follows

- Counted also in a shallow clone, and not told while the end of the clone can make a count wrong, nor without something to count to.

### AC-graph-data-unreadable — references that cannot be read

- A missing commit with either form of references, a file without one, the present branch, a `HEAD` on
  no branch, entries of the stash, very many; no tag of a file in a partial clone;
  no lock, no other name of a reference and none of a tool.

### AC-graph-data-choice — which references are seen

- Each way to hide, the present branch and `HEAD` that stay, the age at its limit, picked
  branches, and picked ones that are gone.

### AC-graph-data-rows — the commits

- Parents and flags in each order; first parents only; a stash as one row; the end of a
  shallow clone; pieces that follow each other and own their memory; both lengths of an id; no
  start that is not an id; an end after a failure or a cancel; a first piece that goes on to a commit.

### AC-graph-data-reader — what is read again

- Nothing, the references, or the rows too, by what changed or was asked for; everything for
  another worktree, after a failure and after a read that was ended; nothing told by that one;
  rows again after the listener failed; stashes among the rows; all references once for each time they were read.

### AC-graph-data-first — the first rows that are told at all

- `HEAD` among them however far below, with the texts of what is seen first, also with one place for calls; those at the
  top with the next one, and none later; one call for them where `HEAD` is at the top; no wait for a `HEAD` that is not shown; rows without texts when
  git cannot give them.

### AC-graph-data-meanwhile — changes while it is read

- References told before they are read again, and read again once for several changes and never for a
  filter; rows that go on when the starts stay, and begin again when they do not.

### AC-graph-data-changes — what is not committed

- Each file once, whatever the user set for `status`; submodules; the worktree that was asked.

### AC-graph-data-watched-reads — reads in a watched repository

- Reading what is not committed writes nothing that the watch of the repository would hear, or the graph would read again without end.

### AC-graph-data-operation — what git is in the middle of

- Every operation, also between two commits of a sequence, with either form of references, and the
  one that holds the others; whether git has a list of several commits.

### AC-graph-data-texts — the texts of many commits

- Title, author and time of each commit in the order of the question, by the mailmap, also without a title; one call;
  none after an end.

## Last Updated

With every change to what is read, how a commit is numbered, or what a row says.
