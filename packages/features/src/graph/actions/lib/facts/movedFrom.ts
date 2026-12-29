import type { GraphHead } from '#features/graph/data';
import type { Sha } from '@plumbline/tools/git';
import type { StepRunner } from '../../types/operationSpec';

/** Tells where `HEAD` was and where it is, each missing on a branch without a commit. */
export async function movedFrom(
  steps: Pick<StepRunner, 'refs'>,
  old: GraphHead,
): Promise<{ readonly before?: Sha; readonly after?: Sha }> {
  const { head } = await steps.refs();
  return {
    ...(old.kind !== 'unborn' && { before: old.commit }),
    ...(head.kind !== 'unborn' && { after: head.commit }),
  };
}
