// filid:contract AC-extension-review
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  resetHost,
  showEditors,
  workspace,
} from '#vscode/__tests__/helpers/fakeVscode';
import type { GitRunner } from '@plumbline/core/tools/git';
import type { OpenedPull, PullSummary } from '@plumbline/core/tools/github';
import type { PullDiff } from '@plumbline/core/features/pull-request/diff';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { createReview } from '../lib/review/createReview';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const seen = vi.hoisted(() => {
  const commit = 'a'.repeat(40);
  const facts = {
    ...{ number: 7, title: 'Work', state: 'open' as const, head: commit },
    ...{ base: { name: 'main', commit }, files: 0, additions: 0 },
    deletions: 0,
  };
  return { facts, rules: [] as (readonly string[])[] };
});
vi.mock('@plumbline/core/tools/github', async (original) => ({
  ...(await original<object>()),
  // Each worktree has one remote, whose owner is named like its folder.
  readCandidates: async (_runner: unknown, { root }: RepoWorktree) => {
    const owner = path.basename(root);
    const one = {
      remote: 'origin',
      repository: { host: 'github.com', kind: 'github', owner, repo: 'r' },
    };
    const choice = { kind: 'chosen', ...one, sameAsOrigin: true };
    return { ok: true, value: { candidates: [one], choice } };
  },
}));
vi.mock('@plumbline/core/features/pull-request/diff', () => ({
  createCommentJudge: () => ({ dispose: () => undefined }),
  createCompilerThread: () => undefined,
  toCommentSyntax: () => ({ wrong: [] }),
  listCommits: async () => ({ ok: true, value: [] }),
  openPullDiff: async (): Promise<{ ok: true; value: PullDiff }> => ({
    ok: true,
    value: { facts: seen.facts, base: seen.facts.head, files: [] },
  }),
  visibleFiles: async (
    _runner: unknown,
    _wt: unknown,
    { files }: PullDiff,
    rules: readonly string[],
  ) => {
    seen.rules.push(rules);
    return { ok: true, value: files };
  },
}));

const ALL = { kind: 'list', whose: 'all', state: 'open' } as const;
const OPENED: OpenedPull = {
  ...{ facts: seen.facts, id: 'PR_7', viewer: 'me', isMine: false },
  ...{ branch: 'work', isFromFork: false, isBranchGone: false },
  ...{ updatedAt: 0, commits: 0, bodyHtml: '', missing: [] },
  ...{ viewed: new Map(), threads: [] },
};
const worktreeOf = (root: string): RepoWorktree => ({
  root,
  gitDir: `${root}/.git`,
  commonDir: `${root}/.git`,
  partialClone: false,
});
const DIFF = {
  document: {
    uri: vscode.Uri.from({ scheme: 'plumbline-revision', path: '/b.txt' }),
  },
};

describe('the reviewer in a window with the folders plain, aaa and bbb', () => {
  let parent: string;
  const at = (name: string) => path.join(parent, name);
  const fileIn = (file: string) => ({
    document: { uri: vscode.Uri.file(at(file)) },
  });
  beforeEach(() => {
    parent = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-review-'));
    seen.rules.length = 0;
    workspace.workspaceFolders = ['plain', 'aaa', 'bbb'].map((name) => {
      fs.mkdirSync(at(name));
      return { uri: vscode.Uri.file(at(name)) };
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
    fs.rmSync(parent, { recursive: true, force: true });
  });

  const setup = (version: Awaited<ReturnType<GitRunner['version']>>) => {
    const asked: string[] = [];
    const pulls: PullSummary[] = [
      { number: 7, title: 'Work', updatedAt: 0, author: 'ann' },
    ];
    const page = async (name: string, { owner }: { owner: string }) => {
      asked.push(`${name} ${owner}`);
      return { ok: true as const, value: { pulls, viewer: 'me' } };
    };
    const unused = () => Promise.reject(new Error('not used here'));
    const review = createReview({
      compilerFile: '/none/comments.js',
      unsentFolder: at('unsent'),
      log: () => undefined,
      runner: {
        version: async () => version,
        run: unused,
        runPathFiltered: unused,
        stream: () => {
          throw new Error('not used here');
        },
      },
      locator: {
        locate: async (file) => {
          const root = path.dirname(file);
          if (!fs.existsSync(root)) {
            const error = { kind: 'spawn-failed' as const, code: 'ENOENT' };
            return { ok: false, error };
          }
          const isRepository = path.basename(root) !== 'plain';
          const found = { worktree: worktreeOf(root), path: Buffer.from('x') };
          return { ok: true, value: isRepository ? found : undefined };
        },
      },
      client: {
        pulls: (repository, { whose }) => page(whose, repository),
        openedPull: async () => ({ ok: true, value: OPENED }),
        pullMarks: async () => ({ ok: true, value: new Map() }),
        morePull: unused,
        openWriting: unused,
      },
      worktrees: async () =>
        ['aaa', 'bbb', 'linked'].map(at).filter(fs.existsSync).map(worktreeOf),
      ...{ filesView: () => ({ isList: false, isCompact: false }) },
      ...{ keepFilesView: () => undefined, signIn: async () => undefined },
      checkout: {
        ...{ read: async () => ({ ok: true, value: undefined }) },
        ...{ watch: () => ({ dispose: () => undefined }), go: unused },
        ...{ before: () => undefined, keepBefore: () => undefined },
        has: async () => false,
      },
      folder: () => vscode.Uri.file('/none'),
      hosts: () => ({ enterpriseHosts: [], sshHostAliases: {} }),
      nowSeconds: () => 0,
    });
    return { review, asked };
  };
  const GOOD = { ok: true, value: '2.56.1' } as const;

  it('asks for the repository of the file in front, else of the first folder with one', async () => {
    const first = setup(GOOD);
    await first.review.hear(ALL);
    expect(first.asked).toEqual(['all aaa']);
    showEditors([fileIn('bbb/b.txt')]);
    const { review, asked } = setup(GOOD);
    await review.hear({ ...ALL, whose: 'requested' });
    expect(asked).toEqual(['requested bbb']);
  });

  it('stays with the repository it lists, whatever is in front', async () => {
    const { review, asked } = setup(GOOD);
    showEditors([fileIn('bbb/b.txt')]);
    await review.hear(ALL);
    showEditors([DIFF]);
    await review.hear(ALL);
    showEditors([]);
    await review.hear(ALL);
    showEditors([fileIn('aaa/a.txt')]);
    await review.hear(ALL);
    expect(asked).toEqual(['all bbb', 'all bbb', 'all bbb', 'all bbb']);
  });

  it('stays with the repository of a line whose pull request was opened', async () => {
    const { review, asked } = setup(GOOD);
    const url = 'https://github.com/bbb/r/pull/7';
    await review.openPage(worktreeOf(at('bbb')), url);
    showEditors([DIFF]);
    await review.hear(ALL);
    expect(asked).toEqual(['all bbb']);
  });

  it('stays with the repository of a pull request whose row was pressed last', async () => {
    const { review, asked } = setup(GOOD);
    showEditors([fileIn('bbb/b.txt')]);
    await review.hear(ALL);
    const url = 'https://github.com/aaa/r/pull/7';
    await review.openPage(worktreeOf(at('aaa')), url);
    await review.hear({ kind: 'start', number: 7 });
    showEditors([DIFF]);
    await review.hear(ALL);
    expect(asked).toEqual(['all bbb', 'all bbb']);
  });

  it('looks in the folders again once the worktree it found last is deleted', async () => {
    const { review, asked } = setup(GOOD);
    fs.mkdirSync(at('linked'));
    showEditors([fileIn('linked/b.txt')]);
    await review.hear(ALL);
    fs.rmSync(at('linked'), { recursive: true });
    showEditors([DIFF]);
    await review.hear(ALL);
    expect(asked).toEqual(['all linked', 'all aaa']);
  });

  it("uses the filters of its worktree's folder", async () => {
    const read = vi.spyOn(workspace, 'getConfiguration');
    read.mockImplementation((_section, scope) => ({
      get: () => ({ Mine: { exclude: [`of ${String(scope?.path)}`] } }),
    }));
    const { review } = setup(GOOD);
    showEditors([fileIn('bbb/b.txt')]);
    await review.hear(ALL);
    await review.hear({ kind: 'start', number: 7 });
    await review.hear({ kind: 'hide', name: 'Mine', isOn: true });
    expect(seen.rules).toEqual([[`of ${at('bbb')}`]]);
  });

  it('asks nothing without a usable git', async () => {
    const { review, asked } = setup({
      ok: false,
      error: { kind: 'git-missing' },
    });
    await review.hear(ALL);
    expect(asked).toEqual([]);
  });
});
