import type { GraphHead } from '#features/graph/data';
import type { Sha } from '@plumbline/tools/git';
import { refuse } from '../engine/refuse';

/** Gives the commit of `HEAD`, or refuses the operation where there is none yet. */
export const headCommit = (head: GraphHead): Sha =>
  head.kind === 'unborn' ? refuse('unborn-head') : head.commit;
