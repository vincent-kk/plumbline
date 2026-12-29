# blame-engine — Contract

## Requirements

The requirements are the cards `bl-1` to `bl-12`.
This document records the decisions of this module, the entry byte
layout, and the acceptance groups the tests bind.

## API Contracts

- `lineGroup` finds the group of a line, and `groupsWithin` those of a range, also in a table that is still streaming and has gaps. `contentBytes` gives the bytes
  that a text is saved as, for blaming what is not saved, and nothing for an encoding other than UTF-8.
- Whether the file is saved as at `HEAD` and which commit changed it last are asked at the same time, since a file that opens usually needs both
  and waits for the slower one alone. The key of a file that differs is not looked for any
  further: git would walk the whole history for a file that was never committed.
- The engine reads `BlameSettings` at every request (cards `bl-8`, `bl-9`):
  `detectMovedLines` chooses `-w -M` or `-w`, and `useIgnoreRevsFile` passes the
  worktree's `.git-blame-ignore-revs` when the file can be read. The key text is the
  options, plus ` --ignore-revs-file=sha256:<hash>` with the lowercase hexadecimal
  SHA-256 of the file's bytes when it is passed.
- An ignore file git refuses (exit 128 with `invalid object name:` or
  `could not open object name list:` under `LC_ALL=C`) is dropped: the blame runs
  again without it, the answer says `invalid`, and its key carries no hash. The engine
  remembers the refused hash, so later requests skip the failing run until the file
  changes. git accepts a well-formed id of no commit without a word.
- The file is hashed before and after a blame; a blame during which the hash changed
  is answered but not stored, so no clone reads a table under a key it does not match.
- Just before storing, the engine asks the key memory for the key again, which reads
  the `shallow` and grafts hashes and the git version anew; a key whose bytes changed
  during the blame stores nothing (card `km-1`).
- A mask remembers the key text it was made under and answers only under the same. A
  recheck passes the mask era it started in, so one that a boundary change overtook
  masks nothing and answers `false`.
- The tables of the masks used last are kept, since each is that of a whole file, and a table goes with its mask. A path that
  is masked and has no table is blamed again: the shared entry is known to be wrong for this worktree, and is right for others, so it is
  neither read nor written.
- The strict check needs the file's line count, which an output cut at a group
  boundary cannot show; the engine reads it from `cat-file blob <head>:<path>`
  (a last line without LF counts).
- A group carries `origPath` only when git attributes it to a path other than the
  requested one.
- `blameFile` answers with the source of its table: `git`, `cache`, `mask` or
  `working-tree`; `blameContents` answers `unsaved`. Only a `cache` answer needs a
  background recheck; `recheck` compares the line-to-commit table and the paths, never
  names or times.
- A cache miss at `HEAD` streams `blame --incremental` (cards `bl-1`, `bl-2`); its
  groups reach `onProgress` as they arrive, and the finished table is coalesced and
  stored. The real-git sample (`verify:samples`, cli/cli, 150 files) found the
  coalesced table's entry bytes equal to the porcelain table's in all 150, and 21 of
  them needed coalescing. A miss made under an applied ignore file is answered as
  `pendingStore` and not stored, because incremental output has no `ignored` or
  `unblamable` marks; `blameWithMarks` then runs the porcelain blame, stores it and
  answers it with the marks (card `bl-7`). `storesPorcelain` is the one place that
  decides this. Rechecks and the user's partial-clone fetch use porcelain.
- Without a revision, a blame always reads `--contents -` on standard input (card
  `bl-11`): `blameFile` passes the saved file's bytes when they differ from `HEAD`, and
  `blameContents` passes an edited document's unsaved text, also when the file is gone
  from disk. The strict check counts the lines of the same bytes. Neither answer has a
  key or is stored; a locked partial clone defers both, and a refused ignore file is
  remembered as for `blameFile`, so the next pause in typing does not run the failing
  blame again.
- `ofCommit` answers the same requests for a file as a commit has it. It asks `keyAt` for the key and never compares with the disk,
  where the file can be another one or none; cache, stream, ignore file and partial clone are those of `HEAD`. Its `cache`
  answers get no recheck, since nobody works on that commit and a mask lasts only as long as a `HEAD`.
- A failed decode of a stored entry is a miss, never an error.
- `createCommitInfoReader` keeps the commits read last (`createCommitMemory` of the `repo` module), apart for each worktree git folder, because
  `--use-mailmap` reads the worktree's own `.mailmap`; nothing is shared between
  worktrees or clones.
- It reads what is asked for in one turn with one call, and what comes while git runs with the next one, for VS Code asks for
  the text above each function by itself. One commit that git cannot read fails the whole call, so each who waited for
  it asks again for its own alone.
- The saved file counts as different from `HEAD` when a partial clone lacks `HEAD`'s
  version, as after `reset --soft` to a fetched commit. The blame of its bytes then finds
  the data missing and defers, or fetches for the user's request; the comparison itself
  must not end the request, or neither the blame nor its deferral would show.
- Every failure that leaves the engine goes through `asBlameError`, and `BlameError` leaves
  `data-not-fetched` out, so returning a git or key failure as it is does not compile. In a
  partial clone missing data is `deferred-partial-clone`; in any other repository it is
  `fatal`, since no fetch can bring a lost object back and the file still has a history. A raw one had no text and
  hid the fetch command, so the blame disappeared without a word.
- A path that a fetch-disabled `blame` or `cat-file` cannot find in a partial clone means
  data not fetched yet, because a missing tree gives the same message (card `bl-10`);
  elsewhere such a path is `not-blameable`. Any other exit 128 stays a failure, or a file that git
  could not read for a moment would count as one without a history. On an unlocked path `ls-tree` then tells the two
  apart: a file `HEAD` does not have, such as an untracked one, is `not-blameable`, or the
  user would be offered a fetch that can bring nothing, again and again. A missing object
  that git names comes back as `missing` on `deferred-partial-clone`.
- With `defersPartialClones` off, a file of a partial clone is blamed as on an unlocked path: it answers where nothing is missing, and is
  `deferred-partial-clone` else, without a fetch. An editor asks for every file that is shown and needs the lock, since each of them
  would fail in a slow way; who asks once, about one file, has no use for it.
- `fetchAndBlame` is the user's request of card `bl-10`. It reads the promisor remote
  and its filter from `config --get-regexp`; a remote name that starts with `-` or
  holds other than letters, digits, `.`, `_`, `/` and `-` is refused. For a `blob:none`
  clone it lists the objects the path is missing with
  `rev-list --objects --missing=print <head> -- <path>` and fetches them in one `fetch` from
  that remote, which leaves no trace but the objects: no tag, no `FETCH_HEAD`, no submodule, no
  other blob, no commit-graph and no packing anew; then it computes the key and answers from the cache when
  it can; otherwise it blames without lazy fetching until nothing is missing.
- A missing object that git names in that blame belongs to an older name of the file.
  The engine then goes one rename back: `log --diff-filter=A` finds the commits that gave
  the file its name and `log --follow -1` the name before; when git needs the content of
  the files those commits delete to tell, they are fetched in one call; then every object
  the older names lack is fetched in one call. So a rename costs at most two fetches,
  however often the file changed under the old name. The older names are listed with
  `--full-history`, because `HEAD` no longer has them and git would drop the side of a
  merge that changed them. A merge is compared with each parent, because it can rename
  too, as when one side moved a folder the other side added a file to. A named object
  this does not bring is fetched alone. An object named
  again after it was fetched ends the request with `fetch-failed` (`data-not-fetched`).
- A `tree:0` clone cannot list its missing objects, nor can another clone that lacks a tree,
  so its blame runs as a user action and fetches what it needs; its key is computed
  after the blame, when the trees are there. A success unlocks the worktree and path
  for this engine's life, whatever `HEAD` does; a failed fetch is `fetch-failed` and
  leaves it locked, also when git made it by itself. A file that `HEAD` does not have is
  unlocked too, since nothing is left to fetch.
- `isToBeCommitted` tells a new file from an ignored one, for which the blame has the same answer (`no-key` or `not-blameable`):
  `ls-files --cached --others --exclude-standard` prints the path when it is staged, or neither tracked nor ignored. It prints
  every tracked file too, so it answers nothing about a file that `HEAD` has. The path is no pattern. A failure is a no.
- `readWriteTime` gives the time at which a file was written, and nothing for one that is not there.
- `createIncrementalReader` reads `blame --incremental` output as it streams: a group
  is complete when its `filename` header line has arrived, and `push` returns the
  groups the pushed bytes completed. It keeps only the bytes after the last LF, the
  per-commit details and the open group, never the whole output. Once a check fails,
  `push` answers `undefined` for every later chunk and `end` answers `truncated`; `end`
  also answers `truncated` when bytes after the last LF remain, a group is open, or the
  groups do not cover lines 1 to the line count once. The strict check of card `bl-3`
  covers both output forms.
- `coalesceGroups` merges a group into the one before it when commit, original path,
  `boundary`, previous commit, previous path, `ignored` and `unblamable` are equal and
  both the final lines and the original lines continue without a gap; git's porcelain output comes
  joined in this way and its incremental output does not, so without it the same key would store other bytes than the
  porcelain table and a recheck would mask a correct entry.
- `shiftBlame` moves a table along line edits without running git. Edits apply in
  array order, each in the coordinates the previous ones left. Inserted lines are
  uncommitted (all-zero id of the table's id width, original line equal to final
  line). A kept line keeps the commit it had, and the shift may mark more lines
  uncommitted than a real blame would. Where the edited text repeats a line, git's
  diff may pair it with another copy, so a real blame can give that line another
  commit; for distinct lines, which differ even with whitespace ignored as `-w` compares
  them, the two agree. The shifted table is never stored: it
  answers the screen only until a real blame arrives. Negative edit values count as 0.
  Edits that run up the text are done in one pass over the table. A change event brings up to a thousand, and
  one pass for each kept the editor waiting for seconds in a long file.

## Entry byte layout

The layout is card `bl-7`, version 1; this module
decides what the card leaves open:

- The commit table holds ids in order of first use, walking the groups in final line
  order and taking each group's commit before its previous commit.
- A group's previous commit and path come from its `previous` header. A later group of
  the same commit without headers inherits them; a group whose `filename` comes
  without `previous`, as for a commit with two paths, has none.
- The `ignored` and `unblamable` flags are set on a group when any of its lines
  carries that header; they are not inherited by the commit's later groups.
- Decoding refuses flags above 7, a previous commit index outside the table other
  than `0xFFFFFFFF`, and a previous path without a previous commit.
- The id width in the header is the repository's, taken from the key's commit, so an
  empty file's entry has it too. The key's shallow and grafts hashes are lowercase
  hexadecimal SHA-256 of the files' bytes, or empty when the file does not exist.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-blame-parse — strict parsing

- Both parsers carry a commit's headers to its later groups, unquote paths, accept
  40- and 64-digit ids, and reject structural damage.

### AC-blame-parse-marks — previous commits and line marks

- `previous` headers give a group its previous commit and path, later groups of the
  commit inherit them, a `filename` without `previous` clears them, line marks set
  their group's flags only, and a damaged `previous` rejects the output.

### AC-blame-options — blame options and the ignore file

- The option settings choose the arguments and the key text, the ignore file is
  passed only when the setting is on and the file exists, its hash is in the key, a
  refused file falls back to a blame without it, a file changed during a blame stores
  nothing, and cache hits, working tree blames and rechecks use the same options.

### AC-blame-commit — a file at a commit

- It is blamed whatever the disk has, from the cache the second time, and leaves the mask era of `HEAD`; a partial clone
  fetches it also when the file is gone from the disk; a file that the commit does not have has no key.

### AC-blame-fetch — fetching for a partial clone

- A `blob:none` clone fetches a file's objects in one fetch and the older name of a file
  renamed with an edit in two more at most, whether it was edited 1, 2, 4 or 6 times
  before; it follows two renames in one request, and blames all of them as a full clone
  does; a fetch that brings nothing new ends the request; the cache is read only after the
  prefetch; an unlocked path stays unlocked after `HEAD` moves; a failed fetch keeps
  it locked; a `tree:0` clone blames with its own fetches.

### AC-blame-fetch-absent — a request that has nothing to bring

- For an untracked file and one `HEAD` no longer has, the user's request ends as
  `not-blameable` and is not offered again, until `HEAD` has the file; a remote that cannot
  be reached is a failed fetch also when git fetches by itself.

### AC-blame-fetch-moved — a HEAD whose version is missing

- After `HEAD` moved to a version of the file the clone lacks, an automatic blame is
  deferred and the user's fetch answers as a full clone does, for `blob:none` and `tree:0`;
  so it is after a pull of several commits, and later requests answer without another fetch.

### AC-blame-missing-data — an object the repository lacks

- Whichever of the trees and blobs of a file is missing, in a full, a `blob:none` or a
  `tree:0` clone, every automatic request is `deferred-partial-clone` in a partial clone and
  `fatal` in a full one, but for a missing tree of which git says that the path is not there; the user's fetch gives the table of a full clone, and the
  next automatic request answers.

### AC-blame-fetch-merge — fetching what a merge renamed

- A file that a merge moved with its folder, or renamed and edited by hand, takes the
  same few fetches whether it was edited 1, 3 or 6 times before, and so does one whose
  old name the other side of the merge changed.

### AC-blame-stream-parse — streamed parsing

- Pushing the output whole or byte by byte gives the same groups, a group comes out
  with its `filename` line, a broken line or a cut output is `truncated`, and the
  coalesced incremental table of real renamed and moved-line files encodes to the same
  entry bytes as the porcelain table.

### AC-blame-stream — streamed blame

- A miss is one `--incremental` call and no porcelain; every line arrives through
  `onProgress` before the answer, which equals the porcelain table; a history whose
  incremental output splits a run stores the porcelain table's bytes; a cancel after
  the first groups stores nothing; an applied ignore file answers `pendingStore` and
  `blameWithMarks` stores the marked porcelain table; a refused ignore file streams
  again and stores under the plain key; a cancelled porcelain run stores nothing.

### AC-blame-contents — contents blame

- Unsaved text's inserted lines are uncommitted and the rest keep their `HEAD`
  commits; the text goes on standard input with the chosen options; nothing is stored
  and the answer is `unsaved` without a key; a saved file that differs from `HEAD`
  uses the same call; a last line without LF counts; a locked partial clone defers and
  a cancel answers; a refused ignore file is remembered; a file gone from disk is
  still blamed.

### AC-blame-line-ends — other line ends on the disk

- By `core.autocrlf` and by an attribute alike, a file that git wrote with CRLF is that of the commit, also when it was saved again, until
  a line of it changes; and in a blame of its text that line alone has no commit.

### AC-blame-shift — table shifting

- Insertions split a group and move the rest, replacements and deletions keep the
  untouched lines' commits, edits apply in order, inserted lines merge into one
  uncommitted group, negative values still cover every line once, and on real git
  with distinct lines no line the shifted table gives a commit has a different commit
  in a blame of the edited text. Many edits give the same as one after another, in any order, and a thousand take
  no time that a user notices.

### AC-blame-truncation — truncated output

- Every byte prefix of four real outputs is rejected and each full output accepted.

### AC-blame-entry — shared entry

- An entry decodes to the table it was built from, holds no identity or summary
  bytes, and fails to decode when damaged.

### AC-blame-engine — engine

- A miss runs git and stores, a hit runs no blame, a partial clone defers, a
  submodule link is not blameable, a file that is renamed and staged has the commits of its old name, line n matches `blame -L n,n`, the
  mode-only merge counterexample is masked in its worktree only, a grafts change ends
  the mask, a recheck that a reset overtook adds none, and a grafts change during a
  blame stores nothing.

### AC-blame-engine-masks — the tables of masked paths

- The last ones used, for as long as their mask holds; a path without one is blamed again and masked as before, and the shared
  entry stays as it is.

### AC-blame-commit-info — names and summaries

- Names follow the mailmap, missing commits are read with one `log`, also for several who ask at once, and remembered
  commits are not read again; one that git cannot read takes no name from the others. The ones read last are kept, and an
  answer has all its names whatever is lost while git runs.

### AC-blame-worktree-file — a file that no commit has

- To be committed when it is not tracked or staged, also with signs of a pattern in its name; not when the repository or the user's own
  list ignores it, unless it was staged, nor when git fails; when it was written, or that it is not there.

## Last Updated

With every change to the parsers, the entry layout, the key bytes or the engine's
answers.
