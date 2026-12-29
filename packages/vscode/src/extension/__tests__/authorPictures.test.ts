// filid:contract AC-extension-author-pictures
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { fakeWebviewView } from '#vscode/features/commit-details/__tests__/helpers/fakeWebviewView';
import type { CommitPiece } from '#vscode/features/commit-details/types/commitPieces';
import {
  answerOf,
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import {
  fire,
  resetHost,
  showEditors,
} from '#vscode/__tests__/helpers/fakeVscode';
import { authorFigure } from '#vscode/tools/author-pictures/lib/draw/authorFigure';
import { framedImage } from '#vscode/tools/author-pictures/lib/draw/framedImage';
import type { BytesResponse } from '@plumbline/core/src/tools/https-request/lib/requestBytes';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import { withPictures } from '../lib/github/withPictures';
import { createLenses } from '../lib/lenses/createLenses';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const TOKEN = {
  isCancellationRequested: false,
  onCancellationRequested: () => ({ dispose: () => undefined }),
};
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const PICTURE = framedImage('data:image/png;base64,iVBORw0KGgo=');

/** What the picture of an author is drawn from in Markdown or in a page. */
const imageIn = (drawn: string) => {
  const [, address = ''] =
    /<img src="(data:image\/svg[^"]*)"/.exec(
      drawn.replace(/&#(x?)([\da-f]+);/gi, (_, hex, code) =>
        String.fromCharCode(parseInt(code, hex ? 16 : 10)),
      ),
    ) ?? [];
  return address;
};

describe('the picture of an author', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  /** All views over a file whose one line is of `HEAD`, with the requests that the pictures send. */
  const setup = async () => {
    const hovers = vi.spyOn(vscode.languages, 'registerHoverProvider');
    vi.spyOn(vscode.window, 'createTreeView').mockReturnValue({
      visible: true,
      onDidChangeVisibility: () => ({ dispose: () => undefined }),
      dispose: () => undefined,
    } as unknown as vscode.TreeView<unknown>);
    const [nothing, item] = [() => undefined, {} as vscode.StatusBarItem];
    Object.assign(item, { show: nothing, hide: nothing, dispose: nothing });
    vi.spyOn(vscode.window, 'createStatusBarItem').mockReturnValue(item);
    const page = fakeWebviewView();
    const fake = fakeDependencies(HEAD);
    const pulls = fakePullRequests();
    const setting = { showAuthorPicture: true };
    const requests: ((response: BytesResponse) => void)[] = [];
    const pictured = withPictures(
      {
        ...pulls.pullRequests,
        picture: () => 'https://avatars.githubusercontent.com/u/1',
      },
      {
        hosts: () => [{ host: 'github.com', kind: 'github' }],
        isWanted: () => setting.showAuthorPicture,
        nowSeconds: () => 0,
        onLoaded: pulls.changed,
        request: () => new Promise((resolve) => requests.push(resolve)),
      },
    );
    const document = new FakeDocument('/repo/a.txt', 'one\n');
    const editor = new FakeEditor(document, 0);
    showEditors([editor]);
    const { list, readLines } = {
      list: async () =>
        ({ ok: true, value: { entries: [], truncated: false } }) as const,
      readLines: async () =>
        ({ ok: true, value: { entries: [], truncated: false } }) as const,
    };
    const lenses = createLenses({
      ...fake.deps,
      pullRequests: { ...pulls.pullRequests, ...pictured },
      hoverSettings: () => setting,
      history: { ...fake.deps.history, list, readLines },
    });
    await vi.advanceTimersByTimeAsync(0);
    fake.calls[0]?.answer(answerOf(HEAD, 1));
    fire('selection', { textEditor: editor });
    page.open();
    const pieces: CommitPiece[] = [];
    lenses.commitPieces.open(WORKTREE, HEAD, (piece) => pieces.push(piece));
    await vi.advanceTimersByTimeAsync(5000);
    return {
      ...{ lenses, page, pictured, pulls, requests, setting },
      answer: async (body: Buffer) => {
        requests[0]?.({ status: 200, headers: {}, body });
        await vi.advanceTimersByTimeAsync(5000);
      },
      /** What each view draws now. */
      drawn: async () => {
        const at = new vscode.Position(0, 3);
        const { provideHover } = hovers.mock.calls[0]![1];
        const shown = await provideHover(document, at, TOKEN);
        const [hover] = shown?.contents ?? [];
        const card = item.tooltip;
        return {
          hover: (hover as vscode.MarkdownString).value,
          'status bar': (card as vscode.MarkdownString).value,
          'Commit Details': page.shown.at(-1)?.html ?? '',
          graph: String(pieces.at(-1)?.html),
        };
      },
    };
  };
  const inAll = (image: string) => ({
    ...{
      hover: image,
      'status bar': image,
      'Commit Details': image,
      graph: image,
    },
  });
  const imagesOf = (drawn: Readonly<Record<string, string>>) =>
    Object.fromEntries(
      Object.entries(drawn).map(([view, text]) => [view, imageIn(text)]),
    );

  it('is the same in every view, asked for once, and changes in all of them when it comes', async () => {
    const { answer, drawn, lenses, requests } = await setup();
    expect(requests).toHaveLength(1);
    expect(imagesOf(await drawn())).toEqual(inAll(authorFigure()));
    await answer(PNG);
    const all = await drawn();
    expect(imagesOf(all)).toEqual(inAll(PICTURE));
    expect(JSON.stringify(all)).not.toContain('avatars.githubusercontent');
    expect(requests).toHaveLength(1);
    lenses.dispose();
  });

  it('comes into Commit Details while the file of the commit is behind another tab', async () => {
    const { answer, lenses, page, requests } = await setup();
    // Nothing else shows an author of this repository.
    lenses.commitPieces.open(WORKTREE, OTHER, () => undefined).dispose();
    const { activeTabGroup } = vscode.window.tabGroups;
    Object.assign(activeTabGroup, { activeTab: {} });
    showEditors([]);
    fire('visibleEditors', []);
    await vi.advanceTimersByTimeAsync(5000);
    await answer(PNG);
    expect(requests).toHaveLength(1);
    expect(imageIn(page.shown.at(-1)?.html ?? '')).toBe(PICTURE);
    lenses.dispose();
  });

  it('is the figure in every view when it cannot be loaded', async () => {
    const { answer, drawn, lenses } = await setup();
    await answer(Buffer.from('no image'));
    const all = await drawn();
    expect(imagesOf(all)).toEqual(inAll(authorFigure()));
    expect(JSON.stringify(all)).not.toContain('avatars.githubusercontent');
    lenses.dispose();
  });

  it('is loaded for the views that show authors, and for no other', async () => {
    const { pictured, pulls, requests } = await setup();
    requests.length = 0;
    const asked: string[] = [];
    const failures: ((error: Error) => void)[] = [];
    const answerFirst = async () => {
      failures[0]?.(new Error('no network'));
      await vi.advanceTimersByTimeAsync(0);
    };
    const shows: unknown[] = [];
    const { unwatch, watch } = withPictures(
      {
        ...pulls.pullRequests,
        watch: (...all) => {
          shows.push(all[3]?.showsAuthors);
          pulls.pullRequests.watch(...all);
        },
        picture: (_wt, commit) =>
          `https://avatars.githubusercontent.com/u/${commit[0]}`,
      },
      {
        hosts: () => [{ host: 'github.com', kind: 'github' }],
        isWanted: () => true,
        nowSeconds: () => 0,
        onLoaded: () => undefined,
        request: ({ url }) => {
          asked.push(url.pathname);
          return new Promise((_, reject) => failures.push(reject));
        },
      },
    );
    watch('rows', WORKTREE, [HEAD], { knownOnly: [OTHER] });
    unwatch('rows');
    unwatch('never seen');
    expect(asked).toEqual([]);
    watch('file', WORKTREE, [HEAD], { knownOnly: [OTHER], showsAuthors: true });
    expect(asked).toEqual(['/u/a', '/u/b']);
    // Four are loaded at once, so that the picture of a view that ended waits no more.
    const many = ['c', 'd', 'e', 'f'].map((letter) => letter.repeat(40));
    watch('ended', WORKTREE, many, { showsAuthors: true });
    unwatch('ended');
    expect(asked).toEqual(['/u/a', '/u/b', '/u/c', '/u/d']);
    await answerFirst();
    expect(asked).toHaveLength(4);
    // The tracer hears the same as before, and who shows authors.
    expect(shows).toEqual([false, true, true]);
    expect(pulls.calls.slice(-6)).toEqual([
      ['watch', 'rows', HEAD],
      ['unwatch', 'rows'],
      ['unwatch', 'never seen'],
      ['watch', 'file', HEAD],
      ['watch', 'ended', ...many],
      ['unwatch', 'ended'],
    ]);
    expect(pulls.knownOnly.get('file')).toEqual([OTHER]);
    pictured.dispose();
  });
});
