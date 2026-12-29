import type { BlameGroup } from '../../types/fileBlame';
import type { CommitDetails, GroupMarks } from './applyHeader';
import type { GroupHeader } from './readGroupHeader';

const same = (a: Uint8Array, b: Uint8Array) =>
  Buffer.from(a).equals(Buffer.from(b));

/**
 * Builds a group from its header, its commit's details and its own marks; `origPath`
 * and `previousPath` are kept only when they differ from the requested path.
 */
export function buildGroup(
  header: GroupHeader,
  details: CommitDetails,
  marks: GroupMarks,
  requested: Uint8Array,
): BlameGroup {
  const file = details.file ?? requested;
  const previous = details.previous;
  return {
    ...header,
    ...(same(file, requested) ? {} : { origPath: Uint8Array.from(file) }),
    ...(details.boundary ? { boundary: true as const } : {}),
    ...(previous === undefined ? {} : { previousCommit: previous.commit }),
    ...(previous === undefined || same(previous.path, requested)
      ? {}
      : { previousPath: Uint8Array.from(previous.path) }),
    ...(marks.ignored ? { ignored: true as const } : {}),
    ...(marks.unblamable ? { unblamable: true as const } : {}),
  };
}
