import type { GitRunner, Result } from '@plumbline/tools/git';
import type { PullFacts } from '@plumbline/tools/github';
import type { AskedPull, PullDiffFailure } from '../../types/pullDiff';
import { gitFailure } from '../gitFailure';
import { bringCommits } from './bringCommits';
import { fetchFromPull } from './fetchFromPull';
import { missingCommits } from './missingCommits';

/**
 * Brings the head of a pull request, together with the commit its base is found from. A server
 * that refuses ids is asked for the head by the number of the pull request.
 * @returns Once the head is there, whether the server gives commits by their ids; else
 *   `head-not-found` when the pull request has another head by now, or the failure.
 */
export async function bringHead(
  runner: GitRunner,
  pull: AskedPull,
  { head, merge, base }: PullFacts,
  signal?: AbortSignal,
): Promise<Result<{ readonly givesIds: boolean }, PullDiffFailure>> {
  const ids = [merge ?? base.commit, head];
  const first = await bringCommits(runner, pull, ids, signal);
  if (first === undefined) {
    return { ok: true, value: { givesIds: true } };
  }
  if (first !== 'id-refused') {
    return { ok: false, error: first };
  }
  const reference = `refs/pull/${pull.number}/head`;
  const second = await fetchFromPull(runner, pull, [reference], signal);
  if (second !== undefined) {
    const error: PullDiffFailure =
      second === 'id-refused' ? { kind: 'fetch-failed' } : second;
    return { ok: false, error };
  }
  const missing = await missingCommits(runner, pull.wt, [head], signal);
  if (!missing.ok) {
    return { ok: false, error: gitFailure(missing.error) };
  }
  return missing.value.length === 0
    ? { ok: true, value: { givesIds: false } }
    : { ok: false, error: { kind: 'head-not-found' } };
}
