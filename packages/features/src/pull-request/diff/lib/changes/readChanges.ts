import {
  GIT_DIFF_FORM,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '@plumbline/tools/git';
import { parseChanges } from '@plumbline/tools/blame-engine/history';
import type { CommitSpan } from '../../types/comparison';
import type { ChangedFile } from '../../types/pullDiff';

/** The two lists of one `diff`: modes, full ids and letters, and counts of lines. */
const LISTS = ['--raw', '--no-abbrev', '--numstat', GIT_OPTION.nulTerminated];

/**
 * Reads the files two commits differ in, with their lines. It serves the user's action, so in a
 * partial clone git may fetch the contents it lacks.
 */
export async function readChanges(
  runner: GitRunner,
  wt: Worktree,
  { base, head }: CommitSpan,
  signal?: AbortSignal,
): Promise<Result<readonly ChangedFile[], GitError>> {
  const listed = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.diff,
      ...LISTS,
      ...GIT_DIFF_FORM,
      base,
      head,
      GIT_OPTION.beforePaths,
    ],
    { signal },
  );
  return listed.ok ? { ok: true, value: parseChanges(listed.value) } : listed;
}
