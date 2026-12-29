import { LIMITS } from '../../constants/limits';
import type { RowGroup } from '../../types/pageInput';
import { FIELD } from './fields';
import {
  listOf,
  optional,
  type Reader,
  shape,
} from '#vscode/tools/page-messages';

const { id: commit, message, row } = FIELD;
const most = LIMITS.rowsNamedMax;
const GROUPS = listOf(
  shape<RowGroup>({
    commits: listOf(shape({ row, commit }), most),
    message: optional(message),
  }),
  most,
);

/** Counts what a group says to have, without reading it. */
const countIn = (group: unknown) =>
  typeof group === 'object' &&
  group !== null &&
  'commits' in group &&
  Array.isArray(group.commits)
    ? group.commits.length
    : 0;

/** Reads groups of commits, of which all together may have as many as a message may name. */
export const readGroups: Reader<readonly RowGroup[]> = (value) => {
  const counts = Array.isArray(value) ? value.slice(0, most).map(countIn) : [];
  // Counted first, since reading so many of so many each would take seconds.
  return counts.reduce((sum, count) => sum + count, 0) > most
    ? undefined
    : GROUPS(value);
};
