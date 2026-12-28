import type { ReadPull, SendingParts } from '../../types/sending';
import type { SendPlan } from './planSend';

/**
 * Writes the marks down before they leave, so that a press that comes later knows that GitHub can have them. It fails when
 * that was not written, or what waits could not be read.
 * @returns Those that still wait as they were planned.
 */
export async function noteLeaving(
  work: SendingParts['work'],
  open: ReadPull,
  marks: SendPlan['marks'],
): Promise<SendPlan['marks']> {
  if (marks.length === 0) {
    return marks;
  }
  await work.note(
    open,
    marks.map(
      ({ blob, isViewed, path }) =>
        ({ op: 'mark', path, isViewed, blob }) as const,
    ),
  );
  const { ticks } = await work.reread(open);
  return marks.filter(({ blob, isViewed, path }) => {
    const now = ticks.get(path);
    return now?.isViewed === isViewed && now.blob === blob;
  });
}
