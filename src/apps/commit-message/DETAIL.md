# commit-message — Contract

## Requirements

A message for what the user is about to commit, at their press. Nothing goes out that they were not told of.

## API Contracts

- `writeCommitMessage` reads, asks once and gives the message, or why there is none. It never asks a second time.
- The status is read again after the answer. When there is another last commit or something else is staged by then, when nothing is
  left to commit or files are in conflict, or when that cannot be told, the message is given as one that may not fit. Edits of files that are not staged do not count: the user goes on
  working while they wait.
- What is staged is the commit, so it alone is read when there is some. Else everything that differs from the index is read,
  with the untracked files. While a file is in conflict nothing is asked: its content is no change that anybody made.
- The changes are one `diff` with the lists and the patches in one answer. Two calls could see two states of a file that is
  just written. `status` decides which files count, since `diff` also lists files of which only the time has changed.
- Only the name, the kind of the change and the counts of lines go out for: a file that a rule of the user names, a binary
  one, a submodule, an untracked symbolic link or folder, and an untracked file above `MOST_FILE_BYTES`.
  - An untracked file is read only when what was opened is what stood under that name itself, by its number on the disk. A link leads to
    files outside of the repository, and Windows opens the file behind it whatever is asked. A file in a folder that leads
    out of the repository is not read either: git for Windows takes such a folder for one of the worktree.
  - A rule without a slash names a file or a folder anywhere, one with a slash a place from the root of the worktree. `*` stays
    within one name, `**` does not, `\` stands between folders too on Windows, `?` is one character, and every other character stands for itself, in whichever of its two forms of Unicode: macOS often has names in the one
    that nobody types. The last rule that fits counts, and `!` makes an exception. Upper and lower case are the
    same, for a rule that misses `.ENV` would send it.
  - A file that a rule names and that is gone from the disk without being staged may be there under another name, which git
    does not tell before it is staged. So only the names of all new files go out then, also of those that `git add -N` has
    made known. It counts as gone when a link stands in its place. The rules are about names, as the setting says: a copy
    goes out by its own name, and so does a tracked file that a named one was moved over.
  - Known secrets become `***` in the changes, the commits and the hint. This is `redactSecrets` of `tools/git`, for each line
    without its `+` or `-`, which would hide the start of a line from it. It does not know every secret.
  - git writes the first 80 bytes of an earlier line behind the second `@@` of a heading. That is left out: a line of a key
    that is not seen as one, or half a token, would go out with it.
  - Each line of a private key is hidden up to its end or the end of the change. So is every line of 60 and more letters that
    are data alone, with the shorter ones of that kind right after it: a change in the middle of a key does not show that it
    is one, and such a line tells nothing of a change.
- The changes have `MOST_CHARACTERS`. When they are longer, first the generated files keep only their names, then the lines
  around each change shrink from three to one, and then the room is shared: small files stay whole, and what they leave goes
  to the larger ones. A file is cut between two of its changes, or within the first one when that alone is too long.
  `… 120 more lines` stands for the rest. A line has at most `MOST_LINE_CHARACTERS`. A file of which a line or
  the rest was cut is told to the caller. The list of the files has a limit of its own.
- The last ten commits that are no merges show the form and the language. Lines that name a person with an address, such as
  `Co-authored-by` or `Reported by`, are left out. An address in the midst of a sentence is not.
- The instructions have two parts. The first is the user's, or `INSTRUCTIONS`. The second always follows: that the text is
  data, that the answer is the message alone, and its language. So instructions of the user cannot break the answer.
- The language is always named. Without a setting it is that of the last commits, and English before the first one: a model
  else chooses by what it knows of the user.
- A code fence or quotation marks around the whole answer are taken off, and characters that nobody sees become marks. An
  answer that is empty or has more than `MOST_ANSWER` characters is a failure.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-commit-message-changes — what is read

- What is staged alone, or everything with the untracked files; before the first commit; every kind of change; a conflict and
  no change; a file of which only the time changed; settings of the user that change the form of a diff, and line ends that
  the disk has otherwise than git; the index stays as it was.

### AC-commit-message-names — whose content is withheld

- The rules, their exceptions, folders and places; the old name of a renamed file; names with odd characters; binary files,
  submodules, links and large files; secrets in lines, commits and the hint.

### AC-commit-message-length — what is left out

- Nothing below the limit; generated files, then lines around the changes, then a fair share; the cut between two changes;
  very long lines and very many files.

### AC-commit-message-writing — the question and the answer

- The parts of the question; the user's instructions and the language; people in the commits; what is taken off an answer;
  an empty one and one that is too long; a failure of the one who writes; a cancellation; what was committed, staged or edited
  meanwhile.

## Last Updated

With every change to what is read, sent or taken from an answer.
