import type { TestRepository } from '#tools/__tests__/helpers/testRepository';
import type { BlameObservation } from './blameObservation';
import { observeBlameOutput } from './observeBlameOutput';

/**
 * Blames with a plain `git blame` from the test helper: the control run that shows a
 * hostile setting is in effect when nothing is pinned.
 *
 * @param env - Extra variables, such as a hostile global configuration.
 */
export function observeUnpinned(
  repository: TestRepository,
  revision: string,
  file: string,
  env: Readonly<Record<string, string>> = {},
): BlameObservation {
  const outcome = repository.run(
    ['blame', '--porcelain', revision, '--', file],
    { env, allowFail: true },
  );
  return outcome.code === 0
    ? observeBlameOutput(outcome.stdout)
    : { error: outcome.stderr.split('\n')[0] ?? '' };
}
