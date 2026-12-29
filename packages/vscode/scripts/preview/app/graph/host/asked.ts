import type {
  OperationName,
  Operations,
} from '@plumbline/core/src/features/graph/actions/types/operations';
import type { RewritePlan } from '@plumbline/core/src/features/graph/actions/types/rewritePlan';
import type { RowGroup } from '#vscode/features/graph/host/types/pageInput';
import type { MadeUpCommit, MadeUpRepository } from '../data/madeUpRepository';

type Mode = Operations['reset']['input']['mode'];

/** What the user picked, by the ids and names of the made-up repository. */
export interface Asked {
  readonly operation: OperationName;
  /** The commit of the row, or that of the reference. */
  readonly commit: string;
  /** The short name of a branch or a tag, and the whole one. */
  readonly name?: string;
  readonly ref?: string;
  /** What was written: a new name, or a message. */
  readonly text?: string;
  readonly mode?: Mode;
  readonly plan?: RewritePlan;
}

/** What the page can say about an operation, whichever it is. */
interface AnyInput {
  readonly remote?: string;
  readonly row?: number;
  readonly commit?: string;
  readonly ref?: string;
  readonly name?: string;
  readonly message?: string;
  readonly mode?: Mode;
  readonly groups?: readonly RowGroup[];
}

/** Finds what the page means by its rows and names. */
export function askedOf(
  operation: OperationName,
  { commit, groups, message, mode, name, ref, row }: AnyInput,
  rows: readonly MadeUpCommit[],
  { refs }: MadeUpRepository,
): Asked {
  const { branches, head, remoteBranches, tags } = refs;
  const idOf = (at: number) => rows[at]?.commit ?? '';
  const now = head.kind === 'unborn' ? '' : head.commit;
  const named = [
    ...branches,
    ...remoteBranches,
    ...tags.map((one) => ({ ...one, ref: `refs/tags/${one.name}` })),
  ].find((one) => one.ref === ref);
  const text = name ?? message ?? groups?.find((one) => one.message)?.message;
  const plan = groups && {
    groups: groups.map((group) => ({
      commits: group.commits.map(({ commit }) => commit),
    })),
  };
  return {
    operation,
    commit: row === undefined ? (named?.commit ?? commit ?? now) : idOf(row),
    ...(named && { name: named.name }),
    ...(ref !== undefined && { ref }),
    ...(text !== undefined && { text }),
    ...(mode && { mode }),
    ...(plan && { plan }),
  };
}
