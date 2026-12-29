// filid:contract AC-pr-review-sending
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { readPullUrl, type PastReview } from '@plumbline/core/tools/github';
import { CLOCK_DIFFERENCE } from '../constants/sending';
import type { ReviewDependencies } from '../types/reviewDependencies';
import type { UnsentOperation } from '../types/unsent';
import { HEAD, memoryFiles, openedOf, WORKTREE } from './helpers/reviewSetup';
import {
  COMMENT,
  LOST,
  MARK,
  NEW_HEAD,
  openWindow,
  OWNER,
  TICK,
  WAITING,
  world,
} from './helpers/sendingSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const EMPTY = ['comment', ''];
const nextTask = () => new Promise((done) => setTimeout(done));

describe('a review that is sent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  it('goes with its comments and ticks at once, and leaves nothing', async () => {
    const github = world();
    const { asked, end, files, form, page, send, told } =
      await openWindow(github);
    asked.length = 0;
    page.posted.length = 0;
    await send(' \nGood \n', 'approve');
    expect(github.asked).toEqual([undefined]);
    expect(github.sent).toEqual([
      {
        review: {
          ...{ commit: HEAD, verdict: 'approve', body: 'Good' },
          comments: [WAITING],
        },
        marks: [MARK],
      },
    ]);
    expect(end()).toEqual({
      ...{ kind: 'sent', review: HEAD, marks: 1, left: 0 },
    });
    expect(form()).toEqual(EMPTY);
    expect(told('unsent')).toMatchObject({ ticks: {}, comments: {} });
    // It is known without another question.
    expect(told('files')?.files).toMatchObject([
      { path: 'a.txt', threads: 1 },
      { path: 'docs/b.md', viewed: 'viewed' },
    ]);
    expect(asked).toEqual([]);
    const isOn = page.posted.flatMap((one) =>
      one.kind === 'sending' ? [one.isOn] : [],
    );
    expect(isOn).toEqual([true, false]);
    vi.restoreAllMocks();
    const later = await openWindow(world(), [], files);
    expect(later.form()).toEqual(EMPTY);
    expect(later.told('unsent')).toMatchObject({ ticks: {}, comments: {} });
  });

  it('marks a file of which GitHub never told whether it was viewed', async () => {
    const github = world();
    const { end, send, tick, told } = await openWindow(
      ...([github, [], memoryFiles()] as const),
      {
        openedPull: async (_repository, number) => ({
          ok: true,
          value: openedOf(number, { viewed: new Map() }),
        }),
      },
    );
    const viewed = () => told('files')?.files.map((one) => one.viewed);
    expect(viewed()).toEqual(['unknown', 'unknown']);
    await tick(true, 'docs/b.md');
    await send();
    expect(github.sent).toEqual([{ marks: [MARK] }]);
    expect(end()).toEqual({ kind: 'sent', marks: 1, left: 0 });
    expect(viewed()).toEqual(['unknown', 'viewed']);
    // From now on it is known, so that the mark can be taken back.
    await tick(false, 'docs/b.md');
    expect(told('unsent')?.ticks).toEqual({ 'docs/b.md': false });
  });

  it.each<
    [
      string,
      Partial<ReviewDependencies>,
      UnsentOperation[],
      [string, ('approve' | 'comment' | 'request-changes')?],
      RegExp,
    ]
  >([
    [
      'from a workspace that is not trusted',
      { mayWrite: () => false },
      [COMMENT],
      [''],
      /not trusted/,
    ],
    [
      'that approves the own pull request',
      {
        openedPull: async () => ({
          ok: true,
          value: openedOf(2, { isMine: true }),
        }),
      },
      [],
      ['Good', 'approve'],
      /can only comment/,
    ],
    [
      'that asks for changes without a word',
      {},
      [COMMENT],
      [' \n', 'request-changes'],
      /needs a message/,
    ],
    ['with nothing in it', {}, [], [' '], /nothing to send/],
  ])('is not sent %s', async (_, replaced, waits, words, reason) => {
    const github = world();
    const made = await openWindow(github, waits, memoryFiles(), replaced);
    await made.send(...words);
    expect(github.asked).toEqual([]);
    expect(made.end()).toMatchObject({ marks: 0 });
    expect(made.end()?.told?.text).toMatch(reason);
    expect(made.told('unsent')?.comments).toEqual(
      waits.length > 0 ? { 'a.txt': 1 } : {},
    );
  });

  it('is not sent with comments that another window wrote for other commits', async () => {
    const github = world();
    const { end, files, send } = await openWindow(github, [TICK]);
    await files.append(OWNER, [
      { op: 'comment', ...WAITING, commit: NEW_HEAD },
    ]);
    await send('Good');
    expect(github.asked).toEqual([]);
    expect(end()?.told?.text).toMatch(/other commits/);
  });

  it('is not sent by another account, or without an answer to the question', async () => {
    const github = world();
    const { end, send, told } = await openWindow(github);
    github.now.viewer = 'other';
    await send();
    expect(end()?.told?.text).toMatch(/another account.*: me/);
    expect(github.sent).toEqual([]);
    expect(told('unsent')?.comments).toEqual({ 'a.txt': 1 });
    const limited = await openWindow(world(), [COMMENT], memoryFiles(), {
      openWriting: async () => ({
        ok: false,
        error: { kind: 'auth-required' },
      }),
    });
    await limited.send('Good');
    expect(limited.end()).toMatchObject({
      ...{ left: 2, told: { act: 'signIn' } },
    });
    expect(limited.form()).toEqual(['comment', 'Good']);
  });

  describe('for a commit that is not the head any more', () => {
    it('goes without the ticks, which go with the next press', async () => {
      const github = world();
      const { end, form, send, told } = await openWindow(github);
      github.now.head = NEW_HEAD;
      await send('Good', 'approve');
      expect(github.sent).toMatchObject([
        { review: { commit: HEAD }, marks: [] },
      ]);
      expect(end()).toEqual({
        ...{ kind: 'sent', review: HEAD, marks: 0 },
        ...{ left: 1, newHead: { marksLeft: 1 } },
      });
      expect(form()).toEqual(EMPTY);
      expect(told('pull')?.pull.isBehind).toBe(false);
      expect(told('unsent')?.ticks).toEqual({ 'docs/b.md': true });
      await send();
      expect(github.sent.slice(1)).toEqual([{ marks: [MARK] }]);
      expect(end()).toEqual({
        ...{ kind: 'sent', marks: 1, left: 0 },
      });
    });

    it('says so also when no tick is left', async () => {
      const github = world();
      const { end, send } = await openWindow(github, []);
      github.now.head = NEW_HEAD;
      await send('Good', 'approve');
      expect(end()).toEqual({
        ...{ kind: 'sent', review: HEAD, marks: 0 },
        ...{ left: 0, newHead: { marksLeft: 0 } },
      });
    });

    it('is told for the commit that it was found for, and can go for the head', async () => {
      const github = world();
      const { end, form, reviewer, send, told } = await openWindow(github, []);
      github.now.failure = LOST;
      await send('Good', 'approve');
      github.now.failure = undefined;
      github.tookReview({ commentCount: 0 });
      github.now.head = NEW_HEAD;
      github.now.seconds += 60;
      await reviewer.refresh();
      expect(told('pull')?.pull.isBehind).toBe(false);
      await send();
      expect(github.sent).toHaveLength(1);
      expect(end()).toEqual({
        ...{ kind: 'sent', review: HEAD, marks: 0 },
        ...{ left: 0, newHead: { marksLeft: 0 } },
      });
      expect(form()).toEqual(EMPTY);
      await send('Good', 'approve');
      expect(github.sent[1]).toMatchObject({ review: { commit: NEW_HEAD } });
      expect(end()).not.toHaveProperty('newHead');
    });

    it('is nothing when there are ticks alone', async () => {
      const github = world();
      const { end, send } = await openWindow(github, [TICK]);
      github.now.head = NEW_HEAD;
      await send();
      expect(github.sent).toEqual([]);
      expect(end()).toEqual({
        ...{ kind: 'sent', marks: 0, left: 1, newHead: { marksLeft: 1 } },
      });
    });

    it('stays with all that is in it when GitHub knows the commit no more', async () => {
      const github = world();
      const { end, form, kept, send, told } = await openWindow(github);
      github.now.head = NEW_HEAD;
      github.now.failure = {
        ...{ kind: 'refused', words: ['Commit is not part of it'] },
      };
      await send('Good');
      expect(end()).toMatchObject({
        ...{ marks: 0, left: 3, newHead: { marksLeft: 1 } },
        told: { text: 'GitHub refused: Commit is not part of it' },
      });
      expect(form()).toEqual(['comment', 'Good']);
      expect(told('unsent')).toMatchObject({
        ...{ ticks: { 'docs/b.md': true }, comments: { 'a.txt': 1 } },
      });
      // The comments keep the reviewer at their commit, which the page is told.
      expect(told('pull')?.pull.isBehind).toBe(true);
      expect(kept().at(-1)).toMatchObject({ op: 'closed' });
    });
  });

  it('leaves the ticks that GitHub refused, and not its words', async () => {
    const github = world();
    const { end, form, send } = await openWindow(github);
    github.now.failure = { kind: 'refused', words: ['No such file'] };
    github.now.takes = 'review';
    await send('Good');
    expect(end()).toMatchObject({
      ...{ review: HEAD, marks: 0, left: 1 },
      told: { text: expect.stringContaining('No such file') },
    });
    expect(form()).toEqual(EMPTY);
    github.now.failure = undefined;
    await send();
    expect(github.sent.slice(1)).toEqual([{ marks: [MARK] }]);
    expect(end()).toMatchObject({ marks: 1, left: 0 });
  });

  it('leaves the last word about a tick that is taken back meanwhile', async () => {
    const github = world();
    const { send, tick, told } = await openWindow(github, [TICK]);
    const answer = Promise.withResolvers<void>();
    github.now.answer = answer.promise;
    const sending = send();
    await vi.waitFor(() => expect(github.sent).toHaveLength(1));
    await tick(false, 'docs/b.md');
    expect(told('unsent')?.ticks).toEqual({ 'docs/b.md': false });
    answer.resolve();
    await sending;
    expect(told('unsent')?.ticks).toEqual({ 'docs/b.md': false });
    await send();
    expect(github.sent.at(-1)?.marks).toEqual([{ ...MARK, isViewed: false }]);
  });

  it.each<
    [
      string,
      (made: Awaited<ReturnType<typeof openWindow>>) => Promise<void>,
      boolean,
    ]
  >([
    [
      'made for newer content',
      ({ files }) => files.append(OWNER, [{ ...TICK, blob: 'e'.repeat(40) }]),
      true,
    ],
    [
      'took back',
      async ({ files }) => {
        const other = await openWindow(world(), [], files);
        await other.tick(false, 'docs/b.md');
      },
      false,
    ],
  ])(
    'leaves a tick that another window %s meanwhile',
    async (_, make, isViewed) => {
      const github = world();
      const made = await openWindow(github, [TICK]);
      const { send, told } = made;
      const answer = Promise.withResolvers<void>();
      github.now.answer = answer.promise;
      const sending = send();
      await vi.waitFor(() => expect(github.sent).toHaveLength(1));
      await make(made);
      answer.resolve();
      await sending;
      expect(told('unsent')?.ticks).toEqual({ 'docs/b.md': isViewed });
    },
  );

  it('is sent once for two presses, the second of which says nothing', async () => {
    const github = world();
    const { end, page, send } = await openWindow(github);
    const answer = Promise.withResolvers<void>();
    github.now.answer = answer.promise;
    const sending = send('Good');
    await vi.waitFor(() => expect(github.sent).toHaveLength(1));
    await send();
    expect(end()).toBeUndefined();
    const about = page.posted.filter(
      ({ kind }) => kind === 'sending' || kind === 'sent',
    );
    expect(about.at(-1)).toEqual({ kind: 'sending', isOn: true });
    answer.resolve();
    await sending;
    expect(github.sent).toHaveLength(1);
  });

  it('is on its way for every worktree that shows it, and goes once', async () => {
    const github = world();
    const other = { ...WORKTREE, root: '/other', gitDir: '/repo/.git/w/other' };
    const answer = Promise.withResolvers<void>();
    const { press, reviewer, send, told, turn } = await openWindow(
      ...([github, [TICK], memoryFiles()] as const),
      {
        readPullUrl: (url) =>
          readPullUrl(url, { enterpriseHosts: [], sshHostAliases: {} }),
      },
    );
    github.now.answer = answer.promise;
    const sending = send('Good');
    await vi.waitFor(() => expect(github.sent).toHaveLength(1));
    await reviewer.openPage(other, 'https://github.com/up/r/pull/2');
    expect(told('sending')?.isOn).toBe(true);
    await press({ kind: 'send', turn: turn() });
    answer.resolve();
    await sending;
    expect(github.sent).toHaveLength(1);
  });

  describe('of which no answer came', () => {
    const lose = async (files = memoryFiles()) => {
      const github = world();
      const made = await openWindow(github, [COMMENT, TICK], files);
      github.now.failure = LOST;
      await made.send('Good');
      github.now.failure = undefined;
      return { ...made, github };
    };

    it('can be sent again after some seconds and not before', async () => {
      const { end, form, github, send } = await lose();
      expect(end()).toMatchObject({
        ...{ left: 3, again: 1015 },
        told: { text: expect.stringContaining('may have arrived') },
      });
      expect(end()).not.toHaveProperty('review');
      expect(form()).toEqual(['comment', 'Good']);
      github.now.seconds = 1014;
      await send();
      expect(end()).toMatchObject({
        ...{ left: 3, again: 1015 },
        told: {
          text: expect.stringContaining(
            'Nothing was sent. A review from before',
          ),
        },
      });
      expect(github.asked).toHaveLength(1);
      github.now.seconds = 1015;
      await send();
      // GitHub does not have it, so it goes once more.
      expect(github.asked).toEqual([undefined, 'me']);
      expect(github.sent).toHaveLength(2);
      expect(github.sent[1]).toEqual(github.sent[0]);
      expect(end()).toMatchObject({ left: 0 });
    });

    it('is found in another window and not sent again, but for what it had not', async () => {
      const files = memoryFiles();
      const { github } = await lose(files);
      github.tookReview();
      github.now.seconds += 60;
      vi.restoreAllMocks();
      const later = await openWindow(github, [], files);
      expect(later.told('unsent')?.comments).toEqual({ 'a.txt': 1 });
      expect(later.form()).toEqual(['comment', 'Good']);
      await later.send();
      expect(github.sent.slice(1)).toEqual([{ marks: [MARK] }]);
      expect(later.end()).toMatchObject({
        ...{ review: HEAD, marks: 1, left: 0 },
      });
      expect(later.form()).toEqual(EMPTY);
    });

    it('is not called unsent when another window changes the form meanwhile', async () => {
      const files = memoryFiles();
      const { end, github, send } = await lose(files);
      github.tookReview();
      github.now.seconds += 60;
      const question = Promise.withResolvers<void>();
      github.now.question = question.promise;
      const pressed = send();
      await vi.waitFor(() => expect(github.asked).toHaveLength(2));
      await files.append(OWNER, [
        { op: 'draft', verdict: 'comment', body: 'Another' },
      ]);
      question.resolve();
      await pressed;
      expect(end()).toMatchObject({
        review: HEAD,
        told: {
          text: 'What waits was changed in another window. Look at it again first.',
        },
      });
    });

    it('does not take other words with it', async () => {
      const { end, form, github, send } = await lose();
      github.tookReview();
      github.now.seconds += 60;
      github.now.failure = { kind: 'refused', words: ['No'] };
      await send('Something else');
      expect(github.sent[1]?.review).toMatchObject({
        ...{ body: 'Something else', comments: [] },
      });
      expect(end()).toMatchObject({
        ...{ left: 2, told: { text: 'GitHub refused: No' } },
      });
      expect(end()).not.toHaveProperty('review');
      expect(form()).toEqual(['comment', 'Something else']);
    });

    it.each<[string, Partial<PastReview>]>([
      ['before it', { createdAt: 600 }],
      ['for another commit', { commit: NEW_HEAD }],
      ['with another verdict', { verdict: 'approve' }],
      ['with other words', { body: 'Well' }],
      ['with another comment', { comments: [{ path: 'a.txt', body: 'x' }] }],
      ['with more comments', { commentCount: 2 }],
    ])('is not taken for one that was written %s', async (_, more) => {
      const { github, send } = await lose();
      github.tookReview(more);
      github.now.seconds += 15;
      await send();
      expect(github.sent).toHaveLength(2);
    });

    it.each([
      ['is found though the clock here is six minutes fast', 1000, 1],
      ['is not taken for the same words of a minute before', 940, 2],
    ])('%s', async (_, createdAt, count) => {
      const github = world();
      const { send } = await openWindow(github, [COMMENT]);
      Object.assign(github.now, { seconds: 1360, answeredAt: 1000 });
      github.now.failure = LOST;
      await send('Good');
      github.now.failure = undefined;
      github.tookReview({ createdAt });
      github.now.seconds += 15;
      await send();
      expect(github.sent).toHaveLength(count);
    });

    it('is not taken for one with the same words that had arrived', async () => {
      const github = world();
      const { files, send } = await openWindow(github, [COMMENT]);
      await send('Good');
      github.tookReview({ id: 'PRR_1' });
      await files.append(OWNER, [{ op: 'comment', ...WAITING, id: 'c2' }]);
      github.now.failure = LOST;
      await send('Good');
      github.now.failure = undefined;
      github.now.seconds += 15;
      await send();
      expect(github.sent).toHaveLength(3);
    });
  });

  describe('after one with the same words arrived', () => {
    /** "Good" arrives; three seconds later another "Good" is lost, which GitHub did not take. */
    const twice = async (files = memoryFiles()) => {
      const github = world();
      const made = await openWindow(github, [], files);
      const other = await openWindow(github, [], files);
      await made.send('Good', 'approve');
      github.tookReview({ id: 'PRR_1', commentCount: 0 });
      github.now.seconds += 3;
      github.now.failure = LOST;
      await made.send('Good', 'approve');
      github.now.failure = undefined;
      github.now.seconds += 60;
      return { ...made, files, github, other };
    };
    const good = { review: { body: 'Good' } };

    it('goes again, however many came in between', async () => {
      const { github, reviewer, send } = await twice();
      await reviewer.hear({ kind: 'start', number: 1 });
      for (const body of ['One', 'Two', 'Three']) {
        await send(body, 'approve');
      }
      await reviewer.hear({ kind: 'start', number: 2 });
      await send();
      expect(github.sent).toHaveLength(6);
      expect(github.sent.at(-1)).toMatchObject(good);
    });

    it('goes again from a window that is opened then', async () => {
      const { files, github } = await twice();
      const later = await openWindow(github, [], files);
      await later.send();
      expect(github.sent).toHaveLength(3);
      expect(github.sent.at(-1)).toMatchObject(good);
    });

    it('goes again from a window that was open all the time', async () => {
      const { github, other } = await twice();
      // The first press shows what this window has not told of yet.
      await other.send('Good', 'approve');
      await other.send();
      expect(github.sent).toHaveLength(3);
      expect(github.sent.at(-1)).toMatchObject(good);
    });

    it('goes again after the one before was only found later', async () => {
      const github = world();
      const { send } = await openWindow(github, []);
      github.now.failure = LOST;
      await send('Good', 'approve');
      github.now.failure = undefined;
      github.tookReview({ commentCount: 0 });
      github.now.seconds += 60;
      await send();
      github.now.failure = LOST;
      await send('Good', 'approve');
      github.now.failure = undefined;
      github.now.seconds += 60;
      await send();
      expect(github.sent).toHaveLength(3);
    });

    it('is not taken for one that left long after it', async () => {
      const { github: byGithub, machine } = CLOCK_DIFFERENCE;
      for (const [answeredAt, late] of [
        [undefined, machine],
        [1000, byGithub],
      ] as const) {
        const github = world();
        const { send } = await openWindow(github, []);
        // GitHub has one that says the same and that no window knows of.
        github.now.answeredAt = answeredAt && answeredAt + late + 1;
        github.now.seconds += late + 1;
        github.now.failure = LOST;
        await send('Good', 'approve');
        github.now.failure = undefined;
        github.tookReview({ createdAt: 1000, commentCount: 0 });
        github.now.seconds += 60;
        await send();
        expect(github.sent).toHaveLength(2);
      }
    });
  });

  describe('that another window deals with while GitHub is asked', () => {
    /** A lost "Good", and a second press whose question is on its way. */
    const asking = async () => {
      const files = memoryFiles();
      const github = world();
      const made = await openWindow(github, [], files);
      const other = await openWindow(github, [], files);
      github.now.failure = LOST;
      await made.send('Good', 'approve');
      github.now.failure = undefined;
      github.now.seconds += 60;
      const question = Promise.withResolvers<void>();
      github.now.question = question.promise;
      const pressed = made.send();
      await vi.waitFor(() => expect(github.asked).toHaveLength(2));
      github.now.question = undefined;
      const goOn = async () => {
        question.resolve();
        await pressed;
      };
      return { ...made, github, goOn, other };
    };

    it('is not sent twice when it was found to have arrived there', async () => {
      const { end, github, goOn, other } = await asking();
      github.tookReview({ commentCount: 0 });
      await other.send('Good', 'approve');
      await goOn();
      expect(github.sent).toHaveLength(1);
      expect(end()?.told?.text).toMatch(/changed/);
    });

    it('leaves alone the one that the other window has on its way', async () => {
      const { github, goOn, kept, other } = await asking();
      const answer = Promise.withResolvers<void>();
      github.now.answer = answer.promise;
      const theirs = other.send('Good', 'approve');
      await vi.waitFor(() => expect(github.sent).toHaveLength(2));
      const begun = kept().filter(
        (one) => (one as UnsentOperation).op === 'attempt',
      );
      const { id } = begun[1] as Extract<UnsentOperation, { op: 'attempt' }>;
      await goOn();
      expect(kept()).not.toContainEqual({ op: 'closed', id });
      expect(kept()).not.toContainEqual({ op: 'arrived', id });
      answer.resolve();
      await theirs;
      expect(github.sent).toHaveLength(2);
    });
  });

  describe('while another window works on it', () => {
    const two = async (waits: readonly UnsentOperation[]) => {
      const github = world();
      const files = memoryFiles();
      const slow = await openWindow(github, waits, files);
      vi.restoreAllMocks();
      const fast = await openWindow(github, [], files);
      return { github, files, slow, fast };
    };

    it('goes once when both are pressed together, and the other one waits', async () => {
      const { fast, github, slow } = await two([COMMENT, TICK]);
      const answer = Promise.withResolvers<void>();
      github.now.answer = answer.promise;
      const presses = [slow, fast].map((one) => one.send());
      await Promise.race(presses);
      expect(github.sent).toHaveLength(1);
      const ends = [slow.end(), fast.end()].filter((one) => one);
      expect(ends).toMatchObject([{ again: 1045 }]);
      answer.resolve();
      await Promise.all(presses);
      expect(github.sent).toHaveLength(1);
    });

    it.each<[string, UnsentOperation[]]>([
      ['its comments', [COMMENT]],
      ['its words', [{ op: 'draft', verdict: 'approve', body: '' }]],
    ])(
      'is not sent again when that one sent %s meanwhile',
      async (_, waits) => {
        const { fast, github, slow } = await two(waits);
        const question = Promise.withResolvers<void>();
        github.now.question = question.promise;
        const pressed = slow.send();
        await vi.waitFor(() => expect(github.asked).toHaveLength(1));
        github.now.question = undefined;
        await fast.send();
        expect(fast.end()).not.toHaveProperty('told');
        question.resolve();
        await pressed;
        expect(github.sent).toHaveLength(1);
        expect(slow.end()).toMatchObject({
          left: 0,
          told: { text: expect.any(String) },
        });
        expect(slow.form()).toEqual(EMPTY);
      },
    );

    it.each([
      ['right after', false],
      ['after it was written down', true],
    ])(
      'is not sent again when that one sent the same words, and only the verdict is another one here: %s',
      async (_, isWritten) => {
        const words = {
          op: 'draft',
          verdict: 'comment',
          body: 'Good',
        } as const;
        const { fast, github, slow } = await two([words]);
        await fast.send();
        await slow.write('Good', 'approve');
        if (isWritten) {
          await slow.reviewer.flush();
        }
        await slow.send();
        expect(github.sent).toHaveLength(1);
        expect(slow.end()?.told?.text).toMatch(/changed in another window/);
        // The user knows of it now.
        await slow.send();
        expect(github.sent).toHaveLength(2);
      },
    );

    it('is not sent when that one changes it right before it leaves', async () => {
      const github = world();
      const files = memoryFiles();
      const { append } = files;
      files.append = async (owner, more) => {
        await append(owner, more);
        if (more.some(({ op }) => op === 'attempt')) {
          await append(owner, [{ op: 'drop', id: 'c1' }]);
        }
      };
      const { end, kept, send } = await openWindow(github, [COMMENT], files);
      await send('Good');
      expect(github.sent).toEqual([]);
      expect(end()?.told?.text).toMatch(/changed in another window/);
      expect(kept().at(-1)).toMatchObject({ op: 'closed' });
    });

    it('goes without a comment that was deleted there', async () => {
      const { files, github, slow } = await two([COMMENT]);
      const question = Promise.withResolvers<void>();
      github.now.question = question.promise;
      const pressed = slow.send('Good');
      await vi.waitFor(() => expect(github.asked).toHaveLength(1));
      await files.append(OWNER, [{ op: 'drop', id: 'c1' }]);
      question.resolve();
      await pressed;
      expect(github.sent).toMatchObject([{ review: { comments: [] } }]);
    });

    it('does not take a comment for newer commits that was written meanwhile', async () => {
      const { files, github, slow } = await two([]);
      const question = Promise.withResolvers<void>();
      github.now.question = question.promise;
      const pressed = slow.send('Good');
      await vi.waitFor(() => expect(github.asked).toHaveLength(1));
      await files.append(OWNER, [
        { op: 'comment', ...WAITING, commit: NEW_HEAD },
      ]);
      question.resolve();
      await pressed;
      expect(github.sent).toEqual([]);
      expect(slow.end()?.told?.text).toMatch(/other commits/);
    });

    it('waits for one that may still be sent there', async () => {
      const github = world();
      const attempt: UnsentOperation = {
        ...{ op: 'attempt', id: 'other', at: 990, commit: HEAD },
        ...{ verdict: 'comment', body: '', comments: [WAITING] },
      };
      const { end, send } = await openWindow(github, [COMMENT, attempt]);
      await send();
      expect(end()).toMatchObject({ again: 1035 });
      expect(github.asked).toEqual([]);
    });
  });

  /** Files that cannot be written once an operation comes. */
  const fullAt = (op: UnsentOperation['op']) => {
    const files = memoryFiles();
    const state = { isFull: true };
    return {
      ...{ ...files, state },
      append: async (...[owner, more]: Parameters<typeof files.append>) => {
        if (state.isFull && more.some((one) => one.op === op)) {
          throw new Error('ENOSPC');
        }
        await files.append(owner, more);
      },
    };
  };

  it.each(['draft', 'attempt'] as const)(
    'does not leave when it cannot be noted first: %s',
    async (op) => {
      const github = world();
      const { end, form, send } = await openWindow(
        ...([github, [COMMENT], fullAt(op)] as const),
      );
      await send('Good');
      expect(github.sent).toEqual([]);
      expect(end()?.told?.text).toMatch(/could not be read or noted/);
      expect(form()).toEqual(['comment', 'Good']);
    },
  );

  it('is looked for when it could not be noted that it arrived', async () => {
    const github = world();
    const files = fullAt('arrived');
    const { end, form, send, told } = await openWindow(
      ...([github, [COMMENT], files] as const),
    );
    await send('Good');
    expect(end()).toMatchObject({
      review: HEAD,
      told: { text: expect.stringContaining('could not be noted') },
    });
    github.tookReview({ id: 'PRR_1' });
    files.state.isFull = false;
    github.now.seconds += 45;
    await send();
    expect(github.sent).toHaveLength(1);
    expect(told('unsent')?.comments).toEqual({});
    expect(form()).toEqual(EMPTY);
    expect(end()).toMatchObject({ left: 0 });
  });

  it('goes on while another pull request is read, and then a message says what became of it', async () => {
    const github = world();
    const { end, form, page, press, send, told } = await openWindow(github);
    const say = vi.spyOn(vscode.window, 'showInformationMessage');
    const answer = Promise.withResolvers<void>();
    github.now.answer = answer.promise;
    github.now.failure = { kind: 'refused', words: ['Too [late](command:x)'] };
    github.now.takes = 'review';
    const sending = send('Good');
    await vi.waitFor(() => expect(github.sent).toHaveLength(1));
    expect(told('sending')?.isOn).toBe(true);
    await press({ kind: 'back' });
    await press({ kind: 'start', number: 1 });
    expect(told('sending')?.isOn).toBe(false);
    await send('Another');
    expect(end()?.told?.text).toMatch(/still on its way/);
    page.posted.length = 0;
    answer.resolve();
    await sending;
    expect(end()).toBeUndefined();
    // The page itself tells what it was there for.
    expect(say.mock.calls.flat()).toEqual([
      'GitHub refused: Too [late] (command:x)',
    ]);
    expect(form()).toEqual(['comment', 'Another']);
    await press({ kind: 'back' });
    await press({ kind: 'start', number: 2 });
    expect(form()).toEqual(EMPTY);
  });

  describe('that arrives while its page is not seen', () => {
    /** Sends while the list is shown, and gives what the user was told outside of the page. */
    const sendUnseen = async (
      github: ReturnType<typeof world>,
      waits: readonly UnsentOperation[],
      see: 'list' | 'hidden' | 'page' = 'list',
    ) => {
      const line = vi.spyOn(vscode.window, 'setStatusBarMessage');
      const say = vi.spyOn(vscode.window, 'showInformationMessage');
      const { page, press, send } = await openWindow(github, waits);
      let answer = () => {};
      github.now.answer = new Promise((done) => (answer = done));
      const sending = send();
      await nextTask();
      if (see === 'list') {
        await press({ kind: 'back' });
      } else if (see === 'hidden') {
        page.setVisible(false);
      }
      answer();
      await sending;
      expect(say).not.toHaveBeenCalled();
      return line.mock.calls;
    };

    it.each<[string, readonly UnsentOperation[], string]>([
      ['a review', [COMMENT, TICK], 'Sent your review of #2'],
      ['marks alone', [TICK], 'Sent your viewed marks of #2'],
    ])('is told for a moment in the status bar: %s', async (_, waits, text) => {
      expect(await sendUnseen(world(), waits)).toEqual([[text, 8000]]);
      vi.restoreAllMocks();
      expect(await sendUnseen(world(), waits, 'hidden')).toEqual([
        [text, 8000],
      ]);
    });

    it('is told by its page alone while that is seen', async () => {
      expect(await sendUnseen(world(), [COMMENT], 'page')).toEqual([]);
    });

    it('is not called sent when only marks were for a commit that is not the newest', async () => {
      const github = world();
      const line = vi.spyOn(vscode.window, 'setStatusBarMessage');
      const { press, send } = await openWindow(github, [TICK]);
      github.now.head = NEW_HEAD;
      let answer = () => {};
      github.now.question = new Promise((done) => (answer = done));
      const sending = send();
      await nextTask();
      await press({ kind: 'back' });
      answer();
      await sending;
      expect([github.sent, line.mock.calls]).toEqual([[], []]);
    });
  });

  it('tells by a message why it did not go while the next page is loading', async () => {
    const github = world();
    const { page, send } = await openWindow(github);
    const say = vi.spyOn(vscode.window, 'showInformationMessage');
    const answer = Promise.withResolvers<void>();
    github.now.answer = answer.promise;
    github.now.failure = { kind: 'refused', words: ['No'] };
    const sending = send('Good');
    await vi.waitFor(() => expect(github.sent).toHaveLength(1));
    page.setVisible(false);
    page.setVisible(true);
    answer.resolve();
    await sending;
    expect(say.mock.calls.flat()).toEqual(['GitHub refused: No']);
    page.say({ kind: 'ready' });
    await send();
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('goes also after the file with the last one was removed for its age', async () => {
    const github = world();
    const { files, form, reviewer, send } = await openWindow(github, []);
    await send('First');
    files.removeOld = async (owner) =>
      void files.kept.delete(JSON.stringify(owner));
    await reviewer.refresh();
    expect(files.kept.size).toBe(0);
    await send('Second');
    expect(github.sent).toHaveLength(2);
    expect(form()).toEqual(EMPTY);
  });

  it('has the room before its first line that makes code of it', async () => {
    const github = world();
    const { send } = await openWindow(github, []);
    await send(' \n\r\n    code()\r\nis wrong \n\n');
    expect(github.sent[0]?.review?.body).toBe('    code()\nis wrong');
  });

  it('is not in the form of a page that comes after a hidden one', async () => {
    const github = world();
    const { end, form, page, send } = await openWindow(github);
    const answer = Promise.withResolvers<void>();
    github.now.answer = answer.promise;
    const sending = send('Good');
    await vi.waitFor(() => expect(github.sent).toHaveLength(1));
    page.setVisible(false);
    page.setVisible(true);
    answer.resolve();
    await sending;
    // The new page hears nothing before it says so.
    page.posted.length = 0;
    page.say({ kind: 'ready' });
    await nextTask();
    expect(form()).toEqual(EMPTY);
    expect(end()).toBeUndefined();
  });
});
