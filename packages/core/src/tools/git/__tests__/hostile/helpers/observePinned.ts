import type { GitRunner } from '#core/tools/git/types/gitRunner';
import type { BlameObservation } from './blameObservation';
import { observeBlameOutput } from './observeBlameOutput';

/**
 * Blames through the invocation layer, as every product module will.
 *
 * @param runner - The layer, created with the environment under test.
 * @param extra - Arguments between `--porcelain` and the revision.
 */
export async function observePinned(
  runner: GitRunner,
  root: string,
  revision: string,
  file: string,
  extra: readonly string[] = [],
): Promise<BlameObservation> {
  const result = await runner.run({ root }, [
    'blame',
    '--porcelain',
    ...extra,
    revision,
    '--',
    file,
  ]);
  return result.ok
    ? observeBlameOutput(Buffer.from(result.value))
    : { error: `${result.error.kind}` };
}
