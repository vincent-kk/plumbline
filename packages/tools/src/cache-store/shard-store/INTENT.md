# shard-store — Disk Cache Store

## Purpose

The disk implementation of the shared `CacheStore`: entries go as records into
append-only shard files under one folder that every window and clone of one user on
one host shares. It keeps an in-memory index of where each entry's newest record
sits, writes an index file beside each closed shard, and empties itself by whole
shards, off the user path. The rules are cards `cs-3` to `cs-11`;
the disk format and the decisions the cards
leave open are in `DETAIL.md`.

## Always do

- Answer a lookup made before the index is ready as a miss, without waiting.
- Check length, magic, slot and CRC on every read; a record that fails is a miss.
- Delete files only in `lib/maintain/`, from scheduled maintenance, never during a
  `get` or a `put`.
- Let the record with the highest (shard, offset) win, across processes.

## Ask first

- Changing the shard, record, index or temporary file format; files of older formats
  stay on users' disks.
- Changing the roll-over size, the value size limit or the maintenance schedule.

## Never do

- Rewrite a record in place, or append to a shard whose header version is not 1.
- `fsync` or compress (card `cs-6`).
- Throw from `get` or `put`, or block them on maintenance.
