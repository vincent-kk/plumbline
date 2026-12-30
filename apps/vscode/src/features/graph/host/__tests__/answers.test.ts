// filid:contract AC-graph-host-answers
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { FIRST_COLUMNS, FIRST_FILTERS, FIRST_FORM } from '../constants/choices';
import { addCommits } from '@plumbline/tools/src/__tests__/helpers/addCommits';
import { pageFixture } from './helpers/pageFixture';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

describe('what is done for a message', () => {
  let repository: TestRepository;
  let page: Awaited<ReturnType<typeof pageFixture>>;
  /** From the top. */
  let ids: string[];
  beforeEach(async () => {
    repository = TestRepository.create();
    addCommits(repository, 40, (at) => `Commit ${at}`);
    ids = repository.text(['rev-list', 'HEAD']).split('\n');
    repository.run(['branch', 'side', 'HEAD~5']);
    repository.run(['update-ref', 'refs/remotes/o/far', 'HEAD~9']);
    repository.run(['remote', 'add', 'o', '/nowhere']);
    page = await pageFixture([repository]);
    page.host.called();
    page.said.length = 0;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    page.graph.close();
    repository.dispose();
  });
  const branches = () =>
    page.last('refs')?.refs.branches.map(({ name }) => name);
  const remote = () => page.last('refs')?.refs.remoteBranches.length;

  it('is a graph by other filters and another form', async () => {
    const filters = { ...FIRST_FILTERS, hidesRemote: true };
    expect(await page.say('filter', { filters })).toBe('done');
    expect([branches(), remote()]).toEqual([['main', 'side'], 0]);
    // The page passes over what it was told for an older request than its last.
    const first = { request: 1, filters, form: FIRST_FORM };
    expect(page.last('form')).toMatchObject(first);
    const form = { ...FIRST_FORM, onlyBranches: ['refs/heads/side'] };
    expect(await page.say('form', { form })).toBe('done');
    expect(branches()).toEqual(['side']);
    expect(page.last('state')?.state.rows).toBe(35);
    expect(page.last('form')).toMatchObject({ request: 2, filters, form });
  });

  it('is no other choice when that cannot be stored, as the page goes back to the one before', async () => {
    const update = vi.spyOn(page.host.deps.store, 'update');
    update.mockImplementationOnce(() => {
      throw new Error('The extension is ending');
    });
    const filters = { ...FIRST_FILTERS, hidesRemote: true };
    expect(await page.say('filter', { filters })).toBe('read-failed');
    expect(page.last('form')).toBeUndefined();
    const form = { ...FIRST_FORM, onlyBranches: ['refs/heads/side'] };
    await page.say('form', { form });
    expect(page.last('form')).toMatchObject({ filters: FIRST_FILTERS, form });
  });

  it('is the texts of the rows on the screen', async () => {
    // They come behind the rows, before the page says what it shows.
    await page.ready();
    expect(page.last('texts')).toMatchObject({ first: 0 });
    expect(page.last('texts')?.texts[4]?.title).toBe('Commit 35');
    page.said.length = 0;
    expect(await page.say('visible', { first: 3, last: 9 })).toBe('done');
    expect(page.last('texts')).toBeUndefined();
    // A screen is often higher than the rest of the graph.
    expect(await page.say('visible', { first: 38, last: 80 })).toBe('done');
    const columns = { ...FIRST_COLUMNS, dateWidth: 120 };
    expect(await page.say('columns', { columns })).toBe('done');
    // GitHub is asked about none of them.
    expect(page.host.pulls.calls).toEqual([]);
  });

  it('is another graph only once the first commit on the screen is in it', async () => {
    // More than git writes at once, so that the last rows are not in the first piece.
    addCommits(repository, 1960, (at) => `Later ${at}`);
    page.host.change({ refs: true });
    await page.host.quiet();
    expect(await page.say('visible', { first: 1990, last: 1995 })).toBe('done');
    page.said.length = 0;
    repository.run(['commit', '-q', '--allow-empty', '-m', 'On top']);
    page.host.change({ refs: true });
    await page.host.quiet();
    const order = page.said
      .map(({ kind }) => kind)
      .filter((kind) => kind === 'rows' || kind === 'place');
    expect(order).toEqual(['rows', 'rows', 'place']);
  });

  it('is nothing for rows of another graph, or that are not there', async () => {
    const kinds = {
      visible: { first: 0, last: 1 },
      ...{ select: { rows: [0] }, details: { row: 0 } },
      ...{ compare: { rows: [1, 0] }, 'follow-pull': { row: 0 } },
      'open-pull': { row: 0, number: 7 },
    };
    const beyond = {
      visible: { first: 40, last: 41 },
      ...{ select: { rows: [0, 40] }, details: { row: 40 } },
      ...{ compare: { rows: [40, 0] }, 'follow-pull': { row: 40 } },
      'open-pull': { row: 40, number: 7 },
    };
    for (const [kind, more] of Object.entries(kinds)) {
      expect([kind, await page.say(kind, { ...more, graph: 900 })]).toEqual([
        ...[kind, 'stale-graph'],
      ]);
    }
    for (const [kind, more] of Object.entries(beyond)) {
      expect([kind, await page.say(kind, more)]).toEqual([kind, 'not-shown']);
    }
    expect(page.host.called()).toEqual([]);
  });

  it('is the selected commits, found again in another graph', async () => {
    expect(await page.say('select', { rows: [2, 0] })).toBe('done');
    repository.run(['reset', '-q', '--hard', 'HEAD~1']);
    page.host.change({ refs: true });
    await page.host.quiet();
    expect(page.last('selection')).toMatchObject({ rows: [1], gone: 1 });
  });

  it('is the details of a commit, or the difference of two', async () => {
    void page.say('details', { row: 4 });
    page.host.commitPieces.say(1);
    expect(page.last('details')).toMatchObject({ row: 4 });
    expect(page.host.commitPieces.calls).toEqual([['open', ids[4]]]);
    const { details } = page.last('details') ?? {};
    const act = { details, name: 'lookUp' };
    expect(await page.say('piece-act', act)).toBe('done');
    expect(await page.say('compare', { rows: [9, 4] })).toBe('compared');
    const file = { details, file: 0, path: 'a', act: 'copy-path' };
    expect(await page.say('file', file)).toBe('not-shown');
  });

  it('is the pull request of the commit whose menu is open, and its page', async () => {
    const open = vi.spyOn(vscode.env, 'openExternal');
    expect(await page.say('open-pull', { row: 3, number: 7 })).toBe(
      'not-shown',
    );
    const url = 'https://github.com/o/r/pull/7';
    const [commit = ''] = ids.slice(3);
    const trace = { isStored: true, grade: 'open', number: 7, url } as const;
    page.host.pulls.traces.set(commit, trace);
    expect(await page.say('follow-pull', { row: 3 })).toBe('pull-request');
    const { pull, request: follow } = page.last('pull-request') ?? {};
    expect(pull).toEqual({ kind: 'number', number: 7 });
    expect(await page.say('look-up-pull', { follow })).toBe('done');
    expect(page.host.pulls.calls).toContainEqual(['ask', commit]);
    expect(await page.say('leave-pull')).toBe('done');
    expect(await page.say('look-up-pull', { follow })).toBe('not-shown');
    // The menu is closed before the page says what was pressed in it.
    expect(await page.say('open-pull', { row: 3, number: 7 })).toBe('done');
    expect(await page.say('open-pull', { row: 3, number: 8 })).toBe(
      'not-shown',
    );
    expect(open.mock.calls.map(([uri]) => String(uri))).toEqual([url]);
    expect(page.host.pulls.calls).toContainEqual(['reopened', commit]);
  });

  it('is a search, which looks again when another graph is whole', async () => {
    const search = {
      text: 'commit 3',
      isCaseSensitive: false,
      isPattern: false,
    };
    void page.say('search', { search });
    await expect.poll(() => page.last('found')?.state).toBe('done');
    // 3, and 30 to 39.
    expect(page.last('found')?.rows).toHaveLength(11);
    repository.run(['commit', '-q', '--allow-empty', '-m', 'Commit 300']);
    page.host.change({ refs: true });
    await expect.poll(() => page.last('found')?.rows.length).toBe(12);
    expect(page.last('found')?.graph).toBe(page.last('place')?.graph);
  });

  it('is a search in all rows, which waits for the last of them', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    let isHeld = false;
    const real = testRunner();
    const slow = await pageFixture([repository], {
      ...real,
      stream: async function* (wt, args, options) {
        yield* real.stream(wt, args, options);
        if (isHeld && args.includes('rev-list')) {
          await held;
        }
      },
    });
    isHeld = true;
    addCommits(repository, 400, (at) => `More ${at}`);
    slow.host.change({ refs: true });
    await expect
      .poll(() => slow.last('state')?.state)
      .toMatchObject({ reading: 'reading', rows: expect.any(Number) });
    await expect.poll(() => slow.last('place')?.graph).toBe(2);
    slow.host.called();
    const search = { text: 'm', isCaseSensitive: false, isPattern: false };
    void slow.say('search', { search });
    await expect.poll(() => slow.last('found')?.state).toBe('reading');
    await new Promise((done) => setTimeout(done, 100));
    expect(slow.host.called()).not.toContain('log');
    release();
    await expect.poll(() => slow.last('found')?.state).toBe('done');
    expect(slow.last('found')?.rows).toHaveLength(440);
    slow.graph.close();
  });

  it('is a view or a command of VS Code', async () => {
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    expect(await page.say('open-source-control')).toBe('done');
    expect(run.mock.calls).toEqual([['workbench.view.scm']]);
    run.mockRejectedValueOnce(new Error('no such command'));
    expect(await page.say('open-source-control')).toBe('read-failed');
    page.host.called();
    expect(await page.say('optimize')).toBe('done');
    expect(page.host.vscode.did).toEqual([['optimize', repository.root]]);
    // Whether there is a commit-graph now is found out by reading again.
    expect(page.host.called()).toContain('for-each-ref');
    page.host.vscode.declines = true;
    expect(await page.say('optimize')).toBe('read-failed');
  });

  it('is an operation, and what can be asked for about it', async () => {
    const input = { ref: 'refs/heads/side' };
    const operation = 'switch-branch';
    expect(await page.say('preview', { operation, input })).toBe('preview');
    const told = page.last('preview');
    const preview = told && 'preview' in told ? told.preview : 0;
    expect(await page.say('run', { operation, preview, choice: {} })).toBe(
      'done',
    );
    await expect.poll(() => page.last('run-ended')).toBeDefined();
    const { run } = page.last('run-ended') ?? {};
    const step = 'local';
    for (const word of ['cancel', 'force-stop', 'open-terminal']) {
      expect([word, await page.say(word, { run, step })]).toEqual([
        word,
        'no-run',
      ]);
    }
  });

  it('has the lenses hear of a change too', async () => {
    page.host.pulls.calls.length = 0;
    page.host.change({ refs: true });
    const { gitDir } = page.host.vscode.repositories[0] ?? {};
    expect(page.host.pulls.calls).toEqual([['refsChanged', gitDir]]);
    expect(page.host.commitPieces.calls).toEqual([['forget', gitDir]]);
    page.host.change({ head: true });
    expect(page.host.pulls.calls).toHaveLength(1);
    page.host.change({ shallow: true });
    page.host.change({ grafts: true });
    expect(page.host.pulls.calls).toHaveLength(3);
  });
});
