// filid:contract AC-pr-diff-stripped-code
import { describe, expect, it } from 'vitest';
import { hasTypesInComments } from '../../lib/comments/compiler/hasTypesInComments';
import { isDirective } from '../../lib/comments/compiler/isDirective';
import { readSource } from '../../lib/comments/compiler/readSource';
import { readTags } from '../../lib/comments/compiler/readTags';
import { stripComments } from '../../lib/comments/compiler/stripComments';

const isAlike = (name: string, base: string, head: string) =>
  stripComments({ name, text: base })?.text ===
  stripComments({ name, text: head })?.text;

/** Lists the tokens of a file, its directives, and in JavaScript the comments with tags. */
const kept = (name: string, text: string) => {
  const reading = readSource({ name, text });
  const partsOf = (all: readonly { start: number; end: number }[] = []) =>
    all.map(({ start, end }) => text.slice(start, end));
  const isTyped = hasTypesInComments(name);
  return (
    reading && [
      partsOf(reading.spans),
      partsOf(reading.comments).filter(
        (one) => isDirective(one) || (isTyped && readTags(one).tags !== ''),
      ),
    ]
  );
};
const PIECES = [
  ...['f();', 'g(1);', 'h(/* a */ 1);', 'i(); // b', '', '// c', '/* d\n */'],
  ...['/** @type {A} */', '/** @type {B} */', '/** Words. */', '// @ts-ignore'],
  ...['/** @type {A} */ (j);', '// eslint-disable-line', 'k = `\n// l\n`;'],
];

describe('two texts that are the same without their comments', () => {
  it.each([
    ['a parameter', '/** @param {string} a */', '/** @param {number} a */'],
    [
      'a named type',
      '/** @typedef {{a: 1}} T */',
      '/** @typedef {{a: 2}} T */',
    ],
    ['a cast', '/** @type {A} */ (c);', '/** @type {B} */ (c);'],
  ])('do not differ in %s in JavaScript', (_, base, head) => {
    expect(isAlike('a.js', base, head)).toBe(false);
    expect(isAlike('a.jsx', base, head)).toBe(false);
    expect(isAlike('a.ts', base, head)).toBe(true);
  });

  it('may differ in a name that a comment without tags links to', () => {
    const [base, head] = ['/** {@link A} */\nf();', 'f();'];
    expect(isAlike('a.js', base, head)).toBe(true);
    expect(isAlike('a.ts', base, head)).toBe(true);
  });

  it('do not differ in a directive', () => {
    const [base, head] = ['/* eslint-disable a */', '/* eslint-disable b */'];
    expect(isAlike('a.ts', `${base}\nf();`, `${head}\nf();`)).toBe(false);
  });

  it.each(['a.ts', 'a.js'])('have the same code, in %s', (name) => {
    let seed = 5;
    const next = () => (seed = (seed * 48_271) % 2_147_483_647);
    const byText = new Map<string, string>();
    let alike = 0;
    for (let round = 0; round < 20_000; round += 1) {
      const lines = Array.from(
        { length: 1 + (next() % 3) },
        () => PIECES[next() % PIECES.length]!,
      );
      const text = `${lines.join('\n')}\n`;
      const rest = stripComments({ name, text })?.text;
      const code = JSON.stringify(kept(name, text));
      if (rest === undefined) {
        continue;
      }
      const before = byText.get(rest);
      alike += before === undefined ? 0 : 1;
      expect([rest, before ?? code]).toEqual([rest, code]);
      byText.set(rest, code);
    }
    expect(alike).toBeGreaterThan(1000);
  });
});
