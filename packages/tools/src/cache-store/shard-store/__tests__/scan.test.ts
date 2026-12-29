// filid:contract AC-shard-store-scan
import * as fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { growthOf, TOO_FAST } from '#tools/__tests__/helpers/growthOf';
import { SCAN_LIMITS } from '../constants/shardFormat';
import { encodeRecord } from '../lib/format/encodeRecord';
import * as recordCrc from '../lib/format/recordCrc';
import { slotHash } from '../lib/format/slotHash';
import { createDiskCacheStore } from '../lib/store/createDiskCacheStore';
import { createHandleCache } from '../lib/read/createHandleCache';
import { readRecord } from '../lib/read/readRecord';
import { readShardTail } from '../lib/scan/readShardTail';
import { scanRecords } from '../lib/scan/scanRecords';
import { scanShardTail } from '../lib/scan/scanShardTail';
import { manualTimers } from './helpers/manualTimers';
import { slotOf, storeFolder } from './helpers/storeFolder';

const SALT = Buffer.alloc(8, 3);
const record = (n: number, value = `value ${n}`) =>
  encodeRecord(SALT, slotOf(n), Buffer.from(value));
const slots = (scan: ReturnType<typeof scanRecords>) =>
  scan.entries.map((e) => e.slot.slice(0, 2));

describe('scanning and reading records', () => {
  let store: ReturnType<typeof storeFolder> | undefined;
  afterEach(() => store?.dispose());

  it('lists every record in order, a later record of a slot after the earlier one', () => {
    const bytes = Buffer.concat([record(1), record(2), record(1, 'newer')]);
    const scan = scanRecords(bytes, SALT, 16);
    expect(slots(scan)).toEqual(['01', '02', '01']);
    expect(scan.entries.map((e) => e.offset)).toEqual([16, 16 + 35, 16 + 70]);
    expect([scan.scannedTo, scan.corrupt]).toEqual([16 + bytes.length, 0]);
  });

  it('stops at a record still being written and finds it when the rest arrives', () => {
    const whole = Buffer.concat([record(1), record(2)]);
    const cut = scanRecords(whole.subarray(0, 50), SALT, 16);
    expect([slots(cut), cut.scannedTo, cut.corrupt]).toEqual([
      ['01'],
      16 + 35,
      0,
    ]);
    const rest = scanRecords(whole.subarray(35), SALT, 16 + 35);
    expect([slots(rest), rest.scannedTo]).toEqual([['02'], 16 + 70]);
  });

  it('goes past a torn record when a complete record follows it', () => {
    const torn = record(2, 'x'.repeat(100)).subarray(0, 20);
    const bytes = Buffer.concat([record(1), torn, record(3)]);
    const scan = scanRecords(bytes, SALT, 16);
    expect([slots(scan), scan.corrupt, scan.scannedTo]).toEqual([
      ['01', '03'],
      1,
      16 + bytes.length,
    ]);
  });

  it('skips damage between records and an out-of-range length', () => {
    const tooShort = Buffer.from(record(4));
    tooShort.writeUInt32LE(8, 4);
    const bytes = Buffer.concat([
      record(1),
      Buffer.from('garbage!'),
      tooShort,
      record(3),
    ]);
    const scan = scanRecords(bytes, SALT, 16);
    expect([slots(scan), scan.corrupt]).toEqual([['01', '03'], 2]);
  });

  it('refuses a record with one flipped byte when scanning and when reading', () => {
    store = storeFolder();
    store.writeShard(0);
    const salt = fs.readFileSync(store.shardPath(0)).subarray(8, 16);
    const bytes = Buffer.from(
      encodeRecord(salt, slotOf(1), Buffer.from('value')),
    );
    fs.appendFileSync(store.shardPath(0), bytes);
    const handles = createHandleCache(store.folder);
    const entry = { shard: 0, offset: 16, length: 21 };
    expect(Buffer.from(readRecord(handles, entry, slotOf(1))!).toString()).toBe(
      'value',
    );
    bytes[bytes.length - 1] ^= 1;
    fs.writeFileSync(
      store.shardPath(0),
      Buffer.concat([
        fs.readFileSync(store.shardPath(0)).subarray(0, 16),
        bytes,
      ]),
    );
    expect(scanRecords(bytes, salt, 16).entries).toEqual([]);
    expect(
      readRecord(createHandleCache(store.folder), entry, slotOf(1)),
    ).toBeUndefined();
    handles.close();
  });

  it('misses when the slot or the length does not match the record', () => {
    store = storeFolder();
    store.writeShard(0);
    const salt = fs.readFileSync(store.shardPath(0)).subarray(8, 16);
    fs.appendFileSync(
      store.shardPath(0),
      encodeRecord(salt, slotOf(1), Buffer.from('value')),
    );
    const handles = createHandleCache(store.folder);
    expect(
      readRecord(handles, { shard: 0, offset: 16, length: 21 }, slotOf(2)),
    ).toBeUndefined();
    expect(
      readRecord(handles, { shard: 0, offset: 16, length: 20 }, slotOf(1)),
    ).toBeUndefined();
    expect(
      readRecord(handles, { shard: 1, offset: 16, length: 21 }, slotOf(1)),
    ).toBeUndefined();
    handles.close();
  });

  it('reads a deleted shard through a handle opened before, and misses with a new one', () => {
    store = storeFolder();
    store.writeShard(0);
    const salt = fs.readFileSync(store.shardPath(0)).subarray(8, 16);
    fs.appendFileSync(
      store.shardPath(0),
      encodeRecord(salt, slotOf(1), Buffer.from('kept')),
    );
    const entry = { shard: 0, offset: 16, length: 20 };
    const before = createHandleCache(store.folder);
    expect(readRecord(before, entry, slotOf(1))).toBeDefined();
    fs.rmSync(store.shardPath(0));
    expect(Buffer.from(readRecord(before, entry, slotOf(1))!).toString()).toBe(
      'kept',
    );
    expect(
      readRecord(createHandleCache(store.folder), entry, slotOf(1)),
    ).toBeUndefined();
    before.close();
  });

  it('keeps at most 64 shards open and closes the one used longest ago', () => {
    store = storeFolder();
    const handles = createHandleCache(store.folder);
    for (let n = 0; n < 65; n++) {
      store.writeShard(n);
      expect(handles.read(n, 0, 16), `shard ${n}`).toBeDefined();
    }
    fs.rmSync(store.shardPath(0));
    fs.rmSync(store.shardPath(64));
    expect(handles.read(64, 0, 16)).toBeDefined();
    expect(handles.read(0, 0, 16)).toBeUndefined();
    handles.close();
  });

  it('passes over 20,000 torn headers before a record in linear time', () => {
    const torn = Buffer.alloc(12);
    Buffer.from('PLRC').copy(torn);
    torn.writeUInt32LE(1024 * 1024, 4);
    const scanOf = (count: number) => {
      const headers = Array.from({ length: count }, () => torn);
      const bytes = Buffer.concat([...headers, record(1)]);
      return () => scanRecords(bytes, SALT, 16);
    };
    expect(growthOf(scanOf, 1_000)).toBeLessThan(TOO_FAST);
    const scan = scanOf(20_000)();
    expect([slots(scan), scan.corrupt]).toEqual([['01'], 20_000]);
  });

  it('bounds the checksum work on dense headers whose lengths fit the bytes', () => {
    const header = Buffer.alloc(12);
    Buffer.from('PLRC').copy(header);
    header.writeUInt32LE(1024 * 1024 - 16, 4);
    const dense = Buffer.alloc(24 * 1024 * 1024);
    for (let at = 0; at + 12 <= 16 * 1024 * 1024; at += 12) {
      header.copy(dense, at);
    }
    const bytes = Buffer.concat([record(1), dense]);
    const readAt = (buffer: Buffer, position: number) =>
      bytes.copy(buffer, 0, position - 16, position - 16 + buffer.length);
    // Each of a million headers has a sum over a megabyte. The bytes that are summed are counted, and not the time.
    const sums = vi.spyOn(recordCrc, 'recordCrc');
    const summed = () =>
      sums.mock.calls.reduce((all, [, , part]) => all + part.length, 0);
    const scan = scanRecords(bytes, SALT, 16);
    const most = 2 * bytes.length + SCAN_LIMITS.crcSlackBytes + 1024 * 1024;
    expect(summed()).toBeLessThan(most);
    sums.mockClear();
    const windowed = scanShardTail(readAt, SALT, 16, 16 + bytes.length);
    expect(summed()).toBeLessThan(2 * most);
    sums.mockRestore();
    expect([slots(scan), windowed.entries]).toEqual([['01'], scan.entries]);
  });

  it('scans a tail in bounded reads to the same records as one read', () => {
    const bytes = Buffer.concat(
      Array.from({ length: 600 }, (_, n) =>
        record(n % 250, 'v'.repeat(32 * 1024 + n)),
      ),
    );
    const reads: number[] = [];
    const readAt = (buffer: Buffer, position: number) => {
      reads.push(buffer.length);
      return bytes.copy(
        buffer,
        0,
        position - 16,
        position - 16 + buffer.length,
      );
    };
    const windowed = scanShardTail(readAt, SALT, 16, 16 + bytes.length);
    const whole = scanRecords(bytes, SALT, 16);
    expect(windowed.entries).toEqual(whole.entries);
    expect(whole.entries).toHaveLength(600);
    expect([windowed.scannedTo, windowed.corrupt]).toEqual([
      whole.scannedTo,
      whole.corrupt,
    ]);
    expect(reads.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...reads)).toBeLessThanOrEqual(SCAN_LIMITS.windowBytes);
  });

  it('skips a shard larger than rolling and the value limit explain', () => {
    store = storeFolder();
    store.writeShard(3, record(1));
    const size = 128 * 1024 * 1024;
    fs.truncateSync(store.shardPath(3), size);
    expect(readShardTail(store.folder, 3, 16)?.scan).toEqual({
      entries: [],
      scannedTo: size,
      corrupt: 0,
    });
  });

  it('goes past a shard that cannot be read, and finds all others', async () => {
    store = storeFolder();
    // A folder can be opened like a file, and gives an error when it is read.
    fs.mkdirSync(store.shardPath(1));
    expect(readShardTail(store.folder, 1, 16)).toBeUndefined();
    const timers = manualTimers();
    const KEY = Uint8Array.from([7]);
    const salt = Buffer.alloc(8, 0);
    store.writeShard(0, encodeRecord(salt, slotHash('a', KEY), KEY));
    store.writeShard(2);
    const disk = createDiskCacheStore({
      ...{ folder: store.folder, defer: timers.defer },
      limits: () => ({ maxBytes: 1 << 30, maxIdleMs: 1 << 30 }),
    });
    timers.run(0);
    expect(await disk.ready).toMatchObject({ entries: 1 });
    expect(await disk.get('a', KEY)).toEqual(KEY);
    await disk.put('b', KEY, KEY);
    expect(await disk.get('b', KEY)).toEqual(KEY);
    await expect(disk.maintain()).resolves.toMatchObject({ restarted: false });
    disk.close();
  });
});
