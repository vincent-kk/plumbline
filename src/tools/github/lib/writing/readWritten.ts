import { REFUSAL_WORDS } from '../../constants/writing';
import type { Arrived, Changes, SendFailure } from '../../types/writing';
import type { QueryAnswer } from '../client/askQuery';
import { markPart, REVIEW_PART } from './buildWrite';

/** What became of the parts of one request. */
export interface Written {
  readonly arrived: Arrived;
  readonly failure?: SendFailure;
}

interface AnswerError {
  readonly type?: unknown;
  readonly extensions?: unknown;
  readonly path?: unknown;
  readonly message?: unknown;
}

/** Whether GitHub decided against something. A failure of its own has neither, and the work can be done all the same. */
const isDecided = ({ extensions, type }: AnswerError) =>
  typeof type === 'string' ||
  (typeof extensions === 'object' && extensions !== null);

const wordsOf = (errors: readonly AnswerError[]) =>
  [...new Set(errors.map(({ message }) => String(message ?? '')))]
    .filter((words) => words !== '')
    .slice(0, REFUSAL_WORDS.refusals)
    .map((words) => words.slice(0, REFUSAL_WORDS.characters));

/** Reads what became of each part of a request that writes. Whatever the answer does not tell is unknown. */
export function readWritten(
  { data, errors }: QueryAnswer,
  { marks, review }: Changes,
): Written {
  const found = new Map<string, unknown>(Object.entries(data ?? {}));
  const all: readonly AnswerError[] = Array.isArray(errors)
    ? errors.map((one: AnswerError | null) => one ?? {})
    : [];
  const parts: readonly unknown[] = [
    REVIEW_PART,
    ...marks.map((_, index) => markPart(index)),
  ];
  const fateOf = (part: string, isThere: boolean) => {
    if (isThere) {
      return 'arrived';
    }
    // An error that names no part is about all that are missing: GitHub refuses the form of a request by the path
    // `mutation`, and then does nothing of it.
    const about = all.filter(
      ({ path }) =>
        !Array.isArray(path) || path[0] === part || !parts.includes(path[0]),
    );
    return about.length > 0 && about.every(isDecided) ? 'refused' : 'unknown';
  };
  const { pullRequestReview } = (found.get(REVIEW_PART) ?? {}) as {
    pullRequestReview?: { id?: unknown } | null;
  };
  const id = pullRequestReview?.id;
  // A review was made when its part is there, and which one is not known without its id.
  const isMade = Boolean(found.get(REVIEW_PART));
  const ofReview =
    review &&
    (isMade && typeof id !== 'string'
      ? 'unknown'
      : fateOf(REVIEW_PART, isMade));
  const ofMarks = marks.map((_, index) => {
    const part = markPart(index);
    return fateOf(part, Boolean(found.get(part)));
  });
  const fates = [ofReview, ...ofMarks];
  const failure: SendFailure | undefined = fates.includes('unknown')
    ? { kind: 'unknown', isReview: ofReview === 'unknown' }
    : fates.includes('refused')
      ? { kind: 'refused', words: wordsOf(all) }
      : undefined;
  return {
    arrived: {
      ...(ofReview === 'arrived' && { review: String(id) }),
      marks: marks.filter((_, index) => ofMarks[index] === 'arrived'),
    },
    ...(failure && { failure }),
  };
}
