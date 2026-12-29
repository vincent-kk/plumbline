import { GIT_SUBCOMMAND, type GitRunner, type Sha } from '@plumbline/tools/git';
import type { AskedPull, PullDiffFailure } from '../../types/pullDiff';
import { gitFailure } from '../gitFailure';
import { fetchFromPull } from './fetchFromPull';
import { missingCommits } from './missingCommits';

/** Makes `rev-parse` print the hash a repository names its objects with. */
const SHOW_OBJECT_FORMAT = '--show-object-format';

/** The length of an id in each format. */
const ID_LENGTH: Readonly<Record<string, number>> = { sha1: 40, sha256: 64 };

/**
 * Brings the commits a repository lacks, in one fetch.
 * @param ids - Full commit ids by GitHub's word.
 * @returns `undefined` when all are there; `id-refused` when the server gives none by its id, or
 *   when an id has the length of another object format; or the failure.
 */
export async function bringCommits(
  runner: GitRunner,
  pull: AskedPull,
  ids: readonly Sha[],
  signal?: AbortSignal,
): Promise<PullDiffFailure | 'id-refused' | undefined> {
  const missing = await missingCommits(runner, pull.wt, ids, signal);
  if (!missing.ok) {
    return gitFailure(missing.error);
  }
  if (missing.value.length === 0) {
    return undefined;
  }
  const format = await runner.run(
    pull.wt,
    [GIT_SUBCOMMAND.revParse, SHOW_OBJECT_FORMAT],
    { background: true, signal },
  );
  if (!format.ok) {
    return gitFailure(format.error);
  }
  const length = ID_LENGTH[Buffer.from(format.value).toString().trim()];
  return missing.value.every((id) => id.length === length)
    ? fetchFromPull(runner, pull, missing.value, signal)
    : 'id-refused';
}
