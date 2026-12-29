# graph/data — The Data of the Branch Graph

## Purpose

Reads the references, the commits and the uncommitted changes of a worktree with local git, and
gives them as number arrays and texts for a view to draw. It places no lane; that is
`graph/view`. Its entry point has what `graph/actions` uses; a view adds what it needs. Tests and
measurements read its files.

## Always do

- Give git the ids of commits to start from, never names: git looks up every name in every
  folder of references, which took thirty times as long with two thousand of them.
- Keep the structure of the graph in arrays of numbers and the texts apart from it.
- Say when a shallow clone left the parents of a commit out.

## Ask first

- Reading references of another namespace; tools keep hundreds of their own beside the user's.
- Calling a branch inactive by anything but the age of its last commit.

## Never do

- Write to the repository, its commit-graph included.
- Let a read fetch; nothing here is what a user pressed for.
- Import `vscode`, or anything of `graph/view`.
