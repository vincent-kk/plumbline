// filid:contract AC-commit-details-history-rest
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { FileHistory } from '@plumbline/core/tools/blame-engine/history';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { createHistoryActs } from '../lib/history/createHistoryActs';
import { createHistoryView } from '../lib/history/createHistoryView';
import { fileSource } from '../lib/history/fileSource';
import type { HistoryNode } from '../types/history';
import { NOW } from './helpers/facts';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const ASK = 'Fetch to look for earlier history';
const AGAIN = 'Fetch failed. Try again';
type Listed = Awaited<
  ReturnType<ReturnType<typeof fakeDependencies>['deps']['history']['list']>
>;
const change = (letter: string): FileHistory['entries'][number] => ({
  commit: letter.repeat(40),
  authorName: 'Ann',
  authorEmail: 'ann@example.invalid',
  authorTime: NOW,
  summary: letter,
  path: 'a.ts',
});
const KNOWN: Listed = {
  ok: true,
  value: {
    entries: [change('a'), { ...change('b'), mayBeRenamed: true }],
    truncated: false,
  },
};
const WHOLE: Listed = {
  ok: true,
  value: { entries: [...'abc'].map(change), truncated: false },
};
const FAILED: Listed = { ok: false, error: { kind: 'git-missing' } };

describe('the rest of the history of a file', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const setup = async () => {
    const tree = {
      ...{ visible: true, dispose: () => undefined },
      onDidChangeVisibility: () => ({ dispose: () => undefined }),
    };
    const create = vi
      .spyOn(vscode.window, 'createTreeView')
      .mockReturnValue(tree as unknown as vscode.TreeView<unknown>);
    const reads: {
      background: boolean;
      signal: AbortSignal | undefined;
      end: (list: Listed) => void;
    }[] = [];
    const fake = fakeDependencies('a').deps;
    const deps: typeof fake = {
      ...fake,
      history: {
        ...fake.history,
        list: (_wt, _head, _path, _limit, options = {}) =>
          new Promise((end) => {
            const { background = false, signal } = options;
            reads.push({ background, signal, end });
          }),
      },
    };
    const view = createHistoryView(deps, {
      ...{ id: 'x', cut: 'Cut.', none: 'None.' },
      failed: { kind: 'remark', icon: 'warning', text: 'Failed.' },
    });
    const acts = createHistoryActs(deps, [view], () => undefined);
    const { treeDataProvider } = create.mock.calls[0]![1];
    const settle = () => vi.advanceTimersByTimeAsync(0);
    const sourceOf = (name: string) =>
      fileSource(
        deps,
        {
          ...{ uri: `file:///repo/${name}`, line: 0, head: 'f'.repeat(40) },
          file: { path: Buffer.from(name), worktree: WORKTREE },
          standing: { kind: 'running' },
        },
        { standInOf: () => ({ kind: 'waiting' }) },
      );
    /** The last row as VS Code draws it. */
    const lastRow = async () => {
      const nodes = (await treeDataProvider.getChildren()) as HistoryNode[];
      const item = await treeDataProvider.getTreeItem(nodes.at(-1)!);
      const { id } = item.iconPath as vscode.ThemeIcon;
      const { command, tooltip } = item;
      return { command, icon: id, id: item.id, tooltip };
    };
    /** What tells each row from the others for VS Code. */
    const ids = async () => {
      const nodes = (await treeDataProvider.getChildren()) as HistoryNode[];
      const items = nodes.map((node) => treeDataProvider.getTreeItem(node));
      return (await Promise.all(items)).map(({ id }) => id);
    };
    view.follow(sourceOf('a.ts'));
    await settle();
    reads[0]!.end(KNOWN);
    await settle();
    return {
      ...{ ids, lastRow, reads, view },
      follow: async (name: string) => {
        view.follow(sourceOf(name));
        await settle();
      },
      texts: () => view.shown().map(({ text }) => text),
      press: async (asked: unknown = { view: 'x' }) => {
        await acts.fetchRest(asked);
        await settle();
      },
      end: async (list: Listed) => {
        reads.at(-1)!.end(list);
        await settle();
      },
    };
  };

  it('is asked for by a row, and fetched once when that is pressed', async () => {
    const { end, lastRow, press, reads, texts, view } = await setup();
    expect(texts()).toEqual(['a', 'b', ASK]);
    expect(await lastRow()).toEqual({
      command: {
        ...{ title: ASK, command: 'history-rest' },
        arguments: [{ view: 'x' }],
      },
      icon: 'cloud-download',
      id: 'rest',
      tooltip:
        'This is a partial clone. Without the contents, it is not known whether one of these commits added the file or renamed it.',
    });
    expect(reads.map(({ background }) => background)).toEqual([true]);
    await press();
    await press();
    // The views are drawn at every move of the cursor.
    view.draw();
    expect(reads.map(({ background }) => background)).toEqual([true, false]);
    expect(reads[1]!.signal?.aborted).toBe(false);
    expect(texts()).toEqual(['a', 'b', ASK]);
    expect((await lastRow()).icon).toBe('sync~spin');
    await end(WHOLE);
    expect(texts()).toEqual(['a', 'b', 'c']);
    await press();
    view.draw();
    expect(reads).toHaveLength(2);
  });

  it('can be asked for again when it could not be fetched', async () => {
    const { end, lastRow, press, reads, texts, view } = await setup();
    await press();
    await end(FAILED);
    expect(texts()).toEqual(['a', 'b', AGAIN]);
    expect(await lastRow()).toMatchObject({
      icon: 'warning',
      tooltip: expect.stringMatching(/^Fetching the earlier history failed\./),
    });
    view.draw();
    view.forget(WORKTREE);
    expect(reads).toHaveLength(2);
    await press();
    expect((await lastRow()).icon).toBe('sync~spin');
    await end(WHOLE);
    expect(texts()).toEqual(['a', 'b', 'c']);
  });

  it('is one row for VS Code whatever it says, so that it stays selected', async () => {
    const { end, lastRow, press } = await setup();
    const ids = [(await lastRow()).id];
    await press();
    ids.push((await lastRow()).id);
    await end(FAILED);
    ids.push((await lastRow()).id);
    expect(ids).toEqual(['rest', 'rest', 'rest']);
  });

  it('gives its place to a commit, so that who pressed it by the keyboard is still there', async () => {
    const idsAfter = async (list: Listed) => {
      const { end, ids, press, view } = await setup();
      expect(await ids()).toEqual([undefined, undefined, 'rest']);
      await press();
      await end(list);
      view.draw();
      return ids();
    };
    expect(await idsAfter(WHOLE)).toEqual([undefined, undefined, 'rest']);
    // Nothing was before, so the row above is the nearest one.
    const nothingMore = [...'ab'].map(change);
    expect(
      await idsAfter({
        ok: true,
        value: { entries: nothingMore, truncated: false },
      }),
    ).toEqual([undefined, 'rest']);
    // The row stands there still, and no two rows can have one id.
    expect(await idsAfter(KNOWN)).toEqual([undefined, undefined, 'rest']);
  });

  it('is not fetched for a press that names another view or nothing', async () => {
    const { press, reads } = await setup();
    for (const asked of [{ view: 'y' }, {}, null, 'x']) {
      await press(asked);
    }
    expect(reads).toHaveLength(1);
  });

  it('is not fetched any more once the cursor is in another file', async () => {
    const { follow, press, reads, texts } = await setup();
    await press();
    await follow('b.ts');
    expect(reads[1]!.signal?.aborted).toBe(true);
    // The rows of the first file still stand while the other one is read.
    await press();
    expect(reads.map(({ background }) => background)).toEqual([
      ...[true, false, true],
    ]);
    reads[1]!.end(WHOLE);
    await vi.advanceTimersByTimeAsync(0);
    expect(texts()).not.toContain('c');
  });

  it('is not fetched for rows of a file that the cursor has left', async () => {
    const { follow, press, reads } = await setup();
    await follow('b.ts');
    await press();
    expect(reads.map(({ background }) => background)).toEqual([true, true]);
  });

  it('shows progress when it takes long', async () => {
    const { end, press } = await setup();
    const progress = vi.spyOn(vscode.window, 'withProgress');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(progress).not.toHaveBeenCalled();
    await press();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(progress).toHaveBeenCalledOnce();
    await end(WHOLE);
  });

  it('is said to be known of no other history', async () => {
    const { follow, press, reads, end, texts } = await setup();
    await follow('b.ts');
    await end(WHOLE);
    expect(texts()).toEqual(['a', 'b', 'c']);
    await press();
    // A history that is whole has no such row, but its command can still come late.
    expect(reads.filter(({ background }) => !background)).toEqual([]);
  });
});
