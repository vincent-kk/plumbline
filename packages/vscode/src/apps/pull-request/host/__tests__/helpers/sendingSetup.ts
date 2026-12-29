import type {
  PastReview,
  SendFailure,
  Writing,
} from '@plumbline/core/tools/github';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import type { Verdict } from '../../types/toPage';
import type { UnsentComment, UnsentOperation } from '../../types/unsent';
import {
  changed,
  diffOf,
  FACTS,
  HEAD,
  memoryFiles,
  openedOf,
  reviewSetup,
} from './reviewSetup';

type Changes = Parameters<Writing['send']>[0];

export const NEW_HEAD = 'd'.repeat(40);
export const OWNER = {
  ...{ host: 'github.com', owner: 'up', repo: 'r', number: 2, login: 'me' },
};
export const WAITING: UnsentComment = {
  ...{ id: 'c1', commit: HEAD, path: 'a.txt', line: 4 },
  body: 'Why?\nReally',
};
export const COMMENT: UnsentOperation = { op: 'comment', ...WAITING };
export const TICK: Extract<UnsentOperation, { op: 'tick' }> = {
  ...{ op: 'tick', path: 'docs/b.md', isViewed: true, blob: 'c'.repeat(40) },
};
export const MARK = { path: 'docs/b.md', isViewed: true };

/** A GitHub that takes what a test lets it take, and the clock of all windows. */
export const world = () => {
  const now = {
    ...{ head: HEAD, seconds: 1000, viewer: 'me' },
    reviews: [] as PastReview[],
    /** Why it does not take all; it takes nothing then, but for what `takes` says. */
    failure: undefined as SendFailure | undefined,
    takes: undefined as 'review' | undefined,
    /** Is waited for before it answers a sending, and before the question. */
    answer: undefined as Promise<void> | undefined,
    question: undefined as Promise<void> | undefined,
    /** The present by its own clock, when it tells it. */
    answeredAt: undefined as number | undefined,
  };
  const asked: (string | undefined)[] = [];
  const sent: Changes[] = [];
  const send: Writing['send'] = async (changes, onArrived) => {
    sent.push(changes);
    await now.answer;
    const { failure, takes } = now;
    const isTaken = failure === undefined;
    const review = `PRR_${sent.length}`;
    if (isTaken || takes !== undefined) {
      await onArrived({
        ...(changes.review && { review }),
        marks: isTaken ? changes.marks : [],
      });
    }
    return failure;
  };
  const answers: Partial<ReviewDependencies> = {
    nowSeconds: () => now.seconds,
    openWriting: async (_repository, _number, author) => {
      asked.push(author);
      await now.question;
      const { answeredAt, head, reviews, viewer } = now;
      const told = answeredAt === undefined ? {} : { answeredAt };
      return { ok: true, value: { viewer, head, reviews, send, ...told } };
    },
    openedPull: async (_repository, number) => {
      const facts = { ...FACTS, number, head: now.head };
      const viewed = new Map([['docs/b.md', 'unviewed' as const]]);
      return {
        ok: true,
        value: openedOf(number, { facts, viewed, viewer: now.viewer }),
      };
    },
    openDiff: async (_pull, askFacts) => {
      const facts = await askFacts();
      const files = [changed('a.txt'), changed('docs/b.md')];
      const value = diffOf(files, {
        facts: (facts.ok && facts.value) || FACTS,
      });
      return { ok: true, value };
    },
  };
  /** What GitHub tells of a review that it took. */
  const tookReview = (more: Partial<PastReview> = {}) => {
    const { body = '', comments = [], commit, verdict } = sent[0]?.review ?? {};
    now.reviews.push({
      ...{ id: 'PRR_9', body, createdAt: now.seconds, commentCount: 1 },
      ...(commit && { commit }),
      ...(verdict && { verdict }),
      comments: comments.map((one) => ({
        ...{ path: one.path, line: one.line },
        body: one.body.replaceAll('\n', '\r\n'),
      })),
      ...more,
    });
  };
  return { answers, asked, now, sent, tookReview };
};

export const LOST: SendFailure = { kind: 'unknown', isReview: true };

/** Opens a window over some work that waits. */
export const openWindow = async (
  { answers }: ReturnType<typeof world>,
  waits: readonly UnsentOperation[] = [COMMENT, TICK],
  files = memoryFiles(),
  replaced: Partial<ReviewDependencies> = {},
) => {
  if (waits.length > 0) {
    await files.append(OWNER, waits);
  }
  const made = reviewSetup({ ...answers, unsent: files, ...replaced });
  await made.read();
  const { press, reviewer, told } = made;
  /** What the page shows: the last word of the host, with what was written since. */
  const shown = () => {
    const { draft } = reviewer.shown();
    return draft?.kind === 'draft' ? draft : undefined;
  };
  /** Writes into the form, as the page does at each letter. */
  const write = (message: string, verdict: Verdict = 'comment') =>
    press({
      ...{ kind: 'draft', turn: shown()?.turn ?? 0 },
      ...{ verdict, message },
    });
  return {
    ...{ ...made, files, write },
    end: () => told('sent'),
    turn: () => shown()?.turn ?? 0,
    form: () => [shown()?.verdict, shown()?.message],
    /** Presses `Send to GitHub`, after writing when there is something to write. */
    send: async (...words: Partial<Parameters<typeof write>>) => {
      const [message, verdict] = words;
      if (message !== undefined) {
        await write(message, verdict);
      }
      await press({ kind: 'send', turn: shown()?.turn ?? 0 });
    },
    /** What is on the disk. */
    kept: () => [...files.kept.values()].flat(),
  };
};
