# pull-request — The Review of a Pull Request

## Purpose

Shows the pull requests of a repository, opens the changes of one beside each other, and sends a review of it. It is one
product of three parts: `diff` finds the changes with local git, `host` stands behind the page and in the editors, and `view`
draws the page. `diff` needs no editor and is in `packages/features/src/pull-request/`.

## Always do

- Give out only what `extension` needs to make the reviewer. It takes the changes of two commits from `packages/features` itself, also for the
  graph. The parts use each other by their own entry points.

## Ask first

- Another part, or an edge that goes back: `diff` knows no other part, `host` knows `diff`, and `view` takes types of `host`.

## Never do

- Let another product use a part. What two products need goes to `tools/`.
