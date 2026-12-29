// filid:contract AC-pr-review-old-tabs
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommentJudge } from '@plumbline/core/features/pull-request/diff';
import type { PullThread } from '@plumbline/core/tools/github';
import {
  fire,
  resetHost,
  window as host,
} from '#vscode/__tests__/helpers/fakeVscode';
import * as vscode from 'vscode';
import { boxesFixture } from './helpers/boxesFixture';
import { comparisonTabs } from './helpers/comparisonTabs';
import {
  BASE,
  changed,
  diffOf,
  FACTS,
  HEAD,
  openedOf,
  reviewSetup,
} from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const NEW_HEAD = 'd'.repeat(40);
const NOT_READ = 'Comment not saved. Open its pull request again first.';
type Answer = Awaited<ReturnType<CommentJudge['withoutComments']>>;
const TEXTS: Answer = {
  ...{ kind: 'stripped', base: 'f(1);\n', head: 'f(2);\n' },
  ...{ baseLines: [0], headLines: [1], isWhole: false },
};
const THREAD: PullThread = {
  ...{ path: 'a.ts', line: 2, side: 'head', isResolved: false },
  ...{ isOutdated: false, commentCount: 1 },
  comments: [{ author: 'bob', body: 'Hm', createdAt: 60 }],
};

describe('a comparison of something else than what is read', () => {
  /** The last commits of the pull request that is read first, and of the other one. */
  let github: { head: string; other: string; otherBase: string };
  let answer: Answer | Promise<Answer>;
  let boxes: ReturnType<typeof boxesFixture>;
  let tabs: ReturnType<typeof comparisonTabs>;
  let review: ReturnType<typeof reviewSetup>;
  /** Waited for before the lines of a file are told. */
  let linesCome: Promise<void> | undefined;
  beforeEach(async () => {
    [github, answer, linesCome] = [
      { head: HEAD, other: 'c'.repeat(40), otherBase: BASE },
      TEXTS,
      undefined,
    ];
    boxes = boxesFixture();
    tabs = comparisonTabs();
    review = reviewSetup({
      // Both pull requests change the same file, and the same lines of it.
      openedPull: async (_repository, number) => {
        const head = number === 1 ? github.other : github.head;
        const base = {
          ...FACTS.base,
          commit: number === 1 ? github.otherBase : BASE,
        };
        const facts = { ...FACTS, number, head, base };
        return {
          ok: true,
          value: openedOf(number, { facts, threads: [THREAD] }),
        };
      },
      openDiff: async (_pull, askFacts) => {
        const asked = await askFacts();
        const facts = (asked.ok && asked.value) || FACTS;
        return {
          ok: true,
          value: diffOf([changed('a.ts')], { facts, base: facts.base.commit }),
        };
      },
      commitFiles: async () => ({
        ok: true,
        value: { parent: BASE, files: [changed('a.ts')], total: 1 },
      }),
      changedLines: async () => {
        await linesCome;
        return { ok: true, value: [{ start: 0, end: 9 }] };
      },
      comments: {
        judge: async () => ({ kind: 'not-judged', why: 'size' }),
        judgeAll: async () => [],
        withoutComments: async () => answer,
      },
    });
    await review.read(2);
  });
  afterEach(() => {
    review.reviewer.dispose();
    Object.assign(vscode.workspace, { textDocuments: [] });
    resetHost();
    vi.restoreAllMocks();
  });

  const open = (of = '') => review.press({ kind: 'open', of, path: 'a.ts' });
  const right = () => String(tabs.front().input.modified);
  /** Writes into the comparison in front, and gives why that was given back. */
  const write = async (address = right()) => {
    const warn = vi.spyOn(host, 'showWarningMessage');
    const thread = boxes.boxAt(address, 0, 0);
    await review.reviewer.addComment({ text: 'Why?', thread });
    return warn.mock.calls.map(([reason]) => reason);
  };
  const kept = () => JSON.stringify([...review.kept.values()]);
  const expectNothingHere = async () => {
    expect(boxes.boxes()).toEqual([]);
    expect(await boxes.rangesOf(right(), 9)).toEqual([]);
    expect(await write()).toEqual([NOT_READ]);
    expect(kept()).not.toContain('Why?');
  };
  /** Whether something else than at first is read now. */
  const isRead = () => {
    const { about } = review.told('pull')?.pull ?? {};
    return about?.number === 1 || github.head === NEW_HEAD;
  };
  const LATER = [
    [
      'another pull request is read whose last commit is the same',
      () => {
        github.other = HEAD;
        return review.press({ kind: 'start', number: 1 });
      },
    ],
    [
      'another pull request is read',
      () => review.press({ kind: 'start', number: 1 }),
    ],
    [
      'new commits came',
      () => {
        github.head = NEW_HEAD;
        return review.reviewer.refresh();
      },
    ],
  ] as const;

  it.each(LATER)(
    'has no box and takes no comment once %s, also after the button and the arrow',
    async (_, goOn) => {
      await open();
      expect(boxes.boxes()).toHaveLength(1);
      await goOn();
      expect(isRead()).toBe(true);
      await expectNothingHere();
      await review.reviewer.compareWithoutComments();
      expect(tabs.front().label).toMatch(/^a\.ts without comments/);
      await expectNothingHere();
      await review.reviewer.compareWithComments();
      expect(tabs.front().label).toMatch(/^a\.ts \(/);
      await expectNothingHere();
      // The one that is read has all of it.
      await open();
      expect(boxes.boxes()).toHaveLength(1);
      expect(await write()).toEqual([]);
      expect(kept()).toContain('Why?');
    },
  );

  it.each(LATER)(
    'has none either when its comments were still read as %s',
    async (_, goOn) => {
      await open();
      await review.reviewer.compareWithoutComments();
      await review.reviewer.compareWithComments();
      await review.reviewer.compareWithoutComments();
      tabs.show([], undefined);
      let done = () => {};
      answer = new Promise((give) => (done = () => give(TEXTS)));
      const slow = open();
      await goOn();
      done();
      await slow;
      expect(tabs.front().label).toMatch(/^a\.ts without comments/);
      await expectNothingHere();
    },
  );

  it.each(LATER)(
    'keeps no comment when %s while its lines are read',
    async (_, goOn) => {
      await open();
      let come = () => {};
      linesCome = new Promise((done) => (come = done));
      const given = write();
      await goOn();
      come();
      expect(await given).toEqual([NOT_READ]);
      expect(kept()).not.toContain('Why?');
    },
  );

  it('keeps no comment beside another base, though the last commit and the file are the same', async () => {
    await open();
    const old = tabs.front();
    [github.other, github.otherBase] = [HEAD, 'f'.repeat(40)];
    await review.press({ kind: 'start', number: 1 });
    await open();
    const own = tabs.front();
    expect(right()).toBe(String(old.input.modified));
    tabs.show([old, own], old);
    expect(await write()).toEqual([NOT_READ]);
    expect(kept()).not.toContain('Why?');
    tabs.show([old, own], own);
    vi.mocked(host.showWarningMessage).mockClear();
    expect(await write()).toEqual([]);
    expect(kept()).toContain('Why?');
  });

  it('keeps no comment in all changes of another pull request with the same last commit', async () => {
    [github.other, github.otherBase] = [HEAD, 'f'.repeat(40)];
    await review.reviewer.openAll();
    await review.press({ kind: 'start', number: 1 });
    await open();
    const address = right();
    const showSeveral = (label: string) => {
      const activeTab = { label };
      host.tabGroups.activeTabGroup = { activeTab, tabs: [activeTab] };
      host.tabGroups.all = [host.tabGroups.activeTabGroup];
      fire('tabs', {});
    };
    showSeveral('#2 Work (1 files)');
    expect(await write(address)).toEqual([NOT_READ]);
    expect(kept()).not.toContain('Why?');
    await review.reviewer.openAll();
    showSeveral('#1 Work (1 files)');
    vi.mocked(host.showWarningMessage).mockClear();
    expect(await write(address)).toEqual([]);
    expect(kept()).toContain('Why?');
  });

  it('has them when the only commit was opened first, whose texts are the same', async () => {
    await review.press({ kind: 'commit', id: HEAD });
    await open(HEAD);
    await review.reviewer.compareWithoutComments();
    expect(boxes.boxes()).toEqual([]);
    expect(review.told('opened')).toEqual({
      ...{ kind: 'opened', of: HEAD, path: 'a.ts' },
    });
    await review.press({ kind: 'commit', id: '' });
    await open();
    expect(review.told('opened')).toEqual({
      ...{ kind: 'opened', of: '', path: 'a.ts' },
    });
    expect(boxes.boxes()).toHaveLength(1);
    expect(await boxes.rangesOf(right(), 1)).toEqual([[0, 0]]);
  });
});
