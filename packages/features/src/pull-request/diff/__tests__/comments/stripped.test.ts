// filid:contract AC-pr-diff-without-comments
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripComments } from '../../lib/comments/compiler/stripComments';
import { codeOf } from '../helpers/codeOf';

const strip = (text: string, name = 'a.ts') =>
  stripComments({ name, text })?.text;

describe('a text without its comments', () => {
  it.each([
    ['a line of its own', 'f();\n  // a\ng();\n', 'f();\ng();\n'],
    ['one of many lines', '/**\n * a\n\n * b\n */\nf();\n', 'f();\n'],
    ['behind code', 'f(); // a\ng(); /* b */\n', 'f();\ng();\n'],
    ['before code', '  /* a */ f();\n', '  f();\n'],
    ['within code', 'f(a /* b */ , c);\n', 'f(a , c);\n'],
    ['between two words', 'typeof/**/a;\n', 'typeof a;\n'],
    ['two in a line', '/* a */ /* b */\nf(/* c */ d /* e */);\n', 'f( d );\n'],
    ['over the end of a line', 'f(1, /* a\n b */ 2);\n', 'f(1,\n 2);\n'],
    ['empty lines, which stay', 'f();\n\n// a\n\ng();\n', 'f();\n\n\ng();\n'],
    ['the last line', 'f();\n// a', 'f();\n'],
    [
      'other ends of lines',
      'f(); // a\r\n// b\r\ng();\r\n',
      'f();\r\ng();\r\n',
    ],
  ])('has the rest as it was: %s', (_, text, rest) => {
    expect(strip(text)).toBe(rest);
  });

  it('keeps what only looks like one, and directives', () => {
    const text = [
      'const a = `// ${b} /* c */`;',
      'const d = /\\/\\*/g; // @ts-ignore',
      '// eslint-disable-next-line x',
      "const e = '// f';",
      '',
    ].join('\n');
    expect(strip(text)).toBe(text);
    const jsx = 'x = <p>// a /* b */</p>;\n';
    expect(strip(jsx, 'a.tsx')).toBe(jsx);
  });

  it('knows which line of the file each of its lines was', () => {
    const text = '/* a\n b */\nf(); // c\n\n// d\n/* e\n */ g();\nh();';
    const found = stripComments({ name: 'a.ts', text });
    expect(found?.text.split('\n')).toEqual(['f();', '', ' g();', 'h();']);
    expect(found?.lines).toEqual([2, 3, 6, 7]);
  });

  it('is none with an error in the syntax', () => {
    expect(strip('f( // a')).toBeUndefined();
  });

  it('has every token of the code, in real files', () => {
    const root = path.resolve(__dirname, '../../../../../..');
    const files = ['features/src/pull-request/diff', 'tools/src/github']
      .flatMap((folder) =>
        fs
          .readdirSync(path.join(root, folder), {
            ...{ recursive: true, encoding: 'utf8' },
          })
          .map((name) => path.join(folder, name)),
      )
      .filter((name) => name.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(200);
    for (const name of files) {
      const text = fs.readFileSync(path.join(root, name), 'utf8');
      const rest = strip(text, name) ?? '';
      expect([name, codeOf(name, rest)]).toEqual([name, codeOf(name, text)]);
    }
  });
});
