// filid:contract AC-commit-details-view
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { CommitFiles } from '@plumbline/core/tools/blame-engine/history';
import type { GitError, Result } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import { createCommitReads } from '#vscode/tools/commit-facts/lib/reads/createCommitReads';
import { createFileReads } from '../lib/reads/createFileReads';
import { createSelection } from '../lib/selection/createSelection';
import { createCommitView } from '../lib/view/createCommitView';
import { fakeWebviewView } from './helpers/fakeWebviewView';
import { fileOf } from './helpers/facts';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const [A, B] = ['a'.repeat(40), 'b'.repeat(40)];
const subject = (commit: string) =>
  ({ kind: 'commit', worktree: WORKTREE, commit }) as const;
const ONE: CommitFiles = { files: [fileOf('added')], total: 1 };

describe('when Commit Details is drawn', () => {
  afterEach(() => vi.restoreAllMocks());

  /** `Commit Details` at commit `A`, whose view VS Code has not opened yet. */
  const setup = () => {
    const page = fakeWebviewView();
    const { deps } = fakeDependencies(A);
    const pulls = fakePullRequests();
    const listed = new Map<string, (files: CommitFiles) => void>();
    const signals = new Map<string, AbortSignal | undefined>();
    /** Every read of files that was started; the state fails them. */
    const started: AbortSignal[] = [];
    const state = { fails: false };
    /** The reads of names and messages, in their order; those of `held` wait for `release`. */
    const asked: string[] = [];
    const held = new Set<string>();
    const waiting = new Map<string, () => void>();
    const hold = async (name: string) => {
      asked.push(name);
      if (held.has(name)) {
        await new Promise<void>((done) => waiting.set(name, done));
      }
    };
    const all = {
      ...deps,
      webviewFolder: vscode.Uri.file('/ext/dist/webview'),
      pullRequests: pulls.pullRequests,
      commits: {
        read: async (wt: RepoWorktree, commits: readonly string[]) => {
          await hold(`names ${commits[0]?.[0]}`);
          return state.fails
            ? { ok: false as const, error: { kind: 'cancelled' as const } }
            : deps.commits.read(wt, commits);
        },
      },
      history: {
        ...deps.history,
        readBody: async (_wt: unknown, commit: string) => {
          await hold(`message ${commit[0]}`);
          return state.fails
            ? { ok: false as const, error: { kind: 'cancelled' as const } }
            : { ok: true as const, value: `T\n\nBody of ${commit[0]}` };
        },
        readFiles: (
          _wt: unknown,
          commit: string,
          _limit: number,
          options?: { signal?: AbortSignal; mayFetch?: boolean },
        ) => {
          expect(options?.mayFetch).toBeUndefined();
          signals.set(commit, options?.signal);
          if (options?.signal) {
            started.push(options.signal);
          }
          if (state.fails) {
            return Promise.resolve({
              ok: false as const,
              error: { kind: 'cancelled' as const },
            });
          }
          return new Promise<Result<CommitFiles, GitError>>((done) => {
            listed.set(commit, (value) => done({ ok: true, value }));
            options?.signal?.addEventListener('abort', () =>
              done({ ok: false, error: { kind: 'cancelled' } }),
            );
          });
        },
      },
    };
    const contexts = vi.spyOn(vscode.commands, 'executeCommand');
    const progress = vi.spyOn(vscode.window, 'withProgress');
    const selection = createSelection();
    selection.follow(subject(A), 'f#1');
    const commitReads = createCommitReads(all);
    const files = createFileReads(all);
    const commitView = createCommitView(
      all,
      commitReads,
      files,
      selection,
      () => commitView.draw(),
    );
    const settle = (ms = 5) =>
      new Promise<void>((done) => setTimeout(done, ms));
    return {
      ...{ page, pulls, listed, signals, contexts, progress },
      ...{ asked, held, started, state },
      release: async (name: string) => {
        waiting.get(name)?.();
        await settle();
      },
      /** What a change of the repository does. */
      forget: () => {
        commitReads.forget(WORKTREE);
        files.forget(WORKTREE);
        commitView.forget(WORKTREE);
      },
      ...{ selection, commitView, settle },
      /** Lets VS Code open the view, and the page load. */
      open: async () => {
        page.open();
        await settle();
        page.say({ kind: 'ready' });
        page.shown.length = 0;
        commitView.draw();
        await settle();
      },
    };
  };

  it('is only while it is visible, and only on a change', async () => {
    const { page, pulls, commitView, open, settle, signals } = setup();
    commitView.draw();
    await settle();
    expect(signals.size).toBe(0);
    await open();
    expect(page.shown).toEqual([]);
    pulls.traces.set(A, { isStored: false, circumstance: 'looking-up' });
    commitView.draw();
    await settle();
    expect(page.shown).toMatchObject([{ kind: 'show', key: A }]);
    page.hide();
    pulls.traces.delete(A);
    commitView.draw();
    await settle();
    expect(page.shown).toHaveLength(1);
    page.unhide();
    await settle();
    expect(page.shown).toHaveLength(2);
  });

  it('does not wait for the files, which join when they are there', async () => {
    const { page, listed, commitView, open, settle } = setup();
    await open();
    expect(commitView.shown()).toMatchObject({ kind: 'commit', key: A });
    listed.get(A)?.(ONE);
    await settle();
    expect(page.shown).toMatchObject([
      { key: A, html: expect.stringContaining('1 added') },
    ]);
  });

  it('drops what was read for a commit that is not shown any more', async () => {
    const { held, commitView, open, page, release, selection, settle } =
      setup();
    await open();
    held.add('names b');
    selection.follow(subject(B), 'f#1');
    commitView.draw();
    selection.follow(subject('c'.repeat(40)), 'f#1');
    commitView.draw();
    await settle();
    await release('names b');
    expect(page.shown.map(({ key }) => key[0])).toEqual(['c']);
  });

  it('asks once for a commit, also when it fails, until the repository changes', async () => {
    const { asked, forget, commitView, open, page, settle, started, state } =
      setup();
    state.fails = true;
    await open();
    for (let time = 0; time < 5; time += 1) {
      commitView.draw();
      await settle();
    }
    expect([asked.sort(), started.length]).toEqual([
      ['message a', 'names a'],
      1,
    ]);
    expect(commitView.shown()).toMatchObject({ kind: 'note', icon: 'warning' });
    state.fails = false;
    forget();
    await settle();
    expect([asked.length, started.length]).toEqual([4, 2]);
    expect(page.shown.at(-1)).toMatchObject({
      key: A,
      html: expect.stringContaining('Body of a'),
    });
  });

  it('keeps a commit in sight while it is read again', async () => {
    const { forget, held, open, page, release, settle } = setup();
    await open();
    held.add('names a').add('message a');
    forget();
    await settle(200);
    expect(page.shown).toEqual([]);
    await release('names a');
    expect(page.shown).toEqual([]);
  });

  it('waits for a slow commit in sight, then shows its names before its message', async () => {
    const { held, commitView, open, page, progress, pulls, ...rest } = setup();
    const { release, selection, settle } = rest;
    await open();
    held.add('names b').add('message b');
    selection.follow(subject(B), 'f#1');
    commitView.draw();
    await settle(100);
    expect([commitView.shown(), page.shown]).toMatchObject([{ key: A }, []]);
    await settle(80);
    expect(page.shown).toMatchObject([{ key: 'waiting', html: '' }]);
    expect(progress).toHaveBeenCalledTimes(1);
    await release('names b');
    expect(commitView.shown()).toMatchObject({ key: B, body: [] });
    pulls.traces.set(B, { isStored: false, circumstance: 'looking-up' });
    commitView.draw();
    expect(page.shown.at(-1)?.html).toContain('Looking up on GitHub');
    await release('message b');
    expect(page.shown.at(-1)?.html).toContain('Body of b');
    expect(page.shown).toHaveLength(4);
  });

  it('does not keep the first commit in sight while the cursor runs on', async () => {
    const { held, commitView, open, page, selection, settle } = setup();
    await open();
    for (const letter of ['b', 'c', 'd', 'e']) {
      held.add(`names ${letter}`);
      selection.follow(subject(letter.repeat(40)), 'f#1');
      commitView.draw();
      await settle(60);
    }
    expect(page.shown).toMatchObject([{ key: 'waiting' }]);
  });

  it('draws a pull request that comes while its message is read again', async () => {
    const { forget, held, commitView, open, page, pulls, settle } = setup();
    await open();
    held.add('message a');
    forget();
    await settle();
    pulls.traces.set(A, { isStored: false, circumstance: 'looking-up' });
    commitView.draw();
    const html = page.shown.at(-1)?.html;
    expect(html).toContain('Looking up on GitHub');
    expect(html).toContain('Body of a');
  });

  it('pins what is on the screen while another commit is read', async () => {
    const { held, commitView, open, release, selection, settle } = setup();
    await open();
    held.add('names b');
    selection.follow(subject(B), 'f#1');
    commitView.draw();
    commitView.pin(true);
    await release('names b');
    await settle(160);
    expect(commitView.shown()).toMatchObject({ key: A });
    commitView.pin(false);
    await settle();
    expect(commitView.shown()).toMatchObject({ key: B });
  });

  it('ends the read of files that nobody can see any more', async () => {
    const { commitView, open, page, selection, settle, started } = setup();
    await open();
    for (const commit of [B, A]) {
      selection.follow(subject(commit), 'f#1');
      commitView.draw();
    }
    await settle();
    const ended = () => started.map(({ aborted }) => aborted);
    expect(ended()).toEqual([true, true, false]);
    selection.follow({ kind: 'uncommitted' }, 'f#1');
    commitView.draw();
    expect(ended()).toEqual([true, true, true]);
    selection.follow(subject(A), 'f#1');
    commitView.draw();
    page.hide();
    expect(ended()).toEqual([true, true, true, true]);
    page.unhide();
    expect(ended()).toEqual([true, true, true, true, false]);
  });

  it('ends the progress when the blame ends behind a hidden view', async () => {
    const { settle, page, progress, selection, commitView, open } = setup();
    await open();
    selection.follow({ kind: 'running' }, 'f#1');
    commitView.draw();
    await settle();
    page.hide();
    selection.follow(subject(A), 'f#1');
    commitView.draw();
    await settle();
    await expect(progress.mock.results[0]?.value).resolves.toBeUndefined();
  });

  it('goes on in a view that opens before the last one is gone', async () => {
    const { page, commitView, selection, open, settle } = setup();
    await open();
    const next = fakeWebviewView();
    page.open(next.view);
    page.close();
    selection.follow(subject(B), 'f#1');
    commitView.draw();
    await settle();
    expect(next.shown).toContainEqual(expect.objectContaining({ key: B }));
  });

  it('shows progress and no words while the blame runs', async () => {
    const { settle, page, progress, selection, commitView, open } = setup();
    await open();
    selection.follow({ kind: 'running' }, 'f#1');
    commitView.draw();
    await settle();
    commitView.draw();
    await settle();
    expect(progress.mock.calls.map(([{ location }]) => location)).toEqual([
      { viewId: 'plumbline.commitDetails' },
    ]);
    expect(page.shown).toMatchObject([{ key: 'waiting', html: '' }]);
    commitView.dispose();
    await expect(progress.mock.results[0]?.value).resolves.toBeUndefined();
  });

  it('says that it is pinned, and lets its button follow', async () => {
    const { page, contexts, selection, commitView, open, settle } = setup();
    await open();
    const last = () => contexts.mock.calls.at(-1);
    const KEY = ['setContext', 'plumbline.commitDetailsPinned'];
    expect([page.view.description, last()]).toEqual([
      undefined,
      [...KEY, 'free'],
    ]);
    commitView.pin(true);
    await settle();
    expect([page.view.description, last()]).toEqual([
      'Pinned',
      [...KEY, 'pinned'],
    ]);
    commitView.pin(false);
    selection.follow({ kind: 'uncommitted' }, 'f#1');
    commitView.draw();
    await settle();
    expect(last()).toEqual([...KEY, undefined]);
  });

  it('may load the font alone, and stays the same page when another picture comes', async () => {
    const { page, pulls, commitView, open, settle } = setup();
    await open();
    const { localResourceRoots, ...rest } = page.view.webview
      .options as vscode.WebviewOptions;
    expect(localResourceRoots?.map(String)).toEqual([
      'file:///ext/dist/webview',
    ]);
    expect(rest).toEqual({ enableScripts: true });
    const before = page.view.webview.html;
    expect(before).toContain('img-src data:;');
    const shown = page.shown.length;
    pulls.pictures.set(A, 'data:image/png;base64,AAAA');
    commitView.draw();
    await settle();
    // A new page would forget what was opened and lose the focus.
    expect(page.view.webview.html).toBe(before);
    expect(page.shown.slice(shown)).toMatchObject([
      { html: expect.stringContaining('base64,AAAA') },
    ]);
  });
});
