// filid:contract AC-shard-store-format
import * as zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { decodeShardHeader } from '../lib/format/decodeShardHeader';
import { encodeRecord } from '../lib/format/encodeRecord';
import { encodeShardHeader } from '../lib/format/encodeShardHeader';
import { parseShardFileName } from '../lib/format/parseShardFileName';
import { recordCrc } from '../lib/format/recordCrc';
import { shardFileName } from '../lib/format/shardFileName';
import { slotHash } from '../lib/format/slotHash';

const SALT = Buffer.from('0123456789abcdef', 'hex');
const SLOT = Buffer.alloc(16, 7);

describe('shard formats and names', () => {
  it('frames a record as magic, payload length, CRC and payload', () => {
    const record = encodeRecord(SALT, SLOT, Buffer.from('value'));
    expect(record.subarray(0, 4).toString()).toBe('PLRC');
    expect(record.readUInt32LE(4)).toBe(16 + 5);
    expect(record.subarray(12, 28)).toEqual(SLOT);
    expect(record.subarray(28).toString()).toBe('value');
    expect(record.readUInt32LE(8)).toBe(
      recordCrc(SALT, record.subarray(4, 8), record.subarray(12)),
    );
  });

  it('computes the CRC over salt, record magic, length bytes and payload', () => {
    const length = Buffer.from([5, 0, 0, 0]);
    const payload = Buffer.from('hello');
    expect(recordCrc(SALT, length, payload)).toBe(
      zlib.crc32(Buffer.concat([SALT, Buffer.from('PLRC'), length, payload])),
    );
    expect(recordCrc(Buffer.alloc(8), length, payload)).not.toBe(
      recordCrc(SALT, length, payload),
    );
  });

  it('frames an empty value with a payload of the slot only', () => {
    const record = encodeRecord(SALT, SLOT, new Uint8Array());
    expect([record.length, record.readUInt32LE(4)]).toEqual([28, 16]);
  });

  it('gives each namespace its own slot for the same key', () => {
    const key = Buffer.from('key');
    expect(slotHash('blame', key)).toHaveLength(16);
    expect(slotHash('blame', key)).toEqual(
      slotHash('blame', Buffer.from('key')),
    );
    expect(slotHash('blame', key)).not.toEqual(slotHash('pr', key));
    expect(slotHash('a', Buffer.from('bc'))).not.toEqual(
      slotHash('ab', Buffer.from('c')),
    );
  });

  it('round-trips a shard header and refuses another magic', () => {
    const header = encodeShardHeader(SALT);
    expect(header).toHaveLength(16);
    expect(header.subarray(0, 4).toString()).toBe('PLSH');
    expect(decodeShardHeader(header)).toEqual({ version: 1, salt: SALT });
    const other = Buffer.from(header);
    other.writeUInt16LE(2, 4);
    expect(decodeShardHeader(other)).toEqual({ version: 2, salt: SALT });
    expect(
      decodeShardHeader(
        Buffer.concat([Buffer.from('XLSH'), header.subarray(4)]),
      ),
    ).toBeUndefined();
    expect(decodeShardHeader(header.subarray(0, 15))).toBeUndefined();
  });

  it('names shards and index files with ten digits and reads the names back', () => {
    expect(shardFileName(0, 'shard')).toBe('0000000000.shard');
    expect(shardFileName(0xffffffff, 'index')).toBe('4294967295.index');
    expect(parseShardFileName('0000000042.shard')).toEqual({
      sequence: 42,
      kind: 'shard',
    });
    expect(parseShardFileName('4294967295.index')).toEqual({
      sequence: 0xffffffff,
      kind: 'index',
    });
    for (const name of [
      '4294967296.shard',
      '42.shard',
      '0000000042.tmp',
      '.tmp-a-b-1-c',
    ]) {
      expect(parseShardFileName(name), name).toBeUndefined();
    }
  });
});
