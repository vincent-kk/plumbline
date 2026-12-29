import type { GithubClient, Writing } from '@plumbline/core/tools/github';
import type { ReviewCase } from '../reviewCase';

const REFUSED = {
  kind: 'refused',
  words: ['Pull request review thread line must be part of the diff'],
} as const;
const MARKS_REFUSED = {
  kind: 'refused',
  words: ['Could not mark the file as viewed'],
} as const;
const LOST = { kind: 'unknown', isReview: true } as const;

/** Whose review it is, and for which commit. */
type Asked = Pick<Writing, 'head' | 'viewer'>;

/** Makes up what becomes of a review that is sent. Nothing leaves the browser. */
export function createWriting(
  sending: ReviewCase['sending'],
  asked: Asked,
  wait: () => Promise<unknown>,
): Awaited<ReturnType<GithubClient['openWriting']>> {
  if (sending === 'needs-sign-in') {
    return { ok: false, error: { kind: 'auth-required' } };
  }
  return {
    ok: true,
    value: {
      ...{ ...asked, reviews: [] },
      send: async ({ marks, review }, onArrived) => {
        await wait();
        if (sending === 'refused' || sending === 'no-answer') {
          return sending === 'refused' ? REFUSED : LOST;
        }
        const isPart = sending === 'marks-refused';
        await onArrived({
          marks: isPart ? [] : marks,
          ...(review && { review: 'made-up' }),
        });
        return isPart ? MARKS_REFUSED : undefined;
      },
    },
  };
}
