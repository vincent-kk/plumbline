import type { GraphRequest } from '@plumbline/core/features/graph/data';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { GraphFilters, GraphForm } from '../../types/graphForm';

/** Makes what is read of what the user chose. */
export function requestOf(
  worktree: RepoWorktree,
  { hidesInactive, hidesLocal, hidesRemote, inactiveDays }: GraphFilters,
  { firstParentOnly, order, ...form }: GraphForm,
): GraphRequest {
  const { hiddenRemotes, hidesStashes, hidesTags, onlyBranches } = form;
  return {
    ...{ worktree, order, firstParentOnly },
    choice: {
      hidesLocalBranches: hidesLocal,
      hidesRemoteBranches: hidesRemote,
      ...{ hiddenRemotes, hidesTags, hidesStashes },
      ...(hidesInactive && { inactiveDays }),
      ...(onlyBranches.length > 0 && { onlyBranches }),
    },
  };
}
