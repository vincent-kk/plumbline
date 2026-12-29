import type { GraphChanges } from '@plumbline/core/features/graph/data';
import { counted } from '../../words/counted';

/** Says how many tracked files have changes that are not committed; nothing when none has. */
export const uncommitted = ({
  changed,
}: Pick<GraphChanges, 'changed'>): readonly string[] =>
  changed > 0
    ? [`${counted(changed, 'file has', 'files have')} uncommitted changes`]
    : [];
