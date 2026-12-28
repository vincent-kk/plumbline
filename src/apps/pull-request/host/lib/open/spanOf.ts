import { COMMIT_ACTS, shortId } from '@tools/commit-facts';
import type { Comparison } from '../../types/review';

/** Names the commits of a comparison, as its title does. */
export const spanOf = ({ base, head }: Comparison): string =>
  [base, head]
    .flatMap((id) => (id === undefined ? [] : shortId(id)))
    .join(COMMIT_ACTS.diffSeparator);
