// filid:contract AC-pr-diff-kept-code
import { describe, expect, it } from 'vitest';
import { keepsCode } from '../../lib/comments/compiler/keepsCode';
import { lineStartsOf } from '../../lib/comments/compiler/lineStartsOf';
import { readSource } from '../../lib/comments/compiler/readSource';
import { spansMeeting } from '../../lib/comments/compiler/spansMeeting';
import { codeOf } from '../helpers/codeOf';

/** Pieces of a program in which a comment can be mistaken. */
const PIECES = [
  ...['// a', '/* a */', '/*\n * a\n\n * b\n */', '', '#!x'],
  ...['f();', 'g(`\nx\n`);', "d = 'a\\\nb';", 'c = 1\n/ 2\n/ 3;'],
  ...['h = (<p>\n</p>);', 'h = (<p>\ntext\n{b}\n</p>);', 'h = <p\na="b"\n/>;'],
  ...['/* a */ i();', 'j( // a\n);', '/* a\n */ k(/* b\n */);'],
];
/** Lines that are put into it. */
const LINES = [
  ...['// a', '/*', '*/', ' * a', '/* a */', '', '/* a */ /*', '*/ /*'],
  ...['/* a */ // b', '// */', 'f();', '`'],
];

/** Comments that tell the compiler a type. */
const TYPED = [
  '/** @type {A} */',
  '/** @type {A} The words. */',
  '/**\n * Words.\n * @param {A} a - Words.\n * @returns {B}\n */',
];

/** Numbers that are the same in each run. */
const numbers = (seed: number) => () => {
  seed = (seed * 48_271) % 2_147_483_647;
  return seed;
};

describe('lines in the place of others, without a second reading', () => {
  it.each([
    ['a.tsx', PIECES],
    ['a.js', [...PIECES, ...TYPED]],
  ])(
    'keep the code exactly where they are said to, in %s',
    (name, pieces) => {
      const next = numbers(7);
      const some = (from: readonly string[], most: number) =>
        Array.from(
          { length: next() % (most + 1) },
          () => from[next() % from.length]!,
        );
      const count = { true: 0, false: 0 };
      for (let round = 0; round < 20_000; round += 1) {
        const text = [...some(pieces, 4), ''].join('\n');
        const reading = readSource({ name, text });
        const starts = lineStartsOf(text);
        const [one = 0, other = 0] = [next(), next()].map(
          (at) => starts[at % starts.length],
        );
        const span = { start: Math.min(one, other), end: Math.max(one, other) };
        if (!reading || spansMeeting(reading.spans, span).length > 0) {
          continue;
        }
        const others = some([...LINES, ...TYPED], 3)
          .map((line) => `${line}\n`)
          .join('');
        const changed =
          text.slice(0, span.start) + others + text.slice(span.end);
        if (changed === text) {
          continue;
        }
        const isKept =
          JSON.stringify(codeOf(name, changed)) ===
          JSON.stringify(codeOf(name, text));
        const isSaid = keepsCode(reading, { name, text }, [
          { ...span, others },
        ]);
        expect([text, span, others, isSaid]).toEqual([
          text,
          span,
          others,
          isKept,
        ]);
        count[`${isKept}`] += 1;
      }
      expect(Math.min(count.true, count.false)).toBeGreaterThan(1000);
    },
    180_000,
  );

  it('are told apart from what only touches them', () => {
    const spans = [
      { start: 0, end: 2 },
      { start: 2, end: 4 },
    ];
    expect(spansMeeting(spans, { start: 2, end: 2 })).toEqual([]);
    expect(spansMeeting(spans, { start: 1, end: 1 })).toEqual([spans[0]]);
    expect(spansMeeting(spans, { start: 1, end: 3 })).toEqual(spans);
  });
});
