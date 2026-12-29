import type { KnownPull, MergedPull } from '../../types/knownPull';

/** Tells whether a pull request was merged, and so may be stored. */
export const isMerged = (pull: KnownPull): pull is KnownPull & MergedPull =>
  pull.mergedAt !== undefined;
