import type { QueryAnswer } from '../client/askQuery';

/** Where the queries for one pull request have it in their answer. */
const PULL_PATH = 'repository,pullRequest';

/**
 * Tells whether GitHub found the repository but no pull request of the number: every error is
 * about that one field. An error about the repository hides one the token may not see.
 */
export function isMissingPull({ errors }: QueryAnswer): boolean {
  return (
    Array.isArray(errors) &&
    errors.every(
      (error: { type?: unknown; path?: unknown } | null) =>
        error?.type === 'NOT_FOUND' && String(error.path) === PULL_PATH,
    )
  );
}
