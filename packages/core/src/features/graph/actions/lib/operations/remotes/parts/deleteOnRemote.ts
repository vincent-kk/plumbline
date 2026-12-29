import type { RemoteBranchFacts } from '#core/features/graph/actions/types/facts';
import type { StepRunner } from '#core/features/graph/actions/types/operationSpec';
import type { Operations } from '#core/features/graph/actions/types/operations';
import { pushWords } from '#core/features/graph/actions/lib/command/pushWords';
import { Unfinished } from '#core/features/graph/actions/lib/engine/runEnds';
import { isStaleAt } from '#core/features/graph/actions/lib/facts/isStaleAt';
import { askRemote } from './askRemote';

type Steps = Pick<StepRunner, 'addressOf' | 'push' | 'refs' | 'run'>;

/**
 * Deletes a branch on its remote while it is where it was last fetched. git refuses with the same words when it has other
 * commits there and when it is gone, as after a merge on the website. So the remote is asked then: a branch that is gone
 * loses its name here too, and another one stays.
 */
export async function deleteOnRemote(
  steps: Steps,
  { commit: expected, ref: kept, remote, remoteRef: ref }: RemoteBranchFacts,
): Promise<
  Pick<Operations['delete-remote-branch']['done'], 'pushed' | 'wasGoneOnRemote'>
> {
  try {
    const call = { form: 'push-delete', remote, ref, expected } as const;
    const typed = pushWords(remote, '', ref);
    return { pushed: await steps.push('remote', call, typed) };
  } catch (error) {
    if (!(error instanceof Unfinished) || error.step.end.kind !== 'exited') {
      throw error;
    }
    const address = await steps.addressOf(remote);
    if (!isStaleAt(error.step.end.stdout, address)) {
      throw error;
    }
    // Without an answer the first failure is what is told.
    const there = await askRemote(steps, { remote, remoteRef: ref }).catch(
      () => {
        throw error;
      },
    );
    if (there !== undefined) {
      throw there === expected
        ? error
        : new Unfinished({ ...error.step, remoteMoved: true });
    }
  }
  const { remoteBranches } = await steps.refs();
  const left = remoteBranches.find((one) => one.ref === kept);
  // A fetch elsewhere can have removed it meanwhile, or brought a new one.
  if (left?.commit === expected) {
    const call = { form: 'forget-remote-branch', ref: left.ref } as const;
    await steps.run('forget', { ...call, expected });
  }
  return { pushed: [], wasGoneOnRemote: true };
}
