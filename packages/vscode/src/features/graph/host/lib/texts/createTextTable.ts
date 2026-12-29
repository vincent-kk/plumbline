import type { CommitText } from '@plumbline/core/features/graph/data';
import type { Sha } from '@plumbline/core/tools/git';
import type { HeldGraph } from '../graph/createHeldGraph';
import { commitsOfRows } from './commitsOfRows';

/** Some rows, from the top, and their commits in the same order. */
interface TableRows {
  readonly rows: readonly number[];
  readonly commits: readonly Sha[];
}

/** The texts of the rows of one graph, as far as they were read. */
export interface TextTable {
  readonly graph: HeldGraph;
  /** The rows from one to before another whose text is not known; those of the whole graph without them. */
  missing(first?: number, end?: number): TableRows;
  put(row: number, text: CommitText): void;
  /** Gives the rows from one to before another whose text is known, from the top, with their texts. */
  texts(first: number, end: number): readonly (readonly [number, CommitText])[];
  /** Gives two lines for each row, its title and its author, to be searched as one text. */
  lines(): string;
  /** Each name of an author once, since the same few stand beside many commits. */
  readonly names: Map<string, string>;
}

/** Puts the texts of the commits that are still there. Inside the table its functions would hold every one before it. */
function takeOver(
  before: TextTable,
  graph: HeldGraph,
  put: TextTable['put'],
): void {
  const texts = before.texts(0, before.graph.size());
  const commits = commitsOfRows(
    before.graph,
    texts.map(([row]) => row),
  );
  const now = graph.rowsOf(commits);
  texts.forEach(([, text], at) => {
    const row = now.get(commits[at] ?? '');
    if (row !== undefined) {
      put(row, text);
    }
  });
}

/**
 * Creates the table of a graph that was read to its end.
 * @param before - That of a graph before, whose texts are taken for the commits that are still there.
 */
export function createTextTable(
  graph: HeldGraph,
  before?: TextTable,
): TextTable {
  const size = graph.size();
  const names = before?.names ?? new Map<string, string>();
  // Lists of their own take half as much as an object for each row.
  const titles = Array.from<string | undefined>({ length: size });
  const authors = Array.from<string | undefined>({ length: size });
  const times = new Float64Array(size);
  const put = (row: number, { author, authorTime, title }: CommitText) => {
    const name = names.get(author) ?? author;
    names.set(name, name);
    titles[row] = title;
    authors[row] = name;
    times[row] = authorTime;
  };
  if (before !== undefined) {
    takeOver(before, graph, put);
  }
  return {
    ...{ graph, names, put },
    texts: (first, end) =>
      titles.slice(first, end).flatMap((title, at) => {
        const row = first + at;
        const [author = '', authorTime = 0] = [authors[row], times[row]];
        return title === undefined
          ? []
          : [[row, { title, author, authorTime }] as const];
      }),
    missing: (first = 0, end = size) => {
      const rows: number[] = [];
      for (let row = Math.max(0, first); row < Math.min(end, size); row++) {
        if (titles[row] === undefined) {
          rows.push(row);
        }
      }
      return { rows, commits: commitsOfRows(graph, rows) };
    },
    lines: () =>
      titles
        .map((title = '', row) => `${title}\n${authors[row] ?? ''}\n`)
        .join(''),
  };
}
