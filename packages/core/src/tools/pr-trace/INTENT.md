# pr-trace — From a Commit to its Pull Request

## Purpose

Decides the pull request number of a commit and how sure it is, by the cards `prt-1` to
`prt-13`: local rules on titles and merges first, and
GitHub's answer, through the `github` module, for what they leave open. It also tells by which merges a commit came into a
branch, from the repository alone. This file records only the boundary.

## Always do

- Run every git call as a background call; none of them is a user action.
- Give a local answer as unconfirmed, whatever its title says; only GitHub confirms.
- Check whether a commit is on the base's first-parent chain before looking for the merge
  that brought it in; a commit on the chain was brought in by none.

## Ask first

- Changing a local rule: the stored sample (`verify:pr-rules`) is the measure of it.
- Reading the text of a pull request.

## Never do

- Send a request or start `gh`; `github` does.
- Use the checked-out branch to choose between pull requests.
- Import `vscode`.
