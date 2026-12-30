// filid:contract AC-blame-view-links
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { BlameAnswer } from '@plumbline/tools/blame-engine';
import { createBlameAlone } from './helpers/createBlameAlone';
import {
  answerOf,
  fakeDependencies,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import { resetHost, showEditors } from '#vscode/__tests__/helpers/fakeVscode';
import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const OLD = 'b'.repeat(40);
const URI = 'file:///repo/a.txt';
/** What a card adds to its links on line 1. */
const OF_CARD = { line: 0, commit: HEAD };
/** Line 1 of `HEAD`, line 2 of `OLD`. */
const TWO = {
  ...answerOf(HEAD, 2),
  blame: {
    lineCount: 2,
    groups: [HEAD, OLD].map((commit, i) => ({
      commit,
      origLine: 1,
      finalLine: i + 1,
      count: 1,
      previousCommit: 'c'.repeat(40),
    })),
  },
};

describe('a link', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  /** Lenses over a blamed file with the cursor on line 1, and what each command did. */
  const setup = async (isAnswered = true, cut: readonly string[] = []) => {
    const fake = fakeDependencies(HEAD);
    const pulls = fakePullRequests();
    for (const [commit, url] of [
      [HEAD, 'https://x/a'],
      [OLD, 'https://x/b'],
    ] as const) {
      const repositoryUrl = 'https://x/r';
      pulls.traces.set(commit, {
        ...GRADE_TRACES.confirmed,
        url,
        repositoryUrl,
      });
    }
    const document = new FakeDocument('/repo/a.txt', '1\n2\n');
    showEditors([new FakeEditor(document)]);
    const did: string[] = [];
    vi.spyOn(vscode.workspace, 'openTextDocument').mockImplementation(
      async (uri) => {
        const id = /[0-9a-f]{40}/.exec(decodeURIComponent(String(uri)))?.[0];
        did.push(`commit ${id?.[0]}`);
        return document;
      },
    );
    vi.spyOn(vscode.commands, 'executeCommand').mockImplementation(
      async (command, left, right, title) => {
        if (command === 'vscode.open') {
          expect(String(left)).toContain('/a.txt');
          did.push(`file ${title}`);
          return;
        }
        const id = /[0-9a-f]{40}/.exec(decodeURIComponent(String(right)))?.[0];
        did.push(`${command} ${id?.[0]}`);
      },
    );
    vi.spyOn(vscode.env, 'openExternal').mockImplementation(async (uri) => {
      did.push(`page ${String(uri).replace(/(.)\1{39}$/, '$1')}`);
      return true;
    });
    vi.spyOn(vscode.env.clipboard, 'writeText').mockImplementation(
      async (text) => {
        did.push(`copy ${text.length === 40 ? `id ${text[0]}` : text}`);
      },
    );
    const blame = createBlameAlone({
      ...fake.deps,
      pullRequests: pulls.pullRequests,
      readCutCommits: async () => new Set(cut),
      showInGraph: ({ root }, commit) =>
        void did.push(`graph ${root} ${commit[0]}`),
    });
    await vi.advanceTimersByTimeAsync(0);
    if (isAnswered) {
      fake.calls[0]?.answer(TWO);
    }
    await vi.advanceTimersByTimeAsync(0);
    /** Runs the commands on commits with the same argument. */
    const run = async (args?: unknown) => {
      did.length = 0;
      pulls.calls.length = 0;
      await blame.openCommit(args);
      await blame.copyCommitId(args);
      await blame.openCommitOnGithub(args);
      await blame.showCommitInGraph(args);
      await blame.openFileAtCommit(args);
      await blame.openPreviousChange(args);
      await blame.openPullRequest(args);
      await blame.copyPullRequestLink(args);
      blame.lookUpPullRequest(args);
      const asked = pulls.calls.filter(([name]) => name === 'ask');
      return [...did, ...asked.map(([, id]) => `ask ${String(id)[0]}`)];
    };
    return {
      blame,
      did,
      document,
      run,
      traces: pulls.traces,
      answer: (value: BlameAnswer) => fake.calls[0]?.answer(value),
    };
  };
  /** What acts on the commit of a link, whatever became of its line. */
  const own = (commit: string) => [
    `commit ${commit}`,
    `copy id ${commit}`,
    `page https://x/r/commit/${commit}`,
    `graph /repo ${commit}`,
  ];
  const all = (commit: string) => [
    ...own(commit),
    `file a.txt (${commit.repeat(7)})`,
    `vscode.diff ${commit}`,
    `page https://x/${commit}`,
    `copy https://x/${commit}`,
    `ask ${commit}`,
  ];

  it('acts on its own line and commit, not on those of the cursor', async () => {
    const { blame, run } = await setup();
    expect(await run({ uri: URI, line: 1, commit: OLD })).toEqual(all('b'));
    expect(await run({ uri: URI, line: 1 })).toEqual(all('b'));
    expect(await run()).toEqual(all('a'));
    blame.dispose();
  });

  it('gives its pull request with the worktree of its file', async () => {
    const { blame } = await setup();
    expect(blame.findPullRequest()).toMatchObject({
      worktree: { root: '/repo' },
      url: 'https://x/a',
    });
  });

  it.each([
    ['says so for the line of the cursor', [HEAD], undefined, 3],
    ['says nothing of another commit', [OLD], undefined, 0],
    ['says so for a line that no card told of', [HEAD], { line: 0 }, 3],
    ['says nothing for a card, which has', [HEAD], OF_CARD, 0],
  ])(
    'to a pull request %s where a shallow clone ends at its commit, and acts',
    async (_name, cut, link, times) => {
      const { blame, did } = await setup(true, cut);
      const told = vi.spyOn(vscode.window, 'showInformationMessage');
      const args = link && { uri: URI, ...link };
      did.length = 0;
      await blame.openPullRequest(args);
      await blame.copyPullRequestLink(args);
      expect(blame.findPullRequest(args)?.url).toBe('https://x/a');
      expect(did).toEqual(['page https://x/a', 'copy https://x/a']);
      expect(told.mock.calls).toEqual(
        Array(times).fill([
          'This clone ends at the commit of this line, so the line can be older than this pull request.',
        ]),
      );
      blame.dispose();
    },
  );

  it('acts on its commit and only tells the user once the line has another', async () => {
    const { blame, run } = await setup();
    const told = vi.spyOn(vscode.window, 'showInformationMessage');
    // The line had `OLD` when the hover was shown.
    for (const line of [0, 9]) {
      told.mockClear();
      expect(await run({ uri: URI, line, commit: OLD })).toEqual(own('b'));
      expect(told.mock.calls).toEqual([
        ...Array(5).fill(['This line has changed since the link was shown.']),
      ]);
    }
    blame.dispose();
  });

  it('does not call a line changed while its commit is unknown', async () => {
    const { blame } = await setup(false);
    const told = vi.spyOn(vscode.window, 'showInformationMessage');
    const link = { uri: URI, line: 0, commit: OLD };
    await blame.openPreviousChange(link);
    blame.lookUpPullRequest(link);
    await blame.openPullRequest(link);
    await blame.copyPullRequestLink(link);
    // The reviewer asks for that of the cursor line.
    expect(blame.findPullRequest()).toBeUndefined();
    expect(told.mock.calls).toEqual(
      Array(5).fill(['Not possible now: Loading blame']),
    );
    blame.dispose();
  });

  it('does nothing in place of the cursor line when it is malformed', async () => {
    const { blame, run } = await setup();
    for (const args of [
      { uri: URI },
      { uri: 7, line: 0 },
      { uri: URI, line: -1 },
      { uri: URI, line: 0.5 },
      { uri: URI, line: '0' },
      { uri: URI, line: 0, commit: 7 },
      { uri: URI, commit: 'HEAD' },
      { uri: 'file:///repo/b.txt', line: 0 },
      { uri: 'file:///repo/b.txt', line: 0, commit: HEAD },
      { uri: 'file:///repo/b.txt', commit: OLD },
    ]) {
      expect(await run(args), JSON.stringify(args)).toEqual([]);
    }
    for (const args of [null, 'x', {}, [URI]]) {
      expect(await run(args), JSON.stringify(args)).toEqual(all('a'));
    }
    blame.dispose();
  });

  it('says why there is nothing to do for a line without a commit or a repository', async () => {
    const { blame } = await setup();
    const told = vi.spyOn(vscode.window, 'showInformationMessage');
    const copied = vi.spyOn(vscode.window, 'setStatusBarMessage');
    const { git, none } = { git: '0'.repeat(40), none: { uri: URI, line: 0 } };
    blame.dispose();
    const bare = await setup(false);
    bare.answer({
      ...TWO,
      blame: {
        lineCount: 2,
        groups: [{ commit: git, origLine: 1, finalLine: 1, count: 2 }],
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    await bare.blame.copyCommitId(none);
    await bare.blame.openCommitOnGithub(none);
    await bare.blame.openFileAtCommit(none);
    await bare.blame.showCommitInGraph(none);
    expect(told.mock.calls).toEqual(
      Array(4).fill(['This line is not committed yet.']),
    );
    // A link cannot make a commit of what stands for none.
    await bare.blame.copyCommitId({ ...none, commit: git });
    expect(told).toHaveBeenCalledTimes(5);
    expect(copied).not.toHaveBeenCalled();
    told.mockClear();
    bare.blame.dispose();
    const local = await setup();
    local.traces.clear();
    await local.blame.openCommitOnGithub(none);
    expect(told.mock.calls).toEqual([
      ['No GitHub repository is known for this line.'],
    ]);
    local.blame.dispose();
  });

  it('does nothing once its document is closed', async () => {
    const { blame, document, run } = await setup();
    const told = vi.spyOn(vscode.window, 'showInformationMessage');
    const other = new FakeDocument('/repo/b.txt', '1\n');
    showEditors([new FakeEditor(other)]);
    await document.close();
    for (const args of [
      { uri: URI, commit: OLD },
      { uri: URI, line: 1, commit: OLD },
      { uri: URI, line: 1 },
    ]) {
      expect(await run(args)).toEqual([]);
    }
    // Only that there is no pull request, which is so.
    expect(new Set(told.mock.calls.map(([text]) => text))).toEqual(
      new Set(['No pull request link is known for this line.']),
    );
    blame.dispose();
  });
});
