// filid:contract AC-blame-parse
import { describe, expect, it } from 'vitest';
import { countLines } from '../lib/parse/countLines';
import { parseIncremental } from './helpers/parseIncremental';
import { parsePorcelain } from '../lib/parse/parsePorcelain';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const LONG = 'c'.repeat(64);
const PATH = Buffer.from('f.ts');

/** The details git prints the first time a commit appears. */
const details = (file: string, extra: string[] = []) => [
  'author Someone',
  'author-mail <someone@example.invalid>',
  'author-time 1',
  'author-tz +0000',
  'committer Someone Else',
  'committer-mail <else@example.invalid>',
  'committer-time 1',
  'committer-tz +0000',
  'summary s',
  ...extra,
  `filename ${file}`,
];
const output = (lines: string[]) => Buffer.from(`${lines.join('\n')}\n`);

/** Commit A owns lines 1, 2 and 4; B owns line 3. A's second group has no details. */
const PORCELAIN = [
  `${A} 1 1 2`,
  ...details('f.ts'),
  '\tone',
  `${A} 2 2`,
  '\ttwo',
  `${B} 5 3 1`,
  ...details('f.ts'),
  '\tthree',
  `${A} 4 4 1`,
  '\tfour',
];

describe('parsePorcelain', () => {
  it('carries a commit details to its later groups', () => {
    expect(parsePorcelain(output(PORCELAIN), 4, PATH)).toEqual({
      ok: true,
      value: {
        lineCount: 4,
        groups: [
          { commit: A, origLine: 1, finalLine: 1, count: 2 },
          { commit: B, origLine: 5, finalLine: 3, count: 1 },
          { commit: A, origLine: 4, finalLine: 4, count: 1 },
        ],
      },
    });
  });

  it('accepts 64-digit commit ids', () => {
    const parsed = parsePorcelain(
      output([`${LONG} 1 1 1`, ...details('f.ts'), '\tone']),
      1,
      PATH,
    );
    expect(parsed.ok && parsed.value.groups[0]?.commit).toBe(LONG);
  });

  it('unquotes a C-quoted file name and keeps a path other than the requested one', () => {
    const quoted = '"sp\\303\\251cial\\tname.ts"';
    const parsed = parsePorcelain(
      output([`${A} 1 1 1`, ...details(quoted), '\tone']),
      1,
      PATH,
    );
    expect(parsed.ok && parsed.value.groups[0]?.origPath).toEqual(
      Uint8Array.from(Buffer.from('spécial\tname.ts')),
    );
  });

  it('records a boundary commit and skips unknown headers', () => {
    const lines = [
      `${A} 1 1 2`,
      ...details('f.ts', ['boundary', 'future-key value']),
      'another-future-key',
      '\tone',
      `${A} 2 2`,
      '\ttwo\r',
    ];
    const parsed = parsePorcelain(output(lines), 2, PATH);
    expect(parsed).toEqual({
      ok: true,
      value: {
        lineCount: 2,
        groups: [
          { commit: A, origLine: 1, finalLine: 1, count: 2, boundary: true },
        ],
      },
    });
  });

  it('accepts the empty output of an empty file only', () => {
    expect(parsePorcelain(Buffer.alloc(0), 0, PATH)).toEqual({
      ok: true,
      value: { lineCount: 0, groups: [] },
    });
    expect(parsePorcelain(Buffer.alloc(0), 3, PATH)).toEqual({
      ok: false,
      error: { kind: 'truncated' },
    });
    expect([
      countLines(Buffer.from('')),
      countLines(Buffer.from('a\nb')),
      countLines(Buffer.from('a\nb\n')),
    ]).toEqual([0, 2, 2]);
  });

  it.each([
    [
      'a header without a line count',
      [`${A} 1 1`, ...details('f.ts'), '\tone'],
    ],
    [
      'a short commit id',
      [`${'a'.repeat(39)} 1 1 1`, ...details('f.ts'), '\tone'],
    ],
    [
      'a continuation with the wrong numbers',
      [`${A} 1 1 2`, ...details('f.ts'), '\tone', `${A} 3 2`, '\ttwo'],
    ],
    [
      'a continuation of another commit',
      [`${A} 1 1 2`, ...details('f.ts'), '\tone', `${B} 2 2`, '\ttwo'],
    ],
    [
      'a new commit without a file name',
      [`${A} 1 1 2`, 'author Someone', '\tone', `${A} 2 2`, '\ttwo'],
    ],
    [
      'final lines out of order',
      [`${A} 2 2 1`, ...details('f.ts'), '\ttwo', `${A} 1 1 1`, '\tone'],
    ],
    [
      'mixed commit id lengths',
      [
        `${A} 1 1 1`,
        ...details('f.ts'),
        '\tone',
        `${LONG} 2 2 1`,
        ...details('f.ts'),
        '\ttwo',
      ],
    ],
    [
      'a group of zero lines',
      [
        `${A} 1 1 0`,
        ...details('f.ts'),
        `${A} 1 1 2`,
        '\tone',
        `${A} 2 2`,
        '\ttwo',
      ],
    ],
  ])('rejects %s', (_label, lines) => {
    expect(parsePorcelain(output(lines), 2, PATH)).toEqual({
      ok: false,
      error: { kind: 'truncated' },
    });
  });
});

describe('parseIncremental', () => {
  it('accepts groups in any order when they cover every line once', () => {
    const lines = [
      `${B} 5 3 1`,
      ...details('f.ts'),
      `${A} 1 1 2`,
      ...details('f.ts'),
      `${A} 4 4 1`,
      `filename f.ts`,
    ];
    expect(parseIncremental(output(lines), 4, PATH)).toEqual({
      ok: true,
      value: {
        lineCount: 4,
        groups: [
          { commit: A, origLine: 1, finalLine: 1, count: 2 },
          { commit: B, origLine: 5, finalLine: 3, count: 1 },
          { commit: A, origLine: 4, finalLine: 4, count: 1 },
        ],
      },
    });
  });

  it('rejects a gap, an overlap, a content line, a missing file name and a missing final LF', () => {
    const cases: Array<[string, Buffer]> = [
      [
        'gap',
        output([
          `${A} 1 1 1`,
          ...details('f.ts'),
          `${A} 3 3 1`,
          'filename f.ts',
        ]),
      ],
      [
        'overlap',
        output([
          `${A} 1 1 2`,
          ...details('f.ts'),
          `${A} 2 2 1`,
          'filename f.ts',
        ]),
      ],
      ['content line', output([`${A} 1 1 2`, ...details('f.ts'), '\tone'])],
      ['no file name', output([`${A} 1 1 2`, 'author Someone'])],
      ['no final LF', Buffer.from(`${A} 1 1 2\n${details('f.ts').join('\n')}`)],
    ];
    for (const [label, bytes] of cases) {
      expect(parseIncremental(bytes, 2, PATH), label).toEqual({
        ok: false,
        error: { kind: 'truncated' },
      });
    }
  });
});
