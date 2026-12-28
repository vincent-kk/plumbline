import type { GraphColumns, GraphFilters, GraphForm } from '../types/graphForm';

/** The filters of a repository that nobody chose any for (card `gv-3`). */
export const FIRST_FILTERS: GraphFilters = {
  ...{ hidesInactive: false, hidesLocal: false, hidesRemote: false },
  inactiveDays: 90,
};

/** What every opening begins with. */
export const FIRST_FORM: GraphForm = {
  ...{ order: 'date', firstParentOnly: false, hidesTags: false },
  ...{ hidesStashes: false, onlyBranches: [], hiddenRemotes: [] },
};

/** The columns until the user hides one. */
export const FIRST_COLUMNS: GraphColumns = {
  ...{ date: true, author: true, commit: true, pull: true },
};

/** Repositories whose filters are kept, the last ones used; a policy value. */
export const FILTERS_KEPT = 50;
