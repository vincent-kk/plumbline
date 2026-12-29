import { REF_FOLDER } from '#core/features/graph/data/constants/refFolders';
import type { GraphTag } from '#core/features/graph/data/types/graphRefs';
import type { RefRow } from '#core/features/graph/data/types/refRow';

/** git's name for the type of a commit; a tag may also lead to a file or a folder. */
const COMMIT = 'commit';

/** Gives the tags among the rows that lead to a commit. */
export function tagsOf(rows: readonly RefRow[]): GraphTag[] {
  return rows.flatMap(({ ref, type, id, targetType, targetId }) => {
    const name = ref.slice(REF_FOLDER.tags.length);
    if (!ref.startsWith(REF_FOLDER.tags)) {
      return [];
    }
    if (targetType === COMMIT) {
      return [{ name, commit: targetId }];
    }
    return type === COMMIT ? [{ name, commit: id }] : [];
  });
}
