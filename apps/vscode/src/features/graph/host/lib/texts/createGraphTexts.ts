import {
  readGraphTexts,
  type CommitText,
} from '@plumbline/core/features/graph/data';
import type { GitError, Result } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { POLICY } from '../../constants/policy';
import type { HostDeps } from '../../types/hostDeps';
import type { HostMessage } from '../../types/hostMessage';
import type { HeldGraph } from '../graph/createHeldGraph';
import { createRowTexts, type VisibleRows } from '../rows/createRowTexts';
import { createTextTable, type TextTable } from './createTextTable';
import { nextBlock } from './nextBlock';
import { textRuns } from './textRuns';

/** The titles, authors and times of the rows, for the page and for a search. */
export interface GraphTexts {
  /** Tells those of the rows on the screen, and reads on in the way that the page is scrolled. */
  show(rows: VisibleRows): void;
  /** Begins with a graph that is whole now. */
  follow(graph: HeldGraph): void;
  /**
   * Gives two lines for each row of a whole graph, its title and its author, and reads what is missing.
   * @param signal - Ends the read.
   */
  lines(
    graph: HeldGraph,
    signal: AbortSignal,
  ): Promise<Result<string, GitError>>;
  /** Tells a page that was made anew all that it was told. */
  tellAgain(): void;
  /** Nothing is read while the page is hidden. */
  setVisible(isVisible: boolean): void;
  dispose(): void;
}

/**
 * Creates it. A page that got the texts of its own rows alone would show rows without a title for as long as somebody
 * scrolls. So a block of them is read behind the rows, and another one before the page comes to its end.
 * @param shown - Gives the graph that the page shows. It takes no text of one that it let go.
 */
export function createGraphTexts(
  { commits, runner }: Pick<HostDeps, 'commits' | 'runner'>,
  worktree: RepoWorktree,
  shown: () => HeldGraph | undefined,
  post: (message: HostMessage) => void,
): GraphTexts {
  const showRows = createRowTexts(commits, worktree, post);
  /** What the page was told, but for what `showRows` tells. */
  let told: TextTable | undefined;
  /** What a search read; the page is not told of it. */
  let searched: TextTable | undefined;
  let seen: VisibleRows | undefined;
  let isDown = true;
  let reading: AbortController | undefined;

  const tell = ({ graph, texts }: TextTable, first: number, end: number) =>
    textRuns(texts(first, end), POLICY.textsInPart).forEach((run) =>
      post({ kind: 'texts', graph: graph.count, ...run }),
    );
  /**
   * Reads what a table lacks from one row to before another. A text is put into it only with its part, so that it has
   * none that was not told.
   * @param signal - Ends the read from outside.
   * @param options.isWanted - Whether the texts are still of use; the read ends with the first one that is not.
   * @param options.onPart - Called with the first row of each part and the one after its last.
   */
  const fill = async (
    table: TextTable,
    signal: AbortSignal,
    [first, end]: readonly [number, number],
    {
      isWanted = () => true,
      onPart = () => undefined,
    }: {
      readonly isWanted?: () => boolean;
      readonly onPart?: (first: number, end: number) => void;
    } = {},
  ): Promise<Result<undefined, GitError>> => {
    const unwanted = new AbortController();
    const ended = AbortSignal.any([signal, unwanted.signal]);
    const missing = table.missing(first, end);
    let part: { readonly row: number; readonly text: CommitText }[] = [];
    const flush = () => {
      const [from, last] = [part[0]?.row, part.at(-1)?.row];
      part.forEach(({ row, text }) => table.put(row, text));
      part = [];
      if (from !== undefined && last !== undefined) {
        onPart(from, last + 1);
      }
    };
    const take = (text: CommitText, at: number) => {
      const row = missing.rows[at];
      if (!isWanted()) {
        unwanted.abort();
      }
      if (row !== undefined && !ended.aborted) {
        if (row - (part[0]?.row ?? row) >= POLICY.textsInPart) {
          flush();
        }
        part.push({ row, text });
      }
    };
    const read = await readGraphTexts(
      ...([runner, worktree, missing.commits, take, ended] as const),
    );
    if (read.ok && !ended.aborted && isWanted()) {
      flush();
    }
    return read;
  };
  /** Reads one block after the other until the page is far enough from the end of what it knows. */
  const readOn = async () => {
    const table = told;
    if (
      reading !== undefined ||
      table === undefined ||
      table.graph !== shown()
    ) {
      return;
    }
    const mine = new AbortController();
    reading = mine;
    const { signal } = mine;
    const isWanted = () => table.graph === shown();
    const onPart = (first: number, end: number) => tell(table, first, end);
    const ask = () =>
      nextBlock(
        table,
        seen?.graph === table.graph ? { ...seen, isDown } : undefined,
      );
    for (let block = ask(); block !== undefined; block = ask()) {
      const read = await fill(table, signal, block, { isWanted, onPart });
      // What git left out, for whatever reason, is not asked for again and again.
      if (
        !read.ok ||
        signal.aborted ||
        !isWanted() ||
        table.missing(...block).rows.length > 0
      ) {
        break;
      }
    }
    reading = reading === mine ? undefined : reading;
  };
  const end = () => {
    reading?.abort();
    reading = undefined;
  };
  return {
    follow: (graph) => {
      if (told?.graph !== graph) {
        end();
        told = createTextTable(graph, told);
        void readOn();
      }
    },
    show: (rows) => {
      const { first, graph, last } = rows;
      if (seen !== undefined && seen.graph === graph && first !== seen.first) {
        isDown = first > seen.first;
      }
      seen = rows;
      const isKnown =
        told?.graph === graph &&
        told.missing(first, last + 1).rows.length === 0;
      if (!isKnown) {
        showRows(rows);
      }
      void readOn();
    },
    lines: async (graph, signal) => {
      if (told?.graph === graph && told.missing().rows.length === 0) {
        return { ok: true, value: told.lines() };
      }
      if (searched?.graph !== graph) {
        searched = createTextTable(graph, searched ?? told);
      }
      const table = searched;
      const read = await fill(table, signal, [0, graph.size()]);
      return read.ok ? { ok: true, value: table.lines() } : read;
    },
    tellAgain: () => {
      if (told !== undefined && told.graph === shown()) {
        tell(told, 0, told.graph.size());
        return;
      }
      // The new page has nothing of a graph that is not shown any more, not even for the commits that both have.
      end();
      told = undefined;
    },
    setVisible: (isVisible) => {
      if (isVisible) {
        void readOn();
      } else {
        end();
        searched = undefined;
      }
    },
    dispose: end,
  };
}
