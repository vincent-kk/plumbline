import type { PullRequestRef } from '../../types/pulls';
import { cutTitle } from './cutTitle';

/** A time of an answer in Unix seconds, or `undefined` for anything else. */
const secondsOf = (value: unknown) => {
  const at = typeof value === 'string' ? Date.parse(value) / 1000 : NaN;
  return Number.isFinite(at) ? at : undefined;
};

/**
 * Reads what a pull request may lack in an answer.
 * @returns Only the fields that are there and of the right type.
 */
export function readPullExtras(
  title: unknown,
  created: unknown,
  closed: unknown,
): Pick<PullRequestRef, 'title' | 'createdAt' | 'closedAt'> {
  const createdAt = secondsOf(created);
  const closedAt = secondsOf(closed);
  return {
    ...(typeof title === 'string' &&
      title !== '' && { title: cutTitle(title) }),
    ...(createdAt !== undefined && { createdAt }),
    ...(closedAt !== undefined && { closedAt }),
  };
}
