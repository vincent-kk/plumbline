import type { GitRunner, Result } from '@plumbline/tools/git';
import type { GithubFailure, PullFacts } from '@plumbline/tools/github';
import type { AskedPull, PullDiff, PullDiffFailure } from '../types/pullDiff';
import { findBase } from './base/findBase';
import { changesFailure } from './changes/changesFailure';
import { findDifference } from './changes/findDifference';
import { readChanges } from './changes/readChanges';
import { bringHead } from './fetch/bringHead';

/** Asks GitHub for the facts of a pull request; `undefined` when there is none. */
export type AskFacts = (
  signal?: AbortSignal,
) => Promise<Result<PullFacts | undefined, GithubFailure>>;

/** A failure, with the facts when GitHub had given them. */
type Opened =
  | { readonly ok: true; readonly value: PullDiff }
  | {
      readonly ok: false;
      readonly error: PullDiffFailure;
      readonly facts?: PullFacts;
    };

/**
 * Opens the diff of a pull request because the user asked for it.
 * @param askFacts - Called once, and once more when the head moved meanwhile.
 * @param onFacts - Called with the facts before anything is fetched.
 * @param signal - Ends the work, a running fetch included.
 */
export async function openPullDiff(
  runner: GitRunner,
  askFacts: AskFacts,
  pull: AskedPull,
  onFacts: (facts: PullFacts) => void,
  signal?: AbortSignal,
): Promise<Opened> {
  for (let isRetry = false; ; isRetry = true) {
    const asked = await askFacts(signal);
    if (!asked.ok) {
      const { error: failure } = asked;
      const isEnded = failure.kind === 'cancelled';
      return {
        ok: false,
        error: isEnded ? failure : { kind: 'github', failure },
      };
    }
    const facts = asked.value;
    if (facts === undefined) {
      return { ok: false, error: { kind: 'no-such-pull' } };
    }
    onFacts(facts);
    const brought = await bringHead(runner, pull, facts, signal);
    if (!brought.ok) {
      if (brought.error.kind === 'head-not-found' && !isRetry) {
        continue;
      }
      return { ...brought, facts };
    }
    const { givesIds } = brought.value;
    const base = await findBase(runner, pull, facts, givesIds, signal);
    if (!base.ok) {
      return { ...base, facts };
    }
    const { head } = facts;
    const { commit, isOneOfSeveral } = base.value;
    const files = await readChanges(
      runner,
      pull.wt,
      { base: commit, head },
      signal,
    );
    if (!files.ok) {
      return { ok: false, error: changesFailure(files.error), facts };
    }
    const differs = findDifference(files.value, facts);
    return {
      ok: true,
      value: {
        facts,
        base: commit,
        files: files.value,
        ...(differs && { differs }),
        ...(isOneOfSeveral && { severalBases: true }),
      },
    };
  }
}
