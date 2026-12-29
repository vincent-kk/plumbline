import {
  fieldsForm,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  readRecords,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '#core/tools/git';

/** Prints the id, the author's time and the title. */
const FORM = fieldsForm(['%H', '%at', '%s']);

/** The title of a commit and when its author wrote it, in Unix seconds. */
export interface CommitTitle {
  readonly title: string;
  readonly authorTime: number;
}

/**
 * Reads the titles of commits in one background call.
 * @param commits - Full commit ids; the call fails when the repository lacks one.
 * @returns The titles by commit.
 */
export async function readTitles(
  runner: GitRunner,
  wt: Worktree,
  commits: readonly Sha[],
  signal: AbortSignal | undefined,
): Promise<Result<ReadonlyMap<Sha, CommitTitle>, GitError>> {
  const output = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.log,
      GIT_OPTION.noWalk,
      GIT_OPTION.encodingUtf8,
      GIT_OPTION.noShowSignature,
      GIT_OPTION.nulTerminated,
      FORM.option,
      GIT_OPTION.stdin,
    ],
    {
      stdin: Buffer.from(`${commits.join('\n')}\n`),
      background: true,
      signal,
    },
  );
  if (!output.ok) {
    return output;
  }
  const titles = new Map<Sha, CommitTitle>();
  for (const record of readRecords(output.value, FORM.count)) {
    const [commit = '', time = '', title = ''] = record;
    titles.set(commit, { title, authorTime: Number(time) });
  }
  return { ok: true, value: titles };
}
