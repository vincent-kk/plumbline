import type { GitError, GitRunner, Result, Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import type { ReadOptions } from '../../types/history';
import { readRevisionFile } from '../readRevisionFile';
import { createContentReader } from './createContentReader';

/** Reads a file at a commit as `readRevisionFile` does. */
export type RevisionFileReader = (
  wt: RepoWorktree,
  commit: Sha,
  path: Uint8Array,
  options?: ReadOptions & {
    /** The id of the content, when it is known: files that are asked for at once are then read together. */
    readonly content?: Sha | undefined;
  },
) => Promise<Result<Uint8Array, GitError>>;

/**
 * Creates it. What cannot be read together is read alone, which may fetch and tells why it fails.
 * @param limit - The most bytes that one call of git gives.
 */
export function createRevisionFileReader(
  runner: GitRunner,
  limit?: number,
): RevisionFileReader {
  const readContent = createContentReader(runner, limit);
  return async (wt, commit, path, { content, ...options } = {}) => {
    const value =
      content === undefined ? undefined : await readContent(wt, content);
    return value === undefined
      ? readRevisionFile(runner, wt, commit, path, options)
      : { ok: true, value };
  };
}
