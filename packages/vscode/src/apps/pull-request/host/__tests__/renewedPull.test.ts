// filid:contract AC-pr-review-renewed
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { PullThread } from '@plumbline/core/tools/github';
import type { ReviewDependencies } from '../types/reviewDependencies';
import { FACTS, openedOf, reviewSetup } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const NEW_HEAD = 'd'.repeat(40);
const PAGE = 100;
const threadsTo = (count: number, body = 'Hm'): readonly PullThread[] =>
  Array.from({ length: count }, (_, at) => ({
    ...{ path: 'a.txt', line: at + 1, side: 'head', isResolved: false },
    ...{ isOutdated: false, commentCount: 1 },
    comments: [{ author: 'bob', body, createdAt: 60 }],
  }));

/** A server with conversations in pages, whose cursors are the numbers where they begin. */
const serve = (count: number) => {
  const github = {
    ...{ threads: threadsTo(count), head: FACTS.head },
    /** The page that cannot be read. */
    broken: undefined as string | undefined,
  };
  const pageAt = (from: number) => {
    const end = from + PAGE;
    return {
      threads: github.threads.slice(from, end),
      ...(end < github.threads.length && { next: { threads: String(end) } }),
    };
  };
  const answers: Pick<ReviewDependencies, 'morePull' | 'openedPull'> = {
    openedPull: async (_repository, number) => {
      const facts = { ...FACTS, number, head: github.head };
      return { ok: true, value: openedOf(number, { facts, ...pageAt(0) }) };
    },
    morePull: async (_repository, _number, { threads }) => {
      await new Promise((done) => setTimeout(done));
      return threads === github.broken
        ? { ok: false, error: { kind: 'failed', reason: 'status-502' } }
        : {
            ok: true,
            value: { viewed: new Map(), ...pageAt(Number(threads)) },
          };
    },
  };
  return { answers, github };
};

describe('a pull request that is asked for again', () => {
  afterEach(() => vi.restoreAllMocks());

  /** Reads one with many conversations, and gives how many it showed since, whenever that changed. */
  const setUp = async (count: number) => {
    const { answers, github } = serve(count);
    const made = reviewSetup(answers);
    await made.read();
    made.page.posted.length = 0;
    const counts = () => {
      const all = [
        count,
        ...made.page.posted.flatMap((one) =>
          one.kind === 'files' ? [one.files[0]?.threads] : [],
        ),
      ];
      return all.filter((one, at) => one !== all[at - 1]);
    };
    return { ...made, github, counts };
  };

  it.each(['opened', 'refreshed'])(
    'keeps its conversations until the last of the new ones is there: %s',
    async (how) => {
      const { counts, github, page, press, reviewer, told } = await setUp(300);
      github.threads = threadsTo(290);
      if (how === 'opened') {
        await press({ kind: 'start', number: 1 });
        page.posted.length = 0;
        await press({ kind: 'start', number: 2 });
      } else {
        await reviewer.refresh();
      }
      await vi.waitFor(() => expect(told('pull')?.pull.isRenewing).toBe(false));
      expect(counts()).toEqual([300, 290]);
    },
  );

  it('keeps them when a page fails, says so, and has the new ones once that is read', async () => {
    const { counts, github, press, reviewer, told } = await setUp(300);
    github.threads = threadsTo(250);
    github.broken = '200';
    await reviewer.refresh();
    expect(counts()).toEqual([300]);
    expect(told('pull')?.pull.told).toMatchObject([{ act: 'retry' }]);
    github.broken = undefined;
    await press({ kind: 'retry' });
    expect(counts()).toEqual([300, 250]);
    expect(told('pull')?.pull.told).toEqual([]);
  });

  it('shows those of new commits as they come', async () => {
    const { counts, github, reviewer } = await setUp(400);
    github.head = NEW_HEAD;
    await reviewer.refresh();
    expect(counts().at(-1)).toBe(400);
    expect(counts()).toEqual(expect.arrayContaining([100, 200, 300]));
  });

  it('tells its button whether all was read, and not of another one that was opened meanwhile', async () => {
    const { github, press, reviewer } = await setUp(300);
    expect(await reviewer.refresh()).toBe(true);
    github.broken = '200';
    expect(await reviewer.refresh()).toBe(false);
    github.broken = undefined;
    const asked = reviewer.refresh();
    await press({ kind: 'start', number: 1 });
    expect(await asked).toBe(false);
    await press({ kind: 'back' });
    expect(await reviewer.refresh()).toBe(true);
  });

  it('makes no box anew for what is said as before', async () => {
    let made = 0;
    vi.spyOn(vscode.comments, 'createCommentController').mockReturnValue({
      ...{ dispose: () => undefined },
      createCommentThread: () => {
        made += 1;
        return { dispose: () => undefined };
      },
    } as unknown as vscode.CommentController);
    const { github, press, reviewer } = await setUp(300);
    await press({ kind: 'open', of: '', path: 'a.txt' });
    expect(made).toBe(300);
    await reviewer.refresh();
    expect(made).toBe(300);
    github.threads = [...threadsTo(300), ...threadsTo(1, 'New')];
    await reviewer.refresh();
    expect(made).toBe(301);
  });
});
