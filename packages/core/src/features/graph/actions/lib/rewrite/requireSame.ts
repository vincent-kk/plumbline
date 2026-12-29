import type { StepRunner } from '#core/features/graph/actions/types/operationSpec';
import type {
  RawCommit,
  WantedCommit,
} from '#core/features/graph/actions/types/rawCommit';
import { refuse } from '../engine/refuse';

const isSame = (one: Uint8Array, other: Uint8Array) =>
  Buffer.compare(one, other) === 0;

const isAsWanted = (stored: RawCommit, wanted: WantedCommit) =>
  stored.tree === wanted.tree &&
  stored.parents.join() === wanted.parents.join() &&
  stored.encoding === wanted.encoding &&
  isSame(stored.author, wanted.author) &&
  isSame(stored.message, wanted.message);

/**
 * Reads new commits back and refuses unless each is what it was to be: git tidies names and dates
 * on its own, and a program for signing or a setting may do more.
 */
export async function requireSame(
  steps: Pick<StepRunner, 'rawCommits'>,
  made: readonly WantedCommit[],
): Promise<void> {
  const stored = await steps.rawCommits(made.map(({ commit }) => commit));
  made.forEach((wanted, at) => {
    const found = stored[at];
    if (found === undefined || !isAsWanted(found, wanted)) {
      refuse('author-not-kept', { commit: wanted.commit });
    }
  });
}
