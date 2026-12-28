/** The fixed parts of the disk format in this module's `DETAIL.md`. */
export const SHARD_FORMAT = {
  shardMagic: Buffer.from('PLSH'),
  recordMagic: Buffer.from('PLRC'),
  indexMagic: Buffer.from('PLIX'),
  /** The only shard, record and index file version this code writes and reads. */
  version: 1,
  shardHeaderBytes: 16,
  recordHeaderBytes: 12,
  slotBytes: 16,
  indexHeaderBytes: 16,
  /** Salt (8), covered bytes (4) and entry count (4) at the start of an index body. */
  indexBodyHeaderBytes: 16,
  indexEntryBytes: 24,
  /** The largest value written; larger ones read as misses. */
  maxValueBytes: 4 * 1024 * 1024,
  /** The highest shard number; reaching it restarts numbering (card `cs-6`). */
  lastShard: 0xffffffff,
  nameDigits: 10,
} as const;

/** The shard size at which the next append rolls over (card `cs-4`). */
export const ROLL_BYTES = 16 * 1024 * 1024;

/** The bytes of the largest record: its header, slot and largest value. */
const MAX_RECORD_BYTES =
  SHARD_FORMAT.recordHeaderBytes +
  SHARD_FORMAT.slotBytes +
  SHARD_FORMAT.maxValueBytes;

/**
 * Bounds that keep a damaged or forged shard from stalling the extension host or
 * holding memory without end (card `cs-6`).
 */
export const SCAN_LIMITS = {
  /**
   * The bytes one read of a shard tail takes: twice the largest record, so a record
   * that starts a read always fits and each read moves the scan on by at least one
   * largest record.
   */
  windowBytes: 2 * MAX_RECORD_BYTES,
  /** The checksum work one scan may spend beyond twice the bytes it scans. */
  crcSlackBytes: 1024 * 1024,
  /**
   * A shard past this size is not scanned. Rolling leaves at most one record per
   * writer past `ROLL_BYTES`; 16 largest records cover any overrun seen.
   */
  maxShardBytes: ROLL_BYTES + 16 * MAX_RECORD_BYTES,
} as const;

/** When maintenance runs (this module's `DETAIL.md`); policy values without measurement. */
export const MAINTENANCE_DELAYS = {
  afterReadyMs: 10_000,
  afterNewShardMs: 5_000,
  everyMs: 6 * 3_600_000,
} as const;
