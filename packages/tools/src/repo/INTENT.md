# repo — Repository Discovery and Watching

## Purpose

Finds the worktree a file belongs to, tells whether it is a partial clone, and
reports when its `HEAD`, references, `shallow` file or `info/grafts` file may have
changed. The rules are the cards `repo-1` and `repo-2`;
this file records only the boundary.

## Always do

- Ask git from the folder that holds the file, never from a workspace folder, and
  remember the answer per folder (card `repo-1`); an answer of "not a repository"
  and a failure are never remembered.
- Watch folders, never single files: git writes a lock file and renames it, so a
  watch on one file can miss the change (card `repo-2`).
- Treat a watch event as "may have changed"; whoever reacts reads the new value
  through the `git` module.

## Ask first

- Remembering an answer for longer than the session, or forgetting it on other
  occasions than a change of workspace folders and a vanished git folder.

## Never do

- Use the built-in git extension's repositories or events (card `repo-2`).
- Import `vscode`; this module runs under Node alone, so its tests need no editor.
- Start git other than through the `git` module.
