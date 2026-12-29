import type { Followed } from '#core/features/graph/actions/types/facts';
import type { StepRunner } from '#core/features/graph/actions/types/operationSpec';
import type { GoneBranch } from '#core/features/graph/actions/types/operations';
import { askRemote } from './askRemote';

/**
 * Asks a remote whether it has no more what a branch follows, after a fetch that did not bring it. What a fetch leaves out can
 * also be left out by a setting, and it keeps the name here, so that alone proves nothing.
 * @returns The branch, or nothing when the remote has it. It ends the run when the remote does not answer.
 */
export async function goneBranch(
  steps: Pick<StepRunner, 'refs' | 'run'>,
  followed: Followed,
): Promise<GoneBranch | undefined> {
  if ((await askRemote(steps, followed)) !== undefined) {
    return undefined;
  }
  const { ref } = followed;
  const { remoteBranches } = await steps.refs();
  const commit = remoteBranches.find((one) => one.ref === ref)?.commit;
  return { ref, ...(commit !== undefined && { commit }) };
}
