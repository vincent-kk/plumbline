---
'plumbline': patch
'plumbline-cli': patch
---

In a shallow clone a commit no longer gets the number of a pull request that was merged after it. It got one when a later branch was built on
the commit and the history between both was missing. Such a number was also kept for the other clones of the repository, so numbers that
were found without GitHub are looked for once more.

A commit that was pushed before the clone ends is looked up on GitHub. It was said to be on no remote branch. When you fetch the rest of the
history, the answers follow at once; before, they stayed until the next push or fetch moved a branch.
