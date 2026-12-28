# revisions — What git Has, in VS Code's Editors

## Purpose

Shows versions of files that are in the repository and not on the disk: the read-only documents
that hold one of them, and the comparisons that VS Code makes of two. Every feature that opens a
past version opens it here, so a version looks and fails in one way wherever it was listed. It is
a tool that uses `vscode`, since documents and comparisons exist only there.

## Always do

- Read the address of a document as if it were forged: VS Code restores it and any extension may
  make one, and its parts reach git as a commit id and a path.
- Say in the document why a version cannot be shown. An empty one would look like a deleted file.

## Ask first

- Another kind of document; its address lives in the windows of users.
- Showing a file of the disk in place of a version: which one may stand for it is the caller's
  decision.

## Never do

- Start git; the contents come through the injected dependencies.
- Know a feature, such as blame or a pull request.
