# pull-request/host — The Pull Request Reviewer

## Purpose

Shows the pull requests of a repository, and the commits and files of one of them, and opens those files
in VS Code's own diff editors. It holds what is known of them and tells it to the page of `pull-request/view`. The rules are the cards `prv-1` to `prv-11`;
this file records only the boundary.

## Always do

- Ask GitHub and fetch only because the user pressed something or sees the view, also one that VS Code
  restores; a view that nobody sees asks for nothing.
- Take what the page says for the words of a stranger: read its shape, and act only on what was told before.
- Keep every text of the host in `constants/presentation.ts`, where all of them can be changed. The
  words for GitHub's failures are those of `pull-words`.
- Show how many files the filters hide.
- Write to GitHub only for a press on `Send to GitHub`, and look for a review whose answer was lost before another one.
- Keep what the user wrote, or give it back and say why it was not kept.

## Ask first

- Showing anything of a pull request outside its view and the comparisons that it opens, or keeping anything of it past the
  window but the ticks, the comments and the form of a review that were not sent, and where its button for the branch switched from.
- Checking out anything but by a press on that button.

## Never do

- Start git, read the cache or send HTTP; data comes through the injected dependencies.
- Set a timer, but for the pause before the form of a review is written down; or follow a change of the window's focus, or of
  references but for what is checked out in the worktree of the pull request that is read.
