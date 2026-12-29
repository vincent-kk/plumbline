import {
  type FileBlame,
  groupsWithin,
  isUncommitted,
} from '@plumbline/tools/blame-engine';
import type { Sha } from '@plumbline/tools/git';

/**
 * Gives the commits of a symbol's lines, each once; none when no line is committed.
 * @param startLine - The symbol's first line, counted from 0.
 * @param endLine - The symbol's last line, counted from 0.
 */
export function symbolCommits(
  blame: FileBlame,
  startLine: number,
  endLine: number,
): readonly Sha[] {
  const commits = new Set<Sha>();
  for (const { commit } of groupsWithin(blame, startLine + 1, endLine + 1)) {
    if (!isUncommitted(commit)) {
      commits.add(commit);
    }
  }
  return [...commits];
}
