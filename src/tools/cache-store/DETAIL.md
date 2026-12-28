# cache-store — Contract

## Requirements

The requirements are the cards `cs-1` to `cs-11`.
This document records the decisions of this module.

## API Contracts

- A later `put` of the same namespace and key wins, as the highest record number wins
  in the disk store (card `cs-6`); callers never see an older value after a newer
  `put` has resolved.
- The memory store copies a value on `put` and on `get`, because the disk store
  hands out fresh bytes too: a caller that changes a buffer it passed or received
  changes nothing stored.
- `stats().bytes` counts value bytes only.
- The memory store holds 64 MB of values, and those that nobody asked for longest go: it stands in for a whole session where there is no folder
  or no hard links, and an entry that went is only a miss. The setting for the size on the disk does not change this.
- The disk store is the child fractal `shard-store`; this module's entry point
  re-exports what the extension builds it with.

## Acceptance Criteria

### AC-cache-store-memory — memory store

- Namespaces stay apart, keys compare as bytes, the later `put` wins, values are
  copied, `stats` counts entries and value bytes, and those unused for longest go at the limit.

## Last Updated

With every change to the interface, to the memory store's contract or to what the
entry point re-exports.
