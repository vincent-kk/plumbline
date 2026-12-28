import type { QueryAnswer } from '../../client/askQuery';

/** Where the answer to the question that opens a pull request has its branch. */
const BRANCH_PATH = 'repository,pullRequest,headRef,';

/**
 * Takes the errors about the branch of a pull request out of an answer. The branch of a fork can be closed to a token that
 * may read the pull request itself, and the review needs nothing of it.
 * @returns The answer without `errors` when it had no others.
 */
export function withoutBranchErrors(answer: QueryAnswer): QueryAnswer {
  const { errors, ...rest } = answer;
  if (!Array.isArray(errors)) {
    return answer;
  }
  const others = errors.filter(
    (error: { path?: unknown } | null) =>
      !`${String(error?.path)},`.startsWith(BRANCH_PATH),
  );
  return others.length === 0 ? rest : { ...rest, errors: others };
}
