import { REF_FOLDER, type GraphHead } from '#core/features/graph/data';
import type { DoneRewrite } from '../../types/graphActions';

/** Tells whether the branch of a rewrite is checked out and still where that left it, so that it can be taken back. */
export const isAsLeft = (
  { ref, after }: DoneRewrite,
  head: GraphHead,
): boolean =>
  head.kind === 'branch' &&
  `${REF_FOLDER.branches}${head.name}` === ref &&
  head.commit === after;
