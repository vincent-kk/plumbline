import type { Followed } from '#core/features/graph/actions/types/facts';
import type { StepRunner } from '#core/features/graph/actions/types/operationSpec';
import { listedCommit } from '#core/features/graph/actions/lib/facts/listedCommit';
import type { Sha } from '#core/tools/git';

/**
 * Asks a remote where one of its references is now.
 * @returns Its commit there, or nothing when the remote has no such reference. It ends the run when the remote does not answer.
 */
export async function askRemote(
  steps: Pick<StepRunner, 'run'>,
  { remote, remoteRef: ref }: Omit<Followed, 'ref'>,
): Promise<Sha | undefined> {
  const call = { form: 'remote-ref', remote, ref } as const;
  return listedCommit(await steps.run('check', call), ref);
}
