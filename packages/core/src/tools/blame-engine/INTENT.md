# blame-engine — Blame Engine

## Purpose

Runs one whole-file blame per file at the viewed `HEAD`, accepts only complete
output, stores the line-to-commit table as a shared cache entry, and reads display
names and summaries separately per clone. The rules are
the cards `bl-1` to `bl-12`; this file records only the
boundary.

## Always do

- Parse blame output as bytes and reject the whole output on any failed check
  (card `bl-3`); a truncated output is never stored or shown.
- Keep author, committer, mail, summary and time out of a shared entry (card `bl-4`);
  read them through `createCommitInfoReader` into the worktree's memory (card `bl-5`).
- Get keys from `key-memory`; this module never computes a last changing commit.
- Leave a shared entry untouched when a recheck disagrees; mask the result in that
  worktree only (card `km-4`).

## Ask first

- Changing the entry byte layout or `ENTRY_FORMAT_VERSION`; every stored entry of the
  old layout stops being read.
- Running blame in a partial clone without a user action (card `bl-10`).

## Never do

- Store a blame of unsaved or uncommitted content in the shared cache.
- Draw anything or import `vscode`.
