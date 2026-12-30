---
'plumbline': patch
---

In the branch graph of a shallow clone, `Revert…` and `Cherry-Pick…` no longer run for the commit at which the clone ends. git takes that
commit for the first one, so a revert deleted every file it had, and not only what the commit had changed. `Drop Commit…`, a rebase and a
pull that rebases stop as well where they would make commits again that the other side can have already. Each says that
`git fetch --unshallow` brings the rest of the history.

The numbers beside the branch are left out while the end of the clone can make them wrong, and counted again when you fetch the rest. The
questions before a merge, a pull and a push say when their numbers can be wrong, and the one before a branch is deleted when nothing tells
whether it is merged. `Show in Graph` tells a commit that lies before the end from one that is on no branch.
