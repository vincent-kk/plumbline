const DIRECTIVE = /eslint-/;
const WHOLE_LINES = /^[ \t]*(?:\/\*[^]*?\*\/|\/\/.*)[ \t]*\n/gm;

/** A text without its comments. */
interface Left {
  readonly text: string;
  /** For each of its lines the one that it was, counted from 0. */
  readonly lines: readonly number[];
}

/** Leaves the comments out; good enough for the made-up files, where the product asks a parser. */
export function withoutComments(text: string): Left {
  const gone = new Set<number>();
  const code = text.replace(WHOLE_LINES, (lines, at: number) => {
    if (DIRECTIVE.test(lines)) {
      return lines;
    }
    const first = text.slice(0, at).split('\n').length - 1;
    const count = lines.split('\n').length - 1;
    for (let line = first; line < first + count; line += 1) {
      gone.add(line);
    }
    return '';
  });
  const all = text.replace(/\n$/, '').split('\n').keys();
  return {
    text: code.replace(/(\S)[ \t]*\/\/.*$/gm, '$1'),
    lines: [...all].filter((line) => !gone.has(line)),
  };
}
