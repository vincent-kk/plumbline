# history — Details

## Requirements

The requirements are card `len-20`.

## API Contracts

- `lineOrigin` turns a line of a blame into the place where its commit has it, which the readers here ask for.
- A commit id is 40 or 64 lowercase hexadecimal digits; anything else throws a
  `TypeError` before git runs, because a command link's arguments can be forged and a
  revision expression or an option must not reach git.
- `readRevisionFile` runs `cat-file blob <commit>:<path>` and returns the raw bytes,
  without textconv or filters. A path reaches git as its UTF-8 decoding, as in the
  rest of the extension.
- `createRevisionFileReader` reads the same, and those that are asked for at once with one call of git where the ids of their contents
  are known. VS Code asks for all documents of a comparison before it shows one, and a start of git for each took most of that time: 31 ms
  for a file, against 0.1 s for 1,400 of them in one call. What is asked for in one turn goes together, and what comes while git
  runs waits for the next call, so no time to wait has to be chosen and whoever opens a comparison need not say so before.
- One call of git tells the sizes first. The contents come in calls of `CONTENT_BATCH_BYTES` (16 MiB) at most, one after the other, so
  that a commit of large files is not in memory twice; a larger content is read alone.
- These calls never fetch. Whatever they do not give, for whichever reason, is read alone by its path, as without them: only that may
  fetch, and only that tells why a file cannot be read.
- For a submodule `readRevisionFile` gives the line `Subproject commit <id>`, which git writes in a patch.
  It has no file here, and a failure would read as a version that is gone.
- `readCommitPatch` runs `log -1` on the commit with mapped names and fixed diff
  options, those of `GIT_DIFF_FORM` in the `git` module, so no command the user configured
  runs; `--default-prefix`, over `diff.noprefix`, `diff.mnemonicPrefix`,
  `diff.srcPrefix` and `diff.dstPrefix`; and `-U3`. A merge
  shows its diff against its first parent; a root commit shows its diff against the
  empty tree, because the git module pins `log.showRoot`. The output streams and stops
  at `limitBytes`, which the result reports as `truncated`.
- `listFileHistory` runs `log --follow -M` from `head` with mapped names, newest first,
  and returns at most `limit` commits; `truncated` says there were more. `--follow`
  follows a rename to the file's older names.
- A git before 2.56 has one name of the file for all sides of a history (`followsEachSide` in the `git` module). It leaves out what a
  branch did under the old name when the file was renamed on `main` meanwhile. With such a git `followEachSide` completes the list;
  a newer one is asked once and believed. Its way was found by asking git 2.56.1, not by reading its code:
  - Each commit hands the name of the file on to its parents, in the order of `rev-list`. Where a commit got two names from
    two sides, the one that was handed on last counts.
  - A commit with one parent hands on the former name when it renamed or copied the file. A merge does so for each parent that lacks
    the file under its name, also when the merge itself renamed it. The list does not show merges.
  - One call lists what all commits did to one name. `diff --follow` tells the former name, once for each commit that came to have
    the name and may be on the way. The names, times and messages come last, in one call.
  - The list of the older git is right when no merge gained the file and it shows no rename and leads to the commit that added it. That
    takes one call more than with a newer git. All else takes a walk: 6 calls as a median and 22 at most for 150 files of a
    repository of 75,000 commits and 633 merges, which took twice as long as git 2.56.1 there.
  - It reads the parents of `WALKED_COMMITS_MAX` commits at most, and makes `WALK_CALLS_MAX` calls and those that its last step still needs.
    What it found until then is what git would list first, and `truncated` says that there may be more.
  - In a partial clone it is as sure as git: a merge that may have renamed the file ends in `data-not-fetched`, since no entry
    could tell of it.
- Each entry of `listFileHistory` tells the file's path in that commit and before it, since a view
  that compares the two cannot find a former name itself. They come from the same call. A file that
  began as a copy has the copied one before it, and the history goes on with that one. A commit that
  deleted the file has only the path before it, and one that added it only its own. Both are missing
  where git tells no path, and the present name never stands in for them.
- git takes the name of a file for a folder too. Where the name was one, `log --follow` lists the commits that changed what lay below
  it, and tells of each such file in the commit that put the file in place of the folder. Only the change of the file itself
  counts. A commit that changed others only stays in the list, as git has it, without a path: to open one of them
  would show another file. The walk for an older git leaves such a commit out.
- `readCommitBody` runs `log -1` on the commit for its message, unmapped and in UTF-8. It is a
  background call: the hover that shows it appears without a click.
- `listFileHistory` is one when the caller says so, for a list that follows the cursor; in a
  partial clone it then fails instead of fetching. The other calls serve a user action, so
  git may fetch what they need (card `bl-10`).
- `readCommitFiles` lists what a commit changed against its first parent, or against the empty
  tree when it has none, as the patch does. A list longer than its limit is cut, and `total`
  tells how many files there are. git's whole output is held in memory first, some 200 bytes a
  file.
- A shallow clone is cut off at commits that git shows without their parents. `parentIsMissing`
  marks them in every answer that tells of a parent, or a view would name such a commit as the one
  that made a line, or as one that added every file. They are read from the `shallow` file, without another call of
  git, and only when an answer has a commit without a parent.
- `parseChanges` reads what git prints of changed files for `readCommitFiles`, and for the diff of
  a pull request in `pull-request/diff`: the form is one, and the `git` module leaves parsing to others.
- `readLineHistory` runs `log -L` from the commit blame names for a line, with the path and the
  line number there. Commits after it did not change the line, and unsaved edits cannot shift
  it. Each entry tells where the line was then, on both sides, so that a comparison can open
  there. Where the line was several, it is the first of them that changed: git follows them all
  and shows the unchanged ones too. git names no place for a merge that wrote the line unlike
  each parent, so such an entry has none; when it is the first one, the caller has the place,
  which is what it asked with.
- It takes several lines as well. Each of these has a commit of its own, so their history starts at `HEAD`:
  from the newest of those commits the others have no place, and a later commit that only deleted lines
  would be missed.
- git prints the commits as it finds them. `onEntries` hands them on, since the newest are there long before
  the end. By `measure:history`, for 12 files that change often in a repository of 75,000 commits, 40 lines
  took 1.0 s as a median and at most 6.4 s, and their first commit 0.1 s and 5.4 s; 400 lines took 1.2 s
  and 6.8 s, and their first 0.07 s and 1.8 s. So a long function is no slower than a line. A commit is
  handed on when the next one begins, and one that is alone only at the end.
- `readCommittedLines` tells which lines of `HEAD` some lines of an edited text are. The table of blame cannot:
  it has the number of a line in the commit that made it, not in `HEAD`. A blame that ends at `HEAD` compares
  the text with that one version only, which takes about 0.04 s, and knows edits that are not saved. What
  was deleted between two of the lines is within the answer, since it was a part of them. The path comes
  with them, for `HEAD` has a file that was renamed and not committed under its former name.
- Lines that were moved are looked for only when none of them is where it was, and of these the longest part
  counts. With a line that was copied from elsewhere, the first to the last would else be most of the file.
- Blame passes over the commits of an ignore file, follows a line that was moved within the file
  and may ignore spaces; `log -L` does none of these. What blame passed over on its way to the
  commit it names is not here either, since the history starts at that commit. Behind it an
  ignored commit counts as a change, and so does a move, for the line that the
  comparison shows as put anew: before it the history goes on with what stood at that place.
- The output holds the text of every version of the line. It is cut at
  `LINE_HISTORY_BYTES_MAX`, since a file made by a tool can be one long line.
- `readLineDiff` tells what a line was before and after the commit blame gives it to. It compares
  the two contents blame names, so it shows the same change as the comparison that
  Compare with Previous Change opens, and it walks no history, so the number of commits does not matter. It
  compares lines as blame does, spaces aside, or the line of a commit could lie in no change.
  Where a commit put one number of lines for another, the line before is the one at the same
  position of the change; when there is none the line has one side, since another line beside it
  would look like its past. No answer means that no change holds the line,
  as after a commit that blame was told to ignore; the caller then leaves the place out rather
  than show a wrong pair. A line without a content before it has one side. Texts are cut at
  `LINE_TEXT_MAX`. The time grows with the size of the file, which git reads twice.
  For the id of a line that is not committed the side after is the file on the disk.
- `resolveCommitId` gives the commit a shortened id stands for in this repository. Of a name that
  is both an id and a branch git takes the branch, and an id that several commits share gives
  none.
- The limit of `readCommitFiles` keeps a view small and saves no time, since `total` needs the
  whole list: about 30 ms for an ordinary commit and 1.8 s for one of 14,283 files, in a
  repository of 75,000 commits. `readLineHistory` took 0.7 s there as a median and up to 5.9 s,
  because git walks to the beginning when the line has few changes. A view that
  follows the cursor may therefore keep answers, and has to cancel what it no longer needs. An
  answer holds until the objects, the mailmap, git's attributes, its settings, `shallow` or
  `info/grafts` change.
- `readRevisionFile`, `readCommitPatch`, `readCommitFiles`, `readLineHistory` and `readLineDiff` fetch nothing in a
  partial clone unless their caller says that the user asked. `resolveCommitId` never does.
- git reads every content of a commit to count its lines, which takes most of the time for a large one: 4.9 s for 2,649 files, and
  0.6 s without. With `countsLines: false` the same files come without the numbers and are marked `isUncounted`. Renamed files
  are looked for all the same, since the number of files depends on them. A partial clone counts even then: where git may fetch, the
  counting brings all contents at once, and where it may not, the list has to be the one that is told with the lines.
- Lines cannot be counted without the contents, and git gives up the whole list then. So `readCommitFiles` asks once more
  for what the folders tell: the names, the kinds of change, and files that were renamed as they are. `isUncounted`
  marks the files of such a list, or a view would take them for binary ones. To choose a commit in a list must not
  fetch the contents of all its files.
- `listFileHistory` needs contents where a commit added the file and deleted another one: it may have renamed that
  one and changed it. A background list then follows only files that were renamed as they are. `mayBeRenamed`
  marks each commit where the file may have come from another one, or its history would seem to begin there.
- Without the folders on the way to a file, `log -L` says that there is no such path. In a
  partial clone that counts as `data-not-fetched`, since blame named the path.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-history-read — commit and file history

- Files are read at a commit under their name then, a submodule as the line of its commit; a patch has mapped names and a
  plain diff under hostile diff settings with no external tool run; root commits and
  merges show their diffs; a patch and a history stop at their limits and say so; a
  history follows a rename, also one that is only staged, and tells the paths on both sides of each commit; a message is read whole; background reads say that they are; a
  forged commit id is refused before git runs.

### AC-history-contents — files that are asked for at once

- Two calls of git for any number of them, byte for byte; what is asked for meanwhile goes with the next ones; the limit of a call,
  and a larger content; one alone, without an id, with an id that is no content here, and when git fails for all; a clone that lacks
  them, of which only what may be is fetched.

### AC-history-file-text — what git prints of a file's history

- A commit without a path has none; a commit that cannot be read is passed over with its paths.
  Whoever keeps the id of a commit does not keep the whole output with it.

### AC-history-file-partial — a file's history without contents

- In a real partial clone: what is known without a fetch, through a rename that changed nothing; where it may go on, and
  not at the first commit of all; all of it when git may fetch; no second call for another failure.

### AC-history-sides — a file's history with a git that has one name for all sides

- The same as that of git 2.56 or later, which is the judge where it is installed: random histories, in some of which names come back
  and sides disagree; a merge that renamed the file, one of three; a file that was deleted and added again, a copy; odd names; the
  mailmap and settings of the user; a name that is only staged; a shallow and a partial clone; the limit. A cancel starts nothing more.
  One more call where there was one name, and none with a newer git.

### AC-history-sides-bound — a history that is too long for the walk

- The newest commits, and that there may be more, behind the last commit that is read and after the last call.

### AC-history-files — the files of a commit

- Every kind of change with its lines, modes and ids, and the same without the lines; the first commit, a merge, a shallow and
  a partial clone; the limit; hostile settings; a cancel; a forged id. A file that is kept holds nothing else of what git wrote.

### AC-history-line — the commits that changed a line

- Newest first with the place on both sides, through a rename, odd names and merges; the limit
  of commits and of bytes; what blame says otherwise; a shallow and a partial clone; a cancel;
  a forged id and a line that is none.

### AC-history-lines — the commits that changed any of several lines

- Those of every line and those that only deleted some, with the place of the change; handed on while git
  goes on; within the limit; where a shallow clone was cut.

### AC-history-committed-lines — the lines of `HEAD` in an edited text

- After lines that came, went or were written again, in a text that is not saved; none when all are new;
  moved ones when the user wants them to count; none of a commit after `HEAD`; nothing is fetched.

### AC-history-line-diff — a line before and after its commit

- Both sides of a changed line, through a rename and a merge, and in a change of unlike numbers
  of lines; the file on the disk for a line that is not committed; one side for a new line or file; the line blame names; none for a line that no change
  holds; long lines and the ends of lines; hostile settings; a partial clone; a cancel; a forged
  id and a line that is none.

### AC-history-commit-id — a commit by its shortened id

- A whole and a shortened id; none for an id that nothing has, for one of another object and for
  a commit a shallow clone left out; what is no id is refused before git runs.

### AC-history-settings — settings that would change a diff

- Submodules, renames beside edits, and the way lines are compared stay as `GIT_DIFF_FORM` has
  them.

## Last Updated

With every change to a reader contract or to the acceptance criteria.
