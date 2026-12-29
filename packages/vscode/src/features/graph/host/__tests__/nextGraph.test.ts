// filid:contract AC-graph-host-next
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROW_FLAG } from '@plumbline/core/features/graph/data';
import {
  NARROW_DETAILS_HEIGHT,
  ROW_HEIGHT,
  ROWS_BESIDE,
} from '#vscode/features/graph/view/constants/sizes';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { createRowTeller, type RowTeller } from '../lib/graph/createRowTeller';
import { reachedFrom } from '../lib/graph/reachedFrom';
import { createReading } from '../lib/reading/createReading';
import { requestOf } from '../lib/reading/requestOf';
import { POLICY } from '../constants/policy';
import type { HostMessage } from '../types/hostMessage';
import { addCommits } from '@plumbline/core/src/features/graph/data/__tests__/helpers/addCommits';
import { FILTERS, FORM } from './helpers/everyRow';
import { hostFixture } from './helpers/hostFixture';
import { idOf, line, piecesOf, type Row } from './helpers/piecesOf';

// It does what it does, and tells how often it was called.
vi.mock('../lib/graph/reachedFrom', async (original) => {
  const found = await original<{ reachedFrom: typeof reachedFrom }>();
  return { reachedFrom: vi.fn(found.reachedFrom) };
});

/** Has a history go on below its last commit, so that it does not end soon below a screen. */
const goingOn = (rows: readonly Row[]): readonly Row[] => [
  ...rows.map((row, at): Row => (at < rows.length - 1 ? row : [row[0], [100]])),
  ...line(100, 160),
];
/** Two lines of work, 1 to 9 and 11 to 19, whose rows take turns, on the commit 20 and all below it. */
const BOTH = goingOn([
  ...line(1, 9).flatMap(([commit], at): Row[] => [
    [commit, [at === 8 ? 20 : commit + 1]],
    [commit + 10, [at === 8 ? 20 : commit + 11]],
  ]),
  ...line(20, 22),
]);
/**
 * Tells how many pieces of three rows the page waits for.
 * @param row - That of the commit that it holds.
 * @param inSight - The rows that were in sight from there on.
 */
const piecesFor = (row: number, inSight: number) =>
  Math.ceil((row + inSight + POLICY.rowsBelowSight + 1) / 3);

describe('the graph that comes after a choice', () => {
  let said: HostMessage[];
  let teller: RowTeller;
  beforeEach(() => {
    vi.mocked(reachedFrom).mockClear();
    said = [];
    let count = 0;
    teller = createRowTeller(
      (message) => said.push(message),
      () => (count += 1),
    );
  });
  const tell = (rows: readonly Row[]) =>
    piecesOf(rows).forEach((piece) => teller.onPiece(piece));
  const show = (rows: readonly Row[]) => {
    tell(rows);
    teller.onEnd();
  };
  /** Gives the rows that git gives for some starts, in the order of a graph with all of them. */
  const rowsBelow = (rows: readonly Row[], starts: readonly number[]) => {
    const has = new Set(starts);
    return rows.filter(([commit, parents]) => {
      if (has.has(commit)) {
        parents.forEach((one) => has.add(one));
      }
      return has.has(commit);
    });
  };
  /** Tells the next graph. @returns How many of its pieces came before it was shown; 0 when only its end showed it. */
  const placedAfter = (rows: readonly Row[], starts: readonly number[]) => {
    said.length = 0;
    teller.onStarts(starts.map((one) => idOf(one)));
    tell(rows);
    const at = said.findIndex(({ kind }) => kind === 'place');
    const pieces = said.slice(0, at).filter(({ kind }) => kind === 'rows');
    teller.onEnd();
    expect(said.filter(({ kind }) => kind === 'place')).toHaveLength(1);
    return at === -1 ? 0 : pieces.length;
  };
  const second = rowsBelow(BOTH, [11]);
  const open = (row: number) => teller.open(teller.shown()?.row(row));

  it('is shown with its first rows at the top, whether the first commit is in it or not', () => {
    show(BOTH);
    teller.see(0, 8);
    expect(placedAfter(second, [11])).toBe(1);
    teller.see(0, 8);
    show(rowsBelow(BOTH, [20]));
    teller.see(0, 2);
    // Its first commit comes again further down, and nobody on the screen knows of the others.
    expect(placedAfter(BOTH, [1, 11])).toBe(1);
  });

  it('is shown with its first rows further down when it has none of the commits in sight', () => {
    show([...line(30, 39), ...BOTH]);
    teller.see(4, 8);
    expect(placedAfter(second, [11])).toBe(1);
  });

  it('waits for the first commit in sight that it has, and for none that it has not', () => {
    show(BOTH);
    // In sight are 7, 17, 8 and 18, of which 17 is the seventh row of the next one, and three rows were in sight from there on.
    teller.see(12, 15);
    expect(placedAfter(second, [11])).toBe(piecesFor(6, 3));
  });

  it('waits for the open commit while that is in sight, also at the top', () => {
    show(BOTH);
    teller.see(0, 10);
    // The commit 14, which is the fourth row, with four rows in sight from there on.
    open(7);
    expect(placedAfter(second, [11])).toBe(piecesFor(3, 4));
    show(BOTH);
    teller.see(0, 5);
    open(7);
    expect(placedAfter(second, [11])).toBe(1);
    show(BOTH);
    teller.see(0, 10);
    // The commit 4, which is not in the next one.
    open(6);
    expect(placedAfter(second, [11])).toBe(1);
    show(BOTH);
    teller.see(0, 10);
    open(7);
    teller.open();
    expect(placedAfter(second, [11])).toBe(1);
  });

  it('waits for the first commit in sight, or to its end, when nobody can tell whether it has it', () => {
    show(second);
    teller.see(5, 8);
    // The present graph has no row of the commit 1. In the next one 16 is the twelfth.
    expect(placedAfter(BOTH, [1, 11])).toBe(piecesFor(11, 4));
    show(second);
    teller.see(5, 8);
    expect(placedAfter(rowsBelow(BOTH, [1]), [1])).toBe(0);
    // One that leaves out what the merge brought in does not know that 2 comes again.
    const merged = goingOn([
      [40, [11], ROW_FLAG.merge],
      ...line(11, 14),
      ...line(1, 9),
    ]);
    show(merged);
    teller.see(6, 7);
    const whole: Row[] = [[40, [11, 1], ROW_FLAG.merge], ...merged.slice(1)];
    expect(placedAfter(whole, [40])).toBe(piecesFor(6, 2));
  });

  it('is shown only with more rows below than were in sight, or once it is whole', () => {
    const now = goingOn(line(1, 20));
    show(now);
    teller.see(4, 8);
    // The commit 5 comes with the second piece.
    expect(placedAfter([[0, [1]], ...now], [0])).toBe(piecesFor(5, 5));
    // The history ends too soon below these.
    teller.see(60, 64);
    expect(placedAfter(now, [1])).toBe(0);
  });

  it('has room below for a scroll that the page did not tell and for details that close', () => {
    const untold = ROWS_BESIDE - ROWS_BESIDE / 3;
    const closed = NARROW_DETAILS_HEIGHT / ROW_HEIGHT;
    expect(POLICY.rowsBelowSight).toBeGreaterThanOrEqual(untold + closed);
  });

  it('is asked for what it has once, and not with each piece', () => {
    show(line(1, 40));
    teller.see(30, 34);
    placedAfter(line(2, 40), [2]);
    expect(reachedFrom).toHaveBeenCalledTimes(1);
    // Whatever it depends on has it asked again.
    teller.see(30, 34);
    const [first, second] = piecesOf(line(3, 40));
    teller.onStarts([idOf(3)]);
    teller.onPiece(first!);
    for (const change of [
      () => teller.see(20, 24),
      () => open(22),
      () => teller.onStarts([idOf(4)]),
      () => teller.onForm(true),
    ]) {
      vi.mocked(reachedFrom).mockClear();
      teller.onPiece(second!);
      expect(reachedFrom).not.toHaveBeenCalled();
      change();
      teller.onPiece(second!);
      expect(reachedFrom).toHaveBeenCalledTimes(1);
    }
    // Shown by now, it is what the next one is compared with, also when nothing else is another.
    teller.onEnd();
    vi.mocked(reachedFrom).mockClear();
    tell(line(4, 40));
    expect(reachedFrom).toHaveBeenCalledTimes(1);
  });

  it('waits for no commit that only a merge brought in when it follows first parents alone', () => {
    const merged: Row[] = [
      [40, [11, 1], ROW_FLAG.merge],
      ...line(1, 6),
      ...line(11, 30),
    ];
    show(merged);
    teller.see(2, 4);
    teller.onForm(true);
    const next: Row[] = [[40, [11], ROW_FLAG.merge], ...line(11, 30)];
    expect(placedAfter(next, [40])).toBe(1);
    // From such a graph to another one like it.
    show([[60, [40]], [40, [12], ROW_FLAG.merge], [41, [30]], ...line(12, 30)]);
    teller.see(2, 2);
    expect(
      placedAfter([[40, [12], ROW_FLAG.merge], ...line(12, 30)], [40]),
    ).toBe(1);
  });

  it('waits where the history was cut, since older commits can have come', () => {
    const cut: Row[] = [
      [1, [2]],
      [2, [], ROW_FLAG.parentsMissing],
      ...line(11, 14),
    ];
    show(cut);
    teller.see(3, 4);
    // The commit 2 leads to 12 now.
    const next = goingOn([[1, [2]], [2, [11]], ...line(11, 14)]);
    expect(placedAfter(next, [1])).toBe(piecesFor(3, 2));
  });

  it('is of the last choice when one follows another', () => {
    show(BOTH);
    teller.see(12, 15);
    teller.onStarts([idOf(20)]);
    teller.onPiece(piecesOf(rowsBelow(BOTH, [22]))[0]!);
    said.length = 0;
    const [first] = piecesOf(rowsBelow(BOTH, [1]));
    teller.onStarts([idOf(1)]);
    teller.onPiece(first!);
    // In sight is 7, whose row comes later.
    expect(said.map(({ kind }) => kind)).not.toContain('place');
  });

  it('is shown in made-up histories with the piece that has what the page holds, and else with the first', () => {
    let state = 11;
    const random = (end: number) => {
      state = (state * 48_271) % 2_147_483_647;
      return state % end;
    };
    let waited = 0;
    for (let turn = 0; turn < 400; turn += 1) {
      const size = 5 + random(400);
      const rows = Array.from({ length: size }, (_, commit): Row => {
        const after = size - commit - 1;
        const count = after === 0 ? 0 : random(99) === 0 ? 0 : 1 + random(2);
        const parents = Array.from(
          { length: count },
          () => commit + 1 + random(Math.min(after, 9)),
        );
        const all = [...new Set(parents)];
        return [commit, all, all.length > 1 ? ROW_FLAG.merge : 0];
      });
      const starts = [...new Set([random(size), random(size)])];
      const next = rowsBelow(rows, starts);
      show(rows);
      const first = random(3) === 0 ? 0 : random(size);
      const last = Math.min(size - 1, first + random(8));
      teller.see(first, last);
      const opened = random(2) === 0 ? random(size) : undefined;
      teller.open(
        opened === undefined ? undefined : teller.shown()?.row(opened),
      );
      const isIn = (commit: number) => next.some(([one]) => one === commit);
      const inSight = rows.slice(first, last + 1).map(([commit]) => commit);
      const kept = [
        ...inSight.filter((one) => one === opened),
        ...(first === 0 ? [] : inSight),
      ].find(isIn);
      const row = next.findIndex(([commit]) => commit === kept);
      const below = inSight.length - inSight.indexOf(kept ?? -1);
      const isLongEnough =
        kept === undefined || row + below + POLICY.rowsBelowSight < next.length;
      const needed = kept === undefined ? 1 : piecesFor(row, below);
      waited += isLongEnough && needed > 1 ? 1 : 0;
      expect(placedAfter(next, starts), `turn ${turn}`).toBe(
        isLongEnough ? needed : 0,
      );
    }
    // Enough of them neither came at once nor only at their end.
    expect(waited).toBeGreaterThan(40);
  });

  it('comes from git that way when branches are chosen', async () => {
    const repository = TestRepository.create();
    repository.write('a.txt', '1');
    const root = repository.commit('Root');
    addCommits(repository, 4_000, (at) => `Side ${at}`);
    repository.run(['branch', 'side']);
    repository.run(['reset', '-q', '--hard', root]);
    addCommits(repository, 4_000, (at) => `Main ${at}`);
    const host = hostFixture();
    const request = (onlyBranches: readonly string[]) =>
      requestOf(repository.worktree(), FILTERS, { ...FORM, onlyBranches });
    const reading = createReading(
      ...([host.deps, repository.worktree(), request([])] as const),
      (message) => said.push(message),
    );
    /** @returns How many pieces came until it was shown, and in all. */
    const choose = async (next: ReturnType<typeof request>) => {
      said.length = 0;
      reading.choose(next);
      await host.quiet();
      const kinds = said.map(({ kind }) => kind);
      const until = kinds.slice(0, kinds.indexOf('place'));
      return [until, kinds].map(
        (all) => all.filter((kind) => kind === 'rows').length,
      );
    };
    const chooseBranches = (...names: readonly string[]) =>
      choose(request(names.map((name) => `refs/heads/${name}`)));
    reading.setVisible(true);
    await host.quiet();
    const main = repository.text(['rev-parse', 'main~50']);
    const row = reading.rows.shown()?.rowsOf([main]).get(main) ?? 0;
    expect(row).toBeGreaterThan(0);
    // Of what is in sight the next one has nothing.
    reading.rows.see(row, row);
    expect(await chooseBranches('side')).toEqual([1, 2]);
    // The graph on the screen lacks the commit at which the next one begins.
    reading.rows.see(100, 130);
    expect(await chooseBranches('main')).toEqual([2, 2]);
    reading.rows.see(0, 30);
    expect(await chooseBranches()).toEqual([1, 2]);
    repository.run(['merge', '-q', '--no-edit', 'side']);
    const side = repository.text(['rev-parse', 'side~50']);
    repository.run(['branch', '-q', '-D', 'side']);
    host.change({ head: true, refs: true });
    await host.quiet();
    const beside = reading.rows.shown()?.rowsOf([side]).get(side) ?? 0;
    expect(beside).toBeGreaterThan(0);
    reading.rows.see(beside, beside);
    // The next one begins at the same commit and does not come to the side.
    const next = { ...request([]), firstParentOnly: true };
    expect(await choose(next)).toEqual([1, 2]);
    reading.dispose();
    repository.dispose();
  });
});
