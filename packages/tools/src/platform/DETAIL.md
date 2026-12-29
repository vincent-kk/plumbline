# platform — Contract

## Requirements

The product behaves the same on macOS, Linux and Windows. A module that decided by itself what a system does would
decide otherwise than the next one, and a fault of Windows shows no error on macOS: `git_dir` compared as it is written
would pass for another name than `GIT_DIR` and lead git into another repository.

## API Contracts

- The entry point grows with its users, as `scripts/DETAIL.md` asks: a unit below is exported by the change that first uses it elsewhere.
- `envName` and `envValue`: Windows does not tell capital letters in names apart, and a copy of `process.env` has lost that.
- `pathKey`, `samePath` and `isWithin`: git writes `C:/x` where Node and VS Code write `c:\x`. A path of one is never compared with
  a path of the other as text. They take whole paths and ask no disk, so a link and a short name such as `RUNNER~1` stay other
  paths.
- `findProgram` looks through the search path as the system does. On Windows its answer is kept while the file is there and the search path is
  the same, since each search asks for some hundred files. One that is installed into an earlier folder is found by the next window.
  Folders that are no whole path are passed over: they would mean a folder of the repository.
- `launcherOf` tells what to start for a program. Windows starts no `.cmd`, which is what npm and pnpm install. It is read, and
  the script or the `.exe` in it is started. The Node for a script is the one that the `.cmd` names, else `node.exe` beside it, else that of the search
  path. The variables that a `.cmd` of pnpm sets for its script are not set. A failure has a code
  of the system: `ENOENT` for a program that is not there, `ENOEXEC` for a `.cmd` of another form, which the caller has to tell apart.
- `startChild` starts every process, without a shell and without a window of the console. `ownGroup` makes it the first of a group
  on macOS and Linux; Windows has none.

- `endTree` ends a process with those it started, and `isTreeAlive` tells whether one is left. macOS and Linux ask the whole group and end by
  force what does not listen. Windows can ask nobody. There `all` ends everything at once, and `startedFirst` ends what the started
  program runs and leaves that program to end by itself, for as long as it has time. Programs of its own name are spared as well, such as the git of a hook.
- On Windows a process belongs to the tree when its parent does and it began after that one, since numbers of processes that have ended are given
  away again. One whose time cannot be read is left alone. A program that was started by one that is gone is not found, and
  goes on. The shell of Git for Windows starts its own programs that way.
- `taskkill /T` makes the same difference by itself: on Windows Server 2025 it ended a process that had the number of an earlier one, and left alone
  what that one had started. So the whole tree is left to it.
- By `startedFirst` and `allUntilGone` the end is told only when the started program has ended. It is asked for again as long as the system refuses
  it, and that program alone is not ended: `git.exe` of the search path only waits for the true one, which would go on unseen.
- The list of processes comes from Windows PowerShell and takes about half a second. Where it is forbidden or too slow,
  the started program still has its time, and then all are ended by force.
- `mayOnlyAppend` tells whether a file for the output of several programs may be open for appending alone. On Windows it may not: the shell of Git
  for Windows writes into no such file, and what a hook says would be lost without an error.
- `exitOf` tells of a process that `endTree` ended by force as ended by a signal, also on Windows, which gives it the code of an ordinary failure.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-platform-environment — names of variables

- The same in any letters on Windows alone; a value is found in a copy of the environment.

### AC-platform-paths — paths of git and of Node

- On Windows the same place in either form, with any drive letter, end and letters; a folder that only begins alike is another.
  On macOS and Linux letters count and nothing is changed.

### AC-platform-programs — finding and starting a program

- The first file of a name that may be started; on Windows by `PATHEXT`, in folders with quotes, and looked for anew when its file is
  gone. The three forms of a `.cmd`, with the options of the script and each of the ways to its Node; a failure for any other form, and for a name that is
  not found.

### AC-platform-end-tree — the end of a process and of what it started

- Both have ended when it is told, on every system and by either order. On Windows, with a list that is made up: who belongs to the tree, who is
  spared, that the list is asked again only while the program goes on, and what happens when the system does not answer.

### AC-platform-start — a started process

- Gets each argument and its environment as they are given, and tells by an error that its file is missing. On Windows only
  a whole path is started.

### AC-platform-user-places — what each system has in its own way

- The folder for caches, how a shell reads a command and where it looks for a program, and the usual height of a line.

## Last Updated

With every change to what a system is taken to do.
