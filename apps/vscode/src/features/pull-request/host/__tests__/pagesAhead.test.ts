// filid:contract AC-pr-review-pages-ahead
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  PullNext,
  PullPieces,
  PullThread,
} from '@plumbline/core/tools/github';
import { createPagesAhead } from '../lib/state/pages/createPagesAhead';
import type { ReviewDependencies } from '../types/reviewDependencies';
import {
  changed,
  diffOf,
  FACTS,
  memoryFiles,
  openedOf,
  reviewSetup,
} from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const NEW_HEAD = 'd'.repeat(40);
const threadAt = (line: number): PullThread => ({
  ...{ path: 'a.txt', line, side: 'head', isResolved: false },
  ...{ isOutdated: false, commentCount: 1 },
  comments: [{ author: 'bob', body: 'Hm', createdAt: 60 }],
});

/** A server whose cursors name the last conversation of a page, which holds two. */
const serve = (lines: readonly number[]) => {
  const github = {
    ...{ lines, head: FACTS.head, broken: undefined as string | undefined },
    /** Where each page began that was asked for, and those that wait for `answer`. */
    ...{ asked: [] as string[], waiting: [] as (() => void)[] },
    ...{ isHeld: false, most: 0, extra: {} as Partial<PullNext> },
    /** Whether it has a page for nobody, as at its limit. */
    refuses: false,
  };
  const pageAfter = (line: number) => {
    const left = github.lines.filter((one) => one > line);
    const page = left.slice(0, 2);
    const next = { threads: String(page.at(-1)), ...github.extra };
    return {
      threads: page.map(threadAt),
      ...(left.length > page.length && { next }),
    };
  };
  const answers: Pick<
    ReviewDependencies,
    'morePull' | 'openDiff' | 'openedPull'
  > = {
    openedPull: async (_repository, number) => {
      github.asked.push('open');
      const facts = { ...FACTS, number, head: github.head };
      return { ok: true, value: openedOf(number, { facts, ...pageAfter(0) }) };
    },
    morePull: async (_repository, _number, { threads }, signal) => {
      github.asked.push(threads ?? '');
      const { promise, resolve } = Promise.withResolvers<void>();
      github.waiting.push(resolve);
      github.most = Math.max(github.most, github.waiting.length);
      const value: PullPieces = {
        viewed: new Map(),
        ...pageAfter(Number(threads)),
      };
      signal?.addEventListener('abort', () => resolve());
      if (!github.isHeld) {
        setTimeout(resolve);
      }
      await promise;
      github.waiting.splice(github.waiting.indexOf(resolve), 1);
      return github.refuses || threads === github.broken || signal?.aborted
        ? { ok: false, error: { kind: 'failed', reason: 'status-502' } }
        : { ok: true, value };
    },
    openDiff: async () => ({
      ok: true,
      value: diffOf([changed('a.txt')], {
        facts: { ...FACTS, head: github.head },
      }),
    }),
  };
  return { answers, github };
};

describe('the pages of a pull request that was read before', () => {
  afterEach(() => vi.restoreAllMocks());

  /** Reads one with conversations at lines 1 to `count`, and forgets what that asked. */
  const setUp = async (count: number) => {
    const lines = Array.from({ length: count }, (_, at) => at + 1);
    const { answers, github } = serve(lines);
    const made = reviewSetup({ ...answers, unsent: memoryFiles() });
    await made.read();
    const first = { asked: github.asked.splice(0), most: github.most };
    github.most = 0;
    const shown = () => {
      const { files = [] } = made.told('files') ?? {};
      return files[0]?.threads;
    };
    return { ...made, first, github, shown };
  };

  it('are asked for side by side, six at once and as many as one after the other', async () => {
    const { first, github, reviewer, shown } = await setUp(20);
    const steps = ['2', '4', '6', '8', '10', '12', '14', '16', '18'];
    expect(first).toEqual({ asked: ['open', ...steps], most: 1 });
    github.isHeld = true;
    const reading = reviewer.refresh();
    await vi.waitFor(() => expect(github.waiting).toHaveLength(6));
    expect(github.asked).toEqual(['open', ...steps.slice(0, 6)]);
    // One that comes early is taken in its turn, and makes room for the next.
    github.waiting[4]?.();
    await vi.waitFor(() => expect(github.asked).toHaveLength(8));
    github.isHeld = false;
    github.waiting.forEach((answer) => answer());
    await reading;
    expect(github).toMatchObject({ asked: ['open', ...steps], most: 6 });
    expect(shown()).toBe(20);
  });

  it('count twice where files come from both ends', async () => {
    const { github, reviewer } = await setUp(20);
    github.extra = { fromEnd: {} };
    await reviewer.refresh();
    github.most = 0;
    await reviewer.refresh();
    expect(github.most).toBe(3);
  });

  it('are read one after the other from where one ends elsewhere', async () => {
    const { github, reviewer, shown } = await setUp(12);
    github.lines = github.lines.filter((line) => line !== 5);
    await reviewer.refresh();
    expect(shown()).toBe(11);
    const [open, ...steps] = github.asked;
    expect(open).toBe('open');
    // Those asked for where nothing begins any more were in vain.
    expect(steps).toEqual(['2', '4', '6', '8', '10', '7', '9', '11']);
    github.asked.length = 0;
    await reviewer.refresh();
    expect(github.asked).toEqual(['open', '2', '4', '7', '9', '11']);
    expect(shown()).toBe(11);
  });

  it('are asked for in vain no more once one ends elsewhere', async () => {
    const { github, reviewer, shown } = await setUp(40);
    github.lines = github.lines.filter((line) => line !== 5);
    await reviewer.refresh();
    expect(shown()).toBe(39);
    expect(github.asked).toContain('6');
    expect(github.asked).not.toContain('38');
  });

  it('are as many as there are now, when there are more or less of them', async () => {
    const { github, reviewer, shown } = await setUp(8);
    github.lines = [1, 2, 3, 4];
    await reviewer.refresh();
    expect(shown()).toBe(4);
    github.asked.length = 0;
    await reviewer.refresh();
    expect(github.asked.splice(0)).toEqual(['open', '2']);
    github.lines = [1, 2, 3, 4, 5, 6, 7];
    await reviewer.refresh();
    expect(github.asked).toEqual(['open', '2', '4', '6']);
    expect(shown()).toBe(7);
  });

  it('are asked for no more once the last one is read', async () => {
    const { github, reviewer, shown } = await setUp(60);
    github.lines = [1, 2, 3, 4, 5];
    await reviewer.refresh();
    expect(shown()).toBe(5);
    const { length } = github.asked;
    await new Promise((done) => setTimeout(done, 50));
    expect(github.asked).toHaveLength(length);
  });

  it.each([[{}], [{ fromEnd: {} }]])(
    'take no more room when something is sent meanwhile: %j',
    async (more) => {
      const ahead = createPagesAhead();
      let [sent, running, most] = [0, 0, 0];
      const pageAt = (at: number) => ({ threads: String(at), ...more });
      const cost = 'fromEnd' in more ? 2 : 1;
      const askAhead = async (from: PullNext, signal?: AbortSignal) => {
        const at = Number(from.threads);
        running += cost;
        most = Math.max(most, running);
        let isRunning = true;
        const end = () => {
          running -= isRunning ? cost : 0;
          isRunning = false;
        };
        signal?.addEventListener('abort', end);
        await new Promise((done) => setTimeout(done, 5));
        end();
        const next = at < 20 && { next: pageAt(at + 1) };
        const value: PullPieces = { viewed: new Map(), threads: [], ...next };
        return { ok: true as const, value };
      };
      const questions = { ask: askAhead, askAhead, sent: () => sent };
      const read = async (sendsAt?: number) => {
        const { signal } = new AbortController();
        const pages = ahead.walk('up/r#1', 'a', questions, signal);
        let from: PullNext | undefined = pageAt(1);
        let count = 0;
        while (from !== undefined) {
          const page = await pages.next(from);
          count += 1;
          sent += count === sendsAt ? 1 : 0;
          from = page.ok ? page.value.next : undefined;
        }
        return count;
      };
      expect(await read()).toBe(20);
      expect(await read(4)).toBe(20);
      expect(most).toBe(6);
    },
  );

  it('are sent no more of once one fails, although its turn has not come', async () => {
    const { github, reviewer, shown, told } = await setUp(60);
    github.isHeld = true;
    github.refuses = true;
    const reading = reviewer.refresh();
    await vi.waitFor(() => expect(github.waiting).toHaveLength(6));
    const [first, ...others] = [...github.waiting];
    others.forEach((answer) => answer());
    await new Promise((done) => setTimeout(done, 50));
    // The first one is still on its way, and the open question went before them.
    expect(github.asked).toHaveLength(7);
    github.isHeld = false;
    first?.();
    await reading;
    expect(github.asked.length).toBeLessThan(10);
    expect(told('pull')?.pull.told).toMatchObject([{ act: 'retry' }]);
    expect(shown()).toBe(60);
  });

  it('begin anew with an answer that comes while those of an older one are read', async () => {
    const { github, press, reviewer, shown } = await setUp(20);
    github.broken = '4';
    await reviewer.refresh();
    github.broken = undefined;
    github.lines = github.lines.filter((line) => line > 2);
    github.asked.length = 0;
    // What was left of the older answer is read until the new one is there.
    await press({ kind: 'start', number: 1 });
    github.asked.length = 0;
    await press({ kind: 'start', number: 2 });
    expect(shown()).toBe(18);
    github.asked.length = 0;
    await reviewer.refresh();
    const steps = ['4', '6', '8', '10', '12', '14', '16', '18'];
    expect(github.asked).toEqual(['open', ...steps]);
    expect(shown()).toBe(18);
  });

  it('are not guessed for another commit', async () => {
    const { github, reviewer, shown } = await setUp(8);
    github.head = NEW_HEAD;
    await reviewer.refresh();
    expect(github).toMatchObject({ asked: ['open', '2', '4', '6'], most: 1 });
    expect(shown()).toBe(8);
  });

  it('are asked for no more once one fails, and again from there', async () => {
    const { github, press, reviewer, shown, told } = await setUp(30);
    github.broken = '4';
    await reviewer.refresh();
    expect(github.asked.length).toBeLessThan(10);
    expect(told('pull')?.pull.told).toMatchObject([{ act: 'retry' }]);
    expect(shown()).toBe(30);
    github.broken = undefined;
    github.asked.length = 0;
    await press({ kind: 'retry' });
    expect(github.asked[0]).toBe('4');
    expect(github.most).toBe(6);
    expect([told('pull')?.pull.told, shown()]).toEqual([[], 30]);
  });
});
