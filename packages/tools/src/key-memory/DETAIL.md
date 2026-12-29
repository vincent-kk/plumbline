# key-memory — Contract

## Requirements

The requirements are the cards `km-1` to `km-4`.
This document records the decisions of this module and the acceptance
groups the tests bind.

## API Contracts

- `BlameKey` holds no entry format version: `blame-engine` owns its entry format and adds
  the version when it turns the key into cache bytes, so this module never imports
  `blame-engine`.
- `keyFor` notices a `HEAD` different from the one it last saw and applies card
  `km-2` before it answers, so nobody has to tell it of a move. Requests that see the same move wait for one transition.
- `keyAt` gives the key at a commit that is not `HEAD`, such as one side of a comparison. Through `keyFor` it would count as a move of
  `HEAD`, and end the masks of the files that are open. It waits for a move that runs, remembers nothing, and gives the same
  key as `keyFor` does with that commit as `HEAD`, so that both share a cache entry.
- A `shallow` or `info/grafts` file that does not exist hashes to the empty string;
  an existing file hashes to the hexadecimal SHA-256 of its bytes. The paths come
  from `rev-parse --git-path` once per worktree; the files are hashed for every key
  (card `km-1`), and a changed hash forgets the worktree's commits, which were found
  under the old boundary. The hashes and the git version are compared together, once a
  lookup has both, so when the version cannot be read, the next request forgets. A file
  that exists but cannot be read makes that request reject. A lookup that started before a `reset` or a hash change answers its caller
  but is not remembered.
- Every key lookup asks the runner for the git version, which the runner answers
  from memory until the git executable changes. A version other than the one the
  worktree's memory was built under forgets all of it, commits, masks and file
  paths, before the lookup uses any of it (cards `km-1`, `km-2`): a newer git may
  name another last changing commit or blame differently.
- A path is passed to git as its UTF-8 decoding; a path whose bytes are not UTF-8
  cannot be keyed exactly.
- A mask belongs to a worktree, a path and the `HEAD` it was recorded at. Whatever
  forgets commits for the whole worktree ends its masks too: a `HEAD` move, a changed
  `shallow` or `info/grafts` hash, a changed git version and a `reset` (card `km-4`). A
  mask kept across one of them would show a table made under the old boundary.
- Every such end starts a new mask era of the worktree. `mask` takes the era its recheck
  started in and records nothing when that era is over, so a recheck that finishes late
  cannot mask under the new boundary. A caller that remembers which rechecks ran keeps
  the era with them, because an ended mask needs its recheck again at the same `HEAD`.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-key-memory-key — key material and memory

- The key carries the last changing commit, path, options, file hashes and git
  version; an untracked path has no key; a remembered path asks git once; a `reset`
  reads the hashes again; a changed git version forgets the worktree's memory; a changed
  `shallow` or grafts file and a `reset` end the masks, and each end starts a new era. A
  signal ends every read on the way to a key, and the next request finds the right one.

### AC-key-memory-head-move — forgetting on a HEAD move

- A first-parent move forgets exactly the listed paths and every kept answer equals
  a fresh `rev-list -1`, also under hostile `log.diffMerges` and `diff.relative`;
  any other move forgets everything; concurrent requests run one transition; masks
  clear on a move.

### AC-key-memory-at — the key at another commit

- It equals the one that the commit has as `HEAD`, leaves the commits, the masks and the era of `HEAD` as they are, and is right
  also while `HEAD` moves to that commit.

## Last Updated

With every change to the key material, the forgetting rules or the masks.
