# graph/actions — What Changes the Repository from the Graph

## Purpose

Carries out what a user picks in the branch graph: branches, commits, tags, stashes, remotes, and
joining or reordering commits. Each operation is a preview, which changes nothing and gives the facts
that a confirmation tells, and a run, which needs that preview and starts git. Its entry point has what
the host of a view uses; tests read its files.

## Always do

- Change a repository only through the `GitWriter` it is given, and read it through the reader.
- Read the facts of a preview again before a run, while the repository is held, and refuse when
  they differ.
- Give the id of every commit, tag and stash that a run removes, so that a user can get it back. Files that git
  writes over have none.
- Leave to git what it does with files and commits. State what was read and repeat what git says; foretell nothing.
- After a call that did not end well, leave the repository as git left it. The user chooses the way back.

## Ask first

- An operation or an option that the graph does not have yet.
- Any new way to lose something without the user being told before.

## Never do

- Run what was not previewed, or run a preview twice.
- Reset, abort, clean, fetch or push because another call failed.
- Read the words of git's messages for more than whether a sign-in or a host is missing, or a branch on a remote is not
  where it was expected.
- Import `vscode`, choose a text for the screen, or open a terminal.
