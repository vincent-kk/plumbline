# graph — The Branch Graph

## Purpose

Shows the commits of a repository as a graph and changes the repository from there. It is one product of four parts:
`data` reads, `actions` changes, `host` stands behind the page, and `view` draws it. The first two need no editor and are in
`packages/features/src/graph/`.

## Always do

- Give out only what `extension` needs to make the tab of the graph; it takes the operations from `packages/features` itself. The parts are the
  matter of the graph alone, and use each other by their own entry points.

## Ask first

- Another part, or an edge that goes back: `data` knows no other part, `actions` knows `data`, `host` knows both, and `view`
  takes types of `actions` and `host`, and the pattern of a search.

## Never do

- Let another product use a part. What two products need goes to `tools/`.
