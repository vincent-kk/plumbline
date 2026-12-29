// filid:contract AC-commit-details-history
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import { createHistoryView } from '../lib/history/createHistoryView';
import type {
  ChangeList,
  HistoryChange,
  HistoryNode,
  HistorySource,
} from '../types/history';
import { NOW } from './helpers/facts';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const change = (letter: string): HistoryChange => ({
  commit: letter.repeat(40),
  authorName: 'Ann',
  authorEmail: 'ann@example.invalid',
  authorTime: NOW,
  summary: letter,
  path: 'a.ts',
});
const listOf = (letters: string, more: Partial<ChangeList> = {}) => ({
  entries: [...letters].map(change),
  truncated: false,
  ...more,
});

describe('a history', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const setup = (isVisible = true) => {
    let turned: () => void = () => undefined;
    const tree = {
      visible: isVisible,
      message: undefined as string | undefined,
      onDidChangeVisibility: (listener: () => void) => {
        turned = listener;
        return { dispose: () => undefined };
      },
      dispose: () => undefined,
    };
    vi.spyOn(vscode.window, 'createTreeView').mockReturnValue(
      tree as unknown as vscode.TreeView<unknown>,
    );
    const progress = vi.spyOn(vscode.window, 'withProgress');
    const pulls = fakePullRequests();
    const clock = { now: NOW };
    const view = createHistoryView(
      {
        ...fakeDependencies('a').deps,
        pullRequests: pulls.pullRequests,
        nowSeconds: () => clock.now,
      },
      {
        ...{ id: 'x', cut: 'Cut.', none: 'None.' },
        failed: { kind: 'remark', icon: 'warning', text: 'Failed.' },
      },
    );
    const reads: { key: string; signal: AbortSignal }[] = [];
    const answers = new Map<string, (list?: ChangeList) => void>();
    const source = (
      key: string,
      more: Partial<HistorySource> = {},
    ): HistorySource => ({
      kind: 'source',
      ...{ key, worktree: WORKTREE, restMs: 0 },
      read: (signal) => {
        reads.push({ key, signal });
        return new Promise((done) => answers.set(key, done));
      },
      ...more,
    });
    const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
    return {
      ...{ answers, clock, progress, pulls, reads, settle, source, tree, view },
      texts: () => view.shown().map(({ text }) => text),
      see: async (isSeen: boolean) => {
        tree.visible = isSeen;
        turned();
        await settle();
      },
      answer: async (key: string, list?: ChangeList) => {
        answers.get(key)?.(list);
        await settle();
      },
    };
  };

  it('is read while it is visible, once for a place', async () => {
    const { answer, reads, see, settle, source, texts, view } = setup(false);
    view.follow(source('1'));
    await settle(1000);
    expect(reads).toEqual([]);
    await see(true);
    await answer('1', listOf('ab'));
    view.follow(source('1'));
    await settle(1000);
    expect([texts(), reads.length]).toEqual([['a', 'b'], 1]);
    await see(false);
    await see(true);
    expect([texts(), reads.length]).toEqual([['a', 'b'], 1]);
  });

  it('shows its progress again once it is back in sight', async () => {
    const { answer, progress, see, settle, source, view } = setup();
    /** How many of its progress bars are still moving. */
    let moving = 0;
    progress.mockImplementation(async (_, run) => {
      moving += 1;
      const ended = await run(
        { report: () => undefined },
        {
          isCancellationRequested: false,
          onCancellationRequested: () => ({ dispose: () => undefined }),
        },
      );
      moving -= 1;
      return ended;
    });
    view.follow({ kind: 'waiting' });
    await settle();
    expect(moving).toBe(1);
    await see(false);
    expect(moving).toBe(0);
    await see(true);
    expect(moving).toBe(1);
    // The first commit stands there while the rest of the history is read.
    view.follow(source('1', { first: async () => change('a') }));
    await settle(1000);
    await see(false);
    expect(moving).toBe(0);
    await see(true);
    await settle(1000);
    expect(moving).toBe(1);
    await answer('1', listOf('ab'));
    expect(moving).toBe(0);
  });

  it('ends the read of a place that was left, and drops its answer', async () => {
    const { answer, reads, settle, source, texts, view } = setup();
    view.follow(source('1'));
    await settle();
    view.follow(source('2'));
    await settle();
    expect(reads.map(({ signal }) => signal.aborted)).toEqual([true, false]);
    await answer('2', listOf('b'));
    await answer('1', listOf('a'));
    expect(texts()).toEqual(['b']);
  });

  it('starts none while the cursor runs on, and shows the first commit at once', async () => {
    const { answer, progress, pulls, reads, settle, source, ...rest } = setup();
    const { texts, view } = rest;
    for (const letter of 'abc') {
      const first = async () => change(letter);
      view.follow(source(letter, { restMs: 300, first }));
      await settle(100);
      expect(texts()).toEqual([letter]);
    }
    expect([reads.length, progress.mock.calls.length]).toEqual([0, 1]);
    // Nothing is asked of GitHub for the lines that the cursor only passes.
    expect(pulls.calls).toEqual([]);
    await settle(200);
    expect(reads.map(({ key }) => key)).toEqual(['c']);
    await answer('c', listOf('cb'));
    expect(texts()).toEqual(['c', 'b']);
    await expect(progress.mock.results[0]?.value).resolves.toBeUndefined();
  });

  it('ends its wait when the cursor comes back to where nothing is', async () => {
    const { progress, settle, source, view } = setup();
    const nothing = { kind: 'note', text: 'No line.' } as const;
    view.follow(nothing);
    view.follow(source('1'));
    await settle(50);
    view.follow(nothing);
    await settle(1000);
    expect(progress).not.toHaveBeenCalled();
  });

  it('keeps the commit of the line when the rest cannot be read', async () => {
    const { answer, settle, source, texts, view } = setup();
    view.follow(source('1', { first: async () => change('a') }));
    await settle();
    await answer('1', undefined);
    expect(texts()).toEqual(['a', 'Failed.']);
    expect(view.find({ view: 'x', commit: 'a'.repeat(40) })).toBeDefined();
  });

  it('is emptied, with progress, when another place takes long', async () => {
    const { answer, progress, settle, source, texts, view } = setup();
    view.follow(source('1'));
    await settle();
    await answer('1', listOf('a'));
    const before = progress.mock.calls.length;
    view.follow(source('2'));
    await settle(149);
    expect(texts()).toEqual(['a']);
    await settle(1);
    expect(texts()).toEqual([]);
    expect(progress.mock.calls.length).toBe(before + 1);
    view.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps no commit of a line that was shown alone under another line', async () => {
    const { settle, source, texts, view } = setup();
    const first = async () => change('a');
    view.follow(source('1', { first }));
    await settle(1000);
    expect(texts()).toEqual(['a']);
    const endless = () => new Promise<undefined>(() => undefined);
    for (const key of ['2', '3', '4']) {
      view.follow(source(key, { restMs: 300, first: endless }));
      await settle(49);
      expect(texts()).toEqual(['a']);
    }
    // The time counts from the first line that is not shown, not from the last.
    await settle(3);
    expect(texts()).toEqual([]);
  });

  it('makes its rows again only when an answer or the time changed', async () => {
    const { answer, clock, pulls, settle, source, texts, view } = setup();
    view.follow(source('1'));
    await settle();
    await answer('1', listOf('ab'));
    const get = vi.spyOn(pulls.pullRequests, 'get');
    view.draw();
    pulls.changed({ ...WORKTREE, gitDir: '/other' });
    view.draw();
    expect(get).not.toHaveBeenCalled();
    pulls.traces.set('a'.repeat(40), GRADE_TRACES.confirmed);
    pulls.changed(WORKTREE);
    view.draw();
    expect(get).toHaveBeenCalledTimes(2);
    clock.now += 60;
    view.draw();
    view.draw();
    expect(get).toHaveBeenCalledTimes(4);
    expect(texts()[0]).toBe('#12 a');
  });

  it('says when it is cut, empty, or without its beginning', async () => {
    const { answer, settle, source, texts, tree, view } = setup();
    const show = async (key: string, list?: ChangeList) => {
      view.follow(source(key));
      await settle();
      await answer(key, list);
      return [texts(), tree.message];
    };
    expect(await show('1', listOf('a', { truncated: true }))).toEqual([
      ['a', 'Cut.'],
      undefined,
    ]);
    expect(await show('2', listOf(''))).toEqual([[], 'None.']);
    const entries = [{ ...change('a'), parentIsMissing: true as const }];
    expect(await show('3', listOf('', { entries }))).toEqual([
      ['a', 'The earlier history is not in this clone.'],
      undefined,
    ]);
    view.follow({ kind: 'note', text: 'No line.' });
    expect([texts(), tree.message]).toEqual([[], 'No line.']);
  });

  it('is not read again after a failure, until the view or the repository changes', async () => {
    const { answer, reads, see, settle, source, texts, view } = setup();
    view.follow(source('1'));
    await settle();
    await answer('1', undefined);
    view.follow(source('1'));
    await settle(1000);
    expect([texts(), reads.length]).toEqual([['Failed.'], 1]);
    view.forget({ ...WORKTREE, gitDir: '/other' });
    await settle();
    expect(reads).toHaveLength(1);
    view.forget(WORKTREE);
    await settle();
    expect(reads).toHaveLength(2);
    await answer('1', undefined);
    await see(false);
    await see(true);
    expect(reads).toHaveLength(3);
  });

  it('is read again where its end was missing, and stays in sight meanwhile', async () => {
    const { answer, reads, settle, source, texts, view } = setup();
    const entries = [{ ...change('a'), parentIsMissing: true as const }];
    view.follow(source('1'));
    await settle();
    await answer('1', listOf('', { entries }));
    view.forget({ ...WORKTREE, gitDir: '/other' });
    await settle();
    expect(reads).toHaveLength(1);
    view.forget(WORKTREE);
    await settle(1000);
    expect([reads.length, texts()[0]]).toEqual([2, 'a']);
    await answer('1', listOf('ab'));
    expect(texts()).toEqual(['a', 'b']);
    view.forget(WORKTREE);
    await settle();
    expect(reads).toHaveLength(2);
  });

  it('grows as it is found, and never shrinks while it is read again', async () => {
    const { answer, settle, source, texts, view } = setup();
    let tell: (letters: string) => void = () => undefined;
    let done: (list: ChangeList) => void = () => undefined;
    const growing = (key: string) =>
      source(key, {
        read: (_signal, onEntries) => {
          tell = (letters) => onEntries(listOf(letters).entries);
          return new Promise((resolve) => (done = resolve));
        },
      });
    view.follow(growing('1'));
    await settle();
    for (const letters of ['a', 'ab']) {
      tell(letters);
      expect(texts()).toEqual([...letters]);
    }
    const whole = listOf('abc');
    const last = { ...change('d'), parentIsMissing: true } as const;
    done({ ...whole, entries: [...whole.entries, last] });
    await settle();
    const all = texts();
    expect(all.slice(0, 4)).toEqual(['a', 'b', 'c', 'd']);
    view.forget(WORKTREE);
    await settle();
    tell('a');
    expect(texts()).toEqual(all);
    view.follow(growing('3'));
    await settle();
    view.follow(source('2'));
    await settle();
    // What comes for a place that was left is not shown.
    tell('ab');
    expect(texts()).not.toEqual(['a', 'b']);
    await answer('2', listOf('z'));
    tell('ab');
    expect(texts()).toEqual(['z']);
  });

  it('has the pull requests of its top looked up while it is visible', async () => {
    const { answer, pulls, see, settle, source, texts, view } = setup();
    view.follow(source('1'));
    await settle();
    const letters = 'abcdefghijklmnopqrstuvwxyzABC';
    await answer('1', listOf(letters));
    const top = [...letters].slice(0, 25).map((letter) => letter.repeat(40));
    expect(pulls.calls).toEqual([['watch', 'x', ...top]]);
    const rest = [...letters].slice(25).map((letter) => letter.repeat(40));
    expect(pulls.knownOnly.get('x')).toEqual(rest);
    pulls.traces.set(top[0]!, GRADE_TRACES.confirmed);
    pulls.changed(WORKTREE);
    view.draw();
    expect(texts()[0]).toBe('#12 a');
    await see(false);
    expect(pulls.calls.at(-1)).toEqual(['unwatch', 'x']);
    await see(true);
    expect(pulls.calls.at(-1)?.slice(0, 3)).toEqual(['watch', 'x', top[0]]);
  });

  it('finds the commit of a row that it holds, and no other', async () => {
    const { answer, settle, source, view } = setup();
    view.follow(source('1'));
    await settle();
    await answer('1', listOf('a'));
    const commit = 'a'.repeat(40);
    expect(view.find({ view: 'x', commit })).toMatchObject({
      worktree: WORKTREE,
      change: { summary: 'a' },
    });
    const node: HistoryNode = {
      kind: 'change',
      ...{ view: 'x', commit, change: change('b') },
    };
    expect(view.find(node)?.change.summary).toBe('a');
    for (const wrong of [
      undefined,
      commit,
      { commit },
      { view: 'y', commit },
      { view: 'x', commit: 'b'.repeat(40) },
    ]) {
      expect(view.find(wrong)).toBeUndefined();
    }
  });
});
