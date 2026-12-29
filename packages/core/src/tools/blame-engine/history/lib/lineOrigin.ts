import type { BlameGroup } from '#core/tools/blame-engine/types/fileBlame';
import type { LineOrigin } from '#core/tools/blame-engine/history/types/history';

/**
 * Tells where a line comes from.
 * @param path - The path of the file now.
 * @param group - The group that holds the line.
 * @param line - The line now, from 1.
 */
export function lineOrigin(
  path: Uint8Array,
  group: BlameGroup,
  line: number,
): LineOrigin {
  const { commit, origLine, finalLine, previousCommit } = group;
  const then = group.origPath ?? path;
  return {
    commit,
    path: then,
    line: origLine - finalLine + line,
    ...(previousCommit !== undefined && {
      previous: { commit: previousCommit, path: group.previousPath ?? then },
    }),
  };
}
