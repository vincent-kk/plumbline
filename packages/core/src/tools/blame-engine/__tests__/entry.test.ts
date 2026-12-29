// filid:contract AC-blame-entry
import { describe, expect, it } from 'vitest';
import type { BlameKey } from '#core/tools/key-memory';
import { decodeEntry } from '../lib/entry/decodeEntry';
import { encodeEntry } from '../lib/entry/encodeEntry';
import { serializeKey } from '../lib/entry/serializeKey';
import type { FileBlame } from '../types/fileBlame';

const A = 'a1'.repeat(20);
const B = 'b2'.repeat(20);
const TABLE: FileBlame = {
  lineCount: 6,
  groups: [
    { commit: A, origLine: 1, finalLine: 1, count: 2 },
    {
      commit: B,
      origLine: 9,
      finalLine: 3,
      count: 3,
      origPath: Uint8Array.from(Buffer.from('old/name.ts')),
      boundary: true,
    },
    { commit: A, origLine: 4, finalLine: 6, count: 1 },
  ],
};
const KEY: BlameKey = {
  commit: A,
  path: Uint8Array.from(Buffer.from('src/f.ts')),
  options: '-w -M',
  shallowHash: '',
  graftsHash: 'ff'.repeat(32),
  gitVersion: '2.56.1',
};

describe('blame entries', () => {
  it('decodes to the table it was built from, for SHA-1 and SHA-256 ids', () => {
    expect(decodeEntry(encodeEntry(TABLE, 20)!)).toEqual(TABLE);
    const long = {
      lineCount: 1,
      groups: [
        { commit: 'cd'.repeat(32), origLine: 1, finalLine: 1, count: 1 },
      ],
    };
    expect(decodeEntry(encodeEntry(long, 32)!)).toEqual(long);
  });

  it('lays out the header, groups, commit ids and paths in that order', () => {
    const bytes = Buffer.from(encodeEntry(TABLE, 20)!);
    expect(bytes.subarray(0, 4).toString()).toBe('PLBL');
    expect([bytes.readUInt16LE(4), bytes[6], bytes[7]]).toEqual([1, 20, 0]);
    expect([8, 12, 16, 20].map((offset) => bytes.readUInt32LE(offset))).toEqual(
      [6, 3, 2, 1],
    );
    expect(
      [0, 4, 8, 12, 16, 20, 24, 28].map((field) =>
        bytes.readUInt32LE(24 + 32 + field),
      ),
    ).toEqual([1, 9, 3, 3, 1, 1, 0xffffffff, 0]);
    expect(bytes.subarray(24 + 96, 24 + 96 + 20).toString('hex')).toBe(A);
    expect(bytes.subarray(24 + 96 + 40 + 4).toString()).toBe('old/name.ts');
    expect(bytes.length).toBe(24 + 96 + 40 + 4 + 11);
  });

  it('keeps previous commits, previous paths and both line flags', () => {
    const C = 'c3'.repeat(20);
    const marked: FileBlame = {
      lineCount: 3,
      groups: [
        {
          commit: A,
          origLine: 1,
          finalLine: 1,
          count: 1,
          previousCommit: C,
          previousPath: Uint8Array.from(Buffer.from('was.ts')),
        },
        {
          commit: B,
          origLine: 2,
          finalLine: 2,
          count: 1,
          previousCommit: A,
          ignored: true,
        },
        {
          commit: C,
          origLine: 3,
          finalLine: 3,
          count: 1,
          boundary: true,
          unblamable: true,
        },
      ],
    };
    const bytes = Buffer.from(encodeEntry(marked, 20)!);
    expect(decodeEntry(bytes)).toEqual(marked);
    const farPath = Buffer.from(bytes);
    farPath.writeUInt32LE(9, 24 + 28);
    expect(decodeEntry(farPath), 'previous path index 9').toBeUndefined();
    expect([
      bytes.readUInt32LE(16),
      bytes.readUInt32LE(24 + 32 + 20),
      bytes.readUInt32LE(24 + 64 + 20),
    ]).toEqual([3, 2, 5]);
  });

  it('records the id width of the repository, also for an empty file', () => {
    const empty = { lineCount: 0, groups: [] };
    expect(Buffer.from(encodeEntry(empty, 32)!)[6]).toBe(32);
    expect(decodeEntry(encodeEntry(empty, 32)!)).toEqual(empty);
    expect(encodeEntry(TABLE, 32)).toBeUndefined();
  });

  it('refuses to encode a table with uncommitted lines', () => {
    const uncommitted = {
      lineCount: 1,
      groups: [{ commit: '0'.repeat(40), origLine: 1, finalLine: 1, count: 1 }],
    };
    expect(encodeEntry(uncommitted, 20)).toBeUndefined();
  });

  it('fails to decode a damaged entry', () => {
    const good = Buffer.from(encodeEntry(TABLE, 20)!);
    const damaged = (offset: number, value: number) => {
      const copy = Buffer.from(good);
      copy[offset] = value;
      return copy;
    };
    const cases: Array<[string, Uint8Array]> = [
      ['magic', damaged(0, 0x51)],
      ['another version', damaged(4, 2)],
      ['an odd id width', damaged(6, 21)],
      ['a commit index out of range', damaged(24, 7)],
      ['a gap in the final lines', damaged(24 + 32 + 8, 4)],
      ['a path index out of range', damaged(24 + 32 + 16, 5)],
      ['flags above 7', damaged(24 + 32 + 20, 8)],
      ['a previous commit index out of range', damaged(24 + 24, 9)],
      ['a previous path without a previous commit', damaged(24 + 28, 1)],
      ['extra bytes', Buffer.concat([good, Buffer.from([0])])],
      [
        'an uncommitted commit id',
        Buffer.concat([
          good.subarray(0, 24 + 96),
          Buffer.alloc(20),
          good.subarray(24 + 96 + 20),
        ]),
      ],
    ];
    for (const [label, bytes] of cases) {
      expect(decodeEntry(bytes), label).toBeUndefined();
    }
    for (let cut = 0; cut < good.length; cut++) {
      expect(
        decodeEntry(good.subarray(0, cut)),
        `cut at ${cut}`,
      ).toBeUndefined();
    }
  });

  it('turns key material into bytes that start with the version and end with the path', () => {
    const bytes = Buffer.from(serializeKey(KEY));
    expect(bytes.toString()).toBe(
      [
        'plumbline-blame',
        '1',
        A,
        '-w -M',
        '',
        'ff'.repeat(32),
        '2.56.1',
        'src/f.ts',
      ].join('\0'),
    );
    expect(
      Buffer.from(serializeKey({ ...KEY, options: '-w' })).equals(bytes),
    ).toBe(false);
  });
});
