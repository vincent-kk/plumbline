// filid:contract AC-pr-diff-typed-comments
import { describe, expect, it } from 'vitest';
import { judgeChanges } from '../../lib/comments/compiler/judgeChanges';
import { readTags } from '../../lib/comments/compiler/readTags';
import { comparisonOf } from '../helpers/comparisonOf';

const comment = (...lines: string[]) =>
  ['/**', ...lines.map((line) => ` * ${line}`), ' */'].join('\n');
const isTold = (name: string, ...sides: [string, string]) => {
  const [base, head] = sides.map((one) => `${one}\nf();\n`);
  const verdict = judgeChanges(comparisonOf(name, base!, head!));
  return verdict.kind === 'judged' && verdict.isCommentsOnly;
};

describe('the comments of JavaScript, in which types are written', () => {
  it.each([
    ['the words of a comment', ['Old.'], ['New.']],
    ['the words behind a type', ['@param {A} a - Old.'], ['@param {A} a New.']],
    [
      'words over two lines',
      ['@returns {A} Old', 'words.'],
      ['@returns {A} New'],
    ],
    ['an example', ['@example f(1)'], ['@example f(2)']],
    [
      'words around a link',
      ['@param {A} a See {@link b}.'],
      ['@param {A} a See the longer {@link b} there.'],
    ],
    [
      'words beside a property',
      ['@typedef {object} A', '@property {B} b - Old.'],
      ['@typedef {object} A', '@property {B} b - New.'],
    ],
    [
      'the lines of a type',
      ['@type {{ a: B,', ' c: D }}'],
      ['@type {{ a: B, c: D }}'],
    ],
  ])('may differ in %s', (_, base, head) => {
    expect(isTold('a.js', comment(...base), comment(...head))).toBe(true);
  });

  it('are code where they tell a type', () => {
    const all: [string, string[], string[]][] = [
      ['one example more', ['@type {A}'], ['@type {A}', '@example f(2)']],
      [
        'one author more',
        ['@type {A}'],
        ['@type {A}', '@author A <a@x.invalid>'],
      ],
      [
        'a tag that ends a list',
        ['@callback A', '@param {B} b', '@returns {C}'],
        ['@callback A', '@param {B} b', '@example a(b)', '@returns {C}'],
      ],
      [
        'one that ends another',
        ['@overload', '@param {B} b'],
        ['@overload', '@since 1', '@param {B} b'],
      ],
      [
        'the order of tags',
        ['@param {A} a', '@param {B} b'],
        ['@param {B} b', '@param {A} a'],
      ],
      [
        'a tag that stands where it must not',
        ['@callback A'],
        ['@callback A', '@template T'],
      ],
      ['a word that looks like a tag', ['Old `@b`.'], ['New.']],
      ['the space in a text', ['@type {"a  b"}'], ['@type {"a b"}']],
      ['the space in a template', ['@type {`a  ${b}`}'], ['@type {`a ${b}`}']],
      ['a type', ['@type {A}'], ['@type {B}']],
      ['a kind of type', ['@type {A | B}'], ['@type {A & B}']],
      ['a list', ['@type {A[]}'], ['@type {readonly A[]}']],
      ['a name', ['@param {A} a'], ['@param {A} b']],
      ['what may be left out', ['@param {A} a'], ['@param {A} [a]']],
      ['a tag', ['@param {A} a'], ['@param {A} a', '@returns {B}']],
      ['a type with a name', ['@typedef {A} B'], ['@typedef {A} C']],
      [
        'a property',
        ['@typedef {object} A', '@property {B} b'],
        ['@typedef {object} A', '@property {C} b'],
      ],
      [
        'a list of objects',
        ['@typedef {object} A', '@property {B} b'],
        ['@typedef {object[]} A', '@property {B} b'],
      ],
      [
        'a list behind its name',
        ['@param a {object}', '@param a.b {B}'],
        ['@param a {object[]}', '@param a.b {B}'],
      ],
      [
        'a function',
        ['@callback A', '@param {B} b'],
        ['@callback A', '@param {C} b'],
      ],
      ['a parameter of a type', ['@template T'], ['@template U']],
      ['the limit of one', ['@template {A} T'], ['@template {B} T']],
      ['a demand', ['@satisfies {A}'], ['@satisfies {B}']],
      ['an import', ["@import { A } from 'a'"], ["@import { A } from 'b'"]],
      ['a base', ['@extends {A<B>}'], ['@extends {A<C>}']],
      ['who may use it', ['@private'], ['@protected']],
    ];
    const sidesOf = ([, base, head]: (typeof all)[number]) =>
      [comment(...base), comment(...head)] as const;
    for (const name of ['a.js', 'a.mjs', 'a.jsx']) {
      const told = all.filter((one) => isTold(name, ...sidesOf(one)));
      expect([name, told]).toEqual([name, []]);
    }
    // The compiler does not read them there.
    expect(all.filter((one) => !isTold('a.ts', ...sidesOf(one)))).toEqual([]);
  });

  it('are code where one more of them takes a type away', () => {
    const typed = comment('@type {A}');
    expect(isTold('a.js', typed, `${typed}\n/** Words. */`)).toBe(false);
    expect(isTold('a.js', typed, `${typed}\n// Words.`)).toBe(true);
    expect(isTold('a.js', typed, '')).toBe(false);
    expect(isTold('a.js', '/** a */', '/** a */\n/** b */')).toBe(true);
  });

  it('are code where a line end decides to what they belong', () => {
    const file = (...lines: string[]) =>
      ['g(); /* x', ...lines, '*/ /** @type {A} */', 'let a = f();', ''].join(
        '\n',
      );
    const verdict = (name: string) =>
      judgeChanges(comparisonOf(name, file(' y'), file('*/', '/*')));
    expect(verdict('a.js')).toMatchObject({ isCommentsOnly: false });
    expect(verdict('a.ts')).toMatchObject({ isCommentsOnly: true });
  });

  it('are code where the compiler finds another error in them', () => {
    const [base, head] = [[], ['/**']].map((more) =>
      ['/**', ' * @see A', ...more, ' */'].join('\n'),
    );
    expect(isTold('a.js', base!, head!)).toBe(false);
    expect(isTold('a.ts', base!, head!)).toBe(true);
  });

  it('are not read where nothing begins a tag', () => {
    expect(readTags('/** {A} */').tags).toBe('');
    expect(readTags('// @type {A}\n/* @type {A} */').tags).toBe('');
  });
});
