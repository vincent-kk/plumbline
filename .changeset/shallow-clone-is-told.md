---
'plumbline-cli': patch
---

In a shallow clone, as many CI jobs make one, the answers no longer hide that older history is missing. `trace` named the pull request of
the commit at which the clone ends for every older line, as `confirmed`; now such lines are `unknown`, and `why` is `history-cut`. `pulls`
and `landed` have a new field `isShallow`: it is true when commits of a range can be missing, or be in its beginning already, when a
commit is `absent` that the branch can have all the same, or when it can have come into the branch before the merge that is told. In each
case the program says that `git fetch --unshallow` gets the rest.
