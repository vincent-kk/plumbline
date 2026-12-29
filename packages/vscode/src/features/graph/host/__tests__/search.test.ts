// filid:contract AC-graph-host-search
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as texts from '@plumbline/core/src/features/graph/data/lib/texts/readGraphTexts';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { createHeldGraph } from '../lib/graph/createHeldGraph';
import { createReading, type Reading } from '../lib/reading/createReading';
import { createSearch, type GraphSearch } from '../lib/search/createSearch';
import {
  createGraphTexts,
  type GraphTexts,
} from '../lib/texts/createGraphTexts';
import type { HostMessage } from '../types/hostMessage';
import type { Search } from '../types/pageMessage';
import { everyRow } from './helpers/everyRow';
import { hostFixture } from './helpers/hostFixture';
import { piecesOf } from './helpers/piecesOf';

describe('what is looked for', () => {
  let repository: TestRepository;
  let host: ReturnType<typeof hostFixture>;
  let reading: Reading;
  let search: GraphSearch;
  let kept: GraphTexts;
  let said: HostMessage[];
  let isWhole: boolean;
  const TITLES = ['Fix the (wall)', 'Add a door', 'fix: paint', 'Wall again'];
  beforeEach(async () => {
    repository = TestRepository.create();
    for (const title of TITLES) {
      repository.write('a.txt', title);
      repository.commit(title);
    }
    repository.run(['tag', 'v1-door', 'HEAD~3']);
    repository.run(['branch', 'paint-all', 'HEAD~1']);
    repository.run(['update-ref', 'refs/remotes/o/far', 'HEAD~2']);
    repository.run(['remote', 'add', 'o', '/nowhere']);
    host = hostFixture();
    said = [];
    isWhole = true;
    const worktree = repository.worktree();
    reading = createReading(
      ...([host.deps, worktree, everyRow(worktree)] as const),
      () => {},
    );
    reading.setVisible(true);
    await host.quiet();
    kept = createGraphTexts(
      ...([host.deps, worktree, reading.rows.shown, () => {}] as const),
    );
    search = createSearch(
      kept.lines,
      () => ({
        refs: reading.refs.told()!.refs,
        graph: isWhole ? reading.rows.shown() : undefined,
      }),
      (message) => said.push(message),
    );
    host.called();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    search.dispose();
    reading.dispose();
    repository.dispose();
  });
  const heard = () =>
    said
      .splice(0)
      .map((one) =>
        one.kind === 'found' ? [one.request, one.state, ...one.rows] : one.kind,
      );
  /** The calls that read texts, since the last time. */
  const logs = () => host.called().filter((one) => one === 'log');
  let request = 0;
  /** Asks, waits, and gives the rows, or what came in their place. */
  const find = async (text: string, more: Partial<Search> = {}) => {
    request += 1;
    const asked = { text, isCaseSensitive: false, isPattern: false, ...more };
    search.ask(request, asked);
    await host.quiet();
    const [, state, ...rows] = [heard().at(-1) ?? []].flat();
    return state === 'done' ? rows : state;
  };

  it('is in titles, authors, names and ids, from the top', async () => {
    // The rows from the top: Wall again, fix: paint, Add a door, Fix the (wall).
    expect(await find('WALL')).toEqual([0, 3]);
    expect(await find('Wall', { isCaseSensitive: true })).toEqual([0]);
    const author = repository.text(['log', '-1', '--format=%aN']);
    expect(await find(author)).toEqual([0, 1, 2, 3]);
    expect(await find('door')).toEqual([2, 3]);
    expect(await find('paint-')).toEqual([1]);
    expect(await find('o/far')).toEqual([2]);
    const id = repository.text(['rev-parse', 'HEAD~2']);
    for (const beginning of [
      id,
      id.slice(0, 7).toUpperCase(),
      id.slice(0, 4),
    ]) {
      expect(await find(beginning)).toContain(2);
    }
    expect(await find(id.slice(1, 9))).toEqual([]);
    expect(await find(id, { isPattern: true })).toEqual([]);
    expect(await find('nowhere to be found')).toEqual([]);
  });

  it('is a text to the letter, or a pattern for one line', async () => {
    expect(await find('(wall)')).toEqual([3]);
    expect(await find('(wall)', { isPattern: true })).toEqual([0, 3]);
    expect(await find('^fix.*t$', { isPattern: true })).toEqual([1]);
    expect(await find('^', { isPattern: true })).toEqual([0, 1, 2, 3]);
    expect(await find('fix(', { isPattern: true })).toBe('bad-pattern');
  });

  it('is given up when a pattern never ends', async () => {
    vi.spyOn(texts, 'readGraphTexts').mockImplementation(
      async (_runner, _wt, _commits, onText) => {
        onText({ title: `${'a'.repeat(40)}!`, author: 'A', authorTime: 0 }, 0);
        return { ok: true, value: undefined };
      },
    );
    // It would take years, so it says this only when it was ended.
    expect(await find('^(a+)+$', { isPattern: true })).toBe('too-slow');
  });

  it('has all texts read once, also for a search after the last one ended', async () => {
    expect(await find('wall')).toEqual([0, 3]);
    expect(logs()).toEqual(['log']);
    await find('door');
    expect(logs()).toEqual([]);
    search.ask(90, { text: '', isCaseSensitive: false, isPattern: false });
    expect(heard()).toEqual(['done']);
    search.changed();
    await host.quiet();
    expect([heard(), logs()]).toEqual([[], []]);
    expect(await find('door')).toEqual([2, 3]);
    expect(logs()).toEqual([]);
  });

  it('says that it reads, and answers the last one alone', async () => {
    const ask = (number: number, text: string) =>
      search.ask(number, { text, isCaseSensitive: false, isPattern: false });
    isWhole = false;
    ask(91, 'wall');
    await host.quiet();
    // The rows are still coming.
    expect([heard(), logs()]).toEqual([[[91, 'reading']], []]);
    isWhole = true;
    search.changed();
    ask(92, 'door');
    ask(93, 'paint');
    await host.quiet();
    expect(heard()).toEqual([
      [92, 'reading'],
      [93, 'reading'],
      [93, 'done', 1],
    ]);
    expect(logs()).toEqual(['log']);
  });

  it('is found again in another graph, and when a name is another one', async () => {
    expect(await find('wall')).toEqual([0, 3]);
    repository.write('a.txt', 'more');
    repository.commit('On top');
    host.change({ refs: true });
    await host.quiet();
    host.called();
    search.changed();
    await host.quiet();
    expect(heard()).toEqual([[request, 'done', 1, 4]]);
    expect(logs()).toEqual(['log']);
    repository.run(['branch', 'wall-paper', 'HEAD~2']);
    host.change({ refs: true });
    await host.quiet();
    search.changed();
    expect(heard()).toEqual([[request, 'done', 1, 2, 4]]);
  });

  it('keeps no text while the page is hidden, and is found again when it is seen', async () => {
    await find('wall');
    host.called();
    search.setVisible(false);
    kept.setVisible(false);
    search.changed();
    await host.quiet();
    expect([heard(), logs()]).toEqual([[], []]);
    search.setVisible(true);
    await host.quiet();
    expect(heard()).toEqual([[request, 'done', 0, 3]]);
    expect(logs()).toEqual(['log']);
    search.dispose();
    search.changed();
    await host.quiet();
    expect([heard(), logs()]).toEqual([[], []]);
  });

  it('is found when it is seen again also when it was hidden while the texts were read', async () => {
    search.ask(94, { text: 'wall', isCaseSensitive: false, isPattern: false });
    search.setVisible(false);
    await host.quiet();
    search.setVisible(true);
    await host.quiet();
    expect(heard()).toEqual([
      [94, 'reading'],
      [94, 'done', 0, 3],
    ]);
  });

  it('is refused when git cannot read the texts', async () => {
    vi.spyOn(texts, 'readGraphTexts').mockResolvedValueOnce({
      ...{ ok: false, error: { kind: 'cancelled' } },
    });
    await find('wall');
    search.changed();
    await host.quiet();
    expect([heard(), logs()]).toEqual([[], []]);
    expect(await find('wall')).toEqual([0, 3]);
  });

  it('is an id in every piece of the graph, with an even or an odd number of letters', () => {
    const graph = createHeldGraph(1);
    piecesOf(
      [
        [1, [2]],
        [123, []],
        [45, []],
        [2, []],
      ],
      2,
    ).forEach(graph.add);
    // 00000000 and 1, 123, 45 and 2 in 32 digits; those of a hundred begin alike.
    expect(graph.commits(0, 4).map((id) => Number(id.slice(8)))).toEqual([
      ...[1, 123, 45, 2],
    ]);
    expect(graph.rowsFrom('0000000')).toEqual([0, 3, 1, 2]);
    expect(graph.rowsFrom('00000001')).toEqual([1]);
    expect(graph.rowsFrom('000000010')).toEqual([1]);
    expect(graph.rowsFrom('000000011')).toEqual([]);
    expect(graph.rowsFrom('0000000f')).toEqual([]);
  });
});
