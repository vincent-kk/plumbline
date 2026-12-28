import type { Unsent, UnsentOperation } from '../../types/unsent';
import type { SendPlan } from './planSend';

/**
 * Makes what is to be noted once GitHub has marked files. A tick that was sent waits no more; one that was made since stays.
 * @param ticks - Those that wait now.
 */
export const afterMarks = (
  marks: SendPlan['marks'],
  { ticks }: Pick<Unsent, 'ticks'>,
): readonly UnsentOperation[] =>
  marks.flatMap(({ blob, isViewed, path }): UnsentOperation[] => {
    const now = ticks.get(path);
    const isSent = now?.isViewed === isViewed && now.blob === blob;
    return isSent ? [{ op: 'untick', path, was: { isViewed, blob } }] : [];
  });
