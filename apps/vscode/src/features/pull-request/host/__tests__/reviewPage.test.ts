// filid:contract AC-pr-review-page
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { createPageModel } from '#vscode/features/pull-request/view/lib/model/createPageModel';
import { readPageMessage } from '../lib/view/readPageMessage';
import { HEAD, openedOf, reviewSetup } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const kindsOf = (messages: readonly { kind: string }[]) =>
  messages.map(({ kind }) => kind);

describe('the page of the reviewer', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is told everything each time that it says it can hear, and else only what is new', async () => {
    const { page, press, read, told } = reviewSetup();
    await read();
    page.posted.length = 0;
    await press({ kind: 'commit', id: '' });
    expect(page.posted).toEqual([]);
    page.say({ kind: 'ready' });
    const reading = [
      ...[
        'files-view',
        'pull',
        'branch',
        'draft',
        'files',
        'unsent',
        'sending',
      ],
      'opened',
    ];
    expect(kindsOf(page.posted)).toEqual(reading);
    page.posted.length = 0;
    await press({ kind: 'back' });
    expect(kindsOf(page.posted)).toEqual(['files-view', 'list']);
    await press({ kind: 'start', number: 2 });
    expect(kindsOf(page.posted).slice(2)).toEqual(reading);
    expect(told('files')?.files).toHaveLength(2);
  });

  it('has the files whether they or the commits are read first, and still after new commits', async () => {
    const listed = [
      Promise.withResolvers<void>(),
      Promise.withResolvers<void>(),
    ];
    const ids = [HEAD, 'd'.repeat(40)];
    let reads = 0;
    const { page, read, reviewer, told } = reviewSetup({
      listCommits: async () => {
        const at = reads++;
        await listed[at].promise;
        const one = { title: 'One', author: 'ann', authorTime: 5 };
        const value = ids.slice(0, at + 1).map((id) => ({ ...one, id }));
        return { ok: true, value };
      },
      openedPull: async (_repository, number) => {
        const facts = { ...openedOf(number).facts, head: ids[reads] };
        return { ok: true, value: openedOf(number, { facts }) };
      },
    });
    /** What a page shows that was told all of this. */
    const shown = () => {
      const model = createPageModel();
      page.posted.forEach((message) => model.take(structuredClone(message)));
      return [model.pull?.commits.length, model.files?.files.length];
    };
    const reading = read();
    await vi.waitFor(() => expect(told('files')).toBeDefined());
    expect(shown()).toEqual([0, 2]);
    listed[0].resolve();
    await reading;
    expect(shown()).toEqual([1, 2]);
    const renewing = reviewer.refresh();
    await vi.waitFor(() => expect(reads).toBe(2));
    listed[1].resolve();
    await renewing;
    expect(shown()).toEqual([2, 2]);
  });

  it.each([
    // The page is there all the time, or VS Code makes another one.
    ['back at the list', { kind: 'back' }, { kind: 'start', number: 2 }],
    ['hidden', undefined, { kind: 'ready' }],
  ] as const)(
    'has the files of the commit that was picked before it was %s',
    async (_, away, back) => {
      const { page, press, read } = reviewSetup();
      const taken = () =>
        page.posted.splice(0).map((one) => structuredClone(one));
      await read();
      let model = createPageModel();
      taken().forEach(model.take);
      model.pick(HEAD);
      await press({ kind: 'commit', id: HEAD });
      taken().forEach(model.take);
      expect(model.shown().map(({ path }) => path)).toEqual(['one.txt']);
      if (away === undefined) {
        model = createPageModel();
      } else {
        await press(away);
      }
      await press(back);
      taken().forEach(model.take);
      expect(model.of).toBe(HEAD);
      expect(model.shown().map(({ path }) => path)).toEqual(['one.txt']);
    },
  );

  it('follows the setting of how files are shown, which a press in it changes', async () => {
    const { asked, press, read, reviewer, state, told } = reviewSetup();
    await read();
    await press({ kind: 'viewMode', isList: true });
    expect(asked.at(-1)).toBe('list true');
    expect(told('files-view')?.filesView.isList).toBe(false);
    state.isList = true;
    reviewer.filesViewChanged();
    expect(told('files-view')?.filesView.isList).toBe(true);
  });

  it('may load its own script and font alone', () => {
    const { page } = reviewSetup();
    page.open();
    const { html, options } = page.webview;
    expect(html).toContain('<main id="review"></main>');
    expect(html).toContain('/dist/webview/review.js');
    const [, policy = ''] = /Content-Security-Policy" content="([^"]*)"/.exec(
      html,
    )!;
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toMatch(/https?:|unsafe|img-src [^;]*\*/);
    expect(options).toMatchObject({ enableScripts: true });
  });

  it('has all files opened by the button of the view only while there are some', async () => {
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const { press, read } = reviewSetup();
    const values = () =>
      run.mock.calls
        .filter(([, key]) => key === 'plumbline.reviewerHasFiles')
        .map(([, , value]) => value);
    await read();
    // A window can still hold what an extension host before this one said.
    expect(values()).toEqual([false, true]);
    await press({ kind: 'back' });
    expect(values()).toEqual([false, true, false]);
  });

  it.each([
    [{ kind: 'back', extra: 1 }, { kind: 'back' }],
    [
      { kind: 'tick', head: HEAD, paths: ['a'], isViewed: true },
      { kind: 'tick', head: HEAD, paths: ['a'], isViewed: true },
    ],
    [
      { kind: 'draft', turn: 3, verdict: 'approve', message: '' },
      { kind: 'draft', turn: 3, verdict: 'approve', message: '' },
    ],
    [
      { kind: 'send', turn: 3, verdict: 'approve', message: 'Unseen' },
      { kind: 'send', turn: 3 },
    ],
    [undefined, undefined],
    ['ready', undefined],
    [{}, undefined],
    [{ kind: 'toString' }, undefined],
    [{ kind: 'list', whose: 'all' }, undefined],
    [{ kind: 'list', whose: 'theirs', state: 'open' }, undefined],
    [{ kind: 'start', number: 0 }, undefined],
    [{ kind: 'start', number: '2' }, undefined],
    [{ kind: 'open', of: 'x'.repeat(65), path: 'a' }, undefined],
    [
      {
        kind: 'tick',
        head: HEAD,
        paths: Array(10_001).fill('a'),
        isViewed: true,
      },
      undefined,
    ],
    [{ kind: 'send' }, undefined],
    [{ kind: 'draft', turn: 3, verdict: 'dismiss', message: '' }, undefined],
    [
      {
        ...{ kind: 'draft', turn: 3, verdict: 'comment' },
        message: 'x'.repeat(65_537),
      },
      undefined,
    ],
  ])('is read by the form of what it says: %#', (said, read) => {
    expect(readPageMessage(said)).toEqual(read);
  });
});
