// filid:contract AC-graph-host-seeking
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { addCommits } from '@plumbline/core/src/features/graph/data/__tests__/helpers/addCommits';
import { FILTERS, FORM } from './helpers/everyRow';
import { heldRows } from './helpers/heldRows';
import type { CommitPlace } from '@plumbline/core/features/graph/data';
import { createSeeking } from '../lib/session/createSeeking';
import type { HostMessage } from '../types/hostMessage';
import { pageFixture } from './helpers/pageFixture';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

describe('a commit that another view named', () => {
  let one: TestRepository;
  let two: TestRepository;
  let page: Awaited<ReturnType<typeof pageFixture>>;
  let rows: ReturnType<typeof heldRows>;
  beforeEach(async () => {
    [one, two] = [TestRepository.create(), TestRepository.create()];
    addCommits(one, 900, (at) => `One ${at}`);
    addCommits(two, 3, (at) => `Two ${at}`);
    rows = heldRows();
    page = await pageFixture([one, two], rows.runner);
    page.said.length = 0;
  });
  afterEach(() => {
    rows.release();
    page.graph.close();
    one.dispose();
    two.dispose();
  });
  const seek = async (worktree: RepoWorktree, commit: string) => {
    page.graph.seek(worktree, commit);
    await page.host.quiet();
  };
  const seeks = () => page.said.filter(({ kind }) => kind === 'seek');
  /** Why the last search ended without its commit. */
  const why = () => page.last('seek')?.why;

  it('opens its repository first, also in a graph that is opened for it', async () => {
    const commit = two.head();
    await seek(two.worktree(), commit);
    const order = page.said.map(({ kind }) => kind);
    expect(page.last('opened')).toMatchObject({ place: 1 });
    expect(order.indexOf('opened')).toBeLessThan(order.indexOf('seek'));
    expect([seeks().length, why()]).toEqual([1, undefined]);
    page.graph.close();
    page.said.length = 0;
    // The tab of the last window came back with the other repository.
    const { gitDir } = one.worktree();
    page.graph.remember(createHash('sha256').update(gitDir).digest('hex'));
    page.graph.setVisible(true);
    await seek(two.worktree(), commit);
    expect(page.said).toEqual([]);
    await page.ready();
    expect(page.last('opened')).toMatchObject({ place: 1 });
    expect(page.last('seek')).toMatchObject({ commit });
    // It was asked for once: a page that is made anew begins as ever.
    page.said.length = 0;
    await page.ready();
    expect(seeks()).toEqual([]);
  });

  it('opens its repository also when the tab is only just seen and had none before', async () => {
    const none = await pageFixture([]);
    none.graph.setVisible(false);
    none.host.vscode.repositories = [one.worktree(), two.worktree()];
    none.graph.seek(two.worktree(), two.head());
    none.graph.setVisible(true);
    await none.host.quiet();
    expect(none.last('opened')).toMatchObject({ place: 1 });
    expect(none.last('seek')).toMatchObject({ commit: two.head() });
    expect(none.last('seek')?.why).toBeUndefined();
    none.graph.close();
  });

  it('opens the repository once for two that are named in a row, and goes to the last', async () => {
    const [first, last] = [two.text(['rev-parse', 'main~1']), two.head()];
    page.graph.seek(two.worktree(), first);
    await seek(two.worktree(), last);
    expect(page.said.filter(({ kind }) => kind === 'opened')).toHaveLength(1);
    expect(seeks()).toMatchObject([{ commit: last }]);
  });

  it('goes back to the repository that is shown while another one is about to be opened, and stays when the user chose it', async () => {
    page.graph.seek(two.worktree(), two.head());
    await page.say('choose-repository', { place: 0 });
    expect(seeks()).toEqual([]);
    page.said.length = 0;
    page.graph.seek(two.worktree(), two.head());
    await seek(one.worktree(), one.head());
    // It was never left, so what is picked and open there stays.
    expect(page.last('opened')).toBeUndefined();
    expect(seeks()).toMatchObject([{ commit: one.head() }]);
  });

  it('is forgotten with the page that was to go to it', async () => {
    page.graph.seek(two.worktree(), two.head());
    page.graph.close();
    page.graph.setVisible(true);
    await page.ready();
    expect(page.last('opened')).toMatchObject({ place: 0 });
    expect(seeks()).toEqual([]);
  });

  it('is told again to a page that is made anew while it is looked for', async () => {
    const far = one.text(['rev-parse', 'main~850']);
    rows.hold();
    page.graph.close();
    page.graph.setVisible(true);
    page.graph.seek(one.worktree(), far);
    page.graph.hear({ kind: 'ready' });
    await expect.poll(seeks).toHaveLength(1);
    page.graph.hear({ kind: 'ready' });
    await expect.poll(seeks).toHaveLength(2);
    const [first, second] = seeks();
    expect(second).toEqual(first);
    rows.release();
    await page.host.quiet();
    expect(why()).toBeUndefined();
  });

  it('is found when it is newer than the graph, which is read again only for that', async () => {
    one.write('a.txt', '1');
    const late = one.commit('Late');
    page.host.called();
    // No watch told of it.
    await seek(one.worktree(), late);
    expect(why()).toBeUndefined();
    expect(page.last('state')?.state).toMatchObject({
      ...{ reading: 'whole', rows: 901 },
    });
    page.host.called();
    await seek(one.worktree(), late);
    expect(page.host.called()).toEqual([]);
  });

  it.each([
    ['the filters', 'filter', { filters: { ...FILTERS, hidesLocal: true } }],
    [
      'the chosen branches',
      'form',
      {
        form: { ...FORM, order: 'topology', onlyBranches: ['refs/heads/main'] },
      },
    ],
    [
      'the first parents',
      'form',
      { form: { ...FORM, order: 'topology', firstParentOnly: true } },
    ],
  ])('is hidden by %s until a press clears them', async (_, kind, choice) => {
    one.run(['checkout', '-q', '-b', 'side', 'main~5']);
    one.write('b.txt', '1');
    const beside = one.commit('Beside');
    one.run(['checkout', '-q', 'main']);
    if ('form' in choice && choice.form?.firstParentOnly) {
      one.run(['merge', '-q', '--no-ff', '-m', 'Merge', 'side']);
      one.run(['branch', '-q', '-D', 'side']);
    }
    page.host.change({ refs: true });
    await page.host.quiet();
    await page.say(kind, choice);
    await seek(one.worktree(), beside);
    expect(why()).toBe('hidden');
    const { seek: before } = page.last('seek') ?? {};
    await seek(one.worktree(), beside);
    const { seek: number } = page.last('seek') ?? {};
    // Only a press clears anything, and only that of the last search; the commit of the other one is still there.
    expect(await page.say('unfilter', { seek: before })).toBe('overtaken');
    expect(await page.say('unfilter', { seek: number })).toBe('done');
    expect(why()).toBeUndefined();
    const { filters, form } = page.last('form') ?? {};
    expect(filters).toEqual(FILTERS);
    expect(form).toMatchObject({ onlyBranches: [], firstParentOnly: false });
    // The order hides nothing.
    expect(form?.order).toBe('form' in choice ? 'topology' : FORM.order);
    expect(await page.say('unfilter', { seek: number })).toBe('overtaken');
    // What was cleared stays so for the repository.
    await page.ready();
    expect(page.last('opened')?.filters).toEqual(FILTERS);
  });

  it('is not hidden by the filters when no branch has it', async () => {
    const apart = one.text(['commit-tree', '-m', 'Apart', 'HEAD^{tree}']);
    await page.say('filter', { filters: { ...FILTERS, hidesLocal: true } });
    await seek(one.worktree(), apart);
    expect(why()).toBe('apart');
  });

  it('asks git nothing while the page is hidden', async () => {
    page.graph.setVisible(false);
    page.host.called();
    await seek(one.worktree(), '1'.repeat(40));
    expect([page.host.called(), seeks()]).toEqual([[], []]);
    page.graph.setVisible(true);
    await page.host.quiet();
    expect(why()).toBe('missing');
  });

  it('hears no answer about one before it, or from before the page was hidden, and asks nothing after a failed read', async () => {
    const asked: ((place: CommitPlace) => void)[] = [];
    const told: HostMessage[] = [];
    let number = 0;
    const seeking = createSeeking({
      graph: () => ({ rowsOf: () => new Map() }),
      where: () => new Promise((done) => asked.push(done)),
      ...{ isFiltered: () => false, check: () => undefined },
      ...{ nextNumber: () => (number += 1), post: (one) => told.push(one) },
    });
    const ends = async () => {
      await new Promise((done) => setTimeout(done));
      return told.splice(0).filter((one) => 'why' in one);
    };
    seeking.setVisible(true);
    seeking.told('whole');
    seeking.begin('a');
    seeking.begin('b');
    asked[0]?.('missing');
    expect(await ends()).toEqual([]);
    seeking.setVisible(false);
    asked[1]?.('missing');
    expect(await ends()).toEqual([]);
    seeking.setVisible(true);
    asked[2]?.('apart');
    expect(await ends()).toMatchObject([{ commit: 'b', why: 'apart' }]);
    // What git was asked before a graph is read anew is told of the one before.
    seeking.begin('d');
    seeking.told('reading');
    asked[3]?.('missing');
    expect(await ends()).toEqual([]);
    seeking.told('failed');
    expect(await ends()).toMatchObject([{ commit: 'd', why: 'unread' }]);
    seeking.begin('c');
    expect(await ends()).toMatchObject([{ commit: 'c', why: 'unread' }]);
    expect(asked).toHaveLength(4);
  });

  it('is looked for in a graph whose last read failed, which is read again for it', async () => {
    const { runner } = page.host.deps;
    const { version } = runner;
    runner.version = async () => ({
      ...{ ok: false, error: { kind: 'killed', signal: 'X' } },
    });
    await page.say('refresh');
    expect(page.last('state')?.state.reading).toBe('failed');
    runner.version = version;
    one.write('a.txt', '1');
    const late = one.commit('Late');
    await seek(one.worktree(), late);
    expect([seeks().length, why()]).toEqual([1, undefined]);
    expect(page.last('state')?.state.rows).toBe(901);
  });

  it('is said not to be found when git fails, and when its repository left the window', async () => {
    const { runner } = page.host.deps;
    const { run } = runner;
    runner.run = async () => ({
      ...{ ok: false, error: { kind: 'killed', signal: 'X' } },
    });
    await seek(one.worktree(), '1'.repeat(40));
    expect(why()).toBe('unread');
    runner.run = run;
    page.host.vscode.repositories = [one.worktree()];
    page.said.length = 0;
    await seek(two.worktree(), two.head());
    expect(seeks()).toMatchObject([{}, { why: 'no-repository' }]);
    // The page keeps what the user has picked and open there, and is heard as before.
    expect(page.last('opened')).toBeUndefined();
    // So it does after two quick presses.
    page.said.length = 0;
    page.graph.seek(two.worktree(), two.head());
    await seek(two.worktree(), two.head());
    expect(seeks()).toMatchObject([{}, { why: 'no-repository' }]);
    expect(page.last('opened')).toBeUndefined();
    expect(await page.say('refresh')).toBe('done');
    await seek(one.worktree(), one.head());
    expect([why(), page.last('opened')]).toEqual([undefined, undefined]);
    // One that is made anew meanwhile is still told all of it.
    page.said.length = 0;
    page.graph.hear({ kind: 'ready' });
    await seek(two.worktree(), two.head());
    expect(page.last('opened')).toMatchObject({ place: 0 });
    expect(why()).toBe('no-repository');
    // Without any repository the page can still have it said.
    page.host.vscode.repositories = [];
    await seek(two.worktree(), two.head());
    page.setToken(page.last('opened')?.token ?? '');
    const note = { tone: 'attention', text: 'It is gone', buttons: [] };
    expect(await page.say('notify', note)).toBe('done');
    expect(page.host.vscode.notes).toMatchObject([note]);
  });
});
