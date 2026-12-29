import { performance } from 'node:perf_hooks';
import type {
  GithubClient,
  GithubRepository,
  OpenedPull,
  SendFailure,
  ViewedMark,
} from '@plumbline/core/tools/github';
import type {
  NewReview,
  ReviewComment,
} from '@plumbline/core/src/tools/github/types/writing';
import { matchReview } from '#vscode/features/pull-request/host/lib/send/matchReview';
import type { Places } from './choosePlaces';

/** What became of one case. */
export interface CaseEnd {
  readonly name: string;
  readonly isRight: boolean;
  /** How long the requests took that write. */
  readonly ms: number;
  readonly seen: Readonly<Record<string, number>>;
  /** What GitHub said to a refusal, or what failed. */
  readonly words: readonly string[];
}

/** What the cases are run with. */
export interface CaseNeeds {
  readonly client: Pick<GithubClient, 'openWriting' | 'openedPull'>;
  readonly repository: GithubRepository;
  readonly opened: OpenedPull;
  readonly places: Places;
  /** Whether a review is also sent for a commit that is not in the pull request. */
  readonly isForOther: boolean;
  /** The rest between two requests that write. */
  readonly restMs: number;
}

/** What the reviews say, which stay on GitHub until the user deletes them. */
export const SAYS = {
  review: 'A review to see how GitHub answers. It can be deleted.',
  changed: 'A comment on a line that changed. It can be deleted.',
  beside: 'A comment on a line beside a change. It can be deleted.',
  other: 'A review of a commit that is not in here. It can be deleted.',
} as const;

/** How many files are marked by one request. */
const SIZES = [1, 25, 50] as const;

const wordsOf = (failure: SendFailure): readonly string[] => {
  switch (failure.kind) {
    case 'refused':
      return failure.words;
    case 'not-sent':
      return [`not sent: ${failure.failure.kind}`];
    case 'unknown':
      return ['no answer: look at the page of the pull request'];
  }
};

/**
 * Sends to a pull request what the extension can send, by its own code, one case after the other. It ends with the first
 * case after which nobody knows what GitHub has.
 */
export async function* sendCases({
  client,
  isForOther,
  opened,
  places,
  repository,
  restMs,
}: CaseNeeds): AsyncGenerator<CaseEnd> {
  const { base, head, number } = opened.facts;
  const rest = () => new Promise((done) => setTimeout(done, restMs));
  /** Opens the way to write and sends one request. */
  const send = async (marks: readonly ViewedMark[], review?: NewReview) => {
    await rest();
    const writing = await client.openWriting(repository, number);
    if (!writing.ok || writing.value === undefined) {
      const why = writing.ok ? 'no such pull request' : writing.error.kind;
      throw new Error(`the question before it failed: ${why}`);
    }
    if (writing.value.head !== head) {
      throw new Error('the pull request has new commits; run this again');
    }
    let id: string | undefined;
    let count = 0;
    const started = performance.now();
    const failure = await writing.value.send(
      { marks, ...(review && { review }) },
      async (arrived) => {
        id = arrived.review ?? id;
        count += arrived.marks.length;
      },
    );
    const ms = Math.round(performance.now() - started);
    return { count, failure, id, ms };
  };
  const isUnknown = (failure: SendFailure | undefined) =>
    failure?.kind === 'unknown';

  const { beside, changed } = places;
  const comments: readonly ReviewComment[] = [
    { ...changed, body: SAYS.changed },
    ...(beside ? [{ ...beside, body: SAYS.beside }] : []),
  ];
  const reviewWith = (body: string): NewReview => ({
    ...{ commit: head, verdict: 'comment', body, comments },
  });

  // A review with comments alone, and with a text only if GitHub does not take that.
  const at = Date.now() / 1000;
  let sent = reviewWith('');
  let taken = await send([], sent);
  const seen = { comments: comments.length };
  yield {
    ...{ name: 'review-without-text', isRight: taken.id !== undefined },
    ...{ ms: taken.ms, seen },
    words: taken.failure ? wordsOf(taken.failure) : [],
  };
  if (isUnknown(taken.failure)) {
    return;
  }
  if (taken.id === undefined) {
    sent = reviewWith(SAYS.review);
    taken = await send([], sent);
    yield {
      ...{ name: 'review-with-text', isRight: taken.id !== undefined },
      ...{ ms: taken.ms, seen },
      words: taken.failure ? wordsOf(taken.failure) : [],
    };
    if (isUnknown(taken.failure)) {
      return;
    }
  }

  // The review has to be found by what it says, as after an answer that was lost.
  if (taken.id !== undefined) {
    await rest();
    const started = performance.now();
    const looked = await client.openWriting(repository, number, opened.viewer);
    const reviews = (looked.ok && looked.value?.reviews) || [];
    const attempt = {
      ...{ ...sent, id: 'check', at },
      comments: comments.map((one) => ({ ...one, id: '', commit: head })),
    };
    const found = matchReview(attempt, reviews, new Set());
    yield {
      ...{ name: 'look-up', isRight: found?.id === taken.id },
      ms: Math.round(performance.now() - started),
      seen: { reviews: reviews.length },
      words: looked.ok ? [] : [looked.error.kind],
    };
  }

  // Only files that were not read are marked, and all of them are unmarked again.
  const unread = [...opened.viewed]
    .filter(([, state]) => state === 'unviewed')
    .map(([path]) => path);
  for (const size of SIZES.filter((one) => one <= unread.length)) {
    for (const isViewed of [true, false]) {
      const marks = unread.slice(0, size).map((path) => ({ path, isViewed }));
      const { count, failure, ms } = await send(marks);
      yield {
        name: `${isViewed ? 'mark' : 'unmark'}-${size}`,
        ...{ isRight: count === size, ms, seen: { marks: count } },
        words: failure ? wordsOf(failure) : [],
      };
      if (isUnknown(failure)) {
        return;
      }
    }
  }
  await rest();
  const started = performance.now();
  const after = await client.openedPull(repository, number);
  const viewed = after.ok ? after.value?.viewed : undefined;
  const changedMarks = [...opened.viewed].filter(
    ([path, state]) => viewed?.get(path) !== state,
  );
  yield {
    name: 'marks-as-before',
    isRight: viewed !== undefined && changedMarks.length === 0,
    ms: Math.round(performance.now() - started),
    seen: { files: opened.viewed.size, changed: changedMarks.length },
    words: after.ok ? [] : [after.error.kind],
  };

  if (isForOther) {
    const { failure, id, ms } = await send([], {
      ...{ commit: base.commit, verdict: 'comment', body: SAYS.other },
      comments: [],
    });
    // Either answer is one that the extension can tell the user; it is only to be known.
    yield {
      ...{ name: 'review-of-another-commit', isRight: !isUnknown(failure), ms },
      seen: { taken: id === undefined ? 0 : 1 },
      words: failure ? wordsOf(failure) : [],
    };
  }
}
