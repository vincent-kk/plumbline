import type { Unsent, UnsentDraft, UnsentOperation } from '../../types/unsent';
import { hasWords, isSameWords } from './words';

/** Nothing that waits. */
export const NOTHING_UNSENT: Unsent = {
  ...{ ticks: new Map(), marks: new Map(), comments: [] },
  ...{ attempts: [], reviews: new Set() },
};

/** Tells what waits after some more operations, of which a later one about the same thing counts. */
export function foldUnsent(
  before: Unsent,
  operations: readonly UnsentOperation[],
): Unsent {
  const ticks = new Map(before.ticks);
  const marks = new Map(before.marks);
  const comments = new Map(before.comments.map((one) => [one.id, one]));
  const attempts = new Map(before.attempts.map((one) => [one.id, one]));
  const reviews = new Set(before.reviews);
  let { draft, taken } = before;
  for (const operation of operations) {
    switch (operation.op) {
      case 'tick': {
        const { blob, isViewed, path } = operation;
        ticks.set(path, { blob, isViewed });
        break;
      }
      case 'untick': {
        const { path, was } = operation;
        const now = ticks.get(path);
        const isThat =
          now?.isViewed === was?.isViewed && now?.blob === was?.blob;
        if (was === undefined || isThat) {
          ticks.delete(path);
        }
        break;
      }
      case 'mark': {
        const { blob, isViewed, path } = operation;
        marks.set(path, { blob, isViewed });
        break;
      }
      case 'comment': {
        const { body, commit, id, line, path, startLine } = operation;
        comments.set(id, {
          ...{ id, commit, path, line, body },
          ...(startLine !== undefined && { startLine }),
        });
        break;
      }
      case 'drop':
        comments.delete(operation.id);
        break;
      case 'draft': {
        const { body, verdict } = operation;
        const next: UnsentDraft = { verdict, body };
        draft = hasWords(next) ? next : undefined;
        break;
      }
      case 'attempt': {
        const { at, body, commit, githubAt, id, verdict } = operation;
        attempts.set(id, {
          ...{ id, at, commit, verdict, body, comments: operation.comments },
          ...(githubAt !== undefined && { githubAt }),
        });
        break;
      }
      case 'lost': {
        const { at, id } = operation;
        const attempt = attempts.get(id);
        if (attempt !== undefined) {
          attempts.set(id, { ...attempt, lostAt: at });
        }
        break;
      }
      case 'arrived': {
        const attempt = attempts.get(operation.id);
        if (attempt !== undefined) {
          const { body, verdict } = attempt;
          attempt.comments.forEach(({ id }) => comments.delete(id));
          taken = { id: operation.id, verdict, body };
          draft = isSameWords(draft, taken) ? undefined : draft;
          attempts.delete(operation.id);
        }
        break;
      }
      case 'closed':
        attempts.delete(operation.id);
        break;
      case 'review':
        reviews.add(operation.id);
        break;
    }
  }
  return {
    ...{ ticks, marks, reviews, comments: [...comments.values()] },
    attempts: [...attempts.values()],
    ...(draft && { draft }),
    ...(taken && { taken }),
  };
}
