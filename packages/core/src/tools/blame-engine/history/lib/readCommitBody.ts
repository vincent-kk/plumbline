import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { assertCommitId } from './utils/assertCommitId';

/** Makes `log` print the message as it was written. */
const MESSAGE_FORMAT = '--format=%B';

/**
 * Reads one commit's whole message, in a background call.
 * @returns The message, or the git failure.
 * @throws TypeError (as a rejection) when `commit` is not a full commit id.
 */
export async function readCommitBody(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  commit: Sha,
  signal?: AbortSignal,
): Promise<Result<string, GitError>> {
  assertCommitId(commit);
  const output = await runner.run(
    wt,
    [GIT_SUBCOMMAND.log, GIT_OPTION.oneCommit, MESSAGE_FORMAT, commit],
    { signal, background: true },
  );
  return output.ok
    ? { ok: true, value: Buffer.from(output.value).toString('utf8') }
    : output;
}
