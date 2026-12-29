# shard-store — Contract

## Requirements

The requirements are the cards `cs-3` to `cs-11`.
This document records the disk format, the decisions of this module,
and the acceptance groups the tests bind. `openCacheStore` of the parent builds the store with
`createDiskCacheStore`; a program chooses the folder with `resolveCacheFolder`.

## API Contracts

### Disk format

All numbers are little-endian. Every file lives directly in the store folder.

| File                                          | Layout                                                                                                                                                                                                                                                   |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shard `NNNNNNNNNN.shard`, 10 decimal digits   | Header of 16 bytes: `PLSH` (4), version 1 (u16), reserved 0 (u16), random salt (8); then records                                                                                                                                                         |
| Record                                        | `PLRC` (4), payload length (u32, at least 16), CRC-32 (u32) of salt, `PLRC`, length bytes and payload; payload = slot (16) + value                                                                                                                       |
| Slot                                          | The first 16 bytes of `SHA-256(UTF-8 namespace, 0x00, key)`                                                                                                                                                                                              |
| Index `NNNNNNNNNN.index`                      | `PLIX` (4), version 1 (u16), reserved 0 (u16), body length (u32), `zlib.crc32` of the body (u32); body = the shard's salt (8), covered bytes (u32), entry count (u32), entries of slot (16), offset (u32), payload length (u32), in ascending slot order |
| Temporary `.tmp-<host>-<boot>-<pid>-<random>` | Host: the first 8 hexadecimal digits of `SHA-256(os.hostname())`. Boot: the first 8 characters of `/proc/sys/kernel/random/boot_id` on Linux, elsewhere the boot time in Unix seconds, `unknown` when neither can be read. Random: 8 hexadecimal digits  |

The store folder is `~/Library/Caches/plumbline/shards` on macOS,
`$XDG_CACHE_HOME/plumbline/shards` on Linux, or `~/.cache/plumbline/shards` when that
variable is empty or not absolute, and `%LOCALAPPDATA%\plumbline\shards` on Windows, which is
`AppData\Local` of the home where the variable is missing. The folder is created with mode 0700 and
files with 0600; Windows keeps no mode, and the rights of the user's own folder hold there.

### Decisions

- **Record order.** A record's number is (shard, offset): a later shard wins, and
  within a shard a later offset wins. Shard numbers only grow. A shard is created by
  hard-linking a temporary file that already holds the full header, so a shard that
  exists has a complete header and two processes cannot both create one; the loser
  appends to the winner's shard. An appender opens a shard without creating it, so a shard
  deleted between the listing and the open stays gone. Once shard `0xFFFFFFFF`
  exists, the next maintenance deletes every shard and index file, so numbering
  starts again at 0; until then appends go to that shard while they fit and stop
  after.
- **Roll-over** (card `cs-4`). An append goes to the newest shard when that shard
  holds only its header or when the record keeps it within the roll size; otherwise
  the appender rolls over first. One writer therefore never makes a shard larger than
  the roll size; writers that decide at the same moment can each add one record past
  it.
- **Where an own record sits.** Node cannot read an `O_APPEND` file's position, so a
  `put` finds its record by scanning the shard's tail after the write. The index is
  built only from CRC-checked scans and index files.
- **Scanning.** A record header with a payload length below 16 or above 4 MiB + 16 is
  damage: the scan searches for the next `PLRC`. A header whose record runs past the
  end of the file is a record still being written, unless a CRC-valid record that ends
  inside the file follows it; then it is a torn record left by a short write and the
  scan goes past it. Only the first case stops the scan, and the next scan resumes
  there.
- **Bounded scans** (card `cs-6`). A damaged or forged shard must not stall the
  extension host or hold memory without end. A scan reads a tail in windows of twice
  the largest record (8 MiB + 56 bytes), so each read moves it on by at least one
  largest record, and remembers the next valid record it found, so each record magic
  is checked at most twice. The checksum work of one read stops at twice its bytes
  plus 1 MiB, which honest records never reach, and ends the scan there; the next
  scan resumes where it stopped. A shard larger than 16 MiB plus 16 largest records is not
  scanned: rolling cannot explain it. An index entry whose length is below 16 or above
  4 MiB + 16, whose offset is inside the shard header, or whose record ends past the
  covered bytes throws the whole index file away.
- **Short programs.** The load of the index keeps the process alive, and maintenance never does. A command that waits for
  `ready` would else end with success and without an answer, and one that has answered would stay for seconds.
- **Readiness.** `ready` resolves once index files are read, the remaining shards are
  scanned, and one catch-up has run. Until then `get` answers `undefined` at once; a
  `put` appends and its record is picked up by that catch-up.
- **Catch-up.** A `put`, and a `get` that misses, scan every shard from the newest one
  scanned before up to the newest in the folder, from where each scan stopped. Shards
  are few (32 at 512 MiB), so a listing and a few `fstat` calls per miss cost little
  beside the blame that follows a miss.
- **Index files.** The process that creates a shard writes the index file of the
  shard it closed, after a delay; maintenance writes any that are missing. Covered
  bytes are where the scan stopped, and a load scans past them, because a process that
  still had the old shard open may have appended once more. An index file whose CRC,
  version, salt or covered bytes do not match its shard is ignored and the shard is
  scanned. The newest shard is always scanned.
- **Other versions.** A shard whose header is not version 1 is not appended to,
  scanned or indexed; it counts toward the size limit and leaves by the same order.
- **Values.** A value above 4 MiB is not written and reads as a miss (the kill test
  reaches 4 MiB).
- **Disk use.** Maintenance counts the disk use from the sizes of the shard and index
  files it lists, with no separate ledger, because shards are few (card `cs-6`).
  `stats` reads the in-process index, never the folder.
- **Last use.** A shard's modification time is its last use: appends update it, and
  maintenance sets it to now for shards that hold an entry read in this session.
- **Maintenance**, one pass at a time, 10 seconds after `ready`, 5 seconds after this
  process created a shard, and every 6 hours:
  1. List the folder; delete index files whose shard is gone.
  2. Write the index files of closed version 1 shards that have none, or one a load
     would not use.
  3. Set the modification time of shards that hold an entry read this session.
  4. Delete closed shards whose modification time is more than `maxIdleMs` ago.
  5. While shards and index files together exceed `maxBytes` and more than one shard
     is left: catch up, append again every entry read this session whose newest
     record is in the oldest shard, then delete that shard's index file and the shard.
  6. Delete temporary files whose owner is gone and that are 10 minutes old, or any
     24 hours old. The owner is gone when the host and boot match this process and the
     pid is not alive, or when the host matches and the boot differs; for another host
     only the 24 hour rule applies. Boot times within 2 seconds count as one boot.
     The newest shard is never deleted, except by the restart of numbering.
- **Closing.** A closed store settles `ready`, schedules and runs no maintenance,
  answers every `get` with a miss and writes nothing, so an engine call still in
  flight at disposal opens no file again.
- **Deleted shards.** A process that has a deleted shard open keeps reading it; one
  that opens it after the deletion gets a miss.
- **What cannot be read or written.** A shard that cannot be read is passed over, as is one that cannot be opened, also by who writes:
  the next number is made then,
  but none after one that this process made itself and could not open. It still counts toward the size limit and leaves by the same order. A folder that was deleted is made again by the next `put`. When a
  write fails, one log line of the session names the error code, since nothing else shows that every answer is lost.
- **No hard links** (card `cs-4`). When the hard link that creates a shard fails for
  any reason other than `EEXIST`, the store deletes the temporary file, writes nothing
  more to disk for the session and keeps every later `put` in a memory store, which
  `get` reads before the disk; one log line names the error code. Without it, each
  `put` on such a file system would leave a temporary file for 24 hours.

### Limits

- On a file system without hard links nothing reaches the disk, so other windows and
  later sessions do not share the session's answers.
- Power loss, operating system crashes and network file systems are not covered; the
  kill tests show safety against process kills only.
- The delays of maintenance are policy values without measurement.
- A value another process puts for a key between a pass's catch-up and its rescue of
  that key loses to the rescued older value. Blame values never change under one key;
  a namespace whose values do change must tolerate an older one that comes back, as `pr-trace` does with one
  entry for each kind of answer.

## Acceptance Criteria

### AC-shard-store-format — formats and names

- Records, shard headers and file names round-trip, the CRC covers salt, magic,
  length and payload, and slots differ by namespace.

### AC-shard-store-folder — cache folder

- macOS, Linux with and without `XDG_CACHE_HOME`, a relative variable, Windows with and without
  `LOCALAPPDATA`, and an empty home give the folders above or none.

### AC-shard-store-append — appending

- One write per record, roll-over at the size, one shard created by racing appenders,
  appenders following a newer shard, refused values and versions, and the end of
  numbering.

### AC-shard-store-scan — scanning and reading

- Later records win, a record being written stops the scan and a torn one does not,
  damage is skipped, a flipped byte fails both scan and read, and deleted shards read
  from open handles only. Torn headers and dense forged headers scan in linear time,
  a tail read in windows gives the records of one read, and an oversized shard is
  skipped, as is one that cannot be read.

### AC-shard-store-index-file — index files

- An index built from index files equals one built by scanning, per key, and a
  missing, damaged, mismatched or out-of-range index file falls back to a scan.

### AC-shard-store-store — the store

- The `CacheStore` contract holds across instances, a lookup before `ready` is a miss
  without waiting, and records of other instances are found after a catch-up. A folder that is gone is made again; a
  write or a pass that fails is told by its code.

### AC-shard-store-short-process — a program that ends soon

- A process that does nothing but wait for `ready` hears of it, and then ends by itself while the store is still open.

### AC-shard-store-link-failure — hard link failure

- A failed link other than `EEXIST` is reported with its code and creates no shard,
  and the store then keeps the session in memory, logs it once and leaves no
  temporary file.

### AC-shard-store-maintenance — maintenance

- The size limit evicts oldest first and rescues entries read this session only when
  their newest record is in the evicted shard, idle shards leave and read ones stay,
  `get` and `put` delete nothing, temporary files follow the owner rules, and the end
  of numbering empties the store.

### AC-shard-store-kill — killed writers

- Eight writers and four readers killed at random lose no committed record, read no
  damaged value, and leave index files equal to a scan.

## Last Updated

With every change to the disk format, the folder rules or the maintenance order.
