# repo — Contract

## Requirements

The requirements are the cards `repo-1` and `repo-2`.
This document records the decisions of this module and the acceptance
groups the tests bind.

## API Contracts

- `RepoWorktree` widens the `git` module's `Worktree` with `gitDir`, `commonDir` and
  `partialClone`, so it passes straight to the runner. `gitDir` is the worktree's own
  git folder (`.git/worktrees/<name>` for a linked worktree), `commonDir` the folder
  its references and objects live in.
- `locate` answers with the worktree and the file's path relative to its top level,
  built from git's `--show-prefix` bytes and the file name: a symbolic link in the
  path the editor gives cannot make the relative path wrong.
- `locate` resolves to a `GitError` for a failure other than "not a repository",
  such as `dubious-ownership` or settings that git cannot read, so the caller can show it; it is not
  remembered. git ends with the same code for all of these, so its words tell them apart; the runner keeps them
  English.
- Whoever asks can give up by a signal, and git ends with the last who waits for a folder. A folder in a known worktree
  counts for its part of the pool; all others have one part together, since nobody knows yet whose they are. So git has ten seconds for each question
  about a folder, which takes milliseconds: one that hangs there would else keep every other repository from being found.
  A drive can always need more, as one of a network that has to wake up, and git would be stopped each time. So a folder
  where it was stopped has twice as long the next time, two minutes at most, and once it is found its whole worktree has.
- `known` gives a worktree by its git folder for as long as that folder exists, whatever else was
  forgotten: a read-only document names its worktree so and may outlive every open file.
  `onKnown` tells of each one found, for documents that were restored before it.
- Where `.git`, its `HEAD` or its folder of objects cannot be read, git itself says that there is no repository, and so
  does `locate`. It cannot be told from a folder without one.
- A worktree is a partial clone when `config --get-regexp` finds a `promisor` or
  `partialclonefilter` remote setting (exit 0); exit 1 means it is not.
- `resolveCommit` reads the commit a name stands for with `rev-parse --verify -q`: exit 1
  means that git names no one commit for it. `readFirstParentChain` lists the first-parent
  chain of a commit, the commit included.
- `listCommits` gives the commits between two, with the names that `.mailmap` gives, the oldest first and none before one that it is
  built on. Those of a pull request are the same that GitHub has, so that no request is needed for them.
- In a shallow clone git finds a commit in no history that is cut off before it, and says so without a doubt. `listBehindEnd` tells of
  which commits that can be wrong, and `isRangeInDoubt` for a list as `listCommits` gives it, which also lacks commits where it meets an
  end itself. A commit can only be behind an end that is no older and that it is not built on. The time of the commit decides that, as it
  does in the walks of git: without it every branch that was merged into a range would be in doubt. So a commit that a wrong clock made
  newer than the end it lies behind is not found.
  - Whoever tells that a commit is not somewhere, counts commits or makes them again asks one of the two. The rule stays here, so that no
    view doubts what another one tells as sure.
- `readHead` resolves `HEAD`: no commit means an unborn
  branch, which has nothing to blame.
- `readCheckedOut` gives the branch of a worktree with the one that it follows, or the commit when it is on none. Each
  worktree has its own answer.
- `followsOtherRemote` and `remoteBranch` say what the whole name of a remote-tracking branch means, so that nobody else puts one
  together or takes one apart.
- `readFileMark` tells by its times, size and number on the disk whether a file was written since, for whoever keeps an answer about a file that no
  event tells of. A program can write a file and set the time back, but not that of the last change of the entry.
- `readUser` reads `user.name` and `user.email` with one `config --get-regexp` in the worktree, so git resolves them
  from the worktree, repository, global and system files in its own order, and the last one of a key counts. Exit 1
  means that none is set; both are trimmed, and an empty one is none (card `len-22`).
- `createChangeGate` watches the common folder of each repository recursively, once for all who listen, and the git folder of a
  worktree too when it lies outside of it. An opening or a closing has all watches of the process lose events (see below), so a
  second listener opens nothing, and the watch stays open for half a minute after the last one left. `dispose` closes all at once.
- The files decide what is told, and an event only has them looked at: a system tells of a write late, twice or not at all. A
  look compares the number, the size and both times of each file that `classifyChange` knows (`readWatchedStates`) with those of when
  the listener was told last, and tells the kinds that differ, as one `RepoChange`. So nothing is told for an event that comes
  seconds after an operation was, and what one event does not tell of is found by the next one.
  - No write leaves all of these the same. What cannot be read is told by its events, and once when it can be read again; a failed
    look tells what was heard, and the next event has all files looked at again. A kind that a look does not cover would be swallowed: `AC-repo-watched-files` goes through all.
  - The first look has nothing to compare with. It tells what was heard, and everything when a file is newer than the listening: the
    listener may have read the repository before that. An index that was written before it, and a `shallow`, `info/grafts` or `packed-refs`
    that was deleted, are not noticed when their event is lost too.
  - There is one look at a time and a rest after it, five times as long as it took and a second at most: a fetch of thousands of references in a terminal is
    not followed file by file. What is told waits for the look, which took 70 to 330 ms with 5,000 loose references on a busy machine.
  - An event of the index alone has only the index looked at. git writes it often, also when an editor asks for the state of the files.
- A `reftable/` change sets both `head` and `refs`, because a reftable repository keeps `HEAD` in its tables. The settings and the `HEAD`
  of another worktree set `refs`: what a branch follows and where it is checked out change there without a change of any
  reference. Whoever needs only names and commits has to compare them. That git wrote the index, as after `git add`, is told
  apart by `onIndex` and is no flag: a flag has blame and the histories read again, whose answers do not depend on it.
  No flag tells that a merge or a cherry-pick stopped or was aborted, that `git worktree move` gave a worktree another place, or that a branch
  follows another one by `config.worktree`; a view reads these again when it is shown. `gone` is set when the git folder no longer
  exists, and nothing is told after it.
- Of a watched folder that was deleted macOS tells by the name of the folder. Windows tells by its whole path, over 20,000 times a
  second for as long as the watch is open, so only one of them in a tenth of a second has the files looked at.
- A folder that was deleted and made anew at once, as by a script that clones again, is another one, of which an open watch hears nothing on Windows and
  Linux. So shortly after an event it is seen by its number and the time at which it was made whether it is still the same, and else the watch is opened anew.
- A system can refuse a watch, as `EMFILE` says where FSEvents is denied, or end it later. It is opened
  again after 2 s, 10 s and then every minute, and each time the files are looked at. So a change is found also where no watch can
  ever be opened, a minute late. `stopped` tells that this is so at the moment.
- A watch can also be open and not tell of a write, without an error.
  - On macOS all watches of a process have one stream (`deps/uv/src/unix/fsevents.c` of Node). It is made anew whenever one is opened or closed, and
    what the old one had not told yet is lost. So the files of every repository are looked at once, three seconds after the last of
    these. A file of our own would tell when the new stream hears, but that rests on how libuv is made inside.
  - When much is written on the machine the system drops events, and libuv passes over its word that it did. Beside two processes that
    wrote about 2,000 small files a second each, 6 of 6 windows missed changes, and some heard of nothing at all for 20 seconds. The same
    happens when another extension opens a watch, since all share one process.
  - So the files are looked at every three seconds while the window is in front (`setInFront`), and once when it comes to the front, for
    all who listen. With that 3 of 3 such windows were told of every change after about three seconds at most. It is `stat` alone, without
    git, and tells nothing when no file is another one. These looks take a fiftieth of the time at most: the next one comes 50
    times as long after the last one as that took, but after a minute at the latest, for a look can hang while the machine sleeps. There is none while the window is behind or nobody listens.
  - `check` is for a listener that wants to be sure at a moment of its own, such as a view that is shown.

- An operation of the user holds the repository (`hold`): nothing is told meanwhile, and as soon as it ends the files are looked at and each
  listener hears of all of it at once, and of `head` and
  `refs` in any case: a reset of the index or a stash changes neither, and the views show both. So
  every view reads the repository once for one operation, by the way it has already. Holds are counted: an operation that is
  made of several, each of which holds the repository itself, holds it around them and is told as one. A look that began before a
  hold began or ended counts for nothing, since it saw the middle of it. A hold does not wait for one that begins while it ends:
  whoever ended it may hold the writer that the other needs, and a fetch can last for as long as a server is silent. What one listener
  throws goes to `onFailure`, and the others hear of the change all the same.

- `optimizeRepository` runs `commit-graph write --reachable --changed-paths` once, as
  a user action (card `git-8`); nothing else in the extension writes Bloom filters.

- `createCommitMemory` holds what is remembered of commits, for whoever remembers something of each one that it met. A window
  can be open for days and meets new commits all the time, so each such memory keeps the `COMMITS_KEPT` used last, for all
  worktrees together: with a limit for each worktree the whole would have none. What was lost is read again when it is asked for.
  - Some go at a time, once there is a tenth more than the limit, because all have to be looked through to find the oldest.
  - What is in use stays, however much it is, or a view would lose what it shows. Who waits for git or for GitHub between
    two uses names its commits as in use, or keeps what it has got: others can push them out meanwhile.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-repo-locate — discovery and folder memory

- Files resolve to their own worktree in nested repositories, submodules, linked
  worktrees and a folder that holds a repository; each folder is asked
  once; negative answers and failures are asked again; one
  that hangs leaves the others alone and ends when nobody waits for it, or after its limit; a
  repository that git cannot read is a failure and not none; a found worktree stays
  known by its git folder until that folder is gone; git runs in the file's
  folder even when the process working folder is `/`; partial clones are
  detected.

### AC-repo-locate-limit — how long git may take for that

- It grows with each time that was too short, once for all who wait, up to its end; the worktree that was found has it
  for all its folders, and no other folder does. On Windows this holds although git writes the worktree as `C:/x` and the editor
  its files as `c:\x\y`.

### AC-repo-watch-failure — a failing watch

- It is opened again after growing waits, tells what changed meanwhile and nothing else, also where it is
  always refused, and to who listens later that it is; it ends with its folder and with the gate. That the folder is gone is heard once, in the
  words of each system. A look finds what an open one did not
  hear, in linked worktrees and with either form of references, and nothing otherwise.

### AC-repo-watched-files — the files that decide

- Each file by which an event tells of a change shows the same kinds when it is made, written and deleted, in the main and in a linked
  worktree, also for a write that keeps the length and the time; locks and objects show nothing. What cannot be read is not known.

### AC-repo-look-by-time — looks without an event

- A change that no event tells of is told within three seconds and a bit while the window is in front, and at once when it comes to the
  front; nothing is told when nothing is another one; a fiftieth of the time at most, also when the window comes and goes, but one each minute after one that hung; none behind the
  front, during an operation, without a listener and after the end.

### AC-repo-look — how often the files are looked at

- Once for events that come together, one at a time, with a rest after it that has an end, and once more for what was heard meanwhile; at once at the end of an
  operation; never after the gate was closed.

### AC-repo-list-commits — the commits between two

- Those of a branch with a merge, and none of its base; the author by the name that the repository maps it to.

### AC-repo-head — reading HEAD

- `readHead` gives the commit of `HEAD`, detached or not, and no commit on an unborn
  branch.

### AC-repo-checked-out — what is checked out

- A branch, with and without one that it follows; a commit; nothing on an unborn branch; each worktree apart; with either
  form of references; a failure.

### AC-repo-cut-commits — where a shallow clone ends

- `readCutCommits` gives the commits whose parents were left out, and none for a whole one.

### AC-repo-range-in-doubt — what the end of a shallow clone hides

- With real git: a range that meets the end on either side, and one with a commit that its beginning has behind the end of both, also in
  the same second and when that commit is built on another end, are in doubt; what is built on the end is not, also in the same second and
  by a wrong clock, nor a newer branch beside it, nor a whole repository.
- Of several commits those that can be behind the end are told, for one history, for several and for the remote-tracking branches.

### AC-repo-file-mark — whether a file was written since

- `readFileMark` gives another text after a write that keeps the length, sets the time back or puts another file in its place, and none without a file.

### AC-repo-user — who the user is

- `readUser` gives the worktree's `user.name` and `user.email`, the last of each, without one that is unset or empty.

### AC-repo-change-kinds — event classification

- Each path in the git folders maps to the flags it can change, and other paths map
  to none.

### AC-repo-change-gate — what listeners are told, and when

- The files decide, whatever was heard, late, twice or never; what cannot be read is told by its events; nothing is hidden at the
  first look or while one runs; the index alone has only itself looked at.
- One watch for each repository, open for as long as somebody listens and half a minute more; all are looked at once after one was
  opened or closed; nothing is left when the gate is closed.
- One change for each listener as soon as an operation ends, also from another worktree, and none again for what the system tells late of
  it; one more for what changed after the end; nothing when nothing was done; another repository goes on; one for several operations
  within another.

### AC-repo-change-gate-disk — the gate in front of a real watch

- One change for each of several operations of git, at their end; a commit right after one is told of.
- git and the events are real, and the test decides when the watch hears them: how late that is differs by seconds.

### AC-repo-optimize — writing Bloom filters

- The command leaves a commit graph with Bloom filter chunks, runs as a user action,
  and fails outside a repository. A graph is found in one file and in a list of several.

### AC-repo-watch — watching real repositories

- A commit, `checkout -b` and a remote reference `update-ref` each produce a change,
  in a linked worktree and in a reftable repository too. A file that is staged is told apart, in its own
  worktree. That a read wakes no watch is shown where the read is, by the same watch (`__tests__/helpers/observe.ts`).
- A system tells of writes late and out of their order: 17 s were seen on a busy Mac, and what was written before the watch was opened
  comes as well. So the repository is moved to another path before it is watched, and a test waits until the watch has heard of the
  file that it means. Neither a pause nor a write that is seen in between would tell that the older ones are over.
- Windows tells of many writes at once by one event without a name. All files are looked at then, so a test takes it for the write that
  it waits for, and sees by what was told whether the look found it.
- macOS leaves some writes out altogether, when much is written and when the process opens or closes another watch just then. A test
  begins anew when the watch was told nothing of its write, and only then.

### AC-repo-commit-memory — what is remembered of commits

- The ones used last, for all places together; those in use in any case, and fewer again once they are not; rarely looked
  through, also when nothing can go; places forgotten by the beginning of their names.

## Last Updated

With every change to the boundary types, the folder memory or the watched paths.
