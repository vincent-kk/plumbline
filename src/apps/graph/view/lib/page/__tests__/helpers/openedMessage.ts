import type { HostMessage } from '@apps/graph/host';
import { LIMITS } from '@apps/graph/host/constants/limits';

/** Opens a repository that hides nothing. */
export const openedMessage = (): HostMessage => ({
  ...{ kind: 'opened', token: 't', repositories: ['r'], place: 0 },
  filters: {
    ...{ hidesInactive: false, hidesLocal: false, hidesRemote: false },
    inactiveDays: 90,
  },
  form: {
    ...{ order: 'date', firstParentOnly: false, hidesTags: false },
    ...{ hidesStashes: false, onlyBranches: [], hiddenRemotes: [] },
  },
  columns: { date: true, author: true, commit: true, pull: true },
  filesView: { isList: false, isCompact: true },
  limits: LIMITS,
  looksUpPulls: false,
});
