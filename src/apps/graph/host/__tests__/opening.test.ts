// filid:contract AC-graph-host-opening
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestRepository } from '@tests/helpers/testRepository';
import { FIRST_COLUMNS, FIRST_FILTERS, FIRST_FORM } from '../constants/choices';
import { LIMITS } from '../constants/limits';
import { pageFixture } from './helpers/pageFixture';

vi.mock('vscode', () => import('@tests/helpers/fakeVscode'));

describe('a page of the graph', () => {
  let one: TestRepository;
  let two: TestRepository;
  let page: Awaited<ReturnType<typeof pageFixture>>;
  beforeEach(async () => {
    [one, two] = [TestRepository.create(), TestRepository.create()];
    for (const [repository, count] of [
      [one, 3],
      [two, 1],
    ] as const) {
      for (let at = 0; at < count; at++) {
        repository.write('a.txt', `${at}`);
        repository.commit(`Commit ${at}`);
      }
    }
    page = await pageFixture([one, two]);
  });
  afterEach(() => {
    page.graph.close();
    one.dispose();
    two.dispose();
  });
  const rows = () => page.last('state')?.state.rows;
  const choose = async (place: number) => {
    page.said.length = 0;
    await page.say('choose-repository', { place });
    page.setToken(page.last('opened')?.token ?? '');
  };
  const switchTo = async (ref: string) => {
    const asked = { operation: 'switch-branch', input: { ref } };
    await page.say('preview', asked);
    const told = page.last('preview');
    const preview = told && 'preview' in told ? told.preview : 0;
    page.said.length = 0;
    return { preview, operation: 'switch-branch', choice: {} };
  };

  it('opens the first repository once it can hear', () => {
    const names = [one, two].map(({ root }) => root.split('/').at(-1));
    expect(page.said[0]).toEqual({
      ...{ kind: 'opened', token: expect.any(String), place: 0 },
      key: expect.stringMatching(/^[0-9a-f]{64}$/),
      ...{ repositories: names, limits: LIMITS },
      filesView: { isList: false, isCompact: true },
      ...{ filters: FIRST_FILTERS, form: FIRST_FORM, columns: FIRST_COLUMNS },
    });
    expect(rows()).toBe(3);
  });

  it('hears nothing with another token, or that it cannot read', async () => {
    page.host.called();
    page.said.length = 0;
    const token = page.token();
    page.setToken('old');
    expect(await page.say('refresh')).toBeUndefined();
    page.setToken(token);
    expect(await page.say('explode')).toBeUndefined();
    page.graph.hear(null);
    await page.host.quiet();
    expect([page.host.called(), page.kinds()]).toEqual([[], []]);
    expect(await page.say('refresh')).toBe('done');
  });

  it('goes to another repository, about which nothing old is told or heard', async () => {
    const old = page.token();
    await page.say('form', { form: { ...FIRST_FORM, hidesTags: true } });
    // What was asked for a moment ago is about the one before.
    void page.say('visible', { first: 0, last: 2 });
    await choose(1);
    expect(page.last('opened')).toMatchObject({ place: 1, form: FIRST_FORM });
    expect(rows()).toBe(1);
    // Only the watch of this one is left.
    expect(page.host.watches.size).toBe(1);
    const counts = page.said.flatMap((message) =>
      message.kind === 'rows' ? [message.graph] : [],
    );
    expect(new Set(counts).size).toBe(1);
    expect(
      page.said.flatMap((one) => (one.kind === 'texts' ? one.texts : [])),
    ).toHaveLength(1);
    page.setToken(old);
    expect(await page.say('refresh')).toBeUndefined();
    page.setToken(page.last('opened')?.token ?? '');
    expect(await page.say('choose-repository', { place: 2 })).toBe('not-shown');
    expect(await page.say('select', { rows: [0] })).toBe('done');
  });

  it('is told all of it again when it was made anew, without a call of git', async () => {
    const old = page.token();
    const form = { ...FIRST_FORM, hidesTags: true };
    await page.say('form', { form });
    await page.say('details', { row: 1 });
    const trace = { isStored: true, grade: 'open', number: 7 } as const;
    page.host.pulls.traces.set(one.head(), trace);
    await page.say('visible', { first: 0, last: 2 });
    page.host.called();
    page.said.length = 0;
    await page.ready();
    expect(page.host.called()).toEqual([]);
    expect(page.last('opened')).toMatchObject({ place: 0, form });
    expect(page.token()).not.toBe(old);
    expect(page.kinds()).toEqual([
      ...[
        'branches',
        'changes',
        'opened',
        'own',
        'place',
        'refs',
        'rows',
        'state',
        'texts',
        'undo',
      ],
    ]);
    // What it had open is over.
    expect(page.host.commitPieces.calls.at(-1)?.[0]).toBe('dispose');
  });

  it('has nothing to show without a repository, and says so', async () => {
    const none = await pageFixture([]);
    expect(none.said).toHaveLength(1);
    expect(none.last('opened')).toMatchObject({ repositories: [] });
    expect(none.last('opened')).not.toHaveProperty('place');
    expect(await none.say('details', { row: 0 })).toBe('not-shown');
    // The user opens one, and has all read again.
    none.host.vscode.repositories = [two.worktree()];
    await none.say('refresh');
    expect(none.last('state')?.state.rows).toBe(1);
    none.graph.close();
  });

  it('forgets that one when it is closed, for the next tab of the same window', async () => {
    await choose(1);
    const { key = '' } = page.last('opened') ?? {};
    page.graph.close();
    page.graph.remember(key);
    page.graph.setVisible(true);
    await page.ready();
    expect(page.last('opened')).toMatchObject({ place: 1 });
    page.graph.close();
    page.graph.setVisible(true);
    await page.ready();
    expect(page.last('opened')).toMatchObject({ place: 0 });
  });

  it('reads nothing while it is hidden, but hears how what it began goes on', async () => {
    one.run(['branch', 'side']);
    page.host.change({ refs: true });
    await page.host.quiet();
    const run = await switchTo('refs/heads/side');
    page.graph.setVisible(false);
    page.host.called();
    void page.say('run', run);
    await expect.poll(page.graph.runs, { timeout: 10_000 }).toBe(0);
    one.write('b.txt', '1');
    page.graph.workChanged();
    await page.host.quiet();
    expect(page.last('run-ended')).not.toHaveProperty('isLate');
    // What failed is told of beside whatever the user looks at by then.
    await page.say('notify', { tone: 'failed', text: 'x', buttons: [] });
    expect(page.host.vscode.notes).toHaveLength(1);
    expect(page.kinds()).toEqual(['done', 'run-ended', 'step']);
    page.graph.setVisible(true);
    // It is read again at once, which this tells.
    expect(page.kinds()).toContain('state');
    await expect.poll(() => page.last('changes')?.changes.untracked).toBe(1);
  });

  it('has nothing followed for it while it is hidden', async () => {
    const { calls } = page.host.pulls;
    const search = { text: 'commit', isCaseSensitive: false, isPattern: false };
    await page.say('visible', { first: 0, last: 2 });
    await page.say('follow-pull', { row: 1 });
    void page.say('details', { row: 1 });
    expect(calls.map(([name]) => name)).toContain('watch');
    void page.say('search', { search });
    await expect.poll(() => page.last('found')?.state).toBe('done');
    page.graph.setVisible(false);
    expect(calls.at(-1)?.[0]).toBe('unwatch');
    expect(page.host.commitPieces.calls.at(-1)?.[0]).toBe('dispose');
    page.host.called();
    page.said.length = 0;
    page.graph.setVisible(true);
    const lastPiece = () => page.host.commitPieces.calls.at(-1)?.[0];
    await expect.poll(lastPiece).toBe('open');
    // A menu is closed by then.
    expect(calls.at(-1)?.[0]).toBe('unwatch');
    // The rows are few, so their texts are known.
    expect(page.host.called()).not.toContain('log');
    expect(page.last('found')?.rows).toHaveLength(3);
  });

  it('leaves the answer of an operation to the next page when it is closed', async () => {
    one.run(['branch', 'side']);
    page.host.change({ refs: true });
    await page.host.quiet();
    const run = await switchTo('refs/heads/side');
    void page.say('run', run);
    page.graph.close();
    await expect.poll(page.graph.runs, { timeout: 10_000 }).toBe(0);
    expect(page.host.watches.size).toBe(0);
    // This one is never seen.
    page.said.length = 0;
    await page.ready();
    page.graph.close();
    expect(page.said).toEqual([]);
    page.graph.setVisible(true);
    // It is told with the repository it is about, and with no other.
    page.host.vscode.repositories = page.host.vscode.repositories.toReversed();
    await page.ready();
    expect(page.last('run-ended')).toBeUndefined();
    await choose(1);
    expect(page.last('run-ended')).toMatchObject({
      ...{ preview: run.preview, isLate: true, answer: { kind: 'done' } },
    });
  });

  it('opens the last one of two that are asked for at once', async () => {
    page.said.length = 0;
    void page.say('choose-repository', { place: 1 });
    await page.say('choose-repository', { place: 0 });
    const places = page.said.flatMap((message) =>
      message.kind === 'opened' ? [message.place] : [],
    );
    expect(places).toEqual([0]);
  });

  it('keeps the filters for each repository and the columns for all', async () => {
    const filters = { ...FIRST_FILTERS, hidesRemote: true, inactiveDays: 7 };
    const columns = { ...FIRST_COLUMNS, author: false };
    await page.say('filter', { filters });
    await page.say('columns', { columns });
    await choose(1);
    expect(page.last('opened')).toMatchObject({
      ...{ filters: FIRST_FILTERS, columns },
    });
    page.graph.close();
    page.graph.setVisible(true);
    await page.ready();
    expect(page.last('opened')).toMatchObject({ place: 0, filters, columns });
  });

  it('shows files as every other view does, and has all of them change', async () => {
    const isList = () => page.last('files-view')?.filesView.isList;
    expect(page.last('opened')?.filesView).toEqual({
      ...{ isList: false, isCompact: true },
    });
    expect(await page.say('files-view', { isList: true })).toBe('done');
    // It is told once the setting is another one, as after a press in the side bar.
    expect([page.host.vscode.isList, isList()]).toEqual([true, undefined]);
    page.graph.filesViewChanged();
    expect(isList()).toBe(true);
    page.host.vscode.declines = true;
    expect(await page.say('files-view', { isList: false })).toBe('read-failed');
    page.graph.close();
    page.host.vscode.isList = false;
    page.graph.filesViewChanged();
    page.graph.setVisible(true);
    expect(isList()).toBe(true);
  });

  it('is closed for good, whatever was on its way', async () => {
    page.host.called();
    void page.ready();
    page.graph.close();
    expect(await page.say('refresh')).toBeUndefined();
    page.said.length = 0;
    page.graph.setVisible(true);
    await page.host.quiet();
    expect([page.host.watches.size, page.host.called(), page.said]).toEqual([
      ...[0, [], []],
    ]);
    page.graph.close();
    // It is opened while it is not seen yet.
    await page.ready();
    expect(page.host.called()).toEqual([]);
    page.graph.setVisible(true);
    await page.host.quiet();
    expect(rows()).toBe(3);
  });

  it('leaves nothing when it is closed, however often', async () => {
    for (let time = 0; time < 10; time++) {
      await page.ready();
      page.graph.close();
      page.graph.setVisible(true);
    }
    page.said.length = 0;
    page.host.called();
    page.host.change({ refs: true });
    page.graph.workChanged();
    await page.host.quiet();
    expect([page.host.watches.size, page.host.called(), page.said]).toEqual([
      ...[0, [], []],
    ]);
  });
});
