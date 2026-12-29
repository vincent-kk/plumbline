import type { PullThread } from '@plumbline/core/tools/github';
import { wordsOf } from './wordsOf';

/** A conversation made of a comment that was sent, until GitHub tells of it itself. */
export interface SentThread extends PullThread {
  /** The id by which GitHub took it. */
  readonly review: string;
  /** How many conversations that review began. */
  readonly outOf: number;
  /** Which one it is of those of the review with the same words, from 1. */
  readonly nth: number;
  readonly isSent: true;
}

const isSent = (thread: PullThread | SentThread) => 'isSent' in thread;

/**
 * Leaves out what was sent and is told by GitHub too, so that each conversation is there once, whichever came first.
 * GitHub answers a review with the id of that alone. So as many of a review are left as GitHub does not tell yet, and those
 * first whose words it does not tell either, or not as often.
 */
export function withoutTwice(
  threads: readonly PullThread[],
): readonly PullThread[] {
  const all: readonly (PullThread | SentThread)[] = threads;
  const told = all.filter((one) => !isSent(one));
  const sent = Map.groupBy(all.filter(isSent), ({ review }) => review);
  const left = [...sent].flatMap(([review, own]) => {
    const there = told.filter((one) => one.review === review).map(wordsOf);
    const missing = (own[0]?.outOf ?? 0) - there.length;
    const isTold = (one: SentThread) =>
      there.filter((words) => words === wordsOf(one)).length >= one.nth;
    return own
      .toSorted((a, b) => Number(isTold(a)) - Number(isTold(b)))
      .slice(0, Math.max(0, missing));
  });
  return [...told, ...left];
}
