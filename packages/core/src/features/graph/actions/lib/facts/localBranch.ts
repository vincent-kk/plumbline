import type { GraphLocalBranch, GraphRefs } from '#core/features/graph/data';
import { refuse } from '../engine/refuse';

/** Finds a local branch by its short name, or refuses the operation. */
export const localBranch = (
  { branches }: GraphRefs,
  name: string,
): GraphLocalBranch =>
  branches.find((branch) => branch.name === name) ?? refuse('not-found');
