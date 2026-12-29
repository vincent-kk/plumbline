// filid:contract AC-blame-stream-parse
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { encodeEntry } from '../lib/entry/encodeEntry';
import { coalesceGroups } from '../lib/parse/coalesceGroups';
import { countLines } from '../lib/parse/countLines';
import { createIncrementalReader } from '../lib/parse/createIncrementalReader';
import { parseIncremental } from './helpers/parseIncremental';
import { parsePorcelain } from '../lib/parse/parsePorcelain';
import type { BlameGroup } from '../types/fileBlame';
import { bytes } from './helpers/blameFixture';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const C = 'c'.repeat(40);
const FILE = bytes('f.txt');

/** One group of `--incremental` output; `first` adds the lines only a commit's first group has. */
const group = (
  commit: string,
  orig: number,
  final: number,
  count: number,
  extra: string[] = [],
  first = true,
) =>
  [
    `${commit} ${orig} ${final} ${count}`,
    ...(first ? ['author Ann', 'summary s'] : []),
    ...extra,
    'filename f.txt',
  ]
    .map((line) => `${line}\n`)
    .join('');

const OUTPUT =
  group(A, 1, 1, 2) +
  group(B, 1, 3, 1, ['boundary', `previous ${C} g.txt`]) +
  group(A, 3, 4, 1, [], false);

const chunked = (text: string | Uint8Array, size: number) => {
  const all = Buffer.from(text);
  return Array.from({ length: Math.ceil(all.length / size) }, (_, i) =>
    all.subarray(i * size, (i + 1) * size),
  );
};

/** Pushes every chunk into a new reader. */
const readAll = (chunks: Uint8Array[]) => {
  const reader = createIncrementalReader(FILE);
  const pushed = chunks.map((chunk) => reader.push(chunk));
  return { reader, pushed };
};

const plain = (commit: string, finalLine: number, count: number) => ({
  commit,
  origLine: finalLine,
  finalLine,
  count,
});

describe('streamed incremental reader', () => {
  it('gives the same groups when the output arrives whole or one byte at a time', () => {
    const whole = readAll([Buffer.from(OUTPUT)]);
    const bytewise = readAll(chunked(OUTPUT, 1));
    expect(bytewise.pushed.flat()).toEqual(whole.pushed.flat());
    expect(bytewise.reader.end(4)).toEqual(whole.reader.end(4));
    expect(whole.pushed.flat()).toHaveLength(3);
  });

  it('returns a group from the push that carries its filename line', () => {
    const text = group(A, 1, 1, 2);
    const cut = text.length - 'filename f.txt\n'.length;
    const { pushed } = readAll([
      Buffer.from(text.slice(0, cut)),
      Buffer.from(text.slice(cut)),
    ]);
    expect(pushed[0]).toEqual([]);
    expect(pushed[1]).toEqual([expect.objectContaining(plain(A, 1, 2))]);
  });

  it('reads boundary and previous lines that span chunks', () => {
    const { reader, pushed } = readAll(chunked(OUTPUT, 7));
    const second = pushed.flat()[1];
    expect(second).toMatchObject({
      commit: B,
      boundary: true,
      previousCommit: C,
      previousPath: Uint8Array.from(Buffer.from('g.txt')),
    });
    expect(reader.end(4).ok).toBe(true);
  });

  it('reads 200,000 groups pushed at once', () => {
    const lines = 200_000;
    const output = Array.from(
      { length: lines },
      (_, i) => `${A} ${i + 1} ${i + 1} 1\nfilename f.txt\n`,
    ).join('');
    expect(parseIncremental(Buffer.from(output), lines, FILE).ok).toBe(true);
  });

  it('answers undefined after a broken header line and ends truncated', () => {
    const reader = createIncrementalReader(FILE);
    expect(reader.push(Buffer.from('not a header\n'))).toBeUndefined();
    expect(reader.push(Buffer.from(group(A, 1, 1, 1)))).toBeUndefined();
    expect(reader.end(1)).toEqual({ ok: false, error: { kind: 'truncated' } });
  });

  it('ends truncated when bytes follow the last LF', () => {
    const { reader } = readAll([Buffer.from(OUTPUT.slice(0, -1))]);
    expect(reader.end(4)).toEqual({ ok: false, error: { kind: 'truncated' } });
    const covered = readAll([Buffer.from(`${OUTPUT}x`)]);
    expect(covered.reader.end(4).ok).toBe(false);
  });

  it('ends truncated when a group is still open or the lines are not covered once', () => {
    const open = readAll([
      Buffer.from(OUTPUT.slice(0, -'filename f.txt\n'.length)),
    ]);
    expect(open.reader.end(4).ok).toBe(false);
    const extra = readAll([Buffer.from(`${OUTPUT}${A} 1 1 1\n`)]);
    expect(extra.reader.end(4).ok).toBe(false);
    const whole = readAll([Buffer.from(OUTPUT)]);
    expect(whole.reader.end(5).ok).toBe(false);
  });
});

describe('coalesced groups', () => {
  it('merges neighbours that continue in both numberings and keeps the first fields', () => {
    const merged = coalesceGroups([
      { ...plain(A, 1, 2), boundary: true },
      { ...plain(A, 3, 1), boundary: true },
      plain(B, 4, 1),
    ]);
    expect(merged).toEqual([
      { ...plain(A, 1, 3), boundary: true },
      plain(B, 4, 1),
    ]);
  });

  it('keeps groups apart whose original lines or paths differ', () => {
    const base: BlameGroup = plain(A, 1, 2);
    const gap = { ...plain(A, 3, 1), origLine: 9 };
    const paths: BlameGroup[] = [
      { ...base, origPath: bytes('x') },
      { ...plain(A, 3, 1), origPath: bytes('y') },
    ];
    expect(coalesceGroups([base, gap])).toHaveLength(2);
    expect(coalesceGroups(paths)).toHaveLength(2);
    expect(
      coalesceGroups([base, { ...plain(A, 3, 1), ignored: true }]),
    ).toHaveLength(2);
  });
});

describe('incremental output against porcelain on real git', () => {
  const repositories: TestRepository[] = [];
  afterEach(() => {
    repositories.splice(0).forEach((repository) => repository.dispose());
  });

  const lines = (prefix: string, from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${from + i}`);
  const text = (rows: string[]) => `${rows.join('\n')}\n`;

  /** Blames `file` at HEAD both ways and returns the porcelain table and the coalesced streamed one. */
  const bothTables = async (repository: TestRepository, file: string) => {
    const runner = testRunner();
    const wt = repository.worktree();
    const head = repository.head();
    const lineCount = countLines(
      fs.readFileSync(path.join(repository.root, file)),
    );
    const requested = bytes(file);
    const common = ['-w', '-M', head, '--', file];
    const streamed = await runner.run(wt, [
      'blame',
      '--incremental',
      ...common,
    ]);
    const porcelain = await runner.run(wt, ['blame', '--porcelain', ...common]);
    if (!streamed.ok || !porcelain.ok) {
      throw new Error('git blame failed');
    }
    const reader = createIncrementalReader(requested);
    chunked(streamed.value, 13).forEach((chunk) => reader.push(chunk));
    const table = reader.end(lineCount);
    const expected = parsePorcelain(porcelain.value, lineCount, requested);
    if (!table.ok || !expected.ok) {
      throw new Error('blame output rejected');
    }
    return {
      streamed: { ...table.value, groups: coalesceGroups(table.value.groups) },
      porcelain: expected.value,
    };
  };

  it('gives the porcelain table and entry bytes for a renamed and edited file', async () => {
    const repository = TestRepository.create();
    repositories.push(repository);
    const rows = lines('line ', 1, 30);
    repository.write('f.txt', text(rows));
    repository.commit('add');
    repository.run(['mv', 'f.txt', 'g.txt']);
    repository.write(
      'g.txt',
      text(rows.map((row, i) => (i % 9 === 4 ? `${row} edited` : row))),
    );
    repository.commit('rename and edit');
    const { streamed, porcelain } = await bothTables(repository, 'g.txt');
    expect(streamed).toEqual(porcelain);
    expect(encodeEntry(streamed, 20)).toEqual(encodeEntry(porcelain, 20));
    expect(encodeEntry(porcelain, 20)).toBeDefined();
  });

  it('gives the porcelain table and entry bytes for moved and interleaved lines', async () => {
    const repository = TestRepository.create();
    repositories.push(repository);
    const first = [...lines('alpha ', 1, 12), ...lines('beta ', 1, 12)];
    repository.write('f.txt', text([...first, ...lines('gamma ', 1, 12)]));
    repository.commit('add');
    repository.write(
      'f.txt',
      text([
        ...lines('beta ', 1, 6),
        'new one',
        ...lines('beta ', 7, 12),
        ...lines('gamma ', 1, 12),
        ...lines('alpha ', 1, 12),
      ]),
    );
    repository.commit('move alpha down and add a line');
    repository.write(
      'f.txt',
      text([
        ...lines('gamma ', 1, 5),
        'second new',
        ...lines('beta ', 1, 6),
        'new one',
        ...lines('beta ', 7, 12),
        ...lines('gamma ', 6, 12),
        ...lines('alpha ', 1, 12),
      ]),
    );
    repository.commit('interleave');
    const { streamed, porcelain } = await bothTables(repository, 'f.txt');
    expect(streamed).toEqual(porcelain);
    expect(encodeEntry(streamed, 20)).toEqual(encodeEntry(porcelain, 20));
    expect(encodeEntry(porcelain, 20)).toBeDefined();
  });
});
