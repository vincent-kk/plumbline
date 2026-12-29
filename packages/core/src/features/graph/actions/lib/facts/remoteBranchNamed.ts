import type { GraphRefs } from '#core/features/graph/data';
import type { RemoteBranchFacts } from '../../types/facts';
import { refuse } from '../engine/refuse';
import { keptBranches } from './keptBranches';

/** Finds a remote-tracking branch by its whole name here, or refuses the operation. */
export const remoteBranchNamed = (
  refs: GraphRefs,
  ref: string,
): RemoteBranchFacts =>
  keptBranches(refs).find((one) => one.ref === ref) ?? refuse('not-found');
