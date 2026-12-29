// filid:contract AC-graph-view-menu-pull
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import { CIRCUMSTANCE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import { addCommits } from '@plumbline/core/src/features/graph/data/__tests__/helpers/addCommits';
import { ROW_HEIGHT } from '#vscode/features/graph/view/constants/sizes';
import { env } from '#vscode/__tests__/helpers/fakeVscode';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import type { FakeElement } from './helpers/fakePage';
import { realPage } from './helpers/realPage';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const urlOf = (number: number) => `https://github.com/o/r/pull/${number}`;
const known = (number: number, more: Partial<PullTrace> = {}): PullTrace => ({
  ...{ isStored: true, grade: 'confirmed', number, url: urlOf(number) },
  ...more,
});
/** The icon of a button stands before its words. */
const wordsOf = (button: FakeElement | undefined) =>
  button?.querySelector('.name')?.text();
const isDimmed = (button: FakeElement | undefined) =>
  button?.getAttribute('aria-disabled') === 'true';

describe('the pull request in the menu of a commit', () => {
  let repository: TestRepository;
  let page: Awaited<ReturnType<typeof realPage>>;
  /** The commits by their numbers, of which 0 is the oldest. */
  const idOf = (at: number) =>
    repository.text(['rev-parse', `main~${199 - at}`]);
  beforeEach(async () => {
    repository = TestRepository.create();
    addCommits(repository, 200, (at) => `Commit ${at}.`);
    page = await realPage(repository);
    page.host.pulls.calls.length = 0;
  });
  afterEach(() => {
    page.close();
    repository.dispose();
  });
  /** The entry of the pull request, which stands before the one that copies the id. */
  const entry = () => {
    const all = page.menu();
    return all[all.findIndex((one) => wordsOf(one) === 'Copy Commit ID') - 1];
  };
  const tell = async (at: number, trace: PullTrace) => {
    page.host.pulls.traces.set(idOf(at), trace);
    page.host.pulls.changed(repository.worktree());
    await page.settle();
  };
  /** What GitHub is asked about. */
  const asked = () =>
    page.host.pulls.calls
      .splice(0)
      .filter(([name]) => name === 'watch' || name === 'ask')
      .map(([name, , ...commits]) => [name, commits.length]);

  it('is asked about for no row, however the graph is scrolled or read', async () => {
    await page.scrollTo(80 * ROW_HEIGHT);
    await page.scrollTo(0);
    await page.say('refresh');
    await new Promise((done) => setTimeout(done, 400));
    expect(page.host.pulls.calls).toEqual([]);
  });

  it('is asked about once, for the one commit of the menu', async () => {
    await page.openMenu('Commit 199.');
    expect(page.host.pulls.calls).toEqual([
      ['watch', 'plumbline.graph', idOf(199)],
    ]);
    expect([wordsOf(entry()), isDimmed(entry())]).toEqual([
      ...['Open Pull Request', true],
    ]);
  });

  it('changes in its place alone when the answer comes', async () => {
    await page.openMenu('Commit 199.');
    const before = page.menu();
    const [mine, words] = [entry(), before.map(wordsOf)];
    await tell(199, known(715));
    expect(page.menu()).toEqual(before);
    expect(entry()).toBe(mine);
    expect([wordsOf(mine), isDimmed(mine)]).toEqual([
      ...['Open Pull Request #715', false],
    ]);
    const others = (all: readonly (string | undefined)[]) =>
      all.filter((one) => !one?.startsWith('Open Pull Request'));
    expect(others(page.menu().map(wordsOf))).toEqual(others(words));
  });

  it('opens the page of the number that was seen at the press', async () => {
    const open = vi.fn(async (_uri: unknown) => true);
    vi.spyOn(env, 'openExternal').mockImplementation(open as never);
    page.host.pulls.traces.set(
      idOf(199),
      known(12, { grade: 'unconfirmed', circumstance: 'looking-up' }),
    );
    await page.openMenu('Commit 199.');
    expect(wordsOf(entry())).toBe('Open Pull Request #12');
    // The host knows a better one, and the page has not heard of it yet.
    page.host.pulls.traces.set(idOf(199), known(715));
    page.host.pulls.changed(repository.worktree());
    entry()?.press();
    await page.settle();
    expect(open.mock.calls.map(([uri]) => String(uri))).toEqual([urlOf(12)]);
    expect(page.menu()).toEqual([]);
  });

  it.each([
    ['No pull request', undefined, { isStored: true, grade: 'none' } as const],
    [
      'Open Pull Request',
      'No access with the sign-in',
      CIRCUMSTANCE_TRACES['auth-required'],
    ],
    [
      'Open Pull Request',
      'GitHub unreachable',
      CIRCUMSTANCE_TRACES.unreachable,
    ],
    [
      'Open Pull Request',
      'Not on a remote',
      CIRCUMSTANCE_TRACES['not-on-remote'],
    ],
    [
      ...(['Open Pull Request', 'GitHub limit reached · until'] as const),
      { ...CIRCUMSTANCE_TRACES.unreachable, limitedUntil: 9_999_999_999 },
    ],
  ])('says %s, dimmed, with its reason: %s', async (words, why, trace) => {
    page.host.pulls.traces.set(idOf(199), trace);
    await page.openMenu('Commit 199.');
    expect([wordsOf(entry()), isDimmed(entry())]).toEqual([words, true]);
    expect(entry()).toMatchObject({
      title: expect.stringContaining(why ?? words),
    });
    entry()?.press();
    expect(page.menu()).not.toEqual([]);
  });

  it('is looked up by a press alone when the user wants that, and the menu stays', async () => {
    page.host.pulls.state.mayLookUp = false;
    await page.openMenu('Commit 199.');
    const mine = entry();
    expect(wordsOf(mine)).toBe('Look Up Pull Request');
    expect(isDimmed(mine)).toBe(false);
    asked();
    mine?.press();
    await page.settle();
    expect(asked()).toEqual([['ask', 0]]);
    await tell(199, CIRCUMSTANCE_TRACES['looking-up']);
    expect([wordsOf(mine), isDimmed(mine)]).toEqual([
      ...['Open Pull Request', true],
    ]);
    await tell(199, known(715));
    expect(entry()).toBe(mine);
    expect(wordsOf(mine)).toBe('Open Pull Request #715');
  });

  it('is never that of another commit whose menu was open before', async () => {
    await page.openMenu('Commit 199.');
    await page.openMenu('Commit 198.');
    await tell(199, known(715));
    expect(wordsOf(entry())).toBe('Open Pull Request');
    await tell(198, known(714));
    expect(wordsOf(entry())).toBe('Open Pull Request #714');
  });

  it('is followed no more once the menu is closed', async () => {
    await page.openMenu('Commit 199.');
    asked();
    page
      .menu()
      .find((one) => wordsOf(one) === 'Select for Compare')
      ?.press();
    await page.settle();
    expect(page.host.pulls.calls).toEqual([['unwatch', 'plumbline.graph']]);
    expect(page.menu()).toEqual([]);
  });
});
