// filid:contract AC-code-lens-targets
import { describe, expect, it } from 'vitest';
import { lensTargets, type SymbolNode } from '../lib/lensTargets';
import { readRecorded } from './helpers/readRecorded';

/** The declarations of a recorded file that get a lens, by their first line, counted from 1. */
const targetsIn = (name: string, languageId = 'typescript') =>
  lensTargets(readRecorded(name).symbols, languageId)
    .sort((a, b) => a.startLine - b.startLine)
    .map((target) => `${target.startLine + 1} ${target.name}`);

/** A variable, or a property of an object or of a class, whose range has this text. */
const isTarget = (text: string, within: 'file' | 'object' | 'class') => {
  const leaf = { startLine: 1, endLine: 1, children: [] };
  const node = (kind: number, child?: SymbolNode): SymbolNode => ({
    ...{ ...leaf, kind, name: child ? 'outer' : 'it' },
    readText: () => (child ? 'outer = {' : text),
    ...(child && { startLine: 0, children: [child] }),
  });
  const [CLASS, PROPERTY, VARIABLE] = [4, 6, 12];
  const symbol = {
    file: () => node(VARIABLE),
    object: () => node(VARIABLE, node(PROPERTY)),
    class: () => node(CLASS, node(PROPERTY)),
  }[within]();
  return lensTargets([symbol], 'typescript').some(({ name }) => name === 'it');
};

describe('the declarations that get code lenses', () => {
  it('are the outer functions, also those that a variable holds, and none inside of them', () => {
    expect(targetsIn('outer.tsx')).toEqual([
      '3 Props',
      '5 Provider',
      '14 Field',
      '21 useStore',
      '29 useTyped',
      // The members of `handlers`, which has none itself.
      '34 open',
      '37 close',
      '40 old',
      '43 wrapped',
      '46 deep',
      '49 walk',
      "55 'quoted-name'",
      '59 go',
      '62 go',
      '66 later',
      '70 withDefault',
      '71 plainFunction',
      '74 asyncArrow',
      '78 second',
      '79 older',
      '83 method',
      '87 b',
      '91 picked',
      '92 run',
      '97 default',
    ]);
  });

  it('are types, classes and what classes hold', () => {
    expect(targetsIn('types.ts')).toEqual([
      '1 Reader',
      '9 OneLine',
      '10 Alias',
      '14 Union',
      '15 Fn',
      '16 Generic',
      '18 Color',
      '22 Fast',
      '23 Shown',
      '24 Machine',
      '27 onPick',
      '31 run',
      '33 made',
      '34 constructor',
      '37 run',
      '44 stop',
      '55 go',
      '57 #hidden',
      '59 Empty',
      '61 shown',
      '62 arrow',
      '63 In',
      '65 K',
      '66 m',
      '71 f',
      '72 Options',
      '75 Decorated',
      '78 method',
      '84 documented',
      '85 overloaded',
      '86 overloaded',
      '87 overloaded',
      '88 outer',
      '95 Merged',
      '96 Merged',
      '98 run',
    ]);
  });

  it('are told apart by the value and not by the types beside it', () => {
    expect(targetsIn('more.tsx')).toEqual([
      // Not `run` and `onPick` of the type in `createContext<{ … }>`.
      '8 onPick',
      '10 run',
      '17 add',
      '18 drop',
      '22 pick',
      '29 onPick',
      '33 go',
      '36 go',
      '38 each',
      '39 lazy',
      '41 typedArrow',
      '42 iife',
      '47 default',
    ]);
    expect(targetsIn('loose.ts')).toEqual([
      '3 type',
      '4 load',
      '9 two',
      '12 late',
      '13 x',
      '14 go',
    ]);
  });

  it('are the callbacks that a file calls by itself, and the members of what it exports', () => {
    expect(targetsIn('things.test.ts')).toEqual([
      '3 setup',
      "5 describe('a thing') callback",
      '15 setTimeout() callback',
      '22 run',
      '24 other',
      '25 third',
    ]);
    expect(targetsIn('exported.ts')).toEqual(['3 run', '6 go']);
    expect(targetsIn('defaultClass.ts')).toEqual([
      '1 default',
      '2 run',
      '3 go',
    ]);
  });

  it('are one for each line, the outer one', () => {
    // Its class and its constructor begin together.
    expect(targetsIn('old.js', 'javascript')).toEqual([
      '1 Old',
      '4 go',
      '7 arrow',
      '8 run',
    ]);
  });

  it('are no selectors of a style sheet, but its functions and mixins', () => {
    expect(targetsIn('style.css', 'css')).toEqual([]);
    expect(targetsIn('style.scss', 'scss')).toEqual(['2 round', '11 twice']);
    expect(targetsIn('style.less', 'less')).toEqual(['2 .round']);
  });

  describe('in another language than JavaScript', () => {
    const [METHOD, ENUM, INTERFACE, VARIABLE] = [5, 9, 10, 12];
    const node = (
      kind: number,
      name: string,
      startLine: number,
      children: SymbolNode[] = [],
      text = '',
    ): SymbolNode => ({
      ...{ kind, name, startLine, endLine: startLine, children },
      readText: () => text,
    });
    const namesOf = (symbols: SymbolNode[], languageId: string) =>
      lensTargets(symbols, languageId).map(({ name }) => name);

    it('are the methods of an enum and of an interface too, which have bodies there', () => {
      const symbols = [
        node(ENUM, 'Color', 1, [node(METHOD, 'next', 2)]),
        node(INTERFACE, 'Shape', 4, [node(METHOD, 'area', 5)]),
      ];
      expect(namesOf(symbols, 'java')).toEqual([
        ...['Color', 'next', 'Shape', 'area'],
      ]);
      expect(namesOf(symbols, 'typescriptreact')).toEqual(['Color', 'Shape']);
    });

    it('are not told by a code that only looks like JavaScript', () => {
      const usage = node(VARIABLE, 'USAGE', 1, [], 'USAGE = """ a => b """');
      const table = node(VARIABLE, 'T', 2, [], "T = array('a' => 1)");
      expect(namesOf([usage], 'python')).toEqual([]);
      expect(namesOf([table], 'php')).toEqual([]);
      const arrow = node(VARIABLE, 'go', 3, [], 'go = () => 1');
      const languages = [
        ...['javascript', 'javascriptreact', 'typescript', 'typescriptreact'],
        ...['vue', 'svelte', 'astro'],
      ];
      for (const one of languages) {
        expect(namesOf([arrow], one)).toEqual(['go']);
      }
    });

    it('are what a variable has inside, whatever it is called and with or without a body', () => {
      const inside = [node(METHOD, 'run', 2), node(11, 'on callback', 3)];
      const symbols = [node(VARIABLE, 'M', 1, inside, 'M = {')];
      expect(namesOf(symbols, 'lua')).toEqual(['run', 'on callback']);
    });
  });

  it('read the text of no more than the outer variables and properties', () => {
    const { read, symbols } = readRecorded('types.ts');
    lensTargets(symbols, 'typescript');
    expect(read).not.toContain('nestedFn');
    expect(read).not.toContain('Reader');
    expect(read).toContain('Alias');
  });

  it.each([
    ['x = /=>/', false],
    ['x = text.split(/=>/)', false],
    ['x = `${a} => b`', false],
    ["x = 'function'", false],
    ['x = "=>" // => a', false],
    ['x = /* => */ 3', false],
    ['x = a >= b', false],
    ['x = a.functions', false],
    ['x: Array<() => void> = given', false],
    ['x = new Map<string, Array<() => void>>()', false],
    ['x = [() => 1]', false],
    ['x = all([() => 1])', false],
    ['x = { go: () => 1 } satisfies Record<string, () => number>', false],
    ['x = class { go = () => 1 }', false],
    ['x: (a: string) => void', false],
    ['x = (i<3) && (() => 1)', true],
    ['x = i < 3 && (() => 1)', true],
    ['x = value as () => void', false],
    ["x = 'a' as unknown as () => void", false],
    ['x = value satisfies () => void', false],
    ['x = f(a as () => void)', false],
    ['x = f(a as Map<string, () => void>, b)', false],
    ['x = (async () => 1) as unknown as Foo', true],
    ['x = (a = b as C) => a', true],
    ['x = memo(x as any)(() => 1)', true],
    ['x = memo(a as T, () => 1)', true],
    ['x = (a as boolean) ? () => 1 : b', true],
    ['x = a as boolean ? () => 1 : b', true],
    ['x = a as boolean && (() => 1)', true],
    ['x = as => as.a', true],
    ['x = a.as(() => 1)', true],
    ['x = !/=>/.test(s)', false],
    ['x = a && /=>/.test(s)', false],
    ['x = a ? /=>/ : /function/', false],
    ['x = !/["\']/.test(s) && (() => 1)', true],
    ['x = a / b / (() => 1)()', true],
    ['x: (a: string) => void = (a) => a', true],
    ['x = (a = 1, { b } = {}) => a', true],
    ['x = async <T,>(a: T) => a', true],
    ['x = function* () {}', true],
    ['x = memo<Props>(({ a }) => a)', true],
    ["x = memo('it\\'s', () => 1)", true],
    ['type = () => 1', true],
    ['export declare type X = string', true],
  ])('find in the variable `%s` a function or a type: %s', (text, found) => {
    expect(isTarget(text, 'file')).toBe(found);
  });

  it.each([
    ['x: memo(() => 1)', 'object', true],
    ["'a:b': memo(() => 1)", 'object', true],
    ['x: 1', 'object', false],
    ['x: noop as () => void', 'object', false],
    // VS Code gives an arrow function of an object as a method, so this is a member of a type.
    ['x: (a: string) => void', 'object', false],
    ['x?: ((a: string) => void) | undefined', 'object', false],
    ['x', 'object', false],
    ['readonly x = () => 1', 'class', true],
    ['x: () => void', 'class', false],
    ['x: undefined | (() => void)', 'class', false],
    ['x: () => void = () => 1', 'class', true],
    ['get x() { return () => 1; }', 'class', false],
  ] as const)('find in `%s` of an %s a function: %s', (text, within, found) => {
    expect(isTarget(text, within)).toBe(found);
  });
});
