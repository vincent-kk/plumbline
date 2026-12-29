# git — Contract

## Requirements

The requirements are the cards `git-1` to `git-13`.
This document does not restate them; it records the boundary's decisions and
which acceptance groups the tests bind.

## API Contracts

The entry point is `index.ts`.

- The entry point also gives the words of a git call by name:
  `GIT_SUBCOMMAND` (the subcommands of the tables), `GIT_OPTION` (options this layer
  checks or pins, or that more than one module passes; an option of one module stays in
  that module), `GIT_ERROR` (the kinds of `GitError`), and `OBJECT_ID` (the form of a full
  id, for text that came from outside or from git).
- `gitCan(runner, ability)` tells whether the installed git does something that not every accepted one does. The table
  `GIT_ABILITY` names each such thing with the first release that has it, and no other place compares a version. It is for what no
  option of git tells of; what git refuses is told by its answer. The one ability is `followsEachSide`: before git 2.56,
  `log --follow` kept one name for the whole history, and left out what one side of a merge did to a file that the other had renamed.
- `GitRunner.runPathFiltered(wt, args, filter, options)` is the only way to run a
  call with the path-filter prefix; `run` and `stream` always use the pinned prefix.
  A separate method keeps the path-filter prefix to one construction site.
- `stream` ends by throwing `GitRunError`, an `Error` whose `error` field holds the
  `GitError`, because throwing a plain object loses the stack trace.
- `Worktree` is `{ readonly root: string; readonly commonDir?: string }`: the absolute
  worktree top level, and the folder all worktrees of the repository share, by which their
  calls count together in the pool. The `repo` module produces it but depends on this layer,
  so the type lives here.
- `createGitRunner` receives the environment and the processor count as arguments;
  the layer reads neither from the process itself.
- `version()` runs `git <G> version`, the `version` subcommand behind the pinned
  prefix, where card `git-7` writes `git --version`: the layer accepts only a
  subcommand as the first argument, and both print the same line.
- `version()` remembers a success with a stamp of the executable a start would run:
  the file `gitPath` names, or for a bare name the first executable file of that
  name on the scrubbed `PATH`, as its path, inode, size and modification time. Each
  call stats that file again and asks git again when the stamp differs, so a git
  replaced while the extension runs is seen at the next key lookup (cards `km-1`,
  `km-2`) for the cost of a few `stat` calls. A wrapper that keeps its own file, such
  as `/usr/bin/git` choosing a developer tool, hides a change behind it.
- A start failure, including one that `spawn` throws, ends as `spawn-failed`; a
  missing working folder is `spawn-failed` with code `ENOENT` and a file in its place `ENOTDIR`, never `git-missing`.
  An argument with a NUL byte is a `TypeError`, because no process can receive it.
- `onRunEnd` sees each started `run` call's duration, exit code and error kind, and
  nothing else, so the extension's log cannot hold arguments, paths or git's messages
  (card `sh-12`); `stream` calls are not reported.
- A failure of the output stream after git started is `output-failed` (code `EIO`
  when the error has none), not `spawn-failed`: the caller must not take it for a
  missing or broken git. git is stopped and its slot freed first.
- `createSemaphore` is public so that a module can hold fewer git calls at once than the
  pool allows, as `pr-trace` does for its long searches.
- The pinned prefix turns off `maintenance.auto` and `fetch.writeCommitGraph`. In a partial clone
  any reading command may fetch what is missing, and git tidies the repository after such a
  fetch: it packs anew and deletes old objects nothing refers to, which may be lost work the
  user could still recover. No command the user did not choose for that may do so.
- `diff` is pinned to `diff.autoRefreshIndex=false`: without it `git diff` rewrites
  `.git/index` for a file whose time alone changed, also under `GIT_OPTIONAL_LOCKS=0`,
  and starts the `post-index-change` hook. With the pin, `diff --quiet` calls such a file
  different unless the caller asks by content (`-I<regex>`).
- Subcommands run only from two tables in `constants/pinnedInvocation.ts`, one for
  reading and one for writing; any other name is a `TypeError`, because git resolves
  an unknown name through the repository's aliases and an alias starting with `!`
  runs a shell command (card `git-12`). Two subcommands of the read table can
  also write, so they run only when their first argument is a read form: `--get`,
  `--get-all` or `--get-regexp` for `config`, and `get-url` for `remote`. A
  read word elsewhere could be the value of a writing option. A read subcommand refuses `--output` before `--`.
- `ls-files` lists what the index has. It compares no file and does not write the index, so it takes as long as
  a command that does nothing, where `status` and `diff` look at every file of the worktree. By itself it starts the program that
  `core.fsmonitor` names, as they do; the pinned prefix keeps it from that.
- `fetch` runs in three forms only, whatever its caller passes: the objects a partial clone
  lacks, by ids on standard input; the commits of a pull request, by ids; and the head of a pull
  request by its number, for a server that refuses ids. The last two move no reference, write no
  `FETCH_HEAD`, no commit graph and no tag, and start no maintenance, so opening a pull request
  leaves the repository as it was but for the objects. Names of branches are never fetched:
  they come from a server's answer, and `main:refs/heads/x` would make a branch here. `isFetchRemote`
  tells whether these forms take a word as the name of a remote.
- A cancel ends git with every process it started, as Ctrl-C in a terminal does: git runs as the
  leader of a process group and the group gets the signal. Ending git alone leaves its transport
  helper waiting for a silent server, and the call never ends because the helper holds the
  output; it can also leave `index-pack` to finish alone, whose `.keep` file then hides the pack
  from `git gc` for good. Windows has no such group and cannot ask, so there git and all below it are ended by force: a read leaves
  nothing, and a fetch or push leaves each reference at its old or its new commit. A fetch that is ended just when its pack has arrived can leave the
  `.keep` file there.
- git may ignore the signal, or a process that ignores it or has left the group, as a credential
  helper or an `ssh` wrapper may, can hold the output after git has ended. `STOP_GRACE_MS` after
  the stop the output is closed here and the call ends whether or not git has, so that its slot
  is free; a few such processes would otherwise stop every call. The length is an estimate, not a measurement.
- One repository leaves a fourth of the pool to the others, so that a git that hangs there, as on a network disk
  that is gone, does not stop all of them. A call counts for its repository, all worktrees of it together, unless it says otherwise. Every
  background read of a file or a line takes a signal, and one that several wait for (`createSharedRead`) ends when the
  last of them gives up.
- Only a call that says so by `limitMs` ends by itself, counted from its start and not from its wait for a slot. It fails as
  `killed` then. A blame of a large file can take minutes, so no other call has such a limit.
- What a cancelled fetch leaves is a `tmp_pack_*` file of what had arrived, which `git gc`
  removes once it is old enough. This layer deletes nothing in the user's repository. A signal in
  the last moment, while the pack gets its name, can still leave a `.keep` file.
- `GIT_DIFF_FORM` holds the options that keep the user's settings from changing which files and
  lines a diff has, or from starting a command. The readers of a commit and the diff
  of a pull request share it.

- `status` runs in one form. Its output depends on many settings of the user, which the options
  of the form override, and `GIT_OPTIONAL_LOCKS=0` keeps it from writing the index. A submodule
  counts when it is at another commit; edits inside one would start git there.

### Calls that change a repository

- `createGitWriter` runs git with the user's settings, hooks, signing and sign-in. A repository
  that a call here changed would else differ from one changed in a terminal. It removes from the
  environment only the variables git itself calls local to a repository, which would lead the call
  to another one, and the password program of VS Code. That program asks the window whose terminal
  it came from. When the window is gone it answers with nothing and success, and git sends an empty
  name and password to the server.
- A write never waits for a terminal or an editor. git runs in a session of its own, so a program
  that asks in the terminal fails, and `GIT_EDITOR=:` keeps a prepared message as it is. A program
  with a window of its own, such as a credential helper, is waited for, as in a terminal.
- A write runs only in a form of `lib/write/invocation/writeForms.ts`, with every word checked. A
  commit is named by its id or its whole reference name, because a short name can also be that of a
  tag. `checkout` is no form: without a branch of the name it restores a file and loses its edits.
  `switch` refuses the name `-`, which means the branch before also behind the end of the options.
- `remote-ref` changes nothing, and is a form of a write all the same: a remote answers only with the sign-in and the
  settings of the user, which a read has not. It takes a name in any folder below `refs/`, such as that of a pull request, since it
  writes nothing; every other form takes branches, tags and remote-tracking branches alone.
- A hold ends only when its git has ended, also when its body failed or did not wait for the call.
  A call kept from an ended hold is refused, or it would run inside the hold of somebody else.
- `hold` keeps a repository for one write or for several that belong together, and tells another
  one at once that it is held. It is known by the folder all worktrees share. Another window or a
  terminal is kept out by git's own locks only.
- A cancel is heard while a call talks to a remote or only makes objects. git stopped in a merge
  leaves its changes without the note that a merge runs, and then refuses to abort it. `force` is
  heard always, for a hook that never ends; the caller has to read what is left. After a stop that came before its start a call is not
  started.
- A write ends when git has ended, although a program that a hook left behind still holds the
  output. That program goes on, and its output is read and dropped, because writing to a closed
  pipe would end it. After a stop it is the other way: the call ends when none of its programs is
  left, and one that does not listen for five seconds is killed. On Windows a git that changes the repository without a remote is not
  ended by force before these five seconds are over, since it would leave its `index.lock`. What it started is ended instead; git then
  sees its hook fail and ends in order. Where the system does not end it, the call goes on, and so does the hold of the repository: it is
  never told as ended while git is at work. The repository would else be free
  for the next write while a hook still changes it. A program that made a session or a group of its
  own is not reached by either, and may go on after that; on Windows that is also one which the shell of a hook started and no longer
  waits for as its parent.
- git ends as soon as it writes to a pipe that nobody reads, which happens when the window that began it is gone. A
  rebase then stands where `git rebase --continue` leaves out a commit and says nothing. So a call that changes
  the repository and talks to no remote writes into two files of the temporary folder instead, and goes on
  to its end or to a conflict. On Windows a pipe does more harm: the hook ends at its next text, and git takes that for success and
  commits, although its `pre-commit` never came to its end. git goes on behind a file on all three systems.
- Windows ends the programs that a process started together with it, but not what those started. `cmd\git.exe` of Git for Windows only waits for the true
  git, so that one goes on. Where the search path has the true one first, as in a window that was opened from Git's own shell, the one in `cmd` of the same
  installation is started instead, for each call. A git without such a one beside it ends with the window, in the middle of a write.
- Such a file loses its name before git starts and is for the user alone. It is looked at ten times a second, and
  emptied once it holds more than 16 MB. What it then loses of an error text is only what is not kept anyway; of
  `stdout`, which nobody reads there, the beginning is lost. After the window is gone nothing empties it, until
  the last program that has it open ends.
- What a hook prints can hold a password. It lies in that file as it came until the call ends, and is masked when
  it is read. What git says in a talk with a remote is likelier to hold one, so it stays in pipes and in
  memory: a fetch or a push that ends early loses no commit.
- git takes a failed write of its own words for a failure of what it does: a stash would be made and told as failed.
  So 64 KB are written into each file and taken out again before git starts, and a call has pipes when they do not
  fit. A disk that fills up while git runs is not found by that.
- Where the temporary folder cannot be written or is full, a call has pipes. There a window that is gone for
  longer than VS Code waits ends git, as said above.
- On Windows the files are open for writing anywhere and are never cut, since the shell of a hook writes into none that is open for appending alone.
  git and all that it starts have one place in such a file. A program that opens its output anew would write over its beginning.
  It grows with what they say until the call ends, and its last 16 MB are read.
- Of a long error text a write keeps the last 64 KB, since a hook tells the reason of a failure
  after its other output, and a read keeps the first. The line at the cut is left out: it may hold
  half of an address, whose password would no longer be recognised.
- `git commit` and a rebase tell the editor they start the author and the time of their commit. An
  editor window that began so would hand them on to every later commit. They are left out when
  `GIT_INDEX_FILE` or `GIT_PREFIX` shows that a git started it, and are the user's wish otherwise.
- In a network step `LANGUAGE=en` keeps git's messages English, so that a missing sign-in is
  recognised. `LC_ALL=C` would also change the encoding, and a hook would misread names in Korean.
- A message of a commit, a tag or a stash is never told to the log, only its length: a user can paste a password that
  looks like no known one, and attaches the log to a report. The table of the forms marks such a text, and what git
  gets by its standard input or its environment is not told at all. Names and ids stay, since a fault cannot be found
  without them.
- The text of git and of hooks, and the command that is told to the log, lose the user information
  of addresses and what looks like a token. Not recognised are a password with a space in it that
  stands in no quotation marks, and `user:password@host` without a scheme before it. After
  `Authorization` all of the line is lost. `stdout` is given as it came, for reading.

## Boundary Exemptions

### `packages/core/src/tools/git/constants/unusableGit.ts` — what is told where there is no git that can be used

- **Consumers**: `packages/vscode/src/features/graph/view/lib/operations/standingOf.ts`
- **Direct import**: `allowed`
- **Reason**: The file is bundled into the page of the graph, which runs in a browser. The entry point leads to Node's
  modules there. Whoever runs beside Node takes the name from the entry point.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-git-invocation — pinned arguments

- The pinned prefix, the per-subcommand options and the `userAction` guard produce
  the argument order of cards `git-1`, `git-5`, `git-10` and `git-13`, and
  `log.showRoot=true` leaves the bytes of a `log` that prints no diff unchanged.

### AC-git-no-tidying — what a fetch of git's own leaves alone

- `diff`, `blame` and `cat-file` fetch what a partial clone with many packs lacks; every pack
  stays and no commit-graph appears.

### AC-git-environment — scrubbed environment

- The child environment follows card `git-3`, whatever the inherited environment and, on Windows, whatever the letters of its names.

### AC-git-start-failure — why git could not be started

- A folder that is missing, a file in its place and a missing git are told apart by the one code that a system can have for all three.

### AC-git-not-of-repository — a git in the folder that is asked about

- A program named `git` in the working folder is never started. Without one on the search path git is told as missing, and a missing folder
  as such.

### AC-git-failure-kinds — failure classification

- Every way a process ends maps to the `GitError` kind of cards `git-5` and `git-6`;
  the messages of missing data have a group of their own.

### AC-git-not-fetched — data a partial clone lacks

- In a background call, each message by which git names an object that was not fetched is
  `data-not-fetched` (card `git-5`), `diff`'s `unable to read <id>` and
  `bad tree object <id>` and `cat-file`'s `bad file` included; the same
  message in a foreground call, a missing path and another unreadable thing stay `fatal`.

### AC-git-pool — pool size

- The pool size is the processor count, from 4 to 8, and lowered by the setting to 1 at least, for any input (card `git-6`). So a repository
  has three: two files out of sight that take long keep one each, and the file that is opened next would else wait for them. One repository leaves a fourth of it to the others, and one process in any case; what waits
  behind it goes first.

### AC-git-shared — a read that several wait for

- One who gives up ends only their own wait; the read ends with the last one.

### AC-git-execution — failures and cancellation on real processes

- Concurrency never exceeds the pool size, cancellation stops queued and running
  calls, a stream that its consumer stops kills git and frees its slot, and a start
  failure returns `spawn-failed` without losing its slot.

### AC-git-version — minimum version

- `version()` accepts git 2.50.0 and later and reports anything older as
  `version-unsupported` (card `git-7`), and asks the git on the search path again
  only after that file changes. `gitCan` says no below the first release that has an ability, and yes from it on and where the
  version cannot be read.

### AC-git-subcommands — subcommand tables

- Only names in the read or the write table run, `config` runs only in a read form,
  and a read subcommand cannot be told to write a file (card `git-10`).

### AC-git-status-form — the form of status

- `status` runs only with the options of `GIT_STATUS`, without a path, and leaves the index as it
  was, also when only the time of a file changed.

### AC-git-remote-read — the read form of remote

- `remote` runs only as `remote get-url`; every other form, and `get-url` anywhere but
  first, is refused, also as a user action.

### AC-git-output — output stream failures

- A failing output stream returns `output-failed` with its code (card `git-6`).

### AC-git-batch — the objects of one call

- Byte for byte, whatever they hold; what git does not have and what was cut off is passed over.

### AC-git-path-filter — path-filter prefix

- Paths without magic get `:(glob)` or `:(exclude,glob)`, an empty or blank rule is
  a `TypeError`, and the glob rules filter
  the file list that card `git-11` names, while the same globs under the pinned
  prefix fail silently with exit 0.

### AC-git-hostile-repo-config — hostile repository configuration

- With the hostile keys of card `git-9` in the repository configuration, the
  line-to-commit mapping does not change except for the three allowed causes, which
  also change the key that `key-memory` builds.

### AC-git-hostile-global-config — hostile global configuration

- The same holds with all hostile keys at once in a global configuration file. The
  plain control runs there see all 22 keys together, so they show that the file is
  read and acts, not which key acted; the repository pass shows each key.

### AC-git-hostile-per-worktree — files of a linked worktree

- A linked worktree with its own `.mailmap` and ignore file maps like the main
  worktree, with the hostile keys in the repository and in a global file.

### AC-git-hostile-environment — hostile environment

- Under the hostile `GIT_*` variables of card `git-9`, alone and together, the key,
  the mapping and the bytes do not change; under a shorter removal list the variables
  that card `git-3` names do change them. Nor do they change under the names in small letters.

### AC-git-hostile-commands — hostile settings on listing, key and chain commands

- The other pinned commands (change listings, the key, the
  first-parent chain, `--incremental`, `--contents` and the author lookup) keep their
  answers under hostile repository and global configuration. The list of files in conflict does too, starts no program that
  `core.fsmonitor` names and no hook, and leaves the index as it was.

### AC-git-hostile-path-filter-environment — hostile variables on path-filter calls

- Under the hostile `GIT_*` variables of card `git-9`, alone and together,
  path-filter listings return the same files as in a clean environment (card `git-11`).

### AC-git-hostile-path-filter — hostile settings and pathspec variables on path-filter calls

- Under the hostile configuration keys, in the repository and in a global file, and
  under the four pathspec variables of card `git-11`, alone and together with all
  other hostile variables, path-filter listings return the same files as in a clean
  environment.

### AC-git-fetch-forms — what may be fetched

- The three forms and nothing else; a pull request's commits arrive in full, shallow and
  partial clones, also from a deleted branch, while references, tags, `FETCH_HEAD` and the
  commit graph stay as they were under the user's settings.

### AC-git-write-forms — the words of a write

- Each form gives exactly its words and its step; any other word, reference or form is a
  `TypeError`.

### AC-git-write-told — what a log is told

- No text that the user wrote, for every form with all of its fields; its length, names and ids.

### AC-git-write-names — names that read as something else

- An option, a tag of the same name, quotes and other letters mean the branch or the tag; a name is
  taken when `git check-ref-format` takes it; no file is restored and no branch guessed.

### AC-git-write-environment — the environment of a write

- The user's, without what leads elsewhere and without VS Code's password program, on each system.

### AC-git-write-hold — one write at a time

- Refused at once by whatever path or worktree; free after a failure; one call after the other;
  never in a workspace that is not trusted.

### AC-git-write-user — as the user would do it

- Hooks, settings, signing and language; no credentials in the text or the command; a long answer
  whole; a missing git; what a failed local step said on standard output alone, by its last whole lines.

### AC-git-write-waits — nothing waits for somebody

- A password, a terminal, an editor, a hook that reads, and a program that a hook left behind.

### AC-git-write-outlives — a write whose window is gone

- A rebase goes on to its end, and to a conflict that can be solved without losing a commit; pipes for a remote
  and where no file can be made; no file left open; the reason after a very long text.

### AC-git-outliving — which git is started on Windows

- The one in `cmd` for each true git of the same installation, by which its version is known too; the found one where there is none, and
  on every other system.

### AC-git-write-output — how long its files are followed

- Kept short while git or a program that a hook left behind runs, then closed.

### AC-git-output-file — a file for output

- Without a name and for its user alone; none, and nothing left open, in a folder that takes less than the trial; whole lines at its end, also over a place where it was emptied, and no
  half of a line there.

### AC-git-write-stops — a stop

- Cancel and force in each step, too late, too early, and a signal from elsewhere.

### AC-git-error-text — a long error text

- Whole lines from the beginning for a read and from the end for a write; nothing of a single line
  that was cut.

### AC-git-redaction — secrets in texts

- Remote addresses, git arguments and error texts lose user information and tokens; a value is known by the end of its name,
  such as `password` or `api_key`, whatever stands before that. A key that stands alone is known by its form, and a private
  key goes with all of its lines.

### AC-git-cancel — what a cancel ends

- A process that outlived git gets the signal; once all have ended none is sent, because the
  number may belong to another program by then.
- A fetch from a server that never answers ends at once, with the helper it started, both for
  the caller's signal and for a consumer that stops reading.

### AC-git-forced-hook — a stop by force while a hook never ends

- git leaves no lock and commits nothing, a program that the hook runs has ended, and the repository is
  held until then.

### AC-git-stop-grace — a stop that a process ignores

- The call and the stream end as cancelled after the grace time, and the slot is free again,
  whether git itself or its child ignores the signal. Neither is left behind, but on Windows a child goes on that
  outlived git: the system does not tell whose it was.

## Last Updated

Update with every change to the boundary in `index.ts` or to an acceptance group
that a test file binds.
