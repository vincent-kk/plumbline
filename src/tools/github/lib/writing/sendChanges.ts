import { MARKS_PER_REQUEST } from '../../constants/writing';
import type { Changes, Writing } from '../../types/writing';
import type { Written } from './readWritten';

/** Divides changes into requests, the review with the first marks. */
function partsOf({ marks, review }: Changes): readonly Changes[] {
  const count = Math.ceil(marks.length / MARKS_PER_REQUEST);
  const least = review === undefined ? 0 : 1;
  return Array.from({ length: Math.max(least, count) }, (_, at) => ({
    marks: marks.slice(at * MARKS_PER_REQUEST, (at + 1) * MARKS_PER_REQUEST),
    ...(at === 0 && review && { review }),
  }));
}

/**
 * Sends changes, each request after the answer of the one before, and ends with the first of which not all arrived.
 * @param send - Sends one request.
 * @param restMs - The rest between two.
 */
export async function sendChanges(
  changes: Changes,
  send: (part: Changes) => Promise<Written>,
  restMs: number,
  onArrived: Parameters<Writing['send']>[1],
): ReturnType<Writing['send']> {
  for (const [at, part] of partsOf(changes).entries()) {
    if (at > 0) {
      await new Promise((done) => setTimeout(done, restMs));
    }
    const { arrived, failure } = await send(part);
    if (arrived.review !== undefined || arrived.marks.length > 0) {
      await onArrived(arrived);
    }
    if (failure !== undefined) {
      return failure;
    }
  }
  return undefined;
}
