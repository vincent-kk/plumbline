# key-memory — Per-Worktree Key Memory

## Purpose

Builds the cache key of a file's blame and remembers, per worktree, each file's last
changing commit, forgetting it when `HEAD` moves by the rules of
the cards `km-1` to `km-4`. It also records which
paths a background recheck masked. This file records only the boundary.

## Always do

- Build the key from the last changing commit, the path bytes, the blame options,
  the hashes of the `shallow` and `info/grafts` files and the git version (card
  `km-1`); never from a repository or clone identity, so clones share entries.
- Keep memory per worktree git folder; worktrees of one repository differ.
- Run every git call as a background call; none of them is a user action.

## Ask first

- Changing the listing commands of a first-parent move (card `km-2`); a hostile
  `log.diffMerges` or `diff.relative` setting breaks a listing without them.
- Keeping the memory beyond the session.

## Never do

- Hold blame output, names or mail; those belong to `blame-engine`.
- Forget cache entries; this module forgets only its own memory.
- Share memory between worktrees.
