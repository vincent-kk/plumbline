// filid:contract AC-commit-details-remotes
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import { createCommitReads } from '#vscode/tools/commit-facts/lib/reads/createCommitReads';
import { createFileReads } from '../lib/reads/createFileReads';
import { createRemotePages } from '../lib/reads/createRemotePages';
import { createSelection } from '../lib/selection/createSelection';
import { createCommitView } from '../lib/view/createCommitView';
import { fakeWebviewView } from './helpers/fakeWebviewView';
import { COMMIT } from './helpers/facts';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const UPSTREAM = 'https://github.com/up/r';

describe('the pages of the remotes', () => {
  afterEach(() => vi.restoreAllMocks());

  it('are read once for a worktree, and again after a change or a failure', async () => {
    const answers: (string[] | undefined)[] = [undefined, [UPSTREAM], []];
    const readRepositoryUrls = vi.fn(async () => answers.shift());
    const pages = createRemotePages({ readRepositoryUrls });
    expect(await pages.of(WORKTREE)).toEqual([]);
    const both = [pages.of(WORKTREE), pages.of(WORKTREE)];
    expect(await Promise.all(both)).toEqual([[UPSTREAM], [UPSTREAM]]);
    pages.forget({ ...WORKTREE, gitDir: '/other' });
    expect(await pages.of(WORKTREE)).toEqual([UPSTREAM]);
    pages.forget(WORKTREE);
    expect(await pages.of(WORKTREE)).toEqual([]);
    expect(readRepositoryUrls).toHaveBeenCalledTimes(3);
  });

  it('give a pull request of the upstream its button, and are not read for another', async () => {
    const page = fakeWebviewView();
    const pulls = fakePullRequests();
    const remotes = [UPSTREAM];
    const readRepositoryUrls = vi.fn(async () => [...remotes]);
    const all = {
      ...fakeDependencies(COMMIT).deps,
      webviewFolder: vscode.Uri.file('/ext/dist/webview'),
      pullRequests: pulls.pullRequests,
      readRepositoryUrls,
    };
    const selection = createSelection();
    selection.follow(
      { kind: 'commit', worktree: WORKTREE, commit: COMMIT },
      'f#1',
    );
    const commitView = createCommitView(
      all,
      createCommitReads(all),
      createFileReads(all),
      selection,
      () => commitView.draw(),
    );
    const reviewed = () => {
      const model = commitView.shown();
      return model.kind === 'commit' && model.pulls.map((one) => one.canReview);
    };
    const { confirmed } = GRADE_TRACES;
    const pull = { title: 'T' };
    const own = {
      ...pull,
      number: 1,
      url: `${confirmed.repositoryUrl}/pull/1`,
    };
    pulls.traces.set(COMMIT, { ...confirmed, pulls: [own] });
    page.open();
    await expect.poll(reviewed).toEqual([true]);
    expect(readRepositoryUrls).not.toHaveBeenCalled();
    const others = ['up', 'stranger'].map((owner, at) => ({
      ...{ ...pull, number: at + 2 },
      url: `https://github.com/${owner}/r/pull/${at + 2}`,
    }));
    pulls.traces.set(COMMIT, { ...confirmed, pulls: [own, ...others] });
    commitView.draw();
    expect(reviewed()).toEqual([true, false, false]);
    await expect.poll(reviewed).toEqual([true, true, false]);
    commitView.draw();
    expect(readRepositoryUrls).toHaveBeenCalledTimes(1);
    // The user took the remote away; the button stays until that is known.
    remotes.length = 0;
    commitView.forget(WORKTREE);
    expect(reviewed()).toEqual([true, true, false]);
    await expect.poll(reviewed).toEqual([true, false, false]);
    // It is asked for again as well where every button was there.
    pulls.traces.set(COMMIT, { ...confirmed, pulls: [own, others[0]!] });
    remotes.push(UPSTREAM);
    commitView.forget(WORKTREE);
    await expect.poll(reviewed).toEqual([true, true]);
    remotes.length = 0;
    commitView.forget(WORKTREE);
    await expect.poll(reviewed).toEqual([true, false]);
    // A setting may say of another address that it is GitHub.
    remotes.push(UPSTREAM);
    commitView.hostsChanged();
    await expect.poll(reviewed).toEqual([true, true]);
    commitView.dispose();
  });
});
