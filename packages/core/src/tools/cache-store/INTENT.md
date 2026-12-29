# cache-store — Shared Cache Store

## Purpose

Stores opaque byte entries by namespace and key for every feature that caches, and
counts what it holds. It never reads an entry, never stores names or mail, and never
drops an entry because of a repository event. The rules are
the cards `cs-1` to `cs-11`; this file records only
the boundary.

## Always do

- Keep the interface to `get`, `put` and `stats` (card `cs-2`), so the disk store and
  the memory store can take each other's place without a change in any caller.
- Treat keys and values as bytes: the module that writes an entry owns its format and
  version.
- Resolve `put` even when the write is lost; a lost write reads as a miss.

## Ask first

- Adding an operation to the interface; every implementation and caller follows it.

## Never do

- Interpret, filter or rewrite an entry's bytes.
- Forget entries on a commit, checkout or fetch; forgetting per event is
  `key-memory`'s job.
- Keep a separate cache for one feature (card `cs-1`).
