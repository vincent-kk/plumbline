import type { GraphHead } from '#features/graph/data';
import { GIT_OPTION, GIT_SUBCOMMAND, type Sha } from '@plumbline/tools/git';
import type { ChainCommit } from '../../types/operationSpec';
import { refuse } from '../engine/refuse';

/** Lists a line of commits, each with its parents. */
export const LIST_CHAIN: readonly string[] = [
  ...[GIT_SUBCOMMAND.revList, '--parents', GIT_OPTION.firstParent],
];

/** Gives the end of the present branch, or refuses where there is none. */
export const presentTip = (head: GraphHead): Sha =>
  head.kind === 'branch'
    ? head.commit
    : refuse(head.kind === 'unborn' ? 'unborn-head' : 'detached-head');

/**
 * Reads what `LIST_CHAIN` printed, and refuses a merge.
 * @param asked - The commit the user picked, whose refusal has a reason of its own.
 */
export const chainOf = (
  rows: readonly (readonly string[])[],
  asked?: Sha,
): readonly ChainCommit[] =>
  rows.map(([id = '', parent, ...others]) => {
    if (others.length > 0) {
      refuse(id === asked ? 'merge-commit' : 'merge-in-range', { commit: id });
    }
    return { commit: id, ...(parent !== undefined && { parent }) };
  });
