// filid:contract AC-pr-review-comments
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { PullThread } from '@plumbline/core/tools/github';
import {
  fire,
  resetHost,
  window as host,
} from '#vscode/__tests__/helpers/fakeVscode';
import { createComments, type Said } from '../lib/comments/createComments';
import { changed, HEAD } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const PAIR = { left: 'file:///old/a.txt', right: 'file:///new/a.txt' };
const FILE = changed('a.txt');
const thread = (extra: Partial<PullThread> = {}): PullThread => ({
  ...{ path: 'a.txt', line: 3, side: 'head', isResolved: false },
  ...{ isOutdated: false, commentCount: 1 },
  comments: [{ author: 'bob', body: 'Hm', createdAt: 60 }],
  ...extra,
});
const waiting = (id: string) => ({
  ...{ id, commit: HEAD, path: 'a.txt', line: 4, startLine: 2, body: '**So**' },
});

/** The boxes over what is said, with those that are shown now. */
const setUp = (told: Omit<Said, 'viewer'>) => {
  const now = { said: { viewer: 'Me', ...told } };
  const shown = new Set<vscode.CommentThread>();
  let made = 0;
  const controller = {
    ...{ options: undefined, dispose: vi.fn() },
    commentingRangeProvider: undefined as
      vscode.CommentingRangeProvider | undefined,
    createCommentThread: (
      uri: vscode.Uri,
      range: vscode.Range,
      comments: readonly vscode.Comment[],
    ) => {
      const box = {
        ...{ uri, range, comments },
        dispose: () => shown.delete(box),
      } as unknown as vscode.CommentThread;
      shown.add(box);
      made += 1;
      return box;
    },
  };
  const create = vi
    .spyOn(vscode.comments, 'createCommentController')
    .mockReturnValue(controller as unknown as vscode.CommentController);
  const comments = createComments({
    said: () => now.said,
    linesOf: async () => [
      { start: 0, end: 4 },
      { start: 8, end: Infinity },
      { start: 90, end: 99 },
    ],
  });
  return {
    ...{ comments, controller, create, now, made: () => made },
    boxes: () =>
      [...shown].map(({ comments: all, range, uri }) => [
        ...[String(uri), range?.start.line, range?.end.line],
        ...all.map(({ author, body }) => `${author.name}: ${String(body)}`),
      ]),
    first: () => [...shown][0]!,
  };
};

describe('the comments beside a comparison', () => {
  afterEach(() => vi.restoreAllMocks());

  it('stand on their side and lines, those of others and those that wait', () => {
    const { boxes, comments, create, first } = setUp({
      threads: [
        thread(),
        thread({ side: 'base', line: 9, startLine: 7 }),
        thread({ path: 'b.txt' }),
        thread({ line: undefined }),
      ],
      waiting: [waiting('1')],
    });
    expect(create).not.toHaveBeenCalled();
    comments.follow({ pair: PAIR, head: '7 a', file: FILE });
    expect(boxes()).toEqual([
      [PAIR.right, 2, 2, 'bob: Hm'],
      [PAIR.left, 6, 8, 'bob: Hm'],
      [PAIR.right, 1, 3, 'Me (You): **So**'],
    ]);
    // Nobody can answer here, which another request would have to send.
    expect(first().canReply).toBe(false);
  });

  it('name the user by the account, in any case, before and after it is sent', () => {
    const comments = [{ author: 'mE', body: 'Hm', createdAt: 60 }];
    const { boxes, comments: shown } = setUp({
      ...{ threads: [thread({ comments })], waiting: [waiting('1')] },
    });
    shown.follow({ pair: PAIR, head: '7 a', file: FILE });
    expect(boxes()).toEqual([
      [PAIR.right, 2, 2, 'mE (You): Hm'],
      [PAIR.right, 1, 3, 'Me (You): **So**'],
    ]);
  });

  it('name another account as the user once that one is signed in', () => {
    const { boxes, comments, now } = setUp({
      threads: [thread()],
      waiting: [],
    });
    comments.follow({ pair: PAIR, head: '7 a', file: FILE });
    now.said = { ...now.said, viewer: 'bob' };
    comments.update();
    expect(boxes()).toEqual([[PAIR.right, 2, 2, 'bob (You): Hm']]);
  });

  it.each([
    [1, []],
    [2, ['Plumbline Review: 1 more comment is on GitHub']],
    [31, ['Plumbline Review: 30 more comments are on GitHub']],
  ])('say how many more a conversation of %i has', (commentCount, more) => {
    const { boxes, comments } = setUp({
      ...{ threads: [thread({ commentCount })], waiting: [] },
    });
    comments.follow({ pair: PAIR, head: '7 a', file: FILE });
    expect(boxes()).toEqual([[PAIR.right, 2, 2, 'bob: Hm', ...more]]);
  });

  it('are plain texts, whatever somebody wrote', () => {
    const turn = String.fromCodePoint(0x202e);
    const body = `![x](https://example.org/x.png)\r\n[l](command:quit)${turn}`;
    const { comments, first, now } = setUp({
      threads: [
        thread({ comments: [{ body, createdAt: 0, author: `a${turn}b` }] }),
      ],
      waiting: [],
    });
    comments.follow({ pair: PAIR, head: '7 a', file: FILE });
    const [one] = first().comments;
    expect(typeof one?.body).toBe('string');
    expect(one?.body).toBe(
      '![x](https://example.org/x.png)\n[l](command:quit)\ufffd',
    );
    expect(one?.author.name).toBe('ab');
    now.said = { ...now.said, viewer: `a${turn}b` };
    comments.update();
    expect(first().comments[0]?.author.name).toBe('ab (You)');
  });

  it('stay as they are while nothing else is said about them, and go with it', () => {
    const { boxes, comments, made, now } = setUp({
      ...{ threads: [thread()], waiting: [waiting('1')] },
    });
    comments.follow({ pair: PAIR, head: '7 a', file: FILE });
    now.said = {
      ...now.said,
      threads: [thread()],
      waiting: [waiting('1'), waiting('2')],
    };
    comments.update();
    expect([boxes().length, made()]).toEqual([3, 3]);
    now.said = { ...now.said, threads: [], waiting: [waiting('2')] };
    comments.update();
    expect([boxes().length, made()]).toEqual([1, 3]);
    comments.clear();
    comments.update();
    expect(boxes()).toEqual([]);
  });

  it('are beside one comparison of a file at a time, and come back with the other one', () => {
    const WITHOUT = { left: 'x:/left', right: 'x:/right' };
    const { boxes, comments, now } = setUp({
      ...{ threads: [thread()], waiting: [] },
    });
    /** Shows these comparisons in tabs. */
    const open = (...pairs: readonly (typeof PAIR)[]) => {
      const tabs = pairs.map(({ left, right }) => ({
        input: new vscode.TabInputTextDiff(
          vscode.Uri.parse(left, true),
          vscode.Uri.parse(right, true),
        ),
      }));
      host.tabGroups.all = [{ activeTab: tabs[0], tabs }];
      fire('tabs', {});
    };
    const places = () => boxes().map(([address, line]) => [address, line]);
    comments.follow({ pair: PAIR, head: '7 a', file: FILE });
    open(PAIR);
    comments.follow({
      ...{ pair: WITHOUT, head: '7 a', file: FILE },
      lines: { left: [], right: [0, 2] },
    });
    // It takes the place of the other one, whose boxes would be listed beside the same ones here.
    open(WITHOUT);
    expect(places()).toEqual([[WITHOUT.right, 1]]);
    now.said = { ...now.said, waiting: [waiting('1')] };
    comments.update();
    expect(places().map(([address]) => address)).toEqual(
      Array(2).fill(WITHOUT.right),
    );
    // A tab that moves to another group is closed before it is opened there.
    open();
    expect(places()).toHaveLength(2);
    expect(places().map(([address]) => address)).toEqual(
      Array(2).fill(PAIR.right),
    );
    open(WITHOUT);
    expect(places().map(([address]) => address)).toEqual(
      Array(2).fill(WITHOUT.right),
    );
    // The way back: this one opens, and then that one is closed.
    open(PAIR, WITHOUT);
    expect(places()).toHaveLength(4);
    open(PAIR);
    expect(places()).toEqual([
      [PAIR.right, 2],
      [PAIR.right, 1],
    ]);
    // One without comments is given up once it is closed and the next one is opened.
    const isKnown = () =>
      comments.placeOf({
        uri: vscode.Uri.parse(WITHOUT.right, true),
        range: new vscode.Range(0, 0, 0, 0),
      } as vscode.CommentThread) !== undefined;
    expect(isKnown()).toBe(true);
    // Another file can have the same texts.
    const OTHER = { left: 'x:/left/b', right: 'x:/right/b' };
    comments.follow({ pair: OTHER, head: '7 a', file: changed('b.txt') });
    expect(isKnown()).toBe(false);
    open(OTHER);
    expect(places()).toHaveLength(2);
    // What is closed for another file stays listed, as its documents can be opened again.
    open();
    expect(places()).toHaveLength(2);
    comments.dispose();
    resetHost();
  });

  it('can be written on the lines that take one, of a comparison that is followed alone', async () => {
    const { comments, controller } = setUp({ threads: [], waiting: [] });
    comments.follow({ pair: PAIR, head: '7 a', file: FILE });
    const rangesOf = async (address: string) => {
      const ranges =
        await controller.commentingRangeProvider?.provideCommentingRanges(
          {
            ...{ uri: vscode.Uri.parse(address, true), lineCount: 20 },
          } as vscode.TextDocument,
          {} as vscode.CancellationToken,
        );
      return (ranges as vscode.Range[]).map(({ end, start }) => [
        ...[start.line, end.line],
      ]);
    };
    expect(await rangesOf(PAIR.right)).toEqual([
      [0, 3],
      [8, 19],
    ]);
    expect(await rangesOf(PAIR.left)).toEqual([]);
    const at = (address: string) =>
      comments.placeOf({
        uri: vscode.Uri.parse(address, true),
        range: new vscode.Range(1, 0, 3, 0),
      } as vscode.CommentThread);
    expect(at(PAIR.right)).toEqual({
      ...{ head: '7 a', place: { path: 'a.txt', line: 4, startLine: 2 } },
    });
    expect(at(PAIR.left)).toBeUndefined();
  });
});
