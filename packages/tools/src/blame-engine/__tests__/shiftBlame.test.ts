// filid:contract AC-blame-shift
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { growthOf, TOO_FAST } from '#tools/__tests__/helpers/growthOf';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { shiftBlame } from '../lib/edit/shiftBlame';
import { countLines } from '../lib/parse/countLines';
import { parsePorcelain } from '../lib/parse/parsePorcelain';
import type { BlameGroup, FileBlame } from '../types/fileBlame';
import type { LineEdit } from '../types/lineEdit';
import { applyEdit } from './helpers/applyEdit';
import { bytes } from './helpers/blameFixture';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const ZERO = '0'.repeat(40);

const group = (
  commit: string,
  finalLine: number,
  count: number,
  origLine = finalLine,
): BlameGroup => ({ commit, origLine, finalLine, count });

/** Six lines: `A` on 1 to 3, `B` on 4 to 6 (counting from original line 10). */
const BASE: FileBlame = {
  lineCount: 6,
  groups: [group(A, 1, 3), group(B, 4, 3, 10)],
};

const edit = (start: number, removed: number, inserted: number): LineEdit => ({
  start,
  removed,
  inserted,
});

describe('shifting a blame table along line edits', () => {
  it('splits a group at an insertion, moves the rest and leaves the input alone', () => {
    const before = structuredClone(BASE);
    expect(shiftBlame(BASE, [edit(1, 0, 2)])).toEqual({
      lineCount: 8,
      groups: [
        group(A, 1, 1),
        group(ZERO, 2, 2),
        group(A, 4, 2, 2),
        group(B, 6, 3, 10),
      ],
    });
    expect(BASE).toEqual(before);
  });

  it('keeps the next line commit when whole lines are inserted at a group start', () => {
    expect(shiftBlame(BASE, [edit(3, 0, 1)])).toEqual({
      lineCount: 7,
      groups: [group(A, 1, 3), group(ZERO, 4, 1), group(B, 5, 3, 10)],
    });
  });

  it('keeps the line count and marks only the replaced line', () => {
    expect(shiftBlame(BASE, [edit(4, 1, 1)])).toEqual({
      lineCount: 6,
      groups: [
        group(A, 1, 3),
        group(B, 4, 1, 10),
        group(ZERO, 5, 1),
        group(B, 6, 1, 12),
      ],
    });
  });

  it('removes deleted lines, including a group that vanishes', () => {
    expect(shiftBlame(BASE, [edit(3, 3, 0)])).toEqual({
      lineCount: 3,
      groups: [group(A, 1, 3)],
    });
    expect(shiftBlame(BASE, [edit(2, 2, 0)])).toEqual({
      lineCount: 4,
      groups: [group(A, 1, 2), group(B, 3, 2, 11)],
    });
  });

  it('clamps an edit past the end and keeps its inserted lines', () => {
    expect(shiftBlame(BASE, [edit(99, 5, 2)])).toEqual({
      lineCount: 8,
      groups: [...BASE.groups, group(ZERO, 7, 2)],
    });
  });

  it('applies several edits in order, each in the coordinates the previous left', () => {
    expect(shiftBlame(BASE, [edit(0, 0, 1), edit(1, 1, 0)])).toEqual({
      lineCount: 6,
      groups: [group(ZERO, 1, 1), group(A, 2, 2, 2), group(B, 4, 3, 10)],
    });
  });

  it('merges adjacent zero groups so the counts sum to the line count', () => {
    const shifted = shiftBlame(BASE, [edit(2, 0, 1), edit(3, 0, 1)]);
    expect(shifted.groups.filter((g) => g.commit === ZERO)).toEqual([
      group(ZERO, 3, 2),
    ]);
    expect(shifted.groups.reduce((sum, g) => sum + g.count, 0)).toBe(
      shifted.lineCount,
    );
    const moved = shiftBlame(BASE, [edit(2, 0, 1), edit(0, 0, 2)]);
    expect(
      moved.groups.find((g) => g.commit === ZERO && g.finalLine === 5),
    ).toMatchObject({ origLine: 5 });
  });

  it('uses zero ids of the table id width, 40 for an empty table', () => {
    const wide = { lineCount: 2, groups: [group('c'.repeat(64), 1, 2)] };
    expect(shiftBlame(wide, [edit(1, 0, 1)]).groups[1]?.commit).toBe(
      '0'.repeat(64),
    );
    expect(shiftBlame({ lineCount: 0, groups: [] }, [edit(0, 0, 3)])).toEqual({
      lineCount: 3,
      groups: [group(ZERO, 1, 3)],
    });
  });

  it('counts negative values as 0 and still covers every line once', () => {
    for (const shifted of [
      shiftBlame(BASE, [edit(-1, 0, 1)]),
      shiftBlame(BASE, [edit(2, -1, 0)]),
      shiftBlame(BASE, [edit(2, 0, -1)]),
    ]) {
      let next = 1;
      for (const g of shifted.groups) {
        expect(g.finalLine).toBe(next);
        next += g.count;
      }
      expect(next - 1).toBe(shifted.lineCount);
    }
  });
});

describe('many edits at once', () => {
  /** A table of groups of one to four lines, every fifth of them uncommitted. */
  const tableOf = (count: number, below: (limit: number) => number) => {
    const groups: BlameGroup[] = [];
    let line = 1;
    for (let i = 0; i < count; i++) {
      const lines = 1 + below(4);
      const commit = i % 5 === 4 ? ZERO : i % 2 === 0 ? A : B;
      groups.push(group(commit, line, lines, commit === ZERO ? line : i + 1));
      line += lines;
    }
    return { lineCount: line - 1, groups };
  };

  it('give the same as one after another, in any order and also where they meet', () => {
    let seed = 7;
    const below = (limit: number) => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % limit;
    };
    for (let round = 0; round < 3000; round++) {
      const table = tableOf(below(9), below);
      const edits = Array.from({ length: 1 + below(7) }, () =>
        edit(below(table.lineCount + 4) - 1, below(6) - 1, below(5) - 1),
      );
      // Most come as those of one change event, from the bottom up.
      if (round % 4 !== 0) {
        edits.sort((a, b) => b.start - a.start);
      }
      const expected = edits.reduce(applyEdit, table);
      expect(shiftBlame(table, edits), JSON.stringify([table, edits])).toEqual(
        expected,
      );
    }
  });

  it('keep nobody waiting when a replacement changes a thousand lines', () => {
    const replacing = (count: number) => {
      const groups = Array.from({ length: 5 * count }, (_, i) =>
        group(i % 2 === 0 ? A : B, 3 * i + 1, 3),
      );
      // Two changes in one line now and then, as when a word stands there twice.
      const edits = Array.from({ length: count - 1 }, (_, i) =>
        edit(15 * (count - 1 - (i - (i % 2))), 1, 1),
      );
      return () => shiftBlame({ lineCount: 15 * count, groups }, edits);
    };
    // One after another each would go through the whole table.
    expect(growthOf(replacing, 250)).toBeLessThan(TOO_FAST);
    const shifted = replacing(1000)();
    expect(shifted.lineCount).toBe(15_000);
    const zeros = shifted.groups.filter(({ commit }) => commit === ZERO);
    expect(zeros).toHaveLength(500);
  });
});

describe('shifted table against git on real content', () => {
  let repository: TestRepository;
  beforeAll(() => {
    repository = TestRepository.create();
  });
  afterAll(() => repository.dispose());

  it('gives no line of distinct text a commit the blame of the edited text does not', async () => {
    const lines = Array.from({ length: 14 }, (_, i) => `row ${i + 1}`);
    repository.write('f.txt', `${lines.slice(0, 8).join('\n')}\n`);
    repository.commit('first');
    repository.write('f.txt', `${lines.join('\n')}\n`);
    repository.commit('second');
    const runner = testRunner();
    const wt = repository.worktree();
    const head = await runner.run(wt, [
      'blame',
      '--porcelain',
      '-w',
      '-M',
      repository.head(),
      '--',
      'f.txt',
    ]);
    const table = head.ok
      ? parsePorcelain(head.value, 14, bytes('f.txt'))
      : head;
    if (!table.ok) {
      throw new Error('blame of HEAD failed');
    }
    const edits = [edit(4, 0, 2), edit(9, 1, 1), edit(1, 2, 0)];
    const edited = [...lines];
    for (const e of edits) {
      edited.splice(e.start, e.removed, ...Array(e.inserted).fill('new row'));
    }
    const text = Buffer.from(`${edited.join('\n')}\n`);
    const real = await runner.run(
      wt,
      ['blame', '--porcelain', '-w', '-M', '--contents', '-', '--', 'f.txt'],
      { stdin: text },
    );
    const actual = real.ok
      ? parsePorcelain(real.value, countLines(text), bytes('f.txt'))
      : real;
    const shifted = shiftBlame(table.value, edits);
    if (!actual.ok) {
      throw new Error('blame of the edited text failed');
    }
    const perLine = (blame: FileBlame) =>
      blame.groups.flatMap((g) => Array<string>(g.count).fill(g.commit));
    const given = perLine(shifted);
    const truth = perLine(actual.value);
    const committed = given.filter((commit) => commit !== ZERO).length;
    expect(shifted.lineCount).toBe(countLines(text));
    expect(committed).toBeGreaterThan(0);
    given.forEach((commit, i) => {
      if (commit !== ZERO) {
        expect(truth[i], `line ${i + 1}`).toBe(commit);
      }
    });
  });
});
