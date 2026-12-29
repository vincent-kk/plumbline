import {
  GIT_FETCH,
  GIT_SUBCOMMAND,
  isFetchRemote,
  type GitRunner,
} from '@plumbline/tools/git';
import type { AskedPull, PullDiffFailure } from '../../types/pullDiff';
import { fetchFailure } from './fetchFailure';

/**
 * Fetches commits from the remote of a pull request, as the user asked, in the one form that
 * leaves only objects behind.
 * @param wants - Full commit ids, or the head reference of the pull request.
 * @returns `undefined` once they arrived, `id-refused`, or the failure.
 */
export async function fetchFromPull(
  runner: GitRunner,
  { wt, remote }: AskedPull,
  wants: readonly string[],
  signal?: AbortSignal,
): Promise<PullDiffFailure | 'id-refused' | undefined> {
  if (!isFetchRemote(remote)) {
    return { kind: 'fetch-failed' };
  }
  const fetched = await runner.run(
    wt,
    [GIT_SUBCOMMAND.fetch, ...GIT_FETCH.pull, remote, ...wants],
    { userAction: true, signal },
  );
  return fetched.ok ? undefined : fetchFailure(fetched.error);
}
