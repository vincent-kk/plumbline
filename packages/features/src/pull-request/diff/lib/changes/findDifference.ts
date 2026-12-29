import type { PullFacts } from '@plumbline/tools/github';
import type { ChangedFile, PullDiff } from '../../types/pullDiff';

/**
 * Compares git's files and lines with GitHub's.
 * @returns Both counts when they are not the same.
 */
export function findDifference(
  files: readonly ChangedFile[],
  { files: count, additions, deletions }: PullFacts,
): PullDiff['differs'] {
  const sum = (key: 'additions' | 'deletions') =>
    files.reduce((total, file) => total + (file[key] ?? 0), 0);
  const here = {
    files: files.length,
    additions: sum('additions'),
    deletions: sum('deletions'),
  };
  return here.files === count &&
    here.additions === additions &&
    here.deletions === deletions
    ? undefined
    : { here, github: { files: count, additions, deletions } };
}
