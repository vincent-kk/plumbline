// filid:contract AC-pr-diff-syntax-changes
import { describe, expect, it } from 'vitest';
import { judgeChanges } from '../../lib/comments/compiler/judgeChanges';
import { stripComments } from '../../lib/comments/compiler/stripComments';
import { readBySyntax } from '../../lib/comments/compiler/syntax/readBySyntax';
import type { LineRange } from '../../types/commentVerdict';
import { comparisonOf } from '../helpers/comparisonOf';
import { syntaxFor } from '../helpers/defaultSyntax';

const judge = (language: string, base: string, head: string) =>
  judgeChanges(comparisonOf('a', base, head, syntaxFor(language)));
const isHidden = (language: string, base: string, head: string) => {
  const verdict = judge(language, base, head);
  return verdict.kind === 'judged' && verdict.isCommentsOnly;
};

/** Each text differs from the other in what a compiler or a tool reads. */
const CODE: readonly (readonly [string, string, string, string])[] = [
  [
    'Go',
    'a build tag',
    '//go:build linux\n\npackage a',
    '//go:build darwin\n\npackage a',
  ],
  [
    'Go',
    'what an example prints',
    'f()\n// Output:\n// a\n}',
    'f()\n// Output:\n// b\n}',
  ],
  ['Go', 'the C of a file', '// int a;\nimport "C"', '// int b;\nimport "C"'],
  [
    'Go',
    'an empty line below the C',
    '// int a;\nimport "C"',
    '// int a;\n\nimport "C"',
  ],
  [
    'Go',
    'a line passed over by a linter',
    'f() \n//nolint:all\ng()',
    'f() \n// Words.\ng()',
  ],
  [
    'C and C++',
    'an empty line that ends a macro',
    '#define A \\\nb\nc',
    '#define A \\\n\nb\nc',
  ],
  [
    'C and C++',
    'a fall through',
    'a();\n/* fall through */\ncase 1:',
    'a();\ncase 1:',
  ],
  [
    'Python',
    'an encoding',
    '# coding: utf-8\na = 1',
    '# coding: latin-1\na = 1',
  ],
  [
    'Python',
    'an encoding that moves down',
    '# a\n# coding: latin-1\na = 1',
    '# a\n# b\n# coding: latin-1\na = 1',
  ],
  ['Python', 'a type', 'a = [  \n# type: ignore\n]', 'a = [  \n# Words.\n]'],
  ['Python', 'a documentation string', '"""\n# a\n"""', '"""\n# b\n"""'],
  [
    'Python',
    'an empty line in a string',
    'a = """\nb\n"""',
    'a = """\n\nb\n"""',
  ],
  ['Python', 'the program of a file', '#!/bin/a\nb = 1', '#!/bin/c\nb = 1'],
  [
    'Rust',
    'an example that is run',
    '/// ```\n/// f(1);\n/// ```\nfn f() {}',
    '/// ```\n/// f(2);\n/// ```\nfn f() {}',
  ],
  [
    'Swift',
    'the version of the tools',
    '// swift-tools-version: 5.9\nf()',
    '// swift-tools-version: 6.0\nf()',
  ],
  ['Java', 'a mark for a linter', '// NOSONAR\nf();', '// Words.\nf();'],
  [
    'Kotlin',
    'code that a comment takes out',
    'f()\ng()\nh()',
    'f()\n/*\ng()\n*/\nh()',
  ],
  [
    'Kotlin',
    'a nested comment that takes out more',
    '/* a\n*/\nf()\n/* b */',
    '/* a\n/*\n*/\nf()\n/* b */',
  ],
  [
    'Python',
    'a cell of a notebook',
    '# MAGIC SELECT 1\nf()',
    '# MAGIC SELECT 2\nf()',
  ],
  [
    'Go',
    'what a generator reads',
    '// @Router /a [get]\nf()',
    '// @Router /b [get]\nf()',
  ],
  [
    'Rust',
    'an example without a mark',
    '///    f(1);\nfn f() {}'.replace('   ', '    '),
    '///     f(2);\nfn f() {}',
  ],
  [
    'C and C++',
    'what a test expects',
    'f();\n// CHECK: a\n',
    'f();\n// CHECK: b\n',
  ],
];

const LINES = [
  ...['/*', '*/', '// */', '// a', '/* b */', ' p', 'f()', '*/ /*', ''],
  ...['g(`', '`)', 'h("/*")', 'i \\', '// "'],
];
const numbers = (seed: number) => () => {
  seed = (seed * 48_271) % 2_147_483_647;
  return seed;
};
const codeOf = (language: string, text: string) =>
  readBySyntax(text, syntaxFor(language))?.spans.map(({ start, end }) =>
    text.slice(start, end),
  );
/** Makes the told changes in one side by the lines of the other. */
const withTold = (
  text: string,
  other: string,
  told: readonly (readonly [LineRange, LineRange])[],
) => {
  const [lines = [], others = []] = [text, other].map((one) => one.split('\n'));
  for (const [here, there] of told.toReversed()) {
    const count = here.end - here.start;
    lines.splice(here.start, count, ...others.slice(there.start, there.end));
  }
  return lines.join('\n');
};

describe('a change in a language that is known by its marks', () => {
  it.each(CODE)(
    'is shown in %s when it is of %s',
    (language, _, base, head) => {
      expect(isHidden(language, base, head)).toBe(false);
      expect(isHidden(language, head, base)).toBe(false);
    },
  );

  it.each([
    ['Go', '// A does.\nfunc A() {}', '// A did.\n// More.\nfunc A() {}'],
    ['Java', '/**\n * a\n */\nf();', '/**\n * b\n */\nf();'],
    ['Kotlin', '/* /* a\n */ */\nf()', '/* /* b\n */ */\nf()'],
    ['Rust', "/// A.\nfn f<'a>() {}", "/// B.\nfn f<'a>() {}"],
    ['C and C++', '#define A \\\n  b\n// c\n', '#define A \\\n  b\n// d\n'],
    [
      'C#',
      '/// <summary>A.</summary>\nf();',
      '/// <summary>B.</summary>\nf();',
    ],
    ['Swift', 'f()\n// a', 'f()\n'],
    ['Dart', '/// A.\nf();', '/// B.\nf();'],
    ['Python', '#!/bin/a\n\n# a\nb = 1', '#!/bin/a\n\n# c\n\nb = 1'],
  ])('is hidden in %s when it is of words alone', (language, base, head) => {
    expect(isHidden(language, base, head)).toBe(true);
  });

  it.each(['Go', 'Kotlin'])(
    'leaves the code of both sides, made in the old one and taken back in the new, in %s',
    (language) => {
      const next = numbers(17);
      const pick = () => LINES[next() % LINES.length]!;
      let told = 0;
      for (let round = 0; round < 30_000; round += 1) {
        const base = Array.from({ length: 3 + (next() % 6) }, pick);
        const head = [...base];
        for (let edits = 1 + (next() % 4); edits > 0; edits -= 1) {
          const at = next() % (head.length + 1);
          head.splice(at, next() % 2, ...(next() % 3 ? [pick()] : []));
        }
        const [before, after] = [base.join('\n'), head.join('\n')];
        const verdict = judge(language, before, after);
        if (verdict.kind !== 'judged' || verdict.changes.length === 0) {
          continue;
        }
        told += 1;
        const pairs = verdict.changes.map(
          (one) => [one.base, one.head] as const,
        );
        const made = withTold(before, after, pairs);
        const undone = withTold(
          ...([after, before] as const),
          pairs.map(([one, other]) => [other, one] as const),
        );
        expect([before, after, codeOf(language, made)]).toEqual([
          ...[before, after, codeOf(language, before)],
        ]);
        expect([before, after, codeOf(language, undone)]).toEqual([
          ...[before, after, codeOf(language, after)],
        ]);
      }
      expect(told).toBeGreaterThan(300);
    },
    180_000,
  );

  it('loses whole lines of comments only in a text without them', () => {
    const text =
      '// a\nf() // b\n/* c\n d */ g() /* e\n f */\nk()\n\n//nolint:x\n  /* i */\nh()\n// j\n';
    expect(
      stripComments({ name: 'a.go', text, syntax: syntaxFor('Go') })?.text,
    ).toBe('f() // b\n d */ g() /* e\nk()\n\n//nolint:x\n  /* i */\nh()\n');
  });

  it('keeps the lines of an example that is run in a text without comments', () => {
    const text = '/// ```\n/// f(1);\n/// ```\nfn f() {}\n// Words.\n';
    const syntax = syntaxFor('Rust');
    expect(stripComments({ name: 'a.rs', text, syntax })?.text).toBe(
      '/// ```\n/// f(1);\n/// ```\nfn f() {}\n',
    );
  });
});
