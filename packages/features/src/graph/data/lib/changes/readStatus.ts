import {
  GIT_STATUS,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '@plumbline/tools/git';
import type { WorktreeStatus } from '../../types/worktreeStatus';
import { readEntries } from '../stream/readEntries';

/** What an entry of `status --porcelain=v2` begins with. */
const ENTRY = {
  branch: '# branch.head ',
  changed: '1 ',
  conflicted: 'u ',
  untracked: '? ',
} as const;

/**
 * Reads the status of a worktree in one background call. The entries are counted as they come,
 * since a folder that should have been ignored can hold very many files.
 */
export async function readStatus(
  runner: GitRunner,
  wt: Worktree,
  signal?: AbortSignal,
): Promise<Result<WorktreeStatus, GitError>> {
  const counts = { changed: 0, conflicted: 0, untracked: 0 };
  let branch = '';
  const take = (entry: string) => {
    if (entry.startsWith(ENTRY.untracked)) {
      counts.untracked += 1;
    } else if (entry.startsWith(ENTRY.changed)) {
      counts.changed += 1;
    } else if (entry.startsWith(ENTRY.conflicted)) {
      counts.changed += 1;
      counts.conflicted += 1;
    } else if (entry.startsWith(ENTRY.branch)) {
      branch = entry.slice(ENTRY.branch.length);
    }
  };
  const args = [GIT_SUBCOMMAND.status, ...GIT_STATUS];
  const call = { args, signal, separator: '\0' };
  const read = await readEntries(runner, wt, call, take);
  return read.ok ? { ok: true, value: { branch, ...counts } } : read;
}
