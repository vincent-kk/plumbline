---
'plumbline': patch
---

The graph no longer asks GitHub about every commit that you scroll past, and its `State` column is gone: the numbers came late and were
the same in row after row. Open the menu of a commit instead. GitHub is asked about that one commit then, and `Open Pull Request` opens
the page or says why it cannot. The details of a commit show its pull request as before. A merge keeps the title that git has for it,
so that no title changes while you read.
