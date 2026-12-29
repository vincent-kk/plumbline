import type { BlameGroup, FileBlame } from '@plumbline/core/tools/blame-engine';

/** How many lines of a made-up file follow each other from one commit. */
const GROUP = 5;

/** The id of a made-up commit. */
export const commitAt = (at: number) => at.toString(16).padStart(40, '1');

/** Makes the table of a long file up, whose groups are of some commits in turn. */
export function madeUpTable(lineCount: number, commits: number): FileBlame {
  const groups = Array.from(
    { length: Math.floor(lineCount / GROUP) },
    (_, at): BlameGroup => {
      const line = at * GROUP + 1;
      const commit = commitAt((at * 7919) % commits);
      return {
        commit,
        finalLine: line,
        origLine: line,
        count: GROUP,
      } as BlameGroup;
    },
  );
  return { lineCount, groups };
}
