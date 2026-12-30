# plumbline

## 1.0.3

### Patch Changes

- In a shallow clone, the hover of a line says when the clone ends at its commit, so that the line can be older than what is shown. git gives
  every older line to that commit, and its author, its time and its pull request stood there as if they were those of the line. The status bar
  and the code lenses no longer name a pull request for such a line, and `Open PR` and `Copy PR Link` say it when you call them for
  the line of the cursor. `git fetch --unshallow` gets the rest of the history.
- In the branch graph of a shallow clone, `Revert…` and `Cherry-Pick…` no longer run for the commit at which the clone ends. git takes that
  commit for the first one, so a revert deleted every file it had, and not only what the commit had changed. `Drop Commit…`, a rebase and a
  pull that rebases stop as well where they would make commits again that the other side can have already. Each says that
  `git fetch --unshallow` brings the rest of the history.

  The numbers beside the branch are left out while the end of the clone can make them wrong, and counted again when you fetch the rest. The
  questions before a merge, a pull and a push say when their numbers can be wrong, and the one before a branch is deleted when nothing tells
  whether it is merged. `Show in Graph` tells a commit that lies before the end from one that is on no branch.

- A commit that no remote on GitHub has, as in a repository without a remote, is told as that: `No GitHub remote has this commit`. It was called
  a host that is not known, with the advice to set `plumbline.github.enterpriseHosts`, which does not help there. A remote on another server is
  told as before, with its name and that setting.
- In a shallow clone a commit no longer gets the number of a pull request that was merged after it. It got one when a later branch was built on
  the commit and the history between both was missing. Such a number was also kept for the other clones of the repository, so numbers that
  were found without GitHub are looked for once more.

  A commit that was pushed before the clone ends is looked up on GitHub. It was said to be on no remote branch. When you fetch the rest of the
  history, the answers follow at once; before, they stayed until the next push or fetch moved a branch.

- A file as a commit left it, such as one side of a comparison, is blamed again when you fetch more history into a shallow clone. Until you
  opened it again, it named the commit at which the clone had ended for every older line, and `Compare with Previous Change` compared such a
  line with an empty file.
- `Commit Details` says when a shallow clone ends at the commit of the line you are in, so that the line can be older, and names no pull request
  beside the author then. In Plumbline Review, `Base not found` says that the clone may end before the base and what brings the rest, and
  `Open File` says when a shallow clone hides whether the commits are checked out. It said that they are not.

## 1.0.2

### Patch Changes

- The hover at the end of a line has the same width in every editor. In a split window or a comparison it was as narrow as its editor, so its
  lines broke once more and the changed line below them could only be reached by scrolling. It goes over the editor beside it now.
- On the page of the extension, the logo and the links to the changelog and to `NOTICE.md` lead to where these files are now: they moved in the
  repository.

## 1.0.1

### Patch Changes

- The graph no longer asks GitHub about every commit that you scroll past, and its `State` column is gone: the numbers came late and were
  the same in row after row. Open the menu of a commit instead. GitHub is asked about that one commit then, and `Open Pull Request` opens
  the page or says why it cannot. The details of a commit show its pull request as before. A merge keeps the title that git has for it,
  so that no title changes while you read.
- A question with several ways, such as a reset in the graph, waits until the way that you chose is read, and only `Cancel` works until
  then. When that way turns out not to be possible, the question stays, says why, and keeps what you wrote. It could show one way as chosen
  beside the words of another one.
- A switch to a branch of a remote in the graph, such as `origin/topic`, now goes to your own `topic` when you have one. Before, it
  only tried to create a branch and then said that the name is taken. You are asked once, and `Pull after the switch` brings your
  branch up to date as `Pull` does; turn it off to switch only. When you are on that branch already, and it
  follows the one of the remote, the pull begins at once. When your branch does not follow that one, or is checked out in another
  worktree, the question says so and lets you create a branch with another name.

## 1.0.0

### Major Changes

- The first version, for macOS, Linux and Windows.

  - See at the end of a line who changed it, when and why, with its pull request; hover for the whole commit.
  - Follow the history of a line, a function or a file in the side bar, or color a whole file by age.
  - Work in the branch graph: fetch, pull, push, switch, merge, rebase, cherry-pick, squash and stash.
  - Review pull requests of GitHub file by file. Nothing that you write goes out before you press `Send to GitHub`.
  - Have commit messages written by Claude or Codex, or with an API key of Anthropic or OpenAI. The first press asks who writes, and
    nothing goes out before you choose.
