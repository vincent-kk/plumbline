// filid:contract AC-graph-host-heard
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGraphModel } from '#vscode/features/graph/view/lib/model/createGraphModel';
import { testRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import type { GitRunner } from '@plumbline/core/tools/git';
import { createGraphHost } from '../lib/createGraphHost';
import type { HostMessage } from '../types/hostMessage';
import { addCommits } from '@plumbline/core/src/features/graph/data/__tests__/helpers/addCommits';
import { hostFixture } from './helpers/hostFixture';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const COMMITS = 3_000;

/** Something that waits until it is opened. */
const latch = () => {
  let open = () => {};
  const opened = new Promise<void>((done) => (open = done));
  return { opened, open };
};

/** The host only knows what it sent, and the page takes nothing of a graph that it let go: both are looked at together. */
describe('the titles that the page has', () => {
  let repository: TestRepository;
  let close: () => void;
  beforeEach(() => {
    repository = TestRepository.create();
    addCommits(repository, COMMITS, (at) => `Commit ${at}`);
  });
  afterEach(() => {
    close();
    repository.dispose();
  });

  /** A page, and what holds the read of texts by their commits and the end of the read of rows. */
  const setUp = () => {
    const holds: { texts?: Promise<void>; rows?: Promise<void> } = {};
    const [inner, beside] = [testRunner(), testRunner()];
    const runner: GitRunner = {
      ...inner,
      stream: async function* (wt, args, options) {
        if (args[0] === 'log') {
          await holds.texts;
          // As with two places for calls: the rows are read while the texts are.
          yield* beside.stream(wt, args, options);
          return;
        }
        yield* inner.stream(wt, args, options);
        await holds.rows;
      },
    };
    const host = hostFixture(runner);
    host.vscode.repositories = [repository.worktree()];
    let model = createGraphModel();
    let last: { [K in HostMessage['kind']]?: HostMessage } = {};
    /** The row of `HEAD` when the page drew its first rows. */
    let begun: number | undefined;
    /** Called at that moment, before the host says anything else. */
    const on = { begun: () => {} };
    const graph = createGraphHost(host.deps, (message) => {
      last = { ...last, [message.kind]: message };
      if (model.take(message).rows === 'begun') {
        begun = model.shown?.placed.headRow;
        on.begun();
      }
    });
    close = () => graph.close();
    let request = 0;
    const say = (kind: string, more: object = {}) => {
      const token = last.opened?.kind === 'opened' ? last.opened.token : '';
      const shown = model.shown?.graph;
      request += 1;
      graph.hear({ token, request, graph: shown, kind, ...more });
    };
    const isWhole = () =>
      last.state?.kind === 'state' && last.state.state.reading === 'whole';
    return {
      ...{ graph, holds, host, on, say, isWhole },
      begun: () => begun,
      shown: () => model.shown?.graph,
      /** VS Code makes the page anew, which then knows nothing. */
      remake: () => {
        model = createGraphModel();
        graph.hear({ kind: 'ready' });
      },
      /** Counts the rows without a title, of the first ones or of all. */
      untitled: (first = Infinity) => {
        const { count = 0, offset = 0 } = model.shown?.placed ?? {};
        const length = Math.min(first, count - offset);
        const rows = Array.from({ length }, (_, at) => at);
        return rows.filter(
          (row) => model.factsOf(row + offset).words === undefined,
        ).length;
      },
    };
  };
  const open = () => {
    const page = setUp();
    page.graph.setVisible(true);
    page.graph.hear({ kind: 'ready' });
    return page;
  };
  const commit = () =>
    repository.run(['commit', '-q', '--allow-empty', '-m', 'On top']);

  it('are those of all rows, also when another graph came while they were read', async () => {
    const page = setUp();
    const [texts, rows] = [latch(), latch()];
    page.holds.texts = texts.opened;
    page.graph.setVisible(true);
    page.graph.hear({ kind: 'ready' });
    await expect.poll(page.isWhole).toBe(true);
    const before = page.shown();
    commit();
    page.holds.rows = rows.opened;
    page.host.change({ head: true, refs: true });
    // The page lets go of the graph whose texts are being read, long before the next one is whole.
    await expect.poll(page.shown).not.toBe(before);
    texts.open();
    page.say('visible', { first: 1_000, last: 1_040 });
    await new Promise((done) => setTimeout(done, 200));
    rows.open();
    await expect.poll(page.isWhole).toBe(true);
    await page.host.quiet();
    expect(page.untitled()).toBe(0);
  });

  it('are those of all rows when it was made anew while another graph came', async () => {
    const page = open();
    await page.host.quiet();
    expect(page.untitled()).toBe(0);
    const [before, rows] = [page.shown(), latch()];
    commit();
    page.holds.rows = rows.opened;
    page.host.change({ head: true, refs: true });
    await expect.poll(page.shown).not.toBe(before);
    page.remake();
    rows.open();
    await expect.poll(page.isWhole).toBe(true);
    await page.host.quiet();
    expect(page.untitled()).toBe(0);
  });

  it('are those at the top before any is read ahead, also when it is opened further down', async () => {
    repository.run(['checkout', '-q', '-b', 'old', `main~${COMMITS - 1_000}`]);
    const page = setUp();
    const texts = latch();
    page.on.begun = () => (page.holds.texts = texts.opened);
    page.graph.setVisible(true);
    page.graph.hear({ kind: 'ready' });
    await expect.poll(page.isWhole).toBe(true);
    const atTop = page.untitled(300);
    texts.open();
    await page.host.quiet();
    expect([atTop, page.untitled()]).toEqual([0, 0]);
  });

  it('come to a page that is opened at `HEAD`, also when it was made anew after the graph was read again', async () => {
    const above = COMMITS - 1_000;
    repository.run(['checkout', '-q', '-b', 'old', `main~${above}`]);
    const page = open();
    await page.host.quiet();
    expect(page.begun()).toBe(above);
    page.say('refresh');
    await page.host.quiet();
    page.remake();
    await page.host.quiet();
    expect([page.begun(), page.untitled()]).toEqual([above, 0]);
    // No row is read again for another branch, so that the pieces are those of before.
    repository.run(['checkout', '-q', '-b', 'older', `old~500`]);
    page.host.change({ head: true });
    await page.host.quiet();
    page.remake();
    await page.host.quiet();
    expect(page.begun()).toBe(above + 500);
  });
});
