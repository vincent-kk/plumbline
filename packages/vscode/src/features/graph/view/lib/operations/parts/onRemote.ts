import type { Operations } from '@plumbline/core/features/graph/actions';
import { counted } from '../../words/counted';

/** Says how many of the commits that are made again others may have; nothing when none is on a remote. */
export const onRemote = (
  pushed: Operations['rebase']['facts']['pushed'],
): string | undefined =>
  pushed.length > 0
    ? `${counted(pushed.length, 'of them is', 'of them are')} on the remote already`
    : undefined;
