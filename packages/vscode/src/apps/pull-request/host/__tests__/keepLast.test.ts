// filid:contract AC-pr-review-kept
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  fire,
  resetHost,
  window as host,
} from '#vscode/__tests__/helpers/fakeVscode';
import { KEPT } from '../constants/kept';
import { createCommenting } from '../lib/comments/createCommenting';
import { createComments } from '../lib/comments/createComments';
import { createCommitFiles } from '../lib/state/createCommitFiles';
import { NOTHING_UNSENT } from '../lib/unsent/foldUnsent';
import { keepLast } from '../lib/keepLast';
import {
  changed,
  diffOf,
  HEAD,
  reviewSetup,
  UPSTREAM,
  WORKTREE,
} from './helpers/reviewSetup';
import {
  COMMENT,
  openWindow,
  OWNER,
  TICK,
  world,
} from './helpers/sendingSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const upTo = (count: number) => Array.from({ length: count }, (_, at) => at);

describe('what the reviewer keeps of what was read', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  it('are the last ones used, beside those that are needed', () => {
    const known = new Map<string, number>();
    const keep = (key: string) =>
      keepLast(known, key, 1, 2, (one) => one === 'a');
    ['a', 'b', 'c', 'b', 'd'].forEach(keep);
    expect([...known.keys()]).toEqual(['a', 'b', 'd']);
  });

  it('are the files of the last commits', async () => {
    const asked: string[] = [];
    const find = createCommitFiles({
      commitFiles: async (_wt, commit) => {
        asked.push(commit);
        return { ok: true, value: { files: [], total: 0 } };
      },
    });
    const show = (commit: string) =>
      find(WORKTREE, diffOf([]), commit, new AbortController().signal);
    const commits = upTo(KEPT.commits).map((at) => `c${at}`);
    for (const commit of [...commits, 'c0', 'more', 'c1', 'c0']) {
      await show(commit);
    }
    expect(asked).toEqual([...commits, 'more', 'c1']);
  });

  /** A window with more pull requests than it keeps, and whether one is there at once when it is opened again. */
  const manyPulls = async (made: Awaited<ReturnType<typeof openWindow>>) => {
    const { reviewer, press } = made;
    const open = async (number: number) => {
      await press({ kind: 'back' });
      await press({ kind: 'start', number });
    };
    return {
      open,
      /** What is said of it before GitHub has answered. */
      atOnce: (number: number) => {
        void press({ kind: 'back' });
        void press({ kind: 'preview', number });
        const { list } = reviewer.shown();
        const { preview } = list?.kind === 'list' ? list.list : {};
        expect(preview).toMatchObject(
          preview && 'loading' in preview ? { loading: number } : { number },
        );
        return preview !== undefined && !('loading' in preview);
      },
    };
  };
  const NUMBERS = [2, ...upTo(KEPT.pulls + 3).map((at) => at + 10)];
  const listed = {
    listPulls: async () => ({
      ok: true as const,
      value: {
        pulls: NUMBERS.map((number) => ({
          ...{ number, title: 'T', updatedAt: 0, author: 'ann' },
        })),
        viewer: 'me',
      },
    }),
  };

  it('are the last pull requests', async () => {
    const made = await openWindow(world(), [], undefined, listed);
    const { atOnce, open } = await manyPulls(made);
    for (const number of NUMBERS.slice(1)) {
      await open(number);
    }
    expect(atOnce(NUMBERS.at(-2) ?? 0)).toBe(true);
    expect(atOnce(2)).toBe(false);
  });

  it.each([
    ['a comment', 0, true],
    ['a comment', 59, true],
    ['a comment', 61, false],
    ['a tick', 0, true],
    ['a tick', 59, true],
    ['a tick', 61, false],
    ['a text', 59, true],
    ['a text', 61, false],
  ])(
    'are also one that %s was sent to %i seconds ago: %s',
    async (what, after, isKept) => {
      const github = world();
      const { promise, resolve } = Promise.withResolvers<void>();
      github.now.answer = promise;
      const waits =
        what === 'a comment' ? [COMMENT] : what === 'a tick' ? [TICK] : [];
      const made = await openWindow(github, waits, undefined, listed);
      const sending = made.send(...(what === 'a text' ? ['Good'] : []));
      await vi.waitFor(() => expect(github.sent).toHaveLength(1));
      const { atOnce, open } = await manyPulls(made);
      for (const number of NUMBERS.slice(1)) {
        await open(number);
      }
      if (after > 0) {
        resolve();
        await sending;
        github.now.seconds += after;
        for (const number of NUMBERS.slice(1)) {
          await open(number);
        }
      }
      expect(atOnce(OWNER.number)).toBe(isKept);
      resolve();
      await sending;
    },
  );

  it('are the lines of the last files that take a comment', async () => {
    const controller = {
      ...{ options: undefined, dispose: vi.fn() },
      commentingRangeProvider: undefined as
        vscode.CommentingRangeProvider | undefined,
    };
    vi.spyOn(vscode.comments, 'createCommentController').mockReturnValue(
      controller as unknown as vscode.CommentController,
    );
    const asked: string[] = [];
    const commenting = createCommenting(
      {
        changedLines: async (_wt, { path }) => {
          asked.push(path);
          return { ok: true, value: [{ start: 0, end: 1 }] };
        },
      },
      {
        waiting: () => NOTHING_UNSENT,
        ...{ comment: async () => false, drop: async () => undefined },
      },
      () => ({
        ...{ place: { ...UPSTREAM, worktree: WORKTREE }, number: 1 },
        ...{ of: '', problems: {}, isRenewing: false, diff: diffOf([]) },
      }),
      () => undefined,
      () => false,
    );
    const linesOf = async (at: number) => {
      const right = `file:///new/f${at}`;
      const file = changed(`f${at}`, { newId: String(at).padStart(40, '0') });
      commenting.follow({
        ...{ pair: { left: `file:///old/f${at}`, right }, file },
        head: JSON.stringify(['/repo/.git', 'github.com/up/r', 1]) + ` ${HEAD}`,
      });
      await controller.commentingRangeProvider?.provideCommentingRanges(
        {
          uri: vscode.Uri.parse(right, true),
          lineCount: 9,
        } as vscode.TextDocument,
        {} as vscode.CancellationToken,
      );
    };
    for (const at of [...upTo(KEPT.files), 0, KEPT.files, 0]) {
      await linesOf(at);
    }
    expect(asked).toHaveLength(KEPT.files + 1);
    await linesOf(1);
    expect(asked.at(-1)).toBe('f1');
  });

  it('are the titles of the tabs with several files that are open, and the last ones that were', () => {
    const comments = createComments({
      said: () => ({ viewer: 'me', threads: [], waiting: [] }),
      linesOf: async () => [],
    });
    const title = (at: number) => `#${at} Work`;
    const show = (at: number) => {
      const activeTab = { label: `${title(at)} (2 files)` };
      host.tabGroups.activeTabGroup = { activeTab, tabs: [activeTab] };
      host.tabGroups.all = [host.tabGroups.activeTabGroup];
    };
    show(0);
    for (const at of upTo(KEPT.comparisons + 2)) {
      comments.followSeveral(title(at), 'other');
    }
    const isKnown = (at: number) => {
      show(at);
      return comments.isSeveralOfOther('own');
    };
    expect([0, 1, 2, KEPT.comparisons + 1].map(isKnown)).toEqual([
      ...[true, false, true, true],
    ]);
    comments.dispose();
  });

  it('are the comparisons that are in a tab, and the last ones that were', async () => {
    const files = upTo(KEPT.comparisons + 3).map((at) => changed(`f${at}`));
    const { press, read, told } = reviewSetup({
      openDiff: async () => ({ ok: true, value: diffOf(files) }),
    });
    await read();
    const tabs: vscode.Tab[] = [];
    vi.spyOn(vscode.commands, 'executeCommand').mockImplementation(
      async (command, left, right) => {
        if (command === 'vscode.diff') {
          const input = new vscode.TabInputTextDiff(
            ...([left, right] as [vscode.Uri, vscode.Uri]),
          );
          tabs.push({ input } as unknown as vscode.Tab);
          // The first one stays in a group of its own, and each other one takes the place of the one before.
          const [first] = tabs;
          const activeTab = tabs.at(-1);
          host.tabGroups.activeTabGroup = { activeTab, tabs: [activeTab] };
          host.tabGroups.all = [
            { activeTab: first, tabs: [first] },
            host.tabGroups.activeTabGroup,
          ];
        }
      },
    );
    for (const { path } of files) {
      await press({ kind: 'open', of: '', path });
    }
    const inFront = (at: number) => {
      host.tabGroups.activeTabGroup.activeTab = tabs[at];
      fire('tabs', {});
      const opened = told('opened');
      return opened && 'path' in opened ? opened.path : undefined;
    };
    expect([0, 1, 2, 3, 102].map(inFront)).toEqual([
      ...['f0', undefined, undefined, 'f3', 'f102'],
    ]);
  });
});
