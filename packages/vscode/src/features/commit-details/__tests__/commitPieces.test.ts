// filid:contract AC-commit-details-pieces
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import type { CommitFiles } from '@plumbline/core/tools/blame-engine/history';
import type { LensDependencies } from '#vscode/extension/types/lensDependencies';
import { createCommitPieces } from '../lib/view/createCommitPieces';
import type { CommitPiece } from '../types/commitPieces';
import { fileOf } from './helpers/facts';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const [A, B] = ['a'.repeat(40), 'b'.repeat(40)];
const OTHER = { ...WORKTREE, gitDir: '/other/.git' };
const VIEW = 'plumbline.commitPiece';
const ONE: CommitFiles = { files: [fileOf('added')], total: 1 };
const FAILED = { ok: false, error: { kind: 'cancelled' } } as const;

describe('a piece of Commit Details in another page', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const setUp = (history: Partial<LensDependencies['history']> = {}) => {
    const { deps } = fakeDependencies(A);
    const fake = fakePullRequests();
    const asked: string[] = [];
    const listed: ((files: CommitFiles | undefined) => void)[] = [];
    const urls = { calls: 0 };
    let version = 0;
    const all: LensDependencies = {
      ...deps,
      pullRequests: fake.pullRequests,
      readRepositoryUrls: async () => {
        urls.calls += 1;
        return [];
      },
      history: {
        ...deps.history,
        readBody: async (_wt, commit) => {
          asked.push(`message ${commit[0]}`);
          return { ok: true, value: `T\n\nBody of ${commit[0]} ${++version}` };
        },
        readFiles: (_wt, commit) => {
          asked.push(`files ${commit[0]}`);
          return new Promise((done) => {
            listed.push((value) => done(value ? { ok: true, value } : FAILED));
          });
        },
        ...history,
      },
    };
    const pieces = createCommitPieces(all);
    const heard: CommitPiece[] = [];
    return {
      ...{ deps: all, fake, pieces, asked, listed, heard, urls },
      open: (commit = A) =>
        pieces.open(WORKTREE, commit, (piece) => heard.push(piece)),
      pass: (ms = 0) => vi.advanceTimersByTimeAsync(ms),
    };
  };

  it('is told once its message is there, and again with its files', async () => {
    const { heard, listed, open, pass } = setUp();
    open();
    expect(heard).toEqual([]);
    await pass();
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatchObject({
      ...{ html: expect.stringContaining('Body of a'), areFilesRead: false },
    });
    listed[0]?.(ONE);
    await pass();
    expect(heard.slice(1)).toMatchObject([{ files: ONE, areFilesRead: true }]);
    expect(heard[1]?.html).toContain('1 added');
    expect(heard[1]?.html).toContain('data-act="copyCommitId"');
    // Whoever sees the piece is in the graph already.
    expect(heard[1]?.html).not.toContain('showInGraph');
  });

  it('says that git could not read the files, or the commit', async () => {
    const { heard, listed, open, pass } = setUp();
    open();
    listed[0]?.(undefined);
    await pass();
    expect(heard.at(-1)).toMatchObject({ areFilesRead: true });
    expect(heard.at(-1)).not.toHaveProperty('files');
    const other = setUp();
    vi.spyOn(other.deps.commits, 'read').mockResolvedValue(FAILED);
    other.open();
    await other.pass();
    expect(other.heard[0]?.html).toContain('class="note"');
    // It is tried again when something changed there, and not elsewhere.
    const { read } = other.deps.commits;
    other.pieces.forget(OTHER);
    expect(read).toHaveBeenCalledTimes(1);
    other.pieces.forget(WORKTREE);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('has its pull request looked up as the cursor line has, and told as it comes', async () => {
    const { fake, heard, open, pass } = setUp();
    const { dispose } = open();
    expect(fake.calls).toEqual([['watch', VIEW, A]]);
    expect(fake.authors.get(VIEW)).toEqual([A]);
    await pass();
    heard.length = 0;
    const say = (number: number) =>
      fake.traces.set(A, {
        ...{ isStored: true, grade: 'confirmed', number },
        pulls: [
          {
            number,
            url: `https://github.com/o/r/pull/${number}`,
          },
        ],
      });
    say(7);
    fake.changed(OTHER);
    await pass(500);
    expect(heard).toEqual([]);
    await pass(500);
    const get = vi.spyOn(fake.pullRequests, 'get');
    fake.changed(WORKTREE);
    await pass(500);
    const once = get.mock.calls.length;
    [1, 2, 3].forEach(() => fake.changed(WORKTREE));
    await pass(500);
    expect(heard).toHaveLength(1);
    // The pages of the remotes were read after the first one, which draws once more.
    expect(get.mock.calls.length).toBeLessThan(2 * once);
    expect(heard[0]?.html).toContain('#7');
    say(8);
    fake.changed(WORKTREE);
    dispose();
    await pass(500);
    expect(heard).toHaveLength(1);
    fake.changed(WORKTREE);
    await pass(500);
    expect(heard).toHaveLength(1);
    expect(fake.calls.at(-1)).toEqual(['unwatch', VIEW]);
    // The same when nothing was on its way.
    const second = open();
    await pass(500);
    heard.length = 0;
    second.dispose();
    say(9);
    fake.changed(WORKTREE);
    await pass(500);
    expect(heard).toEqual([]);
  });

  it('acts on the commit that is open, and on no other', async () => {
    const { fake, open, pass } = setUp();
    const first = open();
    await first.act('lookUp');
    await pass();
    await first.act('lookUp');
    // It names no commit at that place.
    await first.act('openNamedCommit', 3);
    const second = open(B);
    await pass();
    await first.act('lookUp');
    first.dispose();
    await second.act('lookUp');
    expect(fake.calls.filter(([name]) => name === 'ask')).toEqual([
      ...[
        ['ask', A],
        ['ask', B],
      ],
    ]);
    const { calls } = vi.mocked(vscode.commands.executeCommand).mock ?? {};
    expect(calls ?? []).toEqual([]);
  });

  it('hears no answer about a commit that another one took the place of', async () => {
    const { heard, open, pass } = setUp();
    open();
    open(B);
    await pass();
    expect(heard.map(({ html }) => /Body of (\w)/.exec(html)?.[1])).toEqual([
      'b',
    ]);
  });

  it('is read again when the repository changed, and shows what it has until then', async () => {
    const { asked, heard, listed, open, pass, pieces } = setUp();
    open();
    listed[0]?.(ONE);
    await pass();
    asked.length = 0;
    pieces.forget(OTHER);
    await pass(500);
    expect(asked).toEqual([]);
    heard.length = 0;
    pieces.forget(WORKTREE);
    await pass(500);
    expect(asked).toEqual(['message a', 'files a']);
    expect(heard).toMatchObject([
      { html: expect.stringContaining('Body of a 2'), files: ONE },
    ]);
    const same: CommitFiles = { ...ONE, parent: B };
    listed[1]?.(same);
    await pass(500);
    expect(heard.at(-1)?.files).toBe(same);
    pieces.dispose();
    pieces.forget(WORKTREE);
    await pass(500);
    expect(asked).toHaveLength(2);
  });

  it('asks again whose repositories the remotes name after a change of the hosts', async () => {
    const { fake, heard, open, pass, pieces, urls } = setUp();
    fake.traces.set(A, {
      ...{ isStored: true, grade: 'confirmed', number: 7 },
      repositoryUrl: 'https://github.com/o/r',
      pulls: [
        {
          number: 7,
          url: 'https://github.com/x/y/pull/7',
        },
      ],
    });
    open();
    await pass(500);
    expect(urls.calls).toBe(1);
    heard.length = 0;
    pieces.hostsChanged();
    await pass(500);
    // They are the same ones, so that nothing is told.
    expect([urls.calls, heard]).toEqual([2, []]);
  });
});
