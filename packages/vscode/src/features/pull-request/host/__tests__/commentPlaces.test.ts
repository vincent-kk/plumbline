// filid:contract AC-pr-review-comment-places
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LineRange } from '@plumbline/core/features/pull-request/diff';
import { stripComments } from '@plumbline/core/src/features/pull-request/diff/lib/comments/compiler/stripComments';
import type { PullThread } from '@plumbline/core/tools/github';
import { changed, HEAD } from './helpers/reviewSetup';
import { createComments } from '../lib/comments/createComments';
import { boxesFixture } from './helpers/boxesFixture';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const PAIR = { left: 'x:/old/a.ts', right: 'x:/new/a.ts' };

/** Numbers by chance, the same ones for the same seed. */
const chance = (seed: number) => {
  let state = seed;
  return (below: number) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7f_ff_ff_ff;
    return Math.floor((state / 0x80_00_00_00) * below);
  };
};
/** What is written into a file, and what of each line is left without comments; nothing of a line that goes. */
type Written = readonly (readonly [line: string, left: string | undefined])[];
const PARTS: readonly ((id: number) => Written)[] = [
  (id) => [[`f(${id});`, `f(${id});`]],
  (id) => [[`f(${id}); // why`, `f(${id});`]],
  (id) => [[`f(/* in */ ${id});`, `f( ${id});`]],
  () => [['', '']],
  () => [['// alone', undefined]],
  () => [['  /* alone */  ', undefined]],
  () => [
    ['/**', undefined],
    [' * Many lines.', undefined],
    [' */', undefined],
  ],
  (id) => [
    [`f(${id}); /* from here`, `f(${id});`],
    ['over a line', undefined],
    [`to there */ g(${id});`, ` g(${id});`],
  ],
  () => [['// eslint-disable-next-line', '// eslint-disable-next-line']],
];
/** Makes a file, and tells which of its lines are left and how each of them reads then. */
const made = (next: ReturnType<typeof chance>) => {
  const lines = Array.from({ length: 1 + next(14) }, (_, id) =>
    PARTS[next(PARTS.length)]!(id),
  ).flat();
  const [ending, last] = [['\n', '\r\n'][next(2)]!, next(2) === 0];
  const text = lines.map(([line]) => line).join(ending) + (last ? ending : '');
  if (!last && lines.at(-1)?.[0] === '') {
    // What comes after the last line end is no line.
    lines.pop();
  }
  const left = lines.flatMap(([, one], at) =>
    one === undefined ? [] : [{ at, text: one }],
  );
  const stripped = stripComments({ name: 'a.ts', text })!;
  return { count: lines.length, left, stripped };
};
/** Ranges of a file that do not touch each other, of which the last can go to its end. */
const rangesIn = (next: ReturnType<typeof chance>, count: number) => {
  const ranges: LineRange[] = [];
  for (let at = next(3); at < count; at += 1 + next(3)) {
    const end = at + 1 + next(6);
    ranges.push({ start: at, end: next(5) === 0 ? Infinity : end });
    at = end;
  }
  return ranges.slice(
    0,
    1 + ranges.findIndex(({ end }) => end === Infinity) || ranges.length,
  );
};

describe('the place of a comment without the comments of the code', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is the line that the user saw, there and back, in files by chance', async () => {
    let [written, moved] = [0, 0];
    for (let seed = 1; seed <= 400; seed += 1) {
      const next = chance(seed);
      const [base, head] = [made(next), made(next)];
      const ranges = rangesIn(next, head.count);
      const threads: PullThread[] = (['base', 'head'] as const).flatMap(
        (side) =>
          Array.from({ length: (side === 'base' ? base : head).count }).map(
            (_, at) => ({
              ...{ path: 'a.ts', side, line: at + 1, isResolved: false },
              ...{ isOutdated: false, commentCount: 1 },
              comments: [
                { author: 'bob', body: `${side} ${at}`, createdAt: 60 },
              ],
            }),
          ),
      );
      const waiting: Parameters<typeof waitingFor>[0][] = [];
      const waitingFor = (one: { line: number; startLine?: number }) => ({
        ...{ ...one, id: String(one.line), commit: HEAD, path: 'a.ts' },
        body: `waits ${one.startLine ?? one.line} ${one.line}`,
      });
      const { boxAt, boxes, rangesOf } = boxesFixture();
      const comments = createComments({
        linesOf: async () => ranges,
        said: () => ({
          ...{ viewer: 'me', threads, waiting: waiting.map(waitingFor) },
        }),
      });
      comments.follow({
        ...{ pair: PAIR, head: '7 a', file: changed('a.ts') },
        lines: { left: base.stripped.lines, right: head.stripped.lines },
      });
      // What VS Code shows, which has an empty line after a last line end.
      const [shown = [], old = []] = [head, base].map(({ stripped }) =>
        stripped.text.split(/\r?\n/),
      );
      const textsOf = ({ left }: typeof head) => left.map(({ text }) => text);
      expect([
        ...[shown.slice(0, head.left.length), old.slice(0, base.left.length)],
      ]).toEqual([textsOf(head), textsOf(base)]);
      const open = await rangesOf(PAIR.right, shown.length);
      const isTaken = (at: number) =>
        ranges.some(({ end, start }) => at >= start && at < end);
      const lines = open.flatMap(([start, end]) =>
        Array.from({ length: end - start + 1 }, (_, at) => start + at),
      );
      // Every line that takes a comment and is left takes one here, and no other.
      expect(lines).toEqual(
        head.left.flatMap(({ at }, line) => (isTaken(at) ? [line] : [])),
      );
      for (const [start, end] of open) {
        const first = start + next(end - start + 1);
        const last = first + next(end - first + 1);
        const place = comments.placeOf(boxAt(PAIR.right, first, last))?.place;
        const [from, to] = [head.left[first]!.at + 1, head.left[last]!.at + 1];
        expect(place).toEqual({
          ...{ path: 'a.ts', line: to },
          ...(from < to && { startLine: from }),
        });
        // GitHub takes both ends only in one range of the file, whatever lies between them.
        expect(ranges.some((one) => from > one.start && to <= one.end)).toBe(
          true,
        );
        waiting.push({ line: to, ...(from < to && { startLine: from }) });
        comments.update();
        const box = boxes().find(({ text }) => text === `waits ${from} ${to}`);
        expect(box).toMatchObject({
          side: PAIR.right,
          start: first,
          end: last,
        });
        written += 1;
      }
      for (const [side, address, one] of [
        ['base', PAIR.left, base],
        ['head', PAIR.right, head],
      ] as const) {
        for (let at = 0; at < one.count; at += 1) {
          const box = boxes().find(({ text }) => text === `${side} ${at}`);
          const after = one.left.findIndex((line) => line.at >= at);
          const place = after === -1 ? Math.max(0, one.left.length - 1) : after;
          const isLeftOut = one.left[place]?.at !== at;
          expect(box).toEqual({
            ...{ side: address, start: place, end: place },
            label: isLeftOut
              ? `Plumbline Review: line ${at + 1}, which is left out here`
              : 'Plumbline Review',
            text: `${side} ${at}`,
          });
          moved += isLeftOut ? 1 : 0;
        }
      }
      vi.restoreAllMocks();
    }
    // The chance has brought what the test is about.
    expect([written > 300, moved > 1000]).toEqual([true, true]);
  });

  it('is none on the empty line that VS Code shows after the last one', () => {
    const { boxAt } = boxesFixture();
    const comments = createComments({
      linesOf: async () => [{ start: 0, end: Infinity }],
      said: () => ({ viewer: 'me', threads: [], waiting: [] }),
    });
    comments.follow({
      ...{ pair: PAIR, head: '7 a', file: changed('a.ts') },
      lines: { left: [], right: [3] },
    });
    expect(comments.placeOf(boxAt(PAIR.right, 0, 0))?.place).toEqual({
      path: 'a.ts',
      line: 4,
    });
    expect(comments.placeOf(boxAt(PAIR.right, 0, 1))?.place).toBeUndefined();
    expect(comments.placeOf(boxAt(PAIR.right, 1, 1))?.place).toBeUndefined();
  });
});
