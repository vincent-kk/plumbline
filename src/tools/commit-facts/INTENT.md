# commit-facts — What Is Read and Said of a Commit

## Purpose

Reads what git knows of one commit, once for all who show it, and holds what is said of it wherever it is shown: the name of the
author, with `(You)` behind the user's own, the links in its message, the kinds of its changed files, and the names of what can be done with it.

## Always do

- Take every text of a commit as written by somebody else. Read it up to a limit, in a time that grows only with its length.
- Where the author of one commit, pull request or comment is shown, mark the user's own name by `ownName`: `Ann (You)`. A
  text that shares its line with the code or the status bar has `You` by `nameInLine`. The rows of a list have the name alone, since the mark would repeat in row
  after row.
- Keep it free of `vscode`, and the entry point loadable in a browser.

## Ask first

- Another git call for each commit: it is made for every line on which the cursor rests.

## Never do

- Write `(You)` outside this module. A new screen takes the name from here.
- Start git; what reads is passed in.
- Open, copy or tell anything. That is what `commit-acts` does.
