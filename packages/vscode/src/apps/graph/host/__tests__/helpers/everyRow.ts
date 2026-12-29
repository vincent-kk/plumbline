import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { requestOf } from '../../lib/reading/requestOf';
import type { GraphFilters, GraphForm } from '../../types/graphForm';

/** Hides nothing. */
export const FILTERS: GraphFilters = {
  ...{ hidesInactive: false, hidesLocal: false, hidesRemote: false },
  inactiveDays: 90,
};
export const FORM: GraphForm = {
  ...{ order: 'date', firstParentOnly: false, hidesTags: false },
  ...{ hidesStashes: false, onlyBranches: [], hiddenRemotes: [] },
};

/** Asks for all rows of a repository. */
export const everyRow = (worktree: RepoWorktree) =>
  requestOf(worktree, FILTERS, FORM);
