---
name: plumbline-cli
description: Tells in one call which GitHub pull requests lines of a file, commits or everything between two versions came from, and whether and by which merge a commit got into a branch. Use it to find out why or in which pull request code was changed, to list what was merged between two tags or since a release (release notes, changelogs), to check whether a fix reached a branch or a release, and before asking gh about commits one by one. Not for a plain log, blame or diff, nor for the contents of a pull request whose number is known.
license: MIT
compatibility: Needs Node 22.21 or later and git 2.50.0 or later, and gh signed in to ask GitHub.
---

# plumbline-cli

`plumbline-cli` answers from the history of the repository and from GitHub, and keeps the pull requests that are merged, so that asking again costs no
request. It only reads: it changes neither the repository nor anything on GitHub.

If the command is not there, ask the user before you start it by `npx plumbline-cli` or install it by `npm install --global plumbline-cli`, or
answer with `git` and `gh`. Never leave out the `-cli`: `plumbline` on npm is a package of somebody else.

## Choose the command

Run it in a folder of the repository.

| Question                                                  | Command                                           |
| --------------------------------------------------------- | ------------------------------------------------- |
| Which pull requests do these lines come from?             | `plumbline-cli trace src/a.ts:10-40 --json`       |
| Which ones does the whole file come from?                 | `plumbline-cli trace src/a.ts --json`             |
| What came in between two versions?                        | `plumbline-cli pulls v1.0.0..v1.1.0 --json`       |
| Which pull requests do these commits come from?           | `plumbline-cli pulls 1a2b3c4 5d6e7f8 --json`      |
| Is this commit in the branch, and which merge took it in? | `plumbline-cli landed 1a2b3c4 --into main --json` |

- Name all commits in one call: they are asked about together.
- `main` is your local branch, which can be behind. Fetch first, or name `origin/main`.
- `plumbline-cli --help` has the rest.
- For the message or the changes of a commit use `git show`, for who and when alone `git blame`, and for a pull request whose number you have
  `gh pr view`.

## Read the answer

`certainty` says what an answer is worth. Tell the user when it is less than GitHub's word:

- `confirmed`, `open` and `none` are GitHub's word. With `none`, a `pull` is one that was closed without a merge.
- `unconfirmed` is a number from the title of a commit or of a merge, which nobody checked.
- `unknown` never means that there is no pull request. `why` says what is missing:
  - `not-looked-up`: GitHub was not asked. Run it again without `--offline`.
  - `auth-required`: `gh` is missing or not signed in, its account may not see the repository, or a sandbox hides its sign-in from the command.
    Tell the user, who can run `gh auth login`.
  - `not-on-remote`: the commit was never pushed, or its branch was deleted after a squash. See below.
  - `unreachable`: no network, or GitHub's limit is used up. Do not repeat it at once.
  - `history-cut`: the clone is shallow and ends at this commit, so the lines can be from any older one. Do not name its pull request as
    their origin. Run `git fetch --unshallow` and ask again.
  - `no-github-remote`: no remote that has the commit can be on GitHub, so there is nobody to ask.

`landed` goes by the id of the commit. A pull request that was squashed or rebased brings its changes in under other ids, so `absent` does not
prove that a change is missing:

- With a merged `pull`, the change is in the branch that this one was merged into. `gh pr view <number> --json baseRefName,mergeCommit` names it.
- With `not-on-remote`, look for the title before you answer: `git log <branch> --fixed-strings --grep "<title of the commit>"`. A squash often
  has another title and names this one in its message.

`isShallow` is true when the clone is shallow and the answer can be wrong for that: a range can lack commits or have some that
its beginning has already, an `absent` commit can be in the branch, and a merge can be a later one than the one that brought the commit.
Run `git fetch --unshallow` and ask again before you answer.

`isCut` is true when there are more than 1000 commits; ask for a smaller range. `uncommitted` has the lines that are in no commit yet.

It ends with 0 for an answer, with 1 when git fails or something is not there, and with 2 when it does not understand the command. The reason is on
standard error.
