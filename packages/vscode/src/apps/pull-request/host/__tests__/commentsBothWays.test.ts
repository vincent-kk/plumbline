// filid:contract AC-pr-review-comments-both-ways
import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { PullThread } from '@plumbline/core/tools/github';
import {
  fire,
  resetHost,
  window as host,
} from '#vscode/__tests__/helpers/fakeVscode';
import { KEPT } from '../constants/kept';
import { createComments } from '../lib/comments/createComments';
import { boxesFixture } from './helpers/boxesFixture';
import { comparisonTabs } from './helpers/comparisonTabs';
import { changed, diffOf, openedOf, reviewSetup } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

/** Of the head, whose first line is a comment. */
const threadAt = (line: number, body: string): PullThread => ({
  ...{ path: 'a.ts', line, side: 'head', isResolved: false },
  ...{ isOutdated: false, commentCount: 1 },
  comments: [{ author: 'bob', body, createdAt: 60 }],
});

afterEach(() => {
  resetHost();
  vi.restoreAllMocks();
});

/** A pull request with one file, whose head has a comment before two lines of code. */
const setUp = (threads: () => readonly PullThread[]) =>
  reviewSetup({
    openedPull: async (_repository, number) => ({
      ok: true,
      value: openedOf(number, { threads: threads() }),
    }),
    openDiff: async () => ({ ok: true, value: diffOf([changed('a.ts')]) }),
    changedLines: async () => ({ ok: true, value: [{ start: 0, end: 3 }] }),
    comments: {
      judge: async () => ({ kind: 'not-judged', why: 'size' }),
      judgeAll: async () => [],
      withoutComments: async () => ({
        ...{ kind: 'stripped', base: 'f(1);\n', head: 'f(2);\ng();\n' },
        ...{ baseLines: [0], headLines: [1, 2], isWhole: false },
      }),
    },
  });

it('comments of a file are in the comparison that is open, once each, and counted alike', async () => {
  const { boxAt, boxes, rangesOf } = boxesFixture();
  const { front, show } = comparisonTabs();
  let threads = [threadAt(1, 'Old')];
  const { press, read, reviewer, told } = setUp(() => threads);
  await read();
  const right = () => String(front().input.modified);
  /** Writes at a line of the comparison in front. */
  const say = (text: string, line: number) =>
    reviewer.addComment({ text, thread: boxAt(right(), line, line) });
  /** The boxes by their texts, all of which have to be in the comparison in front. */
  const lines = () => {
    const all = boxes();
    expect(new Set(all.map(({ side }) => side))).toEqual(new Set([right()]));
    return all.map(({ start, text }) => [text, start]).toSorted();
  };
  const counted = () => [
    told('files')?.files[0]?.threads,
    told('unsent')?.comments['a.ts'],
  ];
  /** Leaves the tab in front alone, as one that is only looked at gives its place to the next one. */
  const closeOthers = () => show([front()], front());

  await press({ kind: 'open', of: '', path: 'a.ts' });
  await say('First', 1);
  expect([lines(), counted()]).toEqual([
    [
      ['First', 1],
      ['Old', 0],
    ],
    [1, 1],
  ]);
  await reviewer.compareWithoutComments();
  closeOthers();
  expect(await rangesOf(right(), 3)).toEqual([[0, 1]]);
  await say('Second', 1);
  expect([lines(), counted()]).toEqual([
    [
      ['First', 0],
      ['Old', 0],
      ['Second', 1],
    ],
    [1, 2],
  ]);
  threads = [threadAt(1, 'Old'), threadAt(2, 'New')];
  await reviewer.refresh();
  const withNew = [
    ['First', 0],
    ['New', 0],
    ['Old', 0],
    ['Second', 1],
  ];
  expect([lines(), counted()]).toEqual([withNew, [2, 2]]);
  await reviewer.compareWithComments();
  const inFile = [
    ['First', 1],
    ['New', 1],
    ['Old', 0],
    ['Second', 2],
  ];
  expect([lines(), counted()]).toEqual([inFile, [2, 2]]);
  await reviewer.refresh();
  expect([lines(), counted()]).toEqual([inFile, [2, 2]]);
  reviewer.dispose();
});

it('comments of a file stay in a tab with several files while it is open without those of the code', async () => {
  const { boxes } = boxesFixture();
  const { front, show } = comparisonTabs();
  const { press, read, reviewer } = setUp(() => [threadAt(2, 'Hm')]);
  await read();
  const sides = () => boxes().map(({ side }) => side);
  await press({ kind: 'open', of: '', path: 'a.ts' });
  const file = String(front().input.modified);
  await reviewer.openAll();
  /** Shows the tab of the file alone, or beside one of another group. */
  const showBeside = (...labels: string[]) => {
    show([front()], front());
    host.tabGroups.all.push(...labels.map((label) => ({ tabs: [{ label }] })));
    fire('tabs', {});
  };
  showBeside('#2 Work (1 files)');
  await reviewer.compareWithoutComments();
  showBeside('#2 Work (1 files)');
  const without = String(front().input.modified);
  expect(sides().toSorted()).toEqual([file, without].toSorted());
  showBeside('#3 Work (1 files)');
  expect(sides()).toEqual([without]);
  showBeside('#2 Work (1 files)');
  expect(sides().toSorted()).toEqual([file, without].toSorted());
  // As when it has only some of them.
  showBeside('#2 · 1–1,000 of 6,698 · Work (1000 files)');
  expect(sides().toSorted()).toEqual([file, without].toSorted());
  showBeside();
  expect(sides()).toEqual([without]);
  reviewer.dispose();
});

/** The one in a preview tab that is opened so many times, and three more than are kept. */
const MANY = KEPT.comparisons + 3;

/** Follows comparisons of as many files, each in the tab that the one before it had. */
function followInOneTab() {
  const { boxes } = boxesFixture();
  const { show } = comparisonTabs();
  const pathOf = (at: number) => `${at}.ts`;
  const comments = createComments({
    linesOf: async () => [],
    said: () => ({
      viewer: 'me',
      threads: Array.from({ length: MANY + 1 }, (_, at) => ({
        ...threadAt(1, 'Hm'),
        path: pathOf(at),
      })),
      waiting: [],
    }),
  });
  const uriOf = (at: number) => vscode.Uri.file(`/new/${pathOf(at)}`);
  const tabOf = (at: number) => ({
    input: new vscode.TabInputTextDiff(vscode.Uri.file('/old'), uriOf(at)),
    label: pathOf(at),
  });
  /** @param beside - Tabs that stay open all along. */
  const openAll = (from: number, ...beside: ReturnType<typeof tabOf>[]) => {
    for (let at = from; at < from + MANY; at += 1) {
      const tab = tabOf(at);
      show([...beside, tab], tab);
      comments.follow({
        pair: { left: String(tab.input.original), right: String(uriOf(at)) },
        file: changed(pathOf(at)),
        head: 'h',
      });
    }
  };
  const has = () => new Set(boxes().map(({ side }) => side));
  const sidesOf = (...of: number[]) =>
    new Set(of.map((at) => String(uriOf(at))));
  const range = (from: number, to: number) =>
    Array.from({ length: to - from }, (_, at) => from + at);
  return { comments, show, tabOf, openAll, has, sidesOf, range };
}

it('keeps the boxes of the last closed comparisons alone, beside those of the open one', () => {
  const { comments, openAll, has, sidesOf, range } = followInOneTab();
  openAll(0);
  expect(has()).toEqual(sidesOf(...range(2, MANY)));
  comments.dispose();
});

it('forgets no comparison while a tab with several files is open', () => {
  const { comments, tabOf, openAll, has, sidesOf, range } = followInOneTab();
  comments.followSeveral('#2 Work', 'pull');
  openAll(0, { ...tabOf(MANY), label: '#2 Work (1 files)' });
  expect(has()).toEqual(sidesOf(...range(0, MANY)));
  comments.dispose();
});

it('keeps the boxes of a comparison that has a tab of its own from the beginning', () => {
  const { comments, show, tabOf, openAll, has, sidesOf, range } =
    followInOneTab();
  const own = tabOf(0);
  show([own], own);
  comments.follow({
    pair: {
      left: String(own.input.original),
      right: String(own.input.modified),
    },
    file: changed('0.ts'),
    head: 'h',
  });
  openAll(1, own);
  expect(has()).toEqual(sidesOf(0, ...range(3, MANY + 1)));
  comments.dispose();
});
