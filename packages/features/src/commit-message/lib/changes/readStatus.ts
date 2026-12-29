import {
  GIT_STATUS,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '@plumbline/tools/git';

/** Which files the next commit can have, by path from the root of the worktree. */
export interface CommitStatus {
  /** Is another text once there is another last commit, or once something else is staged. */
  readonly base: string;
  /** There is no commit yet. */
  readonly isFirst: boolean;
  readonly hasConflicts: boolean;
  readonly staged: ReadonlySet<string>;
  /** Those that differ from the index. */
  readonly unstaged: ReadonlySet<string>;
  /** Those of them that are gone from the disk, or that something of another kind stands for, such as a link. */
  readonly missing: readonly string[];
  /** A repository inside of this one ends with a slash. */
  readonly untracked: readonly string[];
}

const LAST_COMMIT = '# branch.oid ';
const FIRST = `${LAST_COMMIT}(initial)`;
/** `1 XY sub mH mI mW hH hI path`: X is what is staged, Y what is not, and a dot stands for no change. */
const CHANGED = /^1 (.)(.) \S+ \S+ (\S+) \S+ \S+ (\S+) /;

/** Reads the status for a press of the user. */
export async function readStatus(
  runner: GitRunner,
  wt: Worktree,
  signal: AbortSignal,
): Promise<Result<CommitStatus, GitError>> {
  const args = [GIT_SUBCOMMAND.status, ...GIT_STATUS];
  const read = await runner.run(wt, args, { signal });
  if (!read.ok) {
    return read;
  }
  const entries = Buffer.from(read.value).toString('utf8').split('\0');
  const [staged, unstaged] = [new Set<string>(), new Set<string>()];
  const missing: string[] = [];
  const base = entries.filter((entry) => entry.startsWith(LAST_COMMIT));
  for (const entry of entries) {
    const [head = '', index, worktree, mode, id] = CHANGED.exec(entry) ?? [];
    const path = entry.slice(head.length);
    if (index !== undefined && index !== '.') {
      staged.add(path);
      base.push([index, mode, id, path].join(' '));
    }
    if (worktree !== undefined && worktree !== '.') {
      unstaged.add(path);
    }
    if (worktree === 'D' || worktree === 'T') {
      missing.push(path);
    }
  }
  return {
    ok: true,
    value: {
      base: base.join('\0'),
      ...{ staged, unstaged, missing, isFirst: entries.includes(FIRST) },
      hasConflicts: entries.some((entry) => entry.startsWith('u ')),
      untracked: entries
        .filter((entry) => entry.startsWith('? '))
        .map((entry) => entry.slice(2)),
    },
  };
}
