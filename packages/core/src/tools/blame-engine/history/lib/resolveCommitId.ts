import type { GitError, GitRunner, Result, Sha } from '#core/tools/git';
import { resolveCommit, type RepoWorktree } from '#core/tools/repo';

/** What a message may name a commit by: git shortens an id to seven digits or more. */
const SHORT_ID = /^[0-9a-f]{7,64}$/;

/**
 * Finds the commit an id stands for, whole or shortened, in a background call.
 * @returns The whole id; `undefined` when this repository has no such commit, or several.
 * @throws TypeError (as a rejection) when `id` is not 7 to 64 lowercase hexadecimal digits.
 */
export async function resolveCommitId(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  id: string,
  signal?: AbortSignal,
): Promise<Result<Sha | undefined, GitError>> {
  if (!SHORT_ID.test(id)) {
    throw new TypeError('not a commit id');
  }
  return resolveCommit(runner, wt, id, signal);
}
