import type { CacheStore } from '../../types/cacheStore';
import type { HandleCache } from '../lib/read/createHandleCache';

/** Where the newest record of a slot sits. */
export interface IndexEntry {
  /** The shard number. */
  readonly shard: number;
  /** The record's first byte in the shard file. */
  readonly offset: number;
  /** The payload length: slot and value. */
  readonly length: number;
}

/** A CRC-checked record a scan found. */
export interface ScannedEntry {
  /** The slot in lowercase hexadecimal. */
  readonly slot: string;
  readonly offset: number;
  readonly length: number;
}

/** What one scan of a shard's bytes found. */
export interface ScanOutcome {
  /** Records in file order; a later one of a slot wins. */
  readonly entries: ScannedEntry[];
  /** The file offset the next scan resumes at. */
  readonly scannedTo: number;
  /** Damaged or torn records passed over. */
  readonly corrupt: number;
}

/** A roll-over an appender made: a new shard, or one another process made first. */
export interface ShardRoll {
  /** Whether this process created the shard. */
  readonly created: boolean;
  /** The temporary file left behind, for maintenance to delete. */
  readonly temp: string;
  /** The code of a hard link that failed other than with `EEXIST`; no shard was made. */
  readonly linkError?: string;
}

/** What the store knows of one shard file. */
export interface ShardState {
  /** The header's format version; only version 1 shards are scanned and appended to. */
  readonly version: number;
  readonly salt: Buffer;
  /** Where the next scan resumes. */
  readonly scannedTo: number;
}

/** How the index was built when the store started. */
export interface IndexReport {
  readonly shards: number;
  readonly entries: number;
  /** Shards loaded from their index files, plus any records past the covered bytes. */
  readonly fromIndexFiles: number;
  /** Version 1 shards scanned from their header on. */
  readonly scanned: number;
  readonly ms: number;
}

/** The two limits of card `cs-7`, read at every maintenance pass. */
export interface ShardLimits {
  /** Shards and index files together may hold this many bytes. */
  readonly maxBytes: number;
  /** A closed shard unused for longer leaves. */
  readonly maxIdleMs: number;
}

/** What {@link createDiskCacheStore} needs. */
export interface DiskCacheStoreOptions {
  /** The store folder; created with mode 0700 when missing. */
  readonly folder: string;
  readonly limits: () => ShardLimits;
  /** The clock of idle eviction; defaults to `Date.now`. */
  readonly now?: () => number;
  /** The roll-over size; defaults to 16 MiB. Tests use small shards. */
  readonly rollBytes?: number;
  /** Runs a task later, off the user path; defaults to a timer that holds no process open for a task with a delay. */
  readonly defer?: (task: () => void, delayMs: number) => { cancel(): void };
  /** Receives one line per index load and maintenance pass: counts and times only. */
  readonly log?: (line: string) => void;
  /** Whether a process lives; defaults to signal 0. */
  readonly isAlive?: (pid: number) => boolean;
}

/** The disk store: a `CacheStore` that is ready once its index is loaded. */
export interface DiskCacheStore extends CacheStore {
  /** Resolves once the index is loaded and caught up; never rejects. */
  readonly ready: Promise<IndexReport>;
  /** Runs one maintenance pass now, as the schedule does. */
  maintain(): Promise<MaintenanceReport>;
  /** Stops its timers and closes its files. */
  close(): void;
}

/** What one store instance holds in memory. */
export interface StoreState {
  readonly folder: string;
  /** The newest record per slot, by slot in hexadecimal. */
  readonly index: Map<string, IndexEntry>;
  readonly shards: Map<number, ShardState>;
  /** Slots read in this session (card `cs-4`). */
  readonly readSlots: Set<string>;
  /** Open read handles of shards. */
  readonly handles: HandleCache;
}

/** What one maintenance pass did. */
export interface MaintenanceReport {
  /** Shards and index files together after the pass. */
  readonly diskBytes: number;
  readonly evictedForSize: readonly number[];
  readonly evictedIdle: readonly number[];
  /** Entries read this session appended again before their shard left. */
  readonly rescuedEntries: number;
  readonly indexFilesWritten: number;
  readonly tempsRemoved: number;
  /** Whether the last shard number was full and the store was emptied. */
  readonly restarted: boolean;
  readonly ms: number;
}
