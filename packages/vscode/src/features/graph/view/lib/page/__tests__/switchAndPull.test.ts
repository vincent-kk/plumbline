// filid:contract AC-graph-view-switch-pull
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { realPage } from './helpers/realPage';
import { remoteTopic } from './helpers/remoteTopic';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const BOTH = ['switch-branch', 'pull'];

describe('a switch with a pull after it', () => {
  let made: ReturnType<typeof remoteTopic>;
  let page: Awaited<ReturnType<typeof realPage>>;
  beforeEach(() => {
    made = remoteTopic();
  });
  afterEach(() => {
    page.close();
    made.mine.dispose();
  });
  /** Opens the graph and the question about the branch. */
  const ask = async () => {
    page = await realPage(made.mine);
    await page.switchTo('o/topic');
  };
  const parents = () =>
    made.mine.text(['log', '-1', '--format=%P']).split(' ').length;

  it('brings what the remote has, also what came since the last fetch', async () => {
    made.theyCommit();
    made.git('fetch', '-q', 'o');
    const last = made.theyCommit('later');
    await ask();
    await page.answer('Switch');
    expect([made.current(), made.mine.head()]).toEqual(['topic', last]);
    expect([page.ran, page.asked(), page.notes()]).toEqual([
      ...[BOTH, undefined, []],
    ]);
  });

  it('leaves a branch as it is that only has commits of its own', async () => {
    const mine = made.iCommit();
    await ask();
    await page.answer('Switch');
    expect([made.current(), made.mine.head()]).toEqual(['topic', mine]);
    expect([page.ran, page.asked(), page.notes()]).toEqual([
      ...[BOTH, undefined, []],
    ]);
  });

  it('asks how to join both sides once it has switched, and joins them so', async () => {
    made.iCommit();
    made.theyCommit();
    made.git('fetch', '-q', 'o');
    await ask();
    await page.answer('Switch');
    expect([made.current(), page.ran]).toEqual(['topic', ['switch-branch']]);
    expect(page.asked()).toContain('Merge both');
    page.optionOf('Merge both').checked = true;
    page.optionOf('Merge both').change();
    await page.answer('Pull');
    expect([page.ran, parents()]).toEqual([BOTH, 2]);
  });

  it('stays switched when the user joins nothing', async () => {
    const mine = made.iCommit();
    made.theyCommit();
    made.git('fetch', '-q', 'o');
    await ask();
    await page.answer('Switch');
    await page.answer('Cancel');
    expect([made.current(), made.mine.head()]).toEqual(['topic', mine]);
    expect([page.ran, page.asked()]).toEqual([['switch-branch'], undefined]);
  });

  it('joins both sides as a setting says', async () => {
    made.iCommit();
    const theirs = made.theyCommit();
    made.git('fetch', '-q', 'o');
    made.git('config', 'pull.rebase', 'true');
    await ask();
    await page.answer('Switch');
    expect([page.ran, page.asked()]).toEqual([BOTH, undefined]);
    expect([made.idOf('HEAD~1'), parents()]).toEqual([theirs, 1]);
  });

  it('says what a pull says of a branch that the remote has no more', async () => {
    const mine = made.iCommit();
    made.server.run(['update-ref', '-d', 'refs/heads/topic']);
    await ask();
    await page.answer('Switch');
    expect([made.current(), made.mine.head()]).toEqual(['topic', mine]);
    expect(page.notes()).toEqual([
      expect.stringContaining('so there is nothing to pull'),
    ]);
  });

  it('pulls nothing when git refuses the switch', async () => {
    made.git('checkout', '-q', 'topic');
    made.mine.write('shared', 'other');
    made.mine.commit('Mine');
    made.git('checkout', '-q', 'main');
    made.mine.write('shared', 'not committed');
    await ask();
    await page.answer('Switch');
    expect([made.current(), page.ran]).toEqual(['main', ['switch-branch']]);
    expect(page.notes()).toHaveLength(1);
    expect(page.asked()).toBeUndefined();
  });

  it('only switches when the pull is not chosen', async () => {
    made.theyCommit();
    made.git('fetch', '-q', 'o');
    const before = made.idOf('topic');
    await ask();
    page.optionOf('Pull after the switch').checked = false;
    await page.answer('Switch');
    expect([made.current(), made.mine.head()]).toEqual(['topic', before]);
    expect(page.ran).toEqual(['switch-branch']);
  });

  it('tells of text that is not saved only once when it asks how to join both sides', async () => {
    made.iCommit();
    made.theyCommit();
    made.git('fetch', '-q', 'o');
    page = await realPage(made.mine);
    page.host.vscode.unsaved = [`${made.mine.root}/elsewhere`];
    await page.switchTo('o/topic');
    expect(page.asked()).toContain('Not saved in this repository');
    await page.answer('Switch');
    expect(page.asked()).toContain('Merge both');
    expect(page.asked()).not.toContain('Not saved in this repository');
  });

  it('tells of text that is not saved in the one question', async () => {
    made.theyCommit();
    made.git('fetch', '-q', 'o');
    page = await realPage(made.mine);
    page.host.vscode.unsaved = [`${made.mine.root}/elsewhere`];
    await page.switchTo('o/topic');
    expect(page.asked()).toContain('Pull after the switch');
    expect(page.asked()).toContain('Not saved in this repository');
    await page.answer('Switch');
    expect([page.ran, page.asked()]).toEqual([BOTH, undefined]);
    expect(made.mine.head()).toBe(made.idOf('o/topic'));
  });
});
