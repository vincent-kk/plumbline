import { graphqlFailure } from '../pulls/graphqlFailure';
import type { QueryAnswer } from '../client/askQuery';

/** Where the query for a review has the checks in its answer; a longer path is inside them. */
const CHECKS_PATH = 'repository,pullRequest,commits';

/** Tells whether GitHub refused the checks of a pull request to the token, and nothing else. */
export function areChecksRefused({ errors }: QueryAnswer): boolean {
  return (
    Array.isArray(errors) &&
    graphqlFailure(errors)?.kind === 'auth-required' &&
    errors.every((error: { type?: unknown; path?: unknown } | null) =>
      `${String(error?.path)},`.startsWith(`${CHECKS_PATH},`),
    )
  );
}
