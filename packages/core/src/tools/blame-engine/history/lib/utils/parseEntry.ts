import { OBJECT_ID } from '#core/tools/git';
import type { HistoryEntry } from '../../types/history';

/**
 * Reads the fields `COMMIT_FIELDS_FORMAT` prints of a commit.
 * @returns The entry, or `undefined` for a missing or malformed field.
 */
export function parseEntry(
  fields: readonly string[],
): HistoryEntry | undefined {
  const [commit = '', authorName = '', authorEmail = '', time = '', summary] =
    fields;
  return OBJECT_ID.test(commit) && /^\d+$/.test(time) && summary !== undefined
    ? { commit, authorName, authorEmail, authorTime: Number(time), summary }
    : undefined;
}
