// filid:contract AC-pr-diff-languages
import { describe, expect, it } from 'vitest';
import {
  growthOf,
  TOO_FAST,
} from '@plumbline/tools/src/__tests__/helpers/growthOf';
import { readBySyntax } from '../../lib/comments/compiler/syntax/readBySyntax';
import { spansMeeting } from '../../lib/comments/compiler/spansMeeting';
import { DEFAULT_SYNTAX, syntaxFor } from '../helpers/defaultSyntax';

/**
 * Programs in which every line with CODE is code, also where it looks like a comment, and every line with NOTE is a
 * comment. A line with neither is not looked at.
 */
const PROGRAMS: readonly (readonly [string, string, string])[] = [
  ['Go', 'marks in strings', 'a := "/*" // x\nCODE()\nb := "*/"\n// NOTE'],
  ['Go', 'a raw string over lines', 'a := `/*\n// CODE\n\\`\nCODE() // `\n'],
  ['Go', 'a rune', "a := '\"'\nCODE(\"/*\")\nb := '\\''\nCODE() /* a\nNOTE */"],
  ['Go', 'comments that nest nowhere', '/* /* NOTE */\nCODE()\n// */ NOTE'],
  ['Java', 'marks in strings', 'a = "http://x/*";\nCODE();\n/** NOTE\n */'],
  [
    'Java',
    'a text block',
    'a = """\n  /* CODE\n  \\""" // CODE\n  """;\n// NOTE',
  ],
  [
    'Java',
    'a quotation mark',
    "a = '\"';\nCODE('/', '*');\nb = '\\'';\n// NOTE",
  ],
  [
    'Kotlin',
    'code in a string',
    'a = "${f("a/*")}"\nCODE()\nb = "*/"\n// NOTE',
  ],
  [
    'Kotlin',
    'braces in code in a string',
    'a = "${ { "}/*" } }"\nCODE()\n// */ NOTE',
  ],
  [
    'Kotlin',
    'strings in one another',
    'a = "${"${"/*"}"}"\nCODE()\n// */ NOTE',
  ],
  [
    'Kotlin',
    'a raw string',
    'a = """\n// CODE\n${g("""/*""")}\n\\""""\nCODE()\n// NOTE',
  ],
  [
    'Kotlin',
    'more than one dollar',
    'a = $$"""${"/*\n// CODE\n"""\nCODE()\n// NOTE',
  ],
  [
    'Kotlin',
    'a name with a quotation mark',
    "fun `it's /* a`() = CODE\n// */ NOTE",
  ],
  ['Kotlin', 'nested comments', '/* /* NOTE */\nNOTE */\nCODE()'],
  ['Rust', 'nested comments', '/* a /* NOTE */\nNOTE */\nCODE();'],
  [
    'Rust',
    'a lifetime',
    "fn f<'a>(x: &'a str) {} /* '\nNOTE */\nCODE(\"'/*\");\n// NOTE",
  ],
  [
    'Rust',
    'two lifetimes and a quotation mark',
    "f::<'a,'b>('\"', \"/*\");\nCODE();\n// */ NOTE",
  ],
  ['Rust', 'a raw string', 'a = r#"/* "\n// CODE\n"#;\nCODE();\n// NOTE'],
  [
    'Rust',
    'a string over lines',
    'a = "\n// CODE\n\\"/*\n";\nCODE();\n// NOTE',
  ],
  ['Rust', 'bytes', "a = b'\"'; b = br\"/*\"; c = b'\\'';\nCODE();\n// NOTE"],
  [
    'C and C++',
    'marks in strings',
    'a = "/*";\nCODE();\nb = "\\"/*";\nCODE();\n// NOTE',
  ],
  [
    'C and C++',
    'a string that goes on',
    'a = "x\\\n/* CODE\\\n";\nCODE();\n// NOTE',
  ],
  [
    'C and C++',
    'a raw string',
    'a = R"x(\n// CODE\n)"/*\n)x";\nCODE();\n// NOTE',
  ],
  [
    'C and C++',
    'marks in a number',
    'a = 1\'000 + f(\'"\', "/*");\nCODE();\n// */ NOTE',
  ],
  [
    'C and C++',
    'an error that is not quoted',
    "#error don't /* x\nCODE();\n// */ NOTE",
  ],
  [
    'C#',
    'a verbatim string',
    'a = @"\\";\nCODE();\nb = @"""/*\n// CODE\n";\nCODE();\n// NOTE',
  ],
  ['C#', 'code in a string', 'a = $"{{ {f("/*")} }}";\nCODE();\n// */ NOTE'],
  ['C#', 'a raw string', 'a = """"\n// CODE """\n/*\n"""";\nCODE();\n// NOTE'],
  [
    'C#',
    'the name of a region',
    "#region don't /* x\nCODE();\n#endregion\n// */ NOTE",
  ],
  [
    'Swift',
    'code in a string',
    'a = "\\(f("/*"))"\nCODE()\nb = "\\\\(/*"\nCODE()\n// NOTE',
  ],
  [
    'Swift',
    'a string over lines',
    'a = """\n// CODE\n\\("""\n/*\n""")\n"""\nCODE()\n// NOTE',
  ],
  [
    'Swift',
    'other marks of strings',
    'a = #"\\("/*"#\nCODE()\nb = #"""#\nCODE("/*")\nc = #"\\#(f("/*"))"#\nCODE()\n// NOTE',
  ],
  [
    'Swift',
    'regular expressions',
    'a = /"/; b = "/*"\nCODE()\nc = #/\n// CODE\n"\n/#\nCODE("/*")\n// NOTE',
  ],
  ['Swift', 'nested comments', '/* /* NOTE */\nNOTE */\nCODE()'],
  [
    'Dart',
    'strings of each kind',
    "a = r'\\'; b = '/*';\nCODE();\nc = '''\n// CODE\n''';\nd = r\"\"\"\n/* CODE\\\"\"\";\nCODE();\n// NOTE",
  ],
  [
    'Dart',
    'code in a string',
    "a = '${f('/*')}';\nCODE();\nb = \"${ {'}': '/*'} }\";\nCODE();\n// NOTE",
  ],
  ['Dart', 'nested comments', '/* /* NOTE */\nNOTE */\nCODE();'],
  ['Python', 'marks in strings', "a = \"#\"; b = '\\'#'\nCODE()\n# NOTE"],
  [
    'Python',
    'a documentation string',
    'def f():\n    """\n    # CODE\n\n    \'\'\'\n    \\"""\n    """\n    # NOTE',
  ],
  [
    'Python',
    'a number written by a pattern',
    'a = f"{x:#x}"\nCODE()\nb = rf\'{y!r:>#{w}}\'\nCODE()\n# NOTE',
  ],
  [
    'Python',
    'a mark of a string in a comment',
    '# don\'t """ NOTE\nCODE()\n# NOTE',
  ],
];

/** Texts of which it cannot be told for certain what is a comment. */
const UNSURE: readonly (readonly [string, string, string])[] = [
  ['Go', 'a comment that does not end', 'f()\n/* a'],
  ['Go', 'C in it', '// int a;\nimport "C"\nf()'],
  ['Java', 'code in a template', 'a = STR."\\{f("/*")}";\nf();'],
  ['C#', 'a branch that can be left out', '#if A\n an /* a\n#endif\nf();'],
  ['C#', 'code in a raw string', 'a = $"""\n{f("""/*""")}\n""";\nf();'],
  ['C#', 'a format in a string over lines', 'a = $@"{1:/*}";\nf();'],
  ['C and C++', 'an end of a comment over three lines', '/* a *\\\n\\\n/ f();'],
  ['Python', 'code over lines in a string', 'a = f"""{f("""\n# a\n""")}"""'],
  ['Go', 'a string that does not end', 'a = "b\nf()'],
  ['Kotlin', 'a nested comment that does not end', '/* /* a */\nf()'],
  ['Kotlin', 'code in a string that does not end', 'a = "${f("b)}"\nf()'],
  ['Java', 'a mark written by its number', 'a = "\\u0022; /* b";'],
  ['C and C++', 'a comment that goes on in the next line', '// a \\\nf();'],
  ['C and C++', 'an end of a comment over two lines', '/* a *\\\n/ f(); /* */'],
  ['C and C++', 'three characters that stand for one', '// a ??/\nf();'],
  ['Python', 'a string within one of the same kind', 'a = f"{"""b"""}"\nf()'],
  ...['\r', '\u2028', '\u0085'].map(
    (end) =>
      [
        'Go',
        `a line end that git does not know, ${end.charCodeAt(0)}`,
        `// a${end}f()`,
      ] as const,
  ),
];

const read = (language: string, text: string) =>
  readBySyntax(text, syntaxFor(language));

describe('the comments of a language that is known by its marks', () => {
  it.each(PROGRAMS)('are told from the code in %s: %s', (language, _, text) => {
    const reading = read(language, text);
    let start = 0;
    const told = text.split('\n').map((line) => {
      const span = { start, end: start + line.length + 1 };
      start = span.end;
      const isCode = spansMeeting(reading?.spans ?? [], span).length > 0;
      return [line, isCode] as const;
    });
    expect(reading).toBeDefined();
    const wanted = told
      .filter(([line]) => /CODE|NOTE/.test(line))
      .map(([line]) => [line, line.includes('CODE')]);
    expect(told.filter(([line]) => /CODE|NOTE/.test(line))).toEqual(wanted);
  });

  it.each(UNSURE)('are not told in %s with %s', (language, _, text) => {
    expect(read(language, text)).toBeUndefined();
  });

  it('are looked at in every language of the setting', () => {
    const tried = new Set(PROGRAMS.map(([language]) => language));
    expect([...DEFAULT_SYNTAX.keys()].filter((one) => !tried.has(one))).toEqual(
      [],
    );
  });

  it('are found in a large file without looking everywhere again', () => {
    const reading = (count: number) => {
      const lines = Array.from({ length: count }, (_, at) =>
        at % 2 ? `// "a" 'b' ${at}` : `f("/*", 'c', ${at})`,
      );
      const text = lines.join('\n');
      return () => read('Go', text);
    };
    expect(growthOf(reading, 2_500)).toBeLessThan(TOO_FAST);
    expect(reading(20_000)()?.comments).toHaveLength(10_000);
  });
});
