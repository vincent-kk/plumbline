import type { GitError } from '@plumbline/tools/git';
import type { PullDiffFailure } from '../../types/pullDiff';
import { fetchFailure } from '../fetch/fetchFailure';
import { gitFailure } from '../gitFailure';

/** What only a fetch meets, and the user can mend. */
const OF_THE_HOST: readonly PullDiffFailure['kind'][] = [
  'git-sign-in',
  'git-host-key',
];

/** Tells why no diff was read; in a partial clone git may have had to fetch contents. */
export function changesFailure(error: GitError): PullDiffFailure {
  const failure = fetchFailure(error);
  return failure !== 'id-refused' && OF_THE_HOST.includes(failure.kind)
    ? failure
    : gitFailure(error);
}
