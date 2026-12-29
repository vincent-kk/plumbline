// filid:contract AC-commit-details-history-rows
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import {
  growthOf,
  TOO_FAST,
} from '@plumbline/core/src/__tests__/helpers/growthOf';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import { createHistoryActs } from '../lib/history/createHistoryActs';
import type { HistoryView } from '../lib/history/createHistoryView';
import { historyItem } from '../lib/history/historyItem';
import { historyRow } from '../lib/history/historyRow';
import { openHistoryChange } from '../lib/history/openHistoryChange';
import type { HistoryChange } from '../types/history';
import { COMMIT, NOW } from './helpers/facts';
import {
  drawComparison,
  showComparison,
} from '#vscode/__tests__/helpers/drawnComparison';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const PARENT = 'c'.repeat(40);
const change = (more: Partial<HistoryChange> = {}): HistoryChange => ({
  commit: COMMIT,
  authorName: 'Ann Example',
  authorEmail: 'ann@example.invalid',
  authorTime: NOW - 3 * 86_400,
  summary: 'Measure the lean (#12)',
  path: 'src/a.ts',
  previous: { commit: PARENT, path: 'src/a.ts' },
  ...more,
});
const row = (more: Partial<HistoryChange> = {}, trace?: PullTrace) =>
  historyRow(change(more), trace, NOW, 'UTC');
const merged = {
  number: 12,
  url: 'https://github.com/o/r/pull/12',
  title: 'Lean from the bottom',
  state: 'merged' as const,
  at: NOW - 2 * 86_400,
};

describe('the row of a commit in a history', () => {
  it('has the number of its title first, and once', () => {
    expect(row()).toMatchObject({
      icon: 'git-commit',
      label: '#12 Measure the lean',
      age: '3d',
      detail: 'Ann Example',
    });
    expect(row().pullUrl).toBeUndefined();
    expect(row({ summary: 'Lean' }).label).toBe('Lean');
    expect(row({ summary: ' ' }).label).toBe(COMMIT.slice(0, 7));
  });

  it('has the state of a pull request that is known', () => {
    const trace = { ...GRADE_TRACES.confirmed, pulls: [merged] };
    expect(row({}, trace)).toMatchObject({
      icon: 'git-merge',
      color: 'plumbline.pullRequest.mergedForeground',
      label: '#12 Measure the lean',
      pullUrl: merged.url,
      spoken:
        '#12 Measure the lean, #12 merged 2 days ago, 3 days ago, Ann Example',
      tooltip: [
        'Measure the lean (#12)',
        '3 days ago (Dec 19, 2026) · Ann Example',
        'Lean from the bottom #12 merged 2 days ago',
      ].join('\n'),
    });
    const same = [{ ...merged, title: 'Measure the lean' }];
    expect(row({}, { ...trace, pulls: same })).toMatchObject({
      spoken:
        '#12 Measure the lean, merged 2 days ago, 3 days ago, Ann Example',
      tooltip: expect.stringMatching(/Ann Example\n#12 merged 2 days ago$/),
    });
    // The title names another one than GitHub, so its number stays where it was.
    const other = { ...trace, number: 15, pulls: [{ ...merged, number: 15 }] };
    expect(row({}, other).label).toBe('#15 Measure the lean (#12)');
  });

  it('tells where the file came from, not what git cannot tell apart', () => {
    const previous = { commit: PARENT, path: 'src/old.ts' };
    expect(row({ previous }).tooltip).toMatch(/\nfrom src\/old\.ts$/);
    expect(row({ previous, path: undefined }).tooltip).not.toContain('from');
  });

  it('takes no time for a long title, and cuts it', () => {
    const writing = (length: number) => {
      const summary = `a${' '.repeat(length)}b${'c'.repeat(length)} (#12)`;
      return () => row({ summary });
    };
    expect(growthOf(writing, 6_000)).toBeLessThan(TOO_FAST);
    const said = writing(50_000)();
    expect(said.label.length).toBe('#12 '.length + 2001);
    expect(said.tooltip.length).toBeLessThan(2100);
  });

  it('takes no number that GitHub would not write for one', () => {
    const trace = { ...GRADE_TRACES.confirmed, pulls: [merged] };
    expect(row({ summary: 'Lean (#012)' }, trace).label).toBe(
      '#12 Lean (#012)',
    );
  });

  it('shows what others wrote as one line that reads as it is', () => {
    const turn = String.fromCodePoint(0x202e);
    const text = `a${turn}\nb`;
    const said = row({
      authorName: text,
      summary: text,
      previous: { commit: PARENT, path: text },
    });
    expect([said.label, said.detail]).toEqual(['a b', 'a b']);
    expect(said.tooltip).not.toContain(turn);
    expect(said.tooltip.split('\n')).toHaveLength(3);
  });
});

describe('the age before the title of a row', () => {
  it('is short, so that a narrow list cuts none of it', () => {
    const [HOUR, DAY] = [3600, 86_400];
    const ages = [0, 59, 60, HOUR, DAY, 2 * DAY, 29 * DAY, 30 * DAY, 800 * DAY];
    expect(ages.map((age) => row({ authorTime: NOW - age }).age)).toEqual([
      ...['now', 'now', '1m', '1h', '1d', '2d', '29d', '1mo', '2y'],
    ]);
    const [node] = [
      { kind: 'change', commit: COMMIT, view: 'file', change: change() },
    ] as const;
    const item = historyItem(node, row(), 'open');
    expect(item).toMatchObject({
      ...{ label: '3d  #12 Measure the lean', description: 'Ann Example' },
      // Whoever hears it has room for all of it.
      accessibilityInformation: {
        label: '#12 Measure the lean, 3 days ago, Ann Example',
      },
    });
  });
});

describe('what a row opens', () => {
  afterEach(() => vi.restoreAllMocks());

  const open = async (more: Partial<HistoryChange>) => {
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const told = vi.spyOn(vscode.window, 'showInformationMessage');
    const opened = vi.spyOn(vscode.workspace, 'openTextDocument');
    const { deps } = fakeDependencies(COMMIT);
    await openHistoryChange(deps, WORKTREE, change(more));
    const [command, left, right, title, options] = run.mock.calls[0] ?? [];
    return {
      ...{ command, left: String(left), right: String(right), title, options },
      paths: [left, right].map(
        (side) => (side as vscode.Uri | undefined)?.path,
      ),
      told: told.mock.calls.length,
      document: String(opened.mock.calls[0]?.[0]),
    };
  };
  const hex = (path: string) => Buffer.from(path).toString('hex');

  it('is the file in the commit beside the one before, under the path of each', async () => {
    const previous = { commit: PARENT, path: 'src/old.ts' };
    const said = await open({ previous, line: 7 });
    expect(said).toMatchObject({
      command: 'vscode.diff',
      title: 'src/a.ts (ccccccc ↔ b2b2b2b)',
      options: { selection: { start: { line: 6 } } },
      told: 0,
    });
    expect(said.left).toContain(hex('src/old.ts'));
    expect(said.left).toContain(PARENT);
    expect(said.right).toContain(hex('src/a.ts'));
    // A commit in the path would make every file look renamed.
    expect(said.paths).toEqual(['/repo/src/old.ts', '/repo/src/a.ts']);
  });

  it('has an empty side where the file was not', async () => {
    expect(await open({ previous: undefined })).toMatchObject({
      title: 'src/a.ts (empty ↔ b2b2b2b)',
      told: 0,
    });
    expect(await open({ path: undefined })).toMatchObject({
      title: 'src/a.ts (ccccccc ↔ empty)',
    });
  });

  it('has a title that reads as it is', async () => {
    const turn = String.fromCodePoint(0x202e);
    expect((await open({ path: `a${turn}b` })).title).toMatch(/^ab \(/);
  });

  it('says at the end of a shallow clone that more is not known', async () => {
    const end = { previous: undefined, parentIsMissing: true as const };
    expect((await open(end)).told).toBe(1);
  });

  it('is the page of its pull request, of which the tracer hears, and its commit in the graph', async () => {
    vi.spyOn(vscode.env, 'openExternal');
    const { pullRequests, traces, calls } = fakePullRequests();
    const { deps } = fakeDependencies(COMMIT);
    const pullUrl = merged.url;
    const found = { worktree: WORKTREE, change: change(), pullUrl };
    const view = { find: () => found } as unknown as HistoryView;
    const shown: unknown[] = [];
    const { openPull, showInGraph } = createHistoryActs(
      {
        ...{ ...deps, pullRequests },
        showInGraph: (...asked) => void shown.push(asked),
      },
      [view],
      () => undefined,
    );
    traces.set(COMMIT, GRADE_TRACES.open);
    await openPull({});
    expect(calls).toEqual([['reopened', COMMIT]]);
    await showInGraph({});
    expect(shown).toEqual([[WORKTREE, COMMIT]]);
  });

  it('is by the button of the row the whole commit, at the line of the history', async () => {
    const { deps } = fakeDependencies(COMMIT);
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const readFiles = async () => {
      const ids = { oldId: PARENT, newId: COMMIT };
      const modes = { oldMode: '100644', newMode: '100644' };
      const files = ['a', 'src/a.ts'].map((path) => ({
        ...{ status: 'modified' as const, path, ...ids, ...modes },
      }));
      return { ok: true, value: { parent: PARENT, files, total: 2 } } as const;
    };
    const found = { worktree: WORKTREE, change: change({ line: 7 }) };
    const view = { find: () => found } as unknown as HistoryView;
    const chosen = vi.fn();
    const { openCommit } = createHistoryActs(
      { ...deps, history: { ...deps.history, readFiles } },
      [view],
      chosen,
    );
    showComparison(`${COMMIT.slice(0, 7)} ${COMMIT.slice(0, 4)}`);
    await openCommit({});
    await drawComparison(run);
    const place = { path: 'src/a.ts', line: 7 };
    expect(chosen).toHaveBeenCalledWith(expect.objectContaining({ place }));
    expect(run.mock.calls[1]?.[1]).toMatchObject({
      reveal: {
        modifiedUri: { path: '/repo/src/a.ts' },
        range: { startLineNumber: 7 },
      },
    });
  });

  it('is the whole commit where git named no path', async () => {
    const said = await open({ path: undefined, previous: undefined });
    expect(said.command).toBeUndefined();
    expect(said.document).toContain(COMMIT);
  });
});
