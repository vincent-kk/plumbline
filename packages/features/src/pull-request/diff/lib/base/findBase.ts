import type { GitRunner, Result } from '@plumbline/tools/git';
import type { PullFacts } from '@plumbline/tools/github';
import type { PullBase } from '../../types/pullBase';
import type { AskedPull, PullDiffFailure } from '../../types/pullDiff';
import { bringCommits } from '../fetch/bringCommits';
import { gitFailure } from '../gitFailure';
import { findMergedBase } from './findMergedBase';
import { isShallow } from './isShallow';
import { mergeBase } from './mergeBase';

/**
 * Finds the commit a pull request is compared with, by the rules of `DETAIL.md`.
 * @param givesIds - Whether the server gives commits by their ids; else none is asked for.
 * @returns It, never the head itself; `base-not-found`; or the failure.
 */
export async function findBase(
  runner: GitRunner,
  pull: AskedPull,
  { merge, head, base }: PullFacts,
  givesIds: boolean,
  signal?: AbortSignal,
): Promise<Result<PullBase, PullDiffFailure>> {
  if (merge !== undefined) {
    const merged = await findMergedBase(runner, pull.wt, merge, head, signal);
    if (!merged.ok) {
      return { ok: false, error: gitFailure(merged.error) };
    }
    if (merged.value !== undefined && merged.value.commit !== head) {
      return { ok: true, value: merged.value };
    }
  }
  if (givesIds) {
    const failure = await bringCommits(runner, pull, [base.commit], signal);
    if (failure !== undefined && failure !== 'id-refused') {
      return { ok: false, error: failure };
    }
  }
  const found = await mergeBase(runner, pull.wt, base.commit, head, signal);
  if (!found.ok) {
    return { ok: false, error: gitFailure(found.error) };
  }
  if (found.value !== undefined && found.value.commit !== head) {
    return { ok: true, value: found.value };
  }
  const shallow = await isShallow(runner, pull.wt, signal);
  return {
    ok: false,
    error: {
      kind: 'base-not-found',
      ...(shallow.ok && shallow.value && { isShallow: true }),
    },
  };
}
