// filid:contract AC-commit-details-messages
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { fakeDependencies } from '#vscode/__tests__/helpers/fakeDependencies';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import { detailsModel } from '../lib/model/detailsModel';
import { readPageMessage } from '../lib/view/readPageMessage';
import { runAct } from '../lib/view/runAct';
import { ACTS } from '../piece/constants/acts';
import type { ActName } from '../types/pageMessage';
import { COMMIT, factsOf, NOW } from './helpers/facts';
import {
  drawComparison,
  showComparison,
} from '#vscode/__tests__/helpers/drawnComparison';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const NAMED = 'a'.repeat(40);

describe('what the page may ask for', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is an act of the list, with a key and a whole number', () => {
    expect(readPageMessage({ kind: 'ready', more: 1 })).toEqual({
      kind: 'ready',
    });
    for (const name of ACTS) {
      const act = { kind: 'act', name, key: 'k', at: 0 };
      expect(readPageMessage({ ...act, command: 'x' })).toEqual(act);
    }
    const act = { kind: 'act', name: 'signIn', key: 'k' };
    for (const wrong of [
      undefined,
      null,
      'ready',
      {},
      { ...act, kind: 'run' },
      { ...act, name: 'plumbline.commit.open' },
      { ...act, name: ['signIn'] },
      { ...act, key: 7 },
      { ...act, at: '0' },
      { ...act, at: 0.5 },
    ]) {
      expect(readPageMessage(wrong)).toBeUndefined();
    }
  });

  /** Asks for an act on the shown commit and gives what was done. */
  const ask = async (
    name: ActName,
    more: { key?: string; at?: number } = {},
  ) => {
    const { deps } = fakeDependencies(COMMIT);
    const pulls = fakePullRequests();
    const done: string[] = [];
    const facts = factsOf({
      message: 'T\n\nSince aaaaaaa',
      commits: new Map([['aaaaaaa', NAMED]]),
    });
    pulls.traces.set(COMMIT, {
      isStored: false,
      repositoryUrl: 'https://github.com/o/r',
    });
    vi.spyOn(vscode.workspace, 'openTextDocument').mockImplementation(
      async (uri) => {
        done.push(`open ${String(uri).slice(-90)}`);
        return undefined as never;
      },
    );
    vi.spyOn(vscode.env.clipboard, 'writeText').mockImplementation(
      async (text) => void done.push(`copy ${text}`),
    );
    vi.spyOn(vscode.env, 'openExternal').mockImplementation(async (uri) => {
      done.push(`browse ${String(uri)}`);
      return true;
    });
    vi.spyOn(vscode.commands, 'executeCommand').mockImplementation(
      async (command) => void done.push(`run ${command}`),
    );
    await runAct(
      {
        ...{ ...deps, pullRequests: pulls.pullRequests },
        showInGraph: ({ root }, commit) =>
          void done.push(`graph ${root} ${commit}`),
      },
      { subject: facts.subject, model: detailsModel(facts, NOW) },
      { kind: 'act', name, key: COMMIT, ...more },
    );
    const asked = pulls.calls.filter(([kind]) => kind === 'ask');
    return [...done, ...asked.map((call) => call.join(' '))];
  };

  it('acts on the commit that the host shows', async () => {
    expect(await ask('openCommit')).toEqual([
      expect.stringContaining(`"commit":"${COMMIT}"`),
    ]);
    expect(await ask('copyCommitId')).toEqual([`copy ${COMMIT}`]);
    expect(await ask('openCommitOnGithub')).toEqual([
      `browse https://github.com/o/r/commit/${COMMIT}`,
    ]);
    expect(await ask('showInGraph')).toEqual([`graph /repo ${COMMIT}`]);
    expect(await ask('signIn')).toEqual(['run signIn']);
    expect(await ask('lookUp')).toEqual([`ask ${COMMIT}`]);
  });

  it('opens the commit at the line that it is shown for', async () => {
    const { deps } = fakeDependencies(COMMIT);
    const facts = factsOf({ message: 'T' });
    const ids = { oldId: NAMED, newId: COMMIT };
    const modes = { oldMode: '100644', newMode: '100644' };
    const files = ['a', 'b'].map((path) => ({
      ...{ status: 'modified' as const, path, ...ids, ...modes },
    }));
    const readFiles = async () =>
      ({ ok: true, value: { parent: NAMED, files, total: 2 } }) as const;
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    showComparison(`${COMMIT.slice(0, 7)} ${COMMIT.slice(0, 4)}`);
    await runAct(
      { ...deps, history: { ...deps.history, readFiles } },
      {
        subject: { ...facts.subject, place: { path: 'b', line: 3 } },
        model: detailsModel(facts, NOW),
      },
      { kind: 'act', name: 'openCommit', key: COMMIT },
    );
    await drawComparison(run);
    expect(run.mock.calls[1]?.[1]).toMatchObject({
      reveal: {
        modifiedUri: { path: '/repo/b' },
        range: { startLineNumber: 3 },
      },
    });
  });

  it('opens only a commit that the message names', async () => {
    expect(await ask('openNamedCommit', { at: 0 })).toEqual([
      expect.stringContaining(`"commit":"${NAMED}"`),
    ]);
    expect(await ask('openNamedCommit', { at: 1 })).toEqual([]);
    expect(await ask('openNamedCommit')).toEqual([]);
  });

  it('gives the reviewer only a pull request it can open', async () => {
    const page = 'https://github.com/o/R/pull/';
    const pull = { title: 'T' };
    const pulls = [
      { ...pull, number: 1, url: `${page}1` },
      { ...pull, number: 2, url: 'https://github.com/other/r/pull/2' },
    ];
    const trace = {
      ...{ isStored: false, pulls },
      // GitHub gives the letters of a name as they were registered, a remote as they were typed.
      repositoryUrl: 'https://github.com/O/r',
    };
    const facts = factsOf({ trace });
    const model = detailsModel(facts, NOW);
    expect(model.pulls.map(({ canReview }) => canReview)).toEqual([
      true,
      false,
    ]);
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const { deps } = fakeDependencies(COMMIT);
    for (const at of [0, 1, 2]) {
      const act = { kind: 'act', name: 'reviewPull', key: COMMIT, at } as const;
      await runAct(deps, { subject: facts.subject, model }, act);
    }
    const { worktree } = facts.subject;
    expect(run.mock.calls).toEqual([
      ['reviewPull', { worktree, url: `${page}1` }],
    ]);
  });

  it('is not heard when it speaks of another commit, or of none', async () => {
    expect(await ask('copyCommitId', { key: NAMED })).toEqual([]);
    const copied = vi.spyOn(vscode.env.clipboard, 'writeText');
    await runAct(
      fakeDependencies(COMMIT).deps,
      { subject: { kind: 'none' }, model: { kind: 'empty' } },
      { kind: 'act', name: 'copyCommitId', key: 'empty' },
    );
    expect(copied).not.toHaveBeenCalled();
  });
});
