const AUTHORS = 40;
const FILES = 600;
const LINES = 120;
/** Every such commit joins one that was made beside the branch. */
const MERGE_EACH = 25;
const FIRST = Date.UTC(2020, 0, 1) / 1000;

const data = (text: string) => `data ${Buffer.byteLength(text)}\n${text}\n`;
const pathOf = (file: number) =>
  `src/part-${file % 12}/${file % 5 === 0 ? 'notes' : 'file'}-${file}.${file % 5 === 0 ? 'md' : 'ts'}`;

/**
 * Writes a history for `git fast-import`: functions in many files, of which every commit changes one or two. It is
 * the same each time.
 * @param commits - How many commits the branch gets.
 */
export function* madeHistory(commits: number): Generator<string> {
  const texts = Array.from({ length: FILES }, (_, file) =>
    Array.from({ length: LINES }, (_, line) =>
      line % 6 === 0
        ? `export function part${file}at${line}() {`
        : line % 6 === 5
          ? '}'
          : `  use(${line});`,
    ),
  );
  const write = (file: number) =>
    `M 100644 inline ${pathOf(file)}\n${data(`${texts[file]?.join('\n')}\n`)}`;
  const head = (at: number, title: string) => {
    const name = `Author ${at % AUTHORS}`;
    const who = `${name} <author${at % AUTHORS}@example.invalid> ${FIRST + at * 600} +0000`;
    return `author ${who}\ncommitter ${who}\n${data(title)}`;
  };
  /** Changes one line and gives the file. */
  const change = (at: number, of: number) => {
    const file = (at * 7 + of * 131) % FILES;
    const line = (at * 13) % LINES;
    if (line % 6 !== 0 && line % 6 !== 5) {
      texts[file]![line] = `  use(${line}, ${at});`;
    }
    return write(file);
  };
  yield `commit refs/heads/main\nmark :1\n${head(0, 'Begin')}${texts.map((_, file) => write(file)).join('')}\n`;
  let mark = 1;
  for (let at = 1; at < commits; at++) {
    const parent = mark;
    if (at % MERGE_EACH === 0) {
      mark += 1;
      yield `commit refs/heads/beside\nmark :${mark}\n${head(at, `Work beside ${at}`)}from :${parent}\n${change(at, 2)}\n`;
      mark += 1;
      yield `commit refs/heads/main\nmark :${mark}\n${head(at, `Merge pull request #${at} from o/beside`)}from :${parent}\nmerge :${mark - 1}\n${change(at, 2)}\n`;
    } else {
      mark += 1;
      const files = change(at, 0) + (at % 3 === 0 ? change(at, 1) : '');
      yield `commit refs/heads/main\nmark :${mark}\n${head(at, `Change ${at} (#${at})\n\nWhy it was needed, in a sentence or two.`)}from :${parent}\n${files}\n`;
    }
  }
  yield 'reset refs/heads/beside\nfrom 0000000000000000000000000000000000000000\n\n';
}
