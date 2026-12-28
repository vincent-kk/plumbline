import type { GraphFilters, GraphForm } from '../../types/graphForm';

/** What decides which commits the graph has. */
interface Choice {
  readonly filters: GraphFilters;
  readonly form: GraphForm;
}

/**
 * Takes away all that can hide a commit of a branch or a tag. The order, the days and the stashes, which hide none, stay
 * as the user chose them.
 */
export function unfiltered({ filters, form }: Choice): Choice {
  return {
    filters: {
      ...filters,
      ...{ hidesInactive: false, hidesLocal: false, hidesRemote: false },
    },
    form: {
      ...form,
      ...{ firstParentOnly: false, hidesTags: false },
      ...{ onlyBranches: [], hiddenRemotes: [] },
    },
  };
}
