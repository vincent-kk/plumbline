---
'plumbline': patch
---

In a shallow clone, the hover of a line says when the clone ends at its commit, so that the line can be older than what is shown. git gives
every older line to that commit, and its author, its time and its pull request stood there as if they were those of the line. The status bar
and the code lenses no longer name a pull request for such a line, and `Open PR`, `Copy PR Link` and `Review Pull Request…` say it when you
call them for the line of the cursor. `git fetch --unshallow` gets the rest of the history.
