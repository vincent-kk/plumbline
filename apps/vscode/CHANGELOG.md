# plumbline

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
