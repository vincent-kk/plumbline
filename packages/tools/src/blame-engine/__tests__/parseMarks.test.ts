// filid:contract AC-blame-parse-marks
import { describe, expect, it } from 'vitest';
import { parseIncremental } from './helpers/parseIncremental';
import { parsePorcelain } from '../lib/parse/parsePorcelain';

const A = 'a'.repeat(40);
const P = 'b'.repeat(40);
const PATH = Buffer.from('f.ts');
const bytes = (text: string) => Uint8Array.from(Buffer.from(text));

const details = (file: string, extra: string[] = []) => [
  'author Someone',
  'author-mail <someone@example.invalid>',
  'author-time 1',
  'author-tz +0000',
  'committer Someone',
  'committer-mail <someone@example.invalid>',
  'committer-time 1',
  'committer-tz +0000',
  'summary s',
  ...extra,
  `filename ${file}`,
];
const output = (lines: string[]) => Buffer.from(`${lines.join('\n')}\n`);

describe('previous commits and line marks', () => {
  it('gives a later group of the commit the same previous commit and path', () => {
    const lines = [
      `${A} 1 1 1`,
      ...details('f.ts', [`previous ${P} old.ts`]),
      '\tone',
      `${A} 2 2 1`,
      '\ttwo',
    ];
    const parsed = parsePorcelain(output(lines), 2, PATH);
    expect(
      parsed.ok &&
        parsed.value.groups.map((g) => [
          g.previousCommit,
          Buffer.from(g.previousPath ?? []).toString(),
        ]),
    ).toEqual([
      [P, 'old.ts'],
      [P, 'old.ts'],
    ]);
  });

  it('keeps a previous path only when it differs from the requested path', () => {
    const lines = [
      `${A} 1 1 1`,
      ...details('f.ts', [`previous ${P} f.ts`]),
      '\tone',
    ];
    const parsed = parsePorcelain(output(lines), 1, PATH);
    expect(parsed.ok && parsed.value.groups[0]).toEqual({
      commit: A,
      origLine: 1,
      finalLine: 1,
      count: 1,
      previousCommit: P,
    });
  });

  it('clears the previous commit for a group whose filename comes without previous', () => {
    const lines = [
      `${A} 1 1 1`,
      ...details('f.ts', [`previous ${P} f.ts`]),
      '\tone',
      `${A} 5 2 1`,
      'filename other.ts',
      '\ttwo',
    ];
    const parsed = parsePorcelain(output(lines), 2, PATH);
    expect(
      parsed.ok && parsed.value.groups.map((g) => g.previousCommit),
    ).toEqual([P, undefined]);
  });

  it('sets ignored and unblamable on the marked group only, as git writes them', () => {
    const lines = [
      `${A} 1 1 1`,
      ...details('f.ts'),
      'ignored',
      '\tone',
      `${A} 2 2 1`,
      'unblamable',
      '\ttwo',
      `${A} 3 3 2`,
      '\tthree',
      `${A} 4 4`,
      '\tfour',
    ];
    const parsed = parsePorcelain(output(lines), 4, PATH);
    expect(
      parsed.ok && parsed.value.groups.map((g) => [g.ignored, g.unblamable]),
    ).toEqual([
      [true, undefined],
      [undefined, true],
      [undefined, undefined],
    ]);
  });

  it('rejects a previous header that names no commit or a commit of another width', () => {
    for (const previous of [
      'previous not-a-commit f.ts',
      `previous ${'c'.repeat(64)} f.ts`,
    ]) {
      const lines = [`${A} 1 1 1`, ...details('f.ts', [previous]), '\tone'];
      expect(parsePorcelain(output(lines), 1, PATH), previous).toEqual({
        ok: false,
        error: { kind: 'truncated' },
      });
    }
  });

  it('reads previous headers from incremental output too', () => {
    const lines = [
      `${A} 1 1 1`,
      ...details('f.ts', [`previous ${P} "sp\\303\\251cial.ts"`]),
    ];
    const parsed = parseIncremental(output(lines), 1, PATH);
    expect(parsed.ok && parsed.value.groups[0]?.previousPath).toEqual(
      bytes('spécial.ts'),
    );
  });
});
