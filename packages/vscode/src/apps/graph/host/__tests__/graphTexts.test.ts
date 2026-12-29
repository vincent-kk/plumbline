// filid:contract AC-graph-host-ahead
import { beforeEach, describe, expect, it } from 'vitest';
import type { CommitInfoReader } from '@plumbline/core/tools/blame-engine';
import {
  GitRunError,
  type GitRunner,
  type Sha,
} from '@plumbline/core/tools/git';
import { collectGarbage } from '@plumbline/core/src/__tests__/helpers/collectGarbage';
import { testRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import { POLICY } from '../constants/policy';
import { createHeldGraph, type HeldGraph } from '../lib/graph/createHeldGraph';
import {
  createGraphTexts,
  type GraphTexts,
} from '../lib/texts/createGraphTexts';
import { createTextTable, type TextTable } from '../lib/texts/createTextTable';
import type { HostMessage } from '../types/hostMessage';
import { idOf, line, piecesOf } from './helpers/piecesOf';

const WORKTREE = {
  ...{ root: '/r', gitDir: '/r/.git', commonDir: '/r/.git' },
  partialClone: false,
};
const { textsAhead, textsFirst, textsInBlock, textsInPart } = POLICY;
const ROWS = 4 * textsFirst;

describe('the texts that are read before the page comes to them', () => {
  let said: HostMessage[];
  /** The first and the last commit of each call of git, and how many they are. */
  let calls: (readonly [Sha | undefined, Sha | undefined, number])[];
  /** The rows around which the page was given its own at once. */
  let shown: Sha[];
  let leavesOut: Sha | undefined;
  let isHeld: boolean;
  let texts: GraphTexts;
  let graph: HeldGraph;
  const runner: GitRunner = {
    ...testRunner(),
    stream: async function* (_wt, _args, options) {
      const ids = String(options?.stdin).trim().split('\n');
      calls.push([ids[0], ids.at(-1), ids.length]);
      while (isHeld && options?.signal?.aborted !== true) {
        await new Promise((done) => setImmediate(done));
      }
      if (options?.signal?.aborted === true) {
        throw new GitRunError({ kind: 'cancelled' });
      }
      yield Buffer.from(
        ids
          .filter((id) => id !== leavesOut)
          .map((id) => `Title ${id}\0A\0${1}\0`)
          .join(''),
      );
    },
  };
  const commits: CommitInfoReader = {
    read: async (_, ids) => {
      shown.push(ids[0] ?? '');
      return { ok: false, error: { kind: 'cancelled' } };
    },
  };
  const graphOf = (count: number, first = 0, rows = ROWS) => {
    const made = createHeldGraph(count);
    piecesOf(line(first, first + rows - 1), 10_000).forEach(made.add);
    return made;
  };
  const rest = async () => {
    for (let turn = 0; turn < 50; turn++) {
      await new Promise((done) => setImmediate(done));
    }
  };
  const see = async (first: number) => {
    texts.show({ graph, first, last: first + 40 });
    await rest();
  };
  /** The rows that were told since the last time, as the first one and the one after the last. */
  const told = () => {
    const parts = said.splice(0).flatMap((one) => {
      return one.kind === 'texts'
        ? [[one.first, one.first + one.texts.length] as const]
        : [];
    });
    expect(parts.every(([first, end]) => end - first <= textsInPart)).toBe(
      true,
    );
    return parts.length === 0
      ? []
      : [
          Math.min(...parts.map(([first]) => first)),
          Math.max(...parts.map(([, end]) => end)),
        ];
  };
  beforeEach(async () => {
    [said, calls, shown] = [[], [], []];
    [isHeld, leavesOut] = [false, undefined];
    graph = graphOf(1);
    const deps = { commits, runner };
    texts = createGraphTexts(
      deps,
      WORKTREE,
      () => graph,
      (one) => said.push(one),
    );
    texts.follow(graph);
    await rest();
  });

  it('are those of the first rows, and no more until the page comes near their end', async () => {
    expect(told()).toEqual([0, textsFirst]);
    expect(calls).toEqual([[idOf(0), idOf(textsFirst - 1), textsFirst]]);
    await see(0);
    await see(textsFirst - textsAhead - 100);
    expect([told(), calls.length, shown]).toEqual([[], 1, []]);
    await see(textsFirst - textsAhead);
    expect(told()).toEqual([textsFirst, textsFirst + textsInBlock]);
    // The page never had to ask for what it shows.
    expect(shown).toEqual([]);
  });

  it('are those where the page went to, and then those in the way that it goes on', async () => {
    told();
    const far = 3 * textsFirst;
    await see(far);
    expect(shown).toHaveLength(1);
    expect(told()).toEqual([far, far + 2 * textsInBlock]);
    await see(far - 10);
    expect(told()).toEqual([far - 2 * textsInBlock, far]);
  });

  it('are read again for no commit of the graph before', async () => {
    told();
    calls.length = 0;
    // Ten new ones, and the others ten rows further down.
    graph = createHeldGraph(2);
    piecesOf([...line(ROWS, ROWS + 9), ...line(0, ROWS - 1)]).forEach(
      graph.add,
    );
    texts.follow(graph);
    await rest();
    expect(calls).toEqual([[idOf(ROWS), idOf(ROWS + 9), 10]]);
    expect(told()).toEqual([0, 10]);
  });

  it('are not read while the page is hidden, and are told again to one that was made anew', async () => {
    told();
    calls.length = 0;
    isHeld = true;
    texts.show({ graph, first: 2 * textsFirst, last: 2 * textsFirst + 40 });
    await rest();
    texts.setVisible(false);
    isHeld = false;
    await rest();
    expect([calls.length, told()]).toEqual([1, []]);
    texts.tellAgain();
    expect(told()).toEqual([0, textsFirst]);
    texts.setVisible(true);
    await rest();
    expect(told()[0]).toBe(2 * textsFirst);
  });

  it('are taken over without a word for the rows that have none', () => {
    const made = graphOf(1, 0, 100);
    const asked: [number, number][] = [];
    const table = createTextTable({
      ...made,
      commits: (first, end) => {
        asked.push([first, end]);
        return made.commits(first, end);
      },
    });
    const rows = [3, 4, 5, 40, 98, 99];
    rows.forEach((row) =>
      table.put(row, { title: `T${row}`, author: 'A', authorTime: row }),
    );
    // The next graph begins four commits further down, so that one of these is gone.
    const next = createTextTable(graphOf(2, 4, 100), table);
    expect(asked).toEqual([
      [3, 6],
      [40, 41],
      [98, 100],
    ]);
    expect(next.texts(0, 100)).toEqual(
      [4, 5, 40, 98, 99].map((row) => [
        ...[row - 4, { title: `T${row}`, author: 'A', authorTime: row }],
      ]),
    );
  });

  it('are held for the last graph alone', async () => {
    const graphs: WeakRef<HeldGraph>[] = [];
    let table: TextTable | undefined;
    for (let count = 1; count <= 4; count++) {
      const made = graphOf(count, 0, 100);
      table = createTextTable(made, table);
      table.put(count, { title: 'T', author: 'A', authorTime: 1 });
      graphs.push(new WeakRef(made));
    }
    await collectGarbage();
    expect(graphs.filter((one) => one.deref() !== undefined)).toHaveLength(1);
    expect(table?.texts(0, 100).map(([row]) => row)).toEqual([1, 2, 3, 4]);
  });

  it('are not asked for again and again when git leaves one out', async () => {
    leavesOut = idOf(ROWS);
    graph = graphOf(3, ROWS, 200);
    texts.follow(graph);
    await rest();
    expect(calls).toHaveLength(2);
  });

  it('are all read for a search, but for those that are known, and once', async () => {
    told();
    calls.length = 0;
    const { signal } = new AbortController();
    const read = async () => {
      const found = await texts.lines(graph, signal);
      return found.ok ? found.value.split('\n').length : found;
    };
    expect(await read()).toBe(2 * ROWS + 1);
    expect(calls).toEqual([
      [idOf(textsFirst), idOf(ROWS - 1), ROWS - textsFirst],
    ]);
    expect(await read()).toBe(2 * ROWS + 1);
    expect(calls).toHaveLength(1);
    // The page is told only of what it comes to.
    expect(told()).toEqual([]);
    texts.setVisible(false);
    await read();
    expect(calls).toHaveLength(2);
  });
});
