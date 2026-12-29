import type { Operations } from '@plumbline/core/features/graph/actions';
import type { GoneBranches } from '../learnGone';

type To = Operations['push-branch']['facts']['to'];

/**
 * Tells whether a push goes to a branch that its remote has no more. The name here is still there, so the facts look as if the remote had it.
 * @param facts - Those of a preview, of whichever operation.
 */
export function isGoneThere(
  facts: { readonly to?: Partial<To> } | object,
  gone: GoneBranches,
): boolean {
  const { commit, ref } = ('to' in facts && facts.to) || {};
  // One that leads elsewhere by now was fetched again.
  return ref !== undefined && commit !== undefined && gone.get(ref) === commit;
}
