import type { Sha } from '#tools/git';
import {
  createCommitMemory,
  type CommitMemory,
  type RepoWorktree,
} from '#tools/repo';
import type { TraceRecord } from '#tools/pr-trace/types/traceRecord';
import type { HistoryChange } from '../reach/createReferenceMemory';
import { outdate } from './outdate';

const EMPTY: TraceRecord = { isPlaced: false };

/** What the tracer remembers, by worktree and commit; the commits used last. */
export interface TraceRecords {
  /** Gives the record of a commit; an empty one when nothing is known. */
  get(wt: RepoWorktree, commit: Sha): TraceRecord;
  has(wt: RepoWorktree, commit: Sha): boolean;
  /** Replaces the given fields and announces the change. */
  update(wt: RepoWorktree, commit: Sha, change: Partial<TraceRecord>): void;
  /** Applies `outdate` to every record of a worktree. */
  outdateAll(wt: RepoWorktree, change: HistoryChange): void;
  clear(): void;
}

/**
 * Creates the memory of one tracer.
 * @param onChange - Called with the worktree after each update.
 * @param records - Holds them, by git folder.
 */
export function createRecords(
  onChange: (wt: RepoWorktree) => void,
  records: CommitMemory<TraceRecord> = createCommitMemory(),
): TraceRecords {
  const get = ({ gitDir }: RepoWorktree, commit: Sha) =>
    records.get(gitDir, commit) ?? EMPTY;
  return {
    get,
    has: ({ gitDir }, commit) => records.has(gitDir, commit),
    update: (wt, commit, change) => {
      records.set(wt.gitDir, commit, { ...get(wt, commit), ...change });
      onChange(wt);
    },
    outdateAll: ({ gitDir }, change) =>
      records.changeAll(gitDir, (record) => outdate(record, change)),
    clear: () => records.forget(''),
  };
}
