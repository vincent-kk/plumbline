---
'plumbline': patch
---

A switch to a branch of a remote in the graph, such as `origin/topic`, now goes to your own `topic` when you have one. Before, it
only tried to create a branch and then said that the name is taken. You are asked once, and `Pull after the switch` brings your
branch up to date as `Pull` does; turn it off to switch only. When you are on that branch already, and it
follows the one of the remote, the pull begins at once. When your branch does not follow that one, or is checked out in another
worktree, the question says so and lets you create a branch with another name.
