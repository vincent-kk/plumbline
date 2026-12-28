import type { NumberedPulls } from '../../types/pulls';
import { readGraphqlPull } from './readGraphqlPull';

/** The field of the query for the number at a place. */
export const numberField = (index: number) => `p${index}`;

/** GitHub's name for the type of an issue. */
const ISSUE = 'Issue';

/** The type of the error by which GitHub says that a number is of nothing. */
const NOTHING = 'NOT_FOUND';

/** Gives the fields GitHub says there is nothing for. */
const missingFields = (errors: unknown): ReadonlySet<string> =>
  new Set(
    (Array.isArray(errors) ? errors : [])
      .filter((error: { type?: unknown } | null) => error?.type === NOTHING)
      .map(({ path }: { path?: unknown }) => String(path)),
  );

/**
 * Reads the pull requests of some numbers out of the repository's field of an answer.
 * @param numbers - The numbers in the order asked.
 * @param errors - The errors beside the answer, each about one number.
 */
export function readNumberedPulls(
  repository: Readonly<Record<string, unknown>>,
  numbers: readonly number[],
  errors: unknown,
): NumberedPulls {
  const missing = missingFields(errors);
  const read = numbers.map((number, index) => {
    const node = repository[numberField(index)];
    const pull = readGraphqlPull(node);
    const { __typename: type } = (node ?? {}) as { __typename?: unknown };
    return {
      number,
      pull: pull?.number === number ? pull : undefined,
      isIssue: type === ISSUE,
      isNothing: missing.has(`repository,${numberField(index)}`),
    };
  });
  return {
    pulls: read.flatMap(({ pull }) => pull ?? []),
    noPulls: read
      .filter(({ isIssue, isNothing }) => isIssue || isNothing)
      .map(({ number }) => number),
  };
}
